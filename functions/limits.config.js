// ── Tier limits — edit this file freely; no other file needs to change ─────────
// free  : limits for unauthenticated or basic (free) users
// pro   : limits for users whose UID is in Firestore config/pro → { uids: [...] }
// admin : limits for users whose UID is in Firestore config/admins → { uids: [...] }
//         Admin limits are enforced the same way as pro/free — no bypasses.
module.exports = {
  free: {
    sip:         6,   // SIP / FD / RD items
    loan:        2,   // loan entries
    swp:         2,   // SWP entries
    policy:      2,   // insurance policy entries
    goal:        2,   // financial goals
    stock:       5,   // stock / ETF holdings
    crypto:      2,   // crypto holdings
    aiPerHour:   1,   // AI insight calls per rolling hour
    aiPerMonth:  10,  // AI insight calls per calendar month
    reports:     1,   // PDF financial reports per calendar month
    history:     12,  // months of monthly-records history kept
    pricePerDay: 20,  // live price API calls (stock/crypto/gold) per calendar day
  },
  pro: {
    sip:         50,
    loan:        50,
    swp:         50,
    policy:      50,
    goal:        20,
    stock:       100,
    crypto:      15,
    aiPerHour:   10,
    aiPerMonth:  50,
    reports:     10,
    history:     12,
    pricePerDay: 100,
  },
  admin: {
    sip:         50,
    loan:        50,
    swp:         50,
    policy:      50,
    goal:        20,
    stock:       100,
    crypto:      15,
    aiPerHour:   10,
    aiPerMonth:  50,
    reports:     10,
    history:     12,
    pricePerDay: 100,
  },
};
