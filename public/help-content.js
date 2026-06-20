// ─────────────────────────────────────────────────────────────────────────────
// FINCALC HELP CONTENT  •  public/help-content.js
//
// Single source of truth for all help text across:
//   1. In-calculator HelpPanel (accessed via ? button in CalcHeader)
//   2. /learn reference page
//
// Structure of each entry:
//   { title, accent, sections: [{ heading, body, defaultOpen? }] }
//
// body: plain string; use \n\n for paragraph breaks, \n for line breaks.
// ─────────────────────────────────────────────────────────────────────────────

export const HELP = {

  // ── New Tax Regime ─────────────────────────────────────────────────────────
  newTax: {
    title: "New Tax Regime Guide",
    accent: "#0ea5e9",
    sections: [
      {
        heading: "How to Use This Calculator",
        defaultOpen: true,
        body: "1. Select your input mode at the top — CTC Mode for private-sector employees; Basic Mode for government / PSU staff.\n2. CTC Mode: Enter your total annual Cost to Company. Adjust the salary split percentages (Base / HRA / Flexible) if your payslip differs from the defaults.\n3. Basic Mode: Enter your Monthly Basic Pay. DA, HRA, and TA are computed automatically.\n4. On Step 2 enter your deductions: Employee PF, VPF, and Employer NPS. The new regime only allows Employer NPS (§80CCD(2)) as a meaningful deduction.\n5. Click through to the Results step to see your monthly take-home, full tax breakdown, effective tax rate, and month-by-month net-pay table.",
      },
      {
        heading: "What is the New Tax Regime?",
        body: "Introduced in 2020 and made the default from FY 2023-24, the New Regime offers lower tax rates but removes most deductions and exemptions — except Standard Deduction (₹75,000) and Employer NPS (§80CCD(2)).\n\nFor FY 2025-26, income up to ₹12 lakh is fully tax-free thanks to the §87A rebate. The 30% top slab kicks in only above ₹24 lakh.",
      },
      {
        heading: "CTC vs Monthly Basic Mode",
        body: "CTC Mode: Enter your total annual Cost to Company. The calculator splits it into Base, HRA, and Flexible Components based on the percentages you set. Use this for private sector employees.\n\nBasic Mode: Enter your Monthly Basic Pay directly. The system auto-computes DA, HRA and TA from it. Use this for Government / PSU employees where the payslip shows each component explicitly.",
      },
      {
        heading: "Salary Components Explained",
        body: "Basic Pay: The core of your salary. EPF, HRA, and DA are all calculated as a % of this.\n\nHRA (House Rent Allowance): Taxable in the new regime — no exemption is available unlike the old regime.\n\nDA (Dearness Allowance): Paid to Govt employees to offset inflation. Treated as part of basic for PF purposes.\n\nFlexible Benefits: Components like LTA and car reimbursements claimable against actual bills.\n\nBefore-Tax Gross: CTC minus Employer EPF — your actual gross taxable income.",
      },
      {
        heading: "EPF & NPS Contributions",
        body: "Employer EPF (12% of Basic): Comes out of CTC, not your take-home. Shows on payslip but never reaches your bank.\n\nEmployee PF (12% of Basic): Deducted from salary. Earns 8.15% tax-free interest.\n\nVPF (Voluntary PF): Extra contribution to EPF beyond mandatory 12%. Same 8.15% interest — a great forced savings tool. Reduces in-hand but gives no tax benefit in new regime.\n\nEmployer NPS §80CCD(2): The only meaningful deduction available in the new regime. Up to 14% of Basic (Govt) or 10% (Private) — fully exempt.",
      },
      {
        heading: "Marginal Relief — What is it?",
        body: "If your taxable income is ₹12.5 lakh, the slab tax would be ₹32,500. But after rebate someone at exactly ₹12 lakh pays ₹0, so earning more actually takes home less. That is unfair.\n\nMarginal relief caps your tax at the amount by which your income exceeds ₹12 lakh. On ₹12.5 lakh the maximum tax is ₹50,000 — the ₹50,000 excess above ₹12L. This calculator applies marginal relief automatically.",
      },
      {
        heading: "Tax Slabs — FY 2025-26",
        body: "₹0 – ₹4L: 0%\n₹4L – ₹8L: 5%\n₹8L – ₹12L: 10%\n₹12L – ₹16L: 15%\n₹16L – ₹20L: 20%\n₹20L – ₹24L: 25%\nAbove ₹24L: 30%\n\nStandard Deduction: ₹75,000 (auto-applied).\nRebate §87A: Full tax waived if taxable income ≤ ₹12L.\nCess: 4% on total tax.",
      },
      {
        heading: "Surcharge",
        body: "Surcharge is an additional tax on tax levied on high earners:\n• Income > ₹50L: 10% surcharge\n• Income > ₹1Cr: 15%\n• Income > ₹2Cr: 25%\n\nNote: The 37% surcharge tier was removed in the new regime (Finance Act 2023). Marginal relief on surcharge also applies — you never pay more in surcharge than the income exceeding the threshold.",
      },
    ],
  },

  // ── Old Tax Regime ─────────────────────────────────────────────────────────
  oldTax: {
    title: "Old Tax Regime Guide",
    accent: "#8b5cf6",
    sections: [
      {
        heading: "How to Use This Calculator",
        defaultOpen: true,
        body: "1. Enter your Gross Monthly Salary on Step 1. Government employees: enter Monthly Basic Pay and the calculator derives DA and HRA automatically.\n2. On Step 2 fill in your §80C investments (EPF, PPF, ELSS, LIC premium, home loan principal). The combined §80C cap is ₹1.5 lakh.\n3. Enter HRA details if you pay rent — you need your monthly rent amount and city type (metro / non-metro).\n4. Add §80D health insurance premiums, §24B home loan interest, and NPS §80CCD(1B) contributions if applicable.\n5. Review the Results step for taxable income, final tax liability, and a direct side-by-side comparison with the new regime so you can pick the better option.",
      },
      {
        heading: "Old vs New Regime — Which to Choose?",
        body: "The old regime favours you if your total eligible deductions exceed roughly ₹3.75 lakh (varies by income). Key deductions: §80C ₹1.5L, HRA exemption, home loan interest §24B ₹2L, §80D insurance, NPS §80CCD(1B) ₹50K.\n\nThe new regime almost always wins if you have few deductions — no home loan, limited insurance / investment portfolio — or if your income is below ₹12 lakh (zero tax on both regimes).",
      },
      {
        heading: "Tax Slabs — Old Regime FY 2025-26",
        body: "₹0 – ₹2.5L: 0%\n₹2.5L – ₹5L: 5%\n₹5L – ₹10L: 20%\nAbove ₹10L: 30%\n\nStandard Deduction: ₹50,000.\nRebate §87A: Full tax waived if taxable income ≤ ₹5L.\nSurcharge: 10/15/25/37% tiers — the 37% tier is retained in old regime.",
      },
      {
        heading: "Section 80C — ₹1.5 Lakh Limit",
        body: "Eligible investments and expenses counted under §80C:\n• EPF / VPF employee contribution\n• PPF, NSC, KVP\n• ELSS (Tax Saver) mutual funds\n• Life insurance premium\n• Home loan principal repayment\n• Children's tuition fees\n• 5-year Bank FD\n• Sukanya Samriddhi Yojana\n\nImportant: This is a combined limit — all §80C items together cannot exceed ₹1.5 lakh per year. If EPF alone is ₹1.5L+, there is no room for other §80C investments.",
      },
      {
        heading: "HRA Exemption",
        body: "If your employer pays HRA and you pay rent, the exempt portion is the MINIMUM of:\n1. Actual HRA received from employer\n2. 50% of Basic+DA (metro city) or 40% (non-metro)\n3. Actual rent paid − 10% of Basic+DA\n\nNo rent receipt required up to ₹1 lakh/year rent. Above ₹1 lakh, the landlord's PAN is mandatory. If you live in a house you own, no HRA exemption applies.",
      },
      {
        heading: "Section 80D — Health Insurance",
        body: "For self + spouse + children: up to ₹25,000 (₹50,000 if you are a senior citizen).\nFor parents: up to ₹25,000 (₹50,000 if parents are senior citizens).\nPreventive health check-up: ₹5,000 within the above limits.\n\nPremium must be paid by non-cash methods. Employer's group health insurance is NOT eligible unless you separately pay an incremental premium.",
      },
      {
        heading: "NPS Deductions — Three Sections",
        body: "§80CCD(1): Your own NPS contribution — counted WITHIN the ₹1.5L §80C cap. Max 10% of Basic+DA.\n\n§80CCD(1B): Additional own NPS — up to ₹50,000 strictly OVER and ABOVE the ₹1.5L §80C limit. This exclusive extra deduction is available only in the old regime.\n\n§80CCD(2): Employer's NPS contribution — up to 14% of Basic (Govt) or 10% (Private). NOT within §80C. Applies in both regimes.",
      },
      {
        heading: "Home Loan Deductions",
        body: "§24B — Interest: Deduct up to ₹2 lakh/year for a self-occupied home. For a rented-out property there is no upper limit.\n\n§80C — Principal: Repaid principal is included in the ₹1.5L §80C pool.\n\nFirst-time buyers may additionally claim §80EE (₹50,000) or §80EEA (₹1.5L) under specific loan conditions — over and above §24B.",
      },
    ],
  },

  // ── Investment Calculator (SIP / FD / RD) ──────────────────────────────────
  sip: {
    title: "Investment Calculator Guide",
    accent: "#10b981",
    sections: [
      {
        heading: "How to Use This Calculator",
        defaultOpen: true,
        body: "1. Select your investment type at the top: SIP, FD, or RD.\n2. SIP: Enter the monthly SIP amount, expected annual return (%), and tenure in years. Optionally set a step-up % to model annual increases and add a starting corpus or lumpsum.\n3. FD: Enter the one-time principal, annual interest rate, tenure, and choose compounding frequency (monthly / quarterly / half-yearly / yearly).\n4. RD: Enter the monthly deposit amount, annual interest rate, and tenure in years. Compounding is quarterly by default (RBI standard).\n5. See the projected maturity value, total amount invested, net gains, post-tax returns, and an inflation-adjusted real value.",
      },
      {
        heading: "Choosing a Mode: SIP · FD · RD",
        body: "This calculator supports three modes — choose the one that matches your investment type:\n\nSIP (Mutual Fund): Fixed monthly investments in a mutual fund with optional step-up and extra transactions. Best for long-term wealth creation. Returns are market-linked, not guaranteed.\n\nRD (Recurring Deposit): Fixed monthly deposits at a guaranteed bank interest rate, compounded quarterly. Safe, DICGC-insured up to ₹5 lakh per bank. No market risk.\n\nFD (Fixed Deposit): One-time lump-sum deposit at a guaranteed rate with your chosen compounding frequency. Best for parking idle cash safely for a fixed tenure.",
      },
      {
        heading: "SIP — Systematic Investment Plan",
        body: "A Systematic Investment Plan (SIP) is a method of investing a fixed amount every month into a mutual fund. The amount is auto-debited from your bank on a chosen date.\n\nPower of SIP: A ₹5,000/month SIP at 12% for 20 years grows to ₹49.9 lakh — against just ₹12 lakh invested. The ₹37.9 lakh difference is pure compounding. Starting even 5 years earlier nearly doubles the outcome.",
      },
      {
        heading: "Step-Up SIP",
        body: "A step-up SIP increases your monthly contribution by a fixed % every year. Example: 10% step-up on a ₹5,000 SIP means ₹5,500 in year 2, ₹6,050 in year 3, and so on.\n\nWhy it matters: Real-world SIPs should grow with your income. With a 10% step-up, the same ₹5,000 SIP over 20 years yields ₹1.2 crore instead of ₹49.9 lakh — a 2.5× better outcome from just matching your annual increment.",
      },
      {
        heading: "Starting Balance / Existing Corpus / Lumpsum Investment (SIP)",
        body: "This field represents the amount already working for you at the start of the projection. Use it for:\n\n• Lumpsum investment alongside your SIP (e.g. idle cash in a savings account).\n• Existing SIP corpus: You've been running SIPs for a few years — enter the current market value of your fund.\n• Prior lumpsum already invested that you want to extend the projection on.\n\nIn all cases, this amount compounds from Day 1 at your chosen return rate alongside every new SIP instalment. Enter 0 to model a completely fresh start.\n\nNote: This amount is tracked separately from your new SIP contributions in the year-by-year results table.",
      },
      {
        heading: "FD — Fixed Deposit",
        body: "A Fixed Deposit (FD) is a one-time lump-sum deposit at a bank or NBFC for a fixed tenure at a guaranteed interest rate.\n\nTypical rates (2025–26):\n• Small Finance Banks: 8.5–9.5%\n• PSU Banks (SBI, PNB): 6.5–7.5%\n• NBFCs (Bajaj, Mahindra): 8–10%\n• Senior Citizens: Extra 0.25–0.5% over regular rates\n\nFDs are covered by DICGC insurance up to ₹5 lakh per depositor per bank. If you have more to deposit, split across banks.\n\nFD interest is fully taxable as income in the year it accrues — there is no LTCG benefit unlike equity mutual funds.",
      },
      {
        heading: "RD — Recurring Deposit",
        body: "A Recurring Deposit (RD) is a monthly savings scheme at a fixed interest rate, compounded quarterly by Indian banks (standard per RBI guidelines).\n\nRD returns are lower than equity but guaranteed and safe (DICGC-insured). They are ideal for building a habit of disciplined monthly saving with zero market risk.\n\nTypical RD rates: 5.5–7.5% p.a. for regular deposits; 0.5% extra for senior citizens. Post Office RDs offer 6.7% p.a. (currently), backed by the Government of India.",
      },
      {
        heading: "Compounding Frequency (FD)",
        body: "How often interest is compounded affects your effective yield:\n\n• Monthly: Highest effective yield. Rare for bank FDs; common for NBFC FDs.\n• Quarterly: Standard for most Indian bank FDs. At 7% nominal, effective annual yield = ~7.19%.\n• Half-Yearly: Some banks offer this for 2–5 year FDs.\n• Yearly (Simple): Lowest effective yield. Use for comparison only.\n\nRule of thumb: Quarterly vs yearly at 7% adds ~0.19% to your effective rate — small but meaningful over long tenures.",
      },
      {
        heading: "Bank Interest Tax — TDS & Slab Rate",
        body: "Unlike equity mutual funds, FD and RD interest is taxed as ordinary income at your income tax slab rate — there is no LTCG concession.\n\nTDS (Tax Deducted at Source): Banks deduct 10% TDS when annual interest exceeds ₹40,000 (₹50,000 for senior citizens). TDS is not your final tax — it is just a prepayment.\n\n• If your slab is 0% or 5%: Submit Form 15G (below 60 yrs) or Form 15H (60+ yrs) to avoid TDS and claim a refund.\n• If your slab is 20% or 30%: You owe additional tax beyond TDS when you file your ITR.\n\nThe calculator uses the slab rate you select to estimate total interest tax. Actual liability depends on your total income including all other sources.",
      },
      {
        heading: "LTCG & STCG Tax (SIP)",
        body: "For equity mutual funds (Budget 2024 onwards):\n• LTCG (held > 12 months): Gains above ₹1.25 lakh/year taxed at 12.5%\n• STCG (held ≤ 12 months): Taxed at 20%\n\nFor debt funds: All gains taxed at your income slab rate — no CG concession.\n\nThis calculator tracks your cost basis month by month and deducts the applicable capital gains tax from your final corpus to show the actual post-tax value.",
      },
      {
        heading: "Inflation-Adjusted Value",
        body: "₹50 lakh in 20 years will not buy what ₹50 lakh buys today. At 6% inflation, ₹50 lakh in 20 years has the purchasing power of just ₹15.6 lakh in today's rupees.\n\nThe Inflation-Adjusted figure converts your future maturity/corpus into today's purchasing power. For FD and RD especially, compare this against the post-tax maturity — guaranteed instruments often yield negative real returns after tax and inflation.",
      },
      {
        heading: "Fund Categories & Typical Returns (SIP)",
        body: "Index Fund: Tracks Nifty/Sensex. Low cost, passive. Typical CAGR: 11–13%\nLarge Cap: Top 100 companies. Steady, lower volatility. CAGR: 10–13%\nMid Cap: Ranked 101–250. Higher growth. CAGR: 13–17%\nSmall Cap: High-risk, high-reward. Can fall 50%+ in bear markets. CAGR: 14–19%\nELSS (Tax Saver): §80C eligible, 3-yr lock-in. CAGR: 12–15%\nDebt Fund: Bonds, G-Secs. Capital preservation. CAGR: 6–8%\nHybrid / Balanced: Equity + debt mix. CAGR: 9–12%\n\nNote: Past returns are not guaranteed. These are long-run average CAGR ranges. For safety-first allocation, compare net-of-tax FD/RD returns against Debt Fund returns.",
      },
    ],
  },

  // ── SWP ────────────────────────────────────────────────────────────────────
  swp: {
    title: "SWP Calculator Guide",
    accent: "#f59e0b",
    sections: [
      {
        heading: "How to Use This Calculator",
        defaultOpen: true,
        body: "1. Enter your current corpus — the total amount you have invested in the fund today.\n2. Set the monthly withdrawal amount you want to draw each month.\n3. Enter the expected annual return the corpus will continue to earn while it stays invested.\n4. Optionally set a step-up % to increase withdrawals each year (e.g., 6% to keep pace with inflation).\n5. See a year-by-year table showing corpus value over time — including the year of depletion if withdrawals exceed earnings, or confirmation that the corpus survives your full withdrawal period.",
      },
      {
        heading: "What is SWP?",
        body: "A Systematic Withdrawal Plan (SWP) is the mirror image of SIP. Instead of investing every month, you withdraw a fixed amount each month from an existing corpus kept invested in a mutual fund.\n\nSWP is the modern alternative to a pension or annuity — you keep the corpus growing while drawing a regular income. Critically, the undrawn corpus continues to compound.",
      },
      {
        heading: "Corpus Depletion",
        body: "If your monthly withdrawal exceeds what the corpus earns, the balance gradually falls and eventually hits zero — depletion.\n\nExample: ₹50 lakh at 8% annually earns ~₹33,333/month. If you withdraw ₹40,000 the shortfall of ₹6,667 comes from principal each month — corpus depletes in roughly 11 years.\n\nGreen (check) = corpus survives the full duration. Orange (warning) = it depletes and shows in which year.",
      },
      {
        heading: "Step-Up Withdrawal",
        body: "Annual increase in monthly withdrawal to match inflation and maintain your lifestyle. If your current expenses are ₹30,000/month and inflation is 6%, in 5 years you'll need ~₹40,000. A 6% step-up keeps your real purchasing power constant.\n\nNote: step-up withdrawals accelerate potential depletion. The calculator shows you exactly how different step-up rates affect corpus survival.",
      },
      {
        heading: "Safe Withdrawal Rate",
        body: "A commonly cited rule is the 4% rule: withdraw 4% of corpus per year and it should last 30+ years (based on US market data). In India, with higher inflation (~6%) and potentially higher equity returns (10–12%), 4–5% annual withdrawal is generally sustainable from an equity-heavy corpus.\n\n4% annual from ₹1 crore = ₹3.33 lakh/year = ₹27,800/month. Use this calculator to test your specific numbers before committing to a withdrawal plan.",
      },
    ],
  },

  // ── Loan & EMI ─────────────────────────────────────────────────────────────
  loan: {
    title: "Loan & EMI Guide",
    accent: "#ef4444",
    sections: [
      {
        heading: "How to Use This Calculator",
        defaultOpen: true,
        body: "1. Enter the loan principal, annual interest rate, and tenure in years. Your EMI is calculated instantly.\n2. View the total interest payable, total repayment, and the full amortisation schedule broken down year by year.\n3. To model a prepayment, click Add Extra Payment and choose One-off (lump sum on a specific date) or Recurring (fixed extra amount every year in a chosen month).\n4. For each prepayment, select Shorten Tenure (same EMI, loan closes earlier) or Reduce EMI (same tenure, lower EMI) to match your bank's recalculation method.\n5. Compare total interest with and without prepayments — the calculator shows exactly how much interest you save and how many months you cut off the loan.",
      },
      {
        heading: "How EMI is Calculated",
        body: "EMI = P × r(1+r)ⁿ / ((1+r)ⁿ − 1)\n\nWhere P = principal, r = monthly interest rate (annual rate ÷ 12), n = total months.\n\nIn the early years, a large portion of your EMI goes to interest. As time passes, the split shifts toward principal. This is clearly visible on the amortisation chart — the interest area shrinks year on year.",
      },
      {
        heading: "Prepayment — Shorten vs Reduce EMI",
        body: "When you make a prepayment (lump sum paid against outstanding principal), you choose:\n\nShorten Tenure: EMI stays the same, loan closes earlier. Maximum interest saving. Best if your monthly budget is fixed.\n\nReduce EMI: Tenure stays the same, EMI is recalculated lower. Better monthly cash flow at the cost of slightly less total interest saved.\n\nFor most home loans, Shorten Tenure saves significantly more money.",
      },
      {
        heading: "Extra Payments — One-off and Recurring",
        body: "Click 'Add Extra Payment' to model additional payments beyond your regular EMI. Two types are supported:\n\nOne-off: A lump sum paid in a specific month and year — for example, deploying an annual bonus against the loan.\n\nRecurring: A fixed extra amount paid every month of a particular calendar month (e.g. every January) from a start year to an end year. This models systematic annual prepayments such as bonus-linked top-ups.\n\nEach extra payment has its own Shorten / Reduce EMI choice. You can add multiple payments, mix types, and delete any entry. The amortisation table and interest-saved figures update live as you add payments.",
      },
      {
        heading: "The True Cost of a Home Loan",
        body: "On a ₹50 lakh, 20-year home loan at 8.5%:\n• EMI: ~₹43,391\n• Total paid: ~₹1.04 crore\n• Total interest: ~₹54 lakh — more than the loan itself\n\nA single prepayment of ₹5 lakh in Year 3 (Shorten mode) can save ₹11–15 lakh in interest and close the loan 2–3 years early. The earlier you prepay, the greater the impact.",
      },
      {
        heading: "Common Loan Types in India",
        body: "Home Loan: 15–30 years. Rates ~8–9.5%. Interest deductible up to ₹2L under §24B (old regime).\n\nCar Loan: 3–7 years. Rates ~7.5–9.5%. No standard tax benefit.\n\nPersonal Loan: 1–5 years. High rates 11–18%. No tax benefit; use only if genuinely necessary.\n\nEducation Loan: Variable tenure. Interest deductible under §80E for 8 years with no upper limit (old regime).",
      },
    ],
  },

  // ── Returns / XIRR ─────────────────────────────────────────────────────────
  returns: {
    title: "Returns / XIRR Guide",
    accent: "#ec4899",
    sections: [
      {
        heading: "How to Use This Calculator",
        defaultOpen: true,
        body: "1. Under Investments, enter the periodic amount, start date, number of instalments, and frequency (monthly, quarterly, etc.).\n2. If the investment paid out periodic dividends or returns, add them under Withdrawals with their respective dates and amounts.\n3. Enter the final maturity or redemption value and the date you received (or expect to receive) it.\n4. The calculator auto-generates every cash-flow date and solves for the annualised XIRR using the Newton-Raphson method.\n5. Compare the resulting XIRR against a benchmark (FD rate, index fund CAGR, EPF rate) to judge whether the investment was actually worth it. A negative XIRR means you are losing money in real terms.",
      },
      {
        heading: "What is XIRR?",
        body: "XIRR (Extended Internal Rate of Return) is the true annualised return for investments with irregular or multiple cash flows — like SIPs, insurance endowment plans, RDs, or chit funds.\n\nSimple Return: (Gain ÷ Cost) × 100 — ignores time.\nCAGR: Works only for a single lump-sum investment.\nXIRR: Handles any combination of investments and withdrawals on specific dates, giving a single annualised return figure you can compare against any other option.",
      },
      {
        heading: "When to Use XIRR",
        body: "Use XIRR to:\n• Check if your insurance endowment policy actually delivers its claimed returns\n• Compare actual SIP performance vs the fund's stated CAGR\n• Evaluate chit fund or RD returns vs an alternative like a debt fund\n• Compute returns on any irregular investment-plus-withdrawal pattern\n\nIf an insurance agent says your policy gives 6% returns, run XIRR on the actual premium and maturity cash flows to verify. It is usually 4–5% or lower.",
      },
    ],
  },

  // ── Dashboard ──────────────────────────────────────────────────────────────
  dashboard: {
    title: "Dashboard Guide",
    accent: "#0ea5e9",
    sections: [
      {
        heading: "What is the Dashboard?",
        defaultOpen: true,
        body: "The Dashboard is your personal finance command centre. It brings together everything in one place: monthly and yearly budget tracking, all pinned SIPs, loans, and SWPs, net worth with live stock prices, goal planning, a financial health score, and AI-generated insights — all secured with end-to-end encryption.\n\nAll data is encrypted with AES-256-GCM before it leaves your browser. Your passphrase is never transmitted; even the server cannot read your numbers.",
      },
      {
        heading: "First-Time Setup",
        body: "On your first visit you will be guided through a short onboarding wizard. It collects a few key numbers — monthly income, major expense categories, bank balance, and whether you have any investments or loans already set up.\n\nThe wizard pre-populates the budget template so you start with a realistic baseline rather than a blank dashboard. You can edit or delete any item at any time after setup.\n\nIf you close the wizard early, you can re-run it at any time via the settings menu.",
      },
      {
        heading: "Monthly and Yearly Budget View",
        body: "The Budget Summary Card has two modes, toggled with the Month / Year switch:\n\nMonthly View: Shows income and expenses for the currently selected month. Each month has its own record — you can track actuals that differ from the template (e.g. an unusually high electricity bill in summer). Use the left and right arrows to move between months.\n\nYearly View: Shows the expense template — the repeating baseline that applies to every future month where no override has been entered. Changes to the yearly template automatically cascade to all future months (from the current month onwards) that still use the template. Past months are never altered.",
      },
      {
        heading: "Expense Template and Dynamic Linking",
        body: "The yearly budget view holds a recurring expense template. When you add a new expense category to the template, it is automatically added to all future months that have not been individually edited. When you remove a category from the template, it is removed from those same future months.\n\nThis means you only need to maintain the template to keep all future months in sync. Per-month edits (e.g. changing an amount for a specific month) are preserved independently and are never overwritten by template changes — only additions and removals cascade, not amount edits.",
      },
      {
        heading: "Stock Purchases and Holdings Sync",
        body: "In the monthly view, use 'Buy Stocks / ETFs this month' to record share purchases. Search for any stock or ETF by name or ticker — results are drawn from Indian (NSE/BSE) and international exchanges.\n\nAuto-price fill: Once you select a stock from the search results, the average cost per share field is automatically populated with today's live price in INR. You only need to enter how many shares you bought. You can always overwrite the auto-filled price if your actual purchase price was different.\n\nHoldings sync: Each stock purchase you record here is automatically reflected in the Holdings section of the Net Worth tab as a new entry. Removing the stock from either location removes it from both — the monthly purchase record and the holdings entry stay in sync in both directions.",
      },
      {
        heading: "Net Worth and Holdings",
        body: "The Net Worth tab holds all your asset and liability entries:\n\nManual Holdings: Property, gold, fixed deposits, stocks, ETFs, crypto, and other assets. Each entry has a name, current value, and an optional annual growth rate used for goal projections.\n\nSIP Corpus: Auto-computed from your pinned SIPs using current NAV data where available.\n\nRetirals: EPF, VPF, GPF, and NPS balances (entered manually or projected from your salary inputs).\n\nLoan Liabilities: Outstanding balances estimated from your loan start date and the current month, updated automatically as time passes.\n\nNet Worth = sum of all assets minus sum of all outstanding liabilities. The figure updates live as you adjust any input.",
      },
      {
        heading: "Financial Snapshot",
        body: "The Financial Snapshot panel at the top of the Dashboard provides a quick high-level summary:\n\n- Total net worth broken down into investment assets, physical assets, and liabilities.\n- Monthly surplus (income minus total expenses for the current month).\n- Year-to-date savings rate.\n- Projected annual investment growth based on your current SIP and EPF contributions.\n\nThese figures use the same underlying data as the full calculators — no separate input is needed.",
      },
      {
        heading: "Goal Planner",
        body: "Define financial goals — retirement corpus, house down payment, child's education, wedding fund — and assign a target amount and target year to each.\n\nFor each goal you can allocate funding sources: specific SIPs, your EPF or NPS balance, or any manual holding. The goal planner projects each source to the target year (applying applicable LTCG / STCG tax for equity funds), sums the projected values, and shows your coverage percentage.\n\nIf you are short, the planner calculates the minimum additional SIP amount needed to close the gap. EPF and NPS can be assigned to multiple goals simultaneously — the planner distributes them proportionally based on priority order.",
      },
      {
        heading: "AI Insights",
        body: "Click 'Get Insights' to receive a personalised plain-language summary of your complete financial picture from Gemini 2.5 Flash.\n\nThe AI analyses: tax efficiency (new vs old regime comparison), SIP growth trajectory, loan burden, net worth composition, goal coverage gaps, and savings rate trends. It then surfaces the two or three most impactful actions you could take to improve your situation.\n\nThe AI sees only your current session data. It has no access to other users' data and no persistent memory between sessions. Requests are rate-limited to 10 per hour.",
      },
      {
        heading: "Financial Report Export",
        body: "Click the download icon at the top of the Dashboard to open the export panel. You can choose to include or exclude your goal projections from the report.\n\nClicking 'Generate Report' opens a formatted financial document in a new browser tab. The document includes:\n- Income and tax comparison (new vs old regime)\n- All investment projections (SIPs, FDs, RDs, SWP)\n- Retiral projections (EPF and NPS)\n- Loan summary and amortisation overview\n- Holdings and net worth breakdown\n- Goal coverage (if included)\n\nUse your browser's built-in Print function (Ctrl+P / Cmd+P) and choose 'Save as PDF' to produce a portable document. The report is generated entirely in your browser — no data is uploaded to any server.",
      },
      {
        heading: "Monthly Rollover",
        body: "Each month, FinCalc performs a rollover to record the outgoing month in your history and advance your financial snapshot to the current month. The rollover modal appears automatically on your first visit of a new month.\n\nIf you dismiss the modal (snooze), it will not appear again until the next day. To trigger the rollover manually without waiting, use the 'Rollover to current month' button at the top-left of the Overview tab.\n\nThe button is active (accent colour) only when a rollover is pending — i.e. at least one month has not yet been processed. Once the rollover is completed for the current month, the button becomes inactive until the next calendar month begins.\n\nThe manual button shows the exact same rollover modal — no separate flow or data entry is needed.",
      },
      {
        heading: "Pinning Calculators",
        body: "Any calculator result can be saved to the Dashboard by clicking 'Add to Dashboard'. Supported items and their limits:\n- 1 tax calculation (new and old regime are always compared together)\n- Up to 10 SIPs\n- Up to 10 SWPs\n- Up to 10 Loans\n- Up to 8 Goals\n\nTo edit a pinned item, navigate to that calculator via the Dashboard link — the calculator opens in editing mode showing your saved inputs. Make changes and click 'Update Dashboard' to save.",
      },
    ],
  },

};

