// ─────────────────────────────────────────────────────────────────────────────
// SHARED CALCULATION ENGINE
//
// Canonical financial math used by the dashboard, goal planner, and calculators.
// Any change here must be kept in sync with the identical implementation inside
// functions/calc.js (effectiveMonthlyRate), which cannot import this module
// at runtime due to Firebase Functions CJS constraints.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Effective monthly rate for a given annual rate and compounding frequency.
 * Formula: (1 + r/f)^(f/12) − 1  where f = compounding periods per year.
 * Defaults to quarterly (f = 4) when compounding is unrecognised.
 *
 * Matches functions/calc.js effectiveMonthlyRate() exactly.
 */
export function effectiveMonthlyRate(annualRate, compounding) {
  const r = annualRate / 100;
  const freqMap = { monthly: 12, quarterly: 4, halfyearly: 2, yearly: 1 };
  const f = freqMap[compounding] ?? 4;
  return Math.pow(1 + r / f, f / 12) - 1;
}

/**
 * Current value of an FD or RD item as of `now`.
 * FD: lumpsum × (1+r)^n
 * RD: lumpsum FV + SIP × ((1+r)^n − 1) / r
 *
 * @param {object} item  - sipItem with .mode, .startDate, .returnRate, .compounding, .lumpsum, .monthlySIP
 * @param {Date}   now   - reference date (default: today)
 * @param {string} defaultCompounding - fallback compounding when item.compounding is absent
 */
export function bankCurrentValue(item, now = new Date(), defaultCompounding = "quarterly") {
  const [sM, sY] = (item.startDate || "0-2026").split("-").map(Number);
  const totalMonths = (item.years || item.durationYears || 0) * 12 + (item.extraMonths || item.durationMonths || 0);
  // RD: count current month's deposit (+1); FD: count completed compounding periods (no +1)
  const raw = (now.getFullYear() - sY) * 12 + (now.getMonth() - sM);
  let n = Math.max(0, item.mode === "rd" ? raw + 1 : raw);
  if (totalMonths > 0) n = Math.min(n, totalMonths); // cap at maturity for FD/RD
  const r = effectiveMonthlyRate(item.returnRate || 0, item.compounding ?? defaultCompounding);
  if (item.mode === "fd") return (item.lumpsum || 0) * Math.pow(1 + r, n);
  // RD (or any mode with monthly contributions)
  const lumpsumFV = (item.lumpsum || 0) * Math.pow(1 + r, n);
  if (!r || !n) return lumpsumFV + (item.monthlySIP || 0) * n;
  return lumpsumFV + (item.monthlySIP || 0) * (Math.pow(1 + r, n) - 1) / r;
}

/**
 * FD maturity value at the end of its full term.
 * Used for displaying the projected maturity amount and FD maturity inflow events.
 */
export function fdMaturityValue(lumpsum, annualRate, totalMonths, compounding = "quarterly") {
  const r = effectiveMonthlyRate(annualRate, compounding);
  return (lumpsum || 0) * Math.pow(1 + r, totalMonths);
}

/**
 * Net maturity payout for an FD or RD after deducting tax on interest earned.
 * Interest is taxed at the user's marginal rate (item.taxSlab, default 30%).
 *
 *   FD: principal contributions = lumpsum
 *   RD: principal contributions = lumpsum + monthlySIP × totalMonths
 *   interest = gross maturity − principal contributions
 *   tax = max(0, interest) × (taxSlab / 100)
 *   net = gross − tax
 *
 * Returns { gross, principal, interest, tax, net } so callers can render the
 * breakdown if needed.
 */
export function bankMaturityAfterTax(item, matDate = new Date()) {
  const gross = bankCurrentValue(item, matDate);
  const totalMonths = (item.years || item.durationYears || 0) * 12 + (item.extraMonths || item.durationMonths || 0);
  const principal = item.mode === "fd"
    ? (item.lumpsum || 0)
    : (item.lumpsum || 0) + (item.monthlySIP || 0) * totalMonths;
  const interest = Math.max(0, gross - principal);
  const taxRate  = (item.taxSlab ?? 30) / 100;
  const tax      = interest * taxRate;
  return { gross, principal, interest, tax, net: gross - tax };
}

