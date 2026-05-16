// ─────────────────────────────────────────────────────────────────────────────
// BACKEND CALCULATIONS  •  functions/calc.js
// Pure JavaScript ports of every calculation from the frontend.
// No React, no browser APIs — just plain Node.js.
// ─────────────────────────────────────────────────────────────────────────────

// ── Fund categories (used for AI prompt building) ────────────────────────────
const FUND_CATEGORIES = [
  { value: "index",         label: "Index Fund",            risk: "Low-Med"    },
  { value: "large_cap",     label: "Large Cap",             risk: "Low-Med"    },
  { value: "mid_cap",       label: "Mid Cap",               risk: "Medium"     },
  { value: "small_cap",     label: "Small Cap",             risk: "High"       },
  { value: "multi_cap",     label: "Multi / Flexi Cap",     risk: "Medium"     },
  { value: "hybrid",        label: "Hybrid / Balanced",     risk: "Low-Med"    },
  { value: "elss",          label: "ELSS (Tax Saver)",      risk: "Medium"     },
  { value: "debt",          label: "Debt Fund",             risk: "Low"        },
  { value: "gold",          label: "Gold / Silver Fund",    risk: "Medium"     },
  { value: "international", label: "International Fund",    risk: "Med-High"   },
  { value: "general",       label: "General / Other",       risk: "Unspecified"},
];

// ── NEW TAX REGIME ────────────────────────────────────────────────────────────

function calculateTaxLiabilityNewRegime(taxableIncome) {
  const slabs = [
    { min: 0,       max: 400000,   rate: 0    },
    { min: 400000,  max: 800000,   rate: 0.05 },
    { min: 800000,  max: 1200000,  rate: 0.10 },
    { min: 1200000, max: 1600000,  rate: 0.15 },
    { min: 1600000, max: 2000000,  rate: 0.20 },
    { min: 2000000, max: 2400000,  rate: 0.25 },
    { min: 2400000, max: Infinity, rate: 0.30 },
  ];
  let baseTax = 0;
  for (const sl of slabs) {
    if (taxableIncome > sl.min) {
      const upper = sl.max === Infinity ? taxableIncome : Math.min(taxableIncome, sl.max);
      baseTax += (upper - sl.min) * sl.rate;
    }
  }

  let rebate = 0;
  if (taxableIncome <= 1200000) rebate = baseTax;
  const taxAfterRebate = baseTax - rebate;

  let marginal_relief = 0;
  if (taxableIncome > 1200000 && taxableIncome - taxAfterRebate < 1200000)
    marginal_relief = 1200000 - (taxableIncome - taxAfterRebate);
  const finalTax = taxAfterRebate - marginal_relief;

  let surchargeRate = 0, surchargeThreshold = 0, lowerSurchargeRate = 0;
  if      (taxableIncome > 20_000_000) { surchargeRate = 0.25; surchargeThreshold = 20_000_000; lowerSurchargeRate = 0.15; }
  else if (taxableIncome > 10_000_000) { surchargeRate = 0.15; surchargeThreshold = 10_000_000; lowerSurchargeRate = 0.10; }
  else if (taxableIncome >  5_000_000) { surchargeRate = 0.10; surchargeThreshold =  5_000_000; lowerSurchargeRate = 0.00; }

  let surcharge = finalTax * surchargeRate;
  if (surchargeRate > 0) {
    let baseTaxAtThreshold = 0;
    for (const sl of slabs) {
      if (surchargeThreshold > sl.min) {
        const upper = sl.max === Infinity ? surchargeThreshold : Math.min(surchargeThreshold, sl.max);
        baseTaxAtThreshold += (upper - sl.min) * sl.rate;
      }
    }
    const taxAtThreshold = baseTaxAtThreshold * (1 + lowerSurchargeRate);
    const maxAllowed = taxAtThreshold + (taxableIncome - surchargeThreshold);
    if (finalTax + surcharge > maxAllowed) surcharge = Math.max(0, maxAllowed - finalTax);
  }

  const cess = (finalTax + surcharge) * 0.04;
  return finalTax + surcharge + cess;
}

