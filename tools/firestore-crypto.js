#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// FINCALC FIRESTORE CRYPTO HELPER  •  tools/firestore-crypto.js
//
// Decrypt or re-encrypt a FinCalc Firestore blob without the browser app.
// Uses the identical AES-256-GCM + PBKDF2 algorithm as public/crypto-utils.jsx.
//
// Requirements: Node.js 18+  (no npm install needed — zero external dependencies)
//
// Usage:
//   node tools/firestore-crypto.js decrypt [--in <file>] [--out <file>]
//   node tools/firestore-crypto.js encrypt [--in <file>] [--out <file>]
//
//   decrypt defaults: --in tools/input.b64   --out tools/output.json
//   encrypt defaults: --in tools/input.json  --out tools/output.b64
//
// Credentials (choose one method per value):
//   env  FINCALC_UID   Firebase Auth user UID  (or prompted interactively)
//   env  FINCALC_PASS  User passphrase          (or prompted interactively)
//
// Typical workflow:
//   1. Firebase console → Firestore → users/{uid} → copy clientEncryptedData
//   2. Paste it into tools/input.b64
//   3. node tools/firestore-crypto.js decrypt
//   4. Edit tools/output.json
//   5. node tools/firestore-crypto.js encrypt --in tools/output.json --out tools/output.b64
//   6. Copy tools/output.b64 → paste back into Firestore → save
//   7. DELETE tools/input.b64, tools/output.json, tools/output.b64
//
// SECURITY NOTES:
//   - Output files contain plaintext financial data — delete them after use.
//   - Do not set FINCALC_PASS in shell history; prefer the interactive prompt.
//   - This script makes no network calls; it is entirely offline.
//   - The derived key exists only in process memory and is never written to disk.
// ─────────────────────────────────────────────────────────────────────────────

import fs       from "fs";
import path     from "path";
import readline from "readline";
import { webcrypto } from "crypto";
import { fileURLToPath } from "url";

const { subtle } = webcrypto;
const __dirname  = path.dirname(fileURLToPath(import.meta.url));

// ── Constants (must match public/crypto-utils.jsx exactly) ───────────────────
const PBKDF2_ITER_CURRENT = 600_000;
const PBKDF2_ITER_LEGACY  = 250_000;

// ── Crypto helpers ────────────────────────────────────────────────────────────

async function deriveOneKey(uid, passphrase, iterations) {
  const enc  = new TextEncoder();
  const base = await subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return subtle.deriveKey(
    { name: "PBKDF2", salt: enc.encode(uid), iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function deriveKey(uid, passphrase) {
  const [current, legacy] = await Promise.all([
    deriveOneKey(uid, passphrase, PBKDF2_ITER_CURRENT),
    deriveOneKey(uid, passphrase, PBKDF2_ITER_LEGACY),
  ]);
  return { current, legacy };
}

async function decryptBlob(b64, keyObj) {
  const bytes      = Buffer.from(b64, "base64");
  const iv         = bytes.subarray(0, 12);
  const ciphertext = bytes.subarray(12);
  // Try current iteration count first; fall back to legacy for old blobs.
  let plain;
  try {
    plain = await subtle.decrypt({ name: "AES-GCM", iv }, keyObj.current, ciphertext);
  } catch {
    try {
      plain = await subtle.decrypt({ name: "AES-GCM", iv }, keyObj.legacy, ciphertext);
    } catch {
      throw new Error("Decryption failed — wrong passphrase or corrupted blob.");
    }
  }
  return JSON.parse(new TextDecoder().decode(plain));
}

async function encryptData(data, keyObj) {
  const iv        = webcrypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const cipher    = await subtle.encrypt({ name: "AES-GCM", iv }, keyObj.current, plaintext);
  const combined  = Buffer.concat([Buffer.from(iv), Buffer.from(cipher)]);
  return combined.toString("base64");
}

// ── Prompt helpers ────────────────────────────────────────────────────────────

function prompt(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stderr });
  return new Promise(resolve => rl.question(question, ans => { rl.close(); resolve(ans.trim()); }));
}

function promptSecret(question) {
  return new Promise(resolve => {
    process.stderr.write(question);
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
      process.stdin.resume();
      let buf = "";
      const handler = (ch) => {
        const c = ch.toString();
        if (c === "\r" || c === "\n") {
          process.stdin.setRawMode(false);
          process.stdin.removeListener("data", handler);
          process.stderr.write("\n");
          resolve(buf);
        } else if (c === "") {     // Ctrl-C
          process.stderr.write("\n");
          process.exit(1);
        } else if (c === "" || c === "\b") { // Backspace
          buf = buf.slice(0, -1);
        } else {
          buf += c;
        }
      };
      process.stdin.on("data", handler);
    } else {
      // Non-TTY (piped input) — read one line
      const rl = readline.createInterface({ input: process.stdin, output: null, terminal: false });
      rl.once("line", line => { rl.close(); resolve(line.trim()); });
    }
  });
}

