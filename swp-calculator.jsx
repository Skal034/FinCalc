// ─────────────────────────────────────────────────────────────────────────────
// SWP — SYSTEMATIC WITHDRAWAL PLAN CALCULATOR
// ─────────────────────────────────────────────────────────────────────────────

import { useMemo } from "react";
import { useIsMobile } from "./use-mobile";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer, ReferenceLine,
} from "recharts";
import {
  cur, lakh,
  AXIS_TICK,
  Card, SectionTitle, StatCard,
  Input, Slider,
  ChartTooltip,
  CalcHeader,
  FloatingCalculator,
} from "./shared-ui";

const GRAD   = "linear-gradient(135deg, #f59e0b 0%, #f97316 100%)";
const ACCENT = "#f59e0b";
const C_GRN  = "#10b981";
const C_BLUE = "#38bdf8";
const C_PUR  = "#a855f7";
const C_RED  = "#ef4444";

const ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="28" height="28">
    <rect x="2" y="5" width="20" height="16" rx="2"/><path d="M2 10h20"/><path d="M6 15h2m4 0h6"/>
  </svg>
);

function calcSWP(s) {
  const monthlyRate = s.returnRate / 100 / 12;
  let balance = s.lumpsum, withdrawal = s.monthlyWithdrawal, totalWithdrawn = 0, depletionYear = null;
  const inflWithdrawal = withdrawal / Math.pow(1 + s.inflationRate/100, s.startYear);
  const rows = [];
  for (let yr = 1; yr <= s.years; yr++) {
    const startValue = balance, wThisYear = withdrawal;
    for (let m = 0; m < 12; m++) balance = balance * (1 + monthlyRate) - withdrawal;
    totalWithdrawn += wThisYear * 12;
    const endValue = balance;
    if (depletionYear===null && endValue<=0) depletionYear = yr;
    rows.push({ year:yr, monthlyWithdrawal:wThisYear, startValue, endValue,
      inflAdj:endValue / Math.pow(1 + s.inflationRate/100, yr), totalWithdrawn });
    withdrawal = withdrawal * (1 + s.stepUp/100);
  }
  const last = rows[rows.length-1];
  return { rows, inflWithdrawal, finalValue:last.endValue, finalInflAdj:last.inflAdj,
    totalWithdrawn, depletionYear };
}

