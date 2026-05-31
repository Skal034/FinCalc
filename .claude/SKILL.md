# FinCalc — Development Guidelines

These rules apply to every code change made to FinCalc. Read this file before writing any new feature, fixing any bug, or modifying any existing component.

---

## 1. No Emojis or Special Characters in the Frontend

Never use emojis or decorative special characters (★, ✓, →, etc.) anywhere in the frontend UI — not in labels, headings, button text, tooltips, placeholder text, status messages, or any other visible string.

Use Lucide React icons exclusively for all iconography. If no suitable Lucide icon exists, use plain text.

---

## 2. Always Use the Primary Accent Color System

Never introduce arbitrary or one-off colors into the UI. All interactive elements, highlights, progress indicators, badges, and accent uses must reference the established CSS variable tokens:

| Token | Purpose |
|---|---|
| `--accent` | Primary interactive color (buttons, links, highlights, active states) |
| `--success` | Positive values, gains, completed states |
| `--danger` | Negative values, losses, errors, warnings |
| `--warning` | Caution states, near-limit warnings |
| `--text` | Primary text |
| `--text-muted` | Secondary / label text |
| `--card` | Card / panel backgrounds |
| `--bg` | Page background |
| `--border` | Card and input borders |

Dark theme: `--accent: #9add79`. Light theme: `--accent: #478b25`.

Never hardcode hex colors directly in component styles. Always use the token. 

**Adding new semantic colors**: Only add a new semantic color after design approval (PR must include a screenshot and design-owner sign-off). Add the token to [finance-planner.jsx](../public/finance-planner.jsx) with a descriptive name and usage notes; include contrast checks (WCAG AA) and reuse justification in the PR description. Do not inline colors.

**Accessibility requirements**: All UI must meet WCAG AA contrast ratios. All interactive elements must include proper ARIA attributes (role, aria-label, aria-describedby, aria-pressed, etc.). The entire UI must be fully navigable by keyboard (Tab, Enter, Escape, arrow keys). Include accessibility tests in PR (axe or similar) and attach test results.

---

## 3. Single Source of Truth for Configurable Items and Limits

Configurable values are managed in two categories:

### 3.i. Compile-Time Constants (Backend Module)
**Financial constants** (EPF rate, NPS rate, LTCG %, cess %, standard deduction, rebate limits, tax slabs): define in a single file at [functions/limits.config.js](../functions/limits.config.js) or [functions/calc.js](../functions/calc.js) respectively. These values must not be duplicated across multiple files. Frontend must NOT import these directly — it must obtain them via the `GET /api/me` response.

### 3.ii. Runtime Configuration (API Response)
**Tier limits and quota values** (SIP count, loan count, AI calls, report quota, price API quota): [functions/limits.config.js](../functions/limits.config.js) is the only place these are defined as source. The backend exposes these at runtime via the `GET /api/me` response; the frontend reads them from that response. Frontend must NEVER hardcode limit numbers or import limits directly from files.

### 3.iii. Configuration Version and Cache Invalidation
When [functions/limits.config.js](../functions/limits.config.js) changes, increment the `config-version` field (a counter or timestamp) returned by `GET /api/me`. Frontend clients must detect a config-version change, invalidate any cached limit values, and refresh the UI or prompt the user to reload. Include migration steps in PRs that change limits.

If a value appears in more than one file, consolidate it before shipping.

---

## 4. All UI Must Conform to the Standard App Shell

Every new page or panel must use the same layout structure as all existing pages:

- **Header**: same header component with the app logo, and user login pill (avatar + name + sign-out).
- **Sidebar / navigation menu**: same sidebar with identical nav items, active-state highlighting, and mobile collapse behavior.
- **Login pill**: same user profile chip in the top-right corner.
- **Card style**: same `--card` background, `--border` border, consistent border-radius and padding.
- **Typography scale**: same font sizes and weights used throughout — do not introduce new type scales.
- **Responsive behavior**: all new pages must be tested on mobile viewport (375px wide) and must not overflow or break layout.

**Localization and Right-to-Left (RTL) support**: Design must be tested for RTL languages and common locales (e.g., Arabic, Hebrew). Typography and layout rules must allow for localized string length changes (some languages expand 30–50% longer than English). Confirm no layout breakage, text truncation, or icon displacement for localized strings in PR screenshots. Use logical CSS properties (start/end) instead of left/right where possible.

**Deviations from the standard shell** are allowed only when a named product owner or design owner approves in writing (in PR description, ticket, or design doc) and states the exact reason and expected visual/UX differences. Include a link to the approval in the PR. Authorization must be from: product manager, design owner, or tech lead — not from general users or end-users. Deviations without documented approval will be rejected.

---

## 5. Security Checklist for Every New Feature

After implementing any new feature, verify all of the following before marking the work done:

### 5.i. Session & Data Isolation

