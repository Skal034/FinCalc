// ─────────────────────────────────────────────────────────────────────────────
// SIP INVESTMENT CALCULATOR
// ─────────────────────────────────────────────────────────────────────────────

import { useMemo } from "react";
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
} from "./shared-ui";

const GRAD   = "linear-gradient(135deg, #10b981 0%, #059669 100%)";
const ACCENT = "#10b981";
const G2     = "#34d399";
const BLUE   = "#38bdf8";
const PURPLE = "#a855f7";

const ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="28" height="28">
    <polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>
  </svg>
);

function calcSIP(s) {
  const monthlyRate = s.returnRate / 100 / 12;
  let balance = s.lumpsum, monthlySIP = s.monthlySIP, totalInvested = s.lumpsum;
  const rows = [];
  for (let yr = 1; yr <= s.years; yr++) {
    const startValue = balance, sipThisYear = monthlySIP;
    for (let m = 0; m < 12; m++) balance = balance * (1 + monthlyRate) + monthlySIP;
    totalInvested += sipThisYear * 12;
    rows.push({ year:yr, monthlySIP:sipThisYear, startValue, endValue:balance,
      inflAdj:balance / Math.pow(1 + s.inflationRate/100, yr), totalInvested });
    monthlySIP = monthlySIP * (1 + s.stepUp / 100);
  }
  const last = rows[rows.length-1];
  const totalGain = last.endValue - last.totalInvested;
  return { rows, totalInvested:last.totalInvested, finalValue:last.endValue,
    finalInflAdj:last.inflAdj, totalGain, absoluteReturn:(totalGain/last.totalInvested)*100 };
}

