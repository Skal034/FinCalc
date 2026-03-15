// ─────────────────────────────────────────────────────────────────────────────
// FINANCIAL DASHBOARD  •  Salary comparison · Investments · Loans
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useIsMobile } from "./use-mobile";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import { calcNewTax } from "./new-tax-calculator";
import { calcOldTax }  from "./old-tax-calculator";
import { calcSIP, FUND_CATEGORIES } from "./sip-calculator";
import { calcSWP }     from "./swp-calculator";
import { calcEMI }     from "./loan-calculator";
import {
  cur, lakh,
  BAR_RADIUS, AXIS_TICK,
  Card, SectionTitle,
  CalcHeader, ChartTooltip,
  FloatingCalculator,
} from "./shared-ui";
import AIInsightsCard from "./ai-insights";

// ── Theme ────────────────────────────────────────────────────────────────────
const DASH_GRAD = "linear-gradient(135deg, #7c3aed 0%, #4f46e5 50%, #06b6d4 100%)";
const ACCENT    = "#7c3aed";
const NEW_GRAD  = "linear-gradient(135deg, #0ea5e9 0%, #06b6d4 100%)";
const NEW_ACC   = "#0ea5e9";
const OLD_GRAD  = "linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)";
const OLD_ACC   = "#8b5cf6";
const C_GRN     = "#10b981";
const C_RED     = "#ef4444";
const C_AMB     = "#f59e0b";
const C_BLUE    = "#38bdf8";

// ── Icons ────────────────────────────────────────────────────────────────────
const GRID_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" width="28" height="28">
    <rect x="3" y="3"  width="7" height="7" rx="1.5"/>
    <rect x="14" y="3" width="7" height="7" rx="1.5"/>
    <rect x="3" y="14" width="7" height="7" rx="1.5"/>
    <rect x="14" y="14" width="7" height="7" rx="1.5"/>
  </svg>
);

// ── Small helpers ────────────────────────────────────────────────────────────

/** Red "Remove" pill */
function RemovePill({ onClick }) {
  return (
    <button onClick={e => { e.stopPropagation(); onClick(); }} style={{
      background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)",
      borderRadius: 6, padding: "4px 9px", cursor: "pointer",
      color: "#ef4444", fontSize: 11, fontWeight: 700, flexShrink: 0, lineHeight: 1,
    }}>✕</button>
  );
}

/** Coloured "View" pill */
function EditPill({ onClick, grad }) {
  return (
    <button onClick={e => { e.stopPropagation(); onClick(); }} style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      background: grad, border: "none", borderRadius: 8,
      padding: "4px 9px", cursor: "pointer",
      color: "#fff", fontSize: 13, fontWeight: 700,
      flexShrink: 0, lineHeight: 1,
    }}>👁</button>
  );
}

/** Section label that sits above a block of cards */
function BlockLabel({ children }) {
  return (
    <div style={{
      fontSize: 11, fontWeight: 700, letterSpacing: 0.8,
      textTransform: "uppercase", color: "var(--text-muted)",
      margin: "28px 0 14px",
    }}>{children}</div>
  );
}

/** Thin key-value row inside a card */
function KVRow({ label, value, col, first }) {
  return (
    <div style={{
      display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "7px 0",
      borderTop: first ? "none" : "1px solid var(--row-border)",
    }}>
      <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>{label}</span>
      <span style={{ color: col || "var(--text-primary)", fontWeight: 700, fontSize: 12 }}>{value}</span>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// DASHBOARD HERO CARD — exported so LandingPage can embed it
// ══════════════════════════════════════════════════════════════════════════════
export function DashboardHeroCard({ onNavigate, newTaxState, oldTaxState }) {
  const [hovered, setHovered] = useState(false);
  const isMobile = useIsMobile();

  const newR = useMemo(() => calcNewTax(newTaxState), [newTaxState]);
  const oldR = useMemo(() => calcOldTax(oldTaxState),  [oldTaxState]);

  const newWins     = newR.monthly.finalInHand >= oldR.monthly.finalInHand;
  const diff        = Math.abs(newR.monthly.finalInHand - oldR.monthly.finalInHand);
  const winnerLabel = newWins ? "New Tax Regime" : "Old Tax Regime";
  const winnerAcc   = newWins ? NEW_ACC : OLD_ACC;

  const ICON_SM = (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" width="26" height="26">
      <rect x="3" y="3"  width="7" height="7" rx="1.5"/>
      <rect x="14" y="3" width="7" height="7" rx="1.5"/>
      <rect x="3" y="14" width="7" height="7" rx="1.5"/>
      <rect x="14" y="14" width="7" height="7" rx="1.5"/>
    </svg>
  );

  return (
    <div
      onClick={() => onNavigate("dashboard")}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background:   hovered ? "var(--card-bg-hover)" : "var(--card-bg)",
        border:       `1.5px solid ${hovered ? "var(--card-border-hover)" : "var(--card-border)"}`,
        borderRadius: 20,
        padding:      isMobile ? "24px 20px" : "28px 32px",
        transition:   "all 0.25s cubic-bezier(.4,0,.2,1)",
        transform:    hovered ? "translateY(-4px)" : "translateY(0)",
        boxShadow:    hovered ? "0 20px 48px rgba(124,58,237,0.3)" : "0 2px 12px rgba(0,0,0,0.2)",
        cursor:       "pointer",
        position:     "relative", overflow: "hidden",
        display:      "flex",
        flexDirection: isMobile ? "column" : "row",
        alignItems:   isMobile ? "flex-start" : "center",
        justifyContent: "space-between",
        gap: 24,
      }}
    >
      {/* Background orb */}
      <div style={{
        position: "absolute", top: -60, right: -60, width: 240, height: 240,
        background: DASH_GRAD, borderRadius: "50%",
        opacity: hovered ? 0.18 : 0.09, filter: "blur(48px)",
        transition: "opacity 0.3s", pointerEvents: "none",
      }} />

      {/* Left content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Title row */}
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 14 }}>
          <div style={{
            width: 54, height: 54, borderRadius: 14, background: DASH_GRAD,
            display: "flex", alignItems: "center", justifyContent: "center", color: "#fff",
            boxShadow: "0 8px 24px rgba(124,58,237,0.4)",
            transition: "transform 0.25s",
            transform: hovered ? "scale(1.08)" : "scale(1)", flexShrink: 0,
          }}>{ICON_SM}</div>
          <div>
            <h2 style={{ margin: 0, color: "var(--text-primary)", fontSize: "1.2rem", fontWeight: 800, lineHeight: 1.2 }}>
              Financial Dashboard
            </h2>
            <div style={{
              background: DASH_GRAD, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
              fontWeight: 700, fontSize: "0.9rem",
            }}>Complete financial overview</div>
          </div>
        </div>

        <p style={{
          color: "var(--text-secondary)", fontSize: "0.88rem",
          lineHeight: 1.65, margin: "0 0 18px", maxWidth: 540,
        }}>
          Tax regime comparison with winner recommendation, SIP &amp; SWP investment projections,
          and live loan tracking — all in one place.
        </p>
      </div>

      {/* CTA button */}
      <div style={{
        display: "inline-flex", alignItems: "center", gap: 8,
        background: DASH_GRAD, borderRadius: 12, padding: "13px 26px",
        flexShrink: 0,
        boxShadow: "0 4px 16px rgba(124,58,237,0.4)",
        transition: "transform 0.2s",
        transform: hovered ? "scale(1.04)" : "scale(1)",
        alignSelf: isMobile ? "stretch" : "auto",
        justifyContent: "center",
      }}>
        <span style={{ color: "#fff", fontSize: 13, fontWeight: 700, whiteSpace: "nowrap" }}>
          Open Dashboard →
        </span>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// REGIME CARD — one column in the side-by-side tax comparison
