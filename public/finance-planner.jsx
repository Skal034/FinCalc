// ─────────────────────────────────────────────────────────────────────────────
// FINANCE PLANNER  •  Root component + Landing page + Router
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useCallback } from "react";
import { Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "./firebase-config";
import { AuthProvider, useAuth, DEFAULTS } from "./auth-context";
import NewTaxCalculator             from "./new-tax-calculator";
import OldTaxCalculator             from "./old-tax-calculator";
import SIPCalculator                from "./sip-calculator";
import SWPCalculator                from "./swp-calculator";
import LoanCalculator               from "./loan-calculator";
import ReturnsCalculator            from "./returns-calculator";
import Dashboard, { DashboardHeroCard } from "./dashboard";

// ── Global Font ───────────────────────────────────────────────────────────────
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
  [data-theme="light"] input,
  [data-theme="light"] select,
  [data-theme="light"] textarea { color-scheme: light; }
  [data-theme="light"] input::placeholder { color: #94a3b8; }
  [data-theme="light"] [data-header] { box-shadow: 0 1px 12px rgba(0,0,0,0.08); }
`;

// ── Landing page calculator definitions ──────────────────────────────────────
const CALCULATORS = [
  { id:"new-tax",  title:"Salary Calculator",     subtitle:"New Tax Regime",  description:"Evaluate your net salary under the simplified new tax slabs introduced in the Union Budget.",         gradient:"linear-gradient(135deg, #0ea5e9 0%, #06b6d4 100%)", shadow:"rgba(14,165,233,0.35)", icon:"calculator"  },
  { id:"old-tax",  title:"Salary Calculator",     subtitle:"Old Tax Regime",  description:"Compute your take-home salary with deductions under the classic 80C, HRA, and other exemptions.",   gradient:"linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)", shadow:"rgba(99,102,241,0.35)", icon:"calculator"  },
  { id:"sip",      title:"Investment Calculator", subtitle:"SIP",             description:"Project the future value of your Systematic Investment Plan with compounding growth over time.",      gradient:"linear-gradient(135deg, #10b981 0%, #059669 100%)", shadow:"rgba(16,185,129,0.35)", icon:"trending-up" },
  { id:"loan",     title:"Loan & EMI Calculator", subtitle:"",                description:"Break down your monthly EMI, total interest paid, and full repayment schedule for any loan.",         gradient:"linear-gradient(135deg, #ef4444 0%, #f43f5e 100%)", shadow:"rgba(239,68,68,0.35)",  icon:"home"       },
  { id:"swp",      title:"Investment Calculator", subtitle:"SWP",             description:"Plan your Systematic Withdrawal Plan — know how long your corpus lasts with regular payouts.",       gradient:"linear-gradient(135deg, #f59e0b 0%, #f97316 100%)", shadow:"rgba(245,158,11,0.35)", icon:"wallet"     },
  { id:"returns",  title:"Returns Calculator",    subtitle:"",                description:"Calculate your XIRR across any mix of periodic investments, withdrawals, and a final maturity value.",gradient:"linear-gradient(135deg, #ec4899 0%, #a855f7 100%)", shadow:"rgba(236,72,153,0.35)", icon:"percent" },
];

const LP_ICONS = {
  "calculator":  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><rect x="2" y="5" width="20" height="16" rx="2" ry="2"/><path d="M8 9h8M8 13h8M8 17h4"/><line x1="16" y1="9" x2="16" y2="17"/></svg>,
  "trending-up": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>,
  "wallet":      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><path d="M1 10h22"/><circle cx="17" cy="15" r="1"/></svg>,
  "home":        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
  "percent":     <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M18 6L6 18"/></svg>,
};

// ══════════════════════════════════════════════════════════════════════════════
// SIDEBAR — collapsible panel that slides in from the left
// ══════════════════════════════════════════════════════════════════════════════
function Sidebar({ open, onClose, lightMode, setLightMode, user, onLogin, onLogout }) {
  return (
    <>
      {/* Backdrop */}
      {open && (
        <div
          onClick={onClose}
          style={{
            position: "fixed", inset: 0, zIndex: 400,
            background: "rgba(0,0,0,0.45)",
            backdropFilter: "blur(2px)", WebkitBackdropFilter: "blur(2px)",
          }}
        />
      )}

      {/* Panel */}
      <div style={{
        position: "fixed", top: 0, left: 0, bottom: 0,
        width: 272, zIndex: 500,
        background: "var(--tooltip-bg)",
        borderRight: "1px solid var(--card-border)",
        boxShadow: open ? "8px 0 40px rgba(0,0,0,0.45)" : "none",
        transform: open ? "translateX(0)" : "translateX(-100%)",
        transition: "transform 0.28s cubic-bezier(.4,0,.2,1)",
        display: "flex", flexDirection: "column",
        fontFamily: FONT,
      }}>

        {/* Header row */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "18px 18px 16px",
          borderBottom: "1px solid var(--row-border)",
        }}>
          <img src="FINCALC_dark.png" alt="FinCalc" style={{ height: 32, width: "auto" }} />
          <button
            onClick={onClose}
            style={{
              background: "var(--chip-bg)", border: "1px solid var(--card-border)",
              borderRadius: 8, width: 32, height: 32, cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center",
              color: "var(--text-secondary)", fontSize: 18, lineHeight: 1,
            }}
          >×</button>
        </div>

        {/* Body */}
        <div style={{ padding: "20px 18px", display: "flex", flexDirection: "column", gap: 24, flex: 1 }}>

          {/* Account section */}
          <div>
            <div style={{
              fontSize: 10, fontWeight: 700, letterSpacing: 0.8,
              textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 10,
            }}>Account</div>

            {user === undefined ? null : user === null ? (
              <button
                onClick={() => { onLogin(); onClose(); }}
                style={{
                  width: "100%", display: "flex", alignItems: "center", gap: 10,
                  background: "var(--chip-bg)", border: "1px solid var(--card-border)",
                  borderRadius: 12, padding: "12px 14px", cursor: "pointer",
                  fontSize: 13, fontWeight: 700, color: "var(--text-secondary)",
                }}
              >
                <img
                  src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
                  width={18} height={18} alt=""
                />
                <span>Sign in with Google</span>
              </button>
            ) : (
              <div style={{
                background: "var(--chip-bg)", border: "1px solid var(--card-border)",
                borderRadius: 12, padding: "12px 14px",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                  <img
                    src={user.photoURL}
                    referrerPolicy="no-referrer"
                    alt={user.displayName}
                    style={{ width: 36, height: 36, borderRadius: "50%", flexShrink: 0 }}
                  />
                  <div>
                    <div style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 14 }}>
                      {user.displayName}
                    </div>
                    <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 1 }}>
                      {user.email}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => { onLogout(); onClose(); }}
                  style={{
                    width: "100%", background: "rgba(239,68,68,0.08)",
                    border: "1px solid rgba(239,68,68,0.2)", borderRadius: 8,
                    color: "#ef4444", fontSize: 12, fontWeight: 700,
                    padding: "8px 0", cursor: "pointer",
                  }}
                >Sign out</button>
              </div>
            )}
          </div>

          {/* Appearance section */}
          <div>
            <div style={{
              fontSize: 10, fontWeight: 700, letterSpacing: 0.8,
              textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 10,
            }}>Appearance</div>

            <div style={{
              background: "var(--chip-bg)", border: "1px solid var(--card-border)",
              borderRadius: 12, padding: "4px",
              display: "grid", gridTemplateColumns: "1fr 1fr",
            }}>
              {[
                { label: "Dark",  icon: "🌙", value: false },
                { label: "Light", icon: "☀️", value: true  },
              ].map(({ label, icon, value }) => (
                <button
                  key={label}
                  onClick={() => setLightMode(value)}
                  style={{
                    display: "flex", alignItems: "center", justifyContent: "center",
                    gap: 7, padding: "10px 0", borderRadius: 9, border: "none",
                    cursor: "pointer", fontSize: 13, fontWeight: 700,
                    transition: "all 0.18s",
                    background: lightMode === value ? "var(--card-bg)" : "transparent",
                    color: lightMode === value ? "var(--text-primary)" : "var(--text-muted)",
                    boxShadow: lightMode === value ? "0 1px 6px rgba(0,0,0,0.15)" : "none",
                  }}
                >
                  <span style={{ fontSize: 15 }}>{icon}</span>
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{
          padding: "14px 18px",
          borderTop: "1px solid var(--row-border)",
          color: "var(--text-disabled)", fontSize: 11, textAlign: "center",
        }}>
          FinCalc · Personal Finance Planner · {new Date().getFullYear()}
        </div>
      </div>
    </>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// LANDING PAGE
// ══════════════════════════════════════════════════════════════════════════════
function LandingPage({ onNavigate, lightMode, setLightMode, user, onLogin, onLogout, newTaxState, oldTaxState }) {
  const [hovered,     setHovered]     = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div style={{ minHeight: "100vh", background: "var(--app-bg)", fontFamily: FONT, padding: "0 0 60px" }}>

      {/* Sidebar */}
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        lightMode={lightMode}
        setLightMode={setLightMode}
        user={user}
        onLogin={onLogin}
        onLogout={onLogout}
      />

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <div style={{ textAlign: "center", padding: "40px 24px 40px", position: "relative" }}>

        {/* Hamburger — top-left, scrolls with the page, not sticky */}
        <button
          onClick={() => setSidebarOpen(true)}
          title="Open menu"
          style={{
            position: "absolute", top: 8, left: 8,
            background: "var(--card-bg)", border: "1px solid var(--card-border)",
            borderRadius: 10, width: 40, height: 40, cursor: "pointer",
            display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center", gap: 4,
            backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
            boxShadow: "0 2px 12px rgba(0,0,0,0.2)",
          }}
        >
          {[0, 1, 2].map(i => (
            <span key={i} style={{
              display: "block", width: 18, height: 2,
              background: "var(--text-secondary)", borderRadius: 0,
            }} />
          ))}
        </button>
        <div style={{ boxShadow: lightMode === true ? "0 2px 12px rgba(0,0,0,0.2)" : "0 2px 12px rgba(255, 255, 255, 0.2)", display: "inline-flex", alignItems: "center", gap: 10, background: "var(--chip-bg)", borderRadius: 999, padding: "6px 18px 8px", marginBottom: 24, marginTop: 24 }}>
          <img
            src="FINCALC_dark.png"
            alt="FinCalc Logo"
            style={{ height: "50px", width: "auto", display: "block" }}
          />
        </div>
        <h1 style={{ margin: "0 0 0px", fontSize: "clamp(1rem,5vw,1.5rem)", fontWeight: 800, color: "var(--text-primary)", lineHeight: 1.15, letterSpacing: -1 }}>
          Your Financial Toolkit,<br />
          <span style={{ background: "linear-gradient(90deg, #818cf8, #c084fc, #f472b6)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>All in One Place</span>
        </h1>

        {/* Logged-in welcome note */}
        {user && (
          <p style={{ marginTop: 14, color: "var(--text-secondary)", fontSize: 13 }}>
            Welcome back, <b style={{ color: "var(--text-primary)" }}>{user.displayName?.split(" ")[0]}</b>!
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
          fontSize: 11, fontWeight: 700, letterSpacing: 0.8,
          textTransform: "uppercase", color: "var(--text-muted)",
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
                border: `1.5px solid ${isHov ? "var(--card-border-hover)" : "var(--card-border)"}`,
                borderRadius: 20, padding: "28px 28px 24px",
                transition: "all 0.25s cubic-bezier(.4,0,.2,1)",
                transform: isHov ? "translateY(-6px)" : "translateY(0)",
                boxShadow: isHov ? `0 20px 48px ${calc.shadow}` : "0 2px 12px rgba(0,0,0,0.2)",
                cursor: "pointer", position: "relative", overflow: "hidden",
              }}
            >
              <div style={{ position: "absolute", top: -40, right: -40, width: 140, height: 140, background: calc.gradient, borderRadius: "50%", opacity: isHov ? 0.18 : 0.08, filter: "blur(32px)", transition: "opacity 0.3s", pointerEvents: "none" }} />
              <div style={{ width: 62, height: 62, borderRadius: 16, background: calc.gradient, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", marginBottom: 20, boxShadow: `0 8px 24px ${calc.shadow}`, transition: "transform 0.25s", transform: isHov ? "scale(1.08)" : "scale(1)" }}>
                {LP_ICONS[calc.icon]}
              </div>
              <h2 style={{ margin: "0 0 2px", color: "var(--text-primary)", fontSize: "1.15rem", fontWeight: 700 }}>{calc.title}</h2>
              {calc.subtitle && (
                <div style={{ background: calc.gradient, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", fontWeight: 700, fontSize: "0.95rem", marginBottom: 6 }}>{calc.subtitle}</div>
              )}
              <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem", lineHeight: 1.65, margin: "8px 0 20px" }}>{calc.description}</p>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: calc.gradient, borderRadius: 10, padding: "9px 18px" }}>
                <span style={{ color: "#fff", fontSize: 12, fontWeight: 700 }}>Open Calculator →</span>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ textAlign: "center", marginTop: 56, color: "var(--text-disabled)", fontSize: 13 }}>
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
function AppInner({ states, setters }) {
  const navigate = useNavigate();
  const { login, logout, saveStates } = useAuth();
  const [lightMode, setLightMode] = useState(false);

  // Track the live firebase user for the auth button
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, u => setUser(u ?? null));
    return unsub;
  }, []);

  // ── Auto-save: fire whenever any calculator state changes ────────────────
  // We pass all six states as one object so Firestore gets a single write.
  useEffect(() => {
    saveStates({
      newTax:  states.newTaxState,
      oldTax:  states.oldTaxState,
      sip:     states.sipState,
      swp:     states.swpState,
      loan:    states.loanState,
      returns: states.returnsState,
    });
  }, [
    states.newTaxState,
    states.oldTaxState,
    states.sipState,
    states.swpState,
    states.loanState,
    states.returnsState,
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div data-theme={lightMode ? "light" : "dark"} style={{ minHeight: "100vh" }}>
      <style>{THEME_STYLE}</style>
      <Routes>
        <Route path="/dashboard" element={
          <Dashboard
            newTaxState={states.newTaxState}
            oldTaxState={states.oldTaxState}
            sipState={states.sipState}
            swpState={states.swpState}
            loanState={states.loanState}
            font={FONT}
          />
        } />
        <Route path="/new-tax" element={
          <NewTaxCalculator
            state={states.newTaxState}
            setState={setters.setNewTaxState}
            font={FONT}
          />
        } />
        <Route path="/old-tax" element={
          <OldTaxCalculator
            state={states.oldTaxState}
            setState={setters.setOldTaxState}
            font={FONT}
          />
        } />
        <Route path="/sip" element={
          <SIPCalculator
            state={states.sipState}
            setState={setters.setSipState}
            font={FONT}
          />
        } />
        <Route path="/swp" element={
          <SWPCalculator
            state={states.swpState}
            setState={setters.setSwpState}
            font={FONT}
          />
        } />
        <Route path="/loan" element={
          <LoanCalculator
            state={states.loanState}
            setState={setters.setLoanState}
            font={FONT}
          />
        } />
        <Route path="/returns" element={
          <ReturnsCalculator
            state={states.returnsState}
            setState={setters.setReturnsState}
            font={FONT}
          />
        } />
        <Route path="/" element={
          <LandingPage
            onNavigate={id => navigate(`/${id}`)}
            lightMode={lightMode}
            setLightMode={setLightMode}
            user={user}
            onLogin={login}
            onLogout={logout}
            newTaxState={states.newTaxState}
            oldTaxState={states.oldTaxState}
          />
        } />
      </Routes>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// ROOT APP — owns all calculator states + wraps with AuthProvider
// ══════════════════════════════════════════════════════════════════════════════
export default function App() {
  // ── All six calculator states live here, unchanged from before ────────────
  const [newTaxState,  setNewTaxState]  = useState(DEFAULTS.newTax);
  const [oldTaxState,  setOldTaxState]  = useState(DEFAULTS.oldTax);
  const [sipState,     setSipState]     = useState(DEFAULTS.sip);
  const [swpState,     setSwpState]     = useState(DEFAULTS.swp);
  const [loanState,    setLoanState]    = useState(DEFAULTS.loan);
  const [returnsState, setReturnsState] = useState(DEFAULTS.returns);

  // Called by AuthProvider after login (with Firestore data) or logout (with
  // DEFAULTS), atomically updating all six states at once.
  const handleStatesLoaded = useCallback((loaded) => {
    setNewTaxState(loaded.newTax);
    setOldTaxState(loaded.oldTax);
    setSipState(loaded.sip);
    setSwpState(loaded.swp);
    setLoanState(loaded.loan);
    setReturnsState(loaded.returns);
  }, []);

  // ── Warn on accidental page reload ───────────────────────────────────────
  useEffect(() => {
    const handler = e => {
      e.preventDefault();
      e.returnValue = "Your calculations will be lost. Are you sure you want to leave?";
      return e.returnValue;
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  const states  = { newTaxState, oldTaxState, sipState, swpState, loanState, returnsState };
  const setters = { setNewTaxState, setOldTaxState, setSipState, setSwpState, setLoanState, setReturnsState };

  return (
    <AuthProvider onStatesLoaded={handleStatesLoaded}>
      <AppInner states={states} setters={setters} />
    </AuthProvider>
  );
}