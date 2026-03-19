import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { HELP, LEARN_TABS } from "./help-content";

const FONT = "'Inter', sans-serif";

// ── SVG tab icons ────────────────────────────────────────────────────────────
function TabIcon({ id, color = "currentColor" }) {
  const p = { width:15, height:15, viewBox:"0 0 24 24", fill:"none", stroke:color, strokeWidth:2.2, strokeLinecap:"round", strokeLinejoin:"round", style:{ flexShrink:0 } };
  if (id === "tax")    return <svg {...p}><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>;
  if (id === "invest") return <svg {...p}><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>;
  if (id === "loans")  return <svg {...p}><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>;
  if (id === "goals")  return <svg {...p}><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>;
  return null;
}

// ── Section accordion ────────────────────────────────────────────────────────
function Section({ heading, body, accent, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ background:"var(--card-bg)", border:`1px solid ${accent}30`, borderRadius:10, overflow:"hidden" }}>
      <div
        onClick={() => setOpen(o => !o)}
        style={{ display:"flex", justifyContent:"space-between", alignItems:"center",
          padding:"12px 16px", cursor:"pointer",
          background:open ? `${accent}18` : "transparent",
          userSelect:"none" }}
      >
        <span style={{ color:"var(--text-primary)", fontWeight:700, fontSize:14, flex:1, paddingRight:8 }}>{heading}</span>
        <span style={{ color:accent, fontSize:10, fontWeight:800, flexShrink:0 }}>{open ? "▲" : "▼"}</span>
      </div>
      {open && (
        <div style={{ padding:"14px 16px", color:"var(--text-primary)", fontSize:14, lineHeight:1.8,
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
  const resolvedAccent = group.key ? (HELP[group.key]?.accent  || accent) : accent;
  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", gap:8, marginTop:22, marginBottom:8 }}>
        <div style={{ width:3, height:14, borderRadius:2, background:resolvedAccent, flexShrink:0 }} />
        <div style={{ fontSize:11, fontWeight:800, textTransform:"uppercase", letterSpacing:0.9,
          color:resolvedAccent }}>{group.title}</div>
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
    <div style={{ minHeight:"100vh", background:"var(--app-bg)", fontFamily:FONT, paddingBottom:48 }}>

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
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 19l-7-7 7-7"/>
          </svg>
        </button>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:16, fontWeight:800, color:"var(--text-primary)" }}>Finance Concepts</div>
          <div style={{ fontSize:11, color:"var(--text-secondary)" }}>Glossary & plain-language guides</div>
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
                fontSize:13, fontWeight:isActive ? 800 : 500,
                color:isActive ? t.accent : "var(--text-secondary)",
                borderBottom:isActive ? `2.5px solid ${t.accent}` : "2.5px solid transparent",
                whiteSpace:"nowrap", transition:"all 0.15s", flexShrink:0 }}>
              <TabIcon id={t.id} color={isActive ? t.accent : "var(--text-secondary)"} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ── Content ───────────────────────────────────────────────────────── */}
      <div style={{ maxWidth:720, margin:"0 auto", padding:"0 16px" }}>

        {/* Tab intro */}
        <div style={{ marginTop:22, marginBottom:4, padding:"14px 16px",
          background:`${tab.accent}12`, border:`1px solid ${tab.accent}35`,
          borderRadius:12, fontSize:14, lineHeight:1.75, color:"var(--text-primary)", opacity:0.9 }}>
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
