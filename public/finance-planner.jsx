// ─────────────────────────────────────────────────────────────────────────────
// FINANCE PLANNER  •  Root component + Landing page + Router
// ─────────────────────────────────────────────────────────────────────────────

// Pure function: upserts __epf_auto__ and __nps_auto__ based on winning salary regime.
// Returns a new sip array. Safe to call whenever dashState changes due to salary save/delete.
// constants come from /api/me (values.config.js) — rate fallbacks used when constants are null.
function syncAutoInstruments(dashState, constants = {}) {
  const sip = (dashState.sip || []).filter(
    i => i.id !== "__epf_auto__" && i.id !== "__nps_auto__"
  );

  const newFIH = dashState.newTax?._finalInHand ?? -Infinity;
  const oldFIH = dashState.oldTax?._finalInHand ?? -Infinity;
  const winner   = newFIH >= oldFIH ? dashState.newTax : dashState.oldTax;
  const isNewTax = winner === dashState.newTax;

  if (!winner) return sip; // both salary slots cleared — remove auto instruments

  const s = winner;
  const actualBase = s.salaryMode === "ctc"
    ? (s.ctc ?? 0) * ((s.baseP ?? 0) / 100)
    : (s.monthlyBasic ?? 0) * 12;

  // EPF
  const empEPFMonthly = actualBase * (s.empEPFp ?? 0) / 100 / 12;
  const empPFMonthly  = actualBase * (s.empPFp  ?? 0) / 100 / 12;
  const vpfMonthly    = (s.vpf ?? 0) / 12;
  const monthlyEPF    = empEPFMonthly + empPFMonthly + vpfMonthly;
  const existingEPF = (dashState.sip || []).find(i => i.id === "__epf_auto__");
  sip.push({
    lumpsum: 0,
    startDate: `3-${new Date().getFullYear()}`,
    years: 30,
    stepUp: 5,
    inflationRate: 5,
    taxSlab: 0,
    ...existingEPF,
    id: "__epf_auto__",
    name: "Salary EPF",
    mode: "rd",
    instrumentType: "epf",
    monthlySIP: monthlyEPF,
    returnRate: constants?.epfRate ?? 8.25,
    compounding: "yearly",
    _empEPFMonthly: empEPFMonthly,
    _empPFMonthly:  empPFMonthly,
    _vpfMonthly:    vpfMonthly,
  });

  // NPS
  let monthlyNPS = 0;
  if (isNewTax) {
    const npsLimit = actualBase * 0.14;
    monthlyNPS = (
      Math.min(s.nps ?? 0, npsLimit) +
      Math.min(s.empNPSSelf ?? 0, actualBase * 0.10) +
      Math.min(s.empNPS1B ?? 0, 50000)
    ) / 12;
  } else {
    const d80CCD2Limit = (s.govtEmployee ? 0.14 : 0.10) * actualBase;
    monthlyNPS = (
      Math.min(s.sec80CCD2 ?? 0, d80CCD2Limit) +
      Math.min(s.empNPSSelf ?? 0, actualBase * 0.10) +
      Math.min(s.sec80CCD ?? 0, 50000)
    ) / 12;
  }
  const existingNPS = (dashState.sip || []).find(i => i.id === "__nps_auto__");
  sip.push({
    lumpsum: 0,
    startDate: `3-${new Date().getFullYear()}`,
    years: 30,
    returnRate: constants?.npsRate ?? 10,
    stepUp: 5,
    inflationRate: 5,
    taxSlab: 0,
    ...existingNPS,
    id: "__nps_auto__",
    name: "Salary NPS",
    mode: "rd",
    instrumentType: "nps",
    monthlySIP: monthlyNPS,
    compounding: "yearly",
  });

  return sip;
}

import { useState, useEffect, useCallback } from "react";
import { Routes, Route, useNavigate, Navigate, useLocation } from "react-router-dom";
import { AuthProvider, useAuth, DEFAULTS, CALC_DEFAULTS } from "./auth-context";
import NewTaxCalculator             from "./new-tax-calculator";
import OldTaxCalculator             from "./old-tax-calculator";
import SIPCalculator                from "./sip-calculator";
import SWPCalculator                from "./swp-calculator";
import LoanCalculator               from "./loan-calculator";
import ReturnsCalculator            from "./returns-calculator";
import LearnPage                    from "./learn-page";
import TermsPage                    from "./terms-page";
import PlansPage                    from "./plans";
import Dashboard, { DashboardHeroCard } from "./dashboard";
import { NameInputModal }            from "./name-input-modal";
import { analytics }                 from "./firebase-config";
import { logEvent }                  from "firebase/analytics";
import { UnifiedMenuPanel }           from "./shared-ui";
import { Wallet, TrendingUp, Banknote, Percent, UserLock, Shield } from "lucide-react";
import { useOnlineStatus, useSWUpdate } from "./pwa-utils";

