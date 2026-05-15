// ─────────────────────────────────────────────────────────────────────────────
// NEW TAX REGIME SALARY CALCULATOR  •  FY 2025–26
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";
import { useCalcResult } from "./api";
import { useIsMobile } from "./use-mobile";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend,
} from "recharts";
import {
  cur, lakh, fmtINR, inputBase,
  PIE_COLORS, BAR_RADIUS, CHART_HEIGHT, AXIS_TICK, yFmt,
  Card, SectionTitle, Row, StatCard,
  Input, CappedInput, ReadOnlyField, EPFDropdown, FlexBar, Select,
  SimpleTooltip, FieldHelp,
  CalcHeader, StepNav,
  CalcStatusBar,
  FloatingCalculator,
  FloatingAddToDashboard,
} from "./shared-ui";
import { HELP } from "./help-content";
import { X, Pencil, TextCursorInput } from "lucide-react";

const GRAD   = "var(--accent-primary)";
const ACCENT = "var(--accent-primary)";
const STEPS  = ["Salary Structure", "Tax Deductions", "Salary Deductions", "Results"];

const ICON_CALC = (
  <img src="/favicon.png" alt="FinCalc" style={{ width: 24, height: 24, display: "block" }} />
);

// ── Default result shape — shown while the first API response is in-flight ───
const DEFAULT_NEW_TAX_RESULT = {
  base: 0, mode: "ctc", daAmount: 0, actualBase: 0, hra: 0, flex: 0, flexP: 0,
  empEPF: 0, beforeTax: 0, stdDed: 75000, totalExempt: 0, flexUsed: 0,
  npsLimit: 0, nps: 0, empNPS: 0, taxableIncome: 0, baseTax: 0, rebate: 0,
  marginal_relief: 0, surcharge: 0, cess: 0, totalTax: 0, incomeAfterTax: 0,
  empPF: 0, otherPayrollDed: 0, vpf: 0, empNPSSelf: 0, empNPS1B: 0,
  finalInHand: 0, slabBreakdown: [],
  effectiveTaxRate: 0, bonuses: [], totalBonus: 0, bonusTax: 0, netBonus: 0,
  monthly: { finalInHand: 0, totalTax: 0 },
  incrementPeriods: null,
};

