// ─────────────────────────────────────────────────────────────────────────────
// BACKEND CALCULATIONS  •  functions/calc.js
// Pure JavaScript ports of every calculation from the frontend.
// No React, no browser APIs — just plain Node.js.
// ─────────────────────────────────────────────────────────────────────────────

const VALUES = require("./values.config");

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
    const totalExempt     = 75000 + nps + flexUsed;
    const taxable         = Math.max(0, beforeTax - totalExempt);
    const empPF           = actualBase * (s.empPFp ?? 0) / 100;
    const vpf             = s.vpf ?? 0;
    const empNPSSelf      = Math.min(s.empNPSSelf ?? 0, actualBase * 0.10);
    const empNPS1B        = Math.min(s.empNPS1B   ?? 0, 50000);
    const otherPayrollDed = s.otherPayrollDed ?? 0;
    const monthlyOtherDed = (empPF + vpf + nps + empNPSSelf + empNPS1B + (s.profTax ?? 0) + (s.otherCharges ?? 0) + otherPayrollDed) / 12;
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
  const finalInHand = incomeAfterTax - empPF - vpf - nps - empNPSSelf - empNPS1B - (s.profTax ?? 0) - (s.otherCharges ?? 0) - otherPayrollDed;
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

  return {
    base, mode, daAmount, actualBase, hra, flex, flexP, empEPF, beforeTax, stdDed,
    totalExempt, flexUsed, npsLimit, nps, empNPS: nps,
    taxableIncome, baseTax, rebate, marginal_relief, surcharge, cess, totalTax,
    incomeAfterTax, empPF, vpf, otherPayrollDed, empNPSSelf, empNPS1B, finalInHand,
    slabBreakdown, effectiveTaxRate,
    bonuses, totalBonus, bonusTax, netBonus,
    monthly: { finalInHand: finalInHand / 12, totalTax: totalTax / 12 },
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
    const gpf            = s.gpf ?? 0;
    const vpf            = s.vpf ?? 0;
    const c80C           = Math.min(s.sec80C ?? 0, 150000);
    const c80CAggregate  = Math.min(c80C + gpf + vpf + empNPSSelf, 150000);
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
                           flexUsed + stdDed + hraExempt;
    const taxable        = Math.max(0, beforeTax - totalExempt);
    const empPF          = actualBase * (s.empPFp ?? 0) / 100;
    const otherPayrollDed = s.otherPayrollDed ?? 0;
    const monthlyOtherDed = (empPF + vpf + c80CCD2 + gpf + empNPSSelf + empNPS1B + (s.profTax ?? 0) + (s.otherCharges ?? 0) + otherPayrollDed) / 12;
    return { actualBase, hra, flex, flexP, empEPF, beforeTax, base, daAmount,
             hraExempt, d80CCD2Limit, c80CCD2, empNPSSelf, empNPS1B, gpf, vpf,
             c80C, c80CCD, c80CAggregate, c80DSelf, c80DParent, c80DD, c80DDB, c80E, c80U,
             c80TTA, c80EEB, c80GGA, c80GGC, c24B, c80EE, c80EEA,
             flexUsed, totalExempt, taxable, empPF, otherPayrollDed, monthlyOtherDed };
  }

  // ── Base salary ──────────────────────────────────────────────────────────────
  const g0 = oldTaxGross(s.ctc, s.monthlyBasic);
  const { actualBase, hra, flex, flexP, empEPF, beforeTax, base, daAmount,
          hraExempt, d80CCD2Limit, c80CCD2, empNPSSelf, empNPS1B, gpf, vpf,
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
  const finalInHand = incomeAfterTax - empPF - vpf - c80CCD2 - gpf - empNPSSelf - empNPS1B - (s.profTax ?? 0) - (s.otherCharges ?? 0) - otherPayrollDed;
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

  return {
    base, mode, daAmount, actualBase, hra, flex, flexP, empEPF, beforeTax, stdDed, totalExempt,
    taxableIncome, baseTax, rebate, marginal_relief, surcharge, cess, totalTax, hraExempt, flexUsed,
    incomeAfterTax, empPF, vpf, otherPayrollDed, empNPS: c80CCD2,
    gpf, empNPSSelf, empNPS1B, finalInHand, slabBreakdown, effectiveTaxRate,
    selfLimit, parentLimit, d80DDLimit, d80DDBLimit, d80ULimit, d80CCD2Limit, b24BLimit,
    c80C, c80CCD, c80CCD2, c80CAggregate, c80DSelf, c80DParent, c80DD, c80DDB, c80E, c80U,
    c80TTA, c80EEB, c80GGA, c80GGC, c24B, c80EE, c80EEA,
    bonuses, totalBonus, bonusTax, netBonus,
    monthly: { finalInHand: finalInHand / 12, totalTax: totalTax / 12 },
  };
}

// ── SIP CALCULATOR ────────────────────────────────────────────────────────────

