// ─────────────────────────────────────────────────────────────────────────────
// GOAL PLANNER  •  Target Amount Goals + Retirement Income Goals
//
// Exports:
//   DEFAULT_GOAL              — starter shape for a new goal
//   computeRetirementCorpora  — shared PF/NPS projection (mirrors HoldingsCard)
//   computeGoalProgress       — returns coverage %, shortfall, SIP suggestion
//   AllocationMapCard         — SVG connecting-lines allocation overview
//   GoalSection               — full dashboard section (map + tiles + modal)
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from "react";
import { cur, lakh, Card, Input, Slider, SmartTip, PrimaryButton, SecondaryButton, AddItemButton, Badge } from "./shared-ui";
import { useIsMobile } from "./use-mobile";
import { ChevronRight, ChevronDown, ChevronUp, Pencil, X, CheckCircle2, Info } from "lucide-react";
import { effectiveMonthlyRate, bankCurrentValue, compoundGrowth, growingAnnuityPV, monthlyToFundGoal, stepUpCorpus, projectFromCurrentValue } from "./calc-engine.js";

// Goal color cycle (one per goal, wraps around).
// Hex values must stay in sync with their CSS var counterparts in finance-planner.jsx
// because they are used as SVG stroke values and with hex-opacity suffixes (col+"18").
const GOAL_COLORS = [
  "#10b981", // --color-green
  "#3b82f6", // --color-blue
  "#f59e0b", // --accent-warning
  "#06b6d4", // --color-teal
  "#f43f5e", // --accent-danger (hex required for SVG stroke + opacity suffix concat)
  "#f97316", // --color-orange-alt
  "#38bdf8", // --color-cyan
  "#94a3b8", // --color-slate-muted
];

// Growth % defaults by holding category value (mirroring HOLDING_CATEGORIES in dashboard.jsx)
const HOLDING_GROWTH = {
  stocks: 12, property: 8, emergency: 4,
  fd: 7, savings: 3.5, crypto: 15, gold: 10, other: 7,
};

// ── Default new-goal shape ────────────────────────────────────────────────────
export const DEFAULT_GOAL = {
  type: "target",
  name: "",
  targetAmount: 5000000,
  targetDate: null,        // "YYYY-M" absolute date; initialized in modal to now+10yr
  monthlyIncome: 50000,
  retirementYears: 25,     // withdrawal phase duration — still a plain number
  retirementDate: null,    // "YYYY-M" absolute date; initialized in modal to now+25yr
  returnRate: 10,
  inflationRate: 6,
  allocations: [],
};

// ── shared: PF/NPS corpus projection ─────────────────────────────────────────
// Mirrors the logic in HoldingsCard so the Dashboard can pass values downstream.
export function computeRetirementCorpora(holdings, _winner, sipItems = [], now = new Date(), constants = {}) {
  const h    = holdings ?? {};
  const epfItem = sipItems.find(i => i.id === "__epf_auto__");
  const npsItem = sipItems.find(i => i.id === "__nps_auto__");

  const pfSalGPct  = epfItem?.stepUp ?? h.salaryGrowth ?? 8;
  const npsSalGPct = npsItem?.stepUp ?? h.salaryGrowth ?? 8;
  const pfYrs      = Math.max(1, epfItem?.years ?? h.retirementYears ?? 30);
  const npsYrs     = Math.max(1, npsItem?.years ?? h.retirementYears ?? 30);

  // EPF/NPS: lumpsum is the user's actual current balance (rollover updates it
  // each month). Use it directly so net worth, retirals, and goal projections
  // all show the same value.
  const pfCurrentValue  = epfItem?.lumpsum  || 0;
  const npsCurrentValue = npsItem?.lumpsum  || 0;

  const pfReturnPct  = epfItem?.returnRate ?? constants?.epfRate ?? 8.25;
  const npsReturnPct = npsItem?.returnRate ?? constants?.npsRate ?? 10;
  const annualEPF    = (epfItem?.monthlySIP ?? 0) * 12;
  const annualNPS    = (npsItem?.monthlySIP ?? 0) * 12;

  const pf  = epfItem ? stepUpCorpus(pfCurrentValue,  annualEPF, pfSalGPct,  pfReturnPct,  pfYrs)  : 0;
  const nps = npsItem ? stepUpCorpus(npsCurrentValue, annualNPS, npsSalGPct, npsReturnPct, npsYrs) : 0;

  return { pfCorpus: pf, npsCorpus: nps, pfCurrentValue, npsCurrentValue };
}

// ── Pure computation helpers ──────────────────────────────────────────────────

// Required lump-sum corpus to sustain inflation-adjusted monthly income
// (growing annuity PV formula — maps directly to SWP with step-up)
// monthlyIncome is in today's ₹; we first inflate it to retirement start date
// so the corpus reflects the actual nominal withdrawals needed at that point.
function requiredRetirementCorpus(goal, now = new Date()) {
  const annualInflPct = goal.inflationRate || 6;
  let yrsToRet;
  if (goal.retirementDate) {
    const [y, m] = goal.retirementDate.split("-").map(Number);
    yrsToRet = Math.max(1 / 12, (y * 12 + m - now.getFullYear() * 12 - now.getMonth()) / 12);
  } else {
    yrsToRet = goal.yearsToRetirement || 25;
  }
  // Inflate today's income to the nominal first withdrawal at retirement
  const W = compoundGrowth(goal.monthlyIncome || 0, annualInflPct, yrsToRet);
  const n = (goal.retirementYears || 25) * 12;
  return growingAnnuityPV(W, annualInflPct, goal.returnRate || 10, n);
}

// SIP corpus at evalYear, net of capital gains tax on a hypothetical full liquidation.
// If evalYear exceeds the SIP's configured duration, the matured corpus is compounded
// forward at the SIP's own return rate with no new contributions.
function sipNetValueAtYear(sipResult, sipItem, evalYear, _constants = {}) {
  if (!sipResult || evalYear <= 0) return 0;

  // Bank mode (RD / FD / PPF): backend provides monthlyRows — look up the exact month.
  // Cap at the last row (maturity); corpus does not grow after maturity.
  const monthlyRows = sipResult.monthlyRows;
  if (monthlyRows?.length) {
    const evalMonth = Math.round(evalYear * 12);
    if (evalMonth <= 0) return 0;
    return monthlyRows[Math.min(evalMonth, monthlyRows.length) - 1]?.endValue ?? 0;
  }

  // SIP / EPF / NPS: backend provides yearly rows.
  // Interpolate linearly between adjacent year-end values for sub-year precision.
  const rows = sipResult.rows;
  if (!rows?.length) return 0;

  const isDebt      = (sipItem?.category ?? "index") === "debt";
  const sipYears    = rows.length;
  const evalYearInt = Math.floor(evalYear);
  const fracYear    = evalYear - evalYearInt;

  let gross, totalInvested;
  if (evalYearInt >= sipYears) {
    // Beyond the SIP's horizon — corpus grows at return rate, no new contributions.
    // FD/RD: value is capped at maturity — no further compounding after the term ends.
    const lastRow    = rows[sipYears - 1];
    const isBankMode = sipItem?.mode === "fd" || sipItem?.mode === "rd";
    if (isBankMode) {
      gross = lastRow.endValue;
    } else {
      const extraYears = evalYear - sipYears;
      gross = compoundGrowth(lastRow.endValue, sipItem?.returnRate ?? 12, extraYears);
    }
    totalInvested = lastRow.totalInvested;
  } else {
    // Within the SIP's run — interpolate between year-boundary values
    const prevVal  = evalYearInt === 0 ? (sipItem?.lumpsum || 0) : rows[evalYearInt - 1].endValue;
    const nextVal  = rows[evalYearInt].endValue;
    gross         = prevVal + (nextVal - prevVal) * fracYear;
    totalInvested = rows[Math.max(0, evalYearInt - 1)].totalInvested;
  }

  const gain = Math.max(0, gross - totalInvested);
  if (isDebt || gain <= 0) return gross;
  const ltcgFrac    = evalYear > 1 ? Math.min((evalYear * 12 - 12) / (evalYear * 12), 1) : 0;
  const ltcg        = gain * ltcgFrac;
  const stcg        = gain * (1 - ltcgFrac);
  const ltcgExempt  = _constants.ltcgExemption ?? 125000;
  const ltcgRateFrac = (_constants.ltcgRate ?? 12.5) / 100;
  const stcgRateFrac = (_constants.stcgRate ?? 20) / 100;
  const cgTax       = Math.max(0, ltcg - ltcgExempt) * ltcgRateFrac + stcg * stcgRateFrac;
  return Math.max(0, gross - cgTax);
}

// Holding value projected forward at its category-default growth rate
function holdingProjectedValue(item, years) {
  const growthPct = item.growthRate ?? (HOLDING_GROWTH[item.category ?? "other"] ?? 7);
  return compoundGrowth(item.amount || 0, growthPct, years);
}

// Monthly SIP needed to accumulate `shortfall` more in `years` at `returnRate`%
function monthlyToClose(shortfall, years, returnRate) {
  return monthlyToFundGoal(shortfall, returnRate, years);
}

