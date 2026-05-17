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
  let n = Math.max(0, (now.getFullYear() - sY) * 12 + (now.getMonth() - sM));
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
