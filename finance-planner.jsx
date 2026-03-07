import { useState, useMemo } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend, AreaChart, Area, ReferenceLine } from "recharts";

const inr  = n => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(n));
const cur  = n => `₹${inr(n)}`;
const lakh = n => {
  if (Math.abs(n) >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)} Cr`;
  if (Math.abs(n) >= 100_000)    return `₹${(n / 100_000).toFixed(2)} L`;
  return cur(n);
};

// ══════════════════════════════════════════════════════════════════════════
// NEW TAX REGIME CALCULATOR
// ══════════════════════════════════════════════════════════════════════════
const NT_GRAD = "linear-gradient(135deg, #0ea5e9 0%, #06b6d4 100%)";
const NT_STEPS = ["Salary Structure", "Tax Deductions", "Salary Deductions", "Results"];
const NT_PIE_COLORS = ["#10b981", "#ef4444", "#f59e0b", "#8b5cf6", "#06b6d4"];

function calc(s) {
  const flexP = 100 - s.baseP - s.hraP - (s.baseP * s.empEPFp / 100);
  const actualBase = s.ctc * s.baseP / 100;
  const hra = s.ctc * s.hraP / 100;
  const flex = s.ctc * flexP / 100;
  const empEPF = actualBase * s.empEPFp / 100;
  const beforeTax = s.ctc - empEPF + s.bonus;
  const stdDed = 75000;
  const totalExempt = stdDed + s.nps + s.lta + s.carEMI + s.carIns + s.fuel + s.addDed;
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
  if (taxableIncome <= 700000) rebate = Math.min(baseTax, 25000);
  const taxAfterRebate = baseTax - rebate;

  const surchargeSlabs = [
    { min: 0,         max: 5000000,   rate: 0    },
    { min: 5000000,   max: 10000000,  rate: 0.10 },
    { min: 10000000,  max: 20000000,  rate: 0.15 },
    { min: 20000000,  max: Infinity,  rate: 0.25 },
  ];
  let surcharge = 0;
  for (const ss of surchargeSlabs) {
    if (taxableIncome > ss.min) {
      surcharge += (Math.min(taxableIncome, ss.max === Infinity ? taxableIncome : ss.max) - ss.min) * ss.rate;
    }
  }

  const cess = (taxAfterRebate + surcharge) * 0.04;
  const totalTax = taxAfterRebate + surcharge + cess;
  const incomeAfterTax = beforeTax - totalTax;
  const empPF = actualBase * s.empPFp / 100;
  const optBase = s.ctc * s.optDedBaseP / 100;
  const optActual = actualBase * s.optDedActualP / 100;
  const finalInHand = incomeAfterTax - empPF - s.profTax - s.otherCharges - optBase - optActual;
  const effectiveTaxRate = beforeTax > 0 ? (totalTax / beforeTax) * 100 : 0;

  return {
    actualBase, hra, flex, flexP, empEPF, beforeTax, stdDed, totalExempt,
    taxableIncome, baseTax, rebate, surcharge, cess, totalTax,
    incomeAfterTax, empPF, finalInHand, slabBreakdown, effectiveTaxRate,
    monthly: { finalInHand: finalInHand / 12, totalTax: totalTax / 12, empPF: empPF / 12 }
  };
}

const ntInputBase = {
  width: "100%", boxSizing: "border-box",
  background: "rgba(255,255,255,0.06)", border: "1.5px solid rgba(255,255,255,0.1)",
  borderRadius: 10, color: "#f1f5f9", fontSize: 15, fontWeight: 600, outline: "none",
  transition: "border-color 0.2s",
};

const Input = ({ label, value, onChange, prefix = "₹", suffix, hint, step: st = 1, min = 0 }) => (
  <div style={{ marginBottom: 18 }}>
    <label style={{ display: "block", color: "#94a3b8", fontSize: 12, fontWeight: 700, marginBottom: 6, letterSpacing: 0.5, textTransform: "uppercase" }}>
      {label}{hint && <span style={{ color: "#475569", fontWeight: 400, textTransform: "none", marginLeft: 6 }}>({hint})</span>}
    </label>
    <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
      {prefix && <span style={{ position: "absolute", left: 13, color: "#64748b", fontSize: 14, fontWeight: 700, zIndex: 1 }}>{prefix}</span>}
      <input type="number" value={value} min={min} step={st} onChange={e => onChange(parseFloat(e.target.value) || 0)}
        style={{ ...ntInputBase, padding: `12px ${suffix ? "44px" : "14px"} 12px ${prefix ? "30px" : "14px"}` }}
        onFocus={e => e.target.style.borderColor = "#0ea5e9"}
        onBlur={e => e.target.style.borderColor = "rgba(255,255,255,0.1)"}
      />
      {suffix && <span style={{ position: "absolute", right: 13, color: "#64748b", fontSize: 13, fontWeight: 600 }}>{suffix}</span>}
    </div>
  </div>
);

const ReadOnlyField = ({ label, value, formulaHint }) => (
  <div style={{ marginBottom: 18 }}>
    <label style={{ display: "block", color: "#94a3b8", fontSize: 12, fontWeight: 700, marginBottom: 6, letterSpacing: 0.5, textTransform: "uppercase" }}>
      {label}
      <span style={{ marginLeft: 8, background: "rgba(14,165,233,0.15)", color: "#0ea5e9", fontSize: 10, fontWeight: 700, padding: "1px 7px", borderRadius: 999, letterSpacing: 0.5 }}>AUTO</span>
    </label>
    <div style={{ ...ntInputBase, padding: "12px 14px", background: "rgba(14,165,233,0.06)", border: "1.5px solid rgba(14,165,233,0.2)", color: "#38bdf8", cursor: "not-allowed", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
      <span style={{ fontWeight: 700, fontSize: 16 }}>{value}</span>
      <span style={{ fontSize: 11, color: "#0369a1", background: "rgba(14,165,233,0.12)", padding: "3px 10px", borderRadius: 6, whiteSpace: "nowrap" }}>
        {formulaHint}
      </span>
    </div>
  </div>
);

const EPFDropdown = ({ value, onChange }) => (
  <div style={{ marginBottom: 18 }}>
    <label style={{ display: "block", color: "#94a3b8", fontSize: 12, fontWeight: 700, marginBottom: 6, letterSpacing: 0.5, textTransform: "uppercase" }}>
      Employer EPF % of Basic (PF)
    </label>
    <div style={{ position: "relative" }}>
      <select value={value} onChange={e => onChange(parseFloat(e.target.value))}
        style={{ ...ntInputBase, padding: "12px 40px 12px 14px", appearance: "none", WebkitAppearance: "none", cursor: "pointer" }}
        onFocus={e => e.target.style.borderColor = "#0ea5e9"}
        onBlur={e => e.target.style.borderColor = "rgba(255,255,255,0.1)"}
      >
        {Array.from({ length: 13 }, (_, i) => i).map(v => (
          <option key={v} value={v} style={{ background: "#1e293b", color: "#f1f5f9" }}>
            {v}%{v === 12 ? " (Standard)" : v === 0 ? " (No EPF)" : ""}
          </option>
        ))}
      </select>
      <span style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "#64748b", fontSize: 13 }}>▾</span>
    </div>
  </div>
);

const Row = ({ label, value, bold, highlight, muted }) => (
  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 0", borderBottom: "1px solid rgba(255,255,255,0.05)", opacity: muted ? 0.5 : 1 }}>
    <span style={{ color: bold ? "#e2e8f0" : "#94a3b8", fontSize: 13, fontWeight: bold ? 700 : 400 }}>{label}</span>
    <span style={{ color: highlight === "green" ? "#10b981" : highlight === "red" ? "#ef4444" : "#f1f5f9", fontSize: 13, fontWeight: bold ? 700 : 600, background: highlight ? (highlight === "green" ? "rgba(16,185,129,0.1)" : "rgba(239,68,68,0.1)") : "transparent", padding: highlight ? "2px 8px" : "0", borderRadius: 6 }}>{value}</span>
  </div>
);

const Card = ({ children, style }) => (
  <div style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 16, padding: "24px", ...style }}>{children}</div>
);

const SectionTitle = ({ children }) => (
  <h3 style={{ margin: "0 0 16px", color: "#f1f5f9", fontSize: 16, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
    <span style={{ width: 3, height: 18, background: "#0ea5e9", borderRadius: 2, display: "inline-block" }} />
    {children}
  </h3>
);

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "#1e293b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, padding: "10px 16px" }}>
      <div style={{ color: "#94a3b8", fontSize: 12, marginBottom: 4 }}>{payload[0].name}</div>
      <div style={{ color: "#f1f5f9", fontWeight: 700 }}>{cur(payload[0].value)}</div>
    </div>
  );
};

function NewTaxCalculator({ onBack }) {
  const [step, setStep] = useState(0);
  const [s, setS] = useState({
    ctc: 8000000, baseP: 42, hraP: 21, empEPFp: 12, bonus: 0,
    nps: 0, lta: 0, carEMI: 0, carIns: 0, fuel: 0, addDed: 0,
    empPFp: 12, profTax: 2400, otherCharges: 0, optDedBaseP: 0, optDedActualP: 0,
  });

  const r = useMemo(() => calc(s), [s]);
  const set = k => v => setS(p => ({ ...p, [k]: v }));

  const pieData = [
    { name: "Take-Home",          value: Math.round(r.finalInHand) },
    { name: "Income Tax",         value: Math.round(r.totalTax) },
    { name: "Employee PF",        value: Math.round(r.empPF) },
    { name: "Prof. Tax & Others", value: Math.round(s.profTax + s.otherCharges) },
  ].filter(d => d.value > 0);

  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(160deg, #0f0c29, #1a1a40, #24243e)", fontFamily: "'Segoe UI', system-ui, sans-serif", color: "#f1f5f9" }}>

      {/* Header */}
      <div style={{ background: "rgba(0,0,0,0.3)", borderBottom: "1px solid rgba(255,255,255,0.07)", padding: "16px 24px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <button onClick={onBack} style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: "#94a3b8", padding: "7px 14px", cursor: "pointer", fontSize: 13, fontWeight: 700 }}>← Home</button>
        <div style={{ width: 42, height: 42, borderRadius: 12, background: NT_GRAD, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, boxShadow: "0 4px 16px rgba(14,165,233,0.4)" }}>💼</div>
        <div>
          <div style={{ fontSize: 17, fontWeight: 800 }}>Salary Calculator</div>
          <div style={{ fontSize: 12, fontWeight: 700, background: NT_GRAD, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>New Tax Regime · FY 2025–26</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 12, flexWrap: "wrap" }}>
          {[["Monthly In-Hand", lakh(r.monthly.finalInHand), "#10b981"], ["Annual Tax", lakh(r.totalTax), "#ef4444"], ["Eff. Tax Rate", `${r.effectiveTaxRate.toFixed(1)}%`, "#f59e0b"]].map(([lbl, val, col]) => (
            <div key={lbl} style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, padding: "6px 14px", textAlign: "center" }}>
              <div style={{ fontSize: 10, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.5, fontWeight: 700 }}>{lbl}</div>
              <div style={{ fontSize: 14, fontWeight: 800, color: col }}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Step Nav */}
      <div style={{ display: "flex", padding: "20px 24px 0", maxWidth: 900, margin: "0 auto" }}>
        {NT_STEPS.map((st, i) => (
          <div key={st} onClick={() => setStep(i)} style={{ flex: 1, cursor: "pointer", textAlign: "center", position: "relative" }}>
            <div style={{ width: 32, height: 32, borderRadius: "50%", margin: "0 auto 6px", background: i <= step ? NT_GRAD : "rgba(255,255,255,0.07)", border: `2px solid ${i <= step ? "transparent" : "rgba(255,255,255,0.1)"}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800, color: i <= step ? "#fff" : "#475569", transition: "all 0.3s" }}>{i < step ? "✓" : i + 1}</div>
            <div style={{ fontSize: 11, fontWeight: 700, color: i === step ? "#0ea5e9" : "#475569" }}>{st}</div>
            {i < NT_STEPS.length - 1 && <div style={{ position: "absolute", top: 15, left: "55%", width: "90%", height: 2, backgroundColor: i < step ? "#0ea5e9" : "rgba(255,255,255,0.07)" }} />}
          </div>
        ))}
      </div>

      <div style={{ maxWidth: 900, margin: "24px auto", padding: "0 24px 40px" }}>

        {/* STEP 0 */}
        {step === 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
            <Card style={{ gridColumn: "1 / -1" }}>
              <SectionTitle>Annual CTC</SectionTitle>
              <Input label="Total Annual CTC" value={s.ctc} onChange={set("ctc")} step={100000} />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0 20px" }}>
                {[["Actual Base (incl. DA)", r.actualBase], ["HRA Component", r.hra], ["Flexible Benefits", r.flex]].map(([label, val]) => (
                  <div key={label}>
                    <div style={{ color: "#64748b", fontSize: 12, marginBottom: 4 }}>{label}</div>
                    <div style={{ color: "#10b981", fontWeight: 700, fontSize: 15 }}>{cur(val)} <span style={{ color: "#64748b", fontSize: 11 }}>/yr</span></div>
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
                <div style={{ color: "#f1f5f9", fontWeight: 800, fontSize: 18 }}>{lakh(r.beforeTax)}</div>
                <div style={{ color: "#64748b", fontSize: 12 }}>CTC – Employer EPF + Bonus</div>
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
                <span style={{ color: "#fef3c7", fontWeight: 700 }}>₹75,000 (auto-applied)</span>
              </div>
              <Input label="NPS 80CCD(2) — Employer Contribution" value={s.nps} onChange={set("nps")} hint={`max ₹${cur(r.actualBase * 0.14)}`} />
              <Input label="Leave Travel Allowance" value={s.lta} onChange={set("lta")} hint="up to flex component" />
              <Input label="Car EMI" value={s.carEMI} onChange={set("carEMI")} hint="up to flex component" />
            </Card>
            <Card>
              <SectionTitle>Additional Deductions</SectionTitle>
              <Input label="Car Insurance" value={s.carIns} onChange={set("carIns")} hint="up to flex component" />
              <Input label="Fuel & Maintenance" value={s.fuel} onChange={set("fuel")} hint="as per company policy" />
              <Input label="Other Deductions" value={s.addDed} onChange={set("addDed")} />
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
                <div style={{ color: "#f1f5f9", fontWeight: 800, fontSize: 24 }}>{lakh(r.monthly.finalInHand)}</div>
                <div style={{ color: "#64748b", fontSize: 12 }}>After all deductions & taxes</div>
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
                  <div style={{ color: "#64748b", fontSize: 12, fontWeight: 600 }}>{label}</div>
                </div>
              ))}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 20 }}>
              <Card>
                <SectionTitle>Income Breakdown</SectionTitle>
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={90} paddingAngle={3} dataKey="value">
                      {pieData.map((_, i) => <Cell key={i} fill={NT_PIE_COLORS[i]} />)}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                    <Legend formatter={val => <span style={{ color: "#94a3b8", fontSize: 12 }}>{val}</span>} />
                  </PieChart>
                </ResponsiveContainer>
              </Card>
              <Card>
                <SectionTitle>Tax Slab Breakdown</SectionTitle>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={r.slabBreakdown} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="name" tick={{ fill: "#64748b", fontSize: 10 }} />
                    <YAxis tickFormatter={v => v >= 100000 ? `${(v / 100000).toFixed(0)}L` : v} tick={{ fill: "#64748b", fontSize: 10 }} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="tax" name="Tax" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            </div>

            <Card>
              <SectionTitle>Full Salary Breakdown</SectionTitle>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 40px" }}>
                <div>
                  <div style={{ color: "#64748b", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>Salary Structure</div>
                  <Row label="Total CTC"                       value={lakh(s.ctc)} />
                  <Row label="Actual Base (Basic + DA)"        value={cur(r.actualBase)} />
                  <Row label="HRA Component"                   value={cur(r.hra)} />
                  <Row label={`Flexible Benefits (${r.flexP.toFixed(2)}%)`} value={cur(r.flex)} />
                  <Row label="Employer EPF (deducted)"         value={`– ${cur(r.empEPF)}`} />
                  <Row label="Additional Bonus"                value={cur(s.bonus)} muted={s.bonus === 0} />
                  <Row label="Before-Tax Gross"                value={lakh(r.beforeTax)} bold />
                  <div style={{ height: 16 }} />
                  <div style={{ color: "#64748b", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>Tax Deductions</div>
                  <Row label="Standard Deduction"              value={cur(r.stdDed)} />
                  <Row label="NPS 80CCD(2)"                    value={cur(s.nps)} muted={s.nps === 0} />
                  <Row label="LTA + Car + Fuel + Others"       value={cur(s.lta + s.carEMI + s.carIns + s.fuel + s.addDed)} />
                  <Row label="Total Exemptions"                value={cur(r.totalExempt)} bold />
                  <Row label="Taxable Income"                  value={lakh(r.taxableIncome)} bold highlight="red" />
                </div>
                <div>
                  <div style={{ color: "#64748b", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>Tax Computation</div>
                  {r.slabBreakdown.filter(sb => sb.tax > 0).map((sb, i) => (
                    <Row key={i} label={`Slab tax @ ${sb.rate}%`} value={cur(sb.tax)} />
                  ))}
                  <Row label="Rebate u/s 87A"                  value={r.rebate > 0 ? `– ${cur(r.rebate)}` : "Nil"} muted={r.rebate === 0} />
                  <Row label="Surcharge"                       value={r.surcharge > 0 ? cur(r.surcharge) : "Nil"} muted={r.surcharge === 0} />
                  <Row label="Health & Education Cess (4%)"    value={cur(r.cess)} />
                  <Row label="Total Tax"                       value={lakh(r.totalTax)} bold highlight="red" />
                  <div style={{ height: 16 }} />
                  <div style={{ color: "#64748b", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>Take-Home Computation</div>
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
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 24 }}>
          <button onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}
            style={{ padding: "12px 28px", borderRadius: 10, border: "1.5px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: step === 0 ? "#334155" : "#94a3b8", fontWeight: 700, fontSize: 14, cursor: step === 0 ? "not-allowed" : "pointer" }}>
            ← Back
          </button>
          {step < 3
            ? <button onClick={() => setStep(step + 1)} style={{ padding: "12px 32px", borderRadius: 10, border: "none", background: NT_GRAD, color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer", boxShadow: "0 4px 16px rgba(14,165,233,0.4)" }}>Next →</button>
            : <button onClick={() => setStep(0)} style={{ padding: "12px 28px", borderRadius: 10, border: "none", background: NT_GRAD, color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>Edit Inputs ✏️</button>
          }
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// OLD TAX REGIME CALCULATOR
// ══════════════════════════════════════════════════════════════════════════

const OT_GRAD   = "linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)";
const OT_STEPS  = ["Salary & HRA", "Section 80 Deductions", "Other Deductions", "Results"];
const COLORS = ["#10b981", "#ef4444", "#f59e0b", "#8b5cf6", "#06b6d4"];

// ── Core calculation ──────────────────────────────────────────────────────────
export function calcOldTax(s) {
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
  const parentLimit = s.parentAge === "none" ? 0 : (s.parentSenior ? 50000 : 25000);
  const d80DLimit   = selfLimit + parentLimit;
  const d80DDLimit  = s.ddSevere  ? 125000 : 75000;
  const d80DDBLimit = s.ddbSenior ? 100000 : 40000;
  const d80ULimit   = s.uSevere   ? 125000 : 75000;
  const b24BLimit   = s.loanType  === "letout" ? Infinity : s.loanType === "repair" ? 30000 : 200000;

  // Capped deductions
  const c80C   = Math.min(s.sec80C,   150000);
  const c80CCD = Math.min(s.sec80CCD, 50000);
  const c80D   = Math.min(s.sec80D,   d80DLimit);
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
    c80C + c80CCD + c80D + c80DD + c80DDB + c80E + c80U +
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
  if (taxableIncome <= 500000) rebate = Math.min(baseTax, 12500);
  const taxAfterRebate = baseTax - rebate;

  // Surcharge (old regime)
  const sSlabs = [
    { min: 0,         max: 5000000,  rate: 0    },
    { min: 5000000,   max: 10000000, rate: 0.10 },
    { min: 10000000,  max: 20000000, rate: 0.15 },
    { min: 20000000,  max: 50000000, rate: 0.25 },
    { min: 50000000,  max: Infinity, rate: 0.37 },
  ];
  let surcharge = 0;
  for (const ss of sSlabs) {
    if (taxableIncome > ss.min)
      surcharge += (Math.min(taxableIncome, ss.max === Infinity ? taxableIncome : ss.max) - ss.min) * ss.rate;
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
    actualBase, hra, flex, flexP, empEPF, beforeTax, stdDed, totalExempt,
    taxableIncome, baseTax, rebate, surcharge, cess, totalTax, hraExempt, flexUsed,
    incomeAfterTax, empPF, finalInHand, slabBreakdown, effectiveTaxRate,
    d80DLimit, d80DDLimit, d80DDBLimit, d80ULimit, b24BLimit,
    c80C, c80CCD, c80D, c80DD, c80DDB, c80E, c80U, c80TTA, c80EEB, c80GGA, c80GGC, c24B, c80EE, c80EEA,
    monthly: { finalInHand: finalInHand / 12, totalTax: totalTax / 12 },
  };
}

// ── Shared style base ─────────────────────────────────────────────────────────
const otInputBase = { width:"100%", boxSizing:"border-box", background:"rgba(255,255,255,0.06)", border:"1.5px solid rgba(255,255,255,0.1)", borderRadius:10, color:"#f1f5f9", fontSize:15, fontWeight:600, outline:"none", transition:"border-color 0.2s" };
const FOCUS = "#8b5cf6";

// ── Input field (text-based, no leading zero) ─────────────────────────────────
function OInput({ label, value, onChange, prefix="₹", suffix, hint, disabled }) {
  const [raw, setRaw] = useState(value === 0 ? "" : String(value));
  useMemo(() => { setRaw(value === 0 ? "" : String(value)); }, [value]);
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>
        {label}{hint && <span style={{ color:"#475569", fontWeight:400, textTransform:"none", marginLeft:6 }}>({hint})</span>}
      </label>
      <div style={{ position:"relative" }}>
        {prefix && <span style={{ position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", color:"#64748b", fontSize:14, fontWeight:700, zIndex:1 }}>{prefix}</span>}
        <input type="text" inputMode="decimal" value={raw} placeholder="0" disabled={disabled}
          onChange={e => { setRaw(e.target.value); onChange(parseFloat(e.target.value) || 0); }}
          onFocus={e => !disabled && (e.target.style.borderColor = FOCUS)}
          onBlur={e => { e.target.style.borderColor="rgba(255,255,255,0.1)"; if(!raw||raw==="-") { setRaw(""); onChange(0); } else setRaw(String(parseFloat(raw)||0)); }}
          style={{ ...otInputBase, padding:`11px ${suffix?"42px":"13px"} 11px ${prefix?"28px":"13px"}`, opacity: disabled ? 0.45 : 1, cursor: disabled ? "not-allowed" : "text" }}
        />
        {suffix && <span style={{ position:"absolute", right:12, top:"50%", transform:"translateY(-50%)", color:"#64748b", fontSize:13, fontWeight:600 }}>{suffix}</span>}
      </div>
    </div>
  );
}

// ── Capped input (shows limit + error) ───────────────────────────────────────
function CappedInput({ label, value, onChange, limit, hint }) {
  const [raw, setRaw] = useState(value === 0 ? "" : String(value));
  useMemo(() => { setRaw(value === 0 ? "" : String(value)); }, [value]);
  const over = limit !== Infinity && value > limit;
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>
        {label}
        {limit !== Infinity && <span style={{ color:"#475569", fontWeight:400, textTransform:"none", marginLeft:6 }}>max {cur(limit)}</span>}
      </label>
      <div style={{ position:"relative" }}>
        <span style={{ position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", color:"#64748b", fontSize:14, fontWeight:700, zIndex:1 }}>₹</span>
        <input type="text" inputMode="decimal" value={raw} placeholder="0"
          onChange={e => { const str = e.target.value; setRaw(str); const v = parseFloat(str)||0; onChange(limit===Infinity ? v : Math.min(v, limit)); }}
          onFocus={e => e.target.style.borderColor = over ? "#ef4444" : FOCUS}
          onBlur={e => { e.target.style.borderColor = over ? "#ef4444" : "rgba(255,255,255,0.1)"; if(!raw) { setRaw(""); onChange(0); } }}
          style={{ ...otInputBase, padding:"11px 13px 11px 28px", borderColor: over ? "#ef4444" : "rgba(255,255,255,0.1)" }}
        />
      </div>
      {over && <div style={{ color:"#ef4444", fontSize:11, marginTop:4, fontWeight:600 }}>⚠ Capped at {cur(limit)}</div>}
      {!over && limit !== Infinity && limit > 0 && value > 0 && (
        <div style={{ color:"#64748b", fontSize:11, marginTop:4 }}>Used {((value/limit)*100).toFixed(0)}% of limit</div>
      )}
    </div>
  );
}

// ── Small dropdown ────────────────────────────────────────────────────────────
function OSelect({ label, value, onChange, options }) {
  return (
    <div style={{ marginBottom:16 }}>
      {label && <label style={{ display:"block", color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>{label}</label>}
      <div style={{ position:"relative" }}>
        <select value={value} onChange={e=>onChange(e.target.value)}
          style={{ ...otInputBase, padding:"11px 38px 11px 13px", appearance:"none", WebkitAppearance:"none", cursor:"pointer" }}
          onFocus={e=>e.target.style.borderColor=FOCUS} onBlur={e=>e.target.style.borderColor="rgba(255,255,255,0.1)"}>
          {options.map(([v,l])=><option key={v} value={v} style={{ background:"#1e293b", color:"#f1f5f9" }}>{l}</option>)}
        </select>
        <span style={{ position:"absolute", right:12, top:"50%", transform:"translateY(-50%)", pointerEvents:"none", color:"#64748b" }}>▾</span>
      </div>
    </div>
  );
}

// ── Toggle (Yes/No checkbox row) ──────────────────────────────────────────────
function OToggle({ label, value, onChange }) {
  return (
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
      <span style={{ color:"#94a3b8", fontSize:13, fontWeight:600 }}>{label}</span>
      <div onClick={()=>onChange(!value)} style={{ width:46, height:24, borderRadius:999, background: value ? "linear-gradient(135deg,#6366f1,#8b5cf6)" : "rgba(255,255,255,0.1)", cursor:"pointer", position:"relative", transition:"background 0.2s" }}>
        <div style={{ position:"absolute", top:3, left: value ? 24 : 3, width:18, height:18, borderRadius:"50%", background:"#fff", transition:"left 0.2s", boxShadow:"0 1px 4px rgba(0,0,0,0.3)" }} />
      </div>
    </div>
  );
}

// ── Layout helpers ────────────────────────────────────────────────────────────
const OCard = ({ children, style }) => <div style={{ background:"rgba(255,255,255,0.05)", border:"1px solid rgba(255,255,255,0.08)", borderRadius:16, padding:22, ...style }}>{children}</div>;
const OTitle = ({ children }) => (
  <h3 style={{ margin:"0 0 16px", color:"#f1f5f9", fontSize:15, fontWeight:700, display:"flex", alignItems:"center", gap:8 }}>
    <span style={{ width:3, height:16, background:FOCUS, borderRadius:2, display:"inline-block" }} />{children}
  </h3>
);
const ORow = ({ label, value, bold, highlight, muted, sub }) => (
  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:"1px solid rgba(255,255,255,0.05)", opacity:muted?0.45:1 }}>
    <span style={{ color:bold?"#e2e8f0":"#94a3b8", fontSize:sub?12:13, fontWeight:bold?700:400 }}>{label}</span>
    <span style={{ color:highlight==="green"?"#10b981":highlight==="red"?"#ef4444":highlight==="yellow"?"#f59e0b":"#f1f5f9", fontSize:13, fontWeight:bold?700:600, background:highlight?(highlight==="green"?"rgba(16,185,129,0.1)":highlight==="red"?"rgba(239,68,68,0.1)":"rgba(245,158,11,0.1)"):"transparent", padding:highlight?"2px 8px":0, borderRadius:6 }}>{value}</span>
  </div>
);
const OTooltip = ({ active, payload }) => {
  if (!active||!payload?.length) return null;
  return <div style={{ background:"#1e293b", border:"1px solid rgba(255,255,255,0.1)", borderRadius:10, padding:"10px 16px" }}><div style={{ color:"#94a3b8", fontSize:12, marginBottom:4 }}>{payload[0].name}</div><div style={{ color:"#f1f5f9", fontWeight:700 }}>{cur(payload[0].value)}</div></div>;
};

// ── EPF dropdown ──────────────────────────────────────────────────────────────
function OEPFDropdown({ value, onChange }) {
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>Employer EPF % of Basic (PF)</label>
      <div style={{ position:"relative" }}>
        <select value={value} onChange={e=>onChange(parseFloat(e.target.value))}
          style={{ ...otInputBase, padding:"11px 38px 11px 13px", appearance:"none", WebkitAppearance:"none", cursor:"pointer" }}
          onFocus={e=>e.target.style.borderColor=FOCUS} onBlur={e=>e.target.style.borderColor="rgba(255,255,255,0.1)"}>
          {Array.from({length:13},(_,i)=>i).map(v=>(
            <option key={v} value={v} style={{ background:"#1e293b", color:"#f1f5f9" }}>
              {v}%{v===12?" (Standard)":v===0?" (No EPF)":""}
            </option>
          ))}
        </select>
        <span style={{ position:"absolute", right:12, top:"50%", transform:"translateY(-50%)", pointerEvents:"none", color:"#64748b" }}>▾</span>
      </div>
    </div>
  );
}

// ── ReadOnly field ────────────────────────────────────────────────────────────
const OReadOnly = ({ label, value, formulaHint }) => (
  <div style={{ marginBottom:16 }}>
    <label style={{ display:"block", color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>
      {label}
      <span style={{ marginLeft:8, background:"rgba(139,92,246,0.15)", color:FOCUS, fontSize:10, fontWeight:700, padding:"1px 7px", borderRadius:999 }}>AUTO</span>
    </label>
    <div style={{ ...otInputBase, padding:"11px 13px", background:"rgba(99,102,241,0.07)", border:"1.5px solid rgba(99,102,241,0.25)", color:"#a5b4fc", cursor:"not-allowed", display:"flex", alignItems:"center", justifyContent:"space-between", gap:8 }}>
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
      <div style={{ display:"flex", justifyContent:"space-between", marginBottom:6 }}>
        <span style={{ color:"#94a3b8", fontSize:11, fontWeight:700 }}>FLEX UTILISATION</span>
        <span style={{ color: rem < 0 ? "#ef4444" : "#10b981", fontSize:11, fontWeight:700 }}>
          {rem < 0 ? `⚠ Over by ${cur(Math.abs(rem))}` : `${cur(rem)} remaining`}
        </span>
      </div>
      <div style={{ background:"rgba(255,255,255,0.07)", borderRadius:999, height:6, overflow:"hidden" }}>
        <div style={{ width:`${pct}%`, height:"100%", background: pct >= 100 ? "#ef4444" : OT_GRAD, borderRadius:999, transition:"width 0.3s" }} />
      </div>
      <div style={{ display:"flex", justifyContent:"space-between", marginTop:5 }}>
        <span style={{ color:"#64748b", fontSize:11 }}>Used: {cur(used)}</span>
        <span style={{ color:"#64748b", fontSize:11 }}>Total flex: {cur(total)}</span>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ══════════════════════════════════════════════════════════════════════════════
function OldTaxCalculator({ onBack }) {
  const [step, setStep] = useState(0);
  const [s, setS] = useState({
    ctc:1000000, baseP:40, hraP:20, empEPFp:12, bonus:0,
    rentPaid:0, isMetro:false,
    sec80C:0, sec80CCD:0,
    sec80D:0, selfSenior:false, parentAge:"none", parentSenior:false,
    sec80DD:0, ddSevere:false,
    sec80DDB:0, ddbSenior:false,
    sec80E:0,
    sec80U:0, uSevere:false,
    sec80TTA:0, sec80EEB:0, sec80GGA:0, sec80GGC:0,
    sec24B:0, loanType:"selfoccupied",
    sec80EE:0, sec80EEA:0,
    lta:0, carEMI:0, carIns:0, fuel:0, addDed:0,
    empPFp:12, profTax:2400, otherCharges:0, optDedBaseP:0, optDedActualP:0,
  });

  const r   = useMemo(() => calcOldTax(s), [s]);
  const set = k => v => setS(p => ({ ...p, [k]: v }));

  // flex-capped setters
  const setFlex = (field) => v => {
    const others = ["lta","carEMI","carIns","fuel","addDed"].filter(f=>f!==field).reduce((a,f)=>a+s[f],0);
    setS(p => ({ ...p, [field]: Math.min(v, Math.max(0, r.flex - others)) }));
  };

  const pieData = [
    { name:"Take-Home",          value:Math.round(r.finalInHand) },
    { name:"Income Tax",         value:Math.round(r.totalTax) },
    { name:"Employee PF",        value:Math.round(r.empPF) },
    { name:"Prof. Tax & Others", value:Math.round(s.profTax + s.otherCharges) },
  ].filter(d=>d.value>0);

  return (
    <div style={{ minHeight:"100vh", background:"linear-gradient(160deg, #0f0c29, #1a1a40, #24243e)", fontFamily:"'Segoe UI', system-ui, sans-serif", color:"#f1f5f9" }}>

      {/* ── Header ── */}
      <div style={{ background:"rgba(0,0,0,0.3)", borderBottom:"1px solid rgba(255,255,255,0.07)", padding:"13px 24px", display:"flex", alignItems:"center", gap:13, flexWrap:"wrap" }}>
        <button onClick={()=>onBack?.()} style={{ background:"rgba(255,255,255,0.07)", border:"1px solid rgba(255,255,255,0.1)", borderRadius:8, color:"#94a3b8", padding:"7px 14px", cursor:"pointer", fontSize:13, fontWeight:700 }}>← Home</button>
        <div style={{ width:36, height:36, borderRadius:10, background:OT_GRAD, display:"flex", alignItems:"center", justifyContent:"center", fontSize:18 }}>🧾</div>
        <div>
          <div style={{ fontSize:16, fontWeight:800 }}>Salary Calculator</div>
          <div style={{ fontSize:11, fontWeight:700, background:OT_GRAD, WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent" }}>Old Tax Regime · FY 2025–26</div>
        </div>
        <div style={{ marginLeft:"auto", display:"flex", gap:10, flexWrap:"wrap" }}>
          {[["Monthly In-Hand", lakh(r.monthly.finalInHand), "#10b981"],["Annual Tax", lakh(r.totalTax), "#ef4444"],["Eff. Tax Rate", `${r.effectiveTaxRate.toFixed(1)}%`, "#f59e0b"]].map(([lbl,val,col])=>(
            <div key={lbl} style={{ background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.08)", borderRadius:10, padding:"5px 12px", textAlign:"center" }}>
              <div style={{ fontSize:9, color:"#64748b", textTransform:"uppercase", letterSpacing:0.5, fontWeight:700 }}>{lbl}</div>
              <div style={{ fontSize:13, fontWeight:800, color:col }}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Step Nav ── */}
      <div style={{ display:"flex", padding:"18px 24px 0", maxWidth:960, margin:"0 auto" }}>
        {OT_STEPS.map((st,i)=>(
          <div key={st} onClick={()=>setStep(i)} style={{ flex:1, cursor:"pointer", textAlign:"center", position:"relative" }}>
            <div style={{ width:30, height:30, borderRadius:"50%", margin:"0 auto 5px", background:i<=step?OT_GRAD:"rgba(255,255,255,0.07)", border:`2px solid ${i<=step?"transparent":"rgba(255,255,255,0.1)"}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:12, fontWeight:800, color:i<=step?"#fff":"#475569", transition:"all 0.3s" }}>{i<step?"✓":i+1}</div>
            <div style={{ fontSize:10, fontWeight:700, color:i===step?"#8b5cf6":"#475569" }}>{st}</div>
            {i<OT_STEPS.length-1 && <div style={{ position:"absolute", top:14, left:"55%", width:"90%", height:2, backgroundColor:i<step?"#6366f1":"rgba(255,255,255,0.07)" }} />}
          </div>
        ))}
      </div>

      <div style={{ maxWidth:960, margin:"18px auto", padding:"0 24px 40px" }}>

        {/* ══ STEP 0: Salary Structure + HRA inputs ══ */}
        {step===0 && (
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:18 }}>

            {/* CTC summary */}
            <OCard style={{ gridColumn:"1 / -1" }}>
              <OTitle>Annual CTC</OTitle>
              <OInput label="Total Annual CTC" value={s.ctc} onChange={set("ctc")} />
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:"12px 16px", marginTop:4 }}>
                {[["Actual Base (incl. DA)", r.actualBase],["HRA Component", r.hra],["Flexible Benefits", r.flex]].map(([label,val])=>(
                  <div key={label} style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.06)", borderRadius:10, padding:"10px 12px" }}>
                    <div style={{ color:"#64748b", fontSize:11, marginBottom:5, fontWeight:600 }}>{label}</div>
                    <div style={{ color:"#10b981", fontWeight:700, fontSize:14 }}>{cur(val)} <span style={{ color:"#475569", fontSize:10 }}>/ yr</span></div>
                    <div style={{ color:"#a5b4fc", fontWeight:600, fontSize:12, marginTop:3 }}>{cur(val/12)} <span style={{ color:"#475569", fontSize:10 }}>/ mo</span></div>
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
                <div style={{ color:"#f1f5f9", fontWeight:800, fontSize:18 }}>{lakh(r.beforeTax)}</div>
                <div style={{ color:"#64748b", fontSize:12 }}>CTC – Employer EPF + Bonus</div>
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
              <CappedInput label="Section 80CCD — Additional NPS" value={s.sec80CCD} onChange={set("sec80CCD")} limit={50000} hint="over & above 80C" />

              {/* 80D — dynamic limit */}
              <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:12, padding:"14px", marginBottom:16 }}>
                <div style={{ color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 80D — Mediclaim</div>
                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 12px", marginBottom:10 }}>
                  <OSelect label="Self/Family age" value={s.selfSenior?"senior":"below60"} onChange={v=>set("selfSenior")(v==="senior")} options={[["below60","Below 60"],["senior","Senior (60+)"]]} />
                  <OSelect label="Parents" value={s.parentAge} onChange={set("parentAge")} options={[["none","No parents"],["below60","Below 60"],["senior","Senior (60+)"]]} />
                </div>
                <CappedInput label="" value={s.sec80D} onChange={set("sec80D")} limit={r.d80DLimit} hint={`limit ${cur(r.d80DLimit)}`} />
              </div>

              {/* 80DD */}
              <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:12, padding:"14px", marginBottom:16 }}>
                <div style={{ color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 80DD — Handicapped Dependent</div>
                <OToggle label="Severely handicapped? (80% or more)" value={s.ddSevere} onChange={set("ddSevere")} />
                <CappedInput label="" value={s.sec80DD} onChange={set("sec80DD")} limit={r.d80DDLimit} hint={`limit ${cur(r.d80DDLimit)}`} />
              </div>
            </OCard>

            <OCard>
              <OTitle>Additional Deductions</OTitle>

              {/* 80DDB */}
              <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:12, padding:"14px", marginBottom:16 }}>
                <div style={{ color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 80DDB — Specified Diseases</div>
                <OToggle label="Patient is senior citizen (60+)?" value={s.ddbSenior} onChange={set("ddbSenior")} />
                <CappedInput label="" value={s.sec80DDB} onChange={set("sec80DDB")} limit={r.d80DDBLimit} hint={`limit ${cur(r.d80DDBLimit)}`} />
              </div>

              <OInput label="Section 80E — Education Loan Interest" value={s.sec80E} onChange={set("sec80E")} hint="no upper limit" />

              {/* 80U */}
              <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:12, padding:"14px", marginBottom:16 }}>
                <div style={{ color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 80U — Physically Handicapped (Self)</div>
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
              <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:12, padding:"14px", marginBottom:16 }}>
                <div style={{ color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:0.5 }}>Section 24B — Home Loan Interest</div>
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
                <ORow label="Professional Tax"    value={cur(s.profTax)} sub />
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
                <div style={{ color:"#f1f5f9", fontWeight:800, fontSize:24 }}>{lakh(r.monthly.finalInHand)}</div>
                <div style={{ color:"#64748b", fontSize:12 }}>After all deductions & taxes</div>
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
                  <div style={{ color:"#64748b", fontSize:12, fontWeight:600 }}>{label}</div>
                </div>
              ))}
            </div>

            {/* Charts */}
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:18, marginBottom:18 }}>
              <OCard>
                <OTitle>Income Breakdown</OTitle>
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value">
                      {pieData.map((_,i)=><Cell key={i} fill={COLORS[i]} />)}
                    </Pie>
                    <Tooltip content={<OTooltip />} />
                    <Legend formatter={v=><span style={{ color:"#94a3b8", fontSize:11 }}>{v}</span>} />
                  </PieChart>
                </ResponsiveContainer>
              </OCard>
              <OCard>
                <OTitle>Tax Slab Breakdown</OTitle>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={r.slabBreakdown} margin={{ top:5, right:10, left:0, bottom:5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="name" tick={{ fill:"#64748b", fontSize:9 }} />
                    <YAxis tickFormatter={v=>v>=100000?`${(v/100000).toFixed(0)}L`:v} tick={{ fill:"#64748b", fontSize:9 }} />
                    <Tooltip content={<OTooltip />} />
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
                  <div style={{ color:"#64748b", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Salary Structure</div>
                  <ORow label="Total CTC"                          value={lakh(s.ctc)} />
                  <ORow label="Actual Base"                        value={cur(r.actualBase)} />
                  <ORow label="HRA Component"                      value={cur(r.hra)} />
                  <ORow label={`Flexible Benefits (${r.flexP.toFixed(2)}%)`} value={cur(r.flex)} />
                  <ORow label="Employer EPF (deducted)"            value={`– ${cur(r.empEPF)}`} />
                  <ORow label="Bonus"                              value={cur(s.bonus)} muted={s.bonus===0} />
                  <ORow label="Before-Tax Gross"                   value={lakh(r.beforeTax)} bold />

                  <div style={{ height:12 }} />
                  <div style={{ color:"#64748b", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Deductions Summary</div>
                  <ORow label="Standard Deduction"                 value={cur(r.stdDed)} />
                  <ORow label="HRA Exemption"                      value={cur(r.hraExempt)} muted={r.hraExempt===0} />
                  <ORow label="80C"                                value={cur(r.c80C)} muted={r.c80C===0} sub />
                  <ORow label="80CCD + 80D + 80DD + 80DDB + 80E + 80U" value={cur(r.c80CCD+r.c80D+r.c80DD+r.c80DDB+r.c80E+r.c80U)} muted={r.c80CCD+r.c80D===0} sub />
                  <ORow label="80TTA + 80EEB + 80GGA + 80GGC"     value={cur(r.c80TTA+r.c80EEB+r.c80GGA+r.c80GGC)} muted={r.c80TTA+r.c80EEB===0} sub />
                  <ORow label="24B + 80EE + 80EEA"                 value={cur(r.c24B+r.c80EE+r.c80EEA)} muted={r.c24B+r.c80EE===0} sub />
                  <ORow label="Flex Deductions (LTA + Car + Fuel)" value={cur(r.flexUsed)} muted={r.flexUsed===0} sub />
                  <ORow label="Professional Tax"                   value={cur(s.profTax)} sub />
                  <ORow label="Total Exemptions"                   value={lakh(r.totalExempt)} bold />
                  <ORow label="Taxable Income"                     value={lakh(r.taxableIncome)} bold highlight="red" />
                </div>
                <div>
                  <div style={{ color:"#64748b", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Tax Computation</div>
                  {r.slabBreakdown.filter(sb=>sb.tax>0).map((sb,i)=><ORow key={i} label={`Slab @ ${sb.rate}%`} value={cur(sb.tax)} />)}
                  <ORow label="Rebate u/s 87A"                     value={r.rebate>0?`– ${cur(r.rebate)}`:"Nil"} muted={r.rebate===0} />
                  <ORow label="Surcharge"                          value={r.surcharge>0?cur(r.surcharge):"Nil"} muted={r.surcharge===0} />
                  <ORow label="Cess (4%)"                          value={cur(r.cess)} />
                  <ORow label="Total Tax"                          value={lakh(r.totalTax)} bold highlight="red" />

                  <div style={{ height:12 }} />
                  <div style={{ color:"#64748b", fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Take-Home</div>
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
        <div style={{ display:"flex", justifyContent:"space-between", marginTop:22 }}>
          <button onClick={()=>setStep(Math.max(0,step-1))} disabled={step===0}
            style={{ padding:"11px 26px", borderRadius:10, border:"1.5px solid rgba(255,255,255,0.1)", background:"rgba(255,255,255,0.05)", color:step===0?"#334155":"#94a3b8", fontWeight:700, fontSize:14, cursor:step===0?"not-allowed":"pointer" }}>← Back</button>
          {step<3
            ? <button onClick={()=>setStep(step+1)} style={{ padding:"11px 30px", borderRadius:10, border:"none", background:OT_GRAD, color:"#fff", fontWeight:700, fontSize:14, cursor:"pointer", boxShadow:"0 4px 16px rgba(99,102,241,0.4)" }}>Next →</button>
            : <button onClick={()=>setStep(0)} style={{ padding:"11px 26px", borderRadius:10, border:"none", background:OT_GRAD, color:"#fff", fontWeight:700, fontSize:14, cursor:"pointer" }}>Edit Inputs ✏️</button>
          }
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// SIP INVESTMENT CALCULATOR
// ══════════════════════════════════════════════════════════════════════════

// ── Palette ───────────────────────────────────────────────────────────────────
const SIP_GRAD   = "linear-gradient(135deg, #10b981 0%, #059669 100%)";
const SIP_G1     = "#10b981";
const SIP_G2     = "#34d399";
const SIP_G3     = "#6ee7b7";
const SIP_PURPLE = "#8b5cf6";
const SIP_BLUE   = "#38bdf8";

// ── Formatters ────────────────────────────────────────────────────────────────
const sipPct = n => `${Number(n).toFixed(2)}%`;

// ── Core calculation (month-by-month for accuracy) ────────────────────────────
function calcSIP(s) {
  const monthlyRate = s.returnRate / 100 / 12;
  const rows = [];
  let balance     = s.lumpsum;
  let monthlySIP  = s.monthlySIP;
  let totalInvested = s.lumpsum;

  for (let yr = 1; yr <= s.years; yr++) {
    const startValue = balance;
    const sipThisYear = monthlySIP;

    // compound month by month
    for (let m = 0; m < 12; m++) {
      balance = balance * (1 + monthlyRate) + monthlySIP;
    }
    totalInvested += sipThisYear * 12;

    const endValue   = balance;
    const inflAdj    = endValue / Math.pow(1 + s.inflationRate / 100, yr);

    rows.push({
      year:       yr,
      monthlySIP: sipThisYear,
      startValue,
      endValue,
      inflAdj,
      totalInvested,
    });

    // step up SIP for next year
    monthlySIP = monthlySIP * (1 + s.stepUp / 100);
  }

  const last = rows[rows.length - 1];
  const totalGain       = last.endValue - last.totalInvested;
  const absoluteReturn  = (totalGain / last.totalInvested) * 100;
  const cagr            = (Math.pow(last.endValue / s.lumpsum, 1 / s.years) - 1) * 100;

  return { rows, totalInvested: last.totalInvested, finalValue: last.endValue, finalInflAdj: last.inflAdj, totalGain, absoluteReturn, cagr };
}

// ── Shared style base ─────────────────────────────────────────────────────────
const sipInputBase = {
  width: "100%", boxSizing: "border-box",
  background: "rgba(255,255,255,0.06)", border: "1.5px solid rgba(255,255,255,0.1)",
  borderRadius: 10, color: "#f1f5f9", fontSize: 15, fontWeight: 600,
  outline: "none", transition: "border-color 0.2s",
};

function SInput({ label, value, onChange, prefix = "₹", suffix, hint }) {
  const [raw, setRaw] = useState(value === 0 ? "" : String(value));
  useMemo(() => { setRaw(value === 0 ? "" : String(value)); }, [value]);
  return (
    <div style={{ marginBottom: 18 }}>
      <label style={{ display: "block", color: "#94a3b8", fontSize: 12, fontWeight: 700, marginBottom: 6, letterSpacing: 0.5, textTransform: "uppercase" }}>
        {label}{hint && <span style={{ color: "#475569", fontWeight: 400, textTransform: "none", marginLeft: 6 }}>({hint})</span>}
      </label>
      <div style={{ position: "relative" }}>
        {prefix && <span style={{ position: "absolute", left: 13, top: "50%", transform: "translateY(-50%)", color: "#64748b", fontSize: 14, fontWeight: 700, zIndex: 1 }}>{prefix}</span>}
        <input
          type="text" inputMode="decimal" value={raw} placeholder="0"
          onChange={e => { setRaw(e.target.value); onChange(parseFloat(e.target.value) || 0); }}
          onFocus={e => e.target.style.borderColor = SIP_G1}
          onBlur={e => { e.target.style.borderColor = "rgba(255,255,255,0.1)"; if (!raw) { setRaw(""); onChange(0); } else setRaw(String(parseFloat(raw) || 0)); }}
          style={{ ...sipInputBase, padding: `12px ${suffix ? "44px" : "14px"} 12px ${prefix ? "30px" : "14px"}` }}
        />
        {suffix && <span style={{ position: "absolute", right: 13, top: "50%", transform: "translateY(-50%)", color: "#64748b", fontSize: 13, fontWeight: 600 }}>{suffix}</span>}
      </div>
    </div>
  );
}

// Slider input
function SSlider({ label, value, onChange, min, max, step, suffix = "%" }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 7 }}>
        <label style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase" }}>{label}</label>
        <span style={{ color: SIP_G1, fontWeight: 800, fontSize: 14 }}>{value}{suffix}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        style={{ width: "100%", accentColor: SIP_G1, cursor: "pointer", height: 4 }}
      />
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 3 }}>
        <span style={{ color: "#475569", fontSize: 10 }}>{min}{suffix}</span>
        <span style={{ color: "#475569", fontSize: 10 }}>{max}{suffix}</span>
      </div>
    </div>
  );
}

const SCard = ({ children, style }) => (
  <div style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 16, padding: 22, ...style }}>{children}</div>
);
const STitle = ({ children }) => (
  <h3 style={{ margin: "0 0 16px", color: "#f1f5f9", fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
    <span style={{ width: 3, height: 16, background: SIP_G1, borderRadius: 2, display: "inline-block" }} />{children}
  </h3>
);

// Custom chart tooltip
function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "#1e293b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, padding: "12px 16px", minWidth: 200 }}>
      <div style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, marginBottom: 8 }}>Year {label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 16, marginBottom: 4 }}>
          <span style={{ color: p.color, fontSize: 12 }}>{p.name}</span>
          <span style={{ color: "#f1f5f9", fontWeight: 700, fontSize: 12 }}>{lakh(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

// ── Summary stat card ─────────────────────────────────────────────────────────
function StatCard({ icon, label, value, sub, col, bg, border }) {
  return (
    <div style={{ background: bg, border: `1px solid ${border}`, borderRadius: 14, padding: "16px 18px" }}>
      <div style={{ fontSize: 22, marginBottom: 6 }}>{icon}</div>
      <div style={{ color: col, fontWeight: 800, fontSize: 20, marginBottom: 2 }}>{value}</div>
      <div style={{ color: "#64748b", fontSize: 12, fontWeight: 600 }}>{label}</div>
      {sub && <div style={{ color: "#475569", fontSize: 11, marginTop: 3 }}>{sub}</div>}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
function SIPCalculator({ onBack }) {
  const [s, setS] = useState({
    monthlySIP:   67200,
    stepUp:       10,
    returnRate:   10,
    inflationRate: 6,
    lumpsum:      2100000,
    years:        20,
  });
  const set = k => v => setS(p => ({ ...p, [k]: v }));

  const { rows, totalInvested, finalValue, finalInflAdj, totalGain, absoluteReturn, cagr } = useMemo(() => calcSIP(s), [s]);

  // Chart data
  const chartData = rows.map(r => ({
    year:    r.year,
    "Corpus Value":    Math.round(r.endValue),
    "Amount Invested": Math.round(r.totalInvested),
    "Inflation Adjusted": Math.round(r.inflAdj),
  }));

  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(160deg, #0f0c29, #1a1a40, #24243e)", fontFamily: "'Segoe UI', system-ui, sans-serif", color: "#f1f5f9" }}>

      {/* ── Header ── */}
      <div style={{ background: "rgba(0,0,0,0.3)", borderBottom: "1px solid rgba(255,255,255,0.07)", padding: "13px 24px", display: "flex", alignItems: "center", gap: 13, flexWrap: "wrap" }}>
        <button onClick={()=>onBack?.()} style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: "#94a3b8", padding: "7px 14px", cursor: "pointer", fontSize: 13, fontWeight: 700 }}>← Home</button>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: SIP_GRAD, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>📈</div>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800 }}>Investment Calculator</div>
          <div style={{ fontSize: 11, fontWeight: 700, background: SIP_GRAD, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Step-up SIP + Lumpsum</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 10, flexWrap: "wrap" }}>
          {[
            ["Final Corpus",   lakh(finalValue),    SIP_G1],
            ["Total Invested", lakh(totalInvested),  SIP_BLUE],
            ["Total Gain",     lakh(totalGain),      "#f59e0b"],
          ].map(([lbl, val, col]) => (
            <div key={lbl} style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, padding: "5px 12px", textAlign: "center" }}>
              <div style={{ fontSize: 9, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.5, fontWeight: 700 }}>{lbl}</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: col }}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: 1060, margin: "0 auto", padding: "22px 24px 48px" }}>

        {/* ── Input + Summary row ── */}
        <div style={{ display: "grid", gridTemplateColumns: "340px 1fr", gap: 20, marginBottom: 20 }}>

          {/* Inputs */}
          <SCard>
            <STitle>Investment Inputs</STitle>

            <SInput label="Monthly SIP Contribution" value={s.monthlySIP} onChange={set("monthlySIP")} />
            <SInput label="Starting Lumpsum Balance" value={s.lumpsum} onChange={set("lumpsum")} />

            <SSlider label="Step-up % per Year" value={s.stepUp} onChange={set("stepUp")} min={0} max={30} step={1} suffix="%" />
            <SSlider label="Expected Rate of Return" value={s.returnRate} onChange={set("returnRate")} min={1} max={30} step={0.5} suffix="%" />
            <SSlider label="Rate of Inflation" value={s.inflationRate} onChange={set("inflationRate")} min={1} max={15} step={0.5} suffix="%" />
            <SSlider label="Investment Duration" value={s.years} onChange={set("years")} min={1} max={40} step={1} suffix=" yrs" />

            {/* Year-1 SIP info */}
            <div style={{ background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.2)", borderRadius: 10, padding: "11px 14px", marginTop: 4 }}>
              <div style={{ color: SIP_G1, fontSize: 12, fontWeight: 700, marginBottom: 6 }}>📌 Year-1 Monthly SIP</div>
              <div style={{ color: "#f1f5f9", fontWeight: 800, fontSize: 20 }}>{cur(s.monthlySIP)}</div>
              <div style={{ color: "#64748b", fontSize: 12, marginTop: 2 }}>
                Year-{s.years} SIP: {lakh(s.monthlySIP * Math.pow(1 + s.stepUp / 100, s.years - 1))} / mo
              </div>
            </div>
          </SCard>

          {/* Summary stat cards */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: "auto auto auto", gap: 14 }}>
            <StatCard icon="🏦" label="Final Corpus"            value={lakh(finalValue)}     col={SIP_G1}      bg="rgba(16,185,129,0.08)"  border="rgba(16,185,129,0.25)"  />
            <StatCard icon="🌡️" label="Inflation-Adj. Value"   value={lakh(finalInflAdj)}   col={SIP_BLUE}    bg="rgba(56,189,248,0.08)"  border="rgba(56,189,248,0.25)"  sub={`Real value in today's money`} />
            <StatCard icon="💸" label="Total Amount Invested"   value={lakh(totalInvested)}  col="#f59e0b" bg="rgba(245,158,11,0.08)"  border="rgba(245,158,11,0.25)"  />
            <StatCard icon="📊" label="Total Gain"              value={lakh(totalGain)}      col={SIP_G2}      bg="rgba(52,211,153,0.08)"  border="rgba(52,211,153,0.25)"  />
            <StatCard icon="🚀" label="CAGR"                    value={sipPct(cagr)}            col={SIP_PURPLE}  bg="rgba(139,92,246,0.08)"  border="rgba(139,92,246,0.25)"  sub="Compounded Annual Growth" />
            <StatCard icon="💹" label="Absolute Return"         value={sipPct(absoluteReturn)}  col="#f472b6" bg="rgba(244,114,182,0.08)" border="rgba(244,114,182,0.25)" sub={`Over ${s.years} years`} />
          </div>
        </div>

        {/* ── Area Chart ── */}
        <SCard style={{ marginBottom: 20 }}>
          <STitle>Corpus Growth Over Time</STitle>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="gCorpus" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={SIP_G1}    stopOpacity={0.4} />
                  <stop offset="95%" stopColor={SIP_G1}    stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="gInvested" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={SIP_BLUE}  stopOpacity={0.3} />
                  <stop offset="95%" stopColor={SIP_BLUE}  stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="gInflAdj" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={SIP_PURPLE} stopOpacity={0.25} />
                  <stop offset="95%" stopColor={SIP_PURPLE} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="year" tick={{ fill: "#64748b", fontSize: 11 }} label={{ value: "Year", fill: "#64748b", fontSize: 11, position: "insideBottom", offset: -2 }} />
              <YAxis tickFormatter={v => lakh(v)} tick={{ fill: "#64748b", fontSize: 10 }} width={80} />
              <Tooltip content={<ChartTip />} />
              <Legend formatter={v => <span style={{ color: "#94a3b8", fontSize: 12 }}>{v}</span>} />
              <Area type="monotone" dataKey="Corpus Value"        stroke={SIP_G1}     strokeWidth={2.5} fill="url(#gCorpus)"   />
              <Area type="monotone" dataKey="Amount Invested"     stroke={SIP_BLUE}   strokeWidth={2}   fill="url(#gInvested)" strokeDasharray="5 3" />
              <Area type="monotone" dataKey="Inflation Adjusted"  stroke={SIP_PURPLE} strokeWidth={2}   fill="url(#gInflAdj)"  strokeDasharray="3 3" />
            </AreaChart>
          </ResponsiveContainer>
        </SCard>

        {/* ── Yearly gain bar chart ── */}
        <SCard style={{ marginBottom: 20 }}>
          <STitle>Year-on-Year Invested vs Corpus</STitle>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartData} margin={{ top: 5, right: 20, left: 10, bottom: 0 }} barCategoryGap="30%">
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="year" tick={{ fill: "#64748b", fontSize: 10 }} />
              <YAxis tickFormatter={v => lakh(v)} tick={{ fill: "#64748b", fontSize: 10 }} width={80} />
              <Tooltip content={<ChartTip />} />
              <Legend formatter={v => <span style={{ color: "#94a3b8", fontSize: 12 }}>{v}</span>} />
              <Bar dataKey="Amount Invested" fill={SIP_BLUE}   radius={[4, 4, 0, 0]} opacity={0.85} />
              <Bar dataKey="Corpus Value"    fill={SIP_G1}     radius={[4, 4, 0, 0]} opacity={0.85} />
            </BarChart>
          </ResponsiveContainer>
        </SCard>

        {/* ── Year-by-year table ── */}
        <SCard>
          <STitle>Year-by-Year Breakdown</STitle>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr>
                  {["Year", "Monthly SIP", "Opening Value", "Closing Value", "Inflation-Adj. Value", "Total Invested"].map(h => (
                    <th key={h} style={{ padding: "10px 14px", textAlign: "right", color: "#64748b", fontWeight: 700, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase", borderBottom: "1px solid rgba(255,255,255,0.07)", whiteSpace: "nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={row.year} style={{ background: i % 2 === 0 ? "rgba(255,255,255,0.02)" : "transparent" }}>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: "#94a3b8", fontWeight: 700 }}>{row.year}</td>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: "#f1f5f9" }}>{cur(row.monthlySIP)}</td>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: "#64748b" }}>{lakh(row.startValue)}</td>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: SIP_G1, fontWeight: 700 }}>{lakh(row.endValue)}</td>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: SIP_BLUE }}>{lakh(row.inflAdj)}</td>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: "#f59e0b" }}>{lakh(row.totalInvested)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop: "2px solid rgba(255,255,255,0.1)" }}>
                  <td colSpan={3} style={{ padding: "11px 14px", color: "#64748b", fontSize: 12 }}>Final Summary</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: SIP_G1, fontWeight: 800, fontSize: 14 }}>{lakh(finalValue)}</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: SIP_BLUE, fontWeight: 700 }}>{lakh(finalInflAdj)}</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: "#f59e0b", fontWeight: 700 }}>{lakh(totalInvested)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </SCard>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// SWP CALCULATOR
// ══════════════════════════════════════════════════════════════════════════

const SWP_GRAD   = "linear-gradient(135deg, #f59e0b 0%, #f97316 100%)";
const SWP_AMB  = "#f59e0b";
const SWP_ORG  = "#f97316";
const SWP_GRN  = "#10b981";
const SWP_RED  = "#ef4444";
const SWP_BLUE = "#38bdf8";
const SWP_PUR  = "#8b5cf6";

// ── Core calculation ──────────────────────────────────────────────────────────
function calcSWP(s) {
  const monthlyRate = s.returnRate / 100 / 12;
  let balance = s.lumpsum;
  let withdrawal = s.monthlyWithdrawal;
  let totalWithdrawn = 0;
  let depletionYear = null;
  const rows = [];

  for (let yr = 1; yr <= s.years; yr++) {
    const startValue = balance;
    const wThisYear = withdrawal;

    for (let m = 0; m < 12; m++) {
      balance = balance * (1 + monthlyRate) - withdrawal;
    }

    totalWithdrawn += wThisYear * 12;
    const endValue = balance;
    const inflAdj  = endValue / Math.pow(1 + s.inflationRate / 100, yr);

    if (depletionYear === null && endValue <= 0) depletionYear = yr;

    rows.push({ year: yr, monthlyWithdrawal: wThisYear, startValue, endValue, inflAdj, totalWithdrawn });
    withdrawal = withdrawal * (1 + s.stepUp / 100);
  }

  const last        = rows[rows.length - 1];
  const totalReturn = last.endValue - s.lumpsum + totalWithdrawn;

  return { rows, finalValue: last.endValue, finalInflAdj: last.inflAdj, totalWithdrawn, totalReturn, depletionYear };
}

// ── Shared styles ─────────────────────────────────────────────────────────────
const swpInputBase = {
  width: "100%", boxSizing: "border-box",
  background: "rgba(255,255,255,0.06)", border: "1.5px solid rgba(255,255,255,0.1)",
  borderRadius: 10, color: "#f1f5f9", fontSize: 15, fontWeight: 600,
  outline: "none", transition: "border-color 0.2s",
};

function WInput({ label, value, onChange, prefix = "₹", suffix, hint }) {
  const [raw, setRaw] = useState(value === 0 ? "" : String(value));
  useMemo(() => { setRaw(value === 0 ? "" : String(value)); }, [value]);
  return (
    <div style={{ marginBottom: 18 }}>
      <label style={{ display: "block", color: "#94a3b8", fontSize: 12, fontWeight: 700, marginBottom: 6, letterSpacing: 0.5, textTransform: "uppercase" }}>
        {label}{hint && <span style={{ color: "#475569", fontWeight: 400, textTransform: "none", marginLeft: 6 }}>({hint})</span>}
      </label>
      <div style={{ position: "relative" }}>
        {prefix && <span style={{ position: "absolute", left: 13, top: "50%", transform: "translateY(-50%)", color: "#64748b", fontSize: 14, fontWeight: 700, zIndex: 1 }}>{prefix}</span>}
        <input type="text" inputMode="decimal" value={raw} placeholder="0"
          onChange={e => { setRaw(e.target.value); onChange(parseFloat(e.target.value) || 0); }}
          onFocus={e => e.target.style.borderColor = SWP_AMB}
          onBlur={e => { e.target.style.borderColor = "rgba(255,255,255,0.1)"; if (!raw) { setRaw(""); onChange(0); } else setRaw(String(parseFloat(raw) || 0)); }}
          style={{ ...swpInputBase, padding: `12px ${suffix ? "44px" : "14px"} 12px ${prefix ? "30px" : "14px"}` }}
        />
        {suffix && <span style={{ position: "absolute", right: 13, top: "50%", transform: "translateY(-50%)", color: "#64748b", fontSize: 13, fontWeight: 600 }}>{suffix}</span>}
      </div>
    </div>
  );
}

function WSlider({ label, value, onChange, min, max, step, suffix = "%" }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 7 }}>
        <label style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase" }}>{label}</label>
        <span style={{ color: SWP_AMB, fontWeight: 800, fontSize: 14 }}>{value}{suffix}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        style={{ width: "100%", accentColor: SWP_AMB, cursor: "pointer", height: 4 }} />
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 3 }}>
        <span style={{ color: "#475569", fontSize: 10 }}>{min}{suffix}</span>
        <span style={{ color: "#475569", fontSize: 10 }}>{max}{suffix}</span>
      </div>
    </div>
  );
}

const WCard  = ({ children, style }) => <div style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 16, padding: 22, ...style }}>{children}</div>;
const WTitle = ({ children }) => (
  <h3 style={{ margin: "0 0 16px", color: "#f1f5f9", fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
    <span style={{ width: 3, height: 16, background: SWP_AMB, borderRadius: 2, display: "inline-block" }} />{children}
  </h3>
);

function WStatCard({ icon, label, value, sub, col, bg, border }) {
  return (
    <div style={{ background: bg, border: `1px solid ${border}`, borderRadius: 14, padding: "16px 18px" }}>
      <div style={{ fontSize: 22, marginBottom: 6 }}>{icon}</div>
      <div style={{ color: col, fontWeight: 800, fontSize: 20, marginBottom: 2 }}>{value}</div>
      <div style={{ color: "#64748b", fontSize: 12, fontWeight: 600 }}>{label}</div>
      {sub && <div style={{ color: "#475569", fontSize: 11, marginTop: 3 }}>{sub}</div>}
    </div>
  );
}

function SWPChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "#1e293b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, padding: "12px 16px", minWidth: 220 }}>
      <div style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, marginBottom: 8 }}>Year {label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 16, marginBottom: 4 }}>
          <span style={{ color: p.color, fontSize: 12 }}>{p.name}</span>
          <span style={{ color: p.value < 0 ? SWP_RED : "#f1f5f9", fontWeight: 700, fontSize: 12 }}>{lakh(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
function SWPCalculator({ onBack }) {
  const [s, setS] = useState({
    lumpsum:          10000000,
    monthlyWithdrawal: 60000,
    stepUp:            7,
    returnRate:        12,
    inflationRate:     6,
    years:             30,
  });
  const set = k => v => setS(p => ({ ...p, [k]: v }));
  const { rows, finalValue, finalInflAdj, totalWithdrawn, depletionYear } = useMemo(() => calcSWP(s), [s]);

  const corpusHealthy = finalValue > 0;
  const depletionMsg  = depletionYear
    ? `⚠ Corpus depletes in Year ${depletionYear}`
    : `✓ Corpus survives all ${s.years} years`;

  const chartData = rows.map(r => ({
    year:              r.year,
    "Corpus Value":    Math.round(r.endValue),
    "Inflation Adj.":  Math.round(r.inflAdj),
    "Total Withdrawn": Math.round(r.totalWithdrawn),
  }));

  const zeroYear = rows.find(r => r.endValue <= 0)?.year;

  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(160deg, #0f0c29, #1a1a40, #24243e)", fontFamily: "'Segoe UI', system-ui, sans-serif", color: "#f1f5f9" }}>

      {/* Header */}
      <div style={{ background: "rgba(0,0,0,0.3)", borderBottom: "1px solid rgba(255,255,255,0.07)", padding: "13px 24px", display: "flex", alignItems: "center", gap: 13, flexWrap: "wrap" }}>
        <button onClick={()=>onBack?.()} style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: "#94a3b8", padding: "7px 14px", cursor: "pointer", fontSize: 13, fontWeight: 700 }}>← Home</button>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: SWP_GRAD, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>💰</div>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800 }}>Investment Calculator</div>
          <div style={{ fontSize: 11, fontWeight: 700, background: SWP_GRAD, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Systematic Withdrawal Plan (SWP)</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 10, flexWrap: "wrap" }}>
          {[
            ["Starting Corpus", lakh(s.lumpsum), SWP_AMB],
            ["Total Withdrawn", lakh(totalWithdrawn), SWP_GRN],
            ["Final Balance",   lakh(finalValue), corpusHealthy ? SWP_BLUE : SWP_RED],
          ].map(([lbl, val, col]) => (
            <div key={lbl} style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, padding: "5px 12px", textAlign: "center" }}>
              <div style={{ fontSize: 9, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.5, fontWeight: 700 }}>{lbl}</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: col }}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: 1060, margin: "0 auto", padding: "22px 24px 48px" }}>

        {/* Depletion banner */}
        <div style={{ background: corpusHealthy ? "rgba(16,185,129,0.08)" : "rgba(239,68,68,0.08)", border: `1px solid ${corpusHealthy ? "rgba(16,185,129,0.3)" : "rgba(239,68,68,0.3)"}`, borderRadius: 12, padding: "12px 20px", marginBottom: 20, display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 22 }}>{corpusHealthy ? "🟢" : "🔴"}</span>
          <div>
            <div style={{ color: corpusHealthy ? SWP_GRN : SWP_RED, fontWeight: 700, fontSize: 14 }}>{depletionMsg}</div>
            <div style={{ color: "#64748b", fontSize: 12, marginTop: 2 }}>
              {corpusHealthy
                ? `Final corpus after ${s.years} years: ${lakh(finalValue)} (inflation-adjusted: ${lakh(finalInflAdj)})`
                : `After depletion, adjust withdrawal amount, return rate, or reduce duration.`}
            </div>
          </div>
        </div>

        {/* Inputs + Stats */}
        <div style={{ display: "grid", gridTemplateColumns: "340px 1fr", gap: 20, marginBottom: 20 }}>
          <WCard>
            <WTitle>SWP Inputs</WTitle>
            <WInput label="Starting Corpus (Lumpsum)" value={s.lumpsum} onChange={set("lumpsum")} />
            <WInput label="Monthly Withdrawal" value={s.monthlyWithdrawal} onChange={set("monthlyWithdrawal")} />
            <WSlider label="Step-up % per Year"        value={s.stepUp}        onChange={set("stepUp")}        min={0}  max={20} step={0.5} suffix="%" />
            <WSlider label="Expected Rate of Return"   value={s.returnRate}    onChange={set("returnRate")}    min={1}  max={20} step={0.5} suffix="%" />
            <WSlider label="Rate of Inflation"         value={s.inflationRate} onChange={set("inflationRate")} min={1}  max={15} step={0.5} suffix="%" />
            <WSlider label="Withdrawal Duration"       value={s.years}         onChange={set("years")}         min={1}  max={40} step={1}   suffix=" yrs" />
            <div style={{ background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.2)", borderRadius: 10, padding: "11px 14px", marginTop: 4 }}>
              <div style={{ color: SWP_AMB, fontSize: 12, fontWeight: 700, marginBottom: 6 }}>📌 Year-1 Monthly Withdrawal</div>
              <div style={{ color: "#f1f5f9", fontWeight: 800, fontSize: 20 }}>{cur(s.monthlyWithdrawal)}</div>
              <div style={{ color: "#64748b", fontSize: 12, marginTop: 2 }}>
                Year-{s.years} withdrawal: {lakh(s.monthlyWithdrawal * Math.pow(1 + s.stepUp / 100, s.years - 1))} / mo
              </div>
            </div>
          </WCard>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, alignContent: "start" }}>
            <WStatCard icon="🏦" label="Starting Corpus"       value={lakh(s.lumpsum)}       col={SWP_AMB}  bg="rgba(245,158,11,0.08)"  border="rgba(245,158,11,0.25)" />
            <WStatCard icon="💸" label="Total Withdrawn"       value={lakh(totalWithdrawn)}   col={SWP_GRN}  bg="rgba(16,185,129,0.08)"  border="rgba(16,185,129,0.25)" sub={`Over ${s.years} years`} />
            <WStatCard icon="🏁" label="Final Corpus Balance"  value={lakh(finalValue)}       col={corpusHealthy ? SWP_BLUE : SWP_RED}  bg={corpusHealthy ? "rgba(56,189,248,0.08)" : "rgba(239,68,68,0.08)"}  border={corpusHealthy ? "rgba(56,189,248,0.25)" : "rgba(239,68,68,0.25)"} />
            <WStatCard icon="🌡️" label="Inflation-Adj. Final" value={lakh(finalInflAdj)}     col={SWP_PUR}  bg="rgba(139,92,246,0.08)"  border="rgba(139,92,246,0.25)" sub="Real value in today's money" />
            <WStatCard icon="📅" label="Corpus Survives"       value={depletionYear ? `${depletionYear - 1} yrs` : `${s.years}+ yrs`} col={depletionYear ? SWP_RED : SWP_GRN} bg={depletionYear ? "rgba(239,68,68,0.08)" : "rgba(16,185,129,0.08)"} border={depletionYear ? "rgba(239,68,68,0.25)" : "rgba(16,185,129,0.25)"} sub={depletionYear ? `Depletes in Year ${depletionYear}` : "Corpus intact at end"} />
            <WStatCard icon="📈" label="Return Rate vs Step-up" value={`${s.returnRate}% vs ${s.stepUp}%`} col={s.returnRate > s.stepUp ? SWP_GRN : SWP_AMB} bg="rgba(255,255,255,0.04)" border="rgba(255,255,255,0.1)" sub={s.returnRate > s.stepUp ? "Return exceeds step-up ✓" : "Step-up exceeds return ⚠"} />
          </div>
        </div>

        {/* Area Chart */}
        <WCard style={{ marginBottom: 20 }}>
          <WTitle>Corpus Balance Over Time</WTitle>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="swpCorpus" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={SWP_AMB}  stopOpacity={0.4} />
                  <stop offset="95%" stopColor={SWP_AMB}  stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="swpInflAdj" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={SWP_PUR}  stopOpacity={0.3} />
                  <stop offset="95%" stopColor={SWP_PUR}  stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="swpWithdrawn" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={SWP_GRN}  stopOpacity={0.3} />
                  <stop offset="95%" stopColor={SWP_GRN}  stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="year" tick={{ fill: "#64748b", fontSize: 11 }} />
              <YAxis tickFormatter={v => lakh(v)} tick={{ fill: "#64748b", fontSize: 10 }} width={85} />
              <Tooltip content={<SWPChartTip />} />
              <Legend formatter={v => <span style={{ color: "#94a3b8", fontSize: 12 }}>{v}</span>} />
              {zeroYear && <ReferenceLine x={zeroYear} stroke={SWP_RED} strokeDasharray="4 3" label={{ value: "Depleted", fill: SWP_RED, fontSize: 11 }} />}
              <ReferenceLine y={0} stroke="rgba(255,255,255,0.15)" />
              <Area type="monotone" dataKey="Corpus Value"    stroke={SWP_AMB} strokeWidth={2.5} fill="url(#swpCorpus)"    />
              <Area type="monotone" dataKey="Inflation Adj."  stroke={SWP_PUR} strokeWidth={2}   fill="url(#swpInflAdj)"   strokeDasharray="4 3" />
              <Area type="monotone" dataKey="Total Withdrawn" stroke={SWP_GRN} strokeWidth={2}   fill="url(#swpWithdrawn)" strokeDasharray="3 3" />
            </AreaChart>
          </ResponsiveContainer>
        </WCard>

        {/* Year-by-year table */}
        <WCard>
          <WTitle>Year-by-Year Breakdown</WTitle>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr>
                  {["Year", "Monthly Withdrawal", "Opening Balance", "Closing Balance", "Inflation-Adj. Value", "Total Withdrawn"].map(h => (
                    <th key={h} style={{ padding: "10px 14px", textAlign: "right", color: "#64748b", fontWeight: 700, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase", borderBottom: "1px solid rgba(255,255,255,0.07)", whiteSpace: "nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => {
                  const depleted = row.endValue <= 0;
                  return (
                    <tr key={row.year} style={{ background: depleted ? "rgba(239,68,68,0.06)" : i % 2 === 0 ? "rgba(255,255,255,0.02)" : "transparent" }}>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: depleted ? SWP_RED : "#94a3b8", fontWeight: 700 }}>{row.year}{depleted && " ⚠"}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: "#f1f5f9" }}>{cur(row.monthlyWithdrawal)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: "#64748b" }}>{lakh(row.startValue)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: depleted ? SWP_RED : SWP_AMB, fontWeight: 700 }}>{lakh(row.endValue)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: depleted ? SWP_RED : SWP_BLUE }}>{lakh(row.inflAdj)}</td>
                      <td style={{ padding: "9px 14px", textAlign: "right", color: SWP_GRN }}>{lakh(row.totalWithdrawn)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{ borderTop: "2px solid rgba(255,255,255,0.1)" }}>
                  <td colSpan={3} style={{ padding: "11px 14px", color: "#64748b", fontSize: 12 }}>Final Summary</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: corpusHealthy ? SWP_AMB : SWP_RED, fontWeight: 800, fontSize: 14 }}>{lakh(finalValue)}</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: SWP_BLUE, fontWeight: 700 }}>{lakh(finalInflAdj)}</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: SWP_GRN, fontWeight: 700 }}>{lakh(totalWithdrawn)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </WCard>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// LOAN & EMI CALCULATOR
// ══════════════════════════════════════════════════════════════════════════

  Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell

const LOAN_GRAD   = "linear-gradient(135deg, #ef4444 0%, #f43f5e 100%)";
const LOAN_RED  = "#ef4444";
const LOAN_ORG  = "#f97316";
const LOAN_AMB  = "#f59e0b";
const LOAN_GRN  = "#10b981";
const LOAN_BLUE = "#38bdf8";
const LOAN_PUR  = "#8b5cf6";

const LOAN_MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function monthLabel(startMonth, startYear, offset) {
  const d = new Date(startYear, startMonth + offset);
  return `${LOAN_MONTHS[d.getMonth()]}-${d.getFullYear()}`;
}

// ── Core calculation ──────────────────────────────────────────────────────────
function calcEMI(s) {
  const r   = s.annualRate / 100 / 12;
  const n   = s.years * 12;
  const emi = r === 0 ? s.loanAmount / n
    : s.loanAmount * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1);

  let balance = s.loanAmount;
  const rows  = [];
  const [sm, sy] = s.startDate.split("-").map(Number); // month(0-based), year

  for (let i = 1; i <= n; i++) {
    const interest  = balance * r;
    const principal = emi - interest;
    balance         = Math.max(0, balance - principal);

    rows.push({
      emi: i,
      monthEmi:  emi,
      startVal:  i === 1 ? s.loanAmount : rows[i - 2].remaining,
      principal,
      interest,
      remaining: balance,
      month:     monthLabel(sm, sy, i - 1),
    });
  }

  const totalPaid     = emi * n;
  const totalInterest = totalPaid - s.loanAmount;
  const paidOffMonth  = rows[rows.length - 1].month;

  // Annual summary for charts
  const yearly = [];
  for (let y = 1; y <= s.years; y++) {
    const slice     = rows.slice((y - 1) * 12, y * 12);
    const yPrincipal = slice.reduce((a, r) => a + r.principal, 0);
    const yInterest  = slice.reduce((a, r) => a + r.interest,  0);
    yearly.push({ year: y, principal: Math.round(yPrincipal), interest: Math.round(yInterest), balance: Math.round(slice[slice.length - 1].remaining) });
  }

  return { emi, rows, totalPaid, totalInterest, paidOffMonth, yearly };
}

