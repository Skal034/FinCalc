// ─────────────────────────────────────────────────────────────────────────────
// LOAN & EMI CALCULATOR  •  Amortisation Schedule
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useMemo } from "react";
import { useIsMobile } from "./use-mobile";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell,
} from "recharts";
import {
  cur, lakh,
  BAR_RADIUS, AXIS_TICK,
  Card, SectionTitle, StatCard,
  Input, Slider, MonthYearPicker,
  SimpleTooltip, ChartTooltip,
  CalcHeader,
  FloatingCalculator,
} from "./shared-ui";

const GRAD   = "linear-gradient(135deg, #ef4444 0%, #f43f5e 100%)";
const ACCENT = "#ef4444";
const C_ORG  = "#f97316";
const C_AMB  = "#f59e0b";
const C_GRN  = "#10b981";
const C_BLUE = "#38bdf8";
const C_PUR  = "#8b5cf6";
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const LOAN_PIE_COLORS = [C_BLUE, C_ORG];

const ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="28" height="28">
    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>
  </svg>
);

function monthLabel(startMonth, startYear, offset) {
  const d = new Date(startYear, startMonth + offset);
  return `${MONTHS[d.getMonth()]}-${d.getFullYear()}`;
}

function calcEMI(s) {
  const r   = s.annualRate / 100 / 12;
  const n   = s.years * 12;
  const emi = r===0 ? s.loanAmount/n : s.loanAmount*r*Math.pow(1+r,n)/(Math.pow(1+r,n)-1);
  let balance = s.loanAmount;
  const rows = [];
  const [sm, sy] = s.startDate.split("-").map(Number);
  for (let i = 1; i <= n; i++) {
    const interest  = balance * r;
    const principal = emi - interest;
    balance = Math.max(0, balance - principal);
    rows.push({ emi:i, monthEmi:emi, startVal:i===1?s.loanAmount:rows[i-2].remaining,
      principal, interest, remaining:balance, month:monthLabel(sm,sy,i-1) });
  }
  const totalPaid = emi*n, totalInterest = totalPaid - s.loanAmount;
  const yearly = [];
  for (let y = 1; y <= s.years; y++) {
    const slice = rows.slice((y-1)*12, y*12);
    yearly.push({ year:y,
      principal: Math.round(slice.reduce((a,r)=>a+r.principal,0)),
      interest:  Math.round(slice.reduce((a,r)=>a+r.interest, 0)),
      balance:   Math.round(slice[slice.length-1].remaining) });
  }
  return { emi, rows, totalPaid, totalInterest, paidOffMonth:rows[rows.length-1].month, yearly };
}

