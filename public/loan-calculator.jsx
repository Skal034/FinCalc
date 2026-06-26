// ─────────────────────────────────────────────────────────────────────────────
// LOAN & EMI CALCULATOR  •  with Extra Prepayments (Shorten / Reduce EMI)
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";
import { useCalcResult } from "./api";
import { useIsMobile } from "./use-mobile";
import { computeEMI } from "./calc-engine.js";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell, ReferenceLine,
} from "recharts";
import {
  cur, lakh, fmtINR,
  inputBase,
  BAR_RADIUS, AXIS_TICK,
  Card, SectionTitle, StatCard,
  Input, Slider, MonthYearPicker,
  SimpleTooltip, ChartTooltip, FieldHelp,
  CalcHeader,
  CalcStatusBar,
  FloatingCalculator,
  FloatingAddToDashboard,
  CollapsibleSection,
} from "./shared-ui";
import { HELP } from "./help-content";
import { X, Pencil, TextCursorInput, ChevronRight, ChevronLeft, ArrowRight } from "lucide-react";

const GRAD   = "var(--accent-primary)";
const ACCENT = "var(--accent-primary)";
const C_ORG  = "var(--accent-danger)";
const C_AMB  = "var(--color-orange)";
const C_GRN  = "var(--color-green)";
const C_BLUE = "var(--color-slate-muted)";
const C_PUR  = "var(--color-green)";
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const LOAN_PIE_COLORS = [C_BLUE, C_ORG];

const ICON = (
  <img src="/favicon.png" alt="FinCalc" style={{ width: 24, height: 24, display: "block" }} />
);

function monthLabel(startMonth, startYear, offset) {
  const d = new Date(startYear, startMonth + offset);
  return `${MONTHS[d.getMonth()]}-${d.getFullYear()}`;
}

function getAbsMonth(m, y) { return y * 12 + m; }  // canonical sort key

// ── Safe empty result returned when inputs are incomplete ─────────────────────
const EMPTY_RESULT = {
  emi: 0, baseEmi: 0, rows: [], totalPaid: 0, totalInterest: 0, totalPrepaid: 0,
  paidOffMonth: "—", yearly: [], baseInterest: 0, interestSaved: 0, monthsSaved: 0,
};

// ── Default EMI result shape ─────────────────────────────────────────────────
const DEFAULT_EMI_RESULT = {
  emi: 0, currentEmi: 0, rows: [], totalPaid: 0, totalInterest: 0, totalPrepaid: 0,
  paidOffMonth: "—", yearly: [], baseInterest: 0, interestSaved: 0, monthsSaved: 0,
};

