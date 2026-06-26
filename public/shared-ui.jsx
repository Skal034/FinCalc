// ═════════════════════════════════════════════════════════════════════════════
// SHARED UI — Single source of truth for all FinCalc components
// Import from this file in every calculator to ensure visual consistency.
// ═════════════════════════════════════════════════════════════════════════════

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { usePWAInstall } from "./pwa-utils";
import { useNavigate } from "react-router-dom";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { auth, googleProvider } from "./firebase-config";
import { useAuth } from "./auth-context";
import { useIsMobile } from "./use-mobile";
import { AlertTriangle, Check, Calculator, Delete, Copy, X, BarChart3, TextCursorInput, Pencil, Plus, ChevronDown, ChevronUp, ChevronRight, Pen, Info, AlertOctagon, CheckCircle2, Lightbulb, Menu, ReceiptIndianRupee, Shield, Zap, Trophy, Flame, Award, Heart, Sparkles, CheckCircle, TrendingUp, PieChart, ShieldCheck, Star, Target, Sunrise, RefreshCw, ArrowDownCircle, Lock, FileText, Briefcase, BarChart2, Home, Cpu, Umbrella, ArrowRight, FileDown, DollarSign, Calendar, Gift, HeartPulse, Car, BookOpen, Mail, Crown } from "lucide-react";
import { MILESTONES, HABITS } from "./progression.js";
import { useRazorpayCheckout } from "./razorpay-checkout.jsx";

// ── Formatters ────────────────────────────────────────────────────────────────
export const inr = n =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(Math.abs(n)));
export const cur = n => `${n < 0 ? "–" : ""}₹${inr(n)}`;
export const lakh = n => {
  const abs = Math.abs(n), sign = n < 0 ? "–" : "";
  if (abs >= 10_000_000) return `${sign}₹${(abs / 10_000_000).toFixed(2)} Cr`;
  if (abs >= 100_000)    return `${sign}₹${(abs / 100_000).toFixed(2)} L`;
  return cur(n);
};
export const pct = n => `${Number(n).toFixed(2)}%`;

/**
 * Format a number string with Indian-style comma grouping (1,00,000).
 * Accepts strings that may already contain commas, partial decimals like "1.",
 * or a plain JS number. Returns the formatted display string.
 */
export function fmtINR(str) {
  if (str === "" || str === null || str === undefined) return "";
  const s = String(str).replace(/,/g, "");
  const dotIdx = s.indexOf(".");
  const intPart = dotIdx >= 0 ? s.slice(0, dotIdx) : s;
  const decPart = dotIdx >= 0 ? s.slice(dotIdx) : ""; // includes the dot itself
  if (!intPart) return decPart;                        // e.g. just "." or ".5"
  if (intPart.length <= 3) return intPart + decPart;
  // Last 3 digits, then groups of 2 reading left
  let result = intPart.slice(-3);
  let rem    = intPart.slice(0, -3);
  while (rem.length > 2) { result = rem.slice(-2) + "," + result; rem = rem.slice(0, -2); }
  return rem + "," + result + decPart;
}

// ── Design tokens ─────────────────────────────────────────────────────────────

// Typography scale — single source of truth. Spread into inline style objects.
export const SECTION_LABEL = { fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, color: "var(--accent-secondary)" };
export const CARD_LABEL    = { fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5 };
export const BODY_SM       = { fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-normal)" };
export const BODY          = { fontSize: "var(--fs-text)", fontWeight: "var(--fw-normal)" };
export const VALUE_SM      = { fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" };
export const VALUE         = { fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)" };

/** Pie/donut fill colours — index-matched across all calculators. */
export const PIE_COLORS = ["var(--color-green)", "var(--color-red)", "var(--color-orange)", "var(--color-blue)", "var(--color-slate-muted)"];

/** Standard bar-top radius for BarChart bars. */
export const BAR_RADIUS = [6, 6, 0, 0];

/** Primary chart height (px). */
export const CHART_HEIGHT = 300;

/** Secondary / compact chart height (px). */
export const CHART_HEIGHT_SM = 240;

/** Recharts axis tick style — same in every chart. */
export const AXIS_TICK = { fill: "var(--text-muted)", fontSize: "var(--fs-subtext)" };

/** Y-axis tick formatter — auto Cr / L / k. */
export const yFmt = v =>
  v >= 10_000_000 ? `${(v / 10_000_000).toFixed(1)}Cr`
  : v >= 100_000  ? `${(v / 100_000).toFixed(0)}L`
  : v >= 1_000    ? `${(v / 1_000).toFixed(0)}k`
  : v;

/** Base style for every text input / select. */
export const inputBase = {
  width: "100%", boxSizing: "border-box",
  background: "var(--input-bg)", border: "1.5px solid var(--input-border)",
  borderRadius: "var(--radius-md)", color: "var(--input-text)", fontSize: "var(--fs-subheading)", fontWeight: "var(--fw-bold)",
  outline: "none", transition: "border-color 0.2s",
};

// ── Internal hex→rgba helper ───────────────────────────────────────────────────
function hr(value, a) {
  if (!value) return `rgba(0,0,0,${a})`;
  if (value.startsWith("var(")) {
    const match = value.match(/^var\((--[a-zA-Z0-9-_]+)\)$/);
    if (match) return `rgba(var(${match[1]}-rgb),${a})`;
    return `rgba(0,0,0,${a})`;
  }
  if (!value.startsWith("#")) return `rgba(0,0,0,${a})`;
  const r = parseInt(value.slice(1,3),16), g = parseInt(value.slice(3,5),16), b = parseInt(value.slice(5,7),16);
  return `rgba(${r},${g},${b},${a})`;
}

// ── Inject keyframes once at module load (safe in SSR-free environments) ──────
if (typeof document !== "undefined" && !document.getElementById("_fincalc_kf")) {
  const s = document.createElement("style");
  s.id = "_fincalc_kf";
  s.textContent = `
    @keyframes _fincalc_pulse  { 0%,100%{opacity:1} 50%{opacity:0.35} }
    @keyframes _fincalc_fadein { from{opacity:0;transform:translateY(-4px)} to{opacity:1;transform:translateY(0)} }
    @keyframes _fincalc_spin   { to{transform:rotate(360deg)} }
    @keyframes _fincalc_scalein{ from{opacity:0;transform:scale(0.92)} to{opacity:1;transform:scale(1)} }
  `;
  document.head.appendChild(s);
}

// ══════════════════════════════════════════════════════════════════════════════
// LAYOUT PRIMITIVES
// ══════════════════════════════════════════════════════════════════════════════

/** Consistent card with border, background and uniform padding. */
export const Card = ({ children, style }) => (
  <div style={{ background:"var(--card-bg)", border:"1px solid var(--card-border)", borderRadius:"var(--radius-md)", padding:24, ...style }}>
    {children}
  </div>
);

// ── Shared Button Components ───────────────────────────────────────────────────

/** Primary action button — accent background, white text. */
export function PrimaryButton({ children, onClick, disabled, loading, style, type = "button", size = "md" }) {
  const PAD = size === "sm" ? "6px 12px" : size === "lg" ? "11px 22px" : "9px 18px";
  const FS  = "var(--fs-text)";
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      style={{
        background: (disabled || loading) ? "var(--chip-bg)" : "var(--accent-primary)",
        border: "none",
        borderRadius: "var(--radius-md)",
        color: (disabled || loading) ? "var(--text-muted)" : "var(--button-text)",
        cursor: (disabled || loading) ? "not-allowed" : "pointer",
        fontSize: FS, fontWeight: "var(--fw-bold)",
        padding: PAD,
        display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
        transition: "opacity 0.15s",
        flexShrink: 0,
        ...style,
      }}
    >
      {children}
    </button>
  );
}

/** Secondary / cancel button — transparent background, muted border. */
export function SecondaryButton({ children, onClick, disabled, style, type = "button", size = "md" }) {
  const PAD = size === "sm" ? "6px 12px" : size === "lg" ? "11px 22px" : "9px 18px";
  const FS  = "var(--fs-text)";
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      style={{
        background: "transparent",
        border: "1px solid var(--row-border)",
        borderRadius: "var(--radius-md)",
        color: "var(--text-muted)",
        cursor: disabled ? "not-allowed" : "pointer",
        fontSize: FS, fontWeight: "var(--fw-bold)",
        padding: PAD,
        display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
        transition: "border-color 0.15s, color 0.15s",
        flexShrink: 0,
        ...style,
      }}
    >
      {children}
    </button>
  );
}

/** Dashed outline "+ Add …" button used for adding new list items. */
export function AddItemButton({ children, onClick, style, disabled, title }) {
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      title={title}
      style={{
        display: "inline-flex", alignItems: "center", gap: 6,
        background: disabled ? "var(--chip-bg)" : "rgba(var(--accent-primary-rgb),0.07)",
        border: disabled ? "1.5px dashed var(--card-border)" : "1.5px dashed var(--accent-primary)",
        borderRadius: "var(--radius-md)",
        color: disabled ? "var(--text-disabled)" : "var(--accent-primary)",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1,
        fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
        padding: "7px 14px",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

/** Danger / destructive action button — red tint, used for Cancel / Delete in edit contexts. */
export function DangerButton({ children, onClick, disabled, style, type = "button", size = "md" }) {
  const PAD = size === "sm" ? "5px 10px" : size === "lg" ? "11px 22px" : "9px 18px";
  const FS  = "var(--fs-text)";
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      style={{
        background: "rgba(var(--accent-danger-rgb),0.1)",
        border: "1px solid rgba(var(--accent-danger-rgb),0.25)",
        borderRadius: "var(--radius-md)",
        color: "var(--accent-danger)",
        cursor: disabled ? "not-allowed" : "pointer",
        fontSize: FS, fontWeight: "var(--fw-bold)",
        padding: PAD,
        display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
        transition: "opacity 0.15s",
        flexShrink: 0,
        ...style,
      }}
    >
      {children}
    </button>
  );
}

/** Small coloured status/category badge chip. */
export function Badge({ children, color = "var(--accent-primary)", bg, style }) {
  return (
    <span style={{
      display: "inline-block",
      background: bg ?? `color-mix(in srgb, ${color} 15%, transparent)`,
      color,
      fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)",
      padding: "2px 7px",
      borderRadius: "var(--radius-md)",
      flexShrink: 0,
      ...style,
    }}>
      {children}
    </span>
  );
}

// ── Section heading with emerald accent bar. ──────────────────────────────────
export const SectionTitle = ({ children, accent = "var(--accent-primary)" }) => (
  <h3 style={{ margin:"0 0 16px", color:"var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", display:"flex", alignItems:"center", gap:8, textTransform:"uppercase", letterSpacing:0.5 }}>
    <span style={{ width:2, height:12, background:accent, borderRadius: "var(--radius-md)", display:"inline-block", flexShrink:0 }} />
    {children}
  </h3>
);

/**
 * Full-screen loading overlay and/or error banner for calculator pages.
 *
 * When `loading` is true: renders a fixed, blurred full-screen overlay with a
 * centred card (spinner + label) — identical in feel to the passphrase modal
 * so the user always knows the app is busy.
 *
 * When `error` is set (and not loading): renders a non-blocking red banner so
 * the user can read the error while still seeing the last calculated values.
 *
 * Renders nothing when both are falsy.
 */
export function CalcStatusBar({ loading, error }) {
  if (!loading && !error) return null;

  if (loading) {
    return (
      <div style={{
        position:"fixed", inset:0,
        background:"rgba(0,0,0,0.55)",
        backdropFilter:"blur(14px)", WebkitBackdropFilter:"blur(14px)",
        zIndex:9990,
        display:"flex", alignItems:"center", justifyContent:"center",
        animation:"_fincalc_fadein 0.18s ease",
      }}>
        <div style={{
          background:"var(--card-bg)",
          border:"1px solid var(--card-border)",
          borderRadius: "var(--radius-md)",
          padding:"36px 48px",
          display:"flex", flexDirection:"column", alignItems:"center", gap:18,
          boxShadow:"0 32px 80px rgba(0,0,0,0.6)",
          animation:"_fincalc_scalein 0.2s ease",
          minWidth:200,
        }}>
          <div style={{
            width:40, height:40,
            border:"3.5px solid rgba(148,163,184,0.15)",
            borderTopColor:"var(--accent-primary)",
            borderRadius:"50%",
            animation:"_fincalc_spin 0.75s linear infinite",
          }} />
          <div style={{ color:"var(--text-secondary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", letterSpacing:0.2 }}>
            Calculating…
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ background:"rgba(var(--accent-danger-rgb),0.08)", borderBottom:"1px solid rgba(var(--accent-danger-rgb),0.18)", padding:"8px 24px", display:"flex", alignItems:"center", gap:8, fontSize: "var(--fs-text)", color:"var(--accent-danger)", fontWeight: "var(--fw-bold)", animation:"_fincalc_fadein 0.2s ease" }}>
      <AlertTriangle size={16} color="var(--accent-danger)" style={{ flexShrink: 0, marginTop: 1 }} />
      <span>{error} — showing last calculated values</span>
    </div>
  );
}