function calcNewTax(s) {
  const mode = s.salaryMode ?? "ctc";
  const INC_MONTHS = ["Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec","Jan","Feb","Mar"];

  // Compute gross + non-tax deductions for any salary level (CTC or basic)
  function newTaxGross(ctcVal, basicVal) {
    let actualBase, hra, flex, flexP, empEPF, beforeTax, base, daAmount;
    if (mode === "basic") {
      actualBase        = (basicVal ?? 0) * 12;
      daAmount          = actualBase * (s.daP ?? 55) / 100;
      hra               = actualBase * (s.hraP ?? 24) / 100;
      const annualTA    = (s.monthlyTA ?? 0) * 12;
      const annualOther = (s.monthlyOther ?? 0) * 12;
      flex              = annualTA + annualOther;
      flexP             = 0;
      empEPF            = actualBase * (s.empEPFp ?? 0) / 100;
      beforeTax         = actualBase + daAmount + hra + annualTA + annualOther;
      base              = beforeTax;
    } else {
      daAmount   = 0;
      flexP      = 100 - s.baseP - s.hraP - (s.baseP * s.empEPFp / 100);
      actualBase = (ctcVal ?? 0) * s.baseP / 100;
      hra        = (ctcVal ?? 0) * s.hraP  / 100;
      flex       = (ctcVal ?? 0) * flexP   / 100;
      empEPF     = actualBase * s.empEPFp / 100;
      beforeTax  = (ctcVal ?? 0) - empEPF;
      base       = ctcVal ?? 0;
    }
    const npsLimit        = actualBase * 0.14;
    const nps             = Math.min(s.nps ?? 0, npsLimit);
    const flexUsed        = (s.lta ?? 0) + (s.carEMI ?? 0) + (s.carIns ?? 0) + (s.fuel ?? 0) + (s.addDed ?? 0);
    const totalExempt     = 75000 + nps + flexUsed + (s.profTax ?? 0);
    const taxable         = Math.max(0, beforeTax - totalExempt);
    const empPF           = actualBase * (s.empPFp ?? 0) / 100;
    const vpf             = s.vpf ?? 0;
    const empNPSSelf      = Math.min(s.empNPSSelf ?? 0, actualBase * 0.10);
    const empNPS1B        = Math.min(s.empNPS1B   ?? 0, 50000);
    const otherPayrollDed = s.otherPayrollDed ?? 0;
    const monthlyOtherDed = (empPF + nps + vpf + empNPSSelf + empNPS1B + (s.profTax ?? 0) + (s.otherCharges ?? 0) + otherPayrollDed) / 12;
    return { actualBase, hra, flex, flexP, empEPF, beforeTax, base, daAmount,
             npsLimit, nps, flexUsed, totalExempt, taxable, empPF, vpf, empNPSSelf, empNPS1B, otherPayrollDed, monthlyOtherDed };
  }

  // ── Base salary ──────────────────────────────────────────────────────────────
  const g0 = newTaxGross(s.ctc, s.monthlyBasic);
  const { actualBase, hra, flex, flexP, empEPF, beforeTax, base, daAmount,
          npsLimit, nps, flexUsed, totalExempt, empPF, vpf, empNPSSelf, empNPS1B, otherPayrollDed } = g0;
  const taxableIncome = g0.taxable;
  const stdDed = 75000;

  const slabs = [
    { min: 0,       max: 400000,   rate: 0,    label: "₹0–4L"     },
    { min: 400000,  max: 800000,   rate: 0.05, label: "₹4L–8L"    },
    { min: 800000,  max: 1200000,  rate: 0.10, label: "₹8L–12L"   },
    { min: 1200000, max: 1600000,  rate: 0.15, label: "₹12L–16L"  },
    { min: 1600000, max: 2000000,  rate: 0.20, label: "₹16L–20L"  },
    { min: 2000000, max: 2400000,  rate: 0.25, label: "₹20L–24L"  },
    { min: 2400000, max: Infinity, rate: 0.30, label: ">₹24L"     },
  ];
  let baseTax = 0;
  const slabBreakdown = [];
  for (const sl of slabs) {
    if (taxableIncome > sl.min) {
      const upper = sl.max === Infinity ? taxableIncome : Math.min(taxableIncome, sl.max);
      const tax   = (upper - sl.min) * sl.rate;
      baseTax += tax;
      slabBreakdown.push({ name: `${sl.label}(${sl.rate * 100}%)`, tax: Math.round(tax), rate: sl.rate * 100 });
    }
  }

  let rebate = 0;
  if (taxableIncome <= 1200000) rebate = baseTax;
  const taxAfterRebate = baseTax - rebate;
  let marginal_relief = 0;
  if (taxableIncome > 1200000 && taxableIncome - taxAfterRebate < 1200000)
    marginal_relief = 1200000 - (taxableIncome - taxAfterRebate);
  const finalTax = taxAfterRebate - marginal_relief;

  let surchargeRate = 0, surchargeThreshold = 0, lowerSurchargeRate = 0;
  if      (taxableIncome > 20_000_000) { surchargeRate = 0.25; surchargeThreshold = 20_000_000; lowerSurchargeRate = 0.15; }
  else if (taxableIncome > 10_000_000) { surchargeRate = 0.15; surchargeThreshold = 10_000_000; lowerSurchargeRate = 0.10; }
  else if (taxableIncome >  5_000_000) { surchargeRate = 0.10; surchargeThreshold =  5_000_000; lowerSurchargeRate = 0.00; }

  let surcharge = finalTax * surchargeRate;
  if (surchargeRate > 0) {
    let baseTaxAtThreshold = 0;
    for (const sl of slabs) {
      if (surchargeThreshold > sl.min) {
        const upper = sl.max === Infinity ? surchargeThreshold : Math.min(surchargeThreshold, sl.max);
        baseTaxAtThreshold += (upper - sl.min) * sl.rate;
      }
    }
    const taxAtThreshold = baseTaxAtThreshold * (1 + lowerSurchargeRate);
    const maxAllowed = taxAtThreshold + (taxableIncome - surchargeThreshold);
    if (finalTax + surcharge > maxAllowed) surcharge = Math.max(0, maxAllowed - finalTax);
  }

  const cess      = (finalTax + surcharge) * 0.04;
  const totalTax  = finalTax + surcharge + cess;
  const incomeAfterTax = beforeTax - totalTax;
  const finalInHand = incomeAfterTax - empPF - nps - vpf - empNPSSelf - empNPS1B - (s.profTax ?? 0) - (s.otherCharges ?? 0) - otherPayrollDed;
  const effectiveTaxRate = beforeTax > 0 ? (totalTax / beforeTax) * 100 : 0;

  // ── Per-bonus sequential marginal TDS ────────────────────────────────────────
  const rawBonuses  = (s.bonuses || []).slice().sort((a, b) => (a.fiscalMonth ?? 13) - (b.fiscalMonth ?? 13));
  const totalBonus  = rawBonuses.reduce((acc, b) => acc + (b.amount || 0), 0);
  let cumulativeBonusTaxable = 0;
  let bonusTax = 0;
  const bonuses = rawBonuses.map(b => {
    const taxBefore = calculateTaxLiabilityNewRegime(taxableIncome + cumulativeBonusTaxable);
    const taxAfter  = calculateTaxLiabilityNewRegime(taxableIncome + cumulativeBonusTaxable + (b.amount || 0));
    const bTds = Math.round(taxAfter - taxBefore);
    const bNet = Math.round((b.amount || 0) - bTds);
    cumulativeBonusTaxable += (b.amount || 0);
    bonusTax += bTds;
    return { ...b, tdsAmount: bTds, netAmount: bNet };
  });
  const netBonus = totalBonus - bonusTax;

  // ── Increment periods (Indian TDS recalculation method) ───────────────────────
  const sortedIncs = (s.increments || [])
    .filter(inc => inc.fiscalMonth >= 2 && inc.fiscalMonth <= 12)
    .sort((a, b) => a.fiscalMonth - b.fiscalMonth)
    .slice(0, 2);

  let incrementPeriods = null;
  if (sortedIncs.length > 0) {
    const pStarts  = [1, ...sortedIncs.map(i => i.fiscalMonth)];
    const pEnds    = [...sortedIncs.map(i => i.fiscalMonth - 1), 12];
    const pSals    = [
      { ctc: s.ctc, monthlyBasic: s.monthlyBasic },
      ...sortedIncs.map(inc => ({
        ctc:          mode === "ctc"   ? (inc.newCTC          ?? s.ctc)          : s.ctc,
        monthlyBasic: mode === "basic" ? (inc.newMonthlyBasic ?? s.monthlyBasic) : s.monthlyBasic,
      })),
    ];
    const pgData = pSals.map(sal => newTaxGross(sal.ctc, sal.monthlyBasic));

    const tdsRates = [];
    let tdsPaid = 0, mDone = 0;
    for (let i = 0; i < pgData.length; i++) {
      const pMonths         = pEnds[i] - pStarts[i] + 1;
      const remainingMonths = 12 - mDone;
      const alreadyEarned   = pgData.slice(0, i).reduce(
        (sum, pg, j) => sum + pg.beforeTax / 12 * (pEnds[j] - pStarts[j] + 1), 0
      );
      const projectedAnnual  = alreadyEarned + pgData[i].beforeTax / 12 * remainingMonths;
      const projectedTaxable = Math.max(0, projectedAnnual - pgData[i].totalExempt);
      const projectedTax     = calculateTaxLiabilityNewRegime(projectedTaxable);
      const tdsRate          = remainingMonths > 0 ? Math.max(0, projectedTax - tdsPaid) / remainingMonths : 0;
      tdsRates.push(tdsRate);
      tdsPaid += tdsRate * pMonths;
      mDone   += pMonths;
    }

    incrementPeriods = pgData.map((pg, i) => {
      const start = pStarts[i], end = pEnds[i], months = end - start + 1;
      const label = start === end ? INC_MONTHS[start - 1] : `${INC_MONTHS[start - 1]} – ${INC_MONTHS[end - 1]}`;
      return {
        start, end, months, label,
        monthlyGross:  Math.round(pg.beforeTax / 12),
        monthlyTDS:    Math.round(tdsRates[i]),
        monthlyInHand: Math.round(pg.beforeTax / 12 - tdsRates[i] - pg.monthlyOtherDed),
      };
    });
  }

  const lastPeriod = incrementPeriods?.[incrementPeriods.length - 1];

  return {
    base, mode, daAmount, actualBase, hra, flex, flexP, empEPF, beforeTax, stdDed,
    totalExempt, flexUsed, npsLimit, nps, empNPS: nps,
    taxableIncome, baseTax, rebate, marginal_relief, surcharge, cess, totalTax,
    incomeAfterTax, empPF, otherPayrollDed, vpf, empNPSSelf, empNPS1B, finalInHand,
    slabBreakdown, effectiveTaxRate,
    bonuses, totalBonus, bonusTax, netBonus,
    incrementPeriods,
    monthly: {
      finalInHand: lastPeriod ? lastPeriod.monthlyInHand : finalInHand / 12,
      totalTax:    lastPeriod ? lastPeriod.monthlyTDS     : totalTax / 12,
    },
  };
}

// ── OLD TAX REGIME ────────────────────────────────────────────────────────────

function calculateTaxLiabilityOldRegime(taxableIncome) {
  const slabs = [
    { min: 0,       max: 250000,   rate: 0    },
    { min: 250000,  max: 500000,   rate: 0.05 },
    { min: 500000,  max: 1000000,  rate: 0.20 },
    { min: 1000000, max: Infinity, rate: 0.30 },
  ];
  let baseTax = 0;
  for (const sl of slabs) {
    if (taxableIncome > sl.min) {
      const upper = sl.max === Infinity ? taxableIncome : Math.min(taxableIncome, sl.max);
      baseTax += (upper - sl.min) * sl.rate;
    }
  }
  let rebate = 0;
  if (taxableIncome <= 500000) rebate = baseTax;
  const taxAfterRebate = baseTax - rebate;
  let marginal_relief = 0;
  if (taxableIncome > 500000 && taxAfterRebate > taxableIncome - 500000)
    marginal_relief = taxAfterRebate - (taxableIncome - 500000);
  const finalTax = taxAfterRebate - marginal_relief;

  let surchargeRate = 0, surchargeThreshold = 0, lowerSurchargeRate = 0;
  if      (taxableIncome > 50_000_000) { surchargeRate = 0.37; surchargeThreshold = 50_000_000; lowerSurchargeRate = 0.25; }
  else if (taxableIncome > 20_000_000) { surchargeRate = 0.25; surchargeThreshold = 20_000_000; lowerSurchargeRate = 0.15; }
  else if (taxableIncome > 10_000_000) { surchargeRate = 0.15; surchargeThreshold = 10_000_000; lowerSurchargeRate = 0.10; }
  else if (taxableIncome >  5_000_000) { surchargeRate = 0.10; surchargeThreshold =  5_000_000; lowerSurchargeRate = 0.00; }

  let surcharge = finalTax * surchargeRate;
  if (surchargeRate > 0) {
    let baseTaxAtThreshold = 0;
    for (const sl of slabs) {
      if (surchargeThreshold > sl.min) {
        const upper = sl.max === Infinity ? surchargeThreshold : Math.min(surchargeThreshold, sl.max);
        baseTaxAtThreshold += (upper - sl.min) * sl.rate;
      }
    }
    const taxAtThreshold = baseTaxAtThreshold * (1 + lowerSurchargeRate);
    const maxAllowed = taxAtThreshold + (taxableIncome - surchargeThreshold);
    if (finalTax + surcharge > maxAllowed) surcharge = Math.max(0, maxAllowed - finalTax);
  }

  const cess = (finalTax + surcharge) * 0.04;
  return finalTax + surcharge + cess;
}