// ══════════════════════════════════════════════════════════════════════════════
function RegimeCard({ label, r, grad, acc, wins, onEdit, onRemove }) {
  return (
    <Card style={{ position: "relative", overflow: "hidden" }}>
      {/* Card header */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <div style={{
          width: 30, height: 30, borderRadius: 8, background: grad,
          display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
        }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" width="15" height="15">
            <rect x="2" y="5" width="20" height="16" rx="2"/>
            <path d="M8 9h8M8 13h8"/>
          </svg>
        </div>
        <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 14, flex: 1 }}>{label}</span>
        <div style={{ display: "flex", gap: 6 }}>
          {onEdit && <EditPill onClick={onEdit} grad={grad} />}
          {onRemove && <RemovePill onClick={onRemove} />}
        </div>
      </div>

      {/* Hero: monthly in-hand */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>
          Monthly In-Hand
        </div>
        <div style={{ color: C_GRN, fontWeight: 900, fontSize: 30, lineHeight: 1 }}>
          {lakh(r.monthly.finalInHand)}
        </div>
        <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 3 }}>
          Annual: {lakh(r.finalInHand)}
        </div>
      </div>

      {/* 4-stat mini grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 16 }}>
        {[
          { label: r.mode==="basic" ? "Annual Gross" : "Total CTC", val: lakh(r.base),            col: C_AMB  },
          { label: "Total Tax",        val: lakh(r.totalTax),       col: C_RED  },
          { label: "Taxable Income",   val: lakh(r.taxableIncome),  col: acc    },
          { label: "Total Deductions", val: lakh(r.totalExempt),    col: C_BLUE },
        ].map(({ label: lbl, val, col }) => (
          <div key={lbl} style={{
            background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)",
            borderRadius: 8, padding: "8px 10px",
          }}>
            <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 600, marginBottom: 3 }}>{lbl}</div>
            <div style={{ color: col, fontWeight: 700, fontSize: 13 }}>{val}</div>
          </div>
        ))}
      </div>      {/* Retirement contributions */}
      {(r.empEPF > 0 || r.empPF > 0 || (r.empNPS ?? 0) > 0) && (<>
        <div style={{ height:1, background:"var(--row-border)", margin:"4px 0 10px" }} />
        <div style={{ color:"var(--text-muted)", fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:0.5, marginBottom:8 }}>Monthly Contributions</div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:6 }}>
          {[
            {label:"Employer EPF", val:r.empEPF/12},
            {label:"Employee PF",  val:r.empPF/12},
            {label:"Employer NPS", val:(r.empNPS??0)/12},
          ].filter(x=>x.val>0).map(({label,val})=>(
            <div key={label} style={{ background:"var(--card-bg-subtle)", border:"1px solid var(--row-border)", borderRadius:8, padding:"7px 9px" }}>
              <div style={{ color:"var(--text-muted)", fontSize:9, fontWeight:600, marginBottom:2 }}>{label}</div>
              <div style={{ color:C_BLUE, fontWeight:700, fontSize:12 }}>{cur(val)}</div>
            </div>
          ))}
        </div>
      </>)}    </Card>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// INSTANCE CARDS — SIP, SWP, Loan
