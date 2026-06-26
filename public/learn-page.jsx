import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { HELP, LEARN_TABS } from "./help-content";
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Wallet, TrendingUp, Banknote, Goal} from "lucide-react"

// ── SVG tab icons ────────────────────────────────────────────────────────────
function TabIcon({ id, color = "currentColor" }) {
  const p = { width:15, height:15, viewBox:"0 0 24 24", fill:"none", stroke:color, strokeWidth:2.2, strokeLinecap:"round", strokeLinejoin:"round", style:{ flexShrink:0 } };
  if (id === "tax")    return <Wallet size="18"/>;
  if (id === "invest") return <TrendingUp size="18"/>;
  if (id === "loans")  return <Banknote size="18" />;
  if (id === "goals")  return <Goal size="18" />;
  return null;
}

// ── Section accordion ────────────────────────────────────────────────────────
function Section({ heading, body, accent, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ background:"var(--card-bg)", border:"1px solid var(--card-border)", borderRadius: "var(--radius-md)", overflow:"hidden" }}>
      <div
        onClick={() => setOpen(o => !o)}
        style={{ display:"flex", justifyContent:"space-between", alignItems:"center",
          padding:"12px 16px", cursor:"pointer",
          background:open ? "rgba(16,185,129,0.06)" : "transparent",
          userSelect:"none" }}
      >
        <span style={{ color:"var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", flex:1, paddingRight:8 }}>{heading}</span>
        <span style={{ color:"var(--text-muted)", flexShrink:0 }}>{open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}</span>
      </div>
      {open && (
        <div style={{ padding:"14px 16px", color:"var(--text-primary)", fontSize: "var(--fs-text)", lineHeight:1.8,
          whiteSpace:"pre-line", borderTop:`1px solid ${accent}25`, opacity:0.88 }}>
          {body}
        </div>
      )}
    </div>
  );
}

// ── Group of sections under a labelled heading ───────────────────────────────
function SectionGroup({ group, accent }) {
  const sections       = group.key ? (HELP[group.key]?.sections || []) : (group.sections || []);
  const resolvedAccent = "var(--color-green)";
  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", gap:8, marginTop:22, marginBottom:8 }}>
        <div style={{ width:2, height:12, borderRadius: "var(--radius-md)", background: "var(--accent-primary)", flexShrink:0 }} />
        <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform:"uppercase", letterSpacing:0.5,
          color:"var(--text-secondary)" }}>{group.title}</div>
      </div>
      <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
        {sections.map((s, i) => (
          <Section key={i} heading={s.heading} body={s.body} accent={resolvedAccent} defaultOpen={s.defaultOpen ?? (i === 0)} />
        ))}
      </div>
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────
export default function LearnPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(LEARN_TABS[0].id);

  const tab = LEARN_TABS.find(t => t.id === activeTab) || LEARN_TABS[0];

  return (
    <div style={{ minHeight:"100vh", background:"var(--app-bg)", paddingBottom:48 }}>

      {/* ── Sticky header ─────────────────────────────────────────────────── */}
      <div style={{ background:"var(--header-bg)", borderBottom:"1px solid var(--card-border)",
        padding:"13px 20px", display:"flex", alignItems:"center", gap:12,
        position:"sticky", top:0, zIndex:50 }}>
        <button
          onClick={() => navigate(-1)}
          style={{ display:"flex", alignItems:"center", justifyContent:"center",
            width:34, height:34, borderRadius:"50%",
            background:"var(--chip-bg)", border:"1px solid var(--card-border)",
            cursor:"pointer", color:"var(--text-secondary)", flexShrink:0 }}
        >
          <ChevronLeft size={18} />
        </button>
        <div style={{ flex:1 }}>
          <div style={{ fontSize: "var(--fs-subheading)", fontWeight: "var(--fw-bold)", color:"var(--text-primary)" }}>Finance Concepts</div>
          <div style={{ fontSize: "var(--fs-subtext)", color:"var(--text-secondary)" }}>Glossary & plain-language guides</div>
        </div>
      </div>

      {/* ── Tab bar ───────────────────────────────────────────────────────── */}
      <div style={{ background:"var(--header-bg)", borderBottom:"1px solid var(--card-border)",
        display:"flex", gap:0, overflowX:"auto", position:"sticky", top:62, zIndex:49 }}>
        {LEARN_TABS.map(t => {
          const isActive = t.id === activeTab;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              style={{ display:"flex", alignItems:"center", gap:7,
                padding:"11px 16px", border:"none", background:"none", cursor:"pointer",
                fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
                color:isActive ? "var(--accent-primary)" : "var(--text-secondary)",
                borderBottom:isActive ? "2px solid var(--accent-primary)" : "2px solid transparent",
                whiteSpace:"nowrap", transition:"all 0.15s", flexShrink:0 }}>
              <TabIcon id={t.id} color={isActive ? "var(--accent-primary)" : "var(--text-secondary)"} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ── Content ───────────────────────────────────────────────────────── */}
      <div style={{ maxWidth:720, margin:"0 auto", padding:"0 16px" }}>

        {/* Tab intro */}
        <div style={{ marginTop:22, marginBottom:4, padding:"14px 16px",
          background:"rgba(16,185,129,0.06)", border:"1px solid rgba(16,185,129,0.15)",
          borderRadius: "var(--radius-md)", fontSize: "var(--fs-text)", lineHeight:1.75, color:"var(--text-secondary)" }}>
          {tab.intro}
        </div>

        {/* Section groups */}
        {tab.groups.map((group, i) => (
          <SectionGroup key={i} group={group} accent={tab.accent} />
        ))}
      </div>
    </div>
  );
}
