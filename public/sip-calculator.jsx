// ─────────────────────────────────────────────────────────────────────────────
// SIP INVESTMENT CALCULATOR  •  with Extra One-off & Recurring Investments
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useRef, useMemo } from "react";
import { useCalcResult } from "./api";
import { useIsMobile } from "./use-mobile";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer,
} from "recharts";
import {
  cur, lakh, pct, fmtINR,
  inputBase,
  BAR_RADIUS, AXIS_TICK,
  Card, SectionTitle, StatCard,
  Input, Slider, MonthYearPicker,
  ChartTooltip, FieldHelp,
  CalcHeader,
  FloatingCalculator,
  FloatingAddToDashboard,
  CollapsibleSection,
} from "./shared-ui";
import { HELP } from "./help-content";

const GRAD   = "linear-gradient(135deg, #10b981 0%, #059669 100%)";
const ACCENT = "#10b981";
const G2     = "#34d399";
const BLUE   = "#38bdf8";
const PURPLE = "#a855f7";
const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

// ── Fund category definitions (exported for dashboard & AI insights) ────────
export const FUND_CATEGORIES = [
  { value: "index",         label: "Index Fund",              risk: "Low-Med",  riskCol: "#38bdf8",  hint: "Tracks Nifty/Sensex — low cost, tax-efficient.  Typical CAGR: 11–13%",  typicalReturn: 12  },
  { value: "large_cap",     label: "Large Cap",               risk: "Low-Med",  riskCol: "#38bdf8",  hint: "Blue-chip companies — stable and resilient.  Typical CAGR: 10–13%",     typicalReturn: 11  },
  { value: "mid_cap",       label: "Mid Cap",                 risk: "Medium",   riskCol: "#f59e0b",  hint: "Mid-sized companies — higher growth potential.  Typical CAGR: 13–17%",   typicalReturn: 15  },
  { value: "small_cap",     label: "Small Cap",               risk: "High",     riskCol: "#ef4444",  hint: "Small companies — aggressive growth, volatile.  Typical CAGR: 14–19%",   typicalReturn: 16  },
  { value: "multi_cap",     label: "Multi / Flexi Cap",       risk: "Medium",   riskCol: "#f59e0b",  hint: "Diversified across large, mid & small cap.  Typical CAGR: 12–16%",       typicalReturn: 14  },
  { value: "hybrid",        label: "Hybrid / Balanced",       risk: "Low-Med",  riskCol: "#38bdf8",  hint: "Equity + Debt mix — moderate growth & stability.  Typical CAGR: 9–12%",  typicalReturn: 10  },
  { value: "elss",          label: "ELSS (Tax Saver)",        risk: "Medium",   riskCol: "#f59e0b",  hint: "Equity-linked, 80C deduction, 3-yr lock-in.  Typical CAGR: 12–15%",      typicalReturn: 13  },
  { value: "debt",          label: "Debt Fund",               risk: "Low",      riskCol: "#10b981",  hint: "Bonds, G-Secs — low risk, capital preservation.  Typical CAGR: 6–8%",   typicalReturn: 7   },
  { value: "gold",          label: "Gold / Silver Fund",      risk: "Medium",   riskCol: "#f59e0b",  hint: "Commodity hedge — inflation protection.  Typical CAGR: 8–12%",           typicalReturn: 10  },
  { value: "international", label: "International Fund",      risk: "Med-High",     riskCol: "#a855f7",  hint: "Global diversification, currency risk.  Typical CAGR: 10–15%",          typicalReturn: 12   },
  { value: "general",       label: "General / Other",         risk: "Unspecified",  riskCol: "#94a3b8",  hint: "",                                                                      typicalReturn: null },
];

const ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="28" height="28">
    <polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>
  </svg>
);

// ── Helpers ─────────────────────────────────────────────────────────────────
function matchExtra(e, yr, m) {
  if (e.type === "onetime")   return e.year === yr && e.month === m;
  if (e.type === "recurring") return e.recMonth === m && yr >= e.fromYear && yr <= e.toYear;
  return false;
}

// ── Default SIP result shape ─────────────────────────────────────────────────
const DEFAULT_SIP_RESULT = {
  rows: [], totalInvested: 0, finalValue: 0, finalInflAdj: 0,
  totalGain: 0, extraInvTotal: 0, extraWdrTotal: 0, absoluteReturn: 0,
  totalCGTax: 0, totalLTCGGain: 0, totalSTCGGain: 0, cgIsDebt: false,
  totalBankInterest: 0, totalBankInterestTax: 0,
};

// ── Effective monthly rate for a given annual rate + compounding:
//    monthly: r/12 · quarterly: (1+r/4)^(1/3)−1 · HY: (1+r/2)^(1/6)−1 · yearly: (1+r)^(1/12)−1
function effectiveMonthlyRate(annualRate, compounding) {
  const r = annualRate / 100;
  if (compounding === "quarterly")  return Math.pow(1 + r / 4, 1 / 3) - 1;
  if (compounding === "halfyearly") return Math.pow(1 + r / 2, 1 / 6) - 1;
  if (compounding === "yearly")     return Math.pow(1 + r,     1 / 12) - 1;
  return r / 12; // monthly (default for SIP)
}

