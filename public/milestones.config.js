// ─────────────────────────────────────────────────────────────────────────────
// MILESTONE CONFIGURATION
//
// Add new milestones here — no other file needs to change.
//
// SCHEMA (every milestone):
//   id:        unique snake_case string
//   name:      short display name (≤4 words)
//   narrative: 1–2 sentences for the timeline card; supports {month} {amount} tokens
//   iconName:  lucide-react icon name (string, resolved at render time)
//   category:  "journey" | "financial" | "portfolio" | "streak" | "insurance"
//              | "diversification" | "habit" | "retirement" | "difficult" | "resilience"
//   tone:      "positive" | "difficult" | "neutral" | "resilience"
//   hidden:    true for resilience milestones (card sealed until earned)
//   annual:    true → re-earnable each Indian FY (Apr 1 – Mar 31); false → earned once forever
//   check:     CheckSpec — data-driven condition the engine evaluates
//
// CHECK TYPES:
//   { type: "threshold",  field: "netWorth",               value: 100000 }
//   { type: "count",      field: "sipItems",               operator: ">=", value: 1 }
//   { type: "count",      field: "holdings.items",         category: "crypto", operator: ">=", value: 1 }
//   { type: "boolean",    field: "taxOptimised" }
//   { type: "set_has",    field: "insuranceTypes",         value: "health" }
//   { type: "all_above",  field: "goalFundingPcts",        value: 0.8 }
//   { type: "any_above",  field: "goalFundingPcts",        value: 1.0 }
//   { type: "streak",     field: "streakDays",             value: 7 }
//   { type: "streak",     field: "expenseStreakWeeks",     value: 4 }
//   { type: "consecutive",field: "negativeCashFlow",       value: 1 }
//   { type: "derived",    field: "totalSipMonthly",        operator: ">=", value: 5000 }
//   { type: "derived",    field: "savingsRate",            operator: ">=", value: 0.1 }
//   { type: "derived",    field: "emiToIncomeRatio",       operator: "<",  value: 0.3 }
//   { type: "derived",    field: "diversificationCount",  operator: ">=", value: 2 }
//   { type: "derived",    field: "holdingByCategory.stocks", operator: ">=", value: 100000 }
//   { type: "derived",    field: "emergencyMonths",        operator: ">=", value: 3 }
//   { type: "has_item",   field: "sipItems",               where: "stepUp > 0" }
//   { type: "has_item",   field: "loanItems",              where: "extraPayments.length > 0" }
//   { type: "habit",      field: "perfectWeekCount",       value: 1 }
//   { type: "state_flag", field: "aiInsightCount",         operator: ">=", value: 1 }
//   { type: "state_flag", field: "hasGeneratedReport" }
//   { type: "state_flag", field: "hasSalary" }
//   { type: "state_flag", field: "hasBonus" }
//   { type: "state_flag", field: "hasOtherIncome" }
//   { type: "state_flag", field: "hasYearlyExpense" }
//   { type: "state_flag", field: "hasEpf" }
//   { type: "state_flag", field: "hasNps" }
//   { type: "state_flag", field: "hasBothRetirals" }
//   { type: "state_flag", field: "loansEverExisted" }    // true once any loan was added
//
// ─────────────────────────────────────────────────────────────────────────────

