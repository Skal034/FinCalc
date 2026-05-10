// ─────────────────────────────────────────────────────────────────────────────
// PROGRESSION SYSTEM  •  Health Score · XP · Levels · Achievements · Streaks
// Pure utility — no React, no side-effects. All functions are deterministic.
// ─────────────────────────────────────────────────────────────────────────────

// ── XP awards (called at action sites) ───────────────────────────────────────
export const XP = {
  DAILY_CHECKIN:    10,
  ADD_INSTRUMENT:   50,
  LINK_EXPENSE:     25,
  CREATE_GOAL:      75,
  AI_INSIGHTS:      15,
  HEALTH_SCORE_UP: 100,
  ACHIEVEMENT:      null, // per-achievement, see ACHIEVEMENTS[].xp
};

// ── XP deductions (for negative actions) ─────────────────────────────────────
export const XP_REMOVE = {
  REMOVE_INSTRUMENT: 20,  // removing a SIP / SWP / Loan
  REMOVE_GOAL:       30,  // removing a goal
  HEALTH_SCORE_DOWN: 40,  // score drops 5+ pts on new-day check
};

// ── Daily XP caps per action type (anti-abuse) ───────────────────────────────
// Each action type can contribute at most this much XP in a single calendar day.
export const XP_CAPS = {
  ADD_INSTRUMENT:   50,  // once per day
  CREATE_GOAL:      75,  // once per day
  LINK_EXPENSE:     25,  // once per day
  AI_INSIGHTS:      30,  // twice per day (15 × 2)
  DAILY_CHECKIN:    10,
  HEALTH_SCORE_UP: 100,
};

// ── Level thresholds ──────────────────────────────────────────────────────────
export const LEVELS = [
  { name: "Newcomer",              xp: 0       },
  { name: "Budget Tracker",        xp: 100     },
  { name: "Saver",                 xp: 300     },
  { name: "Investor",              xp: 700     },
  { name: "Planner",               xp: 1500    },
  { name: "Wealth Builder",        xp: 3000    },
  { name: "Portfolio Pro",         xp: 5500    },
  { name: "Financial Strategist",  xp: 9000    },
  { name: "Money Master",          xp: 14000   },
  { name: "Financial Expert",      xp: 21000   },
  { name: "Legacy Builder",        xp: 30000   },
  { name: "Wealth Architect",      xp: 42000   },
  { name: "Capital Champion",      xp: 58000   },
  { name: "Elite Investor",        xp: 78000   },
  { name: "Financial Sage",        xp: 100000  },
];

