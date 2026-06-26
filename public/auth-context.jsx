// ─────────────────────────────────────────────────────────────────────────────
// AUTH CONTEXT  •  /public/auth-context.jsx
//
// Provides:
//   login()     — open Google sign-in popup
//   logout()    — sign out and reset all calculator states to defaults
//   saveStates  — debounced save; encrypts client-side before sending to server
//
// End-to-end encryption model:
//   key = PBKDF2(passphrase, uid, 250_000 iter, SHA-256, 32 bytes)
//   The passphrase lives only in memory. The server stores an opaque base64
//   blob and has no access to the key — even the developer cannot decrypt.
//
// Data stored in Firestore:
//   { clientEncryptedData: "<base64 AES-256-GCM ciphertext>" }
// ─────────────────────────────────────────────────────────────────────────────

import { createContext, useContext, useEffect, useRef, useCallback, useState } from "react";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { auth, googleProvider } from "./firebase-config";
import { apiFetch } from "./api";
import { deriveKey, encryptData, decryptData } from "./crypto-utils";
import { logger } from "./logger";
import { AlertTriangle, X } from "lucide-react";

const authLog = logger.child("auth");

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

// ── Current month helpers for default start dates ─────────────────────────────
const _d  = new Date();
const _cm = _d.getMonth();       // 0-indexed current month
const _cy = _d.getFullYear();
const _curMonthStr = `${_cm}-${_cy}`; // e.g. "5-2026" for June 2026

// ── Calculator initial states — used by finance-planner to init transient useState ──
export const CALC_DEFAULTS = {
  newTax: {
    salaryMode: "ctc", monthlyBasic: 50000, daP: 55, monthlyTA: 3600, monthlyOther: 0,
    ctc: 1000000, baseP: 50, hraP: 20, empEPFp: 12,
    nps: 0, lta: 0, carEMI: 0, carIns: 0, fuel: 0, addDed: 0,
    empPFp: 12, profTax: 2400, otherCharges: 0,
    otherPayrollDed: 0, bonuses: [], step: 0,
    vpf: 0, gpf: 0, empNPSSelf: 0, empNPS1B: 0,
  },
  oldTax: {
    salaryMode: "ctc", monthlyBasic: 50000, daP: 55, monthlyTA: 3600, monthlyOther: 0,
    ctc: 1000000, baseP: 50, hraP: 20, empEPFp: 12,
    rentPaid: 0, isMetro: false, govtEmployee: false,
    sec80C: 0, sec80CCD: 0, sec80CCD2: 0,
    sec80DSelf: 0, sec80DParent: 0, parentAge: "none", selfSenior: false,
    sec80DD: 0, ddSevere: false, sec80DDB: 0, ddbSenior: false,
    sec80E: 0, sec80U: 0, uSevere: false,
    sec80TTA: 0, sec80EEB: 0, sec80GGA: 0, sec80GGC: 0,
    sec24B: 0, loanType: "selfoccupied", sec80EE: 0, sec80EEA: 0,
    lta: 0, carEMI: 0, carIns: 0, fuel: 0, addDed: 0,
    empPFp: 12, profTax: 2400, otherCharges: 0,
    optDedBaseP: 0, optDedActualP: 0, bonuses: [], step: 0,
    vpf: 0, gpf: 0, empNPSSelf: 0, empNPS1B: 0,
  },
  sip: {
    mode: "sip", monthlySIP: 10000, stepUp: 0, returnRate: 10, category: "index",
    inflationRate: 5, lumpsum: 0, years: 30, startDate: _curMonthStr,
    compounding: "quarterly", taxSlab: 30,
    schemeCode: null, units: 0,
    extraInvestments: [], extraWithdrawals: [],
  },
  swp: {
    lumpsum: 10000000, monthlyWithdrawal: 30000, stepUp: 10,
    returnRate: 10, inflationRate: 5, years: 30, startDate: _curMonthStr,
    extraWithdrawals: [], extraInvestments: [],
  },
  loan: {
    loanAmount: 5000000, years: 10, annualRate: 10,
    startDate: _curMonthStr, extraPayments: [],
  },
  returns: {
    invStartM: _cm, invStartY: _cy, invCount: 10, frequency: "Yearly",
    invAmount: 10000, withStartM: _cm, withStartY: _cy + 1,
    withFrequency: "Yearly", withCount: 0, withAmount: 0,
    maturityAmount: 120000, policyType: "endowment",
  },
};