// ── Core calculation (full month-by-month with prepayments) ────────────────
function calcEMI(s) {
  // Guard: return safe zeros when any required input is missing or zero
  // (e.g. user has cleared the loan amount field mid-edit)
  if (!s.loanAmount || s.loanAmount <= 0 || !s.years || s.years <= 0 || !s.annualRate || s.annualRate <= 0) {
    return EMPTY_RESULT;
  }

  const r   = s.annualRate / 100 / 12;
  const n   = s.years * 12;
  const [sm, sy] = s.startDate.split("-").map(Number);

  // Base EMI (constant, no prepayments) — shared helper to keep formula in one place
  const baseEmi = computeEMI(s.loanAmount, s.annualRate, n);

  const prepayments = s.extraPayments || [];

  // Helper: get prepayments that fall on a given (month 0-11, year)
  const getExtras = (curM, curY) => prepayments.filter(e => {
    if (e.type === "onetime")   return e.month === curM && e.year === curY;
    if (e.type === "recurring") return e.recMonth === curM && curY >= e.recStartYear && curY <= e.recEndYear;
    return false;
  });

  let balance = s.loanAmount;
  let emi = baseEmi;
  let currentEmi = baseEmi; // tracks latest EMI (may change on reduce_emi)
  const rows = [];

  for (let i = 0; i < n && balance > 0.005; i++) {
    const totalM = sm + i;
    const curM   = totalM % 12;
    const curY   = sy + Math.floor(totalM / 12);
    const startVal = balance;

    // ── Apply prepayments at the start of the month ──────────────────────
    const monthExtras = getExtras(curM, curY);
    let prepaidThisMonth = 0;
    for (const ep of monthExtras) {
      const amt = Math.min(ep.amount, balance);
      balance -= amt;
      prepaidThisMonth += amt;
      if (ep.mode === "reduce_emi") {
        const remEMIs = n - i - 1;
        if (remEMIs > 0 && balance > 0.005) {
          currentEmi = computeEMI(balance, s.annualRate, remEMIs);
        }
      }
      // "shorten" mode: keep currentEmi unchanged, loan ends earlier naturally
    }

    if (balance <= 0.005) {
      // Loan fully paid off by prepayment this month
      rows.push({ idx: i + 1, monthEmi: 0, startVal, principal: 0, interest: 0,
        remaining: 0, month: monthLabel(sm, sy, i), prepaid: prepaidThisMonth, isPrepay: true });
      break;
    }

    // ── Regular EMI ───────────────────────────────────────────────────────
    const interest  = balance * r;
    const principal = Math.min(currentEmi - interest, balance);
    balance = Math.max(0, balance - principal);

    rows.push({
      idx: i + 1,
      monthEmi: currentEmi,
      startVal,
      principal,
      interest,
      remaining: balance,
      month: monthLabel(sm, sy, i),
      prepaid: prepaidThisMonth,
      isPrepay: prepaidThisMonth > 0,
    });
  }

  const totalPaid     = rows.reduce((a, r) => a + r.monthEmi + r.prepaid, 0);
  const totalInterest = rows.reduce((a, r) => a + r.interest, 0);
  const totalPrepaid  = rows.reduce((a, r) => a + r.prepaid, 0);
  const paidOffMonth  = rows.length > 0 ? rows[rows.length - 1].month : "—";

  // Impact vs baseline (no prepayments)
  const baseInterest  = baseEmi * n - s.loanAmount;
  const interestSaved = Math.max(0, baseInterest - totalInterest);
  const monthsSaved   = Math.max(0, n - rows.length);

  // Annual summary for charts (actual completed years)
  const yearly = [];
  for (let y = 0; y < Math.ceil(rows.length / 12); y++) {
    const slice = rows.slice(y * 12, (y + 1) * 12);
    if (!slice.length) break;
    yearly.push({
      year: y + 1,
      principal: Math.round(slice.reduce((a, r) => a + r.principal, 0)),
      interest:  Math.round(slice.reduce((a, r) => a + r.interest, 0)),
      balance:   Math.round(slice[slice.length - 1].remaining),
      prepaid:   Math.round(slice.reduce((a, r) => a + r.prepaid, 0)),
    });
  }

  return { emi: baseEmi, currentEmi, rows, totalPaid, totalInterest, totalPrepaid,
    paidOffMonth, yearly, baseInterest, interestSaved, monthsSaved };
}

// ── Shared mini-styles ────────────────────────────────────────────────────────
const selStyle = {
  width: "100%", background: "var(--input-bg)", border: "1.5px solid var(--input-border)",
  borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
  padding: "8px 10px", outline: "none", cursor: "pointer",
};