function calcOldTax(s) {
  const mode = s.salaryMode ?? "ctc";
  const INC_MONTHS = ["Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec","Jan","Feb","Mar"];

  // Compute gross + non-tax deductions for any salary level (CTC or basic)
  function oldTaxGross(ctcVal, basicVal) {
    let actualBase, hra, flex, flexP, empEPF, beforeTax, base, daAmount;
    if (mode === "basic") {
      actualBase        = (basicVal ?? 0) * 12;
      daAmount          = actualBase * (s.daP ?? 55) / 100;
      hra               = actualBase * (s.hraP ?? 24) / 100;
      const annualTA    = (s.monthlyTA ?? 0) * 12;
      const annualOther = (s.monthlyOther ?? 0) * 12;
      flex              = annualTA + annualOther;
      flexP             = 0;
      empEPF            = actualBase * (s.empEPFp ?? 0) / 100;
      beforeTax         = actualBase + daAmount + hra + annualTA + annualOther;
      base              = beforeTax;
    } else {
      daAmount   = 0;
      flexP      = 100 - s.baseP - s.hraP - (s.baseP * s.empEPFp / 100);
      actualBase = (ctcVal ?? 0) * s.baseP / 100;
      hra        = (ctcVal ?? 0) * s.hraP  / 100;
      flex       = (ctcVal ?? 0) * flexP   / 100;
      empEPF     = actualBase * s.empEPFp / 100;
      beforeTax  = (ctcVal ?? 0) - empEPF;
      base       = ctcVal ?? 0;
    }
    const metroFactor    = mode === "basic" ? (s.hraP >= 24 ? 0.5 : 0.4) : (s.isMetro ? 0.5 : 0.4);
    const hraExempt      = s.rentPaid > 0
      ? Math.min(actualBase * metroFactor, hra, Math.max(0, s.rentPaid - actualBase * 0.1))
      : 0;
    const d80CCD2Limit   = (s.govtEmployee ? 0.14 : 0.10) * actualBase;
    const c80CCD2        = Math.min(s.sec80CCD2 ?? 0, d80CCD2Limit);
    const empNPSSelf     = Math.min(s.empNPSSelf ?? 0, actualBase * 0.10);
    const c80CCD         = Math.min(s.sec80CCD  ?? 0, 50000);
    const empNPS1B       = c80CCD;
    const vpf            = s.vpf ?? 0;
    const gpf            = s.gpf ?? 0;
    const c80C           = Math.min(s.sec80C ?? 0, 150000);
    const c80CAggregate  = Math.min(c80C + vpf + gpf + empNPSSelf, 150000);
    const c80DSelf       = Math.min(s.sec80DSelf  ?? 0, s.selfSenior  ? 50000 : 25000);
    const c80DParent     = Math.min(s.sec80DParent ?? 0, s.parentAge === "none" ? 0 : s.parentAge === "senior" ? 50000 : 25000);
    const c80DD          = Math.min(s.sec80DD  ?? 0, s.ddSevere  ? 125000 : 75000);
    const c80DDB         = Math.min(s.sec80DDB ?? 0, s.ddbSenior ? 100000 : 40000);
    const c80E           = s.sec80E  ?? 0;
    const c80U           = Math.min(s.sec80U  ?? 0, s.uSevere ? 125000 : 75000);
    const c80TTA         = Math.min(s.sec80TTA ?? 0, 10000);
    const c80EEB         = Math.min(s.sec80EEB ?? 0, 150000);
    const c80GGA         = s.sec80GGA ?? 0;
    const c80GGC         = s.sec80GGC ?? 0;
    const b24BLimit      = s.loanType === "letout" ? Infinity : s.loanType === "repair" ? 30000 : 200000;
    const c24B           = b24BLimit === Infinity ? (s.sec24B ?? 0) : Math.min(s.sec24B ?? 0, b24BLimit);
    const c80EE          = Math.min(s.sec80EE  ?? 0, 50000);
    const c80EEA         = Math.min(s.sec80EEA ?? 0, 150000);
    const flexUsed       = (s.lta ?? 0) + (s.carEMI ?? 0) + (s.carIns ?? 0) + (s.fuel ?? 0) + (s.addDed ?? 0);
    const stdDed         = 50000;
    const totalExempt    = c80CAggregate + c80CCD + c80CCD2 + c80DSelf + c80DParent + c80DD + c80DDB + c80E + c80U +
                           c80TTA + c80EEB + c80GGA + c80GGC + c24B + c80EE + c80EEA +
                           flexUsed + stdDed + (s.profTax ?? 0) + hraExempt;
    const taxable        = Math.max(0, beforeTax - totalExempt);
    const empPF          = actualBase * (s.empPFp ?? 0) / 100;
    const otherPayrollDed = s.otherPayrollDed ?? 0;
    const monthlyOtherDed = (empPF + c80CCD2 + vpf + gpf + empNPSSelf + empNPS1B + (s.profTax ?? 0) + (s.otherCharges ?? 0) + otherPayrollDed) / 12;
    return { actualBase, hra, flex, flexP, empEPF, beforeTax, base, daAmount,
             hraExempt, d80CCD2Limit, c80CCD2, empNPSSelf, empNPS1B, vpf, gpf,
             c80C, c80CCD, c80CAggregate, c80DSelf, c80DParent, c80DD, c80DDB, c80E, c80U,
             c80TTA, c80EEB, c80GGA, c80GGC, c24B, c80EE, c80EEA,
             flexUsed, totalExempt, taxable, empPF, otherPayrollDed, monthlyOtherDed };
  }

  // ── Base salary ──────────────────────────────────────────────────────────────
  const g0 = oldTaxGross(s.ctc, s.monthlyBasic);
  const { actualBase, hra, flex, flexP, empEPF, beforeTax, base, daAmount,
          hraExempt, d80CCD2Limit, c80CCD2, empNPSSelf, empNPS1B, vpf, gpf,
          c80C, c80CCD, c80CAggregate, c80DSelf, c80DParent, c80DD, c80DDB, c80E, c80U,
          c80TTA, c80EEB, c80GGA, c80GGC, c24B, c80EE, c80EEA,
          flexUsed, totalExempt, empPF, otherPayrollDed } = g0;
  const taxableIncome = g0.taxable;
  const stdDed = 50000;

  const selfLimit   = s.selfSenior  ? 50000  : 25000;
  const parentLimit = s.parentAge === "none" ? 0 : (s.parentAge === "senior" ? 50000 : 25000);
  const d80DDLimit  = s.ddSevere  ? 125000 : 75000;
  const d80DDBLimit = s.ddbSenior ? 100000 : 40000;
  const d80ULimit   = s.uSevere   ? 125000 : 75000;
  const b24BLimit   = s.loanType === "letout" ? Infinity : s.loanType === "repair" ? 30000 : 200000;

  const slabs = [
    { min: 0,       max: 250000,   rate: 0,    label: "₹0–2.5L"  },
    { min: 250000,  max: 500000,   rate: 0.05, label: "₹2.5–5L"  },
    { min: 500000,  max: 1000000,  rate: 0.20, label: "₹5–10L"   },
    { min: 1000000, max: Infinity, rate: 0.30, label: ">₹10L"    },
  ];
  let baseTax = 0;
  const slabBreakdown = [];
  for (const sl of slabs) {
    if (taxableIncome > sl.min) {
      const upper = sl.max === Infinity ? taxableIncome : Math.min(taxableIncome, sl.max);
      const tax   = (upper - sl.min) * sl.rate;
      baseTax += tax;
      slabBreakdown.push({ name: `${sl.label}(${sl.rate * 100}%)`, tax: Math.round(tax), rate: sl.rate * 100 });
    }
  }

  let rebate = 0;
  if (taxableIncome <= 500000) rebate = baseTax;
  const taxAfterRebate = baseTax - rebate;
  let marginal_relief = 0;
  if (taxableIncome > 500000 && taxAfterRebate > taxableIncome - 500000)
    marginal_relief = taxAfterRebate - (taxableIncome - 500000);
  const finalTax = taxAfterRebate - marginal_relief;

  let surchargeRate = 0, surchargeThreshold = 0, lowerSurchargeRate = 0;
  if      (taxableIncome > 50_000_000) { surchargeRate = 0.37; surchargeThreshold = 50_000_000; lowerSurchargeRate = 0.25; }
  else if (taxableIncome > 20_000_000) { surchargeRate = 0.25; surchargeThreshold = 20_000_000; lowerSurchargeRate = 0.15; }
  else if (taxableIncome > 10_000_000) { surchargeRate = 0.15; surchargeThreshold = 10_000_000; lowerSurchargeRate = 0.10; }
  else if (taxableIncome >  5_000_000) { surchargeRate = 0.10; surchargeThreshold =  5_000_000; lowerSurchargeRate = 0.00; }

  let surcharge = finalTax * surchargeRate;
  if (surchargeRate > 0) {
    let baseTaxAtThreshold = 0;
    for (const sl of slabs) {
      if (surchargeThreshold > sl.min) {
        const upper = sl.max === Infinity ? surchargeThreshold : Math.min(surchargeThreshold, sl.max);
        baseTaxAtThreshold += (upper - sl.min) * sl.rate;
      }
    }
    const taxAtThreshold = baseTaxAtThreshold * (1 + lowerSurchargeRate);
    const maxAllowed = taxAtThreshold + (taxableIncome - surchargeThreshold);
    if (finalTax + surcharge > maxAllowed) surcharge = Math.max(0, maxAllowed - finalTax);
  }

  const cess      = (finalTax + surcharge) * 0.04;
  const totalTax  = finalTax + surcharge + cess;
  const incomeAfterTax = beforeTax - totalTax;
  const finalInHand = incomeAfterTax - empPF - c80CCD2 - vpf - gpf - empNPSSelf - empNPS1B - (s.profTax ?? 0) - (s.otherCharges ?? 0) - otherPayrollDed;
  const effectiveTaxRate = beforeTax > 0 ? (totalTax / beforeTax) * 100 : 0;

  // ── Per-bonus sequential marginal TDS ────────────────────────────────────────
  const rawBonuses  = (s.bonuses || []).slice().sort((a, b) => (a.fiscalMonth ?? 13) - (b.fiscalMonth ?? 13));
  const totalBonus  = rawBonuses.reduce((acc, b) => acc + (b.amount || 0), 0);
  let cumulativeBonusTaxable = 0;
  let bonusTax = 0;
  const bonuses = rawBonuses.map(b => {
    const taxBefore = calculateTaxLiabilityOldRegime(taxableIncome + cumulativeBonusTaxable);
    const taxAfter  = calculateTaxLiabilityOldRegime(taxableIncome + cumulativeBonusTaxable + (b.amount || 0));
    const bTds = Math.round(taxAfter - taxBefore);
    const bNet = Math.round((b.amount || 0) - bTds);
    cumulativeBonusTaxable += (b.amount || 0);
    bonusTax += bTds;
    return { ...b, tdsAmount: bTds, netAmount: bNet };
  });
  const netBonus = totalBonus - bonusTax;

  // ── Increment periods (Indian TDS recalculation method) ───────────────────────
  const sortedIncs = (s.increments || [])
    .filter(inc => inc.fiscalMonth >= 2 && inc.fiscalMonth <= 12)
    .sort((a, b) => a.fiscalMonth - b.fiscalMonth)
    .slice(0, 2);

  let incrementPeriods = null;
  if (sortedIncs.length > 0) {
    const pStarts  = [1, ...sortedIncs.map(i => i.fiscalMonth)];
    const pEnds    = [...sortedIncs.map(i => i.fiscalMonth - 1), 12];
    const pSals    = [
      { ctc: s.ctc, monthlyBasic: s.monthlyBasic },
      ...sortedIncs.map(inc => ({
        ctc:          mode === "ctc"   ? (inc.newCTC          ?? s.ctc)          : s.ctc,
        monthlyBasic: mode === "basic" ? (inc.newMonthlyBasic ?? s.monthlyBasic) : s.monthlyBasic,
      })),
    ];
    const pgData = pSals.map(sal => oldTaxGross(sal.ctc, sal.monthlyBasic));

    const tdsRates = [];
    let tdsPaid = 0, mDone = 0;
    for (let i = 0; i < pgData.length; i++) {
      const pMonths         = pEnds[i] - pStarts[i] + 1;
      const remainingMonths = 12 - mDone;
      const alreadyEarned   = pgData.slice(0, i).reduce(
        (sum, pg, j) => sum + pg.beforeTax / 12 * (pEnds[j] - pStarts[j] + 1), 0
      );
      const projectedAnnual  = alreadyEarned + pgData[i].beforeTax / 12 * remainingMonths;
      const projectedTaxable = Math.max(0, projectedAnnual - pgData[i].totalExempt);
      const projectedTax     = calculateTaxLiabilityOldRegime(projectedTaxable);
      const tdsRate          = remainingMonths > 0 ? Math.max(0, projectedTax - tdsPaid) / remainingMonths : 0;
      tdsRates.push(tdsRate);
      tdsPaid += tdsRate * pMonths;
      mDone   += pMonths;
    }

    incrementPeriods = pgData.map((pg, i) => {
      const start = pStarts[i], end = pEnds[i], months = end - start + 1;
      const label = start === end ? INC_MONTHS[start - 1] : `${INC_MONTHS[start - 1]} – ${INC_MONTHS[end - 1]}`;
      return {
        start, end, months, label,
        monthlyGross:  Math.round(pg.beforeTax / 12),
        monthlyTDS:    Math.round(tdsRates[i]),
        monthlyInHand: Math.round(pg.beforeTax / 12 - tdsRates[i] - pg.monthlyOtherDed),
      };
    });
  }

  const lastPeriod = incrementPeriods?.[incrementPeriods.length - 1];

  return {
    base, mode, daAmount, actualBase, hra, flex, flexP, empEPF, beforeTax, stdDed, totalExempt,
    taxableIncome, baseTax, rebate, marginal_relief, surcharge, cess, totalTax, hraExempt, flexUsed,
    incomeAfterTax, empPF, otherPayrollDed, empNPS: c80CCD2,
    vpf, gpf, empNPSSelf, empNPS1B, finalInHand, slabBreakdown, effectiveTaxRate,
    selfLimit, parentLimit, d80DDLimit, d80DDBLimit, d80ULimit, d80CCD2Limit, b24BLimit,
    c80C, c80CCD, c80CCD2, c80CAggregate, c80DSelf, c80DParent, c80DD, c80DDB, c80E, c80U,
    c80TTA, c80EEB, c80GGA, c80GGC, c24B, c80EE, c80EEA,
    bonuses, totalBonus, bonusTax, netBonus,
    incrementPeriods,
    monthly: {
      finalInHand: lastPeriod ? lastPeriod.monthlyInHand : finalInHand / 12,
      totalTax:    lastPeriod ? lastPeriod.monthlyTDS     : totalTax / 12,
    },
  };
}

