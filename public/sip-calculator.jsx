// ─────────────────────────────────────────────────────────────────────────────
// SIP INVESTMENT CALCULATOR  •  with Extra One-off & Recurring Investments
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useMemo } from "react";
import { useIsMobile } from "./use-mobile";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer,
} from "recharts";
import {
  cur, lakh, pct,
  BAR_RADIUS, AXIS_TICK,
  Card, SectionTitle, StatCard,
  Input, Slider,
  ChartTooltip,
  CalcHeader,
  FloatingCalculator,
  CollapsibleSection,
} from "./shared-ui";

const GRAD   = "linear-gradient(135deg, #10b981 0%, #059669 100%)";
const ACCENT = "#10b981";
const G2     = "#34d399";
const BLUE   = "#38bdf8";
const PURPLE = "#a855f7";
const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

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

function calcSIP(s) {
  const monthlyRate = s.returnRate / 100 / 12;
  const extras = s.extraInvestments || [];
  let balance = s.lumpsum, monthlySIP = s.monthlySIP, totalInvested = s.lumpsum, extraTotal = 0;
  const rows = [];

  for (let yr = 1; yr <= s.years; yr++) {
    const startValue = balance;
    const sipThisYear = monthlySIP;
    let yearExtra = 0;

    for (let m = 1; m <= 12; m++) {
      // Extra investments this exact month
      const extraAmt = extras.reduce((sum, e) => sum + (matchExtra(e, yr, m) ? e.amount : 0), 0);
      if (extraAmt > 0) { balance += extraAmt; totalInvested += extraAmt; yearExtra += extraAmt; extraTotal += extraAmt; }
      balance = balance * (1 + monthlyRate) + monthlySIP;
    }
    totalInvested += sipThisYear * 12;

    rows.push({
      year: yr,
      monthlySIP: sipThisYear,
      startValue,
      endValue: balance,
      inflAdj: balance / Math.pow(1 + s.inflationRate / 100, yr),
      totalInvested,
      extraThisYear: yearExtra,
    });
    monthlySIP = monthlySIP * (1 + s.stepUp / 100);
  }

  const last = rows[rows.length - 1];
  const totalGain = last.endValue - last.totalInvested;
  return {
    rows, totalInvested: last.totalInvested, finalValue: last.endValue,
    finalInflAdj: last.inflAdj, totalGain, extraTotal,
    absoluteReturn: (totalGain / last.totalInvested) * 100,
  };
}

// Baseline without extras (for impact calc)
function calcSIPBase(s) {
  return calcSIP({ ...s, extraInvestments: [] });
}

