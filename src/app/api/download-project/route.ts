import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { zipSync, Zippable } from "fflate";
import { requireAdmin, verifyAdminToken } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXCLUDED_DIRS = new Set(["node_modules", ".next", ".git", "snapshots", "dist"]);
const EXCLUDED_FILES = new Set([".env", ".env.local", ".DS_Store", "tsconfig.tsbuildinfo"]);
const SECRET_SETTING_KEYS = new Set([
  "gemini_api_key",
  "groq_api_key",
  "admin_hmac_secret",
  "admin_pw_hash",
  "group_pin",
]);

let cachedZip: { key: string; buffer: Buffer; createdAt: number } | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000;

function walkProject(dir: string, root: string, prefix: string, out: Zippable) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(root, full).replace(/\\/g, "/");

    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      if (rel === "uploads/tmp" || rel === "data/snapshots" || rel === "desktop/dist") continue;
      walkProject(full, root, prefix, out);
      continue;
    }

    if (EXCLUDED_FILES.has(entry.name)) continue;
    if (/\.(zip|tmp|log|db)$/i.test(entry.name)) continue;

    // Never leak live secrets from data/db.json into exported archives
    if (rel === "data/db.json") {
      try {
        const parsed = JSON.parse(fs.readFileSync(full, "utf-8")) as {
          settings?: Record<string, string>;
        };
        if (parsed && typeof parsed === "object" && parsed.settings && typeof parsed.settings === "object") {
          const cleanSettings: Record<string, string> = {};
          for (const [k, v] of Object.entries(parsed.settings)) {
            if (!SECRET_SETTING_KEYS.has(k)) cleanSettings[k] = v;
          }
          parsed.settings = cleanSettings;
        }
        out[`${prefix}/${rel}`] = new TextEncoder().encode(JSON.stringify(parsed, null, 2));
      } catch {
        // Omit corrupted db.json rather than shipping raw contents
      }
      continue;
    }

    const zipPath = `${prefix}/${rel}`;
    const bytes = new Uint8Array(fs.readFileSync(full));

    if (entry.name === "start.sh") {
      out[zipPath] = [bytes, { os: 3, attrs: 0o100755 << 16 }];
    } else {
      out[zipPath] = bytes;
    }
  }
}

function getOrBuildZip(folderName: string): Buffer {
  const now = Date.now();
  if (cachedZip && cachedZip.key === folderName && now - cachedZip.createdAt < CACHE_TTL_MS) {
    return cachedZip.buffer;
  }
  const root = process.cwd();
  const files: Zippable = {};
  walkProject(root, root, folderName, files);
  const buffer = Buffer.from(zipSync(files, { level: 6 }));
  cachedZip = { key: folderName, buffer, createdAt: now };
  return buffer;
}

export async function GET(req: NextRequest) {
  const queryToken = req.nextUrl.searchParams.get("token");
  const authorized = (await requireAdmin(req)) || (await verifyAdminToken(queryToken));
  if (!authorized) {
    return NextResponse.json(
      { error: "הורדת קוד הפרויקט זמינה למנהל המגמה בלבד (נדרשת הזדהות מנהל)." },
      { status: 401 }
    );
  }

  try {
    const rawName = req.nextUrl.searchParams.get("name") || "";
    const safeSlug = rawName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_.]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .replace(/\.zip$/i, "")
      .slice(0, 48);

    const folderName = safeSlug || "biology-hq-pro-v3.2";
    const downloadFilename = `${folderName}.zip`;
    const buffer = getOrBuildZip(folderName);

    const chunkSize = Math.min(2 * 1024 * 1024, Math.max(256 * 1024, Number(req.nextUrl.searchParams.get("chunkSize")) || 2 * 1024 * 1024));
    const totalChunks = Math.ceil(buffer.byteLength / chunkSize);

    // Metadata mode for chunked client assembly (avoids 4 MB proxy truncation limits)
    if (req.nextUrl.searchParams.get("meta") === "1") {
      return NextResponse.json({
        filename: downloadFilename,
        totalBytes: buffer.byteLength,
        chunkSize,
        totalChunks,
      });
    }

    // Single chunk mode
    const chunkParam = req.nextUrl.searchParams.get("chunk");
    if (chunkParam !== null) {
      const idx = Number(chunkParam);
      if (!Number.isInteger(idx) || idx < 0 || idx >= totalChunks) {
        return NextResponse.json({ error: "חלק לא תקין." }, { status: 400 });
      }
      const start = idx * chunkSize;
      const end = Math.min(buffer.byteLength, start + chunkSize);
      const slice = new Uint8Array(buffer.subarray(start, end));
      return new NextResponse(slice, {
        status: 200,
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Length": String(slice.byteLength),
          "Cache-Control": "no-store",
        },
      });
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${downloadFilename}"`,
        "Content-Length": String(buffer.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה ביצירת קובץ ה-ZIP.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
