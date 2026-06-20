// ─────────────────────────────────────────────────────────────────────────────
// FIREBASE CLOUD FUNCTIONS  •  functions/index.js
//
// Single Express app exported as the "api" Cloud Function (v2).
// All routes are prefixed /api/ so Firebase Hosting can rewrite /api/** here.
//
// Secrets consumed:
//   FINCALC_APP_SALT – Must equal "fincalc-aes-gcm-v1-salt-2025" to be
//                      compatible with existing encrypted Firestore data
//
// AI Analysis:
//   The /api/ai-insights endpoint builds the Gemini prompt and streams the
//   response as SSE. The GEMINI_API_KEY secret must be set via:
//   firebase functions:secrets:set GEMINI_API_KEY
// ─────────────────────────────────────────────────────────────────────────────

"use strict";

const { onRequest }    = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const express          = require("express");
const cors             = require("cors");
const admin            = require("firebase-admin");

const {
  calcNewTax, calcOldTax,
  calcSIP,    calcSWP,
  calcEMI,    calcReturns,
  buildAiPrompt,
  buildPortfolioPrompt, buildTaxPrompt,
  buildGoalsPrompt,     buildDebtPrompt,
  buildInsurancePrompt, buildRetirementPrompt,
} = require("./calc");

const TOPIC_BUILDERS = {
  overview:   buildAiPrompt,
  portfolio:  buildPortfolioPrompt,
  tax:        buildTaxPrompt,
  goals:      buildGoalsPrompt,
  debt:       buildDebtPrompt,
  insurance:  buildInsurancePrompt,
  retirement: buildRetirementPrompt,
};

const { GoogleGenerativeAI } = require("@google/generative-ai");

// ── Firebase secrets ──────────────────────────────────────────────────────────
const GEMINI_API_KEY     = defineSecret("GEMINI_API_KEY");
const CRYPTO_NINJAS_KEY  = defineSecret("CRYPTO_NINJAS_KEY");
const GOLD_API_KEY       = defineSecret("GOLD_API_KEY");
const RAZORPAY_KEY_ID       = defineSecret("RAZORPAY_KEY_ID");
const RAZORPAY_KEY_SECRET   = defineSecret("RAZORPAY_KEY_SECRET");
const RAZORPAY_WEBHOOK_SECRET = defineSecret("RAZORPAY_WEBHOOK_SECRET");

// ── Application values (edit functions/values.config.js — no code changes needed) ──
const VALUES = require("./values.config");

// ── Firebase Admin ────────────────────────────────────────────────────────────
admin.initializeApp();
const db = admin.firestore();

// ── Admin list (Firestore config/admins → { uids: ["uid1", ...] }) ─────────────
// Cached in memory for 5 minutes so every request doesn't hit Firestore.
// To grant admin access: add a UID to the `uids` array in that document via
// the Firebase console — no redeployment needed.
let _adminCache = { uids: new Set(), fetchedAt: 0 };
async function isAdminUid(uid) {
  const now = Date.now();
  if (now - _adminCache.fetchedAt < 5 * 60 * 1000) {
    return _adminCache.uids.has(uid);
  }
  try {
    const snap = await db.collection("config").doc("admins").get();
    const uids = snap.exists ? (snap.data().uids || []) : [];
    _adminCache = { uids: new Set(uids), fetchedAt: now };
  } catch (err) {
    console.error("Could not refresh admin list:", err);
    // Keep stale cache on error — don't strip existing admins
  }
  return _adminCache.uids.has(uid);
}

// ── Pro access (Firestore proAccess/{uid} → { expiresAt, grantedAt, lastPaymentId }) ──
// Per-uid cache: avoids loading all pro users on every request.
// To manually grant Pro: create proAccess/{uid} with expiresAt set to a future ISO date.
const _proCache = new Map(); // uid → { expiresAt: number (ms), fetchedAt: number (ms) }
const PRO_CACHE_TTL    = 30 * 1000; // 30s — short window so multi-instance stale cache clears quickly
const PRO_DURATION_MS  = VALUES.proPlan.durationDays * 24 * 60 * 60 * 1000;

