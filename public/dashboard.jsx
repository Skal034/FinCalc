// ─────────────────────────────────────────────────────────────────────────────
// FINANCIAL DASHBOARD  •  Salary comparison · Investments · Loans
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useMemo, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useIsMobile } from "./use-mobile";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import { FUND_CATEGORIES } from "./sip-calculator";
import { useCalcResult } from "./api";
import { useAuth } from "./auth-context";
import { logger } from "./logger";
import {
  cur, lakh, fmtINR,
  BAR_RADIUS, AXIS_TICK,
  Card, SectionTitle,
  CalcHeader, CalcStatusBar, ChartTooltip,
  FloatingCalculator,
} from "./shared-ui";

const dashLog = logger.child("dashboard");
import AIInsightsCard from "./ai-insights";
import { GoalSection, computeRetirementCorpora } from "./goal-planner";
import { NameInputModal } from "./name-input-modal";

// ── Theme ────────────────────────────────────────────────────────────────────
const DASH_GRAD = "linear-gradient(135deg, #7c3aed 0%, #4f46e5 50%, #06b6d4 100%)";
const ACCENT    = "#7c3aed";
const NEW_GRAD  = "linear-gradient(135deg, #0ea5e9 0%, #06b6d4 100%)";
const NEW_ACC   = "#0ea5e9";
const OLD_GRAD  = "linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)";
const OLD_ACC   = "#8b5cf6";
const C_GRN     = "#10b981";
const C_RED     = "#ef4444";
const C_AMB     = "#f59e0b";
const C_BLUE    = "#38bdf8";

// ── Holding category definitions (Financial Snapshot card) ───────────────────
const HOLDING_CATEGORIES = [
  { value: "stocks",    label: "Stocks / Direct Equity", col: "#10b981", growth: 12  },
  { value: "property",  label: "Real Estate / Property", col: "#f59e0b", growth: 8   },
  { value: "emergency", label: "Emergency Fund",         col: "#38bdf8", growth: 4   },
  { value: "fd",        label: "Fixed Deposit / Bonds",  col: "#8b5cf6", growth: 7   },
  { value: "savings",   label: "Savings / Cash",         col: "#06b6d4", growth: 3.5 },
  { value: "crypto",    label: "Crypto / Alternative",   col: "#f97316", growth: 15  },
  { value: "other",     label: "Other Asset",            col: "#94a3b8", growth: 7   },
];

// ── NAV live-data hook — 12 h localStorage cache per scheme code ─────────────
const NAV_TTL = 12 * 60 * 60 * 1000;
function navCacheGet(code) {
  try {
    const raw = localStorage.getItem(`navCache_${code}`);
    if (!raw) return null;
    const e = JSON.parse(raw);
    if (Date.now() - e.fetchedAt > NAV_TTL) return null;
    return e;
  } catch { return null; }
}
function navCacheSet(code, entry) {
  try { localStorage.setItem(`navCache_${code}`, JSON.stringify({ ...entry, fetchedAt: Date.now() })); } catch {}
}
function stockCacheGet(symbol) {
  try {
    const raw = localStorage.getItem(`stockCache_${symbol}`);
    if (!raw) return null;
    const e = JSON.parse(raw);
    if (Date.now() - e.fetchedAt > NAV_TTL) return null;
    return e;
  } catch { return null; }
}
function stockCacheSet(symbol, entry) {
  try { localStorage.setItem(`stockCache_${symbol}`, JSON.stringify({ ...entry, fetchedAt: Date.now() })); } catch {}
}
function useNavData(codes) {
  const [navMap,   setNavMap]   = useState({});
  const [navError, setNavError] = useState(false);
  const key = [...codes].sort().join(",");
  useEffect(() => {
    if (!codes.length) return;
    let alive = true;
    setNavError(false);
    Promise.all(codes.map(async code => {
      const cached = navCacheGet(code);
      if (cached) return [code, cached];
      try {
        const res  = await fetch(`/api/mf/nav/${code}`);
        const json = await res.json();
        if (json.status === "SUCCESS" && json.data?.[0]) {
          const entry = { nav: parseFloat(json.data[0].nav), date: json.data[0].date, schemeName: json.meta?.scheme_name ?? "" };
          navCacheSet(code, entry);
          return [code, entry];
        }
        dashLog.warn(`NAV fetch: unexpected response for ${code}`, json);
      } catch (err) {
        dashLog.warn(`NAV fetch failed for ${code}`, err.message);
      }
      return null;
    })).then(results => {
      if (!alive) return;
      const failed = results.some(r => r === null);
      if (failed) setNavError(true);
      setNavMap(prev => {
        const next = { ...prev };
        results.forEach(r => { if (r) next[r[0]] = r[1]; });
        return next;
      });
    });
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { navMap, navError };
}

function useStockData(symbols) {
  const [stockMap,   setStockMap]   = useState({});
  const [stockError, setStockError] = useState(false);
  const key = [...symbols].sort().join(",");
  useEffect(() => {
    if (!symbols.length) return;
    let alive = true;
    setStockError(false);
    Promise.all(symbols.map(async symbol => {
      const cached = stockCacheGet(symbol);
      if (cached) return [symbol, cached];
      try {
        const res   = await fetch(`/api/stock/price?symbol=${encodeURIComponent(symbol)}`);
        const entry = await res.json();
        if (!entry || !entry.price) {
          dashLog.warn(`Stock fetch: no price for ${symbol}`, entry);
          return null;
        }
        stockCacheSet(symbol, entry);
        return [symbol, entry];
      } catch (err) {
        dashLog.warn(`Stock fetch failed for ${symbol}`, err.message);
      }
      return null;
    })).then(results => {
      if (!alive) return;
      const failed = results.some(r => r === null);
      if (failed) setStockError(true);
      setStockMap(prev => {
        const next = { ...prev };
        results.forEach(r => { if (r) next[r[0]] = r[1]; });
        return next;
      });
    });
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { stockMap, stockError };
}

// ── Effective monthly rate — mirrors sip-calculator.jsx ──────────────────────
function emr(annualRate, compounding) {
  const r = annualRate / 100;
  if (compounding === "halfyearly") return Math.pow(1 + r / 2, 1 / 6) - 1;
  if (compounding === "yearly")     return Math.pow(1 + r,     1 / 12) - 1;
  if (compounding === "monthly")    return r / 12;
  return Math.pow(1 + r / 4, 1 / 3) - 1; // default: quarterly
}

// ── Current snapshot value of an FD or RD as of today ────────────────────────
function bankCurrentValue(item) {
  const [sM, sY] = (item.startDate || "0-2026").split("-").map(Number);
  const now = new Date();
  const n   = Math.max(0, (now.getFullYear() - sY) * 12 + (now.getMonth() - sM));
  const r   = emr(item.returnRate || 0, item.compounding ?? "quarterly");
  if (item.mode === "fd") return (item.lumpsum || 0) * Math.pow(1 + r, n);
  if (item.mode === "rd") {
    if (!r || !n) return (item.monthlySIP || 0) * n;
    return (item.monthlySIP || 0) * (Math.pow(1 + r, n) - 1) / r;
  }
  return 0;
}

// ── Current value of any SIP/FD/RD item (used in net worth) ──────────────────
function sipCurrentValue(item, navMap) {
  const mode = item.mode ?? "sip";
  if (mode === "fd" || mode === "rd") return bankCurrentValue(item);
  if (item.schemeCode && navMap[item.schemeCode]) return (item.units || 0) * navMap[item.schemeCode].nav;
  return item.lumpsum || 0;
}

// ── Default calculation result shapes ────────────────────────────────────────
const DEFAULT_TAX_RESULT   = { base: 0, mode: "ctc", flex: 0, finalInHand: 0, totalTax: 0,
  empEPF: 0, empPF: 0, empNPS: 0, taxableIncome: 0, totalExempt: 0, netBonus: 0,
  monthly: { finalInHand: 0, totalTax: 0 } };
const DEFAULT_SIP_RESULT   = { rows: [], totalInvested: 0, finalValue: 0, totalGain: 0, absoluteReturn: 0, extraInvTotal: 0, extraWdrTotal: 0, finalInflAdj: 0, totalCGTax: 0, totalLTCGGain: 0, totalSTCGGain: 0, cgIsDebt: false, totalBankInterest: 0, totalBankInterestTax: 0 };
const DEFAULT_SWP_RESULT   = { rows: [], finalValue: 0, totalWithdrawn: 0, depletionYear: null, inflWithdrawal: 0, extraWdrTotal: 0, extraInvTotal: 0, finalInflAdj: 0 };
const DEFAULT_EMI_RESULT   = { emi: 0, currentEmi: 0, rows: [], totalPaid: 0, totalInterest: 0, totalPrepaid: 0, paidOffMonth: "\u2014", yearly: [], baseInterest: 0, interestSaved: 0, monthsSaved: 0 };
const DEFAULT_DASH_RESULT  = { newR: null, oldR: null, sipResults: [], swpResults: [], loanResults: [] };

// ── Icons ────────────────────────────────────────────────────────────────────
const GRID_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" width="28" height="28">
    <rect x="3" y="3"  width="7" height="7" rx="1.5"/>
    <rect x="14" y="3" width="7" height="7" rx="1.5"/>
    <rect x="3" y="14" width="7" height="7" rx="1.5"/>
    <rect x="14" y="14" width="7" height="7" rx="1.5"/>
  </svg>
);

// ── Small helpers ────────────────────────────────────────────────────────────

/** Red "Remove" pill — two-step: first click asks "Sure?", second click deletes.
 *  Auto-cancels after 3 s or when focus leaves the button. */
function RemovePill({ onClick }) {
  const [confirming, setConfirming] = useState(false);
  const timerRef = useRef(null);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  const startConfirm = e => {
    e.stopPropagation();
    clearTimeout(timerRef.current);
    setConfirming(true);
    timerRef.current = setTimeout(() => setConfirming(false), 3000);
  };
  const doDelete = e => {
    e.stopPropagation();
    clearTimeout(timerRef.current);
    onClick();
  };
  const cancel = () => { clearTimeout(timerRef.current); setConfirming(false); };

  return confirming ? (
    <button onClick={doDelete} onBlur={cancel} autoFocus style={{
      background: "#ef4444", border: "1px solid #ef4444",
      borderRadius: 6, padding: "4px 9px", cursor: "pointer",
      color: "#fff", fontSize: 11, fontWeight: 700, flexShrink: 0, lineHeight: 1,
    }}>Sure?</button>
  ) : (
    <button onClick={startConfirm} style={{
      background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)",
      borderRadius: 6, padding: "4px 9px", cursor: "pointer",
      color: "#ef4444", fontSize: 11, fontWeight: 700, flexShrink: 0, lineHeight: 1,
    }}>✕</button>
  );
}

/** Pencil "Rename" pill */
function RenamePill({ onClick }) {
  return (
    <button onClick={e => { e.stopPropagation(); onClick(); }} title="Rename" style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      background: "rgba(148,163,184,0.12)", border: "1px solid rgba(148,163,184,0.25)",
      borderRadius: 6, padding: "4px 7px", cursor: "pointer",
      color: "var(--text-muted)", fontSize: 13, flexShrink: 0, lineHeight: 1,
    }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="12" height="12"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
    </button>
  );
}

/** Coloured "View" pill */
function EditPill({ onClick, grad }) {
  return (
    <button onClick={e => { e.stopPropagation(); onClick(); }} style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      background: grad, border: "none", borderRadius: 8,
      padding: "4px 9px", cursor: "pointer",
      color: "#fff", fontSize: 13, fontWeight: 700,
      flexShrink: 0, lineHeight: 1,
    }}>👁</button>
  );
}

/** Section label that sits above a block of cards */
function BlockLabel({ children }) {
  return (
    <div style={{
      fontSize: 11, fontWeight: 700, letterSpacing: 0.8,
      textTransform: "uppercase", color: "var(--text-muted)",
      margin: "28px 0 14px",
    }}>{children}</div>
  );
}

/** Thin key-value row inside a card */
function KVRow({ label, value, col, first }) {
  return (
    <div style={{
      display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "7px 0",
      borderTop: first ? "none" : "1px solid var(--row-border)",
    }}>
      <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>{label}</span>
      <span style={{ color: col || "var(--text-primary)", fontWeight: 700, fontSize: 12 }}>{value}</span>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// DASHBOARD HERO CARD — exported so LandingPage can embed it
// ══════════════════════════════════════════════════════════════════════════════
export function DashboardHeroCard({ onNavigate, newTaxState, oldTaxState }) {
  const [hovered, setHovered] = useState(false);
  const isMobile = useIsMobile();

  const { result: newR, error: newTaxError } = useCalcResult("/api/calc/new-tax", newTaxState, DEFAULT_TAX_RESULT);
  const { result: oldR, error: oldTaxError } = useCalcResult("/api/calc/old-tax", oldTaxState, DEFAULT_TAX_RESULT);

  const newWins     = newR.monthly.finalInHand >= oldR.monthly.finalInHand;
  const diff        = Math.abs(newR.monthly.finalInHand - oldR.monthly.finalInHand);
  const winnerLabel = newWins ? "New Tax Regime" : "Old Tax Regime";
  const winnerAcc   = newWins ? NEW_ACC : OLD_ACC;

  const ICON_SM = (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" width="26" height="26">
      <rect x="3" y="3"  width="7" height="7" rx="1.5"/>
      <rect x="14" y="3" width="7" height="7" rx="1.5"/>
      <rect x="3" y="14" width="7" height="7" rx="1.5"/>
      <rect x="14" y="14" width="7" height="7" rx="1.5"/>
    </svg>
  );

  return (
    <div
      onClick={() => onNavigate("dashboard")}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background:   hovered ? "var(--card-bg-hover)" : "var(--card-bg)",
        border:       `1.5px solid ${hovered ? "var(--card-border-hover)" : "var(--card-border)"}`,
        borderRadius: 20,
        padding:      isMobile ? "24px 20px" : "28px 32px",
        transition:   "all 0.25s cubic-bezier(.4,0,.2,1)",
        transform:    hovered ? "translateY(-4px)" : "translateY(0)",
        boxShadow:    hovered ? "0 20px 48px rgba(124,58,237,0.3)" : "0 2px 12px rgba(0,0,0,0.2)",
        cursor:       "pointer",
        position:     "relative", overflow: "hidden",
        display:      "flex",
        flexDirection: isMobile ? "column" : "row",
        alignItems:   isMobile ? "flex-start" : "center",
        justifyContent: "space-between",
        gap: 24,
      }}
    >
      {/* Background orb */}
      <div style={{
        position: "absolute", top: -60, right: -60, width: 240, height: 240,
        background: DASH_GRAD, borderRadius: "50%",
        opacity: hovered ? 0.18 : 0.09, filter: "blur(48px)",
        transition: "opacity 0.3s", pointerEvents: "none",
      }} />

      {/* Left content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Title row */}
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 14 }}>
          <div style={{
            width: 54, height: 54, borderRadius: 14, background: DASH_GRAD,
            display: "flex", alignItems: "center", justifyContent: "center", color: "#fff",
            boxShadow: "0 8px 24px rgba(124,58,237,0.4)",
            transition: "transform 0.25s",
            transform: hovered ? "scale(1.08)" : "scale(1)", flexShrink: 0,
          }}>{ICON_SM}</div>
          <div>
            <h2 style={{ margin: 0, color: "var(--text-primary)", fontSize: "1.2rem", fontWeight: 800, lineHeight: 1.2 }}>
              Financial Dashboard
            </h2>
            <div style={{
              background: DASH_GRAD, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
              fontWeight: 700, fontSize: "0.9rem",
            }}>Complete financial overview</div>
          </div>
        </div>

        <p style={{
          color: "var(--text-secondary)", fontSize: "0.88rem",
          lineHeight: 1.65, margin: "0 0 18px", maxWidth: 540,
        }}>
          Tax regime comparison with winner recommendation, SIP &amp; SWP investment projections,
          and live loan tracking — all in one place.
        </p>
      </div>

      {/* CTA button */}
      <div style={{
        display: "inline-flex", alignItems: "center", gap: 8,
        background: DASH_GRAD, borderRadius: 12, padding: "13px 26px",
        flexShrink: 0,
        boxShadow: "0 4px 16px rgba(124,58,237,0.4)",
        transition: "transform 0.2s",
        transform: hovered ? "scale(1.04)" : "scale(1)",
        alignSelf: isMobile ? "stretch" : "auto",
        justifyContent: "center",
      }}>
        <span style={{ color: "#fff", fontSize: 13, fontWeight: 700, whiteSpace: "nowrap" }}>
          Open Dashboard →
        </span>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// REGIME CARD — one column in the side-by-side tax comparison
