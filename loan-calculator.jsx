// ─────────────────────────────────────────────────────────────────────────────
// LOAN & EMI CALCULATOR
// Standalone source file — also integrated into finance-planner.jsx
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useMemo } from "react";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell
} from "recharts";

const GRAD   = "linear-gradient(135deg, #ef4444 0%, #f43f5e 100%)";
const C_RED  = "#ef4444";
const C_ORG  = "#f97316";
const C_AMB  = "#f59e0b";
const C_GRN  = "#10b981";
const C_BLUE = "#38bdf8";
const C_PUR  = "#8b5cf6";

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

const inr  = n => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(n));
const cur  = n => `₹${inr(n)}`;
const lakh = n => {
  if (Math.abs(n) >= 10_000_000) return `₹${(n/10_000_000).toFixed(2)} Cr`;
  if (Math.abs(n) >= 100_000)    return `₹${(n/100_000).toFixed(2)} L`;
  return cur(n);
};

function monthLabel(startMonth, startYear, offset) {
  const d = new Date(startYear, startMonth + offset);
  return `${MONTHS[d.getMonth()]}-${d.getFullYear()}`;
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
const inputBase = { width:"100%", boxSizing:"border-box", background:"var(--input-bg)", border:"1.5px solid var(--input-border)", borderRadius:10, color:"var(--text-primary)", fontSize:15, fontWeight:600, outline:"none", transition:"border-color 0.2s" };

function LInput({ label, value, onChange, prefix="₹", suffix, hint }) {
  const [raw, setRaw] = useState(value === 0 ? "" : String(value));
  useMemo(() => { setRaw(value === 0 ? "" : String(value)); }, [value]);
  return (
    <div style={{ marginBottom:18 }}>
      <label style={{ display:"block", color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:6, letterSpacing:0.5, textTransform:"uppercase" }}>
        {label}{hint && <span style={{ color:"var(--text-faint)", fontWeight:400, textTransform:"none", marginLeft:6 }}>({hint})</span>}
      </label>
      <div style={{ position:"relative" }}>
        {prefix && <span style={{ position:"absolute", left:13, top:"50%", transform:"translateY(-50%)", color:"var(--text-muted)", fontSize:14, fontWeight:700, zIndex:1 }}>{prefix}</span>}
        <input type="text" inputMode="decimal" value={raw} placeholder="0"
          onChange={e => { setRaw(e.target.value); onChange(parseFloat(e.target.value)||0); }}
          onFocus={e => e.target.style.borderColor = C_RED}
          onBlur={e => { e.target.style.borderColor="var(--input-border)"; if(!raw){setRaw("");onChange(0);}else setRaw(String(parseFloat(raw)||0)); }}
          style={{ ...inputBase, padding:`12px ${suffix?"44px":"14px"} 12px ${prefix?"30px":"14px"}` }} />
        {suffix && <span style={{ position:"absolute", right:13, top:"50%", transform:"translateY(-50%)", color:"var(--text-muted)", fontSize:13, fontWeight:600 }}>{suffix}</span>}
      </div>
    </div>
  );
}

function LSlider({ label, value, onChange, min, max, step, suffix="%" }) {
  return (
    <div style={{ marginBottom:20 }}>
      <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", marginBottom:7 }}>
        <label style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, letterSpacing:0.5, textTransform:"uppercase" }}>{label}</label>
        <span style={{ color:C_RED, fontWeight:800, fontSize:14 }}>{value}{suffix}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        style={{ width:"100%", accentColor:C_RED, cursor:"pointer", height:4 }} />
      <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", marginTop:3 }}>
        <span style={{ color:"var(--text-faint)", fontSize:10 }}>{min}{suffix}</span>
        <span style={{ color:"var(--text-faint)", fontSize:10 }}>{max}{suffix}</span>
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
      <label style={{ display:"block", color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:6, letterSpacing:0.5, textTransform:"uppercase" }}>{label}</label>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
        {[
          [MONTHS.map((mn,i)=>[String(i),mn]), m, v => onChange(`${v}-${y}`), "Month"],
          [Array.from({length:16},(_,i)=>2020+i).map(v=>[String(v),String(v)]), y, v => onChange(`${m}-${v}`), "Year"],
        ].map(([opts, val, onCh, ph]) => (
          <div key={ph} style={{ position:"relative" }}>
            <select value={val} onChange={e=>onCh(e.target.value)}
              style={{ ...inputBase, padding:"11px 36px 11px 13px", appearance:"none", WebkitAppearance:"none", cursor:"pointer", width:"100%" }}
              onFocus={e=>e.target.style.borderColor=C_RED} onBlur={e=>e.target.style.borderColor="var(--input-border)"}>
              {opts.map(([v,l])=><option key={v} value={v} style={{ background:"var(--tooltip-bg)" }}>{l}</option>)}
            </select>
            <span style={{ position:"absolute", right:11, top:"50%", transform:"translateY(-50%)", pointerEvents:"none", color:"var(--text-muted)" }}>▾</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const LCard  = ({ children, style }) => <div style={{ background:"var(--card-bg)", border:"1px solid var(--card-border)", borderRadius:16, padding:22, ...style }}>{children}</div>;
const LTitle = ({ children }) => (
  <h3 style={{ margin:"0 0 16px", color:"var(--text-primary)", fontSize:15, fontWeight:700, display:"flex", alignItems:"center", gap:8 }}>
    <span style={{ width:3, height:16, background:C_RED, borderRadius:2, display:"inline-block" }} />{children}
  </h3>
);
function LStatCard({ icon, label, value, sub, col, bg, border }) {
  return (
    <div style={{ background:bg, border:`1px solid ${border}`, borderRadius:14, padding:"16px 18px" }}>
      <div style={{ fontSize:22, marginBottom:6 }}>{icon}</div>
      <div style={{ color:col, fontWeight:800, fontSize:20, marginBottom:2 }}>{value}</div>
      <div style={{ color:"var(--text-muted)", fontSize:12, fontWeight:600 }}>{label}</div>
      {sub && <div style={{ color:"var(--text-faint)", fontSize:11, marginTop:3 }}>{sub}</div>}
    </div>
  );
}
// SVG Icons
const ICONS = {
  home: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="28" height="28"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
};

const LOAN_PIE_COLORS = ["#38bdf8", "#f97316"];

const LPieTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background:"var(--tooltip-bg)", border:"1px solid var(--input-border)", borderRadius:10, padding:"10px 16px" }}>
      <div style={{ color:"var(--text-secondary)", fontSize:12, marginBottom:4 }}>{payload[0].name}</div>
      <div style={{ color:"var(--text-primary)", fontWeight:700 }}>{cur(payload[0].value)}</div>
    </div>
  );
};

function LChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background:"var(--tooltip-bg)", border:"1px solid var(--input-border)", borderRadius:12, padding:"12px 16px", minWidth:200 }}>
      <div style={{ color:"var(--text-secondary)", fontSize:12, fontWeight:700, marginBottom:8 }}>{label}</div>
      {payload.map((p,i) => (
        <div key={i} className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", gap:16, marginBottom:4 }}>
          <span style={{ color:p.color, fontSize:12 }}>{p.name}</span>
          <span style={{ color:"var(--text-primary)", fontWeight:700, fontSize:12 }}>{lakh(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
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
                boxShadow: "0 4px 14px rgba(239,68,68,0.4)" };
    if (isOp(btn) || btn === "%" || btn === "±")
      return { ...base,
                background: isActiveOp(btn) ? "rgba(239,68,68,0.3)" : "rgba(239,68,68,0.15)",
                color: "#ef4444",
                border: "1px solid rgba(239,68,68,0.25)" };
    if (btn === "C")
      return { ...base, background: "rgba(249,115,22,0.12)", color: "#f97316",
                border: "1px solid rgba(249,115,22,0.2)" };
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
            boxShadow: "-4px 0 20px rgba(239,68,68,0.45)",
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

function LoanCalculator({ state, setState, onBack, font = "'Inter', sans-serif" }) {
  const s = { ...state };
  const set = k => v => setState(p => ({ ...p, [k]: v }));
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
    <div style={{ minHeight:"100vh", display:"flex", flexDirection:"column", background:"var(--app-bg)", fontFamily:font, color:"var(--text-primary)" }}>

      {/* Header */}
      <div style={{ background:"var(--header-bg)", borderBottom:"1px solid var(--chip-bg)", padding:"13px 24px", display:"flex", alignItems:"center", gap:13, flexWrap:"wrap", position:"sticky", top:0, zIndex:50 }}>
        <button onClick={()=>onBack?.()} style={{ background:"var(--chip-bg)", border:"1px solid var(--input-border)", borderRadius:8, color:"var(--text-secondary)", padding:"7px 14px", cursor:"pointer", fontSize:13, fontWeight:700 }}>← Home</button>
        <div style={{ width:36, height:36, borderRadius:10, background:GRAD, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff" }}>{ICONS.home}</div>
        <div>
          <div style={{ fontSize:16, fontWeight:800 }}>Loan & EMI Calculator</div>
          <div style={{ fontSize:11, fontWeight:700, background:GRAD, WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent" }}>Amortisation Schedule · {s.years * 12} EMIs</div>
        </div>
        <div className="flex-row-lock" style={{ marginLeft:"auto", display:"flex", gap:10, flexWrap:"wrap" }}>
          {[["Monthly EMI", cur(emi), C_RED], ["Total Paid", lakh(totalPaid), C_AMB], ["Total Interest", lakh(totalInterest), C_ORG]].map(([lbl,val,col])=>(
            <div key={lbl} style={{ background:"var(--input-bg)", border:"1px solid var(--card-border)", borderRadius:10, padding:"5px 12px", textAlign:"center" }}>
              <div style={{ fontSize:9, color:"var(--text-muted)", textTransform:"uppercase", letterSpacing:0.5, fontWeight:700 }}>{lbl}</div>
              <div style={{ fontSize:13, fontWeight:800, color:col }}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ maxWidth:1060, margin:"0 auto", padding:"22px 24px 48px", flex:1, display:"flex", flexDirection:"column" }}>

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
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:600, marginBottom:3 }}>Monthly EMI</div>
                  <div style={{ color:C_RED, fontWeight:800, fontSize:18 }}>{cur(emi)}</div>
                </div>
                <div>
                  <div style={{ color:"var(--text-muted)", fontSize:11, fontWeight:600, marginBottom:3 }}>Paid Off By</div>
                  <div style={{ color:C_GRN, fontWeight:800, fontSize:16 }}>{paidOffMonth}</div>
                </div>
              </div>
            </div>
          </LCard>

          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14, alignContent:"start" }}>
            <LStatCard icon="💳" label="Monthly EMI"       value={cur(emi)}           col={C_RED}  bg="rgba(239,68,68,0.08)"  border="rgba(239,68,68,0.25)"  />
            <LStatCard icon="💰" label="Total Amount Paid" value={lakh(totalPaid)}    col={C_AMB}  bg="rgba(245,158,11,0.08)"  border="rgba(245,158,11,0.25)" />
            <LStatCard icon="📊" label="Total Interest"    value={lakh(totalInterest)} col={C_ORG} bg="rgba(249,115,22,0.08)"  border="rgba(249,115,22,0.25)" sub={`${interestPct}% of total payment`} />
            <LStatCard icon="🏠" label="Principal Amount"  value={lakh(s.loanAmount)} col={C_BLUE} bg="rgba(56,189,248,0.08)"  border="rgba(56,189,248,0.25)" />
            <LStatCard icon="📅" label="Loan Duration"     value={`${s.years} yrs · ${s.years*12} EMIs`} col={C_PUR} bg="rgba(139,92,246,0.08)" border="rgba(139,92,246,0.25)" />
            <LStatCard icon="✅" label="Paid Off By"       value={paidOffMonth}       col={C_GRN}  bg="rgba(16,185,129,0.08)"  border="rgba(16,185,129,0.25)" />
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
                    <stop offset="5%"  stopColor={C_RED}  stopOpacity={0.4} />
                    <stop offset="95%" stopColor={C_RED}  stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
                <XAxis dataKey="year" tick={{ fill:"var(--text-muted)", fontSize:10 }} label={{ value:"Year", fill:"var(--text-muted)", fontSize:10, position:"insideBottom", offset:-2 }} />
                <YAxis tickFormatter={v=>lakh(v)} tick={{ fill:"var(--text-muted)", fontSize:10 }} width={80} />
                <Tooltip content={<LChartTip />} />
                <Area type="monotone" dataKey="balance" name="Outstanding Balance" stroke={C_RED} strokeWidth={2.5} fill="url(#lBal)" />
              </AreaChart>
            </ResponsiveContainer>
          </LCard>

          {/* Pie chart */}
          <LCard>
            <LTitle>Principal vs Interest Split</LTitle>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie data={pieData} cx="50%" cy="45%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value" stroke="none">
                  {pieData.map((_, i) => <Cell key={i} fill={LOAN_PIE_COLORS[i]} />)}
                </Pie>
                <Tooltip content={<LPieTooltip />} />
                <Legend wrapperStyle={{ paddingTop: "10px" }} formatter={v=><span style={{ color:"var(--text-secondary)", fontSize:11 }}>{v}</span>} />
              </PieChart>
            </ResponsiveContainer>
          </LCard>
        </div>

        {/* Bar chart — yearly principal vs interest */}
        <LCard style={{ marginBottom:20 }}>
          <LTitle>Yearly Principal vs Interest Paid</LTitle>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={yearly} margin={{ top:5, right:20, left:10, bottom:0 }} barCategoryGap="25%">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="year" tick={{ fill:"var(--text-muted)", fontSize:10 }} />
              <YAxis tickFormatter={v=>lakh(v)} tick={{ fill:"var(--text-muted)", fontSize:10 }} width={80} />
              <Tooltip content={<LChartTip />} />
              <Legend formatter={v=><span style={{ color:"var(--text-secondary)", fontSize:12 }}>{v}</span>} />
              <Bar dataKey="principal" name="Principal" fill={C_BLUE} radius={[4,4,0,0]} opacity={0.9} stackId="a" />
              <Bar dataKey="interest"  name="Interest"  fill={C_ORG}  radius={[4,4,0,0]} opacity={0.9} stackId="a" />
            </BarChart>
          </ResponsiveContainer>
        </LCard>

        {/* EMI Schedule Table */}
        <LCard>
          <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16, flexWrap:"wrap", gap:10 }}>
            <LTitle>Full Amortisation Schedule</LTitle>
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <button onClick={()=>setActivePage(p=>Math.max(1,p-1))} disabled={activePage===1}
                style={{ background:"var(--input-bg)", border:"1px solid var(--input-border)", borderRadius:8, color: activePage===1?"var(--text-disabled)":"var(--text-secondary)", padding:"6px 14px", cursor: activePage===1?"not-allowed":"pointer", fontWeight:700, fontSize:13 }}>‹</button>
              <span style={{ color:"var(--text-muted)", fontSize:12, fontWeight:600 }}>Year {activePage} of {totalPages}</span>
              <button onClick={()=>setActivePage(p=>Math.min(totalPages,p+1))} disabled={activePage===totalPages}
                style={{ background:"var(--input-bg)", border:"1px solid var(--input-border)", borderRadius:8, color: activePage===totalPages?"var(--text-disabled)":"var(--text-secondary)", padding:"6px 14px", cursor: activePage===totalPages?"not-allowed":"pointer", fontWeight:700, fontSize:13 }}>›</button>
            </div>
          </div>
          <div style={{ overflowX:"auto" }}>
            <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
              <thead>
                <tr>{["EMI #","Month","Monthly EMI","Opening Balance","Principal","Interest","Remaining Balance"].map(h=>(
                  <th key={h} style={{ padding:"10px 12px", textAlign:"right", color:"var(--text-muted)", fontWeight:700, fontSize:11, letterSpacing:0.4, textTransform:"uppercase", borderBottom:"1px solid var(--chip-bg)", whiteSpace:"nowrap" }}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {pageRows.map((row,i)=>(
                  <tr key={row.emi} style={{ background:i%2===0?"var(--row-stripe)":"transparent" }}>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:"var(--text-muted)", fontWeight:700 }}>{row.emi}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:"var(--text-secondary)" }}>{row.month}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:"var(--text-primary)" }}>{cur(row.monthEmi)}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:"var(--text-muted)" }}>{lakh(row.startVal)}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:C_BLUE, fontWeight:600 }}>{cur(row.principal)}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:C_ORG }}>{cur(row.interest)}</td>
                    <td style={{ padding:"8px 12px", textAlign:"right", color:C_RED, fontWeight:600 }}>{lakh(row.remaining)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop:"2px solid var(--input-border)" }}>
                  <td colSpan={4} style={{ padding:"10px 12px", color:"var(--text-muted)", fontSize:12 }}>
                    Page {activePage} · EMIs {(activePage-1)*PAGE+1}–{Math.min(activePage*PAGE, rows.length)} of {rows.length}
                  </td>
                  <td style={{ padding:"10px 12px", textAlign:"right", color:C_BLUE, fontWeight:700 }}>{lakh(pageRows.reduce((a,r)=>a+r.principal,0))}</td>
                  <td style={{ padding:"10px 12px", textAlign:"right", color:C_ORG, fontWeight:700 }}>{lakh(pageRows.reduce((a,r)=>a+r.interest,0))}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </LCard>
      </div>

      {/* Floating Calculator */}
      <FloatingCalculator />
    </div>
  );
}

export default LoanCalculator;
