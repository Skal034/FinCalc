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

// ── Level thresholds ──────────────────────────────────────────────────────────
export const LEVELS = [
  { name: "Newcomer",             xp: 0     },
  { name: "Budget Tracker",       xp: 100   },
  { name: "Saver",                xp: 300   },
  { name: "Investor",             xp: 700   },
  { name: "Planner",              xp: 1500  },
  { name: "Wealth Builder",       xp: 3000  },
  { name: "Portfolio Pro",        xp: 5500  },
  { name: "Financial Strategist", xp: 9000  },
  { name: "Money Master",         xp: 14000 },
  { name: "Financial Expert",     xp: 21000 },
];

// ── Achievement definitions ───────────────────────────────────────────────────
// iconName = lucide-react component name — rendered by the UI layer
export const ACHIEVEMENTS = [
  { id: "first_instrument", name: "First Step",       description: "Add your first investment instrument",          iconName: "Zap",         xp: 50  },
  { id: "goal_setter",      name: "Goal Setter",       description: "Create your first financial goal",              iconName: "Target",      xp: 75  },
  { id: "goal_funded",      name: "Goal Warrior",      description: "Fund any goal to 100%",                         iconName: "Trophy",      xp: 200 },
  { id: "debt_fighter",     name: "Debt Fighter",      description: "Keep your EMI/income ratio below 30%",          iconName: "ShieldCheck", xp: 100 },
  { id: "smart_saver",      name: "Smart Saver",       description: "Achieve a savings rate above 30%",              iconName: "TrendingUp",  xp: 100 },
  { id: "diversified",      name: "Diversified",       description: "Hold 4+ different asset classes",               iconName: "PieChart",    xp: 100 },
  { id: "networth_1l",      name: "₹1L Club",          description: "Reach a net worth of ₹1,00,000",               iconName: "Star",        xp: 150 },
  { id: "networth_10l",     name: "₹10L Club",         description: "Reach a net worth of ₹10,00,000",              iconName: "Star",        xp: 200 },
  { id: "networth_50l",     name: "₹50L Club",         description: "Reach a net worth of ₹50,00,000",              iconName: "Award",       xp: 300 },
  { id: "streak_7",         name: "Week Warrior",      description: "Check in for 7 days in a row",                  iconName: "Flame",       xp: 50  },
  { id: "streak_30",        name: "Month Tracker",     description: "Check in for 30 days in a row",                 iconName: "Flame",       xp: 150 },
  { id: "ai_explorer",      name: "AI Explorer",       description: "Generate AI insights 5 times",                  iconName: "Sparkles",    xp: 75  },
  { id: "score_50",         name: "Healthy",           description: "Achieve a Financial Health Score of 50+",       iconName: "Heart",       xp: 100 },
  { id: "score_80",         name: "Thriving",          description: "Achieve a Financial Health Score of 80+",       iconName: "Heart",       xp: 200 },
  { id: "insured",          name: "Covered",           description: "Tag both health and life insurance expenses",   iconName: "Shield",      xp: 75  },
  { id: "fully_insured",    name: "Fully Protected",   description: "Tag health, life, and vehicle insurance",       iconName: "ShieldCheck", xp: 150 },
];

