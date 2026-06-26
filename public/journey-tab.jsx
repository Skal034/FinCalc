// ─────────────────────────────────────────────────────────────────────────────
// JOURNEY TAB  •  Streaks · Habit Board · Proximity Challenges · Gallery
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useMemo } from "react";
import {
  Flame, CheckCircle, Lock, ChevronDown, ChevronUp,
  Star, Zap, Target, ArrowRight, ShieldCheck, PieChart, FileDown,
  TrendingUp, Award, Trophy, RefreshCw, ArrowDownCircle, Home,
  Cpu, Umbrella, BarChart2, Calendar, Briefcase, Shield, Gift, DollarSign,
  Plus, Lock as LockIcon, HeartPulse, Heart, Car, Building2, BookOpen,
  Layers, CloudRain, AlertTriangle, Sunrise, RotateCcw, Smile,
  Calculator, Sparkles, FileText, CheckSquare,
} from "lucide-react";
import { Card, MilestoneToast, SecondaryButton } from "./shared-ui";
import { MILESTONES, HABITS, getProximityHints } from "./progression.js";

export { MilestoneToast };

// ── Icon map (lucide-react by name string) ────────────────────────────────────
const ICON_MAP = {
  Star, Zap, Target, ArrowRight, ShieldCheck, PieChart, FileDown,
  TrendingUp, Award, Trophy, RefreshCw, ArrowDownCircle, Home,
  Cpu, Umbrella, BarChart2, Calendar, Briefcase, Shield, Gift, DollarSign,
  Plus, Lock: LockIcon, HeartPulse, Heart, Car, Building2, BookOpen,
  Layers, CloudRain, AlertTriangle, Sunrise, RotateCcw, Smile, CheckCircle,
  Calculator, Sparkles, FileText, Flame, CheckSquare,
  PiggyBank: Shield, // fallback for PiggyBank (not in lucide-react default set)
};

export function MilestoneIcon({ name, size = 14, color = "currentColor" }) {
  const Ic = ICON_MAP[name] ?? Star;
  return <Ic size={size} color={color} />;
}

// Pre-build lookup map
const MILESTONES_MAP = Object.fromEntries(MILESTONES.map(m => [m.id, m]));

// Category label → display text
const CATEGORY_LABELS = {
  journey:        "Journey",
  financial:      "Financial",
  portfolio:      "Portfolio",
  streak:         "Streak",
  insurance:      "Insurance",
  diversification:"Diversification",
  habit:          "Habit",
  retirement:     "Retirement",
  difficult:      "Difficult",
  resilience:     "Resilience",
};

// ── Category badge colours ────────────────────────────────────────────────────
function catColor(category) {
  switch (category) {
    case "financial":      return { bg: "rgba(var(--accent-primary-rgb),0.1)", color: "var(--accent-primary)" };
    case "portfolio":      return { bg: "rgba(var(--color-blue-rgb),0.1)",     color: "var(--color-blue)"   };
    case "streak":         return { bg: "rgba(var(--color-orange-alt-rgb),0.1)", color: "var(--color-orange-alt)" };
    case "insurance":      return { bg: "rgba(var(--color-green-rgb),0.1)",    color: "var(--color-green)"  };
    case "diversification":return { bg: "rgba(var(--color-teal-rgb),0.1)",    color: "var(--color-teal)"   };
    case "habit":          return { bg: "rgba(var(--color-blue-rgb),0.1)",    color: "var(--color-blue)"   };
    case "retirement":     return { bg: "rgba(var(--color-teal-rgb),0.1)",    color: "var(--color-teal)"   };
    case "difficult":      return { bg: "rgba(var(--color-slate-rgb),0.1)",   color: "var(--color-slate)"  };
    case "resilience":     return { bg: "rgba(var(--color-green-rgb),0.12)",  color: "var(--color-green)"  };
    default:               return { bg: "rgba(var(--accent-primary-rgb),0.1)", color: "var(--accent-primary)" };
  }
}

// ── Format earnedAt date ──────────────────────────────────────────────────────
function fmtDate(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" });
  } catch { return iso; }
}