async function getCredentials() {
  const uid  = process.env.FINCALC_UID  || await prompt("Firebase UID: ");
  const pass = process.env.FINCALC_PASS || await promptSecret("Passphrase:  ");
  if (!uid)  die("UID is required.");
  if (!pass) die("Passphrase is required.");
  return { uid, pass };
}

// ── CLI helpers ───────────────────────────────────────────────────────────────

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--in")       { args.in  = argv[++i]; }
    else if (argv[i] === "--out") { args.out = argv[++i]; }
    else if (!argv[i].startsWith("--")) { args.cmd = argv[i]; }
  }
  return args;
}

function die(msg) {
  process.stderr.write(`\nError: ${msg}\n`);
  process.exit(1);
}

function info(msg) {
  process.stderr.write(msg + "\n");
}

function printUsage() {
  process.stderr.write(`
Usage:
  node tools/firestore-crypto.js decrypt [--in <file>] [--out <file>]
  node tools/firestore-crypto.js encrypt [--in <file>] [--out <file>]

  decrypt defaults: --in tools/input.b64   --out tools/output.json
  encrypt defaults: --in tools/input.json  --out tools/output.b64

Environment variables (optional — prompted if not set):
  FINCALC_UID   Firebase Auth user UID
  FINCALC_PASS  User passphrase
`);
}

// ── Commands ──────────────────────────────────────────────────────────────────

async function cmdDecrypt(args) {
  const inFile  = args.in  || path.join(__dirname, "input.b64");
  const outFile = args.out || path.join(__dirname, "output.json");

  if (!fs.existsSync(inFile)) die(`Cannot read "${inFile}": file not found.`);

  const b64 = fs.readFileSync(inFile, "utf8").replace(/\s+/g, "");
  if (!b64)  die(`"${inFile}" is empty.`);

  info(`\nInput:  ${inFile} (${b64.length.toLocaleString()} base64 chars)`);

  const { uid, pass } = await getCredentials();

  info("\nDeriving key (PBKDF2, 250 000 iterations) …");
  const key  = await deriveKey(uid, pass);

  info("Decrypting …");
  const data = await decryptBlob(b64, key);

  const json = JSON.stringify(data, null, 2);
  fs.writeFileSync(outFile, json, "utf8");

  info(`\nDecrypted successfully.`);
  info(`Output: ${outFile} (${json.length.toLocaleString()} chars)`);
  info(`\nRemember to delete the output file after editing.`);
}

async function cmdEncrypt(args) {
  const inFile  = args.in  || path.join(__dirname, "input.json");
  const outFile = args.out || path.join(__dirname, "output.b64");

  if (!fs.existsSync(inFile)) die(`Cannot read "${inFile}": file not found.`);

  const raw = fs.readFileSync(inFile, "utf8");
  let data;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    die(`Input is not valid JSON: ${e.message}`);
  }

  info(`\nInput:  ${inFile} (${raw.length.toLocaleString()} chars)`);

  const { uid, pass } = await getCredentials();

  info("\nDeriving key (PBKDF2, 250 000 iterations) …");
  const key = await deriveKey(uid, pass);

  info("Encrypting …");
  const b64 = await encryptData(data, key);

  fs.writeFileSync(outFile, b64, "utf8");

  info(`\nEncrypted successfully.`);
  info(`Output: ${outFile} (${b64.length.toLocaleString()} base64 chars)`);
  info(`\nCopy the contents of ${outFile} into Firestore → users/{uid} → clientEncryptedData`);
  info(`Then delete the output file.`);
}

// ── Entry point ───────────────────────────────────────────────────────────────

const args = parseArgs(process.argv.slice(2));

if (!args.cmd || args.cmd === "--help" || args.cmd === "-h") {
  printUsage();
  process.exit(args.cmd ? 0 : 1);
} else if (args.cmd === "decrypt") {
  await cmdDecrypt(args);
} else if (args.cmd === "encrypt") {
  await cmdEncrypt(args);
} else {
  printUsage();
  die(`Unknown command "${args.cmd}". Expected "decrypt" or "encrypt".`);
}