// ── SIP CALCULATOR ────────────────────────────────────────────────────────────

function matchExtra(e, yr, m) {
  if (e.type === "onetime")   return e.year === yr && e.month === m;
  if (e.type === "recurring") return e.recMonth === m && yr >= e.fromYear && yr <= e.toYear;
  return false;
}

// KEEP IN SYNC with public/calc-engine.js effectiveMonthlyRate()
function effectiveMonthlyRate(annualRate, compounding) {
  const r = annualRate / 100;
  const freqMap = { monthly: 12, quarterly: 4, halfyearly: 2, yearly: 1 };
  const f = freqMap[compounding] ?? 4;
  return Math.pow(1 + r / f, f / 12) - 1;
}

function calcSIP(s) {
  const mode      = s.mode ?? "sip";
  const isRD      = mode === "rd";
  const isFD      = mode === "fd";
  const isBankMode = isRD || isFD;

  const monthlyRate = isBankMode
    ? effectiveMonthlyRate(s.returnRate, s.compounding ?? "quarterly")
    : s.returnRate / 100 / 12;

  const extraInv = isBankMode ? [] : (s.extraInvestments || []);
  const extraWdr = isBankMode ? [] : (s.extraWithdrawals || []);
  const isDebt   = (s.category ?? "index") === "debt";
  const [startM, startY] = (s.startDate || "1-2026").split("-").map(Number);
  // simYear/simMonth track the actual calendar month being processed
  let simYear = startY, simMonth = startM || 1;

  let balance      = isFD ? (s.lumpsum || 0) : (s.lumpsum || 0);
  let monthlySIP   = isFD ? 0 : (s.monthlySIP || 0);
  let totalInvested = balance;
  let costBasis    = balance;
  let extraInvTotal = 0, extraWdrTotal = 0;
  let totalBankInterest = 0, totalBankInterestTax = 0;
  const taxRate = (s.taxSlab ?? 30) / 100;
  const inflR   = (s.inflationRate || 5) / 100 / 12;
  const rows = [];
  // monthlyRows — bank mode only: one entry per calendar month for charts/table
  const monthlyRows = [];
  let cumBankInterest = 0, cumBankTax = 0, absoluteMonth = 0;

  for (let yrNum = 1; yrNum <= s.years; yrNum++) {
    const startValue  = balance;
    const sipThisYear = monthlySIP;
    let yearExtraInv = 0, yearExtraWdr = 0;
    let yearLTCGGain = 0, yearSTCGGain = 0;
    let yearInterest = 0, yearInterestTax = 0;

    for (let m = 1; m <= 12; m++) {
      if (!isBankMode) {
        const invAmt = extraInv.reduce((sum, e) => sum + (matchExtra(e, simYear, simMonth) ? e.amount : 0), 0);
        if (invAmt > 0) { balance += invAmt; totalInvested += invAmt; costBasis += invAmt; yearExtraInv += invAmt; extraInvTotal += invAmt; }
        const wdrAmt = extraWdr.reduce((sum, e) => sum + (matchExtra(e, simYear, simMonth) ? e.amount : 0), 0);
        if (wdrAmt > 0) {
          const costFrac    = balance > 0 ? Math.min(wdrAmt / balance, 1) : 0;
          const wdrCost     = costBasis * costFrac;
          const wdrGain     = Math.max(0, wdrAmt - wdrCost);
          const totalMonths = (yrNum - 1) * 12 + m;
          const ltcgFrac    = totalMonths > 12 ? Math.min((totalMonths - 12) / totalMonths, 1) : 0;
          yearLTCGGain += wdrGain * ltcgFrac;
          yearSTCGGain += wdrGain * (1 - ltcgFrac);
          costBasis = Math.max(0, costBasis - wdrCost);
          balance -= wdrAmt; yearExtraWdr += wdrAmt; extraWdrTotal += wdrAmt;
        }
        costBasis += monthlySIP;
      }

      if (isBankMode) {
        const opening  = balance;
        const interest = opening * monthlyRate;
        yearInterest += interest;
        balance += interest + monthlySIP;
        if (!isFD) costBasis += monthlySIP; // RD deposits
        // Capture monthly row for charts/table
        absoluteMonth++;
        cumBankInterest += interest;
        const mTax = interest * taxRate;
        cumBankTax += mTax;
        monthlyRows.push({
          month: absoluteMonth,
          startValue:   opening,
          endValue:     balance,
          monthInterest: interest,
          cumInterest:  cumBankInterest,
          taxThisMonth: mTax,
          cumTax:       cumBankTax,
          totalInvested: isFD ? (s.lumpsum || 0) : absoluteMonth * (s.monthlySIP || 0),
          inflAdj:      balance / Math.pow(1 + inflR, absoluteMonth),
        });
      } else {
        balance = balance * (1 + monthlyRate) + monthlySIP;
      }
      simMonth++;
      if (simMonth > 12) { simMonth = 1; simYear++; }
    }

    if (!isBankMode) totalInvested += sipThisYear * 12;
    else if (isRD)   totalInvested += sipThisYear * 12;

    if (isBankMode) {
      yearInterestTax = yearInterest * taxRate;
      totalBankInterest    += yearInterest;
      totalBankInterestTax += yearInterestTax;
    }

    const yearCGTax = isDebt ? 0 : Math.max(0, yearLTCGGain - 125000) * 0.125 + yearSTCGGain * 0.20;
    rows.push({
      year: startY + yrNum - 1,
      monthlySIP:       sipThisYear,
      startValue,
      endValue:         balance,
      inflAdj:          balance / Math.pow(1 + (s.inflationRate || 5) / 100, yrNum),
      totalInvested,
      extraInvThisYear: yearExtraInv,
      extraWdrThisYear: yearExtraWdr,
      cgLTCGGain:       yearLTCGGain,
      cgSTCGGain:       yearSTCGGain,
      cgTax:            yearCGTax,
      yearInterest,
      yearInterestTax,
    });
    if (!isBankMode) monthlySIP = monthlySIP * (1 + (s.stepUp || 0) / 100);
  }

  // ── Extra months beyond full years ─────────────────────────────────────────
  const extraMonths = Math.min(11, Math.max(0, Math.round(s.extraMonths || 0)));
  if (extraMonths > 0) {
    const startValue    = balance;
    const sipThisYear   = monthlySIP;
    let partialInterest = 0, partialInterestTax = 0;
    let yearLTCGGain = 0, yearSTCGGain = 0;

    for (let m = 1; m <= extraMonths; m++) {
      if (!isBankMode) {
        const invAmt = extraInv.reduce((sum, e) => sum + (matchExtra(e, simYear, simMonth) ? e.amount : 0), 0);
        if (invAmt > 0) { balance += invAmt; totalInvested += invAmt; costBasis += invAmt; extraInvTotal += invAmt; }
        const wdrAmt = extraWdr.reduce((sum, e) => sum + (matchExtra(e, simYear, simMonth) ? e.amount : 0), 0);
        if (wdrAmt > 0) {
          const costFrac = balance > 0 ? Math.min(wdrAmt / balance, 1) : 0;
          const wdrCost  = costBasis * costFrac;
          const wdrGain  = Math.max(0, wdrAmt - wdrCost);
          const totalMo  = (s.years || 0) * 12 + m;
          const ltcgFrac = totalMo > 12 ? Math.min((totalMo - 12) / totalMo, 1) : 0;
          yearLTCGGain += wdrGain * ltcgFrac;
          yearSTCGGain += wdrGain * (1 - ltcgFrac);
          costBasis = Math.max(0, costBasis - wdrCost);
          balance -= wdrAmt; extraWdrTotal += wdrAmt;
        }
        costBasis += monthlySIP;
      }

      if (isBankMode) {
        const opening  = balance;
        const interest = opening * monthlyRate;
        partialInterest += interest;
        balance += interest + monthlySIP;
        if (!isFD) costBasis += monthlySIP;
        // Capture monthly row
        absoluteMonth++;
        cumBankInterest += interest;
        const mTax = interest * taxRate;
        cumBankTax += mTax;
        monthlyRows.push({
          month: absoluteMonth,
          startValue:   opening,
          endValue:     balance,
          monthInterest: interest,
          cumInterest:  cumBankInterest,
          taxThisMonth: mTax,
          cumTax:       cumBankTax,
          totalInvested: isFD ? (s.lumpsum || 0) : absoluteMonth * (s.monthlySIP || 0),
          inflAdj:      balance / Math.pow(1 + inflR, absoluteMonth),
        });
      } else {
        balance = balance * (1 + monthlyRate) + monthlySIP;
      }
      simMonth++;
      if (simMonth > 12) { simMonth = 1; simYear++; }
    }

    const partialInvested = sipThisYear * extraMonths;
    if (!isBankMode) totalInvested += partialInvested;
    else if (isRD)   totalInvested += partialInvested;

    if (isBankMode) {
      partialInterestTax = partialInterest * taxRate;
      totalBankInterest    += partialInterest;
      totalBankInterestTax += partialInterestTax;
    }

    const totalYearFrac = (s.years || 0) + extraMonths / 12;
    const partialCGTax  = !isBankMode && !isDebt
      ? Math.max(0, yearLTCGGain - 125000) * 0.125 + yearSTCGGain * 0.20
      : 0;
    rows.push({
      year: totalYearFrac,
      monthlySIP:       sipThisYear,
      startValue,
      endValue:         balance,
      inflAdj:          balance / Math.pow(1 + (s.inflationRate || 5) / 100, totalYearFrac),
      totalInvested,
      extraInvThisYear: 0,
      extraWdrThisYear: 0,
      cgLTCGGain:       yearLTCGGain,
      cgSTCGGain:       yearSTCGGain,
      cgTax:            partialCGTax,
      yearInterest:     partialInterest,
      yearInterestTax:  partialInterestTax,
    });
  }
  const last          = rows[rows.length - 1];
  const totalGain     = last.endValue - last.totalInvested;
  const totalCGTax    = rows.reduce((sum, r) => sum + r.cgTax, 0);
  const totalLTCGGain = rows.reduce((sum, r) => sum + r.cgLTCGGain, 0);
  const totalSTCGGain = rows.reduce((sum, r) => sum + r.cgSTCGGain, 0);
  return {
    rows, totalInvested: last.totalInvested, finalValue: last.endValue,
    finalInflAdj: last.inflAdj, totalGain, extraInvTotal, extraWdrTotal,
    absoluteReturn: last.totalInvested > 0 ? (totalGain / last.totalInvested) * 100 : 0,
    totalCGTax, totalLTCGGain, totalSTCGGain, cgIsDebt: isDebt,
    totalBankInterest, totalBankInterestTax,
    monthlyRows: isBankMode ? monthlyRows : undefined,
  };
}