function SIPCalculator({ state, setState, onBack, font="'Inter', sans-serif" }) {
  const s   = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const isMobile = useIsMobile();

  const { rows, totalInvested, finalValue, finalInflAdj, totalGain, absoluteReturn }
    = useMemo(() => calcSIP(s), [s]);

  const chartData = rows.map(r => ({
    year: r.year,
    "Corpus Value":      Math.round(r.endValue),
    "Amount Invested":   Math.round(r.totalInvested),
    "Inflation Adjusted":Math.round(r.inflAdj),
  }));

  return (
    <div style={{ minHeight:"100vh", display:"flex", flexDirection:"column", background:"var(--app-bg)", fontFamily:font, color:"var(--text-primary)" }}>

      <CalcHeader
        onBack={onBack} icon={ICON}
        title="Investment Calculator"
        subtitle="Step-up SIP + Lumpsum"
        grad={GRAD}
        stats={[
          ["Final Corpus",   lakh(finalValue),   ACCENT],
          ["Total Invested", lakh(totalInvested), BLUE],
          ["Total Gain",     lakh(totalGain),     "#f59e0b"],
          ["Infl.-Adj. Value", lakh(finalInflAdj), PURPLE],
        ]}
      />

      <div style={{ maxWidth:1060, margin:"0 auto", padding:isMobile?"16px 16px 40px":"22px 24px 48px", flex:1, display:"flex", flexDirection:"column", width:"100%" }}>

        {/* Inputs + summary grid */}
        <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"340px 1fr", gap:20, marginBottom:20 }}>
          <Card>
            <SectionTitle accent={ACCENT}>Investment Inputs</SectionTitle>
            <Input label="Monthly SIP Contribution" value={s.monthlySIP} onChange={set("monthlySIP")} accent={ACCENT} />
            <Input label="Starting Lumpsum Balance"  value={s.lumpsum}   onChange={set("lumpsum")}   accent={ACCENT} />
            <Slider label="Step-up % per Year"          value={s.stepUp}        onChange={set("stepUp")}        min={0}  max={30} step={1}   suffix="%" accent={ACCENT} />
            <Slider label="Expected Rate of Return"     value={s.returnRate}    onChange={set("returnRate")}    min={1}  max={30} step={0.5} suffix="%" accent={ACCENT} />
            <Slider label="Rate of Inflation"           value={s.inflationRate} onChange={set("inflationRate")} min={1}  max={15} step={0.5} suffix="%" accent={ACCENT} />
            <Slider label="Investment Duration"         value={s.years}         onChange={set("years")}         min={1}  max={40} step={1}   suffix=" yrs" accent={ACCENT} />
            <div style={{ background:"rgba(16,185,129,0.08)", border:"1px solid rgba(16,185,129,0.2)", borderRadius:10, padding:"11px 14px", marginTop:4 }}>
              <div style={{ color:ACCENT, fontSize:12, fontWeight:700, marginBottom:6 }}>📌 Year-1 Monthly SIP</div>
              <div style={{ color:"var(--text-primary)", fontWeight:800, fontSize:20 }}>{cur(s.monthlySIP)}</div>
              <div style={{ color:"var(--text-muted)", fontSize:12, marginTop:2 }}>
                Year-{s.years} SIP: {lakh(s.monthlySIP * Math.pow(1 + s.stepUp/100, s.years-1))} / mo
              </div>
            </div>
          </Card>

          <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:14 }}>
            <StatCard icon="🏦" label="Final Corpus"          value={lakh(finalValue)}    col={ACCENT}   bg="rgba(16,185,129,0.08)"  border="rgba(16,185,129,0.25)" />
            <StatCard icon="🌡️" label="Inflation-Adj. Value"  value={lakh(finalInflAdj)}  col={BLUE}     bg="rgba(56,189,248,0.08)"  border="rgba(56,189,248,0.25)"  sub="Real value in today's money" />
            <StatCard icon="💸" label="Total Amount Invested"  value={lakh(totalInvested)} col="#f59e0b"  bg="rgba(245,158,11,0.08)"  border="rgba(245,158,11,0.25)" />
            <StatCard icon="📊" label="Total Gain"             value={lakh(totalGain)}     col={G2}       bg="rgba(52,211,153,0.08)"  border="rgba(52,211,153,0.25)" />
            <StatCard icon="📈" label="Absolute Return"        value={pct(absoluteReturn)} col="#f472b6"  bg="rgba(244,114,182,0.08)" border="rgba(244,114,182,0.25)" sub={`Over ${s.years} years`} />
          </div>
        </div>

        {/* Area chart */}
        <Card style={{ marginBottom:20 }}>
          <SectionTitle accent={ACCENT}>Corpus Growth Over Time</SectionTitle>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={chartData} margin={{ top:10, right:20, left:10, bottom:0 }}>
              <defs>
                <linearGradient id="gCorpus"   x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={ACCENT}  stopOpacity={0.4} /><stop offset="95%" stopColor={ACCENT}  stopOpacity={0.02} /></linearGradient>
                <linearGradient id="gInvested" x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={BLUE}    stopOpacity={0.3} /><stop offset="95%" stopColor={BLUE}    stopOpacity={0.02} /></linearGradient>
                <linearGradient id="gInflAdj"  x1="0" y1="0" x2="0" y2="1"><stop offset="5%"  stopColor={PURPLE}  stopOpacity={0.25}/><stop offset="95%" stopColor={PURPLE}  stopOpacity={0.02} /></linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="year" tick={{ ...AXIS_TICK, fontSize:11 }} label={{ value:"Year", fill:"var(--text-muted)", fontSize:11, position:"insideBottom", offset:-2 }} />
              <YAxis tickFormatter={v=>lakh(v)} tick={AXIS_TICK} width={80} />
              <Tooltip content={<ChartTooltip labelPrefix="Year" />} />
              <Legend formatter={v=><span style={{ color:"var(--text-secondary)", fontSize:12 }}>{v}</span>} />
              <Area type="monotone" dataKey="Corpus Value"        stroke={ACCENT}  strokeWidth={2.5} fill="url(#gCorpus)" />
              <Area type="monotone" dataKey="Amount Invested"     stroke={BLUE}    strokeWidth={2}   fill="url(#gInvested)" strokeDasharray="5 3" />
              <Area type="monotone" dataKey="Inflation Adjusted"  stroke={PURPLE}  strokeWidth={2}   fill="url(#gInflAdj)"  strokeDasharray="3 3" />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        {/* Bar chart */}
        <Card style={{ marginBottom:20 }}>
          <SectionTitle accent={ACCENT}>Year-on-Year Invested vs Corpus</SectionTitle>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartData} margin={{ top:5, right:20, left:10, bottom:0 }} barCategoryGap="30%">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="year" tick={AXIS_TICK} />
              <YAxis tickFormatter={v=>lakh(v)} tick={AXIS_TICK} width={80} />
              <Tooltip content={<ChartTooltip labelPrefix="Year" />} />
              <Legend formatter={v=><span style={{ color:"var(--text-secondary)", fontSize:12 }}>{v}</span>} />
              <Bar dataKey="Amount Invested" fill={BLUE}   radius={BAR_RADIUS} opacity={0.85} />
              <Bar dataKey="Corpus Value"    fill={ACCENT} radius={BAR_RADIUS} opacity={0.85} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        {/* Table */}
        <Card>
          <SectionTitle accent={ACCENT}>Year-by-Year Breakdown</SectionTitle>
          <div style={{ overflowX:"auto" }}>
            <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
              <thead>
                <tr>{["Year","Monthly SIP","Opening Value","Closing Value","Inflation-Adj. Value","Total Invested"].map(h=>(
                  <th key={h} style={{ padding:"10px 14px", textAlign:"right", color:"var(--text-muted)", fontWeight:700, fontSize:11, letterSpacing:0.5, textTransform:"uppercase", borderBottom:"1px solid var(--chip-bg)", whiteSpace:"nowrap" }}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {rows.map((row,i)=>(
                  <tr key={row.year} style={{ background:i%2===0?"var(--row-stripe)":"transparent" }}>
                    <td style={{ padding:"9px 14px", textAlign:"right", color:"var(--text-secondary)", fontWeight:700 }}>{row.year}</td>
                    <td style={{ padding:"9px 14px", textAlign:"right", color:"var(--text-primary)" }}>{cur(row.monthlySIP)}</td>
                    <td style={{ padding:"9px 14px", textAlign:"right", color:"var(--text-muted)" }}>{lakh(row.startValue)}</td>
                    <td style={{ padding:"9px 14px", textAlign:"right", color:ACCENT, fontWeight:700 }}>{lakh(row.endValue)}</td>
                    <td style={{ padding:"9px 14px", textAlign:"right", color:BLUE }}>{lakh(row.inflAdj)}</td>
                    <td style={{ padding:"9px 14px", textAlign:"right", color:"#f59e0b" }}>{lakh(row.totalInvested)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop:"2px solid var(--input-border)" }}>
                  <td colSpan={3} style={{ padding:"11px 14px", color:"var(--text-muted)", fontSize:12 }}>Final Summary</td>
                  <td style={{ padding:"11px 14px", textAlign:"right", color:ACCENT, fontWeight:800, fontSize:14 }}>{lakh(finalValue)}</td>
                  <td style={{ padding:"11px 14px", textAlign:"right", color:BLUE, fontWeight:700 }}>{lakh(finalInflAdj)}</td>
                  <td style={{ padding:"11px 14px", textAlign:"right", color:"#f59e0b", fontWeight:700 }}>{lakh(totalInvested)}</td>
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
