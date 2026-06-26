// ─────────────────────────────────────────────────────────────────────────────
// AI FINANCIAL INSIGHTS  •  Powered by Google Gemini (via Cloud Function)
//
// The backend builds the prompt and streams the Gemini response via
// POST /api/ai-insights (SSE). The GEMINI_API_KEY is stored server-side.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useRef } from "react";
import { Card } from "./shared-ui";
import { apiFetchStream } from "./api";
import { AlertTriangle, Sparkles } from "lucide-react"

const DASH_GRAD = "var(--gemini-gradient)";
const C_RED     = "var(--accent-danger)";

// ── Simple markdown renderer ──────────────────────────────────────────────────
function AiText({ text }) {
  if (!text) return null;

  const renderBold = (str) =>
    str.split(/\*\*(.*?)\*\*/g).map((p, j) =>
      j % 2 === 1
        ? <strong key={j} style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)" }}>{p}</strong>
        : p
    );

  return (
    <div style={{ fontSize: "var(--fs-text)", lineHeight: 1.8, color: "var(--text-secondary)" }}>
      {text.split("\n").map((line, i) => {
        const t = line.trim();
        if (!t) return <div key={i} style={{ height: 8 }} />;

        // ## Section header
        if (/^#{1,3}\s/.test(t)) {
          const content = t.replace(/^#{1,3}\s/, "");
          return (
            <div key={i} style={{
              color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)",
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
              <span style={{ color: "var(--text-muted)", fontWeight: "var(--fw-bold)", flexShrink: 0, minWidth: 16 }}>{num}</span>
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

// ── Reference sources ─────────────────────────────────────────────────────────
const SOURCES = [
  { label: "SEBI — Markets Regulator",         url: "https://www.sebi.gov.in" },
  { label: "RBI — Monetary Policy & Rates",    url: "https://www.rbi.org.in" },
  { label: "Income Tax India",                  url: "https://www.incometax.gov.in" },
  { label: "EPFO — PF Rules & Interest",       url: "https://www.epfindia.gov.in" },
  { label: "NPS Trust — NPS Guidelines",       url: "https://www.npstrust.org.in" },
  { label: "AMFI — Mutual Fund Data",          url: "https://www.amfiindia.com" },
  { label: "Zerodha Varsity — Finance Basics", url: "https://zerodha.com/varsity" },
  { label: "Value Research — Fund Analysis",   url: "https://www.valueresearchonline.com" },
];

// ── Session cache helpers ─────────────────────────────────────────────────────
const CACHE_TTL  = 60 * 60 * 1000; // 1 hour — matches the server rate-limit window

function cacheKey(userId) { return `aiInsightsCache_v1_${userId || "anon"}`; }

function cacheLoad(key) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry?.text || Date.now() - entry.generatedAt > CACHE_TTL) return null;
    return entry; // { text, generatedAt }
  } catch { return null; }
}

function cacheSave(key, text) {
  try { sessionStorage.setItem(key, JSON.stringify({ text, generatedAt: Date.now() })); } catch {}
}

function cacheClear(key) {
  try { sessionStorage.removeItem(key); } catch {}
}

/** Returns a human-friendly age string: "just now", "5 min ago", "1 h ago" */
function ageLabel(generatedAt) {
  const secs = Math.floor((Date.now() - generatedAt) / 1000);
  if (secs < 60)  return "just now";
  if (secs < 3600) return `${Math.floor(secs / 60)} min ago`;
  return `${Math.floor(secs / 3600)} h ago`;
}

// ── Main component ────────────────────────────────────────────────────────────
const COOLDOWN_SECS = 30;

export default function AIInsightsCard({
  newR, oldR,
  sipItems = [], swpItems = [], loanItems = [],
  expenseItems = [], yearlyExpenses = [],
  epfMonthly = 0,
  holdings = { items: [] },
  otherIncomes = [], yearlyOtherIncomes = [],
  goals = [],
  bankBalance = 0,
  goalFundingPcts = [],
  cryptoPriceMap = {},
  goldData = null,
  onInsightGenerated,
  userId = null,
}) {
  const [insights,     setInsights]     = useState("");
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState(null);
  const [quotaError,   setQuotaError]   = useState(null); // server message when 429 received
  const [done,         setDone]         = useState(false);
  const [cooldown,     setCooldown]     = useState(0); // seconds remaining
  const [cachedAt,     setCachedAt]     = useState(null); // Date.now() of cached response
  const [ageStr,       setAgeStr]       = useState("");

  const ck = cacheKey(userId);

  // Load cache for current user; clear state when user switches
  useEffect(() => {
    setInsights("");
    setDone(false);
    setError(null);
    setQuotaError(null);
    setCachedAt(null);
    setAgeStr("");
    setCooldown(0);
    const entry = cacheLoad(ck);
    if (entry) {
      setInsights(entry.text);
      setDone(true);
      setCachedAt(entry.generatedAt);
      setAgeStr(ageLabel(entry.generatedAt));
      const elapsed = Math.floor((Date.now() - entry.generatedAt) / 1000);
      const remaining = COOLDOWN_SECS - elapsed;
      if (remaining > 0) setCooldown(remaining);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Keep age label ticking every minute while cached response is visible
  useEffect(() => {
    if (!cachedAt) return;
    const id = setInterval(() => setAgeStr(ageLabel(cachedAt)), 60_000);
    return () => clearInterval(id);
  }, [cachedAt]);

  // Cooldown ticker
  const cooldownRef = useRef(null);
  useEffect(() => {
    if (cooldown <= 0) return;
    cooldownRef.current = setInterval(() => {
      setCooldown(s => {
        if (s <= 1) { clearInterval(cooldownRef.current); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(cooldownRef.current);
  }, [cooldown > 0]);

  const generate = async () => {
    if (loading || cooldown > 0) return;
    setLoading(true);
    setError(null);
    setQuotaError(null);
    setInsights("");
    setDone(false);
    setCachedAt(null);
    cacheClear(ck);
    try {
      let text = "";
      await apiFetchStream("/api/ai-insights", {
        newR, oldR, sipItems, swpItems, loanItems,
        expenseItems, yearlyExpenses, epfMonthly,
        holdings, otherIncomes, yearlyOtherIncomes,
        goals, bankBalance, goalFundingPcts,
        cryptoPriceMap, goldData,
      }, (chunk) => {
        text += chunk;
        setInsights(text);
      });
      setDone(true);
      setCooldown(COOLDOWN_SECS);
      cacheSave(ck, text);
      setCachedAt(Date.now());
      setAgeStr("just now");
      onInsightGenerated?.();
    } catch (e) {
      if (e?.status === 429) setQuotaError(e?.message || "AI insight limit reached.");
      else setError(e?.message || "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const hasContent = insights || loading || error || quotaError;
  const btnDisabled = loading || cooldown > 0 || !!quotaError;

  return (
    <Card style={{ marginBottom: 8 }}>
      <style>{`
        @keyframes _ai_spin  { to { transform: rotate(360deg); } }
        @keyframes _ai_blink { 0%,100% { opacity:1; } 50% { opacity:0; } }
      `}</style>

      {/* Header row */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        marginBottom: 14, flexWrap: "wrap", gap: 10,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: "var(--radius-md)", background: DASH_GRAD,
            display: "flex", alignItems: "center", justifyContent: "center",
            flexShrink: 0,
          }}>
            <Sparkles size={16} color="var(--color-white)" />
          </div>
          <div>
            <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)" }}>AI Financial Insights</div>
            <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 1 }}>
              Powered by Gemini · For reference only
              {cachedAt && !loading && (
                <span style={{ marginLeft: 6, color: "var(--text-muted)", opacity: 0.7 }}>
                  · Generated {ageStr}
                </span>
              )}
            </div>
          </div>
        </div>
        <button
          onClick={generate}
          disabled={btnDisabled}
          style={{
            background: btnDisabled ? "var(--chip-bg)" : DASH_GRAD,
            border: "none", borderRadius: "var(--radius-md)", padding: "9px 18px",
            color: btnDisabled ? "var(--text-muted)" : "var(--color-white)",
            fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
            cursor: btnDisabled ? "not-allowed" : "pointer",
            transition: "all 0.2s", flexShrink: 0, minWidth: 120, textAlign: "center",
          }}
        >
          {loading ? "Analyzing\u2026" : quotaError ? "Limit Reached" : cooldown > 0 ? `Wait ${cooldown}s` : done ? "Regenerate" : "Get Insights"}
        </button>
      </div>

      {/* ── Disclaimer banner — always visible ── */}
      <div style={{
        display: "flex", gap: 10, alignItems: "flex-start",
        background: "var(--chip-bg)", border: "1px solid var(--chip-border)",
        borderRadius: "var(--radius-md)", padding: "10px 13px", marginBottom: hasContent ? 14 : 0,
      }}>
        <AlertTriangle size={18} color="var(--accent-warning)" style={{ flexShrink: 0, marginTop: 2 }} />
        <p style={{ margin: 0, fontSize: "var(--fs-subtext)", color: "var(--text-secondary)", lineHeight: 1.6 }}>
          <strong style={{ color: "var(--accent-warning)" }}>Not financial advice.</strong> These insights are generated by an AI model using your entered numbers and general knowledge. They may contain errors or outdated information. Always consult a qualified financial advisor and verify with authoritative sources before making any financial decisions.
        </p>
      </div>

      {/* Spinner shown before first chunk arrives */}
      {loading && !insights && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 0", color: "var(--text-muted)", fontSize: "var(--fs-text)" }}>
          <div style={{
            width: 16, height: 16, border: "2px solid var(--accent-primary)",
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
          borderRadius: "var(--radius-md)", padding: "14px 16px",
          opacity: loading ? 0.8 : 1, transition: "opacity 0.3s",
        }}>
          <AiText text={insights} />
          {loading && (
            <span style={{
              display: "inline-block", width: 7, height: 14,
              borderRadius: "var(--radius-sm)", marginLeft: 2,
              animation: "_ai_blink 1s step-end infinite",
              verticalAlign: "middle",
            }} />
          )}
        </div>
      )}

      {/* Reference sources — shown after generation completes */}
      {done && !loading && (
        <div style={{ marginTop: 14 }}>
          <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 8 }}>
            Verify with authoritative sources
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
            {SOURCES.map(s => (
              <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer"
                style={{
                  display: "inline-flex", alignItems: "center", gap: 5,
                  background: "var(--chip-bg)", border: "1px solid var(--card-border)",
                  borderRadius: "var(--radius-md)", padding: "5px 10px",
                  fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: "var(--text-secondary)",
                  textDecoration: "none", transition: "border-color 0.15s, color 0.15s",
                }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--accent-primary)"; e.currentTarget.style.color = "var(--text-primary)"; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--card-border)"; e.currentTarget.style.color = "var(--text-secondary)"; }}
              >
                {s.label}
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Quota exceeded */}
      {quotaError && (
        <div style={{
          background: "rgba(var(--color-orange-rgb),0.07)", border: "1px solid rgba(var(--color-orange-rgb),0.28)",
          borderRadius: "var(--radius-md)", padding: "12px 14px", marginTop: 10,
          display: "flex", alignItems: "flex-start", gap: 10,
        }}>
          <AlertTriangle size={16} color="var(--color-orange)" style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <div style={{ fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", color: "var(--color-orange-dark)", marginBottom: 3 }}>
              {quotaError.toLowerCase().includes("month") ? "Monthly limit reached" : "Hourly limit reached"}
            </div>
            <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-secondary)", lineHeight: 1.6 }}>{quotaError}</div>
          </div>
        </div>
      )}

      {/* General error */}
      {error && (
        <div style={{
          background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.2)",
          borderRadius: "var(--radius-md)", padding: "12px 14px", marginTop: 10,
          color: C_RED, fontSize: "var(--fs-subtext)", lineHeight: 1.6,
        }}>
          &#9888; {error}
        </div>
      )}
    </Card>
  );
}