async function getProExpiry(uid, skipCache = false) {
  const now    = Date.now();
  const cached = _proCache.get(uid);
  if (!skipCache && cached && now - cached.fetchedAt < PRO_CACHE_TTL) return cached.expiresAt;
  try {
    const snap      = await db.collection("proAccess").doc(uid).get();
    const expiresAt = snap.exists ? new Date(snap.data().expiresAt).getTime() : 0;
    _proCache.set(uid, { expiresAt, fetchedAt: now });
    return expiresAt;
  } catch (err) {
    console.error("Could not refresh pro status:", err);
    return cached?.expiresAt ?? 0;
  }
}

async function isProUid(uid) {
  return (await getProExpiry(uid)) > Date.now();
}

// ─────────────────────────────────────────────────────────────────────────────
// Express app
// ─────────────────────────────────────────────────────────────────────────────
const app = express();

// ── CORS — explicit allowlist; never accept arbitrary *.web.app origins ──────
const CORS_ALLOWLIST = new Set([
  "https://finappcalc.web.app",
  "https://finappcalc.firebaseapp.com",
]);
const CORS_ALLOWED = (origin, callback) => {
  if (!origin) return callback(null, true); // server-to-server / same-origin rewrites
  const ok =
    CORS_ALLOWLIST.has(origin) ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  callback(ok ? null : new Error("CORS: origin not allowed"), ok);
};
app.use(cors({ origin: CORS_ALLOWED, credentials: true }));

// ── Razorpay webhook — MUST precede express.json() to receive the raw body ───
// Razorpay calls this directly; it is not protected by verifyAuth.
// Signature is verified using RAZORPAY_WEBHOOK_SECRET (set in Firebase Secret Manager).
// Handles payment.captured as a fallback when the client-side verify-payment call
// cannot complete (network drop, browser crash after payment).
app.post("/api/razorpay/webhook", express.raw({ type: "*/*" }), async (req, res) => {
  const crypto        = require("crypto");
  const signature     = req.headers["x-razorpay-signature"];
  const webhookSecret = RAZORPAY_WEBHOOK_SECRET.value() || process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!signature || !webhookSecret) {
    console.warn("Webhook: missing signature header or secret not configured");
    return res.status(400).json({ error: "Webhook not configured" });
  }

  const expected = crypto.createHmac("sha256", webhookSecret)
    .update(req.body)
    .digest("hex");
  if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) {
    console.warn("Webhook: signature mismatch");
    return res.status(400).json({ error: "Invalid webhook signature" });
  }

  let event;
  try { event = JSON.parse(req.body.toString()); }
  catch { return res.status(400).json({ error: "Invalid JSON payload" }); }

  // Acknowledge events we don't handle — Razorpay expects a 200
  if (event.event !== "payment.captured") return res.json({ received: true });

  const payment   = event.payload?.payment?.entity;
  const paymentId = payment?.id;
  const uid       = payment?.notes?.uid;

  if (!paymentId || !uid) {
    console.error("Webhook payment.captured: missing paymentId or uid in notes", { paymentId, uid });
    return res.status(400).json({ error: "Missing payment id or uid" });
  }

  try {
    const now     = Date.now();
    const proRef  = db.collection("proAccess").doc(uid);
    const usedRef = db.collection("usedPayments").doc(paymentId);
    let   expiresAt;

    await db.runTransaction(async t => {
      const [proSnap, usedSnap] = await Promise.all([t.get(proRef), t.get(usedRef)]);
      if (usedSnap.exists) return; // already applied by verify-payment — idempotent
      const current = proSnap.exists ? new Date(proSnap.data().expiresAt).getTime() : 0;
      const base    = current > now ? current : now;
      expiresAt     = new Date(base + PRO_DURATION_MS).toISOString();
      t.set(usedRef, { uid, usedAt: new Date(now).toISOString(), source: "webhook" });
      t.set(proRef,  { expiresAt, grantedAt: new Date(now).toISOString(), lastPaymentId: paymentId }, { merge: true });
    });

    if (expiresAt) _proCache.delete(uid);
    res.json({ received: true });
  } catch (err) {
    console.error("Webhook payment.captured error:", err);
    res.status(500).json({ error: "Pro activation failed" }); // 500 triggers Razorpay retry
  }
});

app.use(express.json({ limit: "256kb" }));