const THEME_STYLE = `
  /* ── Typography tokens (theme-independent) ───────────────────────────── */
  /* Only these five sizes and two weights are allowed across the app.    */
  /* Mapping policy (round-up):                                           */
  /*   10/11/12 → --fs-subtext   13/14 → --fs-text                        */
  /*   15/16    → --fs-subheading 17/18 → --fs-heading                    */
  /*   19+ / clamp hero → --fs-display                                    */
  /* Weights: 300/400 → --fw-normal · 500–800 → --fw-bold                 */
  /* Exception: native <input>/<select>/<button> stay at literal 16px in  */
  /* index.html to prevent iOS Safari from auto-zooming on focus.         */
  :root {
    --fs-subtext:    11px;
    --fs-text:       14px;
    --fs-subheading: 16px;
    --fs-heading:    18px;
    --fs-display:    clamp(18px, 5vw, 24px);
    --fw-normal:     300;
    --fw-bold:       500;
  }

  /* ── Dark theme (default) ────────────────────────────────────────────── */
  :root, [data-theme="dark"] {
    --app-bg:          #0a0a0a;
    --header-bg:       #151515;
    --card-bg:         #151515;
    --card-bg-subtle:  #202020;
    --card-bg-hover:   #202020;
    --card-border:     rgba(70, 70, 70, 0.65);
    --card-border-hover: rgba(70, 70, 70, 0.65);
    --chip-bg:         #202020;
    --chip-border:     rgba(70, 70, 70, 0.65);
    --input-bg:        #0a0a0a;
    --input-border:    rgba(70, 70, 70, 0.65);
    --row-border:      rgba(70, 70, 70, 0.65);
    --row-stripe:      rgba(70, 70, 70, 0.65);
    --grid-stroke:     rgba(70, 70, 70, 0.65);
    --refline-stroke:  rgba(70, 70, 70, 0.65);
    --tooltip-bg:      #0a0a0a;
    --text-primary:    #f5f5f5;
    --text-heading:    #9add79;
    --text-secondary:  #c0c0c0;
    --text-muted:      #a2a2a2;
    --text-faint:      #747474;
    --text-disabled:   #6d6d6d;
    --box-shadow:      rgba(255, 255, 255, 0.5);
    --radius-sm:       3px;
    --radius-md:       3px;
    --radius-lg:       3px;
    --radius-full:     999px;
    /* ── Semantic colors & button/input defaults ────────────────────── */
    --accent-primary:    #9add79;
    --accent-primary-rgb: 154, 221, 121;
    --accent-secondary:  #41bee0;
    --accent-secondary-rgb: 65, 190, 224;
    --accent-danger:     #f43f5e;
    --accent-danger-rgb: 244, 63, 94;
    --accent-warning:    #f59e0b;
    --accent-warning-rgb: 245, 158, 11;
    --color-green:       #10b981;
    --color-green-dark:  #059669;
    --color-green-dark-rgb: 5, 150, 105;
    --color-blue:        #3b82f6;
    --color-blue-rgb:    59, 130, 246;
    --color-cyan:        #38bdf8;
    --color-cyan-rgb:    56, 189, 248;
    --color-cyan-dark:   #0891b2;
    --color-cyan-dark-rgb: 8, 145, 178;
    --color-teal:        #06b6d4;
    --color-teal-rgb:    6, 182, 212;
    --color-purple:      #7c3aed;
    --color-purple-rgb:  124, 58, 237;
    --color-purple-dark: #4f46e5;
    --color-pink:        #f472b6;
    --color-pink-rgb:    244, 114, 182;
    --color-orange:      #f59e0b;
    --color-orange-rgb:  245, 158, 11;
    --color-orange-dark: #d97706;
    --color-orange-dark-rgb: 217, 119, 6;
    --color-orange-alt:  #f97316;
    --color-orange-alt-rgb: 249, 115, 22;
    --color-red:         #f43f5e;
    --color-red-rgb:     244, 63, 94;
    --color-slate:       #64748b;
    --color-slate-rgb:   100, 116, 139;
    --color-slate-muted: #94a3b8;
    --color-slate-muted-rgb: 148, 163, 184;
    --button-text:       #121212;
    --normal-text:       #f0f0f0;
    --input-text:        #f0f0f0;
    --color-resilience:      #22c55e;
    --color-resilience-dark: #16a34a;
    --color-slate-dark:      #475569;
    /* Google-brand gradient used for Gemini AI surfaces — not a semantic token */
    --gemini-gradient: linear-gradient(135deg, #34A853 0%, #427ae4 30%, #3859be 70%, #EA4335 90%, #FBBC04 100%);
    --color-white: #f7f7f7;
    --color-black: #0a0a0a;
  }
  /* ── Light theme ─────────────────────────────────────────────────────── */
  [data-theme="light"] {
    --app-bg:          #f5f5f5;
    --header-bg:       #eaeaea;
    --card-bg:         #eaeaea;
    --card-bg-subtle:  #dfdfdf;
    --card-bg-hover:   #dfdfdf;
    --card-border:     rgba(185,185,185,0.65);
    --card-border-hover: rgba(185,185,185,0.65);
    --chip-bg:         #dfdfdf;
    --chip-border:     rgba(185,185,185,0.65);
    --input-bg:        #f5f5f5;
    --input-border:    rgba(185,185,185,0.65);
    --row-border:      rgba(185,185,185,0.65);
    --row-stripe:      rgba(185,185,185,0.65);
    --grid-stroke:     rgba(185,185,185,0.65);
    --refline-stroke:  rgba(185,185,185,0.65);
    --tooltip-bg:      #f5f5f5;
    --text-primary:    #0a0a0a;
    --text-heading:    #478b25;
    --text-secondary:  #3f3f3f;
    --text-muted:      #5d5d5d;
    --text-faint:      #8b8b8b;
    --text-disabled:   #929292;
    --box-shadow:      rgba(0, 0, 0, 0.5);
    --radius-sm:       3px;
    --radius-md:       3px;
    --radius-lg:       3px;
    --radius-full:     999px;
    /* ── Semantic colors & button/input for light theme ────────────── */
    --accent-primary:    #478b25;
    --accent-primary-rgb: 71, 139, 37;
    --accent-secondary:  #114c70;
    --accent-secondary-rgb: 17, 76, 112;
    --accent-danger:     #f43f5e;
    --accent-danger-rgb: 244, 63, 94;
    --accent-warning:    #f59e0b;
    --accent-warning-rgb: 245, 158, 11;
    --color-green:       #10b981;
    --color-green-dark:  #059669;
    --color-green-dark-rgb: 5, 150, 105;
    --color-blue:        #3b82f6;
    --color-blue-rgb:    59, 130, 246;
    --color-cyan:        #38bdf8;
    --color-cyan-rgb:    56, 189, 248;
    --color-cyan-dark:   #0891b2;
    --color-cyan-dark-rgb: 8, 145, 178;
    --color-teal:        #06b6d4;
    --color-teal-rgb:    6, 182, 212;
    --color-purple:      #7c3aed;
    --color-purple-rgb:  124, 58, 237;
    --color-purple-dark: #4f46e5;
    --color-pink:        #f472b6;
    --color-pink-rgb:    244, 114, 182;
    --color-orange:      #f59e0b;
    --color-orange-rgb:  245, 158, 11;
    --color-orange-dark: #d97706;
    --color-orange-dark-rgb: 217, 119, 6;
    --color-orange-alt:  #f97316;
    --color-orange-alt-rgb: 249, 115, 22;
    --color-red:         #f43f5e;
    --color-red-rgb:     244, 63, 94;
    --color-slate:       #64748b;
    --color-slate-rgb:   100, 116, 139;
    --color-slate-muted: #94a3b8;
    --color-slate-muted-rgb: 148, 163, 184;
    --button-text:       #f0f0f0;
    --normal-text:       #121212;
    --input-text:        #121212;
    --color-resilience:      #22c55e;
    --color-resilience-dark: #16a34a;
    --color-slate-dark:      #475569;
    --color-white: #f7f7f7;
    --color-black: #0a0a0a;
  }

  /* ════════════════════════════════════════════════════════════════════ */
  /* NATIVE INPUT / SELECT / RANGE DEFAULTS ──────────────────────────── */
  /* Applied via element selectors — every <input>/<select>/<textarea>  */
  /* picks these up unless overridden inline. Class-based "unified"     */
  /* button/label/wrapper helpers were removed (never used in JSX —     */
  /* the app uses <PrimaryButton>/<SecondaryButton> from shared-ui.jsx  */
  /* and inline styles backed by --accent-primary, --card-bg, etc.).    */
  /* ════════════════════════════════════════════════════════════════════ */

  input[type="text"],
  input[type="number"],
  input[type="email"],
  input[type="password"],
  input[type="date"],
  input[type="month"],
  input[type="year"],
  select,
  textarea {
    width: 100%;
    box-sizing: border-box;
    background: var(--input-bg);
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    color: var(--input-text);
    font-size: var(--fs-text);
    font-weight: var(--fw-bold);
    outline: none;
    transition: border-color 0.2s;
  }

  input[type="text"]:focus,
  input[type="number"]:focus,
  input[type="email"]:focus,
  input[type="password"]:focus,
  input[type="date"]:focus,
  input[type="month"]:focus,
  input[type="year"]:focus,
  select:focus,
  textarea:focus {
    border-color: var(--accent-primary);
  }

  input[type="text"]:disabled,
  input[type="number"]:disabled,
  input[type="email"]:disabled,
  input[type="password"]:disabled,
  input[type="date"]:disabled,
  input[type="month"]:disabled,
  input[type="year"]:disabled,
  select:disabled,
  textarea:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  /* Custom dropdown chevron on native <select> */
  select {
    appearance: none;
    -webkit-appearance: none;
    padding-right: 40px;
    background-image: url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='2'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e");
    background-repeat: no-repeat;
    background-position: right 12px center;
    background-size: 16px;
    padding: 11px 40px 11px 13px;
  }

  /* Range slider — used by goal-planner, shared-ui, finance-planner */
  input[type="range"] {
    width: 100%;
    height: 4px;
    cursor: pointer;
    accent-color: var(--accent-primary);
  }

  /* ════════════════════════════════════════════════════════════════════ */
  /* TEXT COLOR STANDARDIZATION ───────────────────────────────────────── */
  /* ════════════════════════────────────────────────────────────────── */
  :root input, :root select, :root textarea,
  [data-theme="dark"] input, [data-theme="dark"] select, [data-theme="dark"] textarea { color-scheme: dark; }
  [data-theme="light"] input,
  [data-theme="light"] select,
  [data-theme="light"] textarea { color-scheme: light; }
  [data-theme="light"] input::placeholder { color: #94a3b8; }
  [data-theme="light"] [data-header] { box-shadow: 0 1px 12px rgba(0,0,0,0.08); }

  /* ── Safe area insets (iPhone notch / Android gesture bar) ─────────── */
  /* Any fixed element pinned to the bottom must respect the home indicator */
  .safe-bottom {
    padding-bottom: max(12px, env(safe-area-inset-bottom));
  }
  /* Fixed left/right edges respect side notches in landscape */
  .safe-sides {
    padding-left:  env(safe-area-inset-left);
    padding-right: env(safe-area-inset-right);
  }
`;