// ── Extra Investments UI ─────────────────────────────────────────────────────
function ExtraInvestmentsPanel({ extras, setExtras, years, accent }) {
  const BLANK_ONE  = { type: "onetime",   amount: 0, year: 1, month: 1 };
  const BLANK_REC  = { type: "recurring", amount: 0, recMonth: 1, fromYear: 1, toYear: years };
  const [tab, setTab]   = useState("onetime");
  const [form, setForm] = useState(BLANK_ONE);
  const sf = k => v => setForm(p => ({ ...p, [k]: v }));

  const addEntry = () => {
    if (!form.amount) return;
    setExtras(p => [...p, { id: Date.now(), ...form }]);
    setForm(tab === "onetime" ? BLANK_ONE : BLANK_REC);
  };
  const remove = id => setExtras(p => p.filter(e => e.id !== id));

  const yOpts  = Array.from({ length: years }, (_, i) => [String(i + 1), `Year ${i + 1}`]);
  const mOpts  = MONTH_NAMES.map((mn, i) => [String(i + 1), mn]);

  const tabStyle = active => ({
    padding: "5px 14px", borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: "pointer",
    background: active ? accent : "var(--chip-bg)",
    color: active ? "#fff" : "var(--text-secondary)",
    border: "none",
  });

  return (
    <div>
      {/* Tab switcher */}
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        {[["onetime", "One-off"], ["recurring", "Recurring"]].map(([v, l]) => (
          <button key={v} style={tabStyle(tab === v)} onClick={() => { setTab(v); setForm(v === "onetime" ? BLANK_ONE : BLANK_REC); }}>{l}</button>
        ))}
      </div>

      {/* Form */}
      <div style={{ display: "grid", gap: 8, gridTemplateColumns: tab === "onetime" ? "1fr 1fr 1fr auto" : "1fr 1fr 1fr 1fr auto", marginBottom: 10 }}>
        {tab === "onetime" ? (
          <>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", marginBottom: 4 }}>Year</div>
              <select value={form.year} onChange={e => sf("year")(+e.target.value)} style={selStyle}>
                {yOpts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", marginBottom: 4 }}>Month</div>
              <select value={form.month} onChange={e => sf("month")(+e.target.value)} style={selStyle}>
                {mOpts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </>
        ) : (
          <>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", marginBottom: 4 }}>Month</div>
              <select value={form.recMonth} onChange={e => sf("recMonth")(+e.target.value)} style={selStyle}>
                {mOpts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", marginBottom: 4 }}>From Yr</div>
              <select value={form.fromYear} onChange={e => sf("fromYear")(+e.target.value)} style={selStyle}>
                {yOpts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", marginBottom: 4 }}>To Yr</div>
              <select value={form.toYear} onChange={e => sf("toYear")(+e.target.value)} style={selStyle}>
                {yOpts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </>
        )}
        <div>
          <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", marginBottom: 4 }}>Amount (₹)</div>
          <input type="number" min="0" placeholder="0" value={form.amount || ""} onChange={e => sf("amount")(+e.target.value)}
            style={{ ...inputSt, width: "100%" }} />
        </div>
        <div style={{ display: "flex", alignItems: "flex-end" }}>
          <button onClick={addEntry} style={{ padding: "9px 16px", borderRadius: 8, border: "none", background: accent, color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>+ Add</button>
        </div>
      </div>

      {/* Entry list */}
      {extras.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
          {extras.map(e => (
            <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
              background: "var(--chip-bg)", borderRadius: 8, padding: "8px 12px" }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span style={{ background: e.type === "onetime" ? "rgba(56,189,248,0.15)" : "rgba(168,85,247,0.15)",
                  color: e.type === "onetime" ? BLUE : PURPLE, fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 999 }}>
                  {e.type === "onetime" ? "ONE-OFF" : "RECURRING"}
                </span>
                <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>
                  {e.type === "onetime"
                    ? `${MONTH_NAMES[e.month - 1]} of Year ${e.year}`
                    : `Every ${MONTH_NAMES[e.recMonth - 1]}, Yr ${e.fromYear}–${e.toYear}`}
                </span>
              </div>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <span style={{ color: ACCENT, fontWeight: 700, fontSize: 13 }}>{cur(e.amount)}</span>
                <button onClick={() => remove(e.id)} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: 16, lineHeight: 1, padding: "0 2px" }}>×</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const selStyle = {
  width: "100%", background: "var(--input-bg)", border: "1.5px solid var(--input-border)",
  borderRadius: 8, color: "var(--text-primary)", fontSize: 13, fontWeight: 600,
  padding: "8px 10px", outline: "none", cursor: "pointer",
};
const inputSt = {
  background: "var(--input-bg)", border: "1.5px solid var(--input-border)",
  borderRadius: 8, color: "var(--text-primary)", fontSize: 13, fontWeight: 600,
  padding: "8px 10px", outline: "none", boxSizing: "border-box",
};

// ── Main component ──────────────────────────────────────────────────────────
function SIPCalculator({ state, setState, onBack, font = "'Inter', sans-serif" }) {
  const s   = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const setExtras = fn => setState(p => ({ ...p, extraInvestments: fn(p.extraInvestments || []) }));
  const isMobile = useIsMobile();
  const extras = s.extraInvestments || [];

  const result  = useMemo(() => calcSIP(s),      [s]);
  const baseline = useMemo(() => calcSIPBase(s),  [s]);
  const { rows, totalInvested, finalValue, finalInflAdj, totalGain, absoluteReturn, extraTotal } = result;

  const corpusBoost   = finalValue - baseline.finalValue;
  const hasExtras     = extras.length > 0;

  const chartData = rows.map(r => ({
    year: r.year,
    "Corpus Value":       Math.round(r.endValue),
    "Amount Invested":    Math.round(r.totalInvested),
    "Inflation Adjusted": Math.round(r.inflAdj),
  }));

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--app-bg)", fontFamily: font, color: "var(--text-primary)" }}>

      <CalcHeader
        onBack={onBack} icon={ICON}
        title="Investment Calculator"
        subtitle="Step-up SIP + Lumpsum"
        grad={GRAD}
        stats={[
          ["Final Corpus",   lakh(finalValue),   ACCENT],
          ["Total Invested", lakh(totalInvested), BLUE],
          ["Total Gain",     lakh(totalGain),     "#f59e0b"],
          ["Infl.-Adj.",     lakh(finalInflAdj),  PURPLE],
        ]}
      />

      <div style={{ maxWidth: 1060, margin: "0 auto", padding: isMobile ? "16px 16px 40px" : "22px 24px 48px", flex: 1, display: "flex", flexDirection: "column", width: "100%" }}>

        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "340px 1fr", gap: 20, marginBottom: 20 }}>
          <Card>
            <SectionTitle accent={ACCENT}>Investment Inputs</SectionTitle>
            <Input label="Monthly SIP Contribution" value={s.monthlySIP} onChange={set("monthlySIP")} accent={ACCENT} />
            <Input label="Starting Lumpsum Balance"  value={s.lumpsum}   onChange={set("lumpsum")}   accent={ACCENT} />
            <Slider label="Step-up % per Year"           value={s.stepUp}        onChange={set("stepUp")}        min={0}  max={30} step={1}   suffix="%" accent={ACCENT} />
            <Slider label="Expected Rate of Return"      value={s.returnRate}    onChange={set("returnRate")}    min={1}  max={30} step={0.5} suffix="%" accent={ACCENT} />
            <Slider label="Rate of Inflation"            value={s.inflationRate} onChange={set("inflationRate")} min={1}  max={15} step={0.5} suffix="%" accent={ACCENT} />
            <Slider label="Investment Duration"          value={s.years}         onChange={set("years")}         min={1}  max={40} step={1}   suffix=" yrs" accent={ACCENT} />
            <div style={{ background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.2)", borderRadius: 10, padding: "11px 14px", marginTop: 4 }}>
              <div style={{ color: ACCENT, fontSize: 12, fontWeight: 700, marginBottom: 6 }}>📌 Year-1 Monthly SIP</div>
              <div style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 20 }}>{cur(s.monthlySIP)}</div>
              <div style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 2 }}>
                Year-{s.years} SIP: {lakh(s.monthlySIP * Math.pow(1 + s.stepUp / 100, s.years - 1))} / mo
              </div>
            </div>

            {/* ── Extra Investments ── */}
            <CollapsibleSection title="Extra Investments" count={extras.length} accent={ACCENT}>
              <ExtraInvestmentsPanel extras={extras} setExtras={setExtras} years={s.years} accent={ACCENT} />
            </CollapsibleSection>

            {/* Impact banner */}
            {hasExtras && (
              <div style={{ marginTop: 12, background: corpusBoost >= 0 ? "rgba(16,185,129,0.08)" : "rgba(239,68,68,0.08)",
                border: `1px solid ${corpusBoost >= 0 ? "rgba(16,185,129,0.3)" : "rgba(239,68,68,0.3)"}`,
                borderRadius: 10, padding: "11px 14px" }}>
                <div style={{ color: corpusBoost >= 0 ? ACCENT : "#ef4444", fontWeight: 700, fontSize: 13, marginBottom: 4 }}>
                  {corpusBoost >= 0 ? "🚀" : "📉"} Extra investment impact
                </div>
                <div style={{ color: "var(--text-secondary)", fontSize: 12 }}>
                  Extra invested: <b style={{ color: "var(--text-primary)" }}>{lakh(extraTotal)}</b>
                </div>
                <div style={{ color: "var(--text-secondary)", fontSize: 12 }}>
                  Corpus boost: <b style={{ color: corpusBoost >= 0 ? ACCENT : "#ef4444" }}>{corpusBoost >= 0 ? "+" : ""}{lakh(corpusBoost)}</b>
                </div>
                <div style={{ color: "var(--text-secondary)", fontSize: 12 }}>
                  Returns on extras: <b style={{ color: "var(--text-primary)" }}>{lakh(corpusBoost - extraTotal)}</b> gains
                </div>
              </div>
            )}
          </Card>

          {/* Stat cards */}
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 14 }}>
            <StatCard icon="🏦" label="Final Corpus"           value={lakh(finalValue)}    col={ACCENT}   bg="rgba(16,185,129,0.08)"  border="rgba(16,185,129,0.25)" />
            <StatCard icon="🌡️" label="Inflation-Adj. Value"   value={lakh(finalInflAdj)}  col={BLUE}     bg="rgba(56,189,248,0.08)"  border="rgba(56,189,248,0.25)"  sub="Real value in today's money" />
            <StatCard icon="💸" label="Total Amount Invested"   value={lakh(totalInvested)} col="#f59e0b"  bg="rgba(245,158,11,0.08)"  border="rgba(245,158,11,0.25)" />
            <StatCard icon="📊" label="Total Gain"              value={lakh(totalGain)}     col={G2}       bg="rgba(52,211,153,0.08)"  border="rgba(52,211,153,0.25)" />
            <StatCard icon="📈" label="Absolute Return"         value={pct(absoluteReturn)} col="#f472b6"  bg="rgba(244,114,182,0.08)" border="rgba(244,114,182,0.25)" sub={`Over ${s.years} years`} />
            {hasExtras && (
              <StatCard icon="➕" label="Extra Corpus Boost"    value={lakh(corpusBoost)}   col={ACCENT}   bg="rgba(16,185,129,0.08)"  border="rgba(16,185,129,0.25)" sub={`From ${lakh(extraTotal)} extra invested`} />
            )}
          </div>
        </div>

        {/* Area chart */}
        <Card style={{ marginBottom: 20 }}>
          <SectionTitle accent={ACCENT}>Corpus Growth Over Time</SectionTitle>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="gCorpus"   x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={ACCENT}  stopOpacity={0.4} /><stop offset="95%" stopColor={ACCENT}  stopOpacity={0.02} /></linearGradient>
                <linearGradient id="gInvested" x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={BLUE}    stopOpacity={0.3} /><stop offset="95%" stopColor={BLUE}    stopOpacity={0.02} /></linearGradient>
                <linearGradient id="gInflAdj"  x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={PURPLE}  stopOpacity={0.25}/><stop offset="95%" stopColor={PURPLE}  stopOpacity={0.02} /></linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="year" tick={{ ...AXIS_TICK, fontSize: 11 }} label={{ value: "Year", fill: "var(--text-muted)", fontSize: 11, position: "insideBottom", offset: -2 }} />
              <YAxis tickFormatter={v => lakh(v)} tick={AXIS_TICK} width={80} />
              <Tooltip content={<ChartTooltip labelPrefix="Year" />} />
              <Legend formatter={v => <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>{v}</span>} />
              <Area type="monotone" dataKey="Corpus Value"        stroke={ACCENT}  strokeWidth={2.5} fill="url(#gCorpus)" />
              <Area type="monotone" dataKey="Amount Invested"     stroke={BLUE}    strokeWidth={2}   fill="url(#gInvested)" strokeDasharray="5 3" />
              <Area type="monotone" dataKey="Inflation Adjusted"  stroke={PURPLE}  strokeWidth={2}   fill="url(#gInflAdj)"  strokeDasharray="3 3" />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        {/* Bar chart */}
        <Card style={{ marginBottom: 20 }}>
          <SectionTitle accent={ACCENT}>Year-on-Year Invested vs Corpus</SectionTitle>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartData} margin={{ top: 5, right: 20, left: 10, bottom: 0 }} barCategoryGap="30%">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="year" tick={AXIS_TICK} />
              <YAxis tickFormatter={v => lakh(v)} tick={AXIS_TICK} width={80} />
              <Tooltip content={<ChartTooltip labelPrefix="Year" />} />
              <Legend formatter={v => <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>{v}</span>} />
              <Bar dataKey="Amount Invested" fill={BLUE}   radius={BAR_RADIUS} opacity={0.85} />
              <Bar dataKey="Corpus Value"    fill={ACCENT} radius={BAR_RADIUS} opacity={0.85} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        {/* Table */}
        <Card>
          <SectionTitle accent={ACCENT}>Year-by-Year Breakdown</SectionTitle>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr>{["Year", "Monthly SIP", ...(hasExtras ? ["Extra Invested"] : []), "Opening Value", "Closing Value", "Inflation-Adj.", "Total Invested"].map(h => (
                  <th key={h} style={{ padding: "10px 14px", textAlign: "right", color: "var(--text-muted)", fontWeight: 700, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase", borderBottom: "1px solid var(--chip-bg)", whiteSpace: "nowrap" }}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={row.year} style={{ background: row.extraThisYear > 0 ? "rgba(16,185,129,0.06)" : i % 2 === 0 ? "var(--row-stripe)" : "transparent" }}>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-secondary)", fontWeight: 700 }}>{row.year}</td>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-primary)" }}>{cur(row.monthlySIP)}</td>
                    {hasExtras && <td style={{ padding: "9px 14px", textAlign: "right", color: ACCENT, fontWeight: row.extraThisYear > 0 ? 700 : 400 }}>{row.extraThisYear > 0 ? cur(row.extraThisYear) : "—"}</td>}
                    <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-muted)" }}>{lakh(row.startValue)}</td>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: ACCENT, fontWeight: 700 }}>{lakh(row.endValue)}</td>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: BLUE }}>{lakh(row.inflAdj)}</td>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: "#f59e0b" }}>{lakh(row.totalInvested)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop: "2px solid var(--input-border)" }}>
                  <td colSpan={hasExtras ? 4 : 3} style={{ padding: "11px 14px", color: "var(--text-muted)", fontSize: 12 }}>Final Summary</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: ACCENT, fontWeight: 800, fontSize: 14 }}>{lakh(finalValue)}</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: BLUE, fontWeight: 700 }}>{lakh(finalInflAdj)}</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: "#f59e0b", fontWeight: 700 }}>{lakh(totalInvested)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      </div>

      <FloatingCalculator grad={GRAD} primary={ACCENT} shadow="rgba(16,185,129,0.45)" />
    </div>
  );
}

export default SIPCalculator;