// ══════════════════════════════════════════════════════════════════════════════
function SIPCard({ item, onRemove, onView }) {
  const r   = useMemo(() => calcSIP(item), [item]);
  const cat = FUND_CATEGORIES.find(c => c.value === (item.category ?? "index"));
  return (
    <div style={{ width: 270, flexShrink: 0 }}>
      <Card style={{ height: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <div style={{ width: 26, height: 26, borderRadius: 7, flexShrink: 0, background: "linear-gradient(135deg,#10b981,#059669)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" width="13" height="13"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</div>
              {cat && <span style={{ background: cat.riskCol + "22", color: cat.riskCol, fontSize: 9, fontWeight: 700, padding: "1px 7px", borderRadius: 999, display: "inline-block", marginTop: 2 }}>{cat.label}</span>}
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            {onView && <EditPill onClick={onView} grad="linear-gradient(135deg,#10b981,#059669)" />}
            <RemovePill onClick={onRemove} />
          </div>
        </div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>Projected Corpus</div>
          <div style={{ color: C_GRN, fontWeight: 900, fontSize: 26, lineHeight: 1 }}>{lakh(r.finalValue)}</div>
          <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 3 }}>after {item.years} years</div>
        </div>
        <KVRow first label="Monthly SIP"   value={cur(item.monthlySIP)} />
        <KVRow       label="Total Invested" value={lakh(r.totalInvested)} />
        <KVRow       label="Total Gain"     value={lakh(r.totalGain)} col={C_GRN} />
        <KVRow       label="Return Rate"    value={`${item.returnRate}% p.a.`} />
      </Card>
    </div>
  );
}

function SWPCard({ item, onRemove, onView }) {
  const r = useMemo(() => calcSWP(item), [item]);
  const healthy = r.finalValue > 0;
  return (
    <div style={{ width: 270, flexShrink: 0 }}>
      <Card style={{ height: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <div style={{ width: 26, height: 26, borderRadius: 7, flexShrink: 0, background: "linear-gradient(135deg,#f59e0b,#f97316)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" width="13" height="13"><rect x="2" y="5" width="20" height="16" rx="2"/><path d="M2 10h20"/></svg>
            </div>
            <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</span>
          </div>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            {onView && <EditPill onClick={onView} grad="linear-gradient(135deg,#f59e0b,#f97316)" />}
            <RemovePill onClick={onRemove} />
          </div>
        </div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>Final Corpus</div>
          <div style={{ color: healthy ? C_GRN : C_RED, fontWeight: 900, fontSize: 26, lineHeight: 1 }}>{lakh(r.finalValue)}</div>
          <div style={{ color: healthy ? C_GRN : C_RED, fontSize: 11, marginTop: 3, fontWeight: 600 }}>
            {r.depletionYear ? `⚠ Depletes Yr ${r.depletionYear}` : `✓ Survives ${item.years} yrs`}
          </div>
        </div>
        <KVRow first label="Starting Corpus"   value={lakh(item.lumpsum)} />
        <KVRow       label="Monthly Withdrawal" value={cur(item.monthlyWithdrawal)} />
        <KVRow       label="Total Withdrawn"    value={lakh(r.totalWithdrawn)} col={C_AMB} />
        <KVRow       label="Return Rate"        value={`${item.returnRate}% p.a.`} />
      </Card>
    </div>
  );
}

function LoanCard({ item, onRemove, onView }) {
  const r = useMemo(() => calcEMI(item), [item]);
  return (
    <div style={{ width: 270, flexShrink: 0 }}>
      <Card style={{ height: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <div style={{ width: 26, height: 26, borderRadius: 7, flexShrink: 0, background: "linear-gradient(135deg,#ef4444,#f43f5e)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" width="13" height="13"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
            </div>
            <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</span>
          </div>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            {onView && <EditPill onClick={onView} grad="linear-gradient(135deg,#ef4444,#f43f5e)" />}
            <RemovePill onClick={onRemove} />
          </div>
        </div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>Monthly EMI</div>
          <div style={{ color: C_RED, fontWeight: 900, fontSize: 26, lineHeight: 1 }}>{r.emi > 0 ? cur(r.emi) : "—"}</div>
          <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 3 }}>{item.years} yr loan · {item.annualRate}% p.a.</div>
        </div>
        <KVRow first label="Loan Amount"    value={lakh(item.loanAmount)} />
        <KVRow       label="Total Interest" value={r.totalInterest > 0 ? lakh(r.totalInterest) : "—"} col={C_AMB} />
        <KVRow       label="Total Paid"     value={r.totalPaid > 0 ? lakh(r.totalPaid) : "—"} />
        <KVRow       label="Paid Off By"    value={r.paidOffMonth || "—"} col={C_GRN} />
      </Card>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// BUDGET SUMMARY CARD  •  Monthly / Yearly toggle
// ══════════════════════════════════════════════════════════════════════════════
function BudgetSummaryCard({ newR, oldR, sipItems, swpItems, loanItems, expenseItems, yearlyExpenses = [], epfMonthly = 0, onExpensesChange, onYearlyExpensesChange }) {
  const [view, setView]               = useState("monthly");
  const [labelInput, setLabelInput]   = useState("");
  const [rawAmt,     setRawAmt]       = useState("");
  const [yLabelInput, setYLabelInput] = useState("");
  const [yRawAmt,    setYRawAmt]      = useState("");
  const [addAsInvest,  setAddAsInvest]  = useState(false);
  const [yAddAsInvest, setYAddAsInvest] = useState(false);

  const isYearly = view === "yearly";

  // ── Salary source ──────────────────────────────────────────────────────────
  const salarySource = (newR && oldR)
    ? (newR.monthly.finalInHand >= oldR.monthly.finalInHand
      ? { amount: newR.monthly.finalInHand, label: "Salary · New Regime" }
      : { amount: oldR.monthly.finalInHand, label: "Salary · Old Regime" })
    : newR ? { amount: newR.monthly.finalInHand, label: "Salary · New Regime" }
    : oldR ? { amount: oldR.monthly.finalInHand, label: "Salary · Old Regime" }
    : null;

  // ── Monthly base figures ───────────────────────────────────────────────────
  const swpMonthly   = swpItems.reduce((s, item) => s + item.monthlyWithdrawal, 0);
  const mEmi         = useMemo(() => loanItems.reduce((s, item) => s + calcEMI(item).emi, 0), [loanItems]);
  const mSip         = sipItems.reduce((s, item) => s + item.monthlySIP, 0);
  const mInvest         = expenseItems.reduce((s, e) => s + (e.isInvestment ? (e.amount || 0) : 0), 0);
  const mLiving         = expenseItems.reduce((s, e) => s + (e.amount || 0), 0);
  const mNonInvest      = mLiving - mInvest;
  const mInvestCount    = expenseItems.filter(e => e.isInvestment).length;
  const mNonInvestCount = expenseItems.length - mInvestCount;
  const oneTimeTotal    = yearlyExpenses.reduce((s, e) => s + (e.amount || 0), 0);
  const yInvest         = yearlyExpenses.reduce((s, e) => s + (e.isInvestment ? (e.amount || 0) : 0), 0);
  const yNonInvest      = oneTimeTotal - yInvest;
  const yInvestCount    = yearlyExpenses.filter(e => e.isInvestment).length;
  const yNonInvestCount = yearlyExpenses.length - yInvestCount;

  // ── Scale by view — all recurring amounts × mult, one-time added for yearly ─
  const mult        = isYearly ? 12 : 1;
  const totalInflow = ((salarySource?.amount ?? 0) + swpMonthly + epfMonthly) * mult;
  const totalOutflow = (mEmi + mSip + epfMonthly + mLiving) * mult + (isYearly ? oneTimeTotal : 0);
  const netSurplus  = totalInflow - totalOutflow;
  const hasSurplus  = netSurplus >= 0;

  // ── Ratio chips — fully loaded (one-time factored into yearly rates) ───────
  const savingsRate = totalInflow > 0 ? (netSurplus / totalInflow) * 100 : null;
  const dtiRatio    = totalInflow > 0 && mEmi > 0 ? (mEmi * mult / totalInflow) * 100 : null;
  const totalInvestments = (mSip + epfMonthly + mInvest) * mult + (isYearly ? yInvest : 0);
  const investRate  = totalInflow > 0 && totalInvestments > 0
    ? (totalInvestments / totalInflow) * 100 : null;

  // ── Allocation bar ─────────────────────────────────────────────────────────
  const surplusSeg = Math.max(0, netSurplus);
  const xInvest    = mInvest * mult + (isYearly ? yInvest : 0);
  const barSegs = totalInflow > 0 ? [
    mEmi * mult       > 0 && { key: "EMIs",        pct: (mEmi * mult)       / totalInflow, col: C_RED     },
    mSip * mult       > 0 && { key: "SIPs",        pct: (mSip * mult)       / totalInflow, col: "#6366f1" },
    epfMonthly * mult > 0 && { key: "EPF",         pct: (epfMonthly * mult) / totalInflow, col: "#0d9488" },
    xInvest           > 0 && { key: "Investments", pct: xInvest             / totalInflow, col: "#a855f7" },
    mNonInvest * mult > 0 && { key: "Expenses",    pct: (mNonInvest * mult) / totalInflow, col: C_AMB     },
    (isYearly ? yNonInvest : 0) > 0 && { key: "One-time",    pct: yNonInvest / totalInflow, col: "#ec4899" },
    surplusSeg        > 0 && { key: "Surplus",     pct: surplusSeg          / totalInflow, col: C_GRN     },
  ].filter(Boolean) : [];

  // ── Add handlers ───────────────────────────────────────────────────────────
  const addExpense = () => {
    const amt = parseFloat(rawAmt);
    if (!labelInput.trim() || !amt || amt <= 0) return;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    onExpensesChange([...expenseItems, { id, label: labelInput.trim(), amount: amt, isInvestment: addAsInvest }]);
    setLabelInput(""); setRawAmt(""); setAddAsInvest(false);
  };

  const addYearlyExpense = () => {
    const amt = parseFloat(yRawAmt);
    if (!yLabelInput.trim() || !amt || amt <= 0) return;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    onYearlyExpensesChange([...yearlyExpenses, { id, label: yLabelInput.trim(), amount: amt, isInvestment: yAddAsInvest }]);
    setYLabelInput(""); setYRawAmt(""); setYAddAsInvest(false);
  };

  return (
    <Card style={{ marginBottom: 8 }}>
      {/* Header with toggle */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18, flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 32, height: 32, borderRadius: 9, background: DASH_GRAD, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, flexShrink: 0 }}>📊</div>
          <span style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 15 }}>
            {isYearly ? "Yearly" : "Monthly"} Budget Summary
          </span>
        </div>
        {/* Monthly / Yearly pill toggle */}
        <div style={{ display: "flex", background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: 10, padding: 3, gap: 2 }}>
          {["monthly", "yearly"].map(v => (
            <button key={v} onClick={() => setView(v)} style={{
              padding: "5px 14px", borderRadius: 8, border: "none", cursor: "pointer",
              fontWeight: 700, fontSize: 12,
              background: view === v ? DASH_GRAD : "transparent",
              color: view === v ? "#fff" : "var(--text-muted)",
              transition: "all 0.2s",
            }}>
              {v === "monthly" ? "📅 Monthly" : "📆 Yearly"}
            </button>
          ))}
        </div>
      </div>

      {/* Hero surplus + ratio chips */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start", marginBottom: 20 }}>
        <div style={{ minWidth: 160 }}>
          <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>
            Net {isYearly ? "Yearly" : "Monthly"} {hasSurplus ? "Surplus" : "Deficit"}
          </div>
          <div style={{ color: hasSurplus ? C_GRN : C_RED, fontWeight: 900, fontSize: 30, lineHeight: 1, marginBottom: 4 }}>
            {hasSurplus ? "+" : "−"}{lakh(Math.abs(netSurplus))}
          </div>
          <div style={{ color: "var(--text-muted)", fontSize: 11 }}>
            In {lakh(totalInflow)} · Out {lakh(totalOutflow)}
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {savingsRate !== null && (
            <div style={{ background: "var(--card-bg-subtle)", border: `1px solid ${savingsRate >= 20 ? C_GRN + "44" : savingsRate >= 10 ? C_AMB + "44" : C_RED + "44"}`, borderRadius: 10, padding: "7px 13px", textAlign: "center" }}>
              <div style={{ color: "var(--text-muted)", fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 }}>Savings Rate</div>
              <div style={{ color: savingsRate >= 20 ? C_GRN : savingsRate >= 10 ? C_AMB : C_RED, fontWeight: 800, fontSize: 16 }}>{savingsRate.toFixed(1)}%</div>
            </div>
          )}
          {dtiRatio !== null && (
            <div style={{ background: "var(--card-bg-subtle)", border: `1px solid ${dtiRatio <= 30 ? C_GRN + "44" : dtiRatio <= 40 ? C_AMB + "44" : C_RED + "44"}`, borderRadius: 10, padding: "7px 13px", textAlign: "center" }}>
              <div style={{ color: "var(--text-muted)", fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 }}>Debt / Income</div>
              <div style={{ color: dtiRatio <= 30 ? C_GRN : dtiRatio <= 40 ? C_AMB : C_RED, fontWeight: 800, fontSize: 16 }}>{dtiRatio.toFixed(1)}%</div>
            </div>
          )}
          {investRate !== null && (
            <div style={{ background: "var(--card-bg-subtle)", border: `1px solid ${investRate >= 15 ? C_GRN + "44" : C_AMB + "44"}`, borderRadius: 10, padding: "7px 13px", textAlign: "center" }}>
              <div style={{ color: "var(--text-muted)", fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 }}>Investment Rate</div>
              <div style={{ color: investRate >= 15 ? C_GRN : C_AMB, fontWeight: 800, fontSize: 16 }}>{investRate.toFixed(1)}%</div>
            </div>
          )}
        </div>
      </div>

      {/* Allocation bar */}
      {barSegs.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", height: 10, borderRadius: 999, overflow: "hidden", gap: 2 }}>
            {barSegs.map(s => (
              <div key={s.key} style={{ width: `${(s.pct * 100).toFixed(2)}%`, background: s.col, transition: "width 0.4s" }} />
            ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", marginTop: 7 }}>
            {barSegs.map(s => (
              <span key={s.key} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10, color: "var(--text-muted)" }}>
                <span style={{ width: 7, height: 7, borderRadius: "50%", background: s.col, display: "inline-block", flexShrink: 0 }} />
                {s.key} {(s.pct * 100).toFixed(0)}%
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Inflow / Outflow grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 24px", marginBottom: 20 }}>
        {/* Inflows */}
        <div>
          <div style={{ color: C_GRN, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
            ↑ Inflows{isYearly ? " (Annual)" : ""}
          </div>
          {salarySource
            ? <KVRow first label={salarySource.label} value={lakh(salarySource.amount * mult)} col={C_GRN} />
            : <div style={{ color: "var(--text-faint)", fontSize: 11, fontStyle: "italic", padding: "4px 0 6px" }}>No salary saved yet</div>
          }
          {epfMonthly > 0 && <KVRow label="EPF (Emp + Employer)" value={lakh(epfMonthly * mult)} col="#0d9488" />}
          {swpMonthly > 0 && <KVRow label={`SWP ×${swpItems.length}`} value={lakh(swpMonthly * mult)} col={C_GRN} />}
          <div style={{ borderTop: "1.5px solid var(--row-border)", marginTop: 6, paddingTop: 6, display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "var(--text-primary)", fontSize: 12, fontWeight: 800 }}>Total</span>
            <span style={{ color: C_GRN, fontSize: 13, fontWeight: 900 }}>{lakh(totalInflow)}</span>
          </div>
        </div>
        {/* Outflows */}
        <div>
          <div style={{ color: C_RED, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
            ↓ Outflows{isYearly ? " (Annual)" : ""}
          </div>
          {mEmi > 0            && <KVRow first                                                                                                                          label={`EMI ×${loanItems.length}`}              value={lakh(mEmi * mult)}       col={C_RED}     />}
          {mSip > 0            && <KVRow first={mEmi === 0}                                                                                                           label={`SIP ×${sipItems.length}`}               value={lakh(mSip * mult)}       col="#6366f1"   />}
          {epfMonthly > 0      && <KVRow first={mEmi === 0 && mSip === 0}                                                                                             label="EPF Investment"                          value={lakh(epfMonthly * mult)} col="#0d9488"   />}
          {mInvest > 0         && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0}                                                                         label={`Investments ×${mInvestCount}`}          value={lakh(mInvest * mult)}    col="#a855f7"   />}
          {mNonInvest > 0      && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0 && mInvest === 0}                                                        label={`Expenses ×${mNonInvestCount}`}          value={lakh(mNonInvest * mult)} col={C_AMB}     />}
          {isYearly && yInvest > 0    && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0 && mInvest === 0 && mNonInvest === 0}                             label={`One-time Invst. ×${yInvestCount}`}      value={lakh(yInvest)}           col="#a855f7"   />}
          {isYearly && yNonInvest > 0 && <KVRow first={mEmi === 0 && mSip === 0 && epfMonthly === 0 && mInvest === 0 && mNonInvest === 0 && yInvest === 0}            label={`One-time ×${yNonInvestCount}`}          value={lakh(yNonInvest)}        col="#ec4899"   />}
          {mEmi === 0 && mSip === 0 && epfMonthly === 0 && mInvest === 0 && mNonInvest === 0 && (!isYearly || (yInvest === 0 && yNonInvest === 0)) && (
            <div style={{ color: "var(--text-faint)", fontSize: 11, fontStyle: "italic", padding: "4px 0 6px" }}>No outflows yet</div>
          )}
          <div style={{ borderTop: "1.5px solid var(--row-border)", marginTop: 6, paddingTop: 6, display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "var(--text-primary)", fontSize: 12, fontWeight: 800 }}>Total</span>
            <span style={{ color: C_RED, fontSize: 13, fontWeight: 900 }}>{lakh(totalOutflow)}</span>
          </div>
        </div>
      </div>

      {/* Expenses section — Monthly recurring OR Yearly one-time */}
      {!isYearly ? (
        <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 16 }}>
          <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 12 }}>
            Monthly Living Expenses
          </div>
          {expenseItems.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 12 }}>
              {expenseItems.map(e => (
                <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: 8, padding: "6px 10px" }}>
                  <span style={{ flex: 1, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.label}</span>
                  <button onClick={() => onExpensesChange(expenseItems.map(x => x.id === e.id ? { ...x, isInvestment: !x.isInvestment } : x))} title={e.isInvestment ? "Marked as investment — click to unmark" : "Mark as investment"} style={{ flexShrink: 0, padding: "3px 8px", border: `1px solid ${e.isInvestment ? "rgba(168,85,247,0.35)" : "var(--row-border)"}`, borderRadius: 6, cursor: "pointer", fontSize: 10, fontWeight: 700, background: e.isInvestment ? "rgba(168,85,247,0.12)" : "transparent", color: e.isInvestment ? "#a855f7" : "var(--text-muted)", lineHeight: 1 }}>📈</button>
                  <span style={{ color: e.isInvestment ? "#a855f7" : C_AMB, fontSize: 12, fontWeight: 700, flexShrink: 0 }}>{cur(e.amount)}</span>
                  <RemovePill onClick={() => onExpensesChange(expenseItems.filter(x => x.id !== e.id))} />
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              value={labelInput}
              onChange={e => setLabelInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && addExpense()}
              placeholder="e.g. Rent, Groceries"
              style={{ flex: "2 1 120px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, padding: "8px 10px", outline: "none" }}
            />
            <input
              value={rawAmt}
              onChange={e => setRawAmt(e.target.value.replace(/[^0-9]/g, ""))}
              onKeyDown={e => e.key === "Enter" && addExpense()}
              placeholder="₹ Amount"
              inputMode="numeric"
              style={{ flex: "1 1 90px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, padding: "8px 10px", outline: "none" }}
            />
            <button onClick={() => setAddAsInvest(p => !p)} title={addAsInvest ? "Will be added as investment" : "Click to mark as investment"} style={{ flexShrink: 0, padding: "8px 12px", border: `1px solid ${addAsInvest ? "rgba(168,85,247,0.35)" : "var(--input-border)"}`, borderRadius: 8, cursor: "pointer", fontWeight: 700, fontSize: 11, background: addAsInvest ? "rgba(168,85,247,0.12)" : "var(--input-bg)", color: addAsInvest ? "#a855f7" : "var(--text-muted)" }}>📈 Invest</button>
            <button
              onClick={addExpense}
              style={{ flexShrink: 0, background: DASH_GRAD, border: "none", borderRadius: 8, padding: "8px 16px", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
            >+ Add</button>
          </div>
        </div>
      ) : (
        <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 16 }}>
          <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 }}>
            One-time Yearly Expenses
          </div>
          <div style={{ color: "var(--text-secondary)", fontSize: 11, marginBottom: 12, lineHeight: 1.5 }}>
            Non-recurring annual costs: insurance premiums, vacations, car service, etc.
          </div>
          {yearlyExpenses.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 12 }}>
              {yearlyExpenses.map(e => (
                <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)", borderRadius: 8, padding: "6px 10px" }}>
                  <span style={{ flex: 1, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.label}</span>
                  <button onClick={() => onYearlyExpensesChange(yearlyExpenses.map(x => x.id === e.id ? { ...x, isInvestment: !x.isInvestment } : x))} title={e.isInvestment ? "Marked as investment — click to unmark" : "Mark as investment"} style={{ flexShrink: 0, padding: "3px 8px", border: `1px solid ${e.isInvestment ? "rgba(168,85,247,0.35)" : "var(--row-border)"}`, borderRadius: 6, cursor: "pointer", fontSize: 10, fontWeight: 700, background: e.isInvestment ? "rgba(168,85,247,0.12)" : "transparent", color: e.isInvestment ? "#a855f7" : "var(--text-muted)", lineHeight: 1 }}>📈</button>
                  <span style={{ color: e.isInvestment ? "#a855f7" : "#ec4899", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>{cur(e.amount)}</span>
                  <RemovePill onClick={() => onYearlyExpensesChange(yearlyExpenses.filter(x => x.id !== e.id))} />
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              value={yLabelInput}
              onChange={e => setYLabelInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && addYearlyExpense()}
              placeholder="e.g. Car Insurance, Vacation"
              style={{ flex: "2 1 120px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, padding: "8px 10px", outline: "none" }}
            />
            <input
              value={yRawAmt}
              onChange={e => setYRawAmt(e.target.value.replace(/[^0-9]/g, ""))}
              onKeyDown={e => e.key === "Enter" && addYearlyExpense()}
              placeholder="₹ Amount"
              inputMode="numeric"
              style={{ flex: "1 1 90px", background: "var(--input-bg)", border: "1.5px solid var(--input-border)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, fontWeight: 600, padding: "8px 10px", outline: "none" }}
            />
            <button onClick={() => setYAddAsInvest(p => !p)} title={yAddAsInvest ? "Will be added as investment" : "Click to mark as investment"} style={{ flexShrink: 0, padding: "8px 12px", border: `1px solid ${yAddAsInvest ? "rgba(168,85,247,0.35)" : "var(--input-border)"}`, borderRadius: 8, cursor: "pointer", fontWeight: 700, fontSize: 11, background: yAddAsInvest ? "rgba(168,85,247,0.12)" : "var(--input-bg)", color: yAddAsInvest ? "#a855f7" : "var(--text-muted)" }}>📈 Invest</button>
            <button
              onClick={addYearlyExpense}
              style={{ flexShrink: 0, background: "linear-gradient(135deg,#ec4899,#a855f7)", border: "none", borderRadius: 8, padding: "8px 16px", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
            >+ Add</button>
          </div>
        </div>
      )}
    </Card>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN DASHBOARD PAGE
// ══════════════════════════════════════════════════════════════════════════════
export default function Dashboard({ dashboardState, setDashboardState, font = "'Inter', sans-serif", onEditNewTax, onEditOldTax, onViewSip, onViewSwp, onViewLoan }) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  const { newTax, oldTax, sip: sipItems, swp: swpItems, loan: loanItems, expenses: expenseItems = [], yearlyExpenses = [] } = dashboardState;

  const removeNewTax = () => setDashboardState(p => ({ ...p, newTax: null }));
  const removeOldTax = () => setDashboardState(p => ({ ...p, oldTax: null }));
  const removeSip    = id => setDashboardState(p => ({ ...p, sip:  p.sip.filter(i => i.id !== id) }));
  const removeSwp    = id => setDashboardState(p => ({ ...p, swp:  p.swp.filter(i => i.id !== id) }));
  const removeLoan   = id => setDashboardState(p => ({ ...p, loan: p.loan.filter(i => i.id !== id) }));

  const hasTax     = !!(newTax || oldTax);
  const isEmpty    = !hasTax && !sipItems.length && !swpItems.length && !loanItems.length && !expenseItems.length;
  const totalCount = (newTax ? 1 : 0) + (oldTax ? 1 : 0) + sipItems.length + swpItems.length + loanItems.length;

  // Tax calculations — only if saved instances exist
  const newR = useMemo(() => newTax ? calcNewTax(newTax) : null, [newTax]);
  const oldR = useMemo(() => oldTax ? calcOldTax(oldTax) : null,  [oldTax]);

  // EPF: use the winning (or only available) regime's data
  const epfMonthly = useMemo(() => {
    const winner = (newR && oldR)
      ? (newR.monthly.finalInHand >= oldR.monthly.finalInHand ? newR : oldR)
      : (newR || oldR);
    if (!winner) return 0;
    return Math.round((winner.empEPF + winner.empPF) / 12);
  }, [newR, oldR]);

  const bothTax     = !!(newR && oldR);
  const newWins     = bothTax ? newR.monthly.finalInHand >= oldR.monthly.finalInHand : null;
  const monthlyDiff = bothTax ? Math.abs(newR.monthly.finalInHand - oldR.monthly.finalInHand) : 0;
  const winnerLabel = newWins === null ? (newR ? "New Tax Regime" : "Old Tax Regime") : newWins ? "New Tax Regime" : "Old Tax Regime";
  const winnerAcc   = newWins !== false ? NEW_ACC : OLD_ACC;
  const winnerGrad  = newWins !== false ? NEW_GRAD : OLD_GRAD;

  const headerStats = [
    ["Saved Items", String(totalCount), ACCENT],
    ...(bothTax ? [["Better Regime", winnerLabel, winnerAcc]] : []),
    ...(bothTax && monthlyDiff > 0 ? [["Monthly Savings", lakh(monthlyDiff), C_GRN]] : []),
  ].slice(0, 3);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--app-bg)", fontFamily: font, color: "var(--text-primary)" }}>

      <CalcHeader
        icon={GRID_ICON}
        title="Dashboard"
        subtitle=""
        grad={DASH_GRAD}
      />

      <div style={{ maxWidth: 1060, margin: "0 auto", padding: isMobile ? "16px 16px 60px" : "22px 24px 68px", flex: 1, width: "100%" }}>

        {isEmpty ? (
          /* ────────── EMPTY STATE ────────── */
          <div style={{ textAlign: "center", padding: "60px 24px" }}>
            <div style={{ fontSize: 56, marginBottom: 16 }}>📋</div>
            <div style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 22, marginBottom: 10 }}>Your dashboard is empty</div>
            <div style={{ color: "var(--text-secondary)", fontSize: 15, lineHeight: 1.6, maxWidth: 460, margin: "0 auto 28px" }}>
              Open any calculator, configure your scenario, then click <strong style={{ color: "var(--text-primary)" }}>📌 Add to Dashboard</strong> to save it here.
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
              {[
                ["new-tax", "Salary — New Regime", "linear-gradient(135deg,#0ea5e9,#06b6d4)"],
                ["old-tax", "Salary — Old Regime", "linear-gradient(135deg,#6366f1,#8b5cf6)"],
                ["sip",     "SIP Investment",       "linear-gradient(135deg,#10b981,#059669)"],
                ["swp",     "SWP Withdrawal",       "linear-gradient(135deg,#f59e0b,#f97316)"],
                ["loan",    "Loan & EMI",            "linear-gradient(135deg,#ef4444,#f43f5e)"],
              ].map(([id, label, grad]) => (
                <button key={id} onClick={() => navigate(`/${id}`)} style={{ padding: "10px 22px", borderRadius: 10, border: "none", background: grad, color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
                  {label} →
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <BudgetSummaryCard
              newR={newR}
              oldR={oldR}
              sipItems={sipItems}
              swpItems={swpItems}
              loanItems={loanItems}
              expenseItems={expenseItems}
              yearlyExpenses={yearlyExpenses}
              epfMonthly={epfMonthly}
              onExpensesChange={newExpenses => setDashboardState(p => ({ ...p, expenses: newExpenses }))}
              onYearlyExpensesChange={newYearly => setDashboardState(p => ({ ...p, yearlyExpenses: newYearly }))}
            />
            <AIInsightsCard
              newR={newR}
              oldR={oldR}
              sipItems={sipItems}
              swpItems={swpItems}
              loanItems={loanItems}
              expenseItems={expenseItems}
              yearlyExpenses={yearlyExpenses}
              epfMonthly={epfMonthly}
            />
            {/* ══════════════════════ SALARY & TAX ══════════════════════ */}
            <BlockLabel>💰 Salary &amp; Tax Comparison</BlockLabel>
            <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
              {[
                { id: "new-tax", label: newTax ? "✓ New Regime" : "+ New Regime", grad: NEW_GRAD, inactive: !!newTax, title: newTax ? "Remove this card first to replace it" : undefined },
                { id: "old-tax", label: oldTax ? "✓ Old Regime" : "+ Old Regime", grad: OLD_GRAD, inactive: !!oldTax, title: oldTax ? "Remove this card first to replace it" : undefined },
              ].map(({ id, label, grad, inactive, title }) => (
                <button key={id} onClick={() => !inactive && navigate(`/${id}`)} disabled={inactive} title={title}
                  style={{ padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                    cursor: inactive ? "not-allowed" : "pointer",
                    background: inactive ? "var(--chip-bg)" : grad,
                    color: inactive ? "var(--text-secondary)" : "#fff",
                    border: inactive ? "1px solid var(--card-border-hover)" : "none",
                    opacity: inactive ? 0.7 : 1, transition: "opacity 0.2s" }}>
                  {label}
                </button>
              ))}
            </div>
            {hasTax ? (
              <>
                {bothTax && (
                  <div style={{ background: `${winnerAcc}18`, border: `1.5px solid ${winnerAcc}44`,
                    borderRadius: 16, padding: "16px 20px", marginBottom: 16,
                    display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                    <div style={{ width: 44, height: 44, borderRadius: 12, background: winnerGrad, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, flexShrink: 0 }}>🏆</div>
                    <div>
                      <div style={{ color: winnerAcc, fontWeight: 800, fontSize: 15 }}>{winnerLabel} is better for you</div>
                      <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                        {monthlyDiff > 50 ? `Monthly net difference: ${lakh(monthlyDiff)}` : "Both regimes give almost the same in-hand salary"}
                      </div>
                    </div>
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(340px, 1fr))", gap: 16, marginBottom: 16 }}>
                  {newTax && newR && (
                    <RegimeCard label="New Tax Regime" r={newR} grad={NEW_GRAD} acc={NEW_ACC}
                      wins={bothTax ? !!newWins : false} onEdit={onEditNewTax} onRemove={removeNewTax} />
                  )}
                  {oldTax && oldR && (
                    <RegimeCard label="Old Tax Regime" r={oldR} grad={OLD_GRAD} acc={OLD_ACC}
                      wins={bothTax ? !newWins : false} onEdit={onEditOldTax} onRemove={removeOldTax} />
                  )}
                </div>
              </>
            ) : (
              <div style={{ color: "var(--text-muted)", fontSize: 13, padding: "10px 0 24px", fontStyle: "italic" }}>
                No salary scenarios saved yet — use the buttons above to add one.
              </div>
            )}

            {/* ══════════════════════ SIP INSTANCES ══════════════════════ */}
            <BlockLabel>📈 SIP Investments ({sipItems.length}/10)</BlockLabel>
            <div style={{ marginBottom: 16 }}>
              <button onClick={() => sipItems.length < 10 && navigate("/sip")} disabled={sipItems.length >= 10}
                title={sipItems.length >= 10 ? "Maximum 10 reached — remove one to add more" : undefined}
                style={{ padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                  cursor: sipItems.length >= 10 ? "not-allowed" : "pointer",
                  background: sipItems.length >= 10 ? "var(--chip-bg)" : "linear-gradient(135deg,#10b981,#059669)",
                  color: sipItems.length >= 10 ? "var(--text-disabled)" : "#fff",
                  border: sipItems.length >= 10 ? "1px solid var(--card-border)" : "none",
                  opacity: sipItems.length >= 10 ? 0.5 : 1, transition: "opacity 0.2s" }}>
                {sipItems.length >= 10 ? "SIP (10/10 full)" : `+ Add SIP (${sipItems.length}/10)`}
              </button>
            </div>
            {sipItems.length > 0 ? (
              <div style={{ overflowX: "auto", display: "flex", gap: 16, paddingBottom: 16 }}>
                {sipItems.map(item => (
                  <SIPCard key={item.id} item={item} onRemove={() => removeSip(item.id)} onView={onViewSip ? () => onViewSip(item) : undefined} />
                ))}
              </div>
            ) : (
              <div style={{ color: "var(--text-muted)", fontSize: 13, padding: "10px 0 24px", fontStyle: "italic" }}>
                No SIP investments saved yet — click above to add one.
              </div>
            )}

            {/* ══════════════════════ SWP INSTANCES ══════════════════════ */}
            <BlockLabel>💸 SWP Withdrawals ({swpItems.length}/10)</BlockLabel>
            <div style={{ marginBottom: 16 }}>
              <button onClick={() => swpItems.length < 10 && navigate("/swp")} disabled={swpItems.length >= 10}
                title={swpItems.length >= 10 ? "Maximum 10 reached — remove one to add more" : undefined}
                style={{ padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                  cursor: swpItems.length >= 10 ? "not-allowed" : "pointer",
                  background: swpItems.length >= 10 ? "var(--chip-bg)" : "linear-gradient(135deg,#f59e0b,#f97316)",
                  color: swpItems.length >= 10 ? "var(--text-disabled)" : "#fff",
                  border: swpItems.length >= 10 ? "1px solid var(--card-border)" : "none",
                  opacity: swpItems.length >= 10 ? 0.5 : 1, transition: "opacity 0.2s" }}>
                {swpItems.length >= 10 ? "SWP (10/10 full)" : `+ Add SWP (${swpItems.length}/10)`}
              </button>
            </div>
            {swpItems.length > 0 ? (
              <div style={{ overflowX: "auto", display: "flex", gap: 16, paddingBottom: 16 }}>
                {swpItems.map(item => (
                  <SWPCard key={item.id} item={item} onRemove={() => removeSwp(item.id)} onView={onViewSwp ? () => onViewSwp(item) : undefined} />
                ))}
              </div>
            ) : (
              <div style={{ color: "var(--text-muted)", fontSize: 13, padding: "10px 0 24px", fontStyle: "italic" }}>
                No SWP plans saved yet — click above to add one.
              </div>
            )}

            {/* ══════════════════════ LOAN INSTANCES ══════════════════════ */}
            <BlockLabel>🏠 Loans &amp; EMIs ({loanItems.length}/10)</BlockLabel>
            <div style={{ marginBottom: 16 }}>
              <button onClick={() => loanItems.length < 10 && navigate("/loan")} disabled={loanItems.length >= 10}
                title={loanItems.length >= 10 ? "Maximum 10 reached — remove one to add more" : undefined}
                style={{ padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                  cursor: loanItems.length >= 10 ? "not-allowed" : "pointer",
                  background: loanItems.length >= 10 ? "var(--chip-bg)" : "linear-gradient(135deg,#ef4444,#f43f5e)",
                  color: loanItems.length >= 10 ? "var(--text-disabled)" : "#fff",
                  border: loanItems.length >= 10 ? "1px solid var(--card-border)" : "none",
                  opacity: loanItems.length >= 10 ? 0.5 : 1, transition: "opacity 0.2s" }}>
                {loanItems.length >= 10 ? "Loan (10/10 full)" : `+ Add Loan (${loanItems.length}/10)`}
              </button>
            </div>
            {loanItems.length > 0 ? (
              <div style={{ overflowX: "auto", display: "flex", gap: 16, paddingBottom: 16 }}>
                {loanItems.map(item => (
                  <LoanCard key={item.id} item={item} onRemove={() => removeLoan(item.id)} onView={onViewLoan ? () => onViewLoan(item) : undefined} />
                ))}
              </div>
            ) : (
              <div style={{ color: "var(--text-muted)", fontSize: 13, padding: "10px 0 24px", fontStyle: "italic" }}>
                No loans saved yet — click above to add one.
              </div>
            )}
          </>
        )}
      </div>

      <FloatingCalculator grad={DASH_GRAD} primary={ACCENT} shadow="rgba(124,58,237,0.45)" />
    </div>
  );
}