// ─────────────────────────────────────────────────────────────────────────────
// RETURNS / XIRR CALCULATOR
// Computes XIRR on arbitrary periodic investments, withdrawals & maturity
// Standalone source file — also integrated into finance-planner.jsx
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useMemo } from "react";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Legend, ReferenceLine
} from "recharts";

const GRAD   = "linear-gradient(135deg, #ec4899 0%, #a855f7 100%)";
const C_PINK = "#ec4899";
const C_PUR  = "#a855f7";
const C_GRN  = "#10b981";
const C_RED  = "#ef4444";
const C_BLUE = "#38bdf8";
const C_AMB  = "#f59e0b";

const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

// ── Formatters ────────────────────────────────────────────────────────────────
const inr  = n => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(Math.abs(n)));
const cur  = n => `${n < 0 ? "–" : ""}₹${inr(n)}`;
const lakh = n => {
  const abs = Math.abs(n), sign = n < 0 ? "–" : "";
  if (abs >= 10_000_000) return `${sign}₹${(abs/10_000_000).toFixed(2)} Cr`;
  if (abs >= 100_000)    return `${sign}₹${(abs/100_000).toFixed(2)} L`;
  return cur(n);
};
const fmtMonth = (m, y) => `${MONTH_NAMES[m]}-${y}`;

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
    rows.push({ label: "Investment", month: d.month, year: d.year, amount: -s.invAmount, decYear: dateToDecimalYear(d.month, d.year) });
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
const inputBase = {
  width:"100%", boxSizing:"border-box",
  background:"var(--input-bg)", border:"1.5px solid var(--input-border)",
  borderRadius:10, color:"var(--text-primary)", fontSize:15, fontWeight:600,
  outline:"none", transition:"border-color 0.2s",
};

function RInput({ label, value, onChange, prefix="₹", suffix, hint }) {
  const [raw, setRaw] = useState(value === 0 ? "" : String(value));
  useMemo(() => { setRaw(value === 0 ? "" : String(value)); }, [value]);
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>
        {label}{hint && <span style={{ color:"var(--text-faint)", fontWeight:400, textTransform:"none", marginLeft:6 }}>({hint})</span>}
      </label>
      <div style={{ position:"relative" }}>
        {prefix && <span style={{ position:"absolute", left:13, top:"50%", transform:"translateY(-50%)", color:"var(--text-muted)", fontSize:14, fontWeight:700, zIndex:1 }}>{prefix}</span>}
        <input type="text" inputMode="decimal" value={raw} placeholder="0"
          onChange={e => { setRaw(e.target.value); onChange(parseFloat(e.target.value)||0); }}
          onFocus={e => e.target.style.borderColor = C_PINK}
          onBlur={e => { e.target.style.borderColor="var(--input-border)"; if(!raw){setRaw("");onChange(0);}else setRaw(String(parseFloat(raw)||0)); }}
          style={{ ...inputBase, padding:`11px ${suffix?"44px":"14px"} 11px ${prefix?"30px":"14px"}` }} />
        {suffix && <span style={{ position:"absolute", right:13, top:"50%", transform:"translateY(-50%)", color:"var(--text-muted)", fontSize:13, fontWeight:600 }}>{suffix}</span>}
      </div>
    </div>
  );
}

function RSlider({ label, value, onChange, min, max, step, suffix="" }) {
  return (
    <div style={{ marginBottom:18 }}>
      <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", marginBottom:6 }}>
        <label style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, letterSpacing:0.5, textTransform:"uppercase" }}>{label}</label>
        <span style={{ color:C_PINK, fontWeight:800, fontSize:14 }}>{value}{suffix}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        style={{ width:"100%", accentColor:C_PINK, cursor:"pointer", height:4 }} />
      <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", marginTop:3 }}>
        <span style={{ color:"var(--text-faint)", fontSize:10 }}>{min}{suffix}</span>
        <span style={{ color:"var(--text-faint)", fontSize:10 }}>{max}{suffix}</span>
      </div>
    </div>
  );
}

