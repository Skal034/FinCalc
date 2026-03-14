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
import { calcSIP }     from "./sip-calculator";
import { calcSWP }     from "./swp-calculator";
import { calcEMI }     from "./loan-calculator";
import {
  cur, lakh,
  BAR_RADIUS, AXIS_TICK,
  Card, SectionTitle,
  CalcHeader, ChartTooltip,
  FloatingCalculator,
} from "./shared-ui";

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

/** Coloured "Edit" pill */
function EditPill({ label = "Edit", onClick, grad }) {
  return (
    <button onClick={e => { e.stopPropagation(); onClick(); }} style={{
      display: "inline-flex", alignItems: "center", gap: 5,
      background: grad, border: "none", borderRadius: 8,
      padding: "6px 13px", cursor: "pointer",
      color: "#fff", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap",
      flexShrink: 0,
    }}>✏️ {label}</button>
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
function RegimeCard({ label, r, grad, acc, wins, onEdit }) {
  return (
    <Card style={{ position: "relative", overflow: "hidden" }}>
      {/* "BETTER" ribbon */}
      {wins && (
        <div style={{
          position: "absolute", top: 30, right: 100, paddingBottom: 4,
          background: grad, color: "#fff",
          fontSize: 10, fontWeight: 800, padding: "3px 10px", borderRadius: 999,
        }}>✓ BETTER</div>
      )}

      {/* Card header */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <div style={{
          width: 30, height: 30, borderRadius: 8, background: grad,
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" width="15" height="15">
            <rect x="2" y="5" width="20" height="16" rx="2"/>
            <path d="M8 9h8M8 13h8"/>
          </svg>
        </div>
        <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 14, flex: 1 }}>{label}</span>
        <EditPill onClick={onEdit} grad={grad} />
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
          { label: "Total Tax",        val: lakh(r.totalTax),                    col: C_RED  },
          { label: "Eff. Tax Rate",    val: `${r.effectiveTaxRate.toFixed(1)}%`, col: C_AMB  },
          { label: "Taxable Income",   val: lakh(r.taxableIncome),               col: acc    },
          { label: "Total Deductions", val: lakh(r.totalExempt),                 col: C_BLUE },
        ].map(({ label: lbl, val, col }) => (
          <div key={lbl} style={{
            background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)",
            borderRadius: 8, padding: "8px 10px",
          }}>
            <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 600, marginBottom: 3 }}>{lbl}</div>
            <div style={{ color: col, fontWeight: 700, fontSize: 13 }}>{val}</div>
          </div>
        ))}
      </div>

      {/* Tax breakdown */}
      <div style={{ borderTop: "1px solid var(--row-border)", paddingTop: 12 }}>
        <div style={{
          color: "var(--text-muted)", fontSize: 10, fontWeight: 700,
          textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8,
        }}>Tax Breakdown</div>

        {r.slabBreakdown.filter(sb => sb.tax > 0).map((sb, i) => (
          <div key={i} style={{
            display: "flex", justifyContent: "space-between",
            padding: "5px 0", borderBottom: "1px solid var(--row-border)",
          }}>
            <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>{sb.name}</span>
            <span style={{ color: "var(--text-primary)", fontWeight: 600, fontSize: 12 }}>{cur(sb.tax)}</span>
          </div>
        ))}

        {r.slabBreakdown.length === 0 && (
          <div style={{ color: C_GRN, fontSize: 12, fontWeight: 700, padding: "5px 0" }}>No tax payable 🎉</div>
        )}

        {r.rebate > 0 && (
          <div style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: "1px solid var(--row-border)" }}>
            <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>Rebate (87A)</span>
            <span style={{ color: C_GRN, fontWeight: 600, fontSize: 12 }}>– {cur(r.rebate)}</span>
          </div>
        )}

        {r.surcharge > 0 && (
          <div style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: "1px solid var(--row-border)" }}>
            <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>Surcharge</span>
            <span style={{ color: C_RED, fontWeight: 600, fontSize: 12 }}>{cur(r.surcharge)}</span>
          </div>
        )}

        {r.cess > 0 && (
          <div style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: "1px solid var(--row-border)" }}>
            <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>Cess (4%)</span>
            <span style={{ color: "var(--text-primary)", fontWeight: 600, fontSize: 12 }}>{cur(r.cess)}</span>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
          <span style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 13 }}>Total Tax</span>
          <span style={{ color: C_RED, fontWeight: 800, fontSize: 13 }}>{lakh(r.totalTax)}</span>
        </div>
      </div>
    </Card>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN DASHBOARD PAGE
