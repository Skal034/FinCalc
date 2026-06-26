// ─────────────────────────────────────────────────────────────────────────────
// TAB INSIGHT CARD  •  Focused AI panels embedded in individual dashboard tabs
//
// Each instance is independent: its own sessionStorage cache keyed by topic+user.
// Streams via the same /api/ai-insights endpoint with an added `topic` field.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useRef } from "react";
import { apiFetchStream } from "./api";

const DASH_GRAD = "var(--gemini-gradient)";

// ── Simple markdown renderer (mirrors ai-insights.jsx AiText — not exported there) ──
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

        if (/^[-•]\s/.test(t)) {
          return (
            <div key={i} style={{ display: "flex", gap: 8, marginTop: 4, paddingLeft: 4 }}>
              <span style={{ color: "var(--text-muted)", flexShrink: 0 }}>&bull;</span>
              <span>{renderBold(t.replace(/^[-•]\s/, ""))}</span>
            </div>
          );
        }

        return <div key={i} style={{ marginTop: 4 }}>{renderBold(t)}</div>;
      })}
    </div>
  );
}

// ── Compact profile select ────────────────────────────────────────────────────
function ProfileSelect({ label, value, onChange, options }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", fontWeight: "var(--fw-bold)", whiteSpace: "nowrap" }}>
        {label}
      </span>
      <select
        value={value || ""}
        onChange={e => onChange(e.target.value || null)}
        style={{
          fontSize: "var(--fs-subtext)", padding: "3px 8px",
          borderRadius: "var(--radius-md)",
          border: "1px solid var(--input-border)",
          background: "var(--input-bg)",
          color: value ? "var(--text-primary)" : "var(--text-muted)",
          cursor: "pointer",
        }}
      >
        <option value="">Not set</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

const AGE_OPTIONS = [
  { value: "20s",  label: "20s"  },
  { value: "30s",  label: "30s"  },
  { value: "40s",  label: "40s"  },
  { value: "50s+", label: "50s+" },
];

const RISK_OPTIONS = [
  { value: "very_conservative", label: "Very Conservative" },
  { value: "conservative",      label: "Conservative"      },
  { value: "moderate",          label: "Moderate"          },
  { value: "aggressive",        label: "Aggressive"        },
  { value: "very_aggressive",   label: "Very Aggressive"   },
];

// ── Cache helpers ─────────────────────────────────────────────────────────────
const CACHE_TTL = 60 * 60 * 1000;

function cacheKey(topic, userId) { return `aiInsights_v2_${topic}_${userId || "anon"}`; }

function cacheLoad(key) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry?.text || Date.now() - entry.generatedAt > CACHE_TTL) return null;
    return entry;
  } catch { return null; }
}

function cacheSave(key, text) {
  try { sessionStorage.setItem(key, JSON.stringify({ text, generatedAt: Date.now() })); } catch {}
}

function cacheClear(key) {
  try { sessionStorage.removeItem(key); } catch {}
}

function ageLabel(generatedAt) {
  const secs = Math.floor((Date.now() - generatedAt) / 1000);
  if (secs < 60)   return "just now";
  if (secs < 3600) return `${Math.floor(secs / 60)} min ago`;
  return `${Math.floor(secs / 3600)} h ago`;
}

// ── TabInsightCard ────────────────────────────────────────────────────────────
const COOLDOWN_SECS = 30;

/**
 * @param {string}   topic               — "portfolio"|"tax"|"goals"|"debt"|"insurance"|"retirement"
 * @param {string}   title               — Card heading
 * @param {string}   [description]       — Short subtitle
 * @param {object}   payload             — Data forwarded to the backend prompt builder
 * @param {string}   [userId]            — Firebase UID for per-user cache isolation
 * @param {string}   [accentColor]       — Left-border accent colour
 * @param {string}   [ageGroup]          — Controlled value: "20s"|"30s"|"40s"|"50s+"
 * @param {string}   [riskAppetite]      — Controlled value: "very_conservative" … "very_aggressive"
 * @param {function} [onAgeGroupChange]  — Called with new value (or null) when user changes age
 * @param {function} [onRiskChange]      — Called with new value (or null) when user changes risk
 */