// ── Input helpers ─────────────────────────────────────────────────────────────
const loanInputBase = { width:"100%", boxSizing:"border-box", background:"rgba(255,255,255,0.06)", border:"1.5px solid rgba(255,255,255,0.1)", borderRadius:10, color:"#f1f5f9", fontSize:15, fontWeight:600, outline:"none", transition:"border-color 0.2s" };

function LInput({ label, value, onChange, prefix="₹", suffix, hint }) {
  const [raw, setRaw] = useState(value === 0 ? "" : String(value));
  useMemo(() => { setRaw(value === 0 ? "" : String(value)); }, [value]);
  return (
    <div style={{ marginBottom:18 }}>
      <label style={{ display:"block", color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:6, letterSpacing:0.5, textTransform:"uppercase" }}>
        {label}{hint && <span style={{ color:"#475569", fontWeight:400, textTransform:"none", marginLeft:6 }}>({hint})</span>}
      </label>
      <div style={{ position:"relative" }}>
        {prefix && <span style={{ position:"absolute", left:13, top:"50%", transform:"translateY(-50%)", color:"#64748b", fontSize:14, fontWeight:700, zIndex:1 }}>{prefix}</span>}
        <input type="text" inputMode="decimal" value={raw} placeholder="0"
          onChange={e => { setRaw(e.target.value); onChange(parseFloat(e.target.value)||0); }}
          onFocus={e => e.target.style.borderColor = LOAN_RED}
          onBlur={e => { e.target.style.borderColor="rgba(255,255,255,0.1)"; if(!raw){setRaw("");onChange(0);}else setRaw(String(parseFloat(raw)||0)); }}
          style={{ ...loanInputBase, padding:`12px ${suffix?"44px":"14px"} 12px ${prefix?"30px":"14px"}` }} />
        {suffix && <span style={{ position:"absolute", right:13, top:"50%", transform:"translateY(-50%)", color:"#64748b", fontSize:13, fontWeight:600 }}>{suffix}</span>}
      </div>
    </div>
  );
}

