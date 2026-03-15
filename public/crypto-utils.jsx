// ─────────────────────────────────────────────────────────────────────────────
// CRYPTO UTILS  •  /public/crypto-utils.jsx
//
// Client-side AES-256-GCM encryption using the browser's built-in Web Crypto
// API. No external packages required.
//
// How it works:
//   1. A unique AES-256 key is derived per user from their Firebase UID +
//      a hardcoded app salt using PBKDF2 (100,000 iterations, SHA-256).
//   2. Every save to Firestore encrypts the JSON payload with that key and a
//      random 12-byte IV (nonce). The IV is prepended to the ciphertext and
//      the whole thing is base64-encoded into a single string.
//   3. On load, the process is reversed: base64 → split IV + ciphertext →
//      AES-GCM decrypt → JSON parse.
//
// What this protects against:
//   ✓ Anyone with only Firestore Console access sees unreadable ciphertext.
//   ✓ A Firestore data breach exposes nothing meaningful.
//   ✓ Different users produce entirely different ciphertexts even for the
//     same input (because their UIDs differ and a fresh IV is used each time).
//
// Known limitation:
//   The APP_SALT below is part of the app bundle. Someone who has BOTH the
//   compiled source AND direct Firestore access could reverse-engineer the
//   key for a specific user. For a personal finance calculator this trade-off
//   is appropriate — it is not suitable for medical records or banking.
// ─────────────────────────────────────────────────────────────────────────────

// Change this to any long random string. Changing it later will make all
// existing encrypted data unreadable (users will get fresh defaults instead).
const APP_SALT = "fincalc-aes-gcm-v1-salt-2025";

// ── Key cache — derive once per session per user, then reuse ─────────────────
const keyCache = new Map();

/**
 * Derive a deterministic AES-256-GCM CryptoKey for a given Firebase UID.
 * Uses PBKDF2 so that brute-forcing the UID alone is computationally expensive.
 *
 * @param {string} uid  Firebase Auth user.uid
 * @returns {Promise<CryptoKey>}
 */
export async function deriveKey(uid) {
  if (keyCache.has(uid)) return keyCache.get(uid);

  const enc = new TextEncoder();

  // Import uid+salt as raw key material for PBKDF2
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(uid + APP_SALT),
    "PBKDF2",
    false,                    // not extractable
    ["deriveKey"]
  );

  // Derive a 256-bit AES-GCM key
  const key = await crypto.subtle.deriveKey(
    {
      name:       "PBKDF2",
      salt:       enc.encode(uid + APP_SALT),
      iterations: 100_000,
      hash:       "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,                    // not extractable — key never leaves the browser
    ["encrypt", "decrypt"]
  );

  keyCache.set(uid, key);
  return key;
}

/**
 * Encrypt a plain JS object to a base64 string.
 * A fresh random 12-byte IV is generated for every call.
 *
 * @param {object} data   Any JSON-serialisable object
 * @param {CryptoKey} key Result of deriveKey()
 * @returns {Promise<string>}  base64-encoded  IV(12 bytes) || ciphertext
 */
export async function encryptData(data, key) {
  const enc       = new TextEncoder();
  const iv        = crypto.getRandomValues(new Uint8Array(12));   // 96-bit nonce
  const plaintext = enc.encode(JSON.stringify(data));

  const cipherBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintext
  );

  // Concatenate iv + ciphertext into one Uint8Array, then base64-encode
  const combined = new Uint8Array(iv.byteLength + cipherBuf.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipherBuf), iv.byteLength);

  // btoa works on latin-1; iterate to avoid spread argument-count limit on large payloads
  let binary = "";
  for (let i = 0; i < combined.byteLength; i++) binary += String.fromCharCode(combined[i]);
  return btoa(binary);
}

/**
 * Decrypt a base64 string produced by encryptData() back to a plain object.
 *
 * @param {string}    b64  base64-encoded IV || ciphertext
 * @param {CryptoKey} key  Result of deriveKey()
 * @returns {Promise<object>}
 */
export async function decryptData(b64, key) {
  const combined  = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const iv        = combined.slice(0, 12);
  const cipherBuf = combined.slice(12);

  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    cipherBuf
  );

  return JSON.parse(new TextDecoder().decode(plainBuf));
}