// Skips entries already baked into the simulation's starting balance (applied:true).
// The dashboard's auto-apply effect and performRollover both set applied:true on
// one-time extras whose date has passed; without this guard, calcSIP would
// re-add the amount on top of the already-incremented lumpsum, double-counting it.
function matchExtra(e, yr, m) {
  if (e.applied)              return false;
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
    let lastDate = lastInv;
    if (s.withCount > 0) {
      // Use withdrawal period for maturity even when amount is 0 — zero-amount
      // withdrawals define the timeline without adding cash-flow rows.
      const wDates = addPeriods(s.withStartM, s.withStartY, s.withCount, s.withFrequency);
      const lastW  = wDates[wDates.length - 1];
      // Compare using integer epoch to avoid floating-point rounding errors
      if (lastW.year * 12 + lastW.month > lastDate.year * 12 + lastDate.month)
        lastDate = lastW;
    }
    // Maturity = one month after the last investment or withdrawal date
    const m = lastDate.month + 1;
    return m < 12
      ? { month: m, year: lastDate.year }
      : { month: 0, year: lastDate.year + 1 };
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

  // Matches: emergency/emerg* (typo-tolerant prefix), contingency, safety net, rainy day, buffer fund
  const isEmergencyFund = str => /emerg|contingency|safety[\s_-]?net|rainy[\s_-]?day|buffer[\s_-]?fund/i.test(str || "");
  const _emrgHoldings = (holdings?.items || [])
    .filter(h => h.category === "emergency" || isEmergencyFund(h.label))
    .reduce((s, h) => s + (h.amount || 0), 0);
  const _emrgSips = (sipItems || [])
    .filter(i => isEmergencyFund(i.name))
    .reduce((s, i) => {
      if ((i.mode ?? "sip") === "fd") return s + (i.lumpsum || 0);
      if ((i.mode ?? "sip") === "rd") return s + (i.monthlySIP || 0) * (i.totalMonths || (i.years || 0) * 12);
      return s;
    }, 0);
  const emergencyMonths = mNonInvest > 0
    ? Math.round(((bankBalance || 0) + _emrgHoldings + _emrgSips) / mNonInvest * 10) / 10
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
  const GOLD_IMPORT_DUTY  = VALUES.constants.goldImportDuty;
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

// ── SHARED TOPIC PROMPT HELPERS ───────────────────────────────────────────────

const RISK_ALLOC = {
  very_conservative: { equity: 20, debt: 70, gold: 10, label: "Very Conservative (20% equity / 70% debt / 10% gold)" },
  conservative:      { equity: 40, debt: 50, gold: 10, label: "Conservative (40% equity / 50% debt / 10% gold)" },
  moderate:          { equity: 60, debt: 30, gold: 10, label: "Moderate (60% equity / 30% debt / 10% gold)" },
  aggressive:        { equity: 80, debt: 15, gold:  5, label: "Aggressive (80% equity / 15% debt / 5% gold)" },
  very_aggressive:   { equity: 90, debt:  5, gold:  5, label: "Very Aggressive (90%+ equity, crypto exposure acceptable)" },
};

function topicPreamble(topic, ageGroup, riskAppetite) {
  const risk = RISK_ALLOC[riskAppetite];
  return `You are a certified financial planner (CFP) specialising in Indian personal finance. Analyse ONLY the ${topic} dimension of this person's data — do not repeat information that belongs to other topics.
Age group: ${ageGroup || "not specified"}. Risk appetite: ${riskAppetite || "not specified"}${risk ? ` — ${risk.label}` : ""}.
Do NOT recommend specific mutual fund schemes, stocks, insurance policies, or any named financial product. Recommend only asset categories and general principles. Use Indian financial context (80C, NPS, ELSS, LTCG, STCG, HRA, etc.) where relevant. Do not use ** for bullets — use plain dashes or numbers.`;
}

// ── PORTFOLIO & ASSET ALLOCATION PROMPT ───────────────────────────────────────

function buildPortfolioPrompt({ sipItems = [], holdings = {}, bankBalance = 0,
  cryptoPriceMap = {}, goldData = null, newR, oldR, ageGroup, riskAppetite }) {

  const fmt = n => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const GOLD_TROY_TO_GRAM = 31.1035, GOLD_IMPORT_DUTY = VALUES.constants.goldImportDuty;

  // ── Classify each sipItem by true instrument type — never default non-MF items to equity ──
  const EQUITY_CATS = new Set(["index","large_cap","mid_cap","small_cap","multi_cap","elss","international"]);
  const HYBRID_CATS = new Set(["hybrid"]);
  const DEBT_CATS   = new Set(["debt"]);
  const GOLD_CATS   = new Set(["gold"]);

  let sipEquity = 0, sipHybrid = 0, sipDebt = 0, sipGold = 0;
  let totalEPF = 0, totalNPS = 0, totalPPF = 0, totalFD = 0, totalBankRD = 0;
  const mfLines = [], epfLines = [], npsLines = [], ppfLines = [], fdLines = [], bankRDLines = [];

  for (const i of (sipItems || [])) {
    const mode        = i.mode ?? "sip";
    const itype       = i.instrumentType;
    const corpus      = i.lumpsum || 0;      // current / existing value today
    const monthly     = i.monthlySIP || 0;   // ongoing monthly contribution

    if (itype === "epf") {
      totalEPF += corpus;
      epfLines.push(`  - ${i.name} [EPF · provident fund]: current corpus ${fmt(corpus)}, contributing ${fmt(monthly)}/mo @ ${i.returnRate}%`);
    } else if (itype === "nps") {
      totalNPS += corpus;
      npsLines.push(`  - ${i.name} [NPS · pension fund]: current corpus ${fmt(corpus)}, contributing ${fmt(monthly)}/mo @ ${i.returnRate}%`);
    } else if (itype === "ppf") {
      totalPPF += corpus;
      ppfLines.push(`  - ${i.name} [PPF · provident fund]: current corpus ${fmt(corpus)}, contributing ${fmt(monthly)}/mo @ ${i.returnRate}%`);
    } else if (mode === "fd") {
      totalFD += corpus;
      fdLines.push(`  - ${i.name} [Fixed Deposit]: principal ${fmt(corpus)} @ ${i.returnRate}%`);
    } else if (mode === "rd") {
      totalBankRD += corpus;
      bankRDLines.push(`  - ${i.name} [Bank RD]: contributing ${fmt(monthly)}/mo @ ${i.returnRate}%`);
    } else {
      // mode === "sip" — genuine mutual fund; use category
      const cat      = i.category ?? "index";
      const catLabel = FUND_CATEGORIES.find(c => c.value === cat)?.label ?? cat;
      if (EQUITY_CATS.has(cat))      sipEquity += corpus;
      else if (HYBRID_CATS.has(cat)) sipHybrid += corpus;
      else if (DEBT_CATS.has(cat))   sipDebt   += corpus;
      else if (GOLD_CATS.has(cat))   sipGold   += corpus;
      mfLines.push(`  - ${i.name} [MF · ${catLabel}]: current corpus ${fmt(corpus)} + ${fmt(monthly)}/mo SIP @ ${i.returnRate}%${i.stepUp ? ` + ${i.stepUp}% step-up` : ""}`);
    }
  }

  const fmtSection = (lines, label) =>
    lines.length ? lines.join("\n") : `  None — no ${label} in portfolio`;

  // ── Stock holdings ──
  const stocks = holdings.stocks || [];
  const now = new Date();
  let totalStockValue = 0;
  const stockLines = stocks.map(st => {
    const live = (cryptoPriceMap && st.symbol ? null : null); // stocks use stockPriceMap — not available here; use avgCost as proxy
    const currentVal = (st.units || 0) * (st.avgCostINR || 0); // book value — live price not passed to backend for portfolio
    totalStockValue += currentVal;
    let heldMonths = 0;
    if (st.purchaseDate) {
      const [pm, py] = st.purchaseDate.split("-").map(Number);
      heldMonths = (now.getFullYear() - py) * 12 + (now.getMonth() + 1 - pm);
    }
    const taxStatus = heldMonths > 12 ? "LTCG" : heldMonths > 0 ? "STCG" : "unknown";
    return `  - ${st.symbol} (${st.name}): ${st.units} units × ${fmt(st.avgCostINR)} avg = ${fmt(currentVal)} book [${taxStatus} · held ${heldMonths}mo]`;
  }).join("\n") || "  None";

  // ── Physical gold ──
  const golds = holdings.golds || [];
  let goldValue = 0;
  const goldLines = golds.map(g => {
    const ppg = goldData?.pricePerOz ? (goldData.pricePerOz / GOLD_TROY_TO_GRAM) * (g.karat / 24) * GOLD_IMPORT_DUTY : 0;
    const val = ppg * (g.grams || 0);
    goldValue += val;
    return `  - Gold ${g.karat}kt: ${g.grams}g = ${ppg > 0 ? fmt(val) : "price unavailable"}`;
  }).join("\n") || "  None";

  // ── Crypto ──
  const cryptos = holdings.cryptos || [];
  let cryptoValue = 0;
  const cryptoLines = cryptos.map(c => {
    const d = cryptoPriceMap[c.symbol];
    const val = d ? (c.units || 0) * d.priceINR : 0;
    cryptoValue += val;
    return `  - ${c.symbol}: ${c.units} units = ${d ? fmt(val) : "price unavailable"}`;
  }).join("\n") || "  None";

  // ── Generic holdings ──
  const items = holdings.items || [];
  let propertyVal = 0, savingsVal = 0, emergencyVal = 0, otherVal = 0;
  items.forEach(it => {
    const amt = it.amount || 0;
    if (it.category === "property") propertyVal += amt;
    else if (it.category === "savings") savingsVal += amt;
    else if (it.category === "emergency") emergencyVal += amt;
    else otherVal += amt;
  });

  // ── Asset class totals ──
  const totalEquityMF  = sipEquity;
  const totalDebtMF    = sipDebt + sipHybrid * 0.4; // hybrid ~40% debt proxy
  const totalHybridMF  = sipHybrid;
  const totalGoldMF    = sipGold;
  const totalProvident = totalEPF + totalNPS + totalPPF; // fixed-income provident funds
  const totalFixedInc  = totalFD + totalBankRD;          // bank fixed/recurring deposits
  const totalEquity    = totalEquityMF + totalStockValue;
  const totalDebt      = totalDebtMF + totalFixedInc + totalProvident;
  const totalGold      = totalGoldMF + goldValue;
  const totalCash      = bankBalance + savingsVal + emergencyVal;
  const totalOther     = propertyVal + otherVal;
  const grandTotal     = totalEquity + totalDebt + totalGold + cryptoValue + totalCash + totalOther;

  const pct = v => grandTotal > 0 ? ` (${(v / grandTotal * 100).toFixed(1)}%)` : "";

  // ── Age-appropriate target equity ──
  const AGE_MID = { "20s": 25, "30s": 35, "40s": 45, "50s+": 55 };
  const ageMid = AGE_MID[ageGroup];
  const targetEquityPct = ageMid ? Math.max(10, 110 - ageMid) : null;
  const actualEquityPct = grandTotal > 0 ? (totalEquity / grandTotal * 100) : 0;
  const allocationNote = targetEquityPct
    ? `Age-based equity target (110 − ${ageMid}): ${targetEquityPct}%. Actual equity: ${actualEquityPct.toFixed(1)}%. ${Math.abs(actualEquityPct - targetEquityPct) > 15 ? "⚠ Significant deviation." : "Within range."}`
    : "Age not specified — cannot compute age-based equity target.";
  const riskTarget = RISK_ALLOC[riskAppetite];
  const riskNote = riskTarget
    ? `Risk-based equity target: ${riskTarget.equity}%. Debt target: ${riskTarget.debt}%. Gold target: ${riskTarget.gold}%.`
    : "Risk appetite not specified.";

  return `${topicPreamble("PORTFOLIO & ASSET ALLOCATION", ageGroup, riskAppetite)}

IMPORTANT — instrument classification guide used below:
  • "Equity MF" = only items with mode=sip and an equity category (index/large/mid/small/multi/ELSS/international)
  • "Hybrid MF" = only items with mode=sip and category=hybrid
  • "Debt MF"   = only items with mode=sip and category=debt
  • "Gold MF"   = only items with mode=sip and category=gold
  • "EPF"       = Employees' Provident Fund (fixed-income, ~8–8.5%, NOT equity)
  • "NPS"       = National Pension System (pension fund, NOT a mutual fund)
  • "PPF"       = Public Provident Fund (fixed-income, NOT equity)
  • "FD"        = Fixed Deposit (bank instrument, NOT equity)
  • "Bank RD"   = Bank Recurring Deposit (bank instrument, NOT equity)

=== CURRENT ASSET ALLOCATION ===
  Equity (direct stocks + equity MF only): ${fmt(totalEquity)}${pct(totalEquity)}
    - Equity MF current corpus: ${fmt(totalEquityMF)}
    - Direct stocks book value:   ${fmt(totalStockValue)}
  Debt / Fixed Income: ${fmt(totalDebt)}${pct(totalDebt)}
    - Debt MF (incl. hybrid proxy): ${fmt(totalDebtMF)}
    - EPF corpus:  ${fmt(totalEPF)}
    - NPS corpus:  ${fmt(totalNPS)}
    - PPF corpus:  ${fmt(totalPPF)}
    - FD total:    ${fmt(totalFD)}
    - Bank RD total: ${fmt(totalBankRD)}
  Hybrid MF: ${fmt(totalHybridMF)}${pct(totalHybridMF)}
  Gold (MF + physical): ${fmt(totalGold)}${pct(totalGold)}
  Crypto: ${fmt(cryptoValue)}${pct(cryptoValue)}
  Cash / Liquid: ${fmt(totalCash)}${pct(totalCash)}
  Property / Other: ${fmt(totalOther)}${pct(totalOther)}
  TOTAL PORTFOLIO: ${fmt(grandTotal)}

${allocationNote}
${riskNote}

=== EQUITY & HYBRID MUTUAL FUNDS (mode=sip only) ===
${fmtSection(mfLines, "active SIP/mutual fund")}
  Current corpus — Equity MF: ${fmt(totalEquityMF)} | Hybrid: ${fmt(totalHybridMF)} | Debt MF: ${fmt(totalDebtMF)} | Gold MF: ${fmt(totalGoldMF)}

=== PROVIDENT / PENSION FUNDS ===
${fmtSection(epfLines, "EPF")}
${fmtSection(npsLines, "NPS")}
${fmtSection(ppfLines, "PPF")}

=== BANK DEPOSITS (FD / RD) ===
${fmtSection(fdLines, "FD")}
${fmtSection(bankRDLines, "bank RD")}

=== INDIVIDUAL STOCK HOLDINGS ===
${stockLines}
  Total book value: ${fmt(totalStockValue)}

=== PHYSICAL GOLD ===
${goldLines}
  Total: ${fmt(goldValue)}

=== CRYPTO HOLDINGS ===
${cryptoLines}
  Total: ${fmt(cryptoValue)}

---
Please respond with exactly these five sections (use ## for each header):

## Asset Allocation vs Target
Compare the CURRENT equity/debt/gold/cash/crypto split (based on actual corpus values today, not projected future values) against the age-based (110-minus-age) benchmark and risk appetite target. Use the corrected asset class totals above — EPF, NPS, PPF, FD, and bank RDs are debt/fixed income, NOT equity. Flag any equity deviation >15%.

## Equity Deep-Dive
Cover direct stocks (LTCG/STCG status, book value, % of portfolio) and equity mutual funds (category spread). If there are no equity MFs, explicitly say so. EPF/NPS/FD/RD must not appear here.

## Mutual Fund Category Mix
Assess only the genuine MF portfolio (mode=sip items). If no active MFs exist, say so and suggest which MF categories to consider given the risk profile. Comment on step-up rates for equity SIPs.

## Rebalancing Opportunities
2-3 specific suggestions by asset class using rupee amounts. No product names — only categories.

## Risk Flags
Overconcentration, STCG exposure, missing asset classes, crypto >10%, any structural risks.

Keep total response under 600 words.`;
}

// ── TAX OPTIMIZATION PROMPT ───────────────────────────────────────────────────

function buildTaxPrompt({ newR, oldR, sipItems = [], epfMonthly = 0, ageGroup, riskAppetite }) {
  if (!newR && !oldR) return `${topicPreamble("TAX OPTIMIZATION", ageGroup, riskAppetite)}\n\nNo salary data has been entered yet. Please enter CTC or basic salary in the Tax & Salary tab first.`;

  const fmt = n => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const r = newR || oldR;

  // ── 80C computation ──
  const elssAnnual  = (sipItems || []).filter(i => (i.category ?? "") === "elss").reduce((s, i) => s + (i.monthlySIP || 0) * 12, 0);
  const empEPFAnnual = (r.empPF || 0) + (r.vpf || 0);
  const used80C     = Math.min(elssAnnual + empEPFAnnual + (r.c80CAggregate ?? 0), 150000);
  const gap80C      = Math.max(0, 150000 - used80C);

  // ── NPS 80CCD(1B) ──
  const nps1BUsed   = r.empNPS1B ?? 0;
  const nps1BGap    = Math.max(0, 50000 - nps1BUsed);

  // ── Regime comparison ──
  const hasOld = !!oldR, hasNew = !!newR;
  const regimeLine = hasOld && hasNew
    ? `New Regime in-hand: ${fmt(newR.monthly.finalInHand)}/mo (tax ${fmt(newR.totalTax)}/yr) vs Old Regime: ${fmt(oldR.monthly.finalInHand)}/mo (tax ${fmt(oldR.totalTax)}/yr). Saving with ${newR.monthly.finalInHand >= oldR.monthly.finalInHand ? "New" : "Old"} Regime: ${fmt(Math.abs(newR.monthly.finalInHand - oldR.monthly.finalInHand))}/mo.`
    : hasNew ? `New Regime only — in-hand ${fmt(newR.monthly.finalInHand)}/mo, tax ${fmt(newR.totalTax)}/yr.`
    : `Old Regime only — in-hand ${fmt(oldR.monthly.finalInHand)}/mo, tax ${fmt(oldR.totalTax)}/yr.`;

  const taxBlock = [
    newR ? `  New Regime: CTC ${fmt(newR.base)}, taxable ${fmt(newR.taxableIncome)}, tax ${fmt(newR.totalTax)}, effective rate ${newR.effectiveTaxRate?.toFixed(1)}%` : "",
    oldR ? `  Old Regime: CTC ${fmt(oldR.base)}, taxable ${fmt(oldR.taxableIncome)}, tax ${fmt(oldR.totalTax)}, effective rate ${oldR.effectiveTaxRate?.toFixed(1)}%` : "",
    hasOld ? `  80C utilized (old): ${fmt(oldR.c80CAggregate ?? 0)} of ₹1,50,000 limit` : "",
    hasNew ? `  Std deduction (new): ₹75,000` : "",
  ].filter(Boolean).join("\n");

  return `${topicPreamble("TAX OPTIMIZATION", ageGroup, riskAppetite)}

=== TAX SUMMARY ===
${taxBlock}

=== DEDUCTION ANALYSIS ===
  80C utilized: ~${fmt(used80C)} of ₹1,50,000 limit — gap: ${fmt(gap80C)}
  ELSS investments (annual): ${fmt(elssAnnual)}
  Employee EPF contribution: ${fmt(empEPFAnnual)}
  NPS 80CCD(1B) used: ${fmt(nps1BUsed)} of ₹50,000 — gap: ${fmt(nps1BGap)}
${hasOld && oldR.hraExempt > 0 ? `  HRA exempt (old regime): ${fmt(oldR.hraExempt)}` : "  HRA: not claimed or not applicable"}
${hasOld && oldR.c80DSelf > 0 ? `  80D (health insurance): ${fmt(oldR.c80DSelf + (oldR.c80DParent || 0))}` : "  80D: not claimed"}

=== REGIME COMPARISON ===
  ${regimeLine}

---
Please respond with exactly these five sections (use ## for each header):

## 80C Utilization
State the gap amount (${fmt(gap80C)} remaining). List which instruments can fill it (by category: ELSS, PPF, NSC, home loan principal, etc.). Note ELSS gives both tax saving and equity exposure — important if gap > 0.

## NPS 80CCD(1B) Opportunity
If gap > 0 (${fmt(nps1BGap)} remaining): explain the tax saving in rupees at the applicable slab rate. Note NPS is lock-in until 60 and 60% of corpus is tax-free at maturity.

## Regime Comparison Deep-Dive
${hasOld && hasNew ? "Both regimes computed — explain which is better and exactly why, with the rupee difference. Note that the old regime's advantage depends on actual claimed deductions." : "Only one regime computed — explain what deductions would make the other regime worth computing."}

## LTCG / STCG Strategy
Based on the SIP portfolio and any stocks (if present in data), flag any imminent LTCG/STCG triggers. Explain ₹1.25L LTCG exemption and 12.5% rate vs 20% STCG. Suggest timing of redemptions to minimise tax (general principle, no specific fund names).

## HRA & Other Deductions
Assess HRA claim status. Flag any obvious deductions that appear unclaimed (80D health insurance, 80E education loan, etc.) based on the data.

Keep total response under 500 words.`;
}

// ── GOAL PLANNING PROMPT ──────────────────────────────────────────────────────

function buildGoalsPrompt({ goals = [], goalFundingPcts = [], sipItems = [], newR, oldR, ageGroup, riskAppetite }) {
  if (!goals.length) return `${topicPreamble("GOAL PLANNING", ageGroup, riskAppetite)}\n\nNo financial goals have been configured yet. Please add goals in the Goals tab first.`;

  const fmt = n => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const MNA = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const now = Date.now();

  const income = (newR || oldR)
    ? Math.max(newR?.monthly?.finalInHand ?? 0, oldR?.monthly?.finalInHand ?? 0)
    : 0;

  // ── SIP needed at r% for n years to reach target T ──
  const sipNeeded = (T, n, r) => {
    const mr = r / 100 / 12, mo = n * 12;
    if (mr === 0 || mo === 0) return 0;
    return T * mr / (Math.pow(1 + mr, mo) - 1);
  };

  const goalLines = goals.map((g, i) => {
    const pct = goalFundingPcts?.[i] != null ? Math.round(goalFundingPcts[i] * 100) : null;
    const rawDate = g.targetDate || g.retirementDate;
    let yearsAway = null, dateStr = "";
    if (rawDate) {
      const parts = rawDate.split("-");
      const yr = parseInt(parts[0], 10), mo = parseInt(parts[1], 10);
      const ms = new Date(yr, mo, 1).getTime();
      yearsAway = Math.max(0, (ms - now) / (365.25 * 24 * 3600 * 1000));
      dateStr = `${MNA[mo] || "?"} ${yr} (${yearsAway.toFixed(1)} yrs away)`;
    }
    const target = g.targetAmount || 0;
    const funded = pct != null ? (target * pct / 100) : null;
    const remaining = funded != null ? target - funded : target;
    const s8  = yearsAway > 0 ? sipNeeded(remaining, yearsAway, 8)  : null;
    const s11 = yearsAway > 0 ? sipNeeded(remaining, yearsAway, 11) : null;
    const s14 = yearsAway > 0 ? sipNeeded(remaining, yearsAway, 14) : null;
    const status = pct == null ? "no funding data" : pct >= 80 ? "on track" : pct >= 40 ? "partially funded" : "underfunded";
    return [
      `  Goal: ${g.name}${g.type === "retirement" ? " [Retirement]" : ""}`,
      `    Target: ${target ? fmt(target) : "not set"} | Deadline: ${dateStr || "not set"} | Funded: ${pct != null ? `${pct}%` : "unknown"} — ${status}`,
      s11 != null ? `    SIP needed for remaining ${fmt(remaining)}: @8%→${fmt(s8)}/mo | @11%→${fmt(s11)}/mo | @14%→${fmt(s14)}/mo` : "",
    ].filter(Boolean).join("\n");
  }).join("\n\n");

  const mSip = (sipItems || []).reduce((s, i) => s + ((i.mode ?? "sip") === "fd" ? 0 : (i.monthlySIP || 0)), 0);

  return `${topicPreamble("GOAL PLANNING", ageGroup, riskAppetite)}

=== INCOME & INVESTMENT CONTEXT ===
  Monthly in-hand income: ${income > 0 ? fmt(income) : "not entered"}
  Current total monthly SIP: ${fmt(mSip)}

=== GOALS ===
${goalLines}

---
Please respond with exactly these four sections (use ## for each header):

## Per-Goal Status
For each goal: state whether it is on-track, partially funded, or underfunded. If underfunded, state the required monthly SIP at 11% (the @11% figure from the data) and whether the current income supports it.

## Scenario Analysis
Using the 8% / 11% / 14% return scenarios, identify which goals are only achievable under optimistic assumptions (14%) and flag them as high-risk timelines.

## Goal Priority & Conflicts
If monthly SIPs required across all goals exceed available surplus, suggest a priority order (retirement → child education → home → others — general principle). Flag any timeline conflicts.

## Suggested Adjustments
Give 2-3 specific adjustments (increase SIP for X goal, extend timeline of Y goal, add lump-sum to Z goal). Use rupee amounts from the data.

Keep total response under 450 words.`;
}

// ── DEBT STRATEGY PROMPT ──────────────────────────────────────────────────────

function buildDebtPrompt({ loanItems = [], newR, oldR, bankBalance = 0, ageGroup, riskAppetite }) {
  if (!loanItems.length) return `${topicPreamble("DEBT STRATEGY", ageGroup, riskAppetite)}\n\nNo active loans have been configured. Great — you are debt-free!`;

  const fmt = n => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const income = (newR || oldR)
    ? Math.max(newR?.monthly?.finalInHand ?? 0, oldR?.monthly?.finalInHand ?? 0)
    : 0;
  const annualIncome = income * 12;

  const loans = loanItems.map(l => {
    const r = calcEMI(l);
    const remaining = getRemainingBalance(l);
    const totalInterestLeft = r.rows
      .slice(0, Math.ceil(remaining / (r.emi || 1)))
      .reduce((s, row) => s + row.interest, 0);
    return {
      name: l.name, rate: l.annualRate, emi: r.emi,
      remaining, totalInterestLeft,
      paidOffMonth: r.paidOffMonth,
    };
  }).sort((a, b) => b.rate - a.rate); // descending by rate for avalanche

  const totalEMI      = loans.reduce((s, l) => s + l.emi, 0);
  const totalOwed     = loans.reduce((s, l) => s + l.remaining, 0);
  const dti           = annualIncome > 0 ? (totalEMI * 12 / annualIncome * 100) : 0;

  const loanLines = loans.map((l, i) =>
    `  ${i + 1}. ${l.name}: EMI ${fmt(l.emi)}/mo | Balance ${fmt(l.remaining)} | Rate ${l.rate}% | Interest remaining ~${fmt(l.totalInterestLeft)} | Paid off: ${l.paidOffMonth}`
  ).join("\n");

  return `${topicPreamble("DEBT STRATEGY", ageGroup, riskAppetite)}

=== DEBT OVERVIEW ===
  Monthly in-hand income: ${income > 0 ? fmt(income) : "not entered"}
  Total monthly EMI: ${fmt(totalEMI)} (${dti.toFixed(1)}% of annual income — DTI)
  Total outstanding: ${fmt(totalOwed)}
  Liquid savings (bank balance): ${fmt(bankBalance)}
  Loans sorted by interest rate (highest first — avalanche order):
${loanLines}

=== BENCHMARKS ===
  DTI safe: ≤30% | Caution: 31-40% | High risk: >40%
  Current DTI: ${dti.toFixed(1)}% — ${dti <= 30 ? "SAFE" : dti <= 40 ? "CAUTION" : "HIGH RISK"}

---
Please respond with exactly these four sections (use ## for each header):

## DTI Health Assessment
State whether the DTI is safe/caution/high-risk and what it means practically. If high, explain which EMI(s) are the biggest contributors.

## Avalanche vs Snowball Recommendation
List the loans in order of interest rate (avalanche) and in order of balance (snowball). Recommend which approach suits this person based on the actual rates and amounts. Explain in 2-3 sentences why one is mathematically better here.

## Prepayment ROI vs Investing Surplus
Compare the highest loan rate (${loans[0]?.rate ?? 0}%) against expected investment returns (equity ~12%, debt ~7%). If the loan rate exceeds expected returns, explain why prepayment is the better "investment". Use the actual rupee figures.

## Debt-Free Timeline & Quick Wins
State the current debt-free date for each loan. If there is a small loan (lowest balance) that could be eliminated quickly with the bank balance, flag it as a quick win. Give a concrete prepayment suggestion in rupees.

Keep total response under 400 words.`;
}

// ── INSURANCE AUDIT PROMPT ────────────────────────────────────────────────────

function buildInsurancePrompt({ expenseItems = [], yearlyExpenses = [], newR, oldR, ageGroup, riskAppetite }) {
  const fmt = n => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const income = (newR || oldR)
    ? Math.max(newR?.monthly?.finalInHand ?? 0, oldR?.monthly?.finalInHand ?? 0) * 12
    : 0;
  const ctc = (newR || oldR)
    ? Math.max(newR?.base ?? 0, oldR?.base ?? 0)
    : 0;

  const allExp = [...(expenseItems || []), ...(yearlyExpenses || [])];
  const yearlySet = new Set(yearlyExpenses || []);
  const insByType = {};
  allExp.filter(e => e.insuranceType).forEach(e => {
    if (!insByType[e.insuranceType]) insByType[e.insuranceType] = { amount: 0, isYearly: yearlySet.has(e) };
    insByType[e.insuranceType].amount += (e.amount || 0);
  });

  const insOrder = [
    { key: "life",    label: "Life/Term Insurance" },
    { key: "health",  label: "Health Insurance"    },
    { key: "vehicle", label: "Vehicle Insurance"   },
    { key: "home",    label: "Home Insurance"      },
    { key: "other",   label: "Other Insurance"     },
  ];

  const insLines = insOrder.map(t => {
    const entry = insByType[t.key];
    if (entry) {
      const amtStr = entry.isYearly ? `${fmt(entry.amount)}/yr` : `${fmt(entry.amount * 12)}/yr (${fmt(entry.amount)}/mo)`;
      return `  ${t.label}: ✓ tagged — premium ~${amtStr}`;
    }
    if (t.key === "life" || t.key === "health") return `  ${t.label}: ✗ NOT tagged — verify if you have this cover`;
    return `  ${t.label}: − not tagged`;
  }).join("\n");

  const lifeTarget  = ctc > 0 ? `10-15× CTC = ${fmt(ctc * 10)} – ${fmt(ctc * 15)}` : "10-15× annual income recommended";
  const healthBench = "₹10L minimum (individual) / ₹20L+ (family) in metro — top-up super top-up if existing employer cover is <₹5L";

  return `${topicPreamble("INSURANCE AUDIT", ageGroup, riskAppetite)}

=== INCOME CONTEXT ===
  Annual CTC / gross income: ${ctc > 0 ? fmt(ctc) : income > 0 ? fmt(income) : "not entered"}
  Recommended life cover range: ${lifeTarget}
  Health cover benchmark: ${healthBench}

=== TAGGED INSURANCE EXPENSES ===
${insLines}

---
Please respond with exactly these four sections (use ## for each header):

## Life Cover Assessment
Using the 10-15× annual income rule, state whether tagged life insurance premium indicates adequate cover or a potential gap. Note that term insurance (pure risk cover, no maturity value) is the most cost-efficient category for most working individuals. Do NOT recommend specific insurers or products.

## Health Cover Assessment
Assess the health insurance premium against the ₹10L individual / ₹20L family benchmark. Flag if no health insurance is tagged. Explain the difference between individual plans, family floater plans, and employer-provided group cover (and why employer cover alone may be insufficient). Do NOT recommend specific products.

## Vehicle, Home & Other Covers
Assess what is tagged. Flag if vehicle insurance is missing (mandatory for motor vehicles in India). Note critical illness rider / disability insurance as often-overlooked categories.

## Priority Action List
Number the top 3 most urgent insurance actions based on the gaps identified above. Be specific about rupee amounts (e.g. "obtain term cover of at least ${ctc > 0 ? fmt(ctc * 10) : "10× annual income"}") but name only categories, not products.

Keep total response under 400 words.`;
}

// ── RETIREMENT READINESS PROMPT ───────────────────────────────────────────────

function buildRetirementPrompt({ sipItems = [], holdings = {}, goals = [], expenseItems = [], yearlyExpenses = [], bankBalance = 0, newR, oldR, ageGroup, riskAppetite }) {
  const fmt = n => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const MNA = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

  // ── Monthly expenses as retirement baseline ──
  const mExp = (expenseItems || []).filter(e => !e.isInvestment).reduce((s, e) => s + (e.amount || 0), 0);
  const annualExp = mExp * 12 + (yearlyExpenses || []).filter(e => !e.isInvestment).reduce((s, e) => s + (e.amount || 0), 0);

  // ── Corpus needed (25× rule / 4% withdrawal) ──
  const corpusNeeded = annualExp > 0 ? annualExp * 25 : null;

  // ── Current SIP projections ──
  const AGE_MID = { "20s": 25, "30s": 35, "40s": 45, "50s+": 55 };
  const ageMid = AGE_MID[ageGroup];
  const yearsToRetire = ageMid ? Math.max(1, 60 - ageMid) : 25; // default 25yr horizon

  const sipLines = (sipItems || []).map(i => {
    const r = calcSIP(i);
    const label = i.id === "__epf_auto__" ? "[EPF auto]" : i.id === "__nps_auto__" ? "[NPS auto]" : "";
    const mode = i.mode ?? "sip";
    if (mode === "fd") return `  - ${i.name} ${label}: FD maturity ${fmt(r.finalValue)} in ${i.years}yr`;
    if (mode === "rd") return `  - ${i.name} ${label}: RD maturity ${fmt(r.finalValue)} in ${i.years}yr`;
    return `  - ${i.name} ${label}: ${fmt(i.monthlySIP)}/mo, projected ${fmt(r.finalValue)} in ${i.years}yr @ ${i.returnRate}%`;
  }).join("\n") || "  None";

  // ── Total projected at retirement horizon (rough: sum of SIP final values where years ≥ horizon) ──
  const projectedCorpus = (sipItems || []).reduce((s, i) => {
    const r = calcSIP(i);
    return s + (r.finalValue || 0);
  }, 0);

  const gap = corpusNeeded != null ? corpusNeeded - projectedCorpus : null;

  // ── Retirement goal if exists ──
  const retGoal = (goals || []).find(g => g.type === "retirement");
  const retGoalLine = retGoal
    ? `  Retirement goal: ${retGoal.name}, target ${retGoal.targetAmount ? fmt(retGoal.targetAmount) : "not set"}, by ${retGoal.retirementDate || retGoal.targetDate || "not set"}`
    : "  No dedicated retirement goal configured.";

  // ── EPF/NPS ──
  const epfItem = (sipItems || []).find(s => s.id === "__epf_auto__");
  const npsItem = (sipItems || []).find(s => s.id === "__nps_auto__");

  return `${topicPreamble("RETIREMENT READINESS", ageGroup, riskAppetite)}

=== RETIREMENT PARAMETERS ===
  Age group: ${ageGroup || "not specified"} | Assumed retirement age: 60 | Years to retire: ~${yearsToRetire}yr
  Monthly living expenses (non-investment): ${annualExp > 0 ? fmt(mExp) + "/mo" : "not entered"}
  Annual expenses: ${annualExp > 0 ? fmt(annualExp) + "/yr" : "not entered"}
  Required corpus (25× annual expenses / 4% rule): ${corpusNeeded != null ? fmt(corpusNeeded) : "cannot compute — enter expenses"}
${retGoalLine}

=== EPF / NPS STATUS ===
  EPF: ${epfItem ? `active — projected ${fmt(calcSIP(epfItem).finalValue)} in ${epfItem.years}yr` : "not configured (check if employer contributes)"}
  NPS: ${npsItem ? `active — projected ${fmt(calcSIP(npsItem).finalValue)} in ${npsItem.years}yr` : "not configured"}

=== ALL INVESTMENTS (projected final values) ===
${sipLines}
  Total projected corpus across all instruments: ${fmt(projectedCorpus)}
${gap != null ? `  Corpus gap (required − projected): ${gap > 0 ? fmt(gap) + " SHORTFALL" : "SURPLUS of " + fmt(Math.abs(gap))}` : ""}

=== HOLDINGS (current value) ===
  Generic holdings total: ${fmt((holdings?.items || []).reduce((s, it) => s + (it.amount || 0), 0))}
  Bank / liquid: ${fmt(bankBalance)}

---
Please respond with exactly these five sections (use ## for each header):

## Corpus Projection
State the total projected corpus (${fmt(projectedCorpus)}) vs the required corpus${corpusNeeded != null ? ` (${fmt(corpusNeeded)} based on 25× expenses)` : " (enter expenses to compute)"}. State whether there is a shortfall or surplus.

## EPF & NPS Assessment
Assess whether EPF and NPS are configured. Explain the tax treatment of EPF (EEE — exempt-exempt-exempt) and NPS (60% corpus tax-free at 60; 40% mandatorily annuitised). If either is missing, explain why it matters.

## Monthly Shortfall & SIP Required
If there is a corpus gap, compute the monthly SIP needed at 11% to close it over ${yearsToRetire} years. Compare to current surplus income.

## FIRE Assessment
Based on the data, assess whether early retirement (FIRE — Financial Independence, Retire Early) is possible. Use the 4% rule: FIRE corpus = 25× annual expenses. State the current FIRE corpus and how many years at the current savings rate to reach it.

## Specific Recommendations
Give 3 actionable steps to improve retirement readiness (e.g. start NPS for 80CCD(1B) benefit, increase SIP step-up rate, add dedicated retirement goal). Use categories only, not product names.

Keep total response under 500 words.`;
}

module.exports = {
  calcNewTax, calcOldTax, calcSIP, calcSWP, calcEMI,
  calcReturns, buildAiPrompt, getRemainingBalance,
  buildPortfolioPrompt, buildTaxPrompt, buildGoalsPrompt,
  buildDebtPrompt, buildInsurancePrompt, buildRetirementPrompt,
  FUND_CATEGORIES,
};