// ── HabitBoard ────────────────────────────────────────────────────────────────
function HabitBoard({ habits, onHabitTick }) {
  const checked = habits?.checked ?? [];
  return (
    <Card style={{ marginBottom: 14 }}>
      <div style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", color: "var(--text-primary)", marginBottom: 14 }}>
        This Week's Habits
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8 }}>
        {HABITS.map(h => {
          const done = checked.includes(h.id);
          const isManual = h.autoTrigger === null;
          return (
            <div
              key={h.id}
              onClick={() => isManual && onHabitTick?.(h.id)}
              style={{
                display: "flex", alignItems: "flex-start", gap: 10,
                padding: "10px 12px",
                background: done ? "rgba(var(--color-green-rgb),0.07)" : "var(--chip-bg)",
                border: `1px solid ${done ? "rgba(var(--color-green-rgb),0.3)" : "var(--card-border)"}`,
                borderRadius: "var(--radius-md)",
                cursor: isManual ? "pointer" : "default",
                transition: "all 0.18s",
              }}>
              {/* Checkbox circle */}
              <div style={{
                width: 20, height: 20, borderRadius: "50%", flexShrink: 0, marginTop: 1,
                background: done ? "var(--color-green)" : "transparent",
                border: `2px solid ${done ? "var(--color-green)" : "var(--card-border)"}`,
                display: "flex", alignItems: "center", justifyContent: "center",
                transition: "all 0.18s",
              }}>
                {done && <CheckCircle size={11} color="var(--button-text)" strokeWidth={3} />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: done ? "var(--text-primary)" : "var(--text-secondary)", lineHeight: 1.3 }}>
                  {h.label}
                </div>
                <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", lineHeight: 1.4, marginTop: 2 }}>
                  {h.autoTrigger ? "Auto" : "Tap to mark"} · {h.description}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginTop: 10 }}>
        {checked.length} of {HABITS.length} habits this week
        {habits?.perfectWeekCount > 0 && (
          <span style={{ marginLeft: 8, color: "var(--color-green)", fontWeight: "var(--fw-bold)" }}>
            · {habits.perfectWeekCount} perfect week{habits.perfectWeekCount !== 1 ? "s" : ""}
          </span>
        )}
      </div>
    </Card>
  );
}

