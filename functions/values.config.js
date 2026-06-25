// ── Application values — edit this file freely; no other file needs to change ──
//
// Tier limits (free/pro/admin) are exposed to the frontend via GET /api/me.
// constants are financial rates and caps shared between backend logic and frontend display.
//
// Admin limits are enforced the same way as pro/free — no bypasses.
//
// IMPORTANT: bump `configVersion` on EVERY edit to limits, proPlan, or constants.
// The frontend stores the last-seen value in localStorage and force-reloads when it
// changes, ensuring cached tier numbers/prices don't go stale (SKILL.md rule 3.iii).
module.exports = {
  configVersion: 3,
  free: {
    sip:            7,   // SIP / FD / RD items
    loan:           2,   // loan entries
    swp:            2,   // SWP entries
    policy:         2,   // insurance policy entries
    goal:           2,   // financial goals
    stock:          5,   // stock / ETF holdings
    crypto:         2,   // crypto holdings
    aiPerHour:      1,   // AI insight calls per rolling hour
    aiPerMonth:     10,  // AI insight calls per calendar month
    reports:        1,   // PDF financial reports per calendar month
    history:        12,  // months of monthly-records history kept
    watchlistCount: 10,  // watchlist items (stocks, MF, crypto, gold)
    // pricePerDay removed — price endpoints now serve from a shared Firestore cache.
    // See functions/index.js refreshPriceCache + evictStalePriceCache.
  },
  pro: {
    sip:            25,
    loan:           10,
    swp:            10,
    policy:         10,
    goal:           5,
    stock:          50,
    crypto:         5,
    aiPerHour:      3,
    aiPerMonth:     20,
    reports:        5,
    history:        12,
    watchlistCount: 20,
  },
  admin: {
    sip:            50,
    loan:           50,
    swp:            50,
    policy:         50,
    goal:           20,
    stock:          100,
    crypto:         15,
    aiPerHour:      10,
    aiPerMonth:     50,
    reports:        10,
    history:        12,
    watchlistCount: 30,
  },
  proPlan: {
    pricePaise:   7900, // Razorpay order amount in paise (100 paise = ₹1)
    priceINR:     79,   // display price in rupees
    durationDays: 30,   // access duration granted per payment
  },
  constants: {
    epfRate:         8.25,    // % p.a. — EPF interest rate (EPFO notified, FY 2023-24)
    npsRate:         10,      // % p.a. — conservative equity NPS return assumption
    vpfRate:         8.25,    // % p.a. — Voluntary PF (tracks EPF rate)
    gpfRate:         8.0,     // % p.a. — Government Provident Fund
    goldImportDuty:  1.15,    // multiplier — Indian gold import duty (~15%); applied to spot price to get retail INR price
    maxBonuses:      5,       // max bonus entries in tax calculator form
    stdDedNew:       75000,   // standard deduction — new regime (Finance Act 2024)
    rebateLimitNew:  1200000, // Section 87A rebate ceiling — new regime
    rebateLimitOld:  500000,  // Section 87A rebate ceiling — old regime
    ltcgRate:        12.5,    // % — LTCG on equity/MF (Finance Act 2024)
    stcgRate:        20,      // % — STCG on equity/MF (Finance Act 2024)
    ltcgExemption:   125000,  // ₹/year — LTCG annual exemption (Finance Act 2024)
    cess:            4,       // % — Health & Education Cess on (tax + surcharge)
  },
};