function LSlider({ label, value, onChange, min, max, step, suffix="%" }) {
  return (
    <div style={{ marginBottom:20 }}>
      <div style={{ display:"flex", justifyContent:"space-between", marginBottom:7 }}>
        <label style={{ color:"#94a3b8", fontSize:12, fontWeight:700, letterSpacing:0.5, textTransform:"uppercase" }}>{label}</label>
        <span style={{ color:LOAN_RED, fontWeight:800, fontSize:14 }}>{value}{suffix}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        style={{ width:"100%", accentColor:LOAN_RED, cursor:"pointer", height:4 }} />
      <div style={{ display:"flex", justifyContent:"space-between", marginTop:3 }}>
        <span style={{ color:"#475569", fontSize:10 }}>{min}{suffix}</span>
        <span style={{ color:"#475569", fontSize:10 }}>{max}{suffix}</span>
      </div>
    </div>
  );
}

// Month-Year picker
function MonthPicker({ label, value, onChange }) {
  // value = "0-2024" (month index 0-based, year)
  const [m, y] = value.split("-").map(Number);
  return (
    <div style={{ marginBottom:18 }}>
      <label style={{ display:"block", color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:6, letterSpacing:0.5, textTransform:"uppercase" }}>{label}</label>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
        {[
          [LOAN_MONTHS.map((mn,i)=>[String(i),mn]), m, v => onChange(`${v}-${y}`), "Month"],
          [Array.from({length:16},(_,i)=>2020+i).map(v=>[String(v),String(v)]), y, v => onChange(`${m}-${v}`), "Year"],
        ].map(([opts, val, onCh, ph]) => (
          <div key={ph} style={{ position:"relative" }}>
            <select value={val} onChange={e=>onCh(e.target.value)}
              style={{ ...loanInputBase, padding:"11px 36px 11px 13px", appearance:"none", WebkitAppearance:"none", cursor:"pointer", width:"100%" }}
              onFocus={e=>e.target.style.borderColor=LOAN_RED} onBlur={e=>e.target.style.borderColor="rgba(255,255,255,0.1)"}>
              {opts.map(([v,l])=><option key={v} value={v} style={{ background:"#1e293b" }}>{l}</option>)}
            </select>
            <span style={{ position:"absolute", right:11, top:"50%", transform:"translateY(-50%)", pointerEvents:"none", color:"#64748b" }}>▾</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const LCard  = ({ children, style }) => <div style={{ background:"rgba(255,255,255,0.05)", border:"1px solid rgba(255,255,255,0.08)", borderRadius:16, padding:22, ...style }}>{children}</div>;
const LTitle = ({ children }) => (
  <h3 style={{ margin:"0 0 16px", color:"#f1f5f9", fontSize:15, fontWeight:700, display:"flex", alignItems:"center", gap:8 }}>
    <span style={{ width:3, height:16, background:LOAN_RED, borderRadius:2, display:"inline-block" }} />{children}
  </h3>
);
function LStatCard({ icon, label, value, sub, col, bg, border }) {
  return (
    <div style={{ background:bg, border:`1px solid ${border}`, borderRadius:14, padding:"16px 18px" }}>
      <div style={{ fontSize:22, marginBottom:6 }}>{icon}</div>
      <div style={{ color:col, fontWeight:800, fontSize:20, marginBottom:2 }}>{value}</div>
      <div style={{ color:"#64748b", fontSize:12, fontWeight:600 }}>{label}</div>
      {sub && <div style={{ color:"#475569", fontSize:11, marginTop:3 }}>{sub}</div>}
    </div>
  );
}
function LChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background:"#1e293b", border:"1px solid rgba(255,255,255,0.1)", borderRadius:12, padding:"12px 16px", minWidth:200 }}>
      <div style={{ color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:8 }}>{label}</div>
      {payload.map((p,i) => (
        <div key={i} style={{ display:"flex", justifyContent:"space-between", gap:16, marginBottom:4 }}>
          <span style={{ color:p.color, fontSize:12 }}>{p.name}</span>
          <span style={{ color:"#f1f5f9", fontWeight:700, fontSize:12 }}>{lakh(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
function LoanCalculator({ onBack }) {
  const [s, setS] = useState({ loanAmount:3000000, years:5, annualRate:9, startDate:"0-2024" });
  const set = k => v => setS(p => ({ ...p, [k]:v }));
  const { emi, rows, totalPaid, totalInterest, paidOffMonth, yearly } = useMemo(() => calcEMI(s), [s]);

  const [activePage, setActivePage] = useState(1); // for table pagination
  const PAGE = 12;
  const totalPages = Math.ceil(rows.length / PAGE);
  const pageRows = rows.slice((activePage-1)*PAGE, activePage*PAGE);

  const pieData = [
    { name:"Principal", value:Math.round(s.loanAmount)  },
    { name:"Interest",  value:Math.round(totalInterest) },
  ];

  const interestPct = totalPaid > 0 ? (totalInterest / totalPaid * 100).toFixed(1) : 0;

  return (
    <div style={{ minHeight:"100vh", background:"linear-gradient(160deg, #0f0c29, #1a1a40, #24243e)", fontFamily:"'Segoe UI', system-ui, sans-serif", color:"#f1f5f9" }}>

      {/* Header */}
      <div style={{ background:"rgba(0,0,0,0.3)", borderBottom:"1px solid rgba(255,255,255,0.07)", padding:"13px 24px", display:"flex", alignItems:"center", gap:13, flexWrap:"wrap" }}>
        <button onClick={()=>onBack?.()} style={{ background:"rgba(255,255,255,0.07)", border:"1px solid rgba(255,255,255,0.1)", borderRadius:8, color:"#94a3b8", padding:"7px 14px", cursor:"pointer", fontSize:13, fontWeight:700 }}>← Home</button>
        <div style={{ width:36, height:36, borderRadius:10, background:LOAN_GRAD, display:"flex", alignItems:"center", justifyContent:"center", fontSize:18 }}>🏦</div>
        <div>
          <div style={{ fontSize:16, fontWeight:800 }}>Loan & EMI Calculator</div>
          <div style={{ fontSize:11, fontWeight:700, background:LOAN_GRAD, WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent" }}>Amortisation Schedule · {s.years * 12} EMIs</div>
        </div>
        <div style={{ marginLeft:"auto", display:"flex", gap:10, flexWrap:"wrap" }}>
          {[["Monthly EMI", cur(emi), LOAN_RED], ["Total Paid", lakh(totalPaid), LOAN_AMB], ["Total Interest", lakh(totalInterest), LOAN_ORG]].map(([lbl,val,col])=>(
            <div key={lbl} style={{ background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.08)", borderRadius:10, padding:"5px 12px", textAlign:"center" }}>
              <div style={{ fontSize:9, color:"#64748b", textTransform:"uppercase", letterSpacing:0.5, fontWeight:700 }}>{lbl}</div>
              <div style={{ fontSize:13, fontWeight:800, color:col }}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ maxWidth:1060, margin:"0 auto", padding:"22px 24px 48px" }}>

        {/* Inputs + Stats */}
        <div style={{ display:"grid", gridTemplateColumns:"320px 1fr", gap:20, marginBottom:20 }}>
          <LCard>
            <LTitle>Loan Details</LTitle>
            <LInput  label="Loan Amount"            value={s.loanAmount} onChange={set("loanAmount")} />
            <LSlider label="Duration"               value={s.years}      onChange={set("years")}      min={1}   max={30}  step={1}   suffix=" yrs" />
            <LSlider label="Annual Interest Rate"   value={s.annualRate} onChange={set("annualRate")} min={1}   max={30}  step={0.1} suffix="%" />
            <MonthPicker label="Starting Month" value={s.startDate} onChange={set("startDate")} />

            <div style={{ background:"rgba(239,68,68,0.08)", border:"1px solid rgba(239,68,68,0.2)", borderRadius:10, padding:"14px", marginTop:4 }}>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                <div>
                  <div style={{ color:"#64748b", fontSize:11, fontWeight:600, marginBottom:3 }}>Monthly EMI</div>
                  <div style={{ color:LOAN_RED, fontWeight:800, fontSize:18 }}>{cur(emi)}</div>
                </div>
                <div>
                  <div style={{ color:"#64748b", fontSize:11, fontWeight:600, marginBottom:3 }}>Paid Off By</div>
                  <div style={{ color:LOAN_GRN, fontWeight:800, fontSize:16 }}>{paidOffMonth}</div>
                </div>
              </div>
            </div>
          </LCard>

          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14, alignContent:"start" }}>
            <LStatCard icon="💳" label="Monthly EMI"       value={cur(emi)}           col={LOAN_RED}  bg="rgba(239,68,68,0.08)"  border="rgba(239,68,68,0.25)"  />
            <LStatCard icon="💰" label="Total Amount Paid" value={lakh(totalPaid)}    col={LOAN_AMB}  bg="rgba(245,158,11,0.08)"  border="rgba(245,158,11,0.25)" />
            <LStatCard icon="📊" label="Total Interest"    value={lakh(totalInterest)} col={LOAN_ORG} bg="rgba(249,115,22,0.08)"  border="rgba(249,115,22,0.25)" sub={`${interestPct}% of total payment`} />
            <LStatCard icon="🏠" label="Principal Amount"  value={lakh(s.loanAmount)} col={LOAN_BLUE} bg="rgba(56,189,248,0.08)"  border="rgba(56,189,248,0.25)" />
            <LStatCard icon="📅" label="Loan Duration"     value={`${s.years} yrs · ${s.years*12} EMIs`} col={LOAN_PUR} bg="rgba(139,92,246,0.08)" border="rgba(139,92,246,0.25)" />
            <LStatCard icon="✅" label="Paid Off By"       value={paidOffMonth}       col={LOAN_GRN}  bg="rgba(16,185,129,0.08)"  border="rgba(16,185,129,0.25)" />
          </div>
        </div>

        {/* Charts row */}
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:20, marginBottom:20 }}>
          {/* Area chart — outstanding balance */}
          <LCard>
            <LTitle>Outstanding Balance Over Time</LTitle>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={yearly} margin={{ top:5, right:10, left:0, bottom:0 }}>
                <defs>
                  <linearGradient id="lBal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={LOAN_RED}  stopOpacity={0.4} />
                    <stop offset="95%" stopColor={LOAN_RED}  stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="year" tick={{ fill:"#64748b", fontSize:10 }} label={{ value:"Year", fill:"#64748b", fontSize:10, position:"insideBottom", offset:-2 }} />
                <YAxis tickFormatter={v=>lakh(v)} tick={{ fill:"#64748b", fontSize:10 }} width={80} />
                <Tooltip content={<LChartTip />} />
                <Area type="monotone" dataKey="balance" name="Outstanding Balance" stroke={LOAN_RED} strokeWidth={2.5} fill="url(#lBal)" />
              </AreaChart>
            </ResponsiveContainer>
          </LCard>

          {/* Pie chart */}
          <LCard>
            <LTitle>Principal vs Interest Split</LTitle>
            <div style={{ display:"flex", alignItems:"center", gap:20 }}>
              <ResponsiveContainer width="55%" height={200}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value">
                    <Cell fill={LOAN_BLUE} />
                    <Cell fill={LOAN_ORG} />
                  </Pie>
                  <Tooltip formatter={v => lakh(v)} />
                </PieChart>
              </ResponsiveContainer>
              <div>
                {[["Principal", lakh(s.loanAmount), LOAN_BLUE], ["Interest", lakh(totalInterest), LOAN_ORG], ["Total Paid", lakh(totalPaid), LOAN_AMB]].map(([l,v,c])=>(
                  <div key={l} style={{ marginBottom:12 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:7, marginBottom:2 }}>
                      <span style={{ width:10, height:10, borderRadius:"50%", background:c, display:"inline-block" }} />
                      <span style={{ color:"#94a3b8", fontSize:12 }}>{l}</span>
                    </div>
                    <div style={{ color:c, fontWeight:700, fontSize:15, paddingLeft:17 }}>{v}</div>
                  </div>
                ))}
              </div>
            </div>
          </LCard>
        </div>

        {/* Bar chart — yearly principal vs interest */}
        <LCard style={{ marginBottom:20 }}>
          <LTitle>Yearly Principal vs Interest Paid</LTitle>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={yearly} margin={{ top:5, right:20, left:10, bottom:0 }} barCategoryGap="25%">
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="year" tick={{ fill:"#64748b", fontSize:10 }} />
              <YAxis tickFormatter={v=>lakh(v)} tick={{ fill:"#64748b", fontSize:10 }} width={80} />
              <Tooltip content={<LChartTip />} />
              <Legend formatter={v=><span style={{ color:"#94a3b8", fontSize:12 }}>{v}</span>} />
              <Bar dataKey="principal" name="Principal" fill={LOAN_BLUE} radius={[4,4,0,0]} opacity={0.9} stackId="a" />
              <Bar dataKey="interest"  name="Interest"  fill={LOAN_ORG}  radius={[4,4,0,0]} opacity={0.9} stackId="a" />
            </BarChart>
          </ResponsiveContainer>
        </LCard>

        {/* EMI Schedule Table */}
        <LCard>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16, flexWrap:"wrap", gap:10 }}>
            <LTitle>Full Amortisation Schedule</LTitle>
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <button onClick={()=>setActivePage(p=>Math.max(1,p-1))} disabled={activePage===1}
                style={{ background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.1)", borderRadius:8, color: activePage===1?"#334155":"#94a3b8", padding:"6px 14px", cursor: activePage===1?"not-allowed":"pointer", fontWeight:700, fontSize:13 }}>‹</button>
              <span style={{ color:"#64748b", fontSize:12, fontWeight:600 }}>Year {activePage} of {totalPages}</span>
              <button onClick={()=>setActivePage(p=>Math.min(totalPages,p+1))} disabled={activePage===totalPages}
                style={{ background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.1)", borderRadius:8, color: activePage===totalPages?"#334155":"#94a3b8", padding:"6px 14px", cursor: activePage===totalPages?"not-allowed":"pointer", fontWeight:700, fontSize:13 }}>›</button>
            </div>
          </div>
          <div style={{ overflowX:"auto" }}>
            <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
              <thead>
                <tr>{["EMI #","Month","Monthly EMI","Opening Balance","Principal","Interest","Remaining Balance"].map(h=>(
                  <th key={h} style={{ padding:"10px 12px", textAlign:"right", color:"#64748b", fontWeight:700, fontSize:11, letterSpacing:0.4, textTransform:"uppercase", borderBottom:"1px solid rgba(255,255,255,0.07)", whiteSpace:"nowrap" }}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {pageRows.map((row,i)=>(
                  <tr key={row.emi} style={{ background:i%2===0?"rgba(255,255,255,0.02)":"transparent" }}>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:"#64748b", fontWeight:700 }}>{row.emi}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:"#94a3b8" }}>{row.month}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:"#f1f5f9" }}>{cur(row.monthEmi)}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:"#64748b" }}>{lakh(row.startVal)}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:LOAN_BLUE, fontWeight:600 }}>{cur(row.principal)}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:LOAN_ORG }}>{cur(row.interest)}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:LOAN_RED, fontWeight:600 }}>{lakh(row.remaining)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop:"2px solid rgba(255,255,255,0.1)" }}>
                  <td colSpan={4} style={{ padding:"10px 12px", color:"#64748b", fontSize:12 }}>
                    Page {activePage} · EMIs {(activePage-1)*PAGE+1}–{Math.min(activePage*PAGE, rows.length)} of {rows.length}
                  </td>
                  <td style={{ padding:"10px 12px", textAlign:"right", color:LOAN_BLUE, fontWeight:700 }}>{lakh(pageRows.reduce((a,r)=>a+r.principal,0))}</td>
                  <td style={{ padding:"10px 12px", textAlign:"right", color:LOAN_ORG, fontWeight:700 }}>{lakh(pageRows.reduce((a,r)=>a+r.interest,0))}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </LCard>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// RETURNS / XIRR CALCULATOR
// ══════════════════════════════════════════════════════════════════════════

  CartesianGrid, Tooltip, ResponsiveContainer, Legend, ReferenceLine

const RET_GRAD   = "linear-gradient(135deg, #ec4899 0%, #a855f7 100%)";
const RET_PINK = "#ec4899";
const RET_PUR  = "#a855f7";
const RET_GRN  = "#10b981";
const RET_RED  = "#ef4444";
const RET_BLUE = "#38bdf8";
const RET_AMB  = "#f59e0b";

const RET_MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

// ── Formatters ────────────────────────────────────────────────────────────────
const fmtMonth = (m, y) => `${RET_MONTHS[m]}-${y}`;

// ── Date arithmetic ───────────────────────────────────────────────────────────
function addPeriods(startM, startY, count, freq) {
  // freq: "Yearly"=12, "Half-yearly"=6, "Quarterly"=3, "Monthly"=1
  const step = freq === "Monthly" ? 1 : freq === "Quarterly" ? 3 : freq === "Half-yearly" ? 6 : 12;
  const dates = [];
  let m = startM, y = startY;
  for (let i = 0; i < count; i++) {
    dates.push({ month: m, year: y });
    m += step;
    while (m >= 12) { m -= 12; y++; }
  }
  return dates;
}

function dateToDecimalYear(m, y) { return y + m / 12; }

// ── XIRR via Newton-Raphson ───────────────────────────────────────────────────
function calcXIRR(cashFlows) {
  // cashFlows: [{amount, decYear}]
  if (!cashFlows.length) return 0;
  const base = cashFlows[0].decYear;
  const t    = cashFlows.map(c => c.decYear - base);

  const npv  = r => cashFlows.reduce((s, c, i) => s + c.amount / Math.pow(1 + r, t[i]), 0);
  const dnpv = r => cashFlows.reduce((s, c, i) => s - t[i] * c.amount / Math.pow(1 + r, t[i] + 1), 0);

  let r = 0.1;
  for (let iter = 0; iter < 200; iter++) {
    const f  = npv(r);
    const df = dnpv(r);
    if (Math.abs(df) < 1e-12) break;
    const nr = r - f / df;
    if (Math.abs(nr - r) < 1e-8) { r = nr; break; }
    r = Math.max(-0.999, nr);
  }
  return isFinite(r) ? r * 100 : null;
}

// ── Core builder ──────────────────────────────────────────────────────────────
function buildCashFlows(s) {
  const rows = [];

  // Investments (outflows = negative)
  const invDates = addPeriods(s.invStartM, s.invStartY, s.invCount, s.frequency);
  for (const d of invDates) {
    rows.push({ label: "Investment", month: d.month, year: d.year, amount: -s.investAmount, decYear: dateToDecimalYear(d.month, d.year) });
  }

  // Withdrawals (inflows = positive)
  if (s.withAmount > 0) {
    const wDates = addPeriods(s.withStartM, s.withStartY, s.withCount, s.frequency);
    for (const d of wDates) {
      rows.push({ label: "Withdrawal", month: d.month, year: d.year, amount: +s.withAmount, decYear: dateToDecimalYear(d.month, d.year) });
    }
  }

  // Maturity (inflow)
  if (s.maturityAmount > 0) {
    rows.push({ label: "Maturity", month: s.matStartM, year: s.matStartY, amount: +s.maturityAmount, decYear: dateToDecimalYear(s.matStartM, s.matStartY) });
  }

  // Sort by date
  rows.sort((a, b) => a.decYear - b.decYear);

  // Running total invested / received
  let totalInvested = 0, totalReceived = 0, idx = 0;
  const numbered = rows.map(r => {
    if (r.amount < 0) totalInvested += Math.abs(r.amount);
    else              totalReceived += r.amount;
    return { ...r, idx: ++idx, totalInvested, totalReceived };
  });

  const xirr = calcXIRR(numbered.map(r => ({ amount: r.amount, decYear: r.decYear })));
  const netReturn = totalReceived - totalInvested;

  return { rows: numbered, totalInvested, totalReceived, netReturn, xirr };
}

// ── Styles ────────────────────────────────────────────────────────────────────
const retInputBase = {
  width:"100%", boxSizing:"border-box",
  background:"rgba(255,255,255,0.06)", border:"1.5px solid rgba(255,255,255,0.1)",
  borderRadius:10, color:"#f1f5f9", fontSize:15, fontWeight:600,
  outline:"none", transition:"border-color 0.2s",
};

function RInput({ label, value, onChange, prefix="₹", suffix, hint }) {
  const [raw, setRaw] = useState(value === 0 ? "" : String(value));
  useMemo(() => { setRaw(value === 0 ? "" : String(value)); }, [value]);
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>
        {label}{hint && <span style={{ color:"#475569", fontWeight:400, textTransform:"none", marginLeft:6 }}>({hint})</span>}
      </label>
      <div style={{ position:"relative" }}>
        {prefix && <span style={{ position:"absolute", left:13, top:"50%", transform:"translateY(-50%)", color:"#64748b", fontSize:14, fontWeight:700, zIndex:1 }}>{prefix}</span>}
        <input type="text" inputMode="decimal" value={raw} placeholder="0"
          onChange={e => { setRaw(e.target.value); onChange(parseFloat(e.target.value)||0); }}
          onFocus={e => e.target.style.borderColor = RET_PINK}
          onBlur={e => { e.target.style.borderColor="rgba(255,255,255,0.1)"; if(!raw){setRaw("");onChange(0);}else setRaw(String(parseFloat(raw)||0)); }}
          style={{ ...retInputBase, padding:`11px ${suffix?"44px":"14px"} 11px ${prefix?"30px":"14px"}` }} />
        {suffix && <span style={{ position:"absolute", right:13, top:"50%", transform:"translateY(-50%)", color:"#64748b", fontSize:13, fontWeight:600 }}>{suffix}</span>}
      </div>
    </div>
  );
}