// ── Input validation ──────────────────────────────────────────────────────────
const MAX_ARRAY = 20; // max items per list
const MAX_INNER = 50; // max extra payments/investments per item
function validateCalcInput(body) {
  const lists = ["sipItems", "swpItems", "loanItems"];
  for (const key of lists) {
    const arr = body[key];
    if (arr !== undefined && (!Array.isArray(arr) || arr.length > MAX_ARRAY))
      throw new Error(`${key} must be an array of at most ${MAX_ARRAY} items`);
  }
  // Inner arrays on individual items
  const innerKeys = ["extraInvestments", "extraWithdrawals", "extraPayments", "bonuses"];
  for (const key of lists) {
    for (const item of (body[key] || [])) {
      for (const inner of innerKeys) {
        if (item[inner] !== undefined && (!Array.isArray(item[inner]) || item[inner].length > MAX_INNER))
          throw new Error(`${key}[].${inner} must be an array of at most ${MAX_INNER} items`);
      }
    }
  }
}

// ── AI rate limiter (Firestore-backed, persists across cold starts) ───────────
// Enforces both an hourly rolling window and a monthly cap per tier.
// Limits are read from values.config.js — edit that file to adjust caps.
const AI_HOUR_MS = 60 * 60 * 1000;
async function checkAiRateLimit(uid, isAdmin = false, isPro = false) {
  const lim = isAdmin ? VALUES.admin : isPro ? VALUES.pro : VALUES.free;
  const ref   = db.collection("aiUsage").doc(uid);
  const now   = Date.now();
  const month = new Date().toISOString().slice(0, 7); // "YYYY-MM"
  try {
    return await db.runTransaction(async txn => {
      const snap = await txn.get(ref);
      const data = snap.exists ? snap.data() : {};
      // Hourly rolling window
      const winStart  = data.windowStart ?? 0;
      const hourCount = (now - winStart > AI_HOUR_MS) ? 0 : (data.count ?? 0);
      if (hourCount >= lim.aiPerHour) return { allowed: false, reason: "hourly" };
      // Monthly cap
      const monthCount = (data.month === month) ? (data.monthCount ?? 0) : 0;
      if (monthCount >= lim.aiPerMonth) return { allowed: false, reason: "monthly" };
      // Persist updated counters
      txn.set(ref, {
        count:       (now - winStart > AI_HOUR_MS) ? 1 : hourCount + 1,
        windowStart: (now - winStart > AI_HOUR_MS) ? now : winStart,
        month,
        monthCount:  monthCount + 1,
      });
      return { allowed: true };
    });
  } catch (err) {
    console.error("AI rate limit check failed:", err);
    return { allowed: true }; // fail open
  }
}

// ── Live price rate limiter (daily cap per tier) ───────────────────────────────
// Protects paid third-party price APIs (Gold, Crypto, Stock) from abuse.
async function checkPriceRateLimit(uid, isAdmin = false, isPro = false) {
  const lim = (isAdmin ? VALUES.admin : isPro ? VALUES.pro : VALUES.free).pricePerDay;
  const day = new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"
  const ref = db.collection("priceUsage").doc(`${uid}_${day}`);
  try {
    return await db.runTransaction(async txn => {
      const snap  = await txn.get(ref);
      const count = snap.exists ? (snap.data().count ?? 0) : 0;
      if (count >= lim) return false;
      txn.set(ref, { count: count + 1 }, { merge: true });
      return true;
    });
  } catch (err) {
    console.error("Price rate limit check failed:", err);
    return false; // fail closed — paid third-party APIs must not be uncapped on Firestore outage
  }
}