// ── SWP CALCULATOR ────────────────────────────────────────────────────────────

function calcSWP(s) {
  const monthlyRate = s.returnRate / 100 / 12;
  const extraWdr = s.extraWithdrawals || [];
  const extraInv = s.extraInvestments || [];
  let balance = s.lumpsum, withdrawal = s.monthlyWithdrawal, totalWithdrawn = 0;
  let depletionYear = null, extraWdrTotal = 0, extraInvTotal = 0;
  const [startM, startY] = (s.startDate || "0-2026").split("-").map(Number);
  const now = new Date();
  const yearsFromNow = Math.max(0, (startY - now.getFullYear()) + (startM - now.getMonth()) / 12);
  const inflWithdrawal = withdrawal / Math.pow(1 + s.inflationRate / 100, yearsFromNow);
  const rows = [];

  for (let yr = 1; yr <= s.years; yr++) {
    const startValue = balance;
    const wThisYear = withdrawal;
    let yearExtraWdr = 0, yearExtraInv = 0;

    for (let m = 1; m <= 12; m++) {
      const wdrAmt = extraWdr.reduce((sum, e) => sum + (matchExtra(e, yr, m) ? e.amount : 0), 0);
      if (wdrAmt > 0) { balance -= wdrAmt; totalWithdrawn += wdrAmt; yearExtraWdr += wdrAmt; extraWdrTotal += wdrAmt; }
      const invAmt = extraInv.reduce((sum, e) => sum + (matchExtra(e, yr, m) ? e.amount : 0), 0);
      if (invAmt > 0) { balance += invAmt; yearExtraInv += invAmt; extraInvTotal += invAmt; }
      balance = balance * (1 + monthlyRate) - withdrawal;
    }

    totalWithdrawn += wThisYear * 12;
    const endValue = balance;
    if (depletionYear === null && endValue <= 0) depletionYear = yr;

    rows.push({
      year: yr,
      monthlyWithdrawal: wThisYear,
      startValue,
      endValue,
      inflAdj: endValue / Math.pow(1 + s.inflationRate / 100, yr),
      totalWithdrawn,
      extraWdrThisYear: yearExtraWdr,
      extraInvThisYear: yearExtraInv,
    });
    withdrawal = withdrawal * (1 + s.stepUp / 100);
  }

  const last = rows[rows.length - 1];
  return {
    rows, inflWithdrawal, finalValue: last.endValue, finalInflAdj: last.inflAdj,
    totalWithdrawn, depletionYear, extraWdrTotal, extraInvTotal,
  };
}

// ── LOAN / EMI CALCULATOR ─────────────────────────────────────────────────────

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function monthLabel(startMonth, startYear, offset) {
  const d = new Date(startYear, startMonth + offset);
  return `${MONTHS[d.getMonth()]}-${d.getFullYear()}`;
}

const EMPTY_EMI_RESULT = {
  emi: 0, baseEmi: 0, rows: [], totalPaid: 0, totalInterest: 0, totalPrepaid: 0,
  paidOffMonth: "—", yearly: [], baseInterest: 0, interestSaved: 0, monthsSaved: 0,
};