/**
 * Standard EMI formula.
 * Returns 0 when principal or months are zero.
 */
export function computeEMI(principal, annualRatePct, months) {
  if (!principal || !months) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return principal / months;
  return principal * r * Math.pow(1 + r, months) / (Math.pow(1 + r, months) - 1);
}

/**
 * Remaining loan principal after `paidMonths` of EMI payments.
 */
export function loanOutstandingBalance(principal, annualRatePct, totalMonths, paidMonths) {
  const r = annualRatePct / 100 / 12;
  if (!r) return Math.max(0, principal - (principal / totalMonths) * paidMonths);
  const emi = computeEMI(principal, annualRatePct, totalMonths);
  return Math.max(0, principal * Math.pow(1 + r, paidMonths) - emi * (Math.pow(1 + r, paidMonths) - 1) / r);
}

/**
 * Compound growth of a lump-sum amount over `years` at `annualRatePct`% p.a.
 * Formula: amount × (1 + r)^years
 */
export function compoundGrowth(amount, annualRatePct, years) {
  if (!amount || !years) return amount || 0;
  return amount * Math.pow(1 + annualRatePct / 100, years);
}

/**
 * Year-N amount for a stepped-up SIP/SWP. Year 1 = base, Year 2 = base * (1+g), …
 * Formula: base × (1 + g)^(year − 1)
 */
export function stepUpAmount(base, annualGrowthPct, year) {
  if (!base || year <= 1) return base || 0;
  return base * Math.pow(1 + annualGrowthPct / 100, year - 1);
}

/**
 * Future value of a SIP-style instrument projected FROM NOW (not from its
 * original startDate). Used for MF-linked SIPs (where the calculator has no
 * NAV awareness) and any SIP whose lumpsum has been inflated by applied
 * extras from rollover/auto-apply (which would over-project if grown for the
 * full original term).
 *
 * Each month grows the existing corpus and adds the currently scheduled
 * monthly contribution. If an annual step-up is configured, the monthly SIP
 * amount increases once per year.
 *
 * @param {number} currentValue   Today's corpus (units × NAV for MF; lumpsum+applied for unlinked)
 * @param {number} monthlySIP     Recurring monthly contribution (₹)
 * @param {number} annualRatePct  Expected return rate, e.g. 12 for 12% p.a.
 * @param {number} remainingMonths  Months from now to maturity
 * @param {number} annualStepUpPct  Annual increase in the monthly SIP amount, e.g. 10 for 10% p.a.
 */
export function projectFromCurrentValue(currentValue, monthlySIP, annualRatePct, remainingMonths, annualStepUpPct = 0) {
  if (!remainingMonths || remainingMonths <= 0) return currentValue || 0;
  let balance = currentValue || 0;
  const r = (annualRatePct || 0) / 100 / 12;
  const ms = monthlySIP || 0;
  const stepUpPct = annualStepUpPct || 0;

  if (!ms && !balance) return 0;
  if (r === 0 && stepUpPct === 0) return balance + ms * remainingMonths;

  for (let month = 0; month < remainingMonths; month++) {
    const yearIndex = Math.floor(month / 12);
    const adjustedMonthlySIP = ms * Math.pow(1 + stepUpPct / 100, yearIndex);
    balance = balance * (1 + r) + adjustedMonthlySIP;
  }
  return balance;
}

/**
 * Compute remaining months until an instrument's maturity, relative to `now`.
 * Returns 0 if already matured. Returns full term if not yet started.
 */