function SWPCalculator({ state, setState, onBack, font="'Inter', sans-serif" }) {
  const s   = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const isMobile = useIsMobile();
  const { rows, finalValue, finalInflAdj, totalWithdrawn, depletionYear, inflWithdrawal }
    = useMemo(() => calcSWP(s), [s]);

  const corpusHealthy = finalValue > 0;
  const depletionMsg  = depletionYear
    ? `⚠ Corpus depletes in Year ${depletionYear}`
    : `✓ Corpus survives all ${s.years} years`;
  const zeroYear = rows.find(r => r.endValue<=0)?.year;

  const chartData = rows.map(r => ({
    year: r.year,
    "Corpus Value":    Math.round(r.endValue),
    "Inflation Adj.":  Math.round(r.inflAdj),
    "Total Withdrawn": Math.round(r.totalWithdrawn),
  }));

  return (
    <div style={{ minHeight:"100vh", display:"flex", flexDirection:"column", background:"var(--app-bg)", fontFamily:font, color:"var(--text-primary)" }}>

      <CalcHeader
        onBack={onBack} icon={ICON}
        title="Investment Calculator"
        subtitle="Systematic Withdrawal Plan (SWP)"
        grad={GRAD}
        stats={[
          ["Starting Corpus",   lakh(s.lumpsum),       ACCENT],
          ["Total Withdrawn",   lakh(totalWithdrawn),   C_GRN],
          ["Final Balance",     lakh(finalValue),       corpusHealthy ? C_BLUE : C_RED],
          ["Monthly Withdrawal",lakh(s.monthlyWithdrawal), "#f97316"],
        ]}
      />

      <div style={{ maxWidth:1060, margin:"0 auto", padding:isMobile?"16px 16px 40px":"22px 24px 48px", flex:1, display:"flex", flexDirection:"column", width:"100%" }}>

        {/* Depletion banner */}
        <div style={{ background:corpusHealthy?"rgba(16,185,129,0.08)":"rgba(239,68,68,0.08)", border:`1px solid ${corpusHealthy?"rgba(16,185,129,0.3)":"rgba(239,68,68,0.3)"}`, borderRadius:12, padding:"12px 20px", marginBottom:20, display:"flex", alignItems:"center", gap:12 }}>
          <div style={{ fontSize:22 }}>{corpusHealthy?"✅":"⚠️"}</div>
          <div>
            <div style={{ color:corpusHealthy?C_GRN:C_RED, fontWeight:700, fontSize:14 }}>{depletionMsg}</div>
            <div style={{ color:"var(--text-muted)", fontSize:12, marginTop:2 }}>
              {corpusHealthy
                ? `Final corpus after ${s.years} years: ${lakh(finalValue)} (inflation-adjusted: ${lakh(finalInflAdj)})`
                : "After depletion, adjust withdrawal amount, return rate, or reduce duration."}
            </div>
          </div>
        </div>

        {/* Inputs + stats */}
        <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"340px 1fr", gap:20, marginBottom:20 }}>
          <Card>
            <SectionTitle accent={ACCENT}>SWP Inputs</SectionTitle>
            <Input label="Starting Corpus (Lumpsum)" value={s.lumpsum}           onChange={set("lumpsum")}           accent={ACCENT} />
            <Input label="Monthly Withdrawal"         value={s.monthlyWithdrawal} onChange={set("monthlyWithdrawal")} accent={ACCENT} />
            <Slider label="Start after how many years" value={s.startYear}        onChange={set("startYear")}         min={0} max={60} step={1}   suffix=" years" accent={ACCENT} />
            <div style={{ background:"rgba(245,158,11,0.08)", border:"1px solid rgba(245,158,11,0.2)", borderRadius:10, padding:"11px 14px", marginTop:4, marginBottom:8 }}>
              <div style={{ color:ACCENT, fontSize:12, fontWeight:700, marginBottom:6 }}>📌 Inflation adjusted withdrawal</div>
              <div style={{ color:"var(--text-primary)", fontWeight:800, fontSize:20 }}>{cur(inflWithdrawal)}</div>
            </div>
            <Slider label="Step-up % per Year"         value={s.stepUp}        onChange={set("stepUp")}        min={0}  max={20} step={0.5} suffix="%" accent={ACCENT} />
            <Slider label="Expected Rate of Return"    value={s.returnRate}    onChange={set("returnRate")}    min={1}  max={20} step={0.5} suffix="%" accent={ACCENT} />
            <Slider label="Rate of Inflation"          value={s.inflationRate} onChange={set("inflationRate")} min={1}  max={15} step={0.5} suffix="%" accent={ACCENT} />
            <Slider label="Withdrawal Duration"        value={s.years}         onChange={set("years")}         min={1}  max={40} step={1}   suffix=" yrs" accent={ACCENT} />
            <div style={{ background:"rgba(245,158,11,0.08)", border:"1px solid rgba(245,158,11,0.2)", borderRadius:10, padding:"11px 14px", marginTop:4 }}>
              <div style={{ color:ACCENT, fontSize:12, fontWeight:700, marginBottom:6 }}>📌 Year-1 Monthly Withdrawal</div>
              <div style={{ color:"var(--text-primary)", fontWeight:800, fontSize:20 }}>{cur(s.monthlyWithdrawal)}</div>
              <div style={{ color:"var(--text-muted)", fontSize:12, marginTop:2 }}>
                Year-{s.years} withdrawal: {lakh(s.monthlyWithdrawal * Math.pow(1+s.stepUp/100, s.years-1))} / mo
              </div>
            </div>
          </Card>

          <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:14, alignContent:"start" }}>
            <StatCard icon="🏦" label="Starting Corpus"      value={lakh(s.lumpsum)}     col={ACCENT}                           bg="rgba(245,158,11,0.08)"  border="rgba(245,158,11,0.25)" />
            <StatCard icon="💸" label="Total Withdrawn"      value={lakh(totalWithdrawn)} col={C_GRN}                            bg="rgba(16,185,129,0.08)"  border="rgba(16,185,129,0.25)"  sub={`Over ${s.years} years`} />
            <StatCard icon="🏁" label="Final Corpus Balance" value={lakh(finalValue)}     col={corpusHealthy?C_BLUE:C_RED}       bg={corpusHealthy?"rgba(56,189,248,0.08)":"rgba(239,68,68,0.08)"} border={corpusHealthy?"rgba(56,189,248,0.25)":"rgba(239,68,68,0.25)"} />
            <StatCard icon="🌡️" label="Inflation-Adj. Final" value={lakh(finalInflAdj)}   col={C_PUR}                            bg="rgba(139,92,246,0.08)"  border="rgba(139,92,246,0.25)"  sub="Real value in today's money" />
            <StatCard icon="📅" label="Corpus Survives"      value={depletionYear?`${depletionYear-1} yrs`:`${s.years}+ yrs`} col={depletionYear?C_RED:C_GRN} bg={depletionYear?"rgba(239,68,68,0.08)":"rgba(16,185,129,0.08)"} border={depletionYear?"rgba(239,68,68,0.25)":"rgba(16,185,129,0.25)"} sub={depletionYear?`Depletes in Year ${depletionYear}`:"Corpus intact at end"} />
            <StatCard icon="📈" label="Return Rate vs Step-up" value={`${s.returnRate}% vs ${s.stepUp}%`} col={s.returnRate>s.stepUp?C_GRN:ACCENT} bg="var(--card-bg-subtle)" border="var(--input-border)" sub={s.returnRate>s.stepUp?"Return exceeds step-up ✓":"Step-up exceeds return ⚠"} />
          </div>
        </div>

        {/* Area chart */}
        <Card style={{ marginBottom:20 }}>
          <SectionTitle accent={ACCENT}>Corpus Balance Over Time</SectionTitle>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={chartData} margin={{ top:10, right:20, left:10, bottom:0 }}>
              <defs>
                <linearGradient id="swpCorpus"    x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={ACCENT} stopOpacity={0.4} /><stop offset="95%" stopColor={ACCENT} stopOpacity={0.02} /></linearGradient>
                <linearGradient id="swpInflAdj"   x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={C_PUR}  stopOpacity={0.3} /><stop offset="95%" stopColor={C_PUR}  stopOpacity={0.02} /></linearGradient>
                <linearGradient id="swpWithdrawn" x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={C_GRN}  stopOpacity={0.3} /><stop offset="95%" stopColor={C_GRN}  stopOpacity={0.02} /></linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="year" tick={{ ...AXIS_TICK, fontSize:11 }} />
              <YAxis tickFormatter={v=>lakh(v)} tick={AXIS_TICK} width={85} />
              <Tooltip content={<ChartTooltip labelPrefix="Year" />} />
              <Legend formatter={v=><span style={{ color:"var(--text-secondary)", fontSize:12 }}>{v}</span>} />
              {zeroYear && <ReferenceLine x={zeroYear} stroke={C_RED} strokeDasharray="4 3" label={{ value:"Depleted", fill:C_RED, fontSize:11 }} />}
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
          <div style={{ overflowX:"auto" }}>
            <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
              <thead>
                <tr>{["Year","Monthly Withdrawal","Opening Balance","Closing Balance","Inflation-Adj. Value","Total Withdrawn"].map(h=>(
                  <th key={h} style={{ padding:"10px 14px", textAlign:"right", color:"var(--text-muted)", fontWeight:700, fontSize:11, letterSpacing:0.5, textTransform:"uppercase", borderBottom:"1px solid var(--chip-bg)", whiteSpace:"nowrap" }}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {rows.map((row,i)=>{
                  const depleted = row.endValue<=0;
                  return (
                    <tr key={row.year} style={{ background:depleted?"rgba(239,68,68,0.06)":i%2===0?"var(--row-stripe)":"transparent" }}>
                      <td style={{ padding:"9px 14px", textAlign:"right", color:depleted?C_RED:"var(--text-secondary)", fontWeight:700 }}>{row.year}{depleted&&" ⚠"}</td>
                      <td style={{ padding:"9px 14px", textAlign:"right", color:"var(--text-primary)" }}>{cur(row.monthlyWithdrawal)}</td>
                      <td style={{ padding:"9px 14px", textAlign:"right", color:"var(--text-muted)" }}>{lakh(row.startValue)}</td>
                      <td style={{ padding:"9px 14px", textAlign:"right", color:depleted?C_RED:ACCENT, fontWeight:700 }}>{lakh(row.endValue)}</td>
                      <td style={{ padding:"9px 14px", textAlign:"right", color:depleted?C_RED:C_BLUE }}>{lakh(row.inflAdj)}</td>
                      <td style={{ padding:"9px 14px", textAlign:"right", color:C_GRN }}>{lakh(row.totalWithdrawn)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{ borderTop:"2px solid var(--input-border)" }}>
                  <td colSpan={3} style={{ padding:"11px 14px", color:"var(--text-muted)", fontSize:12 }}>Final Summary</td>
                  <td style={{ padding:"11px 14px", textAlign:"right", color:corpusHealthy?ACCENT:C_RED, fontWeight:800, fontSize:14 }}>{lakh(finalValue)}</td>
                  <td style={{ padding:"11px 14px", textAlign:"right", color:C_BLUE, fontWeight:700 }}>{lakh(finalInflAdj)}</td>
                  <td style={{ padding:"11px 14px", textAlign:"right", color:C_GRN, fontWeight:700 }}>{lakh(totalWithdrawn)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      </div>

      <FloatingCalculator grad={GRAD} primary={ACCENT} shadow="rgba(245,158,11,0.45)" />
    </div>
  );
}

export default SWPCalculator;
