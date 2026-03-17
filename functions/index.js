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
const FINCALC_APP_SALT = defineSecret("FINCALC_APP_SALT");
const GEMINI_API_KEY   = defineSecret("GEMINI_API_KEY");

// ── Firebase Admin ────────────────────────────────────────────────────────────
admin.initializeApp();
const db = admin.firestore();

// ─────────────────────────────────────────────────────────────────────────────
// Express app
// ─────────────────────────────────────────────────────────────────────────────
const app = express();

app.use(cors({ origin: true }));
app.use(express.json({ limit: "2mb" }));

// ── Auth Middleware ───────────────────────────────────────────────────────────
async function verifyAuth(req, res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid Authorization header" });
  }
  const idToken = header.slice(7);
  try {
    const decoded = await admin.auth().verifyIdToken(idToken);
    req.uid = decoded.uid;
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
    const { newTax, oldTax, sipItems = [], swpItems = [], loanItems = [] } = req.body;

    const newR  = newTax ? calcNewTax(newTax)   : null;
    const oldR  = oldTax ? calcOldTax(oldTax)   : null;
    const sipResults  = sipItems.map(s  => calcSIP(s));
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

app.post("/api/ai-insights", verifyAuth, async (req, res) => {
  const apiKey = GEMINI_API_KEY.value();
  if (!apiKey) return res.status(503).json({ error: "GEMINI_API_KEY secret not configured" });

  try {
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
// State persistence  (authenticated — reads/writes encrypted Firestore doc)
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/state  →  decrypt and return the user's stored calculator state
app.get("/api/state", verifyAuth, async (req, res) => {
  const appSalt = FINCALC_APP_SALT.value();
  if (!appSalt) return res.status(503).json({ error: "APP_SALT secret not configured" });

  try {
    const docRef = db.collection("users").doc(req.uid);
    const snap   = await docRef.get();
    if (!snap.exists) return res.json(null); // new user — no state yet

    const { encryptedData } = snap.data() || {};
    if (!encryptedData) return res.json(null);

    const key    = await deriveKey(req.uid, appSalt);
    const state  = decryptData(encryptedData, key);
    res.json(state);
  } catch (err) {
    console.error("GET /api/state error:", err);
    res.status(500).json({ error: "Failed to load state" });
  }
});

// POST /api/state  →  encrypt and store the user's calculator state
app.post("/api/state", verifyAuth, async (req, res) => {
  const appSalt = FINCALC_APP_SALT.value();
  if (!appSalt) return res.status(503).json({ error: "APP_SALT secret not configured" });

  try {
    const key           = await deriveKey(req.uid, appSalt);
    const encryptedData = encryptData(req.body, key);

    await db.collection("users").doc(req.uid).set({ encryptedData });
    res.json({ ok: true });
  } catch (err) {
    console.error("POST /api/state error:", err);
    res.status(500).json({ error: "Failed to save state" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Export as Firebase Cloud Function v2
// ─────────────────────────────────────────────────────────────────────────────
exports.api = onRequest(
  {
    secrets:  [FINCALC_APP_SALT, GEMINI_API_KEY],
    cors:     true,
    region:   "us-central1",
    invoker:  "public",
  },
  app
);