// ── Achievement definitions ───────────────────────────────────────────────────
// iconName = lucide-react component name — rendered by the UI layer. No emojis.
export const ACHIEVEMENTS = [
  // ── Instruments & Portfolio ───────────────────────────────────────────────
  { id: "first_instrument",  name: "First Step",         description: "Add your first investment instrument",                  iconName: "Zap",         xp: 50  },
  { id: "five_instruments",  name: "Portfolio Builder",  description: "Hold 5 or more instruments across SIPs, SWPs, or loans", iconName: "PieChart",    xp: 150 },
  { id: "step_up_sip",       name: "Step-Up Starter",    description: "Enable a step-up on any SIP",                           iconName: "TrendingUp",  xp: 75  },
  { id: "prepayment_made",   name: "Loan Slayer",        description: "Add an extra payment to any loan",                      iconName: "Zap",         xp: 100 },

  // ── Goals ─────────────────────────────────────────────────────────────────
  { id: "goal_setter",       name: "Goal Setter",        description: "Create your first financial goal",                      iconName: "Target",      xp: 75  },
  { id: "triple_goals",      name: "Visionary",          description: "Keep 3 or more active financial goals",                 iconName: "Target",      xp: 100 },
  { id: "goal_funded",       name: "Goal Warrior",       description: "Fund any single goal to 100%",                          iconName: "Trophy",      xp: 200 },
  { id: "all_goals_80",      name: "Mission Ready",      description: "All active goals are at least 80% funded",              iconName: "Star",        xp: 300 },

  // ── Savings & Debt ────────────────────────────────────────────────────────
  { id: "debt_fighter",      name: "Debt Fighter",       description: "Keep your EMI/income ratio below 30%",                  iconName: "ShieldCheck", xp: 100 },
  { id: "smart_saver",       name: "Smart Saver",        description: "Achieve a savings rate above 30%",                      iconName: "TrendingUp",  xp: 100 },
  { id: "debt_free",         name: "Debt Free",          description: "Remove all active loans from your dashboard",           iconName: "ShieldCheck", xp: 250 },

  // ── Net Worth Milestones ──────────────────────────────────────────────────
  { id: "networth_1l",       name: "First Lakh",         description: "Reach a net worth of Rs 1,00,000",                     iconName: "Star",        xp: 150 },
  { id: "networth_10l",      name: "Ten Lakh Club",      description: "Reach a net worth of Rs 10,00,000",                    iconName: "Star",        xp: 200 },
  { id: "networth_50l",      name: "Fifty Lakh Club",    description: "Reach a net worth of Rs 50,00,000",                    iconName: "Award",       xp: 300 },
  { id: "networth_1cr",      name: "Crorepati",          description: "Reach a net worth of Rs 1,00,00,000",                  iconName: "Trophy",      xp: 500 },
  { id: "networth_5cr",      name: "Five Crore Club",    description: "Reach a net worth of Rs 5,00,00,000",                  iconName: "Award",       xp: 1000 },

  // ── Streaks ────────────────────────────────────────────────────────────────
  { id: "streak_7",          name: "Week Warrior",       description: "Check in for 7 days in a row",                         iconName: "Flame",       xp: 50  },
  { id: "streak_30",         name: "Month Tracker",      description: "Check in for 30 days in a row",                        iconName: "Flame",       xp: 150 },
  { id: "streak_90",         name: "Quarter Keeper",     description: "Check in for 90 days in a row",                        iconName: "Flame",       xp: 300 },

  // ── Health Score ───────────────────────────────────────────────────────────
  { id: "score_50",          name: "Healthy",            description: "Achieve a Financial Health Score of 50 or above",      iconName: "Heart",       xp: 100 },
  { id: "score_65",          name: "On Track",           description: "Achieve a Financial Health Score of 65 or above",      iconName: "Heart",       xp: 150 },
  { id: "score_80",          name: "Thriving",           description: "Achieve a Financial Health Score of 80 or above",      iconName: "Heart",       xp: 200 },

  // ── Diversification ────────────────────────────────────────────────────────
  { id: "diversified",       name: "Diversified",        description: "Hold 4 or more distinct asset sub-classes",            iconName: "PieChart",    xp: 100 },

  // ── Insurance ─────────────────────────────────────────────────────────────
  { id: "insured",           name: "Covered",            description: "Tag both health and life insurance expenses",          iconName: "Shield",      xp: 75  },
  { id: "fully_insured",     name: "Fully Protected",    description: "Tag health, life, and vehicle insurance expenses",     iconName: "ShieldCheck", xp: 150 },

  // ── AI & Features ─────────────────────────────────────────────────────────
  { id: "ai_explorer",       name: "AI Explorer",        description: "Generate AI insights 5 times",                        iconName: "Sparkles",    xp: 75  },
  { id: "tax_optimised",     name: "Tax Optimizer",      description: "Run a full tax regime comparison",                    iconName: "Sparkles",    xp: 75  },
  { id: "export_report",     name: "Documented",         description: "Generate a financial report",                         iconName: "FileDown",    xp: 50  },
];

// ── computeLevel ──────────────────────────────────────────────────────────────
export function computeLevel(xp) {
  let level = 0;
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (xp >= LEVELS[i].xp) { level = i; break; }
  }
  const levelName      = LEVELS[level].name;
  const xpForLevel     = LEVELS[level].xp;
  const xpForNext      = level < LEVELS.length - 1 ? LEVELS[level + 1].xp : null;
  const xpIntoLevel    = xp - xpForLevel;
  const xpForNextRange = xpForNext != null ? xpForNext - xpForLevel : 1;
  const pct            = xpForNext != null ? Math.min(xpIntoLevel / xpForNextRange, 1) : 1;
  return { level, levelName, xpIntoLevel, xpForNext, xpForLevel, pct };
}

// ── updateStreak ──────────────────────────────────────────────────────────────
// Returns { streakDays, isNewDay, today } — caller awards check-in XP on isNewDay
export function updateStreak(lastCheckIn, streakDays) {
  const today     = new Date().toISOString().slice(0, 10);
  if (!lastCheckIn) return { streakDays: 1, isNewDay: true, today };
  if (lastCheckIn === today) return { streakDays: streakDays ?? 1, isNewDay: false, today };
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (lastCheckIn === yesterday) return { streakDays: (streakDays ?? 0) + 1, isNewDay: true, today };
  return { streakDays: 1, isNewDay: true, today };
}

