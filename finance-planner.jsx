import { useState } from "react";
import NewTaxCalculator from "./new-tax-calculator";
import OldTaxCalculator from "./old-tax-calculator";
import SIPCalculator from "./sip-calculator";
import SWPCalculator from "./swp-calculator";
import LoanCalculator from "./loan-calculator";
import ReturnsCalculator from "./returns-calculator";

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