export default function TabInsightCard({
  topic,
  title,
  description = "",
  payload = {},
  userId = null,
  accentColor = DASH_GRAD,
  ageGroup = null,
  riskAppetite = null,
  onAgeGroupChange,
  onRiskChange,
}) {
  const [insights,  setInsights]  = useState("");
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState(null);
  const [done,      setDone]      = useState(false);
  const [cooldown,  setCooldown]  = useState(0);
  const [cachedAt,  setCachedAt]  = useState(null);
  const [ageStr,    setAgeStr]    = useState("");

  const ck = cacheKey(topic, userId);
  const showProfile = !!(onAgeGroupChange || onRiskChange);

  // Load cache when user or topic changes
  useEffect(() => {
    setInsights("");
    setDone(false);
    setError(null);
    setCachedAt(null);
    setAgeStr("");
    setCooldown(0);
    const entry = cacheLoad(ck);
    if (entry) {
      setInsights(entry.text);
      setDone(true);
      setCachedAt(entry.generatedAt);
      setAgeStr(ageLabel(entry.generatedAt));
      const elapsed   = Math.floor((Date.now() - entry.generatedAt) / 1000);
      const remaining = COOLDOWN_SECS - elapsed;
      if (remaining > 0) setCooldown(remaining);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, topic]);

  // Age label ticker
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cooldown > 0]);

  const generate = async () => {
    if (loading || cooldown > 0) return;
    setLoading(true);
    setError(null);
    setInsights("");
    setDone(false);
    setCachedAt(null);
    cacheClear(ck);
    try {
      let text = "";
      await apiFetchStream("/api/ai-insights", { ...payload, topic }, (chunk) => {
        text += chunk;
        setInsights(text);
      });
      setDone(true);
      setCooldown(COOLDOWN_SECS);
      cacheSave(ck, text);
      setCachedAt(Date.now());
      setAgeStr("just now");
    } catch (e) {
      setError(e?.message || "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const btnDisabled = loading || cooldown > 0;
  const hasContent  = insights || loading || error;

  return (
    <div style={{
      background: "var(--card-bg)",
      border: `1px solid var(--card-border)`,
      borderRadius: "var(--radius-lg)",
      padding: "16px 18px",
      marginTop: 12,
    }}>
      {/* ── Title row ── */}
      <div style={{
        display: "flex", alignItems: "flex-start", justifyContent: "space-between",
        flexWrap: "wrap", gap: 10,
      }}>
        <div>
          <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{title}</div>
          {description && (
            <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginTop: 2 }}>
              {description}
              {cachedAt && !loading && (
                <span style={{ marginLeft: 6, opacity: 0.7 }}>· Generated {ageStr}</span>
              )}
            </div>
          )}
        </div>
        <button
          onClick={generate}
          disabled={btnDisabled}
          style={{
            background: btnDisabled ? "var(--chip-bg)" : accentColor,
            border: "none", borderRadius: "var(--radius-md)", padding: "8px 16px",
            color: btnDisabled ? "var(--text-muted)" : "var(--color-white)",
            fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
            cursor: btnDisabled ? "not-allowed" : "pointer",
            transition: "all 0.2s", flexShrink: 0, minWidth: 110, textAlign: "center",
          }}
        >
          {loading ? "Analysing…" : cooldown > 0 ? `Wait ${cooldown}s` : done ? "Regenerate" : "Analyse"}
        </button>
      </div>

      {/* ── Profile row (age + risk) ── */}
      {showProfile && (
        <div style={{
          display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center",
          marginTop: 10, paddingTop: 10,
          borderTop: "1px solid var(--row-border)",
        }}>
          <ProfileSelect
            label="Age group"
            value={ageGroup}
            onChange={onAgeGroupChange}
            options={AGE_OPTIONS}
          />
          <ProfileSelect
            label="Risk appetite"
            value={riskAppetite}
            onChange={onRiskChange}
            options={RISK_OPTIONS}
          />
        </div>
      )}

      {/* ── Spinner before first chunk ── */}
      {loading && !insights && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0 4px", color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>
          <div style={{
            width: 14, height: 14, border: "2px solid var(--accent-primary)",
            borderTopColor: "transparent", borderRadius: "50%",
            animation: "_tab_ai_spin 0.8s linear infinite", flexShrink: 0,
          }} />
          Analysing your data&hellip;
        </div>
      )}

      {/* ── Streaming output ── */}
      {insights && (
        <div style={{
          background: "var(--card-bg-subtle)", border: "1px solid var(--row-border)",
          borderRadius: "var(--radius-md)", padding: "12px 14px", marginTop: 12,
          opacity: loading ? 0.8 : 1, transition: "opacity 0.3s",
        }}>
          <AiText text={insights} />
          {loading && (
            <span style={{
              display: "inline-block", width: 6, height: 13,
              borderRadius: "var(--radius-sm)", marginLeft: 2,
              animation: "_tab_ai_blink 1s step-end infinite",
              verticalAlign: "middle", background: "var(--text-muted)",
            }} />
          )}
        </div>
      )}

      {/* ── Error ── */}
      {error && (
        <div style={{
          background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.2)",
          borderRadius: "var(--radius-md)", padding: "10px 12px", marginTop: 10,
          color: "var(--accent-danger)", fontSize: "var(--fs-subtext)", lineHeight: 1.6,
        }}>
          &#9888; {error}
        </div>
      )}

      <style>{`
        @keyframes _tab_ai_spin  { to { transform: rotate(360deg); } }
        @keyframes _tab_ai_blink { 0%,100% { opacity:1; } 50% { opacity:0; } }
      `}</style>
    </div>
  );
}