// ── Dashboard state — the ONLY thing persisted to Firestore ──────────────────
// newTax / oldTax: single saved instance (or null)
// sip / swp / loan: array of saved instances, up to 10 each
export const DEFAULTS = {
  dashboard: { newTax: null, oldTax: null, sip: [], swp: [], loan: [], policy: [], expenses: [], yearlyExpenses: [], holdings: { items: [], stocks: [] }, otherIncomes: [], yearlyOtherIncomes: [], goals: [], monthlyRecords: [], yearStartMonth: 1, lastRolledOverMonth: null, xp: 0, prevDayXp: 0, xpLog: { date: "", byType: {} }, level: 0, achievements: [], streakDays: 0, lastCheckIn: null, healthScoreHistory: [], aiInsightCount: 0, hasGeneratedReport: false, reportGenCount: 0, reportGenMonth: "", ageGroup: null, riskAppetite: null, watchlist: [] },
};

// ── Schema versioning ─────────────────────────────────────────────────────────
// Increment SCHEMA_VERSION and add a case to migrate() whenever a saved field
// is renamed, moved, split, or its type changes. Adding brand-new fields with
// a default value in DEFAULTS does NOT require a migration — the merge below
// handles that automatically.
const SCHEMA_VERSION = 4;

// Merges saved state with current defaults so new top-level and nested fields
// are always present, then runs any pending migrations in order.
function normalizeState(saved) {
  // Deep-merge known nested objects so new sub-fields get their defaults.
  // Exclude removed v2 static balance fields from the merge so they don't
  // get re-injected from DEFAULTS when loading old encrypted blobs mid-migration.
  const { epfBalance: _e, vpfBalance: _v, gpfBalance: _g, npsBalance: _n, ...savedHoldings } = saved.holdings || {};
  const holdings = {
    ...DEFAULTS.dashboard.holdings,
    ...savedHoldings,
    items: Array.isArray(saved.holdings?.items) ? saved.holdings.items : [],
    stocks: Array.isArray(saved.holdings?.stocks) ? saved.holdings.stocks : [],
  };

  // Shallow-merge top-level, then override nested objects with deep-merged copies
  const merged = {
    ...DEFAULTS.dashboard,
    ...saved,
    holdings,
    goals: Array.isArray(saved.goals) ? saved.goals : [],
  };

  // ── Run migrations in order ───────────────────────────────────────────────
  // Each case transforms the shape for users still on that version.
  // Always fall through (no break) so users skip straight to current version.
  let v = merged.schemaVersion ?? 0;
  while (v < SCHEMA_VERSION) {
    switch (v) {
      case 0:
        // v0 → v1: initial versioned release — no structural changes needed,
        // just stamp the version. Add future migrations as new cases above this.
        break;
      case 1:
        // v1 → v2: pfBalance (old combined PF field) was split into epfBalance +
        // vpfBalance + gpfBalance. If the user hasn't re-entered the split values
        // yet, seed epfBalance from the old field; otherwise discard it.
        if (merged.holdings?.pfBalance) {
          const old = parseFloat(merged.holdings.pfBalance) || 0;
          const alreadySplit = (parseFloat(merged.holdings.epfBalance) || 0)
                             + (parseFloat(merged.holdings.vpfBalance) || 0)
                             + (parseFloat(merged.holdings.gpfBalance) || 0);
          merged.holdings = {
            ...merged.holdings,
            epfBalance: alreadySplit > 0 ? (merged.holdings.epfBalance || 0) : old,
            pfBalance: undefined,
          };
        }
        break;
      case 2: {
        // v2 → v3: epfBalance/vpfBalance/gpfBalance/npsBalance static fields removed.
        // Convert any non-zero balances into RD instrument items in sip[].
        const yr = new Date().getFullYear();
        const mkId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
        const sipSeeds = [...(merged.sip || [])];
        const epfBal = parseFloat(merged.holdings?.epfBalance) || 0;
        const vpfBal = parseFloat(merged.holdings?.vpfBalance) || 0;
        const gpfBal = parseFloat(merged.holdings?.gpfBalance) || 0;
        const npsBal = parseFloat(merged.holdings?.npsBalance) || 0;
        if (epfBal > 0) sipSeeds.push({ id: "__epf_auto__", name: "Salary EPF", mode: "rd", instrumentType: "epf", lumpsum: epfBal, monthlySIP: 0, returnRate: 8.25, compounding: "yearly", startDate: `3-${yr}`, years: merged.holdings?.retirementYears ?? 30, inflationRate: 5, stepUp: 5, taxSlab: 0, savedAt: Date.now() });
        if (npsBal > 0) sipSeeds.push({ id: "__nps_auto__", name: "Salary NPS", mode: "rd", instrumentType: "nps", lumpsum: npsBal, monthlySIP: 0, returnRate: 10, compounding: "yearly", startDate: `3-${yr}`, years: merged.holdings?.retirementYears ?? 30, inflationRate: 5, stepUp: 5, taxSlab: 0, savedAt: Date.now() });
        if (vpfBal > 0) sipSeeds.push({ id: mkId(), name: "VPF", mode: "rd", lumpsum: vpfBal, monthlySIP: 0, returnRate: 8.25, compounding: "yearly", startDate: `3-${yr}`, years: 30, inflationRate: 5, savedAt: Date.now() });
        if (gpfBal > 0) sipSeeds.push({ id: mkId(), name: "GPF", mode: "rd", lumpsum: gpfBal, monthlySIP: 0, returnRate: 8.0,  compounding: "yearly", startDate: `3-${yr}`, years: 30, inflationRate: 5, savedAt: Date.now() });
        merged.sip = sipSeeds;
        if (merged.holdings) {
          const { epfBalance: _e, vpfBalance: _v, gpfBalance: _g, npsBalance: _n, ...restHoldings } = merged.holdings;
          merged.holdings = restHoldings;
        }
        break;
      }
      case 3: {
        // v3 → v4: goal.targetYears → goal.targetDate ("YYYY-M"), goal.yearsToRetirement → goal.retirementDate
        const now3 = new Date();
        merged.goals = (merged.goals || []).map(g => {
          const updated = { ...g };
          if (!g.targetDate && g.targetYears != null) {
            const d = new Date(now3.getFullYear(), now3.getMonth() + Math.round(g.targetYears * 12));
            updated.targetDate = `${d.getFullYear()}-${d.getMonth()}`;
          }
          if (!g.retirementDate && g.yearsToRetirement != null) {
            const d = new Date(now3.getFullYear(), now3.getMonth() + Math.round(g.yearsToRetirement * 12));
            updated.retirementDate = `${d.getFullYear()}-${d.getMonth()}`;
          }
          return updated;
        });
        break;
      }
      default:
        break;
    }
    v++;
  }
  merged.schemaVersion = SCHEMA_VERSION;
  return merged;
}

