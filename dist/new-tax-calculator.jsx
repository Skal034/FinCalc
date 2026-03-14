// ─────────────────────────────────────────────────────────────────────────────
// NEW TAX REGIME SALARY CALCULATOR  •  FY 2025–26
// ─────────────────────────────────────────────────────────────────────────────

import { useMemo, useState } from "react";
import { useIsMobile } from "./use-mobile";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend,
} from "recharts";
import {
  cur, lakh,
  PIE_COLORS, BAR_RADIUS, CHART_HEIGHT, AXIS_TICK, yFmt,
  Card, SectionTitle, Row, StatCard,
  Input, CappedInput, ReadOnlyField, EPFDropdown, FlexBar,
  SimpleTooltip,
  CalcHeader, StepNav,
  FloatingCalculator,
} from "./shared-ui";

const GRAD   = "linear-gradient(135deg, #0ea5e9 0%, #06b6d4 100%)";
const ACCENT = "#0ea5e9";
const STEPS  = ["Salary Structure", "Tax Deductions", "Salary Deductions", "Results"];

const ICON_CALC = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="28" height="28">
    <rect x="2" y="5" width="20" height="16" rx="2" ry="2"/>
    <path d="M8 9h8M8 13h8M8 17h4"/><line x1="16" y1="9" x2="16" y2="17"/>
  </svg>
);

// ── Core calculation ────────────────────────────────────────────────────────
export function calcNewTax(s) {
  const flexP      = 100 - s.baseP - s.hraP - (s.baseP * s.empEPFp / 100);
  const actualBase = s.ctc  * s.baseP / 100;
  const hra        = s.ctc  * s.hraP  / 100;
  const flex       = s.ctc  * flexP   / 100;
  const empEPF     = actualBase * s.empEPFp / 100;
  const beforeTax  = s.ctc - empEPF;
  const stdDed     = 75000;
  const npsLimit   = actualBase * 0.14;
  const nps        = Math.min(s.nps, npsLimit);
  const flexUsed   = s.lta + s.carEMI + s.carIns + s.fuel + s.addDed;
  const totalExempt = stdDed + nps + flexUsed;
  const taxableIncome = Math.max(0, beforeTax - totalExempt);

  const slabs = [
    {min:0,       max:400000,   rate:0,    label:"₹0–4L"},
    {min:400000,  max:800000,   rate:0.05, label:"₹4L–8L"},
    {min:800000,  max:1200000,  rate:0.10, label:"₹8L–12L"},
    {min:1200000, max:1600000,  rate:0.15, label:"₹12L–16L"},
    {min:1600000, max:2000000,  rate:0.20, label:"₹16L–20L"},
    {min:2000000, max:2400000,  rate:0.25, label:"₹20L–24L"},
    {min:2400000, max:Infinity, rate:0.30, label:">₹24L"},
  ];
  let baseTax = 0;
  const slabBreakdown = [];
  for (const sl of slabs) {
    if (taxableIncome > sl.min) {
      const upper = sl.max === Infinity ? taxableIncome : Math.min(taxableIncome, sl.max);
      const tax   = (upper - sl.min) * sl.rate;
      baseTax += tax;
      slabBreakdown.push({name:`${sl.label}(${sl.rate*100}%)`, tax:Math.round(tax), rate:sl.rate*100});
    }
  }

  let rebate = 0;
  if (taxableIncome <= 1200000) rebate = baseTax;
  const taxAfterRebate = baseTax - rebate;
  let marginal_relief = 0;
  if (taxableIncome > 1200000 && taxableIncome - taxAfterRebate < 1200000)
    marginal_relief = 1200000 - (taxableIncome - taxAfterRebate);
  const finalTax = taxAfterRebate - marginal_relief;

  let surchargeRate = 0, surchargeThreshold = 0, lowerSurchargeRate = 0;
  if      (taxableIncome > 20_000_000) { surchargeRate=0.25; surchargeThreshold=20_000_000; lowerSurchargeRate=0.15; }
  else if (taxableIncome > 10_000_000) { surchargeRate=0.15; surchargeThreshold=10_000_000; lowerSurchargeRate=0.10; }
  else if (taxableIncome >  5_000_000) { surchargeRate=0.10; surchargeThreshold= 5_000_000; lowerSurchargeRate=0.00; }

  let surcharge = finalTax * surchargeRate;
  if (surchargeRate > 0) {
    let baseTaxAtThreshold = 0;
    for (const sl of slabs) {
      if (surchargeThreshold > sl.min) {
        const upper = sl.max===Infinity ? surchargeThreshold : Math.min(surchargeThreshold, sl.max);
        baseTaxAtThreshold += (upper-sl.min)*sl.rate;
      }
    }
    const taxAtThreshold = baseTaxAtThreshold * (1 + lowerSurchargeRate);
    const maxAllowed = taxAtThreshold + (taxableIncome - surchargeThreshold);
    if (finalTax + surcharge > maxAllowed) surcharge = Math.max(0, maxAllowed - finalTax);
  }

  const cess    = (finalTax + surcharge) * 0.04;
  const totalTax = finalTax + surcharge + cess;
  const incomeAfterTax = beforeTax - totalTax;
  const empPF  = actualBase * s.empPFp / 100;
  const optBase   = s.ctc * s.optDedBaseP / 100;
  const optActual = actualBase * s.optDedActualP / 100;
  const finalInHand = incomeAfterTax - empPF - s.profTax - s.otherCharges - optBase - optActual;
  const effectiveTaxRate = beforeTax > 0 ? (totalTax/beforeTax)*100 : 0;

  return {
    base:s.ctc, actualBase, hra, flex, flexP, empEPF, beforeTax, stdDed, totalExempt, flexUsed, npsLimit, nps,
    taxableIncome, baseTax, rebate, marginal_relief, surcharge, cess, totalTax,
    incomeAfterTax, empPF, finalInHand, slabBreakdown, effectiveTaxRate,
    monthly:{finalInHand:finalInHand/12, totalTax:totalTax/12},
  };
}