function LoanCalculator({ state, setState, onBack, font="'Inter', sans-serif" }) {
  const s   = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const isMobile = useIsMobile();
  const { emi, rows, totalPaid, totalInterest, paidOffMonth, yearly } = useMemo(() => calcEMI(s), [s]);
  const [activePage, setActivePage] = useState(1);
  const PAGE = 12, totalPages = Math.ceil(rows.length/PAGE);
  const pageRows = rows.slice((activePage-1)*PAGE, activePage*PAGE);
  const interestPct = totalPaid>0 ? (totalInterest/totalPaid*100).toFixed(1) : 0;
  const pieData = [{name:"Principal",value:Math.round(s.loanAmount)},{name:"Interest",value:Math.round(totalInterest)}];

  return (
    <div style={{ minHeight:"100vh", display:"flex", flexDirection:"column", background:"var(--app-bg)", fontFamily:font, color:"var(--text-primary)" }}>

      <CalcHeader
        onBack={onBack} icon={ICON}
        title="Loan & EMI Calculator"
        subtitle={`Amortisation Schedule · ${s.years*12} EMIs`}
        grad={GRAD}
        stats={[
          ["Monthly EMI",    cur(emi),            ACCENT],
          ["Total Paid",     lakh(totalPaid),      C_AMB],
          ["Total Interest", lakh(totalInterest),  C_ORG],
        ]}
      />

      <div style={{ maxWidth:1060, margin:"0 auto", padding:isMobile?"16px 16px 40px":"22px 24px 48px", flex:1, display:"flex", flexDirection:"column", width:"100%" }}>

        {/* Inputs + stats */}
        <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"320px 1fr", gap:20, marginBottom:20 }}>
          <Card>
            <SectionTitle accent={ACCENT}>Loan Details</SectionTitle>
            <Input label="Loan Amount"          value={s.loanAmount} onChange={set("loanAmount")} accent={ACCENT} />
            <Slider label="Duration"            value={s.years}      onChange={set("years")}      min={1} max={30} step={1}   suffix=" yrs" accent={ACCENT} />
            <Slider label="Annual Interest Rate" value={s.annualRate} onChange={set("annualRate")} min={1} max={30} step={0.1} suffix="%" accent={ACCENT} />
            <MonthYearPicker label="Starting Month" value={s.startDate} onChange={set("startDate")} accent={ACCENT} />
            <div style={{ background:"rgba(239,68,68,0.08)", border:"1px solid rgba(239,68,68,0.2)", borderRadius:10, padding:"14px", marginTop:4 }}>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                <div>
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:600, marginBottom:3 }}>Monthly EMI</div>
                  <div style={{ color:ACCENT, fontWeight:800, fontSize:18 }}>{cur(emi)}</div>
                </div>
                <div>
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:600, marginBottom:3 }}>Paid Off By</div>
                  <div style={{ color:C_GRN, fontWeight:800, fontSize:16 }}>{paidOffMonth}</div>
                </div>
              </div>
            </div>
          </Card>

          <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:14, alignContent:"start" }}>
            <StatCard icon="💳" label="Monthly EMI"        value={cur(emi)}            col={ACCENT}  bg="rgba(239,68,68,0.08)"  border="rgba(239,68,68,0.25)" />
            <StatCard icon="💰" label="Total Amount Paid"  value={lakh(totalPaid)}     col={C_AMB}   bg="rgba(245,158,11,0.08)" border="rgba(245,158,11,0.25)" />
            <StatCard icon="📊" label="Total Interest"     value={lakh(totalInterest)} col={C_ORG}   bg="rgba(249,115,22,0.08)" border="rgba(249,115,22,0.25)" sub={`${interestPct}% of total payment`} />
            <StatCard icon="🏠" label="Principal Amount"   value={lakh(s.loanAmount)}  col={C_BLUE}  bg="rgba(56,189,248,0.08)" border="rgba(56,189,248,0.25)" />
            <StatCard icon="📅" label="Loan Duration"      value={`${s.years} yrs · ${s.years*12} EMIs`} col={C_PUR} bg="rgba(139,92,246,0.08)" border="rgba(139,92,246,0.25)" />
            <StatCard icon="✅" label="Paid Off By"        value={paidOffMonth}        col={C_GRN}   bg="rgba(16,185,129,0.08)" border="rgba(16,185,129,0.25)" />
          </div>
        </div>

        {/* Charts row */}
        <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:20, marginBottom:20 }}>
          <Card>
            <SectionTitle accent={ACCENT}>Outstanding Balance Over Time</SectionTitle>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={yearly} margin={{ top:5, right:10, left:0, bottom:0 }}>
                <defs>
                  <linearGradient id="lBal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={ACCENT} stopOpacity={0.4} />
                    <stop offset="95%" stopColor={ACCENT} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
                <XAxis dataKey="year" tick={AXIS_TICK} label={{ value:"Year", fill:"var(--text-muted)", fontSize:10, position:"insideBottom", offset:-2 }} />
                <YAxis tickFormatter={v=>lakh(v)} tick={AXIS_TICK} width={80} />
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
                  {pieData.map((_,i)=><Cell key={i} fill={LOAN_PIE_COLORS[i]} />)}
                </Pie>
                <Tooltip content={<SimpleTooltip />} />
                <Legend wrapperStyle={{ paddingTop:10 }} formatter={v=><span style={{ color:"var(--text-secondary)", fontSize:11 }}>{v}</span>} />
              </PieChart>
            </ResponsiveContainer>
          </Card>
        </div>

        {/* Bar chart */}
        <Card style={{ marginBottom:20 }}>
          <SectionTitle accent={ACCENT}>Yearly Principal vs Interest Paid</SectionTitle>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={yearly} margin={{ top:5, right:20, left:10, bottom:0 }} barCategoryGap="25%">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="year" tick={AXIS_TICK} />
              <YAxis tickFormatter={v=>lakh(v)} tick={AXIS_TICK} width={80} />
              <Tooltip content={<ChartTooltip labelPrefix="Year" />} />
              <Legend formatter={v=><span style={{ color:"var(--text-secondary)", fontSize:12 }}>{v}</span>} />
              <Bar dataKey="principal" name="Principal" fill={C_BLUE} radius={BAR_RADIUS} opacity={0.9} stackId="a" />
              <Bar dataKey="interest"  name="Interest"  fill={C_ORG}  radius={BAR_RADIUS} opacity={0.9} stackId="a" />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        {/* EMI table */}
        <Card>
          <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16, flexWrap:"wrap", gap:10 }}>
            <SectionTitle accent={ACCENT}>Full Amortisation Schedule</SectionTitle>
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <button onClick={()=>setActivePage(p=>Math.max(1,p-1))} disabled={activePage===1}
                style={{ background:"var(--input-bg)", border:"1px solid var(--input-border)", borderRadius:8, color:activePage===1?"var(--text-disabled)":"var(--text-secondary)", padding:"6px 14px", cursor:activePage===1?"not-allowed":"pointer", fontWeight:700, fontSize:13 }}>‹</button>
              <span style={{ color:"var(--text-muted)", fontSize:12, fontWeight:600 }}>Year {activePage} of {totalPages}</span>
              <button onClick={()=>setActivePage(p=>Math.min(totalPages,p+1))} disabled={activePage===totalPages}
                style={{ background:"var(--input-bg)", border:"1px solid var(--input-border)", borderRadius:8, color:activePage===totalPages?"var(--text-disabled)":"var(--text-secondary)", padding:"6px 14px", cursor:activePage===totalPages?"not-allowed":"pointer", fontWeight:700, fontSize:13 }}>›</button>
            </div>
          </div>
          <div style={{ overflowX:"auto" }}>
            <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
              <thead>
                <tr>{["EMI #","Month","Monthly EMI","Opening Balance","Principal","Interest","Remaining Balance"].map(h=>(
                  <th key={h} style={{ padding:"10px 12px", textAlign:"right", color:"var(--text-muted)", fontWeight:700, fontSize:11, letterSpacing:0.4, textTransform:"uppercase", borderBottom:"1px solid var(--chip-bg)", whiteSpace:"nowrap" }}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {pageRows.map((row,i)=>(
                  <tr key={row.emi} style={{ background:i%2===0?"var(--row-stripe)":"transparent" }}>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:"var(--text-muted)", fontWeight:700 }}>{row.emi}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:"var(--text-secondary)" }}>{row.month}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:"var(--text-primary)" }}>{cur(row.monthEmi)}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:"var(--text-muted)" }}>{lakh(row.startVal)}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:C_BLUE, fontWeight:600 }}>{cur(row.principal)}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:C_ORG }}>{cur(row.interest)}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:ACCENT, fontWeight:600 }}>{lakh(row.remaining)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop:"2px solid var(--input-border)" }}>
                  <td colSpan={4} style={{ padding:"10px 12px", color:"var(--text-muted)", fontSize:12 }}>
                    Page {activePage} · EMIs {(activePage-1)*PAGE+1}–{Math.min(activePage*PAGE, rows.length)} of {rows.length}
                  </td>
                  <td style={{ padding:"10px 12px", textAlign:"right", color:C_BLUE, fontWeight:700 }}>{lakh(pageRows.reduce((a,r)=>a+r.principal,0))}</td>
                  <td style={{ padding:"10px 12px", textAlign:"right", color:C_ORG,  fontWeight:700 }}>{lakh(pageRows.reduce((a,r)=>a+r.interest,0))}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      </div>

      <FloatingCalculator grad={GRAD} primary={ACCENT} shadow="rgba(239,68,68,0.45)" />
    </div>
  );
}

export default LoanCalculator;
