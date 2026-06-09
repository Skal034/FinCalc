// ─────────────────────────────────────────────────────────────────────────────
// PROGRESSION  •  Streaks · Habits · Milestones
// Pure utility — no React, no side-effects. All functions are deterministic.
// Milestone definitions live in milestones.config.js — add milestones there.
// ─────────────────────────────────────────────────────────────────────────────

import { MILESTONES } from "./milestones.config.js";
export { MILESTONES };

// Pre-built lookup map for O(1) access
const MILESTONES_MAP = Object.fromEntries(MILESTONES.map(m => [m.id, m]));

// ── Habit definitions ─────────────────────────────────────────────────────────
export const HABITS = [
  { id: "review_budget",  label: "Review your budget",  description: "Open the monthly summary",  autoTrigger: "overview_tab"  },
  { id: "log_expenses",   label: "Log expenses",        description: "Add an expense this week",    autoTrigger: "expense_entry" },
  { id: "check_networth", label: "Check net worth",     description: "Visit the Net Worth tab",    autoTrigger: "networth_tab"  },
  { id: "check_goals",    label: "Review a goal",       description: "Visit the Goals tab",        autoTrigger: "goals_tab"     },
];

// ── getCurrentFY ──────────────────────────────────────────────────────────────
// Indian financial year: April 1 – March 31
// Returns e.g. "2025-26" for any date from Apr 2025 through Mar 2026.
export function getCurrentFY() {
  const now       = new Date();
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return `${startYear}-${String(startYear + 1).slice(-2)}`;
}

