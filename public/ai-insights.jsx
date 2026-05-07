// ─────────────────────────────────────────────────────────────────────────────
// AI FINANCIAL INSIGHTS  •  Powered by Google Gemini (via Cloud Function)
//
// The backend builds the prompt and streams the Gemini response via
// POST /api/ai-insights (SSE). The GEMINI_API_KEY is stored server-side.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useRef } from "react";
import { Card } from "./shared-ui";
import { apiFetchStream } from "./api";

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
const CACHE_KEY  = "aiInsightsCache_v1";
const CACHE_TTL  = 60 * 60 * 1000; // 1 hour — matches the server rate-limit window

function cacheLoad() {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry?.text || Date.now() - entry.generatedAt > CACHE_TTL) return null;
    return entry; // { text, generatedAt }
  } catch { return null; }
}

function cacheSave(text) {
  try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ text, generatedAt: Date.now() })); } catch {}
}

function cacheClear() {
  try { sessionStorage.removeItem(CACHE_KEY); } catch {}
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
  holdings = { pfBalance: 0, npsBalance: 0, items: [] },
  otherIncomes = [], yearlyOtherIncomes = [],
}) {
  const [insights,     setInsights]     = useState("");
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState(null);
  const [done,         setDone]         = useState(false);
  const [cooldown,     setCooldown]     = useState(0); // seconds remaining
  const [cachedAt,     setCachedAt]     = useState(null); // Date.now() of cached response
  const [ageStr,       setAgeStr]       = useState("");

  // Restore from sessionStorage cache on mount
  useEffect(() => {
    const entry = cacheLoad();
    if (entry) {
      setInsights(entry.text);
      setDone(true);
      setCachedAt(entry.generatedAt);
      setAgeStr(ageLabel(entry.generatedAt));
      // Restore cooldown if the generation was recent enough
      const elapsed = Math.floor((Date.now() - entry.generatedAt) / 1000);
      const remaining = COOLDOWN_SECS - elapsed;
      if (remaining > 0) setCooldown(remaining);
    }
  }, []);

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
    setInsights("");
    setDone(false);
    setCachedAt(null);
    cacheClear();
    try {
      let text = "";
      await apiFetchStream("/api/ai-insights", {
        newR, oldR, sipItems, swpItems, loanItems,
        expenseItems, yearlyExpenses, epfMonthly,
        holdings, otherIncomes, yearlyOtherIncomes,
      }, (chunk) => {
        text += chunk;
        setInsights(text);
      });
      setDone(true);
      setCooldown(COOLDOWN_SECS);
      cacheSave(text);
      setCachedAt(Date.now());
      setAgeStr("just now");
    } catch (e) {
      setError(e?.message || "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const hasContent = insights || loading || error;
  const btnDisabled = loading || cooldown > 0;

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
            fontSize: 16, flexShrink: 0,
          }}>&#x2728;</div>
          <div>
            <div style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: 15 }}>AI Financial Insights</div>
            <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 1 }}>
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
            color: btnDisabled ? "var(--text-muted)" : "var(--button-text)",
            fontSize: 13, fontWeight: 700,
            cursor: btnDisabled ? "not-allowed" : "pointer",
            transition: "all 0.2s", flexShrink: 0, minWidth: 120, textAlign: "center",
          }}
        >
          {loading ? "Analyzing\u2026" : cooldown > 0 ? `Wait ${cooldown}s` : done ? "Regenerate" : "Get Insights"}
        </button>
      </div>

      {/* ── Disclaimer banner — always visible ── */}
      <div style={{
        display: "flex", gap: 10, alignItems: "flex-start",
        background: "rgba(245,158,11,0.07)", border: "1px solid rgba(245,158,11,0.25)",
        borderRadius: "var(--radius-md)", padding: "10px 13px", marginBottom: hasContent ? 14 : 0,
      }}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#f59e0b"
          strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1 }}>
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
          <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
        </svg>
        <p style={{ margin: 0, fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.6 }}>
          <strong style={{ color: "var(--color-orange)" }}>Not financial advice.</strong> These insights are generated by an AI model using your entered numbers and general knowledge. They may contain errors or outdated information. Always consult a qualified financial advisor and verify with authoritative sources before making any financial decisions.
        </p>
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
          borderRadius: "var(--radius-md)", padding: "14px 16px",
          opacity: loading ? 0.8 : 1, transition: "opacity 0.3s",
        }}>
          <AiText text={insights} />
          {loading && (
            <span style={{
              display: "inline-block", width: 7, height: 14,
              background: "#7c3aed", borderRadius: "var(--radius-sm)", marginLeft: 2,
              animation: "_ai_blink 1s step-end infinite",
              verticalAlign: "middle",
            }} />
          )}
        </div>
      )}

      {/* Reference sources — shown after generation completes */}
      {done && !loading && (
        <div style={{ marginTop: 14 }}>
          <div style={{ color: "var(--text-muted)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 8 }}>
            Verify with authoritative sources
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
            {SOURCES.map(s => (
              <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer"
                style={{
                  display: "inline-flex", alignItems: "center", gap: 5,
                  background: "var(--chip-bg)", border: "1px solid var(--card-border)",
                  borderRadius: "var(--radius-md)", padding: "5px 10px",
                  fontSize: 11, fontWeight: 600, color: "var(--text-secondary)",
                  textDecoration: "none", transition: "border-color 0.15s, color 0.15s",
                }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = "#7c3aed88"; e.currentTarget.style.color = "var(--text-primary)"; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--card-border)"; e.currentTarget.style.color = "var(--text-secondary)"; }}
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                  <polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
                </svg>
                {s.label}
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{
          background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.2)",
          borderRadius: "var(--radius-md)", padding: "12px 14px", marginTop: 10,
          color: C_RED, fontSize: 12, lineHeight: 1.6,
        }}>
          &#9888; {error}
        </div>
      )}
    </Card>
  );
}