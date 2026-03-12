// src/firebase.js
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// For Firebase JS SDK v7.20.0 and later, measurementId is optional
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
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();
