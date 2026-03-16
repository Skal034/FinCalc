// ─────────────────────────────────────────────────────────────────────────────
// AUTH CONTEXT  •  /public/auth-context.jsx
//
// Provides:
//   login()     — open Google sign-in popup
//   logout()    — sign out and reset all calculator states to defaults
//   saveStates  — debounced, encrypted Firestore write
//
// Data stored in Firestore:
//   { encryptedStates: "<base64 AES-256-GCM ciphertext>" }
//   The plaintext never leaves the browser unencrypted.
// ─────────────────────────────────────────────────────────────────────────────

import { createContext, useContext, useEffect, useRef, useCallback, useState } from "react";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, googleProvider, db } from "./firebase-config";
import { deriveKey, encryptData, decryptData } from "./crypto-utils";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

// ── Calculator initial states — used by finance-planner to init transient useState ──
export const CALC_DEFAULTS = {
  newTax: {
    salaryMode: "ctc", monthlyBasic: 50000, daP: 55, monthlyTA: 3600, monthlyOther: 0,
    ctc: 1000000, baseP: 50, hraP: 20, empEPFp: 12,
    nps: 0, lta: 0, carEMI: 0, carIns: 0, fuel: 0, addDed: 0,
    empPFp: 12, profTax: 2400, otherCharges: 0,
    optDedBaseP: 0, optDedActualP: 0, bonuses: [], step: 0,
  },
  oldTax: {
    salaryMode: "ctc", monthlyBasic: 50000, daP: 55, monthlyTA: 3600, monthlyOther: 0,
    ctc: 1000000, baseP: 50, hraP: 20, empEPFp: 12,
    rentPaid: 0, isMetro: false,
    sec80C: 0, sec80CCD: 0, sec80CCD2: 0,
    sec80DSelf: 0, sec80DParent: 0, parentAge: "none",
    sec80DD: 0, ddSevere: false, sec80DDB: 0, ddbSenior: false,
    sec80E: 0, sec80U: 0, uSevere: false,
    sec80TTA: 0, sec80EEB: 0, sec80GGA: 0, sec80GGC: 0,
    sec24B: 0, loanType: "selfoccupied", sec80EE: 0, sec80EEA: 0,
    lta: 0, carEMI: 0, carIns: 0, fuel: 0, addDed: 0,
    empPFp: 12, profTax: 2400, otherCharges: 0,
    optDedBaseP: 0, optDedActualP: 0, bonuses: [], step: 0,
  },
  sip: {
    monthlySIP: 10000, stepUp: 0, returnRate: 10, category: "index",
    inflationRate: 5, lumpsum: 0, years: 30,
    extraInvestments: [], extraWithdrawals: [],
  },
  swp: {
    lumpsum: 10000000, monthlyWithdrawal: 30000, stepUp: 10,
    returnRate: 10, inflationRate: 5, years: 30, startDate: "0-2026",
    extraWithdrawals: [], extraInvestments: [],
  },
  loan: {
    loanAmount: 5000000, years: 10, annualRate: 10,
    startDate: "0-2026", extraPayments: [],
  },
  returns: {
    invStartM: 0, invStartY: 2026, invCount: 10, frequency: "Yearly",
    invAmount: 10000, withStartM: 0, withStartY: 2027,
    withFrequency: "Yearly", withCount: 0, withAmount: 0,
    maturityAmount: 120000,
  },
};

// ── Dashboard state — the ONLY thing persisted to Firestore ──────────────────
// newTax / oldTax: single saved instance (or null)
// sip / swp / loan: array of saved instances, up to 10 each
export const DEFAULTS = {
  dashboard: { newTax: null, oldTax: null, sip: [], swp: [], loan: [], expenses: [], yearlyExpenses: [], holdings: { pfBalance: 0, npsBalance: 0, items: [] }, otherIncomes: [], yearlyOtherIncomes: [] },
};

// ─────────────────────────────────────────────────────────────────────────────

export function AuthProvider({ children, onStatesLoaded }) {
  const [user, setUser] = useState(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const saveTimerRef = useRef(null);

  // ── Listen for auth state changes ────────────────────────────────────────
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser ?? null);
      setAuthLoaded(true);

      if (firebaseUser) {
        try {
          const snap = await getDoc(doc(db, "users", firebaseUser.uid));

          if (snap.exists()) {
            const { encryptedStates } = snap.data();

            if (encryptedStates) {
              const key   = await deriveKey(firebaseUser.uid);
              const saved = await decryptData(encryptedStates, key);

              // Validate new format (sip/swp/loan must be arrays).
              // Old-format data (pre-refactor) is gracefully discarded.
              if (Array.isArray(saved.sip)) {
                onStatesLoaded({ ...DEFAULTS.dashboard, ...saved });
                return;
              }
            }
          }
          // No saved doc, wrong format, or no encryptedStates — use defaults
          onStatesLoaded(DEFAULTS.dashboard);
        } catch (err) {
          // Decryption failure — fall back to defaults
          console.error("FinCalc: could not load/decrypt saved states", err);
          onStatesLoaded(DEFAULTS.dashboard);
        }
      } else {
        // Logged out — reset to empty dashboard
        onStatesLoaded(DEFAULTS.dashboard);
      }
    });
    return unsub;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Sign in / sign out ────────────────────────────────────────────────────
  const login  = useCallback(() => signInWithPopup(auth, googleProvider), []);
  const logout = useCallback(() => signOut(auth), []);

  // ── Debounced encrypted Firestore save (dashboard state only) ────────────
  const saveStates = useCallback((dashboardState) => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      try {
        const key             = await deriveKey(currentUser.uid);
        const encryptedStates = await encryptData(dashboardState, key);

        await setDoc(
          doc(db, "users", currentUser.uid),
          { encryptedStates },
          { merge: true }
        );
      } catch (err) {
        console.error("FinCalc: failed to encrypt/save states", err);
      }
    }, 1500);
  }, []);

  return (
    <AuthContext.Provider value={{ user, authLoaded, login, logout, saveStates }}>
      {children}
    </AuthContext.Provider>
  );
}