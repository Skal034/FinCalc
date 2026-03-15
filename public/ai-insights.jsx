// ─────────────────────────────────────────────────────────────────────────────
// AI FINANCIAL INSIGHTS  •  Powered by Gemini via Firebase AI Logic
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";
import { calcEMI } from "./loan-calculator";
import { calcSIP, FUND_CATEGORIES } from "./sip-calculator";
import { lakh, cur, Card } from "./shared-ui";

const DASH_GRAD = "linear-gradient(135deg, #7c3aed 0%, #4f46e5 50%, #06b6d4 100%)";
const C_RED     = "#ef4444";

// ── Simple markdown renderer ─────────────────────────────────────────────────
function AiText({ text }) {
  if (!text) return null;

  const renderBold = (str) =>
    str.split(/\*\*(.*?)\*\*/g).map((p, j) =>
      j % 2 === 1
        ? <strong key={j} style={{ color: "var(--text-primary)", fontWeight: 800 }}>{p}</strong>
        : p
    );

  return (
    <div style={{ fontSize: 13, lineHeight: 1.8, color: "var(--text-secondary)" }}>
      {text.split("\n").map((line, i) => {
        const t = line.trim();
        if (!t) return <div key={i} style={{ height: 8 }} />;

        // ## Section header
        if (/^#{1,3}\s/.test(t)) {
          const content = t.replace(/^#{1,3}\s/, "");
          return (
            <div key={i} style={{
              color: "var(--text-primary)", fontWeight: 800, fontSize: 13,
              marginTop: i > 0 ? 16 : 0, marginBottom: 5,
              paddingBottom: 5, borderBottom: "1px solid var(--row-border)",
            }}>{renderBold(content)}</div>
          );
        }

        // Numbered list  1.
        if (/^\d+\.\s/.test(t)) {
          const num   = t.match(/^(\d+\.)/)[0];
          const rest  = t.replace(/^\d+\.\s/, "");
          return (
            <div key={i} style={{ display: "flex", gap: 8, marginTop: 6 }}>
              <span style={{ color: "var(--text-muted)", fontWeight: 700, flexShrink: 0, minWidth: 16 }}>{num}</span>
              <span>{renderBold(rest)}</span>
            </div>
          );
        }

        // Bullet  - or •
        if (/^[-•]\s/.test(t)) {
          return (
            <div key={i} style={{ display: "flex", gap: 8, marginTop: 4, paddingLeft: 4 }}>
              <span style={{ color: "var(--text-muted)", flexShrink: 0 }}>•</span>
              <span>{renderBold(t.replace(/^[-•]\s/, ""))}</span>
            </div>
          );
        }

        return <div key={i} style={{ marginTop: 4 }}>{renderBold(t)}</div>;
      })}
    </div>
  );
}

// ── Prompt builder ────────────────────────────────────────────────────────────
function buildPrompt({ newR, oldR, sipItems, swpItems, loanItems, expenseItems, yearlyExpenses, epfMonthly }) {
  const fmt = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;

  const salary = (newR && oldR)
    ? Math.max(newR.monthly.finalInHand, oldR.monthly.finalInHand)
    : (newR?.monthly.finalInHand ?? oldR?.monthly.finalInHand ?? 0);

  const winnerLabel = (newR && oldR)
    ? (newR.monthly.finalInHand >= oldR.monthly.finalInHand ? "New Regime" : "Old Regime")
    : (newR ? "New Regime" : "Old Regime");

  const swpMonthly  = swpItems.reduce((s, i) => s + i.monthlyWithdrawal, 0);
  const mEmi        = loanItems.reduce((s, i) => s + calcEMI(i).emi, 0);
  const mSip        = sipItems.reduce((s, i) => s + i.monthlySIP, 0);
  const mInvest     = expenseItems.reduce((s, e) => s + (e.isInvestment  ? (e.amount || 0) : 0), 0);
  const mNonInvest  = expenseItems.reduce((s, e) => s + (!e.isInvestment ? (e.amount || 0) : 0), 0);
  const yInvest     = yearlyExpenses.reduce((s, e) => s + (e.isInvestment  ? (e.amount || 0) : 0), 0);
  const yNonInvest  = yearlyExpenses.reduce((s, e) => s + (!e.isInvestment ? (e.amount || 0) : 0), 0);

  const totalInflow   = salary + swpMonthly + epfMonthly;
  const totalOutflow  = mEmi + mSip + epfMonthly + mInvest + mNonInvest;
  const surplus       = totalInflow - totalOutflow;

  const savingsRate  = totalInflow > 0 ? (surplus / totalInflow) * 100 : 0;
  const dti          = totalInflow > 0 ? (mEmi / totalInflow) * 100 : 0;
  const investTotal  = mSip + epfMonthly + mInvest;
  const investRate   = totalInflow > 0 ? (investTotal / totalInflow) * 100 : 0;

  const yearlyOutflow  = totalOutflow * 12 + yInvest + yNonInvest;
  const yearlySurplus  = totalInflow * 12 - yearlyOutflow;

  const sipLines = sipItems.map(i => {
    const r   = calcSIP(i);
    const cat = FUND_CATEGORIES.find(c => c.value === (i.category ?? "index"));
    const tag = cat ? ` [${cat.label} · ${cat.risk} risk]` : "";
    return `  - ${i.name}${tag}: ${fmt(i.monthlySIP)}/mo → ${fmt(r.finalValue)} corpus in ${i.years} yrs @ ${i.returnRate}% p.a.`;
  }).join("\n") || "  None";

  const loanLines = loanItems.map(i => {
    const r = calcEMI(i);
    return `  - ${i.name}: EMI ${fmt(r.emi)}/mo | Principal ${fmt(i.loanAmount)} @ ${i.annualRate}% p.a. over ${i.years} yrs`;
  }).join("\n") || "  None";

  const investExpLines = expenseItems.filter(e => e.isInvestment)
    .map(e => `    • ${e.label}: ${fmt(e.amount)}/mo`).join("\n");
  const regularExpLines = expenseItems.filter(e => !e.isInvestment)
    .map(e => `    • ${e.label}: ${fmt(e.amount)}/mo`).join("\n");
  const yInvestLines   = yearlyExpenses.filter(e => e.isInvestment)
    .map(e => `    • ${e.label}: ${fmt(e.amount)}/yr`).join("\n");
  const yNonInvestLines = yearlyExpenses.filter(e => !e.isInvestment)
    .map(e => `    • ${e.label}: ${fmt(e.amount)}/yr`).join("\n");

  const taxBlock = [
    newR ? `  New Regime: ${fmt(newR.monthly.finalInHand)}/mo in-hand | CTC ${fmt(newR.base)}/yr | Tax ${fmt(newR.totalTax)}/yr` : "",
    oldR ? `  Old Regime: ${fmt(oldR.monthly.finalInHand)}/mo in-hand | CTC ${fmt(oldR.base)}/yr | Tax ${fmt(oldR.totalTax)}/yr` : "",
    (newR && oldR)
      ? `  Best Regime: ${winnerLabel} (saves ${fmt(Math.abs(newR.monthly.finalInHand - oldR.monthly.finalInHand))}/mo vs the other)`
      : `  Using: ${winnerLabel}`,
  ].filter(Boolean).join("\n");

  return `You are a certified financial planner (CFP) specializing in Indian personal finance. Analyze this person's financial dashboard data and provide structured, actionable insights.

=== TAX & INCOME ===
${taxBlock || "  No salary data provided yet"}

=== MONTHLY CASH FLOW ===
Inflows:
  - Salary (${winnerLabel}): ${fmt(salary)}/mo
${epfMonthly > 0 ? `  - EPF (employer + employee, counted as investment): ${fmt(epfMonthly)}/mo` : ""}
${swpMonthly > 0 ? `  - SWP portfolio withdrawals: ${fmt(swpMonthly)}/mo` : ""}
  Total Monthly Inflow: ${fmt(totalInflow)}/mo

Outflows:
${mEmi > 0    ? `  - EMIs (${loanItems.length} loan${loanItems.length !== 1 ? "s" : ""}): ${fmt(mEmi)}/mo` : ""}
${mSip > 0    ? `  - SIP investments (${sipItems.length} fund${sipItems.length !== 1 ? "s" : ""}): ${fmt(mSip)}/mo` : ""}
${epfMonthly > 0 ? `  - EPF investment: ${fmt(epfMonthly)}/mo` : ""}
${mInvest > 0 ? `  - Other tagged investments (NPS / VPF / PPF / ELSS etc.): ${fmt(mInvest)}/mo\n${investExpLines}` : ""}
${mNonInvest > 0 ? `  - Living expenses: ${fmt(mNonInvest)}/mo\n${regularExpLines}` : ""}
  Total Monthly Outflow: ${fmt(totalOutflow)}/mo
  Net Monthly Surplus/Deficit: ${fmt(surplus)}/mo

=== YEARLY PROJECTION ===
  Annual Inflow: ${fmt(totalInflow * 12)}/yr
${yInvest > 0 ? `  One-time investments: ${fmt(yInvest)}/yr\n${yInvestLines}` : ""}
${yNonInvest > 0 ? `  One-time expenses: ${fmt(yNonInvest)}/yr\n${yNonInvestLines}` : ""}
  Net Annual Surplus/Deficit: ${fmt(yearlySurplus)}/yr

=== KEY RATIOS ===
  Savings Rate:    ${savingsRate.toFixed(1)}%  (Benchmark: ≥20% healthy, ≥30% excellent)
  Debt-to-Income:  ${dti.toFixed(1)}%  (Benchmark: ≤30% safe, ≤40% caution, >40% high risk)
  Investment Rate: ${investRate.toFixed(1)}%  (incl. SIP + EPF + tagged investments; Benchmark: ≥15%)

=== SIP INVESTMENTS ===
${sipLines}

=== ACTIVE LOANS ===
${loanLines}

---
Please respond with exactly these four sections (use ## for each header):

## Overall Financial Health
Give a score out of 10 and a concise 2–3 sentence verdict.

## Top 3 Recommendations
Number them 1, 2, 3. Be specific and reference actual numbers from the data above. Include at least one tax-optimization tip if relevant.

## Risks & Blind Spots
List any concerns briefly. If there are none, say so in one line.

## What's Working Well
List 1–2 genuine positives.

Keep the total response under 400 words. Use Indian financial context (80C, NPS, ELSS, HRA, etc.) where relevant. Do not use ** for bullet points — use plain dashes or numbers.`;
}

// ── Main component ────────────────────────────────────────────────────────────
export default function AIInsightsCard({
  newR, oldR,
  sipItems = [], swpItems = [], loanItems = [],
  expenseItems = [], yearlyExpenses = [],
  epfMonthly = 0,
}) {
  const [insights, setInsights] = useState("");
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState(null);
  const [done,     setDone]     = useState(false);

  const generate = async () => {
    setLoading(true);
    setError(null);
    setInsights("");
    setDone(false);
    try {
      const { getAI, getGenerativeModel, GoogleAIBackend } = await import("firebase/ai");
      const { app } = await import("./firebase-config");
      const ai    = getAI(app, { backend: new GoogleAIBackend() });
      const model = getGenerativeModel(ai, { model: "gemini-3-flash-preview" });
      const prompt = buildPrompt({ newR, oldR, sipItems, swpItems, loanItems, expenseItems, yearlyExpenses, epfMonthly });
      const stream = await model.generateContentStream(prompt);
      let text = "";
      for await (const chunk of stream.stream) {
        text += chunk.text();
        setInsights(text);
      }
      setDone(true);
    } catch (e) {
      const msg = e?.message || "Unknown error";
      if (/not.enabled|API_NOT_ENABLED|SERVICE_DISABLED/i.test(msg)) {
        setError(
          "Firebase AI Logic isn't enabled yet for this project. " +
          "Go to Firebase Console → AI Logic, click 'Get started', and enable the Gemini Developer API. " +
          "No billing required for the Gemini Developer API free tier."
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const hasContent = insights || loading || error;

  return (
    <Card style={{ marginBottom: 8 }}>
      {/* Inject keyframes once */}
      <style>{`
        @keyframes _ai_spin  { to { transform: rotate(360deg); } }
        @keyframes _ai_blink { 0%,100% { opacity:1; } 50% { opacity:0; } }
      `}</style>

      {/* Header row */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        marginBottom: hasContent ? 18 : 0, flexWrap: "wrap", gap: 10,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: 9, background: DASH_GRAD,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 16, flexShrink: 0,
          }}>✨</div>
          <div>
            <div style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 15 }}>AI Financial Insights</div>
            <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 1 }}>Powered by Gemini</div>
          </div>
        </div>
        <button
          onClick={generate}
          disabled={loading}
          style={{
            background: loading ? "var(--chip-bg)" : DASH_GRAD,
            border: "none", borderRadius: 10, padding: "9px 18px",
            color: loading ? "var(--text-muted)" : "#fff",
            fontSize: 13, fontWeight: 700,
            cursor: loading ? "not-allowed" : "pointer",
            transition: "all 0.2s", flexShrink: 0,
          }}
        >
          {loading ? "Analyzing…" : done ? "🔄 Regenerate" : "✨ Get Insights"}
        </button>
      </div>

      {/* Spinner shown before first chunk arrives */}
      {loading && !insights && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 0", color: "var(--text-muted)", fontSize: 13 }}>
          <div style={{
            width: 16, height: 16, border: "2px solid #7c3aed",
            borderTopColor: "transparent", borderRadius: "50%",
            animation: "_ai_spin 0.8s linear infinite", flexShrink: 0,
          }} />
          Analyzing your financial data…
        </div>
      )}

      {/* Streaming / final output */}
      {insights && (
        <div style={{
          background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)",
          borderRadius: 12, padding: "14px 16px",
          opacity: loading ? 0.8 : 1, transition: "opacity 0.3s",
        }}>
          <AiText text={insights} />
          {loading && (
            <span style={{
              display: "inline-block", width: 7, height: 14,
              background: "#7c3aed", borderRadius: 2, marginLeft: 2,
              animation: "_ai_blink 1s step-end infinite",
              verticalAlign: "middle",
            }} />
          )}
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{
          background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.2)",
          borderRadius: 10, padding: "12px 14px",
          color: C_RED, fontSize: 12, lineHeight: 1.6,
        }}>
          ⚠ {error}
        </div>
      )}
    </Card>
  );
}