// ── getNetworthPercentile ─────────────────────────────────────────────────────
// Returns { label, msg } for display below the net worth figure.
// Percentile brackets are approximate, based on Credit Suisse Global Wealth
// Report 2023 (India appendix), SEBI HFC Report 2017, and NCAER data.
export function getNetworthPercentile(nw) {
  if (nw < 0)         return { label: null,      msg: "Net liabilities can feel heavy — managing them actively is the first move." };
  if (nw < 50000)     return { label: "Top 90%", msg: "Building your first financial cushion is the hardest part — you are already doing it." };
  if (nw < 200000)    return { label: "Top 75%", msg: "You have built a foundation. Compounding starts here." };
  if (nw < 500000)    return { label: "Top 60%", msg: "Approaching the median Indian household wealth — and still building." };
  if (nw < 1000000)   return { label: "Top 45%", msg: "Around the median. Your next doubling is closer than your first." };
  if (nw < 2500000)   return { label: "Top 30%", msg: "Top third of India's wealth distribution. Each rupee invested now compounds harder." };
  if (nw < 5000000)   return { label: "Top 18%", msg: "Top fifth. At this stage, protecting wealth matters as much as growing it." };
  if (nw < 10000000)  return { label: "Top 10%", msg: "You have crossed a threshold most people only read about." };
  if (nw < 50000000)  return { label: "Top 4%",  msg: "Your foundation is solid — goals shift from accumulation toward legacy." };
  if (nw < 250000000) return { label: "Top 1%",  msg: "Fewer than 1 in 100 households reach here." };
  return                     { label: "Top 0.5%", msg: "The question shifts from accumulation to stewardship." };
}

// ── computeHealthScore ────────────────────────────────────────────────────────
// All inputs should be monthly amounts in INR unless noted.
// Returns { total (0-100), dimensions: { savings, debt, emergency, goals, diversification, insurance } }
export function computeHealthScore({
  income,           // monthly take-home + other incomes
  monthlyExpenses,  // sum of monthly expense template items
  monthlyEMI,       // sum of all active loan EMIs
  bankBalance,      // raw bankBalance from dashboardState
  goals,            // goals array
  goalFundingPcts,  // parallel array of [0-1] funding fractions per goal
  sipItems,         // sip[] from dashboardState
  holdings,         // { items, stocks }
  expenseItems,     // monthly expense template
  yearlyExpenses,   // one-time yearly expenses
}) {
  // ── 1. Savings Rate (0–20) ─────────────────────────────────────────────────
  const savings    = income > 0 ? Math.max(0, income - monthlyExpenses - monthlyEMI) / income : null;
  const savingsPts = income > 0 ? Math.round(20 * Math.min(savings / 0.30, 1)) : 10;

  // ── 2. Debt Load (0–20) ───────────────────────────────────────────────────
  const debtRatio = income > 0 ? monthlyEMI / income : null;
  const debtPts   = income > 0 ? Math.round(20 * Math.max(0, 1 - debtRatio / 0.50)) : 10;

  // ── 3. Emergency Fund (0–15) ───────────────────────────────────────────────
  const EMRG_RE = /emergency/i;
  const holdingsEmergency = (holdings?.items || []).reduce((sum, h) =>
    (h.category === "emergency" || EMRG_RE.test(h.label || "")) ? sum + (h.amount || 0) : sum, 0);
  const effectiveLiquid = (bankBalance || 0) + holdingsEmergency;
  const monthsCovered   = monthlyExpenses > 0 ? effectiveLiquid / monthlyExpenses : 0;
  const emergencyPts    = Math.round(15 * Math.min(monthsCovered / 6, 1));

  // ── 4. Goal Coverage (0–15) ────────────────────────────────────────────────
  let goalPts = 7; // neutral when no goals
  if (goals.length > 0 && goalFundingPcts.length > 0) {
    const avg = goalFundingPcts.reduce((s, f) => s + Math.min(f, 1), 0) / goalFundingPcts.length;
    goalPts = Math.round(15 * avg);
  }

  // ── 5. Diversification (0–15) ─────────────────────────────────────────────
  const GOLD_RE = /\b(gold|silver|sgb|sovereign.gold)\b/i;
  const classes  = new Set();

  (sipItems || []).forEach(item => {
    const m   = item.mode ?? "sip";
    const it  = item.instrumentType;
    const cat = item.category;
    if (it === "epf" || it === "nps") {
      classes.add("retirement");
    } else if (m === "fd" || m === "rd") {
      classes.add("debt");
    } else {
      switch (cat) {
        case "debt":          classes.add("debt");          break;
        case "gold":          classes.add("gold");          break;
        case "international": classes.add("equity_intl");   break;
        case "hybrid":        classes.add("equity_hybrid"); break;
        case "multi_cap":     classes.add("equity_multi");  break;
        case "small_cap":     classes.add("equity_small");  break;
        case "mid_cap":       classes.add("equity_mid");    break;
        case "index":         classes.add("equity_index");  break;
        default:              classes.add("equity_large");  break;
      }
    }
  });

  (holdings?.items || []).forEach(h => {
    if      (h.category === "property")                           classes.add("realestate");
    else if (h.category === "fd" || h.category === "savings"
          || h.category === "emergency")                          classes.add("debt");
    else if (h.category === "stocks")                             classes.add("equity_direct");
    else if (h.category === "crypto")                             classes.add("crypto");
    if (GOLD_RE.test(h.label || ""))                              classes.add("gold");
  });

  if ((holdings?.stocks || []).length > 0) classes.add("equity_direct");

  const diversifyPts = Math.round(15 * Math.min(classes.size / 5, 1));

  // ── 6. Insurance Coverage (0–15) ──────────────────────────────────────────
  const allExp     = [...(expenseItems || []), ...(yearlyExpenses || [])];
  const insSet     = new Set(allExp.filter(e => e.insuranceType).map(e => e.insuranceType));
  const hasHealth  = insSet.has("health");
  const hasLife    = insSet.has("life");
  const hasVehicle = insSet.has("vehicle");
  const insurancePts = (hasHealth ? 5 : 0) + (hasLife ? 5 : 0) + (hasVehicle ? 5 : 0);

  const total = Math.min(100, savingsPts + debtPts + emergencyPts + goalPts + diversifyPts + insurancePts);

  return {
    total,
    dimensions: {
      savings:         { pts: savingsPts,    max: 20, valuePct: savings != null ? Math.round(savings * 100) : null },
      debt:            { pts: debtPts,       max: 20, valuePct: debtRatio != null ? Math.round(debtRatio * 100) : null },
      emergency:       { pts: emergencyPts,  max: 15, months: Math.round(monthsCovered * 10) / 10 },
      goals:           { pts: goalPts,       max: 15, count: goals.length },
      diversification: { pts: diversifyPts,  max: 15, classes: classes.size },
      insurance:       { pts: insurancePts,  max: 15, hasHealth, hasLife, hasVehicle },
    },
  };
}