// ── Landing page calculator definitions ──────────────────────────────────────
const CALCULATORS = [
  { id:"new-tax",  title:"Salary Calculator",     subtitle:"New Tax Regime",  description:"Evaluate your net salary under the simplified new tax slabs introduced in the Union Budget.",         color: "var(--color-blue)", icon:"wallet"  },
  { id:"old-tax",  title:"Salary Calculator",     subtitle:"Old Tax Regime",  description:"Compute your take-home salary with deductions under the classic 80C, HRA, and other exemptions.",   color: "var(--color-slate)", icon:"wallet"  },
  { id:"sip",      title:"Investment Calculator", subtitle:"SIP · FD · RD",   description:"Plan mutual fund SIPs with step-up, calculate Fixed Deposit maturity, or project Recurring Deposit returns — all in one unified calculator.",      color: "var(--accent-primary)", icon:"trending-up" },
  { id:"loan",     title:"Loan & EMI Calculator", subtitle:"",                description:"Break down your monthly EMI, total interest paid, and full repayment schedule for any loan.",         color:"var(--accent-danger)", icon:"banknote"       },
  { id:"swp",      title:"Investment Calculator", subtitle:"SWP",             description:"Plan your Systematic Withdrawal Plan — know how long your corpus lasts with regular payouts.",       color: "var(--color-orange)", icon:"trending-up"     },
  { id:"returns",  title:"Returns Calculator",    subtitle:"",                description:"Calculate your XIRR across any mix of periodic investments, withdrawals, and a final maturity value.", color:"var(--color-teal)", icon:"percent" },
];

