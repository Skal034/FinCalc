// ─────────────────────────────────────────────────────────────────────────────
// OLD TAX REGIME SALARY CALCULATOR  •  FY 2025–26
// Standalone source file — also integrated into finance-planner.jsx
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useMemo } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from "recharts";

const GRAD   = "linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)";
const STEPS  = ["Salary & HRA", "Section 80 Deductions", "Other Deductions", "Results"];
const COLORS = ["#10b981", "#ef4444", "#f59e0b", "#8b5cf6", "#06b6d4"];

const inr  = n => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(n));
const cur  = n => `₹${inr(n)}`;
const lakh = n => {
  if (Math.abs(n) >= 10000000) return `₹${(n/10000000).toFixed(2)} Cr`;
  if (Math.abs(n) >= 100000)   return `₹${(n/100000).toFixed(2)} L`;
  return cur(n);
};

// ── Core calculation ──────────────────────────────────────────────────────────
export function calcOldTax(s) {
  const base = s.ctc;
  const flexP      = 100 - s.baseP - s.hraP - (s.baseP * s.empEPFp / 100);
  const actualBase = s.ctc  * s.baseP / 100;
  const hra        = s.ctc  * s.hraP  / 100;
  const flex       = s.ctc  * flexP   / 100;
  const empEPF     = actualBase * s.empEPFp / 100;
  const beforeTax  = s.ctc - empEPF + s.bonus;

  // HRA exemption — minimum of three values
  const metroFactor = s.isMetro ? 0.5 : 0.4;
  const hraExempt   = s.rentPaid > 0
    ? Math.min(actualBase * metroFactor, hra, Math.max(0, s.rentPaid - actualBase * 0.1))
    : 0;

  // Dynamic limits
  const selfLimit   = s.selfSenior   ? 50000  : 25000;
  const parentLimit = s.parentAge === "none" ? 0 : (s.parentAge === "senior" ? 50000 : 25000);
  const d80DDLimit  = s.ddSevere  ? 125000 : 75000;
  const d80DDBLimit = s.ddbSenior ? 100000 : 40000;
  const d80ULimit   = s.uSevere   ? 125000 : 75000;
  const d80CCD2Limit = 0.1 * actualBase;
  const b24BLimit   = s.loanType  === "letout" ? Infinity : s.loanType === "repair" ? 30000 : 200000;

  // Capped deductions
  const c80C   = Math.min(s.sec80C,   150000);
  const c80CCD = Math.min(s.sec80CCD, 50000);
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
  const c24B   = b24BLimit === Infinity ? s.sec24B : Math.min(s.sec24B, b24BLimit);
  const c80EE  = Math.min(s.sec80EE,  50000);
  const c80EEA = Math.min(s.sec80EEA, 150000);

  const flexUsed = s.lta + s.carEMI + s.carIns + s.fuel + s.addDed;
  const stdDed   = 50000;

  const totalExempt =
    c80C + c80CCD + c80CCD2 + c80DSelf + c80DParent + c80DD + c80DDB + c80E + c80U +
    c80TTA + c80EEB + c80GGA + c80GGC + c24B + c80EE + c80EEA +
    flexUsed + stdDed + s.profTax + hraExempt;

  const taxableIncome = Math.max(0, beforeTax - totalExempt);

  // Old regime slabs
  const slabs = [
    { min: 0,       max: 250000,   rate: 0,    label: "₹0–2.5L"  },
    { min: 250000,  max: 500000,   rate: 0.05, label: "₹2.5–5L"  },
    { min: 500000,  max: 1000000,  rate: 0.20, label: "₹5–10L"   },
    { min: 1000000, max: Infinity, rate: 0.30, label: ">₹10L"    },
  ];
  let baseTax = 0;
  const slabBreakdown = [];
  for (const sl of slabs) {
    if (taxableIncome > sl.min) {
      const upper = sl.max === Infinity ? taxableIncome : Math.min(taxableIncome, sl.max);
      const tax   = (upper - sl.min) * sl.rate;
      baseTax += tax;
      slabBreakdown.push({ name: `${sl.label}(${sl.rate*100}%)`, tax: Math.round(tax), rate: sl.rate * 100 });
    }
  }

  // Rebate 87A: up to ₹12,500 if taxable income ≤ 5 L
  let rebate = 0;
  if (taxableIncome <= 500000) rebate = baseTax;
  const taxAfterRebate = baseTax - rebate;

  // ── Surcharge (Old Regime: up to 37% above ₹5Cr) ─────────────────────────
  // Step 1: determine rate and the lower threshold boundary
  let surchargeRate = 0, surchargeThreshold = 0, lowerSurchargeRate = 0;
  if      (taxableIncome > 50_000_000) { surchargeRate = 0.37; surchargeThreshold = 50_000_000; lowerSurchargeRate = 0.25; }
  else if (taxableIncome > 20_000_000) { surchargeRate = 0.25; surchargeThreshold = 20_000_000; lowerSurchargeRate = 0.15; }
  else if (taxableIncome > 10_000_000) { surchargeRate = 0.15; surchargeThreshold = 10_000_000; lowerSurchargeRate = 0.10; }
  else if (taxableIncome >  5_000_000) { surchargeRate = 0.10; surchargeThreshold =  5_000_000; lowerSurchargeRate = 0.00; }

  // Step 2: raw surcharge = rate applied to tax (not income)
  let surcharge = taxAfterRebate * surchargeRate;

  // Step 3: marginal relief — ensure tax+surcharge doesn't exceed threshold tax + excess income
  if (surchargeRate > 0) {
    // Base tax at the lower threshold (for marginal relief comparison)
    let baseTaxAtThreshold = 0;
    for (const sl of slabs) {
      if (surchargeThreshold > sl.min) {
        const upper = sl.max === Infinity ? surchargeThreshold : Math.min(surchargeThreshold, sl.max);
        baseTaxAtThreshold += (upper - sl.min) * sl.rate;
      }
    }
    // Tax at threshold inclusive of its own surcharge (no 87A rebate since thresholds >> rebate limit)
    const taxAtThreshold = baseTaxAtThreshold * (1 + lowerSurchargeRate);
    const incrIncome     = taxableIncome - surchargeThreshold;
    const maxAllowedTax  = taxAtThreshold + incrIncome;
    if (taxAfterRebate + surcharge > maxAllowedTax) {
      surcharge = Math.max(0, maxAllowedTax - taxAfterRebate);
    }
  }

  const cess    = (taxAfterRebate + surcharge) * 0.04;
  const totalTax = taxAfterRebate + surcharge + cess;
  const incomeAfterTax = beforeTax - totalTax;
  const empPF    = actualBase * s.empPFp / 100;
  const optBase  = s.ctc * s.optDedBaseP / 100;
  const optActual = actualBase * s.optDedActualP / 100;
  const finalInHand = incomeAfterTax - empPF - s.profTax - s.otherCharges - optBase - optActual;
  const effectiveTaxRate = beforeTax > 0 ? (totalTax / beforeTax) * 100 : 0;

  return {
    base, actualBase, hra, flex, flexP, empEPF, beforeTax, stdDed, totalExempt,
    taxableIncome, baseTax, rebate, surcharge, cess, totalTax, hraExempt, flexUsed,
    incomeAfterTax, empPF, finalInHand, slabBreakdown, effectiveTaxRate,
    selfLimit, parentLimit, d80DDLimit, d80DDBLimit, d80ULimit, d80CCD2Limit, b24BLimit,
    c80C, c80CCD, c80CCD2,c80DSelf, c80DParent, c80DD, c80DDB, c80E, c80U, c80TTA, c80EEB, c80GGA, c80GGC, c24B, c80EE, c80EEA,
    monthly: { finalInHand: finalInHand / 12, totalTax: totalTax / 12 },
  };
}

