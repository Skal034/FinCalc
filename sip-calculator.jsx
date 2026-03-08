// ─────────────────────────────────────────────────────────────────────────────
// SIP INVESTMENT CALCULATOR  •  Step-up SIP + Lumpsum
// Standalone source file — also integrated into finance-planner.jsx
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useMemo } from "react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, BarChart, Bar
} from "recharts";

// ── Palette ───────────────────────────────────────────────────────────────────
const GRAD   = "linear-gradient(135deg, #10b981 0%, #059669 100%)";
const G1     = "#10b981";
const G2     = "#34d399";
const G3     = "#6ee7b7";
const PURPLE = "#8b5cf6";
const BLUE   = "#38bdf8";

// ── Formatters ────────────────────────────────────────────────────────────────
const inr  = n => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(n));
const cur  = n => `₹${inr(n)}`;
const lakh = n => {
  if (Math.abs(n) >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)} Cr`;
  if (Math.abs(n) >= 100_000)    return `₹${(n / 100_000).toFixed(2)} L`;
  return cur(n);
};
const pct = n => `${Number(n).toFixed(2)}%`;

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

  return { rows, totalInvested: last.totalInvested, finalValue: last.endValue, finalInflAdj: last.inflAdj, totalGain, absoluteReturn };
}

// ── Shared style base ─────────────────────────────────────────────────────────
const inputBase = {
  width: "100%", boxSizing: "border-box",
  background: "var(--input-bg)", border: "1.5px solid var(--input-border)",
  borderRadius: 10, color: "var(--text-primary)", fontSize: 15, fontWeight: 600,
  outline: "none", transition: "border-color 0.2s",
};

function SInput({ label, value, onChange, prefix = "₹", suffix, hint }) {
  const [raw, setRaw] = useState(value === 0 ? "" : String(value));
  useMemo(() => { setRaw(value === 0 ? "" : String(value)); }, [value]);
  return (
    <div style={{ marginBottom: 18 }}>
      <label style={{ display: "block", color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 6, letterSpacing: 0.5, textTransform: "uppercase" }}>
        {label}{hint && <span style={{ color: "var(--text-faint)", fontWeight: 400, textTransform: "none", marginLeft: 6 }}>({hint})</span>}
      </label>
      <div style={{ position: "relative" }}>
        {prefix && <span style={{ position: "absolute", left: 13, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: 14, fontWeight: 700, zIndex: 1 }}>{prefix}</span>}
        <input
          type="text" inputMode="decimal" value={raw} placeholder="0"
          onChange={e => { setRaw(e.target.value); onChange(parseFloat(e.target.value) || 0); }}
          onFocus={e => e.target.style.borderColor = G1}
          onBlur={e => { e.target.style.borderColor = "var(--input-border)"; if (!raw) { setRaw(""); onChange(0); } else setRaw(String(parseFloat(raw) || 0)); }}
          style={{ ...inputBase, padding: `12px ${suffix ? "44px" : "14px"} 12px ${prefix ? "30px" : "14px"}` }}
        />
        {suffix && <span style={{ position: "absolute", right: 13, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: 13, fontWeight: 600 }}>{suffix}</span>}
      </div>
    </div>
  );
}

// Slider input
function SSlider({ label, value, onChange, min, max, step, suffix = "%" }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div className="flex-row-lock" style={{ display: "flex", justifyContent: "space-between", marginBottom: 7 }}>
        <label style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase" }}>{label}</label>
        <span style={{ color: G1, fontWeight: 800, fontSize: 14 }}>{value}{suffix}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        style={{ width: "100%", accentColor: G1, cursor: "pointer", height: 4 }}
      />
      <div className="flex-row-lock" style={{ display: "flex", justifyContent: "space-between", marginTop: 3 }}>
        <span style={{ color: "var(--text-faint)", fontSize: 10 }}>{min}{suffix}</span>
        <span style={{ color: "var(--text-faint)", fontSize: 10 }}>{max}{suffix}</span>
      </div>
    </div>
  );
}

const SCard = ({ children, style }) => (
  <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: 16, padding: 22, ...style }}>{children}</div>
);
const STitle = ({ children }) => (
  <h3 style={{ margin: "0 0 16px", color: "var(--text-primary)", fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
    <span style={{ width: 3, height: 16, background: G1, borderRadius: 2, display: "inline-block" }} />{children}
  </h3>
);

// SVG Icons
const ICONS = {
  "trending-up": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="28" height="28"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>,
};

// Custom chart tooltip
function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "var(--tooltip-bg)", border: "1px solid var(--input-border)", borderRadius: 12, padding: "12px 16px", minWidth: 200 }}>
      <div style={{ color: "var(--text-secondary)", fontSize: 12, fontWeight: 700, marginBottom: 8 }}>Year {label}</div>
      {payload.map((p, i) => (
        <div key={i} className="flex-row-lock" style={{ display: "flex", justifyContent: "space-between", gap: 16, marginBottom: 4 }}>
          <span style={{ color: p.color, fontSize: 12 }}>{p.name}</span>
          <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 12 }}>{lakh(p.value)}</span>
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
      <div style={{ color: "var(--text-muted)", fontSize: 12, fontWeight: 600 }}>{label}</div>
      {sub && <div style={{ color: "var(--text-faint)", fontSize: 11, marginTop: 3 }}>{sub}</div>}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════
// FLOATING CALCULATOR WIDGET
// ══════════════════════════════════════════════════════════════════════════════
function FloatingCalculator() {
  const [open,    setOpen]    = useState(false);
  const [display, setDisplay] = useState("0");
  const [pending, setPending] = useState(null);
  const [fresh,   setFresh]   = useState(true);
  const [copied,  setCopied]  = useState(false);

  const BUTTONS = [
    ["C", "±", "%", "÷"],
    ["7", "8", "9", "×"],
    ["4", "5", "6", "−"],
    ["1", "2", "3", "+"],
    ["0",      ".", "="],
  ];

  const isOp  = b => ["÷","×","−","+"].includes(b);
  const toNum = s => parseFloat(String(s).replace(/,/g, "")) || 0;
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

  const isActiveOp = btn => pending && pending.op === btn;
  const btnStyle = (btn) => {
    const base = {
      border: "none", borderRadius: 10, fontSize: 17, fontWeight: 600,
      cursor: "pointer", transition: "all 0.12s", userSelect: "none",
      display: "flex", alignItems: "center", justifyContent: "center",
    };
    if (btn === "=")
      return { ...base, background: GRAD, color: "#fff",
                boxShadow: "0 4px 14px rgba(16,185,129,0.4)" };
    if (isOp(btn) || btn === "%" || btn === "±")
      return { ...base,
                background: isActiveOp(btn) ? "rgba(16,185,129,0.3)" : "rgba(16,185,129,0.15)",
                color: "#10b981",
                border: "1px solid rgba(16,185,129,0.25)" };
    if (btn === "C")
      return { ...base, background: "rgba(52,211,153,0.12)", color: "#34d399",
                border: "1px solid rgba(52,211,153,0.2)" };
    return { ...base, background: "var(--card-bg)", color: "var(--text-primary)",
              border: "1px solid var(--card-border)" };
  };

  const CALC_ICON = (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
         stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="5" width="20" height="16" rx="2"/>
      <path d="M8 9h8M8 13h8M8 17h4"/><line x1="16" y1="9" x2="16" y2="17"/>
    </svg>
  );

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
            background: GRAD,
            borderRadius: "12px 0 0 12px",
            padding: "14px 10px", display: "flex", flexDirection: "column",
            alignItems: "center", gap: 6,
            boxShadow: "-4px 0 20px rgba(16,185,129,0.45)",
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
          position: "fixed", right: 16, top: "50%", transform: "translateY(-50%)",
          zIndex: 500, width: 272,
          background: "var(--tooltip-bg)",
          border: "1px solid var(--card-border)",
          borderRadius: 18,
          boxShadow: "0 24px 60px rgba(0,0,0,0.45)",
          overflow: "hidden",
          fontFamily: "'Inter', system-ui, sans-serif",
        }}>

          {/* title bar */}
          <div className="flex-row-lock" style={{ display:"flex", alignItems:"center", justifyContent:"space-between",
                          padding:"12px 14px 8px", borderBottom:"1px solid var(--row-border)" }}>
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <div style={{ width:28, height:28, borderRadius:8, background:GRAD,
                              display:"flex", alignItems:"center", justifyContent:"center" }}>
                {CALC_ICON}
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
          <div style={{ padding:"16px 14px 10px", position:"relative" }}>
            <div style={{ background:"var(--card-bg)", border:"1px solid var(--card-border)",
                            borderRadius:12, padding:"12px 14px 10px" }}>
              <div style={{ fontSize:11, color:"var(--text-muted)", minHeight:16, marginBottom:4,
                              textAlign:"right", letterSpacing:0.3 }}>
                {pending ? `${pending.value.toLocaleString("en-IN")} ${pending.op}` : " "}
              </div>
              <div style={{ fontSize: display.length > 12 ? 20 : display.length > 8 ? 24 : 30,
                              fontWeight:700, color:"var(--text-primary)", textAlign:"right",
                              letterSpacing:-0.5, lineHeight:1.1, wordBreak:"break-all" }}>
                {display}
              </div>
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
          <div style={{ padding:"0 14px 14px", display:"flex", flexDirection:"column", gap:8 }}>
            {BUTTONS.map((row, ri) => (
              <div className="flex-row-lock" key={ri} style={{ display:"grid",
                gridTemplateColumns: ri === 4 ? "2fr 1fr 1fr" : "1fr 1fr 1fr 1fr",
                gap:8 }}>
                {row.map(btn => (
                  <button key={btn} onClick={() => handleBtn(btn)}
                    style={{ ...btnStyle(btn), height:52 }}>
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

function SIPCalculator({ state, setState, onBack, font = "'Inter', sans-serif" }) {
  const s = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));

  const { rows, totalInvested, finalValue, finalInflAdj, totalGain, absoluteReturn } = useMemo(() => calcSIP(s), [s]);

  // Chart data
  const chartData = rows.map(r => ({
    year:    r.year,
    "Corpus Value":    Math.round(r.endValue),
    "Amount Invested": Math.round(r.totalInvested),
    "Inflation Adjusted": Math.round(r.inflAdj),
  }));

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--app-bg)", fontFamily: font, color: "var(--text-primary)" }}>

      {/* ── Header ── */}
      <div style={{ background: "var(--header-bg)", borderBottom: "1px solid var(--chip-bg)", padding: "13px 24px", display: "flex", alignItems: "center", gap: 13, flexWrap: "wrap", position: "sticky", top: 0, zIndex: 50 }}>
        <button onClick={()=>onBack?.()} style={{ background: "var(--chip-bg)", border: "1px solid var(--input-border)", borderRadius: 8, color: "var(--text-secondary)", padding: "7px 14px", cursor: "pointer", fontSize: 13, fontWeight: 700 }}>← Home</button>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: GRAD, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff" }}>{ICONS["trending-up"]}</div>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800 }}>Investment Calculator</div>
          <div style={{ fontSize: 11, fontWeight: 700, background: GRAD, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Step-up SIP + Lumpsum</div>
        </div>
        <div className="flex-row-lock" style={{ marginLeft: "auto", display: "flex", gap: 10, flexWrap: "wrap" }}>
          {[
            ["Final Corpus",   lakh(finalValue),    G1],
            ["Total Invested", lakh(totalInvested),  BLUE],
            ["Total Gain",     lakh(totalGain),      "#f59e0b"],
            ["Inflation-Adj. Value", lakh(finalInflAdj), PURPLE],
          ].map(([lbl, val, col]) => (
            <div key={lbl} style={{ background: "var(--input-bg)", border: "1px solid var(--card-border)", borderRadius: 10, padding: "5px 12px", textAlign: "center" }}>
              <div style={{ fontSize: 9, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5, fontWeight: 700 }}>{lbl}</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: col }}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: 1060, margin: "0 auto", padding: "22px 24px 48px", flex: 1, display: "flex", flexDirection: "column" }}>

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
              <div style={{ color: G1, fontSize: 12, fontWeight: 700, marginBottom: 6 }}>📌 Year-1 Monthly SIP</div>
              <div style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 20 }}>{cur(s.monthlySIP)}</div>
              <div style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 2 }}>
                Year-{s.years} SIP: {lakh(s.monthlySIP * Math.pow(1 + s.stepUp / 100, s.years - 1))} / mo
              </div>
            </div>
          </SCard>

          {/* Summary stat cards */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: "auto auto auto", gap: 14 }}>
            <StatCard icon="🏦" label="Final Corpus"            value={lakh(finalValue)}     col={G1}      bg="rgba(16,185,129,0.08)"  border="rgba(16,185,129,0.25)"  />
            <StatCard icon="🌡️" label="Inflation-Adj. Value"   value={lakh(finalInflAdj)}   col={BLUE}    bg="rgba(56,189,248,0.08)"  border="rgba(56,189,248,0.25)"  sub={`Real value in today's money`} />
            <StatCard icon="💸" label="Total Amount Invested"   value={lakh(totalInvested)}  col="#f59e0b" bg="rgba(245,158,11,0.08)"  border="rgba(245,158,11,0.25)"  />
            <StatCard icon="📊" label="Total Gain"              value={lakh(totalGain)}      col={G2}      bg="rgba(52,211,153,0.08)"  border="rgba(52,211,153,0.25)"  />
            <StatCard icon="" label="Absolute Return"         value={pct(absoluteReturn)}  col="#f472b6" bg="rgba(244,114,182,0.08)" border="rgba(244,114,182,0.25)" sub={`Over ${s.years} years`} />
          </div>
        </div>

        {/* ── Area Chart ── */}
        <SCard style={{ marginBottom: 20 }}>
          <STitle>Corpus Growth Over Time</STitle>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="gCorpus" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={G1}    stopOpacity={0.4} />
                  <stop offset="95%" stopColor={G1}    stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="gInvested" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={BLUE}  stopOpacity={0.3} />
                  <stop offset="95%" stopColor={BLUE}  stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="gInflAdj" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={PURPLE} stopOpacity={0.25} />
                  <stop offset="95%" stopColor={PURPLE} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="year" tick={{ fill: "var(--text-muted)", fontSize: 11 }} label={{ value: "Year", fill: "var(--text-muted)", fontSize: 11, position: "insideBottom", offset: -2 }} />
              <YAxis tickFormatter={v => lakh(v)} tick={{ fill: "var(--text-muted)", fontSize: 10 }} width={80} />
              <Tooltip content={<ChartTip />} />
              <Legend formatter={v => <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>{v}</span>} />
              <Area type="monotone" dataKey="Corpus Value"        stroke={G1}     strokeWidth={2.5} fill="url(#gCorpus)"   />
              <Area type="monotone" dataKey="Amount Invested"     stroke={BLUE}   strokeWidth={2}   fill="url(#gInvested)" strokeDasharray="5 3" />
              <Area type="monotone" dataKey="Inflation Adjusted"  stroke={PURPLE} strokeWidth={2}   fill="url(#gInflAdj)"  strokeDasharray="3 3" />
            </AreaChart>
          </ResponsiveContainer>
        </SCard>

        {/* ── Yearly gain bar chart ── */}
        <SCard style={{ marginBottom: 20 }}>
          <STitle>Year-on-Year Invested vs Corpus</STitle>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartData} margin={{ top: 5, right: 20, left: 10, bottom: 0 }} barCategoryGap="30%">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="year" tick={{ fill: "var(--text-muted)", fontSize: 10 }} />
              <YAxis tickFormatter={v => lakh(v)} tick={{ fill: "var(--text-muted)", fontSize: 10 }} width={80} />
              <Tooltip content={<ChartTip />} />
              <Legend formatter={v => <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>{v}</span>} />
              <Bar dataKey="Amount Invested" fill={BLUE}   radius={[4, 4, 0, 0]} opacity={0.85} />
              <Bar dataKey="Corpus Value"    fill={G1}     radius={[4, 4, 0, 0]} opacity={0.85} />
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
                    <th key={h} style={{ padding: "10px 14px", textAlign: "right", color: "var(--text-muted)", fontWeight: 700, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase", borderBottom: "1px solid var(--chip-bg)", whiteSpace: "nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={row.year} style={{ background: i % 2 === 0 ? "var(--row-stripe)" : "transparent" }}>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-secondary)", fontWeight: 700 }}>{row.year}</td>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-primary)" }}>{cur(row.monthlySIP)}</td>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: "var(--text-muted)" }}>{lakh(row.startValue)}</td>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: G1, fontWeight: 700 }}>{lakh(row.endValue)}</td>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: BLUE }}>{lakh(row.inflAdj)}</td>
                    <td style={{ padding: "9px 14px", textAlign: "right", color: "#f59e0b" }}>{lakh(row.totalInvested)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop: "2px solid var(--input-border)" }}>
                  <td colSpan={3} style={{ padding: "11px 14px", color: "var(--text-muted)", fontSize: 12 }}>Final Summary</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: G1, fontWeight: 800, fontSize: 14 }}>{lakh(finalValue)}</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: BLUE, fontWeight: 700 }}>{lakh(finalInflAdj)}</td>
                  <td style={{ padding: "11px 14px", textAlign: "right", color: "#f59e0b", fontWeight: 700 }}>{lakh(totalInvested)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </SCard>
      </div>

      {/* Floating Calculator */}
      <FloatingCalculator />
    </div>
  );
}

export default SIPCalculator;
