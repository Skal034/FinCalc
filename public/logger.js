// ─────────────────────────────────────────────────────────────────────────────
// LOGGER  •  public/logger.js
//
// Namespace-aware logger with environment-based level filtering.
// Dev builds emit all levels; production builds suppress DEBUG and INFO.
//
// Usage:
//   import { logger } from "./logger";
//   const log = logger.child("SIP");
//   log.debug("state", state);   // dev only
//   log.warn("slow response");   // dev + prod
//   log.error("fetch failed", err); // dev + prod
// ─────────────────────────────────────────────────────────────────────────────

const LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };

// In production only WARN and ERROR are emitted; all levels in dev.
const MIN_LEVEL = import.meta.env.PROD ? LEVELS.warn : LEVELS.debug;

function make(ns) {
  const tag = `[FinCalc${ns ? `:${ns}` : ""}]`;

  const emit = (lvl, method, args) => {
    if (LEVELS[lvl] < MIN_LEVEL) return;
    // eslint-disable-next-line no-console
    console[method](tag, ...args);
  };

  return {
    debug: (...a) => emit("debug", "debug", a),
    info:  (...a) => emit("info",  "info",  a),
    warn:  (...a) => emit("warn",  "warn",  a),
    error: (...a) => emit("error", "error", a),
    /** Create a child logger with an additional namespace segment. */
    child: name => make(ns ? `${ns}:${name}` : name),
  };
}

export const logger = make(null);
