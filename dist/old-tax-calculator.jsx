// ─────────────────────────────────────────────────────────────────────────────
// OLD TAX REGIME SALARY CALCULATOR  •  FY 2025–26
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
  Input, CappedInput, ReadOnlyField, EPFDropdown, Select, Toggle, FlexBar,
  SimpleTooltip,
  CalcHeader, StepNav,
  FloatingCalculator,
} from "./shared-ui";

const GRAD   = "linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)";
const ACCENT = "#8b5cf6";
const STEPS  = ["Salary & HRA", "Section 80 Deductions", "Other Deductions", "Results"];

const ICON_CALC = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="28" height="28">
    <rect x="2" y="5" width="20" height="16" rx="2" ry="2"/>
    <path d="M8 9h8M8 13h8M8 17h4"/><line x1="16" y1="9" x2="16" y2="17"/>
  </svg>
);

// ── Core calculation ────────────────────────────────────────────────────────
export function calcOldTax(s) {
  const flexP      = 100 - s.baseP - s.hraP - (s.baseP * s.empEPFp / 100);
  const actualBase = s.ctc  * s.baseP / 100;
  const hra        = s.ctc  * s.hraP  / 100;
  const flex       = s.ctc  * flexP   / 100;
  const empEPF     = actualBase * s.empEPFp / 100;
  const beforeTax  = s.ctc - empEPF;

  const metroFactor = s.isMetro ? 0.5 : 0.4;
  const hraExempt   = s.rentPaid > 0
    ? Math.min(actualBase*metroFactor, hra, Math.max(0, s.rentPaid - actualBase*0.1))
    : 0;

  const selfLimit    = s.selfSenior  ? 50000  : 25000;
  const parentLimit  = s.parentAge==="none" ? 0 : (s.parentAge==="senior" ? 50000 : 25000);
  const d80DDLimit   = s.ddSevere  ? 125000 : 75000;
  const d80DDBLimit  = s.ddbSenior ? 100000 : 40000;
  const d80ULimit    = s.uSevere   ? 125000 : 75000;
  const d80CCD2Limit = 0.1 * actualBase;
  const b24BLimit    = s.loanType==="letout" ? Infinity : s.loanType==="repair" ? 30000 : 200000;

  const c80C    = Math.min(s.sec80C, 150000);
  const c80CCD  = Math.min(s.sec80CCD, 50000);
  const c80CCD2 = Math.min(s.sec80CCD2, d80CCD2Limit);
  const c80DSelf   = Math.min(s.sec80DSelf,   selfLimit);
  const c80DParent = Math.min(s.sec80DParent, parentLimit);
  const c80DD  = Math.min(s.sec80DD,  d80DDLimit);
  const c80DDB = Math.min(s.sec80DDB, d80DDBLimit);
  const c80E   = s.sec80E;
  const c80U   = Math.min(s.sec80U,   d80ULimit);
  const c80TTA = Math.min(s.sec80TTA, 10000);
  const c80EEB = Math.min(s.sec80EEB, 150000);
  const c80GGA = s.sec80GGA;
  const c80GGC = s.sec80GGC;
  const c24B   = b24BLimit===Infinity ? s.sec24B : Math.min(s.sec24B, b24BLimit);
  const c80EE  = Math.min(s.sec80EE,  50000);
  const c80EEA = Math.min(s.sec80EEA, 150000);

  const flexUsed = s.lta + s.carEMI + s.carIns + s.fuel + s.addDed;
  const stdDed   = 50000;
  const totalExempt =
    c80C + c80CCD + c80CCD2 + c80DSelf + c80DParent + c80DD + c80DDB + c80E + c80U +
    c80TTA + c80EEB + c80GGA + c80GGC + c24B + c80EE + c80EEA +
    flexUsed + stdDed + s.profTax + hraExempt;

  const taxableIncome = Math.max(0, beforeTax - totalExempt);

  const slabs = [
    {min:0,       max:250000,   rate:0,    label:"₹0–2.5L"},
    {min:250000,  max:500000,   rate:0.05, label:"₹2.5–5L"},
    {min:500000,  max:1000000,  rate:0.20, label:"₹5–10L"},
    {min:1000000, max:Infinity, rate:0.30, label:">₹10L"},
  ];
  let baseTax = 0;
  const slabBreakdown = [];
  for (const sl of slabs) {
    if (taxableIncome > sl.min) {
      const upper = sl.max===Infinity ? taxableIncome : Math.min(taxableIncome, sl.max);
      const tax   = (upper - sl.min) * sl.rate;
      baseTax += tax;
      slabBreakdown.push({name:`${sl.label}(${sl.rate*100}%)`, tax:Math.round(tax), rate:sl.rate*100});
    }
  }

  let rebate = 0;
  if (taxableIncome <= 500000) rebate = baseTax;
  const taxAfterRebate = baseTax - rebate;

  let surchargeRate = 0, surchargeThreshold = 0, lowerSurchargeRate = 0;
  if      (taxableIncome > 50_000_000) { surchargeRate=0.37; surchargeThreshold=50_000_000; lowerSurchargeRate=0.25; }
  else if (taxableIncome > 20_000_000) { surchargeRate=0.25; surchargeThreshold=20_000_000; lowerSurchargeRate=0.15; }
  else if (taxableIncome > 10_000_000) { surchargeRate=0.15; surchargeThreshold=10_000_000; lowerSurchargeRate=0.10; }
  else if (taxableIncome >  5_000_000) { surchargeRate=0.10; surchargeThreshold= 5_000_000; lowerSurchargeRate=0.00; }

  let surcharge = taxAfterRebate * surchargeRate;
  if (surchargeRate > 0) {
    let baseTaxAtThreshold = 0;
    for (const sl of slabs) {
      if (surchargeThreshold > sl.min) {
        const upper = sl.max===Infinity ? surchargeThreshold : Math.min(surchargeThreshold, sl.max);
        baseTaxAtThreshold += (upper-sl.min)*sl.rate;
      }
    }
    const taxAtThreshold = baseTaxAtThreshold*(1+lowerSurchargeRate);
    const maxAllowed = taxAtThreshold + (taxableIncome-surchargeThreshold);
    if (taxAfterRebate + surcharge > maxAllowed) surcharge = Math.max(0, maxAllowed - taxAfterRebate);
  }

  const cess    = (taxAfterRebate + surcharge) * 0.04;
  const totalTax = taxAfterRebate + surcharge + cess;
  const incomeAfterTax = beforeTax - totalTax;
  const empPF   = actualBase * s.empPFp / 100;
  const optBase   = s.ctc * s.optDedBaseP / 100;
  const optActual = actualBase * s.optDedActualP / 100;
  const finalInHand = incomeAfterTax - empPF - s.profTax - s.otherCharges - optBase - optActual;
  const effectiveTaxRate = beforeTax > 0 ? (totalTax/beforeTax)*100 : 0;

  return {
    base:s.ctc, actualBase, hra, flex, flexP, empEPF, beforeTax, stdDed, totalExempt,
    taxableIncome, baseTax, rebate, surcharge, cess, totalTax, hraExempt, flexUsed,
    incomeAfterTax, empPF, finalInHand, slabBreakdown, effectiveTaxRate,
    selfLimit, parentLimit, d80DDLimit, d80DDBLimit, d80ULimit, d80CCD2Limit, b24BLimit,
    c80C, c80CCD, c80CCD2, c80DSelf, c80DParent, c80DD, c80DDB, c80E, c80U,
    c80TTA, c80EEB, c80GGA, c80GGC, c24B, c80EE, c80EEA,
    monthly:{finalInHand:finalInHand/12, totalTax:totalTax/12},
  };
}

