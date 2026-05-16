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
} = require("./calc");

const { deriveKey, encryptData, decryptData } = require("./crypto");
const { GoogleGenerativeAI } = require("@google/generative-ai");

// ── Firebase secrets ──────────────────────────────────────────────────────────
const FINCALC_APP_SALT   = defineSecret("FINCALC_APP_SALT");
const GEMINI_API_KEY     = defineSecret("GEMINI_API_KEY");
const CRYPTO_NINJAS_KEY  = defineSecret("CRYPTO_NINJAS_KEY");
const GOLD_API_KEY       = defineSecret("GOLD_API_KEY");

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

// ─────────────────────────────────────────────────────────────────────────────
// Express app
// ─────────────────────────────────────────────────────────────────────────────
const app = express();

// ── CORS — restrict to Firebase Hosting domains only ──────────────────────────
const CORS_ALLOWED = (origin, callback) => {
  if (!origin) return callback(null, true); // server-to-server / same-origin rewrites
  const ok =
    origin.endsWith(".web.app") ||
    origin.endsWith(".firebaseapp.com") ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  callback(ok ? null : new Error("CORS: origin not allowed"), ok);
};
app.use(cors({ origin: CORS_ALLOWED, credentials: true }));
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
const AI_MAX_PER_HOUR = 10;
const AI_WINDOW_MS    = 60 * 60 * 1000;
async function checkAiRateLimit(uid, isAdmin = false) {
  if (isAdmin) return true; // admins have unlimited AI access
  const ref = db.collection("aiUsage").doc(uid);
  const now = Date.now();
  try {
    return await db.runTransaction(async txn => {
      const snap = await txn.get(ref);
      if (!snap.exists) {
        txn.set(ref, { count: 1, windowStart: now });
        return true;
      }
      const { count, windowStart } = snap.data();
      if (now - windowStart > AI_WINDOW_MS) {
        txn.set(ref, { count: 1, windowStart: now });
        return true;
      }
      if (count >= AI_MAX_PER_HOUR) return false;
      txn.update(ref, { count: count + 1 });
      return true;
    });
  } catch (err) {
    console.error("Rate limit check failed:", err);
    return true; // fail open rather than blocking users on Firestore errors
  }
}

// ── Auth Middleware ───────────────────────────────────────────────────────────
async function verifyAuth(req, res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid Authorization header" });
  }
  const idToken = header.slice(7);
  try {
    const decoded = await admin.auth().verifyIdToken(idToken);
    req.uid       = decoded.uid;
    req.isAdmin   = await isAdminUid(decoded.uid);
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
app.get("/api/gold/price", async (req, res) => {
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
app.get("/api/crypto/price", async (req, res) => {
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
app.get("/api/stock/price", async (req, res) => {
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

// ── Identity endpoint — lets the client know if the user is an admin ──────────
app.get("/api/me", verifyAuth, (req, res) => {
  res.json({ uid: req.uid, isAdmin: req.isAdmin });
});

app.post("/api/ai-insights", verifyAuth, async (req, res) => {
  if (!await checkAiRateLimit(req.uid, req.isAdmin)) {
    return res.status(429).json({ error: "Too many AI requests. Please wait an hour before trying again." });
  }

  const apiKey = GEMINI_API_KEY.value();
  if (!apiKey) return res.status(503).json({ error: "GEMINI_API_KEY secret not configured" });

  try {
    validateCalcInput(req.body);
    const prompt = buildAiPrompt(req.body);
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
// V2 — zero-knowledge / client-side encryption:
//   The client encrypts data with AES-256-GCM before sending. The server
//   stores the opaque ciphertext and has no access to the key.
//   Stored as: { clientEncryptedData: "<base64>" }
//
// V1 legacy migration:
//   Older records were server-encrypted with FINCALC_APP_SALT. On first load
//   the server decrypts and returns the plaintext so the client can
//   re-encrypt with the user’s passphrase and save as V2.
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/state → return client-encrypted blob (or migrate v1 legacy data)
app.get("/api/state", verifyAuth, async (req, res) => {
  try {
    const snap = await db.collection("users").doc(req.uid).get();
    if (!snap.exists) return res.json(null);

    const data = snap.data() || {};

    // V2: already client-encrypted — return blob and hint (hint is plain text, always safe to return)
    if (data.clientEncryptedData) {
      const resp = { clientEncryptedData: data.clientEncryptedData };
      if (data.passphraseHint) resp.passphraseHint = data.passphraseHint;
      return res.json(resp);
    }

    // V1 legacy: server-encrypted — decrypt once and flag for client re-encryption
    if (data.encryptedData) {
      const appSalt = FINCALC_APP_SALT.value();
      if (!appSalt) return res.status(503).json({ error: "APP_SALT secret not configured" });
      const key   = await deriveKey(req.uid, appSalt);
      const state = decryptData(data.encryptedData, key);
      return res.json({ migrated: true, data: state });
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

// ─────────────────────────────────────────────────────────────────────────────
// Export as Firebase Cloud Function v2
// ─────────────────────────────────────────────────────────────────────────────
exports.api = onRequest(
  {
    secrets:  [FINCALC_APP_SALT, GEMINI_API_KEY, CRYPTO_NINJAS_KEY, GOLD_API_KEY],
    cors:     true,
    region:   "us-central1",
    invoker:  "public",
  },
  app
);