// ══════════════════════════════════════════════════════════════════════════════
export default function Dashboard({
  newTaxState, oldTaxState,
  sipState, swpState, loanState,
  font = "'Inter', sans-serif",
}) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  // ── All calculations ───────────────────────────────────────────────────────
  const newR  = useMemo(() => calcNewTax(newTaxState), [newTaxState]);
  const oldR  = useMemo(() => calcOldTax(oldTaxState),  [oldTaxState]);
  const sipR  = useMemo(() => calcSIP(sipState),        [sipState]);
  const swpR  = useMemo(() => calcSWP(swpState),        [swpState]);
  const loanR = useMemo(() => calcEMI(loanState),       [loanState]);

  // ── Tax winner ─────────────────────────────────────────────────────────────
  const newMonthly  = newR.monthly.finalInHand;
  const oldMonthly  = oldR.monthly.finalInHand;
  const newWins     = newMonthly >= oldMonthly;
  const monthlyDiff = Math.abs(newMonthly - oldMonthly);
  const winnerLabel = newWins ? "New Tax Regime" : "Old Tax Regime";
  const winnerGrad  = newWins ? NEW_GRAD : OLD_GRAD;
  const winnerAcc   = newWins ? NEW_ACC  : OLD_ACC;

  // ── Loan: outstanding balance based on today vs start date ─────────────────
  const { outstandingBalance, loanStarted } = useMemo(() => {
    if (!loanR.rows.length) return { outstandingBalance: loanState.loanAmount, loanStarted: false };
    const [sm, sy] = loanState.startDate.split("-").map(Number);
    const now = new Date();
    const monthsElapsed = (now.getFullYear() - sy) * 12 + (now.getMonth() - sm);
    if (monthsElapsed <= 0) return { outstandingBalance: loanState.loanAmount, loanStarted: false };
    const rowIdx = Math.min(monthsElapsed - 1, loanR.rows.length - 1);
    return {
      outstandingBalance: Math.max(0, loanR.rows[rowIdx]?.remaining ?? 0),
      loanStarted: true,
    };
  }, [loanR, loanState]);

  // ── Bar chart data ─────────────────────────────────────────────────────────
  const barData = [
    { name: "Monthly In-Hand", New: Math.round(newMonthly),        Old: Math.round(oldMonthly) },
    { name: "Monthly Tax",     New: Math.round(newR.monthly.totalTax), Old: Math.round(oldR.monthly.totalTax) },
  ];

  return (
    <div style={{
      minHeight: "100vh", display: "flex", flexDirection: "column",
      background: "var(--app-bg)", fontFamily: font, color: "var(--text-primary)",
    }}>

      <CalcHeader
        icon={GRID_ICON}
        title="Financial Dashboard"
        subtitle="Salary comparison · Investments · Loans"
        grad={DASH_GRAD}
        stats={[
          ["Better Regime",   winnerLabel,                                      winnerAcc],
          ["Monthly Savings", monthlyDiff > 0 ? lakh(monthlyDiff) : "Tied",    C_GRN],
        ]}
      />

      <div style={{
        maxWidth: 1060, margin: "0 auto",
        padding: isMobile ? "16px 16px 60px" : "22px 24px 68px",
        flex: 1, width: "100%",
      }}>

        {/* ══════════════════════════════════════════════════════════════════
            SALARY & TAX COMPARISON
        ══════════════════════════════════════════════════════════════════ */}
        <BlockLabel>💰 Salary &amp; Tax Comparison</BlockLabel>

        {/* Winner banner */}
        <div style={{
          background: `${winnerAcc}18`,
          border: `1.5px solid ${winnerAcc}44`,
          borderRadius: 16, padding: "16px 20px", marginBottom: 16,
          display: "flex", alignItems: "center", justifyContent: "space-between",
          flexWrap: "wrap", gap: 12,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 12, background: winnerGrad,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 22, flexShrink: 0,
            }}>🏆</div>
            <div>
              <div style={{ color: winnerAcc, fontWeight: 800, fontSize: 15 }}>
                {winnerLabel} is better for you
              </div>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                {monthlyDiff > 50
                  ? `You save more in taxes`
                  : "Both regimes give almost the same in-hand salary"}
              </div>
            </div>
          </div>
        </div>

        {/* Side-by-side regime columns */}
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 16, marginBottom: 16 }}>
          <RegimeCard
            label="New Tax Regime" r={newR} grad={NEW_GRAD} acc={NEW_ACC}
            wins={newWins} onEdit={() => navigate("/new-tax")}
          />
          <RegimeCard
            label="Old Tax Regime" r={oldR} grad={OLD_GRAD} acc={OLD_ACC}
            wins={!newWins} onEdit={() => navigate("/old-tax")}
          />
        </div>

        {/* Comparison bar chart */}
        <Card>
          <SectionTitle accent={ACCENT}>New vs Old — Monthly Comparison</SectionTitle>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={barData} margin={{ top: 5, right: 20, left: 10, bottom: 0 }} barCategoryGap="35%">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-stroke)" />
              <XAxis dataKey="name" tick={AXIS_TICK} />
              <YAxis tickFormatter={v => lakh(v)} tick={AXIS_TICK} width={90} />
              <Tooltip content={<ChartTooltip />} />
              <Legend formatter={v => <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>{v}</span>} />
              <Bar dataKey="New" name="New Regime" fill={NEW_ACC} radius={BAR_RADIUS} />
              <Bar dataKey="Old" name="Old Regime" fill={OLD_ACC} radius={BAR_RADIUS} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        {/* ══════════════════════════════════════════════════════════════════
            INVESTMENTS & LOANS
        ══════════════════════════════════════════════════════════════════ */}
        <BlockLabel>📈 Investments &amp; Loans</BlockLabel>

        <div style={{
          display: "grid",
          gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)",
          gap: 16,
        }}>

          {/* ── SIP ──────────────────────────────────────────────────────── */}
          <Card>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{
                  width: 30, height: 30, borderRadius: 8,
                  background: "linear-gradient(135deg, #10b981, #059669)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" width="15" height="15">
                    <polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/>
                    <polyline points="16 7 22 7 22 13"/>
                  </svg>
                </div>
                <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 14 }}>SIP Investment</span>
              </div>
              <EditPill onClick={() => navigate("/sip")} grad="linear-gradient(135deg, #10b981, #059669)" />
            </div>

            {/* Hero number */}
            <div style={{ marginBottom: 14 }}>
              <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>
                Projected Corpus
              </div>
              <div style={{ color: C_GRN, fontWeight: 900, fontSize: 26, lineHeight: 1 }}>
                {lakh(sipR.finalValue)}
              </div>
              <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 3 }}>
                after {sipState.years} years
              </div>
            </div>

            <KVRow first  label="Monthly SIP"    value={cur(sipState.monthlySIP)} />
            <KVRow        label="Total Invested"  value={lakh(sipR.totalInvested)} />
            <KVRow        label="Total Gain"      value={lakh(sipR.totalGain)}     col={C_GRN} />
            <KVRow        label="Return Rate"     value={`${sipState.returnRate}% p.a.`} />
          </Card>

          {/* ── SWP ──────────────────────────────────────────────────────── */}
          <Card>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{
                  width: 30, height: 30, borderRadius: 8,
                  background: "linear-gradient(135deg, #f59e0b, #f97316)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" width="15" height="15">
                    <rect x="2" y="5" width="20" height="16" rx="2"/>
                    <path d="M2 10h20"/>
                  </svg>
                </div>
                <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 14 }}>SWP Withdrawal</span>
              </div>
              <EditPill onClick={() => navigate("/swp")} grad="linear-gradient(135deg, #f59e0b, #f97316)" />
            </div>

            {/* Corpus health badge */}
            <div style={{
              background: swpR.depletionYear ? "rgba(239,68,68,0.08)" : "rgba(16,185,129,0.08)",
              border: `1px solid ${swpR.depletionYear ? "rgba(239,68,68,0.25)" : "rgba(16,185,129,0.25)"}`,
              borderRadius: 10, padding: "10px 12px", marginBottom: 14,
            }}>
              <div style={{ color: swpR.depletionYear ? C_RED : C_GRN, fontWeight: 700, fontSize: 12, marginBottom: 4 }}>
                {swpR.depletionYear ? `⚠ Depletes in Year ${swpR.depletionYear}` : `✓ Survives ${swpState.years} years`}
              </div>
              <div style={{ color: swpR.depletionYear ? C_RED : C_GRN, fontWeight: 900, fontSize: 24, lineHeight: 1 }}>
                {lakh(swpR.finalValue)}
              </div>
              <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 2 }}>final corpus</div>
            </div>

            <KVRow first  label="Starting Corpus"    value={lakh(swpState.lumpsum)} />
            <KVRow        label="Monthly Withdrawal"  value={cur(swpState.monthlyWithdrawal)} />
            <KVRow        label="Total Withdrawn"     value={lakh(swpR.totalWithdrawn)}  col={C_AMB} />
            <KVRow        label="Return Rate"         value={`${swpState.returnRate}% p.a.`} />
          </Card>

          {/* ── Loan ─────────────────────────────────────────────────────── */}
          <Card>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{
                  width: 30, height: 30, borderRadius: 8,
                  background: "linear-gradient(135deg, #ef4444, #f43f5e)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" width="15" height="15">
                    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                  </svg>
                </div>
                <span style={{ color: "var(--text-primary)", fontWeight: 700, fontSize: 14 }}>Loan &amp; EMI</span>
              </div>
              <EditPill onClick={() => navigate("/loan")} grad="linear-gradient(135deg, #ef4444, #f43f5e)" />
            </div>

            {/* Hero number */}
            <div style={{ marginBottom: 14 }}>
              <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>
                Monthly EMI
              </div>
              <div style={{ color: C_RED, fontWeight: 900, fontSize: 26, lineHeight: 1 }}>
                {loanR.emi > 0 ? cur(loanR.emi) : "—"}
              </div>
              <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 3 }}>
                {loanR.rows.length > 0 ? `${loanR.rows.length} months total` : "No loan configured"}
              </div>
            </div>

            <KVRow first  label="Loan Amount"       value={lakh(loanState.loanAmount)} />
            <KVRow
              label="Outstanding Today"
              value={!loanStarted ? "Not started yet" : outstandingBalance > 0 ? lakh(outstandingBalance) : "Fully paid"}
              col={!loanStarted ? "var(--text-muted)" : outstandingBalance > 0 ? C_RED : C_GRN}
            />
            <KVRow        label="Total Interest"    value={loanR.totalInterest > 0 ? lakh(loanR.totalInterest) : "—"} col={C_AMB} />
            <KVRow        label="Paid Off By"        value={loanR.paidOffMonth || "—"} col={C_GRN} />
          </Card>

        </div>
      </div>

      <FloatingCalculator grad={DASH_GRAD} primary={ACCENT} shadow="rgba(124,58,237,0.45)" />
    </div>
  );
}