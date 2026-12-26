import fs from "fs";
import path from "path";

const ROOT = process.cwd();
const SCAN_DIRS = ["src/components", "src/app"];
const FORBIDDEN_SECRETS = [
  "GEMINI_API_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "GROQ_API_KEY",
];

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(full));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

const violations = [];

for (const rel of SCAN_DIRS) {
  for (const file of walk(path.join(ROOT, rel))) {
    const norm = file.replace(/\\/g, "/");
    // Skip API route handlers and server actions outside client components
    if (norm.includes("/src/app/api/")) continue;

    const text = fs.readFileSync(file, "utf8");
    const isClientFile =
      norm.includes("/src/components/") ||
      /^\s*["']use client["']/m.test(text.slice(0, 200));

    if (!isClientFile) continue;

    for (const secret of FORBIDDEN_SECRETS) {
      if (text.includes(secret)) {
        violations.push(`${path.relative(ROOT, file)} references forbidden server secret "${secret}"`);
      }
    }
  }
}

if (violations.length > 0) {
  console.error("\n[SECURITY CHECK FAILED] Server-only secret found in client-side code:");
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log("[security-check] OK: No server secrets referenced in client components.");