// ══════════════════════════════════════════════════════════════════════════════
function RegimeCard({ label, r, grad, acc, wins, onEdit, onRemove }) {
  return (
    <Card style={{ position: "relative", overflow: "hidden" }}>
      {/* Card header */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <div style={{
          width: 30, height: 30, borderRadius: 8, background: grad,
          display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
        }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" width="15" height="15">
            <rect x="2" y="5" width="20" height="16" rx="2"/>
            <path d="M8 9h8M8 13h8"/>
          </svg>
        </div>
        <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 14, flex: 1 }}>{label}</span>
        <div style={{ display: "flex", gap: 6 }}>
          {onEdit && <EditPill onClick={onEdit} grad={grad} />}
          {onRemove && <RemovePill onClick={onRemove} />}
        </div>
      </div>

      {/* Hero: monthly in-hand */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>
          Monthly In-Hand
        </div>
        <div style={{ color: C_GRN, fontWeight: 900, fontSize: 30, lineHeight: 1 }}>
          {lakh(r.monthly.finalInHand)}
        </div>
        <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 3 }}>
          Annual: {lakh(r.finalInHand)}
        </div>
      </div>

      {/* 4-stat mini grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 16 }}>
        {[
          { label: r.mode==="basic" ? "Annual Gross" : "Total CTC", val: lakh(r.base),            col: C_AMB  },
          { label: "Total Tax",        val: lakh(r.totalTax),       col: C_RED  },
          { label: "Taxable Income",   val: lakh(r.taxableIncome),  col: acc    },
          { label: "Total Deductions", val: lakh(r.totalExempt),    col: C_BLUE },
        ].map(({ label: lbl, val, col }) => (
          <div key={lbl} style={{
            background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)",
            borderRadius: 8, padding: "8px 10px",
          }}>
            <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 600, marginBottom: 3 }}>{lbl}</div>
            <div style={{ color: col, fontWeight: 700, fontSize: 13 }}>{val}</div>
          </div>
        ))}
      </div>      {/* Retirement contributions */}
      {(r.empEPF > 0 || r.empPF > 0 || (r.empNPS ?? 0) > 0) && (<>
        <div style={{ height:1, background:"var(--row-border)", margin:"4px 0 10px" }} />
        <div style={{ color:"var(--text-muted)", fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Monthly Contributions</div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:6 }}>
          {[
            {label:"Employer EPF", val:r.empEPF/12},
            {label:"Employee PF",  val:r.empPF/12},
            {label:"Employer NPS", val:(r.empNPS??0)/12},
          ].filter(x=>x.val>0).map(({label,val})=>(
            <div key={label} style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--row-border)", borderRadius:8, padding:"7px 9px" }}>
              <div style={{ color:"var(--text-muted)", fontSize:9, fontWeight:600, marginBottom:2 }}>{label}</div>
              <div style={{ color:C_BLUE, fontWeight:700, fontSize:12 }}>{cur(val)}</div>
            </div>
          ))}
        </div>
      </>)}    </Card>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// INSTANCE CARDS — SIP, SWP, Loan
