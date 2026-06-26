// ─────────────────────────────────────────────────────────────────────────────
// FRONTEND API CLIENT  •  public/api.js
//
// Thin wrapper around fetch() that:
//  1. Automatically attaches the Firebase Auth ID-token as Bearer token
//  2. Retries on network errors (not on HTTP 4xx/5xx) with exponential back-off
//  3. Cancels requests that exceed TIMEOUT_MS via AbortController
//  4. Provides useCalcResult() — a debounced hook that posts calculator state
//     to the backend and returns the computed result
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from "react";
import { getToken } from "firebase/app-check";
import { auth, getAppCheck } from "./firebase-config";
import { logger } from "./logger";

const apiLog = logger.child("api");

// ── Retry / timeout config ────────────────────────────────────────────────────
const TIMEOUT_MS        = 15_000;
const STREAM_TIMEOUT_MS = 90_000; // AI streaming responses can take 30–60 s
// Delays between successive attempts (not counting the first try).
// Two retries: 400 ms then 1.6 s.  Only applied to network-level failures.
const RETRY_DELAYS  = [400, 1600];

// ── Build auth headers ────────────────────────────────────────────────────────
// Attaches both the Firebase Auth ID token (Bearer) and the App Check token
// (x-firebase-appcheck). The backend's verifyAuth middleware requires both.
async function authHeaders() {
  const user = auth.currentUser;
  const headers = { "Content-Type": "application/json" };

  if (user) {
    headers["Authorization"] = `Bearer ${await user.getIdToken()}`;
  }

  // App Check token — proves the request originates from this app instance.
  // Swallow errors so a single token-fetch hiccup doesn't break the call;
  // the backend will return 401 if the header is missing and the user can retry.
  try {
    const { token } = await getToken(getAppCheck(), /* forceRefresh */ false);
    if (token) headers["X-Firebase-AppCheck"] = token;
  } catch (err) {
    apiLog.warn("App Check token unavailable:", err.message);
  }

  return headers;
}

// ── Core fetch with timeout + retry ──────────────────────────────────────────
async function fetchWithRetry(path, options, attempt = 0) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    apiLog.debug(`→ ${options.method} ${path}${attempt > 0 ? ` (retry ${attempt})` : ""}`);
    const response = await fetch(path, { ...options, signal: controller.signal });
    clearTimeout(timer);

    if (!response.ok) {
      let message = response.statusText;
      try { message = (await response.json()).error || message; } catch (_) {}
      // HTTP errors (4xx / 5xx) are definitive — do not retry.
      apiLog.warn(`← ${response.status} ${path}: ${message}`);
      const err = new Error(message);
      err.status = response.status;
      throw err;
    }

    apiLog.debug(`← ${response.status} ${path}`);
    return response;
  } catch (err) {
    clearTimeout(timer);

    const isTimeout = err.name === "AbortError";
    const isNetwork = err instanceof TypeError; // fetch() throws TypeError on network failure
    const canRetry  = (isTimeout || isNetwork) && attempt < RETRY_DELAYS.length;

    if (canRetry) {
      const delay = RETRY_DELAYS[attempt];
      apiLog.warn(`${isTimeout ? "Timeout" : "Network error"} on ${path}, retrying in ${delay} ms…`);
      await new Promise(r => setTimeout(r, delay));
      return fetchWithRetry(path, options, attempt + 1);
    }

    if (isTimeout) throw new Error("Request timed out — please check your connection");
    throw err;
  }
}

// ── Public helpers ────────────────────────────────────────────────────────────

/**
 * Fetch a backend API endpoint, automatically injecting the current user's
 * Firebase ID token as a Bearer token when available.
 *
 * Retries up to 2 times on network errors with exponential back-off.
 * Throws after TIMEOUT_MS (15 s) if no response arrives.
 *
 * @param {string}  path   Absolute path, e.g. "/api/calc/new-tax"
 * @param {object}  [body] When provided the request is a POST; omit for GET
 * @returns {Promise<any>}  Parsed JSON response body
 */
export async function apiFetch(path, body = null) {
  const headers = await authHeaders();
  const response = await fetchWithRetry(path, {
    method:  body !== null ? "POST" : "GET",
    headers,
    body:    body !== null ? JSON.stringify(body) : undefined,
  });
  return response.json();
}

/**
 * POST to a streaming SSE backend endpoint.
 * Calls onChunk(textPiece) for each streamed text fragment until [DONE].
 * No retry — streaming connections should not be re-sent automatically.
 */
export async function apiFetchStream(path, body, onChunk) {
  const headers = await authHeaders();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), STREAM_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(path, {
      method:  "POST",
      headers,
      body:    JSON.stringify(body),
      signal:  controller.signal,
    });
    clearTimeout(timer);
  } catch (err) {
    clearTimeout(timer);
    if (err.name === "AbortError") throw new Error("Request timed out — please check your connection");
    throw err;
  }

  if (!response.ok) {
    let message = response.statusText;
    try { message = (await response.json()).error || message; } catch (_) {}
    apiLog.warn(`← ${response.status} ${path}: ${message}`);
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  const reader  = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop(); // keep any incomplete trailing line
    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const data = line.slice(6).trim();
      if (data === "[DONE]") return;
      try {
        const parsed = JSON.parse(data);
        if (parsed.error) throw new Error(parsed.error);
        if (parsed.text)  onChunk(parsed.text);
      } catch (e) {
        if (!(e instanceof SyntaxError)) throw e;
      }
    }
  }
}

// ── Debounced calculation hook ────────────────────────────────────────────────

const DEBOUNCE_MS = 350;
// Overlay only appears if the API is still running after this many ms.
// Fast responses (< 650ms) complete silently without any visible flash.
const LOADING_DISPLAY_DELAY_MS = 650;

/**
 * Post `state` to `endpoint` after a short debounce and return the computed
 * result.  Manages loading and error state for the calling component.
 *
 * The `loading` flag returned is deliberately delayed by LOADING_DISPLAY_DELAY_MS
 * so that fast API responses don't cause a jarring overlay flash while typing.
 *
 * @param {string}  endpoint      e.g. "/api/calc/sip"
 * @param {object}  state         Calculator input state (serialised via JSON)
 * @param {any}     defaultResult Returned while the first request is in-flight
 * @returns {{ result, loading, error }}
 */
export function useCalcResult(endpoint, state, defaultResult) {
  const [result,         setResult]         = useState(defaultResult);
  const [displayLoading, setDisplayLoading] = useState(false);
  const [error,          setError]          = useState(null);
  const timerRef        = useRef(null);
  const displayTimerRef = useRef(null);
  const calcLog = useRef(logger.child(endpoint.replace("/api/calc/", ""))).current;

  // Use the JSON string as a stable dep so deep-equal changes trigger a fetch
  const stateKey = JSON.stringify(state);

  useEffect(() => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      // Show overlay only if the API is still running after the display delay
      displayTimerRef.current = setTimeout(
        () => setDisplayLoading(true),
        LOADING_DISPLAY_DELAY_MS
      );
      setError(null);
      try {
        const data = await apiFetch(endpoint, state);
        setResult(data);
        calcLog.debug("result received", data);
      } catch (err) {
        calcLog.error("calculation failed", err.message);
        setError(err.message);
      } finally {
        clearTimeout(displayTimerRef.current);
        setDisplayLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timerRef.current);
      clearTimeout(displayTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, stateKey]);

  return { result, loading: displayLoading, error };
}