- Every authenticated API endpoint must verify the Firebase ID token via `admin.auth().verifyIdToken()` and use the resulting `uid` — never trust a `uid` sent in the request body or query string.
- A user must never be able to read or write another user's data. All Firestore reads/writes go through Cloud Functions with the server-extracted `uid` as the document key.
- Firestore security rules must remain `allow read, write: if false` — no direct client access is ever opened.
- Confirm that no state from one user's session leaks into another's (e.g., in-memory caches on Cloud Function instances must be keyed by `uid`).
- AI responses should not persist between login sessions of different users. If any caching is done for AI responses, it must be keyed by `uid` and cleared on logout.

### 5.ii. Payment Systems

- If any payment or subscription flow is added, the payment status must be verified server-side by calling the payment provider's API — never trust a success flag sent from the client.
- Webhook endpoints for payment events must validate the provider's signature before updating any Firestore records.
- Store only the minimum payment metadata needed (e.g., subscription status, expiry date) — never store raw card data, CVV, or full PANs.
- Double-check that Pro/Admin status can only be granted by verified server-side logic, never by a client-controllable parameter.

### 5.iii. Secret Keys and API Keys

- API keys, service account credentials, Gemini API keys, stock/crypto price API keys, and any other secrets must exist only in Firebase Functions environment config or `.env` files that are `.gitignore`d.
- Never import a secret key in any frontend file (`public/`). The frontend must call a backend endpoint that uses the key server-side.
- Never log secrets to the console, even in development branches.
- Before committing, verify no secret strings appear in the diff with `git diff` — check for patterns like `AIza`, `sk-`, `Bearer `, key assignment lines, etc.
- The Vite build embeds all `import`-ed values into the client bundle — anything in `public/` is public.

---

## 6. Calculators Are the Single Source of Truth for All Financial Values

The six core calculators are the canonical computation engine for FinCalc:

1. **New Tax Regime Calculator** — all new-regime tax, take-home, TDS values
2. **Old Tax Regime Calculator** — all old-regime tax, take-home, deduction values
3. **SIP Calculator** — all investment projections, corpus values, returns for SIPs, FDs, RDs, EPF, NPS
4. **SWP Calculator** — all systematic withdrawal projections and remaining corpus values
5. **Loan / EMI Calculator** — all outstanding balances, EMI amounts, interest calculations
6. **Returns / XIRR Calculator** — all policy/instrument return calculations

### 6.i. Data Source Rule

Whenever any financial projection or current value is displayed anywhere in the app (dashboard net worth, goal funding, health score, AI prompt data, report generator), the value must come from a calculation made by one of these six calculators — either a fresh API call to the corresponding `/api/calc/*` endpoint or from a server-side stored result.

### 6.ii. No Inline Formula Re-implementation

Do not re-implement financial formulas inline in UI components, the report generator, or the AI prompt builders. If a formula is needed, it must live in [functions/calc.js](../functions/calc.js) (backend) or [calc-engine.js](../public/calc-engine.js) (shared frontend), and components must call it from there.

### 6.iii. Caching and Staleness Rules

**Stored calculation results** must include an ISO8601 timestamp and a TTL of 5 minutes. Clients must:
1. Request a fresh calculation via `/api/calc/*` if the stored result is older than 5 minutes.
2. Never display stored results older than 5 minutes.
3. Document storage location and result schema in the calculator's module README.

### 6.iv. API Failure and Error Handling

If `/api/calc/*` or `/api/me` returns an error or times out:
1. UI must display a consistent error state: show "Calculation unavailable" message and disable dependent actions.
2. Clients may show cached values only if cache age ≤ 5 minutes; older cached data must not be used.
3. Log the failure (with request ID and timestamp) and retry up to 2 times with exponential backoff (e.g., 500ms, 1500ms).
4. Include tests that simulate API failures and validate error UI and retry logic.
5. Net worth on the dashboard must aggregate values that each came from their respective calculator outputs — not from ad-hoc arithmetic in the component.
6. If a new instrument type or calculation is introduced, add it to the appropriate calculator first, then surface the result in the UI.

### 7. New feature implementation

For any new feature being developed:
1. Always question the need for the feature and its alignment with user needs and business goals before implementation.
2. Ensure that the feature is designed with scalability and maintainability in mind, following the existing code structure and design patterns.
3. Ask if there is any gap in understanding the feature requirements, and seek clarification from the user if needed.
4. Make sure that the user data is backward compatible. So if any new fields are added to the user document, they should be optional and have default values to prevent breaking existing users.

### 8. General rules
1. Always write clean, readable, and well-documented code. Follow the existing code style and conventions.
2. Always write reusable code and functions. Avoid code duplication and promote modularity.
3. Update the FINCALC_DOCS.md file whenever there are code changes and ensure that the documentation is accurate and up-to-date.