
import { useState, useMemo } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from "recharts";

const GRAD = "linear-gradient(135deg, #0ea5e9 0%, #06b6d4 100%)";
const STEPS = ["Salary Structure", "Tax Deductions", "Salary Deductions", "Results"];
const PIE_COLORS = ["#10b981", "#ef4444", "#f59e0b", "#8b5cf6", "#06b6d4"];

const inr = n => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(n));
const cur = n => `₹${inr(n)}`;
const lakh = n => {
  if (Math.abs(n) >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(2)} L`;
  return cur(n);
};

function calc(s) {
  const base = s.ctc;
  const flexP = 100 - s.baseP - s.hraP - (s.baseP * s.empEPFp / 100);
  const actualBase = s.ctc * s.baseP / 100;
  const hra = s.ctc * s.hraP / 100;
  const flex = s.ctc * flexP / 100;
  const empEPF = actualBase * s.empEPFp / 100;
  const beforeTax = s.ctc - empEPF + s.bonus;
  const stdDed = 75000;
  const npsLimit = actualBase * 0.14;
  const nps = Math.min(s.nps, npsLimit);
  const flexUsed = s.lta + s.carEMI + s.carIns + s.fuel + s.addDed;
  const totalExempt = stdDed + nps + s.lta + s.carEMI + s.carIns + s.fuel + s.addDed;
  const taxableIncome = Math.max(0, beforeTax - totalExempt);

  const slabs = [
    { min: 0,        max: 400000,   rate: 0,    label: "₹0–4L"    },
    { min: 400000,   max: 800000,   rate: 0.05, label: "₹4L–8L"   },
    { min: 800000,   max: 1200000,  rate: 0.10, label: "₹8L–12L"  },
    { min: 1200000,  max: 1600000,  rate: 0.15, label: "₹12L–16L" },
    { min: 1600000,  max: 2000000,  rate: 0.20, label: "₹16L–20L" },
    { min: 2000000,  max: 2400000,  rate: 0.25, label: "₹20L–24L" },
    { min: 2400000,  max: Infinity, rate: 0.30, label: ">₹24L"    },
  ];

  let baseTax = 0;
  const slabBreakdown = [];
  for (const sl of slabs) {
    if (taxableIncome > sl.min) {
      const upper = sl.max === Infinity ? taxableIncome : Math.min(taxableIncome, sl.max);
      const portion = upper - sl.min;
      const tax = portion * sl.rate;
      baseTax += tax;
      slabBreakdown.push({ name: `${sl.label}\n(${sl.rate * 100}%)`, tax: Math.round(tax), rate: sl.rate * 100 });
    }
  }

  let rebate = 0;
  if (taxableIncome <= 1200000) rebate = baseTax;
  const taxAfterRebate = baseTax - rebate;

  let marginal_relief = 0;
  if (taxableIncome > 1200000 && taxableIncome - taxAfterRebate < 1200000) marginal_relief = 1200000 - (taxableIncome - taxAfterRebate);
  const finalTax = taxAfterRebate - marginal_relief;

  // ── Surcharge (New Regime: max 25%, capped at 2Cr+) ─────────────────────
  // Step 1: determine rate and the lower threshold boundary
  let surchargeRate = 0, surchargeThreshold = 0, lowerSurchargeRate = 0;
  if      (taxableIncome > 20_000_000) { surchargeRate = 0.25; surchargeThreshold = 20_000_000; lowerSurchargeRate = 0.15; }
  else if (taxableIncome > 10_000_000) { surchargeRate = 0.15; surchargeThreshold = 10_000_000; lowerSurchargeRate = 0.10; }
  else if (taxableIncome >  5_000_000) { surchargeRate = 0.10; surchargeThreshold =  5_000_000; lowerSurchargeRate = 0.00; }

  // Step 2: raw surcharge = rate applied to tax (not income)
  let surcharge = finalTax * surchargeRate;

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
    // Tax at threshold inclusive of its own surcharge (no rebate since thresholds >> rebate limit)
    const taxAtThreshold = baseTaxAtThreshold * (1 + lowerSurchargeRate);
    const incrIncome     = taxableIncome - surchargeThreshold;
    const maxAllowedTax  = taxAtThreshold + incrIncome;
    if (finalTax + surcharge > maxAllowedTax) {
      surcharge = Math.max(0, maxAllowedTax - finalTax);
    }
  }

  const cess = (finalTax + surcharge) * 0.04;
  const totalTax = finalTax + surcharge + cess;
  const incomeAfterTax = beforeTax - totalTax;
  const empPF = actualBase * s.empPFp / 100;
  const optBase = s.ctc * s.optDedBaseP / 100;
  const optActual = actualBase * s.optDedActualP / 100;
  const finalInHand = incomeAfterTax - empPF - s.profTax - s.otherCharges - optBase - optActual;
  const effectiveTaxRate = beforeTax > 0 ? (totalTax / beforeTax) * 100 : 0;

  return {
    base, actualBase, hra, flex, flexP, empEPF, beforeTax, stdDed, totalExempt, flexUsed, npsLimit,
    taxableIncome, baseTax, rebate, marginal_relief, surcharge, cess, totalTax,
    incomeAfterTax, empPF, finalInHand, slabBreakdown, effectiveTaxRate,
    monthly: { finalInHand: finalInHand / 12, totalTax: totalTax / 12, empPF: empPF / 12 }
  };
}

const inputBase = {
  width: "100%", boxSizing: "border-box",
  background: "var(--input-bg)", border: "1.5px solid var(--input-border)",
  borderRadius: 10, color: "var(--text-primary)", fontSize: 15, fontWeight: 600, outline: "none",
  transition: "border-color 0.2s",
};
const FOCUS = "#0ea5e9";

function Input({ label, value, onChange, prefix = "₹", suffix, hint, disabled }) {
  const [raw, setRaw] = useState(value === 0 ? "" : String(value));
  useMemo(() => { setRaw(value === 0 ? "" : String(value)); }, [value]);
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: "block", color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 5, letterSpacing: 0.5, textTransform: "uppercase" }}>
        {label}{hint && <span style={{ color: "var(--text-faint)", fontWeight: 400, textTransform: "none", marginLeft: 6 }}>({hint})</span>}
      </label>
      <div style={{ position: "relative" }}>
        {prefix && <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: 14, fontWeight: 700, zIndex: 1 }}>{prefix}</span>}
        <input type="text" inputMode="decimal" value={raw} placeholder="0" disabled={disabled}
          onChange={e => { setRaw(e.target.value); onChange(parseFloat(e.target.value) || 0); }}
          onFocus={e => !disabled && (e.target.style.borderColor = FOCUS)}
          onBlur={e => { e.target.style.borderColor = "var(--input-border)"; if (!raw || raw === "-") { setRaw(""); onChange(0); } else setRaw(String(parseFloat(raw) || 0)); }}
          style={{ ...inputBase, padding: `11px ${suffix ? "42px" : "13px"} 11px ${prefix ? "28px" : "13px"}`, opacity: disabled ? 0.45 : 1, cursor: disabled ? "not-allowed" : "text" }}
        />
        {suffix && <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: 13, fontWeight: 600 }}>{suffix}</span>}
      </div>
    </div>
  );
}

const ReadOnlyField = ({ label, value, formulaHint }) => (
  <div style={{ marginBottom: 18 }}>
    <label style={{ display: "block", color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 6, letterSpacing: 0.5, textTransform: "uppercase" }}>
      {label}
      <span style={{ marginLeft: 8, background: "rgba(14,165,233,0.15)", color: "#0ea5e9", fontSize: 10, fontWeight: 700, padding: "1px 7px", borderRadius: 999, letterSpacing: 0.5 }}>AUTO</span>
    </label>
    <div className="flex-row-lock" style={{ ...inputBase, padding: "12px 14px", background: "rgba(14,165,233,0.06)", border: "1.5px solid rgba(14,165,233,0.2)", color: "#38bdf8", cursor: "not-allowed", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
      <span style={{ fontWeight: 700, fontSize: 16 }}>{value}</span>
      <span style={{ fontSize: 11, color: "#0369a1", background: "rgba(14,165,233,0.12)", padding: "3px 10px", borderRadius: 6, whiteSpace: "nowrap" }}>
        {formulaHint}
      </span>
    </div>
  </div>
);

const EPFDropdown = ({ value, onChange }) => (
  <div style={{ marginBottom: 18 }}>
    <label style={{ display: "block", color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 6, letterSpacing: 0.5, textTransform: "uppercase" }}>
      Employer EPF % of Basic (PF)
    </label>
    <div style={{ position: "relative" }}>
      <select value={value} onChange={e => onChange(parseFloat(e.target.value))}
        style={{ ...inputBase, padding: "12px 40px 12px 14px", appearance: "none", WebkitAppearance: "none", cursor: "pointer" }}
        onFocus={e => e.target.style.borderColor = "#0ea5e9"}
        onBlur={e => e.target.style.borderColor = "var(--input-border)"}
      >
        {Array.from({ length: 13 }, (_, i) => i).map(v => (
          <option key={v} value={v} style={{ background: "var(--tooltip-bg)", color: "var(--text-primary)" }}>
            {v}%{v === 12 ? " (Standard)" : v === 0 ? " (No EPF)" : ""}
          </option>
        ))}
      </select>
      <span style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "var(--text-muted)", fontSize: 13 }}>▾</span>
    </div>
  </div>
);

const Row = ({ label, value, bold, highlight, muted }) => (
  <div className="flex-row-lock" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 0", borderBottom: "1px solid var(--row-border)", opacity: muted ? 0.5 : 1 }}>
    <span style={{ color: bold ? "var(--text-heading)" : "var(--text-secondary)", fontSize: 13, fontWeight: bold ? 700 : 400 }}>{label}</span>
    <span style={{ color: highlight === "green" ? "#10b981" : highlight === "red" ? "#ef4444" : "var(--text-primary)", fontSize: 13, fontWeight: bold ? 700 : 600, background: highlight ? (highlight === "green" ? "rgba(16,185,129,0.1)" : "rgba(239,68,68,0.1)") : "transparent", padding: highlight ? "2px 8px" : "0", borderRadius: 6 }}>{value}</span>
  </div>
);

const Card = ({ children, style }) => (
  <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: 16, padding: "24px", ...style }}>{children}</div>
);


function CappedInput({ label, value, onChange, limit, hint }) {
  const [raw, setRaw] = useState(value === 0 ? "" : String(value));
  useMemo(() => { setRaw(value === 0 ? "" : String(value)); }, [value]);
  const safeLimit = Math.round(limit);
  const parsed = parseFloat(raw) || 0;
  const over = safeLimit !== Infinity && parsed > safeLimit;
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: "block", color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 5, letterSpacing: 0.5, textTransform: "uppercase" }}>
        {label}
        {safeLimit !== Infinity && <span style={{ color: "var(--text-faint)", fontWeight: 400, textTransform: "none", marginLeft: 6 }}>max {cur(safeLimit)}</span>}
      </label>
      <div style={{ position: "relative" }}>
        <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: 14, fontWeight: 700, zIndex: 1 }}>₹</span>
        <input type="text" inputMode="decimal" value={raw} placeholder="0"
          onChange={e => { const str = e.target.value; setRaw(str); const v = parseFloat(str) || 0; if (safeLimit === Infinity || v <= safeLimit) onChange(v); }}
          onFocus={e => e.target.style.borderColor = over ? "#ef4444" : FOCUS}
          onBlur={e => { e.target.style.borderColor = over ? "#ef4444" : "var(--input-border)"; if (!raw) { setRaw(""); onChange(0); } }}
          style={{ ...inputBase, padding: "11px 13px 11px 28px", borderColor: over ? "#ef4444" : "var(--input-border)" }}
        />
      </div>
      {over && <div style={{ color: "#ef4444", fontSize: 11, marginTop: 4, fontWeight: 600 }}>⚠ Exceeds limit of {cur(safeLimit)}</div>}
      {!over && safeLimit !== Infinity && safeLimit > 0 && value > 0 && (
        <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 4 }}>Used {((value / safeLimit) * 100).toFixed(0)}% of limit</div>
      )}
    </div>
  );
}

function FlexBar({ used, total }) {
  const pct = total > 0 ? Math.min((used / total) * 100, 100) : 0;
  const rem = total - used;
  return (
    <div style={{ background: "rgba(14,165,233,0.07)", border: "1px solid rgba(14,165,233,0.2)", borderRadius: 10, padding: "12px 14px", marginTop: 4 }}>
      <div className="flex-row-lock" style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={{ color: "var(--text-secondary)", fontSize: 11, fontWeight: 700 }}>FLEX UTILISATION</span>
        <span style={{ color: rem < 0 ? "#ef4444" : "#10b981", fontSize: 11, fontWeight: 700 }}>
          {rem < 0 ? `⚠ Over by ${cur(Math.abs(rem))}` : `${cur(rem)} remaining`}
        </span>
      </div>
      <div style={{ background: "var(--chip-bg)", borderRadius: 999, height: 6, overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: pct >= 100 ? "#ef4444" : GRAD, borderRadius: 999, transition: "width 0.3s" }} />
      </div>
      <div className="flex-row-lock" style={{ display: "flex", justifyContent: "space-between", marginTop: 5 }}>
        <span style={{ color: "var(--text-muted)", fontSize: 11 }}>Used: {cur(used)}</span>
        <span style={{ color: "var(--text-muted)", fontSize: 11 }}>Total flex: {cur(total)}</span>
      </div>
    </div>
  );
}

const SectionTitle = ({ children }) => (
  <h3 style={{ margin: "0 0 16px", color: "var(--text-primary)", fontSize: 16, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
    <span style={{ width: 3, height: 18, background: "#0ea5e9", borderRadius: 2, display: "inline-block" }} />
    {children}
  </h3>
);

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "var(--tooltip-bg)", border: "1px solid var(--input-border)", borderRadius: 10, padding: "10px 16px" }}>
      <div style={{ color: "var(--text-secondary)", fontSize: 12, marginBottom: 4 }}>{payload[0].name}</div>
      <div style={{ color: "var(--text-primary)", fontWeight: 700 }}>{cur(payload[0].value)}</div>
    </div>
  );
};

const ICONS = {
  calculator: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="28" height="28"><rect x="2" y="5" width="20" height="16" rx="2" ry="2"/><path d="M8 9h8M8 13h8M8 17h4"/><line x1="16" y1="9" x2="16" y2="17"/></svg>,
};

// ══════════════════════════════════════════════════════════════════════════════
// FLOATING CALCULATOR WIDGET
// ══════════════════════════════════════════════════════════════════════════════
function FloatingCalculator() {
  const [open,    setOpen]    = useState(false);
  const [display, setDisplay] = useState("0");
  const [pending, setPending] = useState(null);   // { value, op }
  const [fresh,   setFresh]   = useState(true);   // next digit starts new entry
  const [copied,  setCopied]  = useState(false);

  const BUTTONS = [
    ["C", "±", "%", "÷"],
    ["7", "8", "9", "×"],
    ["4", "5", "6", "−"],
    ["1", "2", "3", "+"],
    ["0",      ".", "="],
  ];

  const isOp  = b => ["÷","×","−","+"].includes(b);
  const toNum = s => parseFloat(s.replace(/,/g, "")) || 0;
  const fmt   = n => {
    if (!isFinite(n)) return "Error";
    const s = parseFloat(n.toPrecision(12)).toString();
    const [int, dec] = s.split(".");
    const fmtInt = parseInt(int).toLocaleString("en-IN");
    return dec !== undefined ? `${fmtInt}.${dec}` : fmtInt;
  };

  const handleBtn = (btn) => {
    if (btn === "C") {
      setDisplay("0"); setPending(null); setFresh(true); return;
    }
    if (btn === "±") {
      setDisplay(d => fmt(toNum(d) * -1)); return;
    }
    if (btn === "%") {
      setDisplay(d => fmt(toNum(d) / 100)); setFresh(true); return;
    }
    if (isOp(btn)) {
      setPending({ value: toNum(display), op: btn });
      setFresh(true); return;
    }
    if (btn === "=") {
      if (!pending) return;
      const a = pending.value, b = toNum(display);
      const ops = { "+": a+b, "−": a-b, "×": a*b, "÷": b !== 0 ? a/b : NaN };
      setDisplay(fmt(ops[pending.op]));
      setPending(null); setFresh(true); return;
    }
    if (btn === ".") {
      if (fresh) { setDisplay("0."); setFresh(false); return; }
      setDisplay(d => d.includes(".") ? d : d + ".");
      return;
    }
    // digit
    setDisplay(d => {
      if (fresh) { setFresh(false); return btn; }
      const raw = d.replace(/,/g, "").replace(/^-/, "");
      const neg  = d.startsWith("-");
      if (raw === "0" && btn !== "0") return (neg ? "-" : "") + btn;
      if (raw.length >= 15) return d;
      const next = raw + btn;
      return (neg ? "-" : "") + next.replace(/^0+(\d)/, "$1");
    });
  };

  const handleCopy = () => {
    const raw = display.replace(/,/g, "");
    navigator.clipboard.writeText(raw).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  // colour helpers
  const isActiveOp = btn => pending && pending.op === btn;
  const btnStyle = (btn) => {
    const base = {
      border: "none", borderRadius: 10, fontSize: 17, fontWeight: 600,
      cursor: "pointer", transition: "all 0.12s", userSelect: "none",
      display: "flex", alignItems: "center", justifyContent: "center",
    };
    if (btn === "=")
      return { ...base, background: "linear-gradient(135deg, #0ea5e9, #06b6d4)", color: "#fff",
                        boxShadow: "0 4px 14px rgba(14,165,233,0.45)" };
    if (isOp(btn) || btn === "%" || btn === "±")
      return { ...base, background: isActiveOp(btn) ? "rgba(14,165,233,0.35)" : "var(--chip-bg)",
                        color: "#0ea5e9", border: "1px solid rgba(14,165,233,0.25)" };
    if (btn === "C")
      return { ...base, background: "rgba(239,68,68,0.12)", color: "#ef4444",
                        border: "1px solid rgba(239,68,68,0.2)" };
    return { ...base, background: "var(--card-bg)", color: "var(--text-primary)",
                      border: "1px solid var(--card-border)" };
  };

  return (
    <>
      {/* ── Collapsed tab ──────────────────────────────────────────────── */}
      {!open && (
        <div
          onClick={() => setOpen(true)}
          title="Open Calculator"
          style={{
            position: "fixed", right: 0, top: "50%", transform: "translateY(-50%)",
            zIndex: 500, cursor: "pointer",
            background: "linear-gradient(135deg, #0ea5e9, #06b6d4)",
            borderRadius: "12px 0 0 12px",
            padding: "14px 10px", display: "flex", flexDirection: "column",
            alignItems: "center", gap: 6,
            boxShadow: "-4px 0 20px rgba(14,165,233,0.35)",
            transition: "all 0.2s",
          }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
               stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="5" width="20" height="16" rx="2"/>
            <path d="M8 9h8M8 13h8M8 17h4"/><line x1="16" y1="9" x2="16" y2="17"/>
          </svg>
          {["C","A","L","C"].map((c,i) => (
            <span key={i} style={{ color:"#fff", fontSize:10, fontWeight:800, letterSpacing:1 }}>{c}</span>
          ))}
        </div>
      )}

      {/* ── Expanded pop-up ────────────────────────────────────────────── */}
      {open && (
        <div style={{
          position: "fixed",
          right: "clamp(8px, 4vw, 16px)",
          top: "50%", transform: "translateY(-50%)",
          zIndex: 500,
          width: "clamp(240px, calc(100vw - 24px), 272px)",
          maxHeight: "calc(100vh - 24px)", overflowY: "auto",
          background: "var(--tooltip-bg)",
          border: "1px solid var(--card-border)",
          borderRadius: 18,
          boxShadow: "0 24px 60px rgba(0,0,0,0.45)",
          overflow: "hidden",
          fontFamily: "'Inter', system-ui, sans-serif",
        }}>

          {/* title bar */}
          <div className="flex-row-lock" style={{ display:"flex", alignItems:"center", justifyContent:"space-between",
                        padding:"10px 12px 8px", borderBottom:"1px solid var(--row-border)" }}>
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <div style={{ width:28, height:28, borderRadius:8,
                            background:"linear-gradient(135deg,#0ea5e9,#06b6d4)",
                            display:"flex", alignItems:"center", justifyContent:"center" }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
                     stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="5" width="20" height="16" rx="2"/>
                  <path d="M8 9h8M8 13h8M8 17h4"/><line x1="16" y1="9" x2="16" y2="17"/>
                </svg>
              </div>
              <span style={{ fontSize:13, fontWeight:700, color:"var(--text-primary)" }}>Calculator</span>
            </div>
            <button onClick={() => setOpen(false)} style={{
              background:"var(--chip-bg)", border:"1px solid var(--card-border)",
              borderRadius:7, width:26, height:26, cursor:"pointer",
              display:"flex", alignItems:"center", justifyContent:"center",
              color:"var(--text-secondary)", fontSize:14, lineHeight:1,
            }}>×</button>
          </div>

          {/* display */}
          <div style={{ padding:"10px 12px 8px", position:"relative" }}>
            <div style={{ background:"var(--card-bg)", border:"1px solid var(--card-border)",
                          borderRadius:12, padding:"12px 14px 10px" }}>
              {/* pending op hint */}
              <div style={{ fontSize:11, color:"var(--text-muted)", minHeight:16, marginBottom:4,
                            textAlign:"right", letterSpacing:0.3 }}>
                {pending ? `${pending.value.toLocaleString("en-IN")} ${pending.op}` : " "}
              </div>
              {/* main result */}
              <div style={{ fontSize: display.length > 12 ? "clamp(15px,4.5vw,20px)" : display.length > 8 ? "clamp(18px,5.5vw,24px)" : "clamp(22px,7vw,30px)",
                            fontWeight:700, color:"var(--text-primary)", textAlign:"right",
                            letterSpacing:-0.5, lineHeight:1.1, wordBreak:"break-all" }}>
                {display}
              </div>
              {/* copy button */}
              <div style={{ display:"flex", justifyContent:"flex-end", marginTop:8 }}>
                <button onClick={handleCopy} style={{
                  display:"flex", alignItems:"center", gap:5,
                  background: copied ? "rgba(16,185,129,0.15)" : "var(--chip-bg)",
                  border: `1px solid ${copied ? "rgba(16,185,129,0.4)" : "var(--card-border)"}`,
                  borderRadius:7, padding:"4px 10px", cursor:"pointer",
                  fontSize:11, fontWeight:700, transition:"all 0.2s",
                  color: copied ? "#10b981" : "var(--text-secondary)",
                }}>
                  {copied
                    ? <><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg> Copied</>
                    : <><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> Copy</>
                  }
                </button>
              </div>
            </div>
          </div>

          {/* button grid */}
          <div style={{ padding:"0 14px 14px", display:"flex", flexDirection:"column", gap:"clamp(5px, 1.5vw, 8px)" }}>
            {BUTTONS.map((row, ri) => (
              <div className="flex-row-lock" key={ri} style={{ display:"grid",
                gridTemplateColumns: ri === 4 ? "2fr 1fr 1fr" : "1fr 1fr 1fr 1fr",
                gap:"clamp(5px, 1.5vw, 8px)" }}>
                {row.map(btn => (
                  <button key={btn} onClick={() => handleBtn(btn)}
                    style={{ ...btnStyle(btn), height:"clamp(42px, 11vw, 52px)" }}>
                    {btn}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function NewTaxCalculator({ state, setState, onBack, font = "'Inter', sans-serif" }) {
  const s = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
  const setStep = v => setState(p => ({ ...p, step: v }));
  const step = state.step || 0;

  const r = useMemo(() => calc(s), [s]);

  const setFlex = (field) => v => {
    const others = ["lta", "carEMI", "carIns", "fuel", "addDed"].filter(f => f !== field).reduce((a, f) => a + s[f], 0);
    setState(p => ({ ...p, [field]: Math.min(v, Math.max(0, r.flex - others)) }));
  };

  const pieData = [
    { name: "Take-Home",          value: Math.round(r.finalInHand) },
    { name: "Income Tax",         value: Math.round(r.totalTax) },
    { name: "Employee PF",        value: Math.round(r.empPF) },
    { name: "Prof. Tax & Others", value: Math.round(s.profTax + s.otherCharges) },
  ].filter(d => d.value > 0);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--app-bg)", fontFamily: font, color: "var(--text-primary)" }}>

      {/* Header */}
      <div style={{ background: "var(--header-bg)", borderBottom: "1px solid var(--chip-bg)", padding: "13px 24px", display: "flex", alignItems: "center", gap: 13, flexWrap: "wrap", position: "sticky", top: 0, zIndex: 50 }}>
        <button onClick={onBack} style={{ background: "var(--chip-bg)", border: "1px solid var(--input-border)", borderRadius: 8, color: "var(--text-secondary)", padding: "7px 14px", cursor: "pointer", fontSize: 13, fontWeight: 700 }}>← Home</button>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: GRAD, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff" }}>{ICONS.calculator}</div>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800 }}>Salary Calculator</div>
          <div style={{ fontSize: 11, fontWeight: 700, background: GRAD, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>New Tax Regime · FY 2025–26</div>
        </div>
        <div className="flex-row-lock" style={{ marginLeft: "auto", display: "flex", gap: 10, flexWrap: "wrap" }}>
          {[["Total Base", lakh(r.base), "#1072b9"],["Monthly In-Hand", lakh(r.monthly.finalInHand), "#10b981"], ["Monthly Tax", lakh(r.monthly.totalTax), "#ef4444"]].map(([lbl, val, col]) => (
            <div key={lbl} style={{ background: "var(--input-bg)", border: "1px solid var(--card-border)", borderRadius: 10, padding: "5px 12px", textAlign: "center" }}>
              <div style={{ fontSize: 9, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5, fontWeight: 700 }}>{lbl}</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: col }}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Step Nav */}
      <div className="flex-row-lock" style={{ display: "flex", padding: "20px 24px 0", maxWidth: 900, margin: "0 auto" }}>
        {STEPS.map((st, i) => (
          <div key={st} onClick={() => setStep(i)} style={{ flex: 1, cursor: "pointer", textAlign: "center", position: "relative" }}>
            <div style={{ width: 32, height: 32, borderRadius: "50%", margin: "0 auto 6px", background: i <= step ? GRAD : "var(--chip-bg)", border: `2px solid ${i <= step ? "transparent" : "var(--input-border)"}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800, color: i <= step ? "#fff" : "var(--text-faint)", transition: "all 0.3s" }}>{i < step ? "✓" : i + 1}</div>
            <div style={{ fontSize: 11, fontWeight: 700, color: i === step ? "#0ea5e9" : "var(--text-faint)" }}>{st}</div>
            {i < STEPS.length - 1 && <div style={{ position: "absolute", top: 15, left: "55%", width: "90%", height: 2, backgroundColor: i < step ? "#0ea5e9" : "var(--chip-bg)" }} />}
          </div>
        ))}
      </div>

      <div style={{ maxWidth: 900, margin: "24px auto", padding: "0 24px 40px", flex: 1, display: "flex", flexDirection: "column" }}>

        {/* STEP 0 */}
        {step === 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
            <Card style={{ gridColumn: "1 / -1" }}>
              <SectionTitle>Annual CTC</SectionTitle>
              <Input label="Total Annual CTC" value={s.ctc} onChange={set("ctc")} step={100000} />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0 20px" }}>
                {[["Actual Base (incl. DA)", r.actualBase], ["HRA Component", r.hra], ["Flexible Benefits", r.flex]].map(([label, val]) => (
                  <div key={label}>
                    <div style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 4 }}>{label}</div>
                    <div style={{ color: "#10b981", fontWeight: 700, fontSize: 15 }}>{cur(val)} <span style={{ color: "var(--text-muted)", fontSize: 11 }}>/yr</span></div>
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <SectionTitle>Component Percentages</SectionTitle>
              <Input label="Actual Base % of CTC (B)" value={s.baseP} onChange={set("baseP")} prefix="" suffix="%" step={0.5} hint="~40–50%" />
              <Input label="HRA % of CTC (H)" value={s.hraP} onChange={set("hraP")} prefix="" suffix="%" step={0.5} />
              <ReadOnlyField
                label="Flexible Benefits % of CTC"
                value={`${r.flexP.toFixed(2)}%`}
                formulaHint={`100 − B − H − (B×PF%)`}
              />
            </Card>
            <Card>
              <SectionTitle>EPF & Bonus</SectionTitle>
              <EPFDropdown value={s.empEPFp} onChange={set("empEPFp")} />
              <Input label="Additional Bonus Income" value={s.bonus} onChange={set("bonus")} hint="annual" />
              <div style={{ background: "rgba(14,165,233,0.08)", border: "1px solid rgba(14,165,233,0.2)", borderRadius: 10, padding: "12px 14px", marginTop: 8 }}>
                <div style={{ color: "#0ea5e9", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>💡 Before-Tax Gross</div>
                <div style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 18 }}>{lakh(r.beforeTax)}</div>
                <div style={{ color: "var(--text-muted)", fontSize: 12 }}>CTC – Employer EPF + Bonus</div>
              </div>
            </Card>
          </div>
        )}

        {/* STEP 1 */}
        {step === 1 && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
            <Card>
              <SectionTitle>Allowable Deductions (New Regime)</SectionTitle>
              <div style={{ background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.2)", borderRadius: 10, padding: "10px 14px", marginBottom: 18 }}>
                <span style={{ color: "#f59e0b", fontSize: 12, fontWeight: 700 }}>📌 Standard Deduction: </span>
                <span style={{ color: "#f59e0b", fontWeight: 700 }}>₹75,000 (auto-applied)</span>
              </div>
              <CappedInput label="NPS 80CCD(2) — Employer Contribution" value={s.nps} onChange={set("nps")} limit={r.npsLimit} hint={`up to 14% of basic (${cur(r.npsLimit)})`} />
              <Input label="Leave Travel Allowance" value={s.lta} onChange={setFlex("lta")} hint="up to flex" />
              <Input label="Car EMI" value={s.carEMI} onChange={setFlex("carEMI")} hint="up to flex" />
            </Card>
            <Card>
              <SectionTitle>Additional Deductions</SectionTitle>
              <Input label="Car Insurance" value={s.carIns} onChange={setFlex("carIns")} hint="up to flex" />
              <Input label="Fuel & Maintenance" value={s.fuel} onChange={setFlex("fuel")} hint="as per policy" />
              <Input label="Other Deductions" value={s.addDed} onChange={setFlex("addDed")} />
              <FlexBar used={r.flexUsed} total={r.flex} />
              <div style={{ marginTop: 8 }}>
                <Row label="Standard Deduction" value={cur(r.stdDed)} />
                <Row label="Total Exemptions" value={cur(r.totalExempt)} bold />
                <Row label="Taxable Income" value={lakh(r.taxableIncome)} bold highlight="red" />
              </div>
            </Card>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
            <Card>
              <SectionTitle>Employee Deductions</SectionTitle>
              <Input label="Employee PF % of Basic" value={s.empPFp} onChange={set("empPFp")} prefix="" suffix="%" step={0.5} />
              <Input label="Professional Tax (Annual)" value={s.profTax} onChange={set("profTax")} />
              <Input label="Other Charges (Annual)" value={s.otherCharges} onChange={set("otherCharges")} />
            </Card>
            <Card>
              <SectionTitle>Optional Deductions</SectionTitle>
              <Input label="Optional Deductions (% of CTC)" value={s.optDedBaseP} onChange={set("optDedBaseP")} prefix="" suffix="%" step={0.5} />
              <Input label="Optional Deductions (% of Basic)" value={s.optDedActualP} onChange={set("optDedActualP")} prefix="" suffix="%" step={0.5} />
              <div style={{ background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.2)", borderRadius: 10, padding: "12px 14px", marginTop: 12 }}>
                <div style={{ color: "#10b981", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>💰 Estimated Monthly In-Hand</div>
                <div style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 24 }}>{lakh(r.monthly.finalInHand)}</div>
                <div style={{ color: "var(--text-muted)", fontSize: 12 }}>After all deductions & taxes</div>
              </div>
            </Card>
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14, marginBottom: 20 }}>
              {[
                { label: "Annual In-Hand",  val: lakh(r.finalInHand),            col: "#10b981", bg: "rgba(16,185,129,0.1)",  border: "rgba(16,185,129,0.2)",  icon: "💰" },
                { label: "Monthly In-Hand", val: lakh(r.monthly.finalInHand),    col: "#0ea5e9", bg: "rgba(14,165,233,0.1)",  border: "rgba(14,165,233,0.2)",  icon: "📅" },
                { label: "Total Tax",       val: lakh(r.totalTax),               col: "#ef4444", bg: "rgba(239,68,68,0.1)",   border: "rgba(239,68,68,0.2)",   icon: "🧾" },
                { label: "Eff. Tax Rate",   val: `${r.effectiveTaxRate.toFixed(2)}%`, col: "#f59e0b", bg: "rgba(245,158,11,0.1)", border: "rgba(245,158,11,0.2)", icon: "📊" },
              ].map(({ label, val, col, bg, border, icon }) => (
                <div key={label} style={{ background: bg, border: `1px solid ${border}`, borderRadius: 14, padding: "16px 18px" }}>
                  <div style={{ fontSize: 20, marginBottom: 6 }}>{icon}</div>
                  <div style={{ color: col, fontWeight: 800, fontSize: 20 }}>{val}</div>
                  <div style={{ color: "var(--text-muted)", fontSize: 12, fontWeight: 600 }}>{label}</div>
                </div>
              ))}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 20 }}>
              <Card>
                <SectionTitle>Income Breakdown</SectionTitle>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="45%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value" stroke="none">
                      {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i]} />)}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ paddingTop: "10px" }} formatter={val => <span style={{ color: "var(--text-secondary)", fontSize: 11 }}>{val}</span>} />
                  </PieChart>
                </ResponsiveContainer>
              </Card>
              <Card>
                <SectionTitle>Tax Slab Breakdown</SectionTitle>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={r.slabBreakdown} margin={{ top: 5, right: 10, left: -35, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
                    <XAxis dataKey="name" tick={{ fill: "var(--text-muted)", fontSize: 9 }} />
                    <YAxis tickFormatter={v => v >= 100000 ? `${(v/100000).toFixed(0)}L` : v >= 1000 ? `${(v/1000).toFixed(0)}k` : v} tick={{ fill: "var(--text-muted)", fontSize: 9 }} />                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="tax" name="Tax" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            </div>

            <Card>
              <SectionTitle>Full Salary Breakdown</SectionTitle>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 40px" }}>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>Salary Structure</div>
                  <Row label="Total CTC"                       value={lakh(s.ctc)} />
                  <Row label="Actual Base (Basic + DA)"        value={cur(r.actualBase)} />
                  <Row label="HRA Component"                   value={cur(r.hra)} />
                  <Row label={`Flexible Benefits (${r.flexP.toFixed(2)}%)`} value={cur(r.flex)} />
                  <Row label="Employer EPF (deducted)"         value={`– ${cur(r.empEPF)}`} />
                  <Row label="Additional Bonus"                value={cur(s.bonus)} muted={s.bonus === 0} />
                  <Row label="Before-Tax Gross"                value={lakh(r.beforeTax)} bold />
                  <div style={{ height: 16 }} />
                  <div style={{ color: "var(--text-muted)", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>Tax Deductions</div>
                  <Row label="Standard Deduction"              value={cur(r.stdDed)} />
                  <Row label="NPS 80CCD(2)"                    value={cur(s.nps)} muted={s.nps === 0} />
                  <Row label="LTA + Car + Fuel + Others"       value={cur(s.lta + s.carEMI + s.carIns + s.fuel + s.addDed)} />
                  <Row label="Total Exemptions"                value={cur(r.totalExempt)} bold />
                  <Row label="Taxable Income"                  value={lakh(r.taxableIncome)} bold highlight="red" />
                </div>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>Tax Computation</div>
                  {r.slabBreakdown.filter(sb => sb.tax > 0).map((sb, i) => (
                    <Row key={i} label={`Slab tax @ ${sb.rate}%`} value={cur(sb.tax)} />
                  ))}
                  <Row label="Rebate u/s 87A"                  value={r.rebate > 0 ? `– ${cur(r.rebate)}` : "Nil"} muted={r.rebate === 0} />
                  <Row label="Marginal Relief"                 value={r.marginal_relief > 0 ? `– ${cur(r.marginal_relief)}` : "Nil"} muted={r.marginal_relief === 0} />
                  <Row label="Surcharge"                       value={r.surcharge > 0 ? cur(r.surcharge) : "Nil"} muted={r.surcharge === 0} />
                  <Row label="Health & Education Cess (4%)"    value={cur(r.cess)} />
                  <Row label="Total Tax"                       value={lakh(r.totalTax)} bold highlight="red" />
                  <div style={{ height: 16 }} />
                  <div style={{ color: "var(--text-muted)", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>Take-Home Computation</div>
                  <Row label="Income After Tax"                value={lakh(r.incomeAfterTax)} />
                  <Row label="Employee PF"                     value={`– ${cur(r.empPF)}`} />
                  <Row label="Professional Tax"                value={`– ${cur(s.profTax)}`} />
                  <Row label="Other Charges"                   value={`– ${cur(s.otherCharges)}`} muted={s.otherCharges === 0} />
                  <Row label="Annual In-Hand"                  value={lakh(r.finalInHand)} bold highlight="green" />
                  <Row label="Monthly In-Hand"                 value={lakh(r.monthly.finalInHand)} bold highlight="green" />
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* Navigation */}
        <div className="flex-row-lock" style={{ display: "flex", justifyContent: "space-between", marginTop: 24 }}>
          <button onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}
            style={{ padding: "12px 28px", borderRadius: 10, border: "1.5px solid var(--input-border)", background: "var(--card-bg)", color: step === 0 ? "var(--text-disabled)" : "var(--text-secondary)", fontWeight: 700, fontSize: 14, cursor: step === 0 ? "not-allowed" : "pointer" }}>
            ← Back
          </button>
          {step < 3
            ? <button onClick={() => setStep(step + 1)} style={{ padding: "12px 32px", borderRadius: 10, border: "none", background: GRAD, color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer", boxShadow: "0 4px 16px rgba(14,165,233,0.4)" }}>Next →</button>
            : <button onClick={() => setStep(0)} style={{ padding: "12px 28px", borderRadius: 10, border: "none", background: GRAD, color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>Edit Inputs ✏️</button>
          }
        </div>
      </div>

      {/* Floating Calculator */}
      <FloatingCalculator />
    </div>
  );
}

export default NewTaxCalculator;