function RMonthPicker({ label, value, onChange }) {
  // value = "m-y"
  const [m, y] = value.split("-").map(Number);
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>{label}</label>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
        {[
          [MONTH_NAMES.map((mn,i)=>[String(i),mn]), m, v => onChange(`${v}-${y}`)],
          [Array.from({length:31},(_,i)=>2020+i).map(v=>[String(v),String(v)]), y, v => onChange(`${m}-${v}`)],
        ].map(([opts,val,onCh],idx) => (
          <div key={idx} style={{ position:"relative" }}>
            <select value={val} onChange={e=>onCh(e.target.value)}
              style={{ ...inputBase, padding:"10px 32px 10px 11px", appearance:"none", WebkitAppearance:"none", cursor:"pointer", fontSize:13, width:"100%" }}
              onFocus={e=>e.target.style.borderColor=C_PINK} onBlur={e=>e.target.style.borderColor="var(--input-border)"}>
              {opts.map(([v,l])=><option key={v} value={v} style={{ background:"var(--tooltip-bg)" }}>{l}</option>)}
            </select>
            <span style={{ position:"absolute", right:10, top:"50%", transform:"translateY(-50%)", pointerEvents:"none", color:"var(--text-muted)", fontSize:11 }}>▾</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RSelect({ label, value, onChange, options }) {
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>{label}</label>
      <div style={{ position:"relative" }}>
        <select value={value} onChange={e=>onChange(e.target.value)}
          style={{ ...inputBase, padding:"11px 36px 11px 13px", appearance:"none", WebkitAppearance:"none", cursor:"pointer" }}
          onFocus={e=>e.target.style.borderColor=C_PINK} onBlur={e=>e.target.style.borderColor="var(--input-border)"}>
          {options.map(([v,l])=><option key={v} value={v} style={{ background:"var(--tooltip-bg)" }}>{l}</option>)}
        </select>
        <span style={{ position:"absolute", right:12, top:"50%", transform:"translateY(-50%)", pointerEvents:"none", color:"var(--text-muted)" }}>▾</span>
      </div>
    </div>
  );
}

const RCard  = ({ children, style }) => <div style={{ background:"var(--card-bg)", border:"1px solid var(--card-border)", borderRadius:16, padding:20, ...style }}>{children}</div>;
const RTitle = ({ children }) => (
  <h3 style={{ margin:"0 0 14px", color:"var(--text-primary)", fontSize:15, fontWeight:700, display:"flex", alignItems:"center", gap:8 }}>
    <span style={{ width:3, height:16, background:C_PINK, borderRadius:2, display:"inline-block" }} />{children}
  </h3>
);
function RStatCard({ icon, label, value, sub, col, bg, border }) {
  return (
    <div style={{ background:bg, border:`1px solid ${border}`, borderRadius:14, padding:"15px 16px" }}>
      <div style={{ fontSize:20, marginBottom:5 }}>{icon}</div>
      <div style={{ color:col, fontWeight:800, fontSize:19, marginBottom:2 }}>{value}</div>
      <div style={{ color:"var(--text-muted)", fontSize:12, fontWeight:600 }}>{label}</div>
      {sub && <div style={{ color:"var(--text-faint)", fontSize:11, marginTop:3 }}>{sub}</div>}
    </div>
  );
}
// SVG Icons
const ICONS = {
  percent: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="28" height="28"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M18 6L6 18"/></svg>,
};

function RChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background:"var(--tooltip-bg)", border:"1px solid var(--input-border)", borderRadius:12, padding:"10px 14px", minWidth:190 }}>
      <div style={{ color:"var(--text-secondary)", fontSize:11, fontWeight:700, marginBottom:7 }}>{label}</div>
      {payload.map((p,i)=>(
        <div key={i} className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", gap:14, marginBottom:3 }}>
          <span style={{ color:p.color, fontSize:11 }}>{p.name}</span>
          <span style={{ color:"var(--text-primary)", fontWeight:700, fontSize:11 }}>{lakh(p.value)}</span>
        </div>
      ))}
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
                boxShadow: "0 4px 14px rgba(236,72,153,0.4)" };
    if (isOp(btn) || btn === "%" || btn === "±")
      return { ...base,
                background: isActiveOp(btn) ? "rgba(236,72,153,0.3)" : "rgba(236,72,153,0.15)",
                color: "#f472b6",
                border: "1px solid rgba(236,72,153,0.25)" };
    if (btn === "C")
      return { ...base, background: "rgba(168,85,247,0.12)", color: "#c084fc",
                border: "1px solid rgba(168,85,247,0.2)" };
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
            boxShadow: "-4px 0 20px rgba(236,72,153,0.45)",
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