// ── checkNewAchievements ──────────────────────────────────────────────────────
// Returns array of newly unlocked achievement IDs (not yet in prevAchievements)
// Extra flags: taxOptimised (bool), hasGeneratedReport (bool)
export function checkNewAchievements({ state, scoreData, netWorth, goalFundingPcts, taxOptimised, hasGeneratedReport }) {
  const already = new Set(state.achievements ?? []);
  const unlock  = [];
  const check   = (id, cond) => { if (!already.has(id) && cond) unlock.push(id); };

  const { sip: sipItems = [], loan: loanItems = [], swp: swpItems = [], goals = [], aiInsightCount = 0, streakDays = 0 } = state;
  const nonAutoSips = sipItems.filter(i => i.id !== "__epf_auto__" && i.id !== "__nps_auto__");
  const totalInstruments = nonAutoSips.length + loanItems.length + swpItems.length;

  // Instruments & portfolio
  check("first_instrument", nonAutoSips.length >= 1);
  check("five_instruments", totalInstruments >= 5);
  check("step_up_sip",      nonAutoSips.some(s => (s.stepUp ?? 0) > 0));
  check("prepayment_made",  loanItems.some(l => (l.extraPayments ?? []).length > 0));

  // Goals
  check("goal_setter",   goals.length >= 1);
  check("triple_goals",  goals.length >= 3);
  check("goal_funded",   (goalFundingPcts ?? []).some(f => f >= 1.0));
  check("all_goals_80",  goals.length > 0 && (goalFundingPcts ?? []).length > 0 && (goalFundingPcts ?? []).every(f => f >= 0.8));

  // Savings & debt
  check("debt_free", loanItems.length === 0 && goals.length > 0); // only meaningful if user has used the app

  // Streaks
  check("streak_7",  streakDays >= 7);
  check("streak_30", streakDays >= 30);
  check("streak_90", streakDays >= 90);

  // Net worth milestones
  if (netWorth != null) {
    check("networth_1l",  netWorth >= 100000);
    check("networth_10l", netWorth >= 1000000);
    check("networth_50l", netWorth >= 5000000);
    check("networth_1cr", netWorth >= 10000000);
    check("networth_5cr", netWorth >= 50000000);
  }

  // Health score
  if (scoreData) {
    const { total, dimensions } = scoreData;
    check("score_50",      total >= 50);
    check("score_65",      total >= 65);
    check("score_80",      total >= 80);
    check("debt_fighter",  dimensions.debt.valuePct != null && dimensions.debt.valuePct < 30);
    check("smart_saver",   dimensions.savings.valuePct != null && dimensions.savings.valuePct > 30);
    check("diversified",   dimensions.diversification.classes >= 4);
    check("insured",       dimensions.insurance.hasHealth && dimensions.insurance.hasLife);
    check("fully_insured", dimensions.insurance.hasHealth && dimensions.insurance.hasLife && dimensions.insurance.hasVehicle);
  }

  // AI & features
  check("ai_explorer",   aiInsightCount >= 5);
  check("tax_optimised", !!taxOptimised);
  check("export_report", !!hasGeneratedReport);

  return unlock;
}
