// ─────────────────────────────────────────────────────────────────────────────
// RETURNS / XIRR CALCULATOR  •  Absolute & Annualised Returns
// ─────────────────────────────────────────────────────────────────────────────

import { useCalcResult } from "./api";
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
  ChartTooltip, FieldHelp,
  CalcHeader,
  CalcStatusBar,
  FloatingCalculator,
  FloatingAddToDashboard,
} from "./shared-ui";
import { HELP } from "./help-content";

const GRAD   = "var(--accent-primary)";
const ACCENT = "var(--accent-primary)";
const C_PUR  = "var(--color-green)";
const C_GRN  = "var(--color-green)";
const C_RED  = "var(--accent-danger)";
const C_BLUE = "var(--color-cyan)";
const C_AMB  = "var(--color-orange)";
const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

const ICON = (
  <img src="/favicon.png" alt="FinCalc" style={{ width: 24, height: 24, display: "block" }} />
);

const fmtMonth = (m, y) => `${MONTH_NAMES[m]}-${y}`;

// ── Default returns result shape ─────────────────────────────────────────────────
const DEFAULT_RETURNS_RESULT = {
  rows: [], totalInvested: 0, totalReceived: 0, netReturn: 0,
  xirr: null, calculatedMaturityDate: { month: 0, year: new Date().getFullYear() },
};

const POLICY_TYPE_OPTS = [["endowment","Endowment / Money-back"],["ulip","ULIP"],["term","Term Insurance"],["fd_bond","FD / Bond"]];