// ── Auth Middleware ───────────────────────────────────────────────────────────
// Verifies both the Firebase App Check token (proves request originates from a
// legitimate, untampered app instance) and the Firebase ID token (proves user
// identity). The webhook route bypasses this middleware by design — Razorpay
// servers cannot present App Check tokens and are authenticated via HMAC instead.
async function verifyAuth(req, res, next) {
  // ── App Check (skipped in local emulator dev) ───────────────────────────────
  if (!process.env.FUNCTIONS_EMULATOR) {
    const appCheckToken = req.headers["x-firebase-appcheck"];
    if (!appCheckToken) {
      return res.status(401).json({ error: "Missing App Check token" });
    }
    try {
      await admin.appCheck().verifyToken(appCheckToken);
    } catch (err) {
      console.warn("App Check verification failed:", err.message);
      return res.status(401).json({ error: "Invalid App Check token" });
    }
  }

  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid Authorization header" });
  }
  const idToken = header.slice(7);
  try {
    const decoded = await admin.auth().verifyIdToken(idToken);
    req.uid          = decoded.uid;
    req.isAdmin      = await isAdminUid(decoded.uid);
    const skipProCache = req.query?.nocache === "1";
    const proExpiry  = req.isAdmin ? Infinity : await getProExpiry(decoded.uid, skipProCache);
    req.isPro        = req.isAdmin || proExpiry > Date.now();
    req.proExpiresAt = req.isAdmin ? null : (proExpiry > 0 ? new Date(proExpiry).toISOString() : null);
    next();
  } catch (err) {
    console.error("verifyIdToken error:", err.message);
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Calculation endpoints  (no auth required — inputs / outputs are not sensitive)
// ─────────────────────────────────────────────────────────────────────────────

app.post("/api/calc/new-tax", (req, res) => {
  try {
    const result = calcNewTax(req.body);
    res.json(result);
  } catch (err) {
    console.error("calcNewTax:", err);
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/calc/old-tax", (req, res) => {
  try {
    const result = calcOldTax(req.body);
    res.json(result);
  } catch (err) {
    console.error("calcOldTax:", err);
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/calc/sip", (req, res) => {
  try {
    const result = calcSIP(req.body);
    res.json(result);
  } catch (err) {
    console.error("calcSIP:", err);
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/calc/swp", (req, res) => {
  try {
    const result = calcSWP(req.body);
    res.json(result);
  } catch (err) {
    console.error("calcSWP:", err);
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/calc/loan", (req, res) => {
  try {
    const result = calcEMI(req.body);
    res.json(result);
  } catch (err) {
    console.error("calcEMI:", err);
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/calc/returns", (req, res) => {
  try {
    const result = calcReturns(req.body);
    res.json(result);
  } catch (err) {
    console.error("calcReturns:", err);
    res.status(400).json({ error: err.message });
  }
});

// Batched dashboard calculations — avoids many parallel calls from dashboard.jsx
app.post("/api/calc/dashboard", (req, res) => {
  try {
    validateCalcInput(req.body);
    const { newTax, oldTax, sipItems = [], swpItems = [], loanItems = [] } = req.body;

    const newR  = newTax ? calcNewTax(newTax)   : null;
    const oldR  = oldTax ? calcOldTax(oldTax)   : null;
    const sipResults = sipItems.map(s => {
      const result = calcSIP(s);
      const isBankMode = s.mode === "fd" || s.mode === "rd";
      if (!isBankMode && result.finalValue > 0 && (s.years || 0) > 0) {
        const rm = (s.returnRate || 10) / 100 / 12;
        const n  = ((s.years || 0) * 12) + (s.extraMonths || 0);
        result.delta500 = rm > 0 ? 500 * ((Math.pow(1 + rm, n) - 1) / rm) * (1 + rm) : 500 * n;
      } else {
        result.delta500 = null;
      }
      return result;
    });
    const swpResults  = swpItems.map(s  => calcSWP(s));
    const loanResults = loanItems.map(s => calcEMI(s));

    res.json({ newR, oldR, sipResults, swpResults, loanResults });
  } catch (err) {
    console.error("dashboard batch:", err);
    res.status(400).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// ── AI insights  — builds prompt, streams Gemini response via SSE
// The GEMINI_API_KEY secret must be set via:
//   firebase functions:secrets:set GEMINI_API_KEY
// Get a free key at https://aistudio.google.com/app/apikey
// ─────────────────────────────────────────────────────────────────────────────

// ── Gold price proxy — goldapi.io → INR per troy ounce ───────────────────────
// GET /api/gold/price
// Returns spot price per troy ounce in INR. Duty and purity calculations are
// done on the frontend. Rate-limited client-side (24h localStorage cache).
// Secret: GOLD_API_KEY  (firebase functions:secrets:set GOLD_API_KEY)
app.get("/api/gold/price", verifyAuth, async (req, res) => {
  if (!await checkPriceRateLimit(req.uid, req.isAdmin, req.isPro)) {
    return res.status(429).json({ error: "Daily price lookup limit reached. Upgrade to Pro for more." });
  }
  try {
    const resp = await fetch("https://www.goldapi.io/api/XAU/INR", {
      headers: { "x-access-token": GOLD_API_KEY.value(), "Content-Type": "application/json" },
    });
    if (!resp.ok) return res.status(502).json({ error: `goldapi ${resp.status}` });
    const data = await resp.json();
    const pricePerOz = data.price;
    if (!pricePerOz) return res.status(502).json({ error: "no price data" });
    res.json({
      pricePerOz,
      priceGram24k: pricePerOz / 31.1035,
      date: new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
    });
  } catch (err) {
    console.error("Gold price proxy error:", err);
    res.status(502).json({ error: "fetch failed" });
  }
});

// ── Crypto price proxy — api-ninjas.com → USD → INR conversion ───────────────
// GET /api/crypto/price?symbol=BTC
// Rate-limited on the client side (24h localStorage cache per symbol).
// Secret: CRYPTO_NINJAS_KEY  (firebase functions:secrets:set CRYPTO_NINJAS_KEY)
app.get("/api/crypto/price", verifyAuth, async (req, res) => {
  if (!await checkPriceRateLimit(req.uid, req.isAdmin, req.isPro)) {
    return res.status(429).json({ error: "Daily price lookup limit reached. Upgrade to Pro for more." });
  }
  const sym = (req.query.symbol || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!sym) return res.status(400).json({ error: "symbol required" });
  const pair = sym.endsWith("USD") ? sym : `${sym}USD`;
  try {
    const resp = await fetch(
      `https://api.api-ninjas.com/v1/cryptoprice?symbol=${encodeURIComponent(pair)}`,
      { headers: { "X-Api-Key": CRYPTO_NINJAS_KEY.value() } }
    );
    if (!resp.ok) return res.status(502).json({ error: `api-ninjas ${resp.status}` });
    const data = await resp.json();
    const priceUSD = parseFloat(data.price);
    if (!priceUSD) return res.status(502).json({ error: "no price data" });
    const fxResp = await fetch("https://api.frankfurter.app/latest?from=USD&to=INR");
    const fxJson = await fxResp.json();
    const fxRate = fxJson?.rates?.INR ?? 84;
    res.json({
      symbol: sym,
      priceUSD,
      priceINR: priceUSD * fxRate,
      fxRate,
      date: new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
    });
  } catch (err) {
    console.error("Crypto price proxy error:", err);
    res.status(502).json({ error: "fetch failed" });
  }
});

// ── Stock search proxy — bypasses Yahoo Finance CORS restriction ─────────────
// GET /api/stock/search?q={query}
app.get("/api/stock/search", async (req, res) => {
  const q = (req.query.q || "").trim();
  if (!q) return res.json([]);
  try {
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&lang=en&region=IN&quotesCount=10&newsCount=0&enableFuzzyQuery=false&quotesQueryId=tss_match_phrase_query`;
    const resp = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    const data = await resp.json();
    const quotes = (data?.quotes || [])
      .filter(item => item.symbol && (item.quoteType === "EQUITY" || item.typeDisp === "Equity"))
      .slice(0, 8)
      .map(item => ({ symbol: item.symbol, longname: item.longname, shortname: item.shortname, exchange: item.exchange || item.exchDisp || "" }));
    res.json(quotes);
  } catch (err) {
    console.error("Stock search proxy error:", err);
    res.status(502).json([]);
  }
});

// GET /api/stock/price?symbol={ticker}
app.get("/api/stock/price", verifyAuth, async (req, res) => {
  if (!await checkPriceRateLimit(req.uid, req.isAdmin, req.isPro)) {
    return res.status(429).json({ error: "Daily price lookup limit reached. Upgrade to Pro for more." });
  }
  const symbol = (req.query.symbol || "").trim();
  if (!symbol) return res.status(400).json({ error: "symbol required" });
  try {
    const resp = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`,
      { headers: { "User-Agent": "Mozilla/5.0" } }
    );
    const json = await resp.json();
    const meta = json?.chart?.result?.[0]?.meta;
    if (!meta) return res.status(502).json({ error: "no data" });
    let price    = meta.regularMarketPrice;
    let currency = meta.currency;
    if (currency === "GBp") { price = price / 100; currency = "GBP"; }
    let fxRate = 1;
    if (currency !== "INR") {
      const fxResp = await fetch(`https://api.frankfurter.app/latest?from=${currency}&to=INR`);
      const fxJson = await fxResp.json();
      fxRate = fxJson?.rates?.INR ?? 1;
    }
    res.json({
      price, priceINR: price * fxRate, currency, fxRate,
      name: meta.longName || meta.shortName || symbol,
      exchange: meta.exchangeName || meta.fullExchangeName || "",
      date: new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
    });
  } catch (err) {
    console.error("Stock price proxy error:", err);
    res.status(502).json({ error: "fetch failed" });
  }
});

// ── AMFI / mfapi.in proxy — bypasses CORS restriction ──────────────────────
const MF_HEADERS = { "User-Agent": "Mozilla/5.0", "Accept": "application/json" };
const MF_TIMEOUT_MS = 8000;

async function mfFetch(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MF_TIMEOUT_MS);
  try {
    const resp = await fetch(url, { headers: MF_HEADERS, signal: controller.signal });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

// GET /api/mf/nav/:code  →  https://api.mfapi.in/mf/{code}/latest
app.get("/api/mf/nav/:code", async (req, res) => {
  const code = req.params.code.replace(/\D/g, ""); // digits only, safety check
  if (!code) return res.status(400).json({ error: "invalid code" });
  // Try up to 2 attempts before giving up
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const json = await mfFetch(`https://api.mfapi.in/mf/${code}/latest`);
      return res.json(json);
    } catch (err) {
      if (attempt === 2) {
        console.error(`MF NAV proxy error (code=${code}):`, err.message);
        return res.status(502).json({ error: "fetch failed" });
      }
      // brief pause before retry
      await new Promise(r => setTimeout(r, 300));
    }
  }
});

// GET /api/mf/search?q={query}  →  https://api.mfapi.in/mf/search
app.get("/api/mf/search", async (req, res) => {
  const q = (req.query.q || "").trim();
  if (!q) return res.json([]);
  try {
    const json = await mfFetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(q)}`);
    res.json(json);
  } catch (err) {
    console.error("MF search proxy error:", err.message);
    res.status(502).json([]);
  }
});

// ── Identity endpoint — returns tier flags + applicable limits to the client ───
app.get("/api/me", verifyAuth, (req, res) => {
  // Admin users get limits: null → frontend treats all caps as Infinity
  const limits = req.isAdmin ? VALUES.admin : req.isPro ? VALUES.pro : VALUES.free;
  const { pricePaise: _, ...clientProPlan } = VALUES.proPlan; // strip server-only pricePaise
  res.json({ uid: req.uid, isAdmin: req.isAdmin, isPro: req.isPro, proExpiresAt: req.proExpiresAt, limits, constants: VALUES.constants, proPlan: clientProPlan, tierLimits: { free: VALUES.free, pro: VALUES.pro }, configVersion: VALUES.configVersion });
});

app.post("/api/ai-insights", verifyAuth, async (req, res) => {
  const rl = await checkAiRateLimit(req.uid, req.isAdmin, req.isPro);
  if (!rl.allowed) {
    const msg = rl.reason === "monthly"
      ? "Monthly AI limit reached. Upgrade to Pro for more insights."
      : "Too many AI requests this hour. Please wait before trying again.";
    return res.status(429).json({ error: msg });
  }

  const apiKey = GEMINI_API_KEY.value();
  if (!apiKey) return res.status(503).json({ error: "GEMINI_API_KEY secret not configured" });

  try {
    validateCalcInput(req.body);
    const topic   = ((req.body.topic || "overview") + "").trim().toLowerCase();
    const builder = TOPIC_BUILDERS[topic];
    if (!builder) return res.status(400).json({ error: `Unknown topic: ${topic}` });
    const prompt = builder(req.body);
    const genAI  = new GoogleGenerativeAI(apiKey);
    const model  = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    const result = await model.generateContentStream(prompt);
    for await (const chunk of result.stream) {
      const text = chunk.text();
      if (text) res.write(`data: ${JSON.stringify({ text })}\n\n`);
    }
    res.write("data: [DONE]\n\n");
    res.end();
  } catch (err) {
    console.error("ai-insights error:", err);
    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
      res.end();
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// State persistence  (authenticated)
//
// Zero-knowledge / client-side encryption:
//   The client encrypts data with AES-256-GCM before sending. The server
//   stores the opaque ciphertext and has no access to the key.
//   Stored as: { clientEncryptedData: "<base64>" }
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/state → return client-encrypted blob
app.get("/api/state", verifyAuth, async (req, res) => {
  try {
    const snap = await db.collection("users").doc(req.uid).get();
    if (!snap.exists) return res.json(null);

    const data = snap.data() || {};

    if (data.clientEncryptedData) {
      const resp = { clientEncryptedData: data.clientEncryptedData };
      if (data.passphraseHint) resp.passphraseHint = data.passphraseHint;
      return res.json(resp);
    }

    return res.json(null);
  } catch (err) {
    console.error("GET /api/state error:", err);
    res.status(500).json({ error: "Failed to load state" });
  }
});

// POST /api/state → store client-encrypted blob as-is (zero-knowledge)
app.post("/api/state", verifyAuth, async (req, res) => {
  try {
    const { clientEncryptedData, passphraseHint } = req.body;
    if (typeof clientEncryptedData !== "string" || clientEncryptedData.length > 400_000) {
      return res.status(400).json({ error: "Invalid payload" });
    }
    if (passphraseHint !== undefined && (typeof passphraseHint !== "string" || passphraseHint.length > 200)) {
      return res.status(400).json({ error: "Invalid hint" });
    }
    const doc = { clientEncryptedData };
    if (passphraseHint) doc.passphraseHint = passphraseHint;
    await db.collection("users").doc(req.uid).set(doc);
    res.json({ ok: true });
  } catch (err) {
    console.error("POST /api/state error:", err);
    res.status(500).json({ error: "Failed to save state" });
  }
});

// POST /api/state/reset → permanently delete all saved data for this user
app.post("/api/state/reset", verifyAuth, async (req, res) => {
  try {
    await db.collection("users").doc(req.uid).delete();
    res.json({ ok: true });
  } catch (err) {
    console.error("POST /api/state/reset error:", err);
    res.status(500).json({ error: "Failed to reset state" });
  }
});

// ── Razorpay payment endpoints ────────────────────────────────────────────────
const PRO_AMOUNT_PAISE = VALUES.proPlan.pricePaise;

// Firestore-backed rate limit: max 3 create-order calls per uid per 10 minutes.
// Backed by Firestore so the cap holds across Cloud Function instances (auto-scaled).
// Fails closed — on Firestore error we deny the request rather than allow abuse.
const ORDER_RATE_WINDOW_MS = 10 * 60 * 1000;
const ORDER_RATE_MAX       = 3;
async function checkOrderRateLimit(uid) {
  const now = Date.now();
  const ref = db.collection("orderRateLimit").doc(uid);
  try {
    return await db.runTransaction(async txn => {
      const snap  = await txn.get(ref);
      const data  = snap.exists ? snap.data() : {};
      const start = data.windowStart ?? 0;
      const count = (now - start > ORDER_RATE_WINDOW_MS) ? 0 : (data.count ?? 0);
      if (count >= ORDER_RATE_MAX) return false;
      txn.set(ref, {
        count:       (now - start > ORDER_RATE_WINDOW_MS) ? 1 : count + 1,
        windowStart: (now - start > ORDER_RATE_WINDOW_MS) ? now : start,
      });
      return true;
    });
  } catch (err) {
    console.error("Order rate limit check failed:", err);
    return false; // fail closed — never let a Firestore outage uncap payment-order creation
  }
}

app.post("/api/razorpay/create-order", verifyAuth, async (req, res) => {
  if (req.isAdmin) {
    return res.status(400).json({ error: "Admins have Pro access by default" });
  }
  if (!(await checkOrderRateLimit(req.uid))) {
    return res.status(429).json({ error: "Too many payment attempts. Please wait a few minutes." });
  }
  try {
    const Razorpay = require("razorpay");
    const keyId     = RAZORPAY_KEY_ID.value()     || process.env.RAZORPAY_KEY_ID;
    const keySecret = RAZORPAY_KEY_SECRET.value() || process.env.RAZORPAY_KEY_SECRET;
    const rzp = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const order = await rzp.orders.create({
      amount:   PRO_AMOUNT_PAISE,
      currency: "INR",
      receipt:  `pro_${req.uid.slice(-10)}_${Date.now().toString(36)}`,
      notes:    { uid: req.uid }, // used by webhook to identify user when client can't call verify-payment
    });
    res.json({ order_id: order.id, amount: order.amount, currency: order.currency, keyId });
  } catch (err) {
    console.error("POST /api/razorpay/create-order error:", err.message || err);
    res.status(500).json({ error: "Failed to create payment order" });
  }
});

app.post("/api/razorpay/verify-payment", verifyAuth, async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: "Missing payment verification fields" });
  }

  // ── Signature verification — proves Razorpay processed this exact payment ────
  const crypto    = require("crypto");
  const keySecret = RAZORPAY_KEY_SECRET.value() || process.env.RAZORPAY_KEY_SECRET;
  // Guard against length mismatch so timingSafeEqual never throws synchronously
  const sigBuf = Buffer.from(String(razorpay_signature), "utf8");
  const expBuf = Buffer.from(
    crypto.createHmac("sha256", keySecret).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest("hex"),
    "utf8",
  );
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(expBuf, sigBuf)) {
    console.warn("Razorpay signature mismatch — uid:", req.uid, "order:", razorpay_order_id);
    return res.status(400).json({ error: "Payment verification failed — signature mismatch" });
  }

  // ── Defense in depth: confirm the order was originally created for this uid ──
  // Even though signature verification proves authenticity, this prevents one
  // user from "claiming" another user's payment if a triple ever leaks.
  try {
    const Razorpay = require("razorpay");
    const keyId    = RAZORPAY_KEY_ID.value() || process.env.RAZORPAY_KEY_ID;
    const rzp      = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const order    = await rzp.orders.fetch(razorpay_order_id);
    if (order?.notes?.uid !== req.uid) {
      console.warn("Razorpay order/uid mismatch — order uid:", order?.notes?.uid, "auth uid:", req.uid);
      return res.status(403).json({ error: "Payment verification failed — order does not belong to you" });
    }
  } catch (err) {
    console.error("Razorpay order fetch failed:", err.message || err);
    return res.status(502).json({ error: "Could not verify order with payment provider — please retry" });
  }

  try {
    // ── Replay protection + race-safe grant — all in one transaction ─────────
    const now        = Date.now();
    const proRef     = db.collection("proAccess").doc(req.uid);
    const usedRef    = db.collection("usedPayments").doc(razorpay_payment_id);
    let   expiresAt;

    await db.runTransaction(async t => {
      const [proSnap, usedSnap] = await Promise.all([t.get(proRef), t.get(usedRef)]);

      // Reject replayed payment IDs
      if (usedSnap.exists) throw Object.assign(new Error("already_used"), { status: 409 });

      const current = proSnap.exists ? new Date(proSnap.data().expiresAt).getTime() : 0;
      const base    = current > now ? current : now;
      expiresAt     = new Date(base + PRO_DURATION_MS).toISOString();

      t.set(usedRef, { uid: req.uid, usedAt: new Date(now).toISOString() });
      t.set(proRef,  { expiresAt, grantedAt: new Date(now).toISOString(), lastPaymentId: razorpay_payment_id }, { merge: true });
    });

    _proCache.delete(req.uid);
    res.json({ success: true, expiresAt });
  } catch (err) {
    if (err.message === "already_used") {
      return res.status(409).json({ error: "This payment has already been applied." });
    }
    console.error("POST /api/razorpay/verify-payment error:", err);
    res.status(500).json({ error: "Payment verified but Pro activation failed — contact support" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Export as Firebase Cloud Function v2
// ─────────────────────────────────────────────────────────────────────────────
exports.api = onRequest(
  {
    secrets:  [GEMINI_API_KEY, CRYPTO_NINJAS_KEY, GOLD_API_KEY, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET],
    cors:     true,
    region:   "us-central1",
    invoker:  "public",
  },
  app
);