function calcSIP(s) {
  const mode       = s.mode ?? "sip";
  const isRD       = mode === "rd";
  const isFD       = mode === "fd";
  const isBankMode = isRD || isFD;
  const compounding  = isBankMode ? (s.compounding ?? "quarterly") : "monthly";
  // Expense ratio reduces the effective growth rate year-over-year (SIP only)
  const effectiveReturn = !isBankMode ? Math.max(0, s.returnRate - (s.expenseRatio || 0)) : s.returnRate;
  const monthlyRate  = isBankMode
    ? effectiveMonthlyRate(s.returnRate, compounding)
    : effectiveReturn / 100 / 12;
  const taxSlab   = isBankMode ? ((s.taxSlab ?? 30) / 100) : 0;
  const extraInv  = isBankMode ? [] : (s.extraInvestments || []);
  const extraWdr  = isBankMode ? [] : (s.extraWithdrawals || []);
  const isDebt    = !isBankMode && (s.category ?? "index") === "debt";

  // RD starts with no lump sum; FD starts with no monthly
  let balance      = isRD ? 0 : s.lumpsum;
  let monthlySIP   = isFD ? 0 : s.monthlySIP;
  let totalInvested = balance;
  let costBasis     = balance;
  let extraInvTotal = 0, extraWdrTotal = 0;
  let totalBankInterest = 0, totalBankInterestTax = 0;
  const rows = [];

  for (let yr = 1; yr <= s.years; yr++) {
    const startValue  = balance;
    const sipThisYear = monthlySIP;
    let yearExtraInv = 0, yearExtraWdr = 0;
    let yearLTCGGain = 0, yearSTCGGain = 0;

    for (let m = 1; m <= 12; m++) {
      if (!isBankMode) {
        const invAmt = extraInv.reduce((sum, e) => sum + (matchExtra(e, yr, m) ? e.amount : 0), 0);
        if (invAmt > 0) { balance += invAmt; totalInvested += invAmt; costBasis += invAmt; yearExtraInv += invAmt; extraInvTotal += invAmt; }
        const wdrAmt = extraWdr.reduce((sum, e) => sum + (matchExtra(e, yr, m) ? e.amount : 0), 0);
        if (wdrAmt > 0) {
          const costFrac    = balance > 0 ? Math.min(wdrAmt / balance, 1) : 0;
          const wdrCost     = costBasis * costFrac;
          const wdrGain     = Math.max(0, wdrAmt - wdrCost);
          const totalMonths = (yr - 1) * 12 + m;
          const ltcgFrac    = totalMonths > 12 ? Math.min((totalMonths - 12) / totalMonths, 1) : 0;
          yearLTCGGain += wdrGain * ltcgFrac;
          yearSTCGGain += wdrGain * (1 - ltcgFrac);
          costBasis = Math.max(0, costBasis - wdrCost);
          balance -= wdrAmt; yearExtraWdr += wdrAmt; extraWdrTotal += wdrAmt;
        }
      }
      costBasis += monthlySIP;
      balance = balance * (1 + monthlyRate) + monthlySIP;
    }
    totalInvested += sipThisYear * 12;

    const yearInterest    = isBankMode ? (balance - startValue - sipThisYear * 12) : 0;
    const yearInterestTax = isBankMode ? yearInterest * taxSlab : 0;
    const yearCGTax       = !isBankMode ? (isDebt ? 0 : Math.max(0, yearLTCGGain - 125000) * 0.125 + yearSTCGGain * 0.20) : 0;
    if (isBankMode) { totalBankInterest += yearInterest; totalBankInterestTax += yearInterestTax; }

    rows.push({
      year: yr,
      monthlySIP:       sipThisYear,
      startValue,
      endValue:         balance,
      inflAdj:          balance / Math.pow(1 + s.inflationRate / 100, yr),
      totalInvested,
      extraInvThisYear: yearExtraInv,
      extraWdrThisYear: yearExtraWdr,
      cgLTCGGain:       yearLTCGGain,
      cgSTCGGain:       yearSTCGGain,
      cgTax:            yearCGTax,
      yearInterest,
      yearInterestTax,
    });
    if (!isBankMode) monthlySIP = monthlySIP * (1 + s.stepUp / 100);
  }

  // ── Extra months beyond full years ───────────────────────────────────────
  const extraMonths = Math.min(11, Math.max(0, Math.round(s.extraMonths || 0)));
  if (extraMonths > 0) {
    const startValue  = balance;
    const sipThisYear = monthlySIP;
    let partialInterest = 0;
    for (let m = 1; m <= extraMonths; m++) {
      costBasis += monthlySIP;
      const prevBalance = balance;
      balance = balance * (1 + monthlyRate) + monthlySIP;
      if (isBankMode) partialInterest += (balance - prevBalance - monthlySIP);
    }
    const partialInvested = sipThisYear * extraMonths;
    totalInvested += partialInvested;
    const partialInterestTax = isBankMode ? partialInterest * taxSlab : 0;
    if (isBankMode) { totalBankInterest += partialInterest; totalBankInterestTax += partialInterestTax; }
    const totalYearFrac = s.years + extraMonths / 12;
    rows.push({
      year: totalYearFrac,
      monthlySIP:       sipThisYear,
      startValue,
      endValue:         balance,
      inflAdj:          balance / Math.pow(1 + s.inflationRate / 100, totalYearFrac),
      totalInvested,
      extraInvThisYear: 0,
      extraWdrThisYear: 0,
      cgLTCGGain:       0,
      cgSTCGGain:       0,
      cgTax:            0,
      yearInterest:     partialInterest,
      yearInterestTax:  partialInterestTax,
    });
  }

  const last          = rows[rows.length - 1];
  const totalGain     = last.endValue - last.totalInvested;
  const totalCGTax    = rows.reduce((sum, r) => sum + r.cgTax, 0);
  const totalLTCGGain = rows.reduce((sum, r) => sum + r.cgLTCGGain, 0);
  const totalSTCGGain = rows.reduce((sum, r) => sum + r.cgSTCGGain, 0);
  return {
    rows, totalInvested: last.totalInvested, finalValue: last.endValue,
    finalInflAdj: last.inflAdj, totalGain, extraInvTotal, extraWdrTotal,
    absoluteReturn: (totalGain / last.totalInvested) * 100,
    totalCGTax, totalLTCGGain, totalSTCGGain, cgIsDebt: isDebt,
    totalBankInterest, totalBankInterestTax,
  };
}

// (baseline computed via API — see SIPCalculator below)