function RSlider({ label, value, onChange, min, max, step, suffix="" }) {
  return (
    <div style={{ marginBottom:18 }}>
      <div style={{ display:"flex", justifyContent:"space-between", marginBottom:6 }}>
        <label style={{ color:"#94a3b8", fontSize:12, fontWeight:700, letterSpacing:0.5, textTransform:"uppercase" }}>{label}</label>
        <span style={{ color:RET_PINK, fontWeight:800, fontSize:14 }}>{value}{suffix}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        style={{ width:"100%", accentColor:RET_PINK, cursor:"pointer", height:4 }} />
      <div style={{ display:"flex", justifyContent:"space-between", marginTop:3 }}>
        <span style={{ color:"#475569", fontSize:10 }}>{min}{suffix}</span>
        <span style={{ color:"#475569", fontSize:10 }}>{max}{suffix}</span>
      </div>
    </div>
  );
}

function RMonthPicker({ label, value, onChange }) {
  // value = "m-y"
  const [m, y] = value.split("-").map(Number);
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>{label}</label>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
        {[
          [RET_MONTHS.map((mn,i)=>[String(i),mn]), m, v => onChange(`${v}-${y}`)],
          [Array.from({length:31},(_,i)=>2020+i).map(v=>[String(v),String(v)]), y, v => onChange(`${m}-${v}`)],
        ].map(([opts,val,onCh],idx) => (
          <div key={idx} style={{ position:"relative" }}>
            <select value={val} onChange={e=>onCh(e.target.value)}
              style={{ ...retInputBase, padding:"10px 32px 10px 11px", appearance:"none", WebkitAppearance:"none", cursor:"pointer", fontSize:13, width:"100%" }}
              onFocus={e=>e.target.style.borderColor=RET_PINK} onBlur={e=>e.target.style.borderColor="rgba(255,255,255,0.1)"}>
              {opts.map(([v,l])=><option key={v} value={v} style={{ background:"#1e293b" }}>{l}</option>)}
            </select>
            <span style={{ position:"absolute", right:10, top:"50%", transform:"translateY(-50%)", pointerEvents:"none", color:"#64748b", fontSize:11 }}>▾</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RSelect({ label, value, onChange, options }) {
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"#94a3b8", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>{label}</label>
      <div style={{ position:"relative" }}>
        <select value={value} onChange={e=>onChange(e.target.value)}
          style={{ ...retInputBase, padding:"11px 36px 11px 13px", appearance:"none", WebkitAppearance:"none", cursor:"pointer" }}
          onFocus={e=>e.target.style.borderColor=RET_PINK} onBlur={e=>e.target.style.borderColor="rgba(255,255,255,0.1)"}>
          {options.map(([v,l])=><option key={v} value={v} style={{ background:"#1e293b" }}>{l}</option>)}
        </select>
        <span style={{ position:"absolute", right:12, top:"50%", transform:"translateY(-50%)", pointerEvents:"none", color:"#64748b" }}>▾</span>
      </div>
    </div>
  );
}

const RCard  = ({ children, style }) => <div style={{ background:"rgba(255,255,255,0.05)", border:"1px solid rgba(255,255,255,0.08)", borderRadius:16, padding:20, ...style }}>{children}</div>;
const RTitle = ({ children }) => (
  <h3 style={{ margin:"0 0 14px", color:"#f1f5f9", fontSize:15, fontWeight:700, display:"flex", alignItems:"center", gap:8 }}>
    <span style={{ width:3, height:16, background:RET_PINK, borderRadius:2, display:"inline-block" }} />{children}
  </h3>
);
function RStatCard({ icon, label, value, sub, col, bg, border }) {
  return (
    <div style={{ background:bg, border:`1px solid ${border}`, borderRadius:14, padding:"15px 16px" }}>
      <div style={{ fontSize:20, marginBottom:5 }}>{icon}</div>
      <div style={{ color:col, fontWeight:800, fontSize:19, marginBottom:2 }}>{value}</div>
      <div style={{ color:"#64748b", fontSize:12, fontWeight:600 }}>{label}</div>
      {sub && <div style={{ color:"#475569", fontSize:11, marginTop:3 }}>{sub}</div>}
    </div>
  );
}
function RChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background:"#1e293b", border:"1px solid rgba(255,255,255,0.1)", borderRadius:12, padding:"10px 14px", minWidth:190 }}>
      <div style={{ color:"#94a3b8", fontSize:11, fontWeight:700, marginBottom:7 }}>{label}</div>
      {payload.map((p,i)=>(
        <div key={i} style={{ display:"flex", justifyContent:"space-between", gap:14, marginBottom:3 }}>
          <span style={{ color:p.color, fontSize:11 }}>{p.name}</span>
          <span style={{ color:"#f1f5f9", fontWeight:700, fontSize:11 }}>{lakh(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
function ReturnsCalculator({ onBack }) {
  const [s, setS] = useState({
    investAmount: 10000,
    invStartM:    0,  // Jan
    invStartY:    2024,
    invCount:     11,
    frequency:    "Yearly",
    withAmount:   0,
    withStartM:   0,
    withStartY:   2035,
    withCount:    10,
    maturityAmount: 200000,
    matStartM:    0,
    matStartY:    2045,
  });

  const set    = k => v => setS(p => ({ ...p, [k]: v }));
  const setMY  = k => v => { const [m,y] = v.split("-").map(Number); setS(p => ({ ...p, [`${k}M`]:m, [`${k}Y`]:y })); };

  const { rows, totalInvested, totalReceived, netReturn, xirr } = useMemo(() => buildCashFlows(s), [s]);

  const lastInvDate  = (() => { const d = addPeriods(s.invStartM, s.invStartY, s.invCount, s.frequency); return d[d.length-1]; })();
  const lastWithDate = s.withAmount > 0 && s.withCount > 0
    ? (() => { const d = addPeriods(s.withStartM, s.withStartY, s.withCount, s.frequency); return d[d.length-1]; })()
    : null;

  // Chart data — cumulative invested & received over time
  const chartData = rows.map(r => ({
    label: fmtMonth(r.month, r.year),
    "Total Invested":  r.amount < 0 ? Math.round(r.totalInvested) : undefined,
    "Total Received":  r.amount >= 0 ? Math.round(r.totalReceived) : undefined,
    "Net Position":    Math.round(r.totalReceived - r.totalInvested),
  }));

  // Bar chart: just the raw cash flows
  const barData = rows.map(r => ({
    label: fmtMonth(r.month, r.year),
    inflow:  r.amount > 0 ? Math.round(r.amount)  : 0,
    outflow: r.amount < 0 ? Math.round(-r.amount) : 0,
  }));

  const xirrColor = xirr === null ? "#94a3b8" : xirr >= 0 ? RET_GRN : RET_RED;
  const netColor  = netReturn >= 0 ? RET_GRN : RET_RED;

  return (
    <div style={{ minHeight:"100vh", background:"linear-gradient(160deg, #0f0c29, #1a1a40, #24243e)", fontFamily:"'Segoe UI', system-ui, sans-serif", color:"#f1f5f9" }}>

      {/* Header */}
      <div style={{ background:"rgba(0,0,0,0.3)", borderBottom:"1px solid rgba(255,255,255,0.07)", padding:"13px 24px", display:"flex", alignItems:"center", gap:13, flexWrap:"wrap" }}>
        <button onClick={()=>onBack?.()} style={{ background:"rgba(255,255,255,0.07)", border:"1px solid rgba(255,255,255,0.1)", borderRadius:8, color:"#94a3b8", padding:"7px 14px", cursor:"pointer", fontSize:13, fontWeight:700 }}>← Home</button>
        <div style={{ width:36, height:36, borderRadius:10, background:RET_GRAD, display:"flex", alignItems:"center", justifyContent:"center", fontSize:18 }}>💹</div>
        <div>
          <div style={{ fontSize:16, fontWeight:800 }}>Returns Calculator</div>
          <div style={{ fontSize:11, fontWeight:700, background:RET_GRAD, WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent" }}>XIRR · Absolute & Annualised Returns</div>
        </div>
        <div style={{ marginLeft:"auto", display:"flex", gap:10, flexWrap:"wrap" }}>
          {[
            ["XIRR", xirr !== null ? `${xirr.toFixed(2)}%` : "—", xirrColor],
            ["Total Invested", lakh(totalInvested), RET_PINK],
            ["Net Return", lakh(netReturn), netColor],
          ].map(([lbl,val,col])=>(
            <div key={lbl} style={{ background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.08)", borderRadius:10, padding:"5px 12px", textAlign:"center" }}>
              <div style={{ fontSize:9, color:"#64748b", textTransform:"uppercase", letterSpacing:0.5, fontWeight:700 }}>{lbl}</div>
              <div style={{ fontSize:13, fontWeight:800, color:col }}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ maxWidth:1060, margin:"0 auto", padding:"22px 24px 48px" }}>

        {/* Inputs + Stats grid */}
        <div style={{ display:"grid", gridTemplateColumns:"360px 1fr", gap:20, marginBottom:20 }}>

          {/* Left — inputs */}
          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
            {/* Investment */}
            <RCard>
              <RTitle>💸 Investment (Outflow)</RTitle>
              <RInput label="Periodic Investment Amount" value={s.investAmount} onChange={set("investAmount")} />
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                <RMonthPicker label="Start Date" value={`${s.invStartM}-${s.invStartY}`} onChange={setMY("invStart")} />
                <RSlider label="No. of Payments" value={s.invCount} onChange={set("invCount")} min={1} max={50} step={1} suffix="" />
              </div>
              <RSelect label="Frequency" value={s.frequency} onChange={set("frequency")}
                options={[["Yearly","Yearly"],["Half-yearly","Half-yearly"],["Quarterly","Quarterly"],["Monthly","Monthly"]]} />
              <div style={{ background:"rgba(236,72,153,0.07)", border:"1px solid rgba(236,72,153,0.18)", borderRadius:9, padding:"10px 13px", fontSize:12 }}>
                <span style={{ color:"#94a3b8" }}>Last payment: </span>
                <span style={{ color:RET_PINK, fontWeight:700 }}>{fmtMonth(lastInvDate.month, lastInvDate.year)}</span>
                <span style={{ color:"#475569", marginLeft:12 }}>Total: </span>
                <span style={{ color:"#f1f5f9", fontWeight:700 }}>{lakh(s.investAmount * s.invCount)}</span>
              </div>
            </RCard>

            {/* Withdrawal */}
            <RCard>
              <RTitle>💰 Withdrawal (Inflow)</RTitle>
              <RInput label="Periodic Withdrawal Amount" value={s.withAmount} onChange={set("withAmount")} hint="0 = no withdrawals" />
              {s.withAmount > 0 && (
                <>
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                    <RMonthPicker label="Start Date" value={`${s.withStartM}-${s.withStartY}`} onChange={setMY("withStart")} />
                    <RSlider label="No. of Withdrawals" value={s.withCount} onChange={set("withCount")} min={1} max={50} step={1} suffix="" />
                  </div>
                  {lastWithDate && (
                    <div style={{ background:"rgba(16,185,129,0.07)", border:"1px solid rgba(16,185,129,0.18)", borderRadius:9, padding:"10px 13px", fontSize:12 }}>
                      <span style={{ color:"#94a3b8" }}>Last withdrawal: </span>
                      <span style={{ color:RET_GRN, fontWeight:700 }}>{fmtMonth(lastWithDate.month, lastWithDate.year)}</span>
                      <span style={{ color:"#475569", marginLeft:12 }}>Total: </span>
                      <span style={{ color:"#f1f5f9", fontWeight:700 }}>{lakh(s.withAmount * s.withCount)}</span>
                    </div>
                  )}
                </>
              )}
            </RCard>

            {/* Maturity */}
            <RCard>
              <RTitle>🏁 Maturity / Final Value</RTitle>
              <RInput label="Maturity / Final Amount" value={s.maturityAmount} onChange={set("maturityAmount")} />
              <RMonthPicker label="Maturity Date" value={`${s.matStartM}-${s.matStartY}`} onChange={setMY("matStart")} />
            </RCard>
          </div>

          {/* Right — summary stat cards */}
          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
            {/* XIRR hero */}
            <div style={{ background:"rgba(236,72,153,0.08)", border:"1px solid rgba(236,72,153,0.25)", borderRadius:16, padding:"22px 24px", textAlign:"center" }}>
              <div style={{ color:"#94a3b8", fontSize:12, fontWeight:700, textTransform:"uppercase", letterSpacing:1, marginBottom:6 }}>XIRR — Extended Internal Rate of Return</div>
              <div style={{ fontSize:52, fontWeight:900, background:RET_GRAD, WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent", lineHeight:1.1 }}>
                {xirr !== null ? `${xirr.toFixed(2)}%` : "N/A"}
              </div>
              <div style={{ color:"#64748b", fontSize:12, marginTop:8 }}>Annualised return accounting for exact timing of all cash flows</div>
            </div>

            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
              <RStatCard icon="📥" label="Total Invested"     value={lakh(totalInvested)}  col={RET_PINK} bg="rgba(236,72,153,0.08)" border="rgba(236,72,153,0.25)" sub={`${s.invCount} payments`} />
              <RStatCard icon="📤" label="Total Received"     value={lakh(totalReceived)}  col={RET_GRN}  bg="rgba(16,185,129,0.08)" border="rgba(16,185,129,0.25)" />
              <RStatCard icon="📊" label="Net Return"         value={lakh(netReturn)}      col={netColor} bg={netReturn>=0?"rgba(16,185,129,0.08)":"rgba(239,68,68,0.08)"} border={netReturn>=0?"rgba(16,185,129,0.25)":"rgba(239,68,68,0.25)"} />
              <RStatCard icon="📅" label="Total Cash Flows"   value={rows.length}          col={RET_BLUE} bg="rgba(56,189,248,0.08)"  border="rgba(56,189,248,0.25)" sub={`${s.invCount} in · ${rows.length - s.invCount} out`} />
            </div>

            {/* Timeline summary */}
            <RCard>
              <RTitle>Timeline Summary</RTitle>
              {[
                ["Investment starts",  fmtMonth(s.invStartM,  s.invStartY),  RET_PINK],
                ["Last payment",       fmtMonth(lastInvDate.month, lastInvDate.year), RET_PUR],
                ...(lastWithDate ? [["First withdrawal", fmtMonth(s.withStartM, s.withStartY), RET_GRN], ["Last withdrawal", fmtMonth(lastWithDate.month, lastWithDate.year), RET_GRN]] : []),
                ["Maturity date",      fmtMonth(s.matStartM,  s.matStartY),  RET_AMB],
              ].map(([lbl,val,col])=>(
                <div key={lbl} style={{ display:"flex", justifyContent:"space-between", padding:"8px 0", borderBottom:"1px solid rgba(255,255,255,0.05)" }}>
                  <span style={{ color:"#94a3b8", fontSize:13 }}>{lbl}</span>
                  <span style={{ color:col, fontWeight:700, fontSize:13 }}>{val}</span>
                </div>
              ))}
            </RCard>
          </div>
        </div>

        {/* Cash flow bar chart */}
        <RCard style={{ marginBottom:18 }}>
          <RTitle>Cash Flow Timeline</RTitle>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={barData} margin={{ top:5, right:10, left:0, bottom:0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="label" tick={{ fill:"#64748b", fontSize:9 }} interval="preserveStartEnd" />
              <YAxis tickFormatter={v=>lakh(v)} tick={{ fill:"#64748b", fontSize:9 }} width={75} />
              <Tooltip content={<RChartTip />} />
              <Legend formatter={v=><span style={{ color:"#94a3b8", fontSize:11 }}>{v}</span>} />
              <Bar dataKey="outflow" name="Investment (out)" fill={RET_PINK} radius={[3,3,0,0]} opacity={0.9} />
              <Bar dataKey="inflow"  name="Receipt (in)"    fill={RET_GRN}  radius={[3,3,0,0]} opacity={0.9} />
            </BarChart>
          </ResponsiveContainer>
        </RCard>

        {/* Net position area chart */}
        <RCard style={{ marginBottom:18 }}>
          <RTitle>Cumulative Net Position</RTitle>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={chartData} margin={{ top:5, right:10, left:0, bottom:0 }}>
              <defs>
                <linearGradient id="rNet" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={RET_PINK} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={RET_PINK} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="label" tick={{ fill:"#64748b", fontSize:9 }} interval="preserveStartEnd" />
              <YAxis tickFormatter={v=>lakh(v)} tick={{ fill:"#64748b", fontSize:9 }} width={75} />
              <Tooltip content={<RChartTip />} />
              <ReferenceLine y={0} stroke="rgba(255,255,255,0.18)" strokeDasharray="4 3" />
              <Area type="monotone" dataKey="Net Position" stroke={RET_PINK} strokeWidth={2.5} fill="url(#rNet)" />
            </AreaChart>
          </ResponsiveContainer>
        </RCard>

        {/* Full cash flow table */}
        <RCard>
          <RTitle>Full Cash Flow Schedule</RTitle>
          <div style={{ overflowX:"auto" }}>
            <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
              <thead>
                <tr>{["#","Date","Type","Amount","Total Invested","Total Received","Net Position"].map(h=>(
                  <th key={h} style={{ padding:"10px 13px", textAlign:"right", color:"#64748b", fontWeight:700, fontSize:11, letterSpacing:0.4, textTransform:"uppercase", borderBottom:"1px solid rgba(255,255,255,0.07)", whiteSpace:"nowrap" }}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {rows.map((row, i) => {
                  const isInv  = row.label === "Investment";
                  const isMat  = row.label === "Maturity";
                  const amtCol = isInv ? RET_PINK : RET_GRN;
                  const net    = row.totalReceived - row.totalInvested;
                  return (
                    <tr key={i} style={{ background: isMat ? "rgba(245,158,11,0.05)" : i%2===0?"rgba(255,255,255,0.02)":"transparent" }}>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:"#64748b", fontWeight:700 }}>{row.idx}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:"#94a3b8" }}>{fmtMonth(row.month, row.year)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right" }}>
                        <span style={{ background: isInv?"rgba(236,72,153,0.12)":isMat?"rgba(245,158,11,0.12)":"rgba(16,185,129,0.12)", color:isInv?RET_PINK:isMat?RET_AMB:RET_GRN, fontSize:11, fontWeight:700, padding:"2px 8px", borderRadius:999 }}>{row.label}</span>
                      </td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:amtCol, fontWeight:700 }}>{cur(row.amount)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:"#94a3b8" }}>{lakh(row.totalInvested)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:RET_GRN }}>{lakh(row.totalReceived)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color: net>=0?RET_GRN:RET_RED, fontWeight: isMat?700:400 }}>{lakh(net)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{ borderTop:"2px solid rgba(255,255,255,0.1)" }}>
                  <td colSpan={3} style={{ padding:"10px 13px", color:"#64748b", fontSize:12 }}>
                    XIRR: <span style={{ color:xirrColor, fontWeight:800 }}>{xirr !== null ? `${xirr.toFixed(2)}%` : "N/A"}</span>
                  </td>
                  <td />
                  <td style={{ padding:"10px 13px", textAlign:"right", color:RET_PINK, fontWeight:700 }}>{lakh(totalInvested)}</td>
                  <td style={{ padding:"10px 13px", textAlign:"right", color:RET_GRN,  fontWeight:700 }}>{lakh(totalReceived)}</td>
                  <td style={{ padding:"10px 13px", textAlign:"right", color:netColor, fontWeight:800, fontSize:14 }}>{lakh(netReturn)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </RCard>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// LANDING PAGE
// ══════════════════════════════════════════════════════════════════════════════
const CALCULATORS = [
  { id:"new-tax",  title:"Salary Calculator",     subtitle:"New Tax Regime",  description:"Evaluate your net salary under the simplified new tax slabs introduced in the Union Budget.",         gradient:"linear-gradient(135deg, #0ea5e9 0%, #06b6d4 100%)", shadow:"rgba(14,165,233,0.35)",  tag:"Tax Planning", tagColor:"#e0f2fe", tagText:"#0369a1", icon:"layers"      },
  { id:"old-tax",  title:"Salary Calculator",     subtitle:"Old Tax Regime",  description:"Compute your take-home salary with deductions under the classic 80C, HRA, and other exemptions.",   gradient:"linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)", shadow:"rgba(99,102,241,0.35)", tag:"Tax Planning", tagColor:"#ede9fe", tagText:"#6d28d9", icon:"monitor"     },
  { id:"sip",      title:"Investment Calculator", subtitle:"SIP",             description:"Project the future value of your Systematic Investment Plan with compounding growth over time.",      gradient:"linear-gradient(135deg, #10b981 0%, #059669 100%)", shadow:"rgba(16,185,129,0.35)", tag:"Investments",  tagColor:"#d1fae5", tagText:"#065f46", icon:"trending-up" },
  { id:"swp",      title:"Investment Calculator", subtitle:"SWP",             description:"Plan your Systematic Withdrawal Plan — know how long your corpus lasts with regular payouts.",       gradient:"linear-gradient(135deg, #f59e0b 0%, #f97316 100%)", shadow:"rgba(245,158,11,0.35)", tag:"Investments",  tagColor:"#fef3c7", tagText:"#92400e", icon:"clock"       },
  { id:"loan",     title:"Loan & EMI Calculator", subtitle:"",                description:"Break down your monthly EMI, total interest paid, and full repayment schedule for any loan.",         gradient:"linear-gradient(135deg, #ef4444 0%, #f43f5e 100%)", shadow:"rgba(239,68,68,0.35)",  tag:"Loans",        tagColor:"#fee2e2", tagText:"#991b1b", icon:"credit-card" },
  { id:"returns",  title:"Returns Calculator",    subtitle:"",                description:"Calculate your XIRR across any mix of periodic investments, withdrawals, and a final maturity value.",gradient:"linear-gradient(135deg, #ec4899 0%, #a855f7 100%)", shadow:"rgba(236,72,153,0.35)", tag:"Returns",      tagColor:"#fce7f3", tagText:"#9d174d", icon:"dollar-sign" },
];

const LP_ICONS = {
  "layers":      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>,
  "monitor":     <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>,
  "trending-up": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>,
  "clock":       <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>,
  "credit-card": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M7 15h2m4 0h4"/></svg>,
  "dollar-sign": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="32" height="32"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>,
};

function LandingPage({ onNavigate }) {
  const [hovered, setHovered] = useState(null);
  return (
    <div style={{ minHeight:"100vh", background:"linear-gradient(160deg, #0f0c29, #1a1a40, #24243e)", fontFamily:"'Segoe UI', system-ui, sans-serif", padding:"0 0 60px" }}>
      <div style={{ textAlign:"center", padding:"60px 24px 40px" }}>
        <div style={{ display:"inline-flex", alignItems:"center", gap:10, background:"rgba(255,255,255,0.07)", border:"1px solid rgba(255,255,255,0.12)", borderRadius:999, padding:"6px 18px", marginBottom:24 }}>
          <span style={{ fontSize:18 }}>💰</span>
          <span style={{ color:"#a5b4fc", fontSize:13, fontWeight:600, letterSpacing:1.2, textTransform:"uppercase" }}>Personal Finance Suite</span>
        </div>
        <h1 style={{ margin:"0 0 16px", fontSize:"clamp(2rem,5vw,3.2rem)", fontWeight:800, color:"#fff", lineHeight:1.15, letterSpacing:-1 }}>
          Your Financial Toolkit,<br />
          <span style={{ background:"linear-gradient(90deg, #818cf8, #c084fc, #f472b6)", WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent" }}>All in One Place</span>
        </h1>
        <p style={{ color:"#94a3b8", fontSize:"clamp(0.95rem,2vw,1.1rem)", maxWidth:520, margin:"0 auto", lineHeight:1.7 }}>
          Six powerful calculators to help you plan taxes, investments, loans, and returns — with live results and beautiful charts.
        </p>
      </div>
      <div style={{ display:"flex", justifyContent:"center", gap:"clamp(24px,5vw,64px)", flexWrap:"wrap", padding:"0 24px 48px" }}>
        {[["6","Calculators"],["100%","Free to Use"],["Live","Results"]].map(([val,label])=>(
          <div key={label} style={{ textAlign:"center" }}>
            <div style={{ fontSize:"clamp(1.5rem,4vw,2rem)", fontWeight:800, color:"#fff" }}>{val}</div>
            <div style={{ fontSize:13, color:"#64748b", fontWeight:500, marginTop:2 }}>{label}</div>
          </div>
        ))}
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap:24, maxWidth:1100, margin:"0 auto", padding:"0 24px" }}>
        {CALCULATORS.map(calc => {
          const isHov = hovered === calc.id;
          return (
            <div key={calc.id}
              onClick={() => onNavigate(calc.id)}
              onMouseEnter={() => setHovered(calc.id)}
              onMouseLeave={() => setHovered(null)}
              style={{ background:isHov?"rgba(255,255,255,0.09)":"rgba(255,255,255,0.045)", border:`1.5px solid ${isHov?"rgba(255,255,255,0.18)":"rgba(255,255,255,0.08)"}`, borderRadius:20, padding:"28px 28px 24px", transition:"all 0.25s cubic-bezier(.4,0,.2,1)", transform:isHov?"translateY(-6px)":"translateY(0)", boxShadow:isHov?`0 20px 48px ${calc.shadow}`:"0 2px 12px rgba(0,0,0,0.2)", cursor:"pointer", position:"relative", overflow:"hidden" }}>
              <div style={{ position:"absolute", top:-40, right:-40, width:140, height:140, background:calc.gradient, borderRadius:"50%", opacity:isHov?0.18:0.08, filter:"blur(32px)", transition:"opacity 0.3s", pointerEvents:"none" }} />
              <div style={{ width:62, height:62, borderRadius:16, background:calc.gradient, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", marginBottom:20, boxShadow:`0 8px 24px ${calc.shadow}`, transition:"transform 0.25s", transform:isHov?"scale(1.08)":"scale(1)" }}>
                {LP_ICONS[calc.icon]}
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:10 }}>
                <div style={{ background:calc.tagColor, color:calc.tagText, fontSize:11, fontWeight:700, letterSpacing:0.8, padding:"3px 10px", borderRadius:999, textTransform:"uppercase" }}>{calc.tag}</div>
                <div style={{ background:"rgba(16,185,129,0.15)", color:"#10b981", fontSize:10, fontWeight:700, padding:"3px 8px", borderRadius:999, letterSpacing:0.5 }}>✓ LIVE</div>
              </div>
              <h2 style={{ margin:"0 0 2px", color:"#f1f5f9", fontSize:"1.15rem", fontWeight:700 }}>{calc.title}</h2>
              {calc.subtitle && <div style={{ background:calc.gradient, WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent", fontWeight:700, fontSize:"0.95rem", marginBottom:6 }}>{calc.subtitle}</div>}
              <p style={{ color:"#94a3b8", fontSize:"0.88rem", lineHeight:1.65, margin:"8px 0 20px" }}>{calc.description}</p>
              <div style={{ display:"inline-flex", alignItems:"center", gap:8, background:calc.gradient, borderRadius:10, padding:"9px 18px" }}>
                <span style={{ color:"#fff", fontSize:12, fontWeight:700 }}>Open Calculator →</span>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ textAlign:"center", marginTop:56, color:"#334155", fontSize:13 }}>
        Built with ❤️ · Personal Finance Planner · {new Date().getFullYear()}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// ROOT ROUTER
// ══════════════════════════════════════════════════════════════════════════════
export default function App() {
  const [page, setPage] = useState("home");
  const goHome = () => setPage("home");
  if (page === "new-tax") return <NewTaxCalculator  onBack={goHome} />;
  if (page === "old-tax") return <OldTaxCalculator  onBack={goHome} />;
  if (page === "sip")     return <SIPCalculator     onBack={goHome} />;
  if (page === "swp")     return <SWPCalculator     onBack={goHome} />;
  if (page === "loan")    return <LoanCalculator    onBack={goHome} />;
  if (page === "returns") return <ReturnsCalculator onBack={goHome} />;
  return <LandingPage onNavigate={id => setPage(id)} />;
}