const LP_ICONS = {
  "wallet": Wallet,
  "trending-up": TrendingUp,
  "banknote": Banknote,
  "percent": Percent,
};

// ══════════════════════════════════════════════════════════════════════════════
// ── Privacy policy content ───────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════
// LANDING PAGE
// ══════════════════════════════════════════════════════════════════════════════
function LandingPage({ onNavigate, lightMode, setLightMode, newTaxState, oldTaxState }) {
  const [hovered, setHovered] = useState(null);

  const { user, authLoaded, isAdmin } = useAuth();

  return (
    <div style={{ minHeight: "100vh", background: "var(--app-bg)", padding: "0 0 60px" }}>

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <div style={{ textAlign: "center", padding: "40px 24px 40px", position: "relative" }}>

        {/* Unified menu — top right */}
        <div style={{ position: "absolute", top: 8, right: 8 }}>
          <UnifiedMenuPanel lightMode={lightMode} setLightMode={setLightMode} />
        </div>

        <div style={{ boxShadow: lightMode === true ? "0 2px 12px var(--box-shadow)" : "0 2px 12px var(--box-shadow)", display: "inline-flex", alignItems: "center", gap: 10, background: "var(--chip-bg)", borderRadius: "var(--radius-full)", padding: "6px 18px 8px", marginBottom: 24, marginTop: 24 }}>
          <img
            src="FINCALC_dark.png"
            alt="FinCalc Logo"
            style={{ height: "50px", width: "auto", display: "block" }}
          />
        </div>
        <h1 style={{ margin: "0 0 0px", fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)", color: "var(--text-primary)", lineHeight: 1.15, letterSpacing: -1 }}>
          Your Financial Toolkit,<br />
          <span style={{ color: "var(--accent-primary)" }}>All in One Place</span>
        </h1>

        {/* Logged-in welcome note */}
        {user && (
          <p style={{ marginTop: 14, color: "var(--text-secondary)", fontSize: "var(--fs-text)" }}>
            Welcome, <b style={{ color: "var(--text-primary)" }}>{user.displayName?.split(" ")[0]}</b>!
          </p>
        )}
      </div>

      {/* ── Dashboard hero card ───────────────────────────────────────────── */}
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px 20px" }}>
        <DashboardHeroCard
          onNavigate={onNavigate}
          newTaxState={newTaxState}
          oldTaxState={oldTaxState}
        />
      </div>

      {/* ── Calculator cards ─────────────────────────────────────────────── */}
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px 8px" }}>
        <div style={{
          fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)", letterSpacing: 0.8,
          textTransform: "uppercase", color: "var(--text-heading)",
          marginBottom: 16,
        }}>Calculators</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 18, maxWidth: 1100, margin: "0 auto", padding: "0 24px" }}>
        {CALCULATORS.map(calc => {
          const isHov = hovered === calc.id;
          return (
            <div key={calc.id}
              onClick={() => onNavigate(calc.id)}
              onMouseEnter={() => setHovered(calc.id)}
              onMouseLeave={() => setHovered(null)}
              style={{
                background: isHov ? "var(--card-bg-hover)" : "var(--card-bg)",
                border: `1px solid ${isHov ? "var(--card-border-hover)" : "var(--card-border)"}`,
                borderRadius: "var(--radius-md)", padding: "24px",
                transition: "all 0.2s ease",
                transform: isHov ? "translateY(-3px)" : "translateY(0)",
                boxShadow: isHov ? "0 20px 48px rgba(var(--accent-primary-rgb),0.15)" : "none",
                cursor: "pointer",
              }}
            >
              <div style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "var(--radius-md)", color: "var(--text-primary)", marginBottom: 16 }}>
                {(() => {
                  const IconComponent = LP_ICONS[calc.icon];
                  return <IconComponent size={32} />;
                })()}
              </div>
              <h2 style={{ margin: "0 0 2px", color: "var(--text-heading)", fontSize: "var(--fs-subheading)", fontWeight: "var(--fw-bold)" }}>{calc.title}</h2>
              {calc.subtitle && (
                <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)", marginBottom: 4 }}>{calc.subtitle}</div>
              )}
              <p style={{ color: "var(--text-secondary)", fontSize: "var(--fs-text)", lineHeight: 1.6, margin: "8px 0 16px" }}>{calc.description}</p>
            </div>
          );
        })}
      </div>

      <div style={{ textAlign: "center", marginTop: 56, color: "var(--text-disabled)", fontSize: "var(--fs-text)" }}>
        Personal Finance Planner · {new Date().getFullYear()}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// APP INNER — consumes AuthContext, owns routing + auto-save effect
