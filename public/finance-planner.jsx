import { useState, useEffect, useRef, useCallback } from "react";
import { Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import { useAuth } from "./auth-context";
import NewTaxCalculator from "./new-tax-calculator";
import OldTaxCalculator from "./old-tax-calculator";
import SIPCalculator from "./sip-calculator";
import SWPCalculator from "./swp-calculator";
import LoanCalculator from "./loan-calculator";
import ReturnsCalculator from "./returns-calculator";

// ── Global Font Configuration ─────────────────────────────────────────────────
// Change this value to update the font across the entire website
const FONT = "'Inter', sans-serif";

const THEME_STYLE = `
  /* ── Dark theme (default) ────────────────────────────────────────────── */
  :root, [data-theme="dark"] {
    --app-bg:          linear-gradient(160deg, #0f0c29, #1a1a40, #24243e);
    --header-bg:       #000000;
    --card-bg:         rgba(255,255,255,0.15);
    --card-bg-subtle:  rgba(255,255,255,0.03);
    --card-bg-hover:   rgba(255,255,255,0.09);
    --card-border:     rgba(255,255,255,0.08);
    --card-border-hover: rgba(255,255,255,0.18);
    --chip-bg:         rgba(255,255,255,0.07);
    --chip-border:     rgba(255,255,255,0.12);
    --input-bg:        rgba(255,255,255,0.06);
    --input-border:    rgba(255,255,255,0.1);
    --row-border:      rgba(255,255,255,0.07);
    --row-stripe:      rgba(255,255,255,0.02);
    --grid-stroke:     rgba(255,255,255,0.05);
    --refline-stroke:  rgba(255,255,255,0.15);
    --tooltip-bg:      #1e293b;
    --text-primary:    #f1f5f9;
    --text-heading:    #e2e8f0;
    --text-secondary:  #94a3b8;
    --text-muted:      #64748b;
    --text-faint:      #475569;
    --text-disabled:   #334155;
  }
  /* ── Light theme ─────────────────────────────────────────────────────── */
  [data-theme="light"] {
    --app-bg:          linear-gradient(160deg, #f0f4f8, #e8eef5, #dde6f0);
    --header-bg:       rgba(255,255,255,0.97);
    --card-bg:         rgba(255,255,255,0.82);
    --card-bg-subtle:  rgba(0,0,0,0.03);
    --card-bg-hover:   rgba(255,255,255,0.97);
    --card-border:     rgba(0,0,0,0.1);
    --card-border-hover: rgba(0,0,0,0.2);
    --chip-bg:         rgba(0,0,0,0.06);
    --chip-border:     rgba(0,0,0,0.1);
    --input-bg:        rgba(0,0,0,0.04);
    --input-border:    rgba(0,0,0,0.15);
    --row-border:      rgba(0,0,0,0.07);
    --row-stripe:      rgba(0,0,0,0.025);
    --grid-stroke:     rgba(0,0,0,0.08);
    --refline-stroke:  rgba(0,0,0,0.15);
    --tooltip-bg:      #ffffff;
    --text-primary:    #0f172a;
    --text-heading:    #1e293b;
    --text-secondary:  #475569;
    --text-muted:      #64748b;
    --text-faint:      #94a3b8;
    --text-disabled:   #94a3b8;
  }
  /* ── Light mode: native input/select colour scheme ───────────────────── */
  [data-theme="light"] input,
  [data-theme="light"] select,
  [data-theme="light"] textarea {
    color-scheme: light;
  }
  [data-theme="light"] input::placeholder {
    color: #94a3b8;
  }
  /* ── Header backdrop in light mode ───────────────────────────────────── */
  [data-theme="light"] [data-header] {
    box-shadow: 0 1px 12px rgba(0,0,0,0.08);
  }
`;

// ══════════════════════════════════════════════════════════════════════════════
// LANDING PAGE
// ══════════════════════════════════════════════════════════════════════════════
const CALCULATORS = [
  { id:"new-tax",  title:"Salary Calculator",     subtitle:"New Tax Regime",  description:"Evaluate your net salary under the simplified new tax slabs introduced in the Union Budget.",         gradient:"linear-gradient(135deg, #0ea5e9 0%, #06b6d4 100%)", shadow:"rgba(14,165,233,0.35)", tagColor:"#e0f2fe", tagText:"#0369a1", icon:"calculator"  },
  { id:"old-tax",  title:"Salary Calculator",     subtitle:"Old Tax Regime",  description:"Compute your take-home salary with deductions under the classic 80C, HRA, and other exemptions.",   gradient:"linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)", shadow:"rgba(99,102,241,0.35)", tagColor:"#ede9fe", tagText:"#6d28d9", icon:"calculator"  },
  { id:"sip",      title:"Investment Calculator", subtitle:"SIP",             description:"Project the future value of your Systematic Investment Plan with compounding growth over time.",      gradient:"linear-gradient(135deg, #10b981 0%, #059669 100%)", shadow:"rgba(16,185,129,0.35)", tagColor:"#d1fae5", tagText:"#065f46", icon:"trending-up" },
  { id:"loan",     title:"Loan & EMI Calculator", subtitle:"",                description:"Break down your monthly EMI, total interest paid, and full repayment schedule for any loan.",         gradient:"linear-gradient(135deg, #ef4444 0%, #f43f5e 100%)", shadow:"rgba(239,68,68,0.35)",  tagColor:"#fee2e2", tagText:"#991b1b", icon:"home"       },
  { id:"swp",      title:"Investment Calculator", subtitle:"SWP",             description:"Plan your Systematic Withdrawal Plan — know how long your corpus lasts with regular payouts.",       gradient:"linear-gradient(135deg, #f59e0b 0%, #f97316 100%)", shadow:"rgba(245,158,11,0.35)", tagColor:"#fef3c7", tagText:"#92400e", icon:"wallet"     },
  { id:"returns",  title:"Returns Calculator",    subtitle:"",                description:"Calculate your XIRR across any mix of periodic investments, withdrawals, and a final maturity value.",gradient:"linear-gradient(135deg, #ec4899 0%, #a855f7 100%)", shadow:"rgba(236,72,153,0.35)", tagColor:"#fce7f3", tagText:"#9d174d", icon:"percent" },
];

const LP_ICONS = {
  "calculator":  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><rect x="2" y="5" width="20" height="16" rx="2" ry="2"/><path d="M8 9h8M8 13h8M8 17h4"/><line x1="16" y1="9" x2="16" y2="17"/></svg>,
  "trending-up": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>,
  "wallet":      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><path d="M1 10h22"/><circle cx="17" cy="15" r="1"/></svg>,
  "home":        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
  "percent":     <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M18 6L6 18"/></svg>,
};

function LandingPage({ onNavigate, lightMode, setLightMode, onSignOut }) {
  const [hovered, setHovered] = useState(null);
  const { user, authLoading, signIn } = useAuth();
  const PILL = {
    display:"flex", alignItems:"center", gap:8,
    background:"var(--card-bg)", border:"1px solid var(--card-border)",
    borderRadius:999, padding:"8px 16px", cursor:"pointer",
    fontSize:13, fontWeight:700, color:"var(--text-secondary)",
    backdropFilter:"blur(12px)", WebkitBackdropFilter:"blur(12px)",
    boxShadow:"0 2px 16px rgba(0,0,0,0.25)", transition:"all 0.22s ease",
  };
  return (
    <div style={{ minHeight:"100vh", background:"var(--app-bg)", fontFamily:FONT, padding:"0 0 60px" }}>

      {/* ── Top-right controls: Auth + Theme ────────────────────────── */}
      <div style={{ position:"fixed", top:16, right:20, zIndex:300, display:"flex", alignItems:"center", gap:10 }}>
        {!authLoading && (
          user ? (
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <div style={{ ...PILL, cursor:"default", paddingRight:12 }}>
                <img src={user.photoURL} alt="" style={{ width:24, height:24, borderRadius:"50%", flexShrink:0 }} />
                <span style={{ maxWidth:120, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                  {user.displayName?.split(" ")[0]}
                </span>
              </div>
              <button onClick={onSignOut} style={{ ...PILL, color:"#ef4444", borderColor:"rgba(239,68,68,0.3)" }}>
                Sign out
              </button>
            </div>
          ) : (
            <button onClick={signIn} style={{ ...PILL }}>
              <svg width="16" height="16" viewBox="0 0 24 24" style={{ flexShrink:0 }}>
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Sign in with Google
            </button>
          )
        )}
        <button
          onClick={() => setLightMode(m => !m)}
          title={lightMode ? "Switch to Dark Mode" : "Switch to Light Mode"}
          style={PILL}>
          <span style={{ fontSize:16, lineHeight:1 }}>{lightMode ? "☀️" : "🌙"}</span>
          <span>{lightMode ? "Light" : "Dark"}</span>
        </button>
      </div>
      <div style={{ textAlign:"center", padding:"60px 24px 40px" }}>
        <div style={{ display:"inline-flex", alignItems:"center", gap:10, background:"var(--chip-bg)", border:"1px solid var(--chip-border)", borderRadius:999, padding:"6px 18px 8px", marginBottom:24 }}>
          <img 
                src="FINCALC_dark.png"
                alt="FinCalc Logo" 
                style={{ height: "50px", width: "auto", display: "block" }} 
          />
        </div>
        <h1 style={{ margin:"0 0 0px", fontSize:"clamp(1rem,5vw,1.5rem)", fontWeight:800, color:"var(--text-primary)", lineHeight:1.15, letterSpacing:-1 }}>
          Your Financial Toolkit,<br />
          <span style={{ background:"linear-gradient(90deg, #818cf8, #c084fc, #f472b6)", WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent" }}>All in One Place</span>
        </h1>
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap:24, maxWidth:1100, margin:"0 auto", padding:"0 24px" }}>
        {CALCULATORS.map(calc => {
          const isHov = hovered === calc.id;
          return (
            <div key={calc.id}
              onClick={() => onNavigate(calc.id)}
              onMouseEnter={() => setHovered(calc.id)}
              onMouseLeave={() => setHovered(null)}
              style={{ background:isHov?"var(--card-bg-hover)":"var(--card-bg)", border:`1.5px solid ${isHov?"var(--card-border-hover)":"var(--card-border)"}`, borderRadius:20, padding:"28px 28px 24px", transition:"all 0.25s cubic-bezier(.4,0,.2,1)", transform:isHov?"translateY(-6px)":"translateY(0)", boxShadow:isHov?`0 20px 48px ${calc.shadow}`:"0 2px 12px rgba(0,0,0,0.2)", cursor:"pointer", position:"relative", overflow:"hidden" }}>
              <div style={{ position:"absolute", top:-40, right:-40, width:140, height:140, background:calc.gradient, borderRadius:"50%", opacity:isHov?0.18:0.08, filter:"blur(32px)", transition:"opacity 0.3s", pointerEvents:"none" }} />
              <div style={{ width:62, height:62, borderRadius:16, background:calc.gradient, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", marginBottom:20, boxShadow:`0 8px 24px ${calc.shadow}`, transition:"transform 0.25s", transform:isHov?"scale(1.08)":"scale(1)" }}>
                {LP_ICONS[calc.icon]}
              </div>
              <h2 style={{ margin:"0 0 2px", color:"var(--text-primary)", fontSize:"1.15rem", fontWeight:700 }}>{calc.title}</h2>
              {calc.subtitle && <div style={{ background:calc.gradient, WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent", fontWeight:700, fontSize:"0.95rem", marginBottom:6 }}>{calc.subtitle}</div>}
              <p style={{ color:"var(--text-secondary)", fontSize:"0.88rem", lineHeight:1.65, margin:"8px 0 20px" }}>{calc.description}</p>
              <div style={{ display:"inline-flex", alignItems:"center", gap:8, background:calc.gradient, borderRadius:10, padding:"9px 18px" }}>
                <span style={{ color:"#fff", fontSize:12, fontWeight:700 }}>Open Calculator →</span>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ textAlign:"center", marginTop:56, color:"var(--text-disabled)", fontSize:13 }}>
        Built with ❤️ · Personal Finance Planner · {new Date().getFullYear()}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// ROOT ROUTER
// ══════════════════════════════════════════════════════════════════════════════
// ── Default states (also used to reset on sign-out) ──────────────────────────
const DEFAULT_NEW_TAX = {
  ctc: 1000000, baseP: 50, hraP: 20, empEPFp: 12,
  nps: 0, lta: 0, carEMI: 0, carIns: 0, fuel: 0, addDed: 0,
  empPFp: 12, profTax: 2400, otherCharges: 0, optDedBaseP: 0, optDedActualP: 0,
  step: 0,
};
const DEFAULT_OLD_TAX = {
  ctc:1000000, baseP:50, hraP:20, empEPFp:12,
  rentPaid:0, isMetro:false,
  sec80C:0, sec80CCD:0, sec80CCD2:0,
  sec80DSelf:0, sec80DParent:0, parentAge:"none",
  sec80DD:0, ddSevere:false,
  sec80DDB:0, ddbSenior:false,
  sec80E:0,
  sec80U:0, uSevere:false,
  sec80TTA:0, sec80EEB:0, sec80GGA:0, sec80GGC:0,
  sec24B:0, loanType:"selfoccupied",
  sec80EE:0, sec80EEA:0,
  lta:0, carEMI:0, carIns:0, fuel:0, addDed:0,
  empPFp:12, profTax:2400, otherCharges:0, optDedBaseP:0, optDedActualP:0,
  step: 0,
};
const DEFAULT_SIP = {
  monthlySIP: 10000, stepUp: 0, returnRate: 10, inflationRate: 5,
  lumpsum: 0, years: 30, extraInvestments: [], extraWithdrawals: [],
};
const DEFAULT_SWP = {
  lumpsum: 10000000, monthlyWithdrawal: 30000, stepUp: 10,
  returnRate: 10, inflationRate: 5, years: 30, startYear: 0,
  extraWithdrawals: [], extraInvestments: [],
};
const DEFAULT_LOAN = {
  loanAmount: 5000000, years: 10, annualRate: 10,
  startDate: "0-2026", extraPayments: [],
};
const DEFAULT_RETURNS = {
  invStartM: 0, invStartY: 2026, invCount: 10, frequency: "Yearly",
  invAmount: 10000, withStartM: 0, withStartY: 2027, withFrequency: "Yearly",
  withCount: 0, withAmount: 0, maturityAmount: 120000,
};

const CALC_KEYS = ["new-tax", "old-tax", "sip", "swp", "loan", "returns"];

export default function App() {
  const navigate = useNavigate();
  const [lightMode, setLightMode] = useState(false);
  const goHome = () => navigate("/");
  const { user, authLoading, signOut: firebaseSignOut } = useAuth();

  // ─ CALCULATOR STATES (initialised from DEFAULT_* constants)
  const [newTaxState, setNewTaxState] = useState(DEFAULT_NEW_TAX);
  const [oldTaxState, setOldTaxState] = useState(DEFAULT_OLD_TAX);
  const [sipState,    setSipState]    = useState(DEFAULT_SIP);
  const [swpState,    setSwpState]    = useState(DEFAULT_SWP);
  const [loanState,   setLoanState]   = useState(DEFAULT_LOAN);
  const [returnsState,setReturnsState]= useState(DEFAULT_RETURNS);

  // ─ Reset all states to defaults (called on sign-out)
  const resetAllStates = useCallback(() => {
    // Spread to ensure each reset gets a fresh object — prevents mutable
    // array fields (extraInvestments etc.) from dirtying the DEFAULT constants
    setNewTaxState({ ...DEFAULT_NEW_TAX });
    setOldTaxState({ ...DEFAULT_OLD_TAX });
    setSipState({   ...DEFAULT_SIP,  extraInvestments: [], extraWithdrawals: [] });
    setSwpState({   ...DEFAULT_SWP,  extraWithdrawals:  [], extraInvestments:  [] });
    setLoanState({  ...DEFAULT_LOAN, extraPayments: [] });
    setReturnsState({ ...DEFAULT_RETURNS });
  }, []);

  // ─ blockSaves: true during/after sign-out to prevent default-state writes
  const saveTimer   = useRef({});
  const blockSaves  = useRef(true);  // true until first load completes — prevents default-state writes before Firestore data arrives

  const handleSignOut = useCallback(async () => {
    // 1. Block any new saves immediately — before state resets trigger effects
    blockSaves.current = true;
    // 2. Cancel timers that were already pending
    Object.values(saveTimer.current).forEach(clearTimeout);
    saveTimer.current = {};
    // 3. Reset UI state (this will trigger save useEffects, but blockSaves guards them)
    resetAllStates();
    // 4. Navigate home
    navigate("/");
    // 5. Sign out of Firebase
    await firebaseSignOut();
    // blockSaves stays true — it is reset in the load useEffect when a new user logs in
  }, [firebaseSignOut, resetAllStates, navigate]);

  // ─ FIRESTORE: load all states when user logs in ───────────────────────────
  // Merge defaults with saved data so any new fields added after the user's
  // last save always have a valid value instead of undefined.
  const DEFAULTS_MAP = {
    "new-tax": DEFAULT_NEW_TAX, "old-tax": DEFAULT_OLD_TAX,
    "sip":     DEFAULT_SIP,     "swp":     DEFAULT_SWP,
    "loan":    DEFAULT_LOAN,    "returns": DEFAULT_RETURNS,
  };
  const stateSetters = {
    "new-tax": setNewTaxState, "old-tax": setOldTaxState,
    "sip": setSipState, "swp": setSwpState,
    "loan": setLoanState, "returns": setReturnsState,
  };
  useEffect(() => {
    if (!user) return;
    // Keep saves blocked while we fetch — unblock only after all docs are loaded.
    // This prevents the "save defaults before load" race on refresh.
    blockSaves.current = true;
    (async () => {
      for (const key of CALC_KEYS) {
        try {
          const snap = await getDoc(doc(db, "users", user.uid, "calculators", key));
          if (snap.exists()) {
            // Spread defaults first so any field added after the user's last
            // save gets its default value rather than coming back as undefined.
            stateSetters[key]({ ...DEFAULTS_MAP[key], ...snap.data() });
          }
        } catch (e) { console.warn("load", key, e); }
      }
      // All docs loaded — now allow saves
      blockSaves.current = false;
    })();
  }, [user?.uid]);

  // ─ FIRESTORE: debounced save on state changes ─────────────────────────────
  const saveCalc = useCallback((key, data) => {
    if (!user || blockSaves.current) return;
    clearTimeout(saveTimer.current[key]);
    saveTimer.current[key] = setTimeout(async () => {
      // Double-check inside the timer too — user could have changed in 1.5s
      if (!user || blockSaves.current) return;
      try {
        await setDoc(doc(db, "users", user.uid, "calculators", key), data);
      } catch (e) { console.warn("save", key, e); }
    }, 1500);
  }, [user]);

  useEffect(() => { saveCalc("new-tax", newTaxState); }, [newTaxState, saveCalc]);
  useEffect(() => { saveCalc("old-tax", oldTaxState); }, [oldTaxState, saveCalc]);
  useEffect(() => { saveCalc("sip",     sipState);    }, [sipState,    saveCalc]);
  useEffect(() => { saveCalc("swp",     swpState);    }, [swpState,    saveCalc]);
  useEffect(() => { saveCalc("loan",    loanState);   }, [loanState,   saveCalc]);
  useEffect(() => { saveCalc("returns", returnsState);}, [returnsState, saveCalc]);

  // ─ WARN ON RELOAD (guests only — logged-in users have cloud saves) ─────────
  useEffect(() => {
    if (user) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [user]);

  return (
    <div data-theme={lightMode ? "light" : "dark"} style={{ minHeight:"100vh" }}>
      <style>{THEME_STYLE}</style>
      <Routes>
        <Route path="/new-tax" element={<NewTaxCalculator  state={newTaxState}   setState={setNewTaxState}   onBack={goHome} font={FONT} />} />
        <Route path="/old-tax" element={<OldTaxCalculator  state={oldTaxState}   setState={setOldTaxState}   onBack={goHome} font={FONT} />} />
        <Route path="/sip"     element={<SIPCalculator     state={sipState}      setState={setSipState}      onBack={goHome} font={FONT} />} />
        <Route path="/swp"     element={<SWPCalculator     state={swpState}      setState={setSwpState}      onBack={goHome} font={FONT} />} />
        <Route path="/loan"    element={<LoanCalculator    state={loanState}     setState={setLoanState}     onBack={goHome} font={FONT} />} />
        <Route path="/returns" element={<ReturnsCalculator state={returnsState}  setState={setReturnsState}  onBack={goHome} font={FONT} />} />
        <Route path="/"        element={<LandingPage       onNavigate={id => navigate(`/${id}`)} lightMode={lightMode} setLightMode={setLightMode} onSignOut={handleSignOut} />} />
      </Routes>
    </div>
  );
}