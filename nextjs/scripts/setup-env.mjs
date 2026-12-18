#!/usr/bin/env node
// Generates nextjs/.env.local from .env.example, filling in the keys of the
// running local Supabase stack and a fresh file-encryption master key.
// Usage: yarn setup:env [--out <file>]   (never overwrites an existing file)
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outFlag = process.argv.indexOf("--out");
const outFile = resolve(outFlag > -1 ? process.argv[outFlag + 1] : `${appDir}/.env.local`);

if (existsSync(outFile)) {
  console.error(`${outFile} already exists; remove it first if you want a fresh one.`);
  process.exit(1);
}

let status;
try {
  status = execFileSync("supabase", ["status", "-o", "env"], {
    cwd: resolve(appDir, ".."),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
} catch {
  console.error("Could not read the local Supabase stack. Run `supabase start` from the repository root first.");
  process.exit(1);
}

const supabase = Object.fromEntries(
  [...status.matchAll(/^([A-Z_]+)="?([^"\n]*)"?$/gm)].map((m) => [m[1], m[2]])
);
const values = {
  NEXT_PUBLIC_SUPABASE_URL: supabase.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: supabase.ANON_KEY,
  PRIVATE_SUPABASE_SERVICE_KEY: supabase.SERVICE_ROLE_KEY,
  FILE_ENCRYPTION_MASTER_KEY: randomBytes(32).toString("hex"),
};
const missing = Object.entries(values).filter(([, v]) => !v).map(([k]) => k);
if (missing.length) {
  console.error(`\`supabase status\` did not return a value for: ${missing.join(", ")}`);
  process.exit(1);
}

const env = readFileSync(`${appDir}/.env.example`, "utf8").replace(
  /^([A-Z_]+)=.*$/gm,
  (line, key) => (key in values ? `${key}=${values[key]}` : line)
);
writeFileSync(outFile, env, { mode: 0o600 });
console.log(`Wrote ${outFile}`);
