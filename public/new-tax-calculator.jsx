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
import { useAuth } from "./auth-context";
import { X, AlertTriangle } from "lucide-react";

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
  empPF: 0, otherPayrollDed: 0, empNPSSelf: 0, empNPS1B: 0,
  finalInHand: 0, slabBreakdown: [],
  effectiveTaxRate: 0, bonuses: [], totalBonus: 0, bonusTax: 0, netBonus: 0,
  monthly: { finalInHand: 0, totalTax: 0 },
};

// Indian fiscal year short month names (Apr = index 0, fiscalMonth 1)
const INC_MONTHS_SHORT = ["Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec","Jan","Feb","Mar"];

// ── Bonus month options (all 12 fiscal months) ───────────────────────────────
const BONUS_FISCAL_MONTHS = [
  {value:1,label:"April"},{value:2,label:"May"},{value:3,label:"June"},
  {value:4,label:"July"},{value:5,label:"August"},{value:6,label:"September"},
  {value:7,label:"October"},{value:8,label:"November"},{value:9,label:"December"},
  {value:10,label:"January"},{value:11,label:"February"},{value:12,label:"March"},
];

// ── Bonus Management Component ──────────────────────────────────────────────
function BonusPanel({ bonuses=[], setBonuses, accent, maxBonuses=5 }) {
  const [label,       setLabel]       = useState("");
  const [fiscalMonth, setFiscalMonth] = useState(1);
  const [amount,      setAmount]      = useState("");

  const add = () => {
    if (!label.trim() || !amount || bonuses.length >= maxBonuses) return;
    const val = parseFloat(amount.replace(/,/g, ""));
    if (!val) return;
    setBonuses([...bonuses, { id: Date.now(), label: label.trim(), amount: val, fiscalMonth }]);
    setLabel(""); setAmount("");
  };
  const remove = (id) => setBonuses(bonuses.filter(b => b.id !== id));
  const totalBonus = bonuses.reduce((s,b) => s + b.amount, 0);

  return (
    <div style={{ background:"var(--card-bg-subtle)", borderRadius:"var(--radius-md)", padding:"12px 14px", border:"1px solid var(--row-border)", marginTop:16 }}>
      <div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform:"uppercase", marginBottom:8 }}>
        Optional Annual Bonuses (Max {maxBonuses})
      </div>
      {bonuses.length < maxBonuses && (
        <div style={{ display:"flex", flexDirection:"column", gap:8, marginBottom:10 }}>
          <div style={{ display:"flex", gap:8 }}>
            <input
              placeholder="Bonus Name"
              value={label} onChange={e=>setLabel(e.target.value)}
              onKeyDown={e=>e.key==="Enter"&&add()}
              onFocus={e=>e.target.style.borderColor=accent}
              onBlur={e=>e.target.style.borderColor="var(--input-border)"}
              style={{ ...inputBase, flex:1, minWidth:0, padding:"8px 10px", fontSize: "var(--fs-text)" }}
            />
            <select
              value={fiscalMonth} onChange={e=>setFiscalMonth(Number(e.target.value))}
              style={{ ...inputBase, flex:"0 0 110px", width:"110px", padding:"8px 10px", fontSize: "var(--fs-text)" }}
            >
              {BONUS_FISCAL_MONTHS.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div style={{ display:"flex", gap:8 }}>
            <input
              inputMode="decimal" placeholder="₹ Amount"
              value={amount}
              onChange={e=>{const v=e.target.value.replace(/,/g,"");if(v===""||/^\d*\.?\d*$/.test(v))setAmount(v?fmtINR(v):"");}}
              onKeyDown={e=>e.key==="Enter"&&add()}
              onFocus={e=>e.target.style.borderColor=accent}
              onBlur={e=>e.target.style.borderColor="var(--input-border)"}
              style={{ ...inputBase, flex:1, minWidth:0, padding:"8px 10px", fontSize: "var(--fs-text)" }}
            />
            <button onClick={add} style={{ padding:"0 16px", background:accent, color:"var(--button-text)", border:"none", borderRadius:"var(--radius-md)", fontWeight: "var(--fw-bold)", cursor:"pointer", fontSize: "var(--fs-heading)", flexShrink:0 }}>+</button>
          </div>
        </div>
      )}
      {bonuses.length > 0 ? (
        <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
          {bonuses.map(b => (
            <div key={b.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", fontSize: "var(--fs-subtext)" }}>
              <span style={{ color:"var(--text-secondary)" }}>
                {b.label}
                {b.fiscalMonth != null && <span style={{ marginLeft:6, color:"var(--text-muted)", fontSize: "var(--fs-subtext)" }}>({BONUS_FISCAL_MONTHS.find(o=>o.value===b.fiscalMonth)?.label ?? ""})</span>}
              </span>
              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                <span style={{ fontWeight: "var(--fw-bold)" }}>{lakh(b.amount)}</span>
                <button onClick={()=>remove(b.id)} style={{ color:"var(--accent-danger)", background:"transparent", border:"none", cursor:"pointer" }}><X size={20}/></button>
              </div>
            </div>
          ))}
          <div style={{ height:1, background:"var(--row-border)", margin:"4px 0" }} />
          <div style={{ display:"flex", justifyContent:"space-between", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>
            <span>Total Bonus</span>
            <span style={{ color:accent }}>{lakh(totalBonus)}</span>
          </div>
        </div>
      ) : (
        <div style={{ fontSize: "var(--fs-subtext)", color:"var(--text-faint)", fontStyle:"italic" }}>No bonuses added. Tax will be calculated at your marginal rate.</div>
      )}
    </div>
  );
}

// ── Main component ──────────────────────────────────────────────────────────
function NewTaxCalculator({ state, setState, onAddToDashboard, onBack, isEditing = false, font, lightMode, setLightMode }) {
  const s   = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const setStep = v => setState(p => ({ ...p, step: v }));
  const step    = state.step || 0;
  const isMobile = useIsMobile();
  const { constants } = useAuth();
  const maxBonuses = constants?.maxBonuses ?? 5;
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
                  <button key={v} onClick={()=>set("salaryMode")(v)} style={{ padding:"6px 16px", borderRadius: "var(--radius-md)", border:"none", cursor:"pointer", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", background:(s.salaryMode??"ctc")===v?GRAD:"transparent", color:(s.salaryMode??"ctc")===v?"var(--button-text)":"var(--text-muted)", transition:"all 0.2s" }}>{lbl}</button>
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
                      <div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", marginBottom:5, fontWeight: "var(--fw-bold)" }}>{lbl}</div>
                      <div style={{ color:"var(--color-green)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{cur(val)} <span style={{ color:"var(--text-faint)", fontSize: "var(--fs-subtext)" }}>/ yr</span></div>
                      <div style={{ color:"var(--color-cyan)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", marginTop:3 }}>{cur(val/12)} <span style={{ color:"var(--text-faint)", fontSize: "var(--fs-subtext)" }}>/ mo</span></div>
                    </div>
                  ))}
                </div>
                <div style={{ background:"rgba(var(--accent-primary-rgb),0.07)", border:"1px solid rgba(var(--accent-primary-rgb),0.2)", borderRadius: "var(--radius-md)", padding:"12px 16px", marginTop:12, display:"flex", justifyContent:"space-between", flexWrap:"wrap", gap:16 }}>
                  <div><div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform:"uppercase", marginBottom:4 }}>Annual Gross</div><div style={{ color:"var(--color-green)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)" }}>{lakh(r.beforeTax)}</div></div>
                  <div><div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform:"uppercase", marginBottom:4 }}>Monthly Gross</div><div style={{ color:"var(--color-cyan)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)" }}>{lakh(r.beforeTax/12)}</div></div>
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
                <div style={{ background:"rgba(var(--color-cyan-rgb),0.07)", border:"1px solid rgba(var(--color-cyan-rgb),0.18)", borderRadius: "var(--radius-md)", padding:"10px 13px", marginTop:8, fontSize: "var(--fs-subtext)", color:"var(--text-secondary)", lineHeight:1.6 }}>
                  <span style={{ color:ACCENT, fontWeight: "var(--fw-bold)" }}>NPS (Central Govt):</span> Set Employer EPF % to 0. Claim employer NPS (14% of basic) under §80CCD(2) in Step 1.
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
                      <div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", marginBottom:5, fontWeight: "var(--fw-bold)" }}>{label}</div>
                      <div style={{ color:"var(--color-green)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{cur(val)} <span style={{ color:"var(--text-faint)", fontSize: "var(--fs-subtext)" }}>/ yr</span></div>
                      <div style={{ color:"var(--color-cyan)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", marginTop:3 }}>{cur(val/12)} <span style={{ color:"var(--text-faint)", fontSize: "var(--fs-subtext)" }}>/ mo</span></div>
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
                  <div style={{ color:"var(--accent-danger)", fontSize: "var(--fs-subtext)", marginTop:6, padding:"7px 10px", background:"rgba(var(--accent-danger-rgb),0.08)", borderRadius: "var(--radius-md)", border:"1px solid rgba(var(--accent-danger-rgb),0.2)", display:"flex", alignItems:"center", gap:6 }}>
                    <AlertTriangle size={13} /> Component percentages exceed 100% — reduce Base % or HRA %.
                  </div>
                )}
              </Card>
              <Card>
                <SectionTitle accent={ACCENT}>EPF</SectionTitle>
                <EPFDropdown value={s.empEPFp} onChange={set("empEPFp")} accent={ACCENT} />
                <div style={{ background:"rgba(var(--color-cyan-rgb),0.07)", border:"1px solid rgba(var(--color-cyan-rgb),0.18)", borderRadius: "var(--radius-md)", padding:"10px 13px", marginTop:8, fontSize: "var(--fs-subtext)", color:"var(--text-secondary)", lineHeight:1.6 }}>
                  <span style={{ color:ACCENT, fontWeight: "var(--fw-bold)" }}>NPS (Private/PSU):</span> Set Employer EPF % to 0. Claim employer NPS (up to 10% of basic) under §80CCD(2) in Step 1.
                </div>
                <div style={{ background:"rgba(var(--color-cyan-rgb),0.08)", border:"1px solid rgba(var(--color-cyan-rgb),0.2)", borderRadius: "var(--radius-md)", padding:"11px 14px", marginTop:8 }}>
                  <div style={{ color:"var(--color-cyan)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom:3 }}>Before-Tax Gross</div>
                  <div style={{ color:"var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-heading)" }}>{lakh(r.beforeTax)}</div>
                  <div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)" }}>CTC – Employer EPF</div>
                </div>
              </Card>
            </>)}
            
            {/* Bonuses Section */}
            <div style={{ gridColumn:"1 / -1" }}>
              <Card>
                 <SectionTitle accent={ACCENT}>Optional Annual Bonuses</SectionTitle>
                 <div style={{ fontSize: "var(--fs-subtext)", color:"var(--text-secondary)", marginBottom:4, lineHeight:1.4 }}>
                    Add irregular income components (e.g., Performance Bonus). These are taxed at your highest slab rate (Marginal Tax).
                 </div>
                 <BonusPanel bonuses={s.bonuses||[]} setBonuses={v => set("bonuses")(v)} accent={ACCENT} maxBonuses={maxBonuses} />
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
                <div style={{ color:ACCENT, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom:4 }}>Auto-applied Deductions</div>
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
              <Input label="VPF — Voluntary PF (Annual)" value={s.vpf ?? 0} onChange={set("vpf")}
                hint="voluntary extra into same EPF account · 8.25% p.a. · no upper limit · no §80C benefit in new regime"
                tip="VPF is deposited into your EPFO account alongside mandatory EPF and earns the same 8.25% p.a. In the new regime it gives no tax deduction — it is a pure in-hand deduction and retirement investment. Combined employee contributions (EPF + VPF) above ₹2.5 lakh/year will have interest taxed." accent={ACCENT} />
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
                <div style={{ color:"var(--color-green)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom:4 }}>Estimated Monthly In-Hand</div>
                <div style={{ color:"var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)" }}>{lakh(r.monthly.finalInHand)}</div>
                <div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)" }}>After all deductions & taxes</div>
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
                    <Legend wrapperStyle={{ paddingTop:10 }} formatter={v=><span style={{ color:"var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>{v}</span>} />
                  </PieChart>
                </ResponsiveContainer>
              </Card>
              <Card>
                <SectionTitle accent={ACCENT}>Tax Slab Breakdown</SectionTitle>
                <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                  <BarChart data={r.slabBreakdown} margin={{ top:10, right:10, left:-20, bottom:5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
                    <XAxis dataKey="name" tick={{ ...AXIS_TICK, fontSize: "var(--fs-subtext)" }} />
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
                  <div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Salary Structure</div>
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
                  <div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Deductions Summary</div>
                  <Row label="Standard Deduction"                           value={cur(r.stdDed)} />
                  <Row label="Employer NPS (80CCD2)"                        value={cur(r.nps)} muted={r.nps===0} sub />
                  <Row label="Flex Deductions (LTA + Car + Fuel)"           value={cur(r.flexUsed)} muted={r.flexUsed===0} sub />
                  <Row label="Total Exemptions"                             value={lakh(r.totalExempt)} bold />
                  <Row label="Taxable Income"                               value={lakh(r.taxableIncome)} bold highlight="red" />
                </div>
                <div style={{ marginTop:isMobile?16:0 }}>
                  <div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Tax Computation</div>
                  {r.slabBreakdown.filter(sb=>sb.tax>0).map((sb,i)=><Row key={i} label={`Slab @ ${sb.rate}%`} value={cur(sb.tax)} />)}
                  <Row label="Rebate u/s 87A"    value={r.rebate>0?`– ${cur(r.rebate)}`:"Nil"} muted={r.rebate===0} />
                  <Row label="Marginal Relief"   value={r.marginal_relief>0?`– ${cur(r.marginal_relief)}`:"Nil"} muted={r.marginal_relief===0} />
                  <Row label="Surcharge"         value={r.surcharge>0?cur(r.surcharge):"Nil"} muted={r.surcharge===0} />
                  <Row label="Cess (4%)"         value={cur(r.cess)} />
                  <Row label="Total Tax"         value={lakh(r.totalTax)} bold highlight="red" />
                  <div style={{ height:12 }} />
                  <div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Take-Home</div>
                  <Row label="Income After Tax"     value={lakh(r.incomeAfterTax)} />
                  <Row label="Employee PF"          value={`– ${cur(r.empPF)}`} />
                  {(r.vpf ?? 0) > 0 && <Row label="VPF (Voluntary PF)" value={`– ${cur(r.vpf)}`} />}
                  {r.nps > 0 && <Row label="Employer NPS §80CCD(2)" value={`– ${cur(r.nps)}`} />}
                  {(r.empNPSSelf ?? 0) > 0 && <Row label="Own NPS §80CCD(1)" value={`– ${cur(r.empNPSSelf)}`} />}
                  {(r.empNPS1B ?? 0) > 0 && <Row label="Own NPS §80CCD(1B)" value={`– ${cur(r.empNPS1B)}`} />}
                  <Row label="Professional Tax"     value={`– ${cur(s.profTax)}`} />
                  {s.otherCharges > 0 && <Row label="Other Charges"      value={`– ${cur(s.otherCharges)}`} />}
                  {(r.otherPayrollDed ?? 0) > 0 && <Row label="Other Payroll Deductions" value={`– ${cur(r.otherPayrollDed)}`} />}
                  <div style={{ height:1, background:"var(--row-border)", margin:"6px 0" }} />

                  <Row label="Annual In-Hand (Regular)"       value={lakh(r.finalInHand)} bold highlight="green" />
                  <div style={{ background:"rgba(var(--accent-primary-rgb),0.04)", border:"1px solid rgba(var(--accent-primary-rgb),0.15)", borderRadius:"var(--radius-md)", padding:"10px 12px", marginTop:8 }}>
                    <div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Monthly Payslip Estimate</div>
                    <Row label="Gross Monthly"              value={cur(r.beforeTax / 12)} />
                    <Row label="Income Tax"                 value={`– ${cur(r.monthly.totalTax)}`}          highlight="red" sub />
                    <Row label="Employee PF"                value={`– ${cur(r.empPF / 12)}`}                sub />
                    {(r.vpf ?? 0) > 0 && <Row label="VPF"                   value={`– ${cur(r.vpf / 12)}`}           sub />}
                    {r.nps > 0       && <Row label="Employer NPS §80CCD(2)"  value={`– ${cur(r.nps / 12)}`}          sub />}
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
                      <div style={{ color:"var(--color-green)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform:"uppercase", marginBottom:8 }}>Bonus Breakdown</div>
                      <div style={{ overflowX:"auto" }}>
                        <table style={{ width:"100%", borderCollapse:"collapse", fontSize: "var(--fs-subtext)" }}>
                          <thead>
                            <tr>{["Bonus","Month","Gross","TDS","Net In-Hand"].map(h=>(
                              <th key={h} style={{ textAlign:"left", padding:"4px 6px", color:"var(--text-muted)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)", textTransform:"uppercase", borderBottom:"1px solid rgba(var(--accent-primary-rgb),0.2)" }}>{h}</th>
                            ))}</tr>
                          </thead>
                          <tbody>
                            {(r.bonuses||[]).map((b,i)=>(
                              <tr key={b.id??i}>
                                <td style={{ padding:"5px 6px", color:"var(--text-secondary)" }}>{b.label}</td>
                                <td style={{ padding:"5px 6px", color:"var(--text-muted)", fontSize: "var(--fs-subtext)" }}>{b.fiscalMonth!=null?INC_MONTHS_SHORT[b.fiscalMonth-1]:"-"}</td>
                                <td style={{ padding:"5px 6px" }}>{cur(b.amount)}</td>
                                <td style={{ padding:"5px 6px", color:"var(--accent-danger)" }}>–{cur(b.tdsAmount??0)}</td>
                                <td style={{ padding:"5px 6px", color:"var(--color-green)", fontWeight: "var(--fw-bold)" }}>{cur(b.netAmount??b.amount)}</td>
                              </tr>
                            ))}
                            <tr style={{ borderTop:"1px solid rgba(var(--accent-primary-rgb),0.2)" }}>
                              <td colSpan={2} style={{ padding:"5px 6px", fontWeight: "var(--fw-bold)", color:"var(--text-secondary)" }}>Total</td>
                              <td style={{ padding:"5px 6px", fontWeight: "var(--fw-bold)" }}>{cur(r.totalBonus)}</td>
                              <td style={{ padding:"5px 6px", fontWeight: "var(--fw-bold)", color:"var(--accent-danger)" }}>–{cur(r.bonusTax)}</td>
                              <td style={{ padding:"5px 6px", fontWeight: "var(--fw-bold)", color:"var(--color-green)" }}>{cur(r.netBonus)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </Card>

          </div>
        )}

        <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:22, gap:10 }}>
          <button onClick={()=>setStep(Math.max(0,step-1))} disabled={step===0}
            style={{ padding:"11px 26px", borderRadius: "var(--radius-md)", border:"1.5px solid var(--input-border)", background:"var(--card-bg)", color:step===0?"var(--text-disabled)":"var(--text-secondary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor:step===0?"not-allowed":"pointer", flexShrink:0 }}>Back</button>
          <div style={{ display:"flex", gap:10, flexWrap:"wrap", justifyContent:"flex-end" }}>
            {step<3
              ?<button onClick={()=>setStep(step+1)} style={{ padding:"11px 30px", borderRadius: "var(--radius-md)", border:"none", background:GRAD, color:"var(--button-text)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor:"pointer", boxShadow:"0 4px 16px rgba(var(--color-blue-rgb),0.35)" }}>Next</button>
              :<button onClick={()=>setStep(0)} style={{ padding:"11px 26px", borderRadius: "var(--radius-md)", border:"none", background:GRAD, color:"var(--button-text)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor:"pointer" }}>Edit Inputs</button>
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
