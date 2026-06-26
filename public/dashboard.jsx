// ─────────────────────────────────────────────────────────────────────────────
// FINANCIAL DASHBOARD  •  Salary comparison · Investments · Loans
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useIsMobile } from "./use-mobile";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import { FUND_CATEGORIES } from "./sip-calculator";
import { useCalcResult, apiFetch } from "./api";
import { useAuth } from "./auth-context";
import { logger } from "./logger";
import {
  cur, lakh, fmtINR,
  BAR_RADIUS, AXIS_TICK,
  Card, SectionTitle,
  CalcHeader, CalcStatusBar, ChartTooltip,
  FloatingCalculator,
  SECTION_LABEL,
  SmartTip,
  PrimaryButton, SecondaryButton, DangerButton, AddItemButton, Badge,
  UpgradePrompt,
} from "./shared-ui";
import { GoalSection, computeRetirementCorpora, computeGoalProgress } from "./goal-planner";
import { MilestoneToast, ImpactCelebration, HabitToast } from "./shared-ui";
import { JourneyTab } from "./health-score-card.jsx";
import AIInsightsCard from "./ai-insights.jsx";
import TabInsightCard from "./tab-insights.jsx";
import { checkNewMilestones, updateStreak, updateExpenseStreak, HABITS, getNetworthPercentile, getISOWeekMonday, getCurrentFY } from "./progression.js";
import { NameInputModal } from "./name-input-modal";
import { BarChart3, TextCursorInput, Pencil, X, Plus, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Wallet, TrendingUp, Banknote, Percent, CalendarPlus, AlertTriangle, Trophy, Check, Circle, Info, Flame, Star, ShieldCheck, CheckCircle2, ArrowRight, ArrowDown, ArrowUp, FileDown, LayoutDashboard, BarChart2, Target, Layers, Calculator, Compass, RefreshCw, Bookmark } from "lucide-react";
import { generateFinancialReport } from "./report-generator.js";
import { HELP } from "./help-content";
import { effectiveMonthlyRate, bankCurrentValue, fdMaturityValue, computeEMI, loanOutstandingBalance, compoundGrowth, sipFutureValue, sipCurrentValue, aggregateNetWorth, projectFromCurrentValue, remainingMonthsToMaturity, bankMaturityAfterTax, loanCurrentBalance } from "./calc-engine.js";

const dashLog = logger.child("dashboard");

if (typeof document !== "undefined" && !document.getElementById("_dash_kf")) {
  const s = document.createElement("style");
  s.id = "_dash_kf";
  s.textContent = `.fc-tabs{scrollbar-width:none;-ms-overflow-style:none}.fc-tabs::-webkit-scrollbar{display:none}@keyframes fadeSlideUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}@keyframes flyOut{0%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(-28px)}}@keyframes wiz-in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}`;
  document.head.appendChild(s);
}

// ── Theme ────────────────────────────────────────────────────────────────────
const DASH_GRAD = "var(--accent-primary)";
const ACCENT    = "var(--accent-primary)";
const NEW_GRAD  = "var(--accent-primary)";
const NEW_ACC   = "var(--accent-primary)";
const OLD_GRAD  = "var(--accent-primary)";
const OLD_ACC   = "var(--accent-primary)";
const C_GRN     = "var(--color-green)";
const C_RED     = "var(--accent-danger)";
const C_AMB     = "var(--color-orange)";
const C_BLUE    = "var(--color-cyan)";
const C_PURPLE  = "var(--accent-primary)";

// ── Holding category definitions (Net Worth card) ───────────────────
const HOLDING_CATEGORIES = [
  { value: "stocks",    label: "Stocks / Direct Equity", col: "var(--color-normal)", growth: 12,  hidden: true  },
  { value: "property",  label: "Real Estate / Property", col: "var(--color-normal)", growth: 8                 },
  { value: "emergency", label: "Emergency Fund",         col: "var(--color-normal)", growth: 4                 },
  { value: "fd",        label: "Fixed Deposit / Bonds",  col: "var(--color-normal)", growth: 7,   hidden: true  },
  { value: "savings",   label: "Savings / Cash",         col: "var(--color-normal)", growth: 3.5               },
  { value: "gold",      label: "Gold",                   col: "var(--color-normal)", growth: 10,  hidden: true  },
  { value: "crypto",    label: "Crypto / Alternative",   col: "var(--color-normal)", growth: 15,  hidden: true  },
  { value: "other",     label: "Other Asset",            col: "var(--color-normal)", growth: 7                 },
];
const COMMON_CRYPTOS = [
  { symbol: "BTC",  name: "Bitcoin"     },
  { symbol: "ETH",  name: "Ethereum"    },
  { symbol: "BNB",  name: "BNB"         },
  { symbol: "SOL",  name: "Solana"      },
  { symbol: "XRP",  name: "XRP"         },
  { symbol: "DOGE", name: "Dogecoin"    },
  { symbol: "ADA",  name: "Cardano"     },
  { symbol: "AVAX", name: "Avalanche"   },
  { symbol: "MATIC",name: "Polygon"     },
  { symbol: "DOT",  name: "Polkadot"    },
  { symbol: "LINK", name: "Chainlink"   },
  { symbol: "LTC",  name: "Litecoin"    },
];

// ── Impact computation helpers (client-side estimates for celebration panel) ───
function estimateSipLinkImpact(sip, amount) {
  const years = sip.years || 10;
  const futureValue = Math.round(compoundGrowth(amount, sip.rate || 12, years));
  return { type: "sip", amount, name: sip.name, futureValue, gain: futureValue - amount, years, rate: sip.rate || 12 };
}

function estimateLoanLinkImpact(loan, prepayment) {
  const principal = loan.loanAmount || 0;
  const annualRate = loan.annualRate || loan.rate || 9;
  const n = (loan.years || 20) * 12;
  const fallback = { type: "loan", amount: prepayment, name: loan.name, monthsSaved: 0, interestSaved: 0, principalReduced: prepayment };
  if (principal <= 0 || annualRate <= 0 || prepayment <= 0) return fallback;
  const emi = computeEMI(principal, annualRate, n);
  const today = new Date();
  let elapsed = 0;
  if (loan.startDate) {
    const [sm, sy] = loan.startDate.split("-").map(Number);
    elapsed = Math.max(0, Math.min((today.getFullYear() - sy) * 12 + (today.getMonth() - sm + 1), n - 1));
  }
  const remainingBal = loanOutstandingBalance(principal, annualRate, n, elapsed);
  if (remainingBal <= 0) return fallback;
  const effectivePrepay = Math.min(prepayment, remainingBal);
  const newBal = remainingBal - effectivePrepay;
  const r = annualRate / 100 / 12;
  const oldMonths = n - elapsed;
  const newMonths = newBal <= 0 ? 0 : Math.ceil(Math.log(emi / (emi - newBal * r)) / Math.log(1 + r));
  const monthsSaved = Math.max(0, oldMonths - newMonths);
  const interestSaved = Math.max(0, Math.round(monthsSaved * emi - effectivePrepay));
  return { type: "loan", amount: prepayment, name: loan.name, monthsSaved, interestSaved, principalReduced: effectivePrepay };
}

// ── OnboardingWizard — floating setup guide for new users ─────────────────────
function OnboardingWizard({ steps, open, onToggle, onDismiss, setActiveTab }) {
  const done    = steps.filter(s => s.done).length;
  const total   = steps.length;
  const allDone = done === total;

  useEffect(() => {
    if (!allDone) return;
    const t = setTimeout(onDismiss, 4000);
    return () => clearTimeout(t);
  }, [allDone, onDismiss]);

  if (!open) {
    return (
      <div style={{ position: "fixed", bottom: 80, right: 16, zIndex: 9985, animation: "wiz-in 0.3s ease" }}>
        <button
          onClick={onToggle}
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px",
            background: "var(--accent-primary)", color: "var(--button-text)",
            border: "none", borderRadius: "var(--radius-full)", cursor: "pointer",
            fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", boxShadow: "0 4px 16px rgba(0,0,0,0.25)" }}
        >
          <ChevronUp size={12} />
          <span>Get started</span>
          <span style={{ background: "rgba(255,255,255,0.25)", borderRadius: "var(--radius-full)", padding: "1px 7px", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>{done}/{total}</span>
        </button>
      </div>
    );
  }

  return (
    <div style={{ position: "fixed", bottom: 80, right: 16, width: 272, zIndex: 9985, animation: "wiz-in 0.3s ease",
      background: "var(--card-bg)", border: "1.5px solid var(--accent-primary)",
      borderRadius: "var(--radius-lg)", boxShadow: "0 8px 32px rgba(0,0,0,0.28)", overflow: "hidden" }}>

      {/* Gradient top strip */}
      <div style={{ height: 3, background: "linear-gradient(90deg, var(--accent-primary), var(--color-green))" }} />

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 14px 10px" }}>
        {allDone
          ? <CheckCircle2 size={16} color="var(--color-green)" style={{ flexShrink: 0 }} />
          : <span style={{ color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>Get Started</span>
        }
        {allDone
          ? <span style={{ color: "var(--text-primary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", flex: 1 }}>You're all set!</span>
          : (
            <>
              <span style={{ flex: 1 }} />
              {/* Progress dots */}
              <div style={{ display: "flex", gap: 4 }}>
                {steps.map((s, i) => (
                  <div key={i} style={{ width: 7, height: 7, borderRadius: "50%",
                    background: s.done ? "var(--accent-primary)" : "transparent",
                    border: `1.5px solid ${s.done ? "var(--accent-primary)" : "var(--text-muted)"}`,
                    transition: "background 0.3s" }} />
                ))}
              </div>
              <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginLeft: 6 }}>{done}/{total}</span>
            </>
          )
        }
        <button onClick={onDismiss} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: 2, display: "flex", marginLeft: allDone ? "auto" : 0 }}>
          <X size={14} />
        </button>
      </div>

      {/* All-done sub-text */}
      {allDone && (
        <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", padding: "0 14px 14px" }}>
          Your dashboard is fully live.
        </div>
      )}

      {/* Steps list */}
      {!allDone && (
        <div style={{ padding: "2px 0 12px" }}>
          {steps.map(step => (
            <div key={step.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px",
              background: step === steps.find(s => !s.done) ? "rgba(var(--accent-primary-rgb),0.05)" : "transparent" }}>
              {step.done
                ? <CheckCircle2 size={14} color="var(--color-green)" style={{ flexShrink: 0 }} />
                : <Circle size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
              }
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)",
                  color: step.done ? "var(--text-muted)" : "var(--text-primary)",
                  textDecoration: step.done ? "line-through" : "none" }}>
                  {step.label}
                </div>
                {!step.done && (
                  <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginTop: 1 }}>{step.desc}</div>
                )}
              </div>
              {!step.done && (
                <button
                  onClick={() => { setActiveTab(step.tabId); onToggle(); }}
                  style={{ display: "flex", alignItems: "center", gap: 3, padding: "4px 8px",
                    background: "var(--accent-primary)", color: "var(--button-text)",
                    border: "none", borderRadius: "var(--radius-sm)", cursor: "pointer",
                    fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", flexShrink: 0 }}
                >
                  Go <ArrowRight size={10} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


// ── Insurance type options (for expense tagging + health score) ───────────────
const INSURANCE_TYPES = [
  { value: "health",  label: "Health"     },
  { value: "life",    label: "Life/Term"  },
  { value: "vehicle", label: "Vehicle"    },
  { value: "home",    label: "Home"       },
  { value: "other",   label: "Other"      },
];

// ── InsuranceChips — inline tag selector for expense add rows ─────────────────
function InsuranceChips({ value, onChange }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap", marginTop: 6 }}>
      <ShieldCheck size={11} color="var(--text-muted)" />
      <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", fontWeight: "var(--fw-bold)" }}>Insurance:</span>
      {INSURANCE_TYPES.map(t => {
        const active = value === t.value;
        return (
          <button
            key={t.value}
            onClick={() => onChange(active ? null : t.value)}
            style={{ fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", padding: "2px 8px", borderRadius: "var(--radius-full)", border: `1px solid ${active ? "var(--accent-primary)" : "var(--card-border)"}`, background: active ? "rgba(var(--accent-primary-rgb),0.12)" : "transparent", color: active ? "var(--accent-primary)" : "var(--text-muted)", cursor: "pointer" }}
          >{t.label}</button>
        );
      })}
    </div>
  );
}

// ── usePersistentToggle — boolean section-open state persisted to localStorage ─
function usePersistentToggle(key, defaultValue = false) {
  const [val, setVal] = useState(() => {
    try { const s = localStorage.getItem(key); return s !== null ? JSON.parse(s) : defaultValue; }
    catch { return defaultValue; }
  });
  const toggle = useCallback(() => setVal(p => {
    const next = !p;
    try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
    return next;
  }), [key]);
  return [val, toggle];
}

// ── Price hooks — 6 h localStorage cache for all asset types ─────────────────
// Aligned to the server-side scheduler cadence (09:00 + 16:00 IST). A longer TTL
// would serve stale prices past the next server refresh; a shorter one would
// burn Firestore reads without freshness benefit.
const PRICE_CACHE_TTL = 6 * 60 * 60 * 1000;
function navCacheGet(code) {
  try {
    const raw = localStorage.getItem(`navCache_${code}`);
    if (!raw) return null;
    const e = JSON.parse(raw);
    if (Date.now() - e.fetchedAt > PRICE_CACHE_TTL) return null;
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
    if (Date.now() - e.fetchedAt > PRICE_CACHE_TTL) return null;
    return e;
  } catch { return null; }
}
function stockCacheSet(symbol, entry) {
  try { localStorage.setItem(`stockCache_${symbol}`, JSON.stringify({ ...entry, fetchedAt: Date.now() })); } catch {}
}
function cryptoCacheGet(symbol) {
  try {
    const raw = localStorage.getItem(`cryptoCache_${symbol}`);
    if (!raw) return null;
    const e = JSON.parse(raw);
    if (Date.now() - e.fetchedAt > PRICE_CACHE_TTL) return null;
    return e;
  } catch { return null; }
}
function cryptoCacheSet(symbol, entry) {
  try { localStorage.setItem(`cryptoCache_${symbol}`, JSON.stringify({ ...entry, fetchedAt: Date.now() })); } catch {}
}
function useCryptoData(symbols) {
  const [cryptoMap,   setCryptoMap]   = useState({});
  const [cryptoError, setCryptoError] = useState(false);
  const key = [...symbols].sort().join(",");
  useEffect(() => {
    if (!symbols.length) return;
    let alive = true;
    setCryptoError(false);
    Promise.all(symbols.map(async symbol => {
      const cached = cryptoCacheGet(symbol);
      if (cached) return [symbol, cached];
      try {
        const entry = await apiFetch(`/api/crypto/price?symbol=${encodeURIComponent(symbol)}`);
        if (!entry || !entry.priceINR) return null;
        cryptoCacheSet(symbol, entry);
        return [symbol, entry];
      } catch (err) {
        // Backend now serves from the shared Firestore cache; errors here mean
        // either a cold-cache miss with upstream down, or a network blip.
        return null;
      }
    })).then(results => {
      if (!alive) return;
      if (results.some(r => r === null)) setCryptoError(true);
      setCryptoMap(prev => {
        const next = { ...prev };
        results.forEach(r => { if (Array.isArray(r)) next[r[0]] = r[1]; });
        return next;
      });
    });
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { cryptoMap, cryptoError };
}
const GOLD_TROY_TO_GRAM = 31.1035;
function goldCacheGet() {
  try {
    const raw = localStorage.getItem("goldCache");
    if (!raw) return null;
    const e = JSON.parse(raw);
    if (Date.now() - e.fetchedAt > PRICE_CACHE_TTL) return null;
    return e;
  } catch { return null; }
}
function goldCacheSet(entry) {
  try { localStorage.setItem("goldCache", JSON.stringify({ ...entry, fetchedAt: Date.now() })); } catch {}
}
function useGoldData(enabled) {
  const [goldData,  setGoldData]  = useState(() => goldCacheGet());
  const [goldError, setGoldError] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const cached = goldCacheGet();
    if (cached) { setGoldData(cached); return; }
    let alive = true;
    setGoldError(false);
    apiFetch("/api/gold/price")
      .then(data => {
        if (!alive || !data?.pricePerOz) { if (alive) setGoldError(true); return; }
        goldCacheSet(data);
        setGoldData(data);
      })
      .catch(() => { if (alive) setGoldError(true); });
    return () => { alive = false; };
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return { goldData, goldError };
}
function useNavData(codes) {
  const [navMap,    setNavMap]    = useState({});
  const [navError,  setNavError]  = useState(false);
  const [navLoading, setNavLoading] = useState(false);
  const key = [...codes].sort().join(",");
  useEffect(() => {
    if (!codes.length) return;
    let alive = true;
    setNavError(false);
    setNavLoading(true);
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
      setNavLoading(false);
      setNavMap(prev => {
        const next = { ...prev };
        results.forEach(r => { if (r) next[r[0]] = r[1]; });
        return next;
      });
    });
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { navMap, navError, navLoading };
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
        const entry = await apiFetch(`/api/stock/price?symbol=${encodeURIComponent(symbol)}`);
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
        results.forEach(r => { if (Array.isArray(r)) next[r[0]] = r[1]; });
        return next;
      });
    });
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { stockMap, stockError };
}

// bankCurrentValue and effectiveMonthlyRate are imported from ./calc-engine.js

// sipCurrentValue moved to calc-engine.js — imported above for use throughout
// this file. The same helper is now consumed by HoldingsCard, aggregateNetWorth,
// and the milestones effect, ensuring a single source of truth.

// ── Price history date formatter ──────────────────────────────────────────────
const HIST_MN = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function fmtHistDate(dateStr) {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    const yearFirst = parts[0].length === 4;
    const [y, m, d] = yearFirst ? parts : [parts[2], parts[1], parts[0]];
    return `${d} ${HIST_MN[+m - 1]} ${y}`;
  }
  if (parts.length === 2) return `${HIST_MN[+parts[1] - 1]} ${parts[0]}`;
  return dateStr;
}

// ── Default calculation result shapes ────────────────────────────────────────
const DEFAULT_TAX_RESULT   = { base: 0, mode: "ctc", flex: 0, finalInHand: 0, totalTax: 0,
  empEPF: 0, empPF: 0, empNPS: 0, taxableIncome: 0, totalExempt: 0, netBonus: 0,
  monthly: { finalInHand: 0, totalTax: 0 } };
const DEFAULT_SIP_RESULT   = { rows: [], totalInvested: 0, finalValue: 0, totalGain: 0, absoluteReturn: 0, extraInvTotal: 0, extraWdrTotal: 0, finalInflAdj: 0, totalCGTax: 0, totalLTCGGain: 0, totalSTCGGain: 0, cgIsDebt: false, totalBankInterest: 0, totalBankInterestTax: 0 };
const DEFAULT_SWP_RESULT   = { rows: [], finalValue: 0, totalWithdrawn: 0, depletionYear: null, inflWithdrawal: 0, extraWdrTotal: 0, extraInvTotal: 0, finalInflAdj: 0 };
const DEFAULT_EMI_RESULT   = { emi: 0, currentEmi: 0, rows: [], totalPaid: 0, totalInterest: 0, totalPrepaid: 0, paidOffMonth: "\u2014", yearly: [], baseInterest: 0, interestSaved: 0, monthsSaved: 0 };
const DEFAULT_DASH_RESULT    = { newR: null, oldR: null, sipResults: [], swpResults: [], loanResults: [] };
const DEFAULT_POLICY_RESULT  = { rows: [], totalInvested: 0, totalReceived: 0, netReturn: 0, xirr: null, calculatedMaturityDate: { month: 0, year: 0 } };
const POLICY_TYPE_LABELS     = { endowment: "Endowment", ulip: "ULIP", term: "Term", fd_bond: "FD / Bond" };

// ── Icons ────────────────────────────────────────────────────────────────────
const GRID_ICON = (
  BarChart3
);

// ── Stock search (shared) ─────────────────────────────────────────────────────
function doStockSearch(query, setSearch, timerRef) {
  clearTimeout(timerRef.current);
  if (!query.trim()) { setSearch(p => p && ({ ...p, loading: false, results: [] })); return; }
  setSearch(p => p && ({ ...p, loading: true }));
  timerRef.current = setTimeout(async () => {
    try {
      const res  = await fetch(`/api/stock/search?q=${encodeURIComponent(query.trim())}`);
      const data = await res.json();
      setSearch(p => p && ({ ...p, loading: false, results: Array.isArray(data) ? data : [] }));
    } catch { setSearch(p => p && ({ ...p, loading: false, results: [] })); }
  }, 400);
}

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
      background: "var(--accent-danger)", border: "1px solid var(--accent-danger)",
      borderRadius: "var(--radius-sm)", padding: "4px 9px", cursor: "pointer",
      color: "var(--button-text)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", flexShrink: 0, lineHeight: 1,
    }}>Sure?</button>
  ) : (
    <button onClick={startConfirm} style={{
      background: "transparent", border: "none",
      borderRadius: "var(--radius-sm)", padding: "5px 6px", cursor: "pointer",
      color: "var(--accent-danger)", flexShrink: 0, lineHeight: 1,
      display: "inline-flex", alignItems: "center", justifyContent: "center",
    }}><X size={14} /></button>
  );
}

/** Pencil "Rename" pill */
function RenamePill({ onClick }) {
  return (
    <button onClick={e => { e.stopPropagation(); onClick(); }} title="Rename" style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      background: "transparent", border: "none",
      borderRadius: "var(--radius-sm)", padding: "5px 6px", cursor: "pointer",
      color: "var(--text-muted)", flexShrink: 0, lineHeight: 1,
    }}>
      <TextCursorInput size={14} />
    </button>
  );
}

/** Coloured "View" pill */
function EditPill({ onClick, grad }) {
  return (
    <button onClick={e => { e.stopPropagation(); onClick(); }} style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      background: grad, border: "none", borderRadius: "var(--radius-md)",
      padding: "4px 9px", cursor: "pointer",
      color: "var(--button-text)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
      flexShrink: 0, lineHeight: 1,
    }}><Pencil size={13} /></button>
  );
}

/** Thin key-value row inside a card */
function KVRow({ label, value, col, first, large }) {
  const fs = large ? "var(--fs-text)" : "var(--fs-subtext)";
  return (
    <div style={{
      display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "7px 0",
      borderTop: first ? "none" : "1px solid var(--row-border)",
    }}>
      <span style={{ color: "var(--text-secondary)", fontSize: fs }}>{label}</span>
      <span style={{ color: col || "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: fs }}>{value}</span>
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

  // Compare annual in-hand (matches syncAutoInstruments in finance-planner.jsx).
  // Annual includes bonuses so it's the truer "which regime wins overall" pick.
  const newWins     = newR.finalInHand >= oldR.finalInHand;
  const diff        = Math.abs(newR.finalInHand - oldR.finalInHand);
  const winnerLabel = newWins ? "New Tax Regime" : "Old Tax Regime";
  const winnerAcc   = newWins ? NEW_ACC : OLD_ACC;

  const ICON_SM = (
    <BarChart3 size={32} />
  );

  return (
    <div
      onClick={() => onNavigate("dashboard")}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background:   hovered ? "var(--card-bg-hover)" : "var(--card-bg)",
        border:       `1.5px solid ${hovered ? "var(--card-border-hover)" : "var(--card-border)"}`,
        borderRadius: "var(--radius-lg)",
        padding:      isMobile ? "24px 20px" : "28px 32px",
        transition:   "all 0.25s cubic-bezier(.4,0,.2,1)",
        transform:    hovered ? "translateY(-4px)" : "translateY(0)",
        boxShadow:    hovered ? "0 20px 48px rgba(var(--accent-primary-rgb),0.15)" : "0 2px 12px rgba(0,0,0,0.2)",
        cursor:       "pointer",
        position:     "relative", overflow: "hidden",
        display:      "flex",
        flexDirection: isMobile ? "column" : "row",
        alignItems:   isMobile ? "flex-start" : "center",
        justifyContent: "space-between",
        gap: 24,
      }}
    >

      {/* Left content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Title row */}
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 14 }}>
          <div style={{
            width: 54, height: 54,
            display: "flex", alignItems: "center", justifyContent: "center", color: "var(--normal-text)",
            transition: "transform 0.25s",
            transform: hovered ? "scale(1.05)" : "scale(1)", flexShrink: 0,
          }}>{ICON_SM}</div>
          <div>
            <h2 style={{ margin: 0, color: "var(--text-heading)", fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)", lineHeight: 1.2 }}>
              Financial Dashboard
            </h2>
            <div style={{
              color: "var(--text-primary)",
              fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)",
            }}>Complete financial overview</div>
          </div>
        </div>

        <p style={{
          color: "var(--text-secondary)", fontSize: "var(--fs-subheading)",
          lineHeight: 1.65, margin: "0 0 18px", maxWidth: 540,
        }}>
          Tax regime comparison with winner recommendation, SIP &amp; SWP investment projections,
          and live loan tracking — all in one place.
        </p>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// REGIME CARD — one column in the side-by-side tax comparison
// ══════════════════════════════════════════════════════════════════════════════
function RegimeCard({ label, r, grad, acc, wins, onEdit, onRemove }) {
  const isLoser = wins === false;
  return (
    <Card style={{
      position: "relative", overflow: "hidden",
      ...(isLoser ? { opacity: 1 } : {}),
    }}>
      {/* Card header */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <div style={{
          width: 30, height: 30, borderRadius: "var(--radius-md)", background: "var(--chip-bg)",
          display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
        }}>
          <Wallet size={14} color="var(--text-muted)" />
        </div>
        <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", flex: 1 }}>{label}</span>
        <div style={{ display: "flex", gap: 6 }}>
          {onEdit && <EditPill onClick={onEdit} grad={grad} />}
          {onRemove && <RemovePill onClick={onRemove} />}
        </div>
      </div>

      {/* Hero: monthly in-hand */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>
          Monthly In-Hand
        </div>
        <div style={{ color: C_GRN, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)", lineHeight: 1 }}>
          {lakh(r.monthly.finalInHand)}
        </div>
        <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>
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
            borderRadius: "var(--radius-md)", padding: "8px 10px",
          }}>
            <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 3 }}>{lbl}</div>
            <div style={{ color: col, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{val}</div>
          </div>
        ))}
      </div>      {/* Retirement contributions */}
      {(r.empEPF > 0 || r.empPF > 0 || (r.empNPS ?? 0) > 0 || (r.vpf ?? 0) > 0) && (<>
        <div style={{ height:1, background:"var(--row-border)", margin:"4px 0 10px" }} />
        <div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Monthly Contributions</div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:6 }}>
          {[
            {label:"Employer EPF", val:r.empEPF/12},
            {label:"Employee PF",  val:r.empPF/12},
            {label:"VPF",          val:(r.vpf??0)/12},
            {label:"Employer NPS", val:(r.empNPS??0)/12},
          ].filter(x=>x.val>0).map(({label,val})=>(
            <div key={label} style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--row-border)", borderRadius: "var(--radius-md)", padding:"7px 9px" }}>
              <div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom:2 }}>{label}</div>
              <div style={{ color:C_BLUE, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)" }}>{cur(val)}</div>
            </div>
          ))}
        </div>
      </>)}    </Card>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// INSTANCE CARDS — SIP, SWP, Loan
// ══════════════════════════════════════════════════════════════════════════════
function SIPCard({ item, result = DEFAULT_SIP_RESULT, onRemove, onView, onRename, currentValue, now }) {
  const r          = result;
  const mode       = item.mode ?? "sip";
  const isRD       = mode === "rd";
  const isFD       = mode === "fd";
  const isBankMode = isRD || isFD;
  const isAuto     = item.id === "__epf_auto__" || item.id === "__nps_auto__";
  // Project from TODAY'S corpus for everything EXCEPT real FD/RD items
  // (whose lumpsum is the original principal and never inflates). This covers:
  //   • SIP-mode (MF-linked or unlinked) — current value reflects baked-in extras
  //   • EPF/NPS auto-instruments — lumpsum IS today's balance per rollover semantics
  // Real FD/RD keep using the calc's result (simulation from startDate is correct
  // because their lumpsum represents the original principal at deposit time).
  const useFromNow = currentValue != null && (!isBankMode || isAuto);
  const displayFinalValue = useFromNow
    ? projectFromCurrentValue(currentValue, item.monthlySIP || 0, item.returnRate || 0, remainingMonthsToMaturity(item, now))
    : r.finalValue;
  const cat = !isBankMode ? FUND_CATEGORIES.find(c => c.value === (item.category ?? "index")) : null;
  const corpusLabel = isAuto ? "Projected Corpus" : isFD ? "Maturity Amount" : isRD ? "Maturity Value" : "Projected Corpus";
  const gainLabel   = isBankMode ? "Total Interest" : "Total Gain";
  const gainValue   = isBankMode ? r.totalBankInterest : r.totalGain;
  const rateLabel   = isBankMode ? "Interest Rate" : "Return Rate";
  return (
    <div style={{ width: 270, flexShrink: 0 }}>
      <Card style={{ height: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <div style={{ width: 26, height: 26, borderRadius: "var(--radius-md)", flexShrink: 0, background: "var(--accent-primary)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <TrendingUp size={13} color="var(--button-text)" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</div>
              {cat && <span style={{ background: cat.riskCol + "22", color: cat.riskCol, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 7px", borderRadius: "var(--radius-md)", display: "inline-block", marginTop: 2 }}>{cat.label}</span>}
              {isFD  && <span style={{ background: "rgba(var(--accent-primary-rgb),0.12)", color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 7px", borderRadius: "var(--radius-md)", display: "inline-block", marginTop: 2 }}>Fixed Deposit</span>}
              {isRD  && <span style={{ background: "rgba(var(--accent-primary-rgb),0.12)", color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 7px", borderRadius: "var(--radius-md)", display: "inline-block", marginTop: 2 }}>Recurring Deposit</span>}
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            {onRename && <RenamePill onClick={onRename} />}
            {onView && <EditPill onClick={onView} grad="var(--accent-primary)" />}
            {onRemove && <RemovePill onClick={onRemove} />}
          </div>
        </div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>{corpusLabel}</div>
          <div style={{ color: C_GRN, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)", lineHeight: 1 }}>{lakh(displayFinalValue)}</div>
          <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>
            {useFromNow ? (() => {
              const rm = remainingMonthsToMaturity(item, now);
              if (rm <= 0) return "matured";
              const ry = Math.floor(rm / 12), rmm = rm % 12;
              return `${ry > 0 ? `${ry} yr${ry !== 1 ? "s" : ""}` : ""}${ry > 0 && rmm > 0 ? " " : ""}${rmm > 0 ? `${rmm} mo` : ""} to maturity`;
            })() : (
              `after ${item.years} yr${item.years !== 1 ? "s" : ""}${item.extraMonths > 0 ? ` ${item.extraMonths} mo` : ""}`
            )}
          </div>
        </div>
        {isFD  && <KVRow first label="Principal"            value={lakh(item.lumpsum)} />}
        {isRD  && <KVRow first label="Monthly Installment"  value={cur(item.monthlySIP)} />}
        {!isBankMode && <KVRow first label="Monthly SIP"    value={cur(item.monthlySIP)} />}
        <KVRow label="Total Invested" value={lakh(r.totalInvested)} />
        <KVRow label={gainLabel}      value={lakh(gainValue)} col={C_GRN} />
        <KVRow label={rateLabel}      value={`${item.returnRate}% p.a.`} />

        {/* +₹500/mo boost delta — MF/SIP only. Project over REMAINING duration
            when using the from-now view, otherwise the full original duration. */}
        {!isBankMode && displayFinalValue > 0 && item.years > 0 && (() => {
          const rate = item.returnRate || 10;
          const n  = useFromNow ? remainingMonthsToMaturity(item, now) : (((item.years || 0) * 12) + (item.extraMonths || 0));
          if (n <= 0) return null;
          // Annuity-due: end-of-period SIP FV * (1 + r/month) — shared helper for the FV core
          const rm = rate / 100 / 12;
          const deltaFV = rm > 0 ? sipFutureValue(500, rate, n) * (1 + rm) : 500 * n;
          return (
            <div style={{ marginTop: 10, background: "rgba(var(--accent-primary-rgb),0.06)", border: "1px solid rgba(var(--accent-primary-rgb),0.2)", borderRadius: "var(--radius-md)", padding: "7px 10px" }}>
              <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginBottom: 2 }}>If you boost by +₹500/mo</div>
              <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: "var(--accent-primary)" }}>+{lakh(deltaFV)} more at maturity</div>
            </div>
          );
        })()}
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
            <div style={{ width: 26, height: 26, borderRadius: "var(--radius-md)", flexShrink: 0, background: "var(--accent-primary)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <TrendingUp size={13} color="var(--button-text)" />
            </div>
            <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</span>
          </div>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            {onRename && <RenamePill onClick={onRename} />}
            {onView && <EditPill onClick={onView} grad="var(--accent-primary)" />}
            <RemovePill onClick={onRemove} />
          </div>
        </div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>Final Corpus</div>
          <div style={{ color: healthy ? C_GRN : C_RED, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)", lineHeight: 1 }}>{lakh(r.finalValue)}</div>
          <div style={{ color: healthy ? C_GRN : C_RED, fontSize: "var(--fs-subtext)", marginTop: 3, fontWeight: "var(--fw-bold)" }}>
            {r.depletionYear ? `! Depletes Yr ${r.depletionYear}` : <><Check size={13} /> Survives {item.years} yrs</>}
          </div>
        </div>
        <KVRow first label="Starting Corpus"   value={lakh(item.lumpsum)} />
        <KVRow       label="Monthly Withdrawal" value={cur(item.monthlyWithdrawal)} />
        {item.startDate && (() => { const [sm, sy] = item.startDate.split("-").map(Number); return <KVRow label="Start Date" value={`${MN[sm]} ${sy}`} />; })()}
        <KVRow       label="Total Withdrawn"    value={lakh(r.totalWithdrawn)} col={C_AMB} />
        <KVRow       label="Return Rate"        value={`${item.returnRate}% p.a.`} />
        {r.depletionYear && (
          <SmartTip type="danger" style={{ marginTop: 10 }}>
            Corpus depletes in Year {r.depletionYear} — {Math.max(0, item.years - r.depletionYear)} yr{item.years - r.depletionYear !== 1 ? "s" : ""} short. Reduce withdrawals or raise starting corpus.
          </SmartTip>
        )}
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
            <div style={{ width: 26, height: 26, borderRadius: "var(--radius-sm)", flexShrink: 0, background: "var(--accent-primary)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Banknote size={13} color="var(--button-text)" />
            </div>
            <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</span>
          </div>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            {onRename && <RenamePill onClick={onRename} />}
            {onView && <EditPill onClick={onView} grad="var(--accent-primary)" />}
            <RemovePill onClick={onRemove} />
          </div>
        </div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>Monthly EMI</div>
          <div style={{ color: C_RED, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)", lineHeight: 1 }}>{r.emi > 0 ? cur(r.emi) : "—"}</div>
          <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>{item.years} yr loan · {item.annualRate}% p.a.</div>
        </div>
        <KVRow first label="Loan Amount"    value={lakh(item.loanAmount)} />
        <KVRow       label="Total Interest" value={r.totalInterest > 0 ? lakh(r.totalInterest) : "—"} col={C_AMB} />
        <KVRow       label="Total Paid"     value={r.totalPaid > 0 ? lakh(r.totalPaid) : "—"} />
        <KVRow       label="Paid Off By"    value={r.paidOffMonth || "—"} col={C_GRN} />
        {r.interestSaved > 0 && r.monthsSaved > 0 ? (
          <div style={{ marginTop: 10, background: "rgba(16,185,129,0.06)", border: "1px solid rgba(16,185,129,0.22)", borderRadius: "var(--radius-md)", padding: "7px 10px" }}>
            <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginBottom: 2 }}>Extra payments saving</div>
            <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: C_GRN }}>{lakh(r.interestSaved)} interest · {r.monthsSaved} mo shorter</div>
          </div>
        ) : (
          <SmartTip type="tip" style={{ marginTop: 10 }}>
            Add extra payments in the loan calculator to close this loan early and save on interest.
          </SmartTip>
        )}
      </Card>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// POLICY CARD  •  ULIP / Endowment / Term / FD instrument
// ══════════════════════════════════════════════════════════════════════════════
const MN = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const FREQ_OPTS = ["Monthly", "Quarterly", "Half-yearly", "Yearly"];

function PolicyCard({ pol, onRemove, onRename, onView, onResult }) {
  const { result } = useCalcResult("/api/calc/returns", policyToApiState(pol), DEFAULT_POLICY_RESULT);
  const { xirr, rows, calculatedMaturityDate } = result;

  useEffect(() => { onResult?.(pol.id, result); }, [pol.id, result, onResult]);

  const nowDecYear = (() => { const n = new Date(); return n.getFullYear() + n.getMonth() / 12; })();
  const paidSoFar     = rows.filter(r => r.label === "Investment" && r.decYear <= nowDecYear).reduce((s, r) => s + Math.abs(r.amount), 0);
  const receivedSoFar = rows.filter(r => r.label !== "Investment" && r.decYear <= nowDecYear).reduce((s, r) => s + r.amount, 0);
  const { month: matM0, year: matY } = calculatedMaturityDate;
  const freqShort = { Monthly: "mo", Quarterly: "qtr", "Half-yearly": "6-mo", Yearly: "yr" }[pol.frequency] ?? "yr";
  return (
    <div style={{ width: 270, flexShrink: 0 }}>
      <Card style={{ height: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <div style={{ width: 26, height: 26, borderRadius: "var(--radius-sm)", flexShrink: 0, background: C_PURPLE, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Percent size={13} color="var(--button-text)" />
            </div>
            <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pol.name}</span>
          </div>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            {onRename && <RenamePill onClick={onRename} />}
            {onView && <EditPill onClick={onView} grad={C_PURPLE} />}
            <RemovePill onClick={onRemove} />
          </div>
        </div>
        <div style={{ marginBottom: 10 }}>
          <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.8, color: "var(--accent-primary)", background: "rgba(var(--accent-primary-rgb),0.09)", padding: "2px 7px", borderRadius: "var(--radius-sm)" }}>
            {POLICY_TYPE_LABELS[pol.policyType] ?? pol.policyType}
          </span>
        </div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>XIRR</div>
          <div style={{ color: xirr != null ? (xirr >= 0 ? C_GRN : C_RED) : "var(--text-muted)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)", lineHeight: 1 }}>
            {xirr != null ? `${xirr.toFixed(2)}%` : "—"}
          </div>
          <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>
            {cur(pol.invAmount)} / {freqShort} · {pol.invCount} payments
          </div>
        </div>
        <KVRow first label="Started"        value={`${MN[(pol.invStartM || 1) - 1]} ${pol.invStartY}`} />
        <KVRow       label="Paid so far"    value={lakh(paidSoFar)}     col={C_RED} />
        {receivedSoFar > 0 && <KVRow label="Received so far" value={lakh(receivedSoFar)} col={C_GRN} />}
        {(pol.maturityAmount || 0) > 0 && <KVRow label="Maturity Amount" value={lakh(pol.maturityAmount)} col={C_GRN} />}
        {matY > 0 && <KVRow label="Matures" value={`${MN[matM0]} ${matY}`} />}
      </Card>
    </div>
  );
}

const NOW = new Date();

// ══════════════════════════════════════════════════════════════════════════════
// SCHEDULED TRANSACTIONS CARD  •  Prepayment & SIP extras reminder
// ══════════════════════════════════════════════════════════════════════════════

function ScheduledTransactionsCard({ sipItems, loanItems, sipResults = [], effectiveNow }) {
  const eff  = effectiveNow ? new Date(effectiveNow + "-01") : new Date();
  const curY = eff.getFullYear(), curM = eff.getMonth() + 1; // 1-indexed for SIP months

  // Only future one-time entries are pending; recurring extras are always shown.
  // Past/current one-time SIP extras are auto-applied by the Dashboard useEffect.
  const isFutureSipEntry = e =>
    e.type === "recurring" || e.year > curY || (e.year === curY && e.month > curM);

  const sipWithExtras  = sipItems.filter(i =>
    (i.extraInvestments || []).some(isFutureSipEntry) ||
    (i.extraWithdrawals || []).some(isFutureSipEntry)
  );
  // Loan prepayments are never removed (backend amortisation uses them) — show all.
  const loanWithExtras = loanItems.filter(i => (i.extraPayments?.length || 0) > 0);

  if (!sipWithExtras.length && !loanWithExtras.length) return null;

  const [sipOpen,  setSipOpen]  = useState(false);
  const [loanOpen, setLoanOpen] = useState(false);
  const SCHED_GRAD = "var(--accent-primary)";

  const Chip = ({ label, col }) => {
    const bg = typeof col === "string" && col.startsWith("var(")
      ? `rgba(var(${col.slice(4, -1)}-rgb),0.16)`
      : col + "22";
    return (
      <span style={{ background: bg, color: col, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "2px 7px", borderRadius: "var(--radius-md)", whiteSpace: "nowrap", flexShrink: 0 }}>{label}</span>
    );
  };

  const Chevron = ({ open }) => (
    <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginLeft: "auto", flexShrink: 0 }}>{open ? <ChevronUp size="13"/> : <ChevronDown size="13"/>}</span>
  );

  const renderSIPEntry = (e, isWithdrawal) => {
    const col  = isWithdrawal ? C_RED : C_GRN;
    const sign = isWithdrawal ? "−" : "+";
    return (
      <div key={e.id} style={{ display: "flex", gap: 7, alignItems: "center", padding: "5px 0", borderBottom: "1px dashed var(--row-border)", flexWrap: "wrap" }}>
        <Chip label={e.type === "onetime" ? "ONE-OFF" : "RECURRING"} col={e.type === "onetime" ? C_BLUE : C_GRN} />
        <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", flex: 1, minWidth: 100 }}>
          {e.type === "onetime"
            ? `${MN[e.month - 1]} ${e.year}`
            : `Every ${MN[e.recMonth - 1]}, ${e.fromYear}–${e.toYear}`}
        </span>
        <span style={{ color: col, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", flexShrink: 0 }}>{sign}{cur(e.amount)}{e.type === "recurring" ? "/yr" : ""}</span>
      </div>
    );
  };

  const renderLoanEntry = (e) => {
    const modeCol   = e.mode === "reduce_emi" ? C_AMB : C_RED;
    const modeLabel = e.mode === "reduce_emi" ? "REDUCE EMI" : "SHORTEN LOAN";
    return (
      <div key={e.id} style={{ display: "flex", gap: 7, alignItems: "center", padding: "5px 0", borderBottom: "1px dashed var(--row-border)", flexWrap: "wrap" }}>
        <Chip label={e.type === "onetime" ? "ONE-OFF" : "RECURRING"} col={e.type === "onetime" ? C_BLUE : C_GRN} />
        <Chip label={modeLabel} col={modeCol} />
        <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", flex: 1, minWidth: 100 }}>
          {e.type === "onetime"
            ? `${MN[e.month]} ${e.year}`
            : `Every ${MN[e.recMonth]}, ${e.recStartYear}–${e.recEndYear}`}
        </span>
        <span style={{ color: C_GRN, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", flexShrink: 0 }}>−{cur(e.amount)}{e.type === "recurring" ? "/yr" : ""}</span>
      </div>
    );
  };

  const totalSipTx   = sipWithExtras.reduce((s, i) =>
    s + (i.extraInvestments || []).filter(isFutureSipEntry).length
      + (i.extraWithdrawals || []).filter(isFutureSipEntry).length, 0);
  const totalLoanTx  = loanWithExtras.reduce((s, i) => s + i.extraPayments.length, 0);

  const sectionHead = (label, count, open, toggle, accent) => (
    <button onClick={toggle} style={{ width: "100%", display: "flex", alignItems: "center", gap: 8, background: "none", border: "none", cursor: "pointer", padding: "8px 0", textAlign: "left" }}>
      <span style={{ width: 3, height: 14, background: accent, borderRadius: "var(--radius-sm)", flexShrink: 0 }} />
      <span style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", color: "var(--text-primary)" }}>{label}</span>
      <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)" }}>· {count} transaction{count !== 1 ? "s" : ""}</span>
      <Chevron open={open} />
    </button>
  );

  return (
    <Card style={{ marginBottom: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
        <span style={{ width: 3, height: 20, background: SCHED_GRAD, borderRadius: "var(--radius-sm)", display: "inline-block", flexShrink: 0 }} />
        <div>
          <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)" }}>Scheduled Transactions</div>
          <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 1 }}>Already factored into projections — expand to review</div>
        </div>
      </div>

      {/* ── Planned SIP Investments section ──────────────────────────── */}
      {sipWithExtras.length > 0 && (
        <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 2 }}>
          {sectionHead("Planned SIP Investments", totalSipTx, sipOpen, () => setSipOpen(p => !p), "var(--color-green)")}
          {sipOpen && (
            <div style={{ paddingBottom: 8 }}>
              {sipWithExtras.map((i, idx) => {
                const invs = (i.extraInvestments || []).filter(isFutureSipEntry);
                const wdrs = (i.extraWithdrawals || []).filter(isFutureSipEntry);
                const origIdx = sipItems.indexOf(i);
                const r = (origIdx >= 0 ? sipResults[origIdx] : null) ?? DEFAULT_SIP_RESULT;
                return (
                  <div key={i.id} style={{ marginBottom: 10, paddingBottom: 4, borderBottom: idx < sipWithExtras.length - 1 ? "1px solid var(--row-border)" : "none" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 6, marginTop: 4 }}>
                      <span style={{ background: "rgba(var(--accent-primary-rgb),0.12)", color: "var(--color-green)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "2px 7px", borderRadius: "var(--radius-md)" }}>SIP</span>
                      <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{i.name}</span>
                    </div>
                    {invs.length > 0 && (
                      <div style={{ paddingLeft: 12, marginBottom: 4 }}>
                        <div style={{ color: C_GRN, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 3 }}>Extra Investments</div>
                        {invs.map(e => renderSIPEntry(e, false))}
                      </div>
                    )}
                    {wdrs.length > 0 && (
                      <div style={{ paddingLeft: 12, marginTop: invs.length ? 6 : 0 }}>
                        <div style={{ color: C_RED, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 3 }}>Extra Withdrawals</div>
                        {wdrs.map(e => renderSIPEntry(e, true))}
                        <div style={{ marginTop: 8, padding: "8px 10px", background: r.cgIsDebt ? "rgba(var(--color-orange-rgb),0.07)" : "rgba(var(--accent-danger-rgb),0.07)", border: `1px solid ${r.cgIsDebt ? "rgba(var(--color-orange-rgb),0.25)" : "rgba(var(--accent-danger-rgb),0.25)"}`, borderRadius: "var(--radius-md)" }}>
                          <div style={{ color: r.cgIsDebt ? C_AMB : C_RED, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>Est. Capital Gains Tax</div>
                          {r.cgIsDebt ? (
                            <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>
                              Total gains: <b style={{ color: "var(--text-primary)" }}>{cur(r.totalLTCGGain + r.totalSTCGGain)}</b>
                              <span style={{ color: "var(--text-muted)", marginLeft: 6 }}>· taxed at slab rate</span>
                            </div>
                          ) : (
                            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                              <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-secondary)" }}>LTCG: <b style={{ color: C_BLUE }}>{cur(r.totalLTCGGain)}</b></span>
                              <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-secondary)" }}>STCG: <b style={{ color: C_AMB }}>{cur(r.totalSTCGGain)}</b></span>
                              <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-secondary)" }}>Tax: <b style={{ color: C_RED }}>{cur(r.totalCGTax)}</b></span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 4 }}>
                * Year numbers are relative to the investment start date.
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Loan Prepayments section ──────────────────────────────────── */}
      {loanWithExtras.length > 0 && (
        <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 2 }}>
          {sectionHead("Loan Prepayments", totalLoanTx, loanOpen, () => setLoanOpen(p => !p), C_RED)}
          {loanOpen && (
            <div style={{ paddingBottom: 8 }}>
              {loanWithExtras.map((i, idx) => (
                <div key={i.id} style={{ marginBottom: 10, paddingBottom: 4, borderBottom: idx < loanWithExtras.length - 1 ? "1px solid var(--row-border)" : "none" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 6, marginTop: 4 }}>
                    <span style={{ background: "rgba(var(--accent-danger-rgb),0.12)", color: C_RED, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "2px 7px", borderRadius: "var(--radius-md)" }}>LOAN</span>
                    <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{i.name}</span>
                  </div>
                  <div style={{ paddingLeft: 12 }}>
                    {i.extraPayments.map(e => renderLoanEntry(e))}
                  </div>
                </div>
              ))}
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 4 }}>
                * Loan dates are calendar month/year. All prepayments factor into the amortisation schedule.
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// FINANCIAL SNAPSHOT  •  Net Worth at a Glance
// ══════════════════════════════════════════════════════════════════════════════
function HoldingsCard({ sipItems, loanItems, loanResults = [], newR, oldR, holdings, onHoldingsChange, onSipItemChange, onRemoveStock, navMap = {}, stockPriceMap = {}, cryptoPriceMap = {}, goldData = null, effectiveNow, lastRolledOverMonth, priceHistory = { nav: {}, stocks: {}, crypto: {}, gold: [] }, limits, tierLimits, goldImportDuty = 1.15 }) {
  // Use last rolled-over month as the reference date so auto-calculated values
  // (RD/FD balances, loan remaining) stay in sync with rollover-based items.
  // Fall back to current date only for new users (lastRolledOverMonth === null/undefined).
  const now = lastRolledOverMonth ? new Date(lastRolledOverMonth + "-01") : new Date();
  const h      = holdings ?? { items: [] };
  const upd    = fn => onHoldingsChange(fn(h));
  const limH   = (key) => !limits ? Infinity : (limits[key] ?? Infinity);
  const fmtLimH = (key) => limH(key) === Infinity ? "Unlimited" : limH(key);
  const freeLimH = (key) => tierLimits?.free?.[key] ?? 0;
  const proLimH  = (key) => tierLimits?.pro?.[key]  ?? 0;
  const limMsgH = (count, key) => count > limH(key)
    ? `${count} items preserved from your Pro plan — free limit is ${fmtLimH(key)}. Upgrade to add more.`
    : `Maximum ${fmtLimH(key)} reached — upgrade or remove one to add more`;
  const [labelInput,   setLabelInput]   = useState("");
  const [rawAmt,       setRawAmt]       = useState("");
  const [holdCat,      setHoldCat]      = useState("savings");
  const [stockSearch,  setStockSearch]  = useState(null); // null | { query, results, loading }
  const [pendingStock, setPendingStock] = useState(null); // null | { symbol, name, exchange }
  const [stockUnits,        setStockUnits]        = useState("");
  const [stockAvgCost,     setStockAvgCost]     = useState("");
  const [stockPurchaseDate, setStockPurchaseDate] = useState("");  // "YYYY-MM"
  const [growthRawMap,      setGrowthRawMap]      = useState({});  // holding id → raw string while typing
  const [stockGrowthRawMap, setStockGrowthRawMap] = useState({});  // stock id → raw string while typing
  const stockSearchTimer = useRef(null);
  const [showCryptoForm,    setShowCryptoForm]    = useState(false);
  const [cryptoSymbol,      setCryptoSymbol]      = useState("BTC");
  const [cryptoUnits,       setCryptoUnits]       = useState("");
  const [cryptoCustomSymbol,setCryptoCustomSymbol]= useState("");
  const [showGoldForm,      setShowGoldForm]      = useState(false);
  const [goldLabel,         setGoldLabel]         = useState("");
  const [goldGrams,         setGoldGrams]         = useState("");
  const [goldKarat,         setGoldKarat]         = useState(22);

  // ── Single source of truth for net-worth aggregation ──────────────────────
  // Used here for the visible Net Worth card, and elsewhere by hsNetWorth and
  // the milestones effect. Any change to what counts as an asset/liability is a
  // single edit in calc-engine.js.
  const agg = aggregateNetWorth({
    sipItems, navMap, holdings: h,
    stockPriceMap, cryptoPriceMap, goldData, goldImportDuty,
    loanItems, loanResults, now,
  });
  const { sipTotal: sipCurrentTotal, stockTotal: stocksTotal, cryptoTotal: cryptosTotal,
          goldTotal: goldsTotal, otherAssets, totalAssets, totalLiab: totalLiabilities, netWorth } = agg;

  // Per-item loan balances are still needed for the breakdown row UI below.
  const loanBalances = loanItems.map((item, i) => {
    const res = loanResults[i];
    if (!res?.rows?.length) return { name: item.name, remaining: item.loanAmount };
    const [sm, sy] = (item.startDate || "0-2025").split("-").map(Number);
    const elapsed = (now.getFullYear() - sy) * 12 + (now.getMonth() - sm);
    if (elapsed < 0) return { name: item.name, remaining: item.loanAmount };
    if (elapsed >= res.rows.length) return { name: item.name, remaining: 0 };
    return { name: item.name, remaining: res.rows[elapsed].remaining };
  });

  // SIP sub-totals (still needed for FD / non-FD / retirals breakdowns in the UI)
  const fdItems         = sipItems.filter(i => i.mode === "fd");
  const nonFdSipItems   = sipItems.filter(i => i.mode !== "fd" && i.id !== "__epf_auto__" && i.id !== "__nps_auto__");
  const retiralsItems   = sipItems.filter(i => i.id === "__epf_auto__" || i.id === "__nps_auto__");
  const fdTotal         = fdItems.reduce((s, i) => s + sipCurrentValue(i, navMap, now), 0);
  const nonFdSipTotal   = nonFdSipItems.reduce((s, i) => s + sipCurrentValue(i, navMap, now), 0);
  const retiralsTotal   = retiralsItems.reduce((s, i) => s + sipCurrentValue(i, navMap, now), 0);

  // ── Auto retirement instruments ────────────────────────────────────────────
  const epfItem = retiralsItems.find(i => i.id === "__epf_auto__");
  const npsItem = retiralsItems.find(i => i.id === "__nps_auto__");

  const addHolding = () => {
    const amt = parseFloat(rawAmt.replace(/,/g, "")) || 0;
    if (!labelInput.trim() || !amt) return;
    upd(p => ({ ...p, items: [...(p.items || []), { id: Date.now(), label: labelInput.trim(), amount: amt, category: holdCat }] }));
    setLabelInput(""); setRawAmt(""); setHoldCat("savings");
  };
  const addCrypto = () => {
    if ((holdings.cryptos || []).length >= limH("crypto")) return;
    const sym = (cryptoSymbol === "custom" ? cryptoCustomSymbol : cryptoSymbol).trim().toUpperCase();
    if (!sym) return;
    const units = parseFloat(cryptoUnits);
    if (!units || units <= 0) return;
    const name = COMMON_CRYPTOS.find(c => c.symbol === sym)?.name ?? sym;
    upd(p => ({ ...p, cryptos: [...(p.cryptos || []), { id: Date.now(), symbol: sym, name, units }] }));
    setShowCryptoForm(false); setCryptoSymbol("BTC"); setCryptoUnits(""); setCryptoCustomSymbol("");
  };
  const addGold = () => {
    const grams = parseFloat(goldGrams);
    if (!grams || grams <= 0) return;
    const label = goldLabel.trim() || `${goldGrams}g ${goldKarat}kt Gold`;
    upd(p => ({ ...p, golds: [...(p.golds || []), { id: Date.now(), label, grams, karat: goldKarat }] }));
    setShowGoldForm(false); setGoldLabel(""); setGoldGrams(""); setGoldKarat(22);
  };

  const runStockSearch = query => doStockSearch(query, setStockSearch, stockSearchTimer);

  const addStock = () => {
    if ((holdings.stocks || []).length >= limH("stock")) return;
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

  const inputSt   = { background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "8px 10px", outline: "none" };
  const SNAP_GRAD = "var(--accent-primary)";
  const SNAP_ACC  = "var(--color-green)";
  // Render helper (called as secHead(...), not <SecHead /> — no nested component concern)
  const secHead = (title, badge, bCol) => (
    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
      <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5 }}>{title}</span>
      <span style={{ background: bCol + "18", color: bCol, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "2px 7px", borderRadius: "var(--radius-md)" }}>{badge}</span>
    </div>
  );
  const SNAP_SEC_DEFAULTS = { holdings: false, fds: false, stocks: false, loans: false, retirals: false, golds: false, cryptos: false, other: false };
  const [secOpen, setSecOpen] = useState(() => {
    try { const s = localStorage.getItem("fc_snap_sec"); return s ? { ...SNAP_SEC_DEFAULTS, ...JSON.parse(s) } : SNAP_SEC_DEFAULTS; }
    catch { return SNAP_SEC_DEFAULTS; }
  });
  const secToggle = (key, title, _badge, _bCol, total, totalCol) => (
    <div onClick={() => setSecOpen(p => {
      const next = { ...p, [key]: !p[key] };
      try { localStorage.setItem("fc_snap_sec", JSON.stringify(next)); } catch {}
      return next;
    })}
      style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: secOpen[key] ? 8 : 4, cursor: "pointer", userSelect: "none" }}>
      <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5 }}>{title}</span>
      {total != null && total > 0 && (
        <span style={{ marginLeft: "auto", color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{lakh(total)}</span>
      )}
      <span style={{ marginLeft: total != null && total > 0 ? 4 : "auto", color: "var(--text-muted)", fontSize: "var(--fs-text)" }}>{secOpen[key] ? <ChevronUp size="13"/> : <ChevronDown size="13"/>}</span>
    </div>
  );

  return (
    <Card style={{ marginBottom: 8 }}>
      {/* ── Header ── */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18 }}>
        <span style={{ width: 3, height: 20, background: "var(--accent-primary)", borderRadius: "var(--radius-sm)", display: "inline-block", flexShrink: 0 }} />
        <div>
          <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)" }}>Net Worth</div>
          <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 1 }}>Estimated net worth · assets minus liabilities</div>
        </div>
      </div>

      {/* ── Mutual Fund / RD Holdings ── */}
      {secToggle("holdings", "Mutual Fund / RD Holdings", "AUTO", "var(--color-green)", nonFdSipTotal, "var(--color-green)")}
      {secOpen.holdings && (nonFdSipItems.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
          {nonFdSipItems.map(item => {
            const mode         = item.mode ?? "sip";
            const isBankMode   = mode === "fd" || mode === "rd";
            const hasCode      = !isBankMode && !!item.schemeCode;
            const navEntry     = hasCode ? navMap[item.schemeCode] : null;
            const isLinked     = hasCode && !!navEntry;
            const isLoadingNav = hasCode && !navEntry;
            const currentVal   = sipCurrentValue(item, navMap, now);
            const [sM, sY]     = (item.startDate || "0-2026").split("-").map(Number);
            const startLabel   = `${MN[sM]} ${sY}`;
            const accentCol    = isLinked ? "var(--accent-primary)" : "var(--color-slate-muted)";
            const badgeLabel   = mode === "fd" ? "FD" : mode === "rd" ? "RD"
              : (isLinked ? "LIVE NAV" : isLoadingNav ? "LOADING" : "UNLINKED");
            const badgeColor   = isBankMode || isLinked ? "var(--accent-primary)" : isLoadingNav ? "var(--color-orange)" : "var(--color-slate-muted)";
            return (
              <div key={item.id} style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderLeft: `3px solid ${accentCol}`, borderRadius: "var(--radius-md)", padding: "10px 12px" }}>
                {/* Name + badge + value */}
                <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{item.name}</span>
                      <span style={{ background: badgeColor + "22", color: badgeColor, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 6px", borderRadius: "var(--radius-md)" }}>{badgeLabel}</span>
                    </div>
                    <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>
                      {isBankMode && mode === "fd" && `${lakh(item.lumpsum || 0)} principal · started ${startLabel}`}
                      {isBankMode && mode === "rd" && `${cur(item.monthlySIP || 0)}/mo · started ${startLabel}`}
                      {!isBankMode && isLinked && `${(item.units || 0).toLocaleString("en-IN", { maximumFractionDigits: 4 })} units · NAV ₹${navEntry.nav.toFixed(4)} · ${navEntry.date}`}
                      {!isBankMode && isLoadingNav && "Fetching live NAV…"}
                      {!isBankMode && !hasCode && (item.lumpsum > 0 ? `${lakh(item.lumpsum)} starting corpus · unlinked` : "Unlinked · no live data")}
                    </div>
                  </div>
                  <div style={{ flexShrink: 0, textAlign: "right" }}>
                    <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{lakh(currentVal)}</div>
                    {isBankMode && <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>est. today</div>}
                    {isLinked  && <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>live</div>}
                  </div>
                </div>
                {isLinked && (() => {
                  const hist = (priceHistory.nav || {})[item.schemeCode] || [];
                  if (!hist.length) return null;
                  return (
                    <div style={{ marginTop: 7, borderTop: "1px solid var(--row-border)", paddingTop: 6, display: "flex", flexDirection: "column", gap: 2 }}>
                      {hist.map((entry, i) => {
                        const prev = hist[i - 1];
                        const navDelta = entry.delta ?? (prev ? entry.nav - prev.nav : null);
                        const valDelta = navDelta != null ? (item.units || 0) * navDelta : null;
                        const isLatest = i === hist.length - 1 && hist.length > 1;
                        return (
                          <div key={entry.date} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "var(--fs-subtext)" }}>
                            <span style={{ minWidth: 78, color: "var(--text-faint)", fontWeight: "var(--fw-bold)" }}>
                              {fmtHistDate(entry.date)}{isLatest && <span style={{ color: "var(--accent-primary)", fontWeight: "var(--fw-bold)" }}> · now</span>}
                            </span>
                            <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-bold)" }}>NAV ₹{entry.nav.toFixed(4)}</span>
                            {navDelta != null && (
                              <span style={{ color: navDelta >= 0 ? C_GRN : C_RED, fontWeight: "var(--fw-bold)" }}>
                                {navDelta >= 0 ? "+" : "−"}₹{Math.abs(navDelta).toFixed(4)}
                                {valDelta != null && <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-bold)" }}> ({valDelta >= 0 ? "+" : "−"}{lakh(Math.abs(valDelta))} total)</span>}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            );
          })}
          {nonFdSipItems.length > 1 && <KVRow label="Total MF & RD Holdings" value={lakh(nonFdSipTotal)} col="var(--color-green)" />}
        </div>
      ) : (
        <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginBottom: 8 }}>No MF or RD investments yet — add a SIP or RD from the Instruments tab.</div>
      ))}

      {/* ── FD Holdings ── */}
      <div style={{ borderTop: "1px solid var(--row-border)", margin: "12px 0" }} />
      {secToggle("fds", "FD Holdings", "AUTO", "var(--color-blue)", fdTotal, "var(--color-blue)")}
      {secOpen.fds && (fdItems.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
          {fdItems.map(item => {
            const currentVal  = bankCurrentValue(item, now);
            const [sM, sY]    = (item.startDate || "0-2026").split("-").map(Number);
            const startLabel  = `${MN[sM]} ${sY}`;
            const totalMonths = (item.years || item.durationYears || 0) * 12 + (item.extraMonths || item.durationMonths || 0);
            const maturityVal = fdMaturityValue(item.lumpsum || 0, item.returnRate || 0, totalMonths, item.compounding ?? "quarterly");
            const matureLabel = totalMonths > 0 ? `${MN[(sM + totalMonths) % 12]} ${sY + Math.floor((sM + totalMonths) / 12)}` : null;
            const compLabel   = { monthly: "monthly", quarterly: "quarterly", semiannual: "semi-annual", annual: "annual" }[item.compounding ?? "quarterly"] ?? "quarterly";
            const interest    = currentVal - (item.lumpsum || 0);
            return (
              <div key={item.id} style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderLeft: "3px solid var(--accent-primary)", borderRadius: "var(--radius-md)", padding: "10px 12px" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{item.name}</span>
                      <span style={{ background: "rgba(var(--accent-primary-rgb),0.12)", color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 6px", borderRadius: "var(--radius-md)" }}>FD</span>
                    </div>
                    <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>
                      {lakh(item.lumpsum || 0)} principal · {item.returnRate || 0}% p.a. · {compLabel} compounding · started {startLabel}
                    </div>
                    {matureLabel && (
                      <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 1 }}>
                        Matures {matureLabel} · maturity value <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)" }}>{lakh(maturityVal)}</span>
                      </div>
                    )}
                    {interest > 0 && (
                      <div style={{ color: C_GRN, fontSize: "var(--fs-subtext)", marginTop: 1, fontWeight: "var(--fw-bold)" }}>
                        +{lakh(interest)} interest accrued to date
                      </div>
                    )}
                  </div>
                  <div style={{ flexShrink: 0, textAlign: "right" }}>
                    <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{lakh(currentVal)}</div>
                    <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>est. today</div>
                  </div>
                </div>
              </div>
            );
          })}
          {fdItems.length > 1 && <KVRow label="Total FD Holdings" value={lakh(fdTotal)} col="var(--text-primary)" />}
        </div>
      ) : (
        <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginBottom: 8 }}>No FDs saved yet — add a Fixed Deposit from the Instruments tab.</div>
      ))}

      {/* ── RETIRALS ── */}
      {retiralsItems.length > 0 && <>
        <div style={{ borderTop: "1px solid var(--row-border)", margin: "12px 0" }} />
        {secToggle("retirals", "RETIRALS", "AUTO", C_AMB, retiralsTotal, C_AMB)}
        {secOpen.retirals && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
            {retiralsItems.map(item => {
              const currentVal  = sipCurrentValue(item, navMap, now);
              const isEPF       = item.id === "__epf_auto__";
              const accentCol   = "var(--accent-primary)";
              const badgeLabel  = isEPF ? "EPF" : "NPS";
              return (
                <div key={item.id} style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderLeft: `3px solid ${accentCol}`, borderRadius: "var(--radius-md)", padding: "10px 12px" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{item.name}</span>
                        <span style={{ background: accentCol + "22", color: accentCol, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 6px", borderRadius: "var(--radius-md)" }}>{badgeLabel}</span>
                      </div>
                      <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>
                        {cur(item.monthlySIP || 0)}/mo · {item.years ?? 30}yr horizon
                      </div>
                      {(item._vpfMonthly ?? 0) > 0 && (
                        <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 2 }}>
                          incl. VPF {cur(item._vpfMonthly)}/mo
                        </div>
                      )}
                    </div>
                    <div style={{ flexShrink: 0, textAlign: "right" }}>
                      <div style={{ color: accentCol, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{lakh(currentVal)}</div>
                      <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>est. today</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </>}

      {/* ── Stock Portfolio ── */}
      <div style={{ borderTop: "1px solid var(--row-border)", margin: "12px 0" }} />
      {secToggle("stocks", "Stock Portfolio", "MANUAL", "var(--color-orange-alt)", stocksTotal, "var(--color-orange-alt)")}
      {secOpen.stocks && <>
      <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginBottom: 10 }}>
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
              <div key={st.id} style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderLeft: "3px solid var(--accent-primary)", borderRadius: "var(--radius-md)", padding: "10px 12px" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{st.name}</span>
                      <span style={{ background: "rgba(var(--accent-primary-rgb),0.12)", color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 6px", borderRadius: "var(--radius-md)" }}>{st.symbol}</span>
                      {st.exchange && <span style={{ background: "rgba(var(--accent-primary-rgb),0.12)", color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 6px", borderRadius: "var(--radius-md)" }}>{st.exchange}</span>}
                    </div>
                    <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>
                      {(st.units || 0).toLocaleString("en-IN")} shares
                      {st.purchaseDate && (() => { const [y,m] = st.purchaseDate.split("-"); return ` · bought ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+m-1]} ${y}`; })()}
                      {d ? (d.currency === "INR"
                        ? ` · ₹${d.price.toFixed(2)}/sh · ${d.date}`
                        : ` · ${d.currency} ${d.price.toFixed(2)} (₹${d.priceINR.toFixed(2)}/sh) · 1 ${d.currency} = ₹${d.fxRate.toFixed(2)} · ${d.date}`)
                      : " · fetching price…"}
                    </div>
                    {pnl != null && (
                      <div style={{ fontSize: "var(--fs-subtext)", marginTop: 2, color: pnl >= 0 ? C_GRN : C_RED, fontWeight: "var(--fw-bold)" }}>
                        {pnl >= 0 ? "+" : ""}{lakh(pnl)} ({pnlPct != null ? `${pnl >= 0 ? "+" : ""}${pnlPct.toFixed(1)}%` : ""}) · avg cost ₹{st.avgCostINR}/sh
                      </div>
                    )}
                    {(() => {
                      // Show gain type + holding period; tax is shown in aggregate below
                      if (!d || !st.avgCostINR || !st.purchaseDate || pnl == null || pnl <= 0) return null;
                      const [py, pm] = st.purchaseDate.split("-").map(Number);
                      const heldMonths = (now.getFullYear() * 12 + now.getMonth() + 1) - (py * 12 + pm);
                      const isLTCG = heldMonths >= 12;
                      return (
                        <div style={{ fontSize: "var(--fs-subtext)", marginTop: 2, color: "var(--text-muted)" }}>
                          <span style={{ color: isLTCG ? C_GRN : "var(--color-orange)", fontWeight: "var(--fw-bold)" }}>{isLTCG ? "LTCG" : "STCG"}</span>
                          <span style={{ marginLeft: 4 }}>{heldMonths}m held · gain {lakh(pnl)} @ {isLTCG ? "12.5%" : "20%"}</span>
                        </div>
                      );
                    })()}
                  </div>
                  <div style={{ flexShrink: 0, textAlign: "right" }}>
                    <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{currentVal != null ? lakh(currentVal) : "—"}</div>
                    {d && <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>live</div>}
                  </div>
                  <RemovePill onClick={() => onRemoveStock ? onRemoveStock(st.id) : upd(p => ({ ...p, stocks: (p.stocks || []).filter(s => s.id !== st.id) }))} />
                </div>
                {d && (() => {
                  const hist = (priceHistory.stocks || {})[st.symbol] || [];
                  if (!hist.length) return null;
                  return (
                    <div style={{ marginTop: 7, borderTop: "1px solid var(--row-border)", paddingTop: 6, display: "flex", flexDirection: "column", gap: 2 }}>
                      {hist.map((entry, i) => {
                        const prev = hist[i - 1];
                        const priceDelta = entry.delta ?? (prev ? entry.priceINR - prev.priceINR : null);
                        const valDelta   = priceDelta != null ? (st.units || 0) * priceDelta : null;
                        const isLatest   = i === hist.length - 1 && hist.length > 1;
                        return (
                          <div key={entry.date} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "var(--fs-subtext)" }}>
                            <span style={{ minWidth: 78, color: "var(--text-faint)", fontWeight: "var(--fw-bold)" }}>
                              {fmtHistDate(entry.date)}{isLatest && <span style={{ color: "var(--accent-primary)", fontWeight: "var(--fw-bold)" }}> · now</span>}
                            </span>
                            <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-bold)" }}>₹{entry.priceINR.toFixed(2)}/sh</span>
                            {priceDelta != null && (
                              <span style={{ color: priceDelta >= 0 ? C_GRN : C_RED, fontWeight: "var(--fw-bold)" }}>
                                {priceDelta >= 0 ? "+" : "−"}₹{Math.abs(priceDelta).toFixed(2)}
                                {valDelta != null && <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-bold)" }}> ({valDelta >= 0 ? "+" : "−"}{lakh(Math.abs(valDelta))} total)</span>}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
                {/* Growth rate for goal projections */}
                {(() => {
                  const DEFAULT_STOCK_GROWTH = 12;
                  const effectiveGr = st.growthRate ?? DEFAULT_STOCK_GROWTH;
                  const isCustom    = st.growthRate != null;
                  return (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5 }}>
                      <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Growth rate for goal projections:</span>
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
                          style={{ width: 56, background: "var(--input-bg)", border: `1px solid ${isCustom ? "rgba(var(--accent-primary-rgb),0.5)" : "var(--input-border)"}`, borderRadius: "var(--radius-sm)", color: isCustom ? "var(--accent-primary)" : "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "2px 6px", outline: "none", textAlign: "right" }}
                        />
                        <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>%</span>
                      </div>
                      {isCustom ? (
                        <button
                          onClick={() => {
                            setStockGrowthRawMap(p => { const n = { ...p }; delete n[st.id]; return n; });
                            upd(p => ({ ...p, stocks: (p.stocks || []).map(s => s.id === st.id ? { ...s, growthRate: undefined } : s) }));
                          }}
                          title={`Reset to default (${DEFAULT_STOCK_GROWTH}%)`}
                          style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: "var(--fs-text)", cursor: "pointer", padding: "1px 4px", borderRadius: "var(--radius-sm)", textDecoration: "underline" }}>
                          reset to {DEFAULT_STOCK_GROWTH}%
                        </button>
                      ) : (
                        <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontStyle: "italic" }}>default</span>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })}
          {(h.stocks || []).length > 1 && <KVRow label="Total Stock Value" value={lakh(stocksTotal)} col="var(--text-primary)" />}
          {(() => {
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
              <div style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--card-border)", borderRadius: "var(--radius-md)", padding: "8px 12px", marginTop: 4, fontSize: "var(--fs-subtext)" }}>
                <div style={{ color: "var(--text-secondary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>If All Sold Today — Aggregate Tax</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 14px", marginBottom: 4 }}>
                  {totalLTCG > 0 && <span style={{ color: "var(--text-muted)" }}>LTCG gains: <b style={{ color: C_GRN }}>{lakh(totalLTCG)}</b></span>}
                  {totalSTCG > 0 && <span style={{ color: "var(--text-muted)" }}>STCG gains: <b style={{ color: "var(--color-orange)" }}>{lakh(totalSTCG)}</b></span>}
                </div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ color: "var(--text-muted)" }}>Est. tax:</span>
                  <span style={{ color: aggTax > 0 ? "var(--color-orange)" : C_GRN, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{aggTax > 0 ? lakh(aggTax) : "₹0"}</span>
                  <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>
                    {totalLTCG > 0 && totalLTCG <= 125000 ? "LTCG within ₹1.25L annual exemption" : totalLTCG > 125000 ? `LTCG after ₹1.25L exemption: ${lakh(netLTCG)} @ 12.5%` : ""}
                    {totalSTCG > 0 && totalLTCG > 0 ? " · " : ""}
                    {totalSTCG > 0 ? `STCG ${lakh(totalSTCG)} @ 20%` : ""}
                  </span>
                </div>
                <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 4, opacity: 0.7 }}>₹1.25L LTCG exemption is annual aggregate across all equity gains — not per stock</div>
              </div>
            );
          })()}
        </div>
      )}
      {/* Add stock: search → pick → enter units + optional avg cost */}
      {(holdings.stocks || []).length >= limH("stock") ? (
        <>
          <AddItemButton disabled style={{ marginBottom: 4 }}
            title={limMsgH((holdings.stocks||[]).length, "stock")}>
            Stock / ETF ({(holdings.stocks||[]).length}/{fmtLimH("stock")} full)
          </AddItemButton>
          <UpgradePrompt feature="stocks" freeLimit={freeLimH("stock")} proLimit={proLimH("stock")} />
        </>
      ) : (
        <>
        {!pendingStock && !stockSearch && (
          <AddItemButton onClick={() => setStockSearch({ query: "", results: [], loading: false })} style={{ marginBottom: 4 }}>
            + Add Stock / ETF
          </AddItemButton>
        )}
      {stockSearch && !pendingStock && (
        <div style={{ marginBottom: 10 }}>
          <input autoFocus type="text" placeholder="Search by name or symbol (e.g. INFY, Apple…)"
            value={stockSearch.query}
            onChange={e => { setStockSearch(p => ({ ...p, query: e.target.value })); runStockSearch(e.target.value); }}
            style={{ ...inputSt, width: "100%", boxSizing: "border-box", marginBottom: 4 }} />
          {stockSearch.loading && <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", padding: "4px 0" }}>Searching…</div>}
          {!stockSearch.loading && stockSearch.results.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 3, maxHeight: 180, overflowY: "auto" }}>
              {stockSearch.results.map((r, i) => (
                <button key={i} onClick={() => { setPendingStock(r); }}
                  style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", cursor: "pointer", fontSize: "var(--fs-text)", padding: "6px 10px", textAlign: "left" }}>
                  <strong>{r.symbol}</strong> · {r.name} {r.exchange ? `(${r.exchange})` : ""}
                </button>
              ))}
            </div>
          )}
          {!stockSearch.loading && stockSearch.query.trim() && stockSearch.results.length === 0 && (
            <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>No results found.</div>
          )}
          <button onClick={() => setStockSearch(null)}
            style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "var(--fs-text)", marginTop: 4, padding: 0 }}>Cancel</button>
        </div>
      )}
      {pendingStock && (
        <div style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--card-border)", borderRadius: "var(--radius-md)", marginBottom: 10, padding: "10px 12px" }}>
          <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", marginBottom: 8 }}>
            {pendingStock.name} <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>({pendingStock.symbol}{pendingStock.exchange ? ` · ${pendingStock.exchange}` : ""})</span>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 100px" }}>
              <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 4 }}>Shares held *</div>
              <input type="number" min="1" placeholder="e.g. 50" value={stockUnits} onChange={e => setStockUnits(e.target.value)}
                style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
            </div>
            <div style={{ flex: "1 1 120px" }}>
              <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 4 }}>Avg cost/share ₹ (optional)</div>
              <input type="number" min="0" placeholder="for P&L" value={stockAvgCost} onChange={e => setStockAvgCost(e.target.value)}
                style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
            </div>
            <div style={{ flex: "1 1 130px" }}>
              <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 4 }}>Purchase month (optional)</div>
              <input type="month" value={stockPurchaseDate} max={new Date().toISOString().slice(0, 7)}
                onChange={e => setStockPurchaseDate(e.target.value)}
                style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <PrimaryButton onClick={addStock} style={{ flex: 1 }}>Add to Portfolio</PrimaryButton>
            <SecondaryButton onClick={() => { setPendingStock(null); setStockUnits(""); setStockAvgCost(""); setStockPurchaseDate(""); setStockSearch(null); }}>
              Cancel
            </SecondaryButton>
          </div>
        </div>
      )}
        </>
      )}
      </>}

      {/* ── Gold Holdings ── */}
      <div style={{ borderTop: "1px solid var(--row-border)", margin: "12px 0" }} />
      {secToggle("golds", "Gold Holdings", "LIVE", "var(--color-orange)", goldsTotal, "var(--color-orange)")}
      {secOpen.golds && <>
        <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginBottom: 10 }}>
          Physical gold tracked by live spot price (refreshed once per day). Includes 15% import duty. Enter weight and purity for each holding.
        </div>
        {(h.golds || []).length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
            {(h.golds || []).map(g => {
              const ppg = goldData?.pricePerOz
                ? (goldData.pricePerOz / GOLD_TROY_TO_GRAM) * (g.karat / 24) * goldImportDuty
                : null;
              const currentVal = ppg != null ? (g.grams || 0) * ppg : null;
              const goldHist   = priceHistory.gold || [];
              const gPurityFactor = (g.karat / 24) * goldImportDuty;
              const gDelta = goldHist.length >= 2
                ? (g.grams || 0) * gPurityFactor * (goldHist[1].priceGram24k - goldHist[0].priceGram24k)
                : null;
              return (
                <div key={g.id} style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderLeft: "3px solid var(--color-orange)", borderRadius: "var(--radius-md)", padding: "10px 12px" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{g.label}</span>
                        <span style={{ background: "rgba(var(--color-orange-rgb,200,140,0),0.15)", color: "var(--color-orange)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 6px", borderRadius: "var(--radius-md)" }}>{g.karat}kt</span>
                      </div>
                      <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>
                        {g.grams}g · {g.karat}kt ({Math.round(g.karat / 24 * 100)}% pure)
                        {ppg != null
                          ? ` · ₹${Math.round(ppg).toLocaleString("en-IN")}/g (incl. 15% duty)`
                          : " · fetching price…"}
                      </div>
                      {goldData && (
                        <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 2 }}>
                          Spot: ₹{Math.round(goldData.priceGram24k).toLocaleString("en-IN")}/g (24kt) · {goldData.date}
                        </div>
                      )}
                    </div>
                    <div style={{ flexShrink: 0, textAlign: "right" }}>
                      <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{currentVal != null ? lakh(currentVal) : "—"}</div>
                      {gDelta != null && (
                        <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: gDelta >= 0 ? C_GRN : C_RED, marginTop: 2 }}>
                          {gDelta >= 0 ? "+" : "−"}{lakh(Math.abs(gDelta))} today
                        </div>
                      )}
                      {goldData && <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>live · daily refresh</div>}
                    </div>
                    <RemovePill onClick={() => upd(p => ({ ...p, golds: (p.golds || []).filter(x => x.id !== g.id) }))} />
                  </div>
                  {goldHist.length > 0 && (
                    <div style={{ marginTop: 7, borderTop: "1px solid var(--row-border)", paddingTop: 6, display: "flex", flexDirection: "column", gap: 2 }}>
                      {goldHist.map((entry, i) => {
                        const prev = goldHist[i - 1];
                        const priceDelta = entry.delta ?? (prev ? entry.priceGram24k - prev.priceGram24k : null);
                        const valDelta = priceDelta != null ? (g.grams || 0) * gPurityFactor * priceDelta : null;
                        const isLatest = i === goldHist.length - 1 && goldHist.length > 1;
                        return (
                          <div key={entry.date} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "var(--fs-subtext)" }}>
                            <span style={{ minWidth: 78, color: "var(--text-faint)", fontWeight: "var(--fw-bold)" }}>
                              {fmtHistDate(entry.date)}{isLatest && <span style={{ color: "var(--color-orange)", fontWeight: "var(--fw-bold)" }}> · now</span>}
                            </span>
                            <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-bold)" }}>₹{Math.round(entry.priceGram24k).toLocaleString("en-IN")}/g (24kt)</span>
                            {priceDelta != null && (
                              <span style={{ color: priceDelta >= 0 ? C_GRN : C_RED, fontWeight: "var(--fw-bold)" }}>
                                {priceDelta >= 0 ? "+" : "−"}₹{Math.abs(Math.round(priceDelta)).toLocaleString("en-IN")}/g
                                {valDelta != null && <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-bold)" }}> ({valDelta >= 0 ? "+" : "−"}{lakh(Math.abs(valDelta))} total)</span>}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            {(h.golds || []).length > 1 && <KVRow label="Total Gold Value" value={lakh(goldsTotal)} col="var(--text-primary)" />}
          </div>
        )}
        {!showGoldForm ? (
          <AddItemButton onClick={() => setShowGoldForm(true)} style={{ marginBottom: 4 }}>+ Add Gold Holding</AddItemButton>
        ) : (
          <div style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--card-border)", borderRadius: "var(--radius-md)", marginBottom: 10, padding: "10px 12px" }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
              <div style={{ flex: "2 1 140px" }}>
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 4 }}>Label (optional)</div>
                <input type="text" placeholder="e.g. Wedding jewellery, Coin" value={goldLabel}
                  onChange={e => setGoldLabel(e.target.value)}
                  style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
              </div>
              <div style={{ flex: "1 1 90px" }}>
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 4 }}>Weight (grams)</div>
                <input type="number" min="0" step="any" placeholder="e.g. 10" value={goldGrams}
                  onChange={e => setGoldGrams(e.target.value)}
                  style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
              </div>
              <div style={{ flex: "1 1 100px" }}>
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 4 }}>Purity</div>
                <select value={goldKarat} onChange={e => setGoldKarat(Number(e.target.value))} style={{ ...inputSt, width: "100%", boxSizing: "border-box", cursor: "pointer" }}>
                  <option value={24} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>24kt — Pure (99.9%)</option>
                  <option value={22} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>22kt — Standard jewellery</option>
                  <option value={18} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>18kt — 75% pure</option>
                  <option value={14} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>14kt — 58.3% pure</option>
                </select>
              </div>
            </div>
            {goldData && goldGrams && parseFloat(goldGrams) > 0 && (
              <div style={{ marginTop: 8, padding: "6px 10px", background: "rgba(var(--accent-primary-rgb),0.06)", borderRadius: "var(--radius-sm)", fontSize: "var(--fs-subtext)", color: "var(--text-secondary)" }}>
                Estimated value: <strong style={{ color: "var(--text-primary)" }}>
                  {lakh(parseFloat(goldGrams) * (goldData.pricePerOz / GOLD_TROY_TO_GRAM) * (goldKarat / 24) * goldImportDuty)}
                </strong>
                {" "}(spot ₹{Math.round(goldData.priceGram24k).toLocaleString("en-IN")}/g 24kt · {goldKarat}kt purity · +15% import duty)
              </div>
            )}
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <PrimaryButton onClick={addGold} style={{ flex: 1 }}>Add Gold Holding</PrimaryButton>
              <SecondaryButton onClick={() => { setShowGoldForm(false); setGoldLabel(""); setGoldGrams(""); setGoldKarat(22); }}>Cancel</SecondaryButton>
            </div>
          </div>
        )}
      </>}

      {/* ── Crypto Holdings ── */}
      <div style={{ borderTop: "1px solid var(--row-border)", margin: "12px 0" }} />
      {secToggle("cryptos", "Crypto Holdings", "LIVE", "var(--color-orange-alt)", cryptosTotal, "var(--color-orange-alt)")}
      {secOpen.cryptos && <>
        <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginBottom: 10 }}>
          Crypto assets with live INR prices (refreshed once per day via api-ninjas).
        </div>
        {(h.cryptos || []).length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
            {(h.cryptos || []).map(c => {
              const d = cryptoPriceMap[c.symbol];
              const currentVal = d ? (c.units || 0) * d.priceINR : null;
              const cHist  = (priceHistory.crypto || {})[c.symbol] || [];
              const cDelta = cHist.length >= 2
                ? (c.units || 0) * (cHist[1].priceINR - cHist[0].priceINR)
                : null;
              return (
                <div key={c.id} style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderLeft: "3px solid var(--accent-primary)", borderRadius: "var(--radius-md)", padding: "10px 12px" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{c.name}</span>
                        <span style={{ background: "rgba(var(--accent-primary-rgb),0.12)", color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 6px", borderRadius: "var(--radius-md)" }}>{c.symbol}</span>
                      </div>
                      <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>
                        {(c.units || 0).toLocaleString("en-IN", { maximumFractionDigits: 8 })} {c.symbol}
                        {d
                          ? ` · ₹${d.priceINR.toLocaleString("en-IN", { maximumFractionDigits: 2 })} · USD ${d.priceUSD.toFixed(2)} · ${d.date}`
                          : " · fetching price…"}
                      </div>
                    </div>
                    <div style={{ flexShrink: 0, textAlign: "right" }}>
                      <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{currentVal != null ? lakh(currentVal) : "—"}</div>
                      {cDelta != null && (
                        <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: cDelta >= 0 ? C_GRN : C_RED, marginTop: 2 }}>
                          {cDelta >= 0 ? "+" : "−"}{lakh(Math.abs(cDelta))} today
                        </div>
                      )}
                      {d && <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>live · daily refresh</div>}
                    </div>
                    <RemovePill onClick={() => upd(p => ({ ...p, cryptos: (p.cryptos || []).filter(x => x.id !== c.id) }))} />
                  </div>
                  {cHist.length > 0 && (
                    <div style={{ marginTop: 7, borderTop: "1px solid var(--row-border)", paddingTop: 6, display: "flex", flexDirection: "column", gap: 2 }}>
                      {cHist.map((entry, i) => {
                        const prev = cHist[i - 1];
                        const priceDelta = entry.delta ?? (prev ? entry.priceINR - prev.priceINR : null);
                        const valDelta = priceDelta != null ? (c.units || 0) * priceDelta : null;
                        const isLatest = i === cHist.length - 1 && cHist.length > 1;
                        return (
                          <div key={entry.date} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "var(--fs-subtext)" }}>
                            <span style={{ minWidth: 78, color: "var(--text-faint)", fontWeight: "var(--fw-bold)" }}>
                              {fmtHistDate(entry.date)}{isLatest && <span style={{ color: "var(--accent-primary)", fontWeight: "var(--fw-bold)" }}> · now</span>}
                            </span>
                            <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-bold)" }}>₹{entry.priceINR.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>
                            {priceDelta != null && (
                              <span style={{ color: priceDelta >= 0 ? C_GRN : C_RED, fontWeight: "var(--fw-bold)" }}>
                                {priceDelta >= 0 ? "+" : "−"}₹{Math.abs(priceDelta).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                                {valDelta != null && <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-bold)" }}> ({valDelta >= 0 ? "+" : "−"}{lakh(Math.abs(valDelta))} total)</span>}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            {(h.cryptos || []).length > 1 && <KVRow label="Total Crypto Value" value={lakh(cryptosTotal)} col="var(--text-primary)" />}
          </div>
        )}
        {(h.cryptos || []).length >= limH("crypto") ? (
          <>
            <AddItemButton disabled style={{ marginBottom: 4 }}
              title={limMsgH((h.cryptos||[]).length, "crypto")}>
              Crypto ({(h.cryptos||[]).length}/{fmtLimH("crypto")} full)
            </AddItemButton>
            <UpgradePrompt feature="crypto" freeLimit={freeLimH("crypto")} proLimit={proLimH("crypto")} />
          </>
        ) : !showCryptoForm ? (
          <AddItemButton onClick={() => setShowCryptoForm(true)} style={{ marginBottom: 4 }}>+ Add Crypto</AddItemButton>
        ) : (
          <div style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--card-border)", borderRadius: "var(--radius-md)", marginBottom: 10, padding: "10px 12px" }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
              <div style={{ flex: "1 1 140px" }}>
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 4 }}>Cryptocurrency</div>
                <select value={cryptoSymbol} onChange={e => setCryptoSymbol(e.target.value)} style={{ ...inputSt, width: "100%", boxSizing: "border-box", cursor: "pointer" }}>
                  {COMMON_CRYPTOS.map(c => <option key={c.symbol} value={c.symbol} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{c.symbol} — {c.name}</option>)}
                  <option value="custom" style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>Other (enter symbol)</option>
                </select>
              </div>
              {cryptoSymbol === "custom" && (
                <div style={{ flex: "1 1 100px" }}>
                  <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 4 }}>Symbol</div>
                  <input type="text" placeholder="e.g. SHIB" value={cryptoCustomSymbol}
                    onChange={e => setCryptoCustomSymbol(e.target.value.toUpperCase())}
                    style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
                </div>
              )}
              <div style={{ flex: "1 1 100px" }}>
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 4 }}>Units held</div>
                <input type="number" min="0" step="any" placeholder="e.g. 0.5" value={cryptoUnits}
                  onChange={e => setCryptoUnits(e.target.value)}
                  style={{ ...inputSt, width: "100%", boxSizing: "border-box" }} />
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <PrimaryButton onClick={addCrypto} style={{ flex: 1 }}>Add to Portfolio</PrimaryButton>
              <SecondaryButton onClick={() => { setShowCryptoForm(false); setCryptoSymbol("BTC"); setCryptoUnits(""); setCryptoCustomSymbol(""); }}>Cancel</SecondaryButton>
            </div>
          </div>
        )}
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
              <div key={it.id} style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)", padding: "10px 12px", borderLeft: `3px solid ${cat.col}` }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ flex: 1, color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={it.label}>{it.label}</span>
                  <span style={{ color: cat.col, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", flexShrink: 0 }}>{cat.label}</span>
                  <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", flexShrink: 0 }}>{lakh(it.amount)}</span>
                  {it.id !== "__liquid_cash__" && <RemovePill onClick={() => upd(p => ({ ...p, items: (p.items || []).filter(i => i.id !== it.id) }))} />}
                </div>
                {/* Growth rate row */}
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5 }}>
                  <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Growth rate used for goal projections:</span>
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
                      style={{ width: 56, background: "var(--input-bg)", border: `1px solid ${isCustom ? cat.col + "88" : "var(--input-border)"}`, borderRadius: "var(--radius-sm)", color: isCustom ? cat.col : "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "2px 6px", outline: "none", textAlign: "right" }}
                    />
                    <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>%</span>
                  </div>
                  {isCustom ? (
                    <button
                      onClick={() => {
                        setGrowthRawMap(p => { const n = { ...p }; delete n[it.id]; return n; });
                        upd(p => ({ ...p, items: (p.items || []).map(i => i.id === it.id ? { ...i, growthRate: undefined } : i) }));
                      }}
                      title={`Reset to category default (${defaultGr}%)`}
                      style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: "var(--fs-text)", cursor: "pointer", padding: "1px 4px", borderRadius: "var(--radius-sm)", textDecoration: "underline" }}>
                      reset to {defaultGr}%
                    </button>
                  ) : (
                    <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontStyle: "italic" }}>category default</span>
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
          {HOLDING_CATEGORIES.filter(c => !c.hidden).map(c => <option key={c.value} value={c.value} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{c.label}</option>)}
        </select>
        <input value={rawAmt} onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setRawAmt(s ? fmtINR(s) : ""); }} onKeyDown={e => e.key === "Enter" && addHolding()} placeholder="₹ Amount" inputMode="numeric" style={{ ...inputSt, flex: "1 1 90px" }} />
        <PrimaryButton onClick={addHolding}>+ Add</PrimaryButton>
      </div>
      </>}

      {/* ── Outstanding Loans ── */}
      {loanItems.length > 0 && (
        <>
          <div style={{ borderTop: "1px solid var(--row-border)", margin: "12px 0" }} />
          {secToggle("loans", "Outstanding Loan Balances", "AUTO · EST.", C_BLUE, totalLiabilities, C_RED)}
          {secOpen.loans && (
            <>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginBottom: 8 }}>Estimated remaining principal as of last rollover.</div>
              {loanBalances.map((lb, idx) => (
                <KVRow key={idx} label={lb.name} value={lb.remaining > 0 ? `−${lakh(lb.remaining)}` : "Paid off"} col={lb.remaining > 0 ? C_RED : C_GRN} />
              ))}
            </>
          )}
        </>
      )}

      {/* ── Net Worth Summary ── */}
      {(() => {
        // Net worth delta: sum change across all live-priced assets (prev → current)
        const _navDelta = nonFdSipItems
          .filter(item => item.schemeCode)
          .reduce((sum, item) => {
            const hist = (priceHistory.nav || {})[item.schemeCode] || [];
            if (hist.length < 2) return sum;
            return sum + (item.units || 0) * (hist[hist.length - 1].nav - hist[hist.length - 2].nav);
          }, 0);
        const _stockDelta = (h.stocks || []).reduce((sum, st) => {
          const hist = (priceHistory.stocks || {})[st.symbol] || [];
          if (hist.length < 2) return sum;
          return sum + (st.units || 0) * (hist[hist.length - 1].priceINR - hist[hist.length - 2].priceINR);
        }, 0);
        const _cryptoDelta = (h.cryptos || []).reduce((sum, c) => {
          const hist = (priceHistory.crypto || {})[c.symbol] || [];
          if (hist.length < 2) return sum;
          return sum + (c.units || 0) * (hist[hist.length - 1].priceINR - hist[hist.length - 2].priceINR);
        }, 0);
        const goldHist = priceHistory.gold || [];
        const _goldDelta = goldHist.length < 2 ? 0 : (h.golds || []).reduce((sum, g) => {
          const purityFactor = (g.karat / 24) * goldImportDuty;
          return sum + (g.grams || 0) * purityFactor * (goldHist[goldHist.length - 1].priceGram24k - goldHist[goldHist.length - 2].priceGram24k);
        }, 0);
        const nwDelta = _navDelta + _stockDelta + _cryptoDelta + _goldDelta;
        const hasNwDelta = nwDelta !== 0;
        // Derive the date range covered by the delta (most recent two entries)
        const _anyNavHist   = Object.values(priceHistory.nav || {}).find(h => h.length >= 2);
        const _anyStockHist = Object.values(priceHistory.stocks || {}).find(h => h.length >= 2);
        const _anyCryptoHist = Object.values(priceHistory.crypto || {}).find(h => h.length >= 2);
        const _anyGoldHist  = goldHist.length >= 2 ? goldHist : null;
        const _refHist = _anyNavHist || _anyStockHist || _anyCryptoHist || _anyGoldHist;
        const nwFromDate = _refHist ? _refHist[_refHist.length - 2].date : null;
        const nwToDate   = _refHist ? _refHist[_refHist.length - 1].date : null;
        const prevNetWorth = netWorth - nwDelta;
        return (
      <div style={{ borderTop: "1.5px solid var(--row-border)", marginTop: 16, paddingTop: 14 }}>
        <KVRow first large label="Total Assets"      value={lakh(totalAssets)}       col={C_GRN} />
        {totalLiabilities > 0 && <KVRow large label="Total Liabilities" value={`−${lakh(totalLiabilities)}`} col={C_RED} />}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6, background: netWorth >= 0 ? "rgba(var(--accent-primary-rgb),0.06)" : "rgba(var(--accent-danger-rgb),0.06)", border: `1.5px solid ${netWorth >= 0 ? "rgba(var(--accent-primary-rgb),0.25)" : "rgba(var(--accent-danger-rgb),0.25)"}`, borderRadius: "var(--radius-md)", padding: "12px 14px", marginTop: 8 }}>
          <div>
            <span style={{ color: "var(--text-secondary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>Estimated Net Worth</span>
            {hasNwDelta && (
              <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: nwDelta >= 0 ? C_GRN : C_RED, marginTop: 2 }}>
                {nwDelta >= 0 ? "+" : "−"}{lakh(Math.abs(nwDelta))} since {nwFromDate ? fmtHistDate(nwFromDate) : "last update"}
              </div>
            )}
          </div>
          <span style={{ color: netWorth >= 0 ? SNAP_ACC : C_RED, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)" }}>
            {netWorth < 0 ? "−" : ""}{lakh(Math.abs(netWorth))}
          </span>
        </div>
        {hasNwDelta && nwFromDate && (
          <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 2, padding: "6px 2px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "var(--fs-subtext)" }}>
              <span style={{ minWidth: 78, color: "var(--text-faint)", fontWeight: "var(--fw-bold)" }}>{fmtHistDate(nwFromDate)}</span>
              <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-bold)" }}>net worth (est.)</span>
              <span style={{ color: "var(--text-secondary)", fontWeight: "var(--fw-bold)" }}>{lakh(prevNetWorth)}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "var(--fs-subtext)" }}>
              <span style={{ minWidth: 78, color: "var(--text-faint)", fontWeight: "var(--fw-bold)" }}>
                {fmtHistDate(nwToDate)}<span style={{ color: "var(--accent-primary)", fontWeight: "var(--fw-bold)" }}> · now</span>
              </span>
              <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-bold)" }}>net worth (est.)</span>
              <span style={{ color: "var(--text-secondary)", fontWeight: "var(--fw-bold)" }}>{lakh(netWorth)}</span>
              <span style={{ color: nwDelta >= 0 ? C_GRN : C_RED, fontWeight: "var(--fw-bold)" }}>
                {nwDelta >= 0 ? "+" : "−"}{lakh(Math.abs(nwDelta))}
              </span>
            </div>
          </div>
        )}
        {(() => {
          const { label, msg } = getNetworthPercentile(netWorth);
          return (
            <div style={{ marginTop: 10, padding: "9px 12px", background: "var(--chip-bg)", borderRadius: "var(--radius-md)", display: "flex", flexDirection: "column", gap: 3 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <TrendingUp size={11} color="var(--accent-secondary)" />
                {label && (
                  <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: "var(--accent-secondary)" }}>
                    {label} in India
                  </span>
                )}
              </div>
              <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-secondary)", lineHeight: 1.5 }}>{msg}</span>
              <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", opacity: 0.8 }}>
                Based on approximate Indian wealth distribution estimates
              </span>
            </div>
          );
        })()}
        <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 6, lineHeight: 1.5 }}>
          Loan balances estimated from loan start date. FD/RD values auto-calculated to today. Linked mutual funds use live NAV × units. Stocks use live price × shares. Unlinked SIPs show starting corpus. Future SIP projections are not included.
        </div>
      </div>
        );
      })()}
    </Card>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// MONTHLY BUDGET TRACKER — helper functions
// ══════════════════════════════════════════════════════════════════════════════

// ── Time-awareness helpers ────────────────────────────────────────────────────
// startDate format: "m0-yyyy" where m0 is 0-based month (e.g. "0-2026" = Jan 2026)
// monthId format:  "YYYY-MM" where MM is 1-based (e.g. "2026-01" = Jan 2026)
function instrumentStartEpoch(startDate) {
  const [m0, y] = (startDate || "0-2026").split("-").map(Number);
  return y * 12 + (m0 + 1); // 1-based absolute month epoch
}
function isActiveInMonth(item, monthId) {
  const [viewY, viewM] = monthId.split("-").map(Number);
  const viewEpoch  = viewY * 12 + viewM;
  const startEpoch = instrumentStartEpoch(item.startDate);
  const totalMonths = (item.years || item.durationYears || 0) * 12
                    + (item.extraMonths || item.durationMonths || 0);
  if (totalMonths <= 0) return viewEpoch >= startEpoch; // no end date defined
  return viewEpoch >= startEpoch && viewEpoch < startEpoch + totalMonths;
}

// ── Policy instrument helpers ─────────────────────────────────────────────────
// All policy calculations are delegated to the Returns Calculator API.
// policyToApiState() below converts stored policy data to the API request shape.

function policyToApiState(pol) {
  return {
    invAmount: pol.invAmount || 0,
    invStartM: (pol.invStartM || 1) - 1,   // policy stores 1-indexed; API expects 0-indexed
    invStartY: pol.invStartY,
    invCount: pol.invCount || 1, frequency: pol.frequency || "Yearly",
    withAmount: pol.withAmount || 0,
    withStartM: (pol.withStartM || pol.invStartM || 1) - 1,
    withStartY: pol.withStartY || pol.invStartY, withCount: pol.withCount || 0,
    withFrequency: pol.withFrequency || pol.frequency || "Yearly",
    maturityAmount: pol.maturityAmount || 0,
  };
}

function toMonthId(year, month) {
  return `${year}-${String(month).padStart(2, "0")}`;
}
function currentMonthId() {
  const n = new Date(); return toMonthId(n.getFullYear(), n.getMonth() + 1);
}
function prevMonthId(id) {
  const [y, m] = id.split("-").map(Number);
  return m === 1 ? toMonthId(y - 1, 12) : toMonthId(y, m - 1);
}
function nextMonthId(id) {
  const [y, m] = id.split("-").map(Number);
  return m === 12 ? toMonthId(y + 1, 1) : toMonthId(y, m + 1);
}
function monthLabel(id) {
  const [y, m] = id.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}
function monthDiff(id) {
  const n = new Date(); const curId = toMonthId(n.getFullYear(), n.getMonth() + 1);
  const [cy, cm] = curId.split("-").map(Number); const [iy, im] = id.split("-").map(Number);
  return (iy - cy) * 12 + (im - cm);
}

// ── Month rollover helpers ─────────────────────────────────────────────────────
function performRollover({ sipItems, monthlyRecords, navMap, missedMonths, effectiveNow, holdings, policyItems = [], policyResults = {}, constants = {} }) {
  let obAdjustment = 0;
  const missedWithdrawals = {}; // { [monthId]: [{ name, amount }] }
  const missedMaturities  = []; // [{ name, amount, monthId }]
  const maturedSipIds     = new Set();
  const maturedPolIds     = new Set();

  const updatedSips = sipItems.map(item => {
    const itype = item.instrumentType;
    if ((item.mode === "fd" || item.mode === "rd") && itype !== "epf" && itype !== "nps") return item;

    let units = item.units || 0;
    let lumpsum = item.lumpsum || 0;
    let extraInvestments = [...(item.extraInvestments || [])];
    let extraWithdrawals = [...(item.extraWithdrawals || [])];
    const nav = item.schemeCode ? navMap[item.schemeCode]?.nav : null;
    // EPF credits interest once a year at end of financial year (March). NPS is market-linked — no fixed rate.
    const isEPF = item.id === "__epf_auto__";
    const epfAnnualRate = isEPF ? (item.returnRate || constants?.epfRate || 8.25) / 100 : 0;

    for (const m of missedMonths) {
      const [y, mo] = m.split("-").map(Number);

      if ((item.monthlySIP || 0) > 0 && isActiveInMonth(item, m)) {
        if (nav) {
          units += item.monthlySIP / nav;
        } else {
          lumpsum += item.monthlySIP;
        }
      }

      // EPF interest is credited once at end of financial year (March)
      if (isEPF && mo === 3) {
        lumpsum *= (1 + epfAnnualRate);
      }

      // Apply one-time extras whose date matches this missed month. Mark them
      // applied:true (do NOT delete) so:
      //   1. Unlink-after-rollover can still find the entry to reverse the lumpsum/units bump
      //   2. The expense linkage stays intact for the read-only-in-budget UX
      //   3. calcSIP sees applied:true via matchExtra and skips re-applying it
      const appliedInvIds = new Set();
      const toApply = extraInvestments.filter(e => e.type === "onetime" && !e.applied && e.year === y && e.month === mo);
      for (const e of toApply) {
        if (nav) units += e.units || (e.amount ? e.amount / nav : 0);
        else     lumpsum += e.amount || 0;
        // Non-expense-linked investments reduce cash: subtract from OB
        if (!e.expenseId) obAdjustment -= e.amount || 0;
        appliedInvIds.add(e.id);
      }
      extraInvestments = extraInvestments.map(e =>
        appliedInvIds.has(e.id) ? { ...e, applied: true } : e
      );

      const appliedWdrIds = new Set();
      const toWithdraw = extraWithdrawals.filter(e => e.type === "onetime" && e.year === y && e.month === mo && !e.applied);
      for (const e of toWithdraw) {
        let cashAmount = e.amount || 0;
        if (item.schemeCode) {
          if (e.units) {
            cashAmount = e.units * (nav || 0);
            units = Math.max(0, units - e.units);
          } else if (nav) {
            units = Math.max(0, units - cashAmount / nav);
          }
        } else {
          lumpsum = Math.max(0, lumpsum - cashAmount);
        }
        // Withdrawals add cash: increase OB
        obAdjustment += cashAmount;
        if (!missedWithdrawals[m]) missedWithdrawals[m] = [];
        missedWithdrawals[m].push({ name: item.name, amount: cashAmount });
        appliedWdrIds.add(e.id);
      }
      extraWithdrawals = extraWithdrawals.map(e =>
        appliedWdrIds.has(e.id) ? { ...e, applied: true } : e
      );
    }
    return { ...item, units, lumpsum, extraInvestments, extraWithdrawals };
  });

  // ── Maturity pass for FD / RD ──────────────────────────────────────────────
  // Detects maturities both within `missedMonths` AND in any past month <= effectiveNow
  // that hasn't been processed yet. The latter covers the edge case where an FD/RD
  // was added with a backdated startDate that puts the maturity before lastRolledOverMonth
  // (e.g., user adds an old FD they forgot about). Without this, the maturity would be
  // silently skipped because it's not in the current rollover scope.
  //
  // The maturity payout is recorded NET of tax — interest is taxed at the user's
  // marginal rate (item.taxSlab, default 30%) via bankMaturityAfterTax.
  const effectiveNowAsId = effectiveNow || (missedMonths.length > 0 ? missedMonths[missedMonths.length - 1] : null);
  for (const item of sipItems) {
    if (item.mode !== "fd" && item.mode !== "rd") continue;
    const totalMonths = (item.years || item.durationYears || 0) * 12 + (item.extraMonths || item.durationMonths || 0);
    if (!totalMonths) continue;
    const maturityEpoch = instrumentStartEpoch(item.startDate) + totalMonths;
    const matM = maturityEpoch % 12 || 12;
    const matY = (maturityEpoch - matM) / 12;
    const matMonthId = toMonthId(matY, matM);
    const inScope    = missedMonths.includes(matMonthId);
    const inPast     = effectiveNowAsId && matMonthId <= effectiveNowAsId;
    if (!inScope && !inPast) continue;
    const matDate = new Date(matY, matM - 1, 1); // JS month is 0-based
    const { net, gross, tax } = bankMaturityAfterTax(item, matDate);
    obAdjustment += net;
    missedMaturities.push({ name: item.name, amount: net, gross, tax, monthId: matMonthId });
    maturedSipIds.add(item.id);
  }

  // ── Maturity pass for Policies ─────────────────────────────────────────────
  // Same out-of-scope detection as FD/RD: also catches policy maturities that
  // fall in any past month <= effectiveNow (e.g., backdated policies).
  for (const pol of policyItems) {
    const result = policyResults[pol.id];
    if (!result?.calculatedMaturityDate) continue;
    const { month: matM0, year: matY } = result.calculatedMaturityDate;
    if (!matY) continue; // default sentinel { month:0, year:0 } means not yet computed
    const matMonthId = toMonthId(matY, matM0 + 1); // matM0 is 0-based
    const inScope = missedMonths.includes(matMonthId);
    const inPast  = effectiveNowAsId && matMonthId <= effectiveNowAsId;
    if (!inScope && !inPast) continue;
    const maturityVal = pol.maturityAmount || 0;
    if (!maturityVal) continue;
    obAdjustment += maturityVal;
    missedMaturities.push({ name: pol.name, amount: maturityVal, monthId: matMonthId });
    maturedPolIds.add(pol.id);
  }

  const finalSips     = updatedSips.filter(item => !maturedSipIds.has(item.id));
  const finalPolicies = policyItems.filter(pol => !maturedPolIds.has(pol.id));

  const cur = effectiveNow ?? currentMonthId();
  const keep = new Set();
  keep.add(cur);
  let w = cur;
  for (let i = 0; i < 11; i++) { w = prevMonthId(w); keep.add(w); }
  w = cur;
  for (let i = 0; i < 11; i++) { w = nextMonthId(w); keep.add(w); }
  const trimmedRecords = monthlyRecords.filter(r => keep.has(r.id));

  return { updatedSips: finalSips, trimmedRecords, updatedHoldings: holdings ? { ...holdings } : null, obAdjustment, missedWithdrawals, missedMaturities, updatedPolicies: finalPolicies };
}

// ── Month Rollover Modal ───────────────────────────────────────────────────────
export function MonthRolloverModal({ missedMonths, sipItems, loanItems, loanResults = [], navMap, navLoading = false, monthlyRecords, onConfirm, onDismiss, effectiveNow, holdings, policyItems = [], policyResults = {}, constants = {} }) {
  const n = missedMonths.length;
  const curLabel = monthLabel(effectiveNow ?? currentMonthId());

  // Determine which linked MF scheme codes are required for this rollover.
  // A code is "required" if at least one active SIP with that scheme has contributions in the missed months.
  const requiredNavCodes = useMemo(() => {
    const codes = new Set();
    for (const item of sipItems) {
      if (!item.schemeCode || item.mode === "fd" || item.mode === "rd") continue;
      if (missedMonths.some(m => isActiveInMonth(item, m))) codes.add(item.schemeCode);
    }
    return [...codes];
  }, [sipItems, missedMonths]);

  const pendingNavCodes = requiredNavCodes.filter(code => !navMap[code]);
  const navPending = navLoading || pendingNavCodes.length > 0;
  const canConfirm = !navPending;

  // EPF / NPS shown separately from regular SIPs
  const retiralContribs = sipItems.filter(item =>
    (item.id === "__epf_auto__" || item.id === "__nps_auto__") && (item.monthlySIP || 0) > 0
  ).flatMap(item => {
    const activeMonths = missedMonths.filter(m => isActiveInMonth(item, m));
    if (!activeMonths.length) return [];
    const totalAmt = item.monthlySIP * activeMonths.length;
    const label = item.id === "__epf_auto__" ? "EPF Corpus" : "NPS Corpus";
    return [{ name: label, totalAmt, months: activeMonths.length }];
  });

  const sipContribs = sipItems.filter(item =>
    item.mode !== "fd" && item.mode !== "rd" &&
    item.id !== "__epf_auto__" && item.id !== "__nps_auto__" &&
    (item.monthlySIP || 0) > 0
  ).flatMap(item => {
    const activeMonths = missedMonths.filter(m => isActiveInMonth(item, m));
    if (!activeMonths.length) return [];
    const nav = item.schemeCode ? navMap[item.schemeCode]?.nav : null;
    const totalAmt = item.monthlySIP * activeMonths.length;
    return [{ name: item.name, totalAmt, nav, units: nav ? totalAmt / nav : null }];
  });

  const rdContribs = sipItems.filter(item =>
    item.mode === "rd" && (item.monthlySIP || 0) > 0
  ).flatMap(item => {
    const activeMonths = missedMonths.filter(m => isActiveInMonth(item, m));
    if (!activeMonths.length) return [];
    return [{ name: item.name, totalAmt: item.monthlySIP * activeMonths.length, months: activeMonths.length }];
  });

  const loanEmiPreviews = loanItems.flatMap((item, i) => {
    const emi = loanResults[i]?.emi;
    if (!emi) return [];
    const activeMonths = missedMonths.filter(m => isActiveInMonth(item, m));
    if (!activeMonths.length) return [];
    return [{ name: item.name, emi, months: activeMonths.length, total: Math.round(emi * activeMonths.length) }];
  });

  const extraPreviews = [];
  for (const item of sipItems) {
    if (item.mode === "fd" || item.mode === "rd") continue;
    const nav = item.schemeCode ? navMap[item.schemeCode]?.nav : null;
    for (const m of missedMonths) {
      const [y, mo] = m.split("-").map(Number);
      for (const e of (item.extraInvestments || [])) {
        if (e.type === "onetime" && e.year === y && e.month === mo && !e.applied) {
          const units = nav ? (e.units ?? (e.amount / nav)) : null;
          extraPreviews.push({ name: item.name, monthLabel: monthLabel(m), amount: e.amount, units, nav });
        }
      }
    }
  }

  const wdrPreviews = [];
  for (const item of sipItems) {
    if (item.mode === "fd" || item.mode === "rd") continue;
    const nav = item.schemeCode ? navMap[item.schemeCode]?.nav : null;
    for (const m of missedMonths) {
      const [y, mo] = m.split("-").map(Number);
      for (const e of (item.extraWithdrawals || [])) {
        if (e.type === "onetime" && e.year === y && e.month === mo && !e.applied) {
          const wUnits = nav ? (e.units || (e.amount ? e.amount / nav : null)) : null;
          wdrPreviews.push({ name: item.name, monthLabel: monthLabel(m), amount: e.amount, units: wUnits, nav });
        }
      }
    }
  }

  const loanPrepayPreviews = [];
  for (const item of loanItems) {
    for (const m of missedMonths) {
      const [y, mo] = m.split("-").map(Number);
      const mo0 = mo - 1; // loan extraPayments use 0-indexed months
      for (const e of (item.extraPayments || [])) {
        if (e.type === "onetime" && e.year === y && e.month === mo0) {
          loanPrepayPreviews.push({ name: item.name, monthLabel: monthLabel(m), amount: e.amount, mode: e.mode });
        } else if (e.type === "recurring" && e.recMonth === mo0 && e.recStartYear <= y && e.recEndYear >= y) {
          loanPrepayPreviews.push({ name: item.name, monthLabel: monthLabel(m), amount: e.amount, mode: e.mode, recurring: true });
        }
      }
    }
  }

  // ── Maturity previews (FD/RD and Policies) ───────────────────────────────────
  const maturityPreviews = [];
  for (const item of sipItems) {
    if (item.mode !== "fd" && item.mode !== "rd") continue;
    const totalMonths = (item.years || item.durationYears || 0) * 12 + (item.extraMonths || item.durationMonths || 0);
    if (!totalMonths) continue;
    const maturityEpoch = instrumentStartEpoch(item.startDate) + totalMonths;
    const matM = maturityEpoch % 12 || 12;
    const matY = (maturityEpoch - matM) / 12;
    const matMonthId = toMonthId(matY, matM);
    if (!missedMonths.includes(matMonthId)) continue;
    const matDate = new Date(matY, matM - 1, 1);
    maturityPreviews.push({ name: item.name, amount: bankCurrentValue(item, matDate), monthLabel: monthLabel(matMonthId), type: item.mode === "fd" ? "FD" : "RD" });
  }
  for (const pol of policyItems) {
    const result = policyResults[pol.id];
    if (!result?.calculatedMaturityDate) continue;
    const { month: matM0, year: matY } = result.calculatedMaturityDate;
    if (!matY || !pol.maturityAmount) continue;
    const matMonthId = toMonthId(matY, matM0 + 1);
    if (!missedMonths.includes(matMonthId)) continue;
    maturityPreviews.push({ name: pol.name, amount: pol.maturityAmount, monthLabel: monthLabel(matMonthId), type: "Policy" });
  }

  const handleConfirm = () => {
    const { updatedSips, trimmedRecords, updatedHoldings, obAdjustment, missedWithdrawals, missedMaturities, updatedPolicies } = performRollover({ sipItems, monthlyRecords, navMap, missedMonths, effectiveNow, holdings, policyItems, policyResults, constants });
    onConfirm(updatedSips, trimmedRecords, updatedHoldings, obAdjustment, missedWithdrawals, missedMaturities, updatedPolicies);
  };

  const fmtAmt  = v => "₹" + Math.round(v).toLocaleString("en-IN");
  const fmtUnit = v => v == null ? "corpus +" : `+${v.toFixed(4)} units`;
  const C_ACCENT = "var(--accent-primary)";
  const rowStyle = { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, padding: "6px 0", borderBottom: "1px solid var(--row-border)", fontSize: "var(--fs-text)" };
  const sectionHead = { ...SECTION_LABEL, marginTop: 14, marginBottom: 4 };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)", backdropFilter: "blur(6px)", zIndex: 9000, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
      <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: "var(--radius-lg)", padding: "28px 28px 24px", maxWidth: 520, width: "100%", maxHeight: "90vh", overflowY: "auto", boxShadow: "0 24px 64px rgba(0,0,0,0.5)" }}>

        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
          <CalendarPlus size={20}/>
          <div>
            <div style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-heading)", color: "var(--text-primary)" }}>Welcome to {curLabel}</div>
            <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginTop: 2 }}>
              {n === 1 ? "1 month has passed." : `${n} months have passed.`} Review what will be applied, then complete the rollover.
            </div>
          </div>
        </div>

        {/* Post-rollover reminder */}
        <div style={{ background: "rgba(var(--accent-primary-rgb),0.06)", border: "1px solid rgba(var(--accent-primary-rgb),0.18)", borderRadius: "var(--radius-md)", padding: "12px 14px" }}>
          <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: C_ACCENT, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>After rollover — update your info for {curLabel}</div>
          <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-secondary)", lineHeight: 1.6 }}>
            Once the rollover is complete, the previous month is locked as history. Then update the following if anything has changed:
          </div>
          <ol style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: "var(--fs-subtext)", color: "var(--text-secondary)", lineHeight: 1.8 }}>
            <li>Salary or tax regime — go to <strong>Tax Setup</strong> and re-enter your details.</li>
            <li>New or modified loans, SIPs, or SWPs — go to <strong>Instruments</strong> and update them.</li>
            <li>Monthly expenses — update your expense list in the budget tracker for the new month.</li>
          </ol>
        </div>

        {/* What will be updated */}
        {(sipContribs.length > 0 || rdContribs.length > 0 || loanEmiPreviews.length > 0 || extraPreviews.length > 0 || wdrPreviews.length > 0 || loanPrepayPreviews.length > 0) && (
          <div style={{ marginTop: 16 }}>
            <div style={sectionHead}>What will be updated</div>

            {sipContribs.length > 0 && (
              <>
                <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginBottom: 4 }}>
                  SIP monthly contributions {n > 1 ? `(×${n} months)` : ""}
                </div>
                {sipContribs.map((s, i) => (
                  <div key={i} style={rowStyle}>
                    <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)" }}>{s.name}</span>
                    <span style={{ color: "var(--color-green)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", textAlign: "right" }}>
                      +{fmtAmt(s.totalAmt)}
                      {s.nav
                        ? <><br /><span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)" }}>{fmtUnit(s.units)} @ NAV {fmtAmt(s.nav)}</span></>
                        : <><br /><span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)" }}>added to corpus</span></>
                      }
                    </span>
                  </div>
                ))}
              </>
            )}

            {extraPreviews.length > 0 && (
              <>
                <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginTop: 10, marginBottom: 4 }}>Scheduled one-time extras (will be baked in)</div>
                {extraPreviews.map((e, i) => (
                  <div key={i} style={rowStyle}>
                    <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)" }}>{e.name} <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)", fontSize: "var(--fs-subtext)" }}>({e.monthLabel})</span></span>
                    <span style={{ color: "var(--color-green)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", textAlign: "right" }}>
                      +{fmtAmt(e.amount)}
                      {e.nav
                        ? <><br /><span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)" }}>{fmtUnit(e.units)} @ NAV {fmtAmt(e.nav)}</span></>
                        : <><br /><span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)" }}>added to corpus</span></>
                      }
                    </span>
                  </div>
                ))}
              </>
            )}

            {wdrPreviews.length > 0 && (
              <>
                <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginTop: 10, marginBottom: 4 }}>Scheduled one-time withdrawals (will be deducted)</div>
                {wdrPreviews.map((e, i) => (
                  <div key={i} style={rowStyle}>
                    <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)" }}>{e.name} <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)", fontSize: "var(--fs-subtext)" }}>({e.monthLabel})</span></span>
                    <span style={{ color: "var(--accent-danger)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", textAlign: "right" }}>
                      −{fmtAmt(e.amount)}
                      {e.nav
                        ? <><br /><span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)" }}>−{(e.units ?? (e.amount / e.nav)).toFixed(4)} units @ NAV {fmtAmt(e.nav)}</span></>
                        : <><br /><span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)" }}>deducted from corpus</span></>
                      }
                    </span>
                  </div>
                ))}
              </>
            )}

            {rdContribs.length > 0 && (
              <>
                <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginTop: 10, marginBottom: 4 }}>
                  RD monthly deposits {n > 1 ? `(×${n} months)` : ""}
                </div>
                {rdContribs.map((s, i) => (
                  <div key={i} style={rowStyle}>
                    <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)" }}>{s.name}</span>
                    <span style={{ color: "var(--color-green)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", textAlign: "right" }}>
                      +{fmtAmt(s.totalAmt)}
                      <br /><span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)" }}>added to RD corpus</span>
                    </span>
                  </div>
                ))}
              </>
            )}

            {loanEmiPreviews.length > 0 && (
              <>
                <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginTop: 10, marginBottom: 4 }}>
                  Loan EMIs {n > 1 ? `(×${n} months)` : ""}
                </div>
                {loanEmiPreviews.map((l, i) => (
                  <div key={i} style={rowStyle}>
                    <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)" }}>{l.name}</span>
                    <span style={{ color: "var(--accent-danger)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", textAlign: "right" }}>
                      −{fmtAmt(l.total)}
                      {l.months > 1 && <><br /><span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)" }}>{fmtAmt(l.emi)} × {l.months} months</span></>}
                    </span>
                  </div>
                ))}
              </>
            )}

            {loanPrepayPreviews.length > 0 && (
              <>
                <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginTop: 10, marginBottom: 4 }}>Loan prepayments — already factored into projections</div>
                {loanPrepayPreviews.map((e, i) => (
                  <div key={i} style={rowStyle}>
                    <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)" }}>{e.name} <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)", fontSize: "var(--fs-subtext)" }}>({e.monthLabel}{e.recurring ? " · recurring" : ""})</span></span>
                    <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)" }}>−{fmtAmt(e.amount)} · {e.mode === "reduce_emi" ? "reduce EMI" : "shorten loan"}</span>
                  </div>
                ))}
              </>
            )}

            <div style={{ marginTop: 10, fontSize: "var(--fs-subtext)", color: "var(--text-muted)", fontStyle: "italic" }}>
              Loan outstanding balances are auto-calculated — no changes needed.
            </div>
          </div>
        )}

        {maturityPreviews.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <div style={sectionHead}>Instruments maturing — will be closed &amp; proceeds added as income</div>
            {maturityPreviews.map((m, i) => (
              <div key={i} style={rowStyle}>
                <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)" }}>
                  {m.name}
                  <span style={{ background: "rgba(var(--accent-primary-rgb),0.12)", color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 5px", borderRadius: 4, marginLeft: 6 }}>{m.type}</span>
                  <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)", fontSize: "var(--fs-subtext)", marginLeft: 4 }}>({m.monthLabel})</span>
                </span>
                <span style={{ color: "var(--color-green)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", textAlign: "right" }}>
                  +{fmtAmt(m.amount)}
                  <br /><span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)" }}>added to that month's income</span>
                </span>
              </div>
            ))}
          </div>
        )}

        {sipContribs.length === 0 && rdContribs.length === 0 && loanEmiPreviews.length === 0 && extraPreviews.length === 0 && wdrPreviews.length === 0 && loanPrepayPreviews.length === 0 && maturityPreviews.length === 0 && (
          <div style={{ marginTop: 14, fontSize: "var(--fs-text)", color: "var(--text-muted)", fontStyle: "italic" }}>
            No active contributions to apply. Loan balances are auto-calculated.
          </div>
        )}

        {/* NAV loading indicator — shown when live prices are still being fetched */}
        {navPending && requiredNavCodes.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 18, background: "rgba(var(--accent-primary-rgb),0.07)", border: "1px solid rgba(var(--accent-primary-rgb),0.22)", borderRadius: "var(--radius-md)", padding: "10px 14px" }}>
            <RefreshCw size={14} style={{ flexShrink: 0, color: "var(--accent-primary)", animation: "_fincalc_spin 1.2s linear infinite" }} />
            <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-secondary)", flex: 1 }}>
              Fetching live NAV prices for {requiredNavCodes.length} linked fund{requiredNavCodes.length > 1 ? "s" : ""}
              {pendingNavCodes.length > 0 && requiredNavCodes.length !== pendingNavCodes.length
                ? ` — ${pendingNavCodes.length} remaining`
                : ""
              }. Rollover will unlock once prices are ready.
            </span>
          </div>
        )}

        {/* Actions */}
        <div style={{ display: "flex", gap: 10, marginTop: 16, justifyContent: "flex-end" }}>
          <SecondaryButton onClick={onDismiss}>Remind me later</SecondaryButton>
          <PrimaryButton onClick={handleConfirm} disabled={!canConfirm}>
            {navPending && requiredNavCodes.length > 0 ? "Waiting for prices..." : "Complete Rollover"}
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}

function getMonthNet({ record, expenseItems, yearlyExpenses, yearlyOtherIncomes, otherIncomes, salarySource, salaryBonuses, swpMonthly, mEmi, mSip, epfMonthly, npsMonthly }) {
  const monthExpenses = record?.expenses ?? expenseItems;
  const salary = salarySource?.amount ?? 0;
  const mOtherInc = otherIncomes.reduce((s, e) => s + (e.amount || 0), 0);
  const yearlyInc = (record?.yearlyIncomesApplied || []).reduce((s, id) => {
    const inc = yearlyOtherIncomes.find(x => x.id === id); return s + (inc ? (inc.amount || 0) : 0);
  }, 0);
  const bonusInc = (salaryBonuses || []).reduce((s, b) => {
    if (b.fiscalMonth != null) {
      if (!record) return s;
      const fm = record.month >= 4 ? record.month - 3 : record.month + 9;
      return s + (fm === b.fiscalMonth ? (b.netAmount || 0) : 0);
    }
    const checked = (record?.bonusesApplied || []).includes(b.id);
    return s + (checked ? (b.netAmount || 0) : 0);
  }, 0);
  const extraInc = (record?.extraIncomes || []).reduce((s, e) => s + (e.amount || 0), 0);
  const inflow = salary + mOtherInc + swpMonthly + yearlyInc + bonusInc + extraInc;
  const baseExp = monthExpenses.reduce((s, e) => s + (e.amount || 0), 0);
  const yearlyExp = (record?.yearlyExpensesApplied || []).reduce((s, id) => {
    const exp = yearlyExpenses.find(x => x.id === id); return s + (exp ? (exp.amount || 0) : 0);
  }, 0);
  const stockExp = (record?.stockPurchases || []).reduce((s, e) => s + (e.amount || 0), 0);
  return inflow - (mEmi + mSip + baseExp + yearlyExp + stockExp);
}

function makeEmptyRecord(id) {
  const [y, m] = id.split("-").map(Number);
  return { id, year: y, month: m, openingBalance: null, expenses: null, yearlyExpensesApplied: [], yearlyIncomesApplied: [], bonusesApplied: [], extraIncomes: [], extraExpenses: [], notes: "" };
}

// ══════════════════════════════════════════════════════════════════════════════
// BUDGET SUMMARY CARD  •  Monthly / Yearly toggle
// ══════════════════════════════════════════════════════════════════════════════
function BudgetSummaryCard({ newR, oldR, sipItems, swpItems, loanItems = [], loanResults = [], sipResults = [], swpResults = [], policyItems = [], policyResults = {}, expenseItems, yearlyExpenses = [], epfMonthly = 0, npsMonthly = 0, onExpensesChange, onYearlyExpensesChange, otherIncomes = [], yearlyOtherIncomes = [], onOtherIncomesChange, onYearlyOtherIncomesChange, monthlyRecords = [], onMonthlyRecordChange, onSipItemsChange, navMap = {}, onAddSipPrefilled, onLoanItemsChange, holdings = {}, onHoldingsChange, stockPriceMap = {}, effectiveNow, lastRolledOverMonth = null, isAdmin, onRolloverTo, onLinkExpense, onManualExpenseAdded }) {
  const isMobile = useIsMobile();
  const [view, setView]               = useState("monthly");
  const [labelInput, setLabelInput]   = useState("");
  const [rawAmt,     setRawAmt]       = useState("");
  const [yLabelInput, setYLabelInput] = useState("");
  const [yRawAmt,    setYRawAmt]      = useState("");
  const [addAsInvest,  setAddAsInvest]  = useState(false);
  const [addAsLoanRepay, setAddAsLoanRepay] = useState(false);
  const [addInsType,  setAddInsType]   = useState(null);
  const [yAddAsInvest, setYAddAsInvest] = useState(false);
  const [yAddAsLoanRepay, setYAddAsLoanRepay] = useState(false);
  const [yAddInsType, setYAddInsType]  = useState(null);
  const [incLabelInput,  setIncLabelInput]  = useState("");
  const [incRawAmt,      setIncRawAmt]      = useState("");
  const [yIncLabelInput, setYIncLabelInput] = useState("");
  const [yIncRawAmt,     setYIncRawAmt]     = useState("");
  const [expOpen,      toggleExpOpen]      = usePersistentToggle("fc_bs_exp",    false);
  const [tmplOpen,     toggleTmplOpen]     = usePersistentToggle("fc_bs_tmpl",   false);
  const [incOpen,      toggleIncOpen]      = usePersistentToggle("fc_bs_inc",    false);
  const [selectedMonthId, setSelectedMonthId] = useState(() => currentMonthId());
  const [eventsOpen,   toggleEventsOpen]   = usePersistentToggle("fc_bs_events", false);
  const [extraIncOpen, toggleExtraIncOpen] = usePersistentToggle("fc_bs_xinc",   false);
  const [exIncLabelInput, setExIncLabelInput] = useState("");
  const [exIncRawAmt, setExIncRawAmt]         = useState("");
  const [pastExpLabel,  setPastExpLabel]       = useState("");
  const [pastExpRawAmt, setPastExpRawAmt]      = useState("");
  const [obRaw, setObRaw]                     = useState("");
  const [editOb, setEditOb]                   = useState(false);
  const [editingExp, setEditingExp]           = useState(null); // { id, label, rawAmt, list: "month"|"yearly"|"template" }
  const [linkingExpId, setLinkingExpId]       = useState(null);
  const [linkingExpList, setLinkingExpList]   = useState(null);
  const [linkingLoanExpId, setLinkingLoanExpId]   = useState(null);
  const [linkingLoanExpList, setLinkingLoanExpList] = useState(null);
  const [stocksOpen, toggleStocksOpen]             = usePersistentToggle("fc_bs_stocks", false);
  const [flowsOpen, toggleFlowsOpen]               = usePersistentToggle("fc_bs_flows", false);
  const [bsStockSearch, setBsStockSearch]         = useState(null);
  const [bsPendingStock, setBsPendingStock]       = useState(null);
  const [bsStockUnits, setBsStockUnits]           = useState("");
  const [bsStockAvgCost, setBsStockAvgCost]       = useState("");
  const [bsPriceLoading, setBsPriceLoading]       = useState(false);
  const bsStockSearchTimer                        = useRef(null);

  useEffect(() => {
    if (!bsPendingStock?.symbol) return;
    const sym = bsPendingStock.symbol;
    if (stockPriceMap?.[sym]?.priceINR) {
      setBsStockAvgCost(String(Math.round(stockPriceMap[sym].priceINR * 100) / 100));
      return;
    }
    setBsPriceLoading(true);
    apiFetch(`/api/stock/price?symbol=${encodeURIComponent(sym)}`)
      .then(entry => { if (entry?.priceINR) setBsStockAvgCost(String(Math.round(entry.priceINR * 100) / 100)); })
      .catch(() => {})
      .finally(() => setBsPriceLoading(false));
  }, [bsPendingStock?.symbol]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastSyncedBalanceRef                      = useRef(null);

  const isYearly = view === "yearly";

  // ── Selected month record ─────────────────────────────────────────────────
  const selectedRecord = useMemo(() =>
    monthlyRecords.find(r => r.id === selectedMonthId) || null,
    [monthlyRecords, selectedMonthId]
  );
  const isFuture       = monthDiff(selectedMonthId) > 0;
  const isCurrentMonth = selectedMonthId === effectiveNow;
  const isPastMonth    = !isYearly && selectedMonthId < effectiveNow;
  // Allow past navigation if actual past records exist OR if a rollover has ever occurred
  // (lastRolledOverMonth being non-null). The latter covers the edge case where the past
  // record snapshot was lost due to the history-limit pruning bug — the user should still
  // be able to navigate back even if those months show as empty.
  const hasHistory     = useMemo(() => monthlyRecords.some(r => r.id < effectiveNow) || lastRolledOverMonth !== null, [monthlyRecords, effectiveNow, lastRolledOverMonth]);

  // ── Salary source ──────────────────────────────────────────────────────────
  const salarySource = useMemo(() => {
    const get = (r, label) => {
      let amount = r.monthly.finalInHand;
      if (r.incrementPeriods?.length > 0 && !isYearly) {
        const [, m] = selectedMonthId.split("-").map(Number);
        const fiscalMonth = m >= 4 ? m - 3 : m + 9;
        const period = r.incrementPeriods.find(p => fiscalMonth >= p.start && fiscalMonth <= p.end);
        if (period) amount = period.monthlyInHand;
      }
      return {
        amount, label, netBonus: r.netBonus || 0,
        bonuses: r.bonuses || [],
        bonusTaxFactor: r.totalBonus > 0 ? (r.netBonus || 0) / r.totalBonus : 1,
      };
    };
    // Annual winner pick (matches TaxComparisonCard and syncAutoInstruments).
    // The monthly figure is still what flows into the budget — only the WINNER PICK uses annual.
    if (newR && oldR) return newR.finalInHand >= oldR.finalInHand ? get(newR, "Salary · New Regime") : get(oldR, "Salary · Old Regime");
    if (newR) return get(newR, "Salary · New Regime");
    if (oldR) return get(oldR, "Salary · Old Regime");
    return null;
  }, [newR, oldR, selectedMonthId, isYearly]);

  const salaryBonuses = useMemo(() => {
    if (!salarySource?.bonuses?.length) return [];
    const factor = salarySource.bonusTaxFactor ?? 1;
    return salarySource.bonuses.map(b => ({
      ...b,
      netAmount: b.netAmount ?? Math.round((b.amount || 0) * factor),
    }));
  }, [salarySource]);

  // ── Monthly base figures ──────────────────────────────────────────────────
  // Monthly view uses the selected month's own expenses; yearly view uses global template
  const baseEffectiveExpenses = !isYearly ? (selectedRecord?.expenses ?? expenseItems) : expenseItems;

  // ── Extra outflows derived from extraInvestments / extraPayments for the selected month ──
  // Entries that already have an expenseId are already in the stored expense list — skip them.
  const derivedMonthExtras = useMemo(() => {
    if (isYearly) return [];
    const [viewY, viewM] = selectedMonthId.split("-").map(Number);
    const monthStr = new Date(viewY, viewM - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
    const items = [];
    for (const sip of sipItems) {
      for (const entry of (sip.extraInvestments || [])) {
        if (entry.type !== "onetime" || entry.year !== viewY || entry.month !== viewM) continue;
        if (entry.expenseId) continue;
        // Applied extras for past months are already in the snapshotted
        // monthlyRecord.expenses — don't render them again as virtual entries
        // or the closing balance would deduct them twice.
        if (entry.applied) continue;
        items.push({
          id: `_x_sip_${entry.id}`,
          label: `Extra investment ${monthStr}`,
          amount: entry.amount || 0,
          isInvestment: true,
          _autoExtra: { type: "sip", sipId: sip.id, sipName: sip.name, entryId: entry.id },
        });
      }
    }
    for (const loan of loanItems) {
      for (const entry of (loan.extraPayments || [])) {
        if (entry.type !== "onetime" || entry.year !== viewY || entry.month !== viewM - 1) continue;
        if (entry.expenseId) continue;
        // Loan applied extras: same rationale as above.
        if (entry.applied) continue;
        items.push({
          id: `_x_loan_${entry.id}`,
          label: `Extra payment ${monthStr}`,
          amount: entry.amount || 0,
          isLoanRepayment: true,
          _autoExtra: { type: "loan", loanId: loan.id, loanName: loan.name, entryId: entry.id },
        });
      }
    }
    return items;
  }, [isYearly, selectedMonthId, sipItems, loanItems]);

  // ── FD maturities for the selected month → virtual extra income entries ─────
  const derivedFdMaturities = useMemo(() => {
    if (isYearly) return [];
    const [viewY, viewM] = selectedMonthId.split("-").map(Number);
    const items = [];
    for (const sip of sipItems) {
      if (sip.mode !== "fd") continue;
      if (!sip.startDate) continue;
      const [sM0, sY] = sip.startDate.split("-").map(Number);
      const totalMonths = (sip.years || sip.durationYears || 0) * 12 + (sip.extraMonths || sip.durationMonths || 0);
      if (totalMonths <= 0) continue;
      const matYear  = sY + Math.floor((sM0 + totalMonths) / 12);
      const matMonth = (sM0 + totalMonths) % 12 + 1; // 1-based
      if (matYear !== viewY || matMonth !== viewM) continue;
      const maturityVal = fdMaturityValue(sip.lumpsum || 0, sip.returnRate || 0, totalMonths, sip.compounding ?? "quarterly");
      const interest   = maturityVal - (sip.lumpsum || 0);
      const taxRate    = (sip.taxSlab ?? 30) / 100;
      const afterTax   = maturityVal - interest * taxRate;
      items.push({
        id: `_fd_mat_${sip.id}`,
        label: `FD Maturity — ${sip.name || "FD"}`,
        amount: Math.round(afterTax),
        _fdMaturity: { sipId: sip.id, gross: Math.round(maturityVal), tax: Math.round(interest * taxRate), taxPct: sip.taxSlab ?? 30 },
      });
    }
    return items;
  }, [isYearly, selectedMonthId, sipItems]);

  // ── SIP withdrawals for the selected month → virtual extra income entries ────
  const derivedMonthWithdrawals = useMemo(() => {
    if (isYearly) return [];
    const [viewY, viewM] = selectedMonthId.split("-").map(Number);
    const items = [];
    for (const sip of sipItems) {
      for (const entry of (sip.extraWithdrawals || [])) {
        if (entry.type !== "onetime" || entry.year !== viewY || entry.month !== viewM) continue;
        const nav = sip.schemeCode ? navMap[sip.schemeCode]?.nav : null;
        const amount = entry.amount || (entry.units && nav ? Math.round(entry.units * nav) : 0);
        if (!amount) continue;
        items.push({
          id: `_xw_sip_${entry.id}`,
          label: `${sip.name || "SIP"} — Withdrawal`,
          amount,
          applied: entry.applied || false,
          _autoWithdrawal: { sipId: sip.id, sipName: sip.name, units: entry.units, nav },
        });
      }
    }
    return items;
  }, [isYearly, selectedMonthId, sipItems, navMap]);

  const effectiveExpenses = !isYearly
    ? [...baseEffectiveExpenses, ...derivedMonthExtras]
    : baseEffectiveExpenses;

  // ── Time-filtered instrument totals — all amounts from API results ───────────
  const viewYear = Number(selectedMonthId.split("-")[0]);
  const viewM0   = Number(selectedMonthId.split("-")[1]) - 1; // 0-indexed for policy rows

  const activeSwpItems = swpItems.filter(item => isYearly || isActiveInMonth(item, selectedMonthId));
  const swpMonthly = activeSwpItems.reduce((s, item) => {
    const rows = swpResults[swpItems.indexOf(item)]?.rows ?? [];
    const row  = rows.find(r => r.year === viewYear);
    return s + (row?.monthlyWithdrawal ?? item.monthlyWithdrawal ?? 0);
  }, 0);

  const activeLoansForMonth = loanResults.filter((_, i) => isYearly || (loanItems[i] && isActiveInMonth(loanItems[i], selectedMonthId)));
  const mEmi = activeLoansForMonth.reduce((s, r) => s + r.emi, 0);

  const activeSipItems = sipItems.filter(item => item.mode !== "fd" && item.id !== "__epf_auto__" && item.id !== "__nps_auto__" && (item.monthlySIP || 0) > 0 && (isYearly || isActiveInMonth(item, selectedMonthId)));
  const mSip = activeSipItems.reduce((s, item) => {
    const rows = sipResults[sipItems.indexOf(item)]?.rows ?? [];
    const row  = rows.find(r => r.year === viewYear);
    return s + (row?.monthlySIP ?? item.monthlySIP ?? 0);
  }, 0);

  const activePolicyForMonth = !isYearly ? policyItems.filter(pol =>
    (policyResults[pol.id]?.rows ?? []).some(r => r.label === "Investment" && r.month === viewM0 && r.year === viewYear)
  ) : [];
  const mPolicyPremium = activePolicyForMonth.reduce((s, pol) =>
    s + (policyResults[pol.id]?.rows ?? [])
      .filter(r => r.label === "Investment" && r.month === viewM0 && r.year === viewYear)
      .reduce((ps, r) => ps + Math.abs(r.amount), 0), 0);
  const mPolicyPayout = !isYearly ? policyItems.reduce((s, pol) =>
    s + (policyResults[pol.id]?.rows ?? [])
      .filter(r => r.label !== "Investment" && r.month === viewM0 && r.year === viewYear)
      .reduce((ps, r) => ps + r.amount, 0), 0) : 0;
  const mInvest         = effectiveExpenses.reduce((s, e) => s + (e.isInvestment ? (e.amount || 0) : 0), 0);
  const mLoanRepay      = effectiveExpenses.reduce((s, e) => s + (e.isLoanRepayment ? (e.amount || 0) : 0), 0);
  const mLiving         = effectiveExpenses.reduce((s, e) => s + (e.amount || 0), 0);
  const mNonInvest      = mLiving - mInvest - mLoanRepay;
  const mInvestCount    = effectiveExpenses.filter(e => e.isInvestment).length;
  const mLoanRepayCount = effectiveExpenses.filter(e => e.isLoanRepayment).length;
  const mNonInvestCount = effectiveExpenses.length - mInvestCount - mLoanRepayCount;
  const oneTimeTotal    = yearlyExpenses.reduce((s, e) => s + (e.amount || 0), 0);
  const yInvest         = yearlyExpenses.reduce((s, e) => s + (e.isInvestment ? (e.amount || 0) : 0), 0);
  const yLoanRepay      = yearlyExpenses.reduce((s, e) => s + (e.isLoanRepayment ? (e.amount || 0) : 0), 0);
  const yNonInvest      = oneTimeTotal - yInvest - yLoanRepay;
  const yInvestCount    = yearlyExpenses.filter(e => e.isInvestment).length;
  const yLoanRepayCount = yearlyExpenses.filter(e => e.isLoanRepayment).length;
  const yNonInvestCount = yearlyExpenses.length - yInvestCount - yLoanRepayCount;

  // ── Scale by view ─────────────────────────────────────────────────────────
  const mult         = isYearly ? 12 : 1;
  const mOtherIncome = otherIncomes.reduce((s, e) => s + (e.amount || 0), 0);
  const yOtherIncome = yearlyOtherIncomes.reduce((s, e) => s + (e.amount || 0), 0);
  // Per-month extra items (only relevant in monthly view)
  const mExtraInc       = !isYearly ? (selectedRecord?.extraIncomes  || []).reduce((s, e) => s + (e.amount || 0), 0) : 0;
  const mExtraExp       = !isYearly ? (selectedRecord?.extraExpenses || []).reduce((s, e) => s + (e.amount || 0), 0) : 0;
  const mFdMaturity     = !isYearly ? derivedFdMaturities.reduce((s, e) => s + e.amount, 0) : 0;
  const mWithdrawal     = !isYearly ? derivedMonthWithdrawals.reduce((s, e) => s + e.amount, 0) : 0;
  const mStockPurchases = !isYearly ? (selectedRecord?.stockPurchases || []).reduce((s, e) => s + (e.amount || 0), 0) : 0;
  const mYearlyIncApplied = !isYearly ? (selectedRecord?.yearlyIncomesApplied || []).reduce((s, id) => { const inc = yearlyOtherIncomes.find(x => x.id === id); return s + (inc ? (inc.amount || 0) : 0); }, 0) : 0;
  const mYearlyExpApplied = !isYearly ? (selectedRecord?.yearlyExpensesApplied || []).reduce((s, id) => { const exp = yearlyExpenses.find(x => x.id === id); return s + (exp ? (exp.amount || 0) : 0); }, 0) : 0;
  const mBonusApplied     = !isYearly ? salaryBonuses.reduce((s, b) => {
    if (b.fiscalMonth != null) {
      const [, m] = selectedMonthId.split("-").map(Number);
      const fm = m >= 4 ? m - 3 : m + 9;
      return s + (fm === b.fiscalMonth ? (b.netAmount || 0) : 0);
    }
    return s + ((selectedRecord?.bonusesApplied || []).includes(b.id) ? (b.netAmount || 0) : 0);
  }, 0) : 0;
  const totalInflow  = ((salarySource?.amount ?? 0) + swpMonthly + epfMonthly + npsMonthly + mOtherIncome) * mult + (isYearly ? yOtherIncome + (salarySource?.netBonus || 0) : mExtraInc + mYearlyIncApplied + mBonusApplied + mFdMaturity + mWithdrawal + mPolicyPayout);
  const totalOutflow = (mEmi + mSip + epfMonthly + npsMonthly + mLiving + mPolicyPremium) * mult + (isYearly ? oneTimeTotal : mExtraExp + mYearlyExpApplied + mStockPurchases);
  const netSurplus   = totalInflow - totalOutflow;
  const hasSurplus   = netSurplus >= 0;

  // ── Ratio chips ────────────────────────────────────────────────────────────
  const savingsRate      = totalInflow > 0 ? (netSurplus / totalInflow) * 100 : null;
  const mLoanRepayForDti = !isYearly ? mLoanRepay : yLoanRepay / 12;
  const dtiRatio         = totalInflow > 0 && (mEmi + mLoanRepayForDti) > 0 ? ((mEmi + mLoanRepayForDti) * mult / totalInflow) * 100 : null;
  const totalInvestments = (mSip + epfMonthly + npsMonthly + mInvest) * mult + (isYearly ? yInvest : 0);
  const investRate       = totalInflow > 0 && totalInvestments > 0 ? (totalInvestments / totalInflow) * 100 : null;

  // ── Allocation bar ─────────────────────────────────────────────────────────
  const surplusSeg  = Math.max(0, netSurplus);
  const xInvest    = mInvest * mult + (isYearly ? yInvest : 0);
  const xLoanRepay = mLoanRepay * mult + (isYearly ? yLoanRepay : 0);
  const barSegs = totalInflow > 0 ? [
    mEmi * mult       > 0 && { key: "EMIs",             pct: (mEmi * mult)       / totalInflow, col: C_RED     },
    xLoanRepay        > 0 && { key: "Loan Repayments",  pct: xLoanRepay          / totalInflow, col: "var(--color-orange-alt)" },
    mSip * mult       > 0 && { key: "SIPs",             pct: (mSip * mult)       / totalInflow, col: "var(--color-green)" },
    epfMonthly * mult > 0 && { key: "EPF",              pct: (epfMonthly * mult) / totalInflow, col: "var(--color-teal)" },
    npsMonthly * mult > 0 && { key: "NPS",              pct: (npsMonthly * mult) / totalInflow, col: C_BLUE },
    xInvest           > 0 && { key: "Investments",      pct: xInvest             / totalInflow, col: "var(--color-blue)" },
    mPolicyPremium * mult > 0 && { key: "Policies",       pct: (mPolicyPremium * mult) / totalInflow, col: C_PURPLE },
    mNonInvest * mult > 0 && { key: "Expenses",         pct: (mNonInvest * mult) / totalInflow, col: C_AMB     },
    (isYearly ? yNonInvest : 0) > 0 && { key: "One-time", pct: yNonInvest / totalInflow, col: "var(--accent-danger)" },
    surplusSeg        > 0 && { key: "Surplus",          pct: surplusSeg          / totalInflow, col: C_GRN     },
  ].filter(Boolean) : [];

  // ── Add handlers ───────────────────────────────────────────────────────────
  const addMonthExpense = () => {
    const amt = parseFloat(rawAmt.replace(/,/g, ""));
    if (!labelInput.trim() || !amt || amt <= 0) return;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    updateSelectedRecord(rec => ({ ...rec, expenses: [...(rec.expenses ?? []), { id, label: labelInput.trim(), amount: amt, isInvestment: addAsInvest, isLoanRepayment: addAsLoanRepay }] }));
    onManualExpenseAdded?.();
    setLabelInput(""); setRawAmt(""); setAddAsInvest(false); setAddAsLoanRepay(false);
  };
  const addExpense = () => {
    const amt = parseFloat(rawAmt.replace(/,/g, ""));
    if (!labelInput.trim() || !amt || amt <= 0) return;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    onExpensesChange([...expenseItems, { id, label: labelInput.trim(), amount: amt, isInvestment: addAsInvest, isLoanRepayment: addAsLoanRepay, ...(addInsType ? { insuranceType: addInsType } : {}) }]);
    setLabelInput(""); setRawAmt(""); setAddAsInvest(false); setAddAsLoanRepay(false); setAddInsType(null);
  };
  const addYearlyExpense = () => {
    const amt = parseFloat(yRawAmt.replace(/,/g, ""));
    if (!yLabelInput.trim() || !amt || amt <= 0) return;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    onYearlyExpensesChange([...yearlyExpenses, { id, label: yLabelInput.trim(), amount: amt, isInvestment: yAddAsInvest, isLoanRepayment: yAddAsLoanRepay, ...(yAddInsType ? { insuranceType: yAddInsType } : {}) }]);
    setYLabelInput(""); setYRawAmt(""); setYAddAsInvest(false); setYAddAsLoanRepay(false); setYAddInsType(null);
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

  // ── Budget tracker helpers ─────────────────────────────────────────────────
  const updateSelectedRecord = useCallback((updater) => {
    if (!onMonthlyRecordChange) return;
    const existing = monthlyRecords.find(r => r.id === selectedMonthId);
    const base = existing
      ? { ...existing, expenses: existing.expenses ?? [...expenseItems] }
      : { ...makeEmptyRecord(selectedMonthId), expenses: [...expenseItems] };
    const updated = updater(base);
    onMonthlyRecordChange(existing
      ? monthlyRecords.map(r => r.id === selectedMonthId ? updated : r)
      : [...monthlyRecords, updated]
    );
  }, [monthlyRecords, selectedMonthId, onMonthlyRecordChange, expenseItems]);

  const toggleYearlyExpense = useCallback((expId, isIncome) => {
    updateSelectedRecord(rec => {
      const key = isIncome ? "yearlyIncomesApplied" : "yearlyExpensesApplied";
      const cur = rec[key] || [];
      return { ...rec, [key]: cur.includes(expId) ? cur.filter(x => x !== expId) : [...cur, expId] };
    });
  }, [updateSelectedRecord]);

  const toggleBonus = useCallback((bonusId) => {
    updateSelectedRecord(rec => {
      const cur = rec.bonusesApplied || [];
      return { ...rec, bonusesApplied: cur.includes(bonusId) ? cur.filter(x => x !== bonusId) : [...cur, bonusId] };
    });
  }, [updateSelectedRecord]);

  const saveEditExp = useCallback((effectiveExpensesArg) => {
    if (!editingExp) return;
    const amt = parseFloat(editingExp.rawAmt.replace(/,/g, ""));
    if (!editingExp.label.trim() || !amt || amt <= 0) return;

    // ── Auto-derived extra item: edit the underlying instrument entry ──────────
    if (editingExp._autoExtra) {
      const { type, sipId, loanId, entryId } = editingExp._autoExtra;
      if (type === "sip" && onSipItemsChange) {
        onSipItemsChange(sipItems.map(s => s.id === sipId
          ? { ...s, extraInvestments: (s.extraInvestments || []).map(e =>
              e.id === entryId
                ? { ...e, amount: amt, ...(s.schemeCode && navMap[s.schemeCode] ? { units: amt / navMap[s.schemeCode].nav } : {}) }
                : e
            ) }
          : s
        ));
      } else if (type === "loan" && onLoanItemsChange) {
        onLoanItemsChange(loanItems.map(l => l.id === loanId
          ? { ...l, extraPayments: (l.extraPayments || []).map(e =>
              e.id === entryId ? { ...e, amount: amt } : e
            ) }
          : l
        ));
      }
      setEditingExp(null);
      return;
    }

    const { id, list } = editingExp;
    const label = editingExp.label.trim();
    // Find expense to check for linked SIP
    const lookupArr = list === "month" ? (effectiveExpensesArg || []) : list === "yearly" ? yearlyExpenses : expenseItems;
    const expItem = lookupArr.find(e => e.id === id);
    if (expItem?.linkedSipId && onSipItemsChange) {
      const linked = sipItems.find(s => s.id === expItem.linkedSipId);
      if (linked && linked.mode === "sip") {
        const today = new Date();
        const navEntry = linked.schemeCode ? navMap[linked.schemeCode] : null;
        const entry = {
          id: Date.now(), type: "onetime",
          month: today.getMonth() + 1, year: today.getFullYear(), expenseId: id,
          ...(navEntry
            ? { inputMode: "units", units: amt / navEntry.nav, amount: amt }
            : { inputMode: "amount", amount: amt, units: 0 }),
        };
        onSipItemsChange(sipItems.map(s => s.id === linked.id
          ? { ...s, extraInvestments: [...(s.extraInvestments || []), entry] }
          : s
        ));
      }
    }
    if (list === "month") {
      updateSelectedRecord(rec => ({ ...rec, expenses: (rec.expenses ?? expenseItems).map(e => e.id === id ? { ...e, label, amount: amt } : e) }));
    } else if (list === "yearly") {
      onYearlyExpensesChange(yearlyExpenses.map(e => e.id === id ? { ...e, label, amount: amt } : e));
    } else if (list === "template") {
      onExpensesChange(expenseItems.map(e => e.id === id ? { ...e, label, amount: amt } : e));
    }
    setEditingExp(null);
  }, [editingExp, updateSelectedRecord, expenseItems, yearlyExpenses, onYearlyExpensesChange, onExpensesChange, sipItems, loanItems, navMap, onSipItemsChange, onLoanItemsChange]);

  const linkToExistingSip = useCallback((expId, expList, sipId, effectiveExpensesArg) => {
    const lookupArr = expList === "month" ? (effectiveExpensesArg || []) : expList === "yearly" ? yearlyExpenses : expenseItems;
    const expItem = lookupArr.find(e => e.id === expId);
    const linked = sipItems.find(s => s.id === sipId);
    if (!expItem || !linked) return;
    if (onSipItemsChange) {
      // Derive month/year from the expense's actual record month, NOT today.
      // Linking is only exposed in the current-month view (per design), so
      // selectedMonthId is always the right anchor. For past months this
      // ensures the extra is recorded in its real period — important so the
      // auto-apply effect (which checks "isPast") and calcSIP both see it at
      // the correct date.
      const [linkY, linkM] = selectedMonthId.split("-").map(Number);
      const navEntry = linked.schemeCode ? navMap[linked.schemeCode] : null;
      const entry = {
        id: Date.now(), type: "onetime",
        month: linkM, year: linkY, expenseId: expId,
        ...(navEntry
          ? { inputMode: "units", units: expItem.amount / navEntry.nav, amount: expItem.amount }
          : { inputMode: "amount", amount: expItem.amount, units: 0 }),
      };
      onSipItemsChange(sipItems.map(s => s.id === sipId
        ? { ...s, extraInvestments: [...(s.extraInvestments || []), entry], linkedExpenseId: expId }
        : s
      ));
    }
    const updater = e => e.id === expId ? { ...e, linkedSipId: sipId } : e;
    if (expList === "month") updateSelectedRecord(rec => ({ ...rec, expenses: (rec.expenses ?? expenseItems).map(updater) }));
    else if (expList === "yearly") onYearlyExpensesChange(yearlyExpenses.map(updater));
    else onExpensesChange(expenseItems.map(updater));
    setLinkingExpId(null); setLinkingExpList(null);
    onLinkExpense?.(estimateSipLinkImpact(linked, expItem.amount));
  }, [expenseItems, yearlyExpenses, sipItems, navMap, onSipItemsChange, onExpensesChange, onYearlyExpensesChange, updateSelectedRecord, onLinkExpense, selectedMonthId]);

  const unlinkSip = useCallback((expId, expList, effectiveExpensesArg) => {
    const lookupArr = expList === "month" ? (effectiveExpensesArg || []) : expList === "yearly" ? yearlyExpenses : expenseItems;
    const expItem = lookupArr.find(e => e.id === expId);
    if (expItem?.linkedSipId && onSipItemsChange) {
      onSipItemsChange(sipItems.map(s => {
        if (s.id !== expItem.linkedSipId) return s;
        const entry = (s.extraInvestments || []).find(e => e.expenseId === expId);
        let units = s.units || 0, lumpsum = s.lumpsum || 0;
        if (entry?.applied) {
          if (s.schemeCode) units = Math.max(0, units - (entry.units || 0));
          else lumpsum = Math.max(0, lumpsum - (entry.amount || 0));
        }
        return { ...s, units, lumpsum, extraInvestments: (s.extraInvestments || []).filter(e => e.expenseId !== expId), linkedExpenseId: undefined };
      }));
    }
    const updater = e => e.id === expId ? { ...e, linkedSipId: undefined } : e;
    if (expList === "month") updateSelectedRecord(rec => ({ ...rec, expenses: (rec.expenses ?? expenseItems).map(updater) }));
    else if (expList === "yearly") onYearlyExpensesChange(yearlyExpenses.map(updater));
    else onExpensesChange(expenseItems.map(updater));
  }, [expenseItems, yearlyExpenses, sipItems, onSipItemsChange, onExpensesChange, onYearlyExpensesChange, updateSelectedRecord]);

  const cleanExpenseLinks = useCallback((expItem) => {
    if (!expItem) return;
    if (expItem.linkedSipId && onSipItemsChange) {
      onSipItemsChange(sipItems.map(s => {
        if (s.id !== expItem.linkedSipId) return s;
        const entry = (s.extraInvestments || []).find(e => e.expenseId === expItem.id);
        let units = s.units || 0, lumpsum = s.lumpsum || 0;
        if (entry?.applied) {
          if (s.schemeCode) units = Math.max(0, units - (entry.units || 0));
          else lumpsum = Math.max(0, lumpsum - (entry.amount || 0));
        }
        return { ...s, units, lumpsum, extraInvestments: (s.extraInvestments || []).filter(e => e.expenseId !== expItem.id), linkedExpenseId: undefined };
      }));
    }
    if (expItem.linkedLoanId && onLoanItemsChange) {
      onLoanItemsChange(loanItems.map(l => l.id === expItem.linkedLoanId
        ? { ...l, extraPayments: (l.extraPayments || []).filter(p => p.expenseId !== expItem.id), linkedExpenseId: undefined }
        : l
      ));
    }
  }, [sipItems, loanItems, onSipItemsChange, onLoanItemsChange]);

  const removeMonthExpense = useCallback((expId, expItem) => {
    cleanExpenseLinks(expItem);
    updateSelectedRecord(rec => ({ ...rec, expenses: (rec.expenses || []).filter(e => e.id !== expId) }));
  }, [updateSelectedRecord, cleanExpenseLinks]);

  const cycleExpType = useCallback((expId, expList, expItem, effectiveExpensesArg) => {
    const isInv = expItem?.isInvestment ?? false;
    const isLoan = expItem?.isLoanRepayment ?? false;
    let update = {};
    let sipUpdate = null;
    let loanUpdate = null;
    if (!isInv && !isLoan) {
      update = { isInvestment: true, isLoanRepayment: false };
    } else if (isInv) {
      update = { isInvestment: false, isLoanRepayment: true, linkedSipId: undefined };
      if (expItem.linkedSipId && onSipItemsChange) {
        sipUpdate = sipItems.map(s => s.id === expItem.linkedSipId
          ? { ...s, extraInvestments: (s.extraInvestments || []).filter(e => e.expenseId !== expId), linkedExpenseId: undefined }
          : s
        );
      }
      if (linkingExpId === expId) { setLinkingExpId(null); setLinkingExpList(null); }
    } else {
      update = { isInvestment: false, isLoanRepayment: false, linkedLoanId: undefined, linkedLoanPaymentId: undefined };
      if (expItem.linkedLoanId && onLoanItemsChange) {
        loanUpdate = loanItems.map(l => l.id === expItem.linkedLoanId
          ? { ...l, extraPayments: (l.extraPayments || []).filter(p => p.expenseId !== expId), linkedExpenseId: undefined }
          : l
        );
      }
      if (linkingLoanExpId === expId) { setLinkingLoanExpId(null); setLinkingLoanExpList(null); }
    }
    const updater = e => e.id === expId ? { ...e, ...update } : e;
    if (expList === "month") updateSelectedRecord(rec => ({ ...rec, expenses: (rec.expenses ?? expenseItems).map(updater) }));
    else if (expList === "yearly") onYearlyExpensesChange(yearlyExpenses.map(updater));
    else onExpensesChange(expenseItems.map(updater));
    if (sipUpdate) onSipItemsChange(sipUpdate);
    if (loanUpdate) onLoanItemsChange(loanUpdate);
  }, [expenseItems, yearlyExpenses, sipItems, loanItems, linkingExpId, linkingLoanExpId, onSipItemsChange, onLoanItemsChange, onExpensesChange, onYearlyExpensesChange, updateSelectedRecord]);

  const linkToExistingLoan = useCallback((expId, expList, loanId, effectiveExpensesArg) => {
    const lookupArr = expList === "month" ? (effectiveExpensesArg || []) : expList === "yearly" ? yearlyExpenses : expenseItems;
    const expItem = lookupArr.find(e => e.id === expId);
    const loan = loanItems.find(l => l.id === loanId);
    if (!expItem || !loan || !onLoanItemsChange) return;
    // Derive month/year from the expense's actual record month, NOT today.
    // Loan calc.js uses 0-indexed months (curM = totalM % 12) — match that.
    const [linkY, linkM] = selectedMonthId.split("-").map(Number);
    const paymentId = Date.now();
    const entry = { id: paymentId, type: "onetime", amount: expItem.amount, mode: "shorten", month: linkM - 1, year: linkY, expenseId: expId };
    onLoanItemsChange(loanItems.map(l => l.id === loanId
      ? { ...l, extraPayments: [...(l.extraPayments || []), entry], linkedExpenseId: expId }
      : l
    ));
    const updater = e => e.id === expId ? { ...e, linkedLoanId: loanId, linkedLoanPaymentId: paymentId } : e;
    if (expList === "month") updateSelectedRecord(rec => ({ ...rec, expenses: (rec.expenses ?? expenseItems).map(updater) }));
    else if (expList === "yearly") onYearlyExpensesChange(yearlyExpenses.map(updater));
    else onExpensesChange(expenseItems.map(updater));
    setLinkingLoanExpId(null); setLinkingLoanExpList(null);
    onLinkExpense?.(estimateLoanLinkImpact(loan, expItem.amount));
  }, [expenseItems, yearlyExpenses, loanItems, onLoanItemsChange, onExpensesChange, onYearlyExpensesChange, updateSelectedRecord, onLinkExpense, selectedMonthId]);

  const unlinkLoan = useCallback((expId, expList, effectiveExpensesArg) => {
    const lookupArr = expList === "month" ? (effectiveExpensesArg || []) : expList === "yearly" ? yearlyExpenses : expenseItems;
    const expItem = lookupArr.find(e => e.id === expId);
    if (expItem?.linkedLoanId && onLoanItemsChange) {
      onLoanItemsChange(loanItems.map(l => l.id === expItem.linkedLoanId
        ? { ...l, extraPayments: (l.extraPayments || []).filter(p => p.expenseId !== expId), linkedExpenseId: undefined }
        : l
      ));
    }
    const updater = e => e.id === expId ? { ...e, linkedLoanId: undefined, linkedLoanPaymentId: undefined } : e;
    if (expList === "month") updateSelectedRecord(rec => ({ ...rec, expenses: (rec.expenses ?? expenseItems).map(updater) }));
    else if (expList === "yearly") onYearlyExpensesChange(yearlyExpenses.map(updater));
    else onExpensesChange(expenseItems.map(updater));
  }, [expenseItems, yearlyExpenses, loanItems, onLoanItemsChange, onExpensesChange, onYearlyExpensesChange, updateSelectedRecord]);

  // ── Auto-derived extra outflow handlers ──────────────────────────────────
  const removeAutoExtra = useCallback((autoExtra) => {
    if (autoExtra.type === "sip" && onSipItemsChange) {
      onSipItemsChange(sipItems.map(s => {
        if (s.id !== autoExtra.sipId) return s;
        // If the entry was already applied (post-rollover), reverse the
        // baked-in units/lumpsum so the corpus drops back. For unapplied
        // (future-scheduled) entries, just remove from the array.
        const entry = (s.extraInvestments || []).find(e => e.id === autoExtra.entryId);
        let units = s.units || 0, lumpsum = s.lumpsum || 0;
        if (entry?.applied) {
          if (s.schemeCode) units = Math.max(0, units - (entry.units || 0));
          else              lumpsum = Math.max(0, lumpsum - (entry.amount || 0));
        }
        return { ...s, units, lumpsum, extraInvestments: (s.extraInvestments || []).filter(e => e.id !== autoExtra.entryId) };
      }));
    } else if (autoExtra.type === "loan" && onLoanItemsChange) {
      // Loans are amortization-derived — just remove the prepayment entry;
      // the next /api/calc/loan run gives the correct outstanding balance.
      onLoanItemsChange(loanItems.map(l => l.id === autoExtra.loanId
        ? { ...l, extraPayments: (l.extraPayments || []).filter(e => e.id !== autoExtra.entryId) }
        : l
      ));
    }
  }, [sipItems, loanItems, onSipItemsChange, onLoanItemsChange]);

  // ── Buy Stocks from monthly view ──────────────────────────────────────────
  const runBsStockSearch = query => doStockSearch(query, setBsStockSearch, bsStockSearchTimer);

  const addBsStock = useCallback(() => {
    if (!bsPendingStock?.symbol) return;
    const units = parseInt(bsStockUnits, 10) || 0;
    if (!units) return;
    const avgCost = parseFloat(bsStockAvgCost) || undefined;
    const amount  = units * (avgCost || 0);
    const stockId = Date.now();
    if (onHoldingsChange) {
      onHoldingsChange(h => ({ ...h, stocks: [...(h.stocks || []), {
        id: stockId, symbol: bsPendingStock.symbol,
        name: bsPendingStock.name || bsPendingStock.symbol,
        exchange: bsPendingStock.exchange || "", units, avgCostINR: avgCost,
        purchaseDate: selectedMonthId,
      }] }));
    }
    if (amount > 0) {
      updateSelectedRecord(rec => ({
        ...rec,
        stockPurchases: [...(rec.stockPurchases || []), { id: stockId, label: `${bsPendingStock.symbol} ×${units}`, amount }],
      }));
    }
    setBsPendingStock(null); setBsStockUnits(""); setBsStockAvgCost(""); setBsStockSearch(null);
  }, [bsPendingStock, bsStockUnits, bsStockAvgCost, onHoldingsChange, updateSelectedRecord, selectedMonthId]);

  const removeStockPurchase = useCallback((purchaseId) => {
    updateSelectedRecord(rec => ({ ...rec, stockPurchases: (rec.stockPurchases || []).filter(p => p.id !== purchaseId) }));
    if (onHoldingsChange) onHoldingsChange(h => ({ ...h, stocks: (h.stocks || []).filter(s => s.id !== purchaseId) }));
  }, [updateSelectedRecord, onHoldingsChange]);

  const addExtraIncome = useCallback(() => {
    const amt = parseFloat(exIncRawAmt.replace(/,/g, ""));
    if (!exIncLabelInput.trim() || !amt || amt <= 0) return;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    updateSelectedRecord(rec => ({ ...rec, extraIncomes: [...(rec.extraIncomes || []), { id, label: exIncLabelInput.trim(), amount: amt }] }));
    setExIncLabelInput(""); setExIncRawAmt("");
  }, [exIncLabelInput, exIncRawAmt, updateSelectedRecord]);

  const removeExtraIncome = useCallback((id) => {
    updateSelectedRecord(rec => ({ ...rec, extraIncomes: (rec.extraIncomes || []).filter(e => e.id !== id) }));
  }, [updateSelectedRecord]);

  const setMonthOpeningBalance = useCallback(() => {
    const amt = parseFloat(obRaw.replace(/,/g, ""));
    if (isNaN(amt)) return;
    updateSelectedRecord(rec => ({ ...rec, openingBalance: amt }));
    setObRaw(""); setEditOb(false);
  }, [obRaw, updateSelectedRecord]);

  const navigateToMonth = useCallback((newMonthId) => {
    setSelectedMonthId(newMonthId);
    if (newMonthId < effectiveNow) return; // past months have records from rollover; don't auto-mutate

    const newRecord = monthlyRecords.find(r => r.id === newMonthId);
    if (newRecord?.openingBalance != null) return; // already set by user — don't overwrite

    const prevId = prevMonthId(newMonthId);
    const prevRecord = monthlyRecords.find(r => r.id === prevId);
    if (!prevRecord || prevRecord.openingBalance == null) return; // no basis to derive from

    const prevNet = getMonthNet({
      record: prevRecord,
      expenseItems: prevRecord.expenses ?? expenseItems,
      yearlyExpenses, yearlyOtherIncomes, otherIncomes,
      salarySource, salaryBonuses, swpMonthly, mEmi, mSip, epfMonthly, npsMonthly,
    });
    const autoBalance = Math.round(prevRecord.openingBalance + prevNet);

    if (!onMonthlyRecordChange) return;
    const base = newRecord
      ? { ...newRecord, expenses: newRecord.expenses ?? [...expenseItems] }
      : { ...makeEmptyRecord(newMonthId), expenses: [...expenseItems] };
    onMonthlyRecordChange(newRecord
      ? monthlyRecords.map(r => r.id === newMonthId ? { ...base, openingBalance: autoBalance } : r)
      : [...monthlyRecords, { ...base, openingBalance: autoBalance }]
    );
  }, [monthlyRecords, expenseItems, yearlyExpenses, yearlyOtherIncomes, otherIncomes, salarySource, salaryBonuses, swpMonthly, mEmi, mSip, epfMonthly, npsMonthly, onMonthlyRecordChange]);

  // ── Month navigator limits ────────────────────────────────────────────────
  // Past navigation only unlocks once real history exists (rollover has occurred).
  const minMonthId = useMemo(() => {
    if (!hasHistory) return effectiveNow;
    const [y, m] = effectiveNow.split("-").map(Number);
    let ny = y, nm = m - 11;
    while (nm <= 0) { nm += 12; ny--; }
    return toMonthId(ny, nm);
  }, [hasHistory, effectiveNow]);
  const maxMonthId = useMemo(() => {
    const [y, m] = effectiveNow.split("-").map(Number);
    let ny = y, nm = m + 11;
    while (nm > 12) { nm -= 12; ny++; }
    return toMonthId(ny, nm);
  }, [effectiveNow]);

  // Reset to current month if selected month is now out of bounds (e.g. after rollover resets history).
  useEffect(() => {
    if (selectedMonthId < minMonthId) setSelectedMonthId(effectiveNow);
  }, [selectedMonthId, minMonthId, effectiveNow]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Per-month balance ─────────────────────────────────────────────────────
  const monthNet = useMemo(() => getMonthNet({
    record: selectedRecord, expenseItems: effectiveExpenses,
    yearlyExpenses, yearlyOtherIncomes, otherIncomes,
    salarySource, salaryBonuses, swpMonthly, mEmi, mSip, epfMonthly, npsMonthly,
  }) + mFdMaturity, [selectedRecord, effectiveExpenses, yearlyExpenses, yearlyOtherIncomes, otherIncomes, salarySource, salaryBonuses, swpMonthly, mEmi, mSip, epfMonthly, npsMonthly, mFdMaturity]);
  const monthOpeningBalance = selectedRecord?.openingBalance ?? null;
  const monthClosingBalance = monthOpeningBalance !== null ? monthOpeningBalance + monthNet : null;

  // ── Auto-cascade closing balance forward whenever a future month is viewed ──
  useEffect(() => {
    if (!onMonthlyRecordChange || (!isFuture && !isCurrentMonth) || monthClosingBalance === null) return;
    let updatedRecords = [...monthlyRecords];
    let prevClosing = monthClosingBalance;
    let mid = nextMonthId(selectedMonthId);
    while (mid <= maxMonthId) {
      const existing = updatedRecords.find(r => r.id === mid);
      const record = existing || makeEmptyRecord(mid);
      const net = getMonthNet({
        record,
        expenseItems: record.expenses ?? expenseItems,
        yearlyExpenses, yearlyOtherIncomes, otherIncomes,
        salarySource, salaryBonuses, swpMonthly, mEmi, mSip, epfMonthly, npsMonthly,
      });
      const newOB = Math.round(prevClosing);
      if (existing) {
        updatedRecords = updatedRecords.map(r => r.id === mid ? { ...r, openingBalance: newOB } : r);
      } else {
        updatedRecords = [...updatedRecords, { ...makeEmptyRecord(mid), expenses: [...expenseItems], openingBalance: newOB }];
      }
      prevClosing = newOB + net;
      mid = nextMonthId(mid);
    }
    onMonthlyRecordChange(updatedRecords);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMonthId, monthClosingBalance]);

  // ── Sync closing balance → "Liquid Cash" in Other Holdings ───────────────
  useEffect(() => {
    if (!onHoldingsChange || isYearly || !isCurrentMonth || monthClosingBalance === null) return;
    const rounded = Math.round(monthClosingBalance);
    if (lastSyncedBalanceRef.current === rounded) return;
    lastSyncedBalanceRef.current = rounded;
    onHoldingsChange(h => {
      const items = h.items || [];
      if (items.some(it => it.id === "__liquid_cash__")) {
        return { ...h, items: items.map(it => it.id === "__liquid_cash__" ? { ...it, amount: rounded } : it) };
      }
      return { ...h, items: [...items, { id: "__liquid_cash__", label: "Liquid Cash", amount: rounded, category: "savings" }] };
    });
  }, [monthClosingBalance, isYearly, isCurrentMonth, onHoldingsChange]);

  return (
    <Card style={{ marginBottom: 8, padding: isMobile ? 16 : 24 }}>
      {/* Header with toggle */}
      <div style={{ marginBottom: 12 }}>
        {/* Title row */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <span style={{ width: 3, height: 20, background: DASH_GRAD, borderRadius: "var(--radius-md)", display: "inline-block", flexShrink: 0 }} />
          <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)" }}>
            {isYearly ? "Yearly Plan" : "Monthly"} Budget Summary
          </span>
        </div>
        {/* Monthly / Yearly pill toggle — own row */}
        <div style={{ display: "flex", background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)", padding: 3, gap: 2, alignSelf: "flex-start", width: "fit-content", marginBottom: !isYearly ? 10 : 0 }}>
          {["monthly", "yearly"].map(v => (
            <button key={v} onClick={() => setView(v)} style={{
              padding: "5px 14px", borderRadius: "var(--radius-md)", border: "none", cursor: "pointer",
              fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)",
              background: view === v ? DASH_GRAD : "transparent",
              color: view === v ? "var(--button-text)" : "var(--text-muted)",
              transition: "all 0.2s",
            }}>
              {v === "monthly" ? "Monthly" : "Yearly Plan"}
            </button>
          ))}
        </div>

        {/* Month navigator (monthly view only) */}
        {!isYearly && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button
                onClick={() => navigateToMonth(prevMonthId(selectedMonthId))}
                disabled={selectedMonthId <= minMonthId}
                style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-sm)", padding: "4px 10px", cursor: selectedMonthId <= minMonthId ? "default" : "pointer", color: "var(--text-muted)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", opacity: selectedMonthId <= minMonthId ? 0.35 : 1 }}><ChevronLeft size={18} /></button>
              <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", minWidth: 130, textAlign: "center" }}>{monthLabel(selectedMonthId)}</span>
              <button
                onClick={() => navigateToMonth(nextMonthId(selectedMonthId))}
                disabled={selectedMonthId >= maxMonthId}
                style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-sm)", padding: "4px 10px", cursor: selectedMonthId >= maxMonthId ? "default" : "pointer", color: "var(--text-muted)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", opacity: selectedMonthId >= maxMonthId ? 0.35 : 1 }}><ChevronRight size={18} /></button>
              {!isCurrentMonth && (
                <button onClick={() => navigateToMonth(effectiveNow)} style={{ background: "transparent", border: "1px solid var(--row-border)", borderRadius: "var(--radius-sm)", padding: "4px 9px", cursor: "pointer", color: "var(--text-muted)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)" }}>Today</button>
              )}
            </div>
            {isFuture && (
              <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", borderRadius: "var(--radius-sm)", padding: "3px 9px", background: "rgba(var(--accent-primary-rgb),0.08)", color: "var(--color-green)", border: "1px solid rgba(var(--accent-primary-rgb),0.2)" }}>Projected</span>
            )}
            {isPastMonth && (
              <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", borderRadius: "var(--radius-sm)", padding: "3px 9px", background: "rgba(var(--color-orange-rgb),0.1)", color: "var(--color-orange)", border: "1px solid rgba(var(--color-orange-rgb),0.2)" }}>History</span>
            )}
            {isAdmin && selectedMonthId > effectiveNow && (
              <button
                onClick={() => onRolloverTo && onRolloverTo(selectedMonthId)}
                title="Simulate this month as current — triggers rollover from your last confirmed month"
                style={{ padding: "3px 9px", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", borderRadius: "var(--radius-sm)", border: "1px solid rgba(var(--accent-primary-rgb),0.25)", background: "rgba(var(--accent-primary-rgb),0.07)", color: "var(--color-green)", cursor: "pointer", whiteSpace: "nowrap" }}>
                <CalendarPlus size={11} style={{ flexShrink: 0 }} /> Rollover to {monthLabel(selectedMonthId)}
              </button>
            )}
          </div>
        )}

      </div>

      {/* Past month — historical read-only view with editable extra items */}
      {isPastMonth && (
        <div style={{ paddingTop: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, background: "rgba(var(--color-orange-rgb),0.06)", border: "1px solid rgba(var(--color-orange-rgb),0.2)", borderRadius: "var(--radius-md)", padding: "10px 14px", marginBottom: 16, fontSize: "var(--fs-subtext)" }}>
            <Layers size={15} style={{ flexShrink: 0, color: "var(--color-orange)" }} />
            <span style={{ color: "var(--text-secondary)", flex: 1, lineHeight: 1.5 }}>Historical record — only extra income and expense items can be edited here. These are for reference only and do not affect any calculations.</span>
          </div>

          {/* ── Read-only income snapshot ─────────────────────────────────── */}
          {(() => {
            const histSalary      = selectedRecord?.salarySnap ?? salarySource;
            const histOtherIncs   = selectedRecord?.otherIncomesSnap ?? otherIncomes;
            const histSwp         = selectedRecord?.swpSnap ?? swpItems.filter(i => isActiveInMonth(i, selectedMonthId)).map(i => ({ name: i.name, amount: i.monthlyWithdrawal }));
            const histEpf         = selectedRecord?.epfSnap ?? epfMonthly;
            const histNps         = selectedRecord?.npsSnap ?? npsMonthly;
            const hasIncome = histSalary || histOtherIncs.length > 0 || histSwp.length > 0 || histEpf > 0 || histNps > 0;
            if (!hasIncome) return null;
            let firstDone = false;
            const first = () => { if (firstDone) return false; firstDone = true; return true; };
            return (
              <div style={{ marginBottom: 16, background: "rgba(var(--accent-primary-rgb),0.04)", border: "1px solid rgba(var(--accent-primary-rgb),0.15)", borderRadius: "var(--radius-md)", padding: "10px 14px" }}>
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 }}>Income</div>
                {histSalary    && <KVRow first={first()} label={histSalary.label}                    value={cur(histSalary.amount)} col={C_GRN} />}
                {histSwp.map(s  => <KVRow key={s.name} first={first()} label={`${s.name} (SWP)`}    value={cur(s.amount)}          col={C_GRN} />)}
                {histEpf > 0   && <KVRow first={first()} label="EPF (Emp + Employer)"               value={cur(histEpf)}           col="var(--color-teal)" />}
                {histNps > 0   && <KVRow first={first()} label="NPS (Emp + Employer)"               value={cur(histNps)}           col={C_BLUE} />}
                {histOtherIncs.map(inc => <KVRow key={inc.id} first={first()} label={inc.label}     value={cur(inc.amount)}        col={C_GRN} />)}
              </div>
            );
          })()}

          {/* ── Read-only expense snapshot ────────────────────────────────── */}
          {(() => {
            const histSips      = selectedRecord?.sipSnap ?? activeSipItems.map(i => ({ name: i.name, amount: i.monthlySIP }));
            const histEmis      = selectedRecord?.emiSnap ?? activeLoansForMonth.map((r, i) => ({ name: loanItems[i]?.name ?? "Loan", emi: Math.round(r.emi) })).filter(x => x.emi > 0);
            const histEpf       = selectedRecord?.epfSnap ?? epfMonthly;
            const histNps       = selectedRecord?.npsSnap ?? npsMonthly;
            const snapExpenses  = selectedRecord?.expenses || [];
            const extraExps     = selectedRecord?.extraExpenses || [];
            const hasSnap = histSips.length > 0 || histEmis.length > 0 || histEpf > 0 || histNps > 0 || snapExpenses.length > 0 || extraExps.length > 0;
            if (!hasSnap) return null;
            let firstDone = false;
            const first = () => { if (firstDone) return false; firstDone = true; return true; };
            return (
              <div style={{ marginBottom: 16, background: "rgba(var(--color-orange-rgb),0.04)", border: "1px solid rgba(var(--color-orange-rgb),0.15)", borderRadius: "var(--radius-md)", padding: "10px 14px" }}>
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 }}>Expenses</div>
                {histSips.map(s  => <KVRow key={s.name} first={first()} label={`${s.name} (SIP)`}  value={cur(s.amount)} col="var(--color-green)" />)}
                {histEmis.map(s  => <KVRow key={s.name} first={first()} label={`${s.name} (EMI)`}  value={cur(s.emi)}    col={C_RED}   />)}
                {histEpf > 0     && <KVRow first={first()} label="EPF Investment"                   value={cur(histEpf)}  col="var(--color-teal)" />}
                {histNps > 0     && <KVRow first={first()} label="NPS Investment"                   value={cur(histNps)}  col={C_BLUE} />}
                {snapExpenses.map(e  => <KVRow key={e.id} first={first()} label={e.label}           value={cur(e.amount)} col={C_AMB}   />)}
                {extraExps.map(e     => <KVRow key={e.id} first={first()} label={e.label}           value={cur(e.amount)} col={C_AMB}   />)}
              </div>
            );
          })()}

          {/* ── Editable extra income ─────────────────────────────────────── */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>Add Extra Income</div>
            {(selectedRecord?.extraIncomes || []).map(e => (
              <div key={e.id} style={{ display: "flex", flexDirection: isMobile ? "column" : "row", alignItems: isMobile ? "flex-start" : "center", gap: isMobile ? 3 : 8, background: "rgba(var(--accent-primary-rgb),0.06)", border: "1px solid rgba(var(--accent-primary-rgb),0.2)", borderRadius: "var(--radius-md)", padding: "6px 10px", marginBottom: 4 }}>
                <span style={{ flex: 1, color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>{e.label}</span>
                <div style={{ display: "flex", alignItems: "center", gap: 8, alignSelf: isMobile ? "flex-end" : "auto" }}>
                  <span style={{ color: C_GRN, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>+{cur(e.amount)}</span>
                  <RemovePill onClick={() => removeExtraIncome(e.id)} />
                </div>
              </div>
            ))}
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
              <input value={exIncLabelInput} onChange={e => setExIncLabelInput(e.target.value)} onKeyDown={e => e.key === "Enter" && addExtraIncome()} placeholder="Income label" style={{ flex: "2 1 110px", background: "var(--input-bg)", border: "1.5px solid rgba(var(--accent-primary-rgb),0.3)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "7px 10px", outline: "none" }} />
              <input value={exIncRawAmt} onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setExIncRawAmt(s ? fmtINR(s) : ""); }} onKeyDown={e => e.key === "Enter" && addExtraIncome()} placeholder="₹ Amount" inputMode="numeric" style={{ flex: "1 1 80px", background: "var(--input-bg)", border: "1.5px solid rgba(var(--accent-primary-rgb),0.3)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "7px 10px", outline: "none" }} />
              <PrimaryButton onClick={addExtraIncome} size="sm">+ Income</PrimaryButton>
            </div>
          </div>

          {/* ── Editable extra expenses ───────────────────────────────────── */}
          <div>
            <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>Add Extra Expense</div>
            {(selectedRecord?.extraExpenses || []).map(e => (
              <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(var(--color-orange-rgb),0.06)", border: "1px solid rgba(var(--color-orange-rgb),0.2)", borderRadius: "var(--radius-md)", padding: "6px 10px", marginBottom: 4 }}>
                <span style={{ flex: 1, color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>{e.label}</span>
                <span style={{ color: C_AMB, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>−{cur(e.amount)}</span>
                <RemovePill onClick={() => updateSelectedRecord(rec => ({ ...rec, extraExpenses: (rec.extraExpenses || []).filter(x => x.id !== e.id) }))} />
              </div>
            ))}
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
              <input value={pastExpLabel} onChange={e => setPastExpLabel(e.target.value)} onKeyDown={e => { if (e.key !== "Enter") return; const amt = parseFloat(pastExpRawAmt.replace(/,/g, "")); if (!pastExpLabel.trim() || !(amt > 0)) return; updateSelectedRecord(rec => ({ ...rec, extraExpenses: [...(rec.extraExpenses || []), { id: Date.now(), label: pastExpLabel.trim(), amount: amt }] })); setPastExpLabel(""); setPastExpRawAmt(""); }} placeholder="Expense label" style={{ flex: "2 1 110px", background: "var(--input-bg)", border: "1.5px solid rgba(var(--color-orange-rgb),0.3)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "7px 10px", outline: "none" }} />
              <input value={pastExpRawAmt} onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setPastExpRawAmt(s ? fmtINR(s) : ""); }} onKeyDown={e => { if (e.key !== "Enter") return; const amt = parseFloat(pastExpRawAmt.replace(/,/g, "")); if (!pastExpLabel.trim() || !(amt > 0)) return; updateSelectedRecord(rec => ({ ...rec, extraExpenses: [...(rec.extraExpenses || []), { id: Date.now(), label: pastExpLabel.trim(), amount: amt }] })); setPastExpLabel(""); setPastExpRawAmt(""); }} placeholder="₹ Amount" inputMode="numeric" style={{ flex: "1 1 80px", background: "var(--input-bg)", border: "1.5px solid rgba(var(--color-orange-rgb),0.3)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "7px 10px", outline: "none" }} />
              <PrimaryButton onClick={() => { const amt = parseFloat(pastExpRawAmt.replace(/,/g, "")); if (!pastExpLabel.trim() || !(amt > 0)) return; updateSelectedRecord(rec => ({ ...rec, extraExpenses: [...(rec.extraExpenses || []), { id: Date.now(), label: pastExpLabel.trim(), amount: amt }] })); setPastExpLabel(""); setPastExpRawAmt(""); }} size="sm">+ Expense</PrimaryButton>
            </div>
          </div>
        </div>
      )}
      {!isPastMonth && <>
      {/* "Set balance" prompt */}
      {!isYearly && monthOpeningBalance === null && !editOb && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, background: "rgba(var(--accent-primary-rgb),0.06)", border: "1px solid rgba(var(--accent-primary-rgb),0.18)", borderRadius: "var(--radius-md)", padding: "10px 14px", marginBottom: 16, fontSize: "var(--fs-subtext)" }}>
          <span style={{ color: "var(--text-secondary)", flex: 1, lineHeight: 1.4 }}>Set an opening balance for {monthLabel(selectedMonthId)} to track closing balance.</span>
          <PrimaryButton onClick={() => setEditOb(true)} size="sm">Set Balance</PrimaryButton>
        </div>
      )}
      {/* Edit opening balance form */}
      {!isYearly && editOb && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", background: "rgba(var(--accent-primary-rgb),0.06)", border: "1px solid rgba(var(--accent-primary-rgb),0.2)", borderRadius: "var(--radius-md)", padding: "10px 14px", marginBottom: 16, flexWrap: "wrap" }}>
          <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", flexShrink: 0 }}>Opening balance · {monthLabel(selectedMonthId)}:</span>
          <input
            autoFocus value={obRaw}
            onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || s === "-" || /^-?\d+(\.\d{0,2})?$/.test(s)) setObRaw(s === "-" ? "-" : s ? (s.startsWith("-") ? "-" + fmtINR(s.slice(1)) : fmtINR(s)) : ""); }}
            onKeyDown={e => e.key === "Enter" && setMonthOpeningBalance()}
            placeholder="₹ Opening balance"
            inputMode="decimal"
            style={{ flex: "1 1 140px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "8px 10px", outline: "none" }}
          />
          <PrimaryButton onClick={setMonthOpeningBalance}>Save</PrimaryButton>
          <SecondaryButton onClick={() => { setEditOb(false); setObRaw(""); }}>Cancel</SecondaryButton>
        </div>
      )}

      {/* Hero: balances primary when present, surplus primary otherwise */}
      {!isYearly && <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start", marginBottom: 20 }}>
        {!isYearly && monthOpeningBalance !== null && monthClosingBalance !== null ? (
          // ── Balance mode: opening/closing are the hero ──────────────────────
          (() => {
            const obStr = lakh(Math.round(monthOpeningBalance));
            const cbStr = lakh(Math.round(monthClosingBalance));
            const maxLen = Math.max(obStr.length, cbStr.length);
            const balFontSize = maxLen > 10 ? "var(--fs-subheading)" : maxLen > 8 ? "var(--fs-heading)" : "var(--fs-display)";
            return (
          <div style={{ display: "flex", alignItems: "center", gap: isMobile ? 10 : 16, flex: "1 1 280px", flexWrap: "nowrap" }}>
            <div style={{ flexShrink: 1, minWidth: 0 }}>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 3 }}>Opening Balance</div>
              <div style={{ fontWeight: "var(--fw-bold)", fontSize: balFontSize, lineHeight: 1, color: "var(--text-primary)", whiteSpace: "nowrap" }}>{obStr}</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, flexShrink: 0, textAlign: "center" }}>
              <div style={{ color: hasSurplus ? C_GRN : C_RED, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", lineHeight: 1 }}>
                {hasSurplus ? "+" : "−"}{lakh(Math.abs(netSurplus))}
              </div>
            </div>
            <div style={{ textAlign: "right", flexShrink: 1, minWidth: 0 }}>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 3 }}>Closing Balance</div>
              <div style={{ fontWeight: "var(--fw-bold)", fontSize: balFontSize, lineHeight: 1, color: monthClosingBalance >= monthOpeningBalance ? C_GRN : C_RED, whiteSpace: "nowrap" }}>{cbStr}</div>
            </div>
            <button onClick={() => setEditOb(true)} title="Edit opening balance" style={{ background: "transparent", border: "1px solid var(--row-border)", borderRadius: "var(--radius-sm)", padding: "4px 8px", cursor: "pointer", color: "var(--text-muted)", fontSize: "var(--fs-text)", alignSelf: "center" }}><Pencil size={18} /></button>
          </div>
            );
          })()
        ) : (
          // ── Surplus mode: surplus is the hero ──────────────────────────────
          <div style={{ minWidth: 160 }}>
            <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>
              Net {isYearly ? "Yearly" : "Monthly"} {hasSurplus ? "Surplus" : "Deficit"}
            </div>
            <div style={{ color: hasSurplus ? C_GRN : C_RED, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)", lineHeight: 1, marginBottom: 4 }}>
              {hasSurplus ? "+" : "−"}{lakh(Math.abs(netSurplus))}
            </div>
            <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>
              In {lakh(totalInflow)} · Out {lakh(totalOutflow)}
            </div>
          </div>
        )}
        {/* Ratio chips — always shown */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {savingsRate !== null && (
            <div style={{ background: "var(--card-bg-subtle)", border: `1px solid ${savingsRate >= 20 ? C_GRN + "44" : savingsRate >= 10 ? C_AMB + "44" : C_RED + "44"}`, borderRadius: "var(--radius-md)", padding: "7px 13px", textAlign: "center" }}>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 }}>Savings Rate</div>
              <div style={{ color: savingsRate >= 20 ? C_GRN : savingsRate >= 10 ? C_AMB : C_RED, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)" }}>{savingsRate.toFixed(1)}%</div>
            </div>
          )}
          {dtiRatio !== null && (
            <div style={{ background: "var(--card-bg-subtle)", border: `1px solid ${dtiRatio <= 30 ? C_GRN + "44" : dtiRatio <= 40 ? C_AMB + "44" : C_RED + "44"}`, borderRadius: "var(--radius-md)", padding: "7px 13px", textAlign: "center" }}>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 }}>Debt / Income</div>
              <div style={{ color: dtiRatio <= 30 ? C_GRN : dtiRatio <= 40 ? C_AMB : C_RED, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)" }}>{dtiRatio.toFixed(1)}%</div>
            </div>
          )}
          {investRate !== null && (
            <div style={{ background: "var(--card-bg-subtle)", border: `1px solid ${investRate >= 15 ? C_GRN + "44" : C_AMB + "44"}`, borderRadius: "var(--radius-md)", padding: "7px 13px", textAlign: "center" }}>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 }}>Investment Rate</div>
              <div style={{ color: investRate >= 15 ? C_GRN : C_AMB, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)" }}>{investRate.toFixed(1)}%</div>
            </div>
          )}
        </div>
      </div>}


      {/* Allocation bar */}
      {!isYearly && barSegs.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", height: 10, borderRadius: "var(--radius-md)", overflow: "hidden", gap: 2 }}>
            {barSegs.map(s => (
              <div key={s.key} style={{ width: `${(s.pct * 100).toFixed(2)}%`, background: s.col, transition: "width 0.4s" }} />
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px 8px", marginTop: 7 }}>
            {barSegs.map(s => (
              <span key={s.key} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: "var(--fs-subtext)", color: "var(--text-muted)" }}>
                <span style={{ width: 7, height: 7, borderRadius: "50%", background: s.col, display: "inline-block", flexShrink: 0 }} />
                {s.key} {(s.pct * 100).toFixed(0)}%
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Inflow / Outflow grid */}
      {!isYearly && <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 16px", marginBottom: 20 }}>
        {/* Inflows */}
        <div style={{ borderLeft: `2px solid ${C_GRN}`, paddingLeft: 8 }}>
          <div onClick={() => toggleFlowsOpen()} style={{ display: "flex", alignItems: "center", cursor: "pointer", userSelect: "none", padding: "4px 0", marginBottom: flowsOpen ? 6 : 0 }}>
            <span style={{ flex: 1, color: "var(--text-secondary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5 }}>Inflows</span>
            <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)" }}>{flowsOpen ? <ChevronUp size="13"/> : <ChevronDown size="13"/>}</span>
          </div>
          {flowsOpen && <>
          {salarySource
            ? <>
              <KVRow first label={salarySource.label} value={lakh(salarySource.amount * mult)} col={C_GRN} />
              {isYearly && salarySource.netBonus > 0 && <KVRow label="Net Annual Bonus" value={lakh(salarySource.netBonus)} col={C_GRN} />}
            </>
            : <div style={{ color: "var(--text-faint)", fontSize: "var(--fs-subtext)", fontStyle: "italic", padding: "4px 0 6px" }}>No salary saved yet</div>
          }
          {epfMonthly > 0 && <KVRow label="EPF (Emp + Employer)" value={lakh(epfMonthly * mult)} col="var(--color-teal)" />}
          {npsMonthly > 0 && <KVRow label="NPS (Emp + Employer)" value={lakh(npsMonthly * mult)} col={C_BLUE} />}
          {swpMonthly > 0 && <KVRow label={`SWP ×${activeSwpItems.length}`} value={lakh(swpMonthly * mult)} col={C_GRN} />}
          {otherIncomes.map(e => <KVRow key={e.id} label={e.label} value={lakh(e.amount * mult)} col="var(--color-teal)" />)}
          {isYearly && yearlyOtherIncomes.map(e => <KVRow key={e.id} label={e.label} value={lakh(e.amount)} col="var(--color-teal)" />)}
          {!isYearly && mYearlyIncApplied > 0 && <KVRow label="Yearly event income" value={lakh(mYearlyIncApplied)} col="var(--color-teal)" />}
          {!isYearly && mBonusApplied > 0 && <KVRow label="Salary bonus (net)" value={lakh(mBonusApplied)} col="var(--color-green)" />}
          {!isYearly && mExtraInc > 0 && <KVRow label="Extra income" value={lakh(mExtraInc)} col="var(--color-teal)" />}
          {!isYearly && mFdMaturity > 0 && <KVRow label={`FD Maturity ×${derivedFdMaturities.length}`} value={lakh(mFdMaturity)} col="var(--color-blue)" />}
          {!isYearly && mWithdrawal > 0 && <KVRow label={`Fund Redemption ×${derivedMonthWithdrawals.length}`} value={lakh(mWithdrawal)} col="var(--color-cyan)" />}
          {!isYearly && mPolicyPayout > 0 && <KVRow label="Policy Payout" value={lakh(mPolicyPayout)} col={C_PURPLE} />}
          <div style={{ borderTop: "1.5px solid var(--row-border)", marginTop: 6, paddingTop: 6, display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>Total</span>
            <span style={{ color: C_GRN, fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)" }}>{lakh(totalInflow)}</span>
          </div>
          </>}
        </div>
        {/* Outflows */}
        <div style={{ borderLeft: `2px solid ${C_RED}`, paddingLeft: 8 }}>
          <div onClick={() => toggleFlowsOpen()} style={{ display: "flex", alignItems: "center", cursor: "pointer", userSelect: "none", padding: "4px 0", marginBottom: flowsOpen ? 6 : 0 }}>
            <span style={{ flex: 1, color: "var(--text-secondary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5 }}>Outflows</span>
            <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)" }}>{flowsOpen ? <ChevronUp size="13"/> : <ChevronDown size="13"/>}</span>
          </div>
          {flowsOpen && <>
          {mEmi > 0            && <KVRow first                                                                                                                          label={`EMI ×${activeLoansForMonth.length}`}     value={lakh(mEmi * mult)}       col={C_RED}     />}
          {mSip > 0            && <KVRow first={mEmi === 0}                                                                                                           label={`SIP ×${activeSipItems.length}`}         value={lakh(mSip * mult)}       col="var(--color-green)"   />}
          {epfMonthly > 0      && <KVRow first={mEmi === 0 && mSip === 0}                                                                                                                                              label="EPF Investment"                          value={lakh(epfMonthly * mult)} col="var(--color-teal)"       />}
          {npsMonthly > 0      && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0}                                                                                                                              label="NPS Investment"                          value={lakh(npsMonthly * mult)} col={C_BLUE}                  />}
          {mInvest > 0         && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0 && npsMonthly === 0}                                                                                                          label={`Investments ×${mInvestCount}`}          value={lakh(mInvest * mult)}    col="var(--color-blue)"       />}
          {mLoanRepay > 0      && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0 && npsMonthly === 0 && mInvest === 0}                                                                                         label={`Loan Repayments ×${mLoanRepayCount}`}   value={lakh(mLoanRepay * mult)} col="var(--color-orange-alt)" />}
          {mNonInvest > 0      && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0 && npsMonthly === 0 && mInvest === 0 && mLoanRepay === 0}                                                                    label={`Expenses ×${mNonInvestCount}`}          value={lakh(mNonInvest * mult)} col={C_AMB}                   />}
          {isYearly && yInvest > 0      && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0 && npsMonthly === 0 && mInvest === 0 && mLoanRepay === 0 && mNonInvest === 0}                                       label={`One-time Invst. ×${yInvestCount}`}      value={lakh(yInvest)}           col="var(--color-blue)"       />}
          {isYearly && yLoanRepay > 0   && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0 && npsMonthly === 0 && mInvest === 0 && mLoanRepay === 0 && mNonInvest === 0 && yInvest === 0}                      label={`One-time Repay. ×${yLoanRepayCount}`}  value={lakh(yLoanRepay)}        col="var(--color-orange-alt)" />}
          {isYearly && yNonInvest > 0   && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0 && npsMonthly === 0 && mInvest === 0 && mLoanRepay === 0 && mNonInvest === 0 && yInvest === 0 && yLoanRepay === 0}  label={`One-time ×${yNonInvestCount}`}         value={lakh(yNonInvest)}        col="var(--accent-danger)"    />}
          {!isYearly && mYearlyExpApplied > 0 && <KVRow label="Yearly event expense"  value={lakh(mYearlyExpApplied)} col="var(--accent-danger)" />}
          {!isYearly && mExtraExp > 0          && <KVRow label="Extra expenses"        value={lakh(mExtraExp)}         col={C_AMB}   />}
          {!isYearly && mStockPurchases > 0    && <KVRow label={`Stock Purchases ×${(selectedRecord?.stockPurchases || []).length}`} value={lakh(mStockPurchases)} col="var(--color-orange-alt)" />}
          {!isYearly && mPolicyPremium > 0     && <KVRow label={`Policy ×${activePolicyForMonth.length}`} value={lakh(mPolicyPremium)} col={C_PURPLE} />}
          {mEmi === 0 && mSip === 0 && epfMonthly === 0 && npsMonthly === 0 && mInvest === 0 && mLoanRepay === 0 && mNonInvest === 0 && mExtraExp === 0 && mStockPurchases === 0 && mPolicyPremium === 0 && mYearlyExpApplied === 0 && (!isYearly || (yInvest === 0 && yLoanRepay === 0 && yNonInvest === 0)) && (
            <div style={{ color: "var(--text-faint)", fontSize: "var(--fs-subtext)", fontStyle: "italic", padding: "4px 0 6px" }}>No outflows yet</div>
          )}
          <div style={{ borderTop: "1.5px solid var(--row-border)", marginTop: 6, paddingTop: 6, display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>Total</span>
            <span style={{ color: C_RED, fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)" }}>{lakh(totalOutflow)}</span>
          </div>
          </>}
        </div>
      </div>}

      {/* Expenses section — per-month in monthly view, one-time + template in yearly view */}
      {!isYearly ? (
        <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 16 }}>
          <div onClick={() => toggleExpOpen()} style={{ display: "flex", alignItems: "center", cursor: "pointer", userSelect: "none", marginBottom: expOpen ? 12 : 4 }}>
            <span style={{ color: "var(--text-secondary)", textTransform: "uppercase", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", letterSpacing: 0.5, flex: 1 }}>
              Expenses · {monthLabel(selectedMonthId)}
              {selectedRecord?.expenses == null && expenseItems.length > 0 && <span style={{ color: "var(--text-faint)", fontWeight: "var(--fw-normal)", marginLeft: 6 }}>(from template)</span>}
            </span>
            <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)" }}>{expOpen ? <ChevronUp size="13"/> : <ChevronDown size="13"/>}</span>
          </div>
          {expOpen && <>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            <input value={labelInput} onChange={e => setLabelInput(e.target.value)} onKeyDown={e => e.key === "Enter" && addMonthExpense()} placeholder="e.g. Rent, Groceries" style={{ flex: "2 1 120px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "8px 10px", outline: "none" }} />
            <input value={rawAmt} onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setRawAmt(s ? fmtINR(s) : ""); }} onKeyDown={e => e.key === "Enter" && addMonthExpense()} placeholder="₹ Amount" inputMode="numeric" style={{ flex: "1 1 90px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "8px 10px", outline: "none" }} />
            <button onClick={() => { setAddAsInvest(p => !p); setAddAsLoanRepay(false); }} title={addAsInvest ? "Will be added as investment" : "Mark as investment"} style={{ flexShrink: 0, padding: "8px 10px", border: `1px solid ${addAsInvest ? "rgba(var(--accent-primary-rgb),0.35)" : "var(--input-border)"}`, borderRadius: "var(--radius-md)", cursor: "pointer", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", background: addAsInvest ? "rgba(var(--accent-primary-rgb),0.12)" : "var(--input-bg)", color: addAsInvest ? "var(--color-green)" : "var(--text-muted)" }}>Invest</button>
            <button onClick={() => { setAddAsLoanRepay(p => !p); setAddAsInvest(false); }} title={addAsLoanRepay ? "Will be added as loan repayment" : "Mark as loan repayment"} style={{ flexShrink: 0, padding: "8px 10px", border: `1px solid ${addAsLoanRepay ? "var(--card-border)" : "var(--input-border)"}`, borderRadius: "var(--radius-md)", cursor: "pointer", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", background: "var(--input-bg)", color: addAsLoanRepay ? "var(--text-secondary)" : "var(--text-muted)" }}>Loan</button>
            <PrimaryButton onClick={addMonthExpense}>+ Add</PrimaryButton>
          </div>
          {effectiveExpenses.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 12 }}>
              {[...effectiveExpenses].reverse().map(e => {
                const isLinking = linkingExpId === e.id && linkingExpList === "month";
                const isLinkingLoan = linkingLoanExpId === e.id && linkingLoanExpList === "month";
                const linkedSip = e.linkedSipId ? sipItems.find(s => s.id === e.linkedSipId) : null;
                const linkedLoan = e.linkedLoanId ? loanItems.find(l => l.id === e.linkedLoanId) : null;
                const eligibleSips = sipItems.filter(s => s.mode !== "fd" && s.mode !== "rd");
                return editingExp?.id === e.id && editingExp?.list === "month" ? (
                  <React.Fragment key={e.id}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--card-bg-subtle)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", padding: "6px 10px" }}>
                      <input value={editingExp.label} onChange={ev => setEditingExp(p => ({ ...p, label: ev.target.value }))} onKeyDown={ev => { if (ev.key === "Enter") saveEditExp(effectiveExpenses); if (ev.key === "Escape") setEditingExp(null); }} autoFocus style={{ flex: 1, background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-sm)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "4px 8px", outline: "none", minWidth: 0 }} />
                      <input value={editingExp.rawAmt} onChange={ev => { const s = ev.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setEditingExp(p => ({ ...p, rawAmt: s ? fmtINR(s) : "" })); }} onKeyDown={ev => { if (ev.key === "Enter") saveEditExp(effectiveExpenses); if (ev.key === "Escape") setEditingExp(null); }} inputMode="numeric" style={{ flex: "0 1 90px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-sm)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "4px 8px", outline: "none" }} />
                      <PrimaryButton onClick={() => saveEditExp(effectiveExpenses)} size="sm" style={{ borderRadius: "var(--radius-sm)", padding: "4px 9px" }}><Check size={18} /></PrimaryButton>
                      <DangerButton onClick={() => setEditingExp(null)} size="sm" style={{ borderRadius: "var(--radius-sm)", padding: "4px 9px" }}><X size={18} /></DangerButton>
                    </div>
                  </React.Fragment>
                ) : (
                  <React.Fragment key={e.id}>
                    {(() => {
                      const tagEl = e._autoExtra ? (
                        <span style={{ flexShrink: 0, padding: "3px 8px", border: `1px solid ${e.isInvestment ? "rgba(var(--accent-primary-rgb),0.35)" : "var(--card-border)"}`, borderRadius: "var(--radius-sm)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", background: e.isInvestment ? "rgba(var(--accent-primary-rgb),0.12)" : "transparent", color: e.isInvestment ? "var(--accent-primary)" : "var(--text-muted)", lineHeight: 1 }}>{e.isInvestment ? "Invest" : "Loan"}</span>
                      ) : (
                        <button onClick={() => cycleExpType(e.id, "month", e, effectiveExpenses)} title={e.isInvestment ? "Investment — click for Loan Repayment" : e.isLoanRepayment ? "Loan Repayment — click to clear" : "Mark as Investment"} style={{ flexShrink: 0, padding: "3px 8px", border: `1px solid ${e.isInvestment ? "rgba(var(--accent-primary-rgb),0.35)" : e.isLoanRepayment ? "var(--card-border)" : "var(--row-border)"}`, borderRadius: "var(--radius-sm)", cursor: "pointer", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", background: e.isInvestment ? "rgba(var(--accent-primary-rgb),0.12)" : "transparent", color: e.isInvestment ? "var(--color-green)" : e.isLoanRepayment ? "var(--text-secondary)" : "var(--text-muted)", lineHeight: 1 }}>{e.isInvestment ? "Invest" : e.isLoanRepayment ? "Loan" : <Circle size={14} />}</button>
                      );
                      const linkEl = e._autoExtra ? (
                        <span style={{ display: "flex", alignItems: "center", gap: 3, background: e.isInvestment ? "rgba(var(--color-green-rgb),0.08)" : "rgba(var(--color-orange-rgb),0.08)", border: `1px solid ${e.isInvestment ? "rgba(var(--color-green-rgb),0.25)" : "rgba(var(--color-orange-rgb),0.25)"}`, borderRadius: "var(--radius-sm)", padding: "3px 7px", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: e.isInvestment ? "var(--color-green)" : "var(--color-orange)", flexShrink: 0 }}>
                          {e._autoExtra.sipName || e._autoExtra.loanName}
                          <button onClick={() => removeAutoExtra(e._autoExtra)} title="Remove extra entry" style={{ background: "none", border: "none", cursor: "pointer", color: e.isInvestment ? "var(--color-green)" : "var(--text-muted)", fontSize: "var(--fs-text)", padding: 0, fontWeight: "var(--fw-bold)", marginLeft: 2, lineHeight: 1 }}><X size={18} /></button>
                        </span>
                      ) : (
                        <>
                          {e.isInvestment && (linkedSip ? (
                            <span style={{ display: "flex", alignItems: "center", gap: 3, background: "rgba(var(--accent-primary-rgb),0.08)", border: "1px solid rgba(var(--accent-primary-rgb),0.25)", borderRadius: "var(--radius-sm)", padding: "3px 7px", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: "var(--color-green)", flexShrink: 0 }}>
                            {linkedSip.name}
                              <button onClick={() => unlinkSip(e.id, "month", effectiveExpenses)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-green)", fontSize: "var(--fs-text)", padding: 0, fontWeight: "var(--fw-bold)", marginLeft: 2, lineHeight: 1 }}><X size={18} /></button>
                            </span>
                          ) : (
                            <button onClick={() => { setLinkingExpId(e.id); setLinkingExpList("month"); }} style={{ flexShrink: 0, padding: "3px 7px", border: "1px solid rgba(var(--color-green-rgb),0.3)", borderRadius: "var(--radius-sm)", cursor: "pointer", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", background: "rgba(var(--color-green-rgb),0.07)", color: "var(--color-green)", lineHeight: 1 }}>Link SIP</button>
                          ))}
                          {e.isLoanRepayment && (linkedLoan ? (
                            <span style={{ display: "flex", alignItems: "center", gap: 3, background: "var(--chip-bg)", border: "1px solid var(--card-border)", borderRadius: "var(--radius-sm)", padding: "3px 7px", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: "var(--text-secondary)", flexShrink: 0 }}>
                            {linkedLoan.name}
                              <button onClick={() => unlinkLoan(e.id, "month", effectiveExpenses)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", fontSize: "var(--fs-text)", padding: 0, fontWeight: "var(--fw-bold)", marginLeft: 2, lineHeight: 1 }}><X size={18} /></button>
                            </span>
                          ) : (
                            <button onClick={() => { setLinkingLoanExpId(e.id); setLinkingLoanExpList("month"); }} style={{ flexShrink: 0, padding: "3px 7px", border: "1px solid var(--card-border)", borderRadius: "var(--radius-sm)", cursor: "pointer", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", background: "transparent", color: "var(--text-muted)", lineHeight: 1 }}>Link Loan</button>
                          ))}
                        </>
                      );
                      const hasLinkRow = e._autoExtra || e.isInvestment || e.isLoanRepayment;
                      return (
                        <div style={{ display: "flex", flexDirection: "column", gap: 4, background: e._autoExtra ? "rgba(var(--accent-primary-rgb),0.04)" : "var(--card-bg-subtle)", border: `1px ${e._autoExtra ? "dashed" : "solid"} ${e._autoExtra ? "rgba(var(--accent-primary-rgb),0.18)" : "var(--row-border)"}`, borderRadius: "var(--radius-md)", padding: "6px 10px" }}>
                          {/* Label wraps freely; controls group stays inline on the right */}
                          <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                            <span style={{ flex: 1, color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", minWidth: 0, wordBreak: "break-word" }}>{e.label}</span>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                              {tagEl}
                              <span style={{ color: e.isInvestment ? "var(--accent-primary)" : "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>{cur(e.amount)}</span>
                              {/* Linked expenses are read-only — edit would create a stale extra
                                  on the instrument side. Removal still works and cascades to
                                  clear the linked instrument's extra entry (cleanExpenseLinks). */}
                              {!(e.linkedSipId || e.linkedLoanId) && (
                                <RenamePill onClick={() => setEditingExp({ id: e.id, label: e.label, rawAmt: fmtINR(String(e.amount)), list: "month", ...(e._autoExtra ? { _autoExtra: e._autoExtra } : {}) })} />
                              )}
                              <RemovePill onClick={() => e._autoExtra ? removeAutoExtra(e._autoExtra) : removeMonthExpense(e.id, e)} />
                            </div>
                          </div>
                          {/* Link chip — only shown when investment/loan type is active */}
                          {hasLinkRow && (
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              {linkEl}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    {isLinking && (
                      <div style={{ background: "rgba(var(--accent-primary-rgb),0.05)", border: "1px solid rgba(var(--accent-primary-rgb),0.18)", borderRadius: "var(--radius-md)", padding: "10px 12px", display: "flex", flexDirection: "column", gap: 8 }}>
                        <span style={{ color: "var(--color-green)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5 }}>Link to investment instrument</span>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                          <select defaultValue="" onChange={ev => ev.target.value && linkToExistingSip(e.id, "month", ev.target.value, effectiveExpenses)} style={{ background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "6px 10px", outline: "none", cursor: "pointer", flex: 1, minWidth: 120 }}>
                            <option value="" style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>Select existing mutual fund SIP…</option>
                            {eligibleSips.map(s => <option key={s.id} value={s.id} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{s.name}</option>)}
                          </select>
                          <button onClick={() => { setLinkingExpId(null); setLinkingExpList(null); }} style={{ flexShrink: 0, background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)", padding: "6px 12px", color: "var(--text-muted)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", cursor: "pointer" }}>Cancel</button>
                        </div>
                        <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>To add a new SIP or SWP, go to the <strong>Instruments</strong> tab first.</span>
                      </div>
                    )}
                    {isLinkingLoan && (
                      <div style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--card-border)", borderRadius: "var(--radius-md)", padding: "10px 12px", display: "flex", flexDirection: "column", gap: 8 }}>
                        <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5 }}>Link to loan</span>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                          <select defaultValue="" onChange={ev => ev.target.value && linkToExistingLoan(e.id, "month", ev.target.value, effectiveExpenses)} style={{ background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "6px 10px", outline: "none", cursor: "pointer", flex: 1, minWidth: 120 }}>
                            <option value="" style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>Select loan…</option>
                            {loanItems.map(l => <option key={l.id} value={l.id} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l.name}</option>)}
                          </select>
                          <button onClick={() => { setLinkingLoanExpId(null); setLinkingLoanExpList(null); }} style={{ flexShrink: 0, background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)", padding: "6px 12px", color: "var(--text-muted)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", cursor: "pointer" }}>Cancel</button>
                        </div>
                        <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>To add a new loan, go to the <strong>Instruments</strong> tab first.</span>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          )}
          </>}
          {/* ── Buy Stocks (current month only) ─────────────────────────── */}
          {isCurrentMonth && <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 16, marginTop: 8 }}>
            <div onClick={() => toggleStocksOpen()} style={{ display: "flex", alignItems: "center", cursor: "pointer", userSelect: "none", marginBottom: stocksOpen ? 12 : 4 }}>
              <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, flex: 1 }}>Buy Stocks / ETFs This Month</span>
              <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)" }}>{stocksOpen ? <ChevronUp size="13"/> : <ChevronDown size="13"/>}</span>
            </div>
            {stocksOpen && (
              <>
                {/* Existing purchases this month */}
                {(selectedRecord?.stockPurchases || []).length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 10 }}>
                    {(selectedRecord.stockPurchases).map(p => (
                      <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)", padding: "6px 10px" }}>
                        <span style={{ flex: 1, color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>{p.label}</span>
                        <span style={{ color: C_RED, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>−{cur(p.amount)}</span>
                        <RemovePill onClick={() => removeStockPurchase(p.id)} />
                      </div>
                    ))}
                  </div>
                )}
                {/* Add stock UI */}
                {!bsPendingStock && !bsStockSearch && (
                  <AddItemButton onClick={() => setBsStockSearch({ query: "", results: [], loading: false })} style={{ marginBottom: 4 }}>
                    + Add Stock / ETF
                  </AddItemButton>
                )}
                {bsStockSearch && !bsPendingStock && (
                  <div style={{ marginBottom: 10 }}>
                    <input autoFocus type="text" placeholder="Search by name or symbol (e.g. INFY, Apple…)"
                      value={bsStockSearch.query}
                      onChange={e => { setBsStockSearch(p => ({ ...p, query: e.target.value })); runBsStockSearch(e.target.value); }}
                      style={{ background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "8px 10px", outline: "none", width: "100%", boxSizing: "border-box", marginBottom: 4 }} />
                    {bsStockSearch.loading && <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", padding: "4px 0" }}>Searching…</div>}
                    {!bsStockSearch.loading && bsStockSearch.results.length > 0 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 3, maxHeight: 180, overflowY: "auto" }}>
                        {bsStockSearch.results.map((r, i) => (
                          <button key={i} onClick={() => setBsPendingStock(r)}
                            style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", cursor: "pointer", fontSize: "var(--fs-text)", padding: "6px 10px", textAlign: "left" }}>
                            <strong>{r.symbol}</strong> · {r.name} {r.exchange ? `(${r.exchange})` : ""}
                          </button>
                        ))}
                      </div>
                    )}
                    <button onClick={() => setBsStockSearch(null)} style={{ marginTop: 4, background: "transparent", border: "none", color: "var(--text-muted)", fontSize: "var(--fs-text)", cursor: "pointer", padding: 0 }}>Cancel</button>
                  </div>
                )}
                {bsPendingStock && (
                  <div style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--card-border)", borderRadius: "var(--radius-md)", marginBottom: 10, padding: "10px 12px" }}>
                    <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", marginBottom: 8 }}>
                      {bsPendingStock.name} <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>({bsPendingStock.symbol}{bsPendingStock.exchange ? ` · ${bsPendingStock.exchange}` : ""})</span>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <div style={{ flex: "1 1 100px" }}>
                        <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 4 }}>Shares held *</div>
                        <input type="number" min="1" placeholder="e.g. 50" value={bsStockUnits} onChange={e => setBsStockUnits(e.target.value)}
                          style={{ background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "8px 10px", outline: "none", width: "100%", boxSizing: "border-box" }} />
                      </div>
                      <div style={{ flex: "1 1 130px" }}>
                        <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 4, display: "flex", alignItems: "center", gap: 6 }}>
                          Avg cost/share ₹ *
                          {bsPriceLoading && <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)", fontSize: "var(--fs-subtext)" }}>Fetching price…</span>}
                          {!bsPriceLoading && bsStockAvgCost && <span style={{ color: "var(--color-green)", fontWeight: "var(--fw-normal)", fontSize: "var(--fs-subtext)" }}>Live · edit if needed</span>}
                        </div>
                        <input type="number" min="0" placeholder={bsPriceLoading ? "Fetching…" : "purchase price"} value={bsStockAvgCost} onChange={e => setBsStockAvgCost(e.target.value)}
                          style={{ background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "8px 10px", outline: "none", width: "100%", boxSizing: "border-box" }} />
                      </div>
                    </div>
                    {bsStockUnits && bsStockAvgCost && +bsStockUnits > 0 && +bsStockAvgCost > 0 && (
                      <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 6 }}>
                        Total outflow: <strong style={{ color: "var(--text-primary)" }}>{cur(+bsStockUnits * +bsStockAvgCost)}</strong>
                      </div>
                    )}
                    <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                      <PrimaryButton onClick={addBsStock} style={{ flex: 1 }}>Add to Portfolio</PrimaryButton>
                      <SecondaryButton onClick={() => { setBsPendingStock(null); setBsStockUnits(""); setBsStockAvgCost(""); setBsStockSearch(null); }}>Cancel</SecondaryButton>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>}
        </div>
      ) : (
        <>
          {/* One-time Yearly Expenses */}
          <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 16 }}>
            <div onClick={() => toggleExpOpen()} style={{ display: "flex", alignItems: "center", cursor: "pointer", userSelect: "none", marginBottom: expOpen ? 6 : 4 }}>
              <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, flex: 1 }}>One-time Yearly Expenses</span>
              <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)" }}>{expOpen ? <ChevronUp size="13"/> : <ChevronDown size="13"/>}</span>
            </div>
            {expOpen && <>
            <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", marginBottom: 12, lineHeight: 1.5 }}>Non-recurring annual costs: insurance premiums, vacations, car service, etc.</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
              <input value={yLabelInput} onChange={e => setYLabelInput(e.target.value)} onKeyDown={e => e.key === "Enter" && addYearlyExpense()} placeholder="e.g. Car Insurance, Vacation" style={{ flex: "2 1 120px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "8px 10px", outline: "none" }} />
              <input value={yRawAmt} onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setYRawAmt(s ? fmtINR(s) : ""); }} onKeyDown={e => e.key === "Enter" && addYearlyExpense()} placeholder="₹ Amount" inputMode="numeric" style={{ flex: "1 1 90px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "8px 10px", outline: "none" }} />
              <PrimaryButton onClick={addYearlyExpense}>+ Add</PrimaryButton>
            </div>
            <InsuranceChips value={yAddInsType} onChange={setYAddInsType} />
            {yearlyExpenses.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 12 }}>
                {[...yearlyExpenses].reverse().map(e => {
                  const isLinking = linkingExpId === e.id && linkingExpList === "yearly";
                  const isLinkingLoan = linkingLoanExpId === e.id && linkingLoanExpList === "yearly";
                  const linkedSip = e.linkedSipId ? sipItems.find(s => s.id === e.linkedSipId) : null;
                  const linkedLoan = e.linkedLoanId ? loanItems.find(l => l.id === e.linkedLoanId) : null;
                  const eligibleSips = sipItems.filter(s => s.mode !== "fd" && s.mode !== "rd");
                  return editingExp?.id === e.id && editingExp?.list === "yearly" ? (
                    <React.Fragment key={e.id}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--card-bg-subtle)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", padding: "6px 10px" }}>
                        <input value={editingExp.label} onChange={ev => setEditingExp(p => ({ ...p, label: ev.target.value }))} onKeyDown={ev => { if (ev.key === "Enter") saveEditExp(); if (ev.key === "Escape") setEditingExp(null); }} autoFocus style={{ flex: 1, background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-sm)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "4px 8px", outline: "none", minWidth: 0 }} />
                        <input value={editingExp.rawAmt} onChange={ev => { const s = ev.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setEditingExp(p => ({ ...p, rawAmt: s ? fmtINR(s) : "" })); }} onKeyDown={ev => { if (ev.key === "Enter") saveEditExp(); if (ev.key === "Escape") setEditingExp(null); }} inputMode="numeric" style={{ flex: "0 1 90px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-sm)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "4px 8px", outline: "none" }} />
                        <PrimaryButton onClick={() => saveEditExp()} size="sm" style={{ borderRadius: "var(--radius-sm)", padding: "4px 9px" }}><Check size={18} /></PrimaryButton>
                        <DangerButton onClick={() => setEditingExp(null)} size="sm" style={{ borderRadius: "var(--radius-sm)", padding: "4px 9px" }}><X size={18} /></DangerButton>
                      </div>
                    </React.Fragment>
                  ) : (
                    <React.Fragment key={e.id}>
                      <div style={{ display: "flex", alignItems: "flex-start", gap: 8, background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)", padding: "6px 10px" }}>
                        <span style={{ flex: 1, color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", minWidth: 0, wordBreak: "break-word" }}>{e.label}</span>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                          {e.insuranceType && <span title={INSURANCE_TYPES.find(t => t.value === e.insuranceType)?.label} style={{ display: "flex", alignItems: "center" }}><ShieldCheck size={12} color="var(--accent-primary)" /></span>}
                          <span style={{ color: "var(--accent-danger)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>{cur(e.amount)}</span>
                          <RenamePill onClick={() => setEditingExp({ id: e.id, label: e.label, rawAmt: fmtINR(String(e.amount)), list: "yearly" })} />
                          <RemovePill onClick={() => { cleanExpenseLinks(e); onYearlyExpensesChange(yearlyExpenses.filter(x => x.id !== e.id)); }} />
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            )}
            </>}
          </div>
          {/* Monthly Recurring Template — used as default for all months */}
          <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 16, marginTop: 8 }}>
            <div onClick={() => toggleTmplOpen()} style={{ display: "flex", alignItems: "center", cursor: "pointer", userSelect: "none", marginBottom: tmplOpen ? 6 : 4 }}>
              <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, flex: 1 }}>Monthly Recurring (Template)</span>
              <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)" }}>{tmplOpen ? <ChevronUp size="13"/> : <ChevronDown size="13"/>}</span>
            </div>
            {tmplOpen && <>
            <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", marginBottom: 12, lineHeight: 1.5 }}>Default recurring expenses for new months. Each month can be customized independently.</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
              <input value={labelInput} onChange={e => setLabelInput(e.target.value)} onKeyDown={e => e.key === "Enter" && addExpense()} placeholder="e.g. Rent, Groceries" style={{ flex: "2 1 120px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "8px 10px", outline: "none" }} />
              <input value={rawAmt} onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setRawAmt(s ? fmtINR(s) : ""); }} onKeyDown={e => e.key === "Enter" && addExpense()} placeholder="₹ Amount" inputMode="numeric" style={{ flex: "1 1 90px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "8px 10px", outline: "none" }} />
              <PrimaryButton onClick={addExpense}>+ Add</PrimaryButton>
            </div>
            <InsuranceChips value={addInsType} onChange={setAddInsType} />
            {expenseItems.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 12 }}>
                {[...expenseItems].reverse().map(e => {
                  const isLinking = linkingExpId === e.id && linkingExpList === "template";
                  const isLinkingLoan = linkingLoanExpId === e.id && linkingLoanExpList === "template";
                  const linkedSip = e.linkedSipId ? sipItems.find(s => s.id === e.linkedSipId) : null;
                  const linkedLoan = e.linkedLoanId ? loanItems.find(l => l.id === e.linkedLoanId) : null;
                  const eligibleSips = sipItems.filter(s => s.mode !== "fd" && s.mode !== "rd");
                  return editingExp?.id === e.id && editingExp?.list === "template" ? (
                    <React.Fragment key={e.id}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--card-bg-subtle)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", padding: "6px 10px" }}>
                        <input value={editingExp.label} onChange={ev => setEditingExp(p => ({ ...p, label: ev.target.value }))} onKeyDown={ev => { if (ev.key === "Enter") saveEditExp(); if (ev.key === "Escape") setEditingExp(null); }} autoFocus style={{ flex: 1, background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-sm)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "4px 8px", outline: "none", minWidth: 0 }} />
                        <input value={editingExp.rawAmt} onChange={ev => { const s = ev.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setEditingExp(p => ({ ...p, rawAmt: s ? fmtINR(s) : "" })); }} onKeyDown={ev => { if (ev.key === "Enter") saveEditExp(); if (ev.key === "Escape") setEditingExp(null); }} inputMode="numeric" style={{ flex: "0 1 90px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-sm)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "4px 8px", outline: "none" }} />
                        <PrimaryButton onClick={() => saveEditExp()} size="sm" style={{ borderRadius: "var(--radius-sm)", padding: "4px 9px" }}><Check size={18} /></PrimaryButton>
                        <DangerButton onClick={() => setEditingExp(null)} size="sm" style={{ borderRadius: "var(--radius-sm)", padding: "4px 9px" }}><X size={18} /></DangerButton>
                      </div>
                    </React.Fragment>
                  ) : (
                    <React.Fragment key={e.id}>
                      <div style={{ display: "flex", alignItems: "flex-start", gap: 8, background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)", padding: "6px 10px" }}>
                        <span style={{ flex: 1, color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", minWidth: 0, wordBreak: "break-word" }}>{e.label}</span>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                          <span style={{ color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>{cur(e.amount)}</span>
                          <RenamePill onClick={() => setEditingExp({ id: e.id, label: e.label, rawAmt: fmtINR(String(e.amount)), list: "template" })} />
                          <RemovePill onClick={() => { cleanExpenseLinks(e); onExpensesChange(expenseItems.filter(x => x.id !== e.id)); }} />
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            )}
            </>}
          </div>

        </>
      )}

      {/* Other Income section — Yearly one-time (monthly recurring managed in Yearly tab) */}
      {isYearly && (
        <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 16, marginTop: 8 }}>
          <div onClick={() => toggleIncOpen()} style={{ display: "flex", alignItems: "center", cursor: "pointer", userSelect: "none", marginBottom: incOpen ? 6 : 4 }}>
            <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, flex: 1 }}>Other Yearly Income</span>
            <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)" }}>{incOpen ? <ChevronUp size="13"/> : <ChevronDown size="13"/>}</span>
          </div>
          {incOpen && <>
          <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", marginBottom: 12, lineHeight: 1.5 }}>
            One-time or annual income: bonuses, dividends, maturity proceeds, gifts, etc.
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            <input
              value={yIncLabelInput}
              onChange={e => setYIncLabelInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && addYearlyOtherIncome()}
              placeholder="e.g. Bonus, Dividends, Maturity"
              style={{ flex: "2 1 120px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "8px 10px", outline: "none" }}
            />
            <input
              value={yIncRawAmt}
              onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setYIncRawAmt(s ? fmtINR(s) : ""); }}
              onKeyDown={e => e.key === "Enter" && addYearlyOtherIncome()}
              placeholder="₹ Amount"
              inputMode="numeric"
              style={{ flex: "1 1 90px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "8px 10px", outline: "none" }}
            />
            <button
              onClick={addYearlyOtherIncome}
              style={{ flexShrink: 0, background: DASH_GRAD, border: "none", borderRadius: "var(--radius-md)", padding: "8px 16px", color: "var(--button-text)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", cursor: "pointer" }}
            >+ Add</button>
          </div>
          {yearlyOtherIncomes.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 12 }}>
              {[...yearlyOtherIncomes].reverse().map(e => (
                <div key={e.id} style={{ display: "flex", alignItems: "flex-start", gap: 8, background: "rgba(var(--accent-primary-rgb),0.04)", border: "1px solid rgba(var(--accent-primary-rgb),0.15)", borderRadius: "var(--radius-md)", padding: "6px 10px" }}>
                  <span style={{ flex: 1, color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", minWidth: 0, wordBreak: "break-word" }}>{e.label}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                    <span style={{ color: C_GRN, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>{cur(e.amount)}</span>
                    <RemovePill onClick={() => onYearlyOtherIncomesChange(yearlyOtherIncomes.filter(x => x.id !== e.id))} />
                  </div>
                </div>
              ))}
            </div>
          )}
          </>}
        </div>
      )}

      {/* ── Yearly Events section ─────────────────────────────────────────── */}
      {!isYearly && (
        <>
          {/* Yearly Events This Month */}
          {(yearlyExpenses.length > 0 || yearlyOtherIncomes.length > 0 || salaryBonuses.some(b => b.fiscalMonth == null)) && (
            <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 16, marginTop: 8, marginBottom: 0 }}>
              <div onClick={() => toggleEventsOpen()} style={{ display: "flex", alignItems: "center", cursor: "pointer", userSelect: "none", marginBottom: eventsOpen ? 12 : 4 }}>
                <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, flex: 1 }}>Yearly Events This Month</span>
                <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)" }}>{eventsOpen ? <ChevronUp size="13"/> : <ChevronDown size="13"/>}</span>
              </div>
                {eventsOpen && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    {yearlyExpenses.map(e => {
                      const checked = (selectedRecord?.yearlyExpensesApplied || []).includes(e.id);
                      return (
                        <div key={e.id} onClick={() => toggleYearlyExpense(e.id, false)} style={{ display: "flex", alignItems: "flex-start", gap: 10, background: checked ? "rgba(var(--accent-danger-rgb),0.06)" : "var(--card-bg-subtle)", border: `1px solid ${checked ? "rgba(var(--accent-danger-rgb),0.25)" : "var(--row-border)"}`, borderRadius: "var(--radius-md)", padding: "7px 10px", cursor: "pointer" }}>
                          <div style={{ width: 16, height: 16, borderRadius: "var(--radius-sm)", border: `2px solid ${checked ? "var(--accent-danger)" : "var(--row-border)"}`, background: checked ? "var(--accent-danger)" : "transparent", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", marginTop: 1 }}>
                            {checked && <span style={{ color: "var(--button-text)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}><Check size={13} /></span>}
                          </div>
                          <span style={{ flex: 1, color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", wordBreak: "break-word" }}>{e.label}</span>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                            <span style={{ color: e.isInvestment ? "var(--color-green)" : "var(--accent-danger)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>{cur(e.amount)}</span>
                            <span style={{ color: "var(--text-faint)", fontSize: "var(--fs-subtext)", display: "inline-flex", alignItems: "center", gap: 2 }}><ArrowDown size={10} /> Expense</span>
                          </div>
                        </div>
                      );
                    })}
                    {yearlyOtherIncomes.map(e => {
                      const checked = (selectedRecord?.yearlyIncomesApplied || []).includes(e.id);
                      return (
                        <div key={e.id} onClick={() => toggleYearlyExpense(e.id, true)} style={{ display: "flex", alignItems: "flex-start", gap: 10, background: checked ? "rgba(var(--accent-primary-rgb),0.06)" : "var(--card-bg-subtle)", border: `1px solid ${checked ? "rgba(var(--accent-primary-rgb),0.25)" : "var(--row-border)"}`, borderRadius: "var(--radius-md)", padding: "7px 10px", cursor: "pointer" }}>
                          <div style={{ width: 16, height: 16, borderRadius: "var(--radius-sm)", border: `2px solid ${checked ? "var(--accent-primary)" : "var(--row-border)"}`, background: checked ? "var(--accent-primary)" : "transparent", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", marginTop: 1 }}>
                            {checked && <span style={{ color: "var(--button-text)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}><Check size={13} /></span>}
                          </div>
                          <span style={{ flex: 1, color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", wordBreak: "break-word" }}>{e.label}</span>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                            <span style={{ color: C_GRN, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>{cur(e.amount)}</span>
                            <span style={{ color: "var(--text-faint)", fontSize: "var(--fs-subtext)", display: "inline-flex", alignItems: "center", gap: 2 }}><ArrowUp size={10} /> Income</span>
                          </div>
                        </div>
                      );
                    })}
                    {salaryBonuses.filter(b => b.fiscalMonth == null).map(b => {
                      const checked = (selectedRecord?.bonusesApplied || []).includes(b.id);
                      return (
                        <div key={b.id} onClick={() => toggleBonus(b.id)} style={{ display: "flex", alignItems: "flex-start", gap: 10, background: checked ? "rgba(var(--accent-primary-rgb),0.07)" : "var(--card-bg-subtle)", border: `1px solid ${checked ? "rgba(var(--accent-primary-rgb),0.3)" : "var(--row-border)"}`, borderRadius: "var(--radius-md)", padding: "7px 10px", cursor: "pointer" }}>
                          <div style={{ width: 16, height: 16, borderRadius: "var(--radius-sm)", border: `2px solid ${checked ? "var(--color-green)" : "var(--row-border)"}`, background: checked ? "var(--color-green)" : "transparent", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", marginTop: 1 }}>
                            {checked && <span style={{ color: "var(--button-text)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}><Check size={13} /></span>}
                          </div>
                          <span style={{ flex: 1, color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", wordBreak: "break-word" }}>{b.label}</span>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                            <span style={{ color: "var(--text-faint)", fontSize: "var(--fs-subtext)" }}>gross {cur(b.amount)}</span>
                            <span style={{ color: "var(--color-green)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>{cur(b.netAmount)}</span>
                            <span style={{ color: "var(--text-faint)", fontSize: "var(--fs-subtext)", display: "inline-flex", alignItems: "center", gap: 2 }}><ArrowUp size={10} /> Bonus</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

          {/* Extra incomes for this month */}
          <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 16, marginTop: 8, marginBottom: 0 }}>
            <div onClick={() => toggleExtraIncOpen()} style={{ display: "flex", alignItems: "center", cursor: "pointer", userSelect: "none", marginBottom: extraIncOpen ? 12 : 4 }}>
              <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, flex: 1 }}>Extra Income This Month</span>
              <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)" }}>{extraIncOpen ? <ChevronUp size="13"/> : <ChevronDown size="13"/>}</span>
            </div>
              {extraIncOpen && (
                <>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                    <input value={exIncLabelInput} onChange={e => setExIncLabelInput(e.target.value)} onKeyDown={e => e.key === "Enter" && addExtraIncome()} placeholder="Extra income label" style={{ flex: "2 1 110px", background: "var(--input-bg)", border: "1.5px solid rgba(var(--accent-primary-rgb),0.3)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "7px 10px", outline: "none" }} />
                    <input value={exIncRawAmt} onChange={e => { const s = e.target.value.replace(/,/g, ""); if (s === "" || /^\d+$/.test(s)) setExIncRawAmt(s ? fmtINR(s) : ""); }} onKeyDown={e => e.key === "Enter" && addExtraIncome()} placeholder="₹ Amount" inputMode="numeric" style={{ flex: "1 1 80px", background: "var(--input-bg)", border: "1.5px solid rgba(var(--accent-primary-rgb),0.3)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "7px 10px", outline: "none" }} />
                    <PrimaryButton onClick={addExtraIncome} size="sm">+ Income</PrimaryButton>
                  </div>
                  {(selectedRecord?.extraIncomes || []).length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 8 }}>
                      {[...(selectedRecord.extraIncomes)].reverse().map(e => (
                        <div key={e.id} style={{ display: "flex", alignItems: "flex-start", gap: 8, background: "rgba(var(--accent-primary-rgb),0.06)", border: "1px solid rgba(var(--accent-primary-rgb),0.2)", borderRadius: "var(--radius-md)", padding: "6px 10px" }}>
                          <span style={{ flex: 1, color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", wordBreak: "break-word" }}>{e.label}</span>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                            <span style={{ color: C_GRN, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>+{cur(e.amount)}</span>
                            <RemovePill onClick={() => removeExtraIncome(e.id)} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {/* FD maturities — auto-derived, read-only */}
                  {derivedFdMaturities.map(e => (
                    <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(var(--accent-primary-rgb),0.04)", border: "1px dashed rgba(var(--accent-primary-rgb),0.2)", borderRadius: "var(--radius-md)", padding: "6px 10px", marginBottom: 4 }}>
                      <span style={{ background: "rgba(var(--accent-primary-rgb),0.1)", color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "2px 6px", borderRadius: "var(--radius-md)", flexShrink: 0 }}>FD</span>
                      <span style={{ flex: 1, color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>{e.label}</span>
                      <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", flexShrink: 0 }}>{e._fdMaturity.taxPct}% tax · gross {cur(e._fdMaturity.gross)}</span>
                      <span style={{ color: C_GRN, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", flexShrink: 0 }}>+{cur(e.amount)}</span>
                    </div>
                  ))}
                  {/* Fund redemptions — auto-derived from extraWithdrawals, read-only */}
                  {derivedMonthWithdrawals.map(e => (
                    <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(var(--accent-primary-rgb),0.04)", border: "1px dashed rgba(var(--accent-primary-rgb),0.2)", borderRadius: "var(--radius-md)", padding: "6px 10px", marginBottom: 4 }}>
                      <span style={{ background: "rgba(var(--accent-primary-rgb),0.1)", color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "2px 6px", borderRadius: "var(--radius-md)", flexShrink: 0 }}>{e.applied ? "REDEEMED" : "REDEEM"}</span>
                      <span style={{ flex: 1, color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>{e.label}</span>
                      {e._autoWithdrawal.units > 0 && e._autoWithdrawal.nav && (
                        <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", flexShrink: 0 }}>{e._autoWithdrawal.units.toFixed(3)} units @ {cur(e._autoWithdrawal.nav)}</span>
                      )}
                      <span style={{ color: C_GRN, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", flexShrink: 0 }}>+{cur(e.amount)}</span>
                    </div>
                  ))}
                </>
              )}
            </div>
        </>
      )}
      </>}
    </Card>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// WATCHLIST CARD
// ══════════════════════════════════════════════════════════════════════════════
function WatchlistCard({ watchlist = [], stockPriceMap = {}, cryptoPriceMap = {}, navMap = {}, goldData, priceHistory = {}, pricesUnavailable, onWatchlistChange, isMobile, limits, goldImportDuty = 1.15 }) {
  const limW = (key) => !limits ? Infinity : (limits[key] ?? Infinity);

  const [modalOpen,     setModalOpen]     = useState(false);
  const [modalType,     setModalType]     = useState("stock");
  const [stockSearch,   setStockSearch]   = useState(null); // { query, loading, results }
  const [mfSearch,      setMfSearch]      = useState(null);
  const [selCrypto,     setSelCrypto]     = useState("");
  const [customCrypto,  setCustomCrypto]  = useState("");
  const [addError,      setAddError]      = useState("");
  const stockTimer = useRef(null);
  const mfTimer    = useRef(null);

  const openModal = () => { setModalOpen(true); setAddError(""); setStockSearch(null); setMfSearch(null); setSelCrypto(""); setCustomCrypto(""); };
  const closeModal = () => { setModalOpen(false); setAddError(""); setStockSearch(null); setMfSearch(null); };

  const addItem = (item) => {
    const max = limW("watchlistCount");
    if (watchlist.length >= max) { setAddError(`Watchlist limit reached (${max} items). Upgrade to Pro for more.`); return; }
    const isDupe = watchlist.some(w =>
      (w.symbol    && w.symbol    === item.symbol)    ||
      (w.schemeCode && w.schemeCode === item.schemeCode) ||
      (w.type === "gold" && item.type === "gold")
    );
    if (isDupe) { setAddError("This item is already in your watchlist."); return; }
    onWatchlistChange([...watchlist, {
      ...item,
      id:           Date.now().toString(36) + Math.random().toString(36).slice(2),
      addedAt:      new Date().toISOString().slice(0, 10),
      addedPriceINR: null,
      allTimeHigh:  null,
      allTimeLow:   null,
    }]);
    closeModal();
  };

  const removeItem = (id) => onWatchlistChange(watchlist.filter(w => w.id !== id));

  const getCurrentPrice = (item) => {
    if (item.type === "stock")  return stockPriceMap[item.symbol]?.priceINR  ?? null;
    if (item.type === "crypto") return cryptoPriceMap[item.symbol]?.priceINR ?? null;
    if (item.type === "mf")     return navMap[item.schemeCode]?.nav           ?? null;
    if (item.type === "gold")   return goldData?.priceGram24k ? goldData.priceGram24k * goldImportDuty : null;
    return null;
  };

  const getHistory = (item) => {
    if (item.type === "stock")  return (priceHistory.stocks || {})[item.symbol]    || [];
    if (item.type === "crypto") return (priceHistory.crypto || {})[item.symbol]    || [];
    if (item.type === "mf")     return (priceHistory.nav    || {})[item.schemeCode] || [];
    if (item.type === "gold")   return priceHistory.gold || [];
    return [];
  };

  const fmtPrice = (price, type) => {
    if (price == null) return "—";
    if (type === "mf")   return `₹${price.toFixed(4)}`;
    if (type === "gold") return `₹${price.toFixed(2)}/g`;
    return lakh(price);
  };

  const fmtHistPrice = (entry, type) => {
    if (type === "mf")   return entry.nav         != null ? `NAV ₹${entry.nav.toFixed(4)}`                                         : "—";
    if (type === "gold") return entry.priceGram24k != null ? `₹${(entry.priceGram24k * goldImportDuty).toFixed(2)}/g (24kt)`      : "—";
    return entry.priceINR != null ? `₹${entry.priceINR.toFixed(2)}` : "—";
  };

  const itemCard = (item) => {
    const currentPrice = getCurrentPrice(item);
    const hist         = getHistory(item);
    const changeINR    = (currentPrice != null && item.addedPriceINR != null) ? currentPrice - item.addedPriceINR : null;
    const changePct    = (changeINR != null && item.addedPriceINR > 0) ? (changeINR / item.addedPriceINR) * 100 : null;
    const isMF         = item.type === "mf";
    const isGold       = item.type === "gold";
    const decimals     = isMF ? 4 : 2;

    return (
      <div key={item.id} style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderLeft: "3px solid var(--accent-primary)", borderRadius: "var(--radius-md)", padding: "10px 12px" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{item.name}</span>
              {item.symbol   && <span style={{ background: "rgba(var(--accent-primary-rgb),0.12)", color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 6px", borderRadius: "var(--radius-md)" }}>{item.symbol}</span>}
              {item.exchange && <span style={{ background: "rgba(var(--accent-primary-rgb),0.12)", color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 6px", borderRadius: "var(--radius-md)" }}>{item.exchange}</span>}
              {isGold        && <span style={{ background: "rgba(var(--accent-primary-rgb),0.12)", color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 6px", borderRadius: "var(--radius-md)" }}>per gram · incl. 15% duty</span>}
            </div>
            <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>
              Added {item.addedAt}
              {item.addedPriceINR != null && <> · was {fmtPrice(item.addedPriceINR, item.type)}</>}
            </div>
            {changeINR != null && (
              <div style={{ fontSize: "var(--fs-subtext)", marginTop: 2, color: changeINR >= 0 ? C_GRN : C_RED, fontWeight: "var(--fw-bold)" }}>
                {changeINR >= 0 ? "+" : "−"}₹{Math.abs(changeINR).toFixed(decimals)}
                {changePct != null && <> ({changePct >= 0 ? "+" : ""}{changePct.toFixed(1)}%)</>}
                <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)" }}> since added</span>
              </div>
            )}
          </div>
          <div style={{ flexShrink: 0, textAlign: "right" }}>
            <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{fmtPrice(currentPrice, item.type)}</div>
            {currentPrice != null && <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>live</div>}
          </div>
          <RemovePill onClick={() => removeItem(item.id)} />
        </div>
        {/* Gold: 22kt and 18kt prices */}
        {isGold && currentPrice != null && (
          <div style={{ marginTop: 6, display: "flex", gap: 12, flexWrap: "wrap" }}>
            <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-secondary)" }}>22kt: <strong>₹{(currentPrice * 22 / 24).toFixed(2)}/g</strong></span>
            <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-secondary)" }}>18kt: <strong>₹{(currentPrice * 18 / 24).toFixed(2)}/g</strong></span>
          </div>
        )}
        {/* All-time high / low */}
        {(item.allTimeHigh || item.allTimeLow) && (
          <div style={{ marginTop: 5, display: "flex", gap: 12, flexWrap: "wrap" }}>
            {item.allTimeHigh && (
              <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)" }}>
                ATH: <span style={{ color: C_GRN, fontWeight: "var(--fw-bold)" }}>{fmtPrice(item.allTimeHigh.price, item.type)}</span>
                {item.allTimeHigh.date && <span style={{ color: "var(--text-faint)" }}> · {fmtHistDate(item.allTimeHigh.date)}</span>}
              </span>
            )}
            {item.allTimeLow && (
              <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)" }}>
                ATL: <span style={{ color: C_RED, fontWeight: "var(--fw-bold)" }}>{fmtPrice(item.allTimeLow.price, item.type)}</span>
                {item.allTimeLow.date && <span style={{ color: "var(--text-faint)" }}> · {fmtHistDate(item.allTimeLow.date)}</span>}
              </span>
            )}
          </div>
        )}
        {/* 3-day price history */}
        {hist.length > 0 && (
          <div style={{ marginTop: 7, borderTop: "1px solid var(--row-border)", paddingTop: 6, display: "flex", flexDirection: "column", gap: 2 }}>
            {hist.map((entry, i) => {
              const isLatest    = i === hist.length - 1 && hist.length > 1;
              const rawDelta    = entry.delta;
              const priceDelta  = (isGold && rawDelta != null) ? rawDelta * goldImportDuty : rawDelta;
              return (
                <div key={entry.date} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "var(--fs-subtext)" }}>
                  <span style={{ minWidth: 78, color: "var(--text-faint)", fontWeight: "var(--fw-bold)" }}>
                    {fmtHistDate(entry.date)}{isLatest && <span style={{ color: "var(--accent-primary)", fontWeight: "var(--fw-bold)" }}> · now</span>}
                  </span>
                  <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-bold)" }}>{fmtHistPrice(entry, item.type)}</span>
                  {priceDelta != null && (
                    <span style={{ color: priceDelta >= 0 ? C_GRN : C_RED, fontWeight: "var(--fw-bold)" }}>
                      {priceDelta >= 0 ? "+" : "−"}₹{Math.abs(priceDelta).toFixed(decimals)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const stocks = watchlist.filter(w => w.type === "stock");
  const mfs    = watchlist.filter(w => w.type === "mf");
  const cryptos = watchlist.filter(w => w.type === "crypto");
  const golds  = watchlist.filter(w => w.type === "gold");

  const sectionLabel = (text) => (
    <div style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>{text}</div>
  );

  const doMFSearch = (q) => {
    clearTimeout(mfTimer.current);
    if (!q.trim()) { setMfSearch(p => p && ({ ...p, loading: false, results: [] })); return; }
    setMfSearch(p => p && ({ ...p, loading: true }));
    mfTimer.current = setTimeout(async () => {
      try {
        const res  = await fetch(`/api/mf/search?q=${encodeURIComponent(q.trim())}`);
        const data = await res.json();
        setMfSearch(p => p && ({ ...p, loading: false, results: Array.isArray(data) ? data.slice(0, 8) : [] }));
      } catch { setMfSearch(p => p && ({ ...p, loading: false, results: [] })); }
    }, 400);
  };

  const inputStyle = { width: "100%", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "9px 10px", outline: "none", boxSizing: "border-box" };
  const resultBtnStyle = { width: "100%", textAlign: "left", padding: "9px 12px", background: "var(--card-bg-subtle)", border: "none", borderBottom: "1px solid var(--row-border)", cursor: "pointer", display: "flex", alignItems: "center", gap: 8 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, animation: "fadeSlideUp 0.18s ease" }}>
      {/* Header — matches Monthly Budget Summary card style */}
      <Card>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10, flex: 1, minWidth: 0 }}>
            <span style={{ width: 3, height: 20, background: DASH_GRAD, borderRadius: "var(--radius-md)", display: "inline-block", flexShrink: 0, marginTop: 2 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)", color: "var(--text-primary)" }}>Watchlist</div>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 1 }}>Track prices of assets you want to monitor without adding them to your portfolio.</div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, flexShrink: 0 }}>
            <PrimaryButton
              onClick={watchlist.length >= limW("watchlistCount") ? undefined : openModal}
              disabled={watchlist.length >= limW("watchlistCount")}
              title={watchlist.length >= limW("watchlistCount")
                ? (watchlist.length > limW("watchlistCount")
                  ? `${watchlist.length} items preserved from your Pro plan — free limit is ${limW("watchlistCount")}. Upgrade to add more.`
                  : `Maximum ${limW("watchlistCount")} reached — upgrade to add more.`)
                : undefined}
              style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Plus size={13} /> Add
            </PrimaryButton>
            <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)" }}>{watchlist.length}/{limW("watchlistCount") === Infinity ? "Unlimited" : limW("watchlistCount")} items</div>
          </div>
        </div>
      </Card>

      {pricesUnavailable && (
        <div style={{ background: "rgba(var(--accent-warning-rgb),0.08)", border: "1px solid var(--color-orange)", borderRadius: "var(--radius-md)", padding: "8px 12px", fontSize: "var(--fs-subtext)", color: "var(--text-muted)" }}>
          Live price data unavailable. Showing last cached prices.
        </div>
      )}

      {watchlist.length === 0 && (
        <Card>
          <div style={{ padding: "32px 16px", textAlign: "center" }}>
            <Bookmark size={28} style={{ color: "var(--text-muted)", marginBottom: 12, opacity: 0.5 }} />
            <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", marginBottom: 6 }}>Your watchlist is empty</div>
            <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginBottom: 16, maxWidth: 300, margin: "0 auto 16px" }}>Add stocks, mutual funds, crypto, or gold to track live prices and changes over time.</div>
            <PrimaryButton onClick={openModal} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Plus size={13} /> Add your first item
            </PrimaryButton>
          </div>
        </Card>
      )}

      {stocks.length > 0 && (
        <Card>
          {sectionLabel("Stocks & ETFs")}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{stocks.map(itemCard)}</div>
        </Card>
      )}

      {mfs.length > 0 && (
        <Card>
          {sectionLabel("Mutual Funds")}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{mfs.map(itemCard)}</div>
        </Card>
      )}

      {cryptos.length > 0 && (
        <Card>
          {sectionLabel("Crypto")}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{cryptos.map(itemCard)}</div>
        </Card>
      )}

      {golds.length > 0 && (
        <Card>
          {sectionLabel("Gold")}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{golds.map(itemCard)}</div>
        </Card>
      )}

      {/* ── Add Modal ── */}
      {modalOpen && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 9990, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
          onClick={e => { if (e.target === e.currentTarget) closeModal(); }}>
          <div style={{ background: "var(--card-bg)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-lg)", padding: "24px", width: 420, maxWidth: "100%", maxHeight: "80vh", overflowY: "auto", boxShadow: "0 8px 32px rgba(0,0,0,0.28)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
              <div style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)", color: "var(--text-primary)" }}>Add to Watchlist</div>
              <button onClick={closeModal} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", display: "flex", alignItems: "center", padding: 4 }}><X size={16} /></button>
            </div>

            {/* Type selector */}
            <div style={{ display: "flex", gap: 3, marginBottom: 18, background: "var(--card-bg-subtle)", borderRadius: "var(--radius-md)", padding: 4 }}>
              {[
                { id: "stock", label: "Stock" },
                { id: "mf",    label: "Mutual Fund" },
                { id: "crypto",label: "Crypto" },
                { id: "gold",  label: "Gold" },
              ].map(t => (
                <button key={t.id} onClick={() => { setModalType(t.id); setAddError(""); setStockSearch(null); setMfSearch(null); setSelCrypto(""); setCustomCrypto(""); }}
                  style={{ flex: 1, padding: "6px 4px", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", borderRadius: "var(--radius-sm)", border: "none", cursor: "pointer", whiteSpace: "nowrap",
                    background: modalType === t.id ? "var(--accent-primary)" : "transparent",
                    color: modalType === t.id ? "var(--button-text)" : "var(--text-secondary)",
                    transition: "background 0.15s, color 0.15s" }}>
                  {t.label}
                </button>
              ))}
            </div>

            {/* Stock search */}
            {modalType === "stock" && (
              <div>
                <input
                  placeholder="Search by name or symbol (e.g. Infosys, INFY)"
                  style={inputStyle}
                  value={stockSearch?.query ?? ""}
                  onChange={e => {
                    const q = e.target.value;
                    setStockSearch({ query: q, loading: false, results: [] });
                    doStockSearch(q, setStockSearch, stockTimer);
                  }}
                  autoFocus
                />
                {stockSearch?.loading && <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 6 }}>Searching…</div>}
                {(stockSearch?.results || []).length > 0 && (
                  <div style={{ marginTop: 6, border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)", overflow: "hidden" }}>
                    {stockSearch.results.map(r => (
                      <button key={r.symbol} onClick={() => addItem({ type: "stock", symbol: r.symbol, name: r.name, exchange: r.exchange })} style={resultBtnStyle}>
                        <span style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", color: "var(--text-primary)", flexShrink: 0 }}>{r.symbol}</span>
                        <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", flex: 1 }}>{r.name}</span>
                        {r.exchange && <span style={{ fontSize: "var(--fs-subtext)", color: "var(--accent-primary)", fontWeight: "var(--fw-bold)", flexShrink: 0 }}>{r.exchange}</span>}
                      </button>
                    ))}
                  </div>
                )}
                {stockSearch?.query && !stockSearch.loading && (stockSearch.results || []).length === 0 && (
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 6 }}>No results found.</div>
                )}
              </div>
            )}

            {/* MF search */}
            {modalType === "mf" && (
              <div>
                <input
                  placeholder="Search by fund name (e.g. Axis Bluechip)"
                  style={inputStyle}
                  value={mfSearch?.query ?? ""}
                  onChange={e => {
                    const q = e.target.value;
                    setMfSearch({ query: q, loading: false, results: [] });
                    doMFSearch(q);
                  }}
                  autoFocus
                />
                {mfSearch?.loading && <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 6 }}>Searching…</div>}
                {(mfSearch?.results || []).length > 0 && (
                  <div style={{ marginTop: 6, border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)", overflow: "hidden", maxHeight: 260, overflowY: "auto" }}>
                    {mfSearch.results.map(r => (
                      <button key={r.schemeCode} onClick={() => addItem({ type: "mf", schemeCode: String(r.schemeCode), name: r.schemeName })} style={{ ...resultBtnStyle, display: "block" }}>
                        <div style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", color: "var(--text-primary)" }}>{r.schemeName}</div>
                        <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginTop: 2 }}>Code: {r.schemeCode}</div>
                      </button>
                    ))}
                  </div>
                )}
                {mfSearch?.query && !mfSearch.loading && (mfSearch.results || []).length === 0 && (
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 6 }}>No results found.</div>
                )}
              </div>
            )}

            {/* Crypto */}
            {modalType === "crypto" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <select value={selCrypto} onChange={e => { setSelCrypto(e.target.value); setCustomCrypto(""); setAddError(""); }}
                  style={{ background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: selCrypto ? "var(--text-primary)" : "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "9px 10px", outline: "none" }}>
                  <option value="">Select a cryptocurrency…</option>
                  {COMMON_CRYPTOS.map(c => <option key={c.symbol} value={c.symbol}>{c.name} ({c.symbol})</option>)}
                  <option value="other">Other (enter symbol manually)</option>
                </select>
                {selCrypto === "other" && (
                  <input placeholder="Symbol (e.g. SHIB, PEPE)" value={customCrypto}
                    onChange={e => setCustomCrypto(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                    style={inputStyle} autoFocus />
                )}
                {selCrypto && selCrypto !== "other" && (
                  <PrimaryButton onClick={() => {
                    const c = COMMON_CRYPTOS.find(x => x.symbol === selCrypto);
                    addItem({ type: "crypto", symbol: selCrypto, name: c?.name ?? selCrypto });
                  }}>Add {selCrypto}</PrimaryButton>
                )}
                {selCrypto === "other" && customCrypto.trim().length > 0 && (
                  <PrimaryButton onClick={() => addItem({ type: "crypto", symbol: customCrypto.trim(), name: customCrypto.trim() })}>
                    Add {customCrypto.trim()}
                  </PrimaryButton>
                )}
              </div>
            )}

            {/* Gold */}
            {modalType === "gold" && (
              <div>
                {golds.length > 0 ? (
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", padding: "8px 0" }}>
                    Gold is already in your watchlist. Only one gold price tracker is needed since all gold tracks the same 24kt/gram price.
                  </div>
                ) : (
                  <>
                    <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", marginBottom: 14, lineHeight: 1.5 }}>
                      Tracks the live 24kt gold price per gram in INR (goldapi.io, includes import duty premium). Shared with the Net Worth gold price feed.
                    </div>
                    <PrimaryButton onClick={() => addItem({ type: "gold", name: "Gold" })}>Add Gold Tracker</PrimaryButton>
                  </>
                )}
              </div>
            )}

            {addError && <div style={{ color: "var(--accent-danger)", fontSize: "var(--fs-subtext)", marginTop: 10 }}>{addError}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN DASHBOARD PAGE
// ══════════════════════════════════════════════════════════════════════════════
const DASH_TABS = [
  { id: "overview",    label: "Overview",     Icon: LayoutDashboard },
  { id: "networth",    label: "Net Worth",    Icon: BarChart2       },
  { id: "watchlist",   label: "Watchlist",    Icon: Bookmark        },
  { id: "goals",       label: "Goals",        Icon: Target          },
  { id: "instruments", label: "Instruments",  Icon: Layers          },
  { id: "tax",         label: "Tax & Salary", Icon: Calculator      },
  { id: "progress",    label: "Journey",      Icon: Compass         },
];

function ExportModal({ open, onClose, includeGoals, onToggleGoals, goalsCount, onGenerate }) {
  if (!open) return null;
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 9990, display: "flex", alignItems: "center", justifyContent: "center" }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ background: "var(--card-bg)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-lg)", padding: "24px 28px", width: 360, maxWidth: "90vw", boxShadow: "0 8px 32px rgba(0,0,0,0.18)" }}>
        <div style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)", color: "var(--text-primary)", marginBottom: 6 }}>Export Financial Report</div>
        <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", lineHeight: 1.6, marginBottom: 20 }}>
          Opens a print-ready report in a new tab. Use the browser's Print dialog to save as PDF.
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", marginBottom: 24 }}>
          <input type="checkbox" checked={includeGoals} onChange={onToggleGoals}
            style={{ width: 15, height: 15, accentColor: "var(--accent-primary)", cursor: "pointer" }} />
          <span style={{ fontSize: "var(--fs-text)", color: "var(--text-secondary)", fontWeight: "var(--fw-bold)" }}>
            Include Goals ({goalsCount} goal{goalsCount !== 1 ? "s" : ""})
          </span>
        </label>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button onClick={onClose}
            style={{ padding: "8px 16px", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", borderRadius: "var(--radius-sm)", border: "1px solid var(--row-border)", background: "var(--card-bg-subtle)", color: "var(--text-secondary)", cursor: "pointer" }}>
            Cancel
          </button>
          <button onClick={onGenerate}
            style={{ padding: "8px 16px", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", borderRadius: "var(--radius-sm)", border: "none", background: "var(--accent-primary)", color: "var(--button-text)", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
            <FileDown size={14} /> Generate Report
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Dashboard({ dashboardState, setDashboardState, onSyncAuto, onEditNewTax, onEditOldTax, onViewSip, onViewSwp, onViewLoan, onViewPolicy, onAddSip, onAddSwp, onAddLoan, onAddPolicy, onAddSipPrefilled, lightMode, setLightMode }) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { isAdmin, isPro, limits, tierLimits, constants, setUsage, user, authLoaded, dataLoading } = useAuth();
  // Safe cap getter — admins get Infinity, others read from server-supplied limits
  const lim = (key) => !limits ? Infinity : (limits[key] ?? Infinity);
  const fmtLim = (key) => lim(key) === Infinity ? "Unlimited" : lim(key);
  // Canonical free/pro limits from tierLimits (server-supplied), used by UpgradePrompt
  // so the displayed numbers never drift from values.config.js.
  const freeLim = (key) => tierLimits?.free?.[key] ?? 0;
  const proLim  = (key) => tierLimits?.pro?.[key]  ?? 0;
  const limMsg = (count, key) => count > lim(key)
    ? `${count} items preserved from your Pro plan — free limit is ${fmtLim(key)}. Upgrade to add more.`
    : `Maximum ${fmtLim(key)} reached — upgrade or remove one to add more`;
  const goldImportDuty = constants?.goldImportDuty ?? 1.15;
  // Persist active tab across navigation — restores the last viewed tab when
  // the user leaves the dashboard and comes back. Falls back to "overview" if
  // the stored id doesn't match any tab (e.g. a tab was renamed/removed).
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const stored = localStorage.getItem("fc_dash_tab");
      return stored && DASH_TABS.some(t => t.id === stored) ? stored : "overview";
    } catch { return "overview"; }
  });
  useEffect(() => {
    try { localStorage.setItem("fc_dash_tab", activeTab); } catch {}
  }, [activeTab]);
  const [dismissedRollover,  setDismissedRollover]  = useState(false);
  const [manualRolloverOpen, setManualRolloverOpen] = useState(false);
  const [mockCurrentMonth,   setMockCurrentMonth]   = useState(null);
  const [rolloverSnapshot,   setRolloverSnapshot]   = useState(null);

  const { newTax, oldTax, sip: sipItems, swp: swpItems, loan: loanItems, expenses: expenseItems = [], yearlyExpenses = [], holdings = { items: [] }, otherIncomes = [], yearlyOtherIncomes = [], goals = [], monthlyRecords = [], lastRolledOverMonth = null, rolloverSnoozedAt = null, priceHistory = { nav: {}, stocks: {}, crypto: {}, gold: [] }, milestones = [], streakDays = 0, lastCheckIn = null, aiInsightCount = 0, expenseStreakWeeks = 0, lastExpenseEntry = null, ageGroup = null, riskAppetite = null, watchlist = [] } = dashboardState;
  // Liquid cash is auto-synced from the monthly budget's closing balance into
  // holdings.items[__liquid_cash__] (see line ~3424). Reading it here gives a
  // single source of truth — the old top-level `bankBalance` field was orphaned
  // (defaulted to 0 forever, never set by any UI) and is no longer used.
  const liquidCash = (holdings.items || []).find(it => it.id === "__liquid_cash__")?.amount || 0;
  const habits           = dashboardState.habits           ?? { weekStart: null, checked: [], perfectWeekCount: 0 };
  const consecutiveCounts = dashboardState.consecutiveCounts ?? { negativeCashFlow: 0, positiveCashFlow: 0, extraInvest: 0, prepayment: 0, highEmi: 0, savingsAbove10: 0, savingsAbove20: 0, savingsAbove30: 0, emiBelow30: 0, emergencyAbove3m: 0, emergencyAbove6m: 0, emergencyAbove12m: 0, lastMonthId: null, lastConsecutiveUpdateMonth: null };
  const policyItems = dashboardState.policy ?? [];
  const [policyResults, setPolicyResults] = useState({});
  const handlePolicyResult = useCallback((polId, result) => {
    setPolicyResults(prev => prev[polId] === result ? prev : { ...prev, [polId]: result });
  }, []);

  // ── Sync usage counts into auth context so sidebar panel can display them ──
  useEffect(() => {
    if (!user) return;
    const today = new Date().toISOString().slice(0, 7);
    const rMonth = dashboardState.reportGenMonth ?? "";
    const rCount = dashboardState.reportGenCount ?? 0;
    setUsage({
      sip:     sipItems.length,
      loan:    loanItems.length,
      swp:     swpItems.length,
      policy:  policyItems.length,
      goal:    goals.length,
      stock:   (holdings.stocks  || []).length,
      crypto:  (holdings.cryptos || []).length,
      reports: rMonth === today ? rCount : 0,
    });
  }, [user, sipItems.length, loanItems.length, swpItems.length, policyItems.length,
      goals.length, (holdings.stocks || []).length, (holdings.cryptos || []).length,
      dashboardState.reportGenCount, dashboardState.reportGenMonth]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Progression state ──────────────────────────────────────────────────────
  const [toastQueue,      setToastQueue]      = useState([]);
  const [habitToastQueue, setHabitToastQueue] = useState([]);
  const prevHabitStateRef  = useRef({ weekStart: null, checked: [] });
  const processedMaturitiesRef = useRef(new Set()); // guards against double-processing in the same session
  const [celebrationData, setCelebrationData] = useState(null);
  const [onboardingOpen,  setOnboardingOpen]  = useState(true);
  const [exportModalOpen,    setExportModalOpen]    = useState(false);
  const [exportIncludeGoals, setExportIncludeGoals] = useState(true);

  const effectiveNow = mockCurrentMonth ?? currentMonthId();

  // First-launch: silently stamp the current month so future visits can detect rollover
  useEffect(() => {
    if (!authLoaded || !user || lastRolledOverMonth !== null) return;
    setDashboardState(p => ({ ...p, lastRolledOverMonth: currentMonthId() }));
  }, [authLoaded, user, lastRolledOverMonth, setDashboardState]);

  const missedMonths = useMemo(() => {
    if (!authLoaded || !user || lastRolledOverMonth === null) return [];
    // In test mode, a previously confirmed mock rollover may have advanced
    // lastRolledOverMonth to a future month. Clamp it to the real current month
    // so missed months are computed from the right starting point.
    const base = (mockCurrentMonth && lastRolledOverMonth > currentMonthId())
      ? currentMonthId()
      : lastRolledOverMonth;
    const missed = [];
    let mid = nextMonthId(base);
    while (mid <= effectiveNow) { missed.push(mid); mid = nextMonthId(mid); }
    return missed;
  }, [authLoaded, user, lastRolledOverMonth, effectiveNow, mockCurrentMonth]);

  // Explicitly wait for decryption to complete before showing the rollover modal.
  // missedMonths is already guarded by lastRolledOverMonth===null, but dataLoading
  // makes the intent clear and prevents any timing race on first mount.
  const today = new Date().toISOString().slice(0, 10);
  const isSnoozed = !!rolloverSnoozedAt && today < rolloverSnoozedAt;
  const rolloverPending = !dataLoading && missedMonths.length > 0;
  const needsRollover = rolloverPending && (!dismissedRollover && !isSnoozed || manualRolloverOpen);

  const removeNewTax = () => setDashboardState(p => {
    const next = { ...p, newTax: null };
    return onSyncAuto ? { ...next, sip: onSyncAuto(next) } : next;
  });
  const removeOldTax = () => setDashboardState(p => {
    const next = { ...p, oldTax: null };
    return onSyncAuto ? { ...next, sip: onSyncAuto(next) } : next;
  });
  const removeSip    = id => {
    if (id === "__epf_auto__" || id === "__nps_auto__") return; // lives with salary
    setDashboardState(p => ({
      ...p,
      sip: p.sip.filter(i => i.id !== id),
      goals: (p.goals || []).map(g => ({
        ...g,
        allocations: (g.allocations || []).filter(
          a => !(a.sourceType === "sip" && String(a.sourceId) === String(id))
        ),
      })),
    }));
  };
  const removeSwp  = id => setDashboardState(p => ({ ...p, swp:  p.swp.filter(i => i.id !== id) }));
  const removeLoan = id => setDashboardState(p => ({ ...p, loan: p.loan.filter(i => i.id !== id) }));
  const renameSip    = (id, name) => setDashboardState(p => ({ ...p, sip:  p.sip.map(i => i.id === id ? { ...i, name } : i) }));
  const renameSwp    = (id, name) => setDashboardState(p => ({ ...p, swp:  p.swp.map(i => i.id === id ? { ...i, name } : i) }));
  const renameLoan   = (id, name) => setDashboardState(p => ({ ...p, loan: p.loan.map(i => i.id === id ? { ...i, name } : i) }));
  const [renameTarget, setRenameTarget] = useState(null); // { type: "sip"|"swp"|"loan"|"policy", id, currentName }
  // Policy handlers
  const removePolicy = id  => setDashboardState(p => ({ ...p, policy: (p.policy || []).filter(i => i.id !== id) }));
  const renamePolicy = (id, name) => setDashboardState(p => ({ ...p, policy: (p.policy || []).map(i => i.id === id ? { ...i, name } : i) }));
  // Collect unique codes/symbols for live price fetching (holdings + watchlist)
  const watchlistStockSymbols  = useMemo(() => (watchlist||[]).filter(w=>w.type==="stock").map(w=>w.symbol).filter(Boolean),    [watchlist]);
  const watchlistCryptoSymbols = useMemo(() => (watchlist||[]).filter(w=>w.type==="crypto").map(w=>w.symbol).filter(Boolean),   [watchlist]);
  const watchlistMFCodes       = useMemo(() => (watchlist||[]).filter(w=>w.type==="mf").map(w=>w.schemeCode).filter(Boolean),   [watchlist]);
  const hasGoldWatch           = (watchlist||[]).some(w => w.type === "gold");
  const linkedCodes            = useMemo(() => [...new Set([...sipItems.map(i=>i.schemeCode), ...watchlistMFCodes].filter(Boolean))],                                   [sipItems, watchlistMFCodes]);
  const linkedSymbols          = useMemo(() => [...new Set([...(holdings.stocks||[]).map(s=>s.symbol), ...watchlistStockSymbols].filter(Boolean))],                     [holdings.stocks, watchlistStockSymbols]);
  const linkedCryptoSymbols    = useMemo(() => [...new Set([...(holdings.cryptos||[]).map(c=>c.symbol), ...watchlistCryptoSymbols].filter(Boolean))],                   [holdings.cryptos, watchlistCryptoSymbols]);
  const hasGoldHoldings        = (holdings.golds || []).length > 0 || hasGoldWatch;
  const { navMap, navError, navLoading }                   = useNavData(linkedCodes);
  const { stockMap: stockPriceMap, stockError } = useStockData(linkedSymbols);
  const { cryptoMap: cryptoPriceMap, cryptoError } = useCryptoData(linkedCryptoSymbols);
  const { goldData, goldError }                    = useGoldData(hasGoldHoldings);
  // Aggregate "any live-price feed failed" flag. Cache-backed since the
  // Firestore price cache rollout — errors only happen on cold-cache + upstream
  // outage, or transient network blips.
  const pricesUnavailable = stockError || cryptoError || goldError;

  function handleRemoveStock(stockId) {
    setDashboardState(p => ({
      ...p,
      holdings: {
        ...(p.holdings ?? {}),
        stocks: ((p.holdings ?? {}).stocks || []).filter(s => s.id !== stockId),
      },
      monthlyRecords: (p.monthlyRecords || []).map(rec => {
        if (!rec.stockPurchases?.some(sp => sp.id === stockId)) return rec;
        return { ...rec, stockPurchases: rec.stockPurchases.filter(sp => sp.id !== stockId) };
      }),
    }));
  }

  // Record price history (max 2 entries per code/symbol, keyed by published date).
  // Runs whenever any live price map updates with a new date — loop-safe because
  // it only triggers on external data changes, not on dashboardState changes.
  useEffect(() => {
    if (!authLoaded || !user) return;
    const hasNav    = Object.keys(navMap).length > 0;
    const hasStock  = Object.keys(stockPriceMap).length > 0;
    const hasCrypto = Object.keys(cryptoPriceMap).length > 0;
    const hasGold   = goldData?.priceGram24k != null;
    if (!hasNav && !hasStock && !hasCrypto && !hasGold) return;
    setDashboardState(prev => {
      const ph           = prev.priceHistory ?? { nav: {}, stocks: {}, crypto: {}, gold: [] };
      const newNavHist   = { ...ph.nav };
      const newStockHist = { ...ph.stocks };
      const newCryptoHist = { ...ph.crypto };
      let newGoldHist    = [...(ph.gold ?? [])];
      let changed = false;
      for (const [code, entry] of Object.entries(navMap)) {
        const existing = newNavHist[code] || [];
        const latest   = existing[existing.length - 1];
        if (!latest || latest.date !== entry.date) {
          const delta = latest ? entry.nav - latest.nav : null;
          newNavHist[code] = [...existing, { nav: entry.nav, date: entry.date, delta }].slice(-3);
          changed = true;
        }
      }
      for (const [symbol, entry] of Object.entries(stockPriceMap)) {
        const existing = newStockHist[symbol] || [];
        const latest   = existing[existing.length - 1];
        if (!latest || latest.date !== entry.date) {
          const delta = latest ? entry.priceINR - latest.priceINR : null;
          newStockHist[symbol] = [...existing, { priceINR: entry.priceINR, date: entry.date, delta }].slice(-3);
          changed = true;
        }
      }
      for (const [symbol, entry] of Object.entries(cryptoPriceMap)) {
        const existing = newCryptoHist[symbol] || [];
        const latest   = existing[existing.length - 1];
        if (!latest || latest.date !== entry.date) {
          const delta = latest ? entry.priceINR - latest.priceINR : null;
          newCryptoHist[symbol] = [...existing, { priceINR: entry.priceINR, date: entry.date, delta }].slice(-3);
          changed = true;
        }
      }
      if (hasGold) {
        const latest = newGoldHist[newGoldHist.length - 1];
        if (!latest || latest.date !== goldData.date) {
          const delta = latest ? goldData.priceGram24k - latest.priceGram24k : null;
          newGoldHist = [...newGoldHist, { priceGram24k: goldData.priceGram24k, date: goldData.date, delta }].slice(-3);
          changed = true;
        }
      }
      if (!changed) return prev;
      return { ...prev, priceHistory: { nav: newNavHist, stocks: newStockHist, crypto: newCryptoHist, gold: newGoldHist } };
    });
  }, [navMap, stockPriceMap, cryptoPriceMap, goldData, authLoaded, user]);

  // ── Backfill addedPriceINR and update all-time high/low for watchlist items ──
  // Gold prices include 15% import duty to match India market reality.
  useEffect(() => {
    const items = watchlist || [];
    if (!items.length) return;
    const updates = {};
    for (const item of items) {
      let price = null;
      let priceDate = null;
      if      (item.type === "stock"  && stockPriceMap[item.symbol]?.priceINR)  { price = stockPriceMap[item.symbol].priceINR;                          priceDate = stockPriceMap[item.symbol].date; }
      else if (item.type === "crypto" && cryptoPriceMap[item.symbol]?.priceINR) { price = cryptoPriceMap[item.symbol].priceINR;                         priceDate = cryptoPriceMap[item.symbol].date; }
      else if (item.type === "mf"     && navMap[item.schemeCode]?.nav)           { price = navMap[item.schemeCode].nav;                                  priceDate = navMap[item.schemeCode].date; }
      else if (item.type === "gold"   && goldData?.priceGram24k)                 { price = goldData.priceGram24k * goldImportDuty;                     priceDate = goldData.date; }
      if (price == null) continue;
      const date = priceDate || new Date().toISOString().slice(0, 10);
      const patch = {};
      if (item.addedPriceINR == null)                                                  patch.addedPriceINR = price;
      if (!item.allTimeHigh || price > item.allTimeHigh.price)                         patch.allTimeHigh   = { price, date };
      if (!item.allTimeLow  || price < item.allTimeLow.price)                          patch.allTimeLow    = { price, date };
      if (Object.keys(patch).length) updates[item.id] = patch;
    }
    if (!Object.keys(updates).length) return;
    setDashboardState(p => ({
      ...p,
      watchlist: (p.watchlist||[]).map(w => updates[w.id] ? { ...w, ...updates[w.id] } : w),
    }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stockPriceMap, cryptoPriceMap, navMap, goldData]);

  // Auto-apply past/current one-time SIP extras into item.units / item.lumpsum.
  // Runs when navMap loads (covers linked SIPs) and when sipItems changes (covers
  // newly expense-linked entries). Loop-safe: second run returns prev unchanged.
  useEffect(() => {
    if (!authLoaded || !user) return;
    const eff  = mockCurrentMonth ? new Date(mockCurrentMonth + "-01") : new Date();
    const curY = eff.getFullYear(), curM = eff.getMonth() + 1;

    setDashboardState(prev => {
      const sip = prev.sip || [];
      let changed = false;
      const updatedSip = sip.map(item => {
        if (item.mode === "fd" || item.mode === "rd") return item;
        const isPast = e => e.type === "onetime" && (e.year < curY || (e.year === curY && e.month <= curM));
        const toApply    = (item.extraInvestments || []).filter(e => isPast(e) && !e.applied);
        const toWithdraw = (item.extraWithdrawals || []).filter(e => isPast(e) && !e.applied);
        if (!toApply.length && !toWithdraw.length) return item;

        const nav = item.schemeCode ? navMap[item.schemeCode]?.nav : null;
        let units = item.units || 0, lumpsum = item.lumpsum || 0;
        const processedInvIds = new Set();
        const processedWdrIds = new Set();

        for (const e of toApply) {
          if (item.schemeCode) {
            if (e.units)  { units += e.units;        processedInvIds.add(e.id); }
            else if (nav) { units += e.amount / nav; processedInvIds.add(e.id); }
            // else: NAV not loaded yet — retried when navMap updates
          } else {
            lumpsum += e.amount || 0;
            processedInvIds.add(e.id);
          }
        }

        for (const e of toWithdraw) {
          if (item.schemeCode) {
            if (e.units)  { units = Math.max(0, units - e.units);        processedWdrIds.add(e.id); }
            else if (nav) { units = Math.max(0, units - e.amount / nav); processedWdrIds.add(e.id); }
            // else: NAV not loaded yet — retried when navMap updates
          } else {
            lumpsum = Math.max(0, lumpsum - (e.amount || 0));
            processedWdrIds.add(e.id);
          }
        }

        if (!processedInvIds.size && !processedWdrIds.size) return item;
        changed = true;
        // Mark all processed entries applied:true (keep them visible on the instrument).
        // The user can remove them from the instrument card; for expense-linked ones
        // that cascade-removes the linked budget expense too. Entries stay in the array
        // so calcSIP's matchExtra (now filters !e.applied) won't re-apply them.
        return {
          ...item, units, lumpsum,
          extraInvestments: (item.extraInvestments || []).map(e =>
            processedInvIds.has(e.id) ? { ...e, applied: true } : e
          ),
          extraWithdrawals: (item.extraWithdrawals || []).map(e =>
            processedWdrIds.has(e.id) ? { ...e, applied: true } : e
          ),
        };
      });
      return changed ? { ...prev, sip: updatedSip } : prev;
    });
  // mockCurrentMonth intentionally excluded: we don't want auto-apply to consume
  // extras before the rollover modal has a chance to preview them. performRollover
  // handles extras for the mock month when the user confirms.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navMap, authLoaded, user, sipItems]);

  const hasTax     = !!(newTax || oldTax);
  const totalCount = (newTax ? 1 : 0) + (oldTax ? 1 : 0) + sipItems.length + swpItems.length + loanItems.length;

  const onboardingSteps = useMemo(() => [
    { id: "salary",      label: "Add your salary",             desc: "Track take-home pay and taxes",         tabId: "tax",         done: hasTax },
    { id: "instruments", label: "Add investments or loans",    desc: "SIPs, FDs, RDs, SWP or loan EMIs",      tabId: "instruments", done: sipItems.length + swpItems.length + loanItems.length > 0 },
    { id: "holdings",    label: "Record your holdings",        desc: "Real estate, gold, emergency fund",     tabId: "networth",    done: (holdings.items || []).length > 0 },
    { id: "expenses",    label: "Track your expenses",         desc: "Monthly budget breakdown",              tabId: "overview",    done: expenseItems.length > 0 },
  ], [hasTax, sipItems, swpItems, loanItems, holdings, expenseItems]);

  // Batch calculations via backend API
  const dashBatchInput = { newTax, oldTax, sipItems, swpItems: swpItems, loanItems };
  const { result: dashCalcs, loading: dashLoading, error: dashError } = useCalcResult("/api/calc/dashboard", dashBatchInput, DEFAULT_DASH_RESULT);
  const { newR, oldR, sipResults, swpResults, loanResults } = dashCalcs;

  // EPF and NPS monthly from auto instruments (salary-linked, tracked separately from mSip)
  const epfMonthly = useMemo(() => {
    const epfItem = sipItems.find(i => i.id === "__epf_auto__");
    return Math.round(epfItem?.monthlySIP ?? 0);
  }, [sipItems]);
  const npsMonthly = useMemo(() => {
    const npsItem = sipItems.find(i => i.id === "__nps_auto__");
    return Math.round(npsItem?.monthlySIP ?? 0);
  }, [sipItems]);

  const { pfCorpus, npsCorpus, pfCurrentValue, npsCurrentValue } = useMemo(() => {
    const d = lastRolledOverMonth ? new Date(lastRolledOverMonth + "-01") : new Date();
    return computeRetirementCorpora(holdings, null, sipItems, d, constants);
  }, [holdings, sipItems, lastRolledOverMonth]);

  const sipCurrentValues = useMemo(() => {
    const d = lastRolledOverMonth ? new Date(lastRolledOverMonth + "-01") : new Date();
    return sipItems.map(item => sipCurrentValue(item, navMap, d));
  }, [sipItems, navMap, lastRolledOverMonth]);

  function openReport() {
    const today = new Date().toISOString().slice(0, 7); // "YYYY-MM"
    const rCount = dashboardState.reportGenCount ?? 0;
    const rMonth = dashboardState.reportGenMonth ?? "";
    const thisMonthCount = rMonth === today ? rCount : 0;
    const reportLimit = lim("reports");
    if (thisMonthCount >= reportLimit) {
      alert(`You've used all ${reportLimit} report${reportLimit !== 1 ? "s" : ""} for this month.${!isPro ? " Upgrade to Pro for more." : ""}`);
      return;
    }
    const html = generateFinancialReport({
      sipItems, loanItems, swpItems, policyItems, holdings, bankBalance: liquidCash, goals,
      newTax, oldTax, newR, oldR,
      sipResults, loanResults, swpResults, policyResults,
      navMap, stockPriceMap,
      sipCurrentValues,
      generatedAt: new Date(),
    }, { includeGoals: exportIncludeGoals });
    const win = window.open("", "_blank");
    if (!win) { alert("Pop-up blocked. Please allow pop-ups for this site and try again."); return; }
    win.document.write(html);
    win.document.close();
    setExportModalOpen(false);
    setDashboardState(p => ({
      ...p,
      hasGeneratedReport: true,
      reportGenCount: thisMonthCount + 1,
      reportGenMonth: today,
    }));
  }

  // ── Health Score inputs ────────────────────────────────────────────────────
  const hsIncome = useMemo(() => {
    // Annual winner pick — see TaxComparisonCard / salarySource for rationale.
    const r = (newR && oldR)
      ? (newR.finalInHand >= oldR.finalInHand ? newR : oldR)
      : (newR || oldR);
    let annualSalary = 0;
    if (r) {
      annualSalary = r.incrementPeriods?.length > 0
        ? r.incrementPeriods.reduce((s, p) => s + p.monthlyInHand * p.months, 0)
        : (r.monthly?.finalInHand ?? 0) * 12;
      annualSalary += r.netBonus ?? 0;
    }
    const annualOther = yearlyOtherIncomes.reduce((s, e) => s + (e.amount || 0), 0)
                      + otherIncomes.reduce((s, e) => s + (e.amount || 0), 0) * 12;
    return (annualSalary + annualOther) / 12;
  }, [newR, oldR, otherIncomes, yearlyOtherIncomes]);

  // Living expenses only — excludes investment-tagged items (those are savings, not spending)
  const hsMonthlyExpenses = useMemo(() =>
    expenseItems.filter(e => !e.isInvestment).reduce((s, e) => s + (e.amount || 0), 0)
    + yearlyExpenses.filter(e => !e.isInvestment).reduce((s, e) => s + (e.amount || 0), 0) / 12,
  [expenseItems, yearlyExpenses]);

  // Base monthly SIP total (no step-up) for savings rate computation
  const hsMonthlySip = useMemo(() =>
    sipItems
      .filter(i => i.mode !== "fd" && i.id !== "__epf_auto__" && i.id !== "__nps_auto__" && (i.monthlySIP || 0) > 0)
      .reduce((s, i) => s + (i.monthlySIP || 0), 0),
  [sipItems]);

  const hsMonthlyEMI = useMemo(() =>
    loanResults.reduce((s, r) => s + (r?.emi ?? 0), 0),
  [loanResults]);

  // Goal funding — uses the same computeGoalProgress as the Goal cards (all source types)
  const hsGoalFunding = useMemo(() => {
    if (!goals.length) return [];
    return goals.map(g => {
      const prog = computeGoalProgress(
        g, sipItems, sipResults, holdings.items || [], holdings.stocks || [],
        stockPriceMap, pfCorpus, npsCorpus, pfCurrentValue, npsCurrentValue,
        sipCurrentValues, holdings.golds || [], goldData, holdings.cryptos || [], cryptoPriceMap, constants
      );
      return prog.percent / 100; // normalize 0–100 → 0–1
    });
  }, [goals, sipItems, sipResults, holdings, stockPriceMap, pfCorpus, npsCorpus, pfCurrentValue, npsCurrentValue, sipCurrentValues, goldData, cryptoPriceMap]);

  // Net worth — shares the aggregateNetWorth helper with HoldingsCard and the
  // milestones effect, so all three sites display the same number.
  const hsNetWorth = useMemo(() => {
    const nowDate = lastRolledOverMonth ? new Date(lastRolledOverMonth + "-01") : new Date();
    return aggregateNetWorth({
      sipItems, navMap, holdings,
      stockPriceMap, cryptoPriceMap, goldData, goldImportDuty,
      loanItems, loanResults, now: nowDate,
    }).netWorth;
  }, [sipItems, navMap, holdings, stockPriceMap, cryptoPriceMap, goldData, goldImportDuty, loanResults, loanItems, lastRolledOverMonth]);

  // ── Smart contextual alerts — surfaced inline in the Overview tab ──────────
  const smartAlerts = useMemo(() => {
    const alerts = [];
    const positives = [];

    // ── Warnings ────────────────────────────────────────────────────────────
    const highDebt    = hsIncome > 0 && hsMonthlyEMI / hsIncome > 0.40;
    const highExpense = hsIncome > 0 && (hsMonthlyExpenses + hsMonthlyEMI) / hsIncome > 0.75 && !highDebt;
    let   idleMoneyFired = false;

    if (highDebt) {
      alerts.push({ id: "high_debt", type: "danger",
        msg: `Your EMI load is ${Math.round(hsMonthlyEMI / hsIncome * 100)}% of income — above the 40% danger zone. Consider prepaying your highest-interest loan first.` });
    }

    if (highExpense) {
      alerts.push({ id: "high_expenses", type: "warning",
        msg: `Expenses + EMIs consume ${Math.round((hsMonthlyExpenses + hsMonthlyEMI) / hsIncome * 100)}% of income, leaving little room to save. Review recurring expenses for cuts.` });
    }

    if (hsMonthlyExpenses > 0) {
      const idleMonths = liquidCash / hsMonthlyExpenses;
      if (idleMonths > 6) {
        alerts.push({ id: "idle_money", type: "tip",
          msg: `You have ${idleMonths.toFixed(1)} months of expenses in the bank — beyond the recommended 6-month emergency fund. Consider putting the surplus to work in an investment.` });
        idleMoneyFired = true;
      }
    }

    // ── Encouraging messages (skipped if a warning already covers the same dimension) ──
    // Savings rate — narrow definition matching the ratio chip: surplus after all outflows
    if (!highDebt && !highExpense && hsIncome > 0) {
      const savingsPct = Math.round(
        Math.max(0, hsIncome - hsMonthlyExpenses - hsMonthlyEMI - hsMonthlySip - epfMonthly - npsMonthly)
        / hsIncome * 100
      );
      if (savingsPct >= 30) {
        positives.push({ id: "great_savings", type: "success",
          msg: `Saving ${savingsPct}% of income is exceptional discipline. Keep investing the surplus.` });
      } else if (savingsPct >= 20) {
        positives.push({ id: "good_savings", type: "success",
          msg: `You are saving ${savingsPct}% of income — a strong foundation to build on.` });
      }
    }

    // No active loans
    if (loanItems.length === 0 && hsIncome > 0) {
      positives.push({ id: "no_loans", type: "success",
        msg: "Zero loan EMIs — your full income is available to build wealth." });
    }

    // Emergency fund 3–6 months (only if idle money tip did not already fire)
    if (!idleMoneyFired && hsMonthlyExpenses > 0) {
      const emgMonths = liquidCash / hsMonthlyExpenses;
      if (emgMonths >= 3 && emgMonths <= 6) {
        positives.push({ id: "good_emergency", type: "success",
          msg: `${emgMonths.toFixed(1)} months of expenses covered — you are well protected against short-term shocks.` });
      }
    }

    // All goals on track
    if (goals.length > 0 && hsGoalFunding.length > 0 && hsGoalFunding.every(f => f >= 0.8)) {
      positives.push({ id: "goals_on_track", type: "success",
        msg: "All goals are at least 80% funded — the plan is working." });
    }

    // Add at most 2 positive messages
    positives.slice(0, 2).forEach(p => alerts.push(p));

    // Baseline floor: if no alerts at all but the user has entered data, show a gentle affirmation
    if (alerts.length === 0 && hsIncome > 0) {
      alerts.push({ id: "baseline_ok", type: "tip",
        msg: "No red flags this month — stay the course." });
    }

    // Worst-case floor: if only warnings, add one grounding message
    if (alerts.length > 0 && positives.length === 0 && hsIncome > 0) {
      alerts.push({ id: "encouragement_floor", type: "tip",
        msg: "Tracking your finances actively is the hardest step. You are doing it." });
    }

    return alerts;
  }, [hsIncome, hsMonthlyExpenses, hsMonthlyEMI, hsMonthlySip, epfMonthly, npsMonthly, liquidCash, loanItems.length, goals.length, hsGoalFunding]);

  // ── Progression effect — runs on session load and state changes ───────────
  useEffect(() => {
    // Guard: do not run until auth has resolved AND real data has been decrypted.
    // dataLoading is true from auth-resolve until passphrase entry completes.
    // Running while dataLoading would check against default (empty) state,
    // re-firing every already-earned milestone on every login.
    if (!authLoaded || !user || dataLoading) return;
    // Wait for loan amortization results before running checks — otherwise net
    // worth is missing liabilities and ratio milestones see wrong values.
    if (loanItems.length > 0 && loanResults.length < loanItems.length) return;

    // ── Login streak ──────────────────────────────────────────────────────────
    const streakResult = updateStreak(lastCheckIn, streakDays);

    // ── Habit board: week reset ───────────────────────────────────────────────
    const today       = new Date().toISOString().slice(0, 10);
    const thisMonday  = getISOWeekMonday(today);
    const habitsState = dashboardState.habits ?? { weekStart: null, checked: [], perfectWeekCount: 0 };
    let newHabits = { ...habitsState };
    if (habitsState.weekStart !== thisMonday) {
      const wasAllDone = habitsState.checked.length >= HABITS.length;
      newHabits = {
        weekStart:        thisMonday,
        checked:          [],
        perfectWeekCount: wasAllDone ? (habitsState.perfectWeekCount ?? 0) + 1 : 0,
      };
    }

    // ── Build milestone check context ─────────────────────────────────────────
    const allExpenses  = [...(dashboardState.expenses ?? []), ...(dashboardState.yearlyExpenses ?? [])];
    const insSet       = new Set(allExpenses.filter(e => e.insuranceType).map(e => e.insuranceType));
    const nonAutoSips  = (dashboardState.sip ?? []).filter(i => i.mode !== "fd" && i.id !== "__epf_auto__" && i.id !== "__nps_auto__");
    const fdSips       = (dashboardState.sip ?? []).filter(i => i.mode === "fd");

    // Per-category holdings totals (incl. live-priced stocks/crypto/gold) come
    // straight from the shared aggregator — same numbers as Net Worth + Health Score.
    const { byCategory: holdingByCategory } = aggregateNetWorth({
      sipItems:      dashboardState.sip ?? [],
      navMap,
      holdings:      dashboardState.holdings ?? {},
      stockPriceMap, cryptoPriceMap, goldData, goldImportDuty,
      loanItems:     dashboardState.loan ?? [],
      loanResults,
    });

    const allLoanItems = dashboardState.loan ?? [];
    const totalInstruments = nonAutoSips.length + (dashboardState.swp ?? []).length + allLoanItems.length + fdSips.length + (dashboardState.policy ?? []).length;
    const diversificationCount = Object.keys(holdingByCategory).filter(k => holdingByCategory[k] > 0).length;
    const insuranceCount = insSet.size;
    const totalSipMonthly = nonAutoSips.reduce((s, i) => s + (i.monthlySIP ?? 0), 0);
    const taxOptimised = !!(newTax && oldTax);
    const hasGeneratedReport = dashboardState.hasGeneratedReport ?? false;
    const monthlyExpenses = (dashboardState.expenses ?? []).reduce((s, e) => s + (e.amount ?? 0), 0);
    const emergencyVal = holdingByCategory.emergency ?? 0;
    const emergencyMonths = monthlyExpenses > 0 ? emergencyVal / monthlyExpenses : 0;
    const salaryAmt = (newTax?.monthly?.finalInHand ?? 0) || (oldTax?.monthly?.finalInHand ?? 0);
    const savingsRate = salaryAmt > 0 ? Math.max(0, (salaryAmt - monthlyExpenses) / salaryAmt) : 0;
    // Use 1.0 when income is 0 — prevents "debt_under_30" from firing on unloaded data (0 < 0.3 would be falsely true)
    const emiToIncomeRatio = hsIncome > 0 ? hsMonthlyEMI / hsIncome : 1;

    // ── Ratio consecutive counts: advance once per calendar month (at rollover) ─
    // Ratio milestones (savings rate, EMI %, emergency months) require the condition
    // to hold for 2+ consecutive months so they don't fire on a partially-built
    // dashboard where salary is entered but expenses are not yet fully tracked.
    const prevCC = dashboardState.consecutiveCounts ?? {};
    let newCC = null;
    if (lastRolledOverMonth && prevCC.lastConsecutiveUpdateMonth !== lastRolledOverMonth) {
      newCC = { ...prevCC, lastConsecutiveUpdateMonth: lastRolledOverMonth };
      // Only count savings rate when both salary AND expenses are entered
      const hasExpenseData = monthlyExpenses > 0 && salaryAmt > 0;
      newCC.savingsAbove10    = (hasExpenseData && savingsRate >= 0.1)  ? (newCC.savingsAbove10 ?? 0) + 1 : 0;
      newCC.savingsAbove20    = (hasExpenseData && savingsRate >= 0.2)  ? (newCC.savingsAbove20 ?? 0) + 1 : 0;
      newCC.savingsAbove30    = (hasExpenseData && savingsRate >= 0.3)  ? (newCC.savingsAbove30 ?? 0) + 1 : 0;
      // EMI ratio: only count when at least one loan is active
      newCC.emiBelow30        = (allLoanItems.length > 0 && hsIncome > 0 && emiToIncomeRatio < 0.3)
        ? (newCC.emiBelow30 ?? 0) + 1 : 0;
      // Emergency months: only count when expenses are tracked (ratio is meaningful)
      newCC.emergencyAbove3m  = (hasExpenseData && emergencyMonths >= 3)  ? (newCC.emergencyAbove3m ?? 0) + 1 : 0;
      newCC.emergencyAbove6m  = (hasExpenseData && emergencyMonths >= 6)  ? (newCC.emergencyAbove6m ?? 0) + 1 : 0;
      newCC.emergencyAbove12m = (hasExpenseData && emergencyMonths >= 12) ? (newCC.emergencyAbove12m ?? 0) + 1 : 0;
    }

    const ctx = {
      state: {
        ...dashboardState,
        streakDays:   streakResult.streakDays,
        habits:       newHabits,
        milestones:   dashboardState.milestones ?? [],
        consecutiveCounts: newCC ?? (dashboardState.consecutiveCounts ?? {}),
      },
      netWorth:         hsNetWorth,
      goalFundingPcts:  hsGoalFunding,
      hasGeneratedReport,
      aiInsightCount:   dashboardState.aiInsightCount ?? 0,
      taxOptimised,
      savingsRate,
      emiToIncomeRatio,
      insuranceTypes:   insSet,
      totalSipMonthly,
      holdingByCategory,
      diversificationCount,
      emergencyMonths,
      totalInstruments,
      insuranceCount,
      hasSalary:           !!(newTax || oldTax),
      hasBonus:            !!(dashboardState.newTax?.bonus > 0 || dashboardState.oldTax?.bonus > 0),
      hasOtherIncome:      (dashboardState.otherIncomes ?? []).length > 0,
      hasYearlyExpense:    (dashboardState.yearlyExpenses ?? []).length > 0,
      hasEpf:              (dashboardState.newTax?.empPF ?? dashboardState.oldTax?.empPF ?? 0) > 0,
      hasNps:              (dashboardState.newTax?.empNPS ?? dashboardState.oldTax?.empNPS ?? 0) > 0,
      hasBothRetirals:     ((dashboardState.newTax?.empPF ?? dashboardState.oldTax?.empPF ?? 0) > 0) &&
                           ((dashboardState.newTax?.empNPS ?? dashboardState.oldTax?.empNPS ?? 0) > 0),
      loansEverExisted:    (dashboardState.loan ?? []).length > 0 || (dashboardState.loansEverExisted ?? false),
      allLoansCleared:     (dashboardState.loan ?? []).length === 0 && (dashboardState.loansEverExisted ?? false),
      hasLinkedExpense:    (dashboardState.expenses ?? []).some(e => e.isInvestment),
      recoveredFromNegativeCashFlow: dashboardState.recoveredFromNegativeCashFlow ?? false,
      recoveredSavingsRate:          dashboardState.recoveredSavingsRate ?? false,
      streakRebuilt:                 dashboardState.streakRebuilt ?? false,
      recoveredFromHighEmi:          dashboardState.recoveredFromHighEmi ?? false,
      debtReduced10Pct:              dashboardState.debtReduced10Pct ?? false,
    };

    const newMilestones = checkNewMilestones(ctx);
    const hasChanges    = streakResult.isNewDay || newMilestones.length > 0 || newHabits.weekStart !== habitsState.weekStart || newCC !== null;
    if (!hasChanges) return;

    setDashboardState(p => ({
      ...p,
      streakDays:      streakResult.streakDays,
      lastCheckIn:     streakResult.today,
      habits:          newHabits,
      milestones:      [...(p.milestones ?? []), ...newMilestones],
      loansEverExisted: (p.loan ?? []).length > 0 || (p.loansEverExisted ?? false),
      ...(newCC !== null ? { consecutiveCounts: newCC } : {}),
    }));

    if (newMilestones.length > 0) {
      setToastQueue(newMilestones.map(m => m.id));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoaded, user, dataLoading, sipItems.length, swpItems.length, goals.length, loanItems.length, loanResults.length, policyItems.length, holdings.items?.length, holdings.stocks?.length, aiInsightCount, hsNetWorth, lastRolledOverMonth]);

  // ── Catch any FD/RD/Policy that matured without being caught by rollover ────
  // This handles: (a) instruments added after rollover was confirmed for the same month,
  // (b) instruments whose maturity epoch is <= effectiveNow but rollover was dismissed.
  useEffect(() => {
    if (!authLoaded || !user || dataLoading || needsRollover) return;
    const [effY, effM] = (effectiveNow || "").split("-").map(Number);
    if (!effY) return;
    const effEpoch = effY * 12 + effM;

    const toDeleteSipIds = [];
    const toDeletePolIds = [];
    const maturityEntries = []; // [{ monthId, name, amount }]

    for (const item of sipItems) {
      if (item.mode !== "fd" && item.mode !== "rd") continue;
      if (processedMaturitiesRef.current.has(item.id)) continue;
      const totalMonths = (item.years || item.durationYears || 0) * 12 + (item.extraMonths || item.durationMonths || 0);
      if (!totalMonths) continue;
      const maturityEpoch = instrumentStartEpoch(item.startDate) + totalMonths;
      if (maturityEpoch > effEpoch) continue; // hasn't matured yet relative to effective month
      const matM = maturityEpoch % 12 || 12;
      const matY = (maturityEpoch - matM) / 12;
      const matMonthId = toMonthId(matY, matM);
      const matDate = new Date(matY, matM - 1, 1);
      const maturityVal = bankCurrentValue(item, matDate);
      processedMaturitiesRef.current.add(item.id);
      toDeleteSipIds.push(item.id);
      maturityEntries.push({ monthId: matMonthId, name: item.name, amount: maturityVal });
    }

    for (const pol of policyItems) {
      if (processedMaturitiesRef.current.has(pol.id)) continue;
      const result = policyResults[pol.id];
      if (!result?.calculatedMaturityDate || !pol.maturityAmount) continue;
      const { month: matM0, year: matY } = result.calculatedMaturityDate;
      if (!matY) continue;
      const matEpoch = matY * 12 + (matM0 + 1);
      if (matEpoch > effEpoch) continue;
      const matMonthId = toMonthId(matY, matM0 + 1);
      processedMaturitiesRef.current.add(pol.id);
      toDeletePolIds.push(pol.id);
      maturityEntries.push({ monthId: matMonthId, name: pol.name, amount: pol.maturityAmount });
    }

    if (!toDeleteSipIds.length && !toDeletePolIds.length) return;

    setDashboardState(p => {
      let records = [...(p.monthlyRecords || [])];
      for (const { monthId, name, amount } of maturityEntries) {
        const entry = { label: `Maturity — ${name}`, amount };
        const existing = records.find(r => r.id === monthId);
        if (existing) {
          records = records.map(r => r.id === monthId
            ? { ...r, extraIncomes: [...(r.extraIncomes || []), entry] }
            : r);
        } else {
          records = [...records, { ...makeEmptyRecord(monthId), extraIncomes: [entry] }];
        }
      }
      return {
        ...p,
        sip: (p.sip || []).filter(item => !toDeleteSipIds.includes(item.id)),
        ...(toDeletePolIds.length ? { policy: (p.policy || []).filter(pol => !toDeletePolIds.includes(pol.id)) } : {}),
        monthlyRecords: records,
      };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoaded, user, dataLoading, needsRollover, effectiveNow, sipItems, policyItems, policyResults]);

  // ── Habit auto-ticking on tab change ──────────────────────────────────────
  useEffect(() => {
    if (!authLoaded || !user) return;
    const autoMap = { networth: "check_networth", goals: "check_goals", overview: "review_budget" };
    const habitId = autoMap[activeTab];
    if (!habitId) return;
    const today      = new Date().toISOString().slice(0, 10);
    const thisMonday = getISOWeekMonday(today);
    setDashboardState(p => {
      const h = p.habits ?? { weekStart: null, checked: [], perfectWeekCount: 0 };
      if (h.weekStart !== thisMonday) return p; // week reset handled by progression effect
      if (h.checked.includes(habitId)) return p;
      return { ...p, habits: { ...h, checked: [...h.checked, habitId] } };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, authLoaded, user, habits.weekStart]);

  // ── Auto-tick log_expenses when user manually adds an expense this week ──
  // Triggered by lastExpenseEntry changing, which only updates in onExpensesChange
  // when the user explicitly adds an item — not when template expenses are
  // copied into a new month record.
  useEffect(() => {
    if (!authLoaded || !user) return;
    if (!lastExpenseEntry) return;
    const today    = new Date().toISOString().slice(0, 10);
    const thisWeek = getISOWeekMonday(today);
    if (getISOWeekMonday(lastExpenseEntry) !== thisWeek) return;
    setDashboardState(p => {
      const h = p.habits ?? { weekStart: null, checked: [], perfectWeekCount: 0 };
      if (h.weekStart !== thisWeek) return p;
      if (h.checked.includes("log_expenses")) return p;
      return { ...p, habits: { ...h, checked: [...h.checked, "log_expenses"] } };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoaded, user, lastExpenseEntry, habits.weekStart]);

  // ── Habit completion toast ───────────────────────────────────────────────
  // Fires when a habit transitions from unchecked → checked in the current week.
  // Guard against initial data load: resets ref when data is loading.
  useEffect(() => {
    if (dataLoading || !authLoaded || !user) {
      prevHabitStateRef.current = { weekStart: null, checked: [] };
      return;
    }
    const prev = prevHabitStateRef.current;
    const curr = { weekStart: habits.weekStart, checked: habits.checked };
    if (prev.weekStart !== curr.weekStart) {
      prevHabitStateRef.current = curr;
      return;
    }
    const newlyChecked = curr.checked.filter(id => !prev.checked.includes(id));
    if (newlyChecked.length > 0) {
      setHabitToastQueue(q => [...q, ...newlyChecked]);
    }
    prevHabitStateRef.current = curr;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habits.weekStart, habits.checked, dataLoading, authLoaded, user]);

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
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--app-bg)", color: "var(--text-primary)" }}>

      {needsRollover && (
        <MonthRolloverModal
          missedMonths={missedMonths}
          sipItems={sipItems}
          loanItems={loanItems}
          loanResults={loanResults}
          navMap={navMap}
          navLoading={navLoading}
          monthlyRecords={monthlyRecords}
          holdings={holdings}
          effectiveNow={effectiveNow}
          policyItems={policyItems}
          policyResults={policyResults}
          constants={constants}
          onConfirm={(updatedSips, trimmedRecords, updatedHoldings, obAdjustment, missedWithdrawals, missedMaturities, updatedPolicies) => {
            // Snapshot the outgoing month so it appears in history
            const outgoingId = lastRolledOverMonth;
            let records = trimmedRecords;
            if (outgoingId) {
              // Build a full dead-data snapshot of the outgoing month
              const getSal = (r, label) => ({ amount: r.monthly.finalInHand, label });
              // Annual winner pick — consistent with salarySource and syncAutoInstruments
              const salarySnap = newR && oldR
                ? (newR.finalInHand >= oldR.finalInHand ? getSal(newR, "Salary · New Regime") : getSal(oldR, "Salary · Old Regime"))
                : newR ? getSal(newR, "Salary · New Regime")
                : oldR ? getSal(oldR, "Salary · Old Regime")
                : null;
              const sipSnap = sipItems
                .filter(item => item.mode !== "fd" && item.id !== "__epf_auto__" && item.id !== "__nps_auto__" && (item.monthlySIP || 0) > 0 && isActiveInMonth(item, outgoingId))
                .map(item => ({ name: item.name, amount: item.monthlySIP }));
              const swpSnap = swpItems
                .filter(item => isActiveInMonth(item, outgoingId))
                .map(item => ({ name: item.name, amount: item.monthlyWithdrawal }));
              const emiSnap = loanItems
                .map((item, i) => ({ name: item.name, emi: Math.round(loanResults[i]?.emi || 0) }))
                .filter((_, i) => (loanResults[i]?.emi || 0) > 0 && isActiveInMonth(loanItems[i], outgoingId));
              const monthSnap = { salarySnap, otherIncomesSnap: [...otherIncomes], swpSnap, epfSnap: epfMonthly, npsSnap: npsMonthly, sipSnap, emiSnap };

              const existing = records.find(r => r.id === outgoingId);
              if (!existing) {
                records = [...records, { ...makeEmptyRecord(outgoingId), expenses: [...expenseItems], ...monthSnap }];
              } else {
                records = records.map(r => r.id === outgoingId
                  ? { ...r, ...(!r.expenses ? { expenses: [...expenseItems] } : {}), ...monthSnap }
                  : r);
              }
            }

            // Option C: record withdrawals as extraIncomes in each missed month's historical record
            if (missedWithdrawals && Object.keys(missedWithdrawals).length > 0) {
              for (const [monthId, withdrawals] of Object.entries(missedWithdrawals)) {
                const newEntries = withdrawals.map(w => ({ label: `Withdrawal — ${w.name}`, amount: w.amount }));
                const existing = records.find(r => r.id === monthId);
                if (existing) {
                  records = records.map(r => r.id === monthId
                    ? { ...r, extraIncomes: [...(r.extraIncomes || []), ...newEntries] }
                    : r);
                } else {
                  records = [...records, { ...makeEmptyRecord(monthId), extraIncomes: newEntries }];
                }
              }
            }

            // Record maturity proceeds as extraIncomes in each matured instrument's month
            if (missedMaturities && missedMaturities.length > 0) {
              for (const { name, amount, monthId } of missedMaturities) {
                const entry = { label: `Maturity — ${name}`, amount };
                const existing = records.find(r => r.id === monthId);
                if (existing) {
                  records = records.map(r => r.id === monthId
                    ? { ...r, extraIncomes: [...(r.extraIncomes || []), entry] }
                    : r);
                } else {
                  records = [...records, { ...makeEmptyRecord(monthId), extraIncomes: [entry] }];
                }
              }
            }

            setDashboardState(p => {
              // Adjust current month OB if it has been set (user is tracking it)
              let finalRecords = records;
              const curId = effectiveNow;
              if (obAdjustment !== 0) {
                const curRec = finalRecords.find(r => r.id === curId);
                if (curRec && curRec.openingBalance !== null && curRec.openingBalance !== undefined) {
                  finalRecords = finalRecords.map(r => r.id === curId
                    ? { ...r, openingBalance: (r.openingBalance || 0) + obAdjustment }
                    : r);
                }
              }
              // Prune to the tier's history limit, keeping past records over future projections.
              // Future records are projections that auto-regenerate when navigated to;
              // past records are actual history snapshots that cannot be reconstructed.
              const historyLimit = lim("history");
              if (finalRecords.length > historyLimit) {
                const sorted = [...finalRecords].sort((a, b) => a.id < b.id ? -1 : 1);
                const pastAndCurrent = sorted.filter(r => r.id <= effectiveNow);
                const future = sorted.filter(r => r.id > effectiveNow);
                const keepPast = pastAndCurrent.slice(-historyLimit);
                const futureSlots = Math.max(0, historyLimit - keepPast.length);
                finalRecords = [...keepPast, ...future.slice(0, futureSlots)];
              }
              // Sweep loans that are now fully paid off as of effectiveNow.
              // Without this, paid-off loans linger in the list forever (occupying
              // a tier-cap slot and cluttering the instruments tab). Uses the same
              // loanCurrentBalance helper as the net-worth aggregator so "paid off"
              // means the exact same thing across the app.
              const sweepNow = new Date(effectiveNow + "-01");
              const survivingLoans = (p.loan || []).filter((item, i) => {
                const remaining = loanCurrentBalance(item, loanResults?.[i], sweepNow);
                return remaining > 0.5; // <₹0.50 rounding tolerance
              });

              return {
                ...p,
                sip: updatedSips,
                loan: survivingLoans,
                monthlyRecords: finalRecords,
                holdings: updatedHoldings ?? p.holdings,
                ...(updatedPolicies ? { policy: updatedPolicies } : {}),
                lastRolledOverMonth: effectiveNow,
                rolloverSnoozedAt: null,
              };
            });
            setDismissedRollover(true);
            setManualRolloverOpen(false);
          }}
          onDismiss={() => {
            setDismissedRollover(true);
            setManualRolloverOpen(false);
            const snoozeUntil = new Date();
            snoozeUntil.setDate(snoozeUntil.getDate() + 1);
            setDashboardState(p => ({ ...p, rolloverSnoozedAt: snoozeUntil.toISOString().slice(0, 10) }));
          }}
        />
      )}

      <CalcHeader
        icon={<img src="/favicon.png" alt="FinCalc" style={{ width: 24, height: 24, display: "block" }} />}
        title="Dashboard"
        subtitle=""
        grad={DASH_GRAD}
        helpContent={HELP.dashboard}
        lightMode={lightMode}
        setLightMode={setLightMode}
      />


      {/* ── Milestone toast ───────────────────────────────────────────────── */}
      {toastQueue.length > 0 && (
        <MilestoneToast items={toastQueue} onDismiss={() => setToastQueue([])} />
      )}

      {/* ── Habit completion toast ────────────────────────────────────────── */}
      {habitToastQueue.length > 0 && (
        <HabitToast items={habitToastQueue} onDismiss={() => setHabitToastQueue([])} />
      )}

      {/* ── Link impact celebration ──────────────────────────────────────── */}
      {celebrationData && (
        <ImpactCelebration
          data={celebrationData}
          onDone={() => setCelebrationData(null)}
        />
      )}

      {/* ── Export modal ─────────────────────────────────────────────────── */}
      <ExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        includeGoals={exportIncludeGoals}
        onToggleGoals={() => setExportIncludeGoals(p => !p)}
        goalsCount={goals.length}
        onGenerate={openReport}
      />

      {/* ── Onboarding wizard ────────────────────────────────────────────── */}
      {!dashboardState.onboardingDismissed && (
        <OnboardingWizard
          steps={onboardingSteps}
          open={onboardingOpen}
          onToggle={() => setOnboardingOpen(p => !p)}
          onDismiss={() => setDashboardState(p => ({ ...p, onboardingDismissed: true }))}
          setActiveTab={setActiveTab}
        />
      )}

      <CalcStatusBar loading={dashLoading} error={dashError} />
      {(navError || pricesUnavailable) && !dashError && (
        <div style={{ background:"rgba(var(--color-orange-rgb),0.07)", borderBottom:"1px solid rgba(var(--color-orange-rgb),0.15)", padding:"6px 24px", fontSize: "var(--fs-subtext)", color:"var(--color-orange)", fontWeight: "var(--fw-bold)", display:"flex", alignItems:"center", gap:6 }}>
          <AlertTriangle size={13} />
          Live price data unavailable — showing last cached values
        </div>
      )}

      <div style={{ maxWidth: 1060, margin: "0 auto", padding: isMobile ? "16px 16px 60px" : "22px 24px 68px", flex: 1, width: "100%" }}>

        <>
            {/* ── Tab bar ─────────────────────────────────────────────── */}
            <div style={{ position: "relative", marginBottom: 22 }}>
              {/* Right-edge fade — signals more tabs when bar overflows on narrow screens */}
              <div style={{ position: "absolute", right: 0, top: 0, bottom: 2, width: 48, background: "linear-gradient(to right, transparent, var(--card-bg))", pointerEvents: "none", zIndex: 1 }} />
              <div className="fc-tabs" style={{ display: "flex", gap: 0, borderBottom: "1.5px solid var(--row-border)", overflowX: "auto", alignItems: "flex-end", scrollbarWidth: "none", msOverflowStyle: "none" }}>
                {DASH_TABS.map(tab => {
                  const active = activeTab === tab.id;
                  const { Icon } = tab;
                  return (
                    <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                      style={{
                        padding: isMobile ? (active ? "8px 12px" : "8px 10px") : "9px 18px",
                        border: "none",
                        borderBottom: active ? "2.5px solid " + ACCENT : "2.5px solid transparent",
                        background: "none",
                        color: active ? ACCENT : "var(--text-muted)",
                        fontWeight: "var(--fw-bold)",
                        fontSize: "var(--fs-text)",
                        cursor: "pointer",
                        borderRadius: "6px 6px 0 0",
                        transition: "color 0.15s",
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                        display: "flex",
                        alignItems: "center",
                        gap: isMobile ? (active ? 5 : 0) : 6,
                      }}>
                      <Icon size={isMobile ? 17 : 15} strokeWidth={active ? 2.5 : 2} />
                      {/* Desktop: always show label. Mobile: show only for active tab */}
                      {(!isMobile || active) && <span>{tab.label}</span>}
                    </button>
                  );
                })}
                <div style={{ flex: 1 }} />
                {isAdmin && mockCurrentMonth && (
                  <button
                    onClick={() => {
                      setDashboardState(rolloverSnapshot);
                      setMockCurrentMonth(null);
                      setRolloverSnapshot(null);
                      setDismissedRollover(false);
                    }}
                    title="Restore state from before the rollover test"
                    style={{ marginBottom: 6, padding: "4px 10px", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", borderRadius: "var(--radius-sm)", border: "1px solid rgba(var(--accent-danger-rgb),0.25)", background: "rgba(var(--accent-danger-rgb),0.07)", color: "var(--accent-danger)", cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <RefreshCw size={11} /> Reset Test (back to {monthLabel(currentMonthId())})
                  </button>
                )}
              </div>
            </div>

            {/* ── Overview tab ────────────────────────────────────────── */}
            {activeTab === "overview" && (
              <>
                {/* Overview toolbar — rollover button (left) + export button (right) */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <button
                    onClick={() => { setManualRolloverOpen(true); setDismissedRollover(false); }}
                    disabled={!rolloverPending}
                    style={{ display: "flex", alignItems: "center", gap: 6, padding: isMobile ? "7px 12px" : "7px 14px", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", borderRadius: "var(--radius-md)", border: "none", background: rolloverPending ? "var(--accent-primary)" : "var(--chip-bg)", color: rolloverPending ? "var(--button-text)" : "var(--text-faint)", cursor: rolloverPending ? "pointer" : "not-allowed", opacity: rolloverPending ? 1 : 0.5, transition: "opacity 0.15s, background 0.15s" }}>
                    <RefreshCw size={13} />
                    Rollover to current month
                  </button>
                  <button
                    onClick={() => setExportModalOpen(true)}
                    style={{ display: "flex", alignItems: "center", gap: 6, padding: isMobile ? "7px 12px" : "7px 14px", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", borderRadius: "var(--radius-md)", border: "1px solid var(--row-border)", background: "var(--card-bg-subtle)", color: "var(--text-secondary)", cursor: "pointer", transition: "border-color 0.15s, color 0.15s" }}
                    onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--accent-primary)"; e.currentTarget.style.color = "var(--text-primary)"; }}
                    onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--row-border)"; e.currentTarget.style.color = "var(--text-secondary)"; }}>
                    <FileDown size={14} />
                    {isMobile ? "Export PDF" : "Export Financial Report"}
                  </button>
                </div>
                <BudgetSummaryCard
                  newR={newR}
                  oldR={oldR}
                  sipItems={sipItems}
                  swpItems={swpItems}
                  loanItems={loanItems}
                  loanResults={loanResults}
                  sipResults={sipResults}
                  swpResults={swpResults}
                  policyItems={policyItems}
                  policyResults={policyResults}
                  expenseItems={expenseItems}
                  yearlyExpenses={yearlyExpenses}
                  epfMonthly={epfMonthly}
                  npsMonthly={npsMonthly}
                  onExpensesChange={newExpenses => setDashboardState(p => {
                    const oldExpenses = p.expenses || [];
                    const addedItems  = newExpenses.filter(e => !oldExpenses.some(o => o.id === e.id));
                    const removedIds  = new Set(oldExpenses.filter(o => !newExpenses.some(e => e.id === o.id)).map(o => o.id));
                    const curMonth    = currentMonthId();
                    const updatedRecords = (p.monthlyRecords || []).map(rec => {
                      if (rec.id < curMonth || !rec.expenses) return rec;
                      let exps = rec.expenses;
                      if (removedIds.size > 0) exps = exps.filter(e => !removedIds.has(e.id));
                      if (addedItems.length > 0) {
                        const have = new Set(exps.map(e => e.id));
                        exps = [...exps, ...addedItems.filter(e => !have.has(e.id))];
                      }
                      return exps === rec.expenses ? rec : { ...rec, expenses: exps };
                    });
                    // Update expense streak when items are added
                    const streakUpdate = addedItems.length > 0
                      ? updateExpenseStreak(p.lastExpenseEntry, p.expenseStreakWeeks ?? 0)
                      : null;
                    return {
                      ...p,
                      expenses: newExpenses,
                      monthlyRecords: updatedRecords,
                      ...(streakUpdate ? { expenseStreakWeeks: streakUpdate.expenseStreakWeeks, lastExpenseEntry: new Date().toISOString().slice(0, 10) } : {}),
                    };
                  })}
                  onYearlyExpensesChange={newYearly => setDashboardState(p => ({ ...p, yearlyExpenses: newYearly }))}
                  otherIncomes={otherIncomes}
                  yearlyOtherIncomes={yearlyOtherIncomes}
                  onOtherIncomesChange={newInc => setDashboardState(p => ({ ...p, otherIncomes: newInc }))}
                  onYearlyOtherIncomesChange={newYInc => setDashboardState(p => ({ ...p, yearlyOtherIncomes: newYInc }))}
                  monthlyRecords={monthlyRecords}
                  onMonthlyRecordChange={recs => setDashboardState(p => ({ ...p, monthlyRecords: recs }))}
                  onSipItemsChange={newSips => setDashboardState(p => ({ ...p, sip: newSips }))}
                  onLoanItemsChange={newLoans => setDashboardState(p => ({ ...p, loan: newLoans }))}
                  navMap={navMap}
                  onAddSipPrefilled={onAddSipPrefilled}
                  holdings={holdings}
                  onHoldingsChange={fn => setDashboardState(p => ({ ...p, holdings: fn(p.holdings ?? {}) }))}
                  effectiveNow={effectiveNow}
                  lastRolledOverMonth={lastRolledOverMonth}
                  isAdmin={isAdmin}
                  stockPriceMap={stockPriceMap}
                  onRolloverTo={monthId => {
                    setRolloverSnapshot(JSON.parse(JSON.stringify(dashboardState)));
                    setMockCurrentMonth(monthId);
                    setDismissedRollover(false);
                  }}
                  onLinkExpense={impactData => {
                    setCelebrationData(impactData ?? null);
                  }}
                  onManualExpenseAdded={() => setDashboardState(p => {
                    const streakUpdate = updateExpenseStreak(p.lastExpenseEntry, p.expenseStreakWeeks ?? 0);
                    return { ...p, expenseStreakWeeks: streakUpdate.expenseStreakWeeks, lastExpenseEntry: new Date().toISOString().slice(0, 10) };
                  })}
                />
                {smartAlerts.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 8 }}>
                    {smartAlerts.map(a => <SmartTip key={a.id} type={a.type}>{a.msg}</SmartTip>)}
                  </div>
                )}
                <AIInsightsCard
                  userId={user?.uid}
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
                  goals={goals}
                  bankBalance={liquidCash}
                  goalFundingPcts={hsGoalFunding}
                  cryptoPriceMap={cryptoPriceMap}
                  goldData={goldData}
                  onInsightGenerated={() => {
                    setDashboardState(prev => ({ ...prev, aiInsightCount: (prev.aiInsightCount || 0) + 1 }));
                  }}
                />
                <TabInsightCard
                  topic="insurance"
                  title="Insurance Audit"
                  description="AI review of your coverage gaps"

                  userId={user?.uid}
                  payload={{ expenseItems, yearlyExpenses, newR, oldR, ageGroup, riskAppetite }}
                  ageGroup={ageGroup}
                  riskAppetite={riskAppetite}
                  onAgeGroupChange={v => setDashboardState(p => ({ ...p, ageGroup: v }))}
                  onRiskChange={v => setDashboardState(p => ({ ...p, riskAppetite: v }))}
                />
              </>
            )}

            {/* ── Net Worth tab ────────────────────────────────────────── */}
            {activeTab === "networth" && (
              <>
                <ScheduledTransactionsCard sipItems={sipItems} loanItems={loanItems} sipResults={sipResults} effectiveNow={effectiveNow} />
                <HoldingsCard
                  sipItems={sipItems}
                  loanItems={loanItems}
                  loanResults={loanResults}
                  newR={newR}
                  oldR={oldR}
                  holdings={holdings}
                  onHoldingsChange={newH => setDashboardState(p => ({ ...p, holdings: newH }))}
                  onSipItemChange={(id, patch) => setDashboardState(p => ({ ...p, sip: p.sip.map(i => i.id === id ? { ...i, ...patch } : i) }))}
                  onRemoveStock={handleRemoveStock}
                  navMap={navMap}
                  stockPriceMap={stockPriceMap}
                  cryptoPriceMap={cryptoPriceMap}
                  goldData={goldData}
                  effectiveNow={effectiveNow}
                  lastRolledOverMonth={lastRolledOverMonth}
                  priceHistory={priceHistory}
                  limits={limits}
                  tierLimits={tierLimits}
                  goldImportDuty={goldImportDuty}
                />
              </>
            )}

            {/* ── Goals tab ───────────────────────────────────────────── */}
            {activeTab === "goals" && (
              <>
                <GoalSection
                  goals={goals}
                  goalLimit={lim("goal")}
                  onGoalsChange={newGoals => {
                    setDashboardState(p => ({ ...p, goals: newGoals }));
                  }}
                  sipItems={sipItems}
                  sipResults={sipResults}
                  holdingItems={holdings.items || []}
                  stockItems={holdings.stocks || []}
                  stockPriceMap={stockPriceMap}
                  pfCorpus={pfCorpus}
                  npsCorpus={npsCorpus}
                  pfCurrentValue={pfCurrentValue}
                  npsCurrentValue={npsCurrentValue}
                  sipCurrentValues={sipCurrentValues}
                  goldItems={holdings.golds || []}
                  goldData={goldData}
                  cryptoItems={holdings.cryptos || []}
                  cryptoPriceMap={cryptoPriceMap}
                  snapshotNow={lastRolledOverMonth ? new Date(lastRolledOverMonth + "-01") : new Date()}
                />
                <TabInsightCard
                  topic="goals"
                  title="Goal Planning Analysis"
                  description="AI review of your progress and required SIPs per goal"

                  userId={user?.uid}
                  payload={{ goals, goalFundingPcts: hsGoalFunding, sipItems, newR, oldR, ageGroup, riskAppetite }}
                  ageGroup={ageGroup}
                  riskAppetite={riskAppetite}
                  onAgeGroupChange={v => setDashboardState(p => ({ ...p, ageGroup: v }))}
                  onRiskChange={v => setDashboardState(p => ({ ...p, riskAppetite: v }))}
                />
                <TabInsightCard
                  topic="retirement"
                  title="Retirement Readiness"
                  description="Corpus projection, FIRE analysis, and monthly shortfall"

                  userId={user?.uid}
                  payload={{ sipItems, holdings, goals, expenseItems, yearlyExpenses, bankBalance: liquidCash, newR, oldR, ageGroup, riskAppetite }}
                  ageGroup={ageGroup}
                  riskAppetite={riskAppetite}
                  onAgeGroupChange={v => setDashboardState(p => ({ ...p, ageGroup: v }))}
                  onRiskChange={v => setDashboardState(p => ({ ...p, riskAppetite: v }))}
                />
              </>
            )}

            {/* ── Instruments tab ─────────────────────────────────────── */}
            {activeTab === "instruments" && (
              <>
                {/* SIP */}
                <div style={{ marginBottom: 16 }}>
                  <button onClick={() => sipItems.length < lim("sip") && onAddSip?.()} disabled={sipItems.length >= lim("sip")}
                    title={sipItems.length >= lim("sip") ? limMsg(sipItems.length, "sip") : undefined}
                    style={{ padding: "7px 14px", borderRadius: "var(--radius-md)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
                      cursor: sipItems.length >= lim("sip") ? "not-allowed" : "pointer",
                      background: sipItems.length >= lim("sip") ? "var(--chip-bg)" : "var(--accent-primary)",
                      color: sipItems.length >= lim("sip") ? "var(--text-disabled)" : "var(--button-text)",
                      border: sipItems.length >= lim("sip") ? "1px solid var(--card-border)" : "none",
                      opacity: sipItems.length >= lim("sip") ? 0.5 : 1, transition: "opacity 0.2s" }}>
                    {sipItems.length >= lim("sip") ? `Investment (${fmtLim("sip")}/${fmtLim("sip")} full)` : `+ Add Investment (${sipItems.length}/${fmtLim("sip")})`}
                  </button>
                  {sipItems.length >= lim("sip") && <UpgradePrompt feature="investments" freeLimit={freeLim("sip")} proLimit={proLim("sip")} />}
                </div>
                {sipItems.length > 0 ? (
                  <div style={{ overflowX: "auto", display: "flex", gap: 16, paddingBottom: 16 }}>
                    {sipItems.map((item, i) => (
                      <SIPCard key={item.id} item={item} result={sipResults?.[i] ?? DEFAULT_SIP_RESULT}
                        currentValue={sipCurrentValues?.[i]}
                        now={effectiveNow ? new Date(effectiveNow + "-01") : undefined}
                        onRemove={item.id === "__epf_auto__" || item.id === "__nps_auto__" ? undefined : () => removeSip(item.id)}
                        onView={onViewSip ? () => onViewSip(item) : undefined}
                        onRename={item.id === "__epf_auto__" || item.id === "__nps_auto__" ? undefined : () => setRenameTarget({ type: "sip", id: item.id, currentName: item.name })} />
                    ))}
                  </div>
                ) : (
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)", padding: "10px 0 24px", fontStyle: "italic" }}>
                    No investments saved yet — click above to add one (SIP, FD, or RD).
                  </div>
                )}

                {/* SWP */}
                <div style={{ marginBottom: 16 }}>
                  <button onClick={() => swpItems.length < lim("swp") && onAddSwp?.()} disabled={swpItems.length >= lim("swp")}
                    title={swpItems.length >= lim("swp") ? limMsg(swpItems.length, "swp") : undefined}
                    style={{ padding: "7px 14px", borderRadius: "var(--radius-md)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
                      cursor: swpItems.length >= lim("swp") ? "not-allowed" : "pointer",
                      background: swpItems.length >= lim("swp") ? "var(--chip-bg)" : "var(--accent-primary)",
                      color: swpItems.length >= lim("swp") ? "var(--text-disabled)" : "var(--button-text)",
                      border: swpItems.length >= lim("swp") ? "1px solid var(--card-border)" : "none",
                      opacity: swpItems.length >= lim("swp") ? 0.5 : 1, transition: "opacity 0.2s" }}>
                    {swpItems.length >= lim("swp") ? `SWP (${fmtLim("swp")}/${fmtLim("swp")} full)` : `+ Add SWP (${swpItems.length}/${fmtLim("swp")})`}
                  </button>
                  {swpItems.length >= lim("swp") && <UpgradePrompt feature="SWP plans" freeLimit={freeLim("swp")} proLimit={proLim("swp")} />}
                </div>
                {swpItems.length > 0 ? (
                  <div style={{ overflowX: "auto", display: "flex", gap: 16, paddingBottom: 16 }}>
                    {swpItems.map((item, i) => (
                      <SWPCard key={item.id} item={item} result={swpResults?.[i] ?? DEFAULT_SWP_RESULT} onRemove={() => removeSwp(item.id)} onView={onViewSwp ? () => onViewSwp(item) : undefined} onRename={() => setRenameTarget({ type: "swp", id: item.id, currentName: item.name })} />
                    ))}
                  </div>
                ) : (
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)", padding: "10px 0 24px", fontStyle: "italic" }}>
                    No SWP plans saved yet — click above to add one.
                  </div>
                )}

                {/* Loans */}
                <div style={{ marginBottom: 16 }}>
                  <button onClick={() => loanItems.length < lim("loan") && onAddLoan?.()} disabled={loanItems.length >= lim("loan")}
                    title={loanItems.length >= lim("loan") ? limMsg(loanItems.length, "loan") : undefined}
                    style={{ padding: "7px 14px", borderRadius: "var(--radius-md)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
                      cursor: loanItems.length >= lim("loan") ? "not-allowed" : "pointer",
                      background: loanItems.length >= lim("loan") ? "var(--chip-bg)" : "var(--accent-primary)",
                      color: loanItems.length >= lim("loan") ? "var(--text-disabled)" : "var(--button-text)",
                      border: loanItems.length >= lim("loan") ? "1px solid var(--card-border)" : "none",
                      opacity: loanItems.length >= lim("loan") ? 0.5 : 1, transition: "opacity 0.2s" }}>
                    {loanItems.length >= lim("loan") ? `Loan (${fmtLim("loan")}/${fmtLim("loan")} full)` : `+ Add Loan (${loanItems.length}/${fmtLim("loan")})`}
                  </button>
                  {loanItems.length >= lim("loan") && <UpgradePrompt feature="loans" freeLimit={freeLim("loan")} proLimit={proLim("loan")} />}
                </div>
                {loanItems.length > 0 ? (
                  <div style={{ overflowX: "auto", display: "flex", gap: 16, paddingBottom: 16 }}>
                    {loanItems.map((item, i) => (
                      <LoanCard key={item.id} item={item} result={loanResults?.[i] ?? DEFAULT_EMI_RESULT} onRemove={() => removeLoan(item.id)} onView={onViewLoan ? () => onViewLoan(item) : undefined} onRename={() => setRenameTarget({ type: "loan", id: item.id, currentName: item.name })} />
                    ))}
                  </div>
                ) : (
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)", padding: "10px 0 24px", fontStyle: "italic" }}>
                    No loans saved yet — click above to add one.
                  </div>
                )}

                {/* Policy / Insurance Plans */}
                <div style={{ marginBottom: 16 }}>
                  <PrimaryButton
                    onClick={() => onAddPolicy?.()}
                    disabled={policyItems.length >= lim("policy")}
                    title={policyItems.length >= lim("policy") ? limMsg(policyItems.length, "policy") : undefined}
                    size="sm"
                  >
                    {policyItems.length >= lim("policy") ? `Policy (${fmtLim("policy")}/${fmtLim("policy")} full)` : `+ Add Policy (${policyItems.length}/${fmtLim("policy")})`}
                  </PrimaryButton>
                  {policyItems.length >= lim("policy") && <UpgradePrompt feature="policies" freeLimit={freeLim("policy")} proLimit={proLim("policy")} />}
                </div>
                {policyItems.length > 0 ? (
                  <div style={{ overflowX: "auto", display: "flex", gap: 16, paddingBottom: 16 }}>
                    {policyItems.map(pol => (
                      <PolicyCard key={pol.id} pol={pol}
                        onResult={handlePolicyResult}
                        onRemove={() => removePolicy(pol.id)}
                        onView={onViewPolicy ? () => onViewPolicy(pol) : undefined}
                        onRename={() => setRenameTarget({ type: "policy", id: pol.id, currentName: pol.name })} />
                    ))}
                  </div>
                ) : (
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)", padding: "10px 0 24px", fontStyle: "italic" }}>
                    No policies saved yet — click above to add one.
                  </div>
                )}

                <TabInsightCard
                  topic="portfolio"
                  title="Portfolio Analysis"
                  description="Deep-dive: equity LTCG/STCG, MF category mix, rebalancing"

                  userId={user?.uid}
                  payload={{ sipItems, holdings, bankBalance: liquidCash, cryptoPriceMap, goldData, newR, oldR, ageGroup, riskAppetite }}
                  ageGroup={ageGroup}
                  riskAppetite={riskAppetite}
                  onAgeGroupChange={v => setDashboardState(p => ({ ...p, ageGroup: v }))}
                  onRiskChange={v => setDashboardState(p => ({ ...p, riskAppetite: v }))}
                />
                <TabInsightCard
                  topic="debt"
                  title="Debt Strategy"
                  description="DTI, avalanche vs snowball, prepayment ROI"

                  userId={user?.uid}
                  payload={{ loanItems, newR, oldR, bankBalance: liquidCash, ageGroup, riskAppetite }}
                  ageGroup={ageGroup}
                  riskAppetite={riskAppetite}
                  onAgeGroupChange={v => setDashboardState(p => ({ ...p, ageGroup: v }))}
                  onRiskChange={v => setDashboardState(p => ({ ...p, riskAppetite: v }))}
                />
              </>
            )}

            {/* ── Tax & Salary tab ────────────────────────────────────── */}
            {activeTab === "tax" && (
              <>
                <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
                  {[
                    { id: "new-tax", label: newTax ? <><Check size={13} /> New Regime</> : `+ New Regime`, grad: NEW_GRAD, inactive: !!newTax, title: newTax ? "Remove this card first to replace it" : undefined },
                    { id: "old-tax", label: oldTax ? <><Check size={13} /> Old Regime</> : `+ Old Regime`, grad: OLD_GRAD, inactive: !!oldTax, title: oldTax ? "Remove this card first to replace it" : undefined },
                  ].map(({ id, label, grad, inactive, title }) => (
                    <button key={id} onClick={() => !inactive && navigate(`/${id}`)} disabled={inactive} title={title}
                      style={{ padding: "7px 14px", borderRadius: "var(--radius-md)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
                        cursor: inactive ? "not-allowed" : "pointer",
                        background: inactive ? "var(--chip-bg)" : grad,
                        color: inactive ? "var(--text-secondary)" : "var(--button-text)",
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
                        borderRadius: "var(--radius-lg)", padding: "16px 20px", marginBottom: 16,
                        display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                        <div style={{ width: 44, height: 44, borderRadius: "var(--radius-md)", background: winnerGrad, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          <Trophy size={20} color="var(--button-text)" />
                        </div>
                        <div>
                          <div style={{ color: winnerAcc, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)" }}>{winnerLabel} is better for you</div>
                          <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", marginTop: 2 }}>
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
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)", padding: "10px 0 24px", fontStyle: "italic" }}>
                    No salary scenarios saved yet — use the buttons above to add one.
                  </div>
                )}
                <TabInsightCard
                  topic="tax"
                  title="Tax Optimisation"
                  description="80C gap, NPS 80CCD(1B), regime savings, LTCG/STCG strategy"

                  userId={user?.uid}
                  payload={{ newR, oldR, sipItems, epfMonthly, ageGroup, riskAppetite }}
                  ageGroup={ageGroup}
                  riskAppetite={riskAppetite}
                  onAgeGroupChange={v => setDashboardState(p => ({ ...p, ageGroup: v }))}
                  onRiskChange={v => setDashboardState(p => ({ ...p, riskAppetite: v }))}
                />
              </>
            )}

            {/* ── Watchlist tab ────────────────────────────────────────────── */}
            {activeTab === "watchlist" && (
              <WatchlistCard
                watchlist={watchlist}
                stockPriceMap={stockPriceMap}
                cryptoPriceMap={cryptoPriceMap}
                navMap={navMap}
                goldData={goldData}
                priceHistory={priceHistory}
                pricesUnavailable={pricesUnavailable}
                onWatchlistChange={newList => setDashboardState(p => ({ ...p, watchlist: newList }))}
                isMobile={isMobile}
                limits={limits}
                goldImportDuty={goldImportDuty}
              />
            )}

            {/* ── Journey tab ──────────────────────────────────────────────── */}
            {activeTab === "progress" && (
              <JourneyTab
                milestones={milestones}
                streakDays={streakDays}
                expenseStreakWeeks={expenseStreakWeeks}
                habits={habits}
                onHabitTick={habitId => setDashboardState(p => {
                  const h = p.habits ?? { weekStart: null, checked: [], perfectWeekCount: 0 };
                  const today = new Date().toISOString().slice(0, 10);
                  const thisMonday = getISOWeekMonday(today);
                  if (h.weekStart !== thisMonday) return p;
                  if (h.checked.includes(habitId)) return p;
                  return { ...p, habits: { ...h, checked: [...h.checked, habitId] } };
                })}
                netWorth={hsNetWorth}
                goalFundingPcts={hsGoalFunding}
                sipItems={sipItems}
                swpItems={swpItems}
                loanItems={loanItems}
                policyItems={policyItems}
                holdings={holdings}
                stockPriceMap={stockPriceMap}
                expenseItems={expenseItems}
                yearlyExpenses={yearlyExpenses}
                otherIncomes={otherIncomes}
                goals={goals}
                consecutiveCounts={consecutiveCounts}
                salaryAmt={(newR?.monthly?.finalInHand ?? 0) || (oldR?.monthly?.finalInHand ?? 0)}
                aiInsightCount={aiInsightCount}
                taxOptimised={!!(newTax && oldTax)}
                hasGeneratedReport={dashboardState.hasGeneratedReport ?? false}
              />
            )}
        </>
      </div>

      <FloatingCalculator grad={DASH_GRAD} primary={ACCENT} shadow="rgba(var(--accent-primary-rgb),0.3)" />

      {/* Rename modal */}
      {renameTarget && (
        <NameInputModal
          isOpen
          title={renameTarget.type === "sip" ? "Rename Investment" : renameTarget.type === "swp" ? "Rename SWP" : renameTarget.type === "policy" ? "Rename Policy" : "Rename Loan"}
          placeholder={renameTarget.currentName}
          initialValue={renameTarget.currentName}
          existingNames={
            renameTarget.type === "sip"    ? sipItems.filter(i => i.id !== renameTarget.id).map(i => i.name) :
            renameTarget.type === "swp"    ? swpItems.filter(i => i.id !== renameTarget.id).map(i => i.name) :
            renameTarget.type === "policy" ? policyItems.filter(i => i.id !== renameTarget.id).map(i => i.name) :
            loanItems.filter(i => i.id !== renameTarget.id).map(i => i.name)
          }
          onConfirm={name => {
            if (renameTarget.type === "sip")         renameSip(renameTarget.id, name);
            else if (renameTarget.type === "swp")    renameSwp(renameTarget.id, name);
            else if (renameTarget.type === "policy") renamePolicy(renameTarget.id, name);
            else                                     renameLoan(renameTarget.id, name);
            setRenameTarget(null);
          }}
          onCancel={() => setRenameTarget(null)}
        />
      )}
    </div>
  );
}