// Separated from App so it can call useAuth() (which requires being inside
// AuthProvider).
// ══════════════════════════════════════════════════════════════════════════════
// LOGIN REQUIRED — shown at /dashboard when the user is not signed in
// ══════════════════════════════════════════════════════════════════════════════
function LoginRequired() {
  const navigate = useNavigate();
  const { login } = useAuth();
  return (
    <div style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: "var(--app-bg)", padding: 24,
    }}>
      <div style={{
        maxWidth: 400, width: "100%", background: "var(--card-bg)",
        border: "1.5px solid var(--card-border)", borderRadius: "var(--radius-lg)",
        padding: "40px 36px", textAlign: "center",
        boxShadow: "0 8px 40px rgba(0,0,0,0.3)",
      }}>
        <div style={{ width: 52, height: 52, borderRadius: "var(--radius-md)", background: "rgba(var(--accent-primary-rgb),0.1)", border: "1px solid rgba(16,185,129,0.2)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 18, marginLeft: "auto", marginRight: "auto" }}>
            <Shield size={18} color="var(--accent-primary)" />
        </div>
        <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-heading)", marginBottom: 8 }}>
          Sign in to view your Dashboard
        </div>
        <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-text)", lineHeight: 1.65, marginBottom: 28 }}>
          Your dashboard is personal and encrypted. Sign in with Google to access your saved calculations.
        </div>
        <button
          onClick={login}
          style={{
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            gap: 10, width: "100%", padding: "12px 0", borderRadius: "var(--radius-md)", border: "none",
            background: "var(--accent-primary)", color: "var(--button-text)",
            fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: "pointer",
          }}
        >
          <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" width={16} height={16} alt="" />
          Sign in with Google
        </button>
        <button
          onClick={() => navigate("/")}
          style={{
            marginTop: 14, background: "none", border: "none", cursor: "pointer",
            color: "var(--text-muted)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
          }}
        >
          Back to Home
        </button>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// ── Small helper to generate a short random ID ──────────────────────────────
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function AppInner({ states, setters }) {
  const navigate = useNavigate();
  const { saveStates, user, isAdmin, limits, constants } = useAuth();
  // Per-type capacity — never hardcode tier numbers (see SKILL.md rule 3).
  // Fall back to 0 (deny) when limits haven't loaded yet so the UI never
  // unlocks a higher tier silently. /api/me populates this before first render.
  const slotsFor = (type) => limits?.[type] ?? 0;
  const [lightMode, setLightMode] = useState(() => localStorage.getItem("fc_theme") === "light");

  useEffect(() => {
    localStorage.setItem("fc_theme", lightMode ? "light" : "dark");
  }, [lightMode]);

  // ── Modal state for naming new items ─────────────────────────────────────
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingAdd, setPendingAdd] = useState(null); // { type, calcState }
  // Pending SIP link: set when navigating to /sip from an investment expense
  const [pendingSipLink, setPendingSipLink] = useState(null); // { expenseId, expenseSource: "template"|"yearly" }

  // ── Auto-save: only the dashboard state is persisted ─────────────────────
  useEffect(() => {
    if (user) saveStates(states.dashboardState);
  }, [states.dashboardState, user]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Add a calculation snapshot to the dashboard ───────────────────────────
  // type: 'newTax' | 'oldTax' | 'sip' | 'swp' | 'loan'
  const addToDashboard = useCallback((type, calcState, customName = null) => {
    setters.setDashboardState(prev => {
      if (type === "newTax" || type === "oldTax") {
        // Replace the single slot (strip the UI-only step field); preserve id if updating
        const { step: _s, ...clean } = calcState;
        const existingId = prev[type]?.id;
        const next = { ...prev, [type]: { id: existingId || genId(), savedAt: Date.now(), ...clean } };
        return { ...next, sip: syncAutoInstruments(next, constants) };
      }
      // sip / swp / loan / policy — update in place if id already exists
      const existingIdx = prev[type].findIndex(i => i.id === calcState.id);
      if (existingIdx !== -1) {
        const updated = [...prev[type]];
        const existingItem = updated[existingIdx];
        // Preserve the existing name when updating an item
        const updateData = type === "policy"
          ? { ...calcState, invStartM: (calcState.invStartM ?? 0) + 1, withStartM: (calcState.withStartM ?? 0) + 1 }
          : calcState;
        updated[existingIdx] = { ...existingItem, ...updateData, savedAt: Date.now() };
        let newState = { ...prev, [type]: updated };

        // Reverse sync: if an extraInvestments/extraPayments entry with expenseId was
        // manually removed inside the calculator, clear the matching expense's link.
        if (type === "sip") {
          const removedExpIds = (existingItem.extraInvestments || [])
            .filter(e => e.expenseId && !(calcState.extraInvestments || []).some(n => n.id === e.id))
            .map(e => e.expenseId);
          if (removedExpIds.length > 0) {
            const clearLink = e => removedExpIds.includes(e.id) ? { ...e, linkedSipId: undefined } : e;
            newState = {
              ...newState,
              expenses: (newState.expenses || []).map(clearLink),
              yearlyExpenses: (newState.yearlyExpenses || []).map(clearLink),
              monthlyRecords: (newState.monthlyRecords || []).map(rec => ({
                ...rec, expenses: (rec.expenses || []).map(clearLink),
              })),
            };
          }
        }
        if (type === "loan") {
          const removedExpIds = (existingItem.extraPayments || [])
            .filter(e => e.expenseId && !(calcState.extraPayments || []).some(n => n.id === e.id))
            .map(e => e.expenseId);
          if (removedExpIds.length > 0) {
            const clearLink = e => removedExpIds.includes(e.id)
              ? { ...e, linkedLoanId: undefined, linkedLoanPaymentId: undefined }
              : e;
            newState = {
              ...newState,
              expenses: (newState.expenses || []).map(clearLink),
              yearlyExpenses: (newState.yearlyExpenses || []).map(clearLink),
              monthlyRecords: (newState.monthlyRecords || []).map(rec => ({
                ...rec, expenses: (rec.expenses || []).map(clearLink),
              })),
            };
          }
        }
        return newState;
      }
      // New item — up to the per-type tier limit
      if (prev[type].length >= slotsFor(type)) return prev;
      // Use custom name if provided, otherwise use auto-generated
      const itemName = customName || (() => {
        const labels = { sip: "SIP", swp: "SWP", loan: "Loan", policy: "Policy" };
        const n = prev[type].length + 1;
        return `${labels[type]} #${n}`;
      })();
      // Convert returns-calc 0-indexed months to policy's 1-indexed months
      const itemData = type === "policy"
        ? { ...calcState, invStartM: (calcState.invStartM ?? 0) + 1, withStartM: (calcState.withStartM ?? 0) + 1 }
        : calcState;
      return {
        ...prev,
        [type]: [...prev[type], { name: itemName, id: genId(), ...itemData, savedAt: Date.now() }],
      };
    });
    // Reset the calculator back to its defaults after pinning
    const resetMap = {
      newTax: () => setters.setNewTaxState(CALC_DEFAULTS.newTax),
      oldTax: () => setters.setOldTaxState(CALC_DEFAULTS.oldTax),
      sip:    () => setters.setSipState(CALC_DEFAULTS.sip),
      swp:    () => setters.setSwpState(CALC_DEFAULTS.swp),
      loan:   () => setters.setLoanState(CALC_DEFAULTS.loan),
      policy: () => setters.setReturnsState(CALC_DEFAULTS.returns),
    };
    resetMap[type]?.();
  }, [setters, limits]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Wrapper that triggers the naming modal for multi-item calculators ─────
  const createAddToDashboardHandler = useCallback((type, isEditing) => {
    if (type === "newTax" || type === "oldTax") {
      // Tax calculators don't need naming — just add directly
      return (calcState) => addToDashboard(type, calcState);
    }
    // SIP, SWP, Loan need names — but only when adding new items
    if (isEditing) {
      // When editing, preserve the existing name by adding directly
      return (calcState) => addToDashboard(type, calcState);
    }
    // Adding new item — show naming modal
    return (calcState) => {
      setPendingAdd({ type, calcState });
      setModalOpen(true);
    };
  }, [addToDashboard]);

  // ── Handle modal confirmation ────────────────────────────────────────────
  const handleNameConfirm = (name) => {
    if (pendingAdd) {
      let calcState = pendingAdd.calcState;
      if (pendingAdd.type === "sip" && pendingSipLink) {
        // Pre-assign an ID so we can link back to the expense
        const newSipId = genId();
        calcState = { ...calcState, id: newSipId, linkedExpenseId: pendingSipLink.expenseId };
        const { expenseId, expenseSource } = pendingSipLink;
        const sipLumpsum = calcState.lumpsum || 0;
        setters.setDashboardState(prev => {
          const key = expenseSource === "yearly" ? "yearlyExpenses" : "expenses";
          return {
            ...prev,
            [key]: (prev[key] || []).map(e =>
              e.id === expenseId ? { ...e, linkedSipId: newSipId, amount: sipLumpsum } : e
            ),
          };
        });
        setPendingSipLink(null);
      }
      addToDashboard(pendingAdd.type, calcState, name);
      setModalOpen(false);
      setPendingAdd(null);
    }
  };

  // ── Get list of existing names for the pending type (for validation) ──────
  const existingNames = pendingAdd
    ? states.dashboardState[pendingAdd.type]?.map(item => item.name) || []
    : [];

  const isOnline     = useOnlineStatus();
  const { hasUpdate, applyUpdate } = useSWUpdate();

  return (
    <div data-theme={lightMode ? "light" : "dark"} style={{ minHeight: "100vh" }}>
      <style>{THEME_STYLE}</style>
      <ScrollToTop />
      <PageTracker />
      <ConsentBanner />

      {/* ── Offline banner ── */}
      {!isOnline && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, zIndex: 600,
          background: "rgba(var(--accent-warning-rgb),0.12)",
          borderBottom: "1px solid rgba(var(--accent-warning-rgb),0.35)",
          padding: "8px 16px",
          paddingTop: "calc(8px + env(safe-area-inset-top))",
          display: "flex", alignItems: "center", gap: 8,
          fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: "var(--accent-warning)",
        }}>
          <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
            <line x1="1" y1="1" x2="23" y2="23" />
            <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55" />
            <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39" />
            <path d="M10.71 5.05A16 16 0 0 1 22.56 9" />
            <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88" />
            <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
            <line x1="12" y1="20" x2="12.01" y2="20" />
          </svg>
          You're offline — calculators work, saving requires a connection.
        </div>
      )}

      {/* ── SW update toast ── */}
      {hasUpdate && (
        <div style={{
          position: "fixed", bottom: "calc(60px + env(safe-area-inset-bottom))", right: 16, zIndex: 600,
          background: "var(--card-bg)", border: "1px solid var(--card-border)",
          borderRadius: "var(--radius-md)", padding: "12px 14px",
          boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
          display: "flex", alignItems: "center", gap: 10,
          maxWidth: 300, fontSize: "var(--fs-subtext)", color: "var(--text-secondary)",
        }}>
          <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="var(--accent-primary)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
            <polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
          </svg>
          <span style={{ flex: 1 }}>New version available</span>
          <button
            onClick={applyUpdate}
            style={{ background: "var(--accent-primary)", border: "none", borderRadius: "var(--radius-sm)", padding: "5px 10px", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", color: "var(--button-text)", cursor: "pointer", flexShrink: 0 }}
          >
            Restart
          </button>
        </div>
      )}

      {/* ── Naming Modal ── */}
      <NameInputModal
        isOpen={modalOpen}
        title={pendingAdd ? `Name Your ${pendingAdd.type === "sip" ? (pendingAdd.calcState?.mode === "fd" ? "FD" : pendingAdd.calcState?.mode === "rd" ? "RD" : "SIP") : pendingAdd.type.toUpperCase()}` : "Name Your Item"}
        placeholder={pendingAdd ? (
          pendingAdd.type === "sip" ? (pendingAdd.calcState?.mode === "fd" ? "e.g., SBI 3-Year FD" : pendingAdd.calcState?.mode === "rd" ? "e.g., Post Office RD" : "e.g., Nifty 50 Index Fund") :
          pendingAdd.type === "swp" ? "e.g., Retirement SWP" :
          "e.g., Home Loan #1"
        ) : ""}
        onConfirm={handleNameConfirm}
        onCancel={() => {
          setModalOpen(false);
          setPendingAdd(null);
        }}
        existingNames={existingNames}
      />

      <Routes>
        {/* Dashboard is only accessible to logged-in users */}
        <Route path="/dashboard" element={
          user
            ? <Dashboard
                dashboardState={states.dashboardState}
                setDashboardState={setters.setDashboardState}
                onSyncAuto={(state) => syncAutoInstruments(state, constants)}
                onEditNewTax={() => {
                  setters.setNewTaxState({ ...states.dashboardState.newTax, step: 3 });
                  navigate("/new-tax");
                }}
                onEditOldTax={() => {
                  setters.setOldTaxState({ ...states.dashboardState.oldTax, step: 3 });
                  navigate("/old-tax");
                }}
                onViewSip={item => { setters.setSipState(item); navigate("/sip"); }}
                onViewSwp={item => { setters.setSwpState(item); navigate("/swp"); }}
                onViewLoan={item => { setters.setLoanState(item); navigate("/loan"); }}
                onViewPolicy={item => { setters.setReturnsState({ ...item, invStartM: (item.invStartM || 1) - 1, withStartM: (item.withStartM || item.invStartM || 1) - 1 }); navigate("/returns"); }}
                onAddPolicy={() => { setters.setReturnsState(CALC_DEFAULTS.returns); navigate("/returns"); }}
                onAddSip={() => {
                  setters.setSipState(CALC_DEFAULTS.sip);
                  navigate("/sip");
                }}
                onAddSipPrefilled={({ expenseId, expenseSource, amount }) => {
                  setPendingSipLink({ expenseId, expenseSource });
                  setters.setSipState({ ...CALC_DEFAULTS.sip, lumpsum: amount });
                  navigate("/sip");
                }}
                onAddSwp={() => {
                  setters.setSwpState(CALC_DEFAULTS.swp);
                  navigate("/swp");
                }}
                onAddLoan={() => {
                  setters.setLoanState(CALC_DEFAULTS.loan);
                  navigate("/loan");
                }}
                lightMode={lightMode}
                setLightMode={setLightMode}
              />
            : <LoginRequired />
        } />
        <Route path="/new-tax" element={(() => {
          const isEditing = !!(states.newTaxState.id && states.dashboardState.newTax?.id === states.newTaxState.id);
          return (
            <NewTaxCalculator
              state={states.newTaxState}
              setState={setters.setNewTaxState}
              isEditing={isEditing}
              onAddToDashboard={user ? (states.dashboardState.newTax && !isEditing ? "filled" : (s) => addToDashboard("newTax", s)) : false}
              onBack={() => {
                setters.setNewTaxState(CALC_DEFAULTS.newTax);
                navigate("/dashboard");
              }}
              lightMode={lightMode}
              setLightMode={setLightMode}
            />
          );
        })()} />
        <Route path="/old-tax" element={(() => {
          const isEditing = !!(states.oldTaxState.id && states.dashboardState.oldTax?.id === states.oldTaxState.id);
          return (
            <OldTaxCalculator
              state={states.oldTaxState}
              setState={setters.setOldTaxState}
              isEditing={isEditing}
              onAddToDashboard={user ? (states.dashboardState.oldTax && !isEditing ? "filled" : (s) => addToDashboard("oldTax", s)) : false}
              onBack={() => {
                setters.setOldTaxState(CALC_DEFAULTS.oldTax);
                navigate("/dashboard");
              }}
              lightMode={lightMode}
              setLightMode={setLightMode}
            />
          );
        })()} />
        <Route path="/sip" element={(() => {
          const isEditing = !!states.sipState.id && states.dashboardState.sip.some(i => i.id === states.sipState.id);
          return (
            <SIPCalculator
              state={states.sipState}
              setState={setters.setSipState}
              onAddToDashboard={user ? (!isEditing && states.dashboardState.sip.length >= slotsFor("sip") ? "full" : createAddToDashboardHandler("sip", isEditing)) : false}
              isEditing={isEditing}
              onBack={() => {
                setters.setSipState(CALC_DEFAULTS.sip);
                navigate("/dashboard");
              }}
              lightMode={lightMode}
              setLightMode={setLightMode}
            />
          );
        })()} />
        <Route path="/swp" element={(() => {
          const isEditing = !!states.swpState.id && states.dashboardState.swp.some(i => i.id === states.swpState.id);
          return (
            <SWPCalculator
              state={states.swpState}
              setState={setters.setSwpState}
              onAddToDashboard={user ? (!isEditing && states.dashboardState.swp.length >= slotsFor("swp") ? "full" : createAddToDashboardHandler("swp", isEditing)) : false}
              isEditing={isEditing}
              onBack={() => {
                setters.setSwpState(CALC_DEFAULTS.swp);
                navigate("/dashboard");
              }}
              lightMode={lightMode}
              setLightMode={setLightMode}
            />
          );
        })()} />
        <Route path="/loan" element={(() => {
          const isEditing = !!states.loanState.id && states.dashboardState.loan.some(i => i.id === states.loanState.id);
          return (
            <LoanCalculator
              state={states.loanState}
              setState={setters.setLoanState}
              onAddToDashboard={user ? (!isEditing && states.dashboardState.loan.length >= slotsFor("loan") ? "full" : createAddToDashboardHandler("loan", isEditing)) : false}
              isEditing={isEditing}
              onBack={() => {
                setters.setLoanState(CALC_DEFAULTS.loan);
                navigate("/dashboard");
              }}
              lightMode={lightMode}
              setLightMode={setLightMode}
            />
          );
        })()}  />
        <Route path="/returns" element={(() => {
          const isEditing = !!states.returnsState.id && (states.dashboardState.policy || []).some(i => i.id === states.returnsState.id);
          return (
            <ReturnsCalculator
              state={states.returnsState}
              setState={setters.setReturnsState}
              isEditing={isEditing}
              onAddToDashboard={user ? (!isEditing && (states.dashboardState.policy || []).length >= slotsFor("policy") ? "full" : createAddToDashboardHandler("policy", isEditing)) : false}
              lightMode={lightMode}
              setLightMode={setLightMode}
            />
          );
        })()} />
        <Route path="/learn" element={<LearnPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/plans" element={<PlansPage />} />
        <Route path="/" element={
          <LandingPage
            onNavigate={id => {
              // Reset the specific calculator state to defaults when navigating from landing page
              const resetMap = {
                "sip": () => setters.setSipState(CALC_DEFAULTS.sip),
                "swp": () => setters.setSwpState(CALC_DEFAULTS.swp),
                "loan": () => setters.setLoanState(CALC_DEFAULTS.loan),
                "new-tax": () => setters.setNewTaxState(CALC_DEFAULTS.newTax),
                "old-tax": () => setters.setOldTaxState(CALC_DEFAULTS.oldTax),
                "returns": () => setters.setReturnsState(CALC_DEFAULTS.returns),
              };
              resetMap[id]?.();
              navigate(`/${id}`);
            }}
            lightMode={lightMode}
            setLightMode={setLightMode}
            newTaxState={states.newTaxState}
            oldTaxState={states.oldTaxState}
          />
        } />
      </Routes>
    </div>
  );
}

// ── Analytics page tracking ───────────────────────────────────────────────────
function PageTracker() {
  const { pathname } = useLocation();
  useEffect(() => {
    logEvent(analytics, 'page_view', { page_path: pathname });
  }, [pathname]);
  return null;
}

// ── Cookie / consent banner ───────────────────────────────────────────────────
const CONSENT_KEY = 'fincalc_consent_v1';
function ConsentBanner() {
  const [visible, setVisible] = useState(() => !localStorage.getItem(CONSENT_KEY));
  if (!visible) return null;
  const dismiss = () => { localStorage.setItem(CONSENT_KEY, '1'); setVisible(false); };
  return (
    <div className="safe-bottom" style={{
      position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 400,
      background: 'var(--header-bg)', borderTop: '1px solid var(--card-border)',
      padding: '12px 20px', display: 'flex', alignItems: 'center', gap: 16,
      flexWrap: 'wrap', fontSize: "var(--fs-text)", color: 'var(--text-secondary)',
    }}>
      <span style={{ flex: 1, minWidth: 200 }}>
        FinCalc uses Firebase for sign-in (session cookie). No tracking cookies.
        Your data is end-to-end encrypted. &nbsp;
        <a href="/terms" style={{ color: 'var(--accent-primary)', textDecoration: 'underline' }}>View Terms &amp; Privacy</a>
      </span>
      <button
        onClick={dismiss}
        style={{
          background: 'var(--accent-primary)', color: 'var(--button-text)', border: 'none',
          borderRadius: "var(--radius-sm)", padding: '6px 18px', cursor: 'pointer', fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)",
        }}
      >Got it</button>
    </div>
  );
}

