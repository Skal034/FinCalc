// ─────────────────────────────────────────────────────────────────────────────
// AI FINANCIAL INSIGHTS  •  Powered by Firebase AI Logic (free tier)
//
// The backend builds the prompt via POST /api/ai-prompt.
// The actual Gemini call is made here using the firebase/ai client SDK so no
// Gemini API key is required — Firebase AI Logic handles auth for free.
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";
import { Card } from "./shared-ui";
import { apiFetch } from "./api";

const DASH_GRAD = "linear-gradient(135deg, #7c3aed 0%, #4f46e5 50%, #06b6d4 100%)";
const C_RED     = "#ef4444";

// ── Simple markdown renderer ──────────────────────────────────────────────────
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
          const num  = t.match(/^(\d+\.)/)[0];
          const rest = t.replace(/^\d+\.\s/, "");
          return (
            <div key={i} style={{ display: "flex", gap: 8, marginTop: 6 }}>
              <span style={{ color: "var(--text-muted)", fontWeight: 700, flexShrink: 0, minWidth: 16 }}>{num}</span>
              <span>{renderBold(rest)}</span>
            </div>
          );
        }

        // Bullet  - or •
        if (/^[-\u2022]\s/.test(t)) {
          return (
            <div key={i} style={{ display: "flex", gap: 8, marginTop: 4, paddingLeft: 4 }}>
              <span style={{ color: "var(--text-muted)", flexShrink: 0 }}>&bull;</span>
              <span>{renderBold(t.replace(/^[-\u2022]\s/, ""))}</span>
            </div>
          );
        }

        return <div key={i} style={{ marginTop: 4 }}>{renderBold(t)}</div>;
      })}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function AIInsightsCard({
  newR, oldR,
  sipItems = [], swpItems = [], loanItems = [],
  expenseItems = [], yearlyExpenses = [],
  epfMonthly = 0,
  holdings = { pfBalance: 0, npsBalance: 0, items: [] },
  otherIncomes = [], yearlyOtherIncomes = [],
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
      // 1. Get the pre-built prompt from the backend
      const { prompt } = await apiFetch("/api/ai-prompt", {
        newR, oldR, sipItems, swpItems, loanItems,
        expenseItems, yearlyExpenses, epfMonthly,
        holdings, otherIncomes, yearlyOtherIncomes,
      });

      // 2. Call Firebase AI Logic (free tier) — no API key needed
      const { getAI, getGenerativeModel, GoogleAIBackend } = await import("firebase/ai");
      const { app } = await import("./firebase-config");
      const ai    = getAI(app, { backend: new GoogleAIBackend() });
      const model = getGenerativeModel(ai, { model: "gemini-2.0-flash" });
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
          "Firebase AI Logic is not enabled for this project. " +
          "Go to Firebase Console \u2192 AI Logic, click \u2018Get started\u2019, and enable the Gemini Developer API. " +
          "No billing is required for the free tier."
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
          }}>&#x2728;</div>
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
          {loading ? "Analyzing\u2026" : done ? "Regenerate" : "Get Insights"}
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
          Analyzing your financial data&hellip;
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
          &#9888; {error}
        </div>
      )}
    </Card>
  );
}