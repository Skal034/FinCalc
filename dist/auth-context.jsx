// ─────────────────────────────────────────────────────────────────────────────
// AUTH CONTEXT  •  /public/auth-context.jsx
//
// Provides:
//   user        — firebase User object | null (null = logged out) | undefined (loading)
//   login()     — open Google sign-in popup
//   logout()    — sign out and reset all calculator states to defaults
//   saveStates  — debounced Firestore write, call with the full states object
// ─────────────────────────────────────────────────────────────────────────────

import { createContext, useContext, useEffect, useRef, useCallback } from "react";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, googleProvider, db } from "./firebase-config";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

// ── Default states — must stay in sync with finance-planner.jsx ──────────────
export const DEFAULTS = {
  newTax: {
    ctc: 1000000, baseP: 50, hraP: 20, empEPFp: 12,
    nps: 0, lta: 0, carEMI: 0, carIns: 0, fuel: 0, addDed: 0,
    empPFp: 12, profTax: 2400, otherCharges: 0,
    optDedBaseP: 0, optDedActualP: 0, step: 0,
  },
  oldTax: {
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
    optDedBaseP: 0, optDedActualP: 0, step: 0,
  },
  sip: {
    monthlySIP: 10000, stepUp: 0, returnRate: 10,
    inflationRate: 5, lumpsum: 0, years: 30,
    extraInvestments: [], extraWithdrawals: [],
  },
  swp: {
    lumpsum: 10000000, monthlyWithdrawal: 30000, stepUp: 10,
    returnRate: 10, inflationRate: 5, years: 30, startYear: 0,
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

// ─────────────────────────────────────────────────────────────────────────────

export function AuthProvider({ children, onStatesLoaded }) {
  const saveTimerRef = useRef(null);

  // ── Listen for auth state changes ────────────────────────────────────────
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        // Try to load this user's saved states from Firestore
        try {
          const snap = await getDoc(doc(db, "users", firebaseUser.uid));
          if (snap.exists()) {
            const saved = snap.data().states ?? {};
            // Deep-merge: saved data wins, but any missing keys fall back to defaults
            // This ensures new calculator fields added later always have a valid value
            onStatesLoaded({
              newTax:  { ...DEFAULTS.newTax,  ...saved.newTax  },
              oldTax:  { ...DEFAULTS.oldTax,  ...saved.oldTax  },
              sip:     { ...DEFAULTS.sip,     ...saved.sip     },
              swp:     { ...DEFAULTS.swp,     ...saved.swp     },
              loan:    { ...DEFAULTS.loan,    ...saved.loan    },
              returns: { ...DEFAULTS.returns, ...saved.returns },
            });
          }
          // If no saved doc, states remain as current defaults — nothing to do
        } catch (err) {
          console.error("FinCalc: failed to load saved states", err);
        }
      } else {
        // Logged out — restore all calculator states to defaults
        onStatesLoaded(DEFAULTS);
      }
    });
    return unsub;
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps

  // ── Sign in / sign out ────────────────────────────────────────────────────
  const login  = useCallback(() => signInWithPopup(auth, googleProvider), []);
  const logout = useCallback(() => signOut(auth), []);

  // ── Debounced Firestore save ──────────────────────────────────────────────
  // Called from AppInner's useEffect whenever any calculator state changes.
  // Waits 1 s after the last change before actually writing, so rapid slider
  // drags / keystrokes produce a single write rather than hundreds.
  const saveStates = useCallback((states) => {
    if (!auth.currentUser) return;
    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      try {
        await setDoc(
          doc(db, "users", auth.currentUser.uid),
          { states },
          { merge: true }        // merge: true preserves any other top-level fields
        );
      } catch (err) {
        console.error("FinCalc: failed to save states", err);
      }
    }, 1000);
  }, []);

  return (
    <AuthContext.Provider value={{ login, logout, saveStates }}>
      {children}
    </AuthContext.Provider>
  );
}