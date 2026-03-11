// ─────────────────────────────────────────────────────────────────────────────
// RETURNS / XIRR CALCULATOR  •  Absolute & Annualised Returns
// ─────────────────────────────────────────────────────────────────────────────

import { useMemo } from "react";
import { useIsMobile } from "./use-mobile";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend, ReferenceLine,
} from "recharts";
import {
  cur, lakh,
  BAR_RADIUS, AXIS_TICK,
  Card, SectionTitle, StatCard,
  Input, Slider, Select, MonthYearPicker,
  ChartTooltip,
  CalcHeader,
  FloatingCalculator,
} from "./shared-ui";

const GRAD   = "linear-gradient(135deg, #ec4899 0%, #a855f7 100%)";
const ACCENT = "#ec4899";
const C_PUR  = "#a855f7";
const C_GRN  = "#10b981";
const C_RED  = "#ef4444";
const C_BLUE = "#38bdf8";
const C_AMB  = "#f59e0b";
const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

const ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="28" height="28">
    <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/>
    <line x1="6" y1="20" x2="6" y2="14"/><path d="M2 20h20"/>
  </svg>
);

const fmtMonth = (m, y) => `${MONTH_NAMES[m]}-${y}`;

function addPeriods(startM, startY, count, freq) {
  const step = freq==="Monthly"?1:freq==="Quarterly"?3:freq==="Half-yearly"?6:12;
  const dates = []; let m = startM, y = startY;
  for (let i = 0; i < count; i++) {
    dates.push({month:m, year:y});
    m += step; while (m >= 12) { m -= 12; y++; }
  }
  return dates;
}

function dateToDecimalYear(m, y) { return y + m/12; }

function calcXIRR(cashFlows) {
  if (!cashFlows.length) return 0;
  const base = cashFlows[0].decYear;
  const t = cashFlows.map(c => c.decYear - base);
  const npv  = r => cashFlows.reduce((s,c,i) => s + c.amount/Math.pow(1+r,t[i]), 0);
  const dnpv = r => cashFlows.reduce((s,c,i) => s - t[i]*c.amount/Math.pow(1+r,t[i]+1), 0);
  let r = 0.1;
  for (let iter = 0; iter < 200; iter++) {
    const f=npv(r), df=dnpv(r);
    if (Math.abs(df)<1e-12) break;
    const nr = r - f/df;
    if (Math.abs(nr-r)<1e-8) { r=nr; break; }
    r = Math.max(-0.999, nr);
  }
  return isFinite(r) ? r*100 : null;
}