// ── Shared style base ─────────────────────────────────────────────────────────
const inputBase = { width:"100%", boxSizing:"border-box", background:"var(--input-bg)", border:"1.5px solid var(--input-border)", borderRadius:10, color:"var(--text-primary)", fontSize:15, fontWeight:600, outline:"none", transition:"border-color 0.2s" };
const FOCUS = "#8b5cf6";

// ── Input field (text-based, no leading zero) ─────────────────────────────────
function OInput({ label, value, onChange, prefix="₹", suffix, hint, disabled }) {
  const [raw, setRaw] = useState(value === 0 ? "" : String(value));
  useMemo(() => { setRaw(value === 0 ? "" : String(value)); }, [value]);
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>
        {label}{hint && <span style={{ color:"var(--text-faint)", fontWeight:400, textTransform:"none", marginLeft:6 }}>({hint})</span>}
      </label>
      <div style={{ position:"relative" }}>
        {prefix && <span style={{ position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", color:"var(--text-muted)", fontSize:14, fontWeight:700, zIndex:1 }}>{prefix}</span>}
        <input type="text" inputMode="decimal" value={raw} placeholder="0" disabled={disabled}
          onChange={e => { setRaw(e.target.value); onChange(parseFloat(e.target.value) || 0); }}
          onFocus={e => !disabled && (e.target.style.borderColor = FOCUS)}
          onBlur={e => { e.target.style.borderColor="var(--input-border)"; if(!raw||raw==="-") { setRaw(""); onChange(0); } else setRaw(String(parseFloat(raw)||0)); }}
          style={{ ...inputBase, padding:`11px ${suffix?"42px":"13px"} 11px ${prefix?"28px":"13px"}`, opacity: disabled ? 0.45 : 1, cursor: disabled ? "not-allowed" : "text" }}
        />
        {suffix && <span style={{ position:"absolute", right:12, top:"50%", transform:"translateY(-50%)", color:"var(--text-muted)", fontSize:13, fontWeight:600 }}>{suffix}</span>}
      </div>
    </div>
  );
}

// ── Capped input (shows limit + error) ───────────────────────────────────────
function CappedInput({ label, value, onChange, limit, hint }) {
  const [raw, setRaw] = useState(value === 0 ? "" : String(value));
  useMemo(() => { setRaw(value === 0 ? "" : String(value)); }, [value]);
  const safeLimit = Math.round(limit);
  const parsed = parseFloat(raw) || 0;
  const over = safeLimit !== Infinity && parsed > safeLimit;
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>
        {label}
        {safeLimit !== Infinity && <span style={{ color:"var(--text-faint)", fontWeight:400, textTransform:"none", marginLeft:6 }}>max {cur(safeLimit)}</span>}
      </label>
      <div style={{ position:"relative" }}>
        <span style={{ position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", color:"var(--text-muted)", fontSize:14, fontWeight:700, zIndex:1 }}>₹</span>
        <input type="text" inputMode="decimal" value={raw} placeholder="0"
          onChange={e => { const str = e.target.value; setRaw(str); const v = parseFloat(str)||0; if (safeLimit === Infinity || v <= safeLimit) onChange(v); }}
          onFocus={e => e.target.style.borderColor = over ? "#ef4444" : FOCUS}
          onBlur={e => { e.target.style.borderColor = over ? "#ef4444" : "var(--input-border)"; if(!raw) { setRaw(""); onChange(0); } }}
          style={{ ...inputBase, padding:"11px 13px 11px 28px", borderColor: over ? "#ef4444" : "var(--input-border)" }}
        />
      </div>
      {over && <div style={{ color:"#ef4444", fontSize:11, marginTop:4, fontWeight:600 }}>⚠ Exceeds limit of {cur(safeLimit)}</div>}
      {!over && safeLimit !== Infinity && safeLimit > 0 && value > 0 && (
        <div style={{ color:"var(--text-muted)", fontSize:11, marginTop:4 }}>Used {((value/safeLimit)*100).toFixed(0)}% of limit</div>
      )}
    </div>
  );
}

// ── Small dropdown ────────────────────────────────────────────────────────────
function OSelect({ label, value, onChange, options }) {
  return (
    <div style={{ marginBottom:16 }}>
      {label && <label style={{ display:"block", color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>{label}</label>}
      <div style={{ position:"relative" }}>
        <select value={value} onChange={e=>onChange(e.target.value)}
          style={{ ...inputBase, padding:"11px 38px 11px 13px", appearance:"none", WebkitAppearance:"none", cursor:"pointer" }}
          onFocus={e=>e.target.style.borderColor=FOCUS} onBlur={e=>e.target.style.borderColor="var(--input-border)"}>
          {options.map(([v,l])=><option key={v} value={v} style={{ background:"var(--tooltip-bg)", color:"var(--text-primary)" }}>{l}</option>)}
        </select>
        <span style={{ position:"absolute", right:12, top:"50%", transform:"translateY(-50%)", pointerEvents:"none", color:"var(--text-muted)" }}>▾</span>
      </div>
    </div>
  );
}

// ── Toggle (Yes/No checkbox row) ──────────────────────────────────────────────
function OToggle({ label, value, onChange }) {
  return (
    <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
      <span style={{ color:"var(--text-secondary)", fontSize:13, fontWeight:600 }}>{label}</span>
      <div onClick={()=>onChange(!value)} style={{ width:46, height:24, borderRadius:999, background: value ? "linear-gradient(135deg,#6366f1,#8b5cf6)" : "var(--input-border)", cursor:"pointer", position:"relative", transition:"background 0.2s" }}>
        <div style={{ position:"absolute", top:3, left: value ? 24 : 3, width:18, height:18, borderRadius:"50%", background:"#fff", transition:"left 0.2s", boxShadow:"0 1px 4px rgba(0,0,0,0.3)" }} />
      </div>
    </div>
  );
}

// ── Layout helpers ────────────────────────────────────────────────────────────
const OCard = ({ children, style }) => <div style={{ background:"var(--card-bg)", border:"1px solid var(--card-border)", borderRadius:16, padding:22, ...style }}>{children}</div>;
const OTitle = ({ children }) => (
  <h3 style={{ margin:"0 0 16px", color:"var(--text-primary)", fontSize:15, fontWeight:700, display:"flex", alignItems:"center", gap:8 }}>
    <span style={{ width:3, height:16, background:FOCUS, borderRadius:2, display:"inline-block" }} />{children}
  </h3>
);
const ORow = ({ label, value, bold, highlight, muted, sub }) => (
  <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:"1px solid var(--row-border)", opacity:muted?0.45:1 }}>
    <span style={{ color:bold?"var(--text-heading)":"var(--text-secondary)", fontSize:sub?12:13, fontWeight:bold?700:400 }}>{label}</span>
    <span style={{ color:highlight==="green"?"#10b981":highlight==="red"?"#ef4444":highlight==="yellow"?"#f59e0b":"var(--text-primary)", fontSize:13, fontWeight:bold?700:600, background:highlight?(highlight==="green"?"rgba(16,185,129,0.1)":highlight==="red"?"rgba(239,68,68,0.1)":"rgba(245,158,11,0.1)"):"transparent", padding:highlight?"2px 8px":0, borderRadius:6 }}>{value}</span>
  </div>
);
const ICONS = {
  calculator: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="28" height="28"><rect x="2" y="5" width="20" height="16" rx="2" ry="2"/><path d="M8 9h8M8 13h8M8 17h4"/><line x1="16" y1="9" x2="16" y2="17"/></svg>,
};

const OTooltip = ({ active, payload }) => {
  if (!active||!payload?.length) return null;
  return <div style={{ background:"var(--tooltip-bg)", border:"1px solid var(--input-border)", borderRadius:10, padding:"10px 16px" }}><div style={{ color:"var(--text-secondary)", fontSize:12, marginBottom:4 }}>{payload[0].name}</div><div style={{ color:"var(--text-primary)", fontWeight:700 }}>{cur(payload[0].value)}</div></div>;
};

// ── EPF dropdown ──────────────────────────────────────────────────────────────
function OEPFDropdown({ value, onChange }) {
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>Employer EPF % of Basic (PF)</label>
      <div style={{ position:"relative" }}>
        <select value={value} onChange={e=>onChange(parseFloat(e.target.value))}
          style={{ ...inputBase, padding:"11px 38px 11px 13px", appearance:"none", WebkitAppearance:"none", cursor:"pointer" }}
          onFocus={e=>e.target.style.borderColor=FOCUS} onBlur={e=>e.target.style.borderColor="var(--input-border)"}>
          {Array.from({length:13},(_,i)=>i).map(v=>(
            <option key={v} value={v} style={{ background:"var(--tooltip-bg)", color:"var(--text-primary)" }}>
              {v}%{v===12?" (Standard)":v===0?" (No EPF)":""}
            </option>
          ))}
        </select>
        <span style={{ position:"absolute", right:12, top:"50%", transform:"translateY(-50%)", pointerEvents:"none", color:"var(--text-muted)" }}>▾</span>
      </div>
    </div>
  );
}

// ── ReadOnly field ────────────────────────────────────────────────────────────
const OReadOnly = ({ label, value, formulaHint }) => (
  <div style={{ marginBottom:16 }}>
    <label style={{ display:"block", color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>
      {label}
      <span style={{ marginLeft:8, background:"rgba(139,92,246,0.15)", color:FOCUS, fontSize:10, fontWeight:700, padding:"1px 7px", borderRadius:999 }}>AUTO</span>
    </label>
    <div className="flex-row-lock" style={{ ...inputBase, padding:"11px 13px", background:"rgba(99,102,241,0.07)", border:"1.5px solid rgba(99,102,241,0.25)", color:"#a5b4fc", cursor:"not-allowed", display:"flex", alignItems:"center", justifyContent:"space-between", gap:8 }}>
      <span style={{ fontWeight:700, fontSize:15 }}>{value}</span>
      {formulaHint && <span style={{ fontSize:11, color:"#4338ca", background:"rgba(99,102,241,0.12)", padding:"2px 8px", borderRadius:6, whiteSpace:"nowrap" }}>{formulaHint}</span>}
    </div>
  </div>
);

// ── Flex utilisation bar ──────────────────────────────────────────────────────
function FlexBar({ used, total }) {
  const pct = total > 0 ? Math.min((used / total) * 100, 100) : 0;
  const rem = total - used;
  return (
    <div style={{ background:"rgba(99,102,241,0.07)", border:"1px solid rgba(99,102,241,0.2)", borderRadius:10, padding:"12px 14px", marginTop:4 }}>
      <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", marginBottom:6 }}>
        <span style={{ color:"var(--text-secondary)", fontSize:11, fontWeight:700 }}>FLEX UTILISATION</span>
        <span style={{ color: rem < 0 ? "#ef4444" : "#10b981", fontSize:11, fontWeight:700 }}>
          {rem < 0 ? `⚠ Over by ${cur(Math.abs(rem))}` : `${cur(rem)} remaining`}
        </span>
      </div>
      <div style={{ background:"var(--chip-bg)", borderRadius:999, height:6, overflow:"hidden" }}>
        <div style={{ width:`${pct}%`, height:"100%", background: pct >= 100 ? "#ef4444" : GRAD, borderRadius:999, transition:"width 0.3s" }} />
      </div>
      <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", marginTop:5 }}>
        <span style={{ color:"var(--text-muted)", fontSize:11 }}>Used: {cur(used)}</span>
        <span style={{ color:"var(--text-muted)", fontSize:11 }}>Total flex: {cur(total)}</span>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ══════════════════════════════════════════════════════════════════════════════
function OldTaxCalculator({ state, setState, onBack, font = "'Inter', sans-serif" }) {
  const s = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const setStep = v => setState(p => ({ ...p, step: v }));
  const step = state.step || 0;

  const r   = useMemo(() => calcOldTax(s), [s]);

  // flex-capped setters
  const setFlex = (field) => v => {
    const others = ["lta","carEMI","carIns","fuel","addDed"].filter(f=>f!==field).reduce((a,f)=>a+s[f],0);
    setState(p => ({ ...p, [field]: Math.min(v, Math.max(0, r.flex - others)) }));
  };

  const pieData = [
    { name:"Take-Home",          value:Math.round(r.finalInHand) },
    { name:"Income Tax",         value:Math.round(r.totalTax) },
    { name:"Employee PF",        value:Math.round(r.empPF) },
    { name:"Prof. Tax & Others", value:Math.round(s.profTax + s.otherCharges) },
  ].filter(d=>d.value>0);

  return (
    <div style={{ minHeight:"100vh", display:"flex", flexDirection:"column", background:"var(--app-bg)", fontFamily:font, color:"var(--text-primary)" }}>

      {/* ── Header ── */}
      <div style={{ background:"var(--header-bg)", borderBottom:"1px solid var(--chip-bg)", padding:"13px 24px", display:"flex", alignItems:"center", gap:13, flexWrap:"wrap", position:"sticky", top:0, zIndex:50 }}>
        <button onClick={()=>onBack?.()} style={{ background:"var(--chip-bg)", border:"1px solid var(--input-border)", borderRadius:8, color:"var(--text-secondary)", padding:"7px 14px", cursor:"pointer", fontSize:13, fontWeight:700 }}>← Home</button>
        <div style={{ width:36, height:36, borderRadius:10, background:GRAD, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff" }}>{ICONS.calculator}</div>
        <div>
          <div style={{ fontSize:16, fontWeight:800 }}>Salary Calculator</div>
          <div style={{ fontSize:11, fontWeight:700, background:GRAD, WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent" }}>Old Tax Regime · FY 2025–26</div>
        </div>
        <div className="flex-row-lock" style={{ marginLeft:"auto", display:"flex", gap:10, flexWrap:"wrap" }}>
          {[["Total Base", lakh(r.base), "#1072b9"],["Monthly In-Hand", lakh(r.monthly.finalInHand), "#10b981"],["Monthly Tax", lakh(r.monthly.totalTax), "#ef4444"]].map(([lbl,val,col])=>(
            <div key={lbl} style={{ background:"var(--input-bg)", border:"1px solid var(--card-border)", borderRadius:10, padding:"5px 12px", textAlign:"center" }}>
              <div style={{ fontSize:9, color:"var(--text-muted)", textTransform:"uppercase", letterSpacing:0.5, fontWeight:700 }}>{lbl}</div>
              <div style={{ fontSize:13, fontWeight:800, color:col }}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Step Nav ── */}
      <div className="flex-row-lock" style={{ display:"flex", padding:"18px 24px 0", maxWidth:960, margin:"0 auto" }}>
        {STEPS.map((st,i)=>(
          <div key={st} onClick={()=>setStep(i)} style={{ flex:1, cursor:"pointer", textAlign:"center", position:"relative" }}>
            <div style={{ width:30, height:30, borderRadius:"50%", margin:"0 auto 5px", background:i<=step?GRAD:"var(--chip-bg)", border:`2px solid ${i<=step?"transparent":"var(--input-border)"}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:12, fontWeight:800, color:i<=step?"#fff":"var(--text-faint)", transition:"all 0.3s" }}>{i<step?"✓":i+1}</div>
            <div style={{ fontSize:10, fontWeight:700, color:i===step?"#8b5cf6":"var(--text-faint)" }}>{st}</div>
            {i<STEPS.length-1 && <div style={{ position:"absolute", top:14, left:"55%", width:"90%", height:2, backgroundColor:i<step?"#6366f1":"var(--chip-bg)" }} />}
          </div>
        ))}
      </div>

      <div style={{ maxWidth:960, margin:"18px auto", padding:"0 24px 40px", flex:1, display:"flex", flexDirection:"column" }}>

        {/* ══ STEP 0: Salary Structure + HRA inputs ══ */}
        {step===0 && (
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:18 }}>

            {/* CTC summary */}
            <OCard style={{ gridColumn:"1 / -1" }}>
              <OTitle>Annual CTC</OTitle>
              <OInput label="Total Annual CTC" value={s.ctc} onChange={set("ctc")} />
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:"12px 16px", marginTop:4 }}>
                {[["Actual Base (incl. DA)", r.actualBase],["HRA Component", r.hra],["Flexible Benefits", r.flex]].map(([label,val])=>(
                  <div key={label} style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--row-border)", borderRadius:10, padding:"10px 12px" }}>
                    <div style={{ color:"var(--text-muted)", fontSize:11, marginBottom:5, fontWeight:600 }}>{label}</div>
                    <div style={{ color:"#10b981", fontWeight:700, fontSize:14 }}>{cur(val)} <span style={{ color:"var(--text-faint)", fontSize:10 }}>/ yr</span></div>
                    <div style={{ color:"#a5b4fc", fontWeight:600, fontSize:12, marginTop:3 }}>{cur(val/12)} <span style={{ color:"var(--text-faint)", fontSize:10 }}>/ mo</span></div>
                  </div>
                ))}
              </div>
            </OCard>

            {/* Component % */}
            <OCard>
              <OTitle>Component Percentages</OTitle>
              <OInput label="Actual Base % of CTC (B)" value={s.baseP} onChange={set("baseP")} prefix="" suffix="%" hint="~40–50%" />
              <OInput label="HRA % of CTC (H)" value={s.hraP} onChange={set("hraP")} prefix="" suffix="%" />
              <OReadOnly label="Flexible Benefits % of CTC" value={`${r.flexP.toFixed(2)}%`} formulaHint="100 − B − H − (B×PF%)" />
            </OCard>

            {/* EPF & Bonus */}
            <OCard>
              <OTitle>EPF & Bonus</OTitle>
              <OEPFDropdown value={s.empEPFp} onChange={set("empEPFp")} />
              <OInput label="Additional Bonus Income" value={s.bonus} onChange={set("bonus")} hint="annual" />
              <div style={{ background:"rgba(99,102,241,0.08)", border:"1px solid rgba(99,102,241,0.2)", borderRadius:10, padding:"11px 14px" }}>
                <div style={{ color:"#818cf8", fontSize:12, fontWeight:700, marginBottom:3 }}>💡 Before-Tax Gross</div>
                <div style={{ color:"var(--text-primary)", fontWeight:800, fontSize:18 }}>{lakh(r.beforeTax)}</div>
                <div style={{ color:"var(--text-muted)", fontSize:12 }}>CTC – Employer EPF + Bonus</div>
              </div>
            </OCard>

            {/* HRA inputs */}
            <OCard>
              <OTitle>HRA Exemption Inputs</OTitle>
              <OInput label="Annual Rent Paid" value={s.rentPaid} onChange={set("rentPaid")} hint="0 if not renting" />
              <OToggle label="Metro City? (Mumbai / Delhi / Chennai / Kolkata)" value={s.isMetro} onChange={set("isMetro")} />
              {s.rentPaid > 0 && (
                <div style={{ background:"rgba(16,185,129,0.07)", border:"1px solid rgba(16,185,129,0.2)", borderRadius:10, padding:"11px 14px", marginTop:8 }}>
                  <div style={{ color:"#10b981", fontSize:12, fontWeight:700, marginBottom:8 }}>HRA Exemption Breakdown</div>
                  <ORow label={`(i) ${s.isMetro?"50":"40"}% of Basic`}          value={cur(r.actualBase*(s.isMetro?0.5:0.4))} />
                  <ORow label="(ii) HRA Received"                                value={cur(r.hra)} />
                  <ORow label="(iii) Rent Paid – 10% of Basic"                  value={cur(Math.max(0,s.rentPaid-r.actualBase*0.1))} />
                  <ORow label="HRA Exemption (min of i, ii, iii)"                value={cur(r.hraExempt)} bold highlight="green" />
                </div>
              )}
            </OCard>
          </div>
        )}

        {/* ══ STEP 1: Section 80 Deductions ══ */}
        {step===1 && (
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:18 }}>
            <OCard>
              <OTitle>Primary Deductions</OTitle>
              <CappedInput label="Section 80C" value={s.sec80C} onChange={set("sec80C")} limit={150000} hint="PF+PPF+ELSS+LIC etc." />
              <CappedInput label="Section 80CCD(1B) — Additional NPS" value={s.sec80CCD} onChange={set("sec80CCD")} limit={50000} hint="over & above 80C" />
              <CappedInput label="Section 80CCD(2) — Employer contribution to NPS" value={s.sec80CCD2} onChange={set("sec80CCD2")} limit={r.d80CCD2Limit} hint="up to 10% of basic salary" />

              {/* 80D — dynamic limit */}
              <div style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--chip-bg)", borderRadius:12, padding:"14px", marginBottom:16 }}>
                <div style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 80D — Mediclaim</div>
                <div style={{ display:"grid", gridTemplateColumns:"2fr 2fr", gap:"0 12px", marginBottom:10 }}>
                  <OSelect label="Self/Family age" value={s.selfSenior?"senior":"below60"} onChange={v=>set("selfSenior")(v==="senior")} options={[["below60","Below 60"],["senior","Senior (60+)"]]} />
                  <CappedInput label="" value={s.sec80DSelf} onChange={set("sec80DSelf")} limit={r.selfLimit} hint={`limit ${cur(r.selfLimit)}`} />
                  <OSelect label="Parents" value={s.parentAge} onChange={set("parentAge")} options={[["none","No parents"],["below60","Below 60"],["senior","Senior (60+)"]]} />
                  <CappedInput label="" value={s.sec80DParent} onChange={set("sec80DParent")} limit={r.parentLimit} hint={`limit ${cur(r.parentLimit)}`} />
                </div>
              </div>

              {/* 80DD */}
              <div style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--chip-bg)", borderRadius:12, padding:"14px", marginBottom:16 }}>
                <div style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 80DD — Handicapped Dependent</div>
                <OToggle label="Severely handicapped? (80% or more)" value={s.ddSevere} onChange={set("ddSevere")} />
                <CappedInput label="" value={s.sec80DD} onChange={set("sec80DD")} limit={r.d80DDLimit} hint={`limit ${cur(r.d80DDLimit)}`} />
              </div>
            </OCard>

            <OCard>
              <OTitle>Additional Deductions</OTitle>

              {/* 80DDB */}
              <div style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--chip-bg)", borderRadius:12, padding:"14px", marginBottom:16 }}>
                <div style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 80DDB — Specified Diseases</div>
                <OToggle label="Patient is senior citizen (60+)?" value={s.ddbSenior} onChange={set("ddbSenior")} />
                <CappedInput label="" value={s.sec80DDB} onChange={set("sec80DDB")} limit={r.d80DDBLimit} hint={`limit ${cur(r.d80DDBLimit)}`} />
              </div>

              <OInput label="Section 80E — Education Loan Interest" value={s.sec80E} onChange={set("sec80E")} hint="no upper limit" />

              {/* 80U */}
              <div style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--chip-bg)", borderRadius:12, padding:"14px", marginBottom:16 }}>
                <div style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 80U — Physically Handicapped (Self)</div>
                <OToggle label="Severe disability (80% or more)?" value={s.uSevere} onChange={set("uSevere")} />
                <CappedInput label="" value={s.sec80U} onChange={set("sec80U")} limit={r.d80ULimit} hint={`limit ${cur(r.d80ULimit)}`} />
              </div>

              <CappedInput label="Section 80TTA — Savings Account Interest" value={s.sec80TTA} onChange={set("sec80TTA")} limit={10000} />
              <CappedInput label="Section 80EEB — Electric Vehicle Loan" value={s.sec80EEB} onChange={set("sec80EEB")} limit={150000} />
            </OCard>
          </div>
        )}

        {/* ══ STEP 2: Other Deductions ══ */}
        {step===2 && (
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:18 }}>
            <OCard>
              <OTitle>Donations & Property</OTitle>
              <OInput label="Section 80GGA — Donation to Charity" value={s.sec80GGA} onChange={set("sec80GGA")} hint="scientific research" />
              <OInput label="Section 80GGC — Donation to Political Party" value={s.sec80GGC} onChange={set("sec80GGC")} />

              {/* 24B */}
              <div style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--chip-bg)", borderRadius:12, padding:"14px", marginBottom:16 }}>
                <div style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 24B — Home Loan Interest</div>
                <OSelect label="Property type" value={s.loanType} onChange={set("loanType")} options={[["selfoccupied","Self-occupied (max ₹2L)"],["repair","Repair/Renewal (max ₹30K)"],["letout","Let-out (no limit)"]]} />
                <CappedInput label="Interest paid" value={s.sec24B} onChange={set("sec24B")} limit={r.b24BLimit} />
              </div>

              <CappedInput label="Section 80EE — Additional Home Loan Interest" value={s.sec80EE} onChange={set("sec80EE")} limit={50000} />
              <CappedInput label="Section 80EEA — Affordable Housing Loan" value={s.sec80EEA} onChange={set("sec80EEA")} limit={150000} />
            </OCard>

            <OCard>
              <OTitle>Flexible Component Deductions</OTitle>
              <OInput label="Leave Travel Allowance" value={s.lta}    onChange={setFlex("lta")}    hint="up to flex" />
              <OInput label="Car EMI"                 value={s.carEMI} onChange={setFlex("carEMI")} hint="up to flex" />
              <OInput label="Car Insurance"           value={s.carIns} onChange={setFlex("carIns")} hint="up to flex" />
              <OInput label="Fuel & Maintenance"      value={s.fuel}   onChange={setFlex("fuel")}   hint="as per policy" />
              <OInput label="Other Deductions"        value={s.addDed} onChange={setFlex("addDed")} />
              <FlexBar used={r.flexUsed} total={r.flex} />

              <div style={{ marginTop:16, background:"rgba(245,158,11,0.07)", border:"1px solid rgba(245,158,11,0.2)", borderRadius:10, padding:"11px 14px" }}>
                <div style={{ color:"#f59e0b", fontSize:12, fontWeight:700, marginBottom:6 }}>📌 Auto-applied Deductions</div>
                <ORow label="Standard Deduction"  value={cur(r.stdDed)} sub />
                {r.hraExempt > 0 && <ORow label="HRA Exemption" value={cur(r.hraExempt)} sub />}
              </div>
            </OCard>

            {/* Employee deductions (step 2 bottom row) */}
            <OCard>
              <OTitle>Employee Salary Deductions</OTitle>
              <OInput label="Employee PF % of Basic" value={s.empPFp} onChange={set("empPFp")} prefix="" suffix="%" />
              <OInput label="Professional Tax (Annual)" value={s.profTax} onChange={set("profTax")} />
              <OInput label="Other Charges (Annual)" value={s.otherCharges} onChange={set("otherCharges")} />
            </OCard>

            <OCard>
              <OTitle>Optional Deductions</OTitle>
              <OInput label="Optional Deductions (% of CTC)" value={s.optDedBaseP} onChange={set("optDedBaseP")} prefix="" suffix="%" />
              <OInput label="Optional Deductions (% of Basic)" value={s.optDedActualP} onChange={set("optDedActualP")} prefix="" suffix="%" />
              <div style={{ background:"rgba(16,185,129,0.08)", border:"1px solid rgba(16,185,129,0.2)", borderRadius:10, padding:"12px 14px", marginTop:8 }}>
                <div style={{ color:"#10b981", fontSize:12, fontWeight:700, marginBottom:4 }}>💰 Estimated Monthly In-Hand</div>
                <div style={{ color:"var(--text-primary)", fontWeight:800, fontSize:24 }}>{lakh(r.monthly.finalInHand)}</div>
                <div style={{ color:"var(--text-muted)", fontSize:12 }}>After all deductions & taxes</div>
              </div>
            </OCard>
          </div>
        )}

        {/* ══ STEP 3: Results ══ */}
        {step===3 && (
          <div>
            {/* Summary cards */}
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(165px,1fr))", gap:14, marginBottom:18 }}>
              {[
                { label:"Annual In-Hand",  val:lakh(r.finalInHand),           col:"#10b981", bg:"rgba(16,185,129,0.1)",  border:"rgba(16,185,129,0.2)",  icon:"💰" },
                { label:"Monthly In-Hand", val:lakh(r.monthly.finalInHand),   col:"#818cf8", bg:"rgba(99,102,241,0.1)",  border:"rgba(99,102,241,0.2)",  icon:"📅" },
                { label:"Total Tax",       val:lakh(r.totalTax),              col:"#ef4444", bg:"rgba(239,68,68,0.1)",   border:"rgba(239,68,68,0.2)",   icon:"🧾" },
                { label:"Eff. Tax Rate",   val:`${r.effectiveTaxRate.toFixed(2)}%`, col:"#f59e0b", bg:"rgba(245,158,11,0.1)", border:"rgba(245,158,11,0.2)", icon:"📊" },
              ].map(({label,val,col,bg,border,icon})=>(
                <div key={label} style={{ background:bg, border:`1px solid ${border}`, borderRadius:14, padding:"15px 18px" }}>
                  <div style={{ fontSize:20, marginBottom:6 }}>{icon}</div>
                  <div style={{ color:col, fontWeight:800, fontSize:20 }}>{val}</div>
                  <div style={{ color:"var(--text-muted)", fontSize:12, fontWeight:600 }}>{label}</div>
                </div>
              ))}
            </div>

            {/* Charts */}
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:18, marginBottom:18 }}>
              <OCard>
                <OTitle>Income Breakdown</OTitle>
                <ResponsiveContainer width="100%" height={300} >
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="45%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value" stroke="none">
                      {pieData.map((_,i)=><Cell key={i} fill={COLORS[i]} />)}
                    </Pie>
                    <Tooltip content={<OTooltip />} />
                    <Legend wrapperStyle={{ paddingTop: "10px" }} formatter={v=><span style={{ color:"var(--text-secondary)", fontSize:11 }}>{v}</span>} />
                  </PieChart>
                </ResponsiveContainer>
              </OCard>
              <OCard>
                <OTitle>Tax Slab Breakdown</OTitle>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={r.slabBreakdown} margin={{ top:5, right:10, left: -35, bottom:5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
                    <XAxis dataKey="name" tick={{ fill:"var(--text-muted)", fontSize:9 }} />
                    <YAxis tickFormatter={v => v >= 100000 ? `${(v/100000).toFixed(0)}L` : v >= 1000 ? `${(v/1000).toFixed(0)}k` : v} tick={{ fill:"var(--text-muted)", fontSize:9 }} />                    <Tooltip content={<OTooltip />} />
                    <Bar dataKey="tax" name="Tax" fill="#8b5cf6" radius={[5,5,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </OCard>
            </div>

            {/* Full breakdown table */}
            <OCard>
              <OTitle>Full Salary Breakdown</OTitle>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 40px" }}>
                <div>
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Salary Structure</div>
                  <ORow label="Total CTC"                          value={lakh(s.ctc)} />
                  <ORow label="Actual Base"                        value={cur(r.actualBase)} />
                  <ORow label="HRA Component"                      value={cur(r.hra)} />
                  <ORow label={`Flexible Benefits (${r.flexP.toFixed(2)}%)`} value={cur(r.flex)} />
                  <ORow label="Employer EPF (deducted)"            value={`– ${cur(r.empEPF)}`} />
                  <ORow label="Bonus"                              value={cur(s.bonus)} muted={s.bonus===0} />
                  <ORow label="Before-Tax Gross"                   value={lakh(r.beforeTax)} bold />

                  <div style={{ height:12 }} />
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Deductions Summary</div>
                  <ORow label="Standard Deduction"                 value={cur(r.stdDed)} />
                  <ORow label="HRA Exemption"                      value={cur(r.hraExempt)} muted={r.hraExempt===0} />
                  <ORow label="80C"                                value={cur(r.c80C)} muted={r.c80C===0} sub />
                  <ORow label="80CCD + 80CCD2 + 80D + 80DD + 80DDB + 80E + 80U" value={cur(r.c80CCD+r.c80CCD2+r.c80DSelf+r.c80DParent+r.c80DD+r.c80DDB+r.c80E+r.c80U)} muted={r.c80CCD+r.c80CCD2+r.c80DSelf+r.c80DParent+r.c80DD+r.c80DDB+r.c80E+r.c80U===0} sub />
                  <ORow label="80TTA + 80EEB + 80GGA + 80GGC"     value={cur(r.c80TTA+r.c80EEB+r.c80GGA+r.c80GGC)} muted={r.c80TTA+r.c80EEB===0} sub />
                  <ORow label="24B + 80EE + 80EEA"                 value={cur(r.c24B+r.c80EE+r.c80EEA)} muted={r.c24B+r.c80EE===0} sub />
                  <ORow label="Flex Deductions (LTA + Car + Fuel)" value={cur(r.flexUsed)} muted={r.flexUsed===0} sub />
                  <ORow label="Professional Tax"                   value={cur(s.profTax)} sub />
                  <ORow label="Total Exemptions"                   value={lakh(r.totalExempt)} bold />
                  <ORow label="Taxable Income"                     value={lakh(r.taxableIncome)} bold highlight="red" />
                </div>
                <div>
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Tax Computation</div>
                  {r.slabBreakdown.filter(sb=>sb.tax>0).map((sb,i)=><ORow key={i} label={`Slab @ ${sb.rate}%`} value={cur(sb.tax)} />)}
                  <ORow label="Rebate u/s 87A"                     value={r.rebate>0?`– ${cur(r.rebate)}`:"Nil"} muted={r.rebate===0} />
                  <ORow label="Surcharge"                          value={r.surcharge>0?cur(r.surcharge):"Nil"} muted={r.surcharge===0} />
                  <ORow label="Cess (4%)"                          value={cur(r.cess)} />
                  <ORow label="Total Tax"                          value={lakh(r.totalTax)} bold highlight="red" />

                  <div style={{ height:12 }} />
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Take-Home</div>
                  <ORow label="Income After Tax"                   value={lakh(r.incomeAfterTax)} />
                  <ORow label="Employee PF"                        value={`– ${cur(r.empPF)}`} />
                  <ORow label="Professional Tax"                   value={`– ${cur(s.profTax)}`} />
                  <ORow label="Annual In-Hand"                     value={lakh(r.finalInHand)} bold highlight="green" />
                  <ORow label="Monthly In-Hand"                    value={lakh(r.monthly.finalInHand)} bold highlight="green" />
                </div>
              </div>
            </OCard>
          </div>
        )}

        {/* ── Navigation ── */}
        <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", marginTop:22 }}>
          <button onClick={()=>setStep(Math.max(0,step-1))} disabled={step===0}
            style={{ padding:"11px 26px", borderRadius:10, border:"1.5px solid var(--input-border)", background:"var(--card-bg)", color:step===0?"var(--text-disabled)":"var(--text-secondary)", fontWeight:700, fontSize:14, cursor:step===0?"not-allowed":"pointer" }}>← Back</button>
          {step<3
            ? <button onClick={()=>setStep(step+1)} style={{ padding:"11px 30px", borderRadius:10, border:"none", background:GRAD, color:"#fff", fontWeight:700, fontSize:14, cursor:"pointer", boxShadow:"0 4px 16px rgba(99,102,241,0.4)" }}>Next →</button>
            : <button onClick={()=>setStep(0)} style={{ padding:"11px 26px", borderRadius:10, border:"none", background:GRAD, color:"#fff", fontWeight:700, fontSize:14, cursor:"pointer" }}>Edit Inputs ✏️</button>
          }
        </div>
      </div>
    </div>
  );
}

export default OldTaxCalculator;
