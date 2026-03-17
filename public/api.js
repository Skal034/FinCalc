// ─────────────────────────────────────────────────────────────────────────────
// FRONTEND API CLIENT  •  public/api.js
//
// Thin wrapper around fetch() that:
//  1. Automatically attaches the Firebase Auth ID-token as Bearer token
//  2. Provides useCalcResult() — a debounced hook that posts calculator state
//     to the backend and returns the computed result
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from "react";
import { auth } from "./firebase-config";

// ── Core fetch helper ─────────────────────────────────────────────────────────

/**
 * Fetch a backend API endpoint, automatically injecting the current user's
 * Firebase ID token as a Bearer token when available.
 *
 * @param {string}  path   Absolute path, e.g. "/api/calc/new-tax"
 * @param {object}  [body] When provided the request is a POST; omit for GET
 * @returns {Promise<any>}  Parsed JSON response body
 */
export async function apiFetch(path, body = null) {
  const user = auth.currentUser;
  const token = user ? await user.getIdToken() : null;

  const headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const response = await fetch(path, {
    method:  body !== null ? "POST" : "GET",
    headers,
    body:    body !== null ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    let message = response.statusText;
    try { message = (await response.json()).error || message; } catch (_) {}
    throw new Error(message);
  }

  return response.json();
}

// ── Debounced calculation hook ────────────────────────────────────────────────

const DEBOUNCE_MS = 350;

/**
 * Post `state` to `endpoint` after a short debounce and return the computed
 * result.  Manages loading and error state for the calling component.
 *
 * @param {string}  endpoint      e.g. "/api/calc/sip"
 * @param {object}  state         Calculator input state (serialised via JSON)
 * @param {any}     defaultResult Returned while the first request is in-flight
 * @returns {{ result, loading, error }}
 */
export function useCalcResult(endpoint, state, defaultResult) {
  const [result, setResult] = useState(defaultResult);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState(null);
  const timerRef = useRef(null);

  // Use the JSON string as a stable dep so deep-equal changes trigger a fetch
  const stateKey = JSON.stringify(state);

  useEffect(() => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await apiFetch(endpoint, state);
        setResult(data);
      } catch (err) {
        console.error(`useCalcResult(${endpoint}):`, err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => clearTimeout(timerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, stateKey]);

  return { result, loading, error };
}
