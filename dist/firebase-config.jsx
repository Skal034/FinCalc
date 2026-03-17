// ─────────────────────────────────────────────────────────────────────────────
// FIREBASE CONFIGURATION  •  /public/firebase-config.js
// ─────────────────────────────────────────────────────────────────────────────
// Get these values from:
//   Firebase Console → Project Settings → Your apps → Config
// ─────────────────────────────────────────────────────────────────────────────

import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";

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
// In dev / preview channels: enable debug mode so App Check tokens are accepted.
// Open the browser console — a debug token will be printed. Copy it and register
// it once at: Firebase Console → App Check → Apps → {your app} → Manage debug tokens
//
// In production (finappcalc.web.app or custom domain): swap the reCAPTCHA site
// key below with the one from Firebase Console → App Check → Apps → reCAPTCHA v3.
const isProd =
  typeof window !== "undefined" &&
  window.location.hostname === "finappcalc.web.app";

if (!isProd) {
  // eslint-disable-next-line no-restricted-globals
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

initializeAppCheck(app, {
  provider: new ReCaptchaV3Provider(
    // Replace with your reCAPTCHA v3 site key from Firebase Console → App Check
    // Until then this is used as a placeholder — debug mode handles non-prod.
    isProd
      ? "6LfjiI0sAAAAAIDBeh_rdUEDxXJ1sHc2yinoxvq7"
      : "6LfjiI0sAAAAAIDBeh_rdUEDxXJ1sHc2yinoxvq7"
  ),
  isTokenAutoRefreshEnabled: true,
});

export { app };
export const auth            = getAuth(app);
export const googleProvider  = new GoogleAuthProvider();
export const db              = getFirestore(app);