function calcEMI(s) {
  if (!s.loanAmount || s.loanAmount <= 0 || !s.years || s.years <= 0 || !s.annualRate || s.annualRate <= 0)
    return EMPTY_EMI_RESULT;

  const r   = s.annualRate / 100 / 12;
  const n   = s.years * 12;
  const [sm, sy] = s.startDate.split("-").map(Number);

  const baseEmi = r === 0
    ? s.loanAmount / n
    : s.loanAmount * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1);

  const prepayments = s.extraPayments || [];
  const getExtras = (curM, curY) => prepayments.filter(e => {
    if (e.type === "onetime")   return e.month === curM && e.year === curY;
    if (e.type === "recurring") return e.recMonth === curM && curY >= e.recStartYear && curY <= e.recEndYear;
    return false;
  });

  let balance = s.loanAmount;
  let currentEmi = baseEmi;
  const rows = [];

  for (let i = 0; i < n && balance > 0.005; i++) {
    const totalM = sm + i;
    const curM   = totalM % 12;
    const curY   = sy + Math.floor(totalM / 12);
    const startVal = balance;

    const monthExtras = getExtras(curM, curY);
    let prepaidThisMonth = 0;
    for (const ep of monthExtras) {
      const amt = Math.min(ep.amount, balance);
      balance -= amt;
      prepaidThisMonth += amt;
      if (ep.mode === "reduce_emi") {
        const remEMIs = n - i - 1;
        if (remEMIs > 0 && balance > 0.005) {
          currentEmi = r === 0
            ? balance / remEMIs
            : balance * r * Math.pow(1 + r, remEMIs) / (Math.pow(1 + r, remEMIs) - 1);
        }
      }
    }

    if (balance <= 0.005) {
      rows.push({ idx: i + 1, monthEmi: 0, startVal, principal: 0, interest: 0,
        remaining: 0, month: monthLabel(sm, sy, i), prepaid: prepaidThisMonth, isPrepay: true });
      break;
    }

    const interest  = balance * r;
    const principal = Math.min(currentEmi - interest, balance);
    balance = Math.max(0, balance - principal);

    rows.push({
      idx: i + 1, monthEmi: currentEmi, startVal, principal, interest,
      remaining: balance, month: monthLabel(sm, sy, i),
      prepaid: prepaidThisMonth, isPrepay: prepaidThisMonth > 0,
    });
  }

  const totalPaid     = rows.reduce((a, r) => a + r.monthEmi + r.prepaid, 0);
  const totalInterest = rows.reduce((a, r) => a + r.interest, 0);
  const totalPrepaid  = rows.reduce((a, r) => a + r.prepaid, 0);
  const paidOffMonth  = rows.length > 0 ? rows[rows.length - 1].month : "—";
  const baseInterest  = baseEmi * n - s.loanAmount;
  const interestSaved = Math.max(0, baseInterest - totalInterest);
  const monthsSaved   = Math.max(0, n - rows.length);

  const yearly = [];
  for (let y = 0; y < Math.ceil(rows.length / 12); y++) {
    const slice = rows.slice(y * 12, (y + 1) * 12);
    if (!slice.length) break;
    yearly.push({
      year: y + 1,
      principal: Math.round(slice.reduce((a, r) => a + r.principal, 0)),
      interest:  Math.round(slice.reduce((a, r) => a + r.interest, 0)),
      balance:   Math.round(slice[slice.length - 1].remaining),
      prepaid:   Math.round(slice.reduce((a, r) => a + r.prepaid, 0)),
    });
  }

  return { emi: baseEmi, currentEmi, rows, totalPaid, totalInterest, totalPrepaid,
    paidOffMonth, yearly, baseInterest, interestSaved, monthsSaved };
}

// ── XIRR / RETURNS CALCULATOR ─────────────────────────────────────────────────

function addPeriods(startM, startY, count, freq) {
  const step = freq === "Monthly" ? 1 : freq === "Quarterly" ? 3 : freq === "Half-yearly" ? 6 : 12;
  const dates = [];
  let m = startM, y = startY;
  for (let i = 0; i < count; i++) {
    dates.push({ month: m, year: y });
    m += step;
    while (m >= 12) { m -= 12; y++; }
  }
  return dates;
}

function dateToDecimalYear(m, y) { return y + m / 12; }

function calcXIRR(cashFlows) {
  if (!cashFlows.length) return 0;
  const base = cashFlows[0].decYear;
  const t    = cashFlows.map(c => c.decYear - base);
  const npv  = r => cashFlows.reduce((s, c, i) => s + c.amount / Math.pow(1 + r, t[i]), 0);
  const dnpv = r => cashFlows.reduce((s, c, i) => s - t[i] * c.amount / Math.pow(1 + r, t[i] + 1), 0);
  let r = 0.1;
  for (let iter = 0; iter < 200; iter++) {
    const f = npv(r), df = dnpv(r);
    if (Math.abs(df) < 1e-12) break;
    const nr = r - f / df;
    if (Math.abs(nr - r) < 1e-8) { r = nr; break; }
    r = Math.max(-0.999, nr);
  }
  return isFinite(r) ? r * 100 : null;
}

function calcReturns(s) {
  const calculatedMaturityDate = (() => {
    const invDates = addPeriods(s.invStartM, s.invStartY, s.invCount, s.frequency);
    const lastInv  = invDates[invDates.length - 1];
    let lastWith   = lastInv;
    if (s.withAmount > 0 && s.withCount > 0) {
      const wDates = addPeriods(s.withStartM, s.withStartY, s.withCount, s.withFrequency);
      lastWith = wDates[wDates.length - 1];
    }
    const invDY  = dateToDecimalYear(lastInv.month, lastInv.year);
    const withDY = dateToDecimalYear(lastWith.month, lastWith.year);
    const maxDY  = Math.max(invDY, withDY);
    let m = Math.floor((maxDY % 1) * 12) + 1, y = Math.floor(maxDY);
    if (m >= 12) { m = 0; y++; }
    return { month: m, year: y };
  })();

  const rows = [];
  const invDates = addPeriods(s.invStartM, s.invStartY, s.invCount, s.frequency);
  for (const d of invDates)
    rows.push({ label: "Investment", month: d.month, year: d.year, amount: -s.invAmount, decYear: dateToDecimalYear(d.month, d.year) });

  if (s.withAmount > 0 && s.withCount > 0) {
    const wDates = addPeriods(s.withStartM, s.withStartY, s.withCount, s.withFrequency);
    for (const d of wDates)
      rows.push({ label: "Withdrawal", month: d.month, year: d.year, amount: +s.withAmount, decYear: dateToDecimalYear(d.month, d.year) });
  }
  if (s.maturityAmount > 0)
    rows.push({ label: "Maturity", month: calculatedMaturityDate.month, year: calculatedMaturityDate.year, amount: +s.maturityAmount, decYear: dateToDecimalYear(calculatedMaturityDate.month, calculatedMaturityDate.year) });

  rows.sort((a, b) => a.decYear - b.decYear);

  let totalInvested = 0, totalReceived = 0, idx = 0;
  const numbered = rows.map(r => {
    if (r.amount < 0) totalInvested += Math.abs(r.amount);
    else              totalReceived += r.amount;
    return { ...r, idx: ++idx, totalInvested, totalReceived };
  });

  const xirr = calcXIRR(numbered.map(r => ({ amount: r.amount, decYear: r.decYear })));
  return { rows: numbered, totalInvested, totalReceived, netReturn: totalReceived - totalInvested, xirr, calculatedMaturityDate };
}

// ── REMAINING LOAN BALANCE (for net worth) ────────────────────────────────────

function getRemainingBalance(loanItem) {
  const now = new Date();
  const [sm, sy] = loanItem.startDate.split("-").map(Number);
  const elapsed = (now.getFullYear() - sy) * 12 + (now.getMonth() - sm);
  if (elapsed <= 0) return loanItem.loanAmount;
  const { rows } = calcEMI(loanItem);
  if (!rows.length || elapsed >= rows.length) return 0;
  return rows[Math.min(elapsed - 1, rows.length - 1)].remaining;
}

// ── AI PROMPT BUILDER ─────────────────────────────────────────────────────────