// ── Auto-Allocate All Goals ───────────────────────────────────────────────────
// Clears all existing goal allocations and assigns SIP / holding sources using
// a 1% iterative round-robin: each goal takes 1% of its best-fit instrument per
// round, cycling through all goals until every goal is funded or all instruments
// are exhausted. Priority order determines who wins a collision in each round.
// Stocks are excluded — the caller should notify the user to assign them manually.
export function computeAutoAllocateAll({ goals, sipItems, sipResults, holdingItems, pfCorpus, npsCorpus, sipCurrentValues = [], priorityIds = null }) {
  if (!goals.length) return goals;

  const now  = new Date();
  const nowM = now.getFullYear() * 12 + now.getMonth();

  // ── Pre-compute metadata for each goal ───────────────────────────────────
  const withMeta = goals.map(g => {
    const isRetirement = g.type === "retirement";
    const dateStr = isRetirement ? g.retirementDate : g.targetDate;
    let yearsAway = 10;
    if (dateStr) {
      const [y, m] = dateStr.split("-").map(Number);
      yearsAway = Math.max(0.5, (y * 12 + m - nowM) / 12);
    }
    const targetAmount = isRetirement
      ? requiredRetirementCorpus(g, now)
      : (g.targetAmount || 0);
    return { g, isRetirement, yearsAway, targetAmount };
  });

  // Use explicit priority order when provided; otherwise sort by urgency (nearest-first)
  if (priorityIds && priorityIds.length) {
    withMeta.sort((a, b) => {
      const ai = priorityIds.indexOf(a.g.id);
      const bi = priorityIds.indexOf(b.g.id);
      return (ai === -1 ? 9999 : ai) - (bi === -1 ? 9999 : bi);
    });
  } else {
    withMeta.sort((a, b) => {
      if (a.isRetirement !== b.isRetirement) return a.isRetirement ? 1 : -1;
      return a.yearsAway - b.yearsAway;
    });
  }

  // ── Availability pool — 100% for every SIP and holding ───────────────────
  const avail = {};
  sipItems.forEach(item => { avail[`sip_${item.id}`] = 100; });
  holdingItems.forEach(h  => { avail[`holding_${h.id}`] = 100; });

  // Start with a full reset (stocks wiped too; user reassigns manually)
  const newGoals = goals.map(g => ({ ...g, allocations: [] }));

  // ── Projected value helpers ───────────────────────────────────────────────
  // Mirror computeGoalProgress: SIP-mode → project from current value forward;
  // FD/RD → use the calc result's time-series (already correct from startDate).
  const sipProjValue = (item, idx, yearsAway) => {
    const isBank = item.mode === "fd" || item.mode === "rd";
    if (!isBank) {
      const currentValue = sipCurrentValues[idx] ?? 0;
      return projectFromCurrentValue(currentValue, item.monthlySIP || 0, item.returnRate || 0, Math.round(yearsAway * 12), item.stepUp || 0);
    }
    const [sM, sY] = (item.startDate || "0-2026").split("-").map(Number);
    const elapsed   = Math.max(0, (now.getFullYear() - sY) * 12 + (now.getMonth() - sM));
    return sipNetValueAtYear(sipResults?.[idx], item, (elapsed + Math.round(yearsAway * 12)) / 12);
  };

  // ── Fit score — lower = better; 99 = never assign ────────────────────────
  // Horizon-aware: retirement scoring depends on years-to-retirement,
  // non-retirement scoring depends on years to target date.
  const scoreForGoal = (type, id, isRetirement, yearsAway) => {
    if (type === "sip") {
      const item = sipItems.find(s => String(s.id) === String(id));
      if (!item) return 99;
      const cat   = item.category ?? "index";
      const m     = item.mode ?? "sip";
      const isEPF = item.id === "__epf_auto__" || item.instrumentType === "epf";
      const isNPS = item.id === "__nps_auto__" || item.instrumentType === "nps";

      if (isRetirement) {
        if (isEPF) return 0;
        if (isNPS) return 1;
        // Near-retirement (< 5yr): preserve capital — hybrid/FD preferred, small-cap last
        // Mid-horizon (5–15yr): large/mid equity
        // Long-horizon (15+ yr): small/mid-cap for maximum growth, FD as last resort
        if (cat === "hybrid"   || cat === "multi_cap")                                        return yearsAway < 5 ? 2 : yearsAway < 15 ? 3 : 5;
        if (cat === "debt"     || m === "fd" || m === "rd")                                   return yearsAway < 5 ? 3 : yearsAway < 15 ? 5 : 7;
        if (cat === "index"    || cat === "large_cap" || cat === "elss")                      return yearsAway < 5 ? 4 : yearsAway < 15 ? 2 : 4;
        if (cat === "mid_cap")                                                                 return yearsAway < 5 ? 5 : yearsAway < 15 ? 2 : 3;
        if (cat === "small_cap")                                                               return yearsAway < 5 ? 6 : yearsAway < 15 ? 3 : 2;
        return yearsAway < 5 ? 5 : yearsAway < 15 ? 4 : 5; // general / other
      }

      // Non-retirement: EPF/NPS reserved for retirement only
      if (isEPF || isNPS) return 99;

      if (m === "fd" || m === "rd" || cat === "debt")                    return yearsAway < 2 ? 0 : yearsAway < 5 ? 1 : yearsAway < 10 ? 3 : 7;
      if (cat === "hybrid"   || cat === "multi_cap")                     return yearsAway < 2 ? 2 : yearsAway < 5 ? 0 : yearsAway < 10 ? 1 : 2;
      if (cat === "index"    || cat === "large_cap" || cat === "elss" || cat === "general")
                                                                          return yearsAway < 2 ? 3 : yearsAway < 5 ? 1 : yearsAway < 10 ? 0 : 1;
      if (cat === "mid_cap")                                              return yearsAway < 2 ? 4 : yearsAway < 5 ? 3 : yearsAway < 10 ? 1 : 0;
      if (cat === "small_cap")                                            return yearsAway < 2 ? 5 : yearsAway < 5 ? 4 : yearsAway < 10 ? 2 : 0;
      return 3;
    }

    if (type === "holding") {
      const itm = holdingItems.find(h => String(h.id) === String(id));
      if (!itm) return 99;
      const cat = itm.category ?? "other";

      if (isRetirement) {
        if (cat === "savings" || cat === "emergency")                     return yearsAway < 5 ? 2 : yearsAway < 15 ? 6 : 8;
        if (cat === "fd")                                                  return yearsAway < 5 ? 3 : yearsAway < 15 ? 6 : 8;
        if (cat === "property" || cat === "crypto" || cat === "stocks")   return 5; // all horizons
        return yearsAway < 5 ? 5 : yearsAway < 15 ? 6 : 6; // other
      }

      if (cat === "savings" || cat === "emergency")   return yearsAway < 2 ? 0 : yearsAway < 5 ? 2 : yearsAway < 10 ? 4 : 6;
      if (cat === "fd")                                return yearsAway < 2 ? 1 : yearsAway < 5 ? 0 : yearsAway < 10 ? 3 : 7;
      if (cat === "property" || cat === "crypto")      return yearsAway < 2 ? 5 : yearsAway < 5 ? 3 : yearsAway < 10 ? 1 : 0;
      return 3;
    }

    return 99;
  };

  // ── Pre-build per-goal candidate lists (scored + sorted once) ────────────
  const goalStates = [];
  for (const { g, isRetirement, yearsAway, targetAmount } of withMeta) {
    if (targetAmount <= 0 || yearsAway <= 0) continue;
    const goalIdx = newGoals.findIndex(ng => ng.id === g.id);
    if (goalIdx < 0) continue;

    const candidates = [];
    sipItems.forEach((item, idx) => {
      const pv    = sipProjValue(item, idx, yearsAway);
      if (pv <= 0) return;
      const score = scoreForGoal("sip", item.id, isRetirement, yearsAway);
      if (score === 99) return;
      candidates.push({ type: "sip", id: item.id, key: `sip_${item.id}`, pv, score });
    });
    holdingItems.forEach(h => {
      const pv    = holdingProjectedValue(h, yearsAway);
      if (pv <= 0) return;
      const score = scoreForGoal("holding", h.id, isRetirement, yearsAway);
      if (score === 99) return;
      candidates.push({ type: "holding", id: h.id, key: `holding_${h.id}`, pv, score });
    });

    candidates.sort((a, b) => a.score !== b.score ? a.score - b.score : b.pv - a.pv);
    goalStates.push({ goalIdx, candidates, remaining: targetAmount });
  }

  // ── Iterative 1% round-robin ──────────────────────────────────────────────
  // Each round: every underfunded goal takes 1% of its current best-fit instrument.
  // Goals are served in priority order — first goal wins instrument collisions.
  const CHUNK = 1;
  while (true) {
    let madeProgress = false;
    for (const gs of goalStates) {
      if (gs.remaining <= 0) continue;
      for (const c of gs.candidates) {
        if (avail[c.key] <= 0) continue;

        const pctNeeded = Math.max(1, Math.ceil((gs.remaining / c.pv) * 100));
        const pct       = Math.min(CHUNK, avail[c.key], pctNeeded);

        const existing = newGoals[gs.goalIdx].allocations
          .find(a => a.sourceType === c.type && String(a.sourceId) === String(c.id));
        if (existing) existing.percent += pct;
        else newGoals[gs.goalIdx].allocations.push({ sourceType: c.type, sourceId: c.id, percent: pct });

        avail[c.key]  -= pct;
        gs.remaining  -= c.pv * (pct / 100);
        madeProgress   = true;
        break; // one instrument per goal per round
      }
    }
    if (!madeProgress) break;
  }

  return newGoals;
}

