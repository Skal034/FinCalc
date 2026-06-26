// ─────────────────────────────────────────────────────────────────────────────
// SIP INVESTMENT CALCULATOR  •  with Extra One-off & Recurring Investments
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useRef } from "react";
import { useCalcResult } from "./api";
import { useIsMobile } from "./use-mobile";
import { stepUpAmount } from "./calc-engine.js";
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
  CalcStatusBar,
  FloatingCalculator,
  FloatingAddToDashboard,
  CollapsibleSection,
} from "./shared-ui";
import { HELP } from "./help-content";
import { X, Pencil, TextCursorInput, Link2 } from "lucide-react";

const GRAD   = "var(--accent-primary)";
const ACCENT = "var(--accent-primary)";
const G2     = "var(--accent-primary)";
const BLUE   = "var(--color-slate-muted)";
const PURPLE = "var(--accent-primary)";
const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

// ── Fund category definitions (exported for dashboard & AI insights) ────────
export const FUND_CATEGORIES = [
  { value: "index",         label: "Index Fund",              risk: "Low-Med",  riskCol: "var(--color-slate-muted)",  hint: "Tracks Nifty/Sensex — low cost, tax-efficient.  Typical CAGR: 11–13%",  typicalReturn: 12  },
  { value: "large_cap",     label: "Large Cap",               risk: "Low-Med",  riskCol: "var(--color-slate-muted)",  hint: "Blue-chip companies — stable and resilient.  Typical CAGR: 10–13%",     typicalReturn: 11  },
  { value: "mid_cap",       label: "Mid Cap",                 risk: "Medium",   riskCol: "var(--color-orange)",  hint: "Mid-sized companies — higher growth potential.  Typical CAGR: 13–17%",   typicalReturn: 15  },
  { value: "small_cap",     label: "Small Cap",               risk: "High",     riskCol: "var(--accent-danger)",  hint: "Small companies — aggressive growth, volatile.  Typical CAGR: 14–19%",   typicalReturn: 16  },
  { value: "multi_cap",     label: "Multi / Flexi Cap",       risk: "Medium",   riskCol: "var(--color-orange)",  hint: "Diversified across large, mid & small cap.  Typical CAGR: 12–16%",       typicalReturn: 14  },
  { value: "hybrid",        label: "Hybrid / Balanced",       risk: "Low-Med",  riskCol: "var(--color-slate-muted)",  hint: "Equity + Debt mix — moderate growth & stability.  Typical CAGR: 9–12%",  typicalReturn: 10  },
  { value: "elss",          label: "ELSS (Tax Saver)",        risk: "Medium",   riskCol: "var(--color-orange)",  hint: "Equity-linked, 80C deduction, 3-yr lock-in.  Typical CAGR: 12–15%",      typicalReturn: 13  },
  { value: "debt",          label: "Debt Fund",               risk: "Low",      riskCol: "var(--color-green)",  hint: "Bonds, G-Secs — low risk, capital preservation.  Typical CAGR: 6–8%",   typicalReturn: 7   },
  { value: "gold",          label: "Gold / Silver Fund",      risk: "Medium",   riskCol: "var(--color-orange)",  hint: "Commodity hedge — inflation protection.  Typical CAGR: 8–12%",           typicalReturn: 10  },
  { value: "international", label: "International Fund",      risk: "Med-High",     riskCol: "var(--color-slate-muted)",  hint: "Global diversification, currency risk.  Typical CAGR: 10–15%",          typicalReturn: 12   },
  { value: "general",       label: "General / Other",         risk: "Unspecified",  riskCol: "var(--color-slate-muted)",  hint: "",                                                                      typicalReturn: null },
];