// ── ProximityChallenges ───────────────────────────────────────────────────────
function ProximityChallenges({ hints }) {
  if (!hints?.length) return null;
  return (
    <Card style={{ marginBottom: 14 }}>
      <div style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", color: "var(--text-primary)", marginBottom: 10 }}>
        Almost There
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {hints.map(h => (
          <div key={h.id} style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <div style={{
              width: 28, height: 28, borderRadius: "var(--radius-sm)", flexShrink: 0,
              background: "rgba(var(--accent-secondary-rgb),0.1)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <MilestoneIcon name={h.iconName} size={14} color="var(--accent-secondary)" />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-secondary)", marginBottom: 4 }}>{h.message}</div>
              <div style={{ height: 4, borderRadius: 2, background: "var(--chip-bg)", overflow: "hidden" }}>
                <div style={{
                  width: `${Math.round(h.progress * 100)}%`, height: "100%",
                  background: "var(--accent-secondary)", borderRadius: 2,
                  transition: "width 0.5s ease",
                }} />
              </div>
            </div>
            <div style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: "var(--accent-secondary)", flexShrink: 0 }}>
              {Math.round(h.progress * 100)}%
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ── StreakRow ─────────────────────────────────────────────────────────────────
function StreakRow({ streakDays, perfectWeekCount = 0 }) {
  return (
    <Card style={{ marginBottom: 14 }}>
      <div style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", color: "var(--text-primary)", marginBottom: 12 }}>Active Streaks</div>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Flame size={18} color={streakDays >= 7 ? "var(--color-orange-alt)" : "var(--text-muted)"} />
          <div>
            <div style={{ fontSize: "var(--fs-subheading)", fontWeight: "var(--fw-bold)", color: "var(--text-primary)" }}>{streakDays}</div>
            <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)" }}>day login streak</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Trophy size={18} color={perfectWeekCount >= 4 ? "var(--accent-primary)" : "var(--text-muted)"} />
          <div>
            <div style={{ fontSize: "var(--fs-subheading)", fontWeight: "var(--fw-bold)", color: "var(--text-primary)" }}>{perfectWeekCount}</div>
            <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)" }}>perfect week streak</div>
          </div>
        </div>
      </div>
    </Card>
  );
}

// ── MilestoneCard (gallery tile) ──────────────────────────────────────────────
function MilestoneCard({ earned, def, isSealed }) {
  const cc          = catColor(def.category);
  const isDifficult  = def.tone === "difficult";
  const isResilience = def.tone === "resilience";
  const iconColor    = isDifficult ? "var(--color-slate)" : isResilience ? "var(--color-green)" : "var(--accent-primary)";
  const iconBg       = isDifficult ? "rgba(100,116,139,0.15)" : isResilience ? "rgba(var(--color-green-rgb),0.15)" : "rgba(var(--accent-primary-rgb),0.12)";
  const cardBg       = isDifficult ? "rgba(100,116,139,0.05)"               : isResilience ? "rgba(var(--color-green-rgb),0.05)"    : "rgba(var(--accent-primary-rgb),0.04)";
  const cardBorder   = isDifficult ? "1px solid rgba(100,116,139,0.22)"     : isResilience ? "1px solid rgba(var(--color-green-rgb),0.25)" : "1px solid rgba(var(--accent-primary-rgb),0.18)";

  if (isSealed) {
    return (
      <div style={{
        background: "var(--chip-bg)", border: "1px solid var(--card-border)",
        borderRadius: "var(--radius-md)", padding: "12px 14px",
        opacity: 0.45, display: "flex", alignItems: "center", gap: 10, minHeight: 80,
      }}>
        <Lock size={14} color="var(--text-muted)" />
        <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", fontStyle: "italic" }}>
          A resilience milestone is waiting here.
        </span>
      </div>
    );
  }

  return (
    <div style={{ background: cardBg, border: cardBorder, borderRadius: "var(--radius-md)", padding: "12px 14px", display: "flex", flexDirection: "column", gap: 7 }}>
      {/* Icon + name */}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ width: 26, height: 26, borderRadius: "var(--radius-sm)", flexShrink: 0, background: iconBg, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <MilestoneIcon name={def.iconName} size={13} color={iconColor} />
        </div>
        <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: "var(--text-primary)", lineHeight: 1.3 }}>{def.name}</span>
      </div>
      {/* Category badge + date + FY badge */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
        <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "2px 7px", borderRadius: "var(--radius-full)", background: cc.bg, color: cc.color, flexShrink: 0 }}>
          {CATEGORY_LABELS[def.category] ?? def.category}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
          {earned.fy && (
            <span style={{ fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: "var(--text-muted)", background: "var(--chip-bg)", border: "1px solid var(--card-border)", borderRadius: 4, padding: "1px 5px" }}>
              FY {earned.fy}
            </span>
          )}
          {earned.earnedAt && (
            <span style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)" }}>{fmtDate(earned.earnedAt)}</span>
          )}
        </div>
      </div>
      {/* Narrative — clamped to 2 lines */}
      <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", lineHeight: 1.5, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
        {def.narrative}
      </div>
    </div>
  );
}