// Main goal-progress function — exported so dashboard can display summaries
export function computeGoalProgress(goal, sipItems, sipResults, holdingItems, stockItems, stockPriceMap, pfCorpus, npsCorpus, pfCurrentValue, npsCurrentValue, sipCurrentValues = [], goldItems = [], goldData = null, cryptoItems = [], cryptoPriceMap = {}, constants = {}, snapshotNow = new Date()) {
  const GOLD_TROY_TO_GRAM = 31.1035;
  const GOLD_IMPORT_DUTY  = constants?.goldImportDuty ?? 1.15;
  const now = new Date();   // real today — used only for goal time-remaining & corpus inflation
  const nowM = now.getFullYear() * 12 + now.getMonth();

  // Compute remaining time from absolute target/retirement date with fallback to old fields
  const goalMonths = goal.type === "retirement"
    ? (goal.retirementDate
        ? Math.max(1, (() => { const [y, m] = goal.retirementDate.split("-").map(Number); return y * 12 + m - nowM; })())
        : (goal.yearsToRetirement || 25) * 12)
    : (goal.targetDate
        ? Math.max(1, (() => { const [y, m] = goal.targetDate.split("-").map(Number); return y * 12 + m - nowM; })())
        : (goal.targetYears || 10) * 12);
  const goalYears = goalMonths / 12;   // fractional — used in growth/SIP calculations

  const targetAmount = goal.type === "retirement"
    ? requiredRetirementCorpus(goal, now)
    : (goal.targetAmount || 0);

  // ── Pass 1: pre-compute each allocated stock's raw gain and LTCG/STCG type ──
  // The ₹1.25L LTCG exemption is an annual aggregate across all equity gains,
  // so we must pool all LTCG gains first and distribute the exemption proportionally.
  const stockAllocData = {};  // keyed by alloc index in goal.allocations
  let totalLTCGGain = 0;
  for (let i = 0; i < (goal.allocations || []).length; i++) {
    const alloc = goal.allocations[i];
    if (alloc.sourceType !== "stock" || !(alloc.shares > 0)) continue;
    const st = (stockItems || []).find(s => String(s.id) === String(alloc.sourceId));
    if (!st) continue;
    const d          = stockPriceMap?.[st.symbol];
    const pricePerSh = d ? d.priceINR : (st.avgCostINR || 0);
    const allocVal   = alloc.shares * pricePerSh;
    const rawGross   = compoundGrowth(allocVal, st.growthRate ?? HOLDING_GROWTH.stocks, goalYears);
    // CGT only when both purchase date AND avg cost are known
    let isLTCG = goalYears >= 1;  // fallback
    let gain = 0;
    const hasCGTData = st.purchaseDate && st.avgCostINR;
    if (hasCGTData) {
      const costBasis = alloc.shares * st.avgCostINR;
      gain = Math.max(0, rawGross - costBasis);
      const [py, pm] = st.purchaseDate.split("-").map(Number);
      const cgGoalAbsMonth = nowM + 1 + Math.round(goalYears * 12);
      isLTCG = (cgGoalAbsMonth - (py * 12 + pm)) >= 12;
    }
    stockAllocData[i] = { st, rawGross, gain, isLTCG, hasCGTData, allocVal, label: st.name || st.symbol };
    if (hasCGTData && isLTCG) totalLTCGGain += gain;
  }

  // Aggregate LTCG exemption applied once across all LTCG gains
  const _ltcgExempt  = constants?.ltcgExemption ?? 125000;
  const _ltcgRate    = (constants?.ltcgRate  ?? 12.5) / 100;
  const _stcgRate    = (constants?.stcgRate  ?? 20) / 100;
  const netLTCGGain  = Math.max(0, totalLTCGGain - _ltcgExempt);
  const ltcgExemptionRatio = totalLTCGGain > 0 ? netLTCGGain / totalLTCGGain : 0;

  let totalCovered = 0;
  let currentCovered = 0;  // today's value of linked sources (no projection)
  const breakdown  = [];

  for (let i = 0; i < (goal.allocations || []).length; i++) {
    const alloc = goal.allocations[i];
    // Skip zero/empty allocations (shares-based for stocks, percent-based for others)
    if (alloc.sourceType === "stock") {
      if (!(alloc.shares > 0)) continue;
    } else {
      if ((alloc.percent || 0) <= 0) continue;
    }
    // frac is 1 for stocks (we compute the allocated portion directly from shares)
    const frac = alloc.sourceType === "stock" ? 1 : alloc.percent / 100;
    let grossValue = 0, currentGross = 0, label = "", breakdownSub = "";

    if (alloc.sourceType === "sip") {
      const idx = sipItems.findIndex(s => String(s.id) === String(alloc.sourceId));
      if (idx >= 0) {
        const sipItem = sipItems[idx];
        currentGross = sipCurrentValues[idx] ?? 0;
        const isBank = sipItem.mode === "fd" || sipItem.mode === "rd";
        // For SIP-mode (non-bank) items, project FROM the current value forward
        // for goalYears. This is the only correct path for MF-linked SIPs (calc
        // has no NAV awareness) and avoids over-projection for SIPs whose
        // lumpsum was inflated by past extras. FD/RD already project correctly
        // from startDate so we keep sipNetValueAtYear for them.
        if (!isBank) {
          const goalMonths = Math.round(goalYears * 12);
          grossValue = projectFromCurrentValue(currentGross, sipItem.monthlySIP || 0, sipItem.returnRate || 0, goalMonths, sipItem.stepUp || 0);
        } else {
          const [sM, sY] = (sipItem.startDate || "0-2026").split("-").map(Number);
          const elapsed   = Math.max(0, (snapshotNow.getFullYear() - sY) * 12 + (snapshotNow.getMonth() - sM));
          grossValue   = sipNetValueAtYear(sipResults?.[idx], sipItem, (elapsed + Math.round(goalYears * 12)) / 12, constants);
        }
        label = sipItem.name;
        breakdownSub = `${alloc.percent}% of ${lakh(grossValue)}`;
      }
    } else if (alloc.sourceType === "holding") {
      const itm = holdingItems.find(h => String(h.id) === String(alloc.sourceId));
      if (itm) {
        grossValue   = holdingProjectedValue(itm, goalYears);
        currentGross = itm.amount || 0;
        label = itm.label;
        breakdownSub = `${alloc.percent}% of ${lakh(grossValue)}`;
      }
    } else if (alloc.sourceType === "epf") {
      label = "EPF / PF";
      const epfIdx = sipItems.findIndex(s => s.id === "__epf_auto__");
      if (epfIdx >= 0) {
        // Project EPF from today's lumpsum forward — same model as net worth
        // (rollover-anchored running total + future monthly contributions).
        const epfItem = sipItems[epfIdx];
        currentGross = sipCurrentValues[epfIdx] ?? pfCurrentValue ?? 0;
        const goalMonths = Math.round(goalYears * 12);
        grossValue   = projectFromCurrentValue(currentGross, epfItem.monthlySIP || 0, epfItem.returnRate || 0, goalMonths, epfItem.stepUp || 0);
      } else {
        grossValue   = pfCorpus  || 0;
        currentGross = pfCurrentValue ?? pfCorpus ?? 0;
      }
      breakdownSub = `${alloc.percent}% of ${lakh(grossValue)}`;
    } else if (alloc.sourceType === "nps") {
      label = "NPS";
      const npsIdx = sipItems.findIndex(s => s.id === "__nps_auto__");
      if (npsIdx >= 0) {
        // Project NPS from today's lumpsum forward — same model as net worth.
        const npsItem = sipItems[npsIdx];
        currentGross = sipCurrentValues[npsIdx] ?? npsCurrentValue ?? 0;
        const goalMonths = Math.round(goalYears * 12);
        grossValue   = projectFromCurrentValue(currentGross, npsItem.monthlySIP || 0, npsItem.returnRate || 0, goalMonths, npsItem.stepUp || 0);
      } else {
        grossValue   = npsCorpus || 0;
        currentGross = npsCurrentValue ?? npsCorpus ?? 0;
      }
      breakdownSub = `${alloc.percent}% of ${lakh(grossValue)}`;
    } else if (alloc.sourceType === "stock") {
      const precomp = stockAllocData[i];
      if (precomp) {
        const { rawGross, gain, isLTCG, hasCGTData, allocVal } = precomp;
        let cgTax = 0;
        if (hasCGTData) {
          cgTax = isLTCG
            ? gain * ltcgExemptionRatio * _ltcgRate
            : gain * _stcgRate;
        }
        grossValue   = rawGross - cgTax;
        currentGross = allocVal;
        label        = precomp.label;
        breakdownSub = `${alloc.shares} of ${precomp.st.units || 0} shares`;
      }
    } else if (alloc.sourceType === "gold") {
      const g = (goldItems || []).find(gl => String(gl.id) === String(alloc.sourceId));
      if (g) {
        const pricePerOz  = goldData?.pricePerOz ?? 0;
        const pricePerGram = pricePerOz > 0
          ? (pricePerOz / GOLD_TROY_TO_GRAM) * ((g.karat ?? 24) / 24) * GOLD_IMPORT_DUTY
          : 0;
        currentGross = (g.grams ?? 0) * pricePerGram;
        // Honour per-item growthRate if set (future-proof for when the gold
        // holdings UI gains a growth-rate input). Stocks already do this at L467.
        grossValue   = compoundGrowth(currentGross, g.growthRate ?? HOLDING_GROWTH.gold, goalYears);
        label        = g.label || `Gold ${g.karat ?? 24}kt`;
        breakdownSub = `${alloc.percent}% of ${lakh(grossValue)}`;
      }
    } else if (alloc.sourceType === "crypto") {
      const c = (cryptoItems || []).find(cr => String(cr.id) === String(alloc.sourceId));
      if (c) {
        const d = (cryptoPriceMap || {})[c.symbol];
        currentGross = d ? (d.priceINR ?? 0) * (c.units ?? 0) : 0;
        // Honour per-item growthRate if set — symmetric with stocks (L467) and gold (above).
        grossValue   = compoundGrowth(currentGross, c.growthRate ?? HOLDING_GROWTH.crypto, goalYears);
        label        = c.label || c.symbol;
        breakdownSub = `${alloc.percent}% of ${lakh(grossValue)}`;
      }
    }

    const contribution = grossValue * frac;
    // Skip entries where the source wasn't found (deleted) or contributes ₹0
    if (!label || contribution <= 0) continue;
    totalCovered   += contribution;
    currentCovered += currentGross * frac;
    breakdown.push({ label, breakdownSub, contribution, grossValue });
  }

  const percent      = targetAmount > 0 ? Math.min(100, (totalCovered   / targetAmount) * 100) : 0;
  const currentPct   = targetAmount > 0 ? Math.min(100, (currentCovered / targetAmount) * 100) : 0;
  const shortfall    = Math.max(0, targetAmount - totalCovered);
  const suggestedSIP = monthlyToClose(shortfall, goalYears, goal.returnRate ?? 10);
  return { targetAmount, goalYears, goalMonths, totalCovered, currentCovered, percent, currentPct, shortfall, breakdown, suggestedSIP };
}

