#!/usr/bin/env node
// Generates nextjs/.env.local from .env.example, filling in the keys of the
// running local Supabase stack and a file-encryption master key: a fresh one,
// or the one of an env file this script wrote earlier (.env.local,
// .env.docker), so that every way of running the app can decrypt the same
// files.
// Usage: yarn setup:env [--out <file>] [--internal-host <host>]
//   --out            file to write (default .env.local); never overwritten
//   --internal-host  name under which the app's server reaches this machine
//                    when it runs in a container or a pod, for example
//                    host.docker.internal or host.minikube.internal. Sets
//                    SUPABASE_INTERNAL_URL and SMTP_HOST accordingly.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function flag(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return null;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) {
    console.error(`${name} needs a value.`);
    process.exit(1);
  }
  return value;
}

const outFile = resolve(flag("--out") ?? `${appDir}/.env.local`);
const internalHost = flag("--internal-host");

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

// The master key goes with the database, not with the way the app is run.
function existingMasterKey() {
  for (const name of [".env.local", ".env.docker"]) {
    const file = `${appDir}/${name}`;
    if (file === outFile || !existsSync(file)) continue;
    const text = readFileSync(file, "utf8");
    const match = text.match(/^FILE_ENCRYPTION_MASTER_KEY=["']?([0-9a-fA-F]{64})["']?[ \t\r]*$/m);
    if (match) return { key: match[1], file };
    // A new key here would leave the documents of that file's key unreadable.
    if (/^FILE_ENCRYPTION_MASTER_KEY=[ \t]*\S/m.test(text)) {
      console.error(`FILE_ENCRYPTION_MASTER_KEY in ${file} is not 64 hexadecimal characters; fix it or remove the line.`);
      process.exit(1);
    }
  }
  return null;
}
const reused = existingMasterKey();

const supabase = Object.fromEntries(
  [...status.matchAll(/^([A-Z_]+)="?([^"\n]*)"?$/gm)].map((m) => [m[1], m[2]])
);
const values = {
  NEXT_PUBLIC_SUPABASE_URL: supabase.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: supabase.ANON_KEY,
  PRIVATE_SUPABASE_SERVICE_KEY: supabase.SERVICE_ROLE_KEY,
  FILE_ENCRYPTION_MASTER_KEY: reused?.key ?? randomBytes(32).toString("hex"),
};
const missing = Object.entries(values).filter(([, v]) => !v).map(([k]) => k);
if (missing.length) {
  console.error(`\`supabase status\` did not return a value for: ${missing.join(", ")}`);
  process.exit(1);
}

if (internalHost) {
  const internalUrl = new URL(supabase.API_URL);
  internalUrl.hostname = internalHost;
  values.SUPABASE_INTERNAL_URL = internalUrl.origin;
  values.SMTP_HOST = internalHost;
}

// Fills in `KEY=...` lines, including commented-out ones (`# KEY=...`).
const env = readFileSync(`${appDir}/.env.example`, "utf8").replace(
  /^(?:# )?([A-Z_]+)=.*$/gm,
  (line, key) => (key in values ? `${key}=${values[key]}` : line)
);
writeFileSync(outFile, env, { mode: 0o600 });
console.log(`Wrote ${outFile}`);
if (reused) console.log(`FILE_ENCRYPTION_MASTER_KEY taken from ${reused.file}`);
