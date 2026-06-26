// ─────────────────────────────────────────────────────────────────────────────
// FIREBASE CONFIGURATION  •  /public/firebase-config.js
// ─────────────────────────────────────────────────────────────────────────────
// Get these values from:
//   Firebase Console → Project Settings → Your apps → Config
// ─────────────────────────────────────────────────────────────────────────────

import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { getAnalytics } from "firebase/analytics";

const firebaseConfig = {
  apiKey: "AIzaSyAR0u3Pow2IjMUZsVfguc3c9x_jE9IAi_c",
  authDomain: "finappcalc.firebaseapp.com",
  projectId: "finappcalc",
  storageBucket: "finappcalc.firebasestorage.app",
  messagingSenderId: "903154134554",
  appId: "1:903154134554:web:a237c4a7abd9e9f8b3eba3",
  measurementId: "G-XG5CBTZWVC"
};

const app = initializeApp(firebaseConfig);

// ── App Check ─────────────────────────────────────────────────────────────────
// Debug mode is restricted to local dev only (localhost / 127.0.0.1).
// All deployed environments — production AND preview channels — use real
// reCAPTCHA v3 tokens and have App Check enforced.
const isLocalDev =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" ||
   window.location.hostname === "127.0.0.1");

if (isLocalDev) {
  // eslint-disable-next-line no-restricted-globals
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

// Lazy AppCheck init — ReCAPTCHA v3 script load adds 500–1500 ms on cold start,
// and blocking app boot on it delays the passphrase modal. Defer until the first
// API call needs a token; memoised so subsequent calls reuse the same instance.
let _appCheck = null;
export function getAppCheck() {
  if (!_appCheck) {
    _appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider("6LfjiI0sAAAAAIDBeh_rdUEDxXJ1sHc2yinoxvq7"),
      isTokenAutoRefreshEnabled: true,
    });
  }
  return _appCheck;
}

export { app };
export const auth           = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
export const analytics      = getAnalytics(app);