export const MILESTONES = [

  // ─── NET WORTH SERIES (12 levels, permanent) ────────────────────────────────
  {
    id: "networth_1l", name: "First Lakh", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Star",
    narrative: "₹1 lakh. The first real number in your financial story.",
    check: { type: "threshold", field: "netWorth", value: 100000 },
  },
  {
    id: "networth_5l", name: "Five Lakh", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Star",
    narrative: "₹5 lakh. A foundation most people take years to build.",
    check: { type: "threshold", field: "netWorth", value: 500000 },
  },
  {
    id: "networth_10l", name: "Ten Lakh Club", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "TrendingUp",
    narrative: "₹10 lakh — a threshold that reshapes how you plan.",
    check: { type: "threshold", field: "netWorth", value: 1000000 },
  },
  {
    id: "networth_20l", name: "Twenty Lakh", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "TrendingUp",
    narrative: "₹20 lakh. You have doubled the hard one.",
    check: { type: "threshold", field: "netWorth", value: 2000000 },
  },
  {
    id: "networth_30l", name: "Thirty Lakh", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "TrendingUp",
    narrative: "₹30 lakh. Momentum is real now.",
    check: { type: "threshold", field: "netWorth", value: 3000000 },
  },
  {
    id: "networth_40l", name: "Forty Lakh", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Award",
    narrative: "₹40 lakh. One step from the half-crore mark.",
    check: { type: "threshold", field: "netWorth", value: 4000000 },
  },
  {
    id: "networth_50l", name: "Half Crore", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Award",
    narrative: "₹50 lakh. You have entered a different league.",
    check: { type: "threshold", field: "netWorth", value: 5000000 },
  },
  {
    id: "networth_75l", name: "Seventy-Five Lakh", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Award",
    narrative: "₹75 lakh. Compounding is doing heavy lifting now.",
    check: { type: "threshold", field: "netWorth", value: 7500000 },
  },
  {
    id: "networth_1cr", name: "Crorepati", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Trophy",
    narrative: "₹1 crore. A number that once felt abstract is now yours.",
    check: { type: "threshold", field: "netWorth", value: 10000000 },
  },
  {
    id: "networth_2cr", name: "Two Crore Club", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Trophy",
    narrative: "₹2 crore. You are building generational wealth.",
    check: { type: "threshold", field: "netWorth", value: 20000000 },
  },
  {
    id: "networth_5cr", name: "Five Crore Club", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Award",
    narrative: "₹5 crore. Top 1% of Indian households.",
    check: { type: "threshold", field: "netWorth", value: 50000000 },
  },
  {
    id: "networth_10cr", name: "Ten Crore Milestone", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Trophy",
    narrative: "₹10 crore. The work over decades shows.",
    check: { type: "threshold", field: "netWorth", value: 100000000 },
  },

  // ─── JOURNEY — FIRST-TIME ACTIONS (20 milestones, permanent) ──────────────
  {
    id: "first_sip", name: "SIP Started", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "RefreshCw",
    narrative: "Your first SIP — the power of regular investing begins.",
    check: { type: "count", field: "sipItems", operator: ">=", value: 1 },
  },
  {
    id: "first_swp", name: "Income Created", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "ArrowDownCircle",
    narrative: "Your first SWP — turning your corpus into monthly income.",
    check: { type: "count", field: "swpItems", operator: ">=", value: 1 },
  },
  {
    id: "first_fd", name: "Fixed Deposit", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "Lock",
    narrative: "Your first fixed deposit — stable returns alongside growth.",
    check: { type: "count", field: "fdItems", operator: ">=", value: 1 },
  },
  {
    id: "first_loan_tracked", name: "Debt Tracked", annual: false, hidden: false,
    category: "journey", tone: "neutral", iconName: "FileText",
    narrative: "Your first loan on record. Awareness is the first step to freedom.",
    check: { type: "state_flag", field: "loansEverExisted" },
  },
  {
    id: "first_policy", name: "Policy Tracked", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "ShieldCheck",
    narrative: "Your first insurance policy tracked — protection accounted for.",
    check: { type: "count", field: "policyItems", operator: ">=", value: 1 },
  },
  {
    id: "first_stock", name: "Direct Equity", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "BarChart2",
    narrative: "Your first individual stock holding.",
    check: { type: "count", field: "holdings.stocks", operator: ">=", value: 1 },
  },
  {
    id: "first_property", name: "Property on Books", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "Home",
    narrative: "Your first real estate asset tracked.",
    check: { type: "count", field: "holdings.items", category: "property", operator: ">=", value: 1 },
  },
  {
    id: "first_crypto", name: "Digital Asset", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "Cpu",
    narrative: "Your first crypto holding — the alternative begins.",
    check: { type: "count", field: "holdings.cryptos", operator: ">=", value: 1 },
  },
  {
    id: "first_gold", name: "Gold Tracked", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "Gem",
    narrative: "Your first gold holding on record — a timeless store of value.",
    check: { type: "count", field: "holdings.golds", operator: ">=", value: 1 },
  },
  {
    id: "first_emergency_fund", name: "Safety Net Started", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "Umbrella",
    narrative: "Your first emergency fund entry — financial safety begins here.",
    check: { type: "count", field: "holdings.items", category: "emergency", operator: ">=", value: 1 },
  },
  {
    id: "first_goal", name: "A Goal Takes Shape", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "Target",
    narrative: "You wrote down what you are working toward.",
    check: { type: "count", field: "goals", operator: ">=", value: 1 },
  },
  {
    id: "first_link", name: "Money with Purpose", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "ArrowRight",
    narrative: "For the first time, an expense became an investment.",
    check: { type: "state_flag", field: "hasLinkedExpense" },
  },
  {
    id: "first_prepayment", name: "Fighting the Debt", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "ShieldCheck",
    narrative: "You made an extra move against your loan.",
    check: { type: "has_item", field: "loanItems", where: "extraPayments.length > 0" },
  },
  {
    id: "first_report", name: "The Full Picture", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "FileDown",
    narrative: "You documented your entire financial life.",
    check: { type: "state_flag", field: "hasGeneratedReport" },
  },
  {
    id: "first_ai", name: "AI Explorer", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "Sparkles",
    narrative: "You asked an AI to look at your finances. Data-driven thinking starts here.",
    check: { type: "state_flag", field: "aiInsightCount", operator: ">=", value: 1 },
  },
  {
    id: "first_salary", name: "Income Recorded", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "DollarSign",
    narrative: "Your monthly income — the foundation of the budget.",
    check: { type: "state_flag", field: "hasSalary" },
  },
  {
    id: "first_other_income", name: "Multiple Streams", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "Plus",
    narrative: "A second source of income on the books.",
    check: { type: "state_flag", field: "hasOtherIncome" },
  },
  {
    id: "first_yearly_expense", name: "Annual Planning", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "Calendar",
    narrative: "Your first yearly expense — planning ahead of time.",
    check: { type: "state_flag", field: "hasYearlyExpense" },
  },
  {
    id: "first_epf", name: "EPF Tracked", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "Briefcase",
    narrative: "Your EPF contribution tracked. Retirement building starts.",
    check: { type: "state_flag", field: "hasEpf" },
  },
  {
    id: "first_nps", name: "NPS Enrolled", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "Shield",
    narrative: "Your NPS contribution is on record. The long game begins.",
    check: { type: "state_flag", field: "hasNps" },
  },
  {
    id: "first_bonus", name: "Bonus Captured", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "Gift",
    narrative: "A bonus recorded. One-time income in the plan.",
    check: { type: "state_flag", field: "hasBonus" },
  },

  // ─── PORTFOLIO (5 milestones, permanent) ───────────────────────────────────
  {
    id: "five_instruments", name: "Portfolio Emerges", annual: false, hidden: false,
    category: "portfolio", tone: "positive", iconName: "PieChart",
    narrative: "Five instruments. A real financial structure.",
    check: { type: "derived", field: "totalInstruments", operator: ">=", value: 5 },
  },
  {
    id: "ten_instruments", name: "Full Portfolio", annual: false, hidden: false,
    category: "portfolio", tone: "positive", iconName: "BarChart2",
    narrative: "Ten instruments. A diversified, active financial life.",
    check: { type: "derived", field: "totalInstruments", operator: ">=", value: 10 },
  },
  {
    id: "step_up_sip", name: "Step-Up Starter", annual: false, hidden: false,
    category: "portfolio", tone: "positive", iconName: "TrendingUp",
    narrative: "You added a step-up to a SIP — your contributions grow as your income does.",
    check: { type: "has_item", field: "sipItems", where: "stepUp > 0" },
  },
  {
    id: "five_goals", name: "Ambitious Planner", annual: false, hidden: false,
    category: "portfolio", tone: "positive", iconName: "Target",
    narrative: "Five goals active. You know exactly what you are building toward.",
    check: { type: "count", field: "goals", operator: ">=", value: 5 },
  },
  {
    id: "both_retirals", name: "Retirement Minded", annual: false, hidden: false,
    category: "retirement", tone: "positive", iconName: "Briefcase",
    narrative: "Both EPF and NPS tracked. Two pillars of retirement.",
    check: { type: "state_flag", field: "hasBothRetirals" },
  },

  // ─── SIP MONTHLY INVESTMENT SERIES (5 levels, permanent) ──────────────────
  {
    id: "sip_5k", name: "Regular Investor", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "RefreshCw",
    narrative: "₹5,000 a month in SIPs, compounding every day.",
    check: { type: "derived", field: "totalSipMonthly", operator: ">=", value: 5000 },
  },
  {
    id: "sip_10k", name: "Growing SIP", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "RefreshCw",
    narrative: "₹10,000 a month invested. The trajectory is clear.",
    check: { type: "derived", field: "totalSipMonthly", operator: ">=", value: 10000 },
  },
  {
    id: "sip_25k", name: "Serious Investor", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "TrendingUp",
    narrative: "₹25,000 a month — discipline at scale.",
    check: { type: "derived", field: "totalSipMonthly", operator: ">=", value: 25000 },
  },
  {
    id: "sip_50k", name: "Heavy Hitter", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "TrendingUp",
    narrative: "₹50,000 a month in SIPs. Your future self is grateful.",
    check: { type: "derived", field: "totalSipMonthly", operator: ">=", value: 50000 },
  },
  {
    id: "sip_1l", name: "Lakh-a-Month SIP", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Award",
    narrative: "₹1 lakh a month in SIPs. The corpus will follow.",
    check: { type: "derived", field: "totalSipMonthly", operator: ">=", value: 100000 },
  },

  // ─── SAVINGS RATE SERIES (3 levels, annual) ───────────────────────────────
  // Requires 2 consecutive months at the threshold — prevents firing when the
  // dashboard is first set up with salary but not all expenses tracked yet.
  {
    id: "save_10", name: "First Savings", annual: true, hidden: false,
    category: "financial", tone: "positive", iconName: "PiggyBank",
    narrative: "Saving 10% of income — the baseline of financial health.",
    check: { type: "consecutive", field: "savingsAbove10", value: 2 },
  },
  {
    id: "save_20", name: "Diligent Saver", annual: true, hidden: false,
    category: "financial", tone: "positive", iconName: "TrendingUp",
    narrative: "20% savings rate — above the average Indian household.",
    check: { type: "consecutive", field: "savingsAbove20", value: 2 },
  },
  {
    id: "save_30", name: "The 30% Club", annual: true, hidden: false,
    category: "financial", tone: "positive", iconName: "Award",
    narrative: "Saving 30% of income is exceptional discipline.",
    check: { type: "consecutive", field: "savingsAbove30", value: 2 },
  },

  // ─── HOLDINGS — STOCKS / DIRECT EQUITY (3 levels, permanent) ─────────────
  {
    id: "stocks_1l", name: "Equity Milestone", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "BarChart2",
    narrative: "₹1 lakh in direct equity.",
    check: { type: "derived", field: "holdingByCategory.stocks", operator: ">=", value: 100000 },
  },
  {
    id: "stocks_5l", name: "Stock Market Participant", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "BarChart2",
    narrative: "₹5 lakh in stocks — you are tracking the market now.",
    check: { type: "derived", field: "holdingByCategory.stocks", operator: ">=", value: 500000 },
  },
  {
    id: "stocks_10l", name: "Equity Portfolio", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "TrendingUp",
    narrative: "₹10 lakh in direct equity. A real portfolio.",
    check: { type: "derived", field: "holdingByCategory.stocks", operator: ">=", value: 1000000 },
  },

  // ─── HOLDINGS — REAL ESTATE / PROPERTY (3 levels, permanent) ─────────────
  {
    id: "property_5l", name: "Real Estate Entry", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Home",
    narrative: "Your first real estate asset on the books.",
    check: { type: "derived", field: "holdingByCategory.property", operator: ">=", value: 500000 },
  },
  {
    id: "property_50l", name: "Property Milestone", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Home",
    narrative: "₹50 lakh in real estate — significant capital deployed.",
    check: { type: "derived", field: "holdingByCategory.property", operator: ">=", value: 5000000 },
  },
  {
    id: "property_1cr", name: "Property Investor", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Building2",
    narrative: "₹1 crore in real estate holdings.",
    check: { type: "derived", field: "holdingByCategory.property", operator: ">=", value: 10000000 },
  },

  // ─── HOLDINGS — FIXED DEPOSIT / BONDS (3 levels, permanent) ──────────────
  {
    id: "fd_1l", name: "Fixed Income Start", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Lock",
    narrative: "₹1 lakh in fixed deposits — capital preservation begins.",
    check: { type: "derived", field: "holdingByCategory.fd", operator: ">=", value: 100000 },
  },
  {
    id: "fd_5l", name: "Fixed Income Builder", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Lock",
    narrative: "₹5 lakh in FDs. Stability alongside growth.",
    check: { type: "derived", field: "holdingByCategory.fd", operator: ">=", value: 500000 },
  },
  {
    id: "fd_10l", name: "Fixed Income Portfolio", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Lock",
    narrative: "₹10 lakh in fixed deposits.",
    check: { type: "derived", field: "holdingByCategory.fd", operator: ">=", value: 1000000 },
  },

  // ─── HOLDINGS — CRYPTO / ALTERNATIVE (2 levels, permanent) ───────────────
  {
    id: "crypto_50k", name: "Crypto Exposure", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Cpu",
    narrative: "₹50,000 in crypto — your first exposure to the alternative.",
    check: { type: "derived", field: "holdingByCategory.crypto", operator: ">=", value: 50000 },
  },
  {
    id: "crypto_5l", name: "Crypto Portfolio", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Cpu",
    narrative: "₹5 lakh in crypto holdings.",
    check: { type: "derived", field: "holdingByCategory.crypto", operator: ">=", value: 500000 },
  },

  // ─── HOLDINGS — GOLD (3 levels, permanent) ────────────────────────────────
  {
    id: "gold_50k", name: "Gold Stacked", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Gem",
    narrative: "₹50,000 in physical gold — a time-tested hedge begins.",
    check: { type: "derived", field: "holdingByCategory.gold", operator: ">=", value: 50000 },
  },
  {
    id: "gold_5l", name: "Gold Hoard", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Gem",
    narrative: "₹5 lakh in gold — a meaningful store of value.",
    check: { type: "derived", field: "holdingByCategory.gold", operator: ">=", value: 500000 },
  },
  {
    id: "gold_10l", name: "Gold Reserve", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Gem",
    narrative: "₹10 lakh in gold. A rare level of physical asset commitment.",
    check: { type: "derived", field: "holdingByCategory.gold", operator: ">=", value: 1000000 },
  },

  // ─── HOLDINGS — EMERGENCY FUND (3 levels, permanent) ─────────────────────
  // emergencyMonths = emergency holding value ÷ monthly living expenses
  // Requires 2 consecutive months at threshold — partial expense tracking can
  // inflate emergencyMonths on first setup (few expenses ÷ large emergency fund).
  {
    id: "emergency_3m", name: "Emergency Ready", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Umbrella",
    narrative: "Three months of expenses set aside. The foundation of financial safety.",
    check: { type: "consecutive", field: "emergencyAbove3m", value: 2 },
  },
  {
    id: "emergency_6m", name: "Fully Protected", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Umbrella",
    narrative: "Six months covered. Few people reach this level of preparedness.",
    check: { type: "consecutive", field: "emergencyAbove6m", value: 2 },
  },
  {
    id: "emergency_12m", name: "Financial Fortress", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Shield",
    narrative: "A full year of expenses in reserve. Peace of mind, secured.",
    check: { type: "consecutive", field: "emergencyAbove12m", value: 2 },
  },

  // ─── DEBT MILESTONES (4, permanent) ───────────────────────────────────────
  {
    id: "debt_under_30", name: "Healthy Debt Load", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Shield",
    narrative: "EMI below 30% of income — a financially safe threshold.",
    // Requires 2 consecutive months with loans present and EMI < 30% of income.
    check: { type: "consecutive", field: "emiBelow30", value: 2 },
  },
  {
    id: "debt_goal_funded", name: "Dream Achieved", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "CheckCircle",
    narrative: "A goal reached 100% funding. You planned it. You built it.",
    check: { type: "any_above", field: "goalFundingPcts", value: 1.0 },
  },
  {
    id: "all_goals_80", name: "Mission Ready", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "Star",
    narrative: "Every goal above 80% funded. The plan is working.",
    check: { type: "all_above", field: "goalFundingPcts", value: 0.8 },
  },
  {
    id: "debt_free", name: "Zero Balance", annual: false, hidden: false,
    category: "financial", tone: "positive", iconName: "ShieldCheck",
    narrative: "No loans. Your income is entirely yours again.",
    check: { type: "state_flag", field: "allLoansCleared" },
  },

  // ─── DIVERSIFICATION SERIES (5 levels, permanent) ─────────────────────────
  {
    id: "div_2", name: "Two Asset Classes", annual: false, hidden: false,
    category: "diversification", tone: "positive", iconName: "Layers",
    narrative: "Assets spread across two categories. Diversification begins.",
    check: { type: "derived", field: "diversificationCount", operator: ">=", value: 2 },
  },
  {
    id: "div_3", name: "Well Spread", annual: false, hidden: false,
    category: "diversification", tone: "positive", iconName: "PieChart",
    narrative: "Three categories of assets — a balanced picture.",
    check: { type: "derived", field: "diversificationCount", operator: ">=", value: 3 },
  },
  {
    id: "div_4", name: "Truly Diversified", annual: false, hidden: false,
    category: "diversification", tone: "positive", iconName: "PieChart",
    narrative: "Diversified across four categories. Risk is spread.",
    check: { type: "derived", field: "diversificationCount", operator: ">=", value: 4 },
  },
  {
    id: "div_5", name: "Master Diversifier", annual: false, hidden: false,
    category: "diversification", tone: "positive", iconName: "Award",
    narrative: "Five asset classes. A truly diversified portfolio.",
    check: { type: "derived", field: "diversificationCount", operator: ">=", value: 5 },
  },
  {
    id: "div_6", name: "All Asset Classes", annual: false, hidden: false,
    category: "diversification", tone: "positive", iconName: "Trophy",
    narrative: "Every asset category tracked. The complete financial picture.",
    check: { type: "derived", field: "diversificationCount", operator: ">=", value: 6 },
  },

  // ─── INSURANCE TAGGED AS EXPENSE (5 milestones, permanent) ───────────────
  {
    id: "insurance_health", name: "Health Protected", annual: false, hidden: false,
    category: "insurance", tone: "positive", iconName: "HeartPulse",
    narrative: "You have tagged a health insurance expense. Your health is accounted for.",
    check: { type: "set_has", field: "insuranceTypes", value: "health" },
  },
  {
    id: "insurance_life", name: "Life Covered", annual: false, hidden: false,
    category: "insurance", tone: "positive", iconName: "Heart",
    narrative: "Life insurance recorded — protection for those who depend on you.",
    check: { type: "set_has", field: "insuranceTypes", value: "life" },
  },
  {
    id: "insurance_vehicle", name: "Vehicle Protected", annual: false, hidden: false,
    category: "insurance", tone: "positive", iconName: "Car",
    narrative: "Vehicle insurance tracked.",
    check: { type: "set_has", field: "insuranceTypes", value: "vehicle" },
  },
  {
    id: "insurance_home", name: "Home Secured", annual: false, hidden: false,
    category: "insurance", tone: "positive", iconName: "Home",
    narrative: "Home insurance on the books.",
    check: { type: "set_has", field: "insuranceTypes", value: "home" },
  },
  {
    id: "insurance_full", name: "Fully Protected", annual: false, hidden: false,
    category: "insurance", tone: "positive", iconName: "Shield",
    narrative: "All categories of insurance tracked — comprehensive protection.",
    check: { type: "derived", field: "insuranceCount", operator: ">=", value: 4 },
  },

  // ─── LOGIN STREAK SERIES (5 levels, annual) ───────────────────────────────
  {
    id: "login_7", name: "First Week", annual: true, hidden: false,
    category: "streak", tone: "positive", iconName: "Flame",
    narrative: "Seven days of staying close to your finances.",
    check: { type: "streak", field: "streakDays", value: 7 },
  },
  {
    id: "login_30", name: "Month of Awareness", annual: true, hidden: false,
    category: "streak", tone: "positive", iconName: "Flame",
    narrative: "Thirty days. A habit is forming.",
    check: { type: "streak", field: "streakDays", value: 30 },
  },
  {
    id: "login_90", name: "Quarter Keeper", annual: true, hidden: false,
    category: "streak", tone: "positive", iconName: "Flame",
    narrative: "Three months of consistent financial awareness.",
    check: { type: "streak", field: "streakDays", value: 90 },
  },
  {
    id: "login_180", name: "Half Year", annual: true, hidden: false,
    category: "streak", tone: "positive", iconName: "Flame",
    narrative: "Six months. Checking in has become second nature.",
    check: { type: "streak", field: "streakDays", value: 180 },
  },
  {
    id: "login_365", name: "Year Round", annual: true, hidden: false,
    category: "streak", tone: "positive", iconName: "Flame",
    narrative: "A full year. You have made financial awareness a lifestyle.",
    check: { type: "streak", field: "streakDays", value: 365 },
  },

  // ─── EXPENSE-ENTRY STREAK SERIES (4 levels, annual) ──────────────────────
  {
    id: "expense_4w", name: "A Month of Tracking", annual: true, hidden: false,
    category: "streak", tone: "positive", iconName: "BookOpen",
    narrative: "Four weeks of logging expenses. The habit is real.",
    check: { type: "streak", field: "expenseStreakWeeks", value: 4 },
  },
  {
    id: "expense_12w", name: "Quarterly Discipline", annual: true, hidden: false,
    category: "streak", tone: "positive", iconName: "BookOpen",
    narrative: "Three months of tracking. Few people do this.",
    check: { type: "streak", field: "expenseStreakWeeks", value: 12 },
  },
  {
    id: "expense_26w", name: "Half-Year Tracker", annual: true, hidden: false,
    category: "streak", tone: "positive", iconName: "BookOpen",
    narrative: "Six months. Your expense history is a story now.",
    check: { type: "streak", field: "expenseStreakWeeks", value: 26 },
  },
  {
    id: "expense_52w", name: "Year-Long Logger", annual: true, hidden: false,
    category: "streak", tone: "positive", iconName: "BookOpen",
    narrative: "A full year of tracking. Your data is your power.",
    check: { type: "streak", field: "expenseStreakWeeks", value: 52 },
  },

  // ─── CONSECUTIVE POSITIVE (7 milestones, annual) ──────────────────────────
  {
    id: "invest_3m", name: "Consistent Investor", annual: true, hidden: false,
    category: "habit", tone: "positive", iconName: "TrendingUp",
    narrative: "Three months of extra investments in a row. Discipline is taking shape.",
    check: { type: "consecutive", field: "extraInvest", value: 3 },
  },
  {
    id: "invest_6m", name: "Disciplined Investor", annual: true, hidden: false,
    category: "habit", tone: "positive", iconName: "TrendingUp",
    narrative: "Half a year of consistent investing. The habit is part of you.",
    check: { type: "consecutive", field: "extraInvest", value: 6 },
  },
  {
    id: "invest_12m", name: "Investment Devotee", annual: true, hidden: false,
    category: "habit", tone: "positive", iconName: "Award",
    narrative: "A full year of extra investments, every month. Remarkable.",
    check: { type: "consecutive", field: "extraInvest", value: 12 },
  },
  {
    id: "prepay_3m", name: "Loan Slayer", annual: true, hidden: false,
    category: "habit", tone: "positive", iconName: "ShieldCheck",
    narrative: "Three straight months of prepayments. The debt is shrinking.",
    check: { type: "consecutive", field: "prepayment", value: 3 },
  },
  {
    id: "prepay_6m", name: "Debt Destroyer", annual: true, hidden: false,
    category: "habit", tone: "positive", iconName: "ShieldCheck",
    narrative: "Six months of prepayments. The interest curve is bending.",
    check: { type: "consecutive", field: "prepayment", value: 6 },
  },
  {
    id: "positive_6m", name: "Consistent Surplus", annual: true, hidden: false,
    category: "habit", tone: "positive", iconName: "CheckCircle",
    narrative: "Six months of positive cash flow. The budget is working.",
    check: { type: "consecutive", field: "positiveCashFlow", value: 6 },
  },
  {
    id: "positive_12m", name: "Year of Surplus", annual: true, hidden: false,
    category: "habit", tone: "positive", iconName: "Award",
    narrative: "A full year of positive cash flow. This is what financial stability looks like.",
    check: { type: "consecutive", field: "positiveCashFlow", value: 12 },
  },

  // ─── CONSECUTIVE DIFFICULT (4 milestones, annual) ─────────────────────────
  // negative_1m fires the FIRST time ever (one-time per user); 2m and 3m also one-time.
  // annual:true means they can re-appear in a new FY if the situation recurs.
  {
    id: "negative_1m", name: "A Difficult Month", annual: true, hidden: false,
    category: "difficult", tone: "difficult", iconName: "CloudRain",
    narrative: "{month}: Cash flow was −₹{amount}. You tracked it — that matters.",
    check: { type: "consecutive", field: "negativeCashFlow", value: 1 },
  },
  {
    id: "negative_2m", name: "Testing Times", annual: true, hidden: false,
    category: "difficult", tone: "difficult", iconName: "CloudRain",
    narrative: "Two months of negative cash flow. You are still here, still tracking.",
    check: { type: "consecutive", field: "negativeCashFlow", value: 2 },
  },
  {
    id: "negative_3m", name: "Navigating Hardship", annual: true, hidden: false,
    category: "difficult", tone: "difficult", iconName: "CloudRain",
    narrative: "Three difficult months. Persistence through pressure is its own strength.",
    check: { type: "consecutive", field: "negativeCashFlow", value: 3 },
  },
  {
    id: "high_emi_3m", name: "Under Pressure", annual: true, hidden: false,
    category: "difficult", tone: "difficult", iconName: "AlertTriangle",
    narrative: "Your loan burden has been high for three months. You are managing it.",
    check: { type: "consecutive", field: "highEmi", value: 3 },
  },

  // ─── HABIT BOARD (2 milestones, annual) ───────────────────────────────────
  {
    id: "first_perfect_week", name: "Perfect Week", annual: true, hidden: false,
    category: "habit", tone: "positive", iconName: "Star",
    narrative: "All four habits completed in a single week. The routine takes shape.",
    check: { type: "habit", field: "perfectWeekCount", value: 1 },
  },
  {
    id: "perfect_4_weeks", name: "Habit Built", annual: true, hidden: false,
    category: "habit", tone: "positive", iconName: "Award",
    narrative: "Four consecutive weeks of all habits completed. This is who you are now.",
    check: { type: "habit", field: "perfectWeekCount", value: 4 },
  },

  // ─── AI / FEATURES (3 milestones, permanent) ──────────────────────────────
  {
    id: "ai_5x", name: "Data Driven", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "Sparkles",
    narrative: "You have generated AI insights five times. Analysis is a habit.",
    check: { type: "state_flag", field: "aiInsightCount", operator: ">=", value: 5 },
  },
  {
    id: "tax_compared", name: "Tax Optimizer", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "Calculator",
    narrative: "You compared both tax regimes — not leaving money on the table.",
    check: { type: "boolean", field: "taxOptimised" },
  },
  {
    id: "report_generated", name: "Documented", annual: false, hidden: false,
    category: "journey", tone: "positive", iconName: "FileDown",
    narrative: "A financial report generated — your story, on paper.",
    check: { type: "state_flag", field: "hasGeneratedReport" },
  },

  // ─── RECOVERY / RESILIENCE (5 milestones, annual, hidden until earned) ────
  {
    id: "recovery_cashflow", name: "Back in the Black", annual: true, hidden: true,
    category: "resilience", tone: "resilience", iconName: "Sunrise",
    narrative: "After a tough month, you returned to positive cash flow. That takes resolve.",
    check: { type: "state_flag", field: "recoveredFromNegativeCashFlow" },
  },
  {
    id: "recovery_savings", name: "Savings Restored", annual: true, hidden: true,
    category: "resilience", tone: "resilience", iconName: "TrendingUp",
    narrative: "After a dip, your savings rate climbed back above 20%.",
    check: { type: "state_flag", field: "recoveredSavingsRate" },
  },
  {
    id: "streak_rebuilt", name: "Starting Again", annual: true, hidden: true,
    category: "resilience", tone: "resilience", iconName: "RotateCcw",
    narrative: "You broke a streak and rebuilt it. That is harder than starting.",
    check: { type: "state_flag", field: "streakRebuilt" },
  },
  {
    id: "recovery_emi", name: "Load Lightened", annual: true, hidden: true,
    category: "resilience", tone: "resilience", iconName: "Smile",
    narrative: "Your loan burden dropped back to a healthy level after months above it.",
    check: { type: "state_flag", field: "recoveredFromHighEmi" },
  },
  {
    id: "debt_reduced_10pct", name: "A Dent in the Debt", annual: false, hidden: true,
    category: "resilience", tone: "resilience", iconName: "ChevronDown",
    narrative: "10% of your loan balance paid. The mountain shrinks.",
    check: { type: "state_flag", field: "debtReduced10Pct" },
  },
];
