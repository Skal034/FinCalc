// ─────────────────────────────────────────────────────────────────────────────
// SERVER-SIDE CRYPTO  •  functions/crypto.js
//
// AES-256-GCM encryption/decryption using Node's built-in crypto module.
// Binary format is IDENTICAL to the browser Web Crypto implementation so that
// data written by this module can be decrypted by the frontend and vice-versa:
//
//   base64( IV[12] || ciphertext[N] || authTag[16] )
//
// Key derivation uses PBKDF2(SHA-256, 100 000 iter, 32-byte key) where both
// the password AND the salt equal uid + APP_SALT — matching the browser's
// crypto-utils.jsx exactly.
// ─────────────────────────────────────────────────────────────────────────────

const crypto = require("crypto");

// Key derivation cache — derive once per UID per process instance
const keyCache = new Map();

/**
 * Derive a 32-byte AES-256-GCM key for a given Firebase UID.
 * Must use the same APP_SALT that is stored in the FINCALC_APP_SALT secret.
 *
 * @param {string} uid     Firebase Auth user.uid
 * @param {string} appSalt Value of the FINCALC_APP_SALT secret
 * @returns {Promise<Buffer>}
 */
async function deriveKey(uid, appSalt) {
  const cacheKey = uid + appSalt;
  if (keyCache.has(cacheKey)) return keyCache.get(cacheKey);

  const input = uid + appSalt; // same string used as both password and salt
  const key = await new Promise((resolve, reject) =>
    crypto.pbkdf2(input, input, 100_000, 32, "sha256", (err, k) =>
      err ? reject(err) : resolve(k)
    )
  );

  keyCache.set(cacheKey, key);
  return key;
}

/**
 * Encrypt a plain JS object.
 * Returns: base64( IV[12] || ciphertext[N] || authTag[16] )
 *
 * @param {object} data   Any JSON-serialisable value
 * @param {Buffer} key    32-byte key from deriveKey()
 * @returns {string}      base64-encoded ciphertext string
 */
function encryptData(data, key) {
  const iv      = crypto.randomBytes(12);
  const cipher  = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = JSON.stringify(data);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag   = cipher.getAuthTag(); // 16 bytes

  // Layout: IV(12) || ciphertext(N) || authTag(16)  — same as browser output
  return Buffer.concat([iv, encrypted, authTag]).toString("base64");
}

/**
 * Decrypt a base64 string produced by encryptData() or by the browser's
 * crypto-utils.jsx encryptData().
 *
 * @param {string} b64 base64-encoded IV || ciphertext || authTag
 * @param {Buffer} key 32-byte key from deriveKey()
 * @returns {object}   The original JSON-serialisable value
 */
function decryptData(b64, key) {
  const buf       = Buffer.from(b64, "base64");
  const iv        = buf.slice(0, 12);
  const authTag   = buf.slice(buf.length - 16);      // last 16 bytes
  const ciphertext = buf.slice(12, buf.length - 16); // middle bytes

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(decrypted.toString("utf8"));
}

module.exports = { deriveKey, encryptData, decryptData };