// ── JourneyGallery ────────────────────────────────────────────────────────────
function JourneyGallery({ milestones, allMilestones }) {
  const earnedIds  = new Set((allMilestones ?? milestones).map(m => m.id));
  const sealedDefs = MILESTONES.filter(m => m.hidden && !earnedIds.has(m.id));

  const sorted = [...milestones].sort((a, b) => {
    if (!a.earnedAt && !b.earnedAt) return 0;
    if (!a.earnedAt) return 1;
    if (!b.earnedAt) return -1;
    return b.earnedAt.localeCompare(a.earnedAt);
  });

  const items = [
    ...sorted,
    ...sealedDefs.map(d => ({ id: d.id, earnedAt: null, _sealed: true })),
  ];

  if (!items.length) {
    return (
      <div style={{ background: "var(--chip-bg)", border: "1px solid var(--card-border)", borderRadius: "var(--radius-md)", padding: "24px 16px", textAlign: "center", fontSize: "var(--fs-subtext)", color: "var(--text-muted)", fontStyle: "italic", lineHeight: 1.6 }}>
        Your financial journey starts here. Every milestone will appear in this gallery.
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>
      {items.map((earned, i) => {
        const def = MILESTONES_MAP[earned.id];
        if (!def) return null;
        return (
          <MilestoneCard key={`${earned.id}-${earned.fy ?? ""}-${i}`} earned={earned} def={def} isSealed={earned._sealed} />
        );
      })}
    </div>
  );
}

// ── JourneyTab (main export) ──────────────────────────────────────────────────
export function JourneyTab({
  milestones = [],
  streakDays = 0,
  expenseStreakWeeks = 0,
  habits,
  onHabitTick,
  // For proximity hints
  netWorth,
  goalFundingPcts,
  sipItems = [],
  swpItems = [],
  loanItems = [],
  policyItems = [],
  holdings = { items: [], stocks: [] },
  stockPriceMap = {},
  expenseItems = [],
  yearlyExpenses = [],
  otherIncomes = [],
  goals = [],
  consecutiveCounts = {},
  salaryAmt = 0,
  aiInsightCount = 0,
  taxOptimised = false,
  hasGeneratedReport = false,
}) {
  const [showAll, setShowAll] = useState(false);

  // Build context for proximity hints
  const holdItems = holdings.items ?? [];
  const holdingByCategory = useMemo(() => {
    const map = {};
    for (const it of holdItems) map[it.category] = (map[it.category] ?? 0) + (it.amount ?? 0);
    map.stocks = (map.stocks ?? 0) + (holdings.stocks ?? []).reduce((s, st) => {
      const d = stockPriceMap[st.symbol];
      return s + (d ? (d.priceINR ?? 0) * (st.units ?? 0) : 0);
    }, 0);
    return map;
  }, [holdItems, holdings.stocks, stockPriceMap]);

  const nonAutoSips      = sipItems.filter(i => i.mode !== "fd" && i.id !== "__epf_auto__" && i.id !== "__nps_auto__");
  const fdSips           = sipItems.filter(i => i.mode === "fd");
  const totalSipMonthly  = nonAutoSips.reduce((s, i) => s + (i.monthlySIP ?? 0), 0);
  const totalInstruments = nonAutoSips.length + swpItems.length + loanItems.length + fdSips.length + policyItems.length;
  const diversificationCount = Object.keys(holdingByCategory).filter(k => holdingByCategory[k] > 0).length;
  const allExpenses      = [...expenseItems, ...yearlyExpenses];
  const monthlyExpenses  = expenseItems.reduce((s, e) => s + (e.amount ?? 0), 0);
  const emergencyMonths  = monthlyExpenses > 0 ? (holdingByCategory.emergency ?? 0) / monthlyExpenses : 0;
  const savingsRate      = salaryAmt > 0 ? Math.max(0, (salaryAmt - monthlyExpenses) / salaryAmt) : 0;
  const insSet           = new Set(allExpenses.filter(e => e.insuranceType).map(e => e.insuranceType));

  const proxCtx = {
    state: {
      milestones, streakDays, expenseStreakWeeks, habits,
      consecutiveCounts, sip: sipItems, swp: swpItems, loan: loanItems,
      policy: policyItems, goals, holdings,
    },
    netWorth, goalFundingPcts: goalFundingPcts ?? [],
    holdingByCategory, totalSipMonthly, totalInstruments, diversificationCount,
    emergencyMonths, savingsRate, insuranceTypes: insSet,
    aiInsightCount, taxOptimised, hasGeneratedReport,
  };

  const proximityHints = useMemo(() => getProximityHints(proxCtx, 2), [
    milestones.length, streakDays, expenseStreakWeeks, netWorth, totalSipMonthly,
    diversificationCount, emergencyMonths, savingsRate,
    consecutiveCounts.extraInvest, consecutiveCounts.prepayment, consecutiveCounts.positiveCashFlow,
    habits?.perfectWeekCount,
  ]);

  const displayedMilestones = showAll ? milestones : milestones.slice(0, 10);

  return (
    <>
      <StreakRow streakDays={streakDays} perfectWeekCount={habits?.perfectWeekCount ?? 0} />
      <HabitBoard habits={habits} onHabitTick={onHabitTick} />
      <ProximityChallenges hints={proximityHints} />

      {/* Journey Gallery */}
      <Card>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div>
            <div style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", color: "var(--text-primary)" }}>Journey Gallery</div>
            <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginTop: 2 }}>
              {milestones.length} milestone{milestones.length !== 1 ? "s" : ""} earned
            </div>
          </div>
        </div>
        <JourneyGallery milestones={displayedMilestones} allMilestones={milestones} />
        {milestones.length > 10 && (
          <SecondaryButton onClick={() => setShowAll(p => !p)} style={{ marginTop: 14, width: "100%" }}>
            {showAll ? <><ChevronUp size={14} /> Show less</> : <><ChevronDown size={14} /> Show all {milestones.length} milestones</>}
          </SecondaryButton>
        )}
      </Card>
    </>
  );
}