const ICON = (
  <img src="/favicon.png" alt="FinCalc" style={{ width: 24, height: 24, display: "block" }} />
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


// ── Extra Transactions UI (investments + withdrawals) ─────────────────────────
function ExtraTransactionsPanel({ investments, setInvestments, withdrawals, setWithdrawals, years, accent, startDate, currentNAV, schemeCode, onRemoveInv, onRemoveWdr }) {
  const [startM, startY] = (startDate || "0-2026").split("-").map(Number);
  const today = new Date();
  const todayY = today.getFullYear();
  const todayM = today.getMonth() + 1; // 1-based, matches mOpts
  const defY = Math.max(startY, todayY);
  const defM = defY === todayY ? todayM : (startM || 1);
  const BLANK_ONE = { type: "onetime",   amount: 0, units: 0, year: defY, month: defM, inputMode: "amount" };
  const BLANK_REC = { type: "recurring", amount: 0, units: 0, recMonth: startM || 1, fromYear: startY, toYear: startY + years - 1, inputMode: "amount" };
  const [kind, setKind] = useState("investment"); // "investment" | "withdrawal"
  const [tab,  setTab]  = useState("onetime");
  const [form, setForm] = useState(BLANK_ONE);
  const [rawAmt, setRawAmt] = useState("");
  const [rawUnits, setRawUnits] = useState("");
  const hasScheme = schemeCode && currentNAV;
  const sf = k => v => setForm(p => ({ ...p, [k]: v }));

  const isInv   = kind === "investment";
  const kindCol = isInv ? ACCENT : "var(--accent-danger)";

  const addEntry = () => {
    if (!form.amount && !form.units) return;
    // Ensure both amount and units are set before saving
    let finalForm = { ...form };
    if (hasScheme && form.inputMode === "units" && form.units) {
      finalForm.amount = Math.round(form.units * currentNAV.nav);
    } else if (hasScheme && form.inputMode === "amount" && form.amount) {
      finalForm.units = +(form.amount / currentNAV.nav).toFixed(4);
    }
    const entry = { id: Date.now(), ...finalForm };
    if (isInv) setInvestments(p => [...p, entry]);
    else       setWithdrawals(p => [...p, entry]);
    setForm(tab === "onetime" ? BLANK_ONE : BLANK_REC);
    setRawAmt("");
    setRawUnits("");
  };
  // Prefer parent-supplied smart removers (handle applied + expenseId correctly).
  // Falls back to a plain filter when used outside the dashboard context.
  const removeInv = onRemoveInv || (id => setInvestments(p => p.filter(e => e.id !== id)));
  const removeWdr = onRemoveWdr || (id => setWithdrawals(p => p.filter(e => e.id !== id)));

  const yOpts = Array.from({ length: years }, (_, i) => [String(startY + i), String(startY + i)]);
  const mOpts = MONTH_NAMES.map((mn, i) => [String(i + 1), mn]);
  const oneOffYOpts = yOpts.filter(([v]) => +v >= todayY);
  const oneOffMOpts = form.year === todayY ? mOpts.filter(([v]) => +v >= todayM) : mOpts;

  const tabStyle = active => ({
    padding: "5px 14px", borderRadius: "var(--radius-md)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", cursor: "pointer",
    background: active ? accent : "var(--chip-bg)",
    color: active ? "var(--button-text)" : "var(--text-secondary)",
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
      <div style={{ display: "flex", gap: 6, marginBottom: 10, background: "var(--chip-bg)", borderRadius: "var(--radius-md)", padding: 4 }}>
        {[["investment", "Investment"], ["withdrawal", "Withdrawal"]].map(([v, l]) => (
          <button key={v} onClick={() => setKind(v)} style={{
            flex: 1, padding: "6px 0", borderRadius: "var(--radius-md)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", cursor: "pointer", border: "none",
            background: kind === v ? (v === "investment" ? ACCENT : "var(--accent-danger)") : "transparent",
            color: kind === v ? "var(--button-text)" : "var(--text-secondary)",
            transition: "all 0.15s",
          }}>{l}</button>
        ))}
      </div>

      {/* One-off / Recurring tab */}
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        {[["onetime", "One-off"], ["recurring", "Recurring"]].map(([v, l]) => (
          <button key={v} style={tabStyle(tab === v)} onClick={() => { setTab(v); setForm(v === "onetime" ? BLANK_ONE : BLANK_REC); setRawAmt(""); setRawUnits(""); }}>{l}</button>
        ))}
      </div>

      {/* Form — row 1: date selectors */}
      <div style={{ display: "grid", gap: 8, gridTemplateColumns: tab === "onetime" ? "1fr 1fr" : "1fr 1fr 1fr", marginBottom: 8 }}>
        {tab === "onetime" ? (
          <>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", marginBottom: 4 }}>Year</div>
              <select value={form.year} onChange={e => { const y = +e.target.value; sf("year")(y); if (y === todayY && form.month < todayM) sf("month")(todayM); }} style={selStyle}>
                {oneOffYOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
              </select>
            </div>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", marginBottom: 4 }}>Month</div>
              <select value={form.month} onChange={e => sf("month")(+e.target.value)} style={selStyle}>
                {oneOffMOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
              </select>
            </div>
          </>
        ) : (
          <>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", marginBottom: 4 }}>Month</div>
              <select value={form.recMonth} onChange={e => sf("recMonth")(+e.target.value)} style={selStyle}>
                {mOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
              </select>
            </div>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", marginBottom: 4 }}>From Yr</div>
              <select value={form.fromYear} onChange={e => sf("fromYear")(+e.target.value)} style={selStyle}>
                {yOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
              </select>
            </div>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", marginBottom: 4 }}>To Yr</div>
              <select value={form.toYear} onChange={e => sf("toYear")(+e.target.value)} style={selStyle}>
                {yOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
              </select>
            </div>
          </>
        )}
      </div>
      {/* Form — row 2: amount/units input + add */}
      <div style={{ marginBottom: 10 }}>
        {/* Input mode toggle — when scheme is linked */}
        {hasScheme && (
          <div style={{ display: "flex", gap: 4, marginBottom: 8, background: "var(--chip-bg)", borderRadius: "var(--radius-md)", padding: 4 }}>
            {[["amount", "₹ Amount"], ["units", "# Units"]].map(([v, l]) => (
              <button key={v} onClick={() => { sf("inputMode")(v); setRawAmt(""); setRawUnits(""); }}
                style={{
                  flex: 1, padding: "4px 10px", borderRadius: "var(--radius-sm)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", cursor: "pointer", border: "none",
                  background: form.inputMode === v ? ACCENT : "transparent",
                  color: form.inputMode === v ? "var(--button-text)" : "var(--text-secondary)",
                  transition: "all 0.15s",
                }}>
                {l}
              </button>
            ))}
          </div>
        )}

        <div style={{ display: "flex", gap: 8 }}>
          {form.inputMode === "units" && hasScheme ? (
            /* Units input */
            <div style={{ flex: 1 }}>
              <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", letterSpacing: 0.5, textTransform: "uppercase", marginBottom: 5 }}>Units</div>
              <div style={{ position: "relative" }}>
                <input type="text" inputMode="decimal" placeholder="0" value={rawUnits}
                  onChange={e => {
                    const stripped = e.target.value.replace(/,/g, "");
                    if (stripped === "" || /^\d*\.?\d*$/.test(stripped)) {
                      setRawUnits(stripped || "");
                      const u = parseFloat(stripped) || 0;
                      sf("units")(u);
                      if (u && currentNAV) sf("amount")(Math.round(u * currentNAV.nav));
                    }
                  }}
                  onFocus={e => e.target.style.borderColor = kindCol}
                  onBlur={e => {
                    e.target.style.borderColor = "var(--input-border)";
                    const num = form.units;
                    setRawUnits(num ? String(num) : "");
                  }}
                  style={{ ...inputBase, padding: "11px 13px", width: "100%" }} />
              </div>
              {currentNAV && (
                <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 4 }}>
                  @ ₹{currentNAV.nav.toFixed(4)}/unit = {cur(form.amount)}
                </div>
              )}
            </div>
          ) : (
            /* Amount input */
            <div style={{ flex: 1 }}>
              <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", letterSpacing: 0.5, textTransform: "uppercase", marginBottom: 5 }}>Amount</div>
              <div style={{ position: "relative" }}>
                <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", zIndex: 1 }}>₹</span>
                <input type="text" inputMode="decimal" placeholder="0" value={rawAmt}
                  onChange={e => {
                    const stripped = e.target.value.replace(/,/g, "");
                    if (stripped === "" || /^\d*\.?\d*$/.test(stripped)) {
                      setRawAmt(stripped ? fmtINR(stripped) : "");
                      const a = parseFloat(stripped) || 0;
                      sf("amount")(a);
                      if (a && hasScheme) sf("units")(+(a / currentNAV.nav).toFixed(4));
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
              {hasScheme && currentNAV && form.amount > 0 && (
                <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 4 }}>
                  ≈ {(form.amount / currentNAV.nav).toFixed(4)} units @ ₹{currentNAV.nav.toFixed(4)}
                </div>
              )}
            </div>
          )}
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button onClick={addEntry} style={{ padding: "11px 16px", borderRadius: "var(--radius-md)", border: "none", background: kindCol, color: "var(--button-text)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: "pointer" }}>+ Add</button>
          </div>
        </div>
      </div>

      {/* Combined entry list */}
      {allEntries.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
          {allEntries.map(e => {
            const isI = e.kind === "investment";
            const col = isI ? ACCENT : "var(--accent-danger)";
            const hasUnits = hasScheme && e.units > 0;
            return (
              <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
                background: "var(--chip-bg)", borderRadius: "var(--radius-md)", padding: "8px 12px",
                borderLeft: `3px solid ${col}` }}>
                <div style={{ display: "flex", gap: 8, alignItems: "flex-start", flex: 1 }}>
                  <span style={{ background: e.type === "onetime" ? "rgba(var(--color-slate-muted-rgb),0.15)" : "rgba(var(--accent-primary-rgb),0.15)",
                    color: e.type === "onetime" ? BLUE : PURPLE, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "2px 7px", borderRadius: "var(--radius-md)", flexShrink: 0, marginTop: 2 }}>
                    {e.type === "onetime" ? "ONE-OFF" : "RECURRING"}
                  </span>
                  <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1 }}>
                    <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>
                      {e.type === "onetime"
                        ? `${MONTH_NAMES[e.month - 1]} ${e.year}`
                        : `Every ${MONTH_NAMES[e.recMonth - 1]}, ${e.fromYear}–${e.toYear}`}
                    </span>
                    {hasUnits && (
                      <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>
                        {e.units.toFixed(4)} units
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexShrink: 0 }}>
                  <span style={{ color: col, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{isI ? "+" : "–"}{cur(e.amount)}</span>
                  {/* Expense-linked entries can only be removed from the budget
                      (the budget removal cascades back to clear this entry).
                      Show a disabled X with a tooltip explaining how. */}
                  {e.expenseId ? (
                    <span title="Linked to a budget expense — remove from the budget to clear this"
                      style={{ color: "var(--text-disabled)", fontSize: "var(--fs-subheading)", lineHeight: 1, padding: "0 2px", cursor: "not-allowed" }}>
                      <X size={20} />
                    </span>
                  ) : (
                    <button onClick={() => isI ? removeInv(e.id) : removeWdr(e.id)}
                      style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "var(--fs-subheading)", lineHeight: 1, padding: "0 2px" }}><X size={20} /></button>
                  )}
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
  borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
  padding: "8px 10px", outline: "none", cursor: "pointer",
};

// ── Main component ──────────────────────────────────────────────────────────
function SIPCalculator({ state, setState, onAddToDashboard, isEditing = false, onBack, font, lightMode, setLightMode }) {
  const s   = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const setInvestments = fn => setState(p => ({ ...p, extraInvestments: fn(p.extraInvestments || []) }));
  const setWithdrawals = fn => setState(p => ({ ...p, extraWithdrawals: fn(p.extraWithdrawals || []) }));
  // Smart removers — when removing an `applied:true` entry (already baked into
  // units/lumpsum by rollover or auto-apply), also reverse the baked-in value.
  // Expense-linked entries (with expenseId) cannot be removed here — they must
  // be unlinked from the budget side which cascades back via cleanExpenseLinks.
  const removeInv = id => setState(p => {
    const entry = (p.extraInvestments || []).find(e => e.id === id);
    if (!entry || entry.expenseId) return p;
    let units = p.units || 0, lumpsum = p.lumpsum || 0;
    if (entry.applied) {
      if (p.schemeCode) units = Math.max(0, units - (entry.units || 0));
      else              lumpsum = Math.max(0, lumpsum - (entry.amount || 0));
    }
    return { ...p, units, lumpsum, extraInvestments: (p.extraInvestments || []).filter(e => e.id !== id) };
  });
  const removeWdr = id => setState(p => {
    const entry = (p.extraWithdrawals || []).find(e => e.id === id);
    if (!entry || entry.expenseId) return p;
    let units = p.units || 0, lumpsum = p.lumpsum || 0;
    if (entry.applied) {
      // Reversing a withdrawal puts the value BACK
      if (p.schemeCode) units += (entry.units || 0);
      else              lumpsum += (entry.amount || 0);
    }
    return { ...p, units, lumpsum, extraWithdrawals: (p.extraWithdrawals || []).filter(e => e.id !== id) };
  });
  const isMobile = useIsMobile();
  const investments = s.extraInvestments || [];
  const withdrawals = s.extraWithdrawals || [];

  const mode       = s.mode ?? "sip";
  const isRD       = mode === "rd";
  const isFD       = mode === "fd";
  const isEPF      = s.instrumentType === "epf";
  const isNPS      = s.instrumentType === "nps";
  const isPPF      = s.instrumentType === "ppf";
  const isAutoInstrument = isEPF || isNPS; // managed by salary — most inputs read-only
  const isBankMode = (isRD || isFD) && !isAutoInstrument;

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
    fetch(`/api/mf/nav/${s.schemeCode}`)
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
        const res  = await fetch(`/api/mf/search?q=${encodeURIComponent(query.trim())}`);
        const data = await res.json();
        setSchemeSearch(p => p && ({ ...p, loading: false, results: Array.isArray(data) ? data.slice(0, 8) : [] }));
      } catch {
        setSchemeSearch(p => p && ({ ...p, loading: false, results: [] }));
      }
    }, 400);
  };

  const apiState = isAutoInstrument ? { ...s, mode: "sip", compounding: s.compounding ?? "yearly" } : s;
  const { result, loading, error }   = useCalcResult("/api/calc/sip", apiState, DEFAULT_SIP_RESULT);
  const { result: baseline } = useCalcResult("/api/calc/sip", { ...apiState, extraInvestments: [] }, DEFAULT_SIP_RESULT);
  const { rows, totalInvested, finalValue, finalInflAdj, totalGain, absoluteReturn, extraInvTotal, extraWdrTotal, totalCGTax, totalLTCGGain, totalSTCGGain, cgIsDebt, totalBankInterest, totalBankInterestTax } = result;

  const corpusBoost   = finalValue - baseline.finalValue;
  const hasExtras     = !isBankMode && !isAutoInstrument && (investments.length > 0 || withdrawals.length > 0);
  const extrasCount   = investments.length + withdrawals.length;
  const investedKey   = isFD ? "Principal" : isRD ? "Total Deposited" : "Amount Invested";

  const chartData = rows.map(r => ({
    year: r.year,
    "Corpus Value":       Math.round(r.endValue),
    [investedKey]:        Math.round(r.totalInvested),
    "Inflation Adjusted": Math.round(r.inflAdj),
  }));

  // ── Monthly chart / table data for FD & RD (from backend monthlyRows) ──────────────
  const [sM, sY] = (s.startDate || "0-2026").split("-").map(Number);
  const bankMonthlyTableRows = isBankMode ? (result.monthlyRows || []).map(r => ({
    ...r,
    label: `${MONTH_NAMES[(sM + r.month) % 12]} ${sY + Math.floor((sM + r.month) / 12)}`,
  })) : [];
  const bankMonthlyChartData = isBankMode ? (result.monthlyRows || []).map(r => ({
    month: r.month,
    "Corpus Value": Math.round(r.endValue),
    [investedKey]: Math.round(r.totalInvested),
    "Inflation Adjusted": Math.round(r.inflAdj),
  })) : [];

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--app-bg)", color: "var(--text-primary)" }}>

      <CalcHeader
        onBack={onBack} icon={ICON}
        title="Investment Calculator"
        subtitle={isFD ? "Fixed Deposit" : isRD ? "Recurring Deposit" : "SIP"}
        grad={GRAD}
        helpContent={HELP.sip} accent={ACCENT}
        lightMode={lightMode} setLightMode={setLightMode}
        stats={isBankMode ? [
          ["Maturity Value",  lakh(finalValue),   ACCENT],
          [isFD ? "Principal" : "Deposited", lakh(totalInvested), BLUE],
          ["Interest",        lakh(totalBankInterest), "var(--color-orange)"],
          ["Post-Tax",        lakh(finalValue - totalBankInterestTax), PURPLE],
        ] : [
          ["Final Corpus",   lakh(finalValue),   ACCENT],
          ["Total Invested", lakh(totalInvested), BLUE],
          ["Total Gain",     lakh(totalGain),     "var(--color-orange)"],
          ["Infl.-Adj.",     lakh(finalInflAdj),  PURPLE],
        ]}
      />

      <CalcStatusBar loading={loading} error={error} />

      <div style={{ maxWidth: 1060, margin: "0 auto", padding: isMobile ? "16px 16px 40px" : "22px 24px 48px", flex: 1, display: "flex", flexDirection: "column", width: "100%" }}>

        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 260px", gap: 20, marginBottom: 20 }}>
          <Card>
            <SectionTitle accent={ACCENT}>Investment Inputs</SectionTitle>

            {/* ── Mode selector: SIP · RD · FD · PPF (hidden for auto EPF/NPS) ── */}
            {isAutoInstrument ? (
              <div style={{ marginBottom: 14, padding: "10px 14px", background: "rgba(var(--accent-primary-rgb),0.07)", border: "1.5px solid rgba(var(--accent-primary-rgb),0.3)", borderRadius: "var(--radius-md)" }}>
                <div style={{ color: "var(--accent-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", marginBottom: 3 }}>
                  {isEPF ? "Salary EPF — Auto Instrument" : "Salary NPS — Auto Instrument"}
                </div>
                <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>
                  Managed automatically from your saved salary. Monthly contribution and rate are locked. Edit starting balance, start year, years{isNPS ? ", and return rate" : ""} below.
                </div>
              </div>
            ) : (
              <div style={{ marginBottom: 16 }}>
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 }}>Calculator Mode</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 6, background: "var(--chip-bg)", borderRadius: "var(--radius-md)", padding: 4 }}>
                  {[
                    { value: "sip", label: "SIP",  sub: "Mutual Fund", modeVal: "sip",  iType: undefined },
                    { value: "rd",  label: "RD",   sub: "Recurring Deposit", modeVal: "rd", iType: undefined },
                    { value: "fd",  label: "FD",   sub: "Fixed Deposit", modeVal: "fd", iType: undefined },
                    { value: "ppf", label: "PPF",  sub: "Public Provident", modeVal: "rd", iType: "ppf" },
                  ].map(opt => {
                    const isActive = opt.value === "ppf" ? isPPF : (mode === opt.modeVal && !isPPF);
                    return (
                      <button key={opt.value} onClick={() => {
                        if (opt.value === "ppf") {
                          setState(p => ({ ...p, mode: "rd", instrumentType: "ppf", returnRate: 7.1, compounding: "yearly", years: p.years || 15 }));
                          setRawReturnRate("7.1");
                        } else {
                          setState(p => ({ ...p, mode: opt.modeVal, instrumentType: undefined }));
                        }
                      }} style={{
                        padding: "8px 4px", borderRadius: "var(--radius-md)", border: "none", cursor: "pointer",
                        background: isActive ? ACCENT : "transparent",
                        color: isActive ? "var(--button-text)" : "var(--text-secondary)",
                        fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", lineHeight: 1.3, transition: "all 0.15s",
                      }}>
                        <div>{opt.label}</div>
                        <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", opacity: 0.85 }}>{opt.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Fund category selector — SIP only */}
            {!isBankMode && !isAutoInstrument && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>Fund Category</div>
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
                  <div style={{ marginTop: 8, padding: "9px 12px", background: "var(--card-bg-subtle)", border: `1px solid ${cat.riskCol}33`, borderRadius: "var(--radius-md)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <div style={{ flex: 1 }}>
                      <span style={{ background: cat.riskCol + "22", color: cat.riskCol, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", padding: "2px 8px", borderRadius: "var(--radius-md)", marginRight: cat.hint ? 7 : 0 }}>RISK: {cat.risk}</span>
                      {cat.hint && <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>{cat.hint}</span>}
                    </div>
                    {cat.typicalReturn != null && s.returnRate !== cat.typicalReturn && (
                      <button onClick={() => set("returnRate")(cat.typicalReturn)} style={{ padding: "4px 11px", borderRadius: "var(--radius-md)", border: `1px solid ${cat.riskCol}55`, background: cat.riskCol + "18", color: cat.riskCol, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                        Use {cat.typicalReturn}%
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
            )}

            {/* Monthly amount — not for FD, read-only for auto instruments */}
            {!isFD && (isAutoInstrument ? (
              <div style={{ marginBottom: 14 }}>
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>Monthly Contribution</div>
                <div style={{ padding: "8px 12px", background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>
                  {cur(s.monthlySIP || 0)}
                  <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-normal)", fontSize: "var(--fs-subtext)", marginLeft: 8 }}>locked — set by salary</span>
                </div>
                {isEPF && (s._empEPFMonthly > 0 || s._empPFMonthly > 0 || s._vpfMonthly > 0) && (
                  <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
                    {[
                      { label: "Employer EPF", val: s._empEPFMonthly },
                      { label: "Employee EPF", val: s._empPFMonthly  },
                      { label: "VPF",          val: s._vpfMonthly    },
                    ].filter(x => (x.val ?? 0) > 0).map(({ label, val }) => (
                      <div key={label} style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--fs-subtext)", color: "var(--text-muted)" }}>
                        <span>{label}</span><span style={{ fontWeight: "var(--fw-bold)" }}>{cur(val)}/mo</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                <Input
                  label={isPPF ? "Monthly PPF Contribution" : isRD ? "Monthly RD Installment" : "Monthly SIP Contribution"}
                  value={s.monthlySIP}
                  onChange={set("monthlySIP")}
                  accent={ACCENT}
                  tip={isPPF ? "PPF allows up to ₹1,50,000 per financial year (₹12,500/month)." : isRD ? "Fixed monthly amount deposited into your RD account at the bank." : "Fixed amount auto-debited from your bank each month and invested in the fund."}
                />
                {isPPF && (
                  <div style={{ marginTop: -8, marginBottom: 10, padding: "7px 12px", background: "rgba(var(--accent-primary-rgb),0.06)", border: "1px solid rgba(var(--accent-primary-rgb),0.2)", borderRadius: "var(--radius-md)" }}>
                    <span style={{ color: "var(--accent-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)" }}>§80C: </span>
                    <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>
                      ₹{Math.min((s.monthlySIP || 0) * 12, 150000).toLocaleString("en-IN")} / yr eligible · Annual limit ₹1,50,000 · EEE — fully tax-exempt
                    </span>
                  </div>
                )}
              </>
            ))}
            {/* Principal / starting balance — not for RD (EPF/NPS lumpsum always editable) */}
            {(isAutoInstrument || !isRD) && <Input label={isAutoInstrument ? "Current Balance" : isFD ? "Principal Amount" : "Starting Balance / Existing Corpus / Lumpsum Investment"} value={s.lumpsum} onChange={v => {
              if (!isBankMode && currentNAV && s.schemeCode) {
                const lv = Number(v) || 0;
                setState(p => ({ ...p, lumpsum: lv, units: +(lv / currentNAV.nav).toFixed(4) }));
              } else { set("lumpsum")(v); }
            }} accent={ACCENT} tip={isFD ? "The one-time lump-sum amount you deposit in the Fixed Deposit." : isAutoInstrument ? "Your actual current EPF/NPS balance today. Each monthly contribution is added directly to this when you roll over to a new month — no projection math, just running totals." : "The amount already working for you today — a one-time lumpsum you invested, or the current market value of SIPs you've been running. Enter 0 to model a fresh start."} />}

            {/* ── Units + Scheme link (SIP / mutual fund mode only) ─────────── */}
            {!isBankMode && !isAutoInstrument && (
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
                  <div style={{ marginBottom: 14, padding: "10px 12px", background: "rgba(var(--accent-primary-rgb),0.07)", border: "1px solid rgba(var(--accent-primary-rgb),0.25)", borderRadius: "var(--radius-md)" }}>
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", marginBottom: 3 }}>Linked Scheme</div>
                        <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", lineHeight: 1.4 }}>
                          {currentNAV?.schemeName || `Code: ${s.schemeCode}`}
                        </div>
                        {currentNAV && (
                          <div style={{ color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", marginTop: 3, fontWeight: "var(--fw-bold)" }}>
                            NAV ₹{currentNAV.nav.toFixed(4)} · {currentNAV.date}
                          </div>
                        )}
                        {navLoading && <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>Fetching NAV…</div>}
                      </div>
                      <button
                        onClick={() => setState(p => ({ ...p, schemeCode: null, units: 0 }))}
                        style={{ background: "none", border: "1px solid rgba(var(--accent-danger-rgb),0.3)", borderRadius: "var(--radius-sm)", padding: "3px 9px", color: "var(--accent-danger)", fontSize: "var(--fs-text)", cursor: "pointer", flexShrink: 0 }}>
                        Unlink
                      </button>
                    </div>
                  </div>
                ) : !schemeSearch ? (
                  <div style={{ marginBottom: 14 }}>
                    <button
                      onClick={() => setSchemeSearch({ query: "", results: [], loading: false })}
                      style={{ background: "none", border: "1px solid rgba(var(--accent-primary-rgb),0.35)", borderRadius: "var(--radius-md)", padding: "6px 14px", color: "var(--accent-primary)", fontSize: "var(--fs-text)", cursor: "pointer", fontWeight: "var(--fw-bold)" }}>
                      <Link2 size={12} style={{ marginRight: 4, verticalAlign: "middle" }} />Link to mutual fund scheme (optional)
                    </button>
                    <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 4 }}>
                      Link a scheme to get live NAV — units × NAV will sync with Starting Balance.
                    </div>
                  </div>
                ) : (
                  /* Inline scheme search */
                  <div style={{ marginBottom: 14, padding: "10px 12px", background: "var(--card-bg-subtle)", border: "1px solid var(--card-border)", borderRadius: "var(--radius-md)" }}>
                    <div style={{ display: "flex", gap: 6, marginBottom: 4 }}>
                      <input
                        value={schemeSearch.query}
                        onChange={e => { const q = e.target.value; setSchemeSearch(p => ({ ...p, query: q, loading: !!q, results: [] })); runSchemeSearch(q); }}
                        onKeyDown={e => e.key === "Escape" && setSchemeSearch(null)}
                        placeholder="Search AMFI scheme name…"
                        autoFocus
                        style={{ flex: 1, background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "6px 10px", outline: "none" }}
                      />
                      <button onClick={() => setSchemeSearch(null)} style={{ background: "none", border: "1px solid var(--input-border)", borderRadius: "var(--radius-md)", padding: "4px 10px", color: "var(--text-muted)", fontSize: "var(--fs-text)", cursor: "pointer" }}><X size={18} /></button>
                    </div>
                    {schemeSearch.loading && <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Searching…</div>}
                    {!schemeSearch.loading && schemeSearch.query.length > 1 && schemeSearch.results.length === 0 && (
                      <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>No schemes found. Try a different name.</div>
                    )}
                    {schemeSearch.results.length > 0 && (
                      <div style={{ border: "1px solid var(--card-border)", borderRadius: "var(--radius-md)", overflow: "hidden", maxHeight: 180, overflowY: "auto" }}>
                        {schemeSearch.results.map(r => (
                          <button key={r.schemeCode}
                            onClick={() => { setState(p => ({ ...p, schemeCode: r.schemeCode })); setSchemeSearch(null); }}
                            style={{ width: "100%", textAlign: "left", padding: "8px 12px", background: "var(--card-bg)", border: "none", borderBottom: "1px solid var(--row-border)", color: "var(--text-primary)", fontSize: "var(--fs-text)", cursor: "pointer", display: "block" }}>
                            <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginRight: 6 }}>#{r.schemeCode}</span>
                            {r.schemeName}
                          </button>
                        ))}
                      </div>
                    )}
                    <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 5 }}>Data via mfapi.in · source: AMFI</div>
                  </div>
                )}
              </>
            )}

            {/* Start date — EPF/NPS: year-only (April locked); others: full picker */}
            {isAutoInstrument ? (
              <div style={{ marginBottom: 14 }}>
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>Start Year (April)</div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>April</span>
                  <input type="number" min="2000" max="2060" placeholder={new Date().getFullYear()}
                    value={s.startDate ? parseInt(s.startDate.split("-")[1]) : new Date().getFullYear()}
                    onChange={e => set("startDate")(`3-${e.target.value}`)}
                    style={{ ...selStyle, width: 90, textAlign: "center" }}
                  />
                </div>
                <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>Month locked to April — EPF/NPS compounds annually in March.</div>
              </div>
            ) : (
              <MonthYearPicker label={isFD ? "FD Start Date" : (isRD ? (isPPF ? "PPF Start Date" : "RD Start Date") : "SIP Start Date")} value={s.startDate || "0-2026"} onChange={set("startDate")} accent={ACCENT} yearCount={60} />
            )}
            {(!isBankMode || isAutoInstrument) && <Slider label={isAutoInstrument ? "Salary Growth % / yr" : "Step-up % per Year"} value={s.stepUp} onChange={set("stepUp")} min={0} max={30} step={1} suffix="%" accent={ACCENT} tip={isAutoInstrument ? "EPF/NPS contributions grow with your salary. Set your expected annual salary increment here." : "Increases your SIP by this % every year. A 10% step-up roughly matches typical annual salary increments."} />}

            {/* Compounding frequency — FD only (PPF/EPF/NPS locked to yearly) */}
            {isFD && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>Compounding Frequency</div>
                <select value={s.compounding ?? "quarterly"} onChange={e => set("compounding")(e.target.value)} style={selStyle}>
                  {[{ value: "monthly", label: "Monthly" }, { value: "quarterly", label: "Quarterly (Standard)" }, { value: "halfyearly", label: "Half-Yearly" }, { value: "yearly", label: "Yearly" }].map(opt => <option key={opt.value} value={opt.value} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{opt.label}</option>)}
                </select>
              </div>
            )}
            {(isPPF || isEPF) && (
              <div style={{ marginBottom: 14, padding: "6px 12px", background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)" }}>
                <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Compounding: <b style={{ color: "var(--text-secondary)" }}>Yearly</b> (locked)</span>
              </div>
            )}

            <Slider label="Rate of Inflation" value={s.inflationRate} onChange={set("inflationRate")} min={1} max={15} step={0.5} suffix="%" accent={ACCENT} />

            {/* Annual interest / return rate */}
            {isEPF ? (
              <div style={{ marginBottom: 14, padding: "6px 12px", background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)" }}>
                <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Interest Rate: <b style={{ color: "var(--text-secondary)" }}>8.25% p.a.</b> (locked — EPF rate set by EPFO)</span>
              </div>
            ) : isPPF ? (
              <div style={{ marginBottom: 14, padding: "6px 12px", background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: "var(--radius-md)" }}>
                <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Interest Rate: <b style={{ color: "var(--text-secondary)" }}>7.1% p.a.</b> (current PPF rate, tax-free)</span>
              </div>
            ) : null}
            {!isEPF && !isPPF && (() => {
              const rateLabel = isBankMode ? "Annual Interest Rate" : "Expected Rate of Return";
              const rateTip   = isNPS ? "NPS returns vary by asset mix (Equity/Debt ratio in your NPS account)."
                : isBankMode ? "Annual interest rate offered by the bank for this FD/RD."
                : "Expected CAGR of your fund. Historical equity returns: 11\u201316% over 10+ years for diversified/index funds.";
              return (
                <div style={{ marginBottom: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
                    <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5 }}>{rateLabel}</span>
                    <span style={{ color: ACCENT, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{s.returnRate}%</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input
                      type="text" inputMode="decimal"
                      value={rawReturnRate}
                      onChange={e => {
                        const raw = e.target.value.replace(/[^0-9.]/g, "");
                        setRawReturnRate(raw);
                        const v = parseFloat(raw);
                        if (raw === "" || (!isNaN(v) && v >= 0 && v <= 100)) set("returnRate")(raw === "" ? 0 : v);
                      }}
                      onBlur={e => {
                        const v = parseFloat(e.target.value);
                        const clamped = isNaN(v) ? 1 : Math.min(100, Math.max(0, v));
                        set("returnRate")(clamped);
                        setRawReturnRate(String(clamped));
                      }}
                      style={{ ...selStyle, width: 80, textAlign: "right", flexShrink: 0 }}
                    />
                    <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)" }}>% p.a.</span>
                    {rateTip && <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", flex: 1 }}>{rateTip}</span>}
                  </div>
                </div>
              );
            })()}

            {/* ── Fund Costs Disclaimer — SIP only ──────────────────────── */}
            {!isBankMode && (
              <div style={{ marginBottom: 14, padding: "9px 13px", background: "var(--card-bg-subtle)", border: "1px solid var(--card-border)", borderRadius: "var(--radius-md)", color: "var(--text-muted)", fontSize: "var(--fs-subtext)", lineHeight: 1.5 }}>
                <b>Note:</b> These projections do not account for expense ratio (TER) or exit loads, which will reduce real-world returns. Index funds typically have 0.1–0.2% TER; active funds 0.5–2%. Most equity funds charge 1% exit load if redeemed within 12 months.
              </div>
            )}

            {/* Duration — years + months (PPF: 15/20/25/30 only) */}
            {isPPF ? (
              <div style={{ marginBottom: 14 }}>
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>Duration</div>
                <select value={s.years ?? 15} onChange={e => set("years")(+e.target.value)} style={selStyle}>
                  {[15, 20, 25, 30].map(y => <option key={y} value={y} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{y} years{y === 15 ? " (min)" : ""}</option>)}
                </select>
                <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>PPF matures at 15 years; can be extended in 5-year blocks.</div>
              </div>
            ) : (() => {
              const durLabel = isBankMode ? "Deposit Duration" : "Investment Duration";
              const yrs = s.years ?? 1;
              const mos = s.extraMonths ?? 0;
              return (
                <div style={{ marginBottom: 14 }}>
                  <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>{durLabel}</div>
                  <div style={{ display: "flex", gap: 10 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginBottom: 3 }}>Years</div>
                      <select value={yrs} onChange={e => set("years")(+e.target.value)} style={selStyle}>
                        {Array.from({ length: isAutoInstrument ? 41 : isBankMode ? 41 : 51 }, (_, i) => (
                          <option key={i} value={i} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{i} {i === 1 ? "year" : "years"}</option>
                        ))}
                      </select>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginBottom: 3 }}>Months</div>
                      <select value={mos} onChange={e => set("extraMonths")(+e.target.value)} style={selStyle}>
                        {Array.from({ length: 12 }, (_, i) => (
                          <option key={i} value={i} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{i} {i === 1 ? "month" : "months"}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {(yrs > 0 || mos > 0) && (
                    <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 4 }}>
                      Total: {yrs > 0 ? `${yrs} yr${yrs !== 1 ? "s" : ""}` : ""}{yrs > 0 && mos > 0 ? " " : ""}{mos > 0 ? `${mos} month${mos !== 1 ? "s" : ""}` : ""}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Tax slab — FD/RD only (PPF is EEE — no tax on interest) */}
            {isBankMode && !isPPF && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>Income Tax Slab (for interest)</div>
                <select value={s.taxSlab ?? 30} onChange={e => set("taxSlab")(+e.target.value)} style={selStyle}>
                  {[{ value: 0, label: "Nil (0%) — below taxable limit / Form 15G/H" }, { value: 5, label: "5% slab" }, { value: 10, label: "10% slab" }, { value: 20, label: "20% slab" }, { value: 30, label: "30% slab" }].map(opt => <option key={opt.value} value={opt.value} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{opt.label}</option>)}
                </select>
              </div>
            )}

            {/* Year-1 summary box — SIP only */}
            {!isBankMode && (
            <div style={{ background: "rgba(var(--accent-primary-rgb),0.08)", border: "1px solid rgba(var(--accent-primary-rgb),0.2)", borderRadius: "var(--radius-md)", padding: "11px 14px", marginTop: 4 }}>
              <div style={{ color: ACCENT, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 6 }}>Year-1 Monthly SIP</div>
              <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)" }}>{cur(s.monthlySIP)}</div>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 2 }}>
                Year-{s.years} SIP: {lakh(stepUpAmount(s.monthlySIP, s.stepUp, s.years))} / mo
              </div>
            </div>
            )}

            {/* ── Extra Transactions — SIP only ── */}
            {!isBankMode && !isAutoInstrument && (
            <CollapsibleSection title="Extra Transactions" count={extrasCount} accent={ACCENT}>
              <ExtraTransactionsPanel
                investments={investments} setInvestments={setInvestments}
                withdrawals={withdrawals}  setWithdrawals={setWithdrawals}
                onRemoveInv={removeInv} onRemoveWdr={removeWdr}
                years={s.years} accent={ACCENT} startDate={s.startDate || "0-2026"}
                currentNAV={currentNAV} schemeCode={s.schemeCode}
              />
            </CollapsibleSection>
            )}

            {/* Impact banner — SIP only */}
            {hasExtras && (
              <div style={{ marginTop: 12, background: corpusBoost >= 0 ? "rgba(var(--accent-primary-rgb),0.08)" : "rgba(var(--accent-danger-rgb),0.08)",
                border: `1px solid ${corpusBoost >= 0 ? "rgba(var(--accent-primary-rgb),0.3)" : "rgba(var(--accent-danger-rgb),0.3)"}`,
                borderRadius: "var(--radius-md)", padding: "11px 14px" }}>
                <div style={{ color: corpusBoost >= 0 ? ACCENT : "var(--accent-danger)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", marginBottom: 4 }}>
                  {corpusBoost >= 0 ? "+" : "−"} Extra transactions impact
                </div>
                {extraInvTotal > 0 && (
                  <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>
                    Extra invested: <b style={{ color: ACCENT }}>+{lakh(extraInvTotal)}</b>
                  </div>
                )}
                {extraWdrTotal > 0 && (
                  <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>
                    Extra withdrawn: <b style={{ color: "var(--accent-danger)" }}>–{lakh(extraWdrTotal)}</b>
                  </div>
                )}
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>
                  Corpus impact: <b style={{ color: corpusBoost >= 0 ? ACCENT : "var(--accent-danger)" }}>{corpusBoost >= 0 ? "+" : ""}{lakh(corpusBoost)}</b>
                </div>
              </div>
            )}
          </Card>

          {/* Stat cards */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gridAutoRows: "1fr", gap: 10, alignSelf: "stretch" }}>
            {isBankMode ? (
              <>
                <StatCard label={isPPF ? "PPF Maturity Value" : isFD ? "Maturity Amount" : "Maturity Value"}  value={lakh(finalValue)}    col={ACCENT}   bg="rgba(var(--accent-primary-rgb),0.08)"  border="rgba(var(--accent-primary-rgb),0.25)" sub={isPPF ? "EEE — fully tax-exempt" : undefined} />
                <StatCard label="Inflation-Adj. Maturity" value={lakh(finalInflAdj)}  col={BLUE}     bg="rgba(var(--color-slate-muted-rgb),0.08)"  border="rgba(var(--color-slate-muted-rgb),0.25)"  sub="Real value in today's money" />
                <StatCard label={isFD ? "Principal Amount" : "Total Deposited"}  value={lakh(totalInvested)} col="var(--color-orange)"  bg="rgba(var(--color-orange-rgb),0.08)"  border="rgba(var(--color-orange-rgb),0.25)" />
                <StatCard label={isPPF ? "Total Tax-Free Interest" : "Total Interest Earned"}  value={lakh(totalBankInterest)} col={G2} bg="rgba(52,211,153,0.08)" border="rgba(52,211,153,0.25)" sub={isPPF ? "§80C up to ₹1.5L/yr on contributions" : undefined} />
                {!isPPF && <StatCard label={`Est. Tax (${s.taxSlab ?? 30}% slab)`} value={lakh(totalBankInterestTax)} col="var(--accent-danger)" bg="rgba(var(--accent-danger-rgb),0.08)" border="rgba(var(--accent-danger-rgb),0.25)" sub="Annual interest taxed as income" />}
                {!isPPF && <StatCard label="Post-Tax Maturity"      value={lakh(finalValue - totalBankInterestTax)} col={PURPLE} bg="rgba(var(--accent-primary-rgb),0.08)" border="rgba(var(--accent-primary-rgb),0.25)" sub="Approx. after income tax" />}
              </>
            ) : (
              <>
                <StatCard label="Final Corpus"           value={lakh(finalValue)}    col={ACCENT}   bg="rgba(var(--accent-primary-rgb),0.08)"  border="rgba(var(--accent-primary-rgb),0.25)" />
                <StatCard label="Inflation-Adj. Value"   value={lakh(finalInflAdj)}  col={BLUE}     bg="rgba(var(--color-slate-muted-rgb),0.08)"  border="rgba(var(--color-slate-muted-rgb),0.25)"  sub="Real value in today's money" />
                <StatCard label="Total Amount Invested"   value={lakh(totalInvested)} col="var(--color-orange)"  bg="rgba(var(--color-orange-rgb),0.08)"  border="rgba(var(--color-orange-rgb),0.25)" />
                <StatCard label="Total Gain"              value={lakh(totalGain)}     col={G2}       bg="rgba(52,211,153,0.08)"  border="rgba(52,211,153,0.25)" />
                <StatCard label="Absolute Return"         value={pct(absoluteReturn)} col="var(--color-pink)"  bg="rgba(var(--color-pink-rgb),0.08)" border="rgba(var(--color-pink-rgb),0.25)" sub={`Over ${s.years} years`} />
                {hasExtras && (
                  <StatCard label="Extra Corpus Impact"   value={`${corpusBoost >= 0 ? "+" : ""}${lakh(corpusBoost)}`}   col={corpusBoost >= 0 ? ACCENT : "var(--accent-danger)"}   bg="rgba(var(--accent-primary-rgb),0.08)"  border="rgba(var(--accent-primary-rgb),0.25)" sub={extraInvTotal > 0 && extraWdrTotal > 0 ? `+${lakh(extraInvTotal)} in / –${lakh(extraWdrTotal)} out` : extraInvTotal > 0 ? `From ${lakh(extraInvTotal)} extra invested` : `After ${lakh(extraWdrTotal)} withdrawn`} />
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
              <XAxis dataKey={isBankMode ? "month" : "year"} tick={{ ...AXIS_TICK, fontSize: "var(--fs-subtext)" }} label={{ value: isBankMode ? "Month" : "Year", fill: "var(--text-muted)", fontSize: "var(--fs-subtext)", position: "insideBottom", offset: -2 }} />
              <YAxis tickFormatter={v => lakh(v)} tick={AXIS_TICK} width={80} />
              <Tooltip content={<ChartTooltip labelPrefix={isBankMode ? "Month" : "Year"} />} />
              <Legend formatter={v => <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>{v}</span>} />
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
              <Legend formatter={v => <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>{v}</span>} />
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
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--fs-text)" }}>
                <thead style={{ position: "sticky", top: 0, zIndex: 1, background: "var(--card-bg)" }}>
                  <tr>{[
                    "Month",
                    "Opening Value", "Closing Value",
                    "Interest", "Cumul. Interest",
                    `Est. Tax (${s.taxSlab ?? 30}%)`,
                    isFD ? "Principal" : "Total Deposited",
                    "Inflation-Adj.",
                  ].map(h => (
                    <th key={h} style={{ padding: "10px 14px", textAlign: "right", color: "var(--text-muted)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", letterSpacing: 0.5, textTransform: "uppercase", borderBottom: "1px solid var(--chip-bg)", whiteSpace: "nowrap" }}>{h}</th>
                  ))}</tr>
                </thead>
                <tbody>
                  {bankMonthlyTableRows.map((row, i) => (
                    <tr key={row.month} style={{ background: i % 2 === 0 ? "var(--row-stripe)" : "transparent" }}>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-secondary)", fontWeight: "var(--fw-bold)", whiteSpace: "nowrap" }}>{row.label}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-muted)" }}>{lakh(row.startValue)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: ACCENT, fontWeight: "var(--fw-bold)" }}>{lakh(row.endValue)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: G2, fontWeight: "var(--fw-bold)" }}>{cur(row.monthInterest)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: G2 }}>{lakh(row.cumInterest)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--accent-danger)" }}>{row.taxThisMonth > 0 ? cur(row.taxThisMonth) : <span style={{ color: "var(--text-muted)" }}>—</span>}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--color-orange)" }}>{lakh(row.totalInvested)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: BLUE }}>{lakh(row.inflAdj)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot style={{ position: "sticky", bottom: 0, background: "var(--card-bg)" }}>
                  <tr style={{ borderTop: "2px solid var(--input-border)" }}>
                    <td colSpan={2} style={{ padding: "11px 14px", color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Total / Final</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: ACCENT, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{lakh(finalValue)}</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: G2, fontWeight: "var(--fw-bold)" }}>{lakh(totalBankInterest)}</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: G2, fontWeight: "var(--fw-bold)" }}>{lakh(totalBankInterest)}</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: "var(--accent-danger)", fontWeight: "var(--fw-bold)" }}>{lakh(totalBankInterestTax)}</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: "var(--color-orange)", fontWeight: "var(--fw-bold)" }}>{lakh(totalInvested)}</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: BLUE, fontWeight: "var(--fw-bold)" }}>{lakh(finalInflAdj)}</td>
                  </tr>
                </tfoot>
              </table>
            ) : (
              /* ── SIP table ── */
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--fs-text)" }}>
                <thead>
                  <tr>{["Year", "Monthly SIP", ...(hasExtras ? ["Extra"] : []), "Opening Value", "Closing Value", "Inflation-Adj.", "Total Invested", ...(extraWdrTotal > 0 ? ["Cap. Gains Tax"] : [])].map(h => (
                    <th key={h} style={{ padding: "10px 14px", textAlign: "right", color: "var(--text-muted)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", letterSpacing: 0.5, textTransform: "uppercase", borderBottom: "1px solid var(--chip-bg)", whiteSpace: "nowrap" }}>{h}</th>
                  ))}</tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => {
                    const hasRowExtra = row.extraInvThisYear > 0 || row.extraWdrThisYear > 0;
                    const extraDisplay = row.extraInvThisYear > 0 && row.extraWdrThisYear > 0
                      ? <><span style={{ color: ACCENT }}>+{cur(row.extraInvThisYear)}</span> <span style={{ color: "var(--accent-danger)" }}>–{cur(row.extraWdrThisYear)}</span></>
                      : row.extraInvThisYear > 0
                        ? <span style={{ color: ACCENT, fontWeight: "var(--fw-bold)" }}>+{cur(row.extraInvThisYear)}</span>
                        : row.extraWdrThisYear > 0
                          ? <span style={{ color: "var(--accent-danger)", fontWeight: "var(--fw-bold)" }}>–{cur(row.extraWdrThisYear)}</span>
                          : "—";
                    return (
                      <tr key={row.year} style={{ background: hasRowExtra ? "rgba(var(--accent-primary-rgb),0.06)" : i % 2 === 0 ? "var(--row-stripe)" : "transparent" }}>
                        <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-secondary)", fontWeight: "var(--fw-bold)" }}>{row.year}</td>
                        <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-primary)" }}>{cur(row.monthlySIP)}</td>
                        {hasExtras && <td style={{ padding: "9px 14px", textAlign: "right" }}>{extraDisplay}</td>}
                        <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-muted)" }}>{lakh(row.startValue)}</td>
                        <td style={{ padding: "9px 14px", textAlign: "right", color: ACCENT, fontWeight: "var(--fw-bold)" }}>{lakh(row.endValue)}</td>
                        <td style={{ padding: "9px 14px", textAlign: "right", color: BLUE }}>{lakh(row.inflAdj)}</td>
                        <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--color-orange)" }}>{lakh(row.totalInvested)}</td>
                        {extraWdrTotal > 0 && (
                          <td style={{ padding: "9px 14px", textAlign: "right" }}>
                            {row.extraWdrThisYear > 0
                              ? cgIsDebt
                                ? <span style={{ color: "var(--color-orange)", fontSize: "var(--fs-subtext)" }}>Slab·{cur(row.cgLTCGGain + row.cgSTCGGain)} gain</span>
                                : row.cgTax > 0
                                  ? <span style={{ color: "var(--accent-danger)", fontWeight: "var(--fw-bold)" }}>{cur(row.cgTax)}</span>
                                  : <span style={{ color: ACCENT, fontSize: "var(--fs-subtext)" }}>₹0 (exempt)</span>
                              : <span style={{ color: "var(--text-muted)" }}>—</span>}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr style={{ borderTop: "2px solid var(--input-border)" }}>
                    <td colSpan={hasExtras ? 4 : 3} style={{ padding: "11px 14px", color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Final Summary</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: ACCENT, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{lakh(finalValue)}</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: BLUE, fontWeight: "var(--fw-bold)" }}>{lakh(finalInflAdj)}</td>
                    <td style={{ padding: "11px 14px", textAlign: "right", color: "var(--color-orange)", fontWeight: "var(--fw-bold)" }}>{lakh(totalInvested)}</td>
                    {extraWdrTotal > 0 && (
                      <td style={{ padding: "11px 14px", textAlign: "right", color: cgIsDebt ? "var(--color-orange)" : "var(--accent-danger)", fontWeight: "var(--fw-bold)" }}>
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
                <StatCard label="Total Interest Earned" value={lakh(totalBankInterest)} col={G2} bg="rgba(var(--accent-primary-rgb),0.08)" border="rgba(var(--accent-primary-rgb),0.25)" sub="Gross interest over full term" />
                <StatCard label={`Est. Tax (${s.taxSlab ?? 30}% slab)`} value={cur(totalBankInterestTax)} col="var(--accent-danger)" bg="rgba(var(--accent-danger-rgb),0.08)" border="rgba(var(--accent-danger-rgb),0.25)" sub="Interest taxed as income each year" />
                <StatCard label="Post-Tax Maturity" value={lakh(finalValue - totalBankInterestTax)} col={PURPLE} bg="rgba(var(--accent-primary-rgb),0.08)" border="rgba(var(--accent-primary-rgb),0.25)" sub="Approx. after income tax on interest" />
              </div>
              <div style={{ background: "rgba(var(--color-slate-muted-rgb),0.08)", border: "1px solid var(--chip-bg)", borderRadius: "var(--radius-md)", padding: "10px 14px", fontSize: "var(--fs-subtext)", color: "var(--text-muted)" }}>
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
              <div style={{ background: "rgba(var(--color-orange-rgb),0.08)", border: "1px solid rgba(var(--color-orange-rgb),0.25)", borderRadius: "var(--radius-md)", padding: "14px 16px" }}>
                <div style={{ color: "var(--color-orange)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", marginBottom: 6 }}>Debt Fund — Slab Rate Taxation</div>
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-text)" }}>
                  Total withdrawal gains: <b style={{ color: "var(--text-primary)" }}>{cur(totalLTCGGain + totalSTCGGain)}</b>
                </div>
                <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 8 }}>
                  Debt fund gains are taxed at your income tax slab rate — not a flat rate. Consult a tax advisor for your exact liability.
                </div>
              </div>
            ) : (
              <div>
                <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: 10, marginBottom: 14 }}>
                  <StatCard label="LTCG Gains"  value={cur(totalLTCGGain)} col={BLUE}    bg="rgba(var(--color-slate-muted-rgb),0.08)"  border="rgba(var(--color-slate-muted-rgb),0.25)"  sub="≥12 months · 12.5% above ₹1.25L/yr" />
                  <StatCard label="STCG Gains"  value={cur(totalSTCGGain)} col="var(--color-orange)" bg="rgba(var(--color-orange-rgb),0.08)"  border="rgba(var(--color-orange-rgb),0.25)" sub="<12 months · flat 20%" />
                  <StatCard label="Est. CG Tax" value={cur(totalCGTax)}    col="var(--accent-danger)" bg="rgba(var(--accent-danger-rgb),0.08)"   border="rgba(var(--accent-danger-rgb),0.25)"  sub="₹1.25L exemption applied/yr" />
                </div>
                <div style={{ background: "rgba(var(--color-slate-muted-rgb),0.08)", border: "1px solid var(--chip-bg)", borderRadius: "var(--radius-md)", padding: "10px 14px", fontSize: "var(--fs-subtext)", color: "var(--text-muted)" }}>
                  <b style={{ color: "var(--text-secondary)" }}>Note:</b> Estimated using weighted-average cost basis with a portfolio-age LTCG/STCG split. ₹1.25L LTCG exemption applied per calendar year. Actual tax depends on specific unit purchase dates and all other equity transactions in the year. Not tax advice.
                </div>
              </div>
            )}
          </Card>
        )}
      </div>

      <FloatingCalculator grad={GRAD} primary={ACCENT} shadow="rgba(var(--accent-primary-rgb),0.45)" />
      <FloatingAddToDashboard
        onPin={onAddToDashboard === undefined ? undefined : typeof onAddToDashboard !== "function" ? onAddToDashboard : () => onAddToDashboard({ ...state })}
        isEditing={isEditing}
        grad={GRAD}
        shadow="rgba(var(--accent-primary-rgb),0.45)"
      />
    </div>
  );
}

export default SIPCalculator;