// ── getISOWeekMonday ──────────────────────────────────────────────────────────
// Returns YYYY-MM-DD of the Monday starting the ISO week containing `date`.
export function getISOWeekMonday(date) {
  const d   = new Date(date);
  const day = d.getDay(); // 0=Sun, 1=Mon … 6=Sat
  const diff = (day === 0 ? -6 : 1 - day); // shift to Monday
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

// ── updateStreak ──────────────────────────────────────────────────────────────
// Returns { streakDays, isNewDay, today }
// Caller uses isNewDay to know whether this session counts as a new check-in.
export function updateStreak(lastCheckIn, streakDays) {
  const today     = new Date().toISOString().slice(0, 10);
  if (!lastCheckIn) return { streakDays: 1, isNewDay: true, today };
  if (lastCheckIn === today) return { streakDays: streakDays ?? 1, isNewDay: false, today };
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (lastCheckIn === yesterday) return { streakDays: (streakDays ?? 0) + 1, isNewDay: true, today };
  return { streakDays: 1, isNewDay: true, today };
}

// ── updateExpenseStreak ───────────────────────────────────────────────────────
// Returns { expenseStreakWeeks, isNewWeek }
// Call whenever the user adds an expense.
// "Same ISO week" → no change. "Previous week" → increment. Gap > 1 week → reset to 1.
export function updateExpenseStreak(lastExpenseEntry, expenseStreakWeeks) {
  const today    = new Date().toISOString().slice(0, 10);
  const thisWeek = getISOWeekMonday(today);
  if (!lastExpenseEntry) return { expenseStreakWeeks: 1, isNewWeek: true };
  const lastWeek = getISOWeekMonday(lastExpenseEntry);
  if (lastWeek === thisWeek) return { expenseStreakWeeks: expenseStreakWeeks ?? 1, isNewWeek: false };
  // Was the last entry exactly one ISO week before this week?
  const prevMonday = new Date(thisWeek);
  prevMonday.setDate(prevMonday.getDate() - 7);
  const prevMondayStr = prevMonday.toISOString().slice(0, 10);
  if (lastWeek === prevMondayStr) return { expenseStreakWeeks: (expenseStreakWeeks ?? 0) + 1, isNewWeek: true };
  // Gap > 1 week — reset
  return { expenseStreakWeeks: 1, isNewWeek: true };
}

// ── getNetworthPercentile ─────────────────────────────────────────────────────
// Returns { label, msg } for display below the net worth figure.
export function getNetworthPercentile(nw) {
  if (nw < 0)         return { label: null,       msg: "Net liabilities can feel heavy — managing them actively is the first move." };
  if (nw < 50000)     return { label: "Top 90%",  msg: "Building your first financial cushion is the hardest part — you are already doing it." };
  if (nw < 200000)    return { label: "Top 75%",  msg: "You have built a foundation. Compounding starts here." };
  if (nw < 500000)    return { label: "Top 60%",  msg: "Approaching the median Indian household wealth — and still building." };
  if (nw < 1000000)   return { label: "Top 45%",  msg: "Around the median. Your next doubling is closer than your first." };
  if (nw < 2500000)   return { label: "Top 30%",  msg: "Top third of India's wealth distribution. Each rupee invested now compounds harder." };
  if (nw < 5000000)   return { label: "Top 18%",  msg: "Top fifth. At this stage, protecting wealth matters as much as growing it." };
  if (nw < 10000000)  return { label: "Top 10%",  msg: "You have crossed a threshold most people only read about." };
  if (nw < 50000000)  return { label: "Top 4%",   msg: "Your foundation is solid — goals shift from accumulation toward legacy." };
  if (nw < 250000000) return { label: "Top 1%",   msg: "Fewer than 1 in 100 households reach here." };
  return                     { label: "Top 0.5%", msg: "The question shifts from accumulation to stewardship." };
}

// ── _evalCheck (internal) ─────────────────────────────────────────────────────
function _evalCheck(check, ctx) {
  switch (check.type) {
    case "threshold":
      return (ctx.netWorth ?? 0) >= check.value;

    case "count": {
      let items = [];
      if (check.field === "holdings.items") {
        items = ctx.state.holdings?.items ?? [];
        if (check.category) items = items.filter(i => i.category === check.category);
      } else if (check.field === "holdings.stocks") {
        items = ctx.state.holdings?.stocks ?? [];
      } else if (check.field === "holdings.cryptos") {
        items = ctx.state.holdings?.cryptos ?? [];
      } else if (check.field === "holdings.golds") {
        items = ctx.state.holdings?.golds ?? [];
      } else if (check.field === "sipItems") {
        items = (ctx.state.sip ?? []).filter(i => i.mode !== "fd" && i.id !== "__epf_auto__" && i.id !== "__nps_auto__");
      } else if (check.field === "fdItems") {
        items = (ctx.state.sip ?? []).filter(i => i.mode === "fd");
      } else if (check.field === "swpItems") {
        items = ctx.state.swp ?? [];
      } else if (check.field === "policyItems") {
        items = ctx.state.policy ?? [];
      } else if (check.field === "goals") {
        items = ctx.state.goals ?? [];
      } else if (check.field === "loanItems") {
        items = ctx.state.loan ?? [];
      }
      return check.operator === ">=" ? items.length >= check.value : items.length === check.value;
    }

    case "boolean":
      return !!ctx[check.field];

    case "set_has":
      return (ctx.insuranceTypes ?? new Set()).has(check.value);

    case "all_above":
      return (ctx.goalFundingPcts ?? []).length > 0 && ctx.goalFundingPcts.every(f => f >= check.value);

    case "any_above":
      return (ctx.goalFundingPcts ?? []).some(f => f >= check.value);

    case "streak":
      if (check.field === "streakDays")       return (ctx.state.streakDays ?? 0)       >= check.value;
      if (check.field === "expenseStreakWeeks") return (ctx.state.expenseStreakWeeks ?? 0) >= check.value;
      return false;

    case "consecutive":
      return (ctx.state.consecutiveCounts?.[check.field] ?? 0) >= check.value;

    case "derived": {
      const parts = check.field.split(".");
      const val   = parts.length === 2
        ? (ctx.holdingByCategory?.[parts[1]] ?? 0)
        : (ctx[check.field] ?? 0);
      if (check.operator === ">=") return val >= check.value;
      if (check.operator === "<")  return val <  check.value;
      return val === check.value;
    }

    case "has_item": {
      let items = [];
      if (check.field === "sipItems") {
        items = (ctx.state.sip ?? []).filter(i => i.mode !== "fd" && i.id !== "__epf_auto__" && i.id !== "__nps_auto__");
      } else if (check.field === "loanItems") {
        items = ctx.state.loan ?? [];
      }
      if (check.where === "stepUp > 0") return items.some(i => (i.stepUp ?? 0) > 0);
      if (check.where === "extraPayments.length > 0") return items.some(i => (i.extraPayments ?? []).length > 0);
      return false;
    }

    case "habit":
      return (ctx.state.habits?.perfectWeekCount ?? 0) >= check.value;

    case "state_flag": {
      const v = ctx[check.field];
      if (check.operator === ">=") return (v ?? 0) >= check.value;
      return !!v;
    }

    default:
      return false;
  }
}

// ── checkNewMilestones ────────────────────────────────────────────────────────
// Returns array of newly earned milestone IDs.
// ctx must include: state, netWorth, goalFundingPcts, hasGeneratedReport,
//   aiInsightCount, taxOptimised, savingsRate, emiToIncomeRatio, insuranceTypes (Set),
//   totalSipMonthly, holdingByCategory { stocks, property, fd, crypto, savings, emergency },
//   diversificationCount, emergencyMonths, totalInstruments, insuranceCount,
//   hasSalary, hasBonus, hasOtherIncome, hasYearlyExpense, hasEpf, hasNps,
//   hasBothRetirals, loansEverExisted, allLoansCleared, hasLinkedExpense,
//   recoveredFromNegativeCashFlow, recoveredSavingsRate, streakRebuilt,
//   recoveredFromHighEmi, debtReduced10Pct
export function checkNewMilestones(ctx) {
  const currentFY  = getCurrentFY();
  const earnedSet  = new Set(
    (ctx.state.milestones ?? [])
      .filter(m => !MILESTONES_MAP[m.id]?.annual || m.fy === currentFY)
      .map(m => m.id)
  );

  const today   = new Date().toISOString().slice(0, 10);
  const newOnes = [];

  for (const m of MILESTONES) {
    if (earnedSet.has(m.id)) continue;
    if (_evalCheck(m.check, ctx)) {
      newOnes.push({
        id:       m.id,
        earnedAt: today,
        ...(m.annual ? { fy: currentFY } : {}),
      });
    }
  }

  return newOnes;
}

// ── _progressFor (internal) ───────────────────────────────────────────────────
// Returns a 0–1 progress fraction for a milestone check against current context.
// Returns null for checks that don't have a natural progress value.
function _progressFor(m, ctx) {
  const { check } = m;
  switch (check.type) {
    case "threshold":     return Math.min((ctx.netWorth ?? 0)                                    / check.value, 1);
    case "streak":
      if (check.field === "streakDays")        return Math.min((ctx.state.streakDays ?? 0)        / check.value, 1);
      if (check.field === "expenseStreakWeeks") return Math.min((ctx.state.expenseStreakWeeks ?? 0)/ check.value, 1);
      return null;
    case "consecutive":   return Math.min((ctx.state.consecutiveCounts?.[check.field] ?? 0)      / check.value, 1);
    case "habit":         return Math.min((ctx.state.habits?.perfectWeekCount ?? 0)               / check.value, 1);
    case "derived": {
      const parts = check.field.split(".");
      const val   = parts.length === 2 ? (ctx.holdingByCategory?.[parts[1]] ?? 0) : (ctx[check.field] ?? 0);
      if (check.operator === ">=") return Math.min(val / check.value, 1);
      return null;
    }
    case "count": {
      let len = 0;
      if (check.field === "holdings.items") {
        let items = ctx.state.holdings?.items ?? [];
        if (check.category) items = items.filter(i => i.category === check.category);
        len = items.length;
      } else if (check.field === "sipItems") {
        len = (ctx.state.sip ?? []).filter(i => i.mode !== "fd" && i.id !== "__epf_auto__" && i.id !== "__nps_auto__").length;
      } else if (check.field === "goals") {
        len = (ctx.state.goals ?? []).length;
      }
      return check.operator === ">=" ? Math.min(len / check.value, 1) : null;
    }
    default:
      return null;
  }
}

// ── _hintMessage (internal) ───────────────────────────────────────────────────
function _hintMessage(m, ctx) {
  const { check } = m;
  const fmt = n => n >= 10000000 ? `₹${(n/10000000).toFixed(1)}Cr` : n >= 100000 ? `₹${(n/100000).toFixed(0)}L` : `₹${(n/1000).toFixed(0)}K`;
  switch (check.type) {
    case "threshold": {
      const remaining = check.value - (ctx.netWorth ?? 0);
      return `${fmt(remaining)} away from ${m.name}`;
    }
    case "streak":
      if (check.field === "streakDays") return `${check.value - (ctx.state.streakDays ?? 0)} more days for '${m.name}'`;
      return `${check.value - (ctx.state.expenseStreakWeeks ?? 0)} more weeks for '${m.name}'`;
    case "consecutive": {
      const remaining = check.value - (ctx.state.consecutiveCounts?.[check.field] ?? 0);
      return `${remaining} more month${remaining !== 1 ? "s" : ""} for '${m.name}'`;
    }
    case "habit": {
      const remaining = check.value - (ctx.state.habits?.perfectWeekCount ?? 0);
      return `${remaining} more perfect week${remaining !== 1 ? "s" : ""} for '${m.name}'`;
    }
    case "derived": {
      const parts = check.field.split(".");
      const val   = parts.length === 2 ? (ctx.holdingByCategory?.[parts[1]] ?? 0) : (ctx[check.field] ?? 0);
      if (check.operator !== ">=") return null;
      const remaining = check.value - val;
      if (check.field === "diversificationCount") {
        const r = Math.ceil(remaining);
        return r <= 0 ? null : `${r} more asset class${r !== 1 ? "es" : ""} for '${m.name}'`;
      }
      if (check.field === "emergencyMonths") {
        const r = Math.ceil(remaining);
        return r <= 0 ? null : `${r} more month${r !== 1 ? "s" : ""} of cover for '${m.name}'`;
      }
      if (check.field === "totalInstruments") {
        const r = Math.ceil(remaining);
        return r <= 0 ? null : `${r} more instrument${r !== 1 ? "s" : ""} for '${m.name}'`;
      }
      if (check.field === "insuranceCount") {
        const r = Math.ceil(remaining);
        return r <= 0 ? null : `${r} more insurance type${r !== 1 ? "s" : ""} for '${m.name}'`;
      }
      if (check.field === "savingsRate") {
        const r = Math.round((check.value - val) * 100);
        return r <= 0 ? null : `${r}% more savings rate for '${m.name}'`;
      }
      return `${fmt(remaining)} more for '${m.name}'`;
    }
    default:
      return null;
  }
}

// ── getProximityHints ─────────────────────────────────────────────────────────
// Returns at most `maxHints` hints for milestones the user is ≥ 50% toward.
// Each hint: { id, name, iconName, message, progress }
export function getProximityHints(ctx, maxHints = 3) {
  const currentFY = getCurrentFY();
  const earnedSet = new Set(
    (ctx.state.milestones ?? [])
      .filter(m => !MILESTONES_MAP[m.id]?.annual || m.fy === currentFY)
      .map(m => m.id)
  );

  const candidates = [];
  for (const m of MILESTONES) {
    if (earnedSet.has(m.id)) continue;
    if (m.tone === "difficult" || m.hidden) continue;
    const progress = _progressFor(m, ctx);
    if (progress === null || progress < 0.5 || progress >= 1) continue;
    const message = _hintMessage(m, ctx);
    if (!message) continue;
    candidates.push({ id: m.id, name: m.name, iconName: m.iconName, message, progress });
  }

  // Sort by closest to completion first
  candidates.sort((a, b) => b.progress - a.progress);
  return candidates.slice(0, maxHints);
}