// ─────────────────────────────────────────────────────────────────────────────

// ── Full-screen loading overlay shown while fetching / decrypting data ────────
function LoadingOverlay({ error, onRetry, onContinue }) {
  const overlayStyle = {
    position: "fixed", inset: 0,
    background: "rgba(0,0,0,0.55)",
    backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)",
    zIndex: 9998,
    display: "flex", alignItems: "center", justifyContent: "center",
  };
  const cardStyle = {
    background: "var(--card-bg)",
    border: "1px solid var(--card-border)",
    borderRadius: "var(--radius-lg)",
    padding: "36px 40px",
    display: "flex", flexDirection: "column", alignItems: "center", gap: 16,
    boxShadow: "0 32px 80px rgba(0,0,0,0.6)",
    animation: "_fc_fadein 0.2s ease",
    maxWidth: 380, width: "calc(100% - 48px)",
    textAlign: "center",
  };

  if (error) {
    return (
      <>
        <style>{`
          @keyframes _fc_spin    { to { transform: rotate(360deg); } }
          @keyframes _fc_fadein  { from{opacity:0;transform:scale(0.92)} to{opacity:1;transform:scale(1)} }
        `}</style>
        <div style={overlayStyle}>
          <div style={cardStyle}>
            <AlertTriangle size={48} color="var(--accent-danger)" />
            <div>
              <div style={{ color: "var(--text-primary)", fontSize: "var(--fs-subheading)", fontWeight: "var(--fw-bold)", marginBottom: 6 }}>
                Could not connect
              </div>
              <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-text)", lineHeight: 1.6 }}>
                Your saved data could not be loaded. Check your internet connection and try again.
              </div>
            </div>
            <div style={{ background: "rgba(var(--accent-danger-rgb),0.08)", border: "1px solid rgba(var(--accent-danger-rgb),0.2)", borderRadius: "var(--radius-md)", padding: "8px 14px", fontSize: "var(--fs-subtext)", color: "var(--accent-danger)", fontWeight: "var(--fw-bold)", width: "100%", wordBreak: "break-word" }}>
              {error}
            </div>
            <button
              onClick={onRetry}
              style={{ width: "100%", padding: "13px 0", borderRadius: "var(--radius-md)", border: "none", background: "linear-gradient(135deg,var(--accent-primary),var(--color-green-dark))", color: "var(--button-text)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: "pointer" }}
            >
              Retry
            </button>
            <button
              onClick={onContinue}
              style={{ width: "100%", padding: "11px 0", borderRadius: "var(--radius-md)", border: "1px solid var(--card-border)", background: "transparent", color: "var(--text-secondary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: "pointer" }}
            >
              Continue without saved data
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <style>{`
        @keyframes _fc_spin    { to { transform: rotate(360deg); } }
        @keyframes _fc_fadein  { from{opacity:0;transform:scale(0.92)} to{opacity:1;transform:scale(1)} }
      `}</style>
      <div style={overlayStyle}>
        <div style={{ ...cardStyle, minWidth: 200, width: "auto" }}>
          <div style={{
            width: 40, height: 40,
            border: "3.5px solid rgba(16,185,129,0.2)",
            borderTopColor: "var(--accent-primary)",
            borderRadius: "50%",
            animation: "_fc_spin 0.75s linear infinite",
          }} />
          <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)" }}>
            Loading your data
          </div>
        </div>
      </div>
    </>
  );
}

// ── Passphrase strength helper ───────────────────────────────────────────────
function passphraseStrength(p) {
  if (!p) return null;
  let s = 0;
  if (p.length >= 8)           s++;
  if (p.length >= 12)          s++;
  if (p.length >= 16)          s++;
  if (/[A-Z]/.test(p))         s++;
  if (/[a-z]/.test(p))         s++;
  if (/[0-9]/.test(p))         s++;
  if (/[^A-Za-z0-9]/.test(p)) s++;
  if (s <= 2) return { label: "Weak",   color: "var(--accent-danger)", pct: 25  };
  if (s <= 4) return { label: "Fair",   color: "var(--color-orange)", pct: 50  };
  if (s <= 5) return { label: "Good",   color: "var(--accent-primary)", pct: 75  };
  return              { label: "Strong", color: "var(--accent-primary)", pct: 100 };
}

// ── Passphrase modal ──────────────────────────────────────────────────────────
function PassphraseModal({ mode, error, hint, onSubmit, onForgot, onLogout }) {
  const [pass,       setPass]       = useState("");
  const [confirm,    setConfirm]    = useState("");
  const [hintVal,    setHintVal]    = useState("");
  const [busy,       setBusy]       = useState(false);
  // Forgot-passphrase confirmation flow
  const [forgotStep, setForgotStep] = useState(null); // null | "warn" | "math"
  const [mathChallenge] = useState(() => {
    const a = Math.floor(Math.random() * 50) + 10;
    const b = Math.floor(Math.random() * 30) + 5;
    return { a, b, answer: a + b };
  });
  const [mathInput, setMathInput] = useState("");

  const isNew = mode === "new" || mode === "migrate";

  // Reset busy spinner when an error is surfaced (wrong passphrase retry)
  useEffect(() => { if (error) setBusy(false); }, [error]);

  const handle = async e => {
    e.preventDefault();
    if (!pass || busy) return;
    setBusy(true);
    await onSubmit(pass, isNew ? confirm : pass, isNew ? hintVal : "");
    // If modal stays mounted (validation error), useEffect above resets busy
  };

  const overlay = { position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center" };
  const card    = { background: "var(--card-bg)", borderRadius: "var(--radius-lg)", padding: "32px 28px", maxWidth: 430, width: "90%", boxShadow: "0 24px 80px rgba(0,0,0,0.7)" };
  const inp     = { display: "block", width: "100%", padding: "12px 14px", marginBottom: 12, borderRadius: "var(--radius-md)", border: "1.5px solid var(--input-border)", background: "var(--input-bg)", color: "var(--text-primary)", fontSize: "var(--fs-text)", outline: "none", boxSizing: "border-box" };

  // ── Forgot step 1: warning ─────────────────────────────────────────────────
  if (forgotStep === "warn") {
    return (
      <div style={overlay}>
        <div style={card}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
            <AlertTriangle size={28} color="var(--accent-danger)" />
            <h2 style={{ color: "var(--accent-danger)", margin: 0, fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)" }}>Permanently delete all data?</h2>
          </div>
          <p style={{ color: "var(--text-primary)", fontSize: "var(--fs-text)", lineHeight: 1.65, margin: "0 0 10px" }}>
            This will <strong>permanently wipe</strong> all your saved financial data from the server — all SIPs, loans, holdings, goals, tax info, and dashboard settings.
          </p>
          <p style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)", lineHeight: 1.6, margin: "0 0 24px" }}>
            This action <strong style={{ color: "var(--accent-danger)" }}>cannot be undone</strong>. There is no backup. Your data is end-to-end encrypted and if you have forgotten your passphrase, it is unrecoverable.
          </p>
          <button
            onClick={() => { setForgotStep("math"); setMathInput(""); }}
            style={{ display: "block", width: "100%", padding: 13, borderRadius: "var(--radius-md)", border: "1.5px solid var(--accent-danger)", background: "rgba(239,68,68,0.08)", color: "var(--accent-danger)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: "pointer", marginBottom: 12 }}
          >
            I understand — continue to verification
          </button>
          <button
            onClick={() => setForgotStep(null)}
            style={{ display: "block", width: "100%", padding: 11, borderRadius: "var(--radius-md)", border: "1.5px solid var(--input-border)", background: "transparent", color: "var(--text-secondary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: "pointer" }}
          >
            Cancel — go back
          </button>
        </div>
      </div>
    );
  }

  // ── Forgot step 2: math challenge ──────────────────────────────────────────
  if (forgotStep === "math") {
    const answered = parseInt(mathInput, 10) === mathChallenge.answer;
    return (
      <div style={overlay}>
        <div style={card}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
            <AlertTriangle size={28} color="var(--accent-danger)" />
            <h2 style={{ color: "var(--accent-danger)", margin: 0, fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)" }}>Verify before deleting</h2>
          </div>
          <p style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)", lineHeight: 1.6, margin: "0 0 20px" }}>
            Solve this to confirm you really want to delete everything. This prevents accidental data loss.
          </p>
          <div style={{ background: "var(--chip-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", padding: "18px 20px", marginBottom: 20, textAlign: "center" }}>
            <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 10 }}>What is</div>
            <div style={{ color: "var(--text-primary)", fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)", letterSpacing: 2 }}>
              {mathChallenge.a} + {mathChallenge.b} = ?
            </div>
          </div>
          <input
            type="number"
            inputMode="numeric"
            placeholder="Type your answer"
            value={mathInput}
            onChange={e => setMathInput(e.target.value)}
            autoFocus
            style={{ ...inp, marginBottom: 16, border: `1.5px solid ${answered ? "var(--color-green)" : "var(--input-border)"}`, textAlign: "center", fontSize: "var(--fs-heading)", fontWeight: "var(--fw-bold)" }}
          />
          <button
            disabled={!answered}
            onClick={onForgot}
            style={{ display: "block", width: "100%", padding: 13, borderRadius: "var(--radius-md)", border: "none", background: answered ? "var(--accent-danger)" : "var(--chip-bg)", color: answered ? "#fff" : "var(--text-muted)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: answered ? "pointer" : "not-allowed", marginBottom: 12, transition: "background 0.2s, color 0.2s" }}
          >
            Delete all my data permanently
          </button>
          <button
            onClick={() => setForgotStep(null)}
            style={{ display: "block", width: "100%", padding: 11, borderRadius: "var(--radius-md)", border: "1.5px solid var(--input-border)", background: "transparent", color: "var(--text-secondary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: "pointer" }}
          >
            Cancel — go back
          </button>
        </div>
      </div>
    );
  }

  // ── Normal passphrase entry ────────────────────────────────────────────────
  return (
    <div style={overlay}>
      <div style={card}>
        <h2 style={{ color: "var(--text-primary)", margin: "0 0 8px", fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)" }}>
          {mode === "existing" ? "Unlock your data" : mode === "migrate" ? "Upgrade to E2E encryption" : "Protect your data"}
        </h2>
        <p style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)", margin: "0 0 20px", lineHeight: 1.6 }}>
          {mode === "existing"
            ? "Enter your passphrase to decrypt your saved financial data."
            : mode === "migrate"
              ? "Your data will now be encrypted on your device before saving. Set a passphrase — only you can decrypt it. If you forget it, your data cannot be recovered."
              : "Your financial data is encrypted on your device before being saved. Choose a passphrase to protect it — it never leaves your browser. If you forget it, your data cannot be recovered."}
        </p>
        {/* Show stored hint in existing mode */}
        {mode === "existing" && hint && (
          <div style={{ background: "var(--chip-bg)", border: "1px solid var(--chip-border)", borderRadius: "var(--radius-md)", padding: "10px 14px", marginBottom: 16 }}>
            <div style={{ color: "var(--accent-primary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 3 }}>Your hint</div>
            <div style={{ color: "var(--text-primary)", fontSize: "var(--fs-text)" }}>{hint}</div>
          </div>
        )}
        <form onSubmit={handle}>
          <input
            type="password"
            placeholder={mode === "existing" ? "Passphrase" : "Choose a passphrase (min. 4 characters)"}
            value={pass}
            onChange={e => setPass(e.target.value)}
            autoFocus
            disabled={busy}
            style={inp}
          />
          {isNew && pass && (() => {
            const st = passphraseStrength(pass);
            return st ? (
              <div style={{ marginTop: -8, marginBottom: 12 }}>
                <div style={{ height: 4, borderRadius: "var(--radius-sm)", background: "var(--chip-bg)", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${st.pct}%`, background: st.color, borderRadius: "var(--radius-sm)", transition: "width 0.3s, background 0.3s" }} />
                </div>
                <div style={{ fontSize: "var(--fs-subtext)", color: st.color, fontWeight: "var(--fw-bold)", marginTop: 4 }}>{st.label}</div>
              </div>
            ) : null;
          })()}
          {isNew && (
            <>
              <input
                type="password"
                placeholder="Confirm passphrase"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                disabled={busy}
                style={inp}
              />
              <input
                type="text"
                placeholder="Hint to jog your memory (optional, stored unencrypted)"
                value={hintVal}
                onChange={e => setHintVal(e.target.value.slice(0, 200))}
                disabled={busy}
                style={{ ...inp, color: hintVal ? "var(--text-primary)" : undefined }}
              />
            </>
          )}
          {error && <p style={{ color: "var(--accent-danger)", fontSize: "var(--fs-text)", margin: "0 0 12px" }}>{error}</p>}
          <button
            type="submit"
            disabled={busy}
            style={{ display: "block", width: "100%", padding: 13, borderRadius: "var(--radius-md)", border: "none", background: "var(--accent-primary)", color: "var(--button-text)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)", cursor: busy ? "not-allowed" : "pointer", opacity: busy ? 0.7 : 1, marginBottom: onForgot ? 14 : 0 }}
          >
            {busy ? "Processing…" : mode === "existing" ? "Unlock" : "Set Passphrase & Continue"}
          </button>
        </form>
        {onForgot && (
          <button
            onClick={() => setForgotStep("warn")}
            style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: "var(--fs-text)", cursor: "pointer", textDecoration: "underline", padding: 0 }}
          >
            Forgot passphrase? Delete all saved data and start fresh
          </button>
        )}
        {onLogout && (
          <button
            onClick={onLogout}
            style={{ background: "none", border: "none", color: "var(--text-faint)", fontSize: "var(--fs-text)", cursor: "pointer", textDecoration: "underline", padding: 0, marginTop: 8, display: "block" }}
          >
            Sign out
          </button>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

export function AuthProvider({ children, onStatesLoaded }) {
  const [user,        setUser]        = useState(null);
  const [authLoaded,  setAuthLoaded]  = useState(false);
  const [cryptoPhase, setCryptoPhase] = useState(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [isAdmin,       setIsAdmin]       = useState(false);
  const [isPro,         setIsPro]         = useState(false);
  const [proExpiresAt,  setProExpiresAt]  = useState(null); // ISO string or null
  const [proPlan,       setProPlan]       = useState(null); // { pricePaise, priceINR, durationDays }
  const [limits,        setLimits]        = useState(null); // null → admin bypass (Infinity for all caps)
  const [tierLimits,    setTierLimits]    = useState(null); // { free: {...}, pro: {...} } — for plan comparison page
  const [constants,     setConstants]     = useState(null); // financial constants from /api/me
  const [usage,       setUsage]       = useState(null); // { sip, loan, swp, policy, goal, stock, crypto, reports } — set by Dashboard
  const [saveError,   setSaveError]   = useState(null); // shown as transient toast
  const [loadError,   setLoadError]   = useState(null); // shown inside the loading overlay
  const saveErrTimer = useRef(null);
  // cryptoPhase: null | { mode: "new"|"existing", pendingData: null|any, error: null|string, hint: null|string }

  const encKey         = useRef(null); // in-memory CryptoKey; never persisted anywhere
  const hintRef        = useRef(null); // plain-text hint stored for round-trips
  const saveTimerRef   = useRef(null);
  const userRef        = useRef(null);
  const onLoadedRef    = useRef(onStatesLoaded);
  useEffect(() => { onLoadedRef.current = onStatesLoaded; }, [onStatesLoaded]);

  // ── Passphrase submission handler ─────────────────────────────────────────
  const handlePassphraseSubmit = async (pass, confirm, hint) => {
    const uid = userRef.current?.uid;
    if (!uid || !cryptoPhase) return;
    const { mode, pendingData } = cryptoPhase;

    if (mode !== "existing") {
      if (pass.length < 8) {
        setCryptoPhase(p => ({ ...p, error: "Passphrase must be at least 8 characters" }));
        return;
      }
      if (pass !== confirm) {
        setCryptoPhase(p => ({ ...p, error: "Passphrases do not match" }));
        return;
      }
    }

    try {
      const key = await deriveKey(uid, pass);

      if (mode === "existing") {
        // decryptData throws DOMException on wrong key — caught below
        const state = await decryptData(pendingData, key);
        encKey.current = key;
        hintRef.current = cryptoPhase.hint ?? null;
        setCryptoPhase(null);
        onLoadedRef.current(normalizeState(state));
        setDataLoading(false);
      } else {
        encKey.current = key;
        hintRef.current = hint || null;
        setCryptoPhase(null);
        onLoadedRef.current(pendingData ? normalizeState(pendingData) : { ...DEFAULTS.dashboard });
        setDataLoading(false);
        // New user: encrypt defaults and save immediately with chosen hint
        if (mode === "new") {
          try {
            const dataToEncrypt = DEFAULTS.dashboard;
            const blob = await encryptData(dataToEncrypt, key);
            const payload = { clientEncryptedData: blob };
            if (hint) payload.passphraseHint = hint;
            await apiFetch("/api/state", payload);
          } catch (saveErr) {
            authLog.error("initial save failed", saveErr.message);
          }
        }
      }
    } catch {
      setCryptoPhase(p => ({
        ...p,
        error: mode === "existing"
          ? "Wrong passphrase — please try again"
          : "Could not process passphrase. Please try again.",
      }));
    }
  };

  // ── Forgot passphrase: wipe server data and restart as new user ───────────
  const handleForgotPassphrase = async () => {
    try { await apiFetch("/api/state/reset", {}); } catch {}
    setCryptoPhase({ mode: "new", pendingData: null, error: null });
  };

  // ── Fetch /api/state and transition to the appropriate crypto phase ──────
  // Extracted so it can be called both on login and from the retry button.
  // All dependencies are stable (state setters, refs, module imports).
  const loadUserState = useCallback(async () => {
    if (!userRef.current) return;
    setDataLoading(true);
    setLoadError(null);
    // Fire both requests in parallel — they're independent and the sequential
    // wait was adding ~1–2 s before the passphrase modal could render.
    const mePromise    = apiFetch("/api/me");
    const statePromise = apiFetch("/api/state");
    // Suppress unhandled-rejection warning if /api/me throws before we await this;
    // the real error will surface when the second try-block awaits it.
    statePromise.catch(() => {});
    try {
      const me = await mePromise;
      const admin = !!me?.isAdmin;
      setIsAdmin(admin);
      setIsPro(admin || !!me?.isPro); // admin always implies pro
      setProExpiresAt(me?.proExpiresAt ?? null);
      setProPlan(me?.proPlan ?? null);
      setLimits(me?.limits ?? null);
      setTierLimits(me?.tierLimits ?? null);
      setConstants(me?.constants ?? null);
      // Config-version check — reload if server limits/constants changed
      if (me?.configVersion != null) {
        const cached = localStorage.getItem("fc_config_version");
        if (cached != null && cached !== String(me.configVersion)) {
          localStorage.setItem("fc_config_version", String(me.configVersion));
          window.location.reload();
          return;
        }
        localStorage.setItem("fc_config_version", String(me.configVersion));
      }
    } catch (err) {
      authLog.error("/api/me failed:", err.message);
      setDataLoading(false);
      setLoadError("Could not load account info. Please check your connection and retry.");
      return;
    }
    try {
      const snap = await statePromise;
      if (!snap) {
        setCryptoPhase({ mode: "new", pendingData: null, error: null });
      } else if (snap.clientEncryptedData) {
        setCryptoPhase({ mode: "existing", pendingData: snap.clientEncryptedData, hint: snap.passphraseHint || null, error: null });
      } else {
        setCryptoPhase({ mode: "new", pendingData: null, hint: null, error: null });
      }
    } catch (err) {
      authLog.error("could not load saved states", err.message);
      setDataLoading(false);
      setLoadError(err.message || "Network error — please check your connection");
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── "Continue without saved data" — lets the user proceed offline ─────────
  const handleContinueOffline = useCallback(() => {
    setLoadError(null);
    setDataLoading(false);
    onLoadedRef.current({ ...DEFAULTS.dashboard });
  }, []);

  // ── Listen for auth state changes ────────────────────────────────────────
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser ?? null);
      userRef.current = firebaseUser ?? null;
      setAuthLoaded(true);

      if (firebaseUser) {
        await loadUserState();
      } else {
        // Logged out — clear key from memory and reset
        encKey.current = null;
        hintRef.current = null;
        setCryptoPhase(null);
        setIsAdmin(false);
        setIsPro(false);
        setLimits(null);
        setUsage(null);
        setLoadError(null);
        onLoadedRef.current(DEFAULTS.dashboard);
      }
    });
    return unsub;
  }, [loadUserState]);

  // ── Refresh pro status without full page reload (called after payment) ───
  const refreshProStatus = useCallback(async () => {
    if (!userRef.current) return;
    try {
      const me = await apiFetch("/api/me?nocache=1");
      const admin = !!me?.isAdmin;
      setIsAdmin(admin);
      setIsPro(admin || !!me?.isPro);
      setProExpiresAt(me?.proExpiresAt ?? null);
      setProPlan(me?.proPlan ?? null);
      setLimits(me?.limits ?? null);
      setTierLimits(me?.tierLimits ?? null);
      setConstants(me?.constants ?? null);
    } catch {}
  }, []);

  // ── Sign in / sign out ────────────────────────────────────────────────────
  const login  = useCallback(() => signInWithPopup(auth, googleProvider), []);
  const logout = useCallback(() => signOut(auth), []);

  // ── Debounced client-side-encrypted save ──────────────────────────────────
  const showSaveError = useCallback((msg) => {
    setSaveError(msg);
    clearTimeout(saveErrTimer.current);
    saveErrTimer.current = setTimeout(() => setSaveError(null), 6000);
  }, []);

  const saveStates = useCallback((dashboardState) => {
    if (!auth.currentUser || !encKey.current) return;
    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      try {
        const clientEncryptedData = await encryptData(dashboardState, encKey.current);
        const payload = { clientEncryptedData };
        if (hintRef.current) payload.passphraseHint = hintRef.current;
        await apiFetch("/api/state", payload);
        authLog.debug("state saved successfully");
      } catch (err) {
        authLog.error("failed to save states", err.message);
        showSaveError("Could not save your data — check your connection and try again");
      }
    }, 1500);
  }, [showSaveError]);

  return (
    <AuthContext.Provider value={{ user, authLoaded, login, logout, saveStates, isAdmin, isPro, proExpiresAt, proPlan, limits, tierLimits, constants, usage, setUsage, dataLoading, refreshProStatus }}>
      {(!authLoaded || (dataLoading && !cryptoPhase) || !!loadError) && (
        <LoadingOverlay
          error={loadError}
          onRetry={loadUserState}
          onContinue={handleContinueOffline}
        />
      )}
      {cryptoPhase && (
        <PassphraseModal
          mode={cryptoPhase.mode}
          error={cryptoPhase.error ?? null}
          hint={cryptoPhase.hint ?? null}
          onSubmit={handlePassphraseSubmit}
          onForgot={cryptoPhase.mode === "existing" ? handleForgotPassphrase : null}
          onLogout={cryptoPhase.mode === "existing" ? () => signOut(auth) : null}
        />
      )}
      {saveError && (
        <div style={{
          position:"fixed", bottom:24, left:"50%", transform:"translateX(-50%)",
          background: "rgba(var(--accent-danger-rgb),0.95)", color: "var(--button-text)", borderRadius: "var(--radius-md)",
          padding:"12px 20px", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
          boxShadow:"0 8px 32px rgba(0,0,0,0.35)", zIndex:9999,
          display:"flex", alignItems:"center", gap:10, maxWidth:"90vw",
          animation:"_fincalc_fadein 0.2s ease",
        }}>
          <AlertTriangle size={16} />
          <span>{saveError}</span>
          <button
            onClick={() => setSaveError(null)}
            style={{ background:"none", border:"none", color:"rgba(255,255,255,0.7)", cursor:"pointer", fontSize: "var(--fs-subheading)", lineHeight:1, padding:"0 0 0 6px" }}
          ><X size={18} /></button>
        </div>
      )}
      {children}
    </AuthContext.Provider>
  );
}