// ── Main component ──────────────────────────────────────────────────────────
function OldTaxCalculator({ state, setState, onAddToDashboard, onBack, font="'Inter', sans-serif" }) {
  const s   = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const setStep = v => setState(p => ({ ...p, step: v }));
  const step    = state.step || 0;
  const isMobile = useIsMobile();
  const r = useMemo(() => calcOldTax(s), [s]);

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

  // ── Pie data — identical structure to new tax ───────────────────────────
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
        subtitle="Old Tax Regime"
        grad={GRAD}
        stats={[
          ["Total CTC",       lakh(r.base),               "#6366f1"],
          ["Monthly In-Hand", lakh(r.monthly.finalInHand), "#10b981"],
          ["Monthly Tax",     lakh(r.monthly.totalTax),    "#ef4444"],
        ]}
      />

      <StepNav steps={STEPS} step={step} setStep={setStep} isMobile={isMobile} accent={ACCENT} grad={GRAD} />

      <div style={{ maxWidth:960, margin:"18px auto", padding:isMobile?"0 16px 32px":"0 24px 40px", flex:1, display:"flex", flexDirection:"column", width:"100%" }}>

        {/* STEP 0: Salary & HRA */}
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
                    <div style={{ color:"#a5b4fc", fontWeight:600, fontSize:12, marginTop:3 }}>{cur(val/12)} <span style={{ color:"var(--text-faint)", fontSize:10 }}>/ mo</span></div>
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
              <SectionTitle accent={ACCENT}>EPF & HRA</SectionTitle>
              <EPFDropdown value={s.empEPFp} onChange={set("empEPFp")} accent={ACCENT} />
              <div style={{ height:1, background:"var(--row-border)", margin:"8px 0" }} />
              <Input label="Annual Rent Paid" value={s.rentPaid} onChange={set("rentPaid")} hint="0 if not renting" accent={ACCENT} />
              <Toggle label="Metro City? (Mumbai / Delhi / Chennai / Kolkata)" value={s.isMetro} onChange={set("isMetro")} accent={ACCENT} />
              {s.rentPaid>0 && (
                <div style={{ background:"rgba(16,185,129,0.07)", border:"1px solid rgba(16,185,129,0.2)", borderRadius:10, padding:"11px 14px", marginTop:4 }}>
                  <div style={{ color:"#10b981", fontSize:12, fontWeight:700, marginBottom:8 }}>HRA Exemption Breakdown</div>
                  <Row label={`(i) ${s.isMetro?"50":"40"}% of Basic`}       value={cur(r.actualBase*(s.isMetro?0.5:0.4))} />
                  <Row label="(ii) HRA Received"                             value={cur(r.hra)} />
                  <Row label="(iii) Rent Paid – 10% of Basic"               value={cur(Math.max(0,s.rentPaid-r.actualBase*0.1))} />
                  <Row label="HRA Exemption (min of i, ii, iii)"             value={cur(r.hraExempt)} bold highlight="green" />
                </div>
              )}
              <div style={{ background:"rgba(99,102,241,0.08)", border:"1px solid rgba(99,102,241,0.2)", borderRadius:10, padding:"11px 14px", marginTop:8 }}>
                <div style={{ color:"#818cf8", fontSize:12, fontWeight:700, marginBottom:3 }}>💡 Before-Tax Gross</div>
                <div style={{ color:"var(--text-primary)", fontWeight:800, fontSize:18 }}>{lakh(r.beforeTax)}</div>
                <div style={{ color:"var(--text-muted)", fontSize:12 }}>CTC – Employer EPF</div>
              </div>
            </Card>
          </div>
        )}

        {/* STEP 1: Section 80 Deductions */}
        {step===1 && (
          <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:18 }}>
            <Card>
              <SectionTitle accent={ACCENT}>Primary Deductions</SectionTitle>
              <CappedInput label="Section 80C" value={s.sec80C} onChange={set("sec80C")} limit={150000} hint="PF+PPF+ELSS+LIC etc." accent={ACCENT} />
              <CappedInput label="Section 80CCD(1B) — Additional NPS" value={s.sec80CCD} onChange={set("sec80CCD")} limit={50000} hint="over & above 80C" accent={ACCENT} />
              <CappedInput label="Section 80CCD(2) — Employer NPS" value={s.sec80CCD2} onChange={set("sec80CCD2")} limit={r.d80CCD2Limit} hint="up to 10% of basic" accent={ACCENT} />

              <div style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--chip-bg)", borderRadius:12, padding:14, marginBottom:16 }}>
                <div style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 80D — Mediclaim</div>
                <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"2fr 2fr", gap:isMobile?"10px 0":"0 12px", marginBottom:10 }}>
                  <Select label="Self/Family age" value={s.selfSenior?"senior":"below60"} onChange={v=>set("selfSenior")(v==="senior")} options={[["below60","Below 60"],["senior","Senior (60+)"]]} accent={ACCENT} />
                  <CappedInput label="" value={s.sec80DSelf} onChange={set("sec80DSelf")} limit={r.selfLimit} accent={ACCENT} />
                  <Select label="Parents" value={s.parentAge} onChange={set("parentAge")} options={[["none","No parents"],["below60","Below 60"],["senior","Senior (60+)"]]} accent={ACCENT} />
                  <CappedInput label="" value={s.sec80DParent} onChange={set("sec80DParent")} limit={r.parentLimit} accent={ACCENT} />
                </div>
              </div>

              <div style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--chip-bg)", borderRadius:12, padding:14, marginBottom:16 }}>
                <div style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 80DD — Handicapped Dependent</div>
                <Toggle label="Severely handicapped? (80% or more)" value={s.ddSevere} onChange={set("ddSevere")} accent={ACCENT} />
                <CappedInput label="" value={s.sec80DD} onChange={set("sec80DD")} limit={r.d80DDLimit} accent={ACCENT} />
              </div>
            </Card>

            <Card>
              <SectionTitle accent={ACCENT}>Additional Deductions</SectionTitle>
              <div style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--chip-bg)", borderRadius:12, padding:14, marginBottom:16 }}>
                <div style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 80DDB — Specified Diseases</div>
                <Toggle label="Patient is senior citizen (60+)?" value={s.ddbSenior} onChange={set("ddbSenior")} accent={ACCENT} />
                <CappedInput label="" value={s.sec80DDB} onChange={set("sec80DDB")} limit={r.d80DDBLimit} accent={ACCENT} />
              </div>
              <Input label="Section 80E — Education Loan Interest" value={s.sec80E} onChange={set("sec80E")} hint="no upper limit" accent={ACCENT} />
              <div style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--chip-bg)", borderRadius:12, padding:14, marginBottom:16 }}>
                <div style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 80U — Physically Handicapped (Self)</div>
                <Toggle label="Severe disability (80% or more)?" value={s.uSevere} onChange={set("uSevere")} accent={ACCENT} />
                <CappedInput label="" value={s.sec80U} onChange={set("sec80U")} limit={r.d80ULimit} accent={ACCENT} />
              </div>
              <CappedInput label="Section 80TTA — Savings Account Interest" value={s.sec80TTA} onChange={set("sec80TTA")} limit={10000} accent={ACCENT} />
              <CappedInput label="Section 80EEB — Electric Vehicle Loan" value={s.sec80EEB} onChange={set("sec80EEB")} limit={150000} accent={ACCENT} />
            </Card>
          </div>
        )}

        {/* STEP 2: Other Deductions */}
        {step===2 && (
          <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:18 }}>
            <Card>
              <SectionTitle accent={ACCENT}>Donations & Property</SectionTitle>
              <Input label="Section 80GGA — Donation to Charity" value={s.sec80GGA} onChange={set("sec80GGA")} hint="scientific research" accent={ACCENT} />
              <Input label="Section 80GGC — Donation to Political Party" value={s.sec80GGC} onChange={set("sec80GGC")} accent={ACCENT} />
              <div style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--chip-bg)", borderRadius:12, padding:14, marginBottom:16 }}>
                <div style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 24B — Home Loan Interest</div>
                <Select label="Property type" value={s.loanType} onChange={set("loanType")} options={[["selfoccupied","Self-occupied (max ₹2L)"],["repair","Repair/Renewal (max ₹30K)"],["letout","Let-out (no limit)"]]} accent={ACCENT} />
                <CappedInput label="Interest paid" value={s.sec24B} onChange={set("sec24B")} limit={r.b24BLimit} accent={ACCENT} />
              </div>
              <CappedInput label="Section 80EE — Additional Home Loan Interest" value={s.sec80EE} onChange={set("sec80EE")} limit={50000} accent={ACCENT} />
              <CappedInput label="Section 80EEA — Affordable Housing Loan" value={s.sec80EEA} onChange={set("sec80EEA")} limit={150000} accent={ACCENT} />
            </Card>

            <Card>
              <SectionTitle accent={ACCENT}>Flexible Component Deductions</SectionTitle>
              <Input label="Leave Travel Allowance" value={s.lta}    onChange={setFlex("lta")}    hint="up to flex" accent={ACCENT} />
              <Input label="Car EMI"                 value={s.carEMI} onChange={setFlex("carEMI")} hint="up to flex" accent={ACCENT} />
              <Input label="Car Insurance"           value={s.carIns} onChange={setFlex("carIns")} hint="up to flex" accent={ACCENT} />
              <Input label="Fuel & Maintenance"      value={s.fuel}   onChange={setFlex("fuel")}   hint="as per policy" accent={ACCENT} />
              <Input label="Other Deductions"        value={s.addDed} onChange={setFlex("addDed")} accent={ACCENT} />
              <FlexBar used={r.flexUsed} total={r.flex} grad={GRAD} accent={ACCENT} />
              <div style={{ marginTop:16, background:"rgba(245,158,11,0.07)", border:"1px solid rgba(245,158,11,0.2)", borderRadius:10, padding:"11px 14px" }}>
                <div style={{ color:"#f59e0b", fontSize:12, fontWeight:700, marginBottom:6 }}>📌 Auto-applied Deductions</div>
                <Row label="Standard Deduction"  value={cur(r.stdDed)} sub />
                {r.hraExempt>0 && <Row label="HRA Exemption" value={cur(r.hraExempt)} sub />}
              </div>
            </Card>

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

        {/* STEP 3: Results — identical layout to new tax */}
        {step===3 && (
          <div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(165px,1fr))", gap:14, marginBottom:20 }}>
              {[
                {label:"Annual In-Hand",  val:lakh(r.finalInHand),              col:"#10b981", bg:"rgba(16,185,129,0.1)",  border:"rgba(16,185,129,0.2)",  icon:"💰"},
                {label:"Monthly In-Hand", val:lakh(r.monthly.finalInHand),      col:"#818cf8", bg:"rgba(99,102,241,0.1)",  border:"rgba(99,102,241,0.2)",  icon:"📅"},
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
                  <Row label="HRA Exemption"                                value={cur(r.hraExempt)} muted={r.hraExempt===0} />
                  <Row label="80C"                                          value={cur(r.c80C)} muted={r.c80C===0} sub />
                  <Row label="80CCD + 80CCD2 + 80D + 80DD + 80DDB + 80E + 80U" value={cur(r.c80CCD+r.c80CCD2+r.c80DSelf+r.c80DParent+r.c80DD+r.c80DDB+r.c80E+r.c80U)} muted={r.c80CCD+r.c80CCD2+r.c80DSelf+r.c80DParent===0} sub />
                  <Row label="80TTA + 80EEB + 80GGA + 80GGC"               value={cur(r.c80TTA+r.c80EEB+r.c80GGA+r.c80GGC)} muted={r.c80TTA+r.c80EEB===0} sub />
                  <Row label="24B + 80EE + 80EEA"                          value={cur(r.c24B+r.c80EE+r.c80EEA)} muted={r.c24B+r.c80EE===0} sub />
                  <Row label="Flex Deductions (LTA + Car + Fuel)"          value={cur(r.flexUsed)} muted={r.flexUsed===0} sub />
                  <Row label="Professional Tax"                             value={cur(s.profTax)} sub />
                  <Row label="Total Exemptions"                             value={lakh(r.totalExempt)} bold />
                  <Row label="Taxable Income"                               value={lakh(r.taxableIncome)} bold highlight="red" />
                </div>
                <div style={{ marginTop:isMobile?16:0 }}>
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Tax Computation</div>
                  {r.slabBreakdown.filter(sb=>sb.tax>0).map((sb,i)=><Row key={i} label={`Slab @ ${sb.rate}%`} value={cur(sb.tax)} />)}
                  <Row label="Rebate u/s 87A" value={r.rebate>0?`– ${cur(r.rebate)}`:"Nil"} muted={r.rebate===0} />
                  <Row label="Surcharge"      value={r.surcharge>0?cur(r.surcharge):"Nil"} muted={r.surcharge===0} />
                  <Row label="Cess (4%)"      value={cur(r.cess)} />
                  <Row label="Total Tax"      value={lakh(r.totalTax)} bold highlight="red" />
                  <div style={{ height:12 }} />
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Take-Home</div>
                  <Row label="Income After Tax" value={lakh(r.incomeAfterTax)} />
                  <Row label="Employee PF"      value={`– ${cur(r.empPF)}`} />
                  <Row label="Professional Tax" value={`– ${cur(s.profTax)}`} />
                  <Row label="Annual In-Hand"   value={lakh(r.finalInHand)} bold highlight="green" />
                  <Row label="Monthly In-Hand"  value={lakh(r.monthly.finalInHand)} bold highlight="green" />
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
              ?<button onClick={()=>setStep(step+1)} style={{ padding:"11px 30px", borderRadius:10, border:"none", background:GRAD, color:"#fff", fontWeight:700, fontSize:14, cursor:"pointer", boxShadow:"0 4px 16px rgba(99,102,241,0.4)" }}>Next →</button>
              :<button onClick={()=>setStep(0)} style={{ padding:"11px 26px", borderRadius:10, border:"none", background:GRAD, color:"#fff", fontWeight:700, fontSize:14, cursor:"pointer" }}>Edit Inputs ✏️</button>
            }
          </div>
        </div>
      </div>

      <FloatingCalculator grad={GRAD} primary={ACCENT} shadow="rgba(99,102,241,0.45)" />
    </div>
  );
}

export default OldTaxCalculator;