function ReturnsCalculator({ state, setState, onBack, font, lightMode, setLightMode, onAddToDashboard, isEditing = false }) {
  const s   = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const isMobile = useIsMobile();
  const setMY = k => v => {
    const [m,y] = v.split("-").map(Number);
    setState(p => ({ ...p, [`${k}M`]:m, [`${k}Y`]:y }));
  };

const { result, loading, error } = useCalcResult("/api/calc/returns", s, DEFAULT_RETURNS_RESULT);
  const { rows, totalInvested, totalReceived, netReturn, xirr, calculatedMaturityDate } = result;

  const freqMonths = f => ({ Monthly: 1, Quarterly: 3, "Half-yearly": 6, Yearly: 12 }[f] ?? 1);
  const addMonths = (m, y, count) => {
    const total = m + count;
    return { month: ((total % 12) + 12) % 12, year: y + Math.floor(total / 12) };
  };
  const lastInvDate  = addMonths(s.invStartM,  s.invStartY,  (s.invCount  - 1) * freqMonths(s.frequency));
  const lastWithDate = s.withCount > 0
    ? addMonths(s.withStartM, s.withStartY, (s.withCount - 1) * freqMonths(s.withFrequency))
    : null;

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
    <div style={{ minHeight:"100vh", display:"flex", flexDirection:"column", background:"var(--app-bg)", color:"var(--text-primary)" }}>

      <CalcHeader
        onBack={onBack} icon={ICON}
        title="Returns Calculator"
        subtitle="XIRR"
        grad={GRAD}
        helpContent={HELP.returns} accent={ACCENT}
        lightMode={lightMode} setLightMode={setLightMode}
        stats={[
          ["XIRR",            xirr!==null?`${xirr.toFixed(2)}%`:"—", xirrColor],
          ["Total Invested",  lakh(totalInvested),                    ACCENT],
          ["Net Return",      lakh(netReturn),                        netColor],
        ]}
      />

      <CalcStatusBar loading={loading} error={error} />

      <div style={{ maxWidth:1060, margin:"0 auto", padding:isMobile?"16px 16px 40px":"22px 24px 48px", flex:1, display:"flex", flexDirection:"column", width:"100%" }}>

        <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 260px", gap:20, marginBottom:20 }}>
          {/* Inputs */}
          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
            <Card>
              <SectionTitle accent={ACCENT}>Investment (Outflow)</SectionTitle>
              <Input label="Periodic Investment Amount" value={s.invAmount} onChange={set("invAmount")} accent={ACCENT} tip="Amount invested per instalment — premium, SIP amount, or any recurring investment." />
              <MonthYearPicker label="Start Date" value={`${s.invStartM}-${s.invStartY}`} onChange={setMY("invStart")} accent={ACCENT} yearCount={31} />
              <Slider label="No. of Payments" value={s.invCount} onChange={set("invCount")} min={1} max={50} step={1} suffix="" accent={ACCENT} tip="Total number of equal investments made over the policy or scheme tenure." />
              <Select label="Frequency" value={s.frequency} onChange={set("frequency")} options={FREQ_OPTS} accent={ACCENT} />
              <div style={{ background:"rgba(var(--color-pink-rgb),0.07)", border:"1px solid rgba(var(--color-pink-rgb),0.18)", borderRadius: "var(--radius-md)", padding:"10px 13px", fontSize: "var(--fs-subtext)" }}>
                <span style={{ color:"var(--text-secondary)" }}>Last payment: </span>
                <span style={{ color:ACCENT, fontWeight: "var(--fw-bold)" }}>{fmtMonth(lastInvDate.month, lastInvDate.year)}</span>
                <span style={{ color:"var(--text-faint)", marginLeft:12 }}>Total: </span>
                <span style={{ color:"var(--text-primary)", fontWeight: "var(--fw-bold)" }}>{lakh(s.invAmount * s.invCount)}</span>
              </div>
            </Card>
            <Card>
              <SectionTitle accent={ACCENT}>Withdrawal (Inflow)</SectionTitle>
              <Input label="Periodic Withdrawal Amount" value={s.withAmount} onChange={set("withAmount")} hint="0 = no withdrawals" accent={ACCENT} />
              <MonthYearPicker label="Start Date" value={`${s.withStartM}-${s.withStartY}`} onChange={setMY("withStart")} accent={ACCENT} yearCount={31} />
              <Slider label="No. of Withdrawals" value={s.withCount} onChange={set("withCount")} min={0} max={50} step={1} suffix="" accent={ACCENT} />
              <Select label="Frequency" value={s.withFrequency} onChange={set("withFrequency")} options={FREQ_OPTS} accent={ACCENT} />
              {s.withAmount>0 && s.withCount>0 && lastWithDate && (
                <div style={{ background:"rgba(var(--accent-primary-rgb),0.07)", border:"1px solid rgba(var(--accent-primary-rgb),0.18)", borderRadius: "var(--radius-md)", padding:"10px 13px", fontSize: "var(--fs-subtext)" }}>
                  <span style={{ color:"var(--text-secondary)" }}>Last withdrawal: </span>
                  <span style={{ color:C_GRN, fontWeight: "var(--fw-bold)" }}>{fmtMonth(lastWithDate.month, lastWithDate.year)}</span>
                  <span style={{ color:"var(--text-faint)", marginLeft:12 }}>Total: </span>
                  <span style={{ color:"var(--text-primary)", fontWeight: "var(--fw-bold)" }}>{lakh(s.withAmount * s.withCount)}</span>
                </div>
              )}
            </Card>
            <Card>
              <SectionTitle accent={ACCENT}>Maturity / Final Value</SectionTitle>
              <Select label="Investment Type" value={s.policyType ?? "endowment"} onChange={set("policyType")} options={POLICY_TYPE_OPTS} accent={ACCENT} />
              <Input label="Maturity / Final Amount" value={s.maturityAmount} onChange={set("maturityAmount")} accent={ACCENT} tip="Final value of the investment: maturity amount, fund corpus, surrender value, or final withdrawal proceeds." />
              <div style={{ background:"rgba(var(--color-orange-rgb),0.07)", border:"1px solid rgba(var(--color-orange-rgb),0.18)", borderRadius: "var(--radius-md)", padding:"10px 13px", fontSize: "var(--fs-subtext)" }}>
                <span style={{ color:"var(--text-secondary)" }}>Auto-calculated date: </span>
                <span style={{ color:C_AMB, fontWeight: "var(--fw-bold)" }}>{fmtMonth(calculatedMaturityDate.month, calculatedMaturityDate.year)}</span>
              </div>
            </Card>
          </div>

          {/* Stats */}
          <div style={{ display:"flex", flexDirection:"column", gap:14, height:"100%" }}>
            <div style={{ background:"rgba(var(--color-teal-rgb),0.08)", border:"1px solid rgba(var(--color-pink-rgb),0.25)", borderRadius: "var(--radius-md)", padding:"22px 24px", textAlign:"center" }}>
              <div style={{ color:"var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform:"uppercase", letterSpacing:1, marginBottom:6 }}>XIRR — Extended Internal Rate of Return</div>
              <div style={{ fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)", color:GRAD, lineHeight:1.1 }}>
                {xirr!==null?`${xirr.toFixed(2)}%`:"N/A"}
              </div>
              <div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop:8 }}>Annualised return accounting for exact timing of all cash flows</div>
            </div>

            <div style={{ display:"grid", gridTemplateColumns:"1fr", gridAutoRows:"1fr", gap:10, alignSelf:"stretch", flex:1 }}>
              <StatCard label="Total Invested"   value={lakh(totalInvested)}  col={ACCENT}   bg="rgba(var(--color-teal-rgb),0.08)" border="rgba(var(--color-teal-rgb),0.25)" sub={`${s.invCount} payments`} />
              <StatCard label="Total Received"   value={lakh(totalReceived)}  col={C_GRN}    bg="rgba(var(--accent-primary-rgb),0.08)" border="rgba(var(--accent-primary-rgb),0.25)" />
              <StatCard label="Net Return"       value={lakh(netReturn)}      col={netColor} bg={netReturn>=0?"rgba(var(--accent-primary-rgb),0.08)":"rgba(var(--accent-danger-rgb),0.08)"} border={netReturn>=0?"rgba(var(--accent-primary-rgb),0.25)":"rgba(var(--accent-danger-rgb),0.25)"} />
              <StatCard label="Total Cash Flows" value={rows.length}          col={C_BLUE}   bg="rgba(var(--color-cyan-rgb),0.08)"  border="rgba(var(--color-cyan-rgb),0.25)" sub={`${s.invCount} in · ${rows.length-s.invCount} out`} />
            </div>

            <Card>
              <SectionTitle accent={ACCENT}>Timeline Summary</SectionTitle>
              {[
                ["First investment", fmtMonth(s.invStartM,  s.invStartY),                     ACCENT],
                ["Last payment",     fmtMonth(lastInvDate.month, lastInvDate.year),            C_PUR],
                ...(lastWithDate && s.withAmount > 0 ? [
                  ["First withdrawal", fmtMonth(s.withStartM, s.withStartY), C_GRN],
                  ["Last withdrawal",  fmtMonth(lastWithDate.month, lastWithDate.year), C_GRN],
                ] : []),
                ["Maturity date", fmtMonth(calculatedMaturityDate.month, calculatedMaturityDate.year), C_AMB],
              ].map(([lbl,val,col])=>(
                <div key={lbl} className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", padding:"8px 0", borderBottom:"1px solid var(--row-border)" }}>
                  <span style={{ color:"var(--text-secondary)", fontSize: "var(--fs-text)" }}>{lbl}</span>
                  <span style={{ color:col, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{val}</span>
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
              <XAxis dataKey="label" tick={{ ...AXIS_TICK, fontSize: "var(--fs-subtext)" }} interval="preserveStartEnd" />
              <YAxis tickFormatter={v=>lakh(v)} tick={{ ...AXIS_TICK, fontSize: "var(--fs-subtext)" }} width={75} />
              <Tooltip content={<ChartTooltip />} />
              <Legend formatter={v=><span style={{ color:"var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>{v}</span>} />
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
              <XAxis dataKey="label" tick={{ ...AXIS_TICK, fontSize: "var(--fs-subtext)" }} interval="preserveStartEnd" />
              <YAxis tickFormatter={v=>lakh(v)} tick={{ ...AXIS_TICK, fontSize: "var(--fs-subtext)" }} width={75} />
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
            <table style={{ width:"100%", borderCollapse:"collapse", fontSize: "var(--fs-text)" }}>
              <thead>
                <tr>{["#","Date","Type","Amount","Total Invested","Total Received","Net Position"].map(h=>(
                  <th key={h} style={{ padding:"10px 13px", textAlign:"right", color:"var(--text-muted)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", letterSpacing:0.4, textTransform:"uppercase", borderBottom:"1px solid var(--chip-bg)", whiteSpace:"nowrap" }}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {rows.map((row,i)=>{
                  const isInv=row.label==="Investment", isMat=row.label==="Maturity";
                  const amtCol=isInv?ACCENT:C_GRN;
                  const net=row.totalReceived-row.totalInvested;
                  return (
                    <tr key={i} style={{ background:isMat?"rgba(var(--color-orange-rgb),0.05)":i%2===0?"var(--row-stripe)":"transparent" }}>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:"var(--text-muted)", fontWeight: "var(--fw-bold)" }}>{row.idx}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:"var(--text-secondary)" }}>{fmtMonth(row.month,row.year)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right" }}>
                        <span style={{ background:isInv?"rgba(var(--color-pink-rgb),0.12)":isMat?"rgba(var(--color-orange-rgb),0.12)":"rgba(var(--accent-primary-rgb),0.12)", color:isInv?ACCENT:isMat?C_AMB:C_GRN, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding:"2px 8px", borderRadius:"var(--radius-full)" }}>{row.label}</span>
                      </td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:amtCol, fontWeight: "var(--fw-bold)" }}>{cur(row.amount)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:"var(--text-secondary)" }}>{lakh(row.totalInvested)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:C_GRN }}>{lakh(row.totalReceived)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:net>=0?C_GRN:C_RED, fontWeight:isMat?"var(--fw-bold)":"var(--fw-normal)" }}>{lakh(net)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{ borderTop:"2px solid var(--input-border)" }}>
                  <td colSpan={3} style={{ padding:"10px 13px", color:"var(--text-muted)", fontSize: "var(--fs-subtext)" }}>
                    XIRR: <span style={{ color:xirrColor, fontWeight: "var(--fw-bold)" }}>{xirr!==null?`${xirr.toFixed(2)}%`:"N/A"}</span>
                  </td>
                  <td />
                  <td style={{ padding:"10px 13px", textAlign:"right", color:ACCENT, fontWeight: "var(--fw-bold)" }}>{lakh(totalInvested)}</td>
                  <td style={{ padding:"10px 13px", textAlign:"right", color:C_GRN,  fontWeight: "var(--fw-bold)" }}>{lakh(totalReceived)}</td>
                  <td style={{ padding:"10px 13px", textAlign:"right", color:netColor, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{lakh(netReturn)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      </div>

      <FloatingCalculator grad={GRAD} primary={ACCENT} shadow="rgba(var(--color-teal-rgb),0.3)" />
      <FloatingAddToDashboard
        onPin={onAddToDashboard === undefined ? undefined : typeof onAddToDashboard !== "function" ? onAddToDashboard : () => onAddToDashboard({ ...state })}
        isEditing={isEditing}
        grad={GRAD}
        shadow="rgba(var(--color-teal-rgb),0.3)"
      />
    </div>
  );
}

export default ReturnsCalculator;
