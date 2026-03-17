// ─────────────────────────────────────────────────────────────────────────────
// CLIENT-SIDE CRYPTO  •  public/crypto-utils.jsx
//
// AES-256-GCM encryption using the browser's Web Crypto API.
// All operations happen entirely in the browser — the derived key and the
// plaintext NEVER leave the client.
//
// Key derivation:
//   key = PBKDF2(passphrase, uid, 250_000 iter, SHA-256, 32 bytes)
//   The uid acts as a per-user salt so identical passphrases on different
//   accounts produce different keys.
//
// Wire format:  base64( IV[12] || ciphertext+authTag[N+16] )
// ─────────────────────────────────────────────────────────────────────────────

const PBKDF2_ITER = 250_000;

/**
 * Derive a non-exportable AES-256-GCM CryptoKey from a user passphrase
 * and their Firebase UID. The key exists only in memory.
 *
 * @param {string} uid        Firebase Auth user.uid (salt)
 * @param {string} passphrase User-controlled secret — never sent to server
 * @returns {Promise<CryptoKey>}
 */
export async function deriveKey(uid, passphrase) {
  const raw  = new TextEncoder().encode(passphrase);
  const salt = new TextEncoder().encode(uid);
  const base = await crypto.subtle.importKey("raw", raw, "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITER, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,          // non-exportable — key never leaves memory
    ["encrypt", "decrypt"]
  );
}

/**
 * Encrypt any JSON-serialisable value with AES-256-GCM.
 * Returns: base64( IV[12] || ciphertext+authTag[N+16] )
 *
 * @param {*}         data  Any JSON-serialisable value
 * @param {CryptoKey} key   From deriveKey()
 * @returns {Promise<string>} base64 ciphertext
 */
export async function encryptData(data, key) {
  const iv        = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const cipher    = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
  const combined  = new Uint8Array(12 + cipher.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipher), 12);
  // Avoid call-stack overflow for large buffers by chunking
  let str = "";
  for (let i = 0; i < combined.length; i++) str += String.fromCharCode(combined[i]);
  return btoa(str);
}

/**
 * Decrypt a base64 string produced by encryptData().
 * Throws DOMException (OperationError) if the key is wrong.
 *
 * @param {string}     b64  base64-encoded IV || ciphertext+authTag
 * @param {CryptoKey}  key  From deriveKey()
 * @returns {Promise<*>}    The original value
 */
export async function decryptData(b64, key) {
  const bytes      = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const iv         = bytes.slice(0, 12);
  const ciphertext = bytes.slice(12);
  const plain      = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return JSON.parse(new TextDecoder().decode(plain));
}