// ── computeLevel ──────────────────────────────────────────────────────────────
export function computeLevel(xp) {
  let level = 0;
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (xp >= LEVELS[i].xp) { level = i; break; }
  }
  const levelName     = LEVELS[level].name;
  const xpForLevel    = LEVELS[level].xp;
  const xpForNext     = level < LEVELS.length - 1 ? LEVELS[level + 1].xp : null;
  const xpIntoLevel   = xp - xpForLevel;
  const xpForNextRange = xpForNext != null ? xpForNext - xpForLevel : 1;
  const pct           = xpForNext != null ? Math.min(xpIntoLevel / xpForNextRange, 1) : 1;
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
  const savings   = income > 0 ? Math.max(0, income - monthlyExpenses - monthlyEMI) / income : null;
  const savingsPts = income > 0 ? Math.round(20 * Math.min(savings / 0.30, 1)) : 10;

  // ── 2. Debt Load (0–20) ───────────────────────────────────────────────────
  const debtRatio = income > 0 ? monthlyEMI / income : null;
  const debtPts   = income > 0 ? Math.round(20 * Math.max(0, 1 - debtRatio / 0.50)) : 10;

  // ── 3. Emergency Fund (0–15) ───────────────────────────────────────────────
  // Include holdings categorised as "emergency" or whose label contains "emergency"
  const EMRG_RE = /emergency/i;
  const holdingsEmergency = (holdings?.items || []).reduce((sum, h) =>
    (h.category === "emergency" || EMRG_RE.test(h.label || "")) ? sum + (h.amount || 0) : sum, 0);
  const effectiveLiquid = (bankBalance || 0) + holdingsEmergency;
  const monthsCovered = monthlyExpenses > 0 ? effectiveLiquid / monthlyExpenses : 0;
  const emergencyPts  = Math.round(15 * Math.min(monthsCovered / 6, 1));

  // ── 4. Goal Coverage (0–15) ────────────────────────────────────────────────
  let goalPts = 7; // neutral when no goals
  if (goals.length > 0 && goalFundingPcts.length > 0) {
    const avg = goalFundingPcts.reduce((s, f) => s + Math.min(f, 1), 0) / goalFundingPcts.length;
    goalPts = Math.round(15 * avg);
  }

  // ── 5. Diversification (0–15) ─────────────────────────────────────────────
  // Equity MF sub-categories are counted individually so that concentrating
  // all SIPs in one segment (e.g. all small-cap) doesn't look like diversification.
  // Target: 5 distinct asset sub-classes = full 15 pts.
  const GOLD_RE = /\b(gold|silver|sgb|sovereign.gold)\b/i;
  const classes = new Set();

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
        default:              classes.add("equity_large");  break; // large_cap, elss, general, unknown
      }
    }
  });

  (holdings?.items || []).forEach(h => {
    if      (h.category === "property")                          classes.add("realestate");
    else if (h.category === "fd" || h.category === "savings"
          || h.category === "emergency")                         classes.add("debt");
    else if (h.category === "stocks")                            classes.add("equity_direct");
    else if (h.category === "crypto")                            classes.add("crypto");
    if (GOLD_RE.test(h.label || ""))                             classes.add("gold");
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
export function checkNewAchievements({ state, scoreData, netWorth, goalFundingPcts }) {
  const already = new Set(state.achievements ?? []);
  const unlock  = [];
  const check   = (id, cond) => { if (!already.has(id) && cond) unlock.push(id); };

  const { sip: sipItems = [], goals = [], aiInsightCount = 0, streakDays = 0 } = state;
  const nonAutoSips = sipItems.filter(i => i.id !== "__epf_auto__" && i.id !== "__nps_auto__");

  check("first_instrument", nonAutoSips.length >= 1);
  check("goal_setter",      goals.length >= 1);
  check("goal_funded",      (goalFundingPcts ?? []).some(f => f >= 1.0));
  check("streak_7",         streakDays >= 7);
  check("streak_30",        streakDays >= 30);
  check("ai_explorer",      aiInsightCount >= 5);

  if (netWorth != null) {
    check("networth_1l",  netWorth >= 100000);
    check("networth_10l", netWorth >= 1000000);
    check("networth_50l", netWorth >= 5000000);
  }

  if (scoreData) {
    const { total, dimensions } = scoreData;
    check("score_50",     total >= 50);
    check("score_80",     total >= 80);
    check("debt_fighter", dimensions.debt.valuePct != null && dimensions.debt.valuePct < 30);
    check("smart_saver",  dimensions.savings.valuePct != null && dimensions.savings.valuePct > 30);
    check("diversified",  dimensions.diversification.classes >= 4);
    check("insured",      dimensions.insurance.hasHealth && dimensions.insurance.hasLife);
    check("fully_insured",dimensions.insurance.hasHealth && dimensions.insurance.hasLife && dimensions.insurance.hasVehicle);
  }

  return unlock;
}