function ReturnsCalculator({ state, setState, onBack, font = "'Inter', sans-serif" }) {
  const s = { ...state };
  const set    = k => v => setState(p => ({ ...p, [k]: v }));
  const setMY  = k => v => { const [m,y] = v.split("-").map(Number); setState(p => ({ ...p, [`${k}M`]:m, [`${k}Y`]:y })); };

  const lastInvDate  = (() => { const d = addPeriods(s.invStartM, s.invStartY, s.invCount, s.frequency); return d[d.length-1]; })();
  const lastWithDate = s.withAmount > 0 && s.withCount > 0
    ? (() => { const d = addPeriods(s.withStartM, s.withStartY, s.withCount, s.withFrequency); return d[d.length-1]; })()
    : null;

  // Auto-calculate maturity date as 1 month after the max of last investment or last withdrawal
  const calculatedMaturityDate = (() => {
    const invDecYear = dateToDecimalYear(lastInvDate.month, lastInvDate.year);
    const withDecYear = lastWithDate ? dateToDecimalYear(lastWithDate.month, lastWithDate.year) : invDecYear;
    const maxDecYear = Math.max(invDecYear, withDecYear);
    let m = Math.floor((maxDecYear % 1) * 12) + 1;
    let y = Math.floor(maxDecYear);
    if (m >= 12) { m = 0; y++; }
    return { month: m, year: y };
  })();

  const { rows, totalInvested, totalReceived, netReturn, xirr } = useMemo(() => {
    const rows = [];

    // Investments (outflows = negative)
    const invDates = addPeriods(s.invStartM, s.invStartY, s.invCount, s.frequency);
    for (const d of invDates) {
      rows.push({ label: "Investment", month: d.month, year: d.year, amount: -s.invAmount, decYear: dateToDecimalYear(d.month, d.year) });
    }

    // Withdrawals (inflows = positive)
    if (s.withAmount > 0 && s.withCount > 0) {
      const wDates = addPeriods(s.withStartM, s.withStartY, s.withCount, s.withFrequency);
      for (const d of wDates) {
        rows.push({ label: "Withdrawal", month: d.month, year: d.year, amount: +s.withAmount, decYear: dateToDecimalYear(d.month, d.year) });
      }
    }

    // Maturity (inflow) — use auto-calculated date
    if (s.maturityAmount > 0) {
      rows.push({ label: "Maturity", month: calculatedMaturityDate.month, year: calculatedMaturityDate.year, amount: +s.maturityAmount, decYear: dateToDecimalYear(calculatedMaturityDate.month, calculatedMaturityDate.year) });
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
  }, [s, calculatedMaturityDate]);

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

  const xirrColor = xirr === null ? "var(--text-secondary)" : xirr >= 0 ? C_GRN : C_RED;
  const netColor  = netReturn >= 0 ? C_GRN : C_RED;

  return (
    <div style={{ minHeight:"100vh", display:"flex", flexDirection:"column", background:"var(--app-bg)", fontFamily:font, color:"var(--text-primary)" }}>

      {/* Header */}
      <div style={{ background:"var(--header-bg)", borderBottom:"1px solid var(--chip-bg)", padding:"13px 24px", display:"flex", alignItems:"center", gap:13, flexWrap:"wrap", position:"sticky", top:0, zIndex:50 }}>
        <button onClick={()=>onBack?.()} style={{ background:"var(--chip-bg)", border:"1px solid var(--input-border)", borderRadius:8, color:"var(--text-secondary)", padding:"7px 14px", cursor:"pointer", fontSize:13, fontWeight:700 }}>← Home</button>
        <div style={{ width:36, height:36, borderRadius:10, background:GRAD, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff" }}>{ICONS.percent}</div>
        <div>
          <div style={{ fontSize:16, fontWeight:800 }}>Returns Calculator</div>
          <div style={{ fontSize:11, fontWeight:700, background:GRAD, WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent" }}>XIRR · Absolute & Annualised Returns</div>
        </div>
        <div className="flex-row-lock" style={{ marginLeft:"auto", display:"flex", gap:10, flexWrap:"wrap" }}>
          {[
            ["XIRR", xirr !== null ? `${xirr.toFixed(2)}%` : "—", xirrColor],
            ["Total Invested", lakh(totalInvested), C_PINK],
            ["Net Return", lakh(netReturn), netColor],
          ].map(([lbl,val,col])=>(
            <div key={lbl} style={{ background:"var(--input-bg)", border:"1px solid var(--card-border)", borderRadius:10, padding:"5px 12px", textAlign:"center" }}>
              <div style={{ fontSize:9, color:"var(--text-muted)", textTransform:"uppercase", letterSpacing:0.5, fontWeight:700 }}>{lbl}</div>
              <div style={{ fontSize:13, fontWeight:800, color:col }}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ maxWidth:1060, margin:"0 auto", padding:"22px 24px 48px", flex:1, display:"flex", flexDirection:"column" }}>

        {/* Inputs + Stats grid */}
        <div style={{ display:"grid", gridTemplateColumns:"360px 1fr", gap:20, marginBottom:20 }}>

          {/* Left — inputs */}
          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
            {/* Investment */}
            <RCard>
              <RTitle>💸 Investment (Outflow)</RTitle>
              <RInput label="Periodic Investment Amount" value={s.invAmount} onChange={set("invAmount")} />
              <div style={{ display:"grid", gridTemplateColumns:"1fr", gap:10 }}>
                <RMonthPicker label="Start Date" value={`${s.invStartM}-${s.invStartY}`} onChange={setMY("invStart")} />
                <RSlider label="No. of Payments" value={s.invCount} onChange={set("invCount")} min={1} max={50} step={1} suffix="" />
              </div>
              <RSelect label="Frequency" value={s.frequency} onChange={set("frequency")}
                options={[["Yearly","Yearly"],["Half-yearly","Half-yearly"],["Quarterly","Quarterly"],["Monthly","Monthly"]]} />
              <div style={{ background:"rgba(236,72,153,0.07)", border:"1px solid rgba(236,72,153,0.18)", borderRadius:9, padding:"10px 13px", fontSize:12 }}>
                <span style={{ color:"var(--text-secondary)" }}>Last payment: </span>
                <span style={{ color:C_PINK, fontWeight:700 }}>{fmtMonth(lastInvDate.month, lastInvDate.year)}</span>
                <span style={{ color:"var(--text-faint)", marginLeft:12 }}>Total: </span>
                <span style={{ color:"var(--text-primary)", fontWeight:700 }}>{lakh(s.invAmount * s.invCount)}</span>
              </div>
            </RCard>

            {/* Withdrawal */}
            <RCard>
              <RTitle>💰 Withdrawal (Inflow)</RTitle>
              <RInput label="Periodic Withdrawal Amount" value={s.withAmount} onChange={set("withAmount")} hint="0 = no withdrawals" />
              <div style={{ display:"grid", gridTemplateColumns:"1fr", gap:10 }}>
                <RMonthPicker label="Start Date" value={`${s.withStartM}-${s.withStartY}`} onChange={setMY("withStart")} />
                <RSlider label="No. of Withdrawals" value={s.withCount} onChange={set("withCount")} min={0} max={50} step={1} suffix="" />
              </div>
              <RSelect label="Frequency" value={s.withFrequency} onChange={set("withFrequency")}
                options={[["Yearly","Yearly"],["Half-yearly","Half-yearly"],["Quarterly","Quarterly"],["Monthly","Monthly"]]} />
              {s.withAmount > 0 && s.withCount > 0 && lastWithDate && (
                <div style={{ background:"rgba(16,185,129,0.07)", border:"1px solid rgba(16,185,129,0.18)", borderRadius:9, padding:"10px 13px", fontSize:12 }}>
                  <span style={{ color:"var(--text-secondary)" }}>Last withdrawal: </span>
                  <span style={{ color:C_GRN, fontWeight:700 }}>{fmtMonth(lastWithDate.month, lastWithDate.year)}</span>
                  <span style={{ color:"var(--text-faint)", marginLeft:12 }}>Total: </span>
                  <span style={{ color:"var(--text-primary)", fontWeight:700 }}>{lakh(s.withAmount * s.withCount)}</span>
                </div>
              )}
            </RCard>

            {/* Maturity */}
            <RCard>
              <RTitle>🏁 Maturity / Final Value</RTitle>
              <RInput label="Maturity / Final Amount" value={s.maturityAmount} onChange={set("maturityAmount")} />
              <div style={{ background:"rgba(245,158,11,0.07)", border:"1px solid rgba(245,158,11,0.18)", borderRadius:9, padding:"10px 13px", fontSize:12 }}>
                <span style={{ color:"var(--text-secondary)" }}>Auto-calculated date: </span>
                <span style={{ color:C_AMB, fontWeight:700 }}>{fmtMonth(calculatedMaturityDate.month, calculatedMaturityDate.year)}</span>
              </div>
            </RCard>
          </div>

          {/* Right — summary stat cards */}
          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
            {/* XIRR hero */}
            <div style={{ background:"rgba(236,72,153,0.08)", border:"1px solid rgba(236,72,153,0.25)", borderRadius:16, padding:"22px 24px", textAlign:"center" }}>
              <div style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, textTransform:"uppercase", letterSpacing:1, marginBottom:6 }}>XIRR — Extended Internal Rate of Return</div>
              <div style={{ fontSize:52, fontWeight:900, background:GRAD, WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent", lineHeight:1.1 }}>
                {xirr !== null ? `${xirr.toFixed(2)}%` : "N/A"}
              </div>
              <div style={{ color:"var(--text-muted)", fontSize:12, marginTop:8 }}>Annualised return accounting for exact timing of all cash flows</div>
            </div>

            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
              <RStatCard icon="📥" label="Total Invested"     value={lakh(totalInvested)}  col={C_PINK} bg="rgba(236,72,153,0.08)" border="rgba(236,72,153,0.25)" sub={`${s.invCount} payments`} />
              <RStatCard icon="📤" label="Total Received"     value={lakh(totalReceived)}  col={C_GRN}  bg="rgba(16,185,129,0.08)" border="rgba(16,185,129,0.25)" />
              <RStatCard icon="📊" label="Net Return"         value={lakh(netReturn)}      col={netColor} bg={netReturn>=0?"rgba(16,185,129,0.08)":"rgba(239,68,68,0.08)"} border={netReturn>=0?"rgba(16,185,129,0.25)":"rgba(239,68,68,0.25)"} />
              <RStatCard icon="📅" label="Total Cash Flows"   value={rows.length}          col={C_BLUE} bg="rgba(56,189,248,0.08)"  border="rgba(56,189,248,0.25)" sub={`${s.invCount} in · ${rows.length - s.invCount} out`} />
            </div>

            {/* Timeline summary */}
            <RCard>
              <RTitle>Timeline Summary</RTitle>
              {[
                ["Investment starts",  fmtMonth(s.invStartM,  s.invStartY),  C_PINK],
                ["Last payment",       fmtMonth(lastInvDate.month, lastInvDate.year), C_PUR],
                ...(lastWithDate ? [["First withdrawal", fmtMonth(s.withStartM, s.withStartY), C_GRN], ["Last withdrawal", fmtMonth(lastWithDate.month, lastWithDate.year), C_GRN]] : []),
                ["Maturity date",      fmtMonth(calculatedMaturityDate.month,  calculatedMaturityDate.year),  C_AMB],
              ].map(([lbl,val,col])=>(
                <div key={lbl} className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", padding:"8px 0", borderBottom:"1px solid var(--row-border)" }}>
                  <span style={{ color:"var(--text-secondary)", fontSize:13 }}>{lbl}</span>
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
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="label" tick={{ fill:"var(--text-muted)", fontSize:9 }} interval="preserveStartEnd" />
              <YAxis tickFormatter={v=>lakh(v)} tick={{ fill:"var(--text-muted)", fontSize:9 }} width={75} />
              <Tooltip content={<RChartTip />} />
              <Legend formatter={v=><span style={{ color:"var(--text-secondary)", fontSize:11 }}>{v}</span>} />
              <Bar dataKey="outflow" name="Investment (out)" fill={C_PINK} radius={[3,3,0,0]} opacity={0.9} />
              <Bar dataKey="inflow"  name="Receipt (in)"    fill={C_GRN}  radius={[3,3,0,0]} opacity={0.9} />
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
                  <stop offset="5%"  stopColor={C_PINK} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={C_PINK} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="label" tick={{ fill:"var(--text-muted)", fontSize:9 }} interval="preserveStartEnd" />
              <YAxis tickFormatter={v=>lakh(v)} tick={{ fill:"var(--text-muted)", fontSize:9 }} width={75} />
              <Tooltip content={<RChartTip />} />
              <ReferenceLine y={0} stroke="var(--refline-stroke)" strokeDasharray="4 3" />
              <Area type="monotone" dataKey="Net Position" stroke={C_PINK} strokeWidth={2.5} fill="url(#rNet)" />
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
                  <th key={h} style={{ padding:"10px 13px", textAlign:"right", color:"var(--text-muted)", fontWeight:700, fontSize:11, letterSpacing:0.4, textTransform:"uppercase", borderBottom:"1px solid var(--chip-bg)", whiteSpace:"nowrap" }}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {rows.map((row, i) => {
                  const isInv  = row.label === "Investment";
                  const isMat  = row.label === "Maturity";
                  const amtCol = isInv ? C_PINK : C_GRN;
                  const net    = row.totalReceived - row.totalInvested;
                  return (
                    <tr key={i} style={{ background: isMat ? "rgba(245,158,11,0.05)" : i%2===0?"var(--row-stripe)":"transparent" }}>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:"var(--text-muted)", fontWeight:700 }}>{row.idx}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:"var(--text-secondary)" }}>{fmtMonth(row.month, row.year)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right" }}>
                        <span style={{ background: isInv?"rgba(236,72,153,0.12)":isMat?"rgba(245,158,11,0.12)":"rgba(16,185,129,0.12)", color:isInv?C_PINK:isMat?C_AMB:C_GRN, fontSize:11, fontWeight:700, padding:"2px 8px", borderRadius:999 }}>{row.label}</span>
                      </td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:amtCol, fontWeight:700 }}>{cur(row.amount)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:"var(--text-secondary)" }}>{lakh(row.totalInvested)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color:C_GRN }}>{lakh(row.totalReceived)}</td>
                      <td style={{ padding:"8px 13px", textAlign:"right", color: net>=0?C_GRN:C_RED, fontWeight: isMat?700:400 }}>{lakh(net)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{ borderTop:"2px solid var(--input-border)" }}>
                  <td colSpan={3} style={{ padding:"10px 13px", color:"var(--text-muted)", fontSize:12 }}>
                    XIRR: <span style={{ color:xirrColor, fontWeight:800 }}>{xirr !== null ? `${xirr.toFixed(2)}%` : "N/A"}</span>
                  </td>
                  <td />
                  <td style={{ padding:"10px 13px", textAlign:"right", color:C_PINK, fontWeight:700 }}>{lakh(totalInvested)}</td>
                  <td style={{ padding:"10px 13px", textAlign:"right", color:C_GRN,  fontWeight:700 }}>{lakh(totalReceived)}</td>
                  <td style={{ padding:"10px 13px", textAlign:"right", color:netColor, fontWeight:800, fontSize:14 }}>{lakh(netReturn)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </RCard>
      </div>

      {/* Floating Calculator */}
      <FloatingCalculator />
    </div>
  );
}

export default ReturnsCalculator;