// ── Helper: Calculate tax liability only (for marginal tax) ───────────────────
function calculateTaxLiabilityNewRegime(taxableIncome) {
  const slabs = [
    {min:0,       max:400000,   rate:0},
    {min:400000,  max:800000,   rate:0.05},
    {min:800000,  max:1200000,  rate:0.10},
    {min:1200000, max:1600000,  rate:0.15},
    {min:1600000, max:2000000,  rate:0.20},
    {min:2000000, max:2400000,  rate:0.25},
    {min:2400000, max:Infinity, rate:0.30},
  ];
  let baseTax = 0;
  for (const sl of slabs) {
    if (taxableIncome > sl.min) {
      const upper = sl.max === Infinity ? taxableIncome : Math.min(taxableIncome, sl.max);
      baseTax += (upper - sl.min) * sl.rate;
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

  const cess = (finalTax + surcharge) * 0.04;
  return finalTax + surcharge + cess;
}

// ── Bonus month options (all 12 fiscal months) ───────────────────────────────
const BONUS_FISCAL_MONTHS = [
  {value:1,label:"April"},{value:2,label:"May"},{value:3,label:"June"},
  {value:4,label:"July"},{value:5,label:"August"},{value:6,label:"September"},
  {value:7,label:"October"},{value:8,label:"November"},{value:9,label:"December"},
  {value:10,label:"January"},{value:11,label:"February"},{value:12,label:"March"},
];

// ── Bonus Management Component ──────────────────────────────────────────────
function BonusPanel({ bonuses=[], setBonuses, accent }) {
  const [label,       setLabel]       = useState("");
  const [fiscalMonth, setFiscalMonth] = useState(1);
  const [amount,      setAmount]      = useState("");

  const add = () => {
    if (!label.trim() || !amount || bonuses.length >= 5) return;
    const val = parseFloat(amount.replace(/,/g, ""));
    if (!val) return;
    setBonuses([...bonuses, { id: Date.now(), label: label.trim(), amount: val, fiscalMonth }]);
    setLabel(""); setAmount("");
  };
  const remove = (id) => setBonuses(bonuses.filter(b => b.id !== id));
  const totalBonus = bonuses.reduce((s,b) => s + b.amount, 0);

  return (
    <div style={{ background:"var(--card-bg-subtle)", borderRadius:"var(--radius-md)", padding:"12px 14px", border:"1px solid var(--row-border)", marginTop:16 }}>
      <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", marginBottom:8 }}>
        Optional Annual Bonuses (Max 5)
      </div>
      {bonuses.length < 5 && (
        <div style={{ display:"flex", gap:8, marginBottom:10 }}>
          <input
            placeholder="Bonus Name"
            value={label} onChange={e=>setLabel(e.target.value)}
            onKeyDown={e=>e.key==="Enter"&&add()}
            onFocus={e=>e.target.style.borderColor=accent}
            onBlur={e=>e.target.style.borderColor="var(--input-border)"}
            style={{ ...inputBase, flex:1, padding:"8px 10px", fontSize:13 }}
          />
          <select
            value={fiscalMonth} onChange={e=>setFiscalMonth(Number(e.target.value))}
            style={{ ...inputBase, flex:"0 0 110px", width:"110px", padding:"8px 10px", fontSize:13 }}
          >
            {BONUS_FISCAL_MONTHS.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <input
            inputMode="decimal" placeholder="₹ Amount"
            value={amount}
            onChange={e=>{const v=e.target.value.replace(/,/g,"");if(v===""||/^\d*\.?\d*$/.test(v))setAmount(v?fmtINR(v):"");}}
            onKeyDown={e=>e.key==="Enter"&&add()}
            onFocus={e=>e.target.style.borderColor=accent}
            onBlur={e=>e.target.style.borderColor="var(--input-border)"}
            style={{ ...inputBase, flex:"0 0 120px", padding:"8px 10px", fontSize:13 }}
          />
          <button onClick={add} style={{ padding:"0 12px", background:accent, color:"var(--button-text)", border:"none", borderRadius:"var(--radius-md)", fontWeight:700, cursor:"pointer", fontSize:18 }}>+</button>
        </div>
      )}
      {bonuses.length > 0 ? (
        <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
          {bonuses.map(b => (
            <div key={b.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", fontSize:12 }}>
              <span style={{ color:"var(--text-secondary)" }}>
                {b.label}
                {b.fiscalMonth != null && <span style={{ marginLeft:6, color:"var(--text-muted)", fontSize:10 }}>({BONUS_FISCAL_MONTHS.find(o=>o.value===b.fiscalMonth)?.label ?? ""})</span>}
              </span>
              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                <span style={{ fontWeight:600 }}>{lakh(b.amount)}</span>
                <button onClick={()=>remove(b.id)} style={{ color:"var(--accent-danger)", background:"transparent", border:"none", cursor:"pointer" }}><X size={20}/></button>
              </div>
            </div>
          ))}
          <div style={{ height:1, background:"var(--row-border)", margin:"4px 0" }} />
          <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, fontWeight:700 }}>
            <span>Total Bonus</span>
            <span style={{ color:accent }}>{lakh(totalBonus)}</span>
          </div>
        </div>
      ) : (
        <div style={{ fontSize:11, color:"var(--text-faint)", fontStyle:"italic" }}>No bonuses added. Tax will be calculated at your marginal rate.</div>
      )}
    </div>
  );
}

// ── Fiscal month options (May = 2 … March = 12) ────────────────────────────
const FISCAL_MONTHS = [
  {value:2,label:"May"},{value:3,label:"June"},{value:4,label:"July"},
  {value:5,label:"August"},{value:6,label:"September"},{value:7,label:"October"},
  {value:8,label:"November"},{value:9,label:"December"},{value:10,label:"January"},
  {value:11,label:"February"},{value:12,label:"March"},
];
const INC_MONTHS_SHORT = ["Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec","Jan","Feb","Mar"];

function IncrementSection({ increments=[], setIncrements, isBasic, accent }) {
  const [fiscalMonth, setFiscalMonth] = useState(6);
  const [newAmount, setNewAmount] = useState("");

  const usedMonths = increments.map(i => i.fiscalMonth);
  const available  = FISCAL_MONTHS.filter(o => !usedMonths.includes(o.value));

  const add = () => {
    if (!newAmount || increments.length >= 2) return;
    const val = parseFloat(newAmount.replace(/,/g, ""));
    if (!val || val <= 0) return;
    const month = usedMonths.includes(fiscalMonth) ? (available[0]?.value ?? 6) : fiscalMonth;
    setIncrements([...increments, {
      id: Date.now(), fiscalMonth: month,
      newCTC: isBasic ? undefined : val,
      newMonthlyBasic: isBasic ? val : undefined,
    }]);
    setNewAmount("");
    if (available.length > 1) setFiscalMonth(available.find(o => o.value !== month)?.value ?? 6);
  };

  const remove = id => setIncrements(increments.filter(i => i.id !== id));

  return (
    <div style={{ background:"var(--card-bg-subtle)", borderRadius:"var(--radius-md)", padding:"12px 14px", border:"1px solid var(--row-border)", marginTop:16 }}>
      <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", marginBottom:8 }}>
        Mid-Year Increments (Max 2)
      </div>
      {increments.length < 2 && (
        <div style={{ display:"flex", gap:8, marginBottom:10, flexWrap:"wrap" }}>
          <select
            value={usedMonths.includes(fiscalMonth) ? (available[0]?.value ?? 6) : fiscalMonth}
            onChange={e => setFiscalMonth(Number(e.target.value))}
            style={{ ...inputBase, flex:"0 0 auto", padding:"8px 10px", fontSize:13 }}
          >
            {available.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <input
            inputMode="decimal"
            placeholder={isBasic ? "₹ New Monthly Basic" : "₹ New Annual CTC"}
            value={newAmount}
            onChange={e => {
              const v = e.target.value.replace(/,/g, "");
              if (v === "" || /^\d*\.?\d*$/.test(v)) setNewAmount(v ? fmtINR(v) : "");
            }}
            onKeyDown={e => e.key === "Enter" && add()}
            onFocus={e => e.target.style.borderColor = accent}
            onBlur={e => e.target.style.borderColor = "var(--input-border)"}
            style={{ ...inputBase, flex:1, minWidth:140, padding:"8px 10px", fontSize:13 }}
          />
          <button onClick={add} style={{ padding:"0 12px", background:accent, color:"var(--button-text)", border:"none", borderRadius:"var(--radius-md)", fontWeight:700, cursor:"pointer", fontSize:18 }}>+</button>
        </div>
      )}
      {increments.length > 0 ? (
        <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
          {increments.map(inc => (
            <div key={inc.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", fontSize:12 }}>
              <span style={{ color:"var(--text-secondary)" }}>
                From {INC_MONTHS_SHORT[inc.fiscalMonth - 1]} — {isBasic ? "Monthly Basic" : "Annual CTC"}
              </span>
              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                <span style={{ fontWeight:600 }}>
                  {cur(isBasic ? inc.newMonthlyBasic : inc.newCTC)}{isBasic ? " / mo" : " / yr"}
                </span>
                <button onClick={() => remove(inc.id)} style={{ color:"var(--accent-danger)", background:"transparent", border:"none", cursor:"pointer" }}><X size={20} /></button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ fontSize:11, color:"var(--text-faint)", fontStyle:"italic" }}>No increments added. Add up to 2 mid-year salary changes.</div>
      )}
    </div>
  );
}

// ── Core calculation ────────────────────────────────────────────────────────
function calcNewTax(s) {
  const mode = s.salaryMode ?? "ctc";
  let actualBase, hra, flex, flexP, empEPF, beforeTax, base, daAmount;
  if (mode === "basic") {
    actualBase        = (s.monthlyBasic ?? 0) * 12;
    daAmount          = actualBase * (s.daP ?? 55) / 100;
    hra               = actualBase * (s.hraP ?? 24) / 100;
    const annualTA    = (s.monthlyTA ?? 0) * 12;
    const annualOther = (s.monthlyOther ?? 0) * 12;
    flex              = annualTA + annualOther;
    flexP             = 0;
    empEPF            = actualBase * (s.empEPFp ?? 0) / 100;
    beforeTax         = actualBase + daAmount + hra + annualTA + annualOther;
    base              = beforeTax;
  } else {
    daAmount   = 0;
    flexP      = 100 - s.baseP - s.hraP - (s.baseP * s.empEPFp / 100);
    actualBase = s.ctc  * s.baseP / 100;
    hra        = s.ctc  * s.hraP  / 100;
    flex       = s.ctc  * flexP   / 100;
    empEPF     = actualBase * s.empEPFp / 100;
    beforeTax  = s.ctc - empEPF;
    base       = s.ctc;
  }
  const stdDed     = 75000;
  const npsLimit   = actualBase * 0.14;
  const nps        = Math.min(s.nps ?? 0, npsLimit);
  const flexUsed   = s.lta + s.carEMI + s.carIns + s.fuel + s.addDed;
  const totalExempt = stdDed + nps + flexUsed + (s.profTax ?? 0);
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

  // New regime: 37% tier removed (Finance Act 2023); 25%/15%/10% tiers retained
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
  const otherPayrollDed = s.otherPayrollDed ?? 0;
  const optBase   = base * (s.optDedBaseP ?? 0) / 100;
  const optActual = actualBase * (s.optDedActualP ?? 0) / 100;
  const vpf        = s.vpf ?? 0;
  const empNPSSelf = Math.min(s.empNPSSelf ?? 0, actualBase * 0.10);
  const empNPS1B   = Math.min(s.empNPS1B   ?? 0, 50000);
  const finalInHand = incomeAfterTax - empPF - nps - vpf - empNPSSelf - empNPS1B - s.profTax - s.otherCharges - otherPayrollDed - optBase - optActual;
  const effectiveTaxRate = beforeTax > 0 ? (totalTax/beforeTax)*100 : 0;

  // Bonus Calculation (Marginal Tax)
  const bonuses = s.bonuses || [];
  const totalBonus = bonuses.reduce((acc, b) => acc + (b.amount || 0), 0);
  let bonusTax = 0;
  if (totalBonus > 0) {
    const taxWithBonus = calculateTaxLiabilityNewRegime(taxableIncome + totalBonus);
    bonusTax = taxWithBonus - totalTax; // Marginal tax on bonus
  }
  const netBonus = totalBonus - bonusTax;

  return {
    base, mode, daAmount, actualBase, hra, flex, flexP, empEPF, beforeTax, stdDed, totalExempt, flexUsed, npsLimit, nps,
    empNPS: nps,
    taxableIncome, baseTax, rebate, marginal_relief, surcharge, cess, totalTax,
    incomeAfterTax, empPF, otherPayrollDed, vpf, empNPSSelf, empNPS1B, finalInHand,
    slabBreakdown, effectiveTaxRate,
    bonuses, totalBonus, bonusTax, netBonus,
    monthly:{finalInHand:finalInHand/12, totalTax:totalTax/12},
  };
}

// ── Main component ──────────────────────────────────────────────────────────
function NewTaxCalculator({ state, setState, onAddToDashboard, onBack, isEditing = false, font, lightMode, setLightMode }) {
  const s   = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const setStep = v => setState(p => ({ ...p, step: v }));
  const step    = state.step || 0;
  const isMobile = useIsMobile();
  const { result: r, loading, error } = useCalcResult("/api/calc/new-tax", s, DEFAULT_NEW_TAX_RESULT);

  const isBasic = (s.salaryMode ?? "ctc") === "basic";
  const setFlex = field => v => {
    if (isBasic) { setState(p => ({ ...p, [field]: v })); return; }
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
    <div style={{ minHeight:"100vh", display:"flex", flexDirection:"column", background:"var(--app-bg)", color:"var(--text-primary)" }}>

      <CalcHeader
        onBack={onBack} icon={ICON_CALC}
        title="Salary Calculator"
        subtitle="New Tax Regime"
        grad={GRAD}
        helpContent={HELP.newTax} accent={ACCENT}
        lightMode={lightMode} setLightMode={setLightMode}
        stats={[
          [r.mode==="basic"?"Annual Gross":"Total CTC", lakh(r.base), "var(--color-cyan)"],
          ["Monthly In-Hand", lakh(r.monthly.finalInHand), "var(--color-green)"],
          ["Monthly Tax",     lakh(r.monthly.totalTax),    "var(--accent-danger)"],
        ]}
      />

      <CalcStatusBar loading={loading} error={error} />

      <StepNav steps={STEPS} step={step} setStep={setStep} isMobile={isMobile} accent={ACCENT} grad={GRAD} />

      <div style={{ maxWidth:960, margin:"18px auto", padding:isMobile?"0 16px 32px":"0 24px 40px", flex:1, display:"flex", flexDirection:"column", width:"100%" }}>

        {/* STEP 0 */}
        {step===0 && (
          <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:18 }}>
            {/* Mode selector */}
            <div style={{ gridColumn:"1 / -1" }}>
              <div style={{ display:"flex", gap:3, background:"var(--card-bg-subtle)", border:"1px solid var(--row-border)", borderRadius: "var(--radius-md)", padding:4, width:"fit-content" }}>
                {[["ctc","CTC-based (Private)"],["basic","Basic-based (Govt/PSU)"]].map(([v,lbl])=>(
                  <button key={v} onClick={()=>set("salaryMode")(v)} style={{ padding:"6px 16px", borderRadius: "var(--radius-md)", border:"none", cursor:"pointer", fontWeight:700, fontSize:12, background:(s.salaryMode??"ctc")===v?GRAD:"transparent", color:(s.salaryMode??"ctc")===v?"var(--button-text)":"var(--text-muted)", transition:"all 0.2s" }}>{lbl}</button>
                ))}
              </div>
            </div>
            {isBasic ? (<>
              {/* Basic mode — pay components */}
              <Card style={{ gridColumn:"1 / -1" }}>
                <SectionTitle accent={ACCENT}>Monthly Pay Components</SectionTitle>
                <Input label="Monthly Basic Pay" value={s.monthlyBasic??50000} onChange={set("monthlyBasic")} accent={ACCENT} hint="As of April 1 (start of financial year)" tip="Enter your basic pay as it was on April 1 of this financial year. If you received or expect a mid-year increment, add it in the Increment section below — the blended tax is calculated automatically." />
                <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr 1fr", gap:12, marginTop:4 }}>
                  {[["DA Component (Annual)",r.daAmount],["HRA Component (Annual)",r.hra],["TA + Allowances (Annual)",r.flex]].map(([lbl,val])=>(
                    <div key={lbl} style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--row-border)", borderRadius: "var(--radius-md)", padding:"12px 14px" }}>
                      <div style={{ color:"var(--text-muted)", fontSize:11, marginBottom:5, fontWeight:600 }}>{lbl}</div>
                      <div style={{ color:"var(--color-green)", fontWeight:700, fontSize:14 }}>{cur(val)} <span style={{ color:"var(--text-faint)", fontSize:10 }}>/ yr</span></div>
                      <div style={{ color:"var(--color-cyan)", fontWeight:600, fontSize:12, marginTop:3 }}>{cur(val/12)} <span style={{ color:"var(--text-faint)", fontSize:10 }}>/ mo</span></div>
                    </div>
                  ))}
                </div>
                <div style={{ background:"rgba(var(--accent-primary-rgb),0.07)", border:"1px solid rgba(var(--accent-primary-rgb),0.2)", borderRadius: "var(--radius-md)", padding:"12px 16px", marginTop:12, display:"flex", justifyContent:"space-between", flexWrap:"wrap", gap:16 }}>
                  <div><div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", marginBottom:4 }}>Annual Gross</div><div style={{ color:"var(--color-green)", fontWeight:800, fontSize:20 }}>{lakh(r.beforeTax)}</div></div>
                  <div><div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", marginBottom:4 }}>Monthly Gross</div><div style={{ color:"var(--color-cyan)", fontWeight:800, fontSize:20 }}>{lakh(r.beforeTax/12)}</div></div>
                </div>
              </Card>
              {/* Allowances */}
              <Card>
                <SectionTitle accent={ACCENT}>DA, HRA &amp; Allowances</SectionTitle>
                <Input label="Dearness Allowance (DA %)" value={s.daP??55} onChange={set("daP")} prefix="" suffix="%" hint="Central Govt: ~55–60%" accent={ACCENT} />
                <Input label="HRA % of Basic" value={s.hraP??24} onChange={set("hraP")} prefix="" suffix="%" hint="X City (Metro): 24% · Y City: 16% · Z City: 8%" accent={ACCENT} />
                <Input label="Monthly Transport Allowance" value={s.monthlyTA??3600} onChange={set("monthlyTA")} hint="Taxable transport allowance" accent={ACCENT} />
                <Input label="Other Monthly Allowances" value={s.monthlyOther??0} onChange={set("monthlyOther")} hint="Medical, special duty, grade pay, etc." accent={ACCENT} />
              </Card>
              {/* EPF */}
              <Card>
                <SectionTitle accent={ACCENT}>EPF / NPS</SectionTitle>
                <EPFDropdown value={s.empEPFp} onChange={set("empEPFp")} accent={ACCENT} />
                <div style={{ background:"rgba(var(--color-cyan-rgb),0.07)", border:"1px solid rgba(var(--color-cyan-rgb),0.18)", borderRadius: "var(--radius-md)", padding:"10px 13px", marginTop:8, fontSize:12, color:"var(--text-secondary)", lineHeight:1.6 }}>
                  <span style={{ color:ACCENT, fontWeight:700 }}>NPS (Central Govt):</span> Set Employer EPF % to 0. Claim employer NPS (14% of basic) under §80CCD(2) in Step 1.
                </div>
              </Card>
            </>) : (<>
              {/* CTC mode — original layout */}
              <Card style={{ gridColumn:"1 / -1" }}>
                <SectionTitle accent={ACCENT}>Annual CTC</SectionTitle>
                <Input label="Total Annual CTC" value={s.ctc} onChange={set("ctc")} accent={ACCENT} hint="As of April 1 (start of financial year)" tip="Enter your CTC as it was on April 1 of this financial year. If your CTC changed mid-year due to an increment, add it in the Increment section below — the blended tax across salary periods is calculated automatically." />
                <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr 1fr", gap:12, marginTop:4 }}>
                  {[["Actual Base (incl. DA)",r.actualBase],["HRA Component",r.hra],["Flexible Benefits",r.flex]].map(([label,val])=>(
                    <div key={label} style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--row-border)", borderRadius: "var(--radius-md)", padding:"12px 14px" }}>
                      <div style={{ color:"var(--text-muted)", fontSize:11, marginBottom:5, fontWeight:600 }}>{label}</div>
                      <div style={{ color:"var(--color-green)", fontWeight:700, fontSize:14 }}>{cur(val)} <span style={{ color:"var(--text-faint)", fontSize:10 }}>/ yr</span></div>
                      <div style={{ color:"var(--color-cyan)", fontWeight:600, fontSize:12, marginTop:3 }}>{cur(val/12)} <span style={{ color:"var(--text-faint)", fontSize:10 }}>/ mo</span></div>
                    </div>
                  ))}
                </div>
              </Card>
              <Card>
                <SectionTitle accent={ACCENT}>Component Percentages</SectionTitle>
                <Input label="Actual Base % of CTC (B)" value={s.baseP} onChange={v => set("baseP")(Math.max(0, Math.min(100, v)))} prefix="" suffix="%" hint="~40–50%" accent={ACCENT} tip="Basic + DA as % of CTC. Typically 40–50% in private sector. Drives EPF, HRA, and Employer NPS limits." />
                <Input label="HRA % of CTC (H)" value={s.hraP} onChange={v => set("hraP")(Math.max(0, Math.min(100, v)))} prefix="" suffix="%" hint="typically 20–25%" accent={ACCENT} tip="Fully taxable in new regime. Only affects the CTC breakdown — no HRA exemption is available here." />
                <ReadOnlyField label="Flexible Benefits % of CTC" value={`${r.flexP.toFixed(2)}%`} formulaHint="100 − B − H − (B×PF%)" accent={ACCENT} />
                {r.flexP < 0 && (
                  <div style={{ color:"var(--accent-danger)", fontSize:12, marginTop:6, padding:"7px 10px", background:"rgba(var(--accent-danger-rgb),0.08)", borderRadius: "var(--radius-md)", border:"1px solid rgba(var(--accent-danger-rgb),0.2)" }}>
                    ⚠ Component percentages exceed 100% — reduce Base % or HRA %.
                  </div>
                )}
              </Card>
              <Card>
                <SectionTitle accent={ACCENT}>EPF</SectionTitle>
                <EPFDropdown value={s.empEPFp} onChange={set("empEPFp")} accent={ACCENT} />
                <div style={{ background:"rgba(var(--color-cyan-rgb),0.07)", border:"1px solid rgba(var(--color-cyan-rgb),0.18)", borderRadius: "var(--radius-md)", padding:"10px 13px", marginTop:8, fontSize:12, color:"var(--text-secondary)", lineHeight:1.6 }}>
                  <span style={{ color:ACCENT, fontWeight:700 }}>NPS (Private/PSU):</span> Set Employer EPF % to 0. Claim employer NPS (up to 10% of basic) under §80CCD(2) in Step 1.
                </div>
                <div style={{ background:"rgba(var(--color-cyan-rgb),0.08)", border:"1px solid rgba(var(--color-cyan-rgb),0.2)", borderRadius: "var(--radius-md)", padding:"11px 14px", marginTop:8 }}>
                  <div style={{ color:"var(--color-cyan)", fontSize:12, fontWeight:700, marginBottom:3 }}>Before-Tax Gross</div>
                  <div style={{ color:"var(--text-primary)", fontWeight:800, fontSize:18 }}>{lakh(r.beforeTax)}</div>
                  <div style={{ color:"var(--text-muted)", fontSize:12 }}>CTC – Employer EPF</div>
                </div>
              </Card>
            </>)}
            
            {/* Bonuses Section */}
            <div style={{ gridColumn:"1 / -1" }}>
              <Card>
                 <SectionTitle accent={ACCENT}>Optional Annual Bonuses</SectionTitle>
                 <div style={{ fontSize:12, color:"var(--text-secondary)", marginBottom:4, lineHeight:1.4 }}>
                    Add irregular income components (e.g., Performance Bonus). These are taxed at your highest slab rate (Marginal Tax).
                 </div>
                 <BonusPanel bonuses={s.bonuses||[]} setBonuses={v => set("bonuses")(v)} accent={ACCENT} />
              </Card>
            </div>

            {/* Mid-Year Increment Section */}
            <div style={{ gridColumn:"1 / -1" }}>
              <Card>
                <SectionTitle accent={ACCENT}>Mid-Year Increment</SectionTitle>
                <div style={{ fontSize:12, color:"var(--text-secondary)", marginBottom:4, lineHeight:1.4 }}>
                  Got a salary hike mid-year? Add up to 2 increments. TDS is automatically recalculated using the Indian payroll blended method.
                </div>
                <IncrementSection
                  increments={s.increments||[]}
                  setIncrements={v => set("increments")(v)}
                  isBasic={isBasic}
                  accent={ACCENT}
                />
              </Card>
            </div>
          </div>
        )}

        {/* STEP 1 */}
        {step===1 && (
          <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:18 }}>
            <Card>
              <SectionTitle accent={ACCENT}>NPS Deduction</SectionTitle>
              <CappedInput label="Section 80CCD(2) — Employer NPS" value={s.nps} onChange={set("nps")} limit={r.npsLimit} hint="up to 14% of basic" accent={ACCENT} tip="The main deduction available in the new regime. Employer's NPS contribution — up to 10% of basic (or 14% for govt employees) — is fully exempt from tax." />
              <div style={{ background:"rgba(var(--color-cyan-rgb),0.07)", border:"1px solid rgba(var(--color-cyan-rgb),0.18)", borderRadius: "var(--radius-md)", padding:"11px 14px", marginTop:4 }}>
                <div style={{ color:ACCENT, fontSize:12, fontWeight:700, marginBottom:4 }}>Auto-applied Deductions</div>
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
              {!isBasic && <FlexBar used={r.flexUsed} total={r.flex} grad={GRAD} accent={ACCENT} />}
            </Card>
          </div>
        )}

        {/* STEP 2 */}
        {step===2 && (
          <div style={{ display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:18 }}>
            <Card>
              <SectionTitle accent={ACCENT}>Employee Salary Deductions</SectionTitle>
              <Input label="Employee PF % of Basic"    value={s.empPFp}       onChange={set("empPFp")}       prefix="" suffix="%" accent={ACCENT} />
              <Input label="VPF — Voluntary PF (Annual)" value={s.vpf ?? 0}   onChange={set("vpf")}          hint="goes into EPF account, earns 8.15%" accent={ACCENT} tip="Extra EPF contribution above mandatory 12%. Earns 8.15% tax-free. Reduces take-home but has no additional tax deduction in new regime." />
              <Input label="Own NPS §80CCD(1) (Annual)" value={s.empNPSSelf ?? 0} onChange={set("empNPSSelf")}
                hint={`max ₹${Math.round((r.actualBase||0)*0.10/100)*100 || "10% of basic"} · in-hand deduction only (no tax benefit in new regime)`} accent={ACCENT} />
              <Input label="Own NPS §80CCD(1B) (Annual)" value={s.empNPS1B ?? 0} onChange={set("empNPS1B")}
                hint="extra ₹50,000 · in-hand deduction only (no tax benefit in new regime)" accent={ACCENT} />
              <Input label="Professional Tax (Annual)" value={s.profTax}      onChange={set("profTax")}      accent={ACCENT} />
              <Input label="Other Charges (Annual)"    value={s.otherCharges} onChange={set("otherCharges")} accent={ACCENT} />
            </Card>
            <Card>
              <SectionTitle accent={ACCENT}>Other Payroll Deductions</SectionTitle>
              <Input label="Other Payroll Deductions (Annual)" value={s.otherPayrollDed ?? 0} onChange={set("otherPayrollDed")}
                hint="ESPP, salary advance recovery, club membership, or any other employer-deducted amount" accent={ACCENT} />
              <div style={{ background:"rgba(var(--accent-primary-rgb),0.08)", border:"1px solid rgba(var(--accent-primary-rgb),0.2)", borderRadius: "var(--radius-md)", padding:"12px 14px", marginTop:8 }}>
                <div style={{ color:"var(--color-green)", fontSize:12, fontWeight:700, marginBottom:4 }}>Estimated Monthly In-Hand</div>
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
                {label:"Annual In-Hand",  val:lakh(r.finalInHand),              col:"var(--color-green)", bg:"rgba(var(--accent-primary-rgb),0.1)",  border:"rgba(var(--accent-primary-rgb),0.2)"},
                {label:"Monthly In-Hand", val:lakh(r.monthly.finalInHand),      col:"var(--color-cyan)", bg:"rgba(var(--color-cyan-rgb),0.1)",  border:"rgba(var(--color-cyan-rgb),0.2)"},
                {label:"Total Tax",       val:lakh(r.totalTax),                 col:"var(--accent-danger)", bg:"rgba(var(--accent-danger-rgb),0.1)",   border:"rgba(244,63,94,0.2)"},
                {label:"Eff. Tax Rate",   val:`${r.effectiveTaxRate.toFixed(2)}%`, col:"var(--color-orange)", bg:"rgba(var(--color-orange-rgb),0.1)", border:"rgba(var(--color-orange-rgb),0.2)"},
              ].map(({label,val,col,bg,border})=>(
                <StatCard key={label} label={label} value={val} col={col} bg={bg} border={border} />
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
                  {isBasic ? (<>
                    <Row label="Annual Basic Pay"                             value={lakh(r.actualBase)} />
                    {r.daAmount > 0 && <Row label="Dearness Allowance (DA)"  value={cur(r.daAmount)} />}
                    <Row label="HRA Component"                                value={cur(r.hra)} />
                    {r.flex > 0 && <Row label="TA + Other Allowances"         value={cur(r.flex)} />}
                    {r.empEPF > 0 && <Row label="Employer EPF / NPS"          value={cur(r.empEPF)} />}
                    <Row label="Annual Gross Salary"                          value={lakh(r.beforeTax)} bold />
                  </>) : (<>
                    <Row label="Total CTC"                                    value={lakh(s.ctc)} />
                    <Row label="Actual Base"                                  value={cur(r.actualBase)} />
                    <Row label="HRA Component"                                value={cur(r.hra)} />
                    <Row label={`Flexible Benefits (${r.flexP.toFixed(2)}%)`} value={cur(r.flex)} />
                    <Row label="Employer EPF (deducted)"                      value={`\u2013 ${cur(r.empEPF)}`} />
                    <Row label="Before-Tax Gross"                             value={lakh(r.beforeTax)} bold />
                  </>)}
                  <div style={{ height:12 }} />
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Deductions Summary</div>
                  <Row label="Standard Deduction"                           value={cur(r.stdDed)} />
                  <Row label="Employer NPS (80CCD2)"                        value={cur(r.nps)} muted={r.nps===0} sub />
                  <Row label="Flex Deductions (LTA + Car + Fuel)"           value={cur(r.flexUsed)} muted={r.flexUsed===0} sub />
                  {s.profTax > 0 && <Row label="Professional Tax §16(iii)" value={cur(s.profTax)} sub />}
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
                  <Row label="Income After Tax"     value={lakh(r.incomeAfterTax)} />
                  <Row label="Employee PF"          value={`– ${cur(r.empPF)}`} />
                  {r.nps > 0 && <Row label="Employer NPS §80CCD(2)" value={`– ${cur(r.nps)}`} />}
                  {(r.vpf ?? 0) > 0 && <Row label="VPF" value={`– ${cur(r.vpf)}`} />}
                  {(r.empNPSSelf ?? 0) > 0 && <Row label="Own NPS §80CCD(1)" value={`– ${cur(r.empNPSSelf)}`} />}
                  {(r.empNPS1B ?? 0) > 0 && <Row label="Own NPS §80CCD(1B)" value={`– ${cur(r.empNPS1B)}`} />}
                  <Row label="Professional Tax"     value={`– ${cur(s.profTax)}`} />
                  {s.otherCharges > 0 && <Row label="Other Charges"      value={`– ${cur(s.otherCharges)}`} />}
                  {(r.otherPayrollDed ?? 0) > 0 && <Row label="Other Payroll Deductions" value={`– ${cur(r.otherPayrollDed)}`} />}
                  <div style={{ height:1, background:"var(--row-border)", margin:"6px 0" }} />

                  <Row label="Annual In-Hand (Regular)"       value={lakh(r.finalInHand)} bold highlight="green" />
                  <div style={{ background:"rgba(var(--accent-primary-rgb),0.04)", border:"1px solid rgba(var(--accent-primary-rgb),0.15)", borderRadius:"var(--radius-md)", padding:"10px 12px", marginTop:8 }}>
                    <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Monthly Payslip Estimate</div>
                    <Row label="Gross Monthly"              value={cur(r.beforeTax / 12)} />
                    <Row label="Income Tax"                 value={`– ${cur(r.monthly.totalTax)}`}          highlight="red" sub />
                    <Row label="Employee PF"                value={`– ${cur(r.empPF / 12)}`}                sub />
                    {r.nps > 0       && <Row label="Employer NPS §80CCD(2)"  value={`– ${cur(r.nps / 12)}`}          sub />}
                    {(r.vpf ?? 0) > 0       && <Row label="VPF"                      value={`– ${cur(r.vpf / 12)}`}          sub />}
                    {(r.empNPSSelf ?? 0) > 0 && <Row label="Own NPS §80CCD(1)"       value={`– ${cur(r.empNPSSelf / 12)}`}    sub />}
                    {(r.empNPS1B ?? 0) > 0   && <Row label="Own NPS §80CCD(1B)"      value={`– ${cur(r.empNPS1B / 12)}`}     sub />}
                    {s.profTax > 0   && <Row label="Professional Tax"          value={`– ${cur(s.profTax / 12)}`}       sub />}
                    {s.otherCharges > 0     && <Row label="Other Charges"             value={`– ${cur(s.otherCharges / 12)}`}  sub />}
                    {(r.otherPayrollDed ?? 0) > 0 && <Row label="Other Payroll Ded." value={`– ${cur(r.otherPayrollDed / 12)}`} sub />}
                    <div style={{ height:1, background:"rgba(var(--accent-primary-rgb),0.25)", margin:"6px 0" }} />
                    <Row label="Monthly In-Hand"            value={cur(r.monthly.finalInHand)}               bold highlight="green" />
                  </div>

                  {r.totalBonus > 0 && (
                    <div style={{ marginTop:12, padding:"10px 12px", background:"rgba(var(--accent-primary-rgb),0.06)", border:"1px solid rgba(var(--accent-primary-rgb),0.15)", borderRadius:"var(--radius-md)" }}>
                      <div style={{ color:"var(--color-green)", fontSize:11, fontWeight:700, textTransform:"uppercase", marginBottom:8 }}>Bonus Breakdown</div>
                      <div style={{ overflowX:"auto" }}>
                        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:11 }}>
                          <thead>
                            <tr>{["Bonus","Month","Gross","TDS","Net In-Hand"].map(h=>(
                              <th key={h} style={{ textAlign:"left", padding:"4px 6px", color:"var(--text-muted)", fontWeight:700, fontSize:10, textTransform:"uppercase", borderBottom:"1px solid rgba(var(--accent-primary-rgb),0.2)" }}>{h}</th>
                            ))}</tr>
                          </thead>
                          <tbody>
                            {(r.bonuses||[]).map((b,i)=>(
                              <tr key={b.id??i}>
                                <td style={{ padding:"5px 6px", color:"var(--text-secondary)" }}>{b.label}</td>
                                <td style={{ padding:"5px 6px", color:"var(--text-muted)", fontSize:10 }}>{b.fiscalMonth!=null?INC_MONTHS_SHORT[b.fiscalMonth-1]:"-"}</td>
                                <td style={{ padding:"5px 6px" }}>{cur(b.amount)}</td>
                                <td style={{ padding:"5px 6px", color:"var(--accent-danger)" }}>–{cur(b.tdsAmount??0)}</td>
                                <td style={{ padding:"5px 6px", color:"var(--color-green)", fontWeight:700 }}>{cur(b.netAmount??b.amount)}</td>
                              </tr>
                            ))}
                            <tr style={{ borderTop:"1px solid rgba(var(--accent-primary-rgb),0.2)" }}>
                              <td colSpan={2} style={{ padding:"5px 6px", fontWeight:700, color:"var(--text-secondary)" }}>Total</td>
                              <td style={{ padding:"5px 6px", fontWeight:700 }}>{cur(r.totalBonus)}</td>
                              <td style={{ padding:"5px 6px", fontWeight:700, color:"var(--accent-danger)" }}>–{cur(r.bonusTax)}</td>
                              <td style={{ padding:"5px 6px", fontWeight:800, color:"var(--color-green)" }}>{cur(r.netBonus)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </Card>

            {r.incrementPeriods?.length > 0 && (
              <Card>
                <SectionTitle accent={ACCENT}>Salary Period Breakdown (Mid-Year Increment)</SectionTitle>
                <div style={{ overflowX:"auto" }}>
                  <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12 }}>
                    <thead>
                      <tr style={{ background:"var(--card-bg-subtle)" }}>
                        {["Period","Months","Monthly Gross","Monthly TDS","Monthly In-Hand"].map(h => (
                          <th key={h} style={{ textAlign:"left", padding:"8px 10px", color:"var(--text-muted)", fontWeight:700, fontSize:11, textTransform:"uppercase", letterSpacing:0.5, borderBottom:"1px solid var(--row-border)" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {r.incrementPeriods.map((p, i) => (
                        <tr key={i} style={{ borderBottom:"1px solid var(--row-border)" }}>
                          <td style={{ padding:"10px", fontWeight:600, color:"var(--text-primary)" }}>{p.label}</td>
                          <td style={{ padding:"10px", color:"var(--text-secondary)" }}>{p.months}</td>
                          <td style={{ padding:"10px", color:"var(--color-green)", fontWeight:600 }}>{cur(p.monthlyGross)}</td>
                          <td style={{ padding:"10px", color:"var(--accent-danger)", fontWeight:600 }}>{cur(p.monthlyTDS)}</td>
                          <td style={{ padding:"10px", color:"var(--color-cyan)", fontWeight:700 }}>{cur(p.monthlyInHand)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div style={{ fontSize:11, color:"var(--text-muted)", marginTop:8, lineHeight:1.5 }}>
                  TDS is recalculated at each increment point — blended annual income is re-projected and the remaining tax is distributed over remaining months.
                </div>
              </Card>
            )}

          </div>
        )}

        <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:22, gap:10 }}>
          <button onClick={()=>setStep(Math.max(0,step-1))} disabled={step===0}
            style={{ padding:"11px 26px", borderRadius: "var(--radius-md)", border:"1.5px solid var(--input-border)", background:"var(--card-bg)", color:step===0?"var(--text-disabled)":"var(--text-secondary)", fontWeight:700, fontSize:14, cursor:step===0?"not-allowed":"pointer", flexShrink:0 }}>Back</button>
          <div style={{ display:"flex", gap:10, flexWrap:"wrap", justifyContent:"flex-end" }}>
            {step<3
              ?<button onClick={()=>setStep(step+1)} style={{ padding:"11px 30px", borderRadius: "var(--radius-md)", border:"none", background:GRAD, color:"var(--button-text)", fontWeight:700, fontSize:14, cursor:"pointer", boxShadow:"0 4px 16px rgba(var(--color-blue-rgb),0.35)" }}>Next</button>
              :<button onClick={()=>setStep(0)} style={{ padding:"11px 26px", borderRadius: "var(--radius-md)", border:"none", background:GRAD, color:"var(--button-text)", fontWeight:700, fontSize:14, cursor:"pointer" }}>Edit Inputs</button>
            }
          </div>
        </div>
      </div>

      <FloatingCalculator grad={GRAD} primary={ACCENT} shadow="rgba(var(--color-blue-rgb),0.3)" />
      <FloatingAddToDashboard
        onPin={onAddToDashboard === undefined ? undefined : typeof onAddToDashboard !== "function" ? onAddToDashboard : () => { const { step: _s, ...clean } = state; onAddToDashboard({ ...clean, _finalInHand: r.finalInHand }); }}
        grad={GRAD}
        shadow="rgba(var(--color-blue-rgb),0.3)"
        isEditing={isEditing}
      />
    </div>
  );
}

export default NewTaxCalculator;