function ReturnsCalculator({ state, setState, onBack, font="'Inter', sans-serif" }) {
  const s   = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const isMobile = useIsMobile();
  const setMY = k => v => {
    const [m,y] = v.split("-").map(Number);
    setState(p => ({ ...p, [`${k}M`]:m, [`${k}Y`]:y }));
  };

  const lastInvDate = (() => { const d=addPeriods(s.invStartM,s.invStartY,s.invCount,s.frequency); return d[d.length-1]; })();
  const lastWithDate = s.withAmount>0 && s.withCount>0
    ? (() => { const d=addPeriods(s.withStartM,s.withStartY,s.withCount,s.withFrequency); return d[d.length-1]; })()
    : null;

  const calculatedMaturityDate = (() => {
    const invDY = dateToDecimalYear(lastInvDate.month, lastInvDate.year);
    const withDY = lastWithDate ? dateToDecimalYear(lastWithDate.month, lastWithDate.year) : invDY;
    const maxDY = Math.max(invDY, withDY);
    let m = Math.floor((maxDY%1)*12)+1, y = Math.floor(maxDY);
    if (m>=12) { m=0; y++; }
    return {month:m, year:y};
  })();

  const { rows, totalInvested, totalReceived, netReturn, xirr } = useMemo(() => {
    const rows = [];
    const invDates = addPeriods(s.invStartM, s.invStartY, s.invCount, s.frequency);
    for (const d of invDates)
      rows.push({label:"Investment", month:d.month, year:d.year, amount:-s.invAmount, decYear:dateToDecimalYear(d.month,d.year)});
    if (s.withAmount>0 && s.withCount>0) {
      const wDates = addPeriods(s.withStartM, s.withStartY, s.withCount, s.withFrequency);
      for (const d of wDates)
        rows.push({label:"Withdrawal", month:d.month, year:d.year, amount:+s.withAmount, decYear:dateToDecimalYear(d.month,d.year)});
    }
    if (s.maturityAmount>0)
      rows.push({label:"Maturity", month:calculatedMaturityDate.month, year:calculatedMaturityDate.year, amount:+s.maturityAmount, decYear:dateToDecimalYear(calculatedMaturityDate.month, calculatedMaturityDate.year)});
    rows.sort((a,b) => a.decYear-b.decYear);
    let totalInvested=0, totalReceived=0, idx=0;
    const numbered = rows.map(r => {
      if (r.amount<0) totalInvested+=Math.abs(r.amount); else totalReceived+=r.amount;
      return {...r, idx:++idx, totalInvested, totalReceived};
    });
    const xirr = calcXIRR(numbered.map(r=>({amount:r.amount, decYear:r.decYear})));
    return { rows:numbered, totalInvested, totalReceived, netReturn:totalReceived-totalInvested, xirr };
  }, [s, calculatedMaturityDate]);

  const chartData = rows.map(r => ({
    label: fmtMonth(r.month, r.year),
    "Total Invested":  r.amount<0 ? Math.round(r.totalInvested) : undefined,
    "Total Received":  r.amount>=0 ? Math.round(r.totalReceived) : undefined,
    "Net Position":    Math.round(r.totalReceived-r.totalInvested),
  }));
  const barData = rows.map(r => ({
    label: fmtMonth(r.month, r.year),
    inflow:  r.amount>0 ? Math.round(r.amount) : 0,
    outflow: r.amount<0 ? Math.round(-r.amount) : 0,
  }));

  const xirrColor = xirr===null?"var(--text-secondary)":xirr>=0?C_GRN:C_RED;
  const netColor  = netReturn>=0?C_GRN:C_RED;
  const FREQ_OPTS = [["Yearly","Yearly"],["Half-yearly","Half-yearly"],["Quarterly","Quarterly"],["Monthly","Monthly"]];

  return (
    <div style={{ minHeight:"100vh", display:"flex", flexDirection:"column", background:"var(--app-bg)", fontFamily:font, color:"var(--text-primary)" }}>

      <CalcHeader
        onBack={onBack} icon={ICON}
        title="Returns Calculator"
        subtitle="XIRR · Absolute & Annualised Returns"
        grad={GRAD}
        stats={[
          ["XIRR",            xirr!==null?`${xirr.toFixed(2)}%`:"—", xirrColor],
          ["Total Invested",  lakh(totalInvested),                    ACCENT],
          ["Net Return",      lakh(netReturn),                        netColor],
        ]}
      />

      <div style={{ maxWidth:1060, margin:"0 auto", padding:isMobile?"16px 16px 40px":"22px 24px 48px", flex:1, display:"flex", flexDirection:"column", width:"100%" }}>

        <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"360px 1fr", gap:20, marginBottom:20 }}>
          {/* Inputs */}
          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
            <Card>
              <SectionTitle accent={ACCENT}>💸 Investment (Outflow)</SectionTitle>
              <Input label="Periodic Investment Amount" value={s.invAmount} onChange={set("invAmount")} accent={ACCENT} />
              <MonthYearPicker label="Start Date" value={`${s.invStartM}-${s.invStartY}`} onChange={setMY("invStart")} accent={ACCENT} yearCount={31} />
              <Slider label="No. of Payments" value={s.invCount} onChange={set("invCount")} min={1} max={50} step={1} suffix="" accent={ACCENT} />
              <Select label="Frequency" value={s.frequency} onChange={set("frequency")} options={FREQ_OPTS} accent={ACCENT} />
              <div style={{ background:"rgba(236,72,153,0.07)", border:"1px solid rgba(236,72,153,0.18)", borderRadius:9, padding:"10px 13px", fontSize:12 }}>
                <span style={{ color:"var(--text-secondary)" }}>Last payment: </span>
                <span style={{ color:ACCENT, fontWeight:700 }}>{fmtMonth(lastInvDate.month, lastInvDate.year)}</span>
                <span style={{ color:"var(--text-faint)", marginLeft:12 }}>Total: </span>
                <span style={{ color:"var(--text-primary)", fontWeight:700 }}>{lakh(s.invAmount * s.invCount)}</span>
              </div>
            </Card>
            <Card>
              <SectionTitle accent={ACCENT}>💰 Withdrawal (Inflow)</SectionTitle>
              <Input label="Periodic Withdrawal Amount" value={s.withAmount} onChange={set("withAmount")} hint="0 = no withdrawals" accent={ACCENT} />
              <MonthYearPicker label="Start Date" value={`${s.withStartM}-${s.withStartY}`} onChange={setMY("withStart")} accent={ACCENT} yearCount={31} />
              <Slider label="No. of Withdrawals" value={s.withCount} onChange={set("withCount")} min={0} max={50} step={1} suffix="" accent={ACCENT} />
              <Select label="Frequency" value={s.withFrequency} onChange={set("withFrequency")} options={FREQ_OPTS} accent={ACCENT} />
              {s.withAmount>0 && s.withCount>0 && lastWithDate && (
                <div style={{ background:"rgba(16,185,129,0.07)", border:"1px solid rgba(16,185,129,0.18)", borderRadius:9, padding:"10px 13px", fontSize:12 }}>
                  <span style={{ color:"var(--text-secondary)" }}>Last withdrawal: </span>
                  <span style={{ color:C_GRN, fontWeight:700 }}>{fmtMonth(lastWithDate.month, lastWithDate.year)}</span>
                  <span style={{ color:"var(--text-faint)", marginLeft:12 }}>Total: </span>
                  <span style={{ color:"var(--text-primary)", fontWeight:700 }}>{lakh(s.withAmount * s.withCount)}</span>
                </div>
              )}
            </Card>
            <Card>
              <SectionTitle accent={ACCENT}>🏁 Maturity / Final Value</SectionTitle>
              <Input label="Maturity / Final Amount" value={s.maturityAmount} onChange={set("maturityAmount")} accent={ACCENT} />
              <div style={{ background:"rgba(245,158,11,0.07)", border:"1px solid rgba(245,158,11,0.18)", borderRadius:9, padding:"10px 13px", fontSize:12 }}>
                <span style={{ color:"var(--text-secondary)" }}>Auto-calculated date: </span>
                <span style={{ color:C_AMB, fontWeight:700 }}>{fmtMonth(calculatedMaturityDate.month, calculatedMaturityDate.year)}</span>
              </div>
            </Card>
          </div>

          {/* Stats */}
          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
            {/* XIRR hero */}
            <div style={{ background:"rgba(236,72,153,0.08)", border:"1px solid rgba(236,72,153,0.25)", borderRadius:16, padding:"22px 24px", textAlign:"center" }}>
              <div style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, textTransform:"uppercase", letterSpacing:1, marginBottom:6 }}>XIRR — Extended Internal Rate of Return</div>
              <div style={{ fontSize:52, fontWeight:900, background:GRAD, WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent", lineHeight:1.1 }}>
                {xirr!==null?`${xirr.toFixed(2)}%`:"N/A"}
              </div>
              <div style={{ color:"var(--text-muted)", fontSize:12, marginTop:8 }}>Annualised return accounting for exact timing of all cash flows</div>
            </div>

            <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:12 }}>
              <StatCard icon="📥" label="Total Invested"   value={lakh(totalInvested)}  col={ACCENT}   bg="rgba(236,72,153,0.08)" border="rgba(236,72,153,0.25)" sub={`${s.invCount} payments`} />
              <StatCard icon="📤" label="Total Received"   value={lakh(totalReceived)}  col={C_GRN}    bg="rgba(16,185,129,0.08)" border="rgba(16,185,129,0.25)" />
              <StatCard icon="📊" label="Net Return"       value={lakh(netReturn)}      col={netColor} bg={netReturn>=0?"rgba(16,185,129,0.08)":"rgba(239,68,68,0.08)"} border={netReturn>=0?"rgba(16,185,129,0.25)":"rgba(239,68,68,0.25)"} />
              <StatCard icon="📅" label="Total Cash Flows" value={rows.length}          col={C_BLUE}   bg="rgba(56,189,248,0.08)"  border="rgba(56,189,248,0.25)" sub={`${s.invCount} in · ${rows.length-s.invCount} out`} />
            </div>

            <Card>
              <SectionTitle accent={ACCENT}>Timeline Summary</SectionTitle>
              {[
                ["First investment", fmtMonth(s.invStartM,  s.invStartY),                     ACCENT],
                ["Last payment",     fmtMonth(lastInvDate.month, lastInvDate.year),            C_PUR],
                ...(lastWithDate ? [
                  ["First withdrawal", fmtMonth(s.withStartM, s.withStartY), C_GRN],
                  ["Last withdrawal",  fmtMonth(lastWithDate.month, lastWithDate.year), C_GRN],
                ] : []),
                ["Maturity date", fmtMonth(calculatedMaturityDate.month, calculatedMaturityDate.year), C_AMB],
              ].map(([lbl,val,col])=>(
                <div key={lbl} className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", padding:"8px 0", borderBottom:"1px solid var(--row-border)" }}>
                  <span style={{ color:"var(--text-secondary)", fontSize:13 }}>{lbl}</span>
                  <span style={{ color:col, fontWeight:700, fontSize:13 }}>{val}</span>
                </div>
              ))}
            </Card>
          </div>
        </div>

        {/* Cash flow bar chart */}
        <Card style={{ marginBottom:18 }}>
          <SectionTitle accent={ACCENT}>Cash Flow Timeline</SectionTitle>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={barData} margin={{ top:5, right:10, left:0, bottom:0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="label" tick={{ ...AXIS_TICK, fontSize:9 }} interval="preserveStartEnd" />
              <YAxis tickFormatter={v=>lakh(v)} tick={{ ...AXIS_TICK, fontSize:9 }} width={75} />
              <Tooltip content={<ChartTooltip />} />
              <Legend formatter={v=><span style={{ color:"var(--text-secondary)", fontSize:11 }}>{v}</span>} />
              <Bar dataKey="outflow" name="Investment (out)" fill={ACCENT} radius={BAR_RADIUS} opacity={0.9} />
              <Bar dataKey="inflow"  name="Receipt (in)"    fill={C_GRN}  radius={BAR_RADIUS} opacity={0.9} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        {/* Net position area chart */}
        <Card style={{ marginBottom:18 }}>
          <SectionTitle accent={ACCENT}>Cumulative Net Position</SectionTitle>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={chartData} margin={{ top:5, right:10, left:0, bottom:0 }}>
              <defs>
                <linearGradient id="rNet" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={ACCENT} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={ACCENT} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="label" tick={{ ...AXIS_TICK, fontSize:9 }} interval="preserveStartEnd" />
              <YAxis tickFormatter={v=>lakh(v)} tick={{ ...AXIS_TICK, fontSize:9 }} width={75} />
              <Tooltip content={<ChartTooltip />} />
              <ReferenceLine y={0} stroke="var(--refline-stroke)" strokeDasharray="4 3" />
              <Area type="monotone" dataKey="Net Position" stroke={ACCENT} strokeWidth={2.5} fill="url(#rNet)" />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        {/* Full cash flow table */}
        <Card>
          <SectionTitle accent={ACCENT}>Full Cash Flow Schedule</SectionTitle>
          <div style={{ overflowX:"auto" }}>
            <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
              <thead>
                <tr>{["#","Date","Type","Amount","Total Invested","Total Received","Net Position"].map(h=>(
                  <th key={h} style={{ padding:"10px 13px", textAlign:"right", color:"var(--text-muted)", fontWeight:700, fontSize:11, letterSpacing:0.4, textTransform:"uppercase", borderBottom:"1px solid var(--chip-bg)", whiteSpace:"nowrap" }}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {rows.map((row,i)=>{
                  const isInv=row.label==="Investment", isMat=row.label==="Maturity";
                  const amtCol=isInv?ACCENT:C_GRN;
                  const net=row.totalReceived-row.totalInvested;
                  return (
                    <tr key={i} style={{ background:isMat?"rgba(245,158,11,0.05)":i%2===0?"var(--row-stripe)":"transparent" }}>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:"var(--text-muted)", fontWeight:700 }}>{row.idx}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:"var(--text-secondary)" }}>{fmtMonth(row.month,row.year)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right" }}>
                        <span style={{ background:isInv?"rgba(236,72,153,0.12)":isMat?"rgba(245,158,11,0.12)":"rgba(16,185,129,0.12)", color:isInv?ACCENT:isMat?C_AMB:C_GRN, fontSize:11, fontWeight:700, padding:"2px 8px", borderRadius:999 }}>{row.label}</span>
                      </td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:amtCol, fontWeight:700 }}>{cur(row.amount)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:"var(--text-secondary)" }}>{lakh(row.totalInvested)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:C_GRN }}>{lakh(row.totalReceived)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:net>=0?C_GRN:C_RED, fontWeight:isMat?700:400 }}>{lakh(net)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{ borderTop:"2px solid var(--input-border)" }}>
                  <td colSpan={3} style={{ padding:"10px 13px", color:"var(--text-muted)", fontSize:12 }}>
                    XIRR: <span style={{ color:xirrColor, fontWeight:800 }}>{xirr!==null?`${xirr.toFixed(2)}%`:"N/A"}</span>
                  </td>
                  <td />
                  <td style={{ padding:"10px 13px", textAlign:"right", color:ACCENT, fontWeight:700 }}>{lakh(totalInvested)}</td>
                  <td style={{ padding:"10px 13px", textAlign:"right", color:C_GRN,  fontWeight:700 }}>{lakh(totalReceived)}</td>
                  <td style={{ padding:"10px 13px", textAlign:"right", color:netColor, fontWeight:800, fontSize:14 }}>{lakh(netReturn)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      </div>

      <FloatingCalculator grad={GRAD} primary={ACCENT} shadow="rgba(236,72,153,0.45)" />
    </div>
  );
}

export default ReturnsCalculator;