// ── Scroll to top on every route change ──────────────────────────────────────
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

// ══════════════════════════════════════════════════════════════════════════════
// ROOT APP — owns all calculator states + wraps with AuthProvider
// ══════════════════════════════════════════════════════════════════════════════
export default function App() {
  // ── Transient calculator states (session-only, not persisted) ────────────
  const [newTaxState,  setNewTaxState]  = useState(CALC_DEFAULTS.newTax);
  const [oldTaxState,  setOldTaxState]  = useState(CALC_DEFAULTS.oldTax);
  const [sipState,     setSipState]     = useState(CALC_DEFAULTS.sip);
  const [swpState,     setSwpState]     = useState(CALC_DEFAULTS.swp);
  const [loanState,    setLoanState]    = useState(CALC_DEFAULTS.loan);
  const [returnsState, setReturnsState] = useState(CALC_DEFAULTS.returns);

  // ── Dashboard state — the only state persisted to Firestore ─────────────
  const [dashboardState, setDashboardState] = useState(DEFAULTS.dashboard);

  // Called by AuthProvider after login (loads saved dashboard) or logout (resets it).
  // Always reset every calculator state so no previous user's data lingers.
  const handleStatesLoaded = useCallback((loaded) => {
    setDashboardState(loaded);
    setNewTaxState(CALC_DEFAULTS.newTax);
    setOldTaxState(CALC_DEFAULTS.oldTax);
    setSipState(CALC_DEFAULTS.sip);
    setSwpState(CALC_DEFAULTS.swp);
    setLoanState(CALC_DEFAULTS.loan);
    setReturnsState(CALC_DEFAULTS.returns);
  }, []);

  // ── Warn on accidental page reload ───────────────────────────────────────
  const states  = { newTaxState, oldTaxState, sipState, swpState, loanState, returnsState, dashboardState };
  const setters = { setNewTaxState, setOldTaxState, setSipState, setSwpState, setLoanState, setReturnsState, setDashboardState };

  return (
    <AuthProvider onStatesLoaded={handleStatesLoaded}>
      <AppInner states={states} setters={setters} />
    </AuthProvider>
  );
}