// ══════════════════════════════════════════════════════════════════════════════
function SIPCard({ item, result = DEFAULT_SIP_RESULT, onRemove, onView, onRename }) {
  const r          = result;
  const mode       = item.mode ?? "sip";
  const isRD       = mode === "rd";
  const isFD       = mode === "fd";
  const isBankMode = isRD || isFD;
  const cat = !isBankMode ? FUND_CATEGORIES.find(c => c.value === (item.category ?? "index")) : null;
  const corpusLabel = isFD ? "Maturity Amount" : isRD ? "Maturity Value" : "Projected Corpus";
  const gainLabel   = isBankMode ? "Total Interest" : "Total Gain";
  const gainValue   = isBankMode ? r.totalBankInterest : r.totalGain;
  const rateLabel   = isBankMode ? "Interest Rate" : "Return Rate";
  return (
    <div style={{ width: 270, flexShrink: 0 }}>
      <Card style={{ height: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <div style={{ width: 26, height: 26, borderRadius: 7, flexShrink: 0, background: "linear-gradient(135deg,#10b981,#059669)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" width="13" height="13"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</div>
              {cat && <span style={{ background: cat.riskCol + "22", color: cat.riskCol, fontSize: 9, fontWeight: 700, padding: "1px 7px", borderRadius: 999, display: "inline-block", marginTop: 2 }}>{cat.label}</span>}
              {isFD  && <span style={{ background: "#a855f722", color: "#a855f7", fontSize: 9, fontWeight: 700, padding: "1px 7px", borderRadius: 999, display: "inline-block", marginTop: 2 }}>Fixed Deposit</span>}
              {isRD  && <span style={{ background: "#38bdf822", color: "#38bdf8", fontSize: 9, fontWeight: 700, padding: "1px 7px", borderRadius: 999, display: "inline-block", marginTop: 2 }}>Recurring Deposit</span>}
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            {onRename && <RenamePill onClick={onRename} />}
            {onView && <EditPill onClick={onView} grad="linear-gradient(135deg,#10b981,#059669)" />}
            <RemovePill onClick={onRemove} />
          </div>
        </div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>{corpusLabel}</div>
          <div style={{ color: C_GRN, fontWeight: 900, fontSize: 26, lineHeight: 1 }}>{lakh(r.finalValue)}</div>
          <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 3 }}>after {item.years} yr{item.years !== 1 ? "s" : ""}{item.extraMonths > 0 ? ` ${item.extraMonths} mo` : ""}</div>
        </div>
        {isFD  && <KVRow first label="Principal"            value={lakh(item.lumpsum)} />}
        {isRD  && <KVRow first label="Monthly Installment"  value={cur(item.monthlySIP)} />}
        {!isBankMode && <KVRow first label="Monthly SIP"    value={cur(item.monthlySIP)} />}
        <KVRow label="Total Invested" value={lakh(r.totalInvested)} />
        <KVRow label={gainLabel}      value={lakh(gainValue)} col={C_GRN} />
        <KVRow label={rateLabel}      value={`${item.returnRate}% p.a.`} />

      </Card>
    </div>
  );
}

function SWPCard({ item, result = DEFAULT_SWP_RESULT, onRemove, onView, onRename }) {
  const r = result;
  const healthy = r.finalValue > 0;
  return (
    <div style={{ width: 270, flexShrink: 0 }}>
      <Card style={{ height: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <div style={{ width: 26, height: 26, borderRadius: 7, flexShrink: 0, background: "linear-gradient(135deg,#f59e0b,#f97316)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" width="13" height="13"><rect x="2" y="5" width="20" height="16" rx="2"/><path d="M2 10h20"/></svg>
            </div>
            <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</span>
          </div>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            {onRename && <RenamePill onClick={onRename} />}
            {onView && <EditPill onClick={onView} grad="linear-gradient(135deg,#f59e0b,#f97316)" />}
            <RemovePill onClick={onRemove} />
          </div>
        </div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>Final Corpus</div>
          <div style={{ color: healthy ? C_GRN : C_RED, fontWeight: 900, fontSize: 26, lineHeight: 1 }}>{lakh(r.finalValue)}</div>
          <div style={{ color: healthy ? C_GRN : C_RED, fontSize: 11, marginTop: 3, fontWeight: 600 }}>
            {r.depletionYear ? `⚠ Depletes Yr ${r.depletionYear}` : `✓ Survives ${item.years} yrs`}
          </div>
        </div>
        <KVRow first label="Starting Corpus"   value={lakh(item.lumpsum)} />
        <KVRow       label="Monthly Withdrawal" value={cur(item.monthlyWithdrawal)} />
        {item.startDate && (() => { const [sm, sy] = item.startDate.split("-").map(Number); return <KVRow label="Start Date" value={`${MN[sm]} ${sy}`} />; })()}
        <KVRow       label="Total Withdrawn"    value={lakh(r.totalWithdrawn)} col={C_AMB} />
        <KVRow       label="Return Rate"        value={`${item.returnRate}% p.a.`} />
      </Card>
    </div>
  );
}

function LoanCard({ item, result = DEFAULT_EMI_RESULT, onRemove, onView, onRename }) {
  const r = result;
  return (
    <div style={{ width: 270, flexShrink: 0 }}>
      <Card style={{ height: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <div style={{ width: 26, height: 26, borderRadius: 7, flexShrink: 0, background: "linear-gradient(135deg,#ef4444,#f43f5e)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" width="13" height="13"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
            </div>
            <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</span>
          </div>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            {onRename && <RenamePill onClick={onRename} />}
            {onView && <EditPill onClick={onView} grad="linear-gradient(135deg,#ef4444,#f43f5e)" />}
            <RemovePill onClick={onRemove} />
          </div>
        </div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>Monthly EMI</div>
          <div style={{ color: C_RED, fontWeight: 900, fontSize: 26, lineHeight: 1 }}>{r.emi > 0 ? cur(r.emi) : "—"}</div>
          <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 3 }}>{item.years} yr loan · {item.annualRate}% p.a.</div>
        </div>
        <KVRow first label="Loan Amount"    value={lakh(item.loanAmount)} />
        <KVRow       label="Total Interest" value={r.totalInterest > 0 ? lakh(r.totalInterest) : "—"} col={C_AMB} />
        <KVRow       label="Total Paid"     value={r.totalPaid > 0 ? lakh(r.totalPaid) : "—"} />
        <KVRow       label="Paid Off By"    value={r.paidOffMonth || "—"} col={C_GRN} />
      </Card>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// SCHEDULED TRANSACTIONS CARD  •  Prepayment & SIP extras reminder
// ══════════════════════════════════════════════════════════════════════════════
const MN = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function ScheduledTransactionsCard({ sipItems, loanItems, sipResults = [] }) {
  const sipWithExtras  = sipItems.filter(i => (i.extraInvestments?.length || 0) + (i.extraWithdrawals?.length || 0) > 0);
  const loanWithExtras = loanItems.filter(i => (i.extraPayments?.length || 0) > 0);
  if (!sipWithExtras.length && !loanWithExtras.length) return null;

  const SCHED_GRAD = "linear-gradient(135deg,#f59e0b,#f97316)";

  const Chip = ({ label, col }) => (
    <span style={{ background: col + "22", color: col, fontSize: 9, fontWeight: 700, padding: "2px 7px", borderRadius: 999, whiteSpace: "nowrap", flexShrink: 0 }}>{label}</span>
  );

  const renderSIPEntry = (e, isWithdrawal) => {
    const col  = isWithdrawal ? C_RED : C_GRN;
    const sign = isWithdrawal ? "−" : "+";
    return (
      <div key={e.id} style={{ display: "flex", gap: 7, alignItems: "center", padding: "5px 0", borderBottom: "1px dashed var(--row-border)", flexWrap: "wrap" }}>
        <Chip label={e.type === "onetime" ? "ONE-OFF" : "RECURRING"} col={e.type === "onetime" ? C_BLUE : "#a855f7"} />
        <span style={{ color: "var(--text-secondary)", fontSize: 12, flex: 1, minWidth: 100 }}>
          {e.type === "onetime"
            ? `${MN[e.month - 1]} · Year ${e.year}`
            : `Every ${MN[e.recMonth - 1]}, Yr ${e.fromYear}–${e.toYear}`}
        </span>
        <span style={{ color: col, fontWeight: 700, fontSize: 12, flexShrink: 0 }}>{sign}{cur(e.amount)}{e.type === "recurring" ? "/yr" : ""}</span>
      </div>
    );
  };

  const renderLoanEntry = (e) => {
    const modeCol   = e.mode === "reduce_emi" ? C_AMB : C_RED;
    const modeLabel = e.mode === "reduce_emi" ? "REDUCE EMI" : "SHORTEN LOAN";
    return (
      <div key={e.id} style={{ display: "flex", gap: 7, alignItems: "center", padding: "5px 0", borderBottom: "1px dashed var(--row-border)", flexWrap: "wrap" }}>
        <Chip label={e.type === "onetime" ? "ONE-OFF" : "RECURRING"} col={e.type === "onetime" ? C_BLUE : "#a855f7"} />
        <Chip label={modeLabel} col={modeCol} />
        <span style={{ color: "var(--text-secondary)", fontSize: 12, flex: 1, minWidth: 100 }}>
          {e.type === "onetime"
            ? `${MN[e.month]} ${e.year}`
            : `Every ${MN[e.recMonth]}, ${e.recStartYear}–${e.recEndYear}`}
        </span>
        <span style={{ color: C_GRN, fontWeight: 700, fontSize: 12, flexShrink: 0 }}>−{cur(e.amount)}{e.type === "recurring" ? "/yr" : ""}</span>
      </div>
    );
  };

  return (
    <Card style={{ marginBottom: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
        <span style={{ width: 3, height: 20, background: SCHED_GRAD, borderRadius: 2, display: "inline-block", flexShrink: 0 }} />
        <div>
          <div style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 15 }}>Scheduled Transactions</div>
          <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 1 }}>Already factored into projections — shown here as a reminder</div>
        </div>
      </div>

      {sipWithExtras.map((i, idx) => {
        const invs = i.extraInvestments || [];
        const wdrs = i.extraWithdrawals || [];
        const origIdx = sipItems.indexOf(i);
        const r = (origIdx >= 0 ? sipResults[origIdx] : null) ?? DEFAULT_SIP_RESULT;
        return (
          <div key={i.id} style={{ marginBottom: 12, paddingBottom: 4, borderBottom: idx < sipWithExtras.length - 1 || loanWithExtras.length > 0 ? "1px solid var(--row-border)" : "none" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 8 }}>
              <span style={{ background: "rgba(16,185,129,0.12)", color: "#10b981", fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 999 }}>SIP</span>
              <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 13 }}>{i.name}</span>
              <span style={{ color: "var(--text-muted)", fontSize: 11 }}>· {invs.length + wdrs.length} transaction{invs.length + wdrs.length !== 1 ? "s" : ""}</span>
            </div>
            {invs.length > 0 && (
              <div style={{ paddingLeft: 12, marginBottom: 4 }}>
                <div style={{ color: C_GRN, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 3 }}>Extra Investments</div>
                {invs.map(e => renderSIPEntry(e, false))}
              </div>
            )}
            {wdrs.length > 0 && (
              <div style={{ paddingLeft: 12, marginTop: invs.length ? 6 : 0 }}>
                <div style={{ color: C_RED, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 3 }}>Extra Withdrawals</div>
                {wdrs.map(e => renderSIPEntry(e, true))}
                {/* CG Tax summary */}
                <div style={{ marginTop: 8, padding: "8px 10px", background: r.cgIsDebt ? "rgba(245,158,11,0.07)" : "rgba(239,68,68,0.07)", border: `1px solid ${r.cgIsDebt ? "rgba(245,158,11,0.25)" : "rgba(239,68,68,0.25)"}`, borderRadius: 8 }}>
                  <div style={{ color: r.cgIsDebt ? C_AMB : C_RED, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>Est. Capital Gains Tax</div>
                  {r.cgIsDebt ? (
                    <div style={{ color: "var(--text-secondary)", fontSize: 11 }}>
                      Total gains: <b style={{ color: "var(--text-primary)" }}>{cur(r.totalLTCGGain + r.totalSTCGGain)}</b>
                      <span style={{ color: "var(--text-muted)", marginLeft: 6 }}>· taxed at slab rate</span>
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>LTCG: <b style={{ color: C_BLUE }}>{cur(r.totalLTCGGain)}</b></span>
                      <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>STCG: <b style={{ color: C_AMB }}>{cur(r.totalSTCGGain)}</b></span>
                      <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>Tax: <b style={{ color: C_RED }}>{cur(r.totalCGTax)}</b></span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}

      {loanWithExtras.map((i, idx) => (
        <div key={i.id} style={{ marginBottom: 12, paddingBottom: 4, borderBottom: idx < loanWithExtras.length - 1 ? "1px solid var(--row-border)" : "none" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 8 }}>
            <span style={{ background: "rgba(239,68,68,0.12)", color: C_RED, fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 999 }}>LOAN</span>
            <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 13 }}>{i.name}</span>
            <span style={{ color: "var(--text-muted)", fontSize: 11 }}>· {i.extraPayments.length} prepayment{i.extraPayments.length !== 1 ? "s" : ""}</span>
          </div>
          <div style={{ paddingLeft: 12 }}>
            {i.extraPayments.map(e => renderLoanEntry(e))}
          </div>
        </div>
      ))}

      <div style={{ color: "var(--text-muted)", fontSize: 10, marginTop: 8, lineHeight: 1.5 }}>
        ✱ SIP year numbers are relative to the investment start. Loan dates are calendar month/year.
      </div>
    </Card>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// FINANCIAL SNAPSHOT  •  Net Worth at a Glance
// ══════════════════════════════════════════════════════════════════════════════
function HoldingsCard({ sipItems, loanItems, loanResults = [], newR, oldR, holdings, onHoldingsChange, navMap = {}, stockPriceMap = {} }) {
  const h   = holdings ?? { epfBalance: 0, vpfBalance: 0, gpfBalance: 0, npsBalance: 0, salaryGrowth: 8, retirementYears: 30, items: [] };
  const upd = fn => onHoldingsChange(fn(h));
  const [labelInput,   setLabelInput]   = useState("");
  const [rawAmt,       setRawAmt]       = useState("");
  const [holdCat,      setHoldCat]      = useState("stocks");
  const [stockSearch,  setStockSearch]  = useState(null); // null | { query, results, loading }
  const [pendingStock, setPendingStock] = useState(null); // null | { symbol, name, exchange }
  const [stockUnits,        setStockUnits]        = useState("");
  const [stockAvgCost,     setStockAvgCost]     = useState("");
  const [stockPurchaseDate, setStockPurchaseDate] = useState("");  // "YYYY-MM"
  const [growthRawMap,      setGrowthRawMap]      = useState({});  // holding id → raw string while typing
  const [stockGrowthRawMap, setStockGrowthRawMap] = useState({});  // stock id → raw string while typing
  const stockSearchTimer = useRef(null);

  // ── Auto-detected: remaining loan balances (from batch API result rows) ─────
  const loanBalances = loanItems.map((item, i) => {
    const res = loanResults[i];
    if (!res?.rows?.length) return { name: item.name, remaining: item.loanAmount };
    const now = new Date();
    const [sm, sy] = (item.startDate || "0-2025").split("-").map(Number);
    const elapsed = (now.getFullYear() - sy) * 12 + (now.getMonth() - sm);
    if (elapsed <= 0) return { name: item.name, remaining: item.loanAmount };
    if (elapsed >= res.rows.length) return { name: item.name, remaining: 0 };
    return { name: item.name, remaining: res.rows[Math.min(elapsed - 1, res.rows.length - 1)].remaining };
  });
  const totalLiabilities = loanBalances.reduce((s, l) => s + l.remaining, 0);

  // ── PF / NPS visibility ────────────────────────────────────────────────────
  const winner = (newR && oldR)
    ? (newR.monthly.finalInHand >= oldR.monthly.finalInHand ? newR : oldR)
    : (newR || oldR);
  const hasPF  = winner ? (winner.empEPF ?? 0) + (winner.empPF ?? 0) > 0 : false;
  const hasVPF = winner ? (winner.vpf  ?? 0) > 0 : false;
  const hasGPF = winner ? (winner.gpf  ?? 0) > 0 : false;
  const hasNPS = winner ? (winner.empNPS ?? 0) > 0 : false;

  // ── Totals ─────────────────────────────────────────────────────────────────
  const pfVal           = (parseFloat(h.epfBalance) || 0) + (parseFloat(h.vpfBalance) || 0) + (parseFloat(h.gpfBalance) || 0);
  const npsVal          = parseFloat(h.npsBalance) || 0;
  const otherAssets     = (h.items || []).reduce((s, it) => s + (it.amount || 0), 0);
  const sipCurrentTotal  = sipItems.reduce((s, i) => s + sipCurrentValue(i, navMap), 0);
  const fdItems          = sipItems.filter(i => i.mode === "fd");
  const nonFdSipItems    = sipItems.filter(i => i.mode !== "fd");
  const fdTotal          = fdItems.reduce((s, i) => s + sipCurrentValue(i, navMap), 0);
  const nonFdSipTotal    = nonFdSipItems.reduce((s, i) => s + sipCurrentValue(i, navMap), 0);
  const stocksTotal      = (h.stocks || []).reduce((sum, st) => {
    const d = stockPriceMap[st.symbol];
    return sum + (d ? (st.units || 0) * d.priceINR : 0);
  }, 0);
  const totalAssets     = sipCurrentTotal + stocksTotal + pfVal + npsVal + otherAssets;
  const netWorth        = totalAssets - totalLiabilities;

  // ── Retirement projection (uses winner annual contributions + holdings accumulated) ──
  const retSalaryGrowth = (parseFloat(h.salaryGrowth) || 8) / 100;
  const retYears        = Math.max(1, parseFloat(h.retirementYears) || 30);
  const pfRate          = 0.0815;
  const npsRate         = 0.10;
  let pfProjected  = pfVal;
  let npsProjected = npsVal;
  const showRetirement = (winner && ((winner.empPF || 0) + (winner.empEPF || 0) + (winner.empNPS || 0) + (winner.vpf || 0) + (winner.gpf || 0)) > 0)
    || (pfVal + npsVal) > 0;
  if (showRetirement && winner) {
    const annualPF     = (winner.empPF || 0) + (winner.empEPF || 0);
    const annualVPFGPF = (winner.vpf || 0) + (winner.gpf || 0);
    const annualNPS    = (winner.empNPS || 0) + (winner.empNPSSelf || 0) + (winner.empNPS1B || 0);
    for (let y = 0; y < retYears; y++) {
      const g = Math.pow(1 + retSalaryGrowth, y);
      pfProjected  = (pfProjected  + (annualPF + annualVPFGPF) * g) * (1 + pfRate);
      npsProjected = (npsProjected + annualNPS * g)                  * (1 + npsRate);
    }
  }

  const addHolding = () => {
    const amt = parseFloat(rawAmt.replace(/,/g, "")) || 0;
    if (!labelInput.trim() || !amt) return;
    upd(p => ({ ...p, items: [...(p.items || []), { id: Date.now(), label: labelInput.trim(), amount: amt, category: holdCat }] }));
    setLabelInput(""); setRawAmt(""); setHoldCat("stocks");
  };

  const runStockSearch = query => {
    clearTimeout(stockSearchTimer.current);
    if (!query.trim()) { setStockSearch(p => p && ({ ...p, loading: false, results: [] })); return; }
    setStockSearch(p => p && ({ ...p, loading: true }));
    stockSearchTimer.current = setTimeout(async () => {
      try {
        const res  = await fetch(`/api/stock/search?q=${encodeURIComponent(query.trim())}`);
        const data = await res.json();
        setStockSearch(p => p && ({ ...p, loading: false, results: Array.isArray(data) ? data : [] }));
      } catch { setStockSearch(p => p && ({ ...p, loading: false, results: [] })); }
    }, 400);
  };

  const addStock = () => {
    if (!pendingStock?.symbol) return;
    const units = parseInt(stockUnits, 10) || 0;
    if (!units) return;
    const avgCost = parseFloat(stockAvgCost) || undefined;
    upd(p => ({ ...p, stocks: [...(p.stocks || []), {
      id: Date.now(), symbol: pendingStock.symbol,
      name: pendingStock.name || pendingStock.symbol,
      exchange: pendingStock.exchange || "", units, avgCostINR: avgCost,
      purchaseDate: stockPurchaseDate || undefined,
    }] }));
    setPendingStock(null); setStockUnits(""); setStockAvgCost(""); setStockPurchaseDate(""); setStockSearch(null);
  };

  const inputSt   = { background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, padding: "8px 10px", outline: "none" };
  const SNAP_GRAD = "linear-gradient(135deg,#6366f1,#8b5cf6)";
  const SNAP_ACC  = "#6366f1";
  // Render helper (called as secHead(...), not <SecHead /> — no nested component concern)
  const secHead = (title, badge, bCol) => (
    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
      <span style={{ color: "var(--text-muted)", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5 }}>{title}</span>
      <span style={{ background: bCol + "18", color: bCol, fontSize: 9, fontWeight: 700, padding: "2px 7px", borderRadius: 999 }}>{badge}</span>
    </div>
  );
  const [secOpen, setSecOpen] = useState({ holdings: false, fds: false, stocks: false, loans: false, pf: false, other: false });
  const secToggle = (key, title, _badge, _bCol, total, totalCol) => (
    <div onClick={() => setSecOpen(p => ({ ...p, [key]: !p[key] }))}
      style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: secOpen[key] ? 8 : 4, cursor: "pointer", userSelect: "none" }}>
      <span style={{ color: "var(--text-muted)", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5 }}>{title}</span>
      {total != null && total > 0 && (
        <span style={{ marginLeft: "auto", color: totalCol || "var(--text-primary)", fontWeight: 800, fontSize: 12 }}>{lakh(total)}</span>
      )}
      <span style={{ marginLeft: total != null && total > 0 ? 4 : "auto", color: "var(--text-muted)", fontSize: 14 }}>{secOpen[key] ? "▾" : "▸"}</span>
    </div>
  );

  return (
    <Card style={{ marginBottom: 8 }}>
      {/* ── Header ── */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18 }}>
        <span style={{ width: 3, height: 20, background: SNAP_GRAD, borderRadius: 2, display: "inline-block", flexShrink: 0 }} />
        <div>
          <div style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 15 }}>Financial Snapshot</div>
          <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 1 }}>Estimated net worth · assets minus liabilities</div>
        </div>
      </div>

      {/* ── Current Holdings (MF & RD) ── */}
      {secToggle("holdings", "Current Holdings", "AUTO", "#10b981", nonFdSipTotal, "#10b981")}
      {secOpen.holdings && (nonFdSipItems.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
          {nonFdSipItems.map(item => {
            const mode         = item.mode ?? "sip";
            const isBankMode   = mode === "fd" || mode === "rd";
            const hasCode      = !isBankMode && !!item.schemeCode;
            const navEntry     = hasCode ? navMap[item.schemeCode] : null;
            const isLinked     = hasCode && !!navEntry;
            const isLoadingNav = hasCode && !navEntry;
            const currentVal   = sipCurrentValue(item, navMap);
            const [sM, sY]     = (item.startDate || "0-2026").split("-").map(Number);
            const startLabel   = `${MN[sM]} ${sY}`;
            const accentCol    = mode === "fd" ? "#a855f7" : mode === "rd" ? "#38bdf8" : isLinked ? "#10b981" : "#94a3b8";
            const badgeLabel   = mode === "fd" ? "FD" : mode === "rd" ? "RD"
              : (isLinked ? "LIVE NAV" : isLoadingNav ? "LOADING" : "UNLINKED");
            const badgeColor   = mode === "fd" ? "#a855f7" : mode === "rd" ? "#38bdf8" : isLinked ? "#10b981" : isLoadingNav ? "#f59e0b" : "#94a3b8";
            return (
              <div key={item.id} style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderLeft: `3px solid ${accentCol}`, borderRadius: 8, padding: "9px 12px 8px" }}>
                {/* Name + badge + value */}
                <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 13 }}>{item.name}</span>
                      <span style={{ background: badgeColor + "22", color: badgeColor, fontSize: 9, fontWeight: 700, padding: "1px 6px", borderRadius: 999 }}>{badgeLabel}</span>
                    </div>
                    <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 3 }}>
                      {isBankMode && mode === "fd" && `${lakh(item.lumpsum || 0)} principal · started ${startLabel}`}
                      {isBankMode && mode === "rd" && `${cur(item.monthlySIP || 0)}/mo · started ${startLabel}`}
                      {!isBankMode && isLinked && `${(item.units || 0).toLocaleString("en-IN", { maximumFractionDigits: 4 })} units · NAV ₹${navEntry.nav.toFixed(4)} · ${navEntry.date}`}
                      {!isBankMode && isLoadingNav && "Fetching live NAV…"}
                      {!isBankMode && !hasCode && (item.lumpsum > 0 ? `${lakh(item.lumpsum)} starting corpus · unlinked` : "Unlinked · no live data")}
                    </div>
                  </div>
                  <div style={{ flexShrink: 0, textAlign: "right" }}>
                    <div style={{ color: accentCol, fontWeight: 800, fontSize: 14 }}>{lakh(currentVal)}</div>
                    {isBankMode && <div style={{ color: "var(--text-muted)", fontSize: 10 }}>est. today</div>}
                    {isLinked  && <div style={{ color: "var(--text-muted)", fontSize: 10 }}>live</div>}
                  </div>
                </div>


              </div>
            );
          })}
          {nonFdSipItems.length > 1 && <KVRow label="Total MF & RD Holdings" value={lakh(nonFdSipTotal)} col="#10b981" />}
        </div>
      ) : (
        <div style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 8 }}>No MF or RD investments yet — add a SIP or RD from the Instruments tab.</div>
      ))}

      {/* ── FD Holdings ── */}
      <div style={{ borderTop: "1px solid var(--row-border)", margin: "12px 0" }} />
      {secToggle("fds", "FD Holdings", "AUTO", "#a855f7", fdTotal, "#a855f7")}
      {secOpen.fds && (fdItems.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
          {fdItems.map(item => {
            const currentVal  = bankCurrentValue(item);
            const [sM, sY]    = (item.startDate || "0-2026").split("-").map(Number);
            const startLabel  = `${MN[sM]} ${sY}`;
            const totalMonths = (item.durationYears || 0) * 12 + (item.durationMonths || 0);
            const r           = emr(item.returnRate || 0, item.compounding ?? "quarterly");
            const maturityVal = (item.lumpsum || 0) * Math.pow(1 + r, totalMonths);
            const matureLabel = totalMonths > 0 ? `${MN[(sM + totalMonths) % 12]} ${sY + Math.floor((sM + totalMonths) / 12)}` : null;
            const compLabel   = { monthly: "monthly", quarterly: "quarterly", semiannual: "semi-annual", annual: "annual" }[item.compounding ?? "quarterly"] ?? "quarterly";
            const interest    = currentVal - (item.lumpsum || 0);
            return (
              <div key={item.id} style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderLeft: "3px solid #a855f7", borderRadius: 8, padding: "9px 12px 8px" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 13 }}>{item.name}</span>
                      <span style={{ background: "#a855f722", color: "#a855f7", fontSize: 9, fontWeight: 700, padding: "1px 6px", borderRadius: 999 }}>FD</span>
                    </div>
                    <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 3 }}>
                      {lakh(item.lumpsum || 0)} principal · {item.returnRate || 0}% p.a. · {compLabel} compounding · started {startLabel}
                    </div>
                    {matureLabel && (
                      <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 1 }}>
                        Matures {matureLabel} · maturity value <span style={{ color: "#a855f7", fontWeight: 700 }}>{lakh(maturityVal)}</span>
                      </div>
                    )}
                    {interest > 0 && (
                      <div style={{ color: C_GRN, fontSize: 11, marginTop: 1, fontWeight: 600 }}>
                        +{lakh(interest)} interest accrued to date
                      </div>
                    )}
                  </div>
                  <div style={{ flexShrink: 0, textAlign: "right" }}>
                    <div style={{ color: "#a855f7", fontWeight: 800, fontSize: 14 }}>{lakh(currentVal)}</div>
                    <div style={{ color: "var(--text-muted)", fontSize: 10 }}>est. today</div>
                  </div>
                </div>
              </div>
            );
          })}
          {fdItems.length > 1 && <KVRow label="Total FD Holdings" value={lakh(fdTotal)} col="#a855f7" />}
        </div>
      ) : (
        <div style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 8 }}>No FDs saved yet — add a Fixed Deposit from the Instruments tab.</div>
      ))}

      {/* ── Stock Portfolio ── */}
      <div style={{ borderTop: "1px solid var(--row-border)", margin: "12px 0" }} />
      {secToggle("stocks", "Stock Portfolio", "MANUAL", "#f97316", stocksTotal, "#f97316")}
      {secOpen.stocks && <>
      <div style={{ color: "var(--text-muted)", fontSize: 11, marginBottom: 10 }}>
        Stocks and ETFs held directly. Add them here for net worth tracking with live prices.
      </div>
      {(h.stocks || []).length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
          {(h.stocks || []).map(st => {
            const d = stockPriceMap[st.symbol];
            const currentVal = d ? (st.units || 0) * d.priceINR : null;
            const costVal = st.avgCostINR ? (st.units || 0) * st.avgCostINR : null;
            const pnl = (currentVal != null && costVal != null) ? currentVal - costVal : null;
            const pnlPct = (pnl != null && costVal > 0) ? (pnl / costVal) * 100 : null;
            return (
              <div key={st.id} style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderLeft: "3px solid #f97316", borderRadius: 8, padding: "9px 12px 8px" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 13 }}>{st.name}</span>
                      <span style={{ background: "#f9731622", color: "#f97316", fontSize: 9, fontWeight: 700, padding: "1px 6px", borderRadius: 999 }}>{st.symbol}</span>
                      {st.exchange && <span style={{ background: "#f9731622", color: "#f97316", fontSize: 9, fontWeight: 700, padding: "1px 6px", borderRadius: 999 }}>{st.exchange}</span>}
                    </div>
                    <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 3 }}>
                      {(st.units || 0).toLocaleString("en-IN")} shares
                      {st.purchaseDate && (() => { const [y,m] = st.purchaseDate.split("-"); return ` · bought ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+m-1]} ${y}`; })()}
                      {d ? (d.currency === "INR"
                        ? ` · ₹${d.price.toFixed(2)}/sh · ${d.date}`
                        : ` · ${d.currency} ${d.price.toFixed(2)} → ₹${d.priceINR.toFixed(2)}/sh · 1 ${d.currency} = ₹${d.fxRate.toFixed(2)} · ${d.date}`)
                      : " · fetching price…"}
                    </div>
                    {pnl != null && (
                      <div style={{ fontSize: 11, marginTop: 2, color: pnl >= 0 ? C_GRN : C_RED, fontWeight: 600 }}>
                        {pnl >= 0 ? "+" : ""}{lakh(pnl)} ({pnlPct != null ? `${pnl >= 0 ? "+" : ""}${pnlPct.toFixed(1)}%` : ""}) · avg cost ₹{st.avgCostINR}/sh
                      </div>
                    )}
                    {(() => {
                      // Show gain type + holding period; tax is shown in aggregate below
                      if (!d || !st.avgCostINR || !st.purchaseDate || pnl == null || pnl <= 0) return null;
                      const [py, pm] = st.purchaseDate.split("-").map(Number);
                      const now = new Date();
                      const heldMonths = (now.getFullYear() * 12 + now.getMonth() + 1) - (py * 12 + pm);
                      const isLTCG = heldMonths >= 12;
                      return (
                        <div style={{ fontSize: 10, marginTop: 2, color: "var(--text-muted)" }}>
                          <span style={{ color: isLTCG ? C_GRN : "#f59e0b", fontWeight: 700 }}>{isLTCG ? "LTCG" : "STCG"}</span>
                          <span style={{ marginLeft: 4 }}>{heldMonths}m held · gain {lakh(pnl)} @ {isLTCG ? "12.5%" : "20%"}</span>
                        </div>
                      );
                    })()}
                  </div>
                  <div style={{ flexShrink: 0, textAlign: "right" }}>
                    <div style={{ color: "#f97316", fontWeight: 800, fontSize: 14 }}>{currentVal != null ? lakh(currentVal) : "—"}</div>
                    {d && <div style={{ color: "var(--text-muted)", fontSize: 10 }}>live</div>}
                  </div>
                  <RemovePill onClick={() => upd(p => ({ ...p, stocks: (p.stocks || []).filter(s => s.id !== st.id) }))} />
                </div>
                {/* Growth rate for goal projections */}
                {(() => {
                  const DEFAULT_STOCK_GROWTH = 12;
                  const effectiveGr = st.growthRate ?? DEFAULT_STOCK_GROWTH;
                  const isCustom    = st.growthRate != null;
                  return (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5 }}>
                      <span style={{ color: "var(--text-muted)", fontSize: 10 }}>Growth rate for goal projections:</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                        <input
                          type="text" inputMode="decimal"
                          value={stockGrowthRawMap[st.id] ?? String(effectiveGr)}
                          onChange={e => {
                            const raw = e.target.value.replace(/[^0-9.]/g, "");
                            setStockGrowthRawMap(p => ({ ...p, [st.id]: raw }));
                            const v = parseFloat(raw);
                            upd(p => ({ ...p, stocks: (p.stocks || []).map(s => s.id === st.id ? { ...s, growthRate: raw === "" || isNaN(v) ? undefined : v } : s) }));
                          }}
                          onBlur={e => {
                            const raw = e.target.value.replace(/[^0-9.]/g, "");
                            const v = parseFloat(raw);
                            const finalVal = raw === "" || isNaN(v) ? undefined : v;
                            setStockGrowthRawMap(p => ({ ...p, [st.id]: finalVal != null ? String(finalVal) : undefined }));
                            upd(p => ({ ...p, stocks: (p.stocks || []).map(s => s.id === st.id ? { ...s, growthRate: finalVal } : s) }));
                          }}
                          style={{ width: 56, background: "var(--input-bg)", border: `1px solid ${isCustom ? "#f9731688" : "var(--input-border)"}`, borderRadius: 5, color: isCustom ? "#f97316" : "var(--text-secondary)", fontSize: 11, fontWeight: 700, padding: "2px 6px", outline: "none", textAlign: "right" }}
                        />
                        <span style={{ color: "var(--text-muted)", fontSize: 11 }}>%</span>
                      </div>
                      {isCustom ? (
                        <button
                          onClick={() => {
                            setStockGrowthRawMap(p => { const n = { ...p }; delete n[st.id]; return n; });
                            upd(p => ({ ...p, stocks: (p.stocks || []).map(s => s.id === st.id ? { ...s, growthRate: undefined } : s) }));
                          }}
                          title={`Reset to default (${DEFAULT_STOCK_GROWTH}%)`}
                          style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: 10, cursor: "pointer", padding: "1px 4px", borderRadius: 4, textDecoration: "underline" }}>
                          reset to {DEFAULT_STOCK_GROWTH}%
                        </button>
                      ) : (
                        <span style={{ color: "var(--text-muted)", fontSize: 10, fontStyle: "italic" }}>default</span>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })}
          {(h.stocks || []).length > 1 && <KVRow label="Total Stock Value" value={lakh(stocksTotal)} col="#f97316" />}
          {(() => {
            const now = new Date();
            let totalLTCG = 0, totalSTCG = 0, count = 0;
            for (const st of (h.stocks || [])) {
              const d = stockPriceMap[st.symbol];
              if (!d || !st.avgCostINR || !st.purchaseDate) continue;
              const pnl = (st.units || 0) * d.priceINR - (st.units || 0) * st.avgCostINR;
              if (pnl <= 0) continue;
              const [py, pm] = st.purchaseDate.split("-").map(Number);
              const heldMonths = (now.getFullYear() * 12 + now.getMonth() + 1) - (py * 12 + pm);
              if (heldMonths >= 12) totalLTCG += pnl; else totalSTCG += pnl;
              count++;
            }
            if (count === 0) return null;
            const netLTCG = Math.max(0, totalLTCG - 125000);
            const aggTax = netLTCG * 0.125 + totalSTCG * 0.20;
            return (
              <div style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--card-border)", borderRadius: 8, padding: "8px 12px", marginTop: 4, fontSize: 11 }}>
                <div style={{ color: "var(--text-secondary)", fontWeight: 700, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>If All Sold Today — Aggregate Tax</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 14px", marginBottom: 4 }}>
                  {totalLTCG > 0 && <span style={{ color: "var(--text-muted)" }}>LTCG gains: <b style={{ color: C_GRN }}>{lakh(totalLTCG)}</b></span>}
                  {totalSTCG > 0 && <span style={{ color: "var(--text-muted)" }}>STCG gains: <b style={{ color: "#f59e0b" }}>{lakh(totalSTCG)}</b></span>}
                </div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ color: "var(--text-muted)" }}>Est. tax:</span>
                  <span style={{ color: aggTax > 0 ? "#f59e0b" : C_GRN, fontWeight: 800, fontSize: 13 }}>{aggTax > 0 ? lakh(aggTax) : "₹0"}</span>
                  <span style={{ color: "var(--text-muted)", fontSize: 10 }}>
                    {totalLTCG > 0 && totalLTCG <= 125000 ? "LTCG within ₹1.25L annual exemption" : totalLTCG > 125000 ? `LTCG after ₹1.25L exemption: ${lakh(netLTCG)} @ 12.5%` : ""}
                    {totalSTCG > 0 && totalLTCG > 0 ? " · " : ""}
                    {totalSTCG > 0 ? `STCG ${lakh(totalSTCG)} @ 20%` : ""}
                  </span>
                </div>
                <div style={{ color: "var(--text-muted)", fontSize: 9, marginTop: 4, opacity: 0.7 }}>₹1.25L LTCG exemption is annual aggregate across all equity gains — not per stock</div>
              </div>
            );
          })()}
        </div>
      )}
      {/* Add stock: search → pick → enter units + optional avg cost */}
      {!pendingStock && !stockSearch && (
        <button onClick={() => setStockSearch({ query: "", results: [], loading: false })}
          style={{ display: "flex", alignItems: "center", gap: 6, background: "#f9731611", border: "1.5px dashed #f97316", borderRadius: 8, color: "#f97316", cursor: "pointer", fontSize: 12, fontWeight: 700, padding: "7px 14px", marginBottom: 4 }}>
          + Add Stock / ETF
        </button>
      )}
      {stockSearch && !pendingStock && (
        <div style={{ marginBottom: 10 }}>
          <input autoFocus type="text" placeholder="Search by name or symbol (e.g. INFY, Apple…)"
            value={stockSearch.query}
            onChange={e => { setStockSearch(p => ({ ...p, query: e.target.value })); runStockSearch(e.target.value); }}
            style={{ ...inputSt, width: "100%", boxSizing: "border-box", marginBottom: 4 }} />
          {stockSearch.loading && <div style={{ color: "var(--text-muted)", fontSize: 11, padding: "4px 0" }}>Searching…</div>}
          {!stockSearch.loading && stockSearch.results.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 3, maxHeight: 180, overflowY: "auto" }}>
              {stockSearch.results.map((r, i) => (
                <button key={i} onClick={() => { setPendingStock(r); }}
                  style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: 7, color: "var(--text-primary)", cursor: "pointer", fontSize: 12, padding: "6px 10px", textAlign: "left" }}>
                  <strong>{r.symbol}</strong> · {r.name} {r.exchange ? `(${r.exchange})` : ""}
                </button>
              ))}
            </div>
          )}
          {!stockSearch.loading && stockSearch.query.trim() && stockSearch.results.length === 0 && (
            <div style={{ color: "var(--text-muted)", fontSize: 11 }}>No results found.</div>
          )}
          <button onClick={() => setStockSearch(null)}
            style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: 11, marginTop: 4, padding: 0 }}>Cancel</button>
        </div>
      )}
      {pendingStock && (
        <div style={{ background: "var(--card-bg-subtle)", border: "1px solid #f97316", borderRadius: 8, marginBottom: 10, padding: "10px 12px" }}>
          <div style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 13, marginBottom: 8 }}>
            {pendingStock.name} <span style={{ color: "#f97316", fontSize: 11 }}>({pendingStock.symbol}{pendingStock.exchange ? ` · ${pendingStock.exchange}` : ""})</span>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 100px" }}>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Shares held *</div>
              <input type="number" min="1" placeholder="e.g. 50" value={stockUnits} onChange={e => setStockUnits(e.target.value)}
                style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
            </div>
            <div style={{ flex: "1 1 120px" }}>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Avg cost/share ₹ (optional)</div>
              <input type="number" min="0" placeholder="for P&L" value={stockAvgCost} onChange={e => setStockAvgCost(e.target.value)}
                style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
            </div>
            <div style={{ flex: "1 1 130px" }}>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Purchase month (optional)</div>
              <input type="month" value={stockPurchaseDate} max={new Date().toISOString().slice(0, 7)}
                onChange={e => setStockPurchaseDate(e.target.value)}
                style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button onClick={addStock}
              style={{ background: "#f97316", border: "none", borderRadius: 7, color: "#fff", cursor: "pointer", flex: 1, fontWeight: 700, padding: "8px 0" }}>
              Add to Portfolio
            </button>
            <button onClick={() => { setPendingStock(null); setStockUnits(""); setStockAvgCost(""); setStockPurchaseDate(""); setStockSearch(null); }}
              style={{ background: "var(--input-bg)", border: "1px solid var(--input-border)", borderRadius: 7, color: "var(--text-muted)", cursor: "pointer", padding: "8px 14px" }}>
              Cancel
            </button>
          </div>
        </div>
      )}
      </>}

      {/* ── Outstanding Loans ── */}
      {loanItems.length > 0 && (
        <>
          <div style={{ borderTop: "1px solid var(--row-border)", margin: "12px 0" }} />
          {secToggle("loans", "Outstanding Loan Balances", "AUTO · EST.", C_BLUE, totalLiabilities, C_RED)}
          {secOpen.loans && (
            <>
              <div style={{ color: "var(--text-muted)", fontSize: 11, marginBottom: 8 }}>Estimated remaining principal based on loan start date and today's date.</div>
              {loanBalances.map((lb, idx) => (
                <KVRow key={idx} label={lb.name} value={lb.remaining > 0 ? `−${lakh(lb.remaining)}` : "Paid off"} col={lb.remaining > 0 ? C_RED : C_GRN} />
              ))}
            </>
          )}
        </>
      )}

      {/* ── PF, NPS & Retirement ── */}
      <div style={{ borderTop: "1px solid var(--row-border)", margin: "12px 0" }} />
      {secToggle("pf", "PF, NPS & Retirement", "MANUAL", C_AMB, pfVal + npsVal, C_AMB)}
      {secOpen.pf && <>
          <div style={{ color: "var(--text-muted)", fontSize: 11, marginBottom: 10 }}>Enter any corpus accumulated in these accounts, even if you are not currently contributing.</div>
          <div style={{ marginBottom: 10 }}>
            <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>EPF Balance (Employee + Employer)</div>
            <input type="text" inputMode="numeric" placeholder="0"
              value={h.epfBalance ? fmtINR(h.epfBalance) : ""}
              onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) upd(p => ({ ...p, epfBalance: s ? parseFloat(s) : 0 })); }}
              style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
          </div>
          <div style={{ marginBottom: 10 }}>
            <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>VPF Balance (Voluntary PF)</div>
            <input type="text" inputMode="numeric" placeholder="0"
              value={h.vpfBalance ? fmtINR(h.vpfBalance) : ""}
              onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) upd(p => ({ ...p, vpfBalance: s ? parseFloat(s) : 0 })); }}
              style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
          </div>
          <div style={{ marginBottom: 10 }}>
            <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>GPF Balance (General PF — Govt employees)</div>
            <input type="text" inputMode="numeric" placeholder="0"
              value={h.gpfBalance ? fmtINR(h.gpfBalance) : ""}
              onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) upd(p => ({ ...p, gpfBalance: s ? parseFloat(s) : 0 })); }}
              style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
          </div>
          <div>
            <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>NPS Accumulated Balance</div>
            <input type="text" inputMode="numeric" placeholder="0"
              value={h.npsBalance ? fmtINR(h.npsBalance) : ""}
              onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) upd(p => ({ ...p, npsBalance: s ? parseFloat(s) : 0 })); }}
              style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
          </div>

          {/* ── Retirement Projection settings ── */}
          {showRetirement && (
            <div style={{ marginTop: 12 }}>
              <div style={{ color: "var(--text-muted)", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>Retirement Projection Settings</div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <div style={{ flex: "1 1 140px" }}>
                  <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Salary Growth % / yr</div>
                  <input type="number" placeholder="8" min="0" max="30"
                    value={h.salaryGrowth ?? 8}
                    onChange={e => upd(p => ({ ...p, salaryGrowth: parseFloat(e.target.value) || 0 }))}
                    style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
                </div>
                <div style={{ flex: "1 1 140px" }}>
                  <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Years to Retirement</div>
                  <input type="number" placeholder="30" min="1" max="50"
                    value={h.retirementYears ?? 30}
                    onChange={e => upd(p => ({ ...p, retirementYears: parseInt(e.target.value) || 1 }))}
                    style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
                </div>
              </div>
            </div>
          )}
          {/* ── Retirement Corpus Projection ── */}
          {showRetirement && <>
          <div style={{ borderTop: "1px solid var(--row-border)", margin: "12px 0" }} />
          {secHead("Retirement Corpus Projection", "PROJECTED", SNAP_ACC)}
          <div style={{ color: "var(--text-muted)", fontSize: 11, marginBottom: 12 }}>
            At {h.salaryGrowth ?? 8}% salary growth · EPF/VPF/GPF @ 8.15% p.a. · NPS @ 10% p.a. · {h.retirementYears ?? 30} years
            {(pfVal + npsVal) > 0 && " · Includes existing balances"}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
            <div style={{ background: "rgba(139,92,246,0.07)", border: "1px solid rgba(139,92,246,0.2)", borderRadius: 12, padding: "14px 16px" }}>
              <div style={{ color: "#8b5cf6", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 }}>EPF + VPF + GPF Corpus</div>
              <div style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 22 }}>{lakh(Math.round(pfProjected))}</div>
              <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 4 }}>Employee + Employer PF + voluntary contributions</div>
            </div>
            <div style={{ background: "rgba(99,102,241,0.07)", border: "1px solid rgba(99,102,241,0.2)", borderRadius: 12, padding: "14px 16px" }}>
              <div style={{ color: SNAP_ACC, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 }}>NPS Corpus</div>
              <div style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 22 }}>{lakh(Math.round(npsProjected))}</div>
              <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 4 }}>Employer + own NPS contributions</div>
            </div>
          </div>
          <div style={{ color: "var(--text-muted)", fontSize: 10 }}>
            * Illustrative only. Actual corpus depends on fund performance, withdrawal rules, and tax treatment at maturity.
          </div>
          </>}
      </>}

      {/* ── Other Holdings ── */}
      <div style={{ borderTop: "1px solid var(--row-border)", margin: "12px 0" }} />
      {secToggle("other", "Other Holdings", "MANUAL", SNAP_ACC, otherAssets, SNAP_ACC)}
      {secOpen.other && <>
      {(h.items || []).length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 10 }}>
          {(h.items || []).map(it => {
            const cat        = HOLDING_CATEGORIES.find(c => c.value === it.category) ?? HOLDING_CATEGORIES[HOLDING_CATEGORIES.length - 1];
            const defaultGr  = cat.growth;
            const effectiveGr = it.growthRate ?? defaultGr;
            const isCustom   = it.growthRate != null;
            return (
              <div key={it.id} style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: 8, padding: "7px 10px", borderLeft: `3px solid ${cat.col}` }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ flex: 1, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={it.label}>{it.label}</span>
                  <span style={{ color: cat.col, fontSize: 10, fontWeight: 700, flexShrink: 0 }}>{cat.label}</span>
                  <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 13, flexShrink: 0 }}>{lakh(it.amount)}</span>
                  <RemovePill onClick={() => upd(p => ({ ...p, items: (p.items || []).filter(i => i.id !== it.id) }))} />
                </div>
                {/* Growth rate row */}
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5 }}>
                  <span style={{ color: "var(--text-muted)", fontSize: 10 }}>Growth rate used for goal projections:</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                    <input
                      type="text" inputMode="decimal"
                      value={growthRawMap[it.id] ?? String(effectiveGr)}
                      onChange={e => {
                        const raw = e.target.value.replace(/[^0-9.]/g, "");
                        setGrowthRawMap(p => ({ ...p, [it.id]: raw }));
                        const v = parseFloat(raw);
                        upd(p => ({ ...p, items: (p.items || []).map(i => i.id === it.id ? { ...i, growthRate: raw === "" || isNaN(v) ? undefined : v } : i) }));
                      }}
                      onBlur={e => {
                        const raw = e.target.value.replace(/[^0-9.]/g, "");
                        const v = parseFloat(raw);
                        const finalVal = raw === "" || isNaN(v) ? undefined : v;
                        setGrowthRawMap(p => ({ ...p, [it.id]: finalVal != null ? String(finalVal) : undefined }));
                        upd(p => ({ ...p, items: (p.items || []).map(i => i.id === it.id ? { ...i, growthRate: finalVal } : i) }));
                      }}
                      style={{ width: 56, background: "var(--input-bg)", border: `1px solid ${isCustom ? cat.col + "88" : "var(--input-border)"}`, borderRadius: 5, color: isCustom ? cat.col : "var(--text-secondary)", fontSize: 11, fontWeight: 700, padding: "2px 6px", outline: "none", textAlign: "right" }}
                    />
                    <span style={{ color: "var(--text-muted)", fontSize: 11 }}>%</span>
                  </div>
                  {isCustom ? (
                    <button
                      onClick={() => {
                        setGrowthRawMap(p => { const n = { ...p }; delete n[it.id]; return n; });
                        upd(p => ({ ...p, items: (p.items || []).map(i => i.id === it.id ? { ...i, growthRate: undefined } : i) }));
                      }}
                      title={`Reset to category default (${defaultGr}%)`}
                      style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: 10, cursor: "pointer", padding: "1px 4px", borderRadius: 4, textDecoration: "underline" }}>
                      reset to {defaultGr}%
                    </button>
                  ) : (
                    <span style={{ color: "var(--text-muted)", fontSize: 10, fontStyle: "italic" }}>category default</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input value={labelInput} onChange={e => setLabelInput(e.target.value)} onKeyDown={e => e.key === "Enter" && addHolding()} placeholder="e.g. Stocks Portfolio, Emergency Fund" style={{ ...inputSt, flex: "2 1 150px" }} />
        <select value={holdCat} onChange={e => setHoldCat(e.target.value)} style={{ ...inputSt, flex: "1 1 120px", cursor: "pointer" }}>
          {HOLDING_CATEGORIES.map(c => <option key={c.value} value={c.value} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{c.label}</option>)}
        </select>
        <input value={rawAmt} onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setRawAmt(s ? fmtINR(s) : ""); }} onKeyDown={e => e.key === "Enter" && addHolding()} placeholder="₹ Amount" inputMode="numeric" style={{ ...inputSt, flex: "1 1 90px" }} />
        <button onClick={addHolding} style={{ flexShrink: 0, background: SNAP_GRAD, border: "none", borderRadius: 8, padding: "8px 16px", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>+ Add</button>
      </div>
      </>}

      {/* ── Net Worth Summary ── */}
      <div style={{ borderTop: "1.5px solid var(--row-border)", marginTop: 16, paddingTop: 14 }}>
        <KVRow first label="Total Assets"      value={lakh(totalAssets)}       col={C_GRN} />
        {totalLiabilities > 0 && <KVRow label="Total Liabilities" value={`−${lakh(totalLiabilities)}`} col={C_RED} />}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: netWorth >= 0 ? "rgba(99,102,241,0.08)" : "rgba(239,68,68,0.08)", border: `1.5px solid ${netWorth >= 0 ? "rgba(99,102,241,0.3)" : "rgba(239,68,68,0.3)"}`, borderRadius: 10, padding: "12px 14px", marginTop: 8 }}>
          <span style={{ color: "var(--text-secondary)", fontWeight: 700, fontSize: 13 }}>Estimated Net Worth</span>
          <span style={{ color: netWorth >= 0 ? SNAP_ACC : C_RED, fontWeight: 900, fontSize: 22 }}>
            {netWorth < 0 ? "−" : ""}{lakh(Math.abs(netWorth))}
          </span>
        </div>
        <div style={{ color: "var(--text-muted)", fontSize: 10, marginTop: 6, lineHeight: 1.5 }}>
          ✱ Loan balances estimated from loan start date. FD/RD values auto-calculated to today. Linked mutual funds use live NAV × units. Stocks use live price × shares. Unlinked SIPs show starting corpus. Future SIP projections are not included.
        </div>
      </div>
    </Card>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// BUDGET SUMMARY CARD  •  Monthly / Yearly toggle
