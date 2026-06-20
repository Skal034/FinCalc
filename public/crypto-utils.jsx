// ─────────────────────────────────────────────────────────────────────────────
// CLIENT-SIDE CRYPTO  •  public/crypto-utils.jsx
//
// AES-256-GCM encryption using the browser's Web Crypto API.
// All operations happen entirely in the browser — the derived key and the
// plaintext NEVER leave the client.
//
// Key derivation:
//   key = PBKDF2(passphrase, uid, N iter, SHA-256, 32 bytes)
//   The uid acts as a per-user salt so identical passphrases on different
//   accounts produce different keys.
//
// Iteration count is currently 600,000 (OWASP 2026 guidance for PBKDF2-SHA256).
// Older blobs were encrypted at 250,000 iterations — decryptData transparently
// tries the legacy iteration count as a fallback, and re-saving the data uses
// the current count, so existing users migrate silently on their next write.
//
// Wire format:  base64( IV[12] || ciphertext+authTag[N+16] )
// ─────────────────────────────────────────────────────────────────────────────

const PBKDF2_ITER_CURRENT = 600_000;
const PBKDF2_ITER_LEGACY  = 250_000;

async function deriveOneKey(uid, passphrase, iterations) {
  const raw  = new TextEncoder().encode(passphrase);
  const salt = new TextEncoder().encode(uid);
  const base = await crypto.subtle.importKey("raw", raw, "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,          // non-exportable — key never leaves memory
    ["encrypt", "decrypt"]
  );
}

/**
 * Derive both the current and legacy AES-256-GCM keys for this uid+passphrase.
 * Returns an object so decryptData can transparently try both. The keys are
 * non-exportable CryptoKey instances — they never leave memory.
 *
 * @param {string} uid        Firebase Auth user.uid (salt)
 * @param {string} passphrase User-controlled secret — never sent to server
 * @returns {Promise<{ current: CryptoKey, legacy: CryptoKey }>}
 */
export async function deriveKey(uid, passphrase) {
  const [current, legacy] = await Promise.all([
    deriveOneKey(uid, passphrase, PBKDF2_ITER_CURRENT),
    deriveOneKey(uid, passphrase, PBKDF2_ITER_LEGACY),
  ]);
  return { current, legacy };
}

/**
 * Encrypt any JSON-serialisable value with AES-256-GCM using the CURRENT key.
 * Returns: base64( IV[12] || ciphertext+authTag[N+16] )
 *
 * @param {*}      data    Any JSON-serialisable value
 * @param {object} keyObj  From deriveKey() — { current, legacy }
 * @returns {Promise<string>} base64 ciphertext
 */
export async function encryptData(data, keyObj) {
  const iv        = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const cipher    = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, keyObj.current, plaintext);
  const combined  = new Uint8Array(12 + cipher.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipher), 12);
  // Avoid call-stack overflow for large buffers by chunking
  let str = "";
  for (let i = 0; i < combined.length; i++) str += String.fromCharCode(combined[i]);
  return btoa(str);
}

/**
 * Decrypt a base64 string. Tries the current key first; on failure, falls back
 * to the legacy key so blobs encrypted under the old iteration count still
 * decrypt. Throws DOMException (OperationError) only if BOTH keys fail.
 *
 * @param {string} b64     base64-encoded IV || ciphertext+authTag
 * @param {object} keyObj  From deriveKey() — { current, legacy }
 * @returns {Promise<*>}   The original value
 */
export async function decryptData(b64, keyObj) {
  const bytes      = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const iv         = bytes.slice(0, 12);
  const ciphertext = bytes.slice(12);
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, keyObj.current, ciphertext);
    return JSON.parse(new TextDecoder().decode(plain));
  } catch (eCurrent) {
    // Try legacy iteration count for blobs encrypted before the PBKDF2 upgrade
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, keyObj.legacy, ciphertext);
    return JSON.parse(new TextDecoder().decode(plain));
  }
}