// ── Main component ──────────────────────────────────────────────────────────
function NewTaxCalculator({ state, setState, onAddToDashboard, onBack, font="'Inter', sans-serif" }) {
  const s   = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const setStep = v => setState(p => ({ ...p, step: v }));
  const step    = state.step || 0;
  const isMobile = useIsMobile();
  const r = useMemo(() => calcNewTax(s), [s]);

  const [pinned, setPinned] = useState(false);
  const handlePin = () => {
    const { step: _s, ...clean } = state;
    onAddToDashboard(clean);
    setPinned(true);
    setTimeout(() => setPinned(false), 2500);
  };

  const setFlex = field => v => {
    const others = ["lta","carEMI","carIns","fuel","addDed"].filter(f=>f!==field).reduce((a,f)=>a+s[f],0);
    setState(p => ({ ...p, [field]: Math.min(v, Math.max(0, r.flex - others)) }));
  };

  const pieData = [
    {name:"Monthly In-Hand",           value:Math.round(r.finalInHand / 12)},
    {name:"Employer PF (monthly)",     value:Math.round(r.empEPF / 12)},
    {name:"Employee PF (monthly)",     value:Math.round(r.empPF / 12)},
    {name:"Tax Deducted (monthly)",    value:Math.round(r.totalTax / 12)},
    {name:"Extra Deductions (monthly)",value:Math.round((s.profTax + s.otherCharges) / 12)},
  ].filter(d=>d.value>0);

  return (
    <div style={{ minHeight:"100vh", display:"flex", flexDirection:"column", background:"var(--app-bg)", fontFamily:font, color:"var(--text-primary)" }}>

      <CalcHeader
        onBack={onBack} icon={ICON_CALC}
        title="Salary Calculator"
        subtitle="New Tax Regime"
        grad={GRAD}
        stats={[
          ["Total CTC",       lakh(r.base),               "#0ea5e9"],
          ["Monthly In-Hand", lakh(r.monthly.finalInHand), "#10b981"],
          ["Monthly Tax",     lakh(r.monthly.totalTax),    "#ef4444"],
        ]}
      />

      <StepNav steps={STEPS} step={step} setStep={setStep} isMobile={isMobile} accent={ACCENT} grad={GRAD} />

      <div style={{ maxWidth:960, margin:"18px auto", padding:isMobile?"0 16px 32px":"0 24px 40px", flex:1, display:"flex", flexDirection:"column", width:"100%" }}>

        {/* STEP 0 */}
        {step===0 && (
          <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:18 }}>
            <Card style={{ gridColumn:"1 / -1" }}>
              <SectionTitle accent={ACCENT}>Annual CTC</SectionTitle>
              <Input label="Total Annual CTC" value={s.ctc} onChange={set("ctc")} accent={ACCENT} />
              <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr 1fr", gap:12, marginTop:4 }}>
                {[["Actual Base (incl. DA)",r.actualBase],["HRA Component",r.hra],["Flexible Benefits",r.flex]].map(([label,val])=>(
                  <div key={label} style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--row-border)", borderRadius:12, padding:"12px 14px" }}>
                    <div style={{ color:"var(--text-muted)", fontSize:11, marginBottom:5, fontWeight:600 }}>{label}</div>
                    <div style={{ color:"#10b981", fontWeight:700, fontSize:14 }}>{cur(val)} <span style={{ color:"var(--text-faint)", fontSize:10 }}>/ yr</span></div>
                    <div style={{ color:"#38bdf8", fontWeight:600, fontSize:12, marginTop:3 }}>{cur(val/12)} <span style={{ color:"var(--text-faint)", fontSize:10 }}>/ mo</span></div>
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <SectionTitle accent={ACCENT}>Component Percentages</SectionTitle>
              <Input label="Actual Base % of CTC (B)" value={s.baseP} onChange={set("baseP")} prefix="" suffix="%" hint="~40–50%" accent={ACCENT} />
              <Input label="HRA % of CTC (H)" value={s.hraP} onChange={set("hraP")} prefix="" suffix="%" accent={ACCENT} />
              <ReadOnlyField label="Flexible Benefits % of CTC" value={`${r.flexP.toFixed(2)}%`} formulaHint="100 − B − H − (B×PF%)" accent={ACCENT} />
            </Card>
            <Card>
              <SectionTitle accent={ACCENT}>EPF</SectionTitle>
              <EPFDropdown value={s.empEPFp} onChange={set("empEPFp")} accent={ACCENT} />
              <div style={{ background:"rgba(14,165,233,0.08)", border:"1px solid rgba(14,165,233,0.2)", borderRadius:10, padding:"11px 14px", marginTop:8 }}>
                <div style={{ color:"#38bdf8", fontSize:12, fontWeight:700, marginBottom:3 }}>💡 Before-Tax Gross</div>
                <div style={{ color:"var(--text-primary)", fontWeight:800, fontSize:18 }}>{lakh(r.beforeTax)}</div>
                <div style={{ color:"var(--text-muted)", fontSize:12 }}>CTC – Employer EPF</div>
              </div>
            </Card>
          </div>
        )}

        {/* STEP 1 */}
        {step===1 && (
          <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:18 }}>
            <Card>
              <SectionTitle accent={ACCENT}>NPS Deduction</SectionTitle>
              <CappedInput label="Section 80CCD(2) — Employer NPS" value={s.nps} onChange={set("nps")} limit={r.npsLimit} hint="up to 14% of basic" accent={ACCENT} />
              <div style={{ background:"rgba(14,165,233,0.07)", border:"1px solid rgba(14,165,233,0.18)", borderRadius:10, padding:"11px 14px", marginTop:4 }}>
                <div style={{ color:ACCENT, fontSize:12, fontWeight:700, marginBottom:4 }}>📌 Auto-applied Deductions</div>
                <Row label="Standard Deduction" value={cur(r.stdDed)} />
                <Row label="Employer NPS (entered above)" value={cur(r.nps)} muted={r.nps===0} />
              </div>
            </Card>
            <Card>
              <SectionTitle accent={ACCENT}>Flexible Component Deductions</SectionTitle>
              <Input label="Leave Travel Allowance" value={s.lta}    onChange={setFlex("lta")}    hint="up to flex" accent={ACCENT} />
              <Input label="Car EMI"                 value={s.carEMI} onChange={setFlex("carEMI")} hint="up to flex" accent={ACCENT} />
              <Input label="Car Insurance"           value={s.carIns} onChange={setFlex("carIns")} hint="up to flex" accent={ACCENT} />
              <Input label="Fuel & Maintenance"      value={s.fuel}   onChange={setFlex("fuel")}   hint="as per policy" accent={ACCENT} />
              <Input label="Other Deductions"        value={s.addDed} onChange={setFlex("addDed")} accent={ACCENT} />
              <FlexBar used={r.flexUsed} total={r.flex} grad={GRAD} accent={ACCENT} />
            </Card>
          </div>
        )}

        {/* STEP 2 */}
        {step===2 && (
          <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:18 }}>
            <Card>
              <SectionTitle accent={ACCENT}>Employee Salary Deductions</SectionTitle>
              <Input label="Employee PF % of Basic"    value={s.empPFp}       onChange={set("empPFp")}       prefix="" suffix="%" accent={ACCENT} />
              <Input label="Professional Tax (Annual)" value={s.profTax}      onChange={set("profTax")}      accent={ACCENT} />
              <Input label="Other Charges (Annual)"    value={s.otherCharges} onChange={set("otherCharges")} accent={ACCENT} />
            </Card>
            <Card>
              <SectionTitle accent={ACCENT}>Optional Deductions</SectionTitle>
              <Input label="Optional Deductions (% of CTC)"   value={s.optDedBaseP}   onChange={set("optDedBaseP")}   prefix="" suffix="%" accent={ACCENT} />
              <Input label="Optional Deductions (% of Basic)" value={s.optDedActualP} onChange={set("optDedActualP")} prefix="" suffix="%" accent={ACCENT} />
              <div style={{ background:"rgba(16,185,129,0.08)", border:"1px solid rgba(16,185,129,0.2)", borderRadius:10, padding:"12px 14px", marginTop:8 }}>
                <div style={{ color:"#10b981", fontSize:12, fontWeight:700, marginBottom:4 }}>💰 Estimated Monthly In-Hand</div>
                <div style={{ color:"var(--text-primary)", fontWeight:800, fontSize:24 }}>{lakh(r.monthly.finalInHand)}</div>
                <div style={{ color:"var(--text-muted)", fontSize:12 }}>After all deductions & taxes</div>
              </div>
            </Card>
          </div>
        )}

        {/* STEP 3 */}
        {step===3 && (
          <div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(165px,1fr))", gap:14, marginBottom:20 }}>
              {[
                {label:"Annual In-Hand",  val:lakh(r.finalInHand),              col:"#10b981", bg:"rgba(16,185,129,0.1)",  border:"rgba(16,185,129,0.2)",  icon:"💰"},
                {label:"Monthly In-Hand", val:lakh(r.monthly.finalInHand),      col:"#38bdf8", bg:"rgba(56,189,248,0.1)",  border:"rgba(56,189,248,0.2)",  icon:"📅"},
                {label:"Total Tax",       val:lakh(r.totalTax),                 col:"#ef4444", bg:"rgba(239,68,68,0.1)",   border:"rgba(239,68,68,0.2)",   icon:"🧾"},
                {label:"Eff. Tax Rate",   val:`${r.effectiveTaxRate.toFixed(2)}%`, col:"#f59e0b", bg:"rgba(245,158,11,0.1)", border:"rgba(245,158,11,0.2)", icon:"📊"},
              ].map(({label,val,col,bg,border,icon})=>(
                <StatCard key={label} icon={icon} label={label} value={val} col={col} bg={bg} border={border} />
              ))}
            </div>

            <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:18, marginBottom:20 }}>
              <Card>
                <SectionTitle accent={ACCENT}>Monthly Salary Breakdown</SectionTitle>
                <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="45%" innerRadius={55} outerRadius={85} paddingAngle={3} dataKey="value" stroke="none">
                      {pieData.map((_,i)=><Cell key={i} fill={PIE_COLORS[i]} />)}
                    </Pie>
                    <Tooltip content={<SimpleTooltip />} />
                    <Legend wrapperStyle={{ paddingTop:10 }} formatter={v=><span style={{ color:"var(--text-secondary)", fontSize:11 }}>{v}</span>} />
                  </PieChart>
                </ResponsiveContainer>
              </Card>
              <Card>
                <SectionTitle accent={ACCENT}>Tax Slab Breakdown</SectionTitle>
                <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                  <BarChart data={r.slabBreakdown} margin={{ top:10, right:10, left:-20, bottom:5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
                    <XAxis dataKey="name" tick={{ ...AXIS_TICK, fontSize:9 }} />
                    <YAxis tickFormatter={yFmt} tick={AXIS_TICK} />
                    <Tooltip content={<SimpleTooltip />} />
                    <Bar dataKey="tax" name="Tax" fill={ACCENT} radius={BAR_RADIUS} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            </div>

            <Card>
              <SectionTitle accent={ACCENT}>Full Salary Breakdown</SectionTitle>
              <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:isMobile?0:"0 40px" }}>
                <div>
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Salary Structure</div>
                  <Row label="Total CTC"                                    value={lakh(s.ctc)} />
                  <Row label="Actual Base"                                  value={cur(r.actualBase)} />
                  <Row label="HRA Component"                                value={cur(r.hra)} />
                  <Row label={`Flexible Benefits (${r.flexP.toFixed(2)}%)`} value={cur(r.flex)} />
                  <Row label="Employer EPF (deducted)"                      value={`– ${cur(r.empEPF)}`} />
                  <Row label="Before-Tax Gross"                             value={lakh(r.beforeTax)} bold />
                  <div style={{ height:12 }} />
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Deductions Summary</div>
                  <Row label="Standard Deduction"                           value={cur(r.stdDed)} />
                  <Row label="Employer NPS (80CCD2)"                        value={cur(r.nps)} muted={r.nps===0} sub />
                  <Row label="Flex Deductions (LTA + Car + Fuel)"           value={cur(r.flexUsed)} muted={r.flexUsed===0} sub />
                  <Row label="Total Exemptions"                             value={lakh(r.totalExempt)} bold />
                  <Row label="Taxable Income"                               value={lakh(r.taxableIncome)} bold highlight="red" />
                </div>
                <div style={{ marginTop:isMobile?16:0 }}>
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Tax Computation</div>
                  {r.slabBreakdown.filter(sb=>sb.tax>0).map((sb,i)=><Row key={i} label={`Slab @ ${sb.rate}%`} value={cur(sb.tax)} />)}
                  <Row label="Rebate u/s 87A"    value={r.rebate>0?`– ${cur(r.rebate)}`:"Nil"} muted={r.rebate===0} />
                  <Row label="Marginal Relief"   value={r.marginal_relief>0?`– ${cur(r.marginal_relief)}`:"Nil"} muted={r.marginal_relief===0} />
                  <Row label="Surcharge"         value={r.surcharge>0?cur(r.surcharge):"Nil"} muted={r.surcharge===0} />
                  <Row label="Cess (4%)"         value={cur(r.cess)} />
                  <Row label="Total Tax"         value={lakh(r.totalTax)} bold highlight="red" />
                  <div style={{ height:12 }} />
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Take-Home</div>
                  <Row label="Income After Tax"  value={lakh(r.incomeAfterTax)} />
                  <Row label="Employee PF"       value={`– ${cur(r.empPF)}`} />
                  <Row label="Professional Tax"  value={`– ${cur(s.profTax)}`} />
                  <Row label="Annual In-Hand"    value={lakh(r.finalInHand)} bold highlight="green" />
                  <Row label="Monthly In-Hand"   value={lakh(r.monthly.finalInHand)} bold highlight="green" />
                </div>
              </div>
            </Card>
          </div>
        )}

        <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:22, gap:10 }}>
          <button onClick={()=>setStep(Math.max(0,step-1))} disabled={step===0}
            style={{ padding:"11px 26px", borderRadius:10, border:"1.5px solid var(--input-border)", background:"var(--card-bg)", color:step===0?"var(--text-disabled)":"var(--text-secondary)", fontWeight:700, fontSize:14, cursor:step===0?"not-allowed":"pointer", flexShrink:0 }}>← Back</button>
          <div style={{ display:"flex", gap:10, flexWrap:"wrap", justifyContent:"flex-end" }}>
            {step===3 && onAddToDashboard !== undefined && (
              <button
                onClick={onAddToDashboard ? handlePin : undefined}
                disabled={!onAddToDashboard}
                title={!onAddToDashboard ? "Sign in to save to your Dashboard" : undefined}
                style={{ padding:"11px 20px", borderRadius:10, background:!onAddToDashboard?"var(--chip-bg)":pinned?"#10b981":"linear-gradient(135deg,#7c3aed,#4f46e5)", color:!onAddToDashboard?"var(--text-disabled)":"#fff", fontWeight:700, fontSize:14, cursor:!onAddToDashboard?"not-allowed":"pointer", transition:"background 0.3s", boxShadow:!onAddToDashboard?"none":pinned?"0 4px 16px rgba(16,185,129,0.4)":"0 4px 16px rgba(124,58,237,0.4)", border:!onAddToDashboard?"1.5px solid var(--input-border)":"none", opacity:!onAddToDashboard?0.6:1 }}>
                {pinned ? "✓ Added to Dashboard" : "📌 Add to Dashboard"}
              </button>
            )}
            {step<3
              ?<button onClick={()=>setStep(step+1)} style={{ padding:"11px 30px", borderRadius:10, border:"none", background:GRAD, color:"#fff", fontWeight:700, fontSize:14, cursor:"pointer", boxShadow:"0 4px 16px rgba(14,165,233,0.4)" }}>Next →</button>
              :<button onClick={()=>setStep(0)} style={{ padding:"11px 26px", borderRadius:10, border:"none", background:GRAD, color:"#fff", fontWeight:700, fontSize:14, cursor:"pointer" }}>Edit Inputs ✏️</button>
            }
          </div>
        </div>
      </div>

      <FloatingCalculator grad={GRAD} primary={ACCENT} shadow="rgba(14,165,233,0.45)" />
    </div>
  );
}

export default NewTaxCalculator;
