// ─────────────────────────────────────────────────────────────────────────────
// JOURNEY TAB  •  Streaks · Habit Board · Proximity Challenges · Timeline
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
import { Card, MilestoneToast } from "./shared-ui";
import { MILESTONES, HABITS, getProximityHints, getCurrentFY } from "./progression.js";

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
    case "streak":         return { bg: "rgba(249,115,22,0.1)",               color: "#f97316"              };
    case "insurance":      return { bg: "rgba(var(--color-green-rgb),0.1)",    color: "var(--color-green)"  };
    case "diversification":return { bg: "rgba(var(--color-teal-rgb),0.1)",    color: "var(--color-teal)"   };
    case "habit":          return { bg: "rgba(var(--color-blue-rgb),0.1)",    color: "var(--color-blue)"   };
    case "retirement":     return { bg: "rgba(var(--color-teal-rgb),0.1)",    color: "var(--color-teal)"   };
    case "difficult":      return { bg: "rgba(100,116,139,0.1)",              color: "#64748b"              };
    case "resilience":     return { bg: "rgba(var(--color-green-rgb),0.12)",  color: "var(--color-green)"  };
    default:               return { bg: "rgba(var(--accent-primary-rgb),0.1)", color: "var(--accent-primary)" };
  }
}

// ── Dot colours on the timeline ───────────────────────────────────────────────
function dotColor(tone) {
  if (tone === "difficult")  return "#64748b";
  if (tone === "resilience") return "var(--color-green)";
  return "var(--accent-primary)";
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
      <div style={{ fontWeight: 800, fontSize: 13, color: "var(--text-primary)", marginBottom: 14 }}>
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
                <div style={{ fontSize: 12, fontWeight: 700, color: done ? "var(--text-primary)" : "var(--text-secondary)", lineHeight: 1.3 }}>
                  {h.label}
                </div>
                <div style={{ fontSize: 10, color: "var(--text-muted)", lineHeight: 1.4, marginTop: 2 }}>
                  {h.autoTrigger ? "Auto" : "Tap to mark"} · {h.description}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 10 }}>
        {checked.length} of {HABITS.length} habits this week
        {habits?.perfectWeekCount > 0 && (
          <span style={{ marginLeft: 8, color: "var(--color-green)", fontWeight: 700 }}>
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
      <div style={{ fontWeight: 800, fontSize: 13, color: "var(--text-primary)", marginBottom: 10 }}>
        Almost There
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {hints.map(h => (
          <div key={h.id} style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <div style={{
              width: 28, height: 28, borderRadius: "var(--radius-sm)", flexShrink: 0,
              background: "rgba(var(--accent-primary-rgb),0.1)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <MilestoneIcon name={h.iconName} size={14} color="var(--accent-primary)" />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 4 }}>{h.message}</div>
              <div style={{ height: 4, borderRadius: 2, background: "var(--chip-bg)", overflow: "hidden" }}>
                <div style={{
                  width: `${Math.round(h.progress * 100)}%`, height: "100%",
                  background: "var(--accent-primary)", borderRadius: 2,
                  transition: "width 0.5s ease",
                }} />
              </div>
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-primary)", flexShrink: 0 }}>
              {Math.round(h.progress * 100)}%
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ── StreakRow ─────────────────────────────────────────────────────────────────
function StreakRow({ streakDays, expenseStreakWeeks }) {
  return (
    <Card style={{ marginBottom: 14 }}>
      <div style={{ fontWeight: 800, fontSize: 13, color: "var(--text-primary)", marginBottom: 12 }}>Active Streaks</div>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Flame size={18} color={streakDays >= 7 ? "#f97316" : "var(--text-muted)"} />
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)" }}>{streakDays}</div>
            <div style={{ fontSize: 10, color: "var(--text-muted)" }}>day login streak</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <BookOpen size={18} color={expenseStreakWeeks >= 4 ? "var(--accent-primary)" : "var(--text-muted)"} />
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)" }}>{expenseStreakWeeks}</div>
            <div style={{ fontSize: 10, color: "var(--text-muted)" }}>week expense streak</div>
          </div>
        </div>
      </div>
    </Card>
  );
}

// ── MilestoneCard (timeline item) ─────────────────────────────────────────────
function MilestoneCard({ earned, def, isSealed }) {
  const cc = catColor(def.category);
  const dc = dotColor(def.tone);
  const isDifficult   = def.tone === "difficult";
  const isResilience  = def.tone === "resilience";
  const cardBg = isDifficult
    ? "rgba(100,116,139,0.05)"
    : isResilience
    ? "rgba(var(--color-green-rgb),0.05)"
    : "rgba(var(--accent-primary-rgb),0.04)";
  const cardBorder = isDifficult
    ? "1px solid rgba(100,116,139,0.22)"
    : isResilience
    ? "1px solid rgba(var(--color-green-rgb),0.25)"
    : "1px solid rgba(var(--accent-primary-rgb),0.18)";

  if (isSealed) {
    return (
      <div style={{
        background: "var(--chip-bg)", border: "1px solid var(--card-border)",
        borderRadius: "var(--radius-md)", padding: "10px 14px",
        opacity: 0.5, display: "flex", alignItems: "center", gap: 10,
      }}>
        <Lock size={14} color="var(--text-muted)" />
        <span style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>
          A resilience milestone is waiting here.
        </span>
      </div>
    );
  }

  return (
    <div style={{
      background: cardBg, border: cardBorder,
      borderRadius: "var(--radius-md)", padding: "11px 14px",
    }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10, marginBottom: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{
            width: 28, height: 28, borderRadius: "var(--radius-sm)", flexShrink: 0,
            background: isDifficult ? "rgba(100,116,139,0.15)" : isResilience ? "rgba(var(--color-green-rgb),0.15)" : "rgba(var(--accent-primary-rgb),0.12)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <MilestoneIcon name={def.iconName} size={14}
              color={isDifficult ? "#64748b" : isResilience ? "var(--color-green)" : "var(--accent-primary)"} />
          </div>
          <span style={{ fontSize: 12, fontWeight: 800, color: "var(--text-primary)" }}>{def.name}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          {earned.fy && (
            <span style={{ fontSize: 9, fontWeight: 700, color: "var(--text-muted)", background: "var(--chip-bg)", border: "1px solid var(--card-border)", borderRadius: 4, padding: "1px 5px" }}>
              FY {earned.fy}
            </span>
          )}
          {earned.earnedAt && (
            <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{fmtDate(earned.earnedAt)}</span>
          )}
        </div>
      </div>
      <span style={{
        fontSize: 9, fontWeight: 700, padding: "2px 7px",
        borderRadius: "var(--radius-full)", marginBottom: 6, display: "inline-block",
        background: cc.bg, color: cc.color,
      }}>
        {CATEGORY_LABELS[def.category] ?? def.category}
      </span>
      <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.5, marginTop: 4 }}>
        {def.narrative}
      </div>
    </div>
  );
}

// ── JourneyTimeline ───────────────────────────────────────────────────────────
function JourneyTimeline({ milestones }) {
  const currentFY = getCurrentFY();

  // Sealed resilience milestone defs (not yet earned)
  const earnedIds = new Set(milestones.map(m => m.id));
  const sealedDefs = MILESTONES.filter(m => m.hidden && !earnedIds.has(m.id));

  // Sorted newest first (null earnedAt goes at the bottom)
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
      <div style={{
        display: "flex", gap: 12, alignItems: "flex-start",
        padding: "12px 0 4px",
      }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 16, flexShrink: 0 }}>
          <div style={{ width: 12, height: 12, borderRadius: "50%", background: "var(--chip-bg)", border: "2px solid var(--card-border)" }} />
        </div>
        <div style={{
          background: "var(--chip-bg)", border: "1px solid var(--card-border)",
          borderRadius: "var(--radius-md)", padding: "12px 16px", flex: 1,
          fontSize: 12, color: "var(--text-muted)", fontStyle: "italic", lineHeight: 1.6,
        }}>
          Your financial journey starts here. Every milestone will appear on this timeline.
        </div>
      </div>
    );
  }

  return (
    <div>
      {items.map((earned, i) => {
        const def = MILESTONES_MAP[earned.id];
        if (!def) return null;
        const isSealed = earned._sealed;
        const dc = dotColor(def.tone);
        return (
          <div key={`${earned.id}-${earned.fy ?? ""}-${i}`} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 16, flexShrink: 0, paddingTop: 2 }}>
              <div style={{
                width: 12, height: 12, borderRadius: "50%", flexShrink: 0,
                background: isSealed ? "var(--chip-bg)" : dc,
                border: `2px solid ${isSealed ? "var(--card-border)" : dc}`,
              }} />
              {i < items.length - 1 && (
                <div style={{ width: 2, flex: 1, minHeight: 16, background: "var(--row-border)", marginTop: 2, marginBottom: 2 }} />
              )}
            </div>
            <div style={{ flex: 1, paddingBottom: i < items.length - 1 ? 12 : 0 }}>
              <MilestoneCard earned={earned} def={def} isSealed={isSealed} />
            </div>
          </div>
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
      <StreakRow streakDays={streakDays} expenseStreakWeeks={expenseStreakWeeks} />
      <HabitBoard habits={habits} onHabitTick={onHabitTick} />
      <ProximityChallenges hints={proximityHints} />

      {/* Journey Timeline */}
      <Card>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 13, color: "var(--text-primary)" }}>Journey Timeline</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
              {milestones.length} milestone{milestones.length !== 1 ? "s" : ""} earned
            </div>
          </div>
        </div>
        <JourneyTimeline milestones={displayedMilestones} />
        {milestones.length > 10 && (
          <button
            onClick={() => setShowAll(p => !p)}
            style={{
              marginTop: 14, width: "100%", padding: "8px 0",
              background: "none", border: "1px solid var(--card-border)",
              borderRadius: "var(--radius-md)", cursor: "pointer",
              fontSize: 12, fontWeight: 700, color: "var(--text-muted)",
              display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
            }}>
            {showAll ? <><ChevronUp size={14} /> Show less</> : <><ChevronDown size={14} /> Show all {milestones.length} milestones</>}
          </button>
        )}
      </Card>
    </>
  );
}