/** Data row used in breakdown tables. highlight: "green"|"red"|"yellow". */
export const Row = ({ label, value, bold, highlight, muted, sub }) => (
  <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"9px 0", borderBottom:"1px solid var(--row-border)", opacity:muted?0.45:1 }}>
    <span style={{ color:bold?"var(--text-heading)":"var(--text-secondary)", fontSize:sub?"var(--fs-subtext)":"var(--fs-text)", fontWeight:bold?"var(--fw-bold)":"var(--fw-normal)" }}>{label}</span>
    <span style={{
      color: highlight==="green"?"var(--accent-primary)":highlight==="red"?"var(--accent-danger)":highlight==="yellow"?"var(--accent-warning)":"var(--text-primary)",
      fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
      background: highlight?(highlight==="green"?"rgba(16,185,129,0.1)":highlight==="red"?"rgba(244,63,94,0.1)":"rgba(245,158,11,0.1)"):"transparent",
      padding:highlight?"2px 8px":"0", borderRadius:"var(--radius-sm)",
    }}>{value}</span>
  </div>
);

/** Summary stat card — uniform height/padding across all calculators. */
export const StatCard = ({ label, value, sub, col, bg, border }) => (
  <div style={{ background:bg, border:`1px solid ${border}`, borderRadius:"var(--radius-md)", padding:"10px 14px", height:"100%", boxSizing:"border-box", display:"flex", flexDirection:"column", justifyContent:"center" }}>
    <div style={{ marginBottom:4 }}>
      <div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", letterSpacing:0.2 }}>{label}</div>
    </div>
    <div style={{ color:col, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-heading)", lineHeight:1.15, marginBottom:sub?2:0 }}>{value}</div>
    {sub && <div style={{ color:"var(--text-faint)", fontSize: "var(--fs-subtext)", marginTop:2 }}>{sub}</div>}
  </div>
);

// ══════════════════════════════════════════════════════════════════════════════
// FORM CONTROLS  (accent = theme primary colour, drives focus ring)
// ══════════════════════════════════════════════════════════════════════════════

export function Input({ label, value, onChange, prefix="₹", suffix, hint, disabled, accent="var(--accent-primary)", tip }) {
  const isRupee = prefix === "₹";
  const toDisplay = v => (v === 0 || v === "") ? "" : (isRupee ? fmtINR(String(v)) : String(v));
  const [raw, setRaw] = useState(() => toDisplay(value));
  useMemo(() => { setRaw(toDisplay(value)); }, [value]);

  const handleChange = e => {
    const typed = e.target.value;
    if (isRupee) {
      const stripped = typed.replace(/,/g, "");
      if (stripped === "" || /^\d*\.?\d*$/.test(stripped)) {
        setRaw(stripped ? fmtINR(stripped) : "");
        onChange(parseFloat(stripped) || 0);
      }
    } else {
      setRaw(typed);
      onChange(parseFloat(typed) || 0);
    }
  };
  const handleBlur = e => {
    e.target.style.borderColor = "var(--input-border)";
    if (!raw || raw === "-") { setRaw(""); onChange(0); }
    else {
      const stripped = raw.replace(/,/g, "");
      const num = parseFloat(stripped) || 0;
      setRaw(isRupee ? (num ? fmtINR(String(num)) : "") : (num ? String(num) : ""));
    }
  };
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>
        {label}{tip && <FieldHelp tip={tip} accent={accent} />}{hint&&<span style={{ color:"var(--text-faint)", fontWeight: "var(--fw-normal)", textTransform:"none", marginLeft:6 }}>({hint})</span>}
      </label>
      <div style={{ position:"relative" }}>
        {prefix&&<span style={{ position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", color:"var(--text-muted)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", zIndex:1 }}>{prefix}</span>}
        <input type="text" inputMode="decimal" value={raw} placeholder="0" disabled={disabled}
          onChange={handleChange}
          onFocus={e=>!disabled&&(e.target.style.borderColor=accent)}
          onBlur={handleBlur}
          style={{ ...inputBase, padding:`11px ${suffix?"42px":"13px"} 11px ${prefix?"28px":"13px"}`, opacity:disabled?0.45:1, cursor:disabled?"not-allowed":"text" }}
        />
        {suffix&&<span style={{ position:"absolute", right:12, top:"50%", transform:"translateY(-50%)", color:"var(--text-muted)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)" }}>{suffix}</span>}
      </div>
    </div>
  );
}

export function CappedInput({ label, value, onChange, limit, hint, accent="var(--accent-primary)", tip }) {
  const toDisplay = v => (v === 0 || v === "") ? "" : fmtINR(String(v));
  const [raw, setRaw] = useState(() => toDisplay(value));
  useMemo(() => { setRaw(toDisplay(value)); }, [value]);
  const safeLimit = Math.round(limit);
  const parsed = parseFloat(raw.replace(/,/g, "")) || 0;
  const over = safeLimit !== Infinity && parsed > safeLimit;

  const handleChange = e => {
    const stripped = e.target.value.replace(/,/g, "");
    if (stripped === "" || /^\d*\.?\d*$/.test(stripped)) {
      setRaw(stripped ? fmtINR(stripped) : "");
      const v = parseFloat(stripped) || 0;
      if (safeLimit === Infinity || v <= safeLimit) onChange(v);
    }
  };
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>
        {label}{tip && <FieldHelp tip={tip} accent={accent} />}
        {safeLimit!==Infinity&&<span style={{ color:"var(--text-faint)", fontWeight: "var(--fw-normal)", textTransform:"none", marginLeft:6 }}>max {cur(safeLimit)}</span>}
      </label>
      <div style={{ position:"relative" }}>
        <span style={{ position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", color:"var(--text-muted)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", zIndex:1 }}>₹</span>
        <input type="text" inputMode="decimal" value={raw} placeholder="0"
          onChange={handleChange}
          onFocus={e=>e.target.style.borderColor=over?"var(--accent-danger)":accent}
          onBlur={e=>{e.target.style.borderColor=over?"var(--accent-danger)":"var(--input-border)";if(!raw){setRaw("");onChange(0);}}}
          style={{ ...inputBase, padding:"11px 13px 11px 28px", borderColor:over?"var(--accent-danger)":"var(--input-border)" }}
        />
      </div>
      {over&&<div style={{ color:"var(--accent-danger)", fontSize: "var(--fs-subtext)", marginTop:4, fontWeight: "var(--fw-bold)", display:"flex", alignItems:"center", gap:4 }}><AlertTriangle size={16} color="var(--accent-danger)" style={{ flexShrink: 0, marginTop: 1 }} />Exceeds limit of {cur(safeLimit)}</div>}
      {!over&&safeLimit!==Infinity&&safeLimit>0&&value>0&&<div style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop:4 }}>Used {((value/safeLimit)*100).toFixed(0)}% of limit</div>}
    </div>
  );
}

export const ReadOnlyField = ({ label, value, formulaHint, accent="var(--accent-primary)" }) => (
  <div style={{ marginBottom:16 }}>
    <label style={{ display:"block", color:"var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>
      {label}
      <span style={{ marginLeft:8, background:hr(accent,0.15), color:accent, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding:"1px 7px", borderRadius:"var(--radius-full)" }}>AUTO</span>
    </label>
    <div className="flex-row-lock" style={{ ...inputBase, padding:"12px 14px", background:hr(accent,0.06), border:`1.5px solid ${hr(accent,0.2)}`, color:accent, cursor:"not-allowed", display:"flex", alignItems:"center", justifyContent:"space-between", gap:8 }}>
      <span style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)" }}>{value}</span>
      {formulaHint&&<span style={{ fontSize: "var(--fs-subtext)", background:hr(accent,0.12), padding:"3px 10px", borderRadius: "var(--radius-md)", whiteSpace:"nowrap", color:accent }}>{formulaHint}</span>}
    </div>
  </div>
);

export function EPFDropdown({ value, onChange, accent="var(--accent-primary)" }) {
  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:"block", color:"var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>Employer EPF % of Basic (PF)</label>
      <div style={{ position:"relative" }}>
        <select value={value} onChange={e=>onChange(parseFloat(e.target.value))}
          onFocus={e=>e.target.style.borderColor=accent} onBlur={e=>e.target.style.borderColor="var(--input-border)"}
          style={{ ...inputBase, padding:"11px 40px 11px 14px", appearance:"none", WebkitAppearance:"none", cursor:"pointer" }}>
          {Array.from({length:13},(_,i)=>i).map(v=>(<option key={v} value={v} style={{ background:"var(--tooltip-bg)", color:"var(--text-primary)" }}>{v}%{v===12?" (Standard)":v===0?" (No EPF)":""}</option>))}
        </select>
        <span style={{ position:"absolute", right:14, top:"50%", transform:"translateY(-50%)", pointerEvents:"none", color:"var(--text-muted)" }}><ChevronDown size={12} /></span>
      </div>
    </div>
  );
}

export function Select({ label, value, onChange, options, accent="var(--accent-primary)" }) {
  return (
    <div style={{ marginBottom:16 }}>
      {label&&<label style={{ display:"block", color:"var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>{label}</label>}
      <div style={{ position:"relative" }}>
        <select value={value} onChange={e=>onChange(e.target.value)}
          onFocus={e=>e.target.style.borderColor=accent} onBlur={e=>e.target.style.borderColor="var(--input-border)"}
          style={{ ...inputBase, padding:"11px 38px 11px 13px", appearance:"none", WebkitAppearance:"none", cursor:"pointer" }}>
          {options.map(([v,l])=>(<option key={v} value={v} style={{ background:"var(--tooltip-bg)", color:"var(--text-primary)" }}>{l}</option>))}
        </select>
        <span style={{ position:"absolute", right:12, top:"50%", transform:"translateY(-50%)", pointerEvents:"none", color:"var(--text-muted)" }}><ChevronDown size={12} /></span>
      </div>
    </div>
  );
}

export function Toggle({ label, value, onChange, accent="var(--accent-primary)", tip }) {
  return (
    <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
      <span style={{ color:"var(--text-secondary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)" }}>{label}{tip && <FieldHelp tip={tip} accent={accent} />}</span>
      <div onClick={()=>onChange(!value)} style={{ width:46, height:24, borderRadius:"var(--radius-full)", cursor:"pointer", position:"relative", background:value?accent:"var(--input-border)", transition:"background 0.2s" }}>
        <div style={{ position:"absolute", top:3, left:value?24:3, width:18, height:18, borderRadius:"50%", background:"var(--button-text)", transition:"left 0.2s", boxShadow:"0 1px 4px rgba(0,0,0,0.3)" }} />
      </div>
    </div>
  );
}

export function FlexBar({ used, total, grad, accent="var(--accent-primary)" }) {
  const p=total>0?Math.min((used/total)*100,100):0, rem=total-used;
  return (
    <div style={{ background:hr(accent,0.07), border:`1px solid ${hr(accent,0.2)}`, borderRadius:"var(--radius-md)", padding:"12px 14px", marginTop:4 }}>
      <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", marginBottom:6 }}>
        <span style={{ color:"var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>FLEX UTILISATION</span>
        <span style={{ color:rem<0?"var(--accent-danger)":"var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", display:"flex", alignItems:"center", gap:4 }}>{rem<0?<><AlertTriangle size={13} />Over by {cur(Math.abs(rem))}</>:`${cur(rem)} remaining`}</span>
      </div>
      <div style={{ background:"var(--chip-bg)", borderRadius:"var(--radius-full)", height:6, overflow:"hidden" }}>
        <div style={{ width:`${p}%`, height:"100%", background:p>=100?"var(--accent-danger)":(grad||accent), borderRadius:"var(--radius-full)", transition:"width 0.3s" }} />
      </div>
      <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", marginTop:5 }}>
        <span style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Used: {cur(used)}</span>
        <span style={{ color:"var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Total flex: {cur(total)}</span>
      </div>
    </div>
  );
}

export function Slider({ label, value, onChange, min, max, step, suffix="%", accent="var(--accent-primary)", tip }) {
  return (
    <div style={{ marginBottom:18 }}>
      <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", marginBottom:6 }}>
        <label style={{ color:"var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", letterSpacing:0.5, textTransform:"uppercase" }}>{label}{tip && <FieldHelp tip={tip} accent={accent} />}</label>
        <span style={{ color:accent, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{value}{suffix}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e=>onChange(parseFloat(e.target.value))} style={{ width:"100%", accentColor:accent, cursor:"pointer", height:4 }} />
      <div className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", marginTop:3 }}>
        <span style={{ color:"var(--text-faint)", fontSize: "var(--fs-subtext)" }}>{min}{suffix}</span>
        <span style={{ color:"var(--text-faint)", fontSize: "var(--fs-subtext)" }}>{max}{suffix}</span>
      </div>
    </div>
  );
}

export function MonthYearPicker({ label, value, onChange, accent="var(--accent-primary)", yearCount=16 }) {
  const MONTHS=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const [m,y]=value.split("-").map(Number);
  return (
    <div style={{ marginBottom:16 }}>
      {label&&<label style={{ display:"block", color:"var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom:5, letterSpacing:0.5, textTransform:"uppercase" }}>{label}</label>}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
        {[
          [MONTHS.map((mn,i)=>[String(i),mn]),m,v=>onChange(`${v}-${y}`)],
          [Array.from({length:yearCount},(_,i)=>2020+i).map(v=>[String(v),String(v)]),y,v=>onChange(`${m}-${v}`)],
        ].map(([opts,val,onCh],idx)=>(
          <div key={idx} style={{ position:"relative" }}>
            <select value={val} onChange={e=>onCh(e.target.value)}
              onFocus={e=>e.target.style.borderColor=accent} onBlur={e=>e.target.style.borderColor="var(--input-border)"}
              style={{ ...inputBase, padding:"11px 36px 11px 13px", appearance:"none", WebkitAppearance:"none", cursor:"pointer", width:"100%" }}>
              {opts.map(([v,l])=><option key={v} value={v} style={{ background:"var(--tooltip-bg)" }}>{l}</option>)}
            </select>
            <span style={{ position:"absolute", right:11, top:"50%", transform:"translateY(-50%)", pointerEvents:"none", color:"var(--text-muted)" }}><ChevronDown size={12} /></span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// CHART TOOLTIPS
// ══════════════════════════════════════════════════════════════════════════════

/** Single-value tooltip for pie charts / single-series bar charts. */
export const SimpleTooltip = ({ active, payload }) => {
  if (!active||!payload?.length) return null;
  return (
    <div style={{ background:"var(--tooltip-bg)", border:"1px solid var(--input-border)", borderRadius: "var(--radius-md)", padding:"10px 16px", minWidth:160 }}>
      <div style={{ color:"var(--text-secondary)", fontSize: "var(--fs-subtext)", marginBottom:4 }}>{payload[0].name}</div>
      <div style={{ color:"var(--text-primary)", fontWeight: "var(--fw-bold)" }}>{cur(payload[0].value)}</div>
    </div>
  );
};

/** Multi-series tooltip for area / bar charts. labelPrefix = "Year" etc. */
export const ChartTooltip = ({ active, payload, label, labelPrefix="Year" }) => {
  if (!active||!payload?.length) return null;
  return (
    <div style={{ background:"var(--tooltip-bg)", border:"1px solid var(--input-border)", borderRadius: "var(--radius-md)", padding:"12px 16px", minWidth:220 }}>
      {label!==undefined&&<div style={{ color:"var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom:8 }}>{labelPrefix} {label}</div>}
      {payload.map((p,i)=>(
        <div key={i} className="flex-row-lock" style={{ display:"flex", justifyContent:"space-between", gap:16, marginBottom:i<payload.length-1?4:0 }}>
          <span style={{ color:p.color, fontSize: "var(--fs-subtext)" }}>{p.name}</span>
          <span style={{ color:"var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)" }}>{lakh(p.value)}</span>
        </div>
      ))}
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// PAGE CHROME
// ══════════════════════════════════════════════════════════════════════════════

/** Sticky header + collapsible stats banner below it. */
export function CalcHeader({ icon, title, subtitle, grad, stats, helpContent, accent = "var(--color-cyan)", lightMode, setLightMode }) {
  const navigate = useNavigate();
  const [statsOpen, setStatsOpen] = useState(true);
  const [helpOpen,  setHelpOpen]  = useState(false);

  return (
    <>
      {/* ── Sticky top bar: icon + title + auth only ─────────────────────── */}
      <div style={{ background:"var(--header-bg)", borderBottom:"1px solid var(--chip-bg)", padding:"13px 24px 13px 16px", display:"flex", alignItems:"center", gap:13, flexWrap:"wrap", position:"sticky", top:0, zIndex:50 }}>

        {/* Icon — home link */}
        <div
          onClick={() => navigate("/")}
          title="Back to Home"
          style={{ width:36, height:36, borderRadius: "var(--radius-md)", display:"flex", alignItems:"center", justifyContent:"center", color:"var(--button-text)", cursor:"pointer", transition:"transform 0.18s, box-shadow 0.18s", flexShrink:0 }}
          onMouseEnter={e => { e.currentTarget.style.transform="scale(1.1)"; e.currentTarget.style.boxShadow=`0 4px 16px var(--box-shadow)`; }}
          onMouseLeave={e => { e.currentTarget.style.transform="scale(1)"; e.currentTarget.style.boxShadow="none"; }}
        >{icon}</div>

        {/* Title */}
        <div>
          <div style={{ fontSize: "var(--fs-subheading)", fontWeight: "var(--fw-bold)", color:"var(--text-primary)" }}>{title}</div>
          <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color:"var(--accent-secondary)" }}>{subtitle}</div>
        </div>

        {/* Right side: help button + unified menu */}
        <div style={{ marginLeft:"auto", display:"flex", alignItems:"center", gap:10 }}>
          {helpContent && (
            <button
              onClick={() => setHelpOpen(o => !o)}
              title="Help & Guide"
              style={{ display:"flex", alignItems:"center", justifyContent:"center", height:32, padding:"0 14px", borderRadius:"var(--radius-full)", background:helpOpen?"var(--accent-primary)":hr("var(--accent-primary)",0.12), border:`1.5px solid ${hr("var(--accent-primary)",0.35)}`, cursor:"pointer", color:helpOpen?"var(--button-text)":"var(--accent-primary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", letterSpacing:1, flexShrink:0, transition:"all 0.18s", boxShadow:helpOpen?`0 0 12px ${hr("var(--accent-primary)",0.55)}`:`0 0 8px ${hr("var(--accent-primary)",0.28)}` }}
            >HELP</button>
          )}
          <UnifiedMenuPanel lightMode={lightMode} setLightMode={setLightMode} />
        </div>
      </div>

      {/* ── Collapsible stats banner ──────────────────────────────────────── */}
      {stats?.length > 0 && <div style={{ background:"var(--header-bg)", borderBottom:`1px solid var(--chip-bg)`, position:"sticky", top:62, zIndex:49 }}>

        {/* Toggle row */}
        <button
          onClick={() => setStatsOpen(o => !o)}
          style={{ width:"100%", display:"flex", alignItems:"center", justifyContent:"space-between", padding: statsOpen ? "8px 24px 0 16px" : "8px 24px 8px 16px", background:"none", border:"none", cursor:"pointer", color:"var(--text-muted)" }}
        >
          <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", letterSpacing:0.8, textTransform:"uppercase" }}>Summary</span>
          <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", display:"flex", alignItems:"center", gap:3 }}>{statsOpen ? <><ChevronUp size={12} /> hide</> : <><ChevronDown size={12} /> show</>}</span>
        </button>

        {/* Stats row */}
        {statsOpen && (
          <div style={{ display:"flex", gap:10, flexWrap:"wrap", alignItems:"center", padding:"10px 24px 12px 16px" }}>
            {stats.map(([lbl,val,col]) => (
              <div key={lbl} style={{ background:"var(--input-bg)", border:"1px solid var(--card-border)", borderRadius: "var(--radius-md)", padding:"6px 14px", textAlign:"center" }}>
                <div style={{ fontSize: "var(--fs-subtext)", color:"var(--text-muted)", textTransform:"uppercase", letterSpacing:0.5, fontWeight: "var(--fw-bold)" }}>{lbl}</div>
                <div style={{ fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", color:col }}>{val}</div>
              </div>
            ))}
          </div>
        )}
      </div>}
      {helpOpen && helpContent && (
        <HelpPanel content={helpContent} onClose={() => setHelpOpen(false)} grad={grad} accent={accent} />
      )}
    </>
  );
}

/** Horizontal step navigator — used only by the two tax calculators. */
export function StepNav({ steps, step, setStep, isMobile, accent="var(--accent-primary)", grad }) {
  return (
    <div className="flex-row-lock" style={{ display:"flex", padding:isMobile?"12px 16px 0":"20px 24px 0", maxWidth:960, margin:"0 auto", width:"100%" }}>
      {steps.map((st,i)=>(
                  <div key={st} onClick={()=>setStep(i)} style={{ flex:1, cursor:"pointer", textAlign:"center", position:"relative" }}>
                    <div style={{ width:32, height:32, borderRadius:"50%", margin:"0 auto 6px", background:i<=step?"var(--accent-primary)":"var(--chip-bg)", border:`1.5px solid ${i<=step?"transparent":"var(--input-border)"}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color:i<=step?"var(--button-text)":"var(--text-faint)", transition:"all 0.25s" }}>{i<step?<Check size={13} />:i+1}</div>
          <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color:i===step?"var(--accent-primary)":"var(--text-faint)" }}>{st}</div>
          {i<steps.length-1&&<div style={{ position:"absolute", top:15, left:"55%", width:"90%", height:1.5, backgroundColor:i<step?"var(--accent-primary)":"var(--chip-bg)" }} />}
        </div>
      ))}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// FLOATING CALCULATOR — single shared implementation
// ══════════════════════════════════════════════════════════════════════════════
export function FloatingCalculator({ grad="var(--accent-primary)", primary="var(--accent-primary)", shadow="rgba(var(--accent-primary-rgb),0.35)" }) {
  const [open,    setOpen]    = useState(false);
  const [tokens,  setTokens]  = useState([]); // committed expression tokens (strings)
  const [cur,     setCur]     = useState(""); // number currently being typed (raw, no commas)
  const [evaled,  setEvaled]  = useState(false); // true immediately after pressing =
  const [copied,  setCopied]  = useState(false);

  // ── Recursive-descent expression evaluator ────────────────────────────────
  // Accepts a token array of strings (numbers, +, −, ×, ÷, ^, (, ))
  // Precedence (low → high):  + −  →  × ÷  →  ^ (right-assoc)  →  unary −  →  ( )
  const evalTokens = toks => {
    const nodes = toks.map(t => {
      const n = parseFloat(t);
      return isNaN(n) ? { t:"op", v:t } : { t:"num", v:n };
    });
    let pos = 0;
    const peek  = () => pos < nodes.length ? nodes[pos]   : null;
    const next  = () => nodes[pos++];
    const parseE       = () => parseAS();
    const parseAS      = () => {
      let l = parseMD();
      while (peek() && (peek().v==="+" || peek().v==="−")) {
        const op = next().v; const r = parseMD();
        l = op==="+" ? l+r : l-r;
      }
      return l;
    };
    const parseMD      = () => {
      let l = parsePow();
      while (peek() && (peek().v==="×" || peek().v==="÷")) {
        const op = next().v; const r = parsePow();
        l = op==="×" ? l*r : r!==0 ? l/r : NaN;
      }
      return l;
    };
    const parsePow     = () => {
      const base = parseUnary();
      if (peek() && peek().v==="^") { next(); return Math.pow(base, parsePow()); } // right-assoc
      return base;
    };
    const parseUnary   = () => {
      if (peek() && peek().v==="−") { next(); return -parsePrimary(); }
      return parsePrimary();
    };
    const parsePrimary = () => {
      if (peek() && peek().v==="(") {
        next(); const v = parseE();
        if (peek() && peek().v===")") next();
        return v;
      }
      const tok = next();
      return tok ? (tok.t==="num" ? tok.v : 0) : 0;
    };
    try {
      const result = parseE();
      return isFinite(result) ? result : NaN;
    } catch(_) { return NaN; }
  };

  // ── Number formatter (Indian grouping) ───────────────────────────────────
  const fmt = n => {
    if (!isFinite(n)) return "Error";
    const s = parseFloat(n.toPrecision(12)).toString();
    const [int, dec] = s.split(".");
    const fi = parseInt(int, 10).toLocaleString("en-IN");
    return dec !== undefined ? `${fi}.${dec}` : fi;
  };

  // Format cur for the big display (adds commas, no state mutation)
  const fmtCur = c => {
    if (!c || c==="-") return c||"0";
    const neg = c.startsWith("-");
    const [int,dec] = c.replace(/^-/,"").split(".");
    const fi = parseInt(int||"0", 10).toLocaleString("en-IN");
    const base = (neg?"−":"")+fi;
    return dec!==undefined ? base+"."+dec : base;
  };

  // Count unclosed parentheses in committed tokens
  const parenDepth = tokens.reduce((d,t) => t==="(" ? d+1 : t===")" ? d-1 : d, 0);

  // ── Button handler ────────────────────────────────────────────────────────
  const handleBtn = btn => {

    // ── Clear ──────────────────────────────────────────────────────────────
    if (btn==="C") { setTokens([]); setCur(""); setEvaled(false); return; }

    // ── Backspace ──────────────────────────────────────────────────────────
    if (btn==="⌫") {
      setEvaled(false);
      if (cur) { setCur(c => c.length<=1 ? "" : c.slice(0,-1)); return; }
      if (tokens.length) { setTokens(t => t.slice(0,-1)); }
      return;
    }

    // ── Negate ─────────────────────────────────────────────────────────────
    if (btn==="±") {
      setCur(c => !c ? "" : c.startsWith("-") ? c.slice(1) : "-"+c);
      return;
    }

    // ── Percent ────────────────────────────────────────────────────────────
    if (btn==="%") {
      if (!cur) return;
      const n = parseFloat(cur);
      setCur(String(n/100)); // keep raw, fmtCur handles display
      return;
    }

    // ── Operators: +  −  ×  ÷  xʸ(→^) ───────────────────────────────────
    const OP_MAP = { "xʸ":"^" };
    const OPERATORS = ["+","−","×","÷","^","xʸ"];
    if (OPERATORS.includes(btn)) {
      const opChar = OP_MAP[btn] || btn;

      // Nothing to operate on yet
      if (!cur && !tokens.length) return;

      if (evaled) {
        // Continue from a previous result: result becomes new left operand
        setTokens([cur, opChar]);
        setCur(""); setEvaled(false);
        return;
      }

      if (!cur) {
        const last = tokens[tokens.length-1];
        if (["+","−","×","÷","^"].includes(last)) {
          // Operator pressed twice: replace the previous operator
          setTokens(t => [...t.slice(0,-1), opChar]);
        } else if (last === ")") {
          // Operator after closed paren: e.g. (8x9) + 5
          setTokens(t => [...t, opChar]);
        }
        return;
      }

      // Normal: commit cur to tokens and append operator
      setTokens(t => [...t, cur, opChar]);
      setCur("");
      return;
    }

    // ── Open parenthesis ───────────────────────────────────────────────────
    if (btn==="(") {
      if (evaled) { setTokens([]); setCur(""); setEvaled(false); }
      if (cur) {
        // Implicit multiply: 2( → 2 × (
        setTokens(t => [...t, cur, "×", "("]);
      } else {
        // After operator, at start, or after another (
        setTokens(t => [...t, "("]);
      }
      setCur("");
      return;
    }

    // ── Close parenthesis ──────────────────────────────────────────────────
    if (btn===")") {
      if (parenDepth <= 0) return; // no open paren to close
      if (cur) {
        setTokens(t => [...t, cur, ")"]);
        setCur("");
      } else if (tokens.length) {
        setTokens(t => [...t, ")"]);
      }
      setEvaled(false);
      return;
    }

    // ── Equals ─────────────────────────────────────────────────────────────
    if (btn==="=") {
      const allToks = cur ? [...tokens, cur] : [...tokens];
      if (!allToks.length) return;
      // Auto-close any unclosed parentheses
      const depth = allToks.reduce((d,t) => t==="(" ? d+1 : t===")" ? d-1 : d, 0);
      const closed = [...allToks, ...Array(Math.max(0,depth)).fill(")")];
      const result = evalTokens(closed);
      const resultStr = fmt(result);
      // Store cur as a plain numeric string (no commas) so fmtCur can
      // format it correctly and evalTokens can parse it if the user chains
      // further operations from this result.
      const curStr = isFinite(result)
        ? parseFloat(result.toPrecision(12)).toString()
        : "";
      setTokens([...closed, "="]);
      setCur(resultStr === "Error" ? "" : curStr);
      setEvaled(true);
      return;
    }

    // ── Digits & decimal ───────────────────────────────────────────────────
    if (evaled) {
      // Starting fresh after a result
      setTokens([]); setCur(""); setEvaled(false);
    }
    if (btn===".") {
      setCur(c => c.includes(".") ? c : (c||"0")+".");
      return;
    }
    // Digit
    setCur(c => {
      if (c==="0")  return btn;
      if (c==="-0") return "-"+btn;
      if (c.replace(/^-/,"").length >= 15) return c;
      return c+btn;
    });
  };

  // ── Derived display values ────────────────────────────────────────────────
  // When cur is empty (e.g. just pressed an operator or closing paren),
  // derive a useful display value from committed tokens instead of "0".
  const mainDisplay = (() => {
    if (cur) return fmtCur(cur);
    if (!tokens.length) return "0";
    const lastTok = tokens[tokens.length - 1];
    // After an operator: show the last number entered
    if (["+","−","×","÷","^"].includes(lastTok)) {
      for (let i = tokens.length - 2; i >= 0; i--) {
        if (!isNaN(parseFloat(tokens[i]))) return fmt(parseFloat(tokens[i]));
      }
      return "0";
    }
    // After ) or any closed sub-expression: evaluate and show the running total
    if (lastTok !== "(") {
      const result = evalTokens(tokens);
      if (isFinite(result)) return fmt(result);
    }
    return "0";
  })();
  // Expression line: committed tokens joined; if not yet evaled also show cur
  const exprDisplay  = tokens.length
    ? tokens.join(" ") + (!evaled && cur ? " "+cur : "")
    : "";

  const handleCopy = () => {
    const val = (cur||"0").replace(/,/g,"");
    navigator.clipboard.writeText(val).then(() => {
      setCopied(true); setTimeout(()=>setCopied(false),1800);
    });
  };

  // Highlight operator button when it's the last committed token and we haven't
  // started typing the next operand yet
  const isActiveOp = btn => {
    if (cur || !tokens.length) return false;
    const opChar = btn==="xʸ" ? "^" : btn;
    return tokens[tokens.length-1]===opChar;
  };

  // ── Button styles ─────────────────────────────────────────────────────────
  const bStyle = btn => {
    const base = { border:"none", borderRadius: "var(--radius-md)", fontWeight: "var(--fw-bold)", cursor:"pointer",
      transition:"all 0.12s", userSelect:"none", display:"flex",
      alignItems:"center", justifyContent:"center" };
    if (btn==="=")
      return {...base, fontSize: "var(--fs-heading)", background:grad, color:"var(--button-text)", boxShadow:`0 4px 14px ${shadow}`};
    if (["+","−","×","÷"].includes(btn))
      return {...base, fontSize: "var(--fs-heading)", background:isActiveOp(btn)?hr(primary,0.3):hr(primary,0.15), color:primary, border:`1px solid ${hr(primary,0.25)}`};
    if (btn==="xʸ")
      return {...base, fontSize: "var(--fs-text)", background:isActiveOp(btn)?hr(primary,0.3):hr(primary,0.15), color:primary, border:`1px solid ${hr(primary,0.25)}`};
    if (btn==="(" || btn===")")
      return {...base, fontSize: "var(--fs-subheading)", fontWeight: "var(--fw-bold)", background:hr(primary,0.1), color:primary, border:`1px solid ${hr(primary,0.2)}`};
    if (btn==="%" || btn==="±")
      return {...base, fontSize: "var(--fs-heading)", background:hr(primary,0.15), color:primary, border:`1px solid ${hr(primary,0.25)}`};
    if (btn==="C")
      return {...base, fontSize: "var(--fs-heading)", background:"rgba(var(--accent-danger-rgb),0.12)", color:"var(--accent-danger)", border:"1px solid rgba(var(--accent-danger-rgb),0.2)"};
    if (btn==="⌫")
      return {...base, fontSize: "var(--fs-heading)", background:"rgba(var(--accent-danger-rgb),0.08)", color:"var(--accent-danger)", border:"1px solid rgba(var(--accent-danger-rgb),0.15)"};
    return {...base, fontSize: "var(--fs-heading)", background:"var(--card-bg)", color:"var(--text-primary)", border:"1px solid var(--card-border)"};
  };

  const ICON_SM = (<Calculator size={14} color="var(--button-text)" />);

  // Button rows — last row uses 2fr for = so it spans double width
  const BTN_ROWS = [
    ["(", ")", "xʸ", "⌫"],
    ["C", "±", "%",  "÷"],
    ["7", "8", "9",  "×"],
    ["4", "5", "6",  "−"],
    ["1", "2", "3",  "+"],
  ];
  const GAP = "clamp(5px,1.5vw,7px)";
  const BTN_H = { height:"clamp(40px,10vw,48px)" };

  const renderBtn = btn => btn==="⌫"
    ? <Delete size={18} />
    : btn;

  return (
    <>
      {!open && (
        <div onClick={()=>setOpen(true)} title="Open Calculator"
          style={{ position:"fixed",right:0,top:"75%",transform:"translateY(-50%)",zIndex:500,
            cursor:"pointer",background:grad,borderRadius:"12px 0 0 12px",padding:"14px 10px",
            display:"flex",flexDirection:"column",alignItems:"center",gap:6,
            boxShadow:`-4px 0 20px ${shadow}`,transition:"all 0.2s" }}>
          <Calculator size={20} color="var(--button-text)" />
        </div>
      )}
      {open && (
        <div style={{ position:"fixed",right:"clamp(8px,4vw,16px)",top:"50%",transform:"translateY(-50%)",
          zIndex:510,width:"clamp(240px,calc(100vw - 24px),280px)",background:"var(--tooltip-bg)",
          border:"1px solid var(--card-border)",borderRadius: "var(--radius-md)",
          boxShadow:"0 24px 60px rgba(0,0,0,0.45)",overflow:"hidden" }}>

          {/* ── Title bar ─────────────────────────────────────────────── */}
          <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",
            padding:"10px 12px 8px",borderBottom:"1px solid var(--row-border)" }}>
            <div style={{ display:"flex",alignItems:"center",gap:8 }}>
              <div style={{ width:28,height:28,borderRadius: "var(--radius-md)",background:grad,
                display:"flex",alignItems:"center",justifyContent:"center" }}>{ICON_SM}</div>
              <span style={{ fontSize: "var(--fs-text)",fontWeight: "var(--fw-bold)",color:"var(--text-primary)" }}>Calculator</span>
            </div>
            <button onClick={()=>setOpen(false)}
              style={{ background:"var(--chip-bg)",border:"1px solid var(--card-border)",
                borderRadius: "var(--radius-md)",width:26,height:26,cursor:"pointer",display:"flex",
                alignItems:"center",justifyContent:"center",
                color:"var(--text-secondary)",fontSize: "var(--fs-text)",lineHeight:1 }}><X size={20} /></button>
          </div>

          {/* ── Display ───────────────────────────────────────────────── */}
          <div style={{ padding:"10px 12px 8px" }}>
            <div style={{ background:"var(--card-bg)",border:"1px solid var(--card-border)",
              borderRadius: "var(--radius-md)",padding:"10px 14px 10px" }}>

              {/* Expression line — overflows to the left so the latest tokens stay visible */}
              <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",
                marginBottom:3,gap:6 }}>
                <div style={{ fontSize: "var(--fs-subtext)",color:primary,fontWeight: "var(--fw-bold)",whiteSpace:"nowrap",
                  opacity: parenDepth>0 ? 1 : 0, flexShrink:0 }}>
                  {"(".repeat(Math.max(0,parenDepth))}
                </div>
                <div style={{ fontSize: "var(--fs-subtext)",color:"var(--text-muted)",minHeight:16,
                  textAlign:"right",letterSpacing:0.3,overflow:"hidden",
                  whiteSpace:"nowrap",flex:1 }}>
                  {exprDisplay || " "}
                </div>
              </div>

              {/* Main number display */}
              <div style={{
                fontSize: mainDisplay.length>12 ? "clamp(15px,4.5vw,18px)"
                        : mainDisplay.length>8  ? "clamp(18px,5.5vw,22px)"
                        : "clamp(22px,7vw,28px)",
                fontWeight: "var(--fw-bold)",color:"var(--text-primary)",textAlign:"right",
                letterSpacing:-0.5,lineHeight:1.1,wordBreak:"break-all",
              }}>{mainDisplay}</div>

              {/* Copy button */}
              <div style={{ display:"flex",justifyContent:"flex-end",marginTop:8 }}>
                <button onClick={handleCopy}
                  style={{ display:"flex",alignItems:"center",gap:5,
                    background:copied?"rgba(16,185,129,0.15)":"var(--chip-bg)",
                    border:`1px solid ${copied?"rgba(16,185,129,0.4)":"var(--card-border)"}`,
                    borderRadius: "var(--radius-md)",padding:"4px 10px",cursor:"pointer",fontSize: "var(--fs-text)",
                    fontWeight: "var(--fw-bold)",transition:"all 0.2s",
                    color:copied?"var(--accent-primary)":"var(--text-secondary)" }}>
                  {copied
                    ? <><Check size={18} /></> : <><Copy size={18} /></>
                  }
                </button>
              </div>
            </div>
          </div>

          {/* ── Button grid ───────────────────────────────────────────── */}
          <div style={{ padding:`0 12px 12px`,display:"flex",flexDirection:"column",gap:GAP }}>
            {/* Rows 0–4: always 4 equal columns */}
            {BTN_ROWS.map((row,ri) => (
              <div key={ri} style={{ display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:GAP }}>
                {row.map(btn => (
                  <button key={btn} onClick={()=>handleBtn(btn)}
                    style={{ ...bStyle(btn), ...BTN_H }}>{renderBtn(btn)}</button>
                ))}
              </div>
            ))}
            {/* Last row: .  |  0  |  = (double-wide) */}
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 2fr",gap:GAP }}>
              {[".", "0", "="].map(btn => (
                <button key={btn} onClick={()=>handleBtn(btn)}
                  style={{ ...bStyle(btn), ...BTN_H }}>{renderBtn(btn)}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// FLOATING ADD TO DASHBOARD — mirrors FloatingCalculator tab, anchored right
// onPin: undefined = hidden | false = sign-in required | "filled" = slot taken
//        "full" = at 10/10 limit | function = active
// ══════════════════════════════════════════════════════════════════════════════
export function FloatingAddToDashboard({ onPin, grad = "var(--accent-primary)", shadow = "rgba(var(--accent-primary-rgb),0.35)", isEditing = false }) {
  const [pinned, setPinned] = useState(false);
  if (onPin === undefined) return null;
  const isDisabled = onPin !== false && onPin !== "filled" && onPin !== "full" ? false : true;
  const disabledTitle = onPin === "filled" ? "Already saved · remove from dashboard first to replace"
                      : onPin === "full"   ? "Max 10 reached · remove one to add more"
                      : "Sign in to save to your Dashboard";

  const handleClick = () => {
    if (isDisabled || pinned) return;
    onPin();
    setPinned(true);
    setTimeout(() => setPinned(false), 2500);
  };

  return (
    <div
      onClick={!isDisabled ? handleClick : undefined}
      title={isDisabled ? disabledTitle : pinned ? (isEditing ? "Updated!" : "Added to Dashboard!") : (isEditing ? "Update Dashboard" : "Add to Dashboard")}
      style={{
        position: "fixed", right: 0, top: "60%", transform: "translateY(-50%)",
        zIndex: 500,
        cursor: isDisabled ? "not-allowed" : pinned ? "default" : "pointer",
        background: isDisabled ? "var(--chip-bg)" : pinned ? "var(--accent-primary)" : grad,
        borderRadius: "12px 0 0 12px",
        padding: "14px 10px",
        display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
        boxShadow: isDisabled ? "-2px 0 8px rgba(0,0,0,0.12)" : pinned ? "-4px 0 20px rgba(var(--accent-primary-rgb),0.5)" : `-4px 0 20px ${shadow}`,
        transition: "all 0.2s",
        opacity: isDisabled ? 0.6 : 1,
        border: isDisabled ? "1px solid var(--card-border)" : "none",
        userSelect: "none",
      }}
      onMouseEnter={e => { if (!isDisabled && !pinned) e.currentTarget.style.transform = "translateY(-50%) scale(1.05)"; }}
      onMouseLeave={e => { e.currentTarget.style.transform = "translateY(-50%)"; }}
    >
      <span style={{ width: 18, height: 18, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {pinned
          ? <Check size={18} color="var(--button-text)" />
          : isEditing
          ? <Pencil size={18} color="var(--button-text)" />
          : <Plus size={18} color="var(--button-text)" />
        }
      </span>
      <span style={{
        fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)",
        color: isDisabled ? "var(--text-muted)" : "var(--button-text)",
        writingMode: "vertical-rl", transform: "rotate(180deg)",
        letterSpacing: 1, textTransform: "uppercase", whiteSpace: "nowrap",
      }}>
        {pinned ? (isEditing ? "Updated!" : "Saved!") : isEditing ? "Update" : "Dashboard"}
      </span>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// UNIFIED MENU PANEL — auth pill + slide-in navigation panel (all pages)
// ══════════════════════════════════════════════════════════════════════════════
const MENU_PRIVACY_ITEMS = [
  { q: "What data is stored?",    a: "Your financial figures (SIPs, loans, goals, tax inputs, holdings) are stored in Firebase Firestore under your Google account. All of this is encrypted on your device before it ever leaves your browser — the server only ever sees ciphertext." },
  { q: "Who can read my data?",   a: "Nobody but you. Data is encrypted with AES-256-GCM using a key derived from your passphrase (PBKDF2, 250,000 iterations). Your passphrase never leaves your browser. Without it, the ciphertext on the server is meaningless — not even FinCalc or Google can decrypt it." },
  { q: "What does the AI see?",   a: "When you click \"Get Insights\", a summary of your numbers (totals, rates, and types — no names or personal identifiers) is sent to Google Gemini via a secured Cloud Function. This summary is used only to generate the analysis and is not stored or used for training." },
  { q: "Is my data sold or shared?", a: "No. Your data is never sold, rented, or shared with any third party for marketing or advertising. Firebase/Google infrastructure is used solely for storage and authentication as described in Google's Privacy Policy." },
  { q: "Authentication",          a: "Sign-in is handled entirely by Google Firebase Authentication (OAuth 2.0). FinCalc only receives your Google display name and a unique user ID — never your Google password." },
  { q: "How do I delete my data?", a: "Use the \"Forgot passphrase\" option on the unlock screen to permanently wipe all stored data from the server. Deleting your Google account will also remove all associated data." },
];

export function UnifiedMenuPanel({ lightMode, setLightMode }) {
  const [open,            setOpen]            = useState(false);
  const [privacyOpen,     setPrivacyOpen]     = useState(false);
  const [usageLimitsOpen, setUsageLimitsOpen] = useState(false);
  const [expandedQ,       setExpandedQ]       = useState(null);
  const [confirmOut,      setConfirmOut]      = useState(false);
  const [user,         setUser]         = useState(undefined);
  const navigate = useNavigate();
  const { canInstall, install } = usePWAInstall();
  const { isAdmin, isPro, proExpiresAt, proPlan, limits, usage, refreshProStatus } = useAuth();
  const { initiateCheckout, loading: renewLoading } = useRazorpayCheckout({ onSuccess: () => refreshProStatus() });

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, u => setUser(u ?? null));
    return unsub;
  }, []);

  const handleLogin  = () => signInWithPopup(auth, googleProvider);
  const handleLogout = () => { signOut(auth); setOpen(false); setConfirmOut(false); };

  const close = () => { setOpen(false); setConfirmOut(false); };

  const initials = (() => {
    const i = user?.displayName?.split(" ").map(w => w[0]).join("").toUpperCase() || "";
    return i.length <= 2 ? i : i[0] + i[i.length - 1];
  })();

  return (
    <>
      {/* ── Trigger pill ─────────────────────────────────────────────────── */}
      {user === undefined ? null : user === null ? (
        <div onClick={() => setOpen(true)} title="Open menu"
          style={{ display:"flex", alignItems:"center", gap:7, background:"var(--chip-bg)", border:"1px solid var(--card-border)", borderRadius:"var(--radius-full)", padding:"5px 12px", cursor:"pointer", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color:"var(--text-secondary)", userSelect:"none" }}>
          <Menu size={13} />
          Menu
        </div>
      ) : (
        <div onClick={() => setOpen(true)} title="Open menu"
          style={{ display:"flex", alignItems:"center", gap:8, background:"var(--chip-bg)", border:"1px solid var(--card-border)", borderRadius:"var(--radius-full)", padding:"4px 10px 4px 5px", cursor:"pointer", userSelect:"none" }}>
          <img src={user.photoURL} referrerPolicy="no-referrer" alt={user.displayName} style={{ width:24, height:24, borderRadius:"50%", flexShrink:0 }} />
          <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color:"var(--text-primary)" }}>{initials}</span>
        </div>
      )}

      {/* ── Backdrop ─────────────────────────────────────────────────────── */}
      {open && (
        <div onClick={close}
          style={{ position:"fixed", inset:0, zIndex:400, background:"rgba(0,0,0,0.75)", backdropFilter:"blur(16px)", WebkitBackdropFilter:"blur(16px)" }} />
      )}

      {/* ── Panel ────────────────────────────────────────────────────────── */}
      <div style={{
        position:"fixed", top:0, right:0, bottom:0, width:272, zIndex:500,
        background:"var(--tooltip-bg)", borderLeft:"1px solid var(--card-border)",
        boxShadow: open ? "-8px 0 40px rgba(0,0,0,0.45)" : "none",
        transform: open ? "translateX(0)" : "translateX(100%)",
        transition:"transform 0.28s cubic-bezier(.4,0,.2,1)",
        display:"flex", flexDirection:"column",
      }}>
        {/* Header */}
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"18px 18px 16px", borderBottom:"1px solid var(--row-border)" }}>
          <img src="FINCALC_dark.png" alt="FinCalc" style={{ height:32, width:"auto" }} />
          <button onClick={close}
            style={{ background:"var(--chip-bg)", border:"1px solid var(--card-border)", borderRadius:"var(--radius-md)", width:32, height:32, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", color:"var(--text-secondary)" }}>
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding:"20px 18px", display:"flex", flexDirection:"column", gap:20, flex:1, overflowY:"auto" }}>

          {/* Auth section */}
          {user === null && (
            <button onClick={handleLogin}
              style={{ display:"flex", alignItems:"center", gap:10, width:"100%", padding:"11px 14px", borderRadius:"var(--radius-md)", border:"1px solid var(--card-border)", background:"var(--chip-bg)", cursor:"pointer", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", color:"var(--text-secondary)", textAlign:"left" }}>
              <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" width={16} height={16} alt="" />
              Sign in with Google
            </button>
          )}
          {user && (
            <div style={{ display:"flex", alignItems:"center", gap:10, background:"var(--chip-bg)", border:"1px solid var(--card-border)", borderRadius:"var(--radius-md)", padding:"10px 14px" }}>
              <img src={user.photoURL} referrerPolicy="no-referrer" alt="" style={{ width:28, height:28, borderRadius:"50%", flexShrink:0 }} />
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", color:"var(--text-primary)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{user.displayName}</div>
                <div style={{ display:"flex", gap:5, marginTop:3, flexWrap:"wrap", alignItems:"center" }}>
                  {isAdmin && <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", letterSpacing:0.6, color:"var(--button-text)", background:"var(--color-orange)", borderRadius:"var(--radius-full)", padding:"1px 6px", lineHeight:1.6 }}>ADMIN</span>}
                  {!isAdmin && isPro && <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", letterSpacing:0.6, color:"var(--button-text)", background:"var(--accent-primary)", borderRadius:"var(--radius-full)", padding:"1px 6px", lineHeight:1.6 }}>PRO</span>}
                  {!isAdmin && isPro && proExpiresAt && (() => {
                    const exp      = new Date(proExpiresAt);
                    const daysLeft = Math.ceil((exp - Date.now()) / 86_400_000);
                    const soon     = daysLeft <= 7;
                    return <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: soon ? "var(--color-orange)" : "var(--text-faint)" }}>until {exp.toLocaleDateString("en-IN", { day:"numeric", month:"short" })}</span>;
                  })()}
                  {!isAdmin && !isPro && <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color:"var(--text-faint)", letterSpacing:0.4 }}>Free plan</span>}
                </div>
              </div>
            </div>
          )}

          {/* Usage & Limits */}
          {user && (
            <div>
              <button onClick={() => setUsageLimitsOpen(o => !o)}
                style={{ width:"100%", display:"flex", alignItems:"center", justifyContent:"space-between", background:"none", border:"none", padding:"0 0 10px 0", cursor:"pointer" }}>
                <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", letterSpacing:0.8, textTransform:"uppercase", color:"var(--text-muted)" }}>Usage &amp; Limits</span>
                <span style={{ color:"var(--text-muted)" }}>
                  {usageLimitsOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </span>
              </button>
              {usageLimitsOpen && (
                <div style={{ background:"var(--chip-bg)", border:"1px solid var(--card-border)", borderRadius:"var(--radius-md)", padding:"12px 14px", display:"flex", flexDirection:"column", gap:9 }}>
                  {[
                    { key:"sip",     label:"SIP / FD / RD" },
                    { key:"loan",    label:"Loans" },
                    { key:"swp",     label:"SWP Plans" },
                    { key:"policy",  label:"Insurance" },
                    { key:"goal",    label:"Goals" },
                    { key:"stock",   label:"Stocks" },
                    { key:"crypto",  label:"Crypto" },
                    { key:"reports", label:"PDF Reports" },
                  ].map(({ key, label }) => {
                    const cap  = limits?.[key] ?? 0;
                    const used = usage?.[key] ?? null;
                    const pct  = (cap > 0 && used !== null) ? Math.min(used / cap, 1) : 0;
                    const barColor = pct >= 1 ? "var(--accent-danger)" : pct >= 0.8 ? "var(--color-orange)" : "var(--accent-primary)";
                    const countColor = pct >= 1 ? "var(--accent-danger)" : pct >= 0.8 ? "var(--color-orange)" : "var(--text-muted)";
                    return (
                      <div key={key}>
                        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:4 }}>
                          <span style={{ fontSize: "var(--fs-subtext)", color:"var(--text-secondary)", fontWeight: "var(--fw-bold)" }}>{label}</span>
                          <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color:countColor }}>
                            {used !== null ? used : "—"} / {cap}
                          </span>
                        </div>
                        <div style={{ height:3, borderRadius:2, background:"var(--row-border)", overflow:"hidden" }}>
                          <div style={{ height:"100%", width:`${pct * 100}%`, background:barColor, borderRadius:2, transition:"width 0.4s ease" }} />
                        </div>
                      </div>
                    );
                  })}
                  {!isPro && (
                    <button
                      onClick={() => { navigate("/plans"); close(); }}
                      style={{ marginTop:4, paddingTop:10, borderTop:"1px solid var(--row-border)", display:"flex", alignItems:"center", justifyContent:"space-between", gap:8, background:"none", border:"none", cursor:"pointer", padding:"10px 0 0 0", width:"100%", textAlign:"left" }}
                    >
                      <span style={{ fontSize: "var(--fs-subtext)", color:"var(--text-secondary)", lineHeight:1.5 }}>
                        Upgrade to <strong style={{ color:"var(--accent-primary)" }}>Pro</strong> for higher limits on all features.
                      </span>
                      <ArrowRight size={14} color="var(--accent-primary)" style={{ flexShrink:0 }} />
                    </button>
                  )}
                  {isPro && !isAdmin && proExpiresAt && (() => {
                    const daysLeft = Math.ceil((new Date(proExpiresAt) - Date.now()) / 86_400_000);
                    if (daysLeft > 7) return null;
                    return (
                      <div style={{ marginTop:4, paddingTop:10, borderTop:"1px solid var(--row-border)" }}>
                        <div style={{ fontSize: "var(--fs-subtext)", color:"var(--color-orange)", fontWeight: "var(--fw-bold)", marginBottom:8 }}>
                          Pro expires in {daysLeft <= 0 ? "less than a day" : `${daysLeft} day${daysLeft === 1 ? "" : "s"}`}
                        </div>
                        <button
                          onClick={() => initiateCheckout()}
                          disabled={renewLoading}
                          style={{ width:"100%", padding:"9px 0", borderRadius:"var(--radius-md)", border:"1px solid var(--color-orange)", background:"transparent", color:"var(--color-orange)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: renewLoading ? "not-allowed" : "pointer", opacity: renewLoading ? 0.7 : 1 }}
                        >
                          {renewLoading ? "Processing..." : `Renew Pro — ₹${proPlan?.priceINR}`}
                        </button>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* Resources */}
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", letterSpacing:0.8, textTransform:"uppercase", color:"var(--text-muted)", marginBottom:2 }}>Resources</div>
            <button onClick={() => { navigate("/plans"); close(); }}
              style={{ width:"100%", display:"flex", alignItems:"center", gap:10, background:"var(--chip-bg)", border:"1px solid var(--card-border)", borderRadius:"var(--radius-md)", padding:"11px 14px", cursor:"pointer", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", color:"var(--text-secondary)", textAlign:"left" }}>
              <Crown size={18} />
              Plans &amp; Pricing
              <span style={{ marginLeft:"auto", color:"var(--text-muted)" }}><ChevronRight size={18} /></span>
            </button>
            <button onClick={() => { navigate("/learn"); close(); }}
              style={{ width:"100%", display:"flex", alignItems:"center", gap:10, background:"var(--chip-bg)", border:"1px solid var(--card-border)", borderRadius:"var(--radius-md)", padding:"11px 14px", cursor:"pointer", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", color:"var(--text-secondary)", textAlign:"left" }}>
              <ReceiptIndianRupee size={18} />
              Finance Concepts
              <span style={{ marginLeft:"auto", color:"var(--text-muted)" }}><ChevronRight size={18} /></span>
            </button>
            <a href="mailto:fincalc.support@gmail.com?subject=FinCalc%20Feedback"
              style={{ width:"100%", display:"flex", alignItems:"center", gap:10, background:"var(--chip-bg)", border:"1px solid var(--card-border)", borderRadius:"var(--radius-md)", padding:"11px 14px", cursor:"pointer", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", color:"var(--text-secondary)", textDecoration:"none", boxSizing:"border-box" }}>
              <Mail size={18} />
              Contact Support
              <span style={{ marginLeft:"auto", color:"var(--text-muted)" }}><ChevronRight size={18} /></span>
            </a>
            {canInstall && (
              <button onClick={() => { install(); close(); }}
                style={{ width:"100%", display:"flex", alignItems:"center", gap:10, background:"rgba(var(--accent-primary-rgb),0.08)", border:"1px solid rgba(var(--accent-primary-rgb),0.3)", borderRadius:"var(--radius-md)", padding:"11px 14px", cursor:"pointer", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", color:"var(--accent-primary)", textAlign:"left" }}>
                <Zap size={18} />
                Install App
                <span style={{ marginLeft:"auto", fontSize: "var(--fs-subtext)", color:"var(--accent-primary)", opacity:0.7 }}>Add to Home Screen</span>
              </button>
            )}
            {/* Privacy & Data — kept inside Resources so gap:8 applies uniformly */}
            <div>
              <button onClick={() => setPrivacyOpen(o => !o)}
                style={{ width:"100%", display:"flex", alignItems:"center", gap:10, background:"var(--chip-bg)", border:"1px solid var(--card-border)", borderRadius:"var(--radius-md)", padding:"11px 14px", cursor:"pointer", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", color:"var(--text-secondary)", textAlign:"left" }}>
                <Shield size={18} />
                Privacy &amp; Data
                <span style={{ marginLeft:"auto", fontSize: "var(--fs-subtext)", color:"var(--text-muted)", transform:privacyOpen?"rotate(90deg)":"rotate(0deg)", transition:"transform 0.2s", display:"inline-block" }}><ChevronRight size={18} /></span>
              </button>
              {privacyOpen && (
                <div style={{ marginTop:8, display:"flex", flexDirection:"column", gap:6 }}>
                  <p style={{ margin:"0 0 6px", fontSize: "var(--fs-subtext)", color:"var(--text-muted)", lineHeight:1.6, padding:"0 4px" }}>
                    FinCalc encrypts all your data on your device before storing it. Here's exactly how it works:
                  </p>
                  {MENU_PRIVACY_ITEMS.map((item, i) => (
                    <div key={i} style={{ borderRadius:"var(--radius-md)", border:"1px solid var(--card-border)", overflow:"hidden" }}>
                      <button onClick={() => setExpandedQ(expandedQ === i ? null : i)}
                        style={{ width:"100%", display:"flex", alignItems:"center", justifyContent:"space-between", background:"var(--chip-bg)", border:"none", padding:"9px 12px", cursor:"pointer", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", color:"var(--text-primary)", textAlign:"left", gap:8 }}>
                        <span>{item.q}</span>
                        <span style={{ flexShrink:0, transform:expandedQ===i?"rotate(180deg)":"rotate(0deg)", transition:"transform 0.18s", display:"inline-block", color:"var(--text-muted)" }}><ChevronDown size={16} /></span>
                      </button>
                      {expandedQ === i && (
                        <div style={{ padding:"8px 12px 10px", fontSize: "var(--fs-subtext)", color:"var(--text-secondary)", lineHeight:1.65, borderTop:"1px solid var(--row-border)", background:"var(--card-bg-subtle)" }}>
                          {item.a}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Appearance */}
          <div>
            <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", letterSpacing:0.8, textTransform:"uppercase", color:"var(--text-muted)", marginBottom:10 }}>Appearance</div>
            <div style={{ background:"var(--chip-bg)", border:"1px solid var(--card-border)", borderRadius:"var(--radius-md)", padding:"4px", display:"grid", gridTemplateColumns:"1fr 1fr" }}>
              {[{ label:"Dark", value:false }, { label:"Light", value:true }].map(({ label, value }) => (
                <button key={label} onClick={() => setLightMode?.(value)}
                  style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:6, padding:"10px 0", borderRadius:"var(--radius-sm)", border:"none", cursor:"pointer", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", transition:"all 0.18s", background:lightMode===value?"var(--accent-primary)":"transparent", color:lightMode===value?"var(--button-text)":"var(--text-muted)" }}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Sign Out */}
          {user && (
            <div>
              {!confirmOut ? (
                <button onClick={() => setConfirmOut(true)}
                  style={{ width:"100%", padding:"11px 14px", borderRadius:"var(--radius-md)", border:"1px solid rgba(var(--accent-danger-rgb),0.3)", background:"rgba(var(--accent-danger-rgb),0.08)", color:"var(--accent-danger)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor:"pointer" }}>
                  Sign Out
                </button>
              ) : (
                <div style={{ background:"var(--chip-bg)", border:"1px solid var(--card-border)", borderRadius:"var(--radius-md)", padding:14 }}>
                  <p style={{ margin:"0 0 12px", fontSize: "var(--fs-text)", color:"var(--text-secondary)", fontWeight: "var(--fw-bold)" }}>Are you sure you want to sign out?</p>
                  <div style={{ display:"flex", gap:8 }}>
                    <button onClick={() => setConfirmOut(false)} style={{ flex:1, padding:"9px 0", borderRadius:"var(--radius-md)", border:"1px solid var(--card-border)", background:"transparent", color:"var(--text-secondary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor:"pointer" }}>Cancel</button>
                    <button onClick={handleLogout} style={{ flex:1, padding:"9px 0", borderRadius:"var(--radius-md)", border:"none", background:"var(--accent-danger)", color:"var(--button-text)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor:"pointer" }}>Yes, sign out</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding:"14px 18px", borderTop:"1px solid var(--row-border)", color:"var(--text-disabled)", fontSize: "var(--fs-subtext)", textAlign:"center" }}>
          FinCalc · Personal Finance Planner<br/>For informational use only · Not financial advice
        </div>
      </div>
    </>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// ══════════════════════════════════════════════════════════════════════════════
// SMART TIP — inline contextual alert chip (danger / warning / success / tip)
// ══════════════════════════════════════════════════════════════════════════════
const SMART_TIP_STYLES = {
  danger:  { bg: "rgba(var(--accent-danger-rgb),0.07)",    border: "rgba(var(--accent-danger-rgb),0.28)",    text: "var(--accent-danger)",    Icon: AlertOctagon  },
  warning: { bg: "rgba(var(--accent-warning-rgb),0.07)",   border: "rgba(var(--accent-warning-rgb),0.28)",   text: "var(--color-orange-dark)", Icon: AlertTriangle },
  success: { bg: "rgba(var(--color-green-dark-rgb),0.07)", border: "rgba(var(--color-green-dark-rgb),0.28)", text: "var(--color-green)",       Icon: CheckCircle2  },
  tip:     { bg: "rgba(var(--accent-secondary-rgb),0.07)", border: "rgba(var(--accent-secondary-rgb),0.28)", text: "var(--accent-secondary)",  Icon: Lightbulb     },
};

export function SmartTip({ type = "tip", children, style }) {
  const { bg, border, text, Icon } = SMART_TIP_STYLES[type] ?? SMART_TIP_STYLES.tip;
  return (
    <div style={{
      display: "flex", alignItems: "flex-start", gap: 10,
      background: bg, border: `1px solid ${border}`,
      borderRadius: "var(--radius-md)", padding: "9px 13px", ...style,
    }}>
      <Icon size={14} color={text} style={{ flexShrink: 0, marginTop: 1 }} />
      <span style={{ fontSize: "var(--fs-subtext)", color: text, lineHeight: 1.6 }}>{children}</span>
    </div>
  );
}

// UPGRADE PROMPT — shown inline when a tier limit is hit ──────────────────────
export function UpgradePrompt({ feature, freeLimit, proLimit }) {
  const { user, proPlan, refreshProStatus } = useAuth();
  // No hardcoded fallbacks — /api/me is awaited before render.
  const price    = proPlan?.priceINR;
  const duration = proPlan?.durationDays;
  const { initiateCheckout, loading, error } = useRazorpayCheckout({
    onSuccess: () => refreshProStatus(),
  });
  const limitText = freeLimit === Infinity ? "" : ` (${freeLimit} on Free, ${proLimit} on Pro)`;
  return (
    <div style={{
      display: "flex", alignItems: "flex-start", gap: 8, padding: "7px 11px",
      background: "rgba(var(--accent-primary-rgb),0.07)",
      border: "1px solid rgba(var(--accent-primary-rgb),0.22)",
      borderRadius: "var(--radius-md)", marginTop: 6, flexDirection: "column",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, width: "100%" }}>
        <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-secondary)", flex: 1, lineHeight: 1.5 }}>
          Free limit reached for {feature}{limitText}. Get Pro for {duration} days at <strong>₹{price}</strong> — no subscription, pay only when you need it.
        </span>
        <button
          onClick={() => initiateCheckout({ name: user?.displayName || "", email: user?.email || "" })}
          disabled={loading}
          style={{
            fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", color: "var(--button-text)",
            background: loading ? "var(--text-muted)" : "var(--accent-primary)",
            border: "none", borderRadius: "var(--radius-md)", padding: "4px 10px",
            cursor: loading ? "not-allowed" : "pointer", whiteSpace: "nowrap", flexShrink: 0,
          }}
        >
          {loading ? "Processing..." : `Get Pro — ₹${price}`}
        </button>
      </div>
      {error && (
        <span style={{ fontSize: "var(--fs-subtext)", color: "var(--danger)", lineHeight: 1.4 }}>{error}</span>
      )}
    </div>
  );
}

// COLLAPSIBLE SECTION — used by all calculators for extra-entry panels
// ══════════════════════════════════════════════════════════════════════════════
export function CollapsibleSection({ title, count = 0, accent = "var(--accent-primary)", children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ marginTop: 16, border: `1px solid ${hr(accent, 0.2)}`, borderRadius: "var(--radius-md)", overflow: "hidden" }}>
      <div onClick={() => setOpen(o => !o)}
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
          padding: "11px 14px", cursor: "pointer", background: hr(accent, 0.07), userSelect: "none" }}>
        <span style={{ color: accent, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", display: "flex", alignItems: "center", gap: 8 }}>
          {title}
          {count > 0 && (
            <span style={{ background: accent, color: "var(--button-text)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)",
              padding: "2px 8px", borderRadius: "var(--radius-md)" }}>{count}</span>
          )}
        </span>
        <span style={{ color: accent, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", display:"flex", alignItems:"center", gap:3 }}>{open ? <><ChevronUp size={12} /> hide</> : <><ChevronDown size={12} /> show</>}</span>
      </div>
      {open && <div style={{ padding: 14 }}>{children}</div>}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// FIELD HELP — inline ? tooltip on form field labels
// ══════════════════════════════════════════════════════════════════════════════
export function FieldHelp({ tip, accent = "var(--accent-primary)" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("touchstart", handler);
    };
  }, [open]);
  return (
    <span ref={ref} style={{ position:"relative", display:"inline-flex", alignItems:"center", verticalAlign:"middle", marginLeft:5 }}>
      <span
        onClick={e => { e.stopPropagation(); setOpen(o => !o); }}
        style={{ display:"inline-flex", alignItems:"center", justifyContent:"center",
          width:14, height:14, borderRadius:"50%",
          background:open ? accent : hr(accent, 0.15),
          color:open ? "var(--button-text)" : accent,
          fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", cursor:"pointer",
          border:`1px solid ${hr(accent, 0.3)}`,
          transition:"all 0.15s", userSelect:"none", flexShrink:0 }}
      >?</span>
      {open && (
        <div style={{ position:"absolute", bottom:"calc(100% + 8px)", left:"50%", transform:"translateX(-50%)",
          zIndex:2000, width:"clamp(180px, 60vw, 260px)",
          background:"var(--tooltip-bg, var(--header-bg))", border:"1px solid var(--card-border)",
          borderRadius: "var(--radius-md)", padding:"10px 13px",
          fontSize: "var(--fs-subtext)", lineHeight:1.6, color:"var(--text-secondary)",
          boxShadow:"0 8px 24px rgba(0,0,0,0.25)",
          fontWeight: "var(--fw-normal)", textTransform:"none", letterSpacing:"normal" }}>
          {tip}
        </div>
      )}
    </span>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// HELP PANEL — right drawer (desktop) / bottom sheet (mobile)
// ══════════════════════════════════════════════════════════════════════════════
function HelpSection({ section }) {
  const [open, setOpen] = useState(section.defaultOpen ?? true);
  return (
    <div style={{ border:`1px solid ${hr("var(--accent-primary)", 0.2)}`, borderRadius: "var(--radius-md)", overflow:"hidden", flexShrink:0 }}>
      <div
        onClick={() => setOpen(o => !o)}
        style={{ display:"flex", justifyContent:"space-between", alignItems:"center",
          padding:"10px 14px", cursor:"pointer", background:hr("var(--accent-primary)", 0.06), userSelect:"none" }}
      >
        <span style={{ color:"var(--accent-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)" }}>{section.heading}</span>
        <span style={{ color:"var(--accent-primary)", display:"flex", alignItems:"center" }}>{open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
      </div>
      {open && (
        <div style={{ padding:"12px 14px", color:"var(--text-secondary)", fontSize: "var(--fs-text)", lineHeight:1.7, whiteSpace:"pre-line" }}>
          {section.body}
        </div>
      )}
    </div>
  );
}

export function HelpPanel({ content, onClose, accent = "var(--color-cyan)", grad = "linear-gradient(135deg,var(--color-cyan),var(--color-cyan-dark))" }) {
  const isMobile = useIsMobile();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, []);

  if (!content) return null;

  const panelStyle = isMobile ? {
    position:"fixed", bottom:0, left:0, right:0, height:"78vh", zIndex:610,
    background:"var(--header-bg)", borderRadius:"20px 20px 0 0",
    border:"1px solid var(--card-border)",
    boxShadow:"0 -8px 40px rgba(0,0,0,0.4)",
    display:"flex", flexDirection:"column",
    transform:visible ? "translateY(0)" : "translateY(100%)",
    transition:"transform 0.3s cubic-bezier(.4,0,.2,1)", overflow:"hidden",
  } : {
    position:"fixed", right:0, top:0, bottom:0, width:"clamp(300px,30vw,400px)", zIndex:610,
    background:"var(--header-bg)", borderLeft:"1px solid var(--card-border)",
    boxShadow:"-8px 0 40px rgba(0,0,0,0.3)",
    display:"flex", flexDirection:"column",
    transform:visible ? "translateX(0)" : "translateX(100%)",
    transition:"transform 0.3s cubic-bezier(.4,0,.2,1)", overflow:"hidden",
  };

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{ position:"fixed", inset:0, zIndex:609, background:"rgba(0,0,0,0.35)" }}
      />
      {/* Panel */}
      <div style={panelStyle}>
        {/* Drag handle (mobile only) */}
        {isMobile && (
          <div style={{ display:"flex", justifyContent:"center", paddingTop:10, paddingBottom:4, flexShrink:0 }}>
            <div style={{ width:36, height:4, borderRadius: "var(--radius-md)", background:"var(--card-border)" }} />
          </div>
        )}

        {/* Panel header */}
        <div style={{ display:"flex", alignItems:"center", gap:12, padding:"12px 16px 10px", borderBottom:"1px solid var(--card-border)", flexShrink:0 }}>
          <div style={{ flex:1 }}>
            <div style={{ fontSize: "var(--fs-subheading)", fontWeight: "var(--fw-bold)", color:"var(--text-primary)" }}>{content.title}</div>
            <div style={{ fontSize: "var(--fs-subtext)", color:"var(--text-muted)", marginTop:1 }}>Help & Guide</div>
          </div>
          <button
            onClick={onClose}
            style={{ display:"flex", alignItems:"center", justifyContent:"center", width:28, height:28, background:"none", border:"none", cursor:"pointer", color:"var(--text-muted)", borderRadius: "var(--radius-md)", flexShrink:0 }}
              >
                <X size={18} />
          </button>
        </div>

        {/* Scrollable sections */}
        <div style={{ flex:1, overflowY:"auto", minHeight:0 }}>
          <div style={{ padding:"12px 14px", display:"flex", flexDirection:"column", gap:8 }}>
            {(content.sections || []).map((s, i) => (
              <HelpSection key={i} section={s} />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// EVENT MODALS — MilestoneToast · ImpactCelebration
// Full-screen overlays with blurred backdrop. Dismissed only by the user (X).
// ══════════════════════════════════════════════════════════════════════════════

// ── Icon map for milestone icons ──────────────────────────────────────────────
const _MILESTONE_ICON_MAP = {
  Zap, Trophy, Flame, Award, Heart, Sparkles, CheckCircle, CheckCircle2,
  TrendingUp, PieChart, ShieldCheck, Shield, Target, Star,
  Sunrise, RefreshCw, ArrowDownCircle, Lock, FileText, Briefcase,
  BarChart2, Home, Cpu, Umbrella, ArrowRight, FileDown, DollarSign,
  Calendar, Gift, HeartPulse, Car, BookOpen, Plus,
};
const _MILESTONES_MAP = Object.fromEntries(MILESTONES.map(m => [m.id, m]));

function MilestoneIconLocal({ name, size = 14, color }) {
  const Icon = _MILESTONE_ICON_MAP[name] ?? Star;
  return <Icon size={size} color={color} />;
}

// ── Deterministic confetti particles (no randomness = no hydration issues) ───
// Confetti palette — references CSS vars defined in finance-planner.jsx THEME_STYLE
const _CONF_COLORS = [
  "var(--color-blue)", "var(--color-green)", "var(--accent-warning)",
  "var(--color-pink)", "var(--color-purple)", "var(--color-teal)",
];
const CONFETTI_ITEMS = Array.from({ length: 44 }, (_, i) => ({
  x:     `${((i * 2.27 + 1.3) % 100).toFixed(1)}%`,
  sz:    5 + (i % 5),
  round: i % 3 === 0,
  col:   _CONF_COLORS[i % _CONF_COLORS.length],
  dx:    `${((i * 13 + 7) % 80) - 40}px`,
  rot:   `${(i * 37) % 360}deg`,
  dur:   (1.8 + (i % 10) * 0.1).toFixed(1),
  del:   ((i % 8) * 0.08).toFixed(2),
}));

// Sparser set for ImpactCelebration — fewer, slightly smaller particles
const IMPACT_CONFETTI_ITEMS = Array.from({ length: 20 }, (_, i) => ({
  x:     `${((i * 5.1 + 3.7) % 100).toFixed(1)}%`,
  sz:    4 + (i % 4),
  round: i % 2 === 0,
  col:   _CONF_COLORS[i % _CONF_COLORS.length],
  dx:    `${((i * 17 + 11) % 60) - 30}px`,
  rot:   `${(i * 53) % 360}deg`,
  dur:   (2.0 + (i % 6) * 0.12).toFixed(2),
  del:   ((i % 5) * 0.1).toFixed(2),
}));

// ── MilestoneToast ────────────────────────────────────────────────────────────
// items = array of milestone IDs. X button advances the queue; on the last
// item X calls onDismiss. Tone-aware: positive / difficult / resilience.
// No auto-dismiss — user must act.
export function MilestoneToast({ items, onDismiss }) {
  const [idx,     setIdx]     = useState(0);
  const [exiting, setExiting] = useState(false);

  const advance = useCallback(() => {
    if (exiting) return;
    if (idx < items.length - 1) {
      setIdx(i => i + 1);
    } else {
      setExiting(true);
      setTimeout(() => onDismiss?.(), 350);
    }
  }, [exiting, idx, items.length, onDismiss]);

  if (!items?.length) return null;

  const def  = _MILESTONES_MAP[items[idx]] ?? { name: items[idx], iconName: "Trophy", narrative: "", tone: "positive" };
  const tone = def.tone ?? "positive";

  // Tone-specific values
  const isPositive   = tone === "positive" || tone === "neutral";
  const isDifficult  = tone === "difficult";
  const isResilience = tone === "resilience";
  const showConfetti = isPositive || isResilience;

  const backdropBg  = isDifficult ? "rgba(0,0,0,0.92)" : "rgba(0,0,0,0.80)";
  const borderColor = isDifficult  ? "var(--color-slate)"
                    : isResilience ? "var(--color-resilience)"
                    : "var(--accent-primary)";
  const iconBg      = isDifficult  ? "var(--color-slate-dark)"
                    : isResilience ? "var(--color-resilience-dark)"
                    : "var(--accent-primary)";
  const labelColor  = isDifficult  ? "var(--color-slate-muted)"
                    : isResilience ? "var(--color-resilience)"
                    : "var(--accent-primary)";
  const headerText  = isDifficult  ? "A moment worth noting."
                    : isResilience ? "You came back."
                    : "Milestone Unlocked";
  const iconName    = isResilience ? "Sunrise" : (def.iconName ?? "Trophy");

  return (
    <>
      <style>{`
        @keyframes _ms_bdin  { from{opacity:0}                        to{opacity:1} }
        @keyframes _ms_bdout { from{opacity:1}                        to{opacity:0} }
        @keyframes _ms_cin   { from{opacity:0;transform:scale(0.82)}  to{opacity:1;transform:scale(1)} }
        @keyframes _ms_conf  {
          0%   { transform:translateY(-10px) rotate(0deg); opacity:1; }
          100% { transform:translateY(110vh) translateX(var(--dx)) rotate(var(--rot)); opacity:0; }
        }
      `}</style>

      {/* Backdrop */}
      <div style={{
        position: "fixed", inset: 0, zIndex: 9999,
        background: backdropBg, backdropFilter: "blur(8px)",
        display: "flex", alignItems: "center", justifyContent: "center", padding: 24,
        animation: `${exiting ? "_ms_bdout" : "_ms_bdin"} 0.3s ease forwards`,
      }}>

        {/* Confetti rain — only for positive and resilience */}
        {showConfetti && !exiting && CONFETTI_ITEMS.map((c, i) => (
          <div key={i} style={{
            position: "fixed", top: 0, left: c.x,
            width: c.sz, height: c.sz,
            borderRadius: c.round ? "50%" : 2,
            background: isResilience ? "var(--color-resilience)" : c.col,
            pointerEvents: "none",
            "--dx": c.dx, "--rot": c.rot,
            animation: `_ms_conf ${c.dur}s ease ${c.del}s both`,
          }} />
        ))}

        {/* Card — key={idx} remounts on each milestone, replaying entry animation */}
        <div key={idx} style={{
          background: "var(--card-bg)",
          borderRadius: "var(--radius-lg)",
          border: `1.5px solid ${borderColor}`,
          padding: "36px 28px 28px",
          maxWidth: 400, width: "100%",
          position: "relative",
          boxShadow: "0 8px 48px rgba(0,0,0,0.45)",
          textAlign: "center",
          animation: "_ms_cin 0.38s cubic-bezier(0.34,1.48,0.64,1) forwards",
        }}>
          {/* X — advances queue or closes */}
          <button onClick={advance} style={{
            position: "absolute", top: 12, right: 12,
            background: "none", border: "1px solid var(--chip-border)",
            borderRadius: "50%", width: 30, height: 30,
            display: "flex", alignItems: "center", justifyContent: "center",
            cursor: "pointer", color: "var(--text-muted)",
          }}>
            <X size={15} />
          </button>

          {/* Icon circle */}
          <div style={{
            width: 64, height: 64, borderRadius: "var(--radius-lg)",
            background: iconBg,
            display: "flex", alignItems: "center", justifyContent: "center",
            margin: "0 auto 16px",
          }}>
            <MilestoneIconLocal name={iconName} size={28} color="var(--button-text)" />
          </div>

          <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: labelColor, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 6 }}>
            {headerText}
          </div>
          <div style={{ fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)", color: "var(--text-primary)", marginBottom: 8 }}>{def.name}</div>
          <div style={{ fontSize: "var(--fs-text)", color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 8 }}>{def.narrative}</div>

          {/* Queue indicator */}
          {items.length > 1 && (
            <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginTop: 6 }}>
              {idx + 1} of {items.length}
              {idx < items.length - 1 && (
                <span style={{ marginLeft: 6, opacity: 0.7 }}>— press X to see next</span>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ── HabitToast ────────────────────────────────────────────────────────────────
// Lightweight toast shown when a habit is newly ticked this week.
// Auto-dismisses after 4 s; queue advances through multiple completions.
export function HabitToast({ items, onDismiss }) {
  const [idx,     setIdx]     = useState(0);
  const [exiting, setExiting] = useState(false);

  const advance = useCallback(() => {
    if (exiting) return;
    if (idx < items.length - 1) {
      setExiting(true);
      setTimeout(() => { setIdx(i => i + 1); setExiting(false); }, 220);
    } else {
      onDismiss?.();
    }
  }, [exiting, idx, items.length, onDismiss]);

  useEffect(() => {
    const t = setTimeout(advance, 4000);
    return () => clearTimeout(t);
  }, [idx, advance]);

  if (!items?.length) return null;

  const habit = HABITS.find(h => h.id === items[idx]) ?? { label: items[idx], description: "" };

  return (
    <div style={{
      position:     "fixed",
      bottom:       80,
      right:        16,
      zIndex:       1100,
      background:   "var(--card-bg)",
      border:       "1px solid var(--color-green)",
      borderRadius: 12,
      padding:      "14px 16px",
      maxWidth:     300,
      width:        "calc(100vw - 32px)",
      boxShadow:    "0 8px 32px rgba(0,0,0,0.18)",
      animation:    exiting ? "flyOut 220ms ease forwards" : "fadeSlideUp 280ms ease",
      display:      "flex",
      flexDirection:"column",
      gap:          6,
    }}>
      <div style={{ display:"flex", alignItems:"center", gap:10 }}>
        <div style={{
          width:36, height:36, borderRadius:"50%",
          background:"var(--color-green)",
          display:"flex", alignItems:"center", justifyContent:"center",
          flexShrink:0,
        }}>
          <Check size={18} color="var(--button-text)" />
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color:"var(--color-green)", textTransform:"uppercase", letterSpacing:"0.05em" }}>Habit Complete</div>
          <div style={{ fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", color:"var(--text-primary)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{habit.label}</div>
        </div>
        <button onClick={advance} style={{ background:"none", border:"none", cursor:"pointer", color:"var(--text-muted)", padding:2, flexShrink:0 }}>
          <X size={14} />
        </button>
      </div>
      <div style={{ fontSize: "var(--fs-subtext)", color:"var(--text-muted)", paddingLeft:46, lineHeight:1.5 }}>
        Come back next week to keep your streak going!
      </div>
      {items.length > 1 && (
        <div style={{ fontSize: "var(--fs-subtext)", color:"var(--text-muted)", textAlign:"right", opacity:0.7 }}>{idx + 1} / {items.length}</div>
      )}
    </div>
  );
}

// ── ImpactCelebration ─────────────────────────────────────────────────────────
// Shown when an expense is linked to a SIP or used as a loan prepayment.
// Glow-ring animation; no auto-dismiss.
export function ImpactCelebration({ data, onDone }) {
  const [exiting, setExiting] = useState(false);
  const dismiss = useCallback(() => {
    if (exiting) return;
    setExiting(true);
    setTimeout(onDone, 350);
  }, [exiting, onDone]);

  const isSip = data.type === "sip";

  return (
    <>
      <style>{`
        @keyframes _imp_bdin  { from{opacity:0}                       to{opacity:1} }
        @keyframes _imp_bdout { from{opacity:1}                       to{opacity:0} }
        @keyframes _imp_cin   { from{opacity:0;transform:scale(0.85)} to{opacity:1;transform:scale(1)} }
        @keyframes _imp_cout  { from{opacity:1;transform:scale(1)}    to{opacity:0;transform:scale(0.9)} }
        @keyframes _imp_ring  { 0%{opacity:0;transform:scale(1)} 25%{opacity:0.7} 100%{opacity:0;transform:scale(1.16)} }
        @keyframes _imp_conf  {
          0%   { transform:translateY(-10px) rotate(0deg); opacity:1; }
          100% { transform:translateY(110vh) translateX(var(--dx)) rotate(var(--rot)); opacity:0; }
        }
      `}</style>

      {/* Backdrop */}
      <div style={{
        position: "fixed", inset: 0, zIndex: 9999,
        background: "rgba(0,0,0,0.80)", backdropFilter: "blur(8px)",
        display: "flex", alignItems: "center", justifyContent: "center", padding: 24,
        animation: `${exiting ? "_imp_bdout" : "_imp_bdin"} 0.3s ease forwards`,
      }}>

        {/* Sparse confetti rain */}
        {!exiting && IMPACT_CONFETTI_ITEMS.map((c, i) => (
          <div key={i} style={{
            position: "fixed", top: 0, left: c.x,
            width: c.sz, height: c.sz,
            borderRadius: c.round ? "50%" : 2,
            background: c.col, pointerEvents: "none",
            "--dx": c.dx, "--rot": c.rot,
            animation: `_imp_conf ${c.dur}s ease ${c.del}s both`,
          }} />
        ))}

        {/* Glow ring — expands and fades outward from behind the card */}
        {!exiting && (
          <div style={{
            position: "absolute",
            width: "min(464px, calc(100vw - 48px))",
            height: 280,
            borderRadius: "var(--radius-lg)",
            border: "2px solid var(--accent-primary)",
            pointerEvents: "none",
            opacity: 0,
            animation: "_imp_ring 1.7s ease 0s 3",
            animationFillMode: "forwards",
          }} />
        )}

        {/* Card */}
        <div style={{
          background: "var(--card-bg)",
          borderRadius: "var(--radius-lg)",
          border: "1.5px solid var(--accent-primary)",
          padding: "28px 24px 22px",
          maxWidth: 420, width: "100%",
          position: "relative", overflow: "hidden",
          boxShadow: "0 8px 48px rgba(0,0,0,0.45)",
          animation: `${exiting ? "_imp_cout" : "_imp_cin"} 0.38s cubic-bezier(0.34,1.48,0.64,1) forwards`,
        }}>
          {/* Gradient top strip */}
          <div style={{
            position: "absolute", top: 0, left: 0, right: 0, height: 4,
            background: "linear-gradient(90deg, var(--accent-primary), var(--color-green), var(--accent-warning), var(--accent-primary))",
            backgroundSize: "200% 100%",
          }} />

          {/* X */}
          <button onClick={dismiss} style={{
            position: "absolute", top: 12, right: 12,
            background: "none", border: "1px solid var(--chip-border)",
            borderRadius: "50%", width: 30, height: 30,
            display: "flex", alignItems: "center", justifyContent: "center",
            cursor: "pointer", color: "var(--text-muted)",
          }}>
            <X size={15} />
          </button>

          {/* Header */}
          <div style={{
            color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)",
            letterSpacing: 0.6, textTransform: "uppercase",
            marginBottom: 4, marginTop: 6, paddingRight: 44,
          }}>
            {isSip ? "Investment linked — long-term impact" : "Prepayment booked — here's what it saves"}
          </div>
          <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-text)", marginBottom: 22 }}>
            Linked to{" "}
            <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)" }}>{data.name}</span>
          </div>

          {/* Numbers */}
          {isSip ? (
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "flex-end" }}>
              <div>
                <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 2 }}>You invested</div>
                <div style={{ color: "var(--text-primary)", fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)", lineHeight: 1 }}>{cur(data.amount)}</div>
              </div>
              <div style={{ color: "var(--text-muted)", paddingBottom: 4 }}><ArrowRight size={20} /></div>
              <div>
                <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 2 }}>Worth in {data.years} yr</div>
                <div style={{ color: "var(--color-green)", fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)", lineHeight: 1 }}>{lakh(data.futureValue)}</div>
              </div>
              <div>
                <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 2 }}>Gain</div>
                <div style={{ color: "var(--color-green)", fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)", lineHeight: 1 }}>+{lakh(data.gain)}</div>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "flex-end" }}>
              {data.principalReduced > 0 && (
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 2 }}>Principal reduced</div>
                  <div style={{ color: "var(--accent-primary)", fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)", lineHeight: 1 }}>{lakh(data.principalReduced)}</div>
                </div>
              )}
              {data.monthsSaved > 0 && (
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 2 }}>Loan shorter by</div>
                  <div style={{ color: "var(--color-green)", fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)", lineHeight: 1 }}>~{data.monthsSaved} mo</div>
                </div>
              )}
              {data.interestSaved > 0 && (
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 2 }}>Interest saved</div>
                  <div style={{ color: "var(--color-green)", fontSize: "var(--fs-display)", fontWeight: "var(--fw-bold)", lineHeight: 1 }}>~{lakh(data.interestSaved)}</div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}