// ── Inline pills (avoid importing from dashboard which doesn't export them) ──
const RemovePill = ({ onClick }) => {
  const [confirming, setConfirming] = useState(false);
  const timerRef = useRef(null);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  const startConfirm = e => {
    e.stopPropagation();
    clearTimeout(timerRef.current);
    setConfirming(true);
    timerRef.current = setTimeout(() => setConfirming(false), 3000);
  };
  const doDelete = e => {
    e.stopPropagation();
    clearTimeout(timerRef.current);
    onClick();
  };
  const cancel = () => { clearTimeout(timerRef.current); setConfirming(false); };

  return confirming ? (
    <button onClick={doDelete} onBlur={cancel} autoFocus
      style={{ background: "var(--accent-danger)", border: "none", borderRadius: "var(--radius-sm)", padding: "4px 8px", cursor: "pointer", color: "var(--button-text)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", lineHeight: 1 }}
    >Sure?</button>
  ) : (
    <button onClick={startConfirm}
      style={{ background: "transparent", border: "none", padding: "5px 6px", cursor: "pointer", color: "var(--accent-danger)", lineHeight: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}
    ><X size={14} /></button>
  );
};
const EditPill = ({ onClick, grad }) => (
  <button onClick={onClick} style={{ border: "none", borderRadius: "var(--radius-sm)", padding: "5px 8px", cursor: "pointer", color: "var(--button-text)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", lineHeight: 1, background: grad ?? "var(--accent-primary)", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Pencil size={14} /></button>
);

// ── Allocation Map — SVG connecting lines ─────────────────────────────────────
export function AllocationMapCard({ goals, sipItems, holdingItems, stockItems = [], onEditGoal }) {
  const containerRef = useRef(null);
  const sourceRefs   = useRef({});
  const goalRefs     = useRef({});
  const [lines, setLines] = useState([]);

  // Build deduplicated source list
  const sources = [];
  const seen    = new Set();
  sipItems.forEach(sip => {
    const k = `sip_${sip.id}`;
    if (!seen.has(k)) { sources.push({ key: k, type: "sip", id: sip.id, label: sip.name }); seen.add(k); }
  });
  holdingItems.forEach(h => {
    const k = `holding_${h.id}`;
    if (!seen.has(k)) { sources.push({ key: k, type: "holding", id: h.id, label: h.label }); seen.add(k); }
  });
  (stockItems || []).forEach(st => {
    const k = `stock_${st.id}`;
    if (!seen.has(k)) { sources.push({ key: k, type: "stock", id: st.id, label: st.name || st.symbol }); seen.add(k); }
  });

  // Measure DOM positions and compute bezier lines
  const recalcLines = useRef(null);
  recalcLines.current = () => {
    if (!containerRef.current) return;
    const cRect    = containerRef.current.getBoundingClientRect();
    const newLines = [];
    goals.forEach((goal, gi) => {
      const color = GOAL_COLORS[gi % GOAL_COLORS.length];
      (goal.allocations || []).forEach(alloc => {
        // Skip empty allocations
        const isEmpty = alloc.sourceType === "stock" ? !(alloc.shares > 0) : !((alloc.percent || 0) > 0);
        if (isEmpty) return;
        const srcKey = alloc.sourceType === "epf" ? "sip___epf_auto__"
                     : alloc.sourceType === "nps" ? "sip___nps_auto__"
                     : `${alloc.sourceType}_${alloc.sourceId}`;
        const srcEl  = sourceRefs.current[srcKey];
        const goalEl = goalRefs.current[goal.id];
        if (!srcEl || !goalEl) return;
        const sR = srcEl.getBoundingClientRect();
        const gR = goalEl.getBoundingClientRect();
        // For stocks derive a visual % from shares / total for line thickness
        const stockSrc = alloc.sourceType === "stock"
          ? (stockItems || []).find(s => String(s.id) === String(alloc.sourceId))
          : null;
        const visualPct = alloc.sourceType === "stock"
          ? Math.round(((alloc.shares || 0) / Math.max(1, stockSrc?.units || 1)) * 100)
          : alloc.percent;
        const hoverLabel = alloc.sourceType === "stock"
          ? `${alloc.shares} sh`
          : `${alloc.percent}%`;
        newLines.push({
          x1: sR.right - cRect.left,  y1: sR.top + sR.height / 2 - cRect.top,
          x2: gR.left  - cRect.left,  y2: gR.top + gR.height / 2 - cRect.top,
          percent: visualPct, hoverLabel, color,
        });
      });
    });
    // Avoid infinite re-render: only update state when positions actually changed
    setLines(prev => {
      const sig = l => `${Math.round(l.x1)},${Math.round(l.y1)},${Math.round(l.x2)},${Math.round(l.y2)},${l.percent},${l.color}`;
      return JSON.stringify(newLines.map(sig)) === JSON.stringify(prev.map(sig)) ? prev : newLines;
    });
  };

  // Re-run on data changes
  useLayoutEffect(() => { recalcLines.current(); }, [goals, sipItems, holdingItems, stockItems]);

  // Re-run on any resize of the container (covers window resize, sidebar collapse, etc.)
  useLayoutEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(() => recalcLines.current());
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  const [hoveredLine, setHoveredLine] = useState(null);
  const hover   = useCallback(i => setHoveredLine(i), []);
  const unhover = useCallback(() => setHoveredLine(null), []);

  if (!goals.length) return null;

  return (
    <Card style={{ marginBottom: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
        <span style={{ width: 3, height: 20, background: "var(--accent-primary)", borderRadius: "var(--radius-sm)", flexShrink: 0, display: "inline-block" }} />
        <div>
          <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)" }}>Goal Allocation Map</div>
          <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 1 }}>Your sources linked to each goal — hover a line to see allocation %</div>
        </div>
      </div>

      <div ref={containerRef} style={{ position: "relative" }}>
        {/* Two-column layout — SVG is rendered after this so it sits on top */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "stretch" }}>
          {/* Sources column */}
          <div style={{ width: "38%", flexShrink: 0, display: "flex", flexDirection: "column", padding: "4px 0" }}>
            <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 10 }}>Sources</div>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
              {sources.length === 0 && (
                <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Add SIPs or holdings to link</div>
              )}
              {sources.map(src => (
                <div key={src.key} ref={el => sourceRefs.current[src.key] = el}
                  style={{ background: "var(--chip-bg)", border: "1.5px solid var(--input-border)", borderRadius: "var(--radius-md)", padding: "7px 10px", fontSize: "var(--fs-subtext)", color: "var(--text-secondary)", fontWeight: "var(--fw-bold)", display: "flex", alignItems: "center" }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{src.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Goals column — items spread to match the full height of the sources stack */}
          <div style={{ width: "38%", flexShrink: 0, display: "flex", flexDirection: "column", padding: "4px 0" }}>
            <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 10, textAlign: "right" }}>Goals</div>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              {goals.map((goal, gi) => {
                const col = GOAL_COLORS[gi % GOAL_COLORS.length];
                return (
                  <div key={goal.id} ref={el => goalRefs.current[goal.id] = el}
                    onClick={() => onEditGoal(goal)}
                    style={{ background: col + "18", border: `1.5px solid ${col}44`, borderRadius: "var(--radius-md)", padding: "7px 10px", fontSize: "var(--fs-subtext)", color: "var(--text-primary)", fontWeight: "var(--fw-bold)", display: "flex", alignItems: "center", cursor: "pointer", justifyContent: "flex-end" }}>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{goal.name}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* SVG overlay — rendered after columns so it's on top in stacking order */}
        <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", zIndex: 1 }}>
          {lines.map((l, i) => {
            const cx      = Math.abs(l.x2 - l.x1) * 0.42;
            const d       = `M ${l.x1},${l.y1} C ${l.x1+cx},${l.y1} ${l.x2-cx},${l.y2} ${l.x2},${l.y2}`;
            const mx      = (l.x1 + l.x2) / 2;
            const my      = (l.y1 + l.y2) / 2;
            const sw      = Math.max(1.5, l.percent / 25 + 1.5);
            const active  = hoveredLine === i;
            return (
              <g key={i}>
                {/* Visible path — no pointer events */}
                <path d={d} stroke={l.color} strokeWidth={sw} fill="none"
                  opacity={active ? 0.9 : 0.5} style={{ pointerEvents: "none", transition: "opacity 0.15s" }} />
                {/* Invisible wide hit area */}
                <path d={d} stroke="transparent" strokeWidth={16} fill="none"
                  style={{ cursor: "pointer" }}
                  onMouseEnter={() => hover(i)}
                  onMouseLeave={unhover}
                  onTouchStart={e => { e.preventDefault(); hover(i); }}
                  onTouchEnd={unhover}
                />
                {/* % label pill — only when hovered / touched */}
                {active && (
                  <>
                    <rect x={mx - 20} y={my - 11} width={40} height={20} rx={5}
                      fill={l.color + "30"} stroke={l.color + "60"} strokeWidth={1}
                      style={{ pointerEvents: "none" }} />
                    <text x={mx} y={my + 4} textAnchor="middle" fill={l.color}
                      fontSize="11" fontWeight="800"
                      style={{ userSelect: "none", pointerEvents: "none" }}>
                      {l.hoverLabel}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </Card>
  );
}

// ── Goal summary card (dashboard tile) ───────────────────────────────────────
function GoalCard({ goal, progress, goalColor, onEdit, onRemove, isMobile }) {
  const { targetAmount, goalYears, goalMonths, totalCovered, currentCovered, percent, currentPct, shortfall, suggestedSIP } = progress;
  const remYrs = Math.floor(goalMonths / 12);
  const remMos = goalMonths % 12;
  const timeLabel = remMos > 0 ? `${remYrs}yr ${remMos}mo` : `${remYrs}yr`;

  if (!isMobile) {
    // Desktop: horizontal list-row layout
    return (
      <Card style={{ boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {/* Accent bar */}
          <span style={{ width: 3, alignSelf: "stretch", background: `linear-gradient(135deg, ${goalColor}, ${goalColor}cc)`, borderRadius: "var(--radius-sm)", flexShrink: 0 }} />

          {/* Name + badge */}
          <div style={{ flex: "0 0 170px", minWidth: 0 }}>
            <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{goal.name}</div>
            <span style={{ background: goalColor + "22", color: goalColor, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 7px", borderRadius: "var(--radius-md)", display: "inline-block", marginTop: 3 }}>
              {goal.type === "retirement" ? "RETIREMENT" : `TARGET · ${timeLabel}`}
            </span>
            {goal.type === "retirement" && (
              <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 2 }}>{cur(goal.monthlyIncome)}/mo · {goal.retirementYears}y ret.</div>
            )}
          </div>

          {/* Target amount */}
          <div style={{ flex: "0 0 110px", borderLeft: "1px solid var(--card-border)", paddingLeft: 14 }}>
            <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 3 }}>
              {goal.type === "retirement" ? "Corpus Needed" : "Target Amount"}
            </div>
            <div style={{ color: goalColor, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-heading)", lineHeight: 1 }}>{lakh(targetAmount)}</div>
          </div>

          {/* Progress bar — takes all remaining space */}
          <div style={{ flex: 1, minWidth: 0, borderLeft: "1px solid var(--card-border)", paddingLeft: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
              <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>Goal progress <span style={{ color: goalColor, fontWeight: "var(--fw-bold)" }}>{currentPct.toFixed(1)}%</span></span>
              <span style={{ color: goalColor, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)" }}>{percent.toFixed(1)}% projected</span>
            </div>
            <div style={{ height: 7, borderRadius: "var(--radius-sm)", background: "var(--chip-bg)", overflow: "hidden", position: "relative" }}>
              <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.min(100, percent)}%`, background: `linear-gradient(90deg, ${goalColor}33, ${goalColor}55)`, borderRadius: "var(--radius-sm)", transition: "width 0.4s ease" }} />
              <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.min(100, currentPct)}%`, background: `linear-gradient(90deg, ${goalColor}aa, ${goalColor})`, borderRadius: "var(--radius-sm)", transition: "width 0.4s ease" }} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 3 }}>
              <span style={{ fontSize: "var(--fs-subtext)" }}>
                <span style={{ color: goalColor, fontWeight: "var(--fw-bold)" }}>{lakh(currentCovered)}</span>
                <span style={{ color: "var(--text-muted)" }}> today · </span>
                <span style={{ color: goalColor + "99" }}>{lakh(totalCovered)}</span>
                <span style={{ color: "var(--text-muted)" }}> proj</span>
              </span>
              <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>{lakh(targetAmount)}</span>
            </div>
          </div>

          {/* Status pill */}
          <div style={{ flex: "0 0 148px", borderLeft: "1px solid var(--card-border)", paddingLeft: 14 }}>
            {shortfall > 0 ? (
              <div style={{ background: "rgba(244,63,94,0.07)", border: "1px solid rgba(244,63,94,0.25)", borderRadius: "var(--radius-md)", padding: "7px 10px" }}>
                <div style={{ color: "var(--accent-danger)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>Gap: {lakh(shortfall)}</div>
                {suggestedSIP > 0 && <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 2 }}>~{cur(suggestedSIP)}/mo SIP</div>}
              </div>
            ) : (
              <div style={{ background: "rgba(16,185,129,0.07)", border: "1px solid rgba(16,185,129,0.25)", borderRadius: "var(--radius-md)", padding: "7px 10px", display: "flex", alignItems: "center", gap: 6 }}>
                <CheckCircle2 size={13} color="var(--color-green)" style={{ flexShrink: 0 }} />
                <div style={{ color: "var(--color-green)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>Fully on track</div>
              </div>
            )}
          </div>

          {/* Actions */}
          <div style={{ flexShrink: 0, display: "flex", gap: 5 }}>
            <EditPill onClick={onEdit} grad={`linear-gradient(135deg, ${goalColor}, ${goalColor}cc)`} />
            <RemovePill onClick={onRemove} />
          </div>
        </div>
      </Card>
    );
  }

  // Mobile: vertical card layout
  return (
    <Card style={{ boxSizing: "border-box" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 12, gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <span style={{ width: 3, height: 20, background: `linear-gradient(135deg, ${goalColor}, ${goalColor}cc)`, borderRadius: "var(--radius-sm)", flexShrink: 0, display: "inline-block" }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{goal.name}</div>
            <span style={{ background: goalColor + "22", color: goalColor, fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", padding: "1px 7px", borderRadius: "var(--radius-md)", display: "inline-block", marginTop: 2 }}>
              {goal.type === "retirement" ? "RETIREMENT" : `TARGET · ${timeLabel}`}
            </span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 5, flexShrink: 0 }}>
          <EditPill onClick={onEdit} grad={`linear-gradient(135deg, ${goalColor}, ${goalColor}cc)`} />
          <RemovePill onClick={onRemove} />
        </div>
      </div>

      {/* Target amount */}
      <div style={{ marginBottom: 10 }}>
        <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 }}>
          {goal.type === "retirement" ? "Required Corpus" : "Target Amount"}
        </div>
        <div style={{ color: goalColor, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)", lineHeight: 1 }}>{lakh(targetAmount)}</div>
        {goal.type === "retirement" && (
          <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginTop: 3 }}>
            {cur(goal.monthlyIncome)}/mo · {goal.retirementYears} yrs in retirement
          </div>
        )}
      </div>

      {/* Progress bar */}
      <div style={{ marginBottom: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
          <span style={{ color: "var(--text-secondary)", fontSize: "var(--fs-subtext)" }}>Goal progress <span style={{ color: goalColor, fontWeight: "var(--fw-bold)" }}>{currentPct.toFixed(1)}%</span></span>
          <span style={{ color: goalColor, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)" }}>{percent.toFixed(1)}% projected</span>
        </div>
        <div style={{ height: 8, borderRadius: "var(--radius-sm)", background: "var(--chip-bg)", overflow: "hidden", position: "relative" }}>
          <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.min(100, percent)}%`, background: `linear-gradient(90deg, ${goalColor}33, ${goalColor}55)`, borderRadius: "var(--radius-sm)", transition: "width 0.4s ease" }} />
          <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.min(100, currentPct)}%`, background: `linear-gradient(90deg, ${goalColor}aa, ${goalColor})`, borderRadius: "var(--radius-sm)", transition: "width 0.4s ease" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 3 }}>
          <span style={{ fontSize: "var(--fs-subtext)" }}>
            <span style={{ color: goalColor, fontWeight: "var(--fw-bold)" }}>{lakh(currentCovered)}</span>
            <span style={{ color: "var(--text-muted)" }}> today · </span>
            <span style={{ color: goalColor + "99" }}>{lakh(totalCovered)}</span>
            <span style={{ color: "var(--text-muted)" }}> projected</span>
          </span>
          <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>{lakh(targetAmount)}</span>
        </div>
      </div>

      {/* Shortfall or ✓ */}
      {shortfall > 0 ? (
        <div style={{ background: "rgba(244,63,94,0.07)", border: "1px solid rgba(244,63,94,0.25)", borderRadius: "var(--radius-md)", padding: "8px 10px" }}>
          <div style={{ color: "var(--accent-danger)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 2 }}>Shortfall: {lakh(shortfall)}</div>
          {suggestedSIP > 0 && (
            <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Add ~{cur(suggestedSIP)}/mo SIP to close gap</div>
          )}
        </div>
      ) : (
        <div style={{ background: "rgba(16,185,129,0.07)", border: "1px solid rgba(16,185,129,0.25)", borderRadius: "var(--radius-md)", padding: "8px 10px", display: "flex", alignItems: "center", gap: 6 }}>
          <CheckCircle2 size={13} color="var(--color-green)" style={{ flexShrink: 0 }} />
          <div style={{ color: "var(--color-green)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>Fully on track</div>
        </div>
      )}
    </Card>
  );
}

// ── Goal form modal (add / edit) ──────────────────────────────────────────────
const GOAL_DATE_MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const formatGoalDate = d => {
  if (!d) return "—";
  const [y, m] = d.split("-").map(Number);
  return `${GOAL_DATE_MONTHS[m] ?? ""} ${y}`;
};

function GoalFormModal({ initialGoal, allGoals = [], sipItems, sipResults, holdingItems, stockItems = [], stockPriceMap = {}, pfCorpus, npsCorpus, pfCurrentValue, npsCurrentValue, sipCurrentValues = [], goldItems = [], goldData = null, cryptoItems = [], cryptoPriceMap = {}, snapshotNow = new Date(), onSave, onClose }) {
  const [goal, setGoal] = useState(() => {
    if (initialGoal) return { ...initialGoal };
    const n = new Date();
    const addYM = (yrs, mos = 0) => {
      const d = new Date(n.getFullYear(), n.getMonth() + yrs * 12 + mos);
      return `${d.getFullYear()}-${d.getMonth()}`;
    };
    return { ...DEFAULT_GOAL, id: Date.now(), targetDate: addYM(10), retirementDate: addYM(25) };
  });
  const upd = k => v => setGoal(p => ({ ...p, [k]: v }));
  const MODAL_ACC = "var(--color-green)";

  // ── Date ↔ duration helpers ──────────────────────────────────────────────
  const modalNow = new Date();
  const modalNowM = modalNow.getFullYear() * 12 + modalNow.getMonth();
  const remOf = dateStr => {
    if (!dateStr) return 12;
    const [y, m] = dateStr.split("-").map(Number);
    return Math.max(1, y * 12 + m - modalNowM);
  };
  const setDuration = (field, years, months) => {
    const total = Math.max(1, years * 12 + months);
    const d = new Date(modalNow.getFullYear(), modalNow.getMonth() + total);
    upd(field)(`${d.getFullYear()}-${d.getMonth()}`);
  };

  // Build source list for allocation UI
  // EPF and NPS are represented exclusively via their SIP items (__epf_auto__ / __nps_auto__)
  // Gold and crypto are included as manual-only sources (excluded from auto-allocation)
  const sources = [
    ...sipItems.map(s => ({ key: `sip_${s.id}`,     type: "sip",     id: s.id, label: s.name })),
    ...holdingItems.map(h  => ({ key: `holding_${h.id}`, type: "holding", id: h.id, label: h.label })),
    ...(stockItems  || []).map(st => ({ key: `stock_${st.id}`,  type: "stock",  id: st.id,  label: st.name || st.symbol, purchaseDate: st.purchaseDate || null })),
    ...(goldItems   || []).map(g  => ({ key: `gold_${g.id}`,    type: "gold",   id: g.id,   label: g.label || `Gold ${g.karat ?? 24}kt` })),
    ...(cryptoItems || []).map(c  => ({ key: `crypto_${c.id}`,  type: "crypto", id: c.id,   label: c.label || c.symbol })),
  ];

  // ── Percent-based helpers (SIP / holding / EPF / NPS) ────────────────────
  const usedElsewhere = (type, id) => {
    const sid = id ?? type;
    return allGoals
      .filter(g => g.id !== goal.id)
      .reduce((sum, g) => {
        const found = (g.allocations || []).find(a =>
          a.sourceType === type && String(a.sourceId ?? a.sourceType) === String(sid)
        );
        return sum + (found?.percent || 0);
      }, 0);
  };

  const getAllocPct = (type, id) => {
    const sid = id ?? type;
    return (goal.allocations || []).find(a =>
      a.sourceType === type && String(a.sourceId ?? a.sourceType) === String(sid)
    )?.percent ?? 0;
  };

  const setAllocPct = (type, id, rawPct) => {
    const sid      = id ?? type;
    const maxAvail = Math.max(0, 100 - usedElsewhere(type, id));
    const capped   = Math.max(0, Math.min(Math.round(rawPct), maxAvail));
    setGoal(p => {
      const rest = (p.allocations || []).filter(a =>
        !(a.sourceType === type && String(a.sourceId ?? a.sourceType) === String(sid))
      );
      if (capped === 0) return { ...p, allocations: rest };
      return { ...p, allocations: [...rest, { sourceType: type, sourceId: id, percent: capped }] };
    });
  };

  // ── Share-based helpers (stocks only) ─────────────────────────────────────
  const sharesUsedElsewhere = (stockId) =>
    allGoals
      .filter(g => g.id !== goal.id)
      .reduce((sum, g) => {
        const found = (g.allocations || []).find(a =>
          a.sourceType === "stock" && String(a.sourceId) === String(stockId)
        );
        return sum + (found?.shares || 0);
      }, 0);

  const getAllocShares = (stockId) =>
    (goal.allocations || []).find(a =>
      a.sourceType === "stock" && String(a.sourceId) === String(stockId)
    )?.shares ?? 0;

  const setAllocShares = (stockId, rawShares) => {
    const stock     = (stockItems || []).find(s => String(s.id) === String(stockId));
    const totalSh   = stock?.units || 0;
    const usedOther = sharesUsedElsewhere(stockId);
    const maxAvail  = Math.max(0, totalSh - usedOther);
    const capped    = Math.max(0, Math.min(Math.floor(Number(rawShares) || 0), maxAvail));
    setGoal(p => {
      const rest = (p.allocations || []).filter(a =>
        !(a.sourceType === "stock" && String(a.sourceId) === String(stockId))
      );
      if (capped === 0) return { ...p, allocations: rest };
      return { ...p, allocations: [...rest, { sourceType: "stock", sourceId: stockId, shares: capped }] };
    });
  };

  const progress = computeGoalProgress(goal, sipItems, sipResults || [], holdingItems, stockItems, stockPriceMap, pfCorpus, npsCorpus, pfCurrentValue, npsCurrentValue, sipCurrentValues, goldItems, goldData, cryptoItems, cryptoPriceMap, {}, snapshotNow);

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div style={{ background: "var(--card-bg)", borderRadius: "var(--radius-lg)", width: "100%", maxWidth: 560, maxHeight: "90vh", overflowY: "auto", padding: "24px 24px 28px", position: "relative" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <div style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-heading)" }}>
            {initialGoal ? "Edit Goal" : "Add Goal"}
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "var(--fs-display)", lineHeight: 1, padding: 4 }}><X size={18} /></button>
        </div>

        {/* Goal name */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: "block", color: "var(--text-secondary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", marginBottom: 5, letterSpacing: 0.5, textTransform: "uppercase" }}>Goal Name</label>
          <input
            type="text"
            value={goal.name}
            onChange={e => upd("name")(e.target.value)}
            placeholder="e.g. House Down Payment, Kids College, Retire at 55"
            style={{ width: "100%", background: "var(--input-bg)", border: `1.5px solid ${MODAL_ACC}55`, borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", padding: "10px 12px", outline: "none", boxSizing: "border-box", marginBottom: 0 }}
          />
        </div>

        {/* Type selector */}
        <div style={{ display: "flex", gap: 8, marginBottom: 20, marginTop: 4 }}>
          {[{ v: "target", label: "Target Amount" }, { v: "retirement", label: "Retirement Income" }].map(t => (
            <button key={t.v} onClick={() => upd("type")(t.v)}
              style={{ flex: 1, padding: "10px 8px", borderRadius: "var(--radius-md)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: "pointer", border: `1.5px solid ${goal.type === t.v ? MODAL_ACC : "var(--input-border)"}`, background: goal.type === t.v ? MODAL_ACC : "var(--chip-bg)", color: goal.type === t.v ? "var(--button-text)" : "var(--text-secondary)" }}>
              {t.label}
            </button>
          ))}
        </div>

        {/* Goal-specific parameters */}
        {goal.type === "target" ? (
          <>
            <Input label="Target Amount (₹)" value={goal.targetAmount} onChange={upd("targetAmount")} accent={MODAL_ACC} />
            {(() => {
              const rem = remOf(goal.targetDate);
              const tYrs = Math.floor(rem / 12), tMos = rem % 12;
              return (
                <>
                  <Slider label="Years to Goal" value={tYrs} onChange={v => setDuration("targetDate", v, tMos)} min={0} max={40} step={1} suffix=" yr" accent={MODAL_ACC} />
                  <Slider label="Additional Months" value={tMos} onChange={v => setDuration("targetDate", tYrs, v)} min={0} max={11} step={1} suffix=" mo" accent={MODAL_ACC} />
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginBottom: 12, marginTop: -4 }}>
                    Target date: <span style={{ color: MODAL_ACC, fontWeight: "var(--fw-bold)" }}>{formatGoalDate(goal.targetDate)}</span>
                  </div>
                </>
              );
            })()}
            <Slider label="Assumed Return (for shortfall SIP estimate)" value={goal.returnRate} onChange={upd("returnRate")} min={1} max={20} step={0.5} suffix="%" accent={MODAL_ACC} />
          </>
        ) : (
          <>
            <Input label="Monthly Income Needed (₹ in today's ₹)" value={goal.monthlyIncome} onChange={upd("monthlyIncome")} accent={MODAL_ACC} />
            {(() => {
              const rem = remOf(goal.retirementDate);
              const rYrs = Math.floor(rem / 12), rMos = rem % 12;
              return (
                <>
                  <Slider label="Years to Retirement" value={rYrs} onChange={v => setDuration("retirementDate", v, rMos)} min={0} max={40} step={1} suffix=" yr" accent={MODAL_ACC} />
                  <Slider label="Additional Months" value={rMos} onChange={v => setDuration("retirementDate", rYrs, v)} min={0} max={11} step={1} suffix=" mo" accent={MODAL_ACC} />
                  <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginBottom: 12, marginTop: -4 }}>
                    Retirement date: <span style={{ color: MODAL_ACC, fontWeight: "var(--fw-bold)" }}>{formatGoalDate(goal.retirementDate)}</span>
                  </div>
                </>
              );
            })()}
            <Slider label="Years in Retirement (withdrawal phase)" value={goal.retirementYears} onChange={upd("retirementYears")} min={5} max={50} step={1} suffix=" yrs" accent={MODAL_ACC} />
            <Slider label="Expected Return During Retirement" value={goal.returnRate} onChange={upd("returnRate")} min={1} max={20} step={0.5} suffix="%" accent={MODAL_ACC} />
            <Slider label="Withdrawal Step-up / Inflation % per Year" value={goal.inflationRate} onChange={upd("inflationRate")} min={1} max={15} step={0.5} suffix="%" accent={MODAL_ACC} />
            <div style={{ background: "rgba(16,185,129,0.06)", border: "1px solid rgba(16,185,129,0.2)", borderRadius: "var(--radius-md)", padding: "10px 13px", marginBottom: 8 }}>
              <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Required corpus: </span>
              <b style={{ color: MODAL_ACC, fontSize: "var(--fs-text)" }}>{lakh(requiredRetirementCorpus(goal))}</b>
              {(() => {
                const yrsToRet = remOf(goal.retirementDate) / 12;
                return (
                  <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginLeft: 6 }}>
                    to sustain {cur(compoundGrowth(goal.monthlyIncome || 0, goal.inflationRate || 6, yrsToRet))}/mo at retirement
                    &nbsp;(today's {cur(goal.monthlyIncome)}/mo inflated {Math.round(yrsToRet)} yrs @ {goal.inflationRate||6}%)
                    &nbsp;for {goal.retirementYears} yrs
                  </span>
                );
              })()}
            </div>
          </>
        )}

        {/* Source allocations */}
        <div style={{ borderTop: "1px solid var(--row-border)", marginTop: 16, paddingTop: 16 }}>
          <div style={{ color: "var(--text-secondary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", marginBottom: 6 }}>Link Sources</div>
          <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", marginBottom: 12 }}>
            Set what % of each source is directed toward this goal. Stocks are allocated by number of shares. Gold and crypto use live prices where available.
          </div>

          {sources.length === 0 ? (
            <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", padding: "8px 0" }}>
              Add SIPs or holdings to the dashboard first.
            </div>
          ) : sources.map(src => {
            if (src.type === "stock") {
              // ── Share-based stock allocation ──────────────────────────────
              const stock      = (stockItems || []).find(s => String(s.id) === String(src.id));
              const totalSh    = stock?.units || 0;
              const usedOther  = sharesUsedElsewhere(src.id);
              const maxAvail   = Math.max(0, totalSh - usedOther);
              const allocSh    = getAllocShares(src.id);
              const overCap    = usedOther >= totalSh;
              return (
                <div key={src.key}
                  style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 9, padding: "9px 11px", background: allocSh > 0 ? "rgba(var(--color-orange-alt-rgb),0.07)" : "var(--chip-bg)", borderRadius: "var(--radius-md)", border: `1px solid ${allocSh > 0 ? "rgba(var(--color-orange-alt-rgb),0.25)" : "var(--input-border)"}` }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-primary)", fontWeight: "var(--fw-bold)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{src.label}</div>
                    <div style={{ fontSize: "var(--fs-subtext)", color: overCap ? "var(--accent-danger)" : "var(--text-muted)", marginTop: 1 }}>
                      {src.purchaseDate && (() => { const [y, m] = src.purchaseDate.split("-"); return ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+m-1] + " " + y + " · "; })()}
                      {usedOther > 0
                        ? `${usedOther} sh used in other goals · ${maxAvail} sh available`
                        : `${totalSh} shares total`}
                    </div>
                  </div>
                  <input type="range" min={0} max={maxAvail} step={1} value={allocSh}
                    disabled={overCap}
                    onChange={e => setAllocShares(src.id, Number(e.target.value))}
                    style={{ width: 72, accentColor: "var(--color-orange-alt)", flexShrink: 0, opacity: overCap ? 0.4 : 1 }} />
                  <div style={{ display: "flex", alignItems: "center", gap: 3, flexShrink: 0 }}>
                    <input type="text" inputMode="numeric" value={allocSh || ""} placeholder="0"
                      disabled={overCap}
                      onChange={e => { const v = e.target.value.replace(/[^0-9]/g, ""); setAllocShares(src.id, v === "" ? 0 : Number(v)); }}
                      style={{ width: 52, background: "var(--input-bg)", border: "1px solid var(--input-border)", borderRadius: "var(--radius-sm)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", padding: "4px 6px", textAlign: "right", outline: "none", opacity: overCap ? 0.4 : 1 }} />
                    <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>sh</span>
                  </div>
                </div>
              );
            }

            // ── Percent-based allocation (SIP / holding / EPF / NPS) ─────────
            const pct      = getAllocPct(src.type, src.id);
            const used     = usedElsewhere(src.type, src.id);
            const maxAvail = Math.max(0, 100 - used);
            const overCap  = used >= 100;
            return (
              <div key={src.key}
                style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 9, padding: "9px 11px", background: pct > 0 ? "rgba(16,185,129,0.08)" : "var(--chip-bg)", borderRadius: "var(--radius-md)", border: `1px solid ${pct > 0 ? "rgba(16,185,129,0.3)" : "var(--input-border)"}` }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-primary)", fontWeight: "var(--fw-bold)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{src.label}</div>
                  {used > 0 && (
                    <div style={{ fontSize: "var(--fs-subtext)", color: overCap ? "var(--accent-danger)" : "var(--text-muted)", marginTop: 1 }}>
                      {used}% used in other goals · {maxAvail}% available
                    </div>
                  )}
                </div>
                <input type="range" min={0} max={maxAvail} step={1} value={pct}
                  disabled={overCap}
                  onChange={e => setAllocPct(src.type, src.id, Number(e.target.value))}
                  style={{ width: 72, accentColor: MODAL_ACC, flexShrink: 0, opacity: overCap ? 0.4 : 1 }} />
                <div style={{ display: "flex", alignItems: "center", gap: 3, flexShrink: 0 }}>
                  <input type="text" inputMode="numeric" value={pct || ""} placeholder="0"
                    disabled={overCap}
                    onChange={e => { const v = e.target.value.replace(/[^0-9]/g, ""); setAllocPct(src.type, src.id, v === "" ? 0 : Number(v)); }}
                    style={{ width: 52, background: "var(--input-bg)", border: "1px solid var(--input-border)", borderRadius: "var(--radius-sm)", color: "var(--text-primary)", fontSize: "var(--fs-subtext)", padding: "4px 6px", textAlign: "right", outline: "none", opacity: overCap ? 0.4 : 1 }} />
                  <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>%</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Live progress preview */}
        <div style={{ background: "var(--card-bg-subtle)", border: "1px solid var(--input-border)", borderRadius: "var(--radius-md)", padding: "14px 16px", marginTop: 16 }}>
          <div style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 12 }}>Progress Preview</div>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
            <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Target</span>
            <span style={{ color: "var(--text-primary)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)" }}>{lakh(progress.targetAmount)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
            <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Today's value</span>
            <span style={{ color: MODAL_ACC, fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)" }}>{lakh(progress.currentCovered)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
            <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)" }}>Projected at goal year (tax-adjusted)</span>
            <span style={{ color: MODAL_ACC + "aa", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subtext)" }}>{lakh(progress.totalCovered)}</span>
          </div>
          <div style={{ height: 8, borderRadius: "var(--radius-sm)", background: "var(--chip-bg)", overflow: "hidden", marginBottom: 6, position: "relative" }}>
            {/* Dim layer — projected */}
            <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.min(100, progress.percent)}%`, background: `linear-gradient(90deg, ${MODAL_ACC}33, ${MODAL_ACC}55)`, borderRadius: "var(--radius-sm)", transition: "width 0.3s ease" }} />
            {/* Bright layer — today */}
            <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.min(100, progress.currentPct)}%`, background: `linear-gradient(90deg, ${MODAL_ACC}aa, ${MODAL_ACC})`, borderRadius: "var(--radius-sm)", transition: "width 0.3s ease" }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
            <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>{progress.currentPct.toFixed(1)}% today · {progress.percent.toFixed(1)}% projected</span>
            {progress.shortfall > 0 ? (
              <span style={{ color: "var(--accent-danger)", fontSize: "var(--fs-subtext)" }}>{lakh(progress.shortfall)} short · ~{cur(progress.suggestedSIP)}/mo SIP to close</span>
            ) : progress.totalCovered > 0 ? (
              <span style={{ color: "var(--accent-primary)", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)" }}>Fully funded</span>
            ) : null}
          </div>

          {/* Per-source breakdown */}
          {progress.breakdown.length > 0 && (
            <div style={{ marginTop: 10, borderTop: "1px solid var(--row-border)", paddingTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
              {progress.breakdown.map((b, i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--fs-subtext)", color: "var(--text-muted)" }}>
                  <span>{b.label} ({b.breakdownSub})</span>
                  <span style={{ color: MODAL_ACC, fontWeight: "var(--fw-bold)" }}>{lakh(b.contribution)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Save */}
        <button
          onClick={() => { if (goal.name.trim()) onSave(goal); }}
          disabled={!goal.name.trim()}
          style={{ marginTop: 20, width: "100%", padding: "13px", borderRadius: "var(--radius-md)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: goal.name.trim() ? "pointer" : "not-allowed", border: "none", background: goal.name.trim() ? MODAL_ACC : "var(--chip-bg)", color: goal.name.trim() ? "var(--button-text)" : "var(--text-muted)" }}>
          {initialGoal ? "Save Changes" : "Add Goal"}
        </button>
      </div>
    </div>
  );
}

// ── Priority reorder modal — shown before running auto-allocation ─────────────
function PriorityModal({ goals, onConfirm, onClose }) {
  const { urgencyOrder, goalMeta } = useMemo(() => {
    const now  = new Date();
    const nowM = now.getFullYear() * 12 + now.getMonth();
    const withMeta = goals.map(g => {
      const isRetirement = g.type === "retirement";
      const dateStr = isRetirement ? g.retirementDate : g.targetDate;
      let yearsAway = 10;
      if (dateStr) {
        const [y, m] = dateStr.split("-").map(Number);
        yearsAway = Math.max(0.5, (y * 12 + m - nowM) / 12);
      }
      return { g, isRetirement, yearsAway };
    });
    const sorted = [...withMeta].sort((a, b) => {
      if (a.isRetirement !== b.isRetirement) return a.isRetirement ? 1 : -1;
      return a.yearsAway - b.yearsAway;
    });
    const meta = {};
    withMeta.forEach(({ g, isRetirement, yearsAway }) => { meta[g.id] = { isRetirement, yearsAway }; });
    return { urgencyOrder: sorted.map(({ g }) => g.id), goalMeta: meta };
  }, [goals]);

  const [orderedIds, setOrderedIds] = useState(() => urgencyOrder);

  const orderedGoals = orderedIds.map(id => goals.find(g => g.id === id)).filter(Boolean);
  const isDefaultOrder = orderedIds.join() === urgencyOrder.join();

  const moveUp   = i => { if (i === 0) return; const n = [...orderedIds]; [n[i-1], n[i]] = [n[i], n[i-1]]; setOrderedIds(n); };
  const moveDown = i => { if (i === orderedIds.length - 1) return; const n = [...orderedIds]; [n[i], n[i+1]] = [n[i+1], n[i]]; setOrderedIds(n); };

  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", backdropFilter: "blur(3px)", zIndex: 1000 }} />
      <div style={{
        position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)",
        width: "min(460px, 94vw)", background: "var(--card-bg)",
        border: "1px solid var(--card-border)", borderRadius: "var(--radius-lg)",
        padding: "20px 20px 16px", zIndex: 1001,
        display: "flex", flexDirection: "column", gap: 14,
        maxHeight: "85vh", overflow: "hidden",
      }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
          <div>
            <div style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)", color: "var(--text-primary)" }}>Set Allocation Priority</div>
            <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginTop: 3, lineHeight: 1.5 }}>
              Goal #1 gets first pick of sources. Default order is urgency (nearest deadline first).
            </div>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", padding: 4, color: "var(--text-muted)", flexShrink: 0 }}>
            <X size={18} />
          </button>
        </div>

        {/* Reorderable goal list */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6, overflowY: "auto" }}>
          {orderedGoals.map((g, i) => {
            const meta      = goalMeta[g.id] || {};
            const yr        = meta.yearsAway;
            const timeLabel = meta.isRetirement ? "Retirement"
              : yr == null   ? ""
              : yr <= 0      ? "Past due"
              : yr < 1       ? `${Math.round(yr * 12)} mo`
              : `${yr.toFixed(1)} yr`;
            const goalColor = GOAL_COLORS[goals.findIndex(x => x.id === g.id) % GOAL_COLORS.length];
            const isFirst   = i === 0;
            const isLast    = i === orderedGoals.length - 1;
            return (
              <div key={g.id} style={{
                display: "flex", alignItems: "center", gap: 8,
                background: "var(--chip-bg)", border: "1px solid var(--chip-border)",
                borderRadius: "var(--radius-md)", padding: "9px 10px",
              }}>
                {/* Priority badge */}
                <div style={{
                  width: 22, height: 22, borderRadius: "50%",
                  background: isFirst ? "var(--accent-primary)" : "var(--card-bg)",
                  border: `1.5px solid ${isFirst ? "var(--accent-primary)" : "var(--chip-border)"}`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)",
                  color: isFirst ? "var(--button-text)" : "var(--text-muted)",
                  flexShrink: 0,
                }}>{i + 1}</div>
                {/* Colored accent bar */}
                <div style={{ width: 3, height: 30, borderRadius: 2, background: goalColor, flexShrink: 0 }} />
                {/* Name + timeline */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.name}</div>
                  {timeLabel && <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-muted)", marginTop: 1 }}>{timeLabel}</div>}
                </div>
                {/* Up / down buttons */}
                <div style={{ display: "flex", flexDirection: "column", gap: 3, flexShrink: 0 }}>
                  {[
                    { action: () => moveUp(i),   Icon: ChevronUp,   disabled: isFirst },
                    { action: () => moveDown(i), Icon: ChevronDown, disabled: isLast  },
                  ].map(({ action, Icon, disabled }, bi) => (
                    <button key={bi} onClick={action} disabled={disabled} style={{
                      background: disabled ? "transparent" : "var(--card-bg)",
                      border: `1px solid ${disabled ? "transparent" : "var(--chip-border)"}`,
                      borderRadius: "var(--radius-sm)", width: 24, height: 22,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.2 : 1,
                    }}>
                      <Icon size={12} color="var(--text-secondary)" />
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, borderTop: "1px solid var(--row-border)", paddingTop: 14 }}>
          <button
            onClick={() => setOrderedIds(urgencyOrder)}
            disabled={isDefaultOrder}
            style={{
              background: "none", border: "none", padding: 0, fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
              cursor: isDefaultOrder ? "default" : "pointer",
              color: isDefaultOrder ? "var(--text-muted)" : "var(--accent-secondary)",
              opacity: isDefaultOrder ? 0.5 : 1,
            }}
          >Reset to urgency order</button>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={onClose} style={{
              background: "var(--chip-bg)", border: "1px solid var(--chip-border)",
              borderRadius: "var(--radius-md)", padding: "7px 14px",
              color: "var(--text-secondary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", cursor: "pointer",
            }}>Cancel</button>
            <button onClick={() => onConfirm(orderedIds)} style={{
              background: "var(--accent-primary)", border: "none",
              borderRadius: "var(--radius-md)", padding: "7px 16px",
              color: "var(--button-text)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", cursor: "pointer",
            }}>Run Auto-Allocate</button>
          </div>
        </div>
      </div>
    </>
  );
}

// ── Goal Section — rendered inside Dashboard ──────────────────────────────────
export function GoalSection({ goals, goalLimit = 8, onGoalsChange, sipItems, sipResults, holdingItems, stockItems = [], stockPriceMap = {}, pfCorpus, npsCorpus, pfCurrentValue, npsCurrentValue, sipCurrentValues = [], goldItems = [], goldData = null, cryptoItems = [], cryptoPriceMap = {}, snapshotNow = new Date() }) {
  const isMobile = useIsMobile();
  const [editingGoal,      setEditingGoal]      = useState(null);
  const [showModal,        setShowModal]        = useState(false);
  const [showPriorityModal,setShowPriorityModal] = useState(false);
  const [showStockNotice,  setShowStockNotice]  = useState(false);
  const [showAllocInfo,    setShowAllocInfo]    = useState(false);
  const stockNoticeTimer = useRef(null);

  useEffect(() => {
    if (showStockNotice) {
      clearTimeout(stockNoticeTimer.current);
      stockNoticeTimer.current = setTimeout(() => setShowStockNotice(false), 8000);
    }
    return () => clearTimeout(stockNoticeTimer.current);
  }, [showStockNotice]);

  const openNew  = ()  => { setEditingGoal(null); setShowModal(true); };
  const openEdit = (g) => { setEditingGoal(g);    setShowModal(true); };

  const saveGoal = updated => {
    const idx = goals.findIndex(g => g.id === updated.id);
    onGoalsChange(idx >= 0 ? goals.map(g => g.id === updated.id ? updated : g) : [...goals, updated]);
    setShowModal(false);
  };
  const removeGoal = id => onGoalsChange(goals.filter(g => g.id !== id));

  const runAutoAllocate = (priorityIds) => {
    const updated = computeAutoAllocateAll({
      goals, sipItems, sipResults: sipResults || [], holdingItems,
      pfCorpus, npsCorpus, sipCurrentValues, priorityIds,
    });
    onGoalsChange(updated);
    setShowPriorityModal(false);
    if ((stockItems || []).length > 0) setShowStockNotice(true);
  };

  return (
    <>
      {showPriorityModal && (
        <PriorityModal
          goals={goals}
          onConfirm={runAutoAllocate}
          onClose={() => setShowPriorityModal(false)}
        />
      )}
      {showModal && (
        <GoalFormModal
          initialGoal={editingGoal}
          allGoals={goals}
          sipItems={sipItems}
          sipResults={sipResults}
          holdingItems={holdingItems}
          stockItems={stockItems}
          stockPriceMap={stockPriceMap}
          pfCorpus={pfCorpus}
          npsCorpus={npsCorpus}
          pfCurrentValue={pfCurrentValue}
          npsCurrentValue={npsCurrentValue}
          sipCurrentValues={sipCurrentValues}
          goldItems={goldItems}
          goldData={goldData}
          cryptoItems={cryptoItems}
          cryptoPriceMap={cryptoPriceMap}
          snapshotNow={snapshotNow}
          onSave={saveGoal}
          onClose={() => setShowModal(false)}
        />
      )}

      {/* Allocation map (only when there are goals to show) */}
      <AllocationMapCard
        goals={goals}
        sipItems={sipItems}
        holdingItems={holdingItems}
        stockItems={stockItems}
        onEditGoal={openEdit}
      />

      {/* Auto-Allocate All toolbar — shown when at least one goal exists */}
      {goals.length > 0 && (
        <div style={{ marginBottom: 6 }}>
          <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 8 }}>
            <button
              onClick={() => setShowAllocInfo(v => !v)}
              title="How does Auto-Allocate work?"
              style={{ background: "none", border: "1px solid var(--chip-border)", borderRadius: "50%", width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
            >
              <Info size={14} color="var(--text-muted)" />
            </button>
            <button
              onClick={() => setShowPriorityModal(true)}
              style={{ background: "var(--accent-primary)", border: "none", borderRadius: "var(--radius-md)", padding: "7px 16px", color: "var(--button-text)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", cursor: "pointer" }}
            >
              Auto-Allocate All Goals
            </button>
          </div>

          {showAllocInfo && (
            <div style={{ marginTop: 8, background: "var(--chip-bg)", border: "1px solid var(--chip-border)", borderRadius: "var(--radius-md)", padding: "12px 14px", fontSize: "var(--fs-subtext)", color: "var(--text-secondary)", lineHeight: 1.7 }}>
              <div style={{ fontWeight: "var(--fw-bold)", color: "var(--text-primary)", marginBottom: 6 }}>How Auto-Allocate works</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <div><strong style={{ color: "var(--text-primary)" }}>1. Reset</strong> — All existing source assignments are cleared so you start fresh.</div>
                <div><strong style={{ color: "var(--text-primary)" }}>2. Priority order</strong> — Goals are served in the order you set in the priority modal. By default this is urgency order — nearest deadline first.</div>
                <div><strong style={{ color: "var(--text-primary)" }}>3. Round-robin allocation</strong> — Instead of filling one goal at a time, the algorithm iterates in rounds. Each round, every goal claims 1% of its best-fit instrument, cycling until all goals are funded or all instruments are fully committed.</div>
                <div><strong style={{ color: "var(--text-primary)" }}>4. Horizon-aware fit scoring</strong> — Each instrument is scored against the goal's time horizon, not just its type. Short-term goals (&lt; 2 yr) favour FDs and debt funds. Long-term goals get mid/small-cap equity. Retirement goals near their date prefer capital-preserving instruments; those far away prefer growth equity. EPF and NPS are reserved exclusively for retirement goals.</div>
                <div><strong style={{ color: "var(--text-primary)" }}>5. Shared pool</strong> — Each source has 100% to give across all goals. Once a portion is claimed it is unavailable to others, so priority order decides who wins when instruments are scarce.</div>
                <div><strong style={{ color: "var(--text-primary)" }}>6. Stocks, gold &amp; crypto excluded</strong> — These are not auto-assigned due to concentration risk. You can link them manually inside each goal.</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Stock exclusion notice — auto-dismisses after 8 s */}
      {showStockNotice && (
        <SmartTip type="tip" style={{ marginBottom: 8 }}>
          Stocks were excluded from auto-allocation — you can still manually assign shares to individual goals.
        </SmartTip>
      )}

      {/* Underfunded goals warning */}
      {goals.length > 0 && (() => {
        const progresses = goals.map(g =>
          computeGoalProgress(g, sipItems, sipResults || [], holdingItems, stockItems, stockPriceMap, pfCorpus, npsCorpus, pfCurrentValue, npsCurrentValue, sipCurrentValues, goldItems, goldData, cryptoItems, cryptoPriceMap, {}, snapshotNow)
        );
        const underfunded = progresses.filter(p => p.percent < 30).length;
        if (underfunded > goals.length / 2) {
          return (
            <SmartTip type="warning" style={{ marginBottom: 4 }}>
              {underfunded} of {goals.length} goal{goals.length > 1 ? "s" : ""} are projected below 30% — try Auto-Allocate All to optimise source assignments.
            </SmartTip>
          );
        }
        return null;
      })()}

      {/* Goal list + Add button */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {goals.map((goal, i) => {
          const progress = computeGoalProgress(goal, sipItems, sipResults || [], holdingItems, stockItems, stockPriceMap, pfCorpus, npsCorpus, pfCurrentValue, npsCurrentValue, sipCurrentValues, goldItems, goldData, cryptoItems, cryptoPriceMap, {}, snapshotNow);
          return (
            <GoalCard
              key={goal.id}
              goal={goal}
              progress={progress}
              goalColor={GOAL_COLORS[i % GOAL_COLORS.length]}
              onEdit={() => openEdit(goal)}
              onRemove={() => removeGoal(goal.id)}
              isMobile={isMobile}
            />
          );
        })}
        {goals.length < goalLimit && (
          <button onClick={openNew}
            style={{ width: "100%", padding: "13px 16px", border: "2px dashed var(--accent-primary)", borderRadius: "var(--radius-md)", background: "transparent", color: "var(--accent-primary)", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <span style={{ fontSize: "var(--fs-display)", lineHeight: 1 }}>＋</span>
            <span>Add Goal ({goals.length}/{goalLimit === Infinity ? "Unlimited" : goalLimit})</span>
          </button>
        )}
      </div>
    </>
  );
}