// ── Extra Transactions UI (investments + withdrawals) ─────────────────────────
function ExtraTransactionsPanel({ investments, setInvestments, withdrawals, setWithdrawals, years, accent, startDate }) {
  const [startM, startY] = (startDate || "0-2026").split("-").map(Number);
  const BLANK_ONE = { type: "onetime",   amount: 0, year: 1, month: 1 };
  const BLANK_REC = { type: "recurring", amount: 0, recMonth: 1, fromYear: 1, toYear: years };
  const [kind, setKind] = useState("investment"); // "investment" | "withdrawal"
  const [tab,  setTab]  = useState("onetime");
  const [form, setForm] = useState(BLANK_ONE);
  const [rawAmt, setRawAmt] = useState("");
  const sf = k => v => setForm(p => ({ ...p, [k]: v }));

  const isInv   = kind === "investment";
  const kindCol = isInv ? ACCENT : "#ef4444";

  const addEntry = () => {
    if (!form.amount) return;
    const entry = { id: Date.now(), ...form };
    if (isInv) setInvestments(p => [...p, entry]);
    else       setWithdrawals(p => [...p, entry]);
    setForm(tab === "onetime" ? BLANK_ONE : BLANK_REC);
    setRawAmt("");
  };
  const removeInv = id => setInvestments(p => p.filter(e => e.id !== id));
  const removeWdr = id => setWithdrawals(p => p.filter(e => e.id !== id));

  const yOpts = Array.from({ length: years }, (_, i) => [String(i + 1), String(startY + i)]);
  const mOpts = MONTH_NAMES.map((mn, i) => [String(i + 1), mn]);

  const tabStyle = active => ({
    padding: "5px 14px", borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: "pointer",
    background: active ? accent : "var(--chip-bg)",
    color: active ? "#fff" : "var(--text-secondary)",
    border: "none",
  });

  // Combined list sorted by kind then id
  const allEntries = [
    ...investments.map(e => ({ ...e, kind: "investment" })),
    ...withdrawals.map(e => ({ ...e, kind: "withdrawal" })),
  ];

  return (
    <div>
      {/* Kind toggle */}
      <div style={{ display: "flex", gap: 6, marginBottom: 10, background: "var(--chip-bg)", borderRadius: 10, padding: 4 }}>
        {[["investment", "➕ Investment"], ["withdrawal", "➖ Withdrawal"]].map(([v, l]) => (
          <button key={v} onClick={() => setKind(v)} style={{
            flex: 1, padding: "6px 0", borderRadius: 7, fontSize: 12, fontWeight: 700, cursor: "pointer", border: "none",
            background: kind === v ? (v === "investment" ? ACCENT : "#ef4444") : "transparent",
            color: kind === v ? "#fff" : "var(--text-secondary)",
            transition: "all 0.15s",
          }}>{l}</button>
        ))}
      </div>

      {/* One-off / Recurring tab */}
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        {[["onetime", "One-off"], ["recurring", "Recurring"]].map(([v, l]) => (
          <button key={v} style={tabStyle(tab === v)} onClick={() => { setTab(v); setForm(v === "onetime" ? BLANK_ONE : BLANK_REC); }}>{l}</button>
        ))}
      </div>

      {/* Form — row 1: date selectors */}
      <div style={{ display: "grid", gap: 8, gridTemplateColumns: tab === "onetime" ? "1fr 1fr" : "1fr 1fr 1fr", marginBottom: 8 }}>
        {tab === "onetime" ? (
          <>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", marginBottom: 4 }}>Year</div>
              <select value={form.year} onChange={e => sf("year")(+e.target.value)} style={selStyle}>
                {yOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
              </select>
            </div>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", marginBottom: 4 }}>Month</div>
              <select value={form.month} onChange={e => sf("month")(+e.target.value)} style={selStyle}>
                {mOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
              </select>
            </div>
          </>
        ) : (
          <>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", marginBottom: 4 }}>Month</div>
              <select value={form.recMonth} onChange={e => sf("recMonth")(+e.target.value)} style={selStyle}>
                {mOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
              </select>
            </div>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", marginBottom: 4 }}>From Yr</div>
              <select value={form.fromYear} onChange={e => sf("fromYear")(+e.target.value)} style={selStyle}>
                {yOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
              </select>
            </div>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", marginBottom: 4 }}>To Yr</div>
              <select value={form.toYear} onChange={e => sf("toYear")(+e.target.value)} style={selStyle}>
                {yOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
              </select>
            </div>
          </>
        )}
      </div>
      {/* Form — row 2: amount + add */}
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        <div style={{ flex: 1 }}>
          <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase", marginBottom: 5 }}>Amount</div>
          <div style={{ position: "relative" }}>
            <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: 14, fontWeight: 700, zIndex: 1 }}>₹</span>
            <input type="text" inputMode="decimal" placeholder="0" value={rawAmt}
              onChange={e => {
                const stripped = e.target.value.replace(/,/g, "");
                if (stripped === "" || /^\d*\.?\d*$/.test(stripped)) {
                  setRawAmt(stripped ? fmtINR(stripped) : "");
                  sf("amount")(parseFloat(stripped) || 0);
                }
              }}
              onFocus={e => e.target.style.borderColor = kindCol}
              onBlur={e => {
                e.target.style.borderColor = "var(--input-border)";
                const num = form.amount;
                setRawAmt(num ? fmtINR(String(num)) : "");
              }}
              style={{ ...inputBase, padding: "11px 13px 11px 28px" }} />
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end" }}>
          <button onClick={addEntry} style={{ padding: "11px 16px", borderRadius: 10, border: "none", background: kindCol, color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>+ Add</button>
        </div>
      </div>

      {/* Combined entry list */}
      {allEntries.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
          {allEntries.map(e => {
            const isI = e.kind === "investment";
            const col = isI ? ACCENT : "#ef4444";
            return (
              <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
                background: "var(--chip-bg)", borderRadius: 8, padding: "8px 12px",
                borderLeft: `3px solid ${col}` }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ background: e.type === "onetime" ? "rgba(56,189,248,0.15)" : "rgba(168,85,247,0.15)",
                    color: e.type === "onetime" ? BLUE : PURPLE, fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 999 }}>
                    {e.type === "onetime" ? "ONE-OFF" : "RECURRING"}
                  </span>
                  <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>
                    {e.type === "onetime"
                      ? `${MONTH_NAMES[e.month - 1]} ${startY + e.year - 1}`
                      : `Every ${MONTH_NAMES[e.recMonth - 1]}, ${startY + e.fromYear - 1}–${startY + e.toYear - 1}`}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <span style={{ color: col, fontWeight: 700, fontSize: 13 }}>{isI ? "+" : "–"}{cur(e.amount)}</span>
                  <button onClick={() => isI ? removeInv(e.id) : removeWdr(e.id)}
                    style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: 16, lineHeight: 1, padding: "0 2px" }}>×</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── NAV live-data helpers (12 h localStorage cache) ───────────────────────────────
const NAV_TTL_MS = 12 * 60 * 60 * 1000;
function navCacheGet(code) {
  try {
    const raw = localStorage.getItem(`navCache_${code}`);
    if (!raw) return null;
    const e = JSON.parse(raw);
    if (Date.now() - e.fetchedAt > NAV_TTL_MS) return null;
    return e;
  } catch { return null; }
}
function navCacheSet(code, entry) {
  try { localStorage.setItem(`navCache_${code}`, JSON.stringify({ ...entry, fetchedAt: Date.now() })); } catch {}
}

const selStyle = {
  width: "100%", background: "var(--input-bg)", border: "1.5px solid var(--input-border)",
  borderRadius: 8, color: "var(--text-primary)", fontSize: 13, fontWeight: 600,
  padding: "8px 10px", outline: "none", cursor: "pointer",
};

// ── Main component ──────────────────────────────────────────────────────────
function SIPCalculator({ state, setState, onAddToDashboard, isEditing = false, onBack, font = "'Inter', sans-serif" }) {
  const s   = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const setInvestments = fn => setState(p => ({ ...p, extraInvestments: fn(p.extraInvestments || []) }));
  const setWithdrawals = fn => setState(p => ({ ...p, extraWithdrawals: fn(p.extraWithdrawals || []) }));
  const isMobile = useIsMobile();
  const investments = s.extraInvestments || [];
  const withdrawals = s.extraWithdrawals || [];

  const mode       = s.mode ?? "sip";
  const isRD       = mode === "rd";
  const isFD       = mode === "fd";
  const isBankMode = isRD || isFD;

  // ── Live NAV for linked mutual fund scheme ──────────────────────────────
  const [currentNAV,   setCurrentNAV]   = useState(null);
  const [navLoading,   setNavLoading]   = useState(false);
  const [schemeSearch, setSchemeSearch] = useState(null); // { query, results, loading }
  const searchTimer = useRef(null);
  // Raw string state for return rate input so intermediate values like "7." aren't clobbered
  const [rawReturnRate, setRawReturnRate] = useState(String(state.returnRate ?? 12));

  useEffect(() => {
    if (!s.schemeCode) { setCurrentNAV(null); return; }
    const cached = navCacheGet(s.schemeCode);
    if (cached) { setCurrentNAV(cached); return; }
    setNavLoading(true);
    fetch(`https://api.mfapi.in/mf/${s.schemeCode}/latest`)
      .then(r => r.json())
      .then(json => {
        if (json.status === "SUCCESS" && json.data?.[0]) {
          const entry = { nav: parseFloat(json.data[0].nav), date: json.data[0].date, schemeName: json.meta?.scheme_name ?? "" };
          navCacheSet(s.schemeCode, entry);
          setCurrentNAV(entry);
        }
      })
      .catch(() => {})
      .finally(() => setNavLoading(false));
  }, [s.schemeCode]); // eslint-disable-line react-hooks/exhaustive-deps

  const runSchemeSearch = query => {
    clearTimeout(searchTimer.current);
    if (!query.trim()) { setSchemeSearch(p => p && ({ ...p, loading: false, results: [] })); return; }
    setSchemeSearch(p => p && ({ ...p, loading: true }));
    searchTimer.current = setTimeout(async () => {
      try {
        const res  = await fetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(query.trim())}`);
        const data = await res.json();
        setSchemeSearch(p => p && ({ ...p, loading: false, results: Array.isArray(data) ? data.slice(0, 8) : [] }));
      } catch {
        setSchemeSearch(p => p && ({ ...p, loading: false, results: [] }));
      }
    }, 400);
  };

  const { result }   = useCalcResult("/api/calc/sip", s, DEFAULT_SIP_RESULT);
  const { result: baseline } = useCalcResult("/api/calc/sip", { ...s, extraInvestments: [] }, DEFAULT_SIP_RESULT);
  const { rows, totalInvested, finalValue, finalInflAdj, totalGain, absoluteReturn, extraInvTotal, extraWdrTotal, totalCGTax, totalLTCGGain, totalSTCGGain, cgIsDebt, totalBankInterest, totalBankInterestTax } = result;

  const corpusBoost   = finalValue - baseline.finalValue;
  const hasExtras     = !isBankMode && (investments.length > 0 || withdrawals.length > 0);
  const extrasCount   = investments.length + withdrawals.length;
  const investedKey   = isFD ? "Principal" : isRD ? "Total Deposited" : "Amount Invested";

  const chartData = rows.map(r => ({
    year: r.year,
    "Corpus Value":       Math.round(r.endValue),
    [investedKey]:        Math.round(r.totalInvested),
    "Inflation Adjusted": Math.round(r.inflAdj),
  }));

  // ── Monthly chart / table data for FD & RD (computed client-side) ─────────────────
  // bankCurrentValue uses end-of-period deposits (ordinary annuity) which matches
  // the server formula: RD FV = SIP * ((1+r)^n - 1) / r
  const { bankMonthlyChartData, bankMonthlyTableRows } = useMemo(() => {
    if (!isBankMode) return { bankMonthlyChartData: [], bankMonthlyTableRows: [] };
    const totalMonths = (s.years || 0) * 12 + (s.extraMonths || 0);
    if (totalMonths === 0) return { bankMonthlyChartData: [], bankMonthlyTableRows: [] };
    const r      = effectiveMonthlyRate(s.returnRate || 0, s.compounding ?? "quarterly");
    const inflR  = (s.inflationRate || 6) / 100 / 12;
    const taxRate = (s.taxSlab ?? 30) / 100;
    const [sM, sY] = (s.startDate || "0-2026").split("-").map(Number);
    const invKey = isFD ? "Principal" : "Total Deposited";
    let balance = isFD ? (s.lumpsum || 0) : 0;
    let cumInterest = 0, cumTax = 0;
    const chartRows = [], tableRows = [];
    for (let m = 1; m <= totalMonths; m++) {
      const opening  = balance;
      const interest = opening * r;
      balance = opening + interest + (isRD ? (s.monthlySIP || 0) : 0);
      cumInterest += interest;
      const taxThisMonth = interest * taxRate;
      cumTax += taxThisMonth;
      const moIdx = (sM + m) % 12;
      const yrAdd = Math.floor((sM + m) / 12);
      chartRows.push({
        month: m,
        "Corpus Value": Math.round(balance),
        [invKey]: isFD ? Math.round(s.lumpsum || 0) : Math.round((s.monthlySIP || 0) * m),
        "Inflation Adjusted": Math.round(balance / Math.pow(1 + inflR, m)),
      });
      tableRows.push({
        month: m,
        label: `${MONTH_NAMES[moIdx]} ${sY + yrAdd}`,
        startValue: opening,
        endValue: balance,
        monthInterest: interest,
        cumInterest,
        taxThisMonth,
        cumTax,
        totalInvested: isFD ? (s.lumpsum || 0) : (s.monthlySIP || 0) * m,
        inflAdj: balance / Math.pow(1 + inflR, m),
      });
    }
    return { bankMonthlyChartData: chartRows, bankMonthlyTableRows: tableRows };
  }, [isBankMode, isFD, isRD, s.lumpsum, s.monthlySIP, s.returnRate, s.compounding, s.taxSlab, s.years, s.extraMonths, s.inflationRate, s.startDate]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--app-bg)", fontFamily: font, color: "var(--text-primary)" }}>

      <CalcHeader
        onBack={onBack} icon={ICON}
        title="Investment Calculator"
        subtitle={isFD ? "Fixed Deposit" : isRD ? "Recurring Deposit" : "SIP"}
        grad={GRAD}
        helpContent={HELP.sip} accent={ACCENT}
        stats={isBankMode ? [
          ["Maturity Value",  lakh(finalValue),   ACCENT],
          [isFD ? "Principal" : "Deposited", lakh(totalInvested), BLUE],
          ["Interest",        lakh(totalBankInterest), "#f59e0b"],
          ["Post-Tax",        lakh(finalValue - totalBankInterestTax), PURPLE],
        ] : [
          ["Final Corpus",   lakh(finalValue),   ACCENT],
          ["Total Invested", lakh(totalInvested), BLUE],
          ["Total Gain",     lakh(totalGain),     "#f59e0b"],
          ["Infl.-Adj.",     lakh(finalInflAdj),  PURPLE],
        ]}
      />

      <div style={{ maxWidth: 1060, margin: "0 auto", padding: isMobile ? "16px 16px 40px" : "22px 24px 48px", flex: 1, display: "flex", flexDirection: "column", width: "100%" }}>

        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 260px", gap: 20, marginBottom: 20 }}>
          <Card>
            <SectionTitle accent={ACCENT}>Investment Inputs</SectionTitle>

            {/* ── Mode selector: SIP · RD · FD ─────────────────────── */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 }}>Calculator Mode</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6, background: "var(--chip-bg)", borderRadius: 10, padding: 4 }}>
                {[
                  { value: "sip", label: "SIP",  sub: "Mutual Fund" },
                  { value: "rd",  label: "RD",   sub: "Recurring Deposit" },
                  { value: "fd",  label: "FD",   sub: "Fixed Deposit" },
                ].map(opt => (
                  <button key={opt.value} onClick={() => set("mode")(opt.value)} style={{
                    padding: "8px 6px", borderRadius: 7, border: "none", cursor: "pointer",
                    background: mode === opt.value ? ACCENT : "transparent",
                    color: mode === opt.value ? "#fff" : "var(--text-secondary)",
                    fontWeight: 700, fontSize: 12, lineHeight: 1.3, transition: "all 0.15s",
                  }}>
                    <div>{opt.label}</div>
                    <div style={{ fontSize: 9, fontWeight: 600, opacity: 0.85 }}>{opt.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Fund category selector — SIP only */}
            {!isBankMode && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>Fund Category</div>
              <select
                value={s.category ?? "index"}
                onChange={e => set("category")(e.target.value)}
                style={{ ...selStyle, borderColor: (FUND_CATEGORIES.find(c => c.value === (s.category ?? "index"))?.riskCol ?? ACCENT) + "88" }}
              >
                {FUND_CATEGORIES.map(c => <option key={c.value} value={c.value} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{c.label}</option>)}
              </select>
              {(() => {
                const cat = FUND_CATEGORIES.find(c => c.value === (s.category ?? "index"));
                if (!cat) return null;
                return (
                  <div style={{ marginTop: 8, padding: "9px 12px", background: "var(--card-bg-subtle)", border: `1px solid ${cat.riskCol}33`, borderRadius: 9, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <div style={{ flex: 1 }}>
                      <span style={{ background: cat.riskCol + "22", color: cat.riskCol, fontWeight: 700, fontSize: 10, padding: "2px 8px", borderRadius: 999, marginRight: cat.hint ? 7 : 0 }}>RISK: {cat.risk}</span>
                      {cat.hint && <span style={{ color: "var(--text-muted)", fontSize: 12 }}>{cat.hint}</span>}
                    </div>
                    {cat.typicalReturn != null && s.returnRate !== cat.typicalReturn && (
                      <button onClick={() => set("returnRate")(cat.typicalReturn)} style={{ padding: "4px 11px", borderRadius: 8, border: `1px solid ${cat.riskCol}55`, background: cat.riskCol + "18", color: cat.riskCol, fontWeight: 700, fontSize: 11, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                        Use {cat.typicalReturn}%
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
            )}

            {/* Monthly amount — not for FD */}
            {!isFD && <Input label={isRD ? "Monthly RD Installment" : "Monthly SIP Contribution"} value={s.monthlySIP} onChange={set("monthlySIP")} accent={ACCENT} tip={isRD ? "Fixed monthly amount deposited into your RD account at the bank." : "Fixed amount auto-debited from your bank each month and invested in the fund."} />}
            {/* Principal / starting balance — not for RD */}
            {!isRD && <Input label={isFD ? "Principal Amount" : "Starting Balance / Existing Corpus"} value={s.lumpsum} onChange={v => {
              if (!isBankMode && currentNAV && s.schemeCode) {
                const lv = Number(v) || 0;
                setState(p => ({ ...p, lumpsum: lv, units: +(lv / currentNAV.nav).toFixed(4) }));
              } else { set("lumpsum")(v); }
            }} accent={ACCENT} tip={isFD ? "The one-time lump-sum amount you deposit in the Fixed Deposit." : "The amount already working for you today — a one-time lumpsum you invested, or the current market value of SIPs you've been running. Enter 0 to model a fresh start."} />}

            {/* ── Units + Scheme link (SIP / mutual fund mode only) ─────────── */}
            {!isBankMode && (
              <>
                <Input
                  label="Units Held (optional)"
                  value={s.units ?? 0}
                  prefix=""
                  suffix=" units"
                  onChange={v => {
                    const uv = Number(v) || 0;
                    if (currentNAV && s.schemeCode) {
                      setState(p => ({ ...p, units: uv, lumpsum: Math.round(uv * currentNAV.nav) }));
                    } else {
                      setState(p => ({ ...p, units: uv }));
                    }
                  }}
                  accent={ACCENT}
                  tip="Number of units you currently hold. If a scheme is linked, updating units will auto-set the Starting Balance, and vice versa."
                />

                {/* Linked scheme — display + unlink */}
                {s.schemeCode ? (
                  <div style={{ marginBottom: 14, padding: "10px 12px", background: "rgba(16,185,129,0.07)", border: "1px solid rgba(16,185,129,0.25)", borderRadius: 9 }}>
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", marginBottom: 3 }}>Linked Scheme</div>
                        <div style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 12, lineHeight: 1.4 }}>
                          {currentNAV?.schemeName || `Code: ${s.schemeCode}`}
                        </div>
                        {currentNAV && (
                          <div style={{ color: "#10b981", fontSize: 11, marginTop: 3, fontWeight: 600 }}>
                            NAV ₹{currentNAV.nav.toFixed(4)} · {currentNAV.date}
                          </div>
                        )}
                        {navLoading && <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 3 }}>Fetching NAV…</div>}
                      </div>
                      <button
                        onClick={() => setState(p => ({ ...p, schemeCode: null, units: 0 }))}
                        style={{ background: "none", border: "1px solid rgba(239,68,68,0.3)", borderRadius: 6, padding: "3px 9px", color: "#ef4444", fontSize: 11, cursor: "pointer", flexShrink: 0 }}>
                        Unlink
                      </button>
                    </div>
                  </div>
                ) : !schemeSearch ? (
                  <div style={{ marginBottom: 14 }}>
                    <button
                      onClick={() => setSchemeSearch({ query: "", results: [], loading: false })}
                      style={{ background: "none", border: "1px solid rgba(16,185,129,0.35)", borderRadius: 7, padding: "6px 14px", color: "#10b981", fontSize: 12, cursor: "pointer", fontWeight: 600 }}>
                      🔗 Link to mutual fund scheme (optional)
                    </button>
                    <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 4 }}>
                      Link a scheme to get live NAV — units × NAV will sync with Starting Balance.
                    </div>
                  </div>
                ) : (
                  /* Inline scheme search */
                  <div style={{ marginBottom: 14, padding: "10px 12px", background: "var(--card-bg-subtle)", border: "1px solid var(--card-border)", borderRadius: 9 }}>
                    <div style={{ display: "flex", gap: 6, marginBottom: 4 }}>
                      <input
                        value={schemeSearch.query}
                        onChange={e => { const q = e.target.value; setSchemeSearch(p => ({ ...p, query: q, loading: !!q, results: [] })); runSchemeSearch(q); }}
                        onKeyDown={e => e.key === "Escape" && setSchemeSearch(null)}
                        placeholder="Search AMFI scheme name…"
                        autoFocus
                        style={{ flex: 1, background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: 7, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, padding: "6px 10px", outline: "none" }}
                      />
                      <button onClick={() => setSchemeSearch(null)} style={{ background: "none", border: "1px solid var(--input-border)", borderRadius: 7, padding: "4px 10px", color: "var(--text-muted)", fontSize: 13, cursor: "pointer" }}>✕</button>
                    </div>
                    {schemeSearch.loading && <div style={{ color: "var(--text-muted)", fontSize: 11 }}>Searching…</div>}
                    {!schemeSearch.loading && schemeSearch.query.length > 1 && schemeSearch.results.length === 0 && (
                      <div style={{ color: "var(--text-muted)", fontSize: 11 }}>No schemes found. Try a different name.</div>
                    )}
                    {schemeSearch.results.length > 0 && (
                      <div style={{ border: "1px solid var(--card-border)", borderRadius: 8, overflow: "hidden", maxHeight: 180, overflowY: "auto" }}>
                        {schemeSearch.results.map(r => (
                          <button key={r.schemeCode}
                            onClick={() => { setState(p => ({ ...p, schemeCode: r.schemeCode })); setSchemeSearch(null); }}
                            style={{ width: "100%", textAlign: "left", padding: "8px 12px", background: "var(--card-bg)", border: "none", borderBottom: "1px solid var(--row-border)", color: "var(--text-primary)", fontSize: 12, cursor: "pointer", display: "block" }}>
                            <span style={{ color: "var(--text-muted)", fontSize: 10, marginRight: 6 }}>#{r.schemeCode}</span>
                            {r.schemeName}
                          </button>
                        ))}
                      </div>
                    )}
                    <div style={{ color: "var(--text-muted)", fontSize: 10, marginTop: 5 }}>Data via mfapi.in · source: AMFI</div>
                  </div>
                )}
              </>
            )}

            <MonthYearPicker label={isFD ? "FD Start Date" : isRD ? "RD Start Date" : "SIP Start Date"} value={s.startDate || "0-2026"} onChange={set("startDate")} accent={ACCENT} yearCount={60} />
            {!isBankMode && <Slider label="Step-up % per Year" value={s.stepUp} onChange={set("stepUp")} min={0} max={30} step={1} suffix="%" accent={ACCENT} tip="Increases your SIP by this % every year. A 10% step-up roughly matches typical annual salary increments." />}

            {/* Compounding frequency — FD only */}
            {isFD && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>Compounding Frequency</div>
                <select value={s.compounding ?? "quarterly"} onChange={e => set("compounding")(e.target.value)} style={selStyle}>
                  {[{ value: "monthly", label: "Monthly" }, { value: "quarterly", label: "Quarterly (Standard)" }, { value: "halfyearly", label: "Half-Yearly" }, { value: "yearly", label: "Yearly" }].map(opt => <option key={opt.value} value={opt.value} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{opt.label}</option>)}
                </select>
              </div>
            )}

            <Slider label="Rate of Inflation" value={s.inflationRate} onChange={set("inflationRate")} min={1} max={15} step={0.5} suffix="%" accent={ACCENT} />

            {/* Annual interest / return rate — float text input */}
            {(() => {
              const rateLabel = isBankMode ? "Annual Interest Rate" : "Expected Rate of Return";
              const rateTip   = isBankMode ? "Annual interest rate offered by the bank for this FD/RD." : "Expected CAGR of your fund. Historical equity returns: 11\u201316% over 10+ years for diversified/index funds.";
              const rateKey   = "returnRate";
              return (
                <div style={{ marginBottom: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
                    <span style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5 }}>{rateLabel}</span>
                    <span style={{ color: ACCENT, fontWeight: 800, fontSize: 13 }}>{s.returnRate}%</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input
                      type="text" inputMode="decimal"
                      value={rawReturnRate}
                      onChange={e => {
                        const raw = e.target.value.replace(/[^0-9.]/g, "");
                        setRawReturnRate(raw);
                        const v = parseFloat(raw);
                        if (raw === "" || (!isNaN(v) && v >= 0 && v <= 100)) set(rateKey)(raw === "" ? 0 : v);
                      }}
                      onBlur={e => {
                        const v = parseFloat(e.target.value);
                        const clamped = isNaN(v) ? 1 : Math.min(100, Math.max(0, v));
                        set(rateKey)(clamped);
                        setRawReturnRate(String(clamped));
                      }}
                      style={{ ...selStyle, width: 80, textAlign: "right", flexShrink: 0 }}
                    />
                    <span style={{ color: "var(--text-muted)", fontSize: 13, fontWeight: 600 }}>% p.a.</span>
                    {rateTip && <span style={{ color: "var(--text-muted)", fontSize: 10, flex: 1 }}>{rateTip}</span>}
                  </div>
                </div>
              );
            })()}

            {/* ── Expense Ratio + Exit Load — SIP only ──────────────────────── */}
            {!isBankMode && (
              <div style={{ marginBottom: 14, padding: "11px 14px", background: "var(--card-bg-subtle)", border: "1px solid var(--card-border)", borderRadius: 10 }}>
                <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>Fund Costs (optional)</div>

                {/* Expense Ratio */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ color: "var(--text-muted)", fontSize: 11, fontWeight: 600, marginBottom: 3 }}>Expense Ratio (TER)</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <input
                        type="text" inputMode="decimal"
                        value={s.expenseRatio ?? 0}
                        onChange={e => {
                          const raw = e.target.value.replace(/[^0-9.]/g, "");
                          const v = parseFloat(raw);
                          if (raw === "" || (!isNaN(v) && v >= 0 && v <= 10)) set("expenseRatio")(raw === "" ? 0 : v);
                        }}
                        onBlur={e => {
                          const v = parseFloat(e.target.value);
                          set("expenseRatio")(isNaN(v) ? 0 : Math.min(10, Math.max(0, v)));
                        }}
                        style={{ ...selStyle, width: 70, textAlign: "right", flexShrink: 0 }}
                      />
                      <span style={{ color: "var(--text-muted)", fontSize: 13, fontWeight: 600 }}>% p.a.</span>
                    </div>
                  </div>
                  {(s.expenseRatio || 0) > 0 && (
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div style={{ color: "var(--text-muted)", fontSize: 10, marginBottom: 2 }}>Effective Return</div>
                      <div style={{ color: "#f59e0b", fontWeight: 800, fontSize: 14 }}>
                        {Math.max(0, (s.returnRate || 0) - (s.expenseRatio || 0)).toFixed(2)}%
                      </div>
                    </div>
                  )}
                </div>
                <div style={{ color: "var(--text-muted)", fontSize: 10, marginBottom: 10 }}>
                  Deducted from return rate every year — compounds into a meaningfully lower corpus over time. Index funds: ~0.1–0.2 %. Active funds: 0.5–2%.
                </div>

                {/* Exit Load */}
                <div style={{ display: "flex", gap: 10 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ color: "var(--text-muted)", fontSize: 11, fontWeight: 600, marginBottom: 3 }}>Exit Load</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <input
                        type="text" inputMode="decimal"
                        value={s.exitLoad ?? 0}
                        onChange={e => {
                          const raw = e.target.value.replace(/[^0-9.]/g, "");
                          const v = parseFloat(raw);
                          if (raw === "" || (!isNaN(v) && v >= 0 && v <= 10)) set("exitLoad")(raw === "" ? 0 : v);
                        }}
                        onBlur={e => {
                          const v = parseFloat(e.target.value);
                          set("exitLoad")(isNaN(v) ? 0 : Math.min(10, Math.max(0, v)));
                        }}
                        style={{ ...selStyle, width: 70, textAlign: "right", flexShrink: 0 }}
                      />
                      <span style={{ color: "var(--text-muted)", fontSize: 13, fontWeight: 600 }}>%</span>
                    </div>
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ color: "var(--text-muted)", fontSize: 11, fontWeight: 600, marginBottom: 3 }}>If exited within</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <input
                        type="number" min={0} max={60}
                        value={s.exitLoadMonths ?? 12}
                        onChange={e => set("exitLoadMonths")(Math.max(0, Math.min(60, parseInt(e.target.value) || 0)))}
                        style={{ ...selStyle, textAlign: "right", flexShrink: 0 }}
                      />
                      <span style={{ color: "var(--text-muted)", fontSize: 13, fontWeight: 600 }}>mo</span>
                    </div>
                  </div>
                </div>
                <div style={{ color: "var(--text-muted)", fontSize: 10, marginTop: 6 }}>
                  One-time charge on redemption if held less than the exit load window. Most equity funds: 1% within 12 months, 0% after. ELSS: no exit load.
                </div>
              </div>
            )}

            {/* Duration — years + months */}
            {(() => {
              const durLabel = isBankMode ? "Deposit Duration" : "Investment Duration";
              const yrs = s.years ?? 1;
              const mos = s.extraMonths ?? 0;
              return (
                <div style={{ marginBottom: 14 }}>
                  <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>{durLabel}</div>
                  <div style={{ display: "flex", gap: 10 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ color: "var(--text-muted)", fontSize: 11, marginBottom: 3 }}>Years</div>
                      <select value={yrs} onChange={e => set("years")(+e.target.value)} style={selStyle}>
                        {Array.from({ length: isBankMode ? 21 : 51 }, (_, i) => (
                          <option key={i} value={i} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{i} {i === 1 ? "year" : "years"}</option>
                        ))}
                      </select>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ color: "var(--text-muted)", fontSize: 11, marginBottom: 3 }}>Months</div>
                      <select value={mos} onChange={e => set("extraMonths")(+e.target.value)} style={selStyle}>
                        {Array.from({ length: 12 }, (_, i) => (
                          <option key={i} value={i} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{i} {i === 1 ? "month" : "months"}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {(yrs > 0 || mos > 0) && (
                    <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 4 }}>
                      Total: {yrs > 0 ? `${yrs} yr${yrs !== 1 ? "s" : ""}` : ""}{yrs > 0 && mos > 0 ? " " : ""}{mos > 0 ? `${mos} month${mos !== 1 ? "s" : ""}` : ""}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Tax slab — FD/RD only */}
            {isBankMode && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>Income Tax Slab (for interest)</div>
                <select value={s.taxSlab ?? 30} onChange={e => set("taxSlab")(+e.target.value)} style={selStyle}>
                  {[{ value: 0, label: "Nil (0%) — below taxable limit / Form 15G/H" }, { value: 5, label: "5% slab" }, { value: 10, label: "10% slab" }, { value: 20, label: "20% slab" }, { value: 30, label: "30% slab" }].map(opt => <option key={opt.value} value={opt.value} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{opt.label}</option>)}
                </select>
              </div>
            )}

            {/* Year-1 summary box — SIP only */}
            {!isBankMode && (
            <div style={{ background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.2)", borderRadius: 10, padding: "11px 14px", marginTop: 4 }}>
              <div style={{ color: ACCENT, fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Year-1 Monthly SIP</div>
              <div style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 20 }}>{cur(s.monthlySIP)}</div>
              <div style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 2 }}>
                Year-{s.years} SIP: {lakh(s.monthlySIP * Math.pow(1 + s.stepUp / 100, s.years - 1))} / mo
              </div>
            </div>
            )}

            {/* ── Extra Transactions — SIP only ── */}
            {!isBankMode && (
            <CollapsibleSection title="Extra Transactions" count={extrasCount} accent={ACCENT}>
              <ExtraTransactionsPanel
                investments={investments} setInvestments={setInvestments}
                withdrawals={withdrawals}  setWithdrawals={setWithdrawals}
                years={s.years} accent={ACCENT} startDate={s.startDate || "0-2026"}
              />
            </CollapsibleSection>
            )}

            {/* Impact banner — SIP only */}
            {hasExtras && (
              <div style={{ marginTop: 12, background: corpusBoost >= 0 ? "rgba(16,185,129,0.08)" : "rgba(239,68,68,0.08)",
                border: `1px solid ${corpusBoost >= 0 ? "rgba(16,185,129,0.3)" : "rgba(239,68,68,0.3)"}`,
                borderRadius: 10, padding: "11px 14px" }}>
                <div style={{ color: corpusBoost >= 0 ? ACCENT : "#ef4444", fontWeight: 700, fontSize: 13, marginBottom: 4 }}>
                  {corpusBoost >= 0 ? "➕" : "➖"} Extra transactions impact
                </div>
                {extraInvTotal > 0 && (
                  <div style={{ color: "var(--text-secondary)", fontSize: 12 }}>
                    Extra invested: <b style={{ color: ACCENT }}>+{lakh(extraInvTotal)}</b>
                  </div>
                )}
                {extraWdrTotal > 0 && (
                  <div style={{ color: "var(--text-secondary)", fontSize: 12 }}>
                    Extra withdrawn: <b style={{ color: "#ef4444" }}>–{lakh(extraWdrTotal)}</b>
                  </div>
                )}
                <div style={{ color: "var(--text-secondary)", fontSize: 12 }}>
                  Corpus impact: <b style={{ color: corpusBoost >= 0 ? ACCENT : "#ef4444" }}>{corpusBoost >= 0 ? "+" : ""}{lakh(corpusBoost)}</b>
                </div>
              </div>
            )}
          </Card>

          {/* Stat cards */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gridAutoRows: "1fr", gap: 10, alignSelf: "stretch" }}>
            {isBankMode ? (
              <>
                <StatCard label={isFD ? "Maturity Amount" : "Maturity Value"}  value={lakh(finalValue)}    col={ACCENT}   bg="rgba(16,185,129,0.08)"  border="rgba(16,185,129,0.25)" />
                <StatCard label="Inflation-Adj. Maturity" value={lakh(finalInflAdj)}  col={BLUE}     bg="rgba(56,189,248,0.08)"  border="rgba(56,189,248,0.25)"  sub="Real value in today's money" />
                <StatCard label={isFD ? "Principal Amount" : "Total Deposited"}  value={lakh(totalInvested)} col="#f59e0b"  bg="rgba(245,158,11,0.08)"  border="rgba(245,158,11,0.25)" />
                <StatCard label="Total Interest Earned"  value={lakh(totalBankInterest)} col={G2} bg="rgba(52,211,153,0.08)" border="rgba(52,211,153,0.25)" />
                <StatCard label={`Est. Tax (${s.taxSlab ?? 30}% slab)`} value={lakh(totalBankInterestTax)} col="#ef4444" bg="rgba(239,68,68,0.08)" border="rgba(239,68,68,0.25)" sub="Annual interest taxed as income" />
                <StatCard label="Post-Tax Maturity"      value={lakh(finalValue - totalBankInterestTax)} col={PURPLE} bg="rgba(168,85,247,0.08)" border="rgba(168,85,247,0.25)" sub="Approx. after income tax" />
              </>
            ) : (
              <>
                <StatCard label="Final Corpus"           value={lakh(finalValue)}    col={ACCENT}   bg="rgba(16,185,129,0.08)"  border="rgba(16,185,129,0.25)" />
                <StatCard label="Inflation-Adj. Value"   value={lakh(finalInflAdj)}  col={BLUE}     bg="rgba(56,189,248,0.08)"  border="rgba(56,189,248,0.25)"  sub="Real value in today's money" />
                <StatCard label="Total Amount Invested"   value={lakh(totalInvested)} col="#f59e0b"  bg="rgba(245,158,11,0.08)"  border="rgba(245,158,11,0.25)" />
                <StatCard label="Total Gain"              value={lakh(totalGain)}     col={G2}       bg="rgba(52,211,153,0.08)"  border="rgba(52,211,153,0.25)" />
                <StatCard label="Absolute Return"         value={pct(absoluteReturn)} col="#f472b6"  bg="rgba(244,114,182,0.08)" border="rgba(244,114,182,0.25)" sub={`Over ${s.years} years`} />
                {hasExtras && (
                  <StatCard label="Extra Corpus Impact"   value={`${corpusBoost >= 0 ? "+" : ""}${lakh(corpusBoost)}`}   col={corpusBoost >= 0 ? ACCENT : "#ef4444"}   bg="rgba(16,185,129,0.08)"  border="rgba(16,185,129,0.25)" sub={extraInvTotal > 0 && extraWdrTotal > 0 ? `+${lakh(extraInvTotal)} in / –${lakh(extraWdrTotal)} out` : extraInvTotal > 0 ? `From ${lakh(extraInvTotal)} extra invested` : `After ${lakh(extraWdrTotal)} withdrawn`} />
                )}
              </>
            )}
          </div>
        </div>

        {/* Area chart */}
        <Card style={{ marginBottom: 20 }}>
          <SectionTitle accent={ACCENT}>{isBankMode ? "Corpus Growth Month by Month" : "Corpus Growth Over Time"}</SectionTitle>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={isBankMode ? bankMonthlyChartData : chartData} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="gCorpus"   x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={ACCENT}  stopOpacity={0.4} /><stop offset="95%" stopColor={ACCENT}  stopOpacity={0.02} /></linearGradient>
                <linearGradient id="gInvested" x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={BLUE}    stopOpacity={0.3} /><stop offset="95%" stopColor={BLUE}    stopOpacity={0.02} /></linearGradient>
                <linearGradient id="gInflAdj"  x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={PURPLE}  stopOpacity={0.25}/><stop offset="95%" stopColor={PURPLE}  stopOpacity={0.02} /></linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey={isBankMode ? "month" : "year"} tick={{ ...AXIS_TICK, fontSize: 11 }} label={{ value: isBankMode ? "Month" : "Year", fill: "var(--text-muted)", fontSize: 11, position: "insideBottom", offset: -2 }} />
              <YAxis tickFormatter={v => lakh(v)} tick={AXIS_TICK} width={80} />
              <Tooltip content={<ChartTooltip labelPrefix={isBankMode ? "Month" : "Year"} />} />
              <Legend formatter={v => <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>{v}</span>} />
              <Area type="monotone" dataKey="Corpus Value"        stroke={ACCENT}  strokeWidth={2.5} fill="url(#gCorpus)" />
              <Area type="monotone" dataKey={investedKey}         stroke={BLUE}    strokeWidth={2}   fill="url(#gInvested)" strokeDasharray="5 3" />
              <Area type="monotone" dataKey="Inflation Adjusted"  stroke={PURPLE}  strokeWidth={2}   fill="url(#gInflAdj)"  strokeDasharray="3 3" />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        {/* Bar chart */}
        <Card style={{ marginBottom: 20 }}>
          <SectionTitle accent={ACCENT}>{isBankMode ? "Month-on-Month Deposited vs Corpus" : "Year-on-Year Invested vs Corpus"}</SectionTitle>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={isBankMode ? bankMonthlyChartData : chartData} margin={{ top: 5, right: 20, left: 10, bottom: 0 }} barCategoryGap="30%">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey={isBankMode ? "month" : "year"} tick={AXIS_TICK} />
              <YAxis tickFormatter={v => lakh(v)} tick={AXIS_TICK} width={80} />
              <Tooltip content={<ChartTooltip labelPrefix={isBankMode ? "Month" : "Year"} />} />
              <Legend formatter={v => <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>{v}</span>} />
              <Bar dataKey={investedKey}     fill={BLUE}   radius={BAR_RADIUS} opacity={0.85} />
              <Bar dataKey="Corpus Value"    fill={ACCENT} radius={BAR_RADIUS} opacity={0.85} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        {/* Table */}
        <Card>
          <SectionTitle accent={ACCENT}>{isBankMode ? "Month-by-Month Breakdown" : "Year-by-Year Breakdown"}</SectionTitle>
          <div style={{ overflowX: "auto", maxHeight: isBankMode ? 420 : undefined, overflowY: isBankMode ? "auto" : undefined }}>
            {isBankMode ? (
              /* ── FD / RD monthly table ── */
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead style={{ position: "sticky", top: 0, zIndex: 1, background: "var(--card-bg)" }}>
                  <tr>{[
                    "Month",
                    "Opening Value", "Closing Value",
                    "Interest", "Cumul. Interest",
                    `Est. Tax (${s.taxSlab ?? 30}%)`,
                    isFD ? "Principal" : "Total Deposited",
                    "Inflation-Adj.",
                  ].map(h => (
                    <th key={h} style={{ padding: "10px 14px", textAlign: "right", color: "var(--text-muted)", fontWeight: 700, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase", borderBottom: "1px solid var(--chip-bg)", whiteSpace: "nowrap" }}>{h}</th>
                  ))}</tr>
                </thead>
                <tbody>
                  {bankMonthlyTableRows.map((row, i) => (
                    <tr key={row.month} style={{ background: i % 2 === 0 ? "var(--row-stripe)" : "transparent" }}>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-secondary)", fontWeight: 700, whiteSpace: "nowrap" }}>{row.label}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-muted)" }}>{lakh(row.startValue)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: ACCENT, fontWeight: 700 }}>{lakh(row.endValue)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: G2, fontWeight: 600 }}>{cur(row.monthInterest)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: G2 }}>{lakh(row.cumInterest)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: "#ef4444" }}>{row.taxThisMonth > 0 ? cur(row.taxThisMonth) : <span style={{ color: "var(--text-muted)" }}>—</span>}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: "#f59e0b" }}>{lakh(row.totalInvested)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: BLUE }}>{lakh(row.inflAdj)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot style={{ position: "sticky", bottom: 0, background: "var(--card-bg)" }}>
                  <tr style={{ borderTop: "2px solid var(--input-border)" }}>
                    <td colSpan={2} style={{ padding: "11px 14px", color: "var(--text-muted)", fontSize: 12 }}>Total / Final</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: ACCENT, fontWeight: 800, fontSize: 14 }}>{lakh(finalValue)}</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: G2, fontWeight: 700 }}>{lakh(totalBankInterest)}</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: G2, fontWeight: 700 }}>{lakh(totalBankInterest)}</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: "#ef4444", fontWeight: 700 }}>{lakh(totalBankInterestTax)}</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: "#f59e0b", fontWeight: 700 }}>{lakh(totalInvested)}</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: BLUE, fontWeight: 700 }}>{lakh(finalInflAdj)}</td>
                  </tr>
                </tfoot>
              </table>
            ) : (
              /* ── SIP table ── */
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr>{["Year", "Monthly SIP", ...(hasExtras ? ["Extra"] : []), "Opening Value", "Closing Value", "Inflation-Adj.", "Total Invested", ...(extraWdrTotal > 0 ? ["Cap. Gains Tax"] : [])].map(h => (
                    <th key={h} style={{ padding: "10px 14px", textAlign: "right", color: "var(--text-muted)", fontWeight: 700, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase", borderBottom: "1px solid var(--chip-bg)", whiteSpace: "nowrap" }}>{h}</th>
                  ))}</tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => {
                    const hasRowExtra = row.extraInvThisYear > 0 || row.extraWdrThisYear > 0;
                    const extraDisplay = row.extraInvThisYear > 0 && row.extraWdrThisYear > 0
                      ? <><span style={{ color: ACCENT }}>+{cur(row.extraInvThisYear)}</span> <span style={{ color: "#ef4444" }}>–{cur(row.extraWdrThisYear)}</span></>
                      : row.extraInvThisYear > 0
                        ? <span style={{ color: ACCENT, fontWeight: 700 }}>+{cur(row.extraInvThisYear)}</span>
                        : row.extraWdrThisYear > 0
                          ? <span style={{ color: "#ef4444", fontWeight: 700 }}>–{cur(row.extraWdrThisYear)}</span>
                          : "—";
                    return (
                      <tr key={row.year} style={{ background: hasRowExtra ? "rgba(16,185,129,0.06)" : i % 2 === 0 ? "var(--row-stripe)" : "transparent" }}>
                        <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-secondary)", fontWeight: 700 }}>{row.year}</td>
                        <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-primary)" }}>{cur(row.monthlySIP)}</td>
                        {hasExtras && <td style={{ padding: "9px 14px", textAlign: "right" }}>{extraDisplay}</td>}
                        <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-muted)" }}>{lakh(row.startValue)}</td>
                        <td style={{ padding: "9px 14px", textAlign: "right", color: ACCENT, fontWeight: 700 }}>{lakh(row.endValue)}</td>
                        <td style={{ padding: "9px 14px", textAlign: "right", color: BLUE }}>{lakh(row.inflAdj)}</td>
                        <td style={{ padding: "9px 14px", textAlign: "right", color: "#f59e0b" }}>{lakh(row.totalInvested)}</td>
                        {extraWdrTotal > 0 && (
                          <td style={{ padding: "9px 14px", textAlign: "right" }}>
                            {row.extraWdrThisYear > 0
                              ? cgIsDebt
                                ? <span style={{ color: "#f59e0b", fontSize: 11 }}>Slab·{cur(row.cgLTCGGain + row.cgSTCGGain)} gain</span>
                                : row.cgTax > 0
                                  ? <span style={{ color: "#ef4444", fontWeight: 700 }}>{cur(row.cgTax)}</span>
                                  : <span style={{ color: ACCENT, fontSize: 11 }}>₹0 (exempt)</span>
                              : <span style={{ color: "var(--text-muted)" }}>—</span>}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr style={{ borderTop: "2px solid var(--input-border)" }}>
                    <td colSpan={hasExtras ? 4 : 3} style={{ padding: "11px 14px", color: "var(--text-muted)", fontSize: 12 }}>Final Summary</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: ACCENT, fontWeight: 800, fontSize: 14 }}>{lakh(finalValue)}</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: BLUE, fontWeight: 700 }}>{lakh(finalInflAdj)}</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: "#f59e0b", fontWeight: 700 }}>{lakh(totalInvested)}</td>
                    {extraWdrTotal > 0 && (
                      <td style={{ padding: "11px 14px", textAlign: "right", color: cgIsDebt ? "#f59e0b" : "#ef4444", fontWeight: 700 }}>
                        {cgIsDebt ? "Slab rate" : cur(totalCGTax)}
                      </td>
                    )}
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        </Card>

        {/* Bank Interest Tax Summary — FD / RD only */}
        {isBankMode && (
          <Card style={{ marginTop: 20 }}>
            <SectionTitle accent={ACCENT}>Bank Interest Tax Estimate</SectionTitle>
            <div>
              <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: 10, marginBottom: 14 }}>
                <StatCard label="Total Interest Earned" value={lakh(totalBankInterest)} col={G2} bg="rgba(16,185,129,0.08)" border="rgba(16,185,129,0.25)" sub="Gross interest over full term" />
                <StatCard label={`Est. Tax (${s.taxSlab ?? 30}% slab)`} value={cur(totalBankInterestTax)} col="#ef4444" bg="rgba(239,68,68,0.08)" border="rgba(239,68,68,0.25)" sub="Interest taxed as income each year" />
                <StatCard label="Post-Tax Maturity" value={lakh(finalValue - totalBankInterestTax)} col={PURPLE} bg="rgba(168,85,247,0.08)" border="rgba(168,85,247,0.25)" sub="Approx. after income tax on interest" />
              </div>
              <div style={{ background: "rgba(148,163,184,0.08)", border: "1px solid var(--chip-bg)", borderRadius: 9, padding: "10px 14px", fontSize: 12, color: "var(--text-muted)" }}>
                <b style={{ color: "var(--text-secondary)" }}>Note:</b> FD/RD interest is taxed as income every year at your slab rate. Banks deduct TDS at 10% if annual interest exceeds ₹40,000 (₹50,000 for seniors). You may owe additional tax at filing if your slab is higher. This estimate uses a simple accrual model — not tax advice.
              </div>
            </div>
          </Card>
        )}

        {/* Capital Gains Tax Summary — SIP only */}
        {!isBankMode && extraWdrTotal > 0 && (
          <Card style={{ marginTop: 20 }}>
            <SectionTitle accent={ACCENT}>Capital Gains Tax Estimate</SectionTitle>
            {cgIsDebt ? (
              <div style={{ background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.25)", borderRadius: 10, padding: "14px 16px" }}>
                <div style={{ color: "#f59e0b", fontWeight: 700, fontSize: 13, marginBottom: 6 }}>Debt Fund — Slab Rate Taxation</div>
                <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>
                  Total withdrawal gains: <b style={{ color: "var(--text-primary)" }}>{cur(totalLTCGGain + totalSTCGGain)}</b>
                </div>
                <div style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 8 }}>
                  Debt fund gains are taxed at your income tax slab rate — not a flat rate. Consult a tax advisor for your exact liability.
                </div>
              </div>
            ) : (
              <div>
                <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: 10, marginBottom: 14 }}>
                  <StatCard label="LTCG Gains"  value={cur(totalLTCGGain)} col={BLUE}    bg="rgba(56,189,248,0.08)"  border="rgba(56,189,248,0.25)"  sub="≥12 months · 12.5% above ₹1.25L/yr" />
                  <StatCard label="STCG Gains"  value={cur(totalSTCGGain)} col="#f59e0b" bg="rgba(245,158,11,0.08)"  border="rgba(245,158,11,0.25)" sub="<12 months · flat 20%" />
                  <StatCard label="Est. CG Tax" value={cur(totalCGTax)}    col="#ef4444" bg="rgba(239,68,68,0.08)"   border="rgba(239,68,68,0.25)"  sub="₹1.25L exemption applied/yr" />
                </div>
                <div style={{ background: "rgba(148,163,184,0.08)", border: "1px solid var(--chip-bg)", borderRadius: 9, padding: "10px 14px", fontSize: 12, color: "var(--text-muted)" }}>
                  <b style={{ color: "var(--text-secondary)" }}>Note:</b> Estimated using weighted-average cost basis with a portfolio-age LTCG/STCG split. ₹1.25L LTCG exemption applied per calendar year. Actual tax depends on specific unit purchase dates and all other equity transactions in the year. Not tax advice.
                </div>
              </div>
            )}
          </Card>
        )}
      </div>

      <FloatingCalculator grad={GRAD} primary={ACCENT} shadow="rgba(16,185,129,0.45)" />
      <FloatingAddToDashboard
        onPin={onAddToDashboard === undefined ? undefined : typeof onAddToDashboard !== "function" ? onAddToDashboard : () => onAddToDashboard({ ...state })}
        isEditing={isEditing}
        grad={GRAD}
        shadow="rgba(16,185,129,0.45)"
      />
    </div>
  );
}

export default SIPCalculator;