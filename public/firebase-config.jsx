// ─────────────────────────────────────────────────────────────────────────────
// FIREBASE CONFIGURATION  •  /public/firebase-config.js
// ─────────────────────────────────────────────────────────────────────────────
// Get these values from:
//   Firebase Console → Project Settings → Your apps → Config
// ─────────────────────────────────────────────────────────────────────────────

import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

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

export { app };
export const auth            = getAuth(app);
export const googleProvider  = new GoogleAuthProvider();
export const db              = getFirestore(app);