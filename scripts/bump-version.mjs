#!/usr/bin/env node
/**
 * Biology HQ PRO automated +0.5 (patch +5 => 3.9.0 -> 3.9.5 -> 4.0.0) version bumper.
 * Usage:
 *   node scripts/bump-version.mjs          # auto-increments current version by +0.0.5
 *   node scripts/bump-version.mjs 3.9.5    # sets an explicit version X.Y.Z
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.cwd());
const pkgPath = path.join(ROOT, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
const current = String(pkg.version || "3.9.0");

function nextHalfStep(ver) {
  const parts = ver.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    throw new Error(`Invalid semver: ${ver}`);
  }
  let [maj, min, patch] = parts;
  patch += 5;
  if (patch >= 10) {
    min += Math.floor(patch / 10);
    patch = patch % 10;
  }
  if (min >= 10) {
    maj += Math.floor(min / 10);
    min = min % 10;
  }
  return `${maj}.${min}.${patch}`;
}

const target = process.argv[2] && /^\d+\.\d+\.\d+$/.test(process.argv[2])
  ? process.argv[2]
  : nextHalfStep(current);

if (target === current) {
  console.log(`[bump-version] Already at v${current}.`);
  process.exit(0);
}

const currentUnder = current.replaceAll(".", "_");
const targetUnder = target.replaceAll(".", "_");

const files = [
  "package.json",
  "desktop/package.json",
  "desktop/main.js",
  "desktop/preload.js",
  "desktop/splash.html",
  "public/sw.js",
  "src/lib/offline-pack.ts",
  "src/lib/easter-eggs.ts",
  "src/app/download/page.tsx",
  "src/app/api/admin/cms/route.ts",
  "src/components/BiologyCommandCenter.tsx",
  "src/components/TutorModule.tsx",
  "src/components/WelcomeTourModal.tsx",
  "src/components/WhatsNewModal349.tsx",
  "src/components/HomeTab.tsx",
  "src/components/ScratchpadAndGlossary.tsx",
];

let changed = 0;
for (const rel of files) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) continue;
  const orig = fs.readFileSync(full, "utf-8");
  const next = orig
    .replaceAll(current, target)
    .replaceAll(`biohq_seen_${currentUnder}`, `biohq_seen_${targetUnder}`)
    .replaceAll(`biohq_tour_seen_v${currentUnder}`, `biohq_tour_seen_v${targetUnder}`);
  if (next !== orig) {
    fs.writeFileSync(full, next, "utf-8");
    changed += 1;
    console.log(`[bump-version] Updated ${rel}: ${current} -> ${target}`);
  }
}

// Safely update src/lib/db.ts while keeping previous version in the accepted list
const dbPath = path.join(ROOT, "src/lib/db.ts");
if (fs.existsSync(dbPath)) {
  let dbText = fs.readFileSync(dbPath, "utf-8");
  const origDb = dbText;
  dbText = dbText
    .replace(new RegExp(`version: "${current.replaceAll(".", "\\.")}"`, "g"), `version: "${target}"`)
    .replace(
      `rawSite.version !== "${current}");`,
      `rawSite.version !== "${current}" &&\n      rawSite.version !== "${target}");`
    )
    .replace(
      `const isVersionUpgrade = !rawSite || rawSite.version !== "${current}";`,
      `const isVersionUpgrade = !rawSite || rawSite.version !== "${target}";`
    );
  if (dbText !== origDb) {
    fs.writeFileSync(dbPath, dbText, "utf-8");
    changed += 1;
    console.log(`[bump-version] Updated src/lib/db.ts: ${current} -> ${target} (kept ${current} in migration check)`);
  }
}

// Guard checks
const finalPkg = fs.readFileSync(pkgPath, "utf-8");
if (finalPkg.includes("--turbopack")) {
  throw new Error("SECURITY/BUILD GUARD: --turbopack detected in package.json!");
}

const batPath = path.join(ROOT, "start.bat");
if (fs.existsSync(batPath)) {
  const rawBat = fs.readFileSync(batPath);
  if (!rawBat.includes(Buffer.from("\r\n"))) {
    throw new Error("GUARD: start.bat does not have CRLF line endings!");
  }
}

console.log(`[bump-version] Done! Bumped ${current} -> ${target} across ${changed} files.`);
