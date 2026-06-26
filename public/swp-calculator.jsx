// ─────────────────────────────────────────────────────────────────────────────
// SWP — SYSTEMATIC WITHDRAWAL PLAN CALCULATOR  •  with Extra One-off & Recurring Withdrawals
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";
import { useCalcResult } from "./api";
import { useIsMobile } from "./use-mobile";
import { stepUpAmount } from "./calc-engine.js";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer, ReferenceLine,
} from "recharts";
import {
  cur, lakh, fmtINR,
  inputBase,
  AXIS_TICK,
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
import { X, Pencil, TextCursorInput, AlertTriangle, CheckCircle } from "lucide-react";

const GRAD   = "var(--accent-primary)";
const ACCENT = "var(--accent-primary)";
const C_GRN  = "var(--color-green)";
const C_BLUE = "var(--color-slate-muted)";
const C_PUR  = "var(--color-green)";
const C_RED  = "var(--accent-danger)";
const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

const ICON = (
  <img src="/favicon.png" alt="FinCalc" style={{ width: 24, height: 24, display: "block" }} />
);

// ── Default SWP result shape ─────────────────────────────────────────────────
const DEFAULT_SWP_RESULT = {
  rows: [], inflWithdrawal: 0, finalValue: 0, finalInflAdj: 0,
  totalWithdrawn: 0, depletionYear: null, extraWdrTotal: 0, extraInvTotal: 0,
};


// ── Extra Withdrawals UI ─────────────────────────────────────────────────────
const selStyle = {
  width: "100%", background: "var(--input-bg)", border: "1.5px solid var(--input-border)",
  borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
  padding: "8px 10px", outline: "none", cursor: "pointer",
};

function ExtraTransactionsPanel({ investments, setInvestments, withdrawals, setWithdrawals, years, accent, startDate }) {
  const [startM, startY] = (startDate || "0-2026").split("-").map(Number);
  const BLANK_ONE = { type: "onetime",   amount: 0, year: 1, month: 1 };
  const BLANK_REC = { type: "recurring", amount: 0, recMonth: 1, fromYear: 1, toYear: years };
  const [kind, setKind] = useState("withdrawal"); // default to withdrawal for SWP
  const [tab,  setTab]  = useState("onetime");
  const [form, setForm] = useState(BLANK_ONE);
  const [rawAmt, setRawAmt] = useState("");
  const sf = k => v => setForm(p => ({ ...p, [k]: v }));

  const isWdr   = kind === "withdrawal";
  const kindCol = isWdr ? C_RED : C_GRN;

  const addEntry = () => {
    if (!form.amount) return;
    const entry = { id: Date.now(), ...form };
    if (isWdr) setWithdrawals(p => [...p, entry]);
    else       setInvestments(p => [...p, entry]);
    setForm(tab === "onetime" ? BLANK_ONE : BLANK_REC);
    setRawAmt("");
  };
  const removeWdr = id => setWithdrawals(p => p.filter(e => e.id !== id));
  const removeInv = id => setInvestments(p => p.filter(e => e.id !== id));

  const yOpts = Array.from({ length: years }, (_, i) => [String(i + 1), String(startY + i)]);
  const mOpts = MONTH_NAMES.map((mn, i) => [String(i + 1), mn]);
  const tabStyle = active => ({
    padding: "5px 14px", borderRadius: "var(--radius-md)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", cursor: "pointer",
    background: active ? accent : "var(--chip-bg)", color: active ? "var(--button-text)" : "var(--text-secondary)", border: "none",
  });

  const allEntries = [
    ...withdrawals.map(e => ({ ...e, kind: "withdrawal" })),
    ...investments.map(e => ({ ...e, kind: "investment" })),
  ];

  return (
    <div>
      {/* Kind toggle */}
      <div style={{ display: "flex", gap: 6, marginBottom: 10, background: "var(--chip-bg)", borderRadius: "var(--radius-md)", padding: 4 }}>
        {[["withdrawal", "Withdrawal"], ["investment", "Investment"]].map(([v, l]) => (
          <button key={v} onClick={() => setKind(v)} style={{
            flex: 1, padding: "6px 0", borderRadius: "var(--radius-md)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", cursor: "pointer", border: "none",
            background: kind === v ? (v === "withdrawal" ? C_RED : C_GRN) : "transparent",
            color: kind === v ? "var(--button-text)" : "var(--text-secondary)",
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

      {/* Row 1: date selectors */}
      <div style={{ display: "grid", gap: 8, gridTemplateColumns: tab === "onetime" ? "1fr 1fr" : "1fr 1fr 1fr", marginBottom: 8 }}>
        {tab === "onetime" ? (
          <>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", marginBottom: 4 }}>Year</div>
              <select value={form.year} onChange={e => sf("year")(+e.target.value)} style={selStyle}>
                {yOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
              </select>
            </div>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", marginBottom: 4 }}>Month</div>
              <select value={form.month} onChange={e => sf("month")(+e.target.value)} style={selStyle}>
                {mOpts.map(([v, l]) => <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>{l}</option>)}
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
      {/* Row 2: amount + add */}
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
          <button onClick={addEntry} style={{ padding: "11px 16px", borderRadius: "var(--radius-md)", border: "none", background: kindCol, color: "var(--button-text)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: "pointer" }}>+ Add</button>
        </div>
      </div>

      {allEntries.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
          {allEntries.map(e => {
            const isW = e.kind === "withdrawal";
            const col = isW ? C_RED : C_GRN;
            return (
              <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
                background: "var(--chip-bg)", borderRadius: "var(--radius-md)", padding: "8px 12px",
                borderLeft: `3px solid ${col}` }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ background: e.type === "onetime" ? "rgba(var(--color-slate-muted-rgb),0.15)" : "rgba(var(--accent-primary-rgb),0.15)",
                    color: e.type === "onetime" ? C_BLUE : C_PUR, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "2px 7px", borderRadius: "var(--radius-md)" }}>
                    {e.type === "onetime" ? "ONE-OFF" : "RECURRING"}
                  </span>
                  <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>
                    {e.type === "onetime"
                      ? `${MONTH_NAMES[e.month - 1]} ${startY + e.year - 1}`
                      : `Every ${MONTH_NAMES[e.recMonth - 1]}, ${startY + e.fromYear - 1}–${startY + e.toYear - 1}`}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <span style={{ color: col, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{isW ? "–" : "+"}{cur(e.amount)}</span>
                  <button onClick={() => isW ? removeWdr(e.id) : removeInv(e.id)}
                    style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "var(--fs-subheading)", lineHeight: 1, padding: "0 2px" }}><X size={20} /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Main component ──────────────────────────────────────────────────────────
function SWPCalculator({ state, setState, onAddToDashboard, isEditing = false, onBack, font, lightMode, setLightMode }) {
  const s   = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const setWithdrawals = fn => setState(p => ({ ...p, extraWithdrawals: fn(p.extraWithdrawals || []) }));
  const setInvestments = fn => setState(p => ({ ...p, extraInvestments: fn(p.extraInvestments || []) }));
  const isMobile = useIsMobile();
  const withdrawals = s.extraWithdrawals || [];
  const investments = s.extraInvestments || [];

  const { result, loading, error }   = useCalcResult("/api/calc/swp", s, DEFAULT_SWP_RESULT);
  const { result: baseline } = useCalcResult("/api/calc/swp", { ...s, extraWithdrawals: [] }, DEFAULT_SWP_RESULT);
  const { rows, finalValue, finalInflAdj, totalWithdrawn, depletionYear, inflWithdrawal, extraWdrTotal, extraInvTotal } = result;

  const corpusDelta   = finalValue - baseline.finalValue;
  const hasExtras     = withdrawals.length > 0 || investments.length > 0;
  const extrasCount   = withdrawals.length + investments.length;
  const corpusHealthy = finalValue > 0;
  const depletionMsg  = depletionYear ? `Corpus depletes in Year ${depletionYear}` : `Corpus survives all ${s.years} years`;
  const zeroYear = rows.find(r => r.endValue <= 0)?.year;

  const chartData = rows.map(r => ({
    year: r.year,
    "Corpus Value":    Math.round(r.endValue),
    "Inflation Adj.":  Math.round(r.inflAdj),
    "Total Withdrawn": Math.round(r.totalWithdrawn),
  }));

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--app-bg)", color: "var(--text-primary)" }}>

      <CalcHeader
        onBack={onBack} icon={ICON}
        title="Investment Calculator"
        subtitle="SWP"
        grad={GRAD}
        helpContent={HELP.swp} accent={ACCENT}
        lightMode={lightMode} setLightMode={setLightMode}
        stats={[
          ["Starting Corpus",    lakh(s.lumpsum),           ACCENT],
          ["Total Withdrawn",    lakh(totalWithdrawn),       C_GRN],
          ["Final Balance",      lakh(finalValue),           corpusHealthy ? C_BLUE : C_RED],
          ["Monthly Withdrawal", lakh(s.monthlyWithdrawal),  "var(--color-orange-alt)"],
        ]}
      />

      <CalcStatusBar loading={loading} error={error} />

      <div style={{ maxWidth: 1060, margin: "0 auto", padding: isMobile ? "16px 16px 40px" : "22px 24px 48px", flex: 1, display: "flex", flexDirection: "column", width: "100%" }}>

        {/* Depletion banner */}
        <div style={{ background: corpusHealthy ? "rgba(var(--accent-primary-rgb),0.08)" : "rgba(var(--accent-danger-rgb),0.08)",
          border: `1px solid ${corpusHealthy ? "rgba(var(--accent-primary-rgb),0.3)" : "rgba(var(--accent-danger-rgb),0.3)"}`,
          borderRadius: "var(--radius-md)", padding: "12px 20px", marginBottom: 20, display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ fontSize: "var(--fs-display)" }}>{corpusHealthy ? <CheckCircle size={22} color={C_GRN} /> : <AlertTriangle size={22} color={C_RED} />}</div>
          <div>
            <div style={{ color: corpusHealthy ? C_GRN : C_RED, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{depletionMsg}</div>
            <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 2 }}>
              {corpusHealthy
                ? `Final corpus: ${lakh(finalValue)} (infl.-adj.: ${lakh(finalInflAdj)})`
                : "Adjust withdrawal amount, return rate, or reduce duration."}
            </div>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 260px", gap: 20, marginBottom: 20 }}>
          <Card>
            <SectionTitle accent={ACCENT}>SWP Inputs</SectionTitle>
            <Input label="Starting Corpus (Lumpsum)" value={s.lumpsum}            onChange={set("lumpsum")}           accent={ACCENT} tip="Total amount ready to be drawn down. This is the starting balance of your investment portfolio." />
            <Input label="Monthly Withdrawal"         value={s.monthlyWithdrawal}  onChange={set("monthlyWithdrawal")} accent={ACCENT} tip="Keep this below the monthly return on your corpus to avoid depleting the fund over time." />
            <MonthYearPicker label="SWP Start Date" value={s.startDate || "0-2026"} onChange={set("startDate")} accent={ACCENT} yearCount={60} />
            <div style={{ background: "rgba(var(--color-orange-rgb),0.08)", border: "1px solid rgba(var(--color-orange-rgb),0.2)", borderRadius: "var(--radius-md)", padding: "11px 14px", marginTop: 4, marginBottom: 8 }}>
              <div style={{ color: ACCENT, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 6 }}>Equivalent withdrawal in today's money</div>
              <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)" }}>{cur(inflWithdrawal)}</div>
            </div>
            <Slider label="Step-up % per Year"         value={s.stepUp}        onChange={set("stepUp")}        min={0}  max={20} step={0.5} suffix="%" accent={ACCENT} tip="Annual increase in withdrawal to match inflation and maintain your purchasing power over time." />
            <Slider label="Expected Rate of Return"    value={s.returnRate}    onChange={set("returnRate")}    min={1}  max={20} step={0.5} suffix="%" accent={ACCENT} tip="Expected annual CAGR from your portfolio. Conservative: 8–10%. Equity-heavy: 12–14%. Keep above step-up to preserve corpus." />
            <Slider label="Rate of Inflation"          value={s.inflationRate} onChange={set("inflationRate")} min={1}  max={15} step={0.5} suffix="%" accent={ACCENT} />
            <Slider label="Withdrawal Duration"        value={s.years}         onChange={set("years")}         min={1}  max={40} step={1}   suffix=" yrs" accent={ACCENT} />
            <div style={{ background: "rgba(var(--color-orange-rgb),0.08)", border: "1px solid rgba(var(--color-orange-rgb),0.2)", borderRadius: "var(--radius-md)", padding: "11px 14px", marginTop: 4 }}>
              <div style={{ color: ACCENT, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 6 }}>Year-1 Monthly Withdrawal</div>
              <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)" }}>{cur(s.monthlyWithdrawal)}</div>
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 2 }}>
                Year-{s.years}: {lakh(stepUpAmount(s.monthlyWithdrawal, s.stepUp, s.years))} / mo
              </div>
            </div>

            {/* ── Extra Transactions ── */}
            <CollapsibleSection title="Extra Transactions" count={extrasCount} accent={ACCENT}>
              <ExtraTransactionsPanel
                investments={investments} setInvestments={setInvestments}
                withdrawals={withdrawals}  setWithdrawals={setWithdrawals}
                years={s.years} accent={ACCENT} startDate={s.startDate || "0-2026"}
              />
            </CollapsibleSection>

            {/* Impact banner */}
            {hasExtras && (
              <div style={{ marginTop: 12, background: corpusDelta >= 0 ? "rgba(var(--accent-primary-rgb),0.08)" : "rgba(var(--accent-danger-rgb),0.08)",
                border: `1px solid ${corpusDelta >= 0 ? "rgba(var(--accent-primary-rgb),0.3)" : "rgba(var(--accent-danger-rgb),0.3)"}`,
                borderRadius: "var(--radius-md)", padding: "11px 14px" }}>
                <div style={{ color: corpusDelta >= 0 ? C_GRN : C_RED, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", marginBottom: 4 }}>
                  {corpusDelta >= 0 ? "+" : "−"} Extra transactions impact
                </div>
                {extraWdrTotal > 0 && (
                  <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>
                    Extra withdrawn: <b style={{ color: C_RED }}>–{lakh(extraWdrTotal)}</b>
                  </div>
                )}
                {extraInvTotal > 0 && (
                  <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>
                    Extra invested: <b style={{ color: C_GRN }}>+{lakh(extraInvTotal)}</b>
                  </div>
                )}
                <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>
                  Corpus impact: <b style={{ color: corpusDelta >= 0 ? C_GRN : C_RED }}>{corpusDelta >= 0 ? "+" : ""}{lakh(corpusDelta)}</b>
                </div>
                {baseline.depletionYear === null && depletionYear !== null && (
                  <div style={{ color: C_RED, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginTop: 4, display: "flex", alignItems: "center", gap: 4 }}>
                    <AlertTriangle size={13} /> Extra withdrawals cause depletion in Year {depletionYear}
                  </div>
                )}
                {baseline.depletionYear !== null && depletionYear !== null && baseline.depletionYear !== depletionYear && (
                  <div style={{ color: C_RED, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginTop: 4 }}>
                    Depletion moves from Year {baseline.depletionYear} to Year {depletionYear}
                  </div>
                )}
              </div>
            )}
          </Card>

          <div style={{ display: "grid", gridTemplateColumns: "1fr", gridAutoRows: "1fr", gap: 10, alignSelf: "stretch" }}>
            <StatCard label="Starting Corpus"      value={lakh(s.lumpsum)}     col={ACCENT}                           bg="rgba(var(--accent-primary-rgb),0.08)"  border="rgba(var(--accent-primary-rgb),0.25)" />
            <StatCard label="Total Withdrawn"      value={lakh(totalWithdrawn)} col={C_GRN}                            bg="rgba(var(--accent-primary-rgb),0.08)"  border="rgba(var(--accent-primary-rgb),0.25)"  sub={`Over ${s.years} years`} />
            <StatCard label="Final Corpus Balance" value={lakh(finalValue)}     col={corpusHealthy ? C_BLUE : C_RED}   bg={corpusHealthy ? "rgba(var(--color-slate-muted-rgb),0.08)" : "rgba(var(--accent-danger-rgb),0.08)"} border={corpusHealthy ? "rgba(var(--color-slate-muted-rgb),0.25)" : "rgba(var(--accent-danger-rgb),0.25)"} />
            <StatCard label="Inflation-Adj. Final" value={lakh(finalInflAdj)}   col={C_PUR}                            bg="rgba(var(--accent-primary-rgb),0.08)"  border="rgba(var(--accent-primary-rgb),0.25)"  sub="Real value in today's money" />
            <StatCard label="Corpus Survives"      value={depletionYear ? `${depletionYear - 1} yrs` : `${s.years}+ yrs`} col={depletionYear ? C_RED : C_GRN} bg={depletionYear ? "rgba(var(--accent-danger-rgb),0.08)" : "rgba(var(--accent-primary-rgb),0.08)"} border={depletionYear ? "rgba(var(--accent-danger-rgb),0.25)" : "rgba(var(--accent-primary-rgb),0.25)"} sub={depletionYear ? `Depletes in Year ${depletionYear}` : "Corpus intact at end"} />
            <StatCard label="Return Rate vs Step-up" value={`${s.returnRate}% vs ${s.stepUp}%`} col={s.returnRate > s.stepUp ? C_GRN : ACCENT} bg="var(--card-bg-subtle)" border="var(--input-border)" sub={s.returnRate > s.stepUp ? "Return exceeds step-up" : "Step-up exceeds return"} />
          </div>
        </div>

        {/* Area chart */}
        <Card style={{ marginBottom: 20 }}>
          <SectionTitle accent={ACCENT}>Corpus Balance Over Time</SectionTitle>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="swpCorpus"    x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={ACCENT} stopOpacity={0.4} /><stop offset="95%" stopColor={ACCENT} stopOpacity={0.02} /></linearGradient>
                <linearGradient id="swpInflAdj"   x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={C_PUR}  stopOpacity={0.3} /><stop offset="95%" stopColor={C_PUR}  stopOpacity={0.02} /></linearGradient>
                <linearGradient id="swpWithdrawn" x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={C_GRN}  stopOpacity={0.3} /><stop offset="95%" stopColor={C_GRN}  stopOpacity={0.02} /></linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="year" tick={{ ...AXIS_TICK, fontSize: "var(--fs-subtext)" }} />
              <YAxis tickFormatter={v => lakh(v)} tick={AXIS_TICK} width={85} />
              <Tooltip content={<ChartTooltip labelPrefix="Year" />} />
              <Legend formatter={v => <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>{v}</span>} />
              {zeroYear && <ReferenceLine x={zeroYear} stroke={C_RED} strokeDasharray="4 3" label={{ value: "Depleted", fill: C_RED, fontSize: "var(--fs-subtext)" }} />}
              <ReferenceLine y={0} stroke="var(--refline-stroke)" />
              <Area type="monotone" dataKey="Corpus Value"    stroke={ACCENT} strokeWidth={2.5} fill="url(#swpCorpus)" />
              <Area type="monotone" dataKey="Inflation Adj."  stroke={C_PUR}  strokeWidth={2}   fill="url(#swpInflAdj)"   strokeDasharray="4 3" />
              <Area type="monotone" dataKey="Total Withdrawn" stroke={C_GRN}  strokeWidth={2}   fill="url(#swpWithdrawn)" strokeDasharray="3 3" />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        {/* Table */}
        <Card>
          <SectionTitle accent={ACCENT}>Year-by-Year Breakdown</SectionTitle>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--fs-text)" }}>
              <thead>
                <tr>{["Year", "Monthly Withdrawal", ...(hasExtras ? ["Extra"] : []), "Opening Balance", "Closing Balance", "Inflation-Adj.", "Total Withdrawn"].map(h => (
                  <th key={h} style={{ padding: "10px 14px", textAlign: "right", color: "var(--text-muted)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", letterSpacing: 0.5, textTransform: "uppercase", borderBottom: "1px solid var(--chip-bg)", whiteSpace: "nowrap" }}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {rows.map((row, i) => {
                  const depleted = row.endValue <= 0;
                  const hasRowExtra = row.extraWdrThisYear > 0 || row.extraInvThisYear > 0;
                  const extraDisplay = row.extraWdrThisYear > 0 && row.extraInvThisYear > 0
                    ? <><span style={{ color: C_RED }}>–{cur(row.extraWdrThisYear)}</span> <span style={{ color: C_GRN }}>+{cur(row.extraInvThisYear)}</span></>
                    : row.extraWdrThisYear > 0
                      ? <span style={{ color: C_RED, fontWeight: "var(--fw-bold)" }}>–{cur(row.extraWdrThisYear)}</span>
                      : row.extraInvThisYear > 0
                        ? <span style={{ color: C_GRN, fontWeight: "var(--fw-bold)" }}>+{cur(row.extraInvThisYear)}</span>
                        : "—";
                  return (
                    <tr key={row.year} style={{ background: depleted ? "rgba(var(--accent-danger-rgb),0.06)" : hasRowExtra ? "rgba(var(--color-orange-rgb),0.05)" : i % 2 === 0 ? "var(--row-stripe)" : "transparent" }}>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: depleted ? C_RED : "var(--text-secondary)", fontWeight: "var(--fw-bold)" }}>{row.year}{depleted && <AlertTriangle size={12} style={{ marginLeft: 4, verticalAlign: "middle" }} />}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-primary)" }}>{cur(row.monthlyWithdrawal)}</td>
                      {hasExtras && <td style={{ padding: "9px 14px", textAlign: "right" }}>{extraDisplay}</td>}
                      <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-muted)" }}>{lakh(row.startValue)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: depleted ? C_RED : ACCENT, fontWeight: "var(--fw-bold)" }}>{lakh(row.endValue)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: depleted ? C_RED : C_BLUE }}>{lakh(row.inflAdj)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: C_GRN }}>{lakh(row.totalWithdrawn)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{ borderTop: "2px solid var(--input-border)" }}>
                  <td colSpan={hasExtras ? 4 : 3} style={{ padding: "11px 14px", color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Final Summary</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: corpusHealthy ? ACCENT : C_RED, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{lakh(finalValue)}</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: C_BLUE, fontWeight: "var(--fw-bold)" }}>{lakh(finalInflAdj)}</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: C_GRN, fontWeight: "var(--fw-bold)" }}>{lakh(totalWithdrawn)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      </div>

      <FloatingCalculator grad={GRAD} primary={ACCENT} shadow="rgba(var(--color-orange-rgb),0.45)" />
      <FloatingAddToDashboard
        onPin={onAddToDashboard === undefined ? undefined : typeof onAddToDashboard !== "function" ? onAddToDashboard : () => onAddToDashboard({ ...state })}
        isEditing={isEditing}
        grad={GRAD}
        shadow="rgba(var(--color-orange-rgb),0.45)"
      />
    </div>
  );
}

export default SWPCalculator;