// ══════════════════════════════════════════════════════════════════════════════
function BudgetSummaryCard({ newR, oldR, sipItems, swpItems, loanItems, loanResults = [], expenseItems, yearlyExpenses = [], epfMonthly = 0, onExpensesChange, onYearlyExpensesChange, otherIncomes = [], yearlyOtherIncomes = [], onOtherIncomesChange, onYearlyOtherIncomesChange }) {
  const [view, setView]               = useState("monthly");
  const [labelInput, setLabelInput]   = useState("");
  const [rawAmt,     setRawAmt]       = useState("");
  const [yLabelInput, setYLabelInput] = useState("");
  const [yRawAmt,    setYRawAmt]      = useState("");
  const [addAsInvest,  setAddAsInvest]  = useState(false);
  const [yAddAsInvest, setYAddAsInvest] = useState(false);
  const [incLabelInput,  setIncLabelInput]  = useState("");
  const [incRawAmt,      setIncRawAmt]      = useState("");
  const [yIncLabelInput, setYIncLabelInput] = useState("");
  const [yIncRawAmt,     setYIncRawAmt]     = useState("");
  const [expOpen, setExpOpen] = useState(true);
  const [incOpen, setIncOpen] = useState(true);

  const isYearly = view === "yearly";

  // ── Salary source ──────────────────────────────────────────────────────────
  const salarySource = useMemo(() => {
    const get = (r, label) => ({ amount: r.monthly.finalInHand, label, netBonus: r.netBonus || 0 });
    if (newR && oldR) return newR.monthly.finalInHand >= oldR.monthly.finalInHand ? get(newR, "Salary · New Regime") : get(oldR, "Salary · Old Regime");
    if (newR) return get(newR, "Salary · New Regime");
    if (oldR) return get(oldR, "Salary · Old Regime");
    return null;
  }, [newR, oldR]);

  // ── Monthly base figures ───────────────────────────────────────────────────
  const swpMonthly   = swpItems.reduce((s, item) => s + item.monthlyWithdrawal, 0);
  const mEmi         = loanResults.reduce((s, r) => s + r.emi, 0);
  const activeSipItems = sipItems.filter(item => item.mode !== "fd" && (item.monthlySIP || 0) > 0);
  const mSip           = activeSipItems.reduce((s, item) => s + item.monthlySIP, 0);
  const mInvest         = expenseItems.reduce((s, e) => s + (e.isInvestment ? (e.amount || 0) : 0), 0);
  const mLiving         = expenseItems.reduce((s, e) => s + (e.amount || 0), 0);
  const mNonInvest      = mLiving - mInvest;
  const mInvestCount    = expenseItems.filter(e => e.isInvestment).length;
  const mNonInvestCount = expenseItems.length - mInvestCount;
  const oneTimeTotal    = yearlyExpenses.reduce((s, e) => s + (e.amount || 0), 0);
  const yInvest         = yearlyExpenses.reduce((s, e) => s + (e.isInvestment ? (e.amount || 0) : 0), 0);
  const yNonInvest      = oneTimeTotal - yInvest;
  const yInvestCount    = yearlyExpenses.filter(e => e.isInvestment).length;
  const yNonInvestCount = yearlyExpenses.length - yInvestCount;

  // ── Scale by view — all recurring amounts × mult, one-time added for yearly ─
  const mult          = isYearly ? 12 : 1;
  const mOtherIncome  = otherIncomes.reduce((s, e) => s + (e.amount || 0), 0);
  const yOtherIncome  = yearlyOtherIncomes.reduce((s, e) => s + (e.amount || 0), 0);
  const totalInflow   = ((salarySource?.amount ?? 0) + swpMonthly + epfMonthly + mOtherIncome) * mult + (isYearly ? yOtherIncome + (salarySource?.netBonus || 0) : 0);
  const totalOutflow  = (mEmi + mSip + epfMonthly + mLiving) * mult + (isYearly ? oneTimeTotal : 0);
  const netSurplus  = totalInflow - totalOutflow;
  const hasSurplus  = netSurplus >= 0;

  // ── Ratio chips — fully loaded (one-time factored into yearly rates) ───────
  const savingsRate = totalInflow > 0 ? (netSurplus / totalInflow) * 100 : null;
  const dtiRatio    = totalInflow > 0 && mEmi > 0 ? (mEmi * mult / totalInflow) * 100 : null;
  const totalInvestments = (mSip + epfMonthly + mInvest) * mult + (isYearly ? yInvest : 0);
  const investRate  = totalInflow > 0 && totalInvestments > 0
    ? (totalInvestments / totalInflow) * 100 : null;

  // ── Allocation bar ─────────────────────────────────────────────────────────
  const surplusSeg = Math.max(0, netSurplus);
  const xInvest    = mInvest * mult + (isYearly ? yInvest : 0);
  const barSegs = totalInflow > 0 ? [
    mEmi * mult       > 0 && { key: "EMIs",        pct: (mEmi * mult)       / totalInflow, col: C_RED     },
    mSip * mult       > 0 && { key: "SIPs",        pct: (mSip * mult)       / totalInflow, col: "#6366f1" },
    epfMonthly * mult > 0 && { key: "EPF",         pct: (epfMonthly * mult) / totalInflow, col: "#0d9488" },
    xInvest           > 0 && { key: "Investments", pct: xInvest             / totalInflow, col: "#a855f7" },
    mNonInvest * mult > 0 && { key: "Expenses",    pct: (mNonInvest * mult) / totalInflow, col: C_AMB     },
    (isYearly ? yNonInvest : 0) > 0 && { key: "One-time",    pct: yNonInvest / totalInflow, col: "#ec4899" },
    surplusSeg        > 0 && { key: "Surplus",     pct: surplusSeg          / totalInflow, col: C_GRN     },
  ].filter(Boolean) : [];

  // ── Amortized yearly expense impact (shown only in monthly view) ───────────
  // Net one-time drag = yearly expenses minus yearly incomes excluded from monthly view
  const netBonus              = salarySource?.netBonus || 0;
  const yNetOneTime           = oneTimeTotal - yOtherIncome - netBonus; // positive = net cost, negative = net windfall
  const amortizedYearly       = yNetOneTime / 12;
  const effectiveMonthly      = netSurplus - amortizedYearly;
  const pendingExpenseAmt     = parseFloat(rawAmt.replace(/,/g, "")) || 0;
  const yearlySurplusAfterAdd = (netSurplus - pendingExpenseAmt) * 12 - yNetOneTime;
  const showAddExpenseWarning = !isYearly && pendingExpenseAmt > 0 && yearlySurplusAfterAdd <= 0;

  // ── Add handlers ───────────────────────────────────────────────────────────
  const addExpense = () => {
    const amt = parseFloat(rawAmt.replace(/,/g, ""));
    if (!labelInput.trim() || !amt || amt <= 0) return;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    onExpensesChange([...expenseItems, { id, label: labelInput.trim(), amount: amt, isInvestment: addAsInvest }]);
    setLabelInput(""); setRawAmt(""); setAddAsInvest(false);
  };

  const addYearlyExpense = () => {
    const amt = parseFloat(yRawAmt.replace(/,/g, ""));
    if (!yLabelInput.trim() || !amt || amt <= 0) return;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    onYearlyExpensesChange([...yearlyExpenses, { id, label: yLabelInput.trim(), amount: amt, isInvestment: yAddAsInvest }]);
    setYLabelInput(""); setYRawAmt(""); setYAddAsInvest(false);
  };

  const addOtherIncome = () => {
    const amt = parseFloat(incRawAmt.replace(/,/g, ""));
    if (!incLabelInput.trim() || !amt || amt <= 0) return;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    onOtherIncomesChange([...otherIncomes, { id, label: incLabelInput.trim(), amount: amt }]);
    setIncLabelInput(""); setIncRawAmt("");
  };

  const addYearlyOtherIncome = () => {
    const amt = parseFloat(yIncRawAmt.replace(/,/g, ""));
    if (!yIncLabelInput.trim() || !amt || amt <= 0) return;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    onYearlyOtherIncomesChange([...yearlyOtherIncomes, { id, label: yIncLabelInput.trim(), amount: amt }]);
    setYIncLabelInput(""); setYIncRawAmt("");
  };

  return (
    <Card style={{ marginBottom: 8 }}>
      {/* Header with toggle */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18, flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 3, height: 20, background: DASH_GRAD, borderRadius: 2, display: "inline-block", flexShrink: 0 }} />
          <span style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 15 }}>
            {isYearly ? "Yearly" : "Monthly"} Budget Summary
          </span>
        </div>
        {/* Monthly / Yearly pill toggle */}
        <div style={{ display: "flex", background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: 10, padding: 3, gap: 2 }}>
          {["monthly", "yearly"].map(v => (
            <button key={v} onClick={() => setView(v)} style={{
              padding: "5px 14px", borderRadius: 8, border: "none", cursor: "pointer",
              fontWeight: 700, fontSize: 12,
              background: view === v ? DASH_GRAD : "transparent",
              color: view === v ? "#fff" : "var(--text-muted)",
              transition: "all 0.2s",
            }}>
              {v === "monthly" ? "Monthly" : "Yearly"}
            </button>
          ))}
        </div>
      </div>

      {/* Hero surplus + ratio chips */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start", marginBottom: 20 }}>
        <div style={{ minWidth: 160 }}>
          <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>
            Net {isYearly ? "Yearly" : "Monthly"} {hasSurplus ? "Surplus" : "Deficit"}
          </div>
          <div style={{ color: hasSurplus ? C_GRN : C_RED, fontWeight: 900, fontSize: 30, lineHeight: 1, marginBottom: 4 }}>
            {hasSurplus ? "+" : "−"}{lakh(Math.abs(netSurplus))}
          </div>
          <div style={{ color: "var(--text-muted)", fontSize: 11 }}>
            In {lakh(totalInflow)} · Out {lakh(totalOutflow)}
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {savingsRate !== null && (
            <div style={{ background: "var(--card-bg-subtle)", border: `1px solid ${savingsRate >= 20 ? C_GRN + "44" : savingsRate >= 10 ? C_AMB + "44" : C_RED + "44"}`, borderRadius: 10, padding: "7px 13px", textAlign: "center" }}>
              <div style={{ color: "var(--text-muted)", fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 }}>Savings Rate</div>
              <div style={{ color: savingsRate >= 20 ? C_GRN : savingsRate >= 10 ? C_AMB : C_RED, fontWeight: 800, fontSize: 16 }}>{savingsRate.toFixed(1)}%</div>
            </div>
          )}
          {dtiRatio !== null && (
            <div style={{ background: "var(--card-bg-subtle)", border: `1px solid ${dtiRatio <= 30 ? C_GRN + "44" : dtiRatio <= 40 ? C_AMB + "44" : C_RED + "44"}`, borderRadius: 10, padding: "7px 13px", textAlign: "center" }}>
              <div style={{ color: "var(--text-muted)", fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 }}>Debt / Income</div>
              <div style={{ color: dtiRatio <= 30 ? C_GRN : dtiRatio <= 40 ? C_AMB : C_RED, fontWeight: 800, fontSize: 16 }}>{dtiRatio.toFixed(1)}%</div>
            </div>
          )}
          {investRate !== null && (
            <div style={{ background: "var(--card-bg-subtle)", border: `1px solid ${investRate >= 15 ? C_GRN + "44" : C_AMB + "44"}`, borderRadius: 10, padding: "7px 13px", textAlign: "center" }}>
              <div style={{ color: "var(--text-muted)", fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 }}>Investment Rate</div>
              <div style={{ color: investRate >= 15 ? C_GRN : C_AMB, fontWeight: 800, fontSize: 16 }}>{investRate.toFixed(1)}%</div>
            </div>
          )}
        </div>
      </div>

      {/* Amortized yearly net impact warning — monthly view only */}
      {!isYearly && (oneTimeTotal > 0 || yOtherIncome > 0 || netBonus > 0) && (
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start", background: yNetOneTime > 0 ? "rgba(245,158,11,0.08)" : "rgba(16,185,129,0.07)", border: `1px solid ${yNetOneTime > 0 ? "rgba(245,158,11,0.3)" : "rgba(16,185,129,0.3)"}`, borderRadius: 10, padding: "10px 14px", marginBottom: 20, fontSize: 12, lineHeight: 1.5 }}>
          <span style={{ fontSize: 15, flexShrink: 0, marginTop: 1 }}>{yNetOneTime > 0 ? "⚠" : "ℹ"}</span>
          <div style={{ color: "var(--text-secondary)" }}>
            {oneTimeTotal > 0 && <><span style={{ color: C_AMB, fontWeight: 700 }}>{lakh(oneTimeTotal)}/yr in non-recurring expenses</span> not shown here.</>}
            {(yOtherIncome > 0 || netBonus > 0) && <>{oneTimeTotal > 0 ? " Offset by " : <span style={{ color: C_GRN, fontWeight: 700 }}>Non-recurring income of </span>}<span style={{ color: C_GRN, fontWeight: 700 }}>{lakh(yOtherIncome + netBonus)}/yr</span>{" ("}{[netBonus > 0 && "bonus", yOtherIncome > 0 && "other income"].filter(Boolean).join(" + ")}{")"}.</>}
            {" "}Net yearly one-time impact: <b style={{ color: yNetOneTime > 0 ? C_AMB : C_GRN }}>{yNetOneTime >= 0 ? "−" : "+"}{lakh(Math.abs(amortizedYearly))}/mo</b>. Effective monthly surplus:{" "}
            <b style={{ color: effectiveMonthly >= 0 ? C_GRN : C_RED }}>{effectiveMonthly >= 0 ? "+" : "−"}{lakh(Math.abs(effectiveMonthly))}</b>.
          </div>
        </div>
      )}

      {/* Allocation bar */}
      {barSegs.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", height: 10, borderRadius: 999, overflow: "hidden", gap: 2 }}>
            {barSegs.map(s => (
              <div key={s.key} style={{ width: `${(s.pct * 100).toFixed(2)}%`, background: s.col, transition: "width 0.4s" }} />
            ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", marginTop: 7 }}>
            {barSegs.map(s => (
              <span key={s.key} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10, color: "var(--text-muted)" }}>
                <span style={{ width: 7, height: 7, borderRadius: "50%", background: s.col, display: "inline-block", flexShrink: 0 }} />
                {s.key} {(s.pct * 100).toFixed(0)}%
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Inflow / Outflow grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 24px", marginBottom: 20 }}>
        {/* Inflows */}
        <div>
          <div style={{ color: C_GRN, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
            ↑ Inflows{isYearly ? " (Annual)" : ""}
          </div>
          {salarySource
            ? <>
              <KVRow first label={salarySource.label} value={lakh(salarySource.amount * mult)} col={C_GRN} />
              {isYearly && salarySource.netBonus > 0 && <KVRow label="Net Annual Bonus" value={lakh(salarySource.netBonus)} col={C_GRN} />}
            </>
            : <div style={{ color: "var(--text-faint)", fontSize: 11, fontStyle: "italic", padding: "4px 0 6px" }}>No salary saved yet</div>
          }
          {epfMonthly > 0 && <KVRow label="EPF (Emp + Employer)" value={lakh(epfMonthly * mult)} col="#0d9488" />}
          {swpMonthly > 0 && <KVRow label={`SWP ×${swpItems.length}`} value={lakh(swpMonthly * mult)} col={C_GRN} />}
          {otherIncomes.map(e => <KVRow key={e.id} label={e.label} value={lakh(e.amount * mult)} col="#06b6d4" />)}
          {isYearly && yearlyOtherIncomes.map(e => <KVRow key={e.id} label={e.label} value={lakh(e.amount)} col="#06b6d4" />)}
          <div style={{ borderTop: "1.5px solid var(--row-border)", marginTop: 6, paddingTop: 6, display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "var(--text-primary)", fontSize: 12, fontWeight: 800 }}>Total</span>
            <span style={{ color: C_GRN, fontSize: 13, fontWeight: 900 }}>{lakh(totalInflow)}</span>
          </div>
        </div>
        {/* Outflows */}
        <div>
          <div style={{ color: C_RED, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
            ↓ Outflows{isYearly ? " (Annual)" : ""}
          </div>
          {mEmi > 0            && <KVRow first                                                                                                                          label={`EMI ×${loanItems.length}`}              value={lakh(mEmi * mult)}       col={C_RED}     />}
          {mSip > 0            && <KVRow first={mEmi === 0}                                                                                                           label={`SIP ×${activeSipItems.length}`}         value={lakh(mSip * mult)}       col="#6366f1"   />}
          {epfMonthly > 0      && <KVRow first={mEmi === 0 && mSip === 0}                                                                                             label="EPF Investment"                          value={lakh(epfMonthly * mult)} col="#0d9488"   />}
          {mInvest > 0         && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0}                                                                         label={`Investments ×${mInvestCount}`}          value={lakh(mInvest * mult)}    col="#a855f7"   />}
          {mNonInvest > 0      && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0 && mInvest === 0}                                                        label={`Expenses ×${mNonInvestCount}`}          value={lakh(mNonInvest * mult)} col={C_AMB}     />}
          {isYearly && yInvest > 0    && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0 && mInvest === 0 && mNonInvest === 0}                             label={`One-time Invst. ×${yInvestCount}`}      value={lakh(yInvest)}           col="#a855f7"   />}
          {isYearly && yNonInvest > 0 && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0 && mInvest === 0 && mNonInvest === 0 && yInvest === 0}            label={`One-time ×${yNonInvestCount}`}          value={lakh(yNonInvest)}        col="#ec4899"   />}
          {mEmi === 0 && mSip === 0 && epfMonthly === 0 && mInvest === 0 && mNonInvest === 0 && (!isYearly || (yInvest === 0 && yNonInvest === 0)) && (
            <div style={{ color: "var(--text-faint)", fontSize: 11, fontStyle: "italic", padding: "4px 0 6px" }}>No outflows yet</div>
          )}
          <div style={{ borderTop: "1.5px solid var(--row-border)", marginTop: 6, paddingTop: 6, display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "var(--text-primary)", fontSize: 12, fontWeight: 800 }}>Total</span>
            <span style={{ color: C_RED, fontSize: 13, fontWeight: 900 }}>{lakh(totalOutflow)}</span>
          </div>
        </div>
      </div>

      {/* Expenses section — Monthly recurring OR Yearly one-time */}
      {!isYearly ? (
        <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 16 }}>
          <div onClick={() => setExpOpen(p => !p)} style={{ display: "flex", alignItems: "center", cursor: "pointer", userSelect: "none", marginBottom: expOpen ? 12 : 4 }}>
            <span style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, flex: 1 }}>Monthly Living Expenses</span>
            <span style={{ color: "var(--text-muted)", fontSize: 14 }}>{expOpen ? "▾" : "▸"}</span>
          </div>
          {expOpen && <>
          {expenseItems.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 12 }}>
              {expenseItems.map(e => (
                <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: 8, padding: "6px 10px" }}>
                  <span style={{ flex: 1, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.label}</span>
                  <button onClick={() => onExpensesChange(expenseItems.map(x => x.id === e.id ? { ...x, isInvestment: !x.isInvestment } : x))} title={e.isInvestment ? "Marked as investment — click to unmark" : "Mark as investment"} style={{ flexShrink: 0, padding: "3px 8px", border: `1px solid ${e.isInvestment ? "rgba(168,85,247,0.35)" : "var(--row-border)"}`, borderRadius: 6, cursor: "pointer", fontSize: 10, fontWeight: 700, background: e.isInvestment ? "rgba(168,85,247,0.12)" : "transparent", color: e.isInvestment ? "#a855f7" : "var(--text-muted)", lineHeight: 1 }}>✓</button>
                  <span style={{ color: e.isInvestment ? "#a855f7" : C_AMB, fontSize: 12, fontWeight: 700, flexShrink: 0 }}>{cur(e.amount)}</span>
                  <RemovePill onClick={() => onExpensesChange(expenseItems.filter(x => x.id !== e.id))} />
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              value={labelInput}
              onChange={e => setLabelInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && addExpense()}
              placeholder="e.g. Rent, Groceries"
              style={{ flex: "2 1 120px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, padding: "8px 10px", outline: "none" }}
            />
            <input
              value={rawAmt}
              onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setRawAmt(s ? fmtINR(s) : ""); }}
              onKeyDown={e => e.key === "Enter" && addExpense()}
              placeholder="₹ Amount"
              inputMode="numeric"
              style={{ flex: "1 1 90px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, padding: "8px 10px", outline: "none" }}
            />
            <button onClick={() => setAddAsInvest(p => !p)} title={addAsInvest ? "Will be added as investment" : "Click to mark as investment"} style={{ flexShrink: 0, padding: "8px 12px", border: `1px solid ${addAsInvest ? "rgba(168,85,247,0.35)" : "var(--input-border)"}`, borderRadius: 8, cursor: "pointer", fontWeight: 700, fontSize: 11, background: addAsInvest ? "rgba(168,85,247,0.12)" : "var(--input-bg)", color: addAsInvest ? "#a855f7" : "var(--text-muted)" }}>Invest</button>
            <button
              onClick={addExpense}
              style={{ flexShrink: 0, background: DASH_GRAD, border: "none", borderRadius: 8, padding: "8px 16px", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
            >+ Add</button>
          </div>
          {showAddExpenseWarning && (
            <div style={{ marginTop: 8, display: "flex", gap: 8, alignItems: "flex-start", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.35)", borderRadius: 8, padding: "8px 12px", fontSize: 11, lineHeight: 1.5 }}>
              <span style={{ flexShrink: 0, fontSize: 13 }}>⚠</span>
              <span style={{ color: C_RED }}>
                Adding this expense wipes out your yearly savings.
                {yNetOneTime !== 0 && <> After netting {lakh(Math.abs(yNetOneTime))}/yr of non-recurring {yNetOneTime > 0 ? "costs" : "income"},</>}
                {" "}the yearly balance would be{" "}
                {yearlySurplusAfterAdd >= 0
                  ? <b style={{ color: C_AMB }}>exactly ₹0</b>
                  : <b>a {lakh(Math.abs(yearlySurplusAfterAdd))}/yr deficit</b>}.
                {" "}Switch to <b>Yearly view</b> to review the full picture.
              </span>
            </div>
          )}
          </>}
        </div>
      ) : (
        <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 16 }}>
          <div onClick={() => setExpOpen(p => !p)} style={{ display: "flex", alignItems: "center", cursor: "pointer", userSelect: "none", marginBottom: expOpen ? 6 : 4 }}>
            <span style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, flex: 1 }}>One-time Yearly Expenses</span>
            <span style={{ color: "var(--text-muted)", fontSize: 14 }}>{expOpen ? "▾" : "▸"}</span>
          </div>
          {expOpen && <>
          <div style={{ color: "var(--text-secondary)", fontSize: 11, marginBottom: 12, lineHeight: 1.5 }}>
            Non-recurring annual costs: insurance premiums, vacations, car service, etc.
          </div>
          {yearlyExpenses.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 12 }}>
              {yearlyExpenses.map(e => (
                <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: 8, padding: "6px 10px" }}>
                  <span style={{ flex: 1, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.label}</span>
                  <button onClick={() => onYearlyExpensesChange(yearlyExpenses.map(x => x.id === e.id ? { ...x, isInvestment: !x.isInvestment } : x))} title={e.isInvestment ? "Marked as investment — click to unmark" : "Mark as investment"} style={{ flexShrink: 0, padding: "3px 8px", border: `1px solid ${e.isInvestment ? "rgba(168,85,247,0.35)" : "var(--row-border)"}`, borderRadius: 6, cursor: "pointer", fontSize: 10, fontWeight: 700, background: e.isInvestment ? "rgba(168,85,247,0.12)" : "transparent", color: e.isInvestment ? "#a855f7" : "var(--text-muted)", lineHeight: 1 }}>✓</button>
                  <span style={{ color: e.isInvestment ? "#a855f7" : "#ec4899", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>{cur(e.amount)}</span>
                  <RemovePill onClick={() => onYearlyExpensesChange(yearlyExpenses.filter(x => x.id !== e.id))} />
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              value={yLabelInput}
              onChange={e => setYLabelInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && addYearlyExpense()}
              placeholder="e.g. Car Insurance, Vacation"
              style={{ flex: "2 1 120px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, padding: "8px 10px", outline: "none" }}
            />
            <input
              value={yRawAmt}
              onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setYRawAmt(s ? fmtINR(s) : ""); }}
              onKeyDown={e => e.key === "Enter" && addYearlyExpense()}
              placeholder="₹ Amount"
              inputMode="numeric"
              style={{ flex: "1 1 90px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, padding: "8px 10px", outline: "none" }}
            />
            <button onClick={() => setYAddAsInvest(p => !p)} title={yAddAsInvest ? "Will be added as investment" : "Click to mark as investment"} style={{ flexShrink: 0, padding: "8px 12px", border: `1px solid ${yAddAsInvest ? "rgba(168,85,247,0.35)" : "var(--input-border)"}`, borderRadius: 8, cursor: "pointer", fontWeight: 700, fontSize: 11, background: yAddAsInvest ? "rgba(168,85,247,0.12)" : "var(--input-bg)", color: yAddAsInvest ? "#a855f7" : "var(--text-muted)" }}>Invest</button>
            <button
              onClick={addYearlyExpense}
              style={{ flexShrink: 0, background: "linear-gradient(135deg,#ec4899,#a855f7)", border: "none", borderRadius: 8, padding: "8px 16px", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
            >+ Add</button>
          </div>
          </>}
        </div>
      )}

      {/* Other Income section — Monthly recurring OR Yearly one-time */}
      {!isYearly ? (
        <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 16, marginTop: 8 }}>
          <div onClick={() => setIncOpen(p => !p)} style={{ display: "flex", alignItems: "center", cursor: "pointer", userSelect: "none", marginBottom: incOpen ? 6 : 4 }}>
            <span style={{ color: "#06b6d4", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, flex: 1 }}>Other Monthly Income</span>
            <span style={{ color: "var(--text-muted)", fontSize: 14 }}>{incOpen ? "▾" : "▸"}</span>
          </div>
          {incOpen && <>
          <div style={{ color: "var(--text-secondary)", fontSize: 11, marginBottom: 12, lineHeight: 1.5 }}>
            Recurring monthly income from other sources: freelance, rental, interest, etc.
          </div>
          {otherIncomes.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 12 }}>
              {otherIncomes.map(e => (
                <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(6,182,212,0.06)", border: "1px solid rgba(6,182,212,0.2)", borderRadius: 8, padding: "6px 10px" }}>
                  <span style={{ flex: 1, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.label}</span>
                  <span style={{ color: "#06b6d4", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>{cur(e.amount)}</span>
                  <RemovePill onClick={() => onOtherIncomesChange(otherIncomes.filter(x => x.id !== e.id))} />
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              value={incLabelInput}
              onChange={e => setIncLabelInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && addOtherIncome()}
              placeholder="e.g. Freelance, Rental Income"
              style={{ flex: "2 1 120px", background: "var(--input-bg)", border: "1.5px solid rgba(6,182,212,0.35)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, padding: "8px 10px", outline: "none" }}
            />
            <input
              value={incRawAmt}
              onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setIncRawAmt(s ? fmtINR(s) : ""); }}
              onKeyDown={e => e.key === "Enter" && addOtherIncome()}
              placeholder="₹ Amount"
              inputMode="numeric"
              style={{ flex: "1 1 90px", background: "var(--input-bg)", border: "1.5px solid rgba(6,182,212,0.35)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, padding: "8px 10px", outline: "none" }}
            />
            <button
              onClick={addOtherIncome}
              style={{ flexShrink: 0, background: "linear-gradient(135deg,#06b6d4,#0891b2)", border: "none", borderRadius: 8, padding: "8px 16px", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
            >+ Add</button>
          </div>
          </>}
        </div>
      ) : (
        <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 16, marginTop: 8 }}>
          <div onClick={() => setIncOpen(p => !p)} style={{ display: "flex", alignItems: "center", cursor: "pointer", userSelect: "none", marginBottom: incOpen ? 6 : 4 }}>
            <span style={{ color: "#06b6d4", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, flex: 1 }}>Other Yearly Income</span>
            <span style={{ color: "var(--text-muted)", fontSize: 14 }}>{incOpen ? "▾" : "▸"}</span>
          </div>
          {incOpen && <>
          <div style={{ color: "var(--text-secondary)", fontSize: 11, marginBottom: 12, lineHeight: 1.5 }}>
            One-time or annual income: bonuses, dividends, maturity proceeds, gifts, etc.
          </div>
          {yearlyOtherIncomes.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 12 }}>
              {yearlyOtherIncomes.map(e => (
                <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(6,182,212,0.06)", border: "1px solid rgba(6,182,212,0.2)", borderRadius: 8, padding: "6px 10px" }}>
                  <span style={{ flex: 1, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.label}</span>
                  <span style={{ color: "#06b6d4", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>{cur(e.amount)}</span>
                  <RemovePill onClick={() => onYearlyOtherIncomesChange(yearlyOtherIncomes.filter(x => x.id !== e.id))} />
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              value={yIncLabelInput}
              onChange={e => setYIncLabelInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && addYearlyOtherIncome()}
              placeholder="e.g. Bonus, Dividends, Maturity"
              style={{ flex: "2 1 120px", background: "var(--input-bg)", border: "1.5px solid rgba(6,182,212,0.35)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, padding: "8px 10px", outline: "none" }}
            />
            <input
              value={yIncRawAmt}
              onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setYIncRawAmt(s ? fmtINR(s) : ""); }}
              onKeyDown={e => e.key === "Enter" && addYearlyOtherIncome()}
              placeholder="₹ Amount"
              inputMode="numeric"
              style={{ flex: "1 1 90px", background: "var(--input-bg)", border: "1.5px solid rgba(6,182,212,0.35)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, padding: "8px 10px", outline: "none" }}
            />
            <button
              onClick={addYearlyOtherIncome}
              style={{ flexShrink: 0, background: "linear-gradient(135deg,#06b6d4,#0891b2)", border: "none", borderRadius: 8, padding: "8px 16px", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
            >+ Add</button>
          </div>
          </>}
        </div>
      )}
    </Card>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN DASHBOARD PAGE
// ══════════════════════════════════════════════════════════════════════════════
const DASH_TABS = [
  { id: "overview",     label: "Overview",      icon: "📊" },
  { id: "goals",        label: "Goals",         icon: "🎯" },
  { id: "instruments",  label: "Instruments",   icon: "📈" },
  { id: "tax",          label: "Tax & Salary",  icon: "🧾" },
];

export default function Dashboard({ dashboardState, setDashboardState, font = "'Inter', sans-serif", onEditNewTax, onEditOldTax, onViewSip, onViewSwp, onViewLoan, onAddSip, onAddSwp, onAddLoan }) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { isAdmin } = useAuth();
  const MAX_SLOTS = isAdmin ? 50 : 10;
  const [activeTab, setActiveTab] = useState("overview");

  const { newTax, oldTax, sip: sipItems, swp: swpItems, loan: loanItems, expenses: expenseItems = [], yearlyExpenses = [], holdings = { epfBalance: 0, vpfBalance: 0, gpfBalance: 0, npsBalance: 0, items: [] }, otherIncomes = [], yearlyOtherIncomes = [], goals = [] } = dashboardState;

  const removeNewTax = () => setDashboardState(p => ({ ...p, newTax: null }));
  const removeOldTax = () => setDashboardState(p => ({ ...p, oldTax: null }));
  const removeSip    = id => setDashboardState(p => ({ ...p, sip:  p.sip.filter(i => i.id !== id) }));
  const removeSwp    = id => setDashboardState(p => ({ ...p, swp:  p.swp.filter(i => i.id !== id) }));
  const removeLoan   = id => setDashboardState(p => ({ ...p, loan: p.loan.filter(i => i.id !== id) }));
  const renameSip    = (id, name) => setDashboardState(p => ({ ...p, sip:  p.sip.map(i => i.id === id ? { ...i, name } : i) }));
  const renameSwp    = (id, name) => setDashboardState(p => ({ ...p, swp:  p.swp.map(i => i.id === id ? { ...i, name } : i) }));
  const renameLoan   = (id, name) => setDashboardState(p => ({ ...p, loan: p.loan.map(i => i.id === id ? { ...i, name } : i) }));
  const [renameTarget, setRenameTarget] = useState(null); // { type: "sip"|"swp"|"loan", id, currentName }
  // Collect unique codes/symbols for live price fetching
  const linkedCodes   = useMemo(() => [...new Set(sipItems.map(i => i.schemeCode).filter(Boolean))], [sipItems]);
  const linkedSymbols = useMemo(() => [...new Set((holdings.stocks || []).map(s => s.symbol).filter(Boolean))], [holdings.stocks]);
  const { navMap, navError }             = useNavData(linkedCodes);
  const { stockMap: stockPriceMap, stockError } = useStockData(linkedSymbols);

  const hasTax     = !!(newTax || oldTax);
  const isEmpty    = !hasTax && !sipItems.length && !swpItems.length && !loanItems.length && !expenseItems.length;
  const totalCount = (newTax ? 1 : 0) + (oldTax ? 1 : 0) + sipItems.length + swpItems.length + loanItems.length;

  // Batch calculations via backend API
  const dashBatchInput = { newTax, oldTax, sipItems, swpItems: swpItems, loanItems };
  const { result: dashCalcs, loading: dashLoading, error: dashError } = useCalcResult("/api/calc/dashboard", dashBatchInput, DEFAULT_DASH_RESULT);
  const { newR, oldR, sipResults, swpResults, loanResults } = dashCalcs;

  // EPF: use the winning (or only available) regime's data
  const epfMonthly = useMemo(() => {
    const winner = (newR && oldR)
      ? (newR.monthly.finalInHand >= oldR.monthly.finalInHand ? newR : oldR)
      : (newR || oldR);
    if (!winner) return 0;
    return Math.round((winner.empEPF + winner.empPF) / 12);
  }, [newR, oldR]);

  const { pfCorpus, npsCorpus, pfCurrentValue, npsCurrentValue } = useMemo(() => {
    const winner = (newR && oldR)
      ? (newR.monthly.finalInHand >= oldR.monthly.finalInHand ? newR : oldR)
      : (newR || oldR);
    return computeRetirementCorpora(holdings, winner);
  }, [newR, oldR, holdings]);

  const bothTax     = !!(newR && oldR);
  const newWins     = bothTax ? newR.monthly.finalInHand >= oldR.monthly.finalInHand : null;
  const monthlyDiff = bothTax ? Math.abs(newR.monthly.finalInHand - oldR.monthly.finalInHand) : 0;
  const winnerLabel = newWins === null ? (newR ? "New Tax Regime" : "Old Tax Regime") : newWins ? "New Tax Regime" : "Old Tax Regime";
  const winnerAcc   = newWins !== false ? NEW_ACC : OLD_ACC;
  const winnerGrad  = newWins !== false ? NEW_GRAD : OLD_GRAD;

  const headerStats = [
    ["Saved Items", String(totalCount), ACCENT],
    ...(bothTax ? [["Better Regime", winnerLabel, winnerAcc]] : []),
    ...(bothTax && monthlyDiff > 0 ? [["Monthly Savings", lakh(monthlyDiff), C_GRN]] : []),
  ].slice(0, 3);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--app-bg)", fontFamily: font, color: "var(--text-primary)" }}>

      <CalcHeader
        icon={GRID_ICON}
        title="Dashboard"
        subtitle=""
        grad={DASH_GRAD}
      />

      <CalcStatusBar loading={dashLoading} error={dashError} />
      {(navError || stockError) && !dashError && (
        <div style={{ background:"rgba(245,158,11,0.07)", borderBottom:"1px solid rgba(245,158,11,0.15)", padding:"6px 24px", fontSize:12, color:"#f59e0b", fontWeight:600 }}>
          ⚠ Live price data unavailable — showing last cached values
        </div>
      )}

      <div style={{ maxWidth: 1060, margin: "0 auto", padding: isMobile ? "16px 16px 60px" : "22px 24px 68px", flex: 1, width: "100%" }}>

        {isEmpty ? (
          /* ────────── EMPTY STATE ────────── */
          <div style={{ textAlign: "center", padding: "60px 24px" }}>
            <div style={{ fontSize: 56, marginBottom: 16 }}></div>
            <div style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 22, marginBottom: 10 }}>Your dashboard is empty</div>
            <div style={{ color: "var(--text-secondary)", fontSize: 15, lineHeight: 1.6, maxWidth: 460, margin: "0 auto 28px" }}>
              Open any calculator, configure your scenario, then click <strong style={{ color: "var(--text-primary)" }}>Add to Dashboard</strong> to save it here.
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
              {[
                ["new-tax", "Salary — New Regime", "linear-gradient(135deg,#0ea5e9,#06b6d4)"],
                ["old-tax", "Salary — Old Regime", "linear-gradient(135deg,#6366f1,#8b5cf6)"],
                ["sip",     "Investment (SIP/FD/RD)", "linear-gradient(135deg,#10b981,#059669)"],
                ["swp",     "SWP Withdrawal",       "linear-gradient(135deg,#f59e0b,#f97316)"],
                ["loan",    "Loan & EMI",            "linear-gradient(135deg,#ef4444,#f43f5e)"],
              ].map(([id, label, grad]) => (
                <button key={id} onClick={() => navigate(`/${id}`)} style={{ padding: "10px 22px", borderRadius: 10, border: "none", background: grad, color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
                  {label} →
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* ── Tab bar ─────────────────────────────────────────────── */}
            <div style={{ display: "flex", gap: 4, marginBottom: 22, borderBottom: "1.5px solid var(--row-border)", paddingBottom: 0, overflowX: "auto" }}>
              {DASH_TABS.map(tab => {
                const active = activeTab === tab.id;
                return (
                  <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                    style={{
                      padding: isMobile ? "8px 12px" : "9px 18px",
                      border: "none",
                      borderBottom: active ? "2.5px solid " + ACCENT : "2.5px solid transparent",
                      background: "none",
                      color: active ? ACCENT : "var(--text-muted)",
                      fontWeight: active ? 800 : 600,
                      fontSize: isMobile ? 12 : 13,
                      cursor: "pointer",
                      borderRadius: "6px 6px 0 0",
                      transition: "color 0.15s",
                      whiteSpace: "nowrap",
                    }}>
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* ── Overview tab ────────────────────────────────────────── */}
            {activeTab === "overview" && (
              <>
                <BudgetSummaryCard
                  newR={newR}
                  oldR={oldR}
                  sipItems={sipItems}
                  swpItems={swpItems}
                  loanItems={loanItems}
                  loanResults={loanResults}
                  expenseItems={expenseItems}
                  yearlyExpenses={yearlyExpenses}
                  epfMonthly={epfMonthly}
                  onExpensesChange={newExpenses => setDashboardState(p => ({ ...p, expenses: newExpenses }))}
                  onYearlyExpensesChange={newYearly => setDashboardState(p => ({ ...p, yearlyExpenses: newYearly }))}
                  otherIncomes={otherIncomes}
                  yearlyOtherIncomes={yearlyOtherIncomes}
                  onOtherIncomesChange={newInc => setDashboardState(p => ({ ...p, otherIncomes: newInc }))}
                  onYearlyOtherIncomesChange={newYInc => setDashboardState(p => ({ ...p, yearlyOtherIncomes: newYInc }))}
                />
                <ScheduledTransactionsCard sipItems={sipItems} loanItems={loanItems} sipResults={sipResults} />
                <HoldingsCard
                  sipItems={sipItems}
                  loanItems={loanItems}
                  loanResults={loanResults}
                  newR={newR}
                  oldR={oldR}
                  holdings={holdings}
                  onHoldingsChange={newH => setDashboardState(p => ({ ...p, holdings: newH }))}
                  navMap={navMap}
                  stockPriceMap={stockPriceMap}
                />
                <AIInsightsCard
                  newR={newR}
                  oldR={oldR}
                  sipItems={sipItems}
                  swpItems={swpItems}
                  loanItems={loanItems}
                  expenseItems={expenseItems}
                  yearlyExpenses={yearlyExpenses}
                  epfMonthly={epfMonthly}
                  holdings={holdings}
                  otherIncomes={otherIncomes}
                  yearlyOtherIncomes={yearlyOtherIncomes}
                />
              </>
            )}

            {/* ── Goals tab ───────────────────────────────────────────── */}
            {activeTab === "goals" && (
              <>
                <BlockLabel>Financial Goals ({goals.length}/8)</BlockLabel>
                <GoalSection
                  goals={goals}
                  onGoalsChange={newGoals => setDashboardState(p => ({ ...p, goals: newGoals }))}
                  sipItems={sipItems}
                  sipResults={sipResults}
                  holdingItems={holdings.items || []}
                  stockItems={holdings.stocks || []}
                  stockPriceMap={stockPriceMap}
                  pfCorpus={pfCorpus}
                  npsCorpus={npsCorpus}
                  pfCurrentValue={pfCurrentValue}
                  npsCurrentValue={npsCurrentValue}
                />
              </>
            )}

            {/* ── Instruments tab ─────────────────────────────────────── */}
            {activeTab === "instruments" && (
              <>
                {/* SIP */}
                <BlockLabel>Investments — SIP / FD / RD ({sipItems.length}/{MAX_SLOTS})</BlockLabel>
                <div style={{ marginBottom: 16 }}>
                  <button onClick={() => sipItems.length < MAX_SLOTS && onAddSip?.()} disabled={sipItems.length >= MAX_SLOTS}
                    title={sipItems.length >= MAX_SLOTS ? `Maximum ${MAX_SLOTS} reached — remove one to add more` : undefined}
                    style={{ padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                      cursor: sipItems.length >= MAX_SLOTS ? "not-allowed" : "pointer",
                      background: sipItems.length >= MAX_SLOTS ? "var(--chip-bg)" : "linear-gradient(135deg,#10b981,#059669)",
                      color: sipItems.length >= MAX_SLOTS ? "var(--text-disabled)" : "#fff",
                      border: sipItems.length >= MAX_SLOTS ? "1px solid var(--card-border)" : "none",
                      opacity: sipItems.length >= MAX_SLOTS ? 0.5 : 1, transition: "opacity 0.2s" }}>
                    {sipItems.length >= MAX_SLOTS ? `Investment (${MAX_SLOTS}/${MAX_SLOTS} full)` : `+ Add Investment (${sipItems.length}/${MAX_SLOTS})`}
                  </button>
                </div>
                {sipItems.length > 0 ? (
                  <div style={{ overflowX: "auto", display: "flex", gap: 16, paddingBottom: 16 }}>
                    {sipItems.map((item, i) => (
                      <SIPCard key={item.id} item={item} result={sipResults?.[i] ?? DEFAULT_SIP_RESULT} onRemove={() => removeSip(item.id)} onView={onViewSip ? () => onViewSip(item) : undefined} onRename={() => setRenameTarget({ type: "sip", id: item.id, currentName: item.name })} />
                    ))}
                  </div>
                ) : (
                  <div style={{ color: "var(--text-muted)", fontSize: 13, padding: "10px 0 24px", fontStyle: "italic" }}>
                    No investments saved yet — click above to add one (SIP, FD, or RD).
                  </div>
                )}

                {/* SWP */}
                <BlockLabel>SWP Withdrawals ({swpItems.length}/{MAX_SLOTS})</BlockLabel>
                <div style={{ marginBottom: 16 }}>
                  <button onClick={() => swpItems.length < MAX_SLOTS && onAddSwp?.()} disabled={swpItems.length >= MAX_SLOTS}
                    title={swpItems.length >= MAX_SLOTS ? `Maximum ${MAX_SLOTS} reached — remove one to add more` : undefined}
                    style={{ padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                      cursor: swpItems.length >= MAX_SLOTS ? "not-allowed" : "pointer",
                      background: swpItems.length >= MAX_SLOTS ? "var(--chip-bg)" : "linear-gradient(135deg,#f59e0b,#f97316)",
                      color: swpItems.length >= MAX_SLOTS ? "var(--text-disabled)" : "#fff",
                      border: swpItems.length >= MAX_SLOTS ? "1px solid var(--card-border)" : "none",
                      opacity: swpItems.length >= MAX_SLOTS ? 0.5 : 1, transition: "opacity 0.2s" }}>
                    {swpItems.length >= MAX_SLOTS ? `SWP (${MAX_SLOTS}/${MAX_SLOTS} full)` : `+ Add SWP (${swpItems.length}/${MAX_SLOTS})`}
                  </button>
                </div>
                {swpItems.length > 0 ? (
                  <div style={{ overflowX: "auto", display: "flex", gap: 16, paddingBottom: 16 }}>
                    {swpItems.map((item, i) => (
                      <SWPCard key={item.id} item={item} result={swpResults?.[i] ?? DEFAULT_SWP_RESULT} onRemove={() => removeSwp(item.id)} onView={onViewSwp ? () => onViewSwp(item) : undefined} onRename={() => setRenameTarget({ type: "swp", id: item.id, currentName: item.name })} />
                    ))}
                  </div>
                ) : (
                  <div style={{ color: "var(--text-muted)", fontSize: 13, padding: "10px 0 24px", fontStyle: "italic" }}>
                    No SWP plans saved yet — click above to add one.
                  </div>
                )}

                {/* Loans */}
                <BlockLabel>Loans &amp; EMIs ({loanItems.length}/{MAX_SLOTS})</BlockLabel>
                <div style={{ marginBottom: 16 }}>
                  <button onClick={() => loanItems.length < MAX_SLOTS && onAddLoan?.()} disabled={loanItems.length >= MAX_SLOTS}
                    title={loanItems.length >= MAX_SLOTS ? `Maximum ${MAX_SLOTS} reached — remove one to add more` : undefined}
                    style={{ padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                      cursor: loanItems.length >= MAX_SLOTS ? "not-allowed" : "pointer",
                      background: loanItems.length >= MAX_SLOTS ? "var(--chip-bg)" : "linear-gradient(135deg,#ef4444,#f43f5e)",
                      color: loanItems.length >= MAX_SLOTS ? "var(--text-disabled)" : "#fff",
                      border: loanItems.length >= MAX_SLOTS ? "1px solid var(--card-border)" : "none",
                      opacity: loanItems.length >= MAX_SLOTS ? 0.5 : 1, transition: "opacity 0.2s" }}>
                    {loanItems.length >= MAX_SLOTS ? `Loan (${MAX_SLOTS}/${MAX_SLOTS} full)` : `+ Add Loan (${loanItems.length}/${MAX_SLOTS})`}
                  </button>
                </div>
                {loanItems.length > 0 ? (
                  <div style={{ overflowX: "auto", display: "flex", gap: 16, paddingBottom: 16 }}>
                    {loanItems.map((item, i) => (
                      <LoanCard key={item.id} item={item} result={loanResults?.[i] ?? DEFAULT_EMI_RESULT} onRemove={() => removeLoan(item.id)} onView={onViewLoan ? () => onViewLoan(item) : undefined} onRename={() => setRenameTarget({ type: "loan", id: item.id, currentName: item.name })} />
                    ))}
                  </div>
                ) : (
                  <div style={{ color: "var(--text-muted)", fontSize: 13, padding: "10px 0 24px", fontStyle: "italic" }}>
                    No loans saved yet — click above to add one.
                  </div>
                )}
              </>
            )}

            {/* ── Tax & Salary tab ────────────────────────────────────── */}
            {activeTab === "tax" && (
              <>
                <BlockLabel>Salary &amp; Tax Comparison</BlockLabel>
                <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
                  {[
                    { id: "new-tax", label: newTax ? "✓ New Regime" : "+ New Regime", grad: NEW_GRAD, inactive: !!newTax, title: newTax ? "Remove this card first to replace it" : undefined },
                    { id: "old-tax", label: oldTax ? "✓ Old Regime" : "+ Old Regime", grad: OLD_GRAD, inactive: !!oldTax, title: oldTax ? "Remove this card first to replace it" : undefined },
                  ].map(({ id, label, grad, inactive, title }) => (
                    <button key={id} onClick={() => !inactive && navigate(`/${id}`)} disabled={inactive} title={title}
                      style={{ padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                        cursor: inactive ? "not-allowed" : "pointer",
                        background: inactive ? "var(--chip-bg)" : grad,
                        color: inactive ? "var(--text-secondary)" : "#fff",
                        border: inactive ? "1px solid var(--card-border-hover)" : "none",
                        opacity: inactive ? 0.7 : 1, transition: "opacity 0.2s" }}>
                      {label}
                    </button>
                  ))}
                </div>
                {hasTax ? (
                  <>
                    {bothTax && (
                      <div style={{ background: `${winnerAcc}18`, border: `1.5px solid ${winnerAcc}44`,
                        borderRadius: 16, padding: "16px 20px", marginBottom: 16,
                        display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                        <div style={{ width: 44, height: 44, borderRadius: 12, background: winnerGrad, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, flexShrink: 0 }}>🏆</div>
                        <div>
                          <div style={{ color: winnerAcc, fontWeight: 800, fontSize: 15 }}>{winnerLabel} is better for you</div>
                          <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                            {monthlyDiff > 50 ? `Monthly net difference: ${lakh(monthlyDiff)}` : "Both regimes give almost the same in-hand salary"}
                          </div>
                        </div>
                      </div>
                    )}
                    <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(340px, 1fr))", gap: 16, marginBottom: 16 }}>
                      {newTax && newR && (
                        <RegimeCard label="New Tax Regime" r={newR} grad={NEW_GRAD} acc={NEW_ACC}
                          wins={bothTax ? !!newWins : false} onEdit={onEditNewTax} onRemove={removeNewTax} />
                      )}
                      {oldTax && oldR && (
                        <RegimeCard label="Old Tax Regime" r={oldR} grad={OLD_GRAD} acc={OLD_ACC}
                          wins={bothTax ? !newWins : false} onEdit={onEditOldTax} onRemove={removeOldTax} />
                      )}
                    </div>
                  </>
                ) : (
                  <div style={{ color: "var(--text-muted)", fontSize: 13, padding: "10px 0 24px", fontStyle: "italic" }}>
                    No salary scenarios saved yet — use the buttons above to add one.
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      <FloatingCalculator grad={DASH_GRAD} primary={ACCENT} shadow="rgba(124,58,237,0.45)" />

      {/* Rename modal */}
      {renameTarget && (
        <NameInputModal
          isOpen
          title={renameTarget.type === "sip" ? "Rename Investment" : renameTarget.type === "swp" ? "Rename SWP" : "Rename Loan"}
          placeholder={renameTarget.currentName}
          initialValue={renameTarget.currentName}
          existingNames={
            renameTarget.type === "sip"  ? sipItems.filter(i => i.id !== renameTarget.id).map(i => i.name) :
            renameTarget.type === "swp"  ? swpItems.filter(i => i.id !== renameTarget.id).map(i => i.name) :
            loanItems.filter(i => i.id !== renameTarget.id).map(i => i.name)
          }
          onConfirm={name => {
            if (renameTarget.type === "sip")       renameSip(renameTarget.id, name);
            else if (renameTarget.type === "swp")  renameSwp(renameTarget.id, name);
            else                                   renameLoan(renameTarget.id, name);
            setRenameTarget(null);
          }}
          onCancel={() => setRenameTarget(null)}
        />
      )}
    </div>
  );
}