function buildAiPrompt({ newR, oldR, sipItems, swpItems, loanItems, expenseItems, yearlyExpenses, epfMonthly, holdings, otherIncomes, yearlyOtherIncomes, goals, bankBalance, goalFundingPcts, cryptoPriceMap, goldData }) {
  const fmt = n => `₹${Math.round(n).toLocaleString("en-IN")}`;

  // ── Income & cash-flow computations ──────────────────────────────────────────
  const salary = (newR && oldR)
    ? Math.max(newR.monthly.finalInHand, oldR.monthly.finalInHand)
    : (newR?.monthly.finalInHand ?? oldR?.monthly.finalInHand ?? 0);

  const winnerLabel = (newR && oldR)
    ? (newR.monthly.finalInHand >= oldR.monthly.finalInHand ? "New Regime" : "Old Regime")
    : (newR ? "New Regime" : "Old Regime");

  const winnerNetBonus = (newR && oldR)
    ? (newR.monthly.finalInHand >= oldR.monthly.finalInHand ? newR : oldR).netBonus || 0
    : (newR?.netBonus ?? oldR?.netBonus ?? 0);

  const swpMonthly   = (swpItems  || []).reduce((s, i) => s + (i.monthlyWithdrawal || 0), 0);
  const mEmi         = (loanItems || []).reduce((s, i) => s + calcEMI(i).emi, 0);
  const mSip         = (sipItems  || []).reduce((s, i) => s + ((i.mode ?? "sip") === "fd" ? 0 : (i.monthlySIP || 0)), 0);
  const mInvest      = (expenseItems || []).reduce((s, e) => s + (e.isInvestment  ? (e.amount || 0) : 0), 0);
  const mNonInvest   = (expenseItems || []).reduce((s, e) => s + (!e.isInvestment ? (e.amount || 0) : 0), 0);
  const yInvest      = (yearlyExpenses || []).reduce((s, e) => s + (e.isInvestment  ? (e.amount || 0) : 0), 0);
  const yNonInvest   = (yearlyExpenses || []).reduce((s, e) => s + (!e.isInvestment ? (e.amount || 0) : 0), 0);
  const mOtherIncome = (otherIncomes || []).reduce((s, e) => s + (e.amount || 0), 0);
  const yOtherIncome = (yearlyOtherIncomes || []).reduce((s, e) => s + (e.amount || 0), 0);
  const totalInflow  = salary + swpMonthly + epfMonthly + mOtherIncome;
  const totalOutflow = mEmi + mSip + epfMonthly + mInvest + mNonInvest;
  const surplus      = totalInflow - totalOutflow;
  const yearlyInflow  = totalInflow * 12 + yOtherIncome + winnerNetBonus;
  const yearlyOutflow = totalOutflow * 12 + yInvest + yNonInvest;
  const yearlySurplus = yearlyInflow - yearlyOutflow;

  const savingsRate  = yearlyInflow > 0 ? (yearlySurplus / yearlyInflow) * 100 : 0;
  const dti          = yearlyInflow > 0 ? ((mEmi * 12) / yearlyInflow) * 100 : 0;
  const yInvestTotal = (mSip + epfMonthly + mInvest) * 12 + yInvest;
  const investRate   = yearlyInflow > 0 ? (yInvestTotal / yearlyInflow) * 100 : 0;

  const _emrgHoldings = (holdings?.items || [])
    .filter(h => h.category === "emergency" || /emergency/i.test(h.label || ""))
    .reduce((s, h) => s + (h.amount || 0), 0);
  const emergencyMonths = mNonInvest > 0
    ? Math.round(((bankBalance || 0) + _emrgHoldings) / mNonInvest * 10) / 10
    : 0;

  // ── Goals block ───────────────────────────────────────────────────────────────
  const MNA = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  let goalsBlock = "  None configured yet";
  if (goals && goals.length > 0) {
    const todayMs = Date.now();
    goalsBlock = goals.map((g, i) => {
      const pct = goalFundingPcts?.[i] != null ? Math.round(goalFundingPcts[i] * 100) : null;
      const rawDate = g.targetDate || g.retirementDate;
      let dateStr = "";
      if (rawDate) {
        const parts = rawDate.split("-");
        const yr = parseInt(parts[0], 10);
        const mo = parseInt(parts[1], 10);
        const targetMs = new Date(yr, mo, 1).getTime();
        const yearsAway = Math.round(((targetMs - todayMs) / (365.25 * 24 * 3600 * 1000)) * 10) / 10;
        dateStr = ` by ${MNA[mo] || "?"} ${yr} (${yearsAway > 0 ? `${yearsAway} yrs away` : "past due"})`;
      }
      const fundingStr = pct != null ? ` — ${pct}% funded` : "";
      const targetStr  = g.targetAmount ? ` Target ${fmt(g.targetAmount)}` : "";
      const typeTag    = g.type === "retirement" ? " [Retirement]" : "";
      return `  - ${g.name}${typeTag}:${targetStr}${dateStr}${fundingStr}`;
    }).join("\n");
  }

  // ── Insurance block ───────────────────────────────────────────────────────────
  const allExp    = [...(expenseItems || []), ...(yearlyExpenses || [])];
  const yearlySet = new Set(yearlyExpenses || []);
  const insByType = {};
  allExp.filter(e => e.insuranceType).forEach(e => {
    if (!insByType[e.insuranceType]) insByType[e.insuranceType] = { amount: 0, isYearly: yearlySet.has(e) };
    insByType[e.insuranceType].amount += (e.amount || 0);
  });
  const insOrder = [
    { key: "health",  label: "Health"    },
    { key: "life",    label: "Life/Term" },
    { key: "vehicle", label: "Vehicle"   },
    { key: "home",    label: "Home"      },
    { key: "other",   label: "Other"     },
  ];
  const insuranceBlock = insOrder.map(t => {
    const entry = insByType[t.key];
    if (entry) {
      const amtStr = entry.isYearly ? `${fmt(entry.amount)}/yr` : `${fmt(entry.amount)}/mo`;
      return `  ${t.label}: ✓ (${amtStr} tagged)`;
    }
    if (t.key === "health" || t.key === "life" || t.key === "vehicle") {
      return `  ${t.label}: ✗ (not tagged — verify if you have this cover)`;
    }
    return null;
  }).filter(Boolean).join("\n") || "  No insurance expenses tagged yet";

  // ── Investment lines ──────────────────────────────────────────────────────────
  const sipLines = (sipItems || []).map(i => {
    const r    = calcSIP(i);
    const mode = i.mode ?? "sip";
    if (mode === "fd") {
      const comp = i.compounding ?? "quarterly";
      return `  - ${i.name} [Fixed Deposit]: ${fmt(i.lumpsum)} principal → ${fmt(r.finalValue)} maturity in ${i.years} yrs @ ${i.returnRate}% p.a. (${comp})`;
    }
    if (mode === "rd") {
      return `  - ${i.name} [Recurring Deposit]: ${fmt(i.monthlySIP)}/mo → ${fmt(r.finalValue)} maturity in ${i.years} yrs @ ${i.returnRate}% p.a.`;
    }
    const cat = FUND_CATEGORIES.find(c => c.value === (i.category ?? "index"));
    const tag = cat ? ` [${cat.label} · ${cat.risk} risk]` : "";
    return `  - ${i.name}${tag}: ${fmt(i.monthlySIP)}/mo → ${fmt(r.finalValue)} corpus in ${i.years} yrs @ ${i.returnRate}% p.a.`;
  }).join("\n") || "  None";

  const loanLines = (loanItems || []).map(i => {
    const r = calcEMI(i);
    return `  - ${i.name}: EMI ${fmt(r.emi)}/mo | Principal ${fmt(i.loanAmount)} @ ${i.annualRate}% p.a. over ${i.years} yrs`;
  }).join("\n") || "  None";

  const investExpLines  = (expenseItems || []).filter(e => e.isInvestment).map(e => `    • ${e.label}: ${fmt(e.amount)}/mo`).join("\n");
  const regularExpLines = (expenseItems || []).filter(e => !e.isInvestment).map(e => `    • ${e.label}: ${fmt(e.amount)}/mo`).join("\n");
  const yInvestLines    = (yearlyExpenses || []).filter(e => e.isInvestment).map(e => `    • ${e.label}: ${fmt(e.amount)}/yr`).join("\n");
  const yNonInvestLines = (yearlyExpenses || []).filter(e => !e.isInvestment).map(e => `    • ${e.label}: ${fmt(e.amount)}/yr`).join("\n");

  const taxBlock = [
    newR ? `  New Regime: ${fmt(newR.monthly.finalInHand)}/mo in-hand | CTC ${fmt(newR.base)}/yr | Tax ${fmt(newR.totalTax)}/yr` : "",
    oldR ? `  Old Regime: ${fmt(oldR.monthly.finalInHand)}/mo in-hand | CTC ${fmt(oldR.base)}/yr | Tax ${fmt(oldR.totalTax)}/yr` : "",
    (newR && oldR)
      ? `  Best Regime: ${winnerLabel} (saves ${fmt(Math.abs(newR.monthly.finalInHand - oldR.monthly.finalInHand))}/mo vs the other)`
      : `  Using: ${winnerLabel}`,
  ].filter(Boolean).join("\n");

  // ── Improved Net Worth ────────────────────────────────────────────────────────
  const GOLD_TROY_TO_GRAM = 31.1035;
  const GOLD_IMPORT_DUTY  = 1.15;
  const nwSipCap     = (sipItems  || []).reduce((s, i) => s + (i.lumpsum || 0), 0);
  const nwHoldings   = holdings?.items   || [];
  const nwStocks     = holdings?.stocks  || [];
  const nwCryptos    = holdings?.cryptos || [];
  const nwGolds      = holdings?.golds   || [];
  const nwTotalLiabilities = (loanItems || []).reduce((s, i) => s + getRemainingBalance(i), 0);
  const nwStockTotal = nwStocks
    .filter(s => s.units && s.avgCostINR)
    .reduce((s, st) => s + st.units * st.avgCostINR, 0);
  const nwCryptoTotal = nwCryptos.reduce((s, c) => {
    const d = (cryptoPriceMap || {})[c.symbol];
    return s + (d ? (d.priceINR ?? 0) * (c.units ?? 0) : 0);
  }, 0);
  const pricePerOz = goldData?.pricePerOz ?? 0;
  const nwGoldTotal = nwGolds.reduce((s, g) =>
    s + (g.grams ?? 0) * (pricePerOz / GOLD_TROY_TO_GRAM) * ((g.karat ?? 24) / 24) * GOLD_IMPORT_DUTY,
  0);
  const nwTotalAssets = nwSipCap
    + nwHoldings.reduce((s, it) => s + (it.amount || 0), 0)
    + nwStockTotal
    + nwCryptoTotal
    + nwGoldTotal
    + (bankBalance || 0);

  const nwAssetLines = [
    nwSipCap > 0 && `  - Investment capital (SIP/FD/RD/EPF/NPS): ${fmt(nwSipCap)}`,
    ...nwStocks.filter(s => s.units && s.avgCostINR).map(s =>
      `  - ${s.symbol} — ${s.name}: ${s.units} units × ${fmt(s.avgCostINR)} avg = ${fmt(s.units * s.avgCostINR)} book value`),
    ...nwCryptos.map(c => {
      const d = (cryptoPriceMap || {})[c.symbol];
      const val = d ? (d.priceINR ?? 0) * (c.units ?? 0) : null;
      return val != null
        ? `  - ${c.symbol} (crypto): ${c.units} units × ${fmt(d.priceINR)} = ${fmt(val)} (live INR price)`
        : `  - ${c.symbol} (crypto): ${c.units} units (price unavailable)`;
    }),
    ...nwGolds.map(g => {
      const pricePerGram = pricePerOz > 0 ? (pricePerOz / GOLD_TROY_TO_GRAM) * ((g.karat ?? 24) / 24) * GOLD_IMPORT_DUTY : 0;
      const val = g.grams * pricePerGram;
      return pricePerOz > 0
        ? `  - Gold ${g.karat ?? 24}kt: ${g.grams}g × ${fmt(pricePerGram)}/g = ${fmt(val)} (live spot + duty)`
        : `  - Gold ${g.karat ?? 24}kt: ${g.grams}g (live price unavailable)`;
    }),
    ...nwHoldings.map(it => `  - ${it.label} [${it.category || "other"}]: ${fmt(it.amount)}`),
    (bankBalance > 0) && `  - Bank/liquid savings: ${fmt(bankBalance)} (${emergencyMonths} months of expenses)`,
  ].filter(Boolean).join("\n") || "  No assets recorded yet";

  // ── Scheduled transactions ────────────────────────────────────────────────────
  const sipSchedLines = (sipItems || [])
    .filter(i => (i.extraInvestments?.length || 0) + (i.extraWithdrawals?.length || 0) > 0)
    .flatMap(i => [
      `  [SIP: ${i.name}]`,
      ...(i.extraInvestments || []).map(e =>
        e.type === "onetime"
          ? `    + ${fmt(e.amount)} one-off in ${MNA[e.month - 1]} of Year ${e.year}`
          : `    + ${fmt(e.amount)}/yr recurring every ${MNA[e.recMonth - 1]}, Yr ${e.fromYear}–${e.toYear}`),
      ...(i.extraWithdrawals || []).map(e =>
        e.type === "onetime"
          ? `    − ${fmt(e.amount)} withdrawal in ${MNA[e.month - 1]} of Year ${e.year}`
          : `    − ${fmt(e.amount)}/yr withdrawal every ${MNA[e.recMonth - 1]}, Yr ${e.fromYear}–${e.toYear}`),
    ]);
  const loanSchedLines = (loanItems || [])
    .filter(i => (i.extraPayments?.length || 0) > 0)
    .flatMap(i => [
      `  [Loan: ${i.name}]`,
      ...(i.extraPayments || []).map(e =>
        e.type === "onetime"
          ? `    − ${fmt(e.amount)} prepayment in ${MNA[e.month]} ${e.year} (${e.mode === "reduce_emi" ? "reduce EMI" : "shorten loan"})`
          : `    − ${fmt(e.amount)}/yr every ${MNA[e.recMonth]}, ${e.recStartYear}–${e.recEndYear} (${e.mode === "reduce_emi" ? "reduce EMI" : "shorten loan"})`),
    ]);
  const schedBlock = [...sipSchedLines, ...loanSchedLines].join("\n") || "  None";

  return `You are a certified financial planner (CFP) specializing in Indian personal finance. Analyze this person's complete financial data and provide a comprehensive financial health assessment.

=== TAX & INCOME ===
${taxBlock || "  No salary data provided yet"}

=== MONTHLY CASH FLOW ===
Inflows:
  - Salary (${winnerLabel}): ${fmt(salary)}/mo
${epfMonthly > 0 ? `  - EPF (employer + employee, counted as investment): ${fmt(epfMonthly)}/mo` : ""}
${swpMonthly > 0 ? `  - SWP portfolio withdrawals: ${fmt(swpMonthly)}/mo` : ""}
${mOtherIncome > 0 ? (otherIncomes || []).map(e => `  - ${e.label}: ${fmt(e.amount)}/mo`).join("\n") : ""}
  Total Monthly Inflow: ${fmt(totalInflow)}/mo

Outflows:
${mEmi > 0    ? `  - EMIs (${(loanItems||[]).length} loan${(loanItems||[]).length !== 1 ? "s" : ""}): ${fmt(mEmi)}/mo` : ""}
${mSip > 0    ? `  - SIP investments (${(sipItems||[]).length} instrument${(sipItems||[]).length !== 1 ? "s" : ""}): ${fmt(mSip)}/mo` : ""}
${epfMonthly > 0 ? `  - EPF investment: ${fmt(epfMonthly)}/mo` : ""}
${mInvest > 0 ? `  - Other tagged investments: ${fmt(mInvest)}/mo\n${investExpLines}` : ""}
${mNonInvest > 0 ? `  - Living expenses: ${fmt(mNonInvest)}/mo\n${regularExpLines}` : ""}
  Total Monthly Outflow: ${fmt(totalOutflow)}/mo
  Net Monthly Surplus/Deficit: ${fmt(surplus)}/mo

=== YEARLY PROJECTION ===
  Annual Inflow: ${fmt(yearlyInflow)}/yr
${winnerNetBonus > 0 ? `  - Net Annual Bonus (after tax): ${fmt(winnerNetBonus)}/yr` : ""}
${yOtherIncome > 0 ? `  One-time income: ${fmt(yOtherIncome)}/yr\n${(yearlyOtherIncomes||[]).map(e => `    • ${e.label}: ${fmt(e.amount)}/yr`).join("\n")}` : ""}
${yInvest > 0 ? `  One-time investments: ${fmt(yInvest)}/yr\n${yInvestLines}` : ""}
${yNonInvest > 0 ? `  One-time expenses: ${fmt(yNonInvest)}/yr\n${yNonInvestLines}` : ""}
  Net Annual Surplus/Deficit: ${fmt(yearlySurplus)}/yr

=== KEY RATIOS (annualised) ===
  Savings Rate:          ${savingsRate.toFixed(1)}%  (Benchmark: ≥20% healthy, ≥30% excellent)
  Debt-to-Income:        ${dti.toFixed(1)}%  (Benchmark: ≤30% safe, ≤40% caution, >40% high risk)
  Investment Rate:       ${investRate.toFixed(1)}%  (incl. SIP + EPF + tagged; Benchmark: ≥15%)
  Emergency Fund Cover:  ${emergencyMonths} months  (Benchmark: ≥6 months)

=== INVESTMENTS (SIP / FD / RD / EPF / NPS) ===
${sipLines}

=== FINANCIAL GOALS ===
${goalsBlock}

=== INSURANCE COVERAGE ===
${insuranceBlock}

=== ACTIVE LOANS ===
${loanLines}

=== SCHEDULED TRANSACTIONS ===
${schedBlock}

=== NET WORTH SNAPSHOT ===
Assets:
${nwAssetLines}
  Total Assets: ${fmt(nwTotalAssets)}
Liabilities:
${nwTotalLiabilities > 0 ? `  Outstanding loan balances: −${fmt(nwTotalLiabilities)}` : "  None"}
  Estimated Net Worth: ${fmt(nwTotalAssets - nwTotalLiabilities)}

---
Please respond with exactly these six sections (use ## for each header):

## Financial Health Score
First line must be "Score: XX/100" where XX is your holistic assessment (0 to 100) of this person's overall financial health. Then write 2-3 sentences justifying that number, considering savings rate, debt burden, emergency fund coverage, goal progress, portfolio diversification, and insurance coverage.

## Key Dimensions
Assess each of these six dimensions based on the data above: Savings Rate, Debt Load, Emergency Fund, Goal Coverage, Diversification, Insurance. For any dimension that is weak, explain WHY and give one specific action to improve it. Do not invent numbers not present in the data.

## Goal Roadmap
For each goal listed, state whether the current investment rate and timeline realistically support reaching the target. Flag any goal that appears underfunded or at risk. If no goals are set, strongly encourage creating at least one with a suggested target based on the income data.

## Top 5 Action Items
Number them 1-5. Be specific — reference actual rupee amounts from the data above. Include at least one tax-optimization tip if salary data is present.

## Risks & Blind Spots
List concrete risks: missing insurance types, emergency fund shortfall, high loan burden, asset concentration, single-income dependency, etc. If none, say so in one line.

## What's Working Well
List 2-3 genuine positives, referencing actual figures.

Keep total response under 750 words. Use Indian financial context (80C, NPS, ELSS, HRA, LTCG, etc.) where relevant. Do not use ** for bullets — use plain dashes or numbers.`;
}

module.exports = {
  calcNewTax, calcOldTax, calcSIP, calcSWP, calcEMI,
  calcReturns, buildAiPrompt, getRemainingBalance,
  FUND_CATEGORIES,
};