export function remainingMonthsToMaturity(item, now = new Date()) {
  const [sM, sY] = (item.startDate || "1-2026").split("-").map(Number);
  const totalMonths = (item.years || 0) * 12 + (item.extraMonths || 0);
  if (!totalMonths) return 0;
  const elapsedMonths = (now.getFullYear() - sY) * 12 + (now.getMonth() - sM);
  if (elapsedMonths <= 0) return totalMonths; // not yet started
  return Math.max(0, totalMonths - elapsedMonths);
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants used by the net-worth aggregator and EPF/NPS handling.
// ─────────────────────────────────────────────────────────────────────────────
const GOLD_TROY_TO_GRAM = 31.1035;

/**
 * Current value of any SIP/FD/RD/EPF/NPS item as of `now`. Used by the dashboard
 * net worth and by `aggregateNetWorth` below.
 *
 * EPF/NPS auto-instruments: bankCurrentValue with yearly compounding. The
 * rollover handler (dashboard.jsx performRollover) updates startDate to the
 * last rolled-over month so this formula doesn't double-count contributions
 * already accumulated into lumpsum.
 *
 * MF-linked SIPs (with schemeCode + navMap entry): units × current NAV.
 *
 * Unlinked SIPs: lumpsum + sum of past one-off contributions.
 */
export function sipCurrentValue(item, navMap = {}, now = new Date()) {
  const itype = item.instrumentType;
  // EPF/NPS: `lumpsum` IS the user's actual current balance (today). Rollover
  // adds each month's contribution + March interest credit directly into
  // lumpsum, so it stays correct over time without any projection math.
  if (itype === "epf" || itype === "nps") return item.lumpsum || 0;
  const mode = item.mode ?? "sip";
  if (mode === "fd" || mode === "rd") return bankCurrentValue(item, now);
  const ty = now.getFullYear(), tm = now.getMonth() + 1;
  const pastEntries = (item.extraInvestments || []).filter(
    e => e.type === "onetime" && !e.applied && (e.year < ty || (e.year === ty && e.month <= tm))
  );
  if (item.schemeCode && navMap[item.schemeCode]) {
    const nav = navMap[item.schemeCode].nav;
    const extraUnits = pastEntries.reduce((s, e) => s + (e.units || (e.amount ? e.amount / nav : 0)), 0);
    return ((item.units || 0) + extraUnits) * nav;
  }
  const extraAmounts = pastEntries.reduce((s, e) => s + (e.amount || 0), 0);
  return (item.lumpsum || 0) + extraAmounts;
}

/**
 * Current outstanding balance for a loan as of `now`, looked up from the
 * batched /api/calc/loan result rows. Indexes by elapsed months since the
 * loan's startDate — NOT by "last row" (which is always 0 = matured).
 */
export function loanCurrentBalance(item, loanResult, now = new Date()) {
  if (!loanResult?.rows?.length) return item.loanAmount || 0;
  const [sm, sy] = (item.startDate || "0-2025").split("-").map(Number);
  const elapsed  = (now.getFullYear() - sy) * 12 + (now.getMonth() - sm);
  if (elapsed < 0) return item.loanAmount || 0;
  if (elapsed >= loanResult.rows.length) return 0; // matured
  return loanResult.rows[elapsed].remaining ?? 0;
}

/**
 * Aggregate a user's complete net worth picture from already-fetched live data.
 * One source of truth for: HoldingsCard (visible net worth) and milestones
 * (per-category breakdown).
 *
 * Returns:
 *   sipCurrentValues  - per-item current value (in same order as sipItems)
 *   sipTotal          - sum of sipCurrentValues
 *   stockTotal, cryptoTotal, goldTotal - live-priced totals
 *   otherAssets       - sum of holdings.items[].amount
 *   byCategory        - holdings.items grouped by category, plus stocks/crypto/gold
 *   totalAssets, totalLiab, netWorth
 */
export function aggregateNetWorth({
  sipItems        = [],
  navMap          = {},
  holdings        = {},
  stockPriceMap   = {},
  cryptoPriceMap  = {},
  goldData        = null,
  goldImportDuty  = 1.15,
  loanItems       = [],
  loanResults     = [],
  now             = new Date(),
}) {
  const items = holdings.items   || [];
  const stocks  = holdings.stocks  || [];
  const cryptos = holdings.cryptos || [];
  const golds   = holdings.golds   || [];

  const stockTotal = stocks.reduce((s, st) => {
    const d = stockPriceMap[st.symbol];
    return s + (d ? (st.units || 0) * (d.priceINR ?? 0) : 0);
  }, 0);

  const cryptoTotal = cryptos.reduce((s, c) => {
    const d = cryptoPriceMap[c.symbol];
    return s + (d ? (c.units || 0) * (d.priceINR ?? 0) : 0);
  }, 0);

  const goldTotal = golds.reduce((s, g) => {
    if (!goldData?.pricePerOz) return s;
    const ppg = (goldData.pricePerOz / GOLD_TROY_TO_GRAM) * ((g.karat || 24) / 24) * goldImportDuty;
    return s + (g.grams || 0) * ppg;
  }, 0);

  const itemsByCategory = {};
  for (const it of items) {
    itemsByCategory[it.category] = (itemsByCategory[it.category] || 0) + (it.amount || 0);
  }
  const otherAssets = items.reduce((s, it) => s + (it.amount || 0), 0);
  // byCategory merges holdings.items categories with the three live-priced totals
  // so milestone checks like "stocks >= X" or "diversification across N categories"
  // see the same numbers as the visible Net Worth card.
  const byCategory = {
    ...itemsByCategory,
    stocks: (itemsByCategory.stocks || 0) + stockTotal,
    crypto: (itemsByCategory.crypto || 0) + cryptoTotal,
    gold:   (itemsByCategory.gold   || 0) + goldTotal,
  };

  const sipCurrentValues = sipItems.map(i => sipCurrentValue(i, navMap, now));
  const sipTotal         = sipCurrentValues.reduce((s, v) => s + v, 0);

  const totalLiab = loanItems.reduce((s, item, i) => s + loanCurrentBalance(item, loanResults[i], now), 0);
  const totalAssets = sipTotal + stockTotal + cryptoTotal + goldTotal + otherAssets;

  return {
    sipCurrentValues, sipTotal,
    stockTotal, cryptoTotal, goldTotal,
    otherAssets, byCategory,
    totalAssets, totalLiab,
    netWorth: totalAssets - totalLiab,
  };
}

/**
 * Future value of a regular SIP after `months` at `annualRatePct`% p.a.
 * Formula: monthly × ((1+r)^n − 1) / r  (annuity-due variant)
 */
export function sipFutureValue(monthly, annualRatePct, months) {
  if (!monthly || !months) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return monthly * months;
  return monthly * (Math.pow(1 + r, months) - 1) / r;
}

/**
 * Present value of a growing annuity (monthly payments that step up at `annualGrowthPct`% p.a.).
 * Used for the retirement corpus requirement calculation.
 * Formula: W × (1 − ((1+g)/(1+r))^n) / (r − g)
 */
export function growingAnnuityPV(monthlyPayment, annualGrowthPct, annualReturnPct, months) {
  const r = annualReturnPct / 100 / 12;
  const g = annualGrowthPct / 100 / 12;
  if (Math.abs(r - g) < 1e-10) return monthlyPayment * months;
  return monthlyPayment * (1 - Math.pow((1 + g) / (1 + r), months)) / (r - g);
}

/**
 * Monthly SIP amount needed to accumulate `shortfall` over `years` at `annualRatePct`% p.a.
 * Inverse of sipFutureValue.
 */
export function monthlyToFundGoal(shortfall, annualRatePct, years) {
  if (shortfall <= 0 || years <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  const n = years * 12;
  if (r === 0) return shortfall / n;
  return shortfall / ((Math.pow(1 + r, n) - 1) / r);
}

/**
 * Projects a corpus that grows at `annualReturnPct`% p.a. while receiving annual contributions
 * that increase at `salaryGrowthPct`% p.a. (EPF/NPS step-up model).
 * Formula: iterates year by year: corpus = (corpus + contrib × (1+g)^y) × (1+r)
 */
export function stepUpCorpus(currentValue, annualContrib, salaryGrowthPct, annualReturnPct, years) {
  let corpus = currentValue;
  const r = annualReturnPct / 100;
  const g = salaryGrowthPct / 100;
  for (let y = 0; y < years; y++) {
    corpus = (corpus + annualContrib * Math.pow(1 + g, y)) * (1 + r);
  }
  return corpus;
}