// ── Extra Payments UI ─────────────────────────────────────────────────────────
function ExtraPaymentsPanel({ extras, setExtras, loanStartDate, loanYears, accent }) {
  const [sm, sy] = loanStartDate.split("-").map(Number);
  const endYear   = sy + loanYears;
  const today = new Date();
  const todayY = today.getFullYear();
  const todayM0 = today.getMonth(); // 0-based, matches mOpts
  const defY = Math.max(sy, todayY);
  const defM = defY === todayY ? todayM0 : sm;

  const BLANK_ONE = { type: "onetime",   amount: 0, mode: "shorten", month: defM, year: defY };
  const BLANK_REC = { type: "recurring", amount: 0, mode: "shorten", recMonth: sm, recStartYear: sy, recEndYear: sy + 4 };
  const [tab, setTab]   = useState("onetime");
  const [form, setForm] = useState(BLANK_ONE);
  const [rawAmt, setRawAmt] = useState("");
  const sf = k => v => setForm(p => ({ ...p, [k]: v }));

  const addEntry = () => {
    if (!form.amount) return;
    setExtras(p => [...p, { id: Date.now(), ...form }]);
    setForm(tab === "onetime" ? BLANK_ONE : BLANK_REC);
    setRawAmt("");
  };
  const remove = id => setExtras(p => p.filter(e => e.id !== id));

  const yOpts  = Array.from({ length: loanYears + 1 }, (_, i) => [String(sy + i), String(sy + i)]);
  const mOpts  = MONTHS.map((mn, i) => [String(i), mn]);
  const oneOffYOpts = yOpts.filter(([v]) => +v >= todayY);
  const oneOffMOpts = form.year === todayY ? mOpts.filter(([v]) => +v >= todayM0) : mOpts;

  const tabStyle = active => ({
    padding: "5px 14px", borderRadius: "var(--radius-md)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", cursor: "pointer",
    background: active ? accent : "var(--chip-bg)", color: active ? "var(--button-text)" : "var(--text-secondary)", border: "none",
  });
  const modeStyle = active => ({
    padding: "4px 11px", borderRadius: "var(--radius-sm)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", cursor: "pointer",
    background: active ? accent : "var(--chip-bg)", color: active ? "var(--button-text)" : "var(--text-secondary)", border: "none",
  });

  return (
    <div>
      {/* Tab */}
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        {[["onetime", "One-off"], ["recurring", "Recurring"]].map(([v, l]) => (
          <button key={v} style={tabStyle(tab === v)} onClick={() => { setTab(v); setForm(v === "onetime" ? BLANK_ONE : BLANK_REC); }}>{l}</button>
        ))}
      </div>

      {/* Form row 1: date selectors */}
      <div style={{ display: "grid", gap: 8, gridTemplateColumns: tab === "onetime" ? "1fr 1fr" : "1fr 1fr 1fr", marginBottom: 8 }}>
        {tab === "onetime" ? (
          <>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", marginBottom: 4 }}>Month</div>
              <select value={form.month} onChange={e => sf("month")(+e.target.value)} style={selStyle}>
                {oneOffMOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
              </select>
            </div>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", marginBottom: 4 }}>Year</div>
              <select value={form.year} onChange={e => { const y = +e.target.value; sf("year")(y); if (y === todayY && form.month < todayM0) sf("month")(todayM0); }} style={selStyle}>
                {oneOffYOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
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
              <select value={form.recStartYear} onChange={e => sf("recStartYear")(+e.target.value)} style={selStyle}>
                {yOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
              </select>
            </div>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", marginBottom: 4 }}>To Yr</div>
              <select value={form.recEndYear} onChange={e => sf("recEndYear")(+e.target.value)} style={selStyle}>
                {yOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
              </select>
            </div>
          </>
        )}
      </div>
      {/* Form row 2: amount + add */}
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        <div style={{ flex: 1 }}>
          <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", letterSpacing: 0.5, textTransform: "uppercase", marginBottom: 5 }}>Amount</div>
          <div style={{ position: "relative" }}>
            <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", zIndex: 1 }}>₹</span>
            <input type="text" inputMode="decimal" placeholder="0" value={rawAmt}
              onChange={e => {
                const stripped = e.target.value.replace(/,/g, "");
                if (stripped === "" || /^\d*\.?\d*$/.test(stripped)) {
                  setRawAmt(stripped ? fmtINR(stripped) : "");
                  sf("amount")(parseFloat(stripped) || 0);
                }
              }}
              onFocus={e => e.target.style.borderColor = accent}
              onBlur={e => {
                e.target.style.borderColor = "var(--input-border)";
                const num = form.amount;
                setRawAmt(num ? fmtINR(String(num)) : "");
              }}
              style={{ ...inputBase, padding: "11px 13px 11px 28px" }} />
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end" }}>
          <button onClick={addEntry} style={{ padding: "11px 16px", borderRadius: "var(--radius-md)", border: "none", background: accent, color: "var(--button-text)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: "pointer" }}>+ Add</button>
        </div>
      </div>

      {/* Mode selector for new entry */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>Effect:</span>
        {[["shorten", "Shorten Loan"], ["reduce_emi", "Reduce EMI"]].map(([v, l]) => (
          <button key={v} style={modeStyle(form.mode === v)} onClick={() => sf("mode")(v)}>{l}</button>
        ))}
      </div>

      {/* Entry list */}
      {extras.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {extras.map(e => (
            <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
              background: "var(--chip-bg)", borderRadius: "var(--radius-md)", padding: "8px 12px" }}>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ background: e.type === "onetime" ? "rgba(var(--color-slate-muted-rgb),0.15)" : "rgba(var(--accent-primary-rgb),0.15)",
                  color: e.type === "onetime" ? C_BLUE : C_PUR, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "2px 7px", borderRadius: "var(--radius-md)" }}>
                  {e.type === "onetime" ? "ONE-OFF" : "RECURRING"}
                </span>
                <span style={{ background: e.mode === "shorten" ? "rgba(var(--accent-danger-rgb),0.12)" : "rgba(var(--color-orange-rgb),0.12)",
                  color: e.mode === "shorten" ? accent : C_AMB, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "2px 7px", borderRadius: "var(--radius-md)" }}>
                  {e.mode === "shorten" ? "SHORTEN" : "REDUCE EMI"}
                </span>
                <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>
                  {e.type === "onetime"
                    ? `${MONTHS[e.month]} ${e.year}`
                    : `Every ${MONTHS[e.recMonth]}, ${e.recStartYear}–${e.recEndYear}`}
                </span>
              </div>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <span style={{ color: C_GRN, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{cur(e.amount)}</span>
                <button onClick={() => remove(e.id)} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "var(--fs-subheading)", lineHeight: 1, padding: "0 2px" }}><X size={20} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
function LoanCalculator({ state, setState, onAddToDashboard, isEditing = false, onBack, font, lightMode, setLightMode }) {
  const s   = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const setExtras = fn => setState(p => ({ ...p, extraPayments: fn(p.extraPayments || []) }));
  const isMobile = useIsMobile();
  const extras = s.extraPayments || [];

  const { result: loanResult, loading, error } = useCalcResult("/api/calc/loan", s, DEFAULT_EMI_RESULT);
  const { emi, currentEmi, rows, totalPaid, totalInterest, totalPrepaid,
    paidOffMonth, yearly, baseInterest, interestSaved, monthsSaved } = loanResult;

  const [activePage, setActivePage] = useState(1);
  const PAGE = 12, totalPages = Math.ceil(rows.length / PAGE);
  const pageRows = rows.slice((activePage - 1) * PAGE, activePage * PAGE);
  const interestPct = totalPaid > 0 ? (totalInterest / totalPaid * 100).toFixed(1) : 0;
  const hasExtras   = extras.length > 0;
  const hasImpact   = hasExtras && (monthsSaved > 0 || interestSaved > 0);

  // Include prepaid in pie
  const pieData = [
    { name: "Principal",   value: Math.round(s.loanAmount) },
    { name: "Interest",    value: Math.round(totalInterest) },
    ...(totalPrepaid > 0 ? [{ name: "Prepayments", value: Math.round(totalPrepaid) }] : []),
  ];
  const pieColors = [C_BLUE, C_ORG, C_GRN];

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--app-bg)", color: "var(--text-primary)" }}>

      <CalcHeader
        onBack={onBack} icon={ICON}
        title="Loan & EMI Calculator"
        subtitle=""
        grad={GRAD}
        helpContent={HELP.loan} accent={ACCENT}
        lightMode={lightMode} setLightMode={setLightMode}
        stats={[
          ["Monthly EMI",    cur(emi),            ACCENT],
          ["Total Paid",     lakh(totalPaid),      C_AMB],
          ["Total Interest", lakh(totalInterest),  C_ORG],
          ...(monthsSaved > 0 ? [["Months Saved", String(monthsSaved), C_GRN]] : []),
        ]}
      />

      <CalcStatusBar loading={loading} error={error} />

      <div style={{ maxWidth: 1060, margin: "0 auto", padding: isMobile ? "16px 16px 40px" : "22px 24px 48px", flex: 1, display: "flex", flexDirection: "column", width: "100%" }}>

        {/* Impact banner */}
        {hasImpact && (
          <div style={{ background: "rgba(var(--accent-primary-rgb),0.08)", border: "1px solid rgba(var(--accent-primary-rgb),0.3)",
            borderRadius: "var(--radius-md)", padding: "12px 20px", marginBottom: 20, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <div style={{ fontSize: "var(--fs-display)" }}></div>
            <div>
              <div style={{ color: C_GRN, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>Prepayments are making a difference!</div>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 2 }}>
                {monthsSaved > 0 && <span>Loan shortened by <b style={{ color: C_GRN }}>{monthsSaved} months</b> · </span>}
                Interest saved: <b style={{ color: C_GRN }}>{lakh(interestSaved)}</b>
                {totalPrepaid > 0 && <span> · Total prepaid: <b style={{ color: "var(--text-primary)" }}>{lakh(totalPrepaid)}</b></span>}
              </div>
            </div>
            <div style={{ marginLeft: "auto", background: "rgba(var(--accent-primary-rgb),0.12)", border: "1px solid rgba(var(--accent-primary-rgb),0.3)", borderRadius: "var(--radius-md)", padding: "8px 16px", textAlign: "center" }}>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase" }}>New payoff</div>
              <div style={{ color: C_GRN, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)" }}>{paidOffMonth}</div>
            </div>
          </div>
        )}

        {/* Inputs + Stats */}
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 260px", gap: 20, marginBottom: 20 }}>
          <Card>
            <SectionTitle accent={ACCENT}>Loan Details</SectionTitle>
            <Input label="Loan Amount"            value={s.loanAmount} onChange={set("loanAmount")} accent={ACCENT} tip="Total principal borrowed from the bank or lender." />
            <Slider label="Duration"              value={s.years}      onChange={set("years")}      min={1}   max={30}  step={1}   suffix=" yrs" accent={ACCENT} tip="Total repayment period. Longer tenure = lower EMI, but significantly more total interest paid." />
            <Slider label="Annual Interest Rate"  value={s.annualRate} onChange={set("annualRate")} min={1}   max={30}  step={0.1} suffix="%" accent={ACCENT} tip="Rate of interest on outstanding principal. Check your loan sanction letter for the exact figure." />
            <MonthYearPicker label="Starting Month" value={s.startDate} onChange={set("startDate")} accent={ACCENT} />

            <div style={{ background: "rgba(var(--accent-primary-rgb),0.08)", border: "1px solid rgba(var(--accent-primary-rgb),0.2)", borderRadius: "var(--radius-md)", padding: "14px", marginTop: 4 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 3 }}>Base EMI</div>
                  <div style={{ color: ACCENT, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-heading)" }}>{cur(emi)}</div>
                  {currentEmi !== emi && (
                    <div style={{ color: C_AMB, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginTop: 2, display: "inline-flex", alignItems: "center", gap: 4 }}><ArrowRight size={12} /> {cur(currentEmi)}</div>
                  )}
                </div>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 3 }}>Paid Off By</div>
                  <div style={{ color: C_GRN, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)" }}>{paidOffMonth}</div>
                </div>
              </div>
            </div>

            {/* ── Extra Payments ── */}
            <CollapsibleSection title="Extra Payments" count={extras.length} accent={ACCENT}>
              <ExtraPaymentsPanel
                extras={extras}
                setExtras={setExtras}
                loanStartDate={s.startDate}
                loanYears={s.years}
                accent={ACCENT}
              />
            </CollapsibleSection>
          </Card>

          <div style={{ display: "grid", gridTemplateColumns: "1fr", gridAutoRows: "1fr", gap: 10, alignSelf: "stretch" }}>
            <StatCard label="Monthly EMI"        value={cur(emi)}            col={ACCENT}  bg="rgba(var(--accent-primary-rgb),0.08)"  border="rgba(var(--accent-primary-rgb),0.25)" />
            <StatCard label="Total Amount Paid"  value={lakh(totalPaid)}     col={C_AMB}   bg="rgba(var(--color-orange-rgb),0.08)" border="rgba(var(--color-orange-rgb),0.25)" />
            <StatCard label="Total Interest"     value={lakh(totalInterest)} col={C_ORG}   bg="rgba(var(--accent-danger-rgb),0.08)" border="rgba(var(--accent-danger-rgb),0.25)" sub={`${interestPct}% of total payment`} />
            <StatCard label="Principal Amount"   value={lakh(s.loanAmount)}  col={C_BLUE}  bg="rgba(var(--color-slate-muted-rgb),0.08)" border="rgba(var(--color-slate-muted-rgb),0.25)" />
            <StatCard label="Loan Duration"      value={`${rows.length} EMIs`} col={C_PUR} bg="rgba(var(--accent-primary-rgb),0.08)" border="rgba(var(--accent-primary-rgb),0.25)" sub={monthsSaved > 0 ? `${monthsSaved} months saved` : `Original: ${s.years} yrs`} />
            <StatCard label="Paid Off By"        value={paidOffMonth}         col={C_GRN}  bg="rgba(var(--accent-primary-rgb),0.08)" border="rgba(var(--accent-primary-rgb),0.25)" />
            {totalPrepaid > 0 && (
              <StatCard label="Total Prepaid"    value={lakh(totalPrepaid)}   col={C_GRN}  bg="rgba(var(--accent-primary-rgb),0.08)" border="rgba(var(--accent-primary-rgb),0.25)" sub={`Saved ${lakh(interestSaved)} interest`} />
            )}
          </div>
        </div>

        {/* Charts row */}
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 20, marginBottom: 20 }}>
          <Card>
            <SectionTitle accent={ACCENT}>Outstanding Balance Over Time</SectionTitle>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={yearly} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="lBal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={ACCENT} stopOpacity={0.4} />
                    <stop offset="95%" stopColor={ACCENT} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
                <XAxis dataKey="year" tick={AXIS_TICK} label={{ value: "Year", fill: "var(--text-muted)", fontSize: "var(--fs-subtext)", position: "insideBottom", offset: -2 }} />
                <YAxis tickFormatter={v => lakh(v)} tick={AXIS_TICK} width={80} />
                <Tooltip content={<ChartTooltip labelPrefix="Year" />} />
                <Area type="monotone" dataKey="balance" name="Outstanding Balance" stroke={ACCENT} strokeWidth={2.5} fill="url(#lBal)" />
              </AreaChart>
            </ResponsiveContainer>
          </Card>
          <Card>
            <SectionTitle accent={ACCENT}>Principal vs Interest Split</SectionTitle>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie data={pieData} cx="50%" cy="45%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value" stroke="none">
                  {pieData.map((_, i) => <Cell key={i} fill={pieColors[i]} />)}
                </Pie>
                <Tooltip content={<SimpleTooltip />} />
                <Legend wrapperStyle={{ paddingTop: 10 }} formatter={v => <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>{v}</span>} />
              </PieChart>
            </ResponsiveContainer>
          </Card>
        </div>

        {/* Bar chart — yearly with prepayments stacked */}
        <Card style={{ marginBottom: 20 }}>
          <SectionTitle accent={ACCENT}>Yearly Principal vs Interest{hasExtras ? " vs Prepayments" : ""} Paid</SectionTitle>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={yearly} margin={{ top: 5, right: 20, left: 10, bottom: 0 }} barCategoryGap="25%">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="year" tick={AXIS_TICK} />
              <YAxis tickFormatter={v => lakh(v)} tick={AXIS_TICK} width={80} />
              <Tooltip content={<ChartTooltip labelPrefix="Year" />} />
              <Legend formatter={v => <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>{v}</span>} />
              <Bar dataKey="principal" name="Principal"  fill={C_BLUE}  radius={[0, 0, 0, 0]} opacity={0.9} stackId="a" />
              <Bar dataKey="interest"  name="Interest"   fill={C_ORG}   radius={[0, 0, 0, 0]} opacity={0.9} stackId="a" />
              {hasExtras && <Bar dataKey="prepaid" name="Prepayment" fill={C_GRN} radius={BAR_RADIUS} opacity={0.9} stackId="a" />}
            </BarChart>
          </ResponsiveContainer>
        </Card>

        {/* EMI Schedule Table */}
        <Card>
          <div className="flex-row-lock" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
            <SectionTitle accent={ACCENT}>Full Amortisation Schedule</SectionTitle>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button onClick={() => setActivePage(p => Math.max(1, p - 1))} disabled={activePage === 1}
                style={{ background: "var(--input-bg)", border: "1px solid var(--input-border)", borderRadius: "var(--radius-md)", color: activePage === 1 ? "var(--text-disabled)" : "var(--text-secondary)", padding: "6px 14px", cursor: activePage === 1 ? "not-allowed" : "pointer", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}><ChevronLeft size={18} /></button>
              <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>Year {activePage} of {totalPages}</span>
              <button onClick={() => setActivePage(p => Math.min(totalPages, p + 1))} disabled={activePage === totalPages}
                style={{ background: "var(--input-bg)", border: "1px solid var(--input-border)", borderRadius: "var(--radius-md)", color: activePage === totalPages ? "var(--text-disabled)" : "var(--text-secondary)", padding: "6px 14px", cursor: activePage === totalPages ? "not-allowed" : "pointer", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}><ChevronRight size={18} /></button>
            </div>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--fs-text)" }}>
              <thead>
                <tr>{["EMI #", "Month", "Monthly EMI", ...(hasExtras ? ["Prepayment"] : []), "Opening Balance", "Principal", "Interest", "Remaining"].map(h => (
                  <th key={h} style={{ padding: "10px 12px", textAlign: "right", color: "var(--text-muted)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", letterSpacing: 0.4, textTransform: "uppercase", borderBottom: "1px solid var(--chip-bg)", whiteSpace: "nowrap" }}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {pageRows.map((row, i) => (
                  <tr key={row.idx} style={{ background: row.isPrepay ? "rgba(var(--accent-primary-rgb),0.07)" : i % 2 === 0 ? "var(--row-stripe)" : "transparent" }}>
                    <td style={{ padding: "8px 12px", textAlign: "right", color: "var(--text-muted)", fontWeight: "var(--fw-bold)" }}>{row.idx}</td>
                    <td style={{ padding: "8px 12px", textAlign: "right", color: row.isPrepay ? C_GRN : "var(--text-secondary)", fontWeight: row.isPrepay ? "var(--fw-bold)" : "var(--fw-normal)" }}>{row.month}{row.isPrepay ? "" : ""}</td>
                    <td style={{ padding: "8px 12px", textAlign: "right", color: "var(--text-primary)" }}>{row.monthEmi > 0 ? cur(row.monthEmi) : "—"}</td>
                    {hasExtras && <td style={{ padding: "8px 12px", textAlign: "right", color: C_GRN, fontWeight: row.prepaid > 0 ? "var(--fw-bold)" : "var(--fw-normal)" }}>{row.prepaid > 0 ? cur(row.prepaid) : "—"}</td>}
                    <td style={{ padding: "8px 12px", textAlign: "right", color: "var(--text-muted)" }}>{lakh(row.startVal)}</td>
                    <td style={{ padding: "8px 12px", textAlign: "right", color: C_BLUE, fontWeight: "var(--fw-bold)" }}>{cur(row.principal)}</td>
                    <td style={{ padding: "8px 12px", textAlign: "right", color: C_ORG }}>{cur(row.interest)}</td>
                    <td style={{ padding: "8px 12px", textAlign: "right", color: ACCENT, fontWeight: "var(--fw-bold)" }}>{lakh(row.remaining)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop: "2px solid var(--input-border)" }}>
                  <td colSpan={hasExtras ? 4 : 3} style={{ padding: "10px 12px", color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>
                    Page {activePage} · EMIs {(activePage - 1) * PAGE + 1}–{Math.min(activePage * PAGE, rows.length)} of {rows.length}
                  </td>
                  {hasExtras && <td style={{ padding: "10px 12px", textAlign: "right", color: C_GRN, fontWeight: "var(--fw-bold)" }}>{pageRows.some(r => r.prepaid > 0) ? lakh(pageRows.reduce((a, r) => a + r.prepaid, 0)) : "—"}</td>}
                  <td />
                  <td style={{ padding: "10px 12px", textAlign: "right", color: C_BLUE, fontWeight: "var(--fw-bold)" }}>{lakh(pageRows.reduce((a, r) => a + r.principal, 0))}</td>
                  <td style={{ padding: "10px 12px", textAlign: "right", color: C_ORG, fontWeight: "var(--fw-bold)" }}>{lakh(pageRows.reduce((a, r) => a + r.interest, 0))}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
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

export default LoanCalculator;