// ── Learn Page content — grouped by tab ────────────────────────────────────
// The /learn page references HELP entries and adds additional sections.

export const LEARN_TABS = [
  {
    id: "tax",
    label: "Salary & Tax",
    accent: "#6366f1",
    intro: "Understand how your salary is structured, which tax regime saves you more, and how every payslip deduction works.",
    groups: [
      { title: "New Tax Regime (FY 2025-26)", key: "newTax" },
      { title: "Old Tax Regime (FY 2025-26)", key: "oldTax" },
      {
        title: "Common Tax-Saving Tips",
        sections: [
          {
            heading: "Maximise Employer NPS first",
            body: "§80CCD(2) is available in BOTH regimes. Ask your employer to route a portion of your CTC into NPS — it lowers your taxable income without reducing your take-home (as it was coming from CTC anyway). Private employers can contribute up to 10% of basic; Govt up to 14%.",
          },
          {
            heading: "VPF vs ELSS — Which is Better?",
            body: "VPF (Voluntary PF): 8.15% guaranteed, tax-free interest, EEE status (no tax at any stage). Beats any FD or debt fund after tax adjustment.\n\nELSS: Historical CAGR of 12–14% over 10+ years, 3-year lock-in. LTCG above ₹1.25L taxed at 12.5%.\n\nFor the old regime: mix both to max out §80C. For the new regime: VPF has no tax benefit but still gives guaranteed 8.15% — better than a savings account.",
          },
          {
            heading: "Home Loan — Old Regime Advantages",
            body: "A ₹40 lakh home loan at 8.5% in Mumbai:\n• §24B interest deduction: ₹2L/year, saves ₹62,000 in old regime (30% slab + surcharge)\n• §80C principal repayment: ~₹1.5L/year (counted within §80C cap)\n• §80EEA first-time buyer extra: ₹1.5L if eligible\n\nFor high-income borrowers this alone often makes the old regime better despite fewer deductions overall.",
          },
        ],
      },
    ],
  },
  {
    id: "invest",
    label: "Investments",
    accent: "#10b981",
    intro: "From understanding SIP to interpreting XIRR on your insurance policy — everything about evaluating and growing investments.",
    groups: [
      { title: "SIP · RD · FD — Investment Calculator", key: "sip" },
      { title: "SWP — Systematic Withdrawal Plan", key: "swp" },
      { title: "Returns & XIRR", key: "returns" },
      {
        title: "Investment Fundamentals",
        sections: [
          {
            heading: "Rule of 72",
            body: "Quick mental math: divide 72 by your annual return rate to approximate how many years it takes to double your money.\n\nExamples: At 6% (FD) takes 12 years. At 8% (EPF) takes 9 years. At 12% (equity SIP) takes 6 years. At 18% (small cap bull run) takes 4 years.\n\nThis is why starting early in equity matters more than picking the 'best' fund.",
          },
          {
            heading: "Rupee Cost Averaging",
            body: "SIP invests a fixed rupee amount regardless of market level. When markets fall, you buy more units — lowering your average cost. When markets rise, each unit is worth more.\n\nThis automatic mechanism means SIP investors benefit from volatility rather than suffering from it. You never need to 'time the market'.",
          },
          {
            heading: "Emergency Fund Before Investing",
            body: "Before starting SIPs or goal investments, maintain 3–6 months of monthly expenses as an emergency fund in a liquid instrument (savings account or liquid mutual fund).\n\nWithout an emergency fund, any financial shock forces you to break long-term investments at a bad time — defeating the purpose of SIP.",
          },
        ],
      },
    ],
  },
  {
    id: "loans",
    label: "Loans & EMI",
    accent: "#ef4444",
    intro: "Understand how EMI is structured, the real cost of interest, and how one-off or recurring extra payments can save lakhs over the life of your loan.",
    groups: [
      { title: "EMI, Prepayment & Extra Payments", key: "loan" },
      {
        title: "Loan Strategies",
        sections: [
          {
            heading: "The Prepayment Timing Effect",
            body: "Prepayment in Year 2 saves far more than the exact same amount in Year 10 — because the interest saving compounds over the remaining tenure.\n\nOn a ₹50L, 20-year loan at 8.5%: prepaying ₹5L in Year 2 saves ~₹14.3L in interest. The same ₹5L prepaid in Year 10 saves only ~₹6.8L. Prepay as early as possible.",
          },
          {
            heading: "Floating vs Fixed Rate",
            body: "Floating Rate (linked to REPO): Rate changes with RBI policy. Lower starting rate but unpredictable. Most home loans in India are floating (MCLR or EBLR linked).\n\nFixed Rate: Predictable EMI but typically 1–2% higher upfront. Useful if you expect rates to rise significantly.\n\nMost financial planners recommend floating for home loans, since over a 20-year tenure rates average out and you benefit during low-rate cycles.",
          },
          {
            heading: "Loan Against PF/NPS",
            body: "EPF: You can withdraw up to 90% of your EPF balance after 5 years of service for specific purposes (home purchase, marriage, medical). No repayment needed — it is a withdrawal, not a loan.\n\nNPS: Partial withdrawal allowed for specific purposes after 3 years, up to 25% of own contributions.\n\nBoth options preserve your credit score since they are not classified as loans.",
          },
        ],
      },
    ],
  },
  {
    id: "goals",
    label: "Goals & Net Worth",
    accent: "#a855f7",
    intro: "Track your financial progress, map SIPs and PF to life goals, understand your net worth, and export a professional summary of your entire financial picture.",
    groups: [
      { title: "Dashboard, Goals, and Export", key: "dashboard" },
      {
        title: "Retirement Planning",
        sections: [
          {
            heading: "How Much Do You Need to Retire?",
            body: "The basic retirement corpus formula (growing annuity present value):\nCorpus = FirstYearWithdrawal × (1 − ((1+g)/(1+r))ⁿ) / (r − g)\n\nWhere r = expected portfolio return, g = inflation rate, n = retirement years.\n\nRule of thumb: If you want ₹1 lakh/month in today's money at retirement in 20 years (6% inflation), you will need ~₹1.6 lakh/month at retirement — requiring a corpus of roughly ₹3.8–4.5 crore (at 10% return, 6% inflation, 30-year retirement).",
          },
          {
            heading: "EPF — Your Silent Wealth Builder",
            body: "EPF compounds at 8.15% p.a. (current rate), fully tax-free (EEE — exempt on contribution, on interest, and on withdrawal after 5 years).\n\nFor a ₹50,000/month salary at 12% employee + 12% employer PF contribution: ₹12,000/month goes into EPF. Over 30 years at 8.15%, this grows to approximately ₹1.7 crore — without any additional investment.\n\nVPF (Voluntary PF) adds extra at the same rate — use it to build a guaranteed retirement base.",
          },
          {
            heading: "NPS — Tax-Efficient Retirement",
            body: "NPS (Tier I) is a market-linked pension scheme with significant tax advantages:\n• §80CCD(1): Up to 10% of basic — within ₹1.5L §80C (old regime)\n• §80CCD(1B): Additional ₹50,000 — exclusively outside §80C (old regime)\n• §80CCD(2): Employer's contribution — tax-free in both regimes\n• At maturity: 60% lump sum tax-free; 40% must be used to buy an annuity (taxable when received)\n\nFor salaried individuals, employer NPS contribution under §80CCD(2) is the best available deduction in the new regime.",
          },
          {
            heading: "Allocating EPF and NPS to Goals",
            body: "In the Dashboard Goal Planner, you can assign your EPF and NPS projected balance as a funding source for any goal — for example, allocating EPF toward a retirement corpus goal.\n\nWhen EPF or NPS is assigned to multiple goals, the planner distributes the projected balance by priority: the highest-priority goal receives its allocation first, and subsequent goals draw from whatever remains.\n\nBecause EPF and NPS are locked-in instruments, the planner treats their projected maturity values as illiquid until the goal target year. Avoid assigning them to short-term goals where you will need liquidity before retirement age.",
          },
        ],
      },
      {
        title: "Budget and Cash Flow",
        sections: [
          {
            heading: "The Savings Rate That Matters",
            body: "Savings rate = (Income − Expenses) / Income. Small differences compound significantly over long periods.\n\nAt 20% savings rate on a ₹1 lakh income, you invest ₹20,000/month. At 30%, you invest ₹30,000/month — 50% more capital doing the same 12% CAGR. Over 20 years the difference is the gap between roughly ₹2 crore and ₹3 crore.\n\nThe Dashboard Budget Summary Card calculates your savings rate automatically each month. Use the monthly view to catch months where spending spiked, and the yearly template to keep recurring commitments under control.",
          },
          {
            heading: "Emergency Fund Sizing",
            body: "A standard emergency fund covers 3–6 months of total expenses (not income) in a liquid instrument — savings account or liquid mutual fund.\n\n3 months: Minimum. Suitable if you have a stable government job and no dependents.\n6 months: Appropriate for most private sector employees.\n9–12 months: If you are self-employed, a business owner, or have a single income with dependents.\n\nThe Dashboard Bank Balance field and monthly expense total give you the ratio directly. Avoid investing your emergency fund in equity or locking it in FDs without premature withdrawal options.",
          },
        ],
      },
    ],
  },
];
