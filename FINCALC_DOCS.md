# FinCalc — Complete Technical & Functional Documentation

> **Purpose of this document**: Exhaustive reference for how every feature in FinCalc works, how every calculation is performed, and how the pieces connect. Updated: May 2026.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Tech Stack & Architecture](#2-tech-stack--architecture)
3. [Authentication & Zero-Knowledge Encryption](#3-authentication--zero-knowledge-encryption)
4. [Global State & Data Model](#4-global-state--data-model)
5. [Dashboard — The Central Hub](#5-dashboard--the-central-hub)
6. [Tax Calculators](#6-tax-calculators)
7. [Investment Calculators](#7-investment-calculators)
8. [Loan / EMI Calculator](#8-loan--emi-calculator)
9. [Returns / XIRR Calculator](#9-returns--xirr-calculator)
10. [Goal Planner](#10-goal-planner)
11. [AI Insights (Gemini)](#11-ai-insights-gemini)
12. [Gamification System](#12-gamification-system)
13. [Financial Health Score & Reports](#13-financial-health-score--reports)
14. [Subscription Tiers & Limits](#14-subscription-tiers--limits)
15. [Backend API Reference](#15-backend-api-reference)
16. [Live Price Feeds](#16-live-price-feeds)
17. [Security Model](#17-security-model)
18. [PWA & Offline Support](#18-pwa--offline-support)
19. [Theme System](#19-theme-system)
20. [File Structure](#20-file-structure)
21. [Schema Versioning & Migrations](#21-schema-versioning--migrations)

---

## 1. Project Overview

FinCalc is a **privacy-first personal finance planning application** for Indian users. Every piece of financial data is encrypted on the user's device before it is stored in the cloud — the server never sees plaintext data.

**Core Design Principles**

- **Zero-knowledge**: AES-256-GCM client-side encryption with a passphrase only the user knows.
- **India-first**: All calculations use Indian tax slabs, Indian number formatting (lakhs/crores), INR currency, and Indian-specific instruments (EPF, NPS, PPF, ELSS).
- **Gamified**: Milestones, streaks, habits, XP, and levels drive consistent financial engagement.
- **Comprehensive**: Tax, investments (SIP/SWP/FD/RD), loans, holdings, goals, AI insights, and health scoring in one place.
- **No vendor lock-in on data**: Users can export a full PDF report of all their financial data at any time.

---

## 2. Tech Stack & Architecture

### Frontend

| Layer | Technology |
|---|---|
| Framework | React 18.2 |
| Build Tool | Vite 7.3 |
| Routing | React Router v6 |
| Charts | Recharts |
| Icons | Lucide React |
| Encryption | Web Crypto API (native browser) |
| Styling | Inline styles + CSS variables (dark/light theme) |
| PWA | Service Worker + manifest |

### Backend

| Layer | Technology |
|---|---|
| Runtime | Firebase Cloud Functions v2 (Node.js 22) |
| Web Framework | Express.js |
| Database | Firebase Firestore |
| Auth | Firebase Authentication (Google Sign-in) |
| AI | Google Generative AI (Gemini 2.0 Flash) |
| App Integrity | Firebase App Check + reCAPTCHA v3 |

### Key Architectural Decisions

- **All Firestore rules deny direct client access** (`allow read, write: if false`). Every read/write goes through Firebase Cloud Functions using the Admin SDK, which bypasses rules. This closes the entire Firestore attack surface.
- **Calculations run server-side** — all tax/investment/loan computations are performed on Cloud Functions. The frontend sends inputs and receives results; no financial logic is embedded in the distributed JS bundle (except for immediate UI previews).
- **SSE for AI streaming** — the Gemini response is streamed as Server-Sent Events so the user sees tokens appear in real time.

---

## 3. Authentication & Zero-Knowledge Encryption

### 3.1 Authentication Flow

1. User clicks **Sign in with Google** → Firebase Auth triggers Google OAuth popup.
2. On success, Firebase issues an ID token (JWT, 1-hour TTL).
3. Every API call includes the ID token in `Authorization: Bearer <token>`.
4. Cloud Functions verify the token via `admin.auth().verifyIdToken()`.
5. Admin and Pro status are fetched from Firestore `/config/admins` and `/config/pro` documents (cached per-deployment for 5 minutes to reduce Firestore reads).
6. Token expiry triggers automatic logout on the client.

### 3.2 Encryption — AES-256-GCM

**Algorithm**: AES-256-GCM (Galois/Counter Mode — authenticated encryption that detects tampering).

**Key Derivation (PBKDF2)**:
```
Key = PBKDF2(
  password  = user's passphrase,
  salt      = user's Firebase UID (hex-encoded),
  iterations = 250,000,
  hashAlgo  = SHA-256,
  keyLength  = 32 bytes (256 bits)
)
```
- 250,000 iterations makes brute-force extremely slow (~several seconds per attempt on modern hardware).
- The salt is per-user (UID), so two users with the same passphrase derive different keys.
- The CryptoKey is marked `extractable: false` — it never leaves browser memory.

**Encryption Wire Format**:
```
Base64( IV[12 bytes] || Ciphertext[N bytes] || AuthTag[16 bytes] )
```
- A random 12-byte IV is generated fresh for every encryption call.
- The 16-byte authentication tag is appended by the GCM cipher and verified on decryption.

**Passphrase Strength Scoring** (6 criteria, each worth 1 point):
- Length ≥ 8 characters
- Length ≥ 12 characters
- Contains uppercase letter
- Contains lowercase letter
- Contains digit
- Contains special character

Scores: ≤2 = Weak, ≤4 = Fair, ≤5 = Good, 6 = Strong.

**Data Lifecycle**:
1. User enters passphrase → key derived via PBKDF2 (runs once, key cached in memory).
2. App state (plaintext JSON) → `crypto.subtle.encrypt()` → base64 blob.
3. Blob sent to `POST /api/state` → stored as `clientEncryptedData` in Firestore.
4. On next login, `GET /api/state` returns encrypted blob → user enters passphrase → decrypted locally.
5. An optional passphrase hint (not the passphrase itself) is stored unencrypted alongside the blob.

**Forgot Passphrase**: `POST /api/state/reset` wipes the encrypted blob permanently. All financial data is unrecoverable (by design).

---

## 4. Global State & Data Model

### 4.1 Top-Level State Structure

```javascript
{
  dashboard: {
    // ── Salary / Tax ──────────────────────────────────────────────────────
    newTax: <NewTaxInputObject | null>,
    oldTax: <OldTaxInputObject | null>,

    // ── Investment instruments (arrays, capped by tier limits) ────────────
    sip:     [ <SipItem>, ... ],     // SIPs, FDs, RDs, PPF, EPF, NPS
    swp:     [ <SwpItem>, ... ],     // Systematic Withdrawal Plans
    loan:    [ <LoanItem>, ... ],    // Loan / EMI entries
    policy:  [ <PolicyItem>, ... ],  // Insurance policy return tracking

    // ── Expenses ─────────────────────────────────────────────────────────
    expenses:        [ <ExpenseItem>, ... ],       // Monthly recurring expenses
    yearlyExpenses:  [ <YearlyExpenseItem>, ... ], // One-time annual expenses

    // ── Other income ─────────────────────────────────────────────────────
    otherIncomes:        [ <IncomeItem>, ... ],
    yearlyOtherIncomes:  [ <YearlyIncomeItem>, ... ],

    // ── Asset holdings ────────────────────────────────────────────────────
    holdings: {
      items:   [ <HoldingItem>, ... ],  // property, emergency, cash, other
      stocks:  [ <StockItem>, ... ],    // direct equity
      cryptos: [ <CryptoItem>, ... ],   // cryptocurrency
      golds:   [ <GoldItem>, ... ],     // physical gold
    },

    bankBalance: <number>,  // Liquid savings/current balance

    // ── Goals ─────────────────────────────────────────────────────────────
    goals: [ <GoalItem>, ... ],

    // ── Monthly history (for streak/savings-rate tracking) ─────────────
    monthlyRecords:      [ <MonthlyRecord>, ... ],
    yearStartMonth:      <string | null>,   // "M-YYYY" format
    lastRolledOverMonth: <string | null>,

    // ── Gamification ─────────────────────────────────────────────────────
    xp:             <number>,
    prevDayXp:      <number>,
    xpLog:          [ { date, amount, type }, ... ],
    level:          <number>,
    achievements:   { <milestoneId>: { earnedAt, fyKey? }, ... },
    streakDays:     <number>,
    lastCheckIn:    <string | null>,   // ISO date
    milestones:     <object>,          // internal state per milestone check
    habits:         { <habitId>: { completedWeeks: [], perfectWeekCount } },

    // ── AI / Reports ──────────────────────────────────────────────────────
    aiInsightCount:     <number>,
    hasGeneratedReport: <boolean>,
    reportGenCount:     <number>,
    reportGenMonth:     <string | null>,

    // ── Health score history ─────────────────────────────────────────────
    healthScoreHistory: [ { date, score }, ... ],

    // ── User profile ──────────────────────────────────────────────────────
    ageGroup:      "under30" | "30s" | "40s" | "50plus",
    riskAppetite:  "conservative" | "moderate" | "aggressive",
  }
}
```

### 4.2 Item Shapes

**SipItem** (also covers FD, RD, PPF, EPF, NPS auto instruments):
```javascript
{
  id, name, category,    // fund category (index, large_cap, debt, etc.)
  mode,                  // "sip" | "fd" | "rd"
  startDate,             // "M-YYYY"
  monthlyAmount,         // Monthly SIP contribution
  lumpsum,               // One-time initial investment
  returnRate,            // Expected annual return %
  inflationRate,         // Inflation % for real return display
  stepUp,                // Annual % increase in SIP amount
  mfCode,                // AMFI scheme code for live NAV
  extraInvestments: [],  // One-off additions
  recurringExtra: [],    // Recurring additions
  extraWithdrawals: [],  // One-off redemptions
  recurringWithdrawals: [], // Recurring withdrawals
}
```

**LoanItem**:
```javascript
{
  id, name,
  principal,     // Original loan amount
  annualRate,    // Interest rate %
  tenureYears,   // Total tenure
  startDate,     // "M-YYYY"
  prepayMode,    // "shorten" | "reduce"
  extraPayments: [ { date, amount, type: "onetime" | "recurring" } ],
}
```

**HoldingItem**:
```javascript
{
  id, name,
  category,  // "property" | "emergency" | "savings" | "fd" | "other"
  value,     // Current market value in INR
}
```

**StockItem**:
```javascript
{ id, symbol, quantity, avgBuyPrice, currentPrice }
```

**CryptoItem**:
```javascript
{ id, symbol, quantity, avgBuyPrice, currentPrice }
```

**GoldItem**:
```javascript
{ id, name, grams, currentPricePerGram }
```

**GoalItem**:
```javascript
{
  id, name, color,
  type,          // "target" | "retirement"
  targetAmount,  // For type "target"
  targetDate,    // "M-YYYY"
  // Retirement-specific:
  monthlyIncome, retirementAge, lifeExpectancy, inflationRate,
  // Allocation:
  linkedSips: [ sipId, ... ],
  linkedHoldings: [ holdingId, ... ],
}
```

### 4.3 Debounced Persistence

Every state change triggers a 1500ms debounced save:
1. Current state → `JSON.stringify()` → AES-256-GCM encrypt → base64.
2. `POST /api/state` with the encrypted blob.
3. Firestore `state/{uid}` updated via Admin SDK.

---

## 5. Dashboard — The Central Hub

The dashboard ([dashboard.jsx](public/dashboard.jsx)) is the primary screen after login. It is a tabbed interface that aggregates data from every module and displays a real-time financial snapshot.

### 5.1 Dashboard Tabs

| Tab | Content |
|---|---|
| **Overview** | Net worth summary, income vs expenses, cash flow, quick nav tiles |
| **Net Worth** | Holdings: stocks, crypto, gold, SIPs, loans, EPF/NPS, goals |
| **Watchlist** | Track live prices of assets not yet in the portfolio (see §5.9) |
| **Goals** | Goal progress, funding percentages, projections |
| **Instruments** | SIP/FD/RD/SWP/loan entries, EPF/NPS auto-instruments |
| **Tax & Salary** | Salary entry, tax regime comparison, bonus TDS, other income |
| **Journey** | Habit board, milestones, streaks, gamification |

### 5.2 Net Worth Calculation

Net worth is computed client-side every render:

```
Net Worth = Total Assets − Total Liabilities

Total Assets =
  bankBalance
  + sum(holdings.items[].value)                  // property, emergency, cash, savings, other
  + sum(holdings.stocks[].quantity × currentPrice)
  + sum(holdings.cryptos[].quantity × currentPrice)
  + sum(holdings.golds[].grams × currentPricePerGram)
  + sum(sip[].projectedValue)                    // current corpus per SIP calculator
  + sum(swp[].remainingCorpus)                   // remaining SWP corpus

Total Liabilities =
  sum(loan[].outstandingBalance)                 // calculated from amortization schedule
```

### 5.3 Monthly Cash Flow Calculation

```
Monthly Income =
  newTax (or oldTax).monthly.finalInHand         // winning tax regime take-home
  + sum(otherIncomes[].monthlyAmount)

Monthly Expenses =
  sum(expenses[].amount)
  + sum(yearlyExpenses[].amount / 12)            // amortized yearly expenses
  + sum(loan[].monthlyEMI)                       // active loan EMIs

Monthly Savings / Deficit = Monthly Income − Monthly Expenses
Savings Rate = (Monthly Savings / Monthly Income) × 100%
```

### 5.4 Dashboard API Call — Batched Calculations

When any salary input changes, the dashboard sends a single `POST /api/calc/dashboard` with both tax regime inputs simultaneously, receiving back both results in one round-trip.

### 5.5 Income & Tax Tab

**Salary Entry Modes**:
- **CTC mode** (private sector): User enters total CTC. App auto-splits into Basic %, HRA %, Flex % based on percentage inputs.
- **Basic mode** (government/PSU): User enters monthly basic salary. App calculates DA (% of basic), HRA (% of basic), TA, other allowances separately.

The winning regime (lower tax) is highlighted. Both regimes run in parallel and the comparison is shown side-by-side.

**Bonus TDS** is computed sequentially (see Tax Calculator section).

**EPF Auto-Instrument**: When salary data exists, an EPF SIP is automatically created with:
- Monthly = Employer EPF + Employee EPF + VPF (all go into the same EPFO account)
- Breakup stored as `_empEPFMonthly`, `_empPFMonthly`, `_vpfMonthly` on the instrument (display-only)
- Return rate = 8.25% (current EPF rate), compounding yearly in March
- Step-up follows salary growth

**VPF (Voluntary Provident Fund)**:
- Entered as an annual amount in both salary calculators (Step 2 — Employee Salary Deductions)
- Deducted from take-home in both regimes (same as mandatory EPF)
- Old regime: auto-included in ₹1.5L §80C aggregate (alongside GPF and own NPS)
- New regime: no tax deduction — pure in-hand deduction and retirement investment
- Folded into the EPF auto-instrument's `monthlySIP` since it goes to the same EPFO account
- Displayed as a "VPF" chip in the salary card's Monthly Contributions grid
- Shown as "incl. VPF ₹X/mo" sub-line on the retirals card when non-zero
- EPF instrument contribution breakup (Employer EPF / Employee EPF / VPF) visible in SIP calculator

**NPS Auto-Instrument**: When NPS is configured in salary:
- Monthly = employee NPS self + employee 1B contribution + employer NPS
- Return rate = 10% (typical NPS equity allocation)
- Step-up follows salary growth

### 5.6 Holdings Tab

**Stocks**: Live price fetched from stock API by symbol. P&L = (currentPrice − avgBuyPrice) × quantity.

**Crypto**: Supported symbols: BTC, ETH, BNB, SOL, XRP, DOGE, ADA, AVAX, MATIC, DOT, LINK, LTC. Live prices from CoinGecko / CoinNinja.

**Gold**: Price fetched from gold spot API. Troy-to-gram conversion: 1 troy oz = 31.1035 grams. Import duty applied to arrive at INR price per gram.

**Holding Categories**:
- `property` — Real estate, land
- `emergency` — Emergency fund (used for emergencyMonths calculation)
- `savings` — Savings accounts, liquid cash
- `fd` — Fixed deposits, bonds tracked as a flat value
- `other` — Any other asset

### 5.7 Expense Tab

**Monthly Expenses**: Each entry has a name, amount, and optional insurance type tag (health / life / vehicle / home). The insurance type tags feed the insurance milestone checks.

**Yearly Expenses**: One-time annual events (vacation, car insurance premium, school fees). These are amortized (÷ 12) into the monthly cash flow.

### 5.8 Monthly Records & Rollover

On the first visit of each new month, a rollover modal is shown automatically:
1. The system detects that the current month is after `lastRolledOverMonth` (computed as `missedMonths = months between lastRolledOverMonth+1 and effectiveNow`).
2. The `MonthRolloverModal` prompts the user to confirm. On confirmation it:
   - Snapshots the outgoing month's cash flow, savings rate, EMI ratio, extra investments, prepayments.
   - Appends to `monthlyRecords[]` (capped at `limits.history` months — 12 for free, 12 for pro).
   - Updates SIP NAV balances and applies any FD maturities or policy changes for the missed months.
   - Sets `lastRolledOverMonth` to `effectiveNow` and clears `rolloverSnoozedAt`.
3. If the user dismisses the modal, `rolloverSnoozedAt` is set to tomorrow's date and the modal is suppressed until then.

These records power the consecutive-field milestone checks (savingsAbove10, emiBelow30, positiveCashFlow, etc.).

#### Manual Rollover Button

A **"Rollover to current month"** button appears at the top-left of the Overview tab in the dashboard. It solves the case where a user dismisses the auto-popup and needs to perform the rollover without waiting until the next day.

- **Active** (accent colour, clickable): when `rolloverPending` is true — i.e. `missedMonths.length > 0` and data has finished loading.
- **Inactive** (greyed out, disabled): once the rollover for the current month is complete (`missedMonths` is empty), remaining inactive until the next calendar month.

Clicking the button sets `manualRolloverOpen = true` and clears `dismissedRollover`, which forces `needsRollover` to `true` and shows the existing `MonthRolloverModal`. No separate flow or component is used — the same modal and confirm/dismiss handlers are reused exactly.

### 5.9 Watchlist

The Watchlist tab (`WatchlistCard` component in [dashboard.jsx](public/dashboard.jsx)) lets users track live prices of assets they are monitoring but do not yet hold in their portfolio.

**Data structure** — stored as `dashboardState.watchlist[]`:
```javascript
{
  id:            string,           // unique id
  type:          "stock" | "crypto" | "mf" | "gold",
  symbol?:       string,           // stocks and crypto
  schemeCode?:   string,           // mutual funds (AMFI code)
  name:          string,
  addedAt:       string,           // "YYYY-MM-DD" — date item was added
  addedPriceINR: number | null,    // price at time of addition; null until first fetch
}
```

**Price fetching** — watchlist symbols are merged into the same `useMemo` arrays (`linkedSymbols`, `linkedCryptoSymbols`, `linkedCodes`) as holdings, so they share the same `useStockData` / `useCryptoData` / `useNavData` / `useGoldData` price hooks. No extra API calls or hooks are introduced.

**3-day price history** — the existing price history rotation (`priceHistory.stocks`, `.crypto`, `.nav`, `.gold`) records entries for every symbol returned by the price hooks. Because watchlist symbols are now included in those hooks, history is stored automatically with no additional code.

**`addedPriceINR` backfill** — set to `null` on add; filled by a `useEffect` that watches the price maps and patches the first non-null price for any item that still has `null`. This ensures the "change since added" comparison is always anchored to the actual market price at time of addition, not a stale cached value.

**Tier limits** — `watchlistCount` in [functions/values.config.js](functions/values.config.js): free 10, pro/admin 30. Exposed via `/api/me` and read client-side with `lim("watchlistCount")`.

**Duplicate prevention** — same `symbol` / `schemeCode` / gold type cannot be added twice. Only 1 gold entry is allowed (single global 24kt/gram price feed).

---

## 6. Tax Calculators

Both calculators live at `/new-tax` and `/old-tax` but are also accessible from the dashboard Income tab. Changes in the dashboard Income tab save directly to `state.dashboard.newTax` / `state.dashboard.oldTax`.

### 6.1 New Tax Regime Calculator

**Route**: `/new-tax` | **Component**: [new-tax-calculator.jsx](public/new-tax-calculator.jsx)

**Input Wizard (4 Steps)**:
1. Salary Mode & Basic structure
2. Allowances & Flex benefits
3. Deductions (Standard, NPS, LTA, car expenses)
4. Bonuses

#### New Regime Tax Slabs (FY 2024-25)

| Income Slab | Rate |
|---|---|
| ₹0 – ₹4,00,000 | 0% |
| ₹4,00,001 – ₹8,00,000 | 5% |
| ₹8,00,001 – ₹12,00,000 | 10% |
| ₹12,00,001 – ₹16,00,000 | 15% |
| ₹16,00,001 – ₹20,00,000 | 20% |
| ₹20,00,001 – ₹24,00,000 | 25% |
| Above ₹24,00,000 | 30% |

**Rebate**: Full rebate up to taxable income of ₹12,00,000 (tax = ₹0).

**Marginal Relief**: If taxable income exceeds ₹12L but the net-of-tax income would fall below ₹12L, the excess tax is capped so take-home ≥ ₹12L.

**Surcharge**:
| Taxable Income | Surcharge Rate |
|---|---|
| > ₹50 lakh | 10% |
| > ₹1 crore | 15% |
| > ₹2 crore | 25% |
Marginal relief applied at each surcharge threshold.

**Health & Education Cess**: 4% on (tax + surcharge).

#### Exemptions & Deductions (New Regime)

| Item | Limit |
|---|---|
| Standard Deduction | ₹75,000 |
| NPS (Employer, Section 80CCD(2)) | Up to 14% of basic |
| LTA (Leave Travel Allowance) | Actual claimed |
| Car EMI / Insurance / Fuel | Actual claimed (from flex) |
| Additional Deductions | Actual claimed |

**Taxable Income Formula (New Regime)**:
```
Taxable Income = Gross Income
               − Standard Deduction (₹75,000)
               − Employer NPS (min(entered, 14% × basic))
               − LTA + Car EMI + Car Ins + Fuel + Extra Ded
```

#### Per-Bonus Sequential Marginal TDS

For each bonus (sorted by fiscal month):
```
TDS on Bonus_i = Tax(taxable + cumulative bonuses so far + Bonus_i)
               − Tax(taxable + cumulative bonuses so far)
Net Bonus_i    = Bonus_i − TDS on Bonus_i
```

This models the actual TDS deduction behaviour where each bonus is taxed at the marginal rate applicable after all previous bonuses.

#### CTC Mode Gross Calculation

```
actualBase     = CTC × baseP%
HRA            = CTC × hraP%
Flex           = CTC × (100 - baseP - hraP - empEPF%)%
empEPF         = actualBase × empEPFp%
Gross (before tax) = CTC − empEPF
```

#### Basic Mode Gross Calculation (Govt/PSU)

```
actualBase     = monthlyBasic × 12
DA             = actualBase × daP%
HRA            = actualBase × hraP%
Flex           = annualTA + annualOther
empEPF         = actualBase × empEPFp%
Gross (before tax) = actualBase + DA + HRA + annualTA + annualOther
```

#### Final Take-Home (New Regime)

```
Tax            = calculateTaxLiabilityNewRegime(taxableIncome)
After-Tax      = Gross − Tax
Take-Home      = After-Tax − empPF − vpf − empNPS_self − empNPS_1B − profTax − otherCharges
```

### 6.2 Old Tax Regime Calculator

**Route**: `/old-tax` | **Component**: [old-tax-calculator.jsx](public/old-tax-calculator.jsx)

#### Old Regime Tax Slabs

| Income Slab | Rate |
|---|---|
| ₹0 – ₹2,50,000 | 0% |
| ₹2,50,001 – ₹5,00,000 | 5% |
| ₹5,00,001 – ₹10,00,000 | 20% |
| Above ₹10,00,000 | 30% |

**Rebate**: Full rebate up to taxable income of ₹5,00,000.

**Surcharge** (old regime has additional tier):
| Taxable Income | Surcharge Rate |
|---|---|
| > ₹50 lakh | 10% |
| > ₹1 crore | 15% |
| > ₹2 crore | 25% |
| > ₹5 crore | 37% |

**Cess**: 4% on (tax + surcharge).

#### HRA Exemption Calculation

```
HRA Exempt = min(
  Actual HRA received,
  50% (metro) or 40% (non-metro) × Basic,
  Rent paid − 10% × Basic
)
```
Metro cities: where HRA% ≥ 24% of basic (in basic mode) or `isMetro` flag (in CTC mode).

#### Deductions Available

| Section | Deduction | Cap |
|---|---|---|
| 80C | ELSS, PPF, Life insurance, PF, etc. | ₹1,50,000 |
| 80CCD(1B) | Additional NPS self contribution | ₹50,000 |
| 80CCD(2) | Employer NPS | 10% basic (14% for govt) |
| 80D | Health insurance (self) | ₹25,000 (₹50,000 if senior) |
| 80D | Health insurance (parents) | ₹25,000 / ₹50,000 depending on parent age |
| 80DD | Disabled dependent | ₹75,000 (₹1,25,000 severe) |
| 80DDB | Critical illness | ₹40,000 (₹1,00,000 senior) |
| 80E | Education loan interest | No cap |
| 80U | Self disability | ₹75,000 (₹1,25,000 severe) |
| 80TTA | Savings account interest | ₹10,000 |
| 80EEB | Electric vehicle loan interest | ₹1,50,000 |
| 80GGA | Scientific research donations | Actual |
| 80GGC | Political donations | Actual |
| 24B | Home loan interest (self-occ) | ₹2,00,000 |
| 24B | Home loan interest (let-out) | No cap |
| 24B | Home loan interest (repair) | ₹30,000 |
| GPF | Government PF | Aggregated within 80C cap |

**80C Aggregate Rule**: `min(80C + GPF + NPS_self, ₹1,50,000)`

---

## 7. Investment Calculators

### 7.1 SIP Calculator

**Route**: `/sip` | **Component**: [sip-calculator.jsx](public/sip-calculator.jsx)

#### Fund Categories & Risk Profile

| Category | Risk |
|---|---|
| Index Fund | Low-Med |
| Large Cap | Low-Med |
| Multi/Flexi Cap | Medium |
| Mid Cap | Medium |
| Hybrid / Balanced | Low-Med |
| ELSS (Tax Saver) | Medium |
| Debt Fund | Low |
| Gold / Silver Fund | Medium |
| International Fund | Med-High |
| Small Cap | High |
| General / Other | Unspecified |

#### Core SIP Projection Formula

```
Monthly Rate  r = returnRate / 100 / 12
Future Value (FV) after n months:
  FV = Lumpsum × (1 + r)^n
     + Monthly × ((1 + r)^n − 1) / r
```

For **step-up SIPs** (annual increment), the calculation iterates year by year, increasing the monthly amount by stepUp% each April.

#### Extra Transactions

The engine processes extra investments and withdrawals as one-time cash flows in the month they occur:
```
corpus_after_extra = corpus_before + extra_investment − extra_withdrawal
```

#### Tax Computation on Redemption

**Equity / Hybrid Funds** (>65% equity):
- Units held > 12 months: **LTCG 12.5%** (Long-Term Capital Gains)
- Units held ≤ 12 months: **STCG 20%** (Short-Term Capital Gains)
- LTCG exemption: First ₹1.25 lakh of LTCG per year is tax-free.

**Debt Funds** (tax as per income slab from FY 2023-24):
- All gains treated as ordinary income (added to taxable income).

**Gold Funds**: LTCG applies (> 24 months, 20% with indexation or 12.5% without).

The calculator tracks a FIFO queue of units purchased with their dates to determine which units are long-term vs short-term at redemption.

#### Modes Supported in SIP Item

| Mode | Description |
|---|---|
| `sip` | Regular Systematic Investment Plan |
| `fd` | Fixed Deposit — lumpsum, maturity date, interest rate |
| `rd` | Recurring Deposit — monthly deposit, fixed tenure, interest rate |
| `__epf_auto__` | Auto-created EPF instrument |
| `__nps_auto__` | Auto-created NPS instrument |

#### Effective Monthly Rate for FD/RD (Compounding)

```
Effective Monthly Rate = (1 + annualRate / (100 × f))^(f/12) − 1

where f = compounding frequency:
  monthly      → f = 12
  quarterly    → f = 4
  half-yearly  → f = 2
  yearly       → f = 1
```

### 7.2 SWP Calculator

**Route**: `/swp` | **Component**: [swp-calculator.jsx](public/swp-calculator.jsx)

SWP (Systematic Withdrawal Plan) models drawing down from an existing corpus.

#### SWP Projection

```
Each month:
1. Corpus grows: corpus × (1 + r)
2. Withdrawal deducted: corpus − withdrawal
3. Withdrawal can step up annually by inflationRate%

r = returnRate / 100 / 12
```

The calculator finds:
- **Month of depletion**: When corpus hits zero.
- **Remaining corpus at end date**: If corpus outlasts the horizon.
- **Total withdrawn** and **total returned** over the period.

Extra one-off investments and withdrawals are applied in their respective months.

**Tax** on SWP is computed the same as SIP redemption (LTCG/STCG based on unit age).

---

## 8. Loan / EMI Calculator

**Route**: `/loan` | **Component**: [loan-calculator.jsx](public/loan-calculator.jsx)

### 8.1 EMI Formula

```
EMI = P × r × (1 + r)^n / ((1 + r)^n − 1)

where:
  P = Principal
  r = Annual rate / 100 / 12  (monthly interest rate)
  n = Tenure in months
```

### 8.2 Month-by-Month Amortization

```
For each month m:
  interest_m    = outstanding_balance × r
  principal_m   = EMI − interest_m
  outstanding_m = outstanding_balance − principal_m
```

### 8.3 Prepayment Modes

**Mode: Shorten** (default)
- EMI stays fixed.
- Extra payment reduces outstanding principal.
- Loan ends earlier, saving interest on the remaining months.

**Mode: Reduce EMI**
- Extra payment reduces outstanding principal.
- Remaining tenure stays the same.
- New EMI is recalculated: `EMI_new = outstanding_new × r × (1+r)^remaining / ((1+r)^remaining − 1)`

### 8.4 Extra Payment Types

- **One-time**: Applied in a specific month.
- **Recurring**: Applied every month from a start date onwards.

### 8.5 Outputs

- Original total interest
- Post-prepayment total interest
- **Interest saved**
- **Months saved** (for Shorten mode)
- Complete amortization schedule (month-by-month table)
- Outstanding balance at any point in time

---

## 9. Returns / XIRR Calculator

**Route**: `/returns` | **Component**: [returns-calculator.jsx](public/returns-calculator.jsx)

### 9.1 Supported Policy Types

| Type | Description |
|---|---|
| Endowment | Traditional life insurance with maturity |
| ULIP | Unit-linked insurance plan |
| Term | Pure life insurance (usually negative return) |
| FD / Bond | Fixed deposit or bond instrument |

### 9.2 Cash Flow Entry

Users enter:
- **Premiums paid** (inflows — money going out): amount, frequency, start date, number of payments.
- **Maturity / claims received** (outflows — money coming in): amount and date.

Frequencies supported: Monthly, Quarterly, Half-yearly, Yearly.

### 9.3 XIRR Calculation

XIRR finds the rate `r` such that:

```
NPV = 0 = Σ [ CF_i / (1 + r)^(d_i / 365) ]

where:
  CF_i = cash flow (negative for outflows/investments, positive for receipts)
  d_i  = days from first cash flow date
```

The algorithm uses Newton-Raphson iteration with bisection fallback, converging to 6 decimal places.

### 9.4 Additional Metrics

```
Absolute Return = (Total Received − Total Invested) / Total Invested × 100%
CAGR            ≈ XIRR (annualized, accounts for timing of cash flows)
```

---

## 10. Goal Planner

**Component**: [goal-planner.jsx](public/goal-planner.jsx) (embedded in dashboard Goals tab)

### 10.1 Goal Types

**Target Amount Goal**:
- User sets a target amount in INR and a target date.
- The planner calculates how much of the target is already funded by linked investments.

**Retirement Goal**:
- User sets: desired monthly income at retirement, retirement age, life expectancy, expected inflation rate.
- Required corpus = PV of annuity:
```
Required Corpus = monthlyIncome × 12 × [ (1 − (1 + r_real)^−n) / r_real ]

where:
  r_real = (returnRate − inflationRate) / 100
  n      = lifeExpectancy − retirementAge (years)
```
- If retirementAge > current age, the corpus target is further discounted to present value.

### 10.2 Goal Funding Calculation

Each goal can have linked SIPs and linked holdings:

```
Funding from SIPs:
  Each linked SIP contributes 1% of its projected corpus to this goal
  (round-robin allocation — each SIP first allocates 1% per goal)

Funding from Holdings:
  Each linked holding contributes its full current value

Total Funded    = Σ(linked SIP projected values × 1%) + Σ(linked holding values)
Funding %       = Total Funded / Target Amount × 100%
Shortfall       = max(0, Target Amount − Total Funded)
```

The shortfall is converted to a required monthly SIP to close the gap by the target date using the standard SIP FV formula solved for P (monthly contribution).

### 10.3 SVG Allocation Visualization

Each goal renders an SVG donut/progress chart showing funded vs unfunded portions. Goals above 100% are capped visually at 100% but the numerical overflow is shown.

---

## 11. AI Insights (Gemini)

**Component**: [ai-insights.jsx](public/ai-insights.jsx)
**Backend**: `/api/ai-insights` (SSE endpoint)

### 11.1 Topic Areas

| Topic | Prompt Contents |
|---|---|
| Overview | Net worth, income, savings rate, monthly surplus/deficit |
| Portfolio | All SIP/FD/RD instruments, fund categories, total invested |
| Tax | Both tax regime results, effective rates, regime comparison |
| Goals | All goals, funding percentages, shortfalls |
| Debt | All loans, EMIs, outstanding balances, EMI-to-income ratio |
| Insurance | Expense entries tagged as insurance |
| Retirement | Retirement goals, EPF/NPS values, projected corpus |

### 11.2 Rate Limiting

| Tier | Per Hour | Per Month |
|---|---|---|
| Free | 1 call | 10 calls |
| Pro | 10 calls | 50 calls |

Counts stored in Firestore `aiUsage/{uid}`:
- `hourly`: `{ count, windowStart }` — resets when `windowStart` is > 1 hour ago.
- `monthly`: `{ count, month }` — resets when `month` changes.

A 30-second client-side cooldown prevents rapid re-submission.

### 11.3 Streaming Implementation

1. Client sends `POST /api/ai-insights` with decrypted state data.
2. Server builds a Gemini prompt from the 7 topic builders.
3. Response streamed via SSE (`text/event-stream`).
4. Client accumulates tokens and renders markdown in real time.
5. Session cache (1-hour TTL) stores the last response to avoid redundant API calls.

### 11.4 Markdown Rendering

The AI response is rendered with a lightweight custom parser that handles:
- `## Heading` → `<h3>` styled in accent color
- `**bold**` → `<strong>`
- `- bullet` → styled list items with accent-colored dots
- `1. numbered` → ordered list items
- Plain paragraphs

### 11.5 Referenced Sources

The Gemini prompt includes attribution guidance to cite:
SEBI, RBI, Income Tax India, EPFO, NPS Trust, AMFI, Zerodha Varsity, Value Research.

---

## 12. Gamification System

### 12.1 XP & Levels

XP is earned by:
- Saving data (adding instruments, updating holdings)
- Earning milestones
- Completing habits

Level thresholds follow an exponential curve. Level display appears in the header.

XP history (`xpLog`) stores `{ date, amount, type }` for the last N entries, enabling sparkline charts.

### 12.2 Milestones

**Total defined**: 80+ milestones across 11 categories.

#### Categories

| Category | Description |
|---|---|
| `financial` | Net worth thresholds, SIP amounts, savings rates |
| `journey` | First-time actions (first SIP, first goal, first AI call) |
| `portfolio` | Diversification, instrument count |
| `streak` | Login streaks, expense logging streaks |
| `insurance` | Insurance expense tags |
| `diversification` | Number of distinct asset classes held |
| `habit` | Consecutive investment/prepayment months, perfect weeks |
| `retirement` | EPF/NPS tracking, retirement goal |
| `difficult` | Negative cash flow months (acknowledged hardship) |
| `resilience` | Hidden milestones earned by recovering from adversity |

#### Permanence

| Type | Re-earnable? |
|---|---|
| `annual: false` | Earned once, permanently |
| `annual: true` | Re-earnable each Indian FY (April 1 – March 31) |

#### Check Types

The milestone engine evaluates each milestone against the current state using typed check functions:

| Check Type | How it works |
|---|---|
| `threshold` | `state[field] >= value` |
| `count` | Count items in array (with optional category filter) `>= value` |
| `boolean` | `state[field] === true` |
| `set_has` | Set/array contains `value` |
| `all_above` | All elements in array `> value` |
| `any_above` | Any element in array `> value` |
| `streak` | `state[field] >= value` (streak days/weeks) |
| `consecutive` | From monthlyRecords, count consecutive months where condition holds |
| `derived` | Computed field (`totalSipMonthly`, `diversificationCount`, etc.) |
| `has_item` | Array contains item where expression is truthy |
| `habit` | `habits[field] >= value` |
| `state_flag` | Simple boolean or numeric flag in state |

#### Consecutive Checks

For checks like `savingsAbove10`, `emiBelow30`, the engine scans `monthlyRecords[]` (most recent first) and counts the longest run where the condition was true in consecutive months.

Consecutive checks requiring `value: 2` mean the milestone only fires after 2 months of consistent data — preventing false positives when the dashboard is first set up.

#### Resilience Milestones

These milestones are `hidden: true` — their cards are sealed until earned. They reward recovery behaviours:
- Returning to positive cash flow after a negative month.
- Savings rate climbing back above 20% after a dip.
- Rebuilding a broken login streak.
- EMI ratio recovering below 30% after sustained high EMI.
- Paying off 10% of a loan principal.

### 12.3 Streaks

**Login Streak**: `streakDays` increments each day the user opens the app. Missing a day resets to 0. The last check-in date is stored as `lastCheckIn` (ISO date string). If today > lastCheckIn + 1 day, streak resets.

**Expense Streak**: `expenseStreakWeeks` increments each calendar week the user adds at least one expense. Missing a week resets to 0.

7+ day login streak displays a 🔥 flame icon next to the streak count.

### 12.4 Habits

Four tracked habits:

| Habit | Trigger |
|---|---|
| Review Budget | Opening the Overview tab |
| Log Expenses | Adding 3+ expenses in a week |
| Check Net Worth | Visiting the Net Worth / Holdings tab |
| Review Goals | Visiting the Goals tab |

A **Perfect Week** is when all 4 habits are completed in the same calendar week. `perfectWeekCount` tracks how many perfect weeks have been achieved (used by habit milestones).

### 12.5 Proximity Challenges

The health score card shows "Almost There" progress bars for milestones within reach:
- Net worth: X% to next threshold.
- SIP total: X% to next SIP milestone.
- Emergency months: X% to 3/6/12 months.

These are computed as `(current / target) × 100%` and capped at 99% (only shown if < 100%).

---

## 13. Financial Health Score & Reports

### 13.1 Health Score Card

**Component**: [health-score-card.jsx](public/health-score-card.jsx)

The health score is a **net worth percentile** estimate calibrated against Indian household wealth distribution:

| Net Worth Range | Percentile |
|---|---|
| < ₹1 lakh | Bottom 50% |
| ₹1L – ₹5L | Top 40% |
| ₹5L – ₹10L | Top 30% |
| ₹10L – ₹25L | Top 20% |
| ₹25L – ₹50L | Top 15% |
| ₹50L – ₹1Cr | Top 10% |
| ₹1Cr – ₹2Cr | Top 5% |
| ₹2Cr – ₹5Cr | Top 2% |
| ₹5Cr – ₹10Cr | Top 1% |
| > ₹10Cr | Top 0.5% |

Each tier displays a motivational message. History of scores is stored in `healthScoreHistory[]` for sparkline display.

### 13.2 Report Generator

**Module**: [report-generator.js](public/report-generator.js)

Generates a self-contained HTML document (no external dependencies) designed to print to PDF.

**Report Sections**:

1. **Cover Page**: User name, report date, net worth, monthly income.
2. **Income & Tax**: New regime vs old regime side-by-side comparison table.
   - Columns: Item, New Regime, Old Regime, Difference.
   - Rows: Gross, Taxable Income, Tax, Cess, Total Tax, Take-Home, Effective Rate.
3. **Investments**: Table of all SIP/FD/RD entries with invested amount, projected corpus, return rate.
4. **Fixed Deposits & RDs**: Subset with maturity dates and maturity amounts.
5. **Loans**: Each loan with principal, outstanding, EMI, tenure remaining, total interest remaining.
6. **Holdings**: Stocks, crypto, gold, property, other assets with current values and P&L.
7. **Goals**: Each goal with target, funded amount, funding %, and shortfall.
8. **Retirement Projections**: Retirement goal corpus needed vs projected EPF/NPS/SIP corpus.

Reports are tracked: `reportGenCount` increments, `reportGenMonth` records the month. Free tier: 1 report/month. Pro: 10/month.

---

## 14. Subscription Tiers & Limits

### 14.1 Tier Feature Matrix

Source of truth: [functions/values.config.js](functions/values.config.js). The frontend reads these via `GET /api/me` — never hardcode them in `public/`.

| Limit | Free | Pro | Admin |
|---|---|---|---|
| SIP / FD / RD entries | 7 | 25 | 50 |
| Loan entries | 2 | 10 | 50 |
| SWP entries | 2 | 10 | 50 |
| Insurance policy entries | 2 | 10 | 50 |
| Financial goals | 2 | 5 | 20 |
| Stock holdings | 5 | 50 | 100 |
| Crypto holdings | 2 | 5 | 15 |
| Watchlist items | 10 | 20 | 30 |
| AI calls / hour | 1 | 3 | 10 |
| AI calls / month | 10 | 20 | 50 |
| PDF reports / month | 1 | 5 | 10 |
| Monthly records history | 12 months | 12 months | 12 months |

> **Note**: The per-user `pricePerDay` cap was removed in `configVersion: 3`. Price endpoints (`/api/stock/price`, `/api/crypto/price`, `/api/gold/price`, `/api/mf/nav/:code`) now serve from a shared Firestore cache (see § 18) — no per-user rate limit needed.

**Pro plan:** ₹79 for 30 days (`proPlan.priceINR = 79`, `proPlan.durationDays = 30`). Paid via Razorpay one-time order — no recurring subscription.

### 14.2 Tier Detection

On each API call that requires tier info, the Cloud Function:
1. Verifies Firebase ID token (`admin.auth().verifyIdToken`).
2. Verifies App Check token (`x-firebase-appcheck` header) — skipped only in the local emulator.
3. Reads `proAccess/{uid}` to determine Pro expiry (cached 5 min in-process).
4. Returns `{ isAdmin, isPro, proExpiresAt, limits, tierLimits, proPlan, constants, configVersion }` via `GET /api/me`.
5. Admin status implies Pro (admin tier has its own caps which are higher than Pro).

### 14.3 Config Version & Cache Invalidation

`values.config.js` exports a `configVersion` integer. The frontend stores the last-seen value in `localStorage.fc_config_version`. On every login `/api/me` call, if the version differs from the cached one, the app force-reloads (`window.location.reload()`) so cached limit numbers and prices never drift after a config change. Bump `configVersion` on every edit to `limits`, `proPlan`, or `constants`.

### 14.4 Soft Enforcement on Pro Expiry

When a Pro subscription lapses, existing items are NEVER deleted. The user can still view and edit them. Only the "Add" actions are gated — disabled when `count >= lim(key)`. Over-limit tooltips read: "N items preserved from your Pro plan — free limit is M. Upgrade to add more."

---

## 15. Payment System (Razorpay)

### 15.1 Endpoints

| Endpoint | Auth | Purpose |
|---|---|---|
| `POST /api/razorpay/create-order` | Firebase ID + App Check | Creates a Razorpay order for `PRO_AMOUNT_PAISE`. Returns `{ order_id, amount, currency, keyId }`. The `keyId` is read from `RAZORPAY_KEY_ID` Secret Manager value — never hardcoded in the frontend. |
| `POST /api/razorpay/verify-payment` | Firebase ID + App Check | Called by the browser after successful Razorpay checkout. Verifies HMAC signature, fetches the order from Razorpay to confirm `order.notes.uid === req.uid`, then atomically writes to `proAccess/{uid}` + `usedPayments/{paymentId}` in a single transaction. |
| `POST /api/razorpay/webhook` | HMAC (X-Razorpay-Signature) | Receives `payment.captured` server-to-server. Same atomic write as verify-payment. Idempotent: existence of `usedPayments/{paymentId}` skips the grant. This is the fallback if the browser-side verify-payment never reaches the server (network drop, browser crash). |

### 15.2 Security Properties

- **Replay protection**: `usedPayments/{razorpay_payment_id}` is written inside the same transaction as the Pro grant. A second submission of the same payment is rejected with 409.
- **Order-uid binding**: verify-payment fetches the order from Razorpay's API and asserts `order.notes.uid === req.uid` so a leaked `(orderId, paymentId, signature)` triple cannot be used to grant Pro to a different account.
- **Rate limit**: 3 create-order calls per uid per 10 minutes, enforced via Firestore transaction (`orderRateLimit/{uid}`) so the cap holds across auto-scaled Cloud Function instances. Fails closed on Firestore error.
- **No PAN/CVV stored**: only `expiresAt`, `grantedAt`, `lastPaymentId` written to `proAccess`.
- **Webhook signature**: HMAC-SHA256 of the raw request body using `RAZORPAY_WEBHOOK_SECRET`. The route uses `express.raw()` before `express.json()` so the body is byte-exact for verification.

### 15.3 Required Firebase Secrets

Set via `firebase functions:secrets:set <NAME>`:

- `RAZORPAY_KEY_ID` — live key id (starts `rzp_live_`)
- `RAZORPAY_KEY_SECRET` — live key secret
- `RAZORPAY_WEBHOOK_SECRET` — value configured in Razorpay Dashboard → Settings → Webhooks
- `GEMINI_API_KEY`, `CRYPTO_NINJAS_KEY`, `GOLD_API_KEY` — third-party API keys for AI insights and live prices

All six must be listed in the `secrets:` array of `exports.api = onRequest({...}, app)` in `functions/index.js`. Adding a new secret without updating that array means `secret.value()` returns `undefined` at runtime.

---

## 16. Client-Side Encryption

`crypto-utils.jsx` derives an AES-256-GCM key from PBKDF2(passphrase, uid, **600,000** iterations, SHA-256). Iteration count was raised from 250,000 to 600,000 (OWASP 2026 guidance for PBKDF2-SHA256). Existing blobs encrypted at the legacy 250K count still decrypt transparently — `deriveKey` returns `{ current, legacy }` and `decryptData` tries `current` first then falls back to `legacy`. The next save re-encrypts at the new strength.

Minimum passphrase length: 8 characters (raised from 4). The salt is the Firebase UID so identical passphrases on different accounts produce different keys. The key is non-exportable and lives only in memory — never sent to the server.

---

## 17. Developer Tools

### 17.1 `tools/firestore-crypto.js`

Standalone Node.js 18+ CLI (no npm deps) for offline decrypt/re-encrypt of a user's `clientEncryptedData` blob. Uses the same PBKDF2 + AES-256-GCM as the browser. See script header for usage. Output files (`*.json`, `*.b64`) are gitignored via `tools/.gitignore`.

---

## 18. Shared Price Cache (Firestore)

The four price endpoints (`/api/stock/price`, `/api/crypto/price`, `/api/gold/price`, `/api/mf/nav/:code`) serve from a shared, cross-user Firestore cache. This eliminates redundant upstream API calls when multiple users hold the same symbols and caps total upstream cost at ~2 calls per active symbol per day regardless of user count.

### 18.1 Request lifecycle

1. **Browser localStorage** (24h TTL, per-symbol) — handled by `useStockData`/`useCryptoData`/`useGoldData`/`useNavData` hooks ([public/dashboard.jsx](public/dashboard.jsx)). Hit → return immediately, no network call.
2. **Firestore cache** (`priceCache/{type}_{symbol}`) — checked by `getCachedOrFetch` in [functions/index.js](functions/index.js). Hit → return cached data, asynchronously touch `lastAccessedAt`.
3. **Upstream API** — only called on full cache miss. Result is written back to Firestore before responding.

### 18.2 Scheduled refresh — `refreshPriceCache`

Runs at **09:00 and 16:00 IST daily**. For every cache doc with `lastAccessedAt >= now − 7 days`, re-fetches the upstream API and updates `data` + `fetchedAt`. The refresh deliberately does NOT touch `lastAccessedAt` — otherwise nothing would ever evict.

### 18.3 Eviction — `evictStalePriceCache`

Runs daily at **03:00 IST**. Deletes any `priceCache` doc with `lastAccessedAt < now − 30 days`.

### 18.4 Stale-on-read policy

A cache hit always serves the stored `data` regardless of `fetchedAt` age. Worst-case: a user returns after 14 days of dormancy → first read serves up to 14-day-old data; their request bumps `lastAccessedAt`, putting the symbol back in the refresh window; next scheduled run (within 12h) refreshes. This is acceptable for FinCalc — net-worth calculations do not need intraday accuracy.

### 18.5 Schema

```javascript
// priceCache/{type}_{symbol}
{
  type:           "stock" | "crypto" | "mf" | "gold",
  symbol:         "INFY",          // null for gold (single global doc)
  data:           { /* same shape the endpoint returns */ },
  fetchedAt:      Timestamp,
  lastAccessedAt: Timestamp,
  failedAt:       Timestamp | null,
}

// priceCacheMeta/job — telemetry, written by both scheduled jobs
{
  lastScheduledRunAt: Timestamp,
  lastRefreshStats:   { refreshed, failed, durationMs, scanned },
  lastEvictionRunAt:  Timestamp,
  lastEvictionCount:  number,
}
```

### 18.6 What's NOT cached

- `/api/stock/search` and `/api/mf/search` — user-typed query strings, results too varied to share usefully.
- AI prompts — different per-user financial state.

### 18.7 Tuning knobs (in `functions/index.js`)

- `PRICE_CACHE_REFRESH_WINDOW_DAYS` (default 7) — how recent `lastAccessedAt` must be for the scheduler to refresh a doc.
- `PRICE_CACHE_EVICT_AFTER_DAYS` (default 30) — how old `lastAccessedAt` must be for eviction to delete a doc.
- Schedule cron strings on `refreshPriceCache` and `evictStalePriceCache`.

### 14.3 Limit Enforcement

Limits are enforced:
- **Client-side**: Add buttons are disabled when limit is reached with a tooltip explaining the limit.
- **Server-side**: AI and price API endpoints check usage counters in Firestore before processing.

---

## 15. Backend API Reference

**Base URL**: Firebase Cloud Functions endpoint.

All authenticated endpoints require `Authorization: Bearer <Firebase-ID-Token>`.

### 15.1 Calculation Endpoints (No Auth Required)

| Method | Path | Description |
|---|---|---|
| POST | `/api/calc/new-tax` | New regime tax calculation |
| POST | `/api/calc/old-tax` | Old regime tax calculation |
| POST | `/api/calc/sip` | SIP/FD/RD projection |
| POST | `/api/calc/swp` | SWP projection |
| POST | `/api/calc/loan` | Loan amortization |
| POST | `/api/calc/returns` | XIRR / returns calculation |
| POST | `/api/calc/dashboard` | Batched dashboard calculation (both tax regimes) |

### 15.2 User State Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/api/me` | Returns user profile: `{ uid, isAdmin, isPro, limits }` |
| GET | `/api/state` | Returns encrypted blob from Firestore |
| POST | `/api/state` | Saves encrypted blob to Firestore |
| POST | `/api/state/reset` | Deletes encrypted blob (forgot passphrase) |

### 15.3 AI Endpoint

| Method | Path | Description |
|---|---|---|
| POST | `/api/ai-insights` | Streams Gemini AI insights via SSE |

### 15.4 Price Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/api/mf/nav/:code` | Mutual fund NAV by AMFI code |
| GET | `/api/crypto/price?symbol=BTC` | Crypto price in INR |
| GET | `/api/gold/price` | Gold spot price per gram in INR |
| GET | `/api/stock/price?symbol=RELIANCE` | Stock price in INR |

### 15.5 Retry & Timeout

- Client automatically retries failed requests up to 2 times with exponential backoff: 400ms → 1600ms.
- 15-second timeout per request.
- 429 (Too Many Requests) is surfaced to the user with the limit exceeded message.

### 15.6 Security Headers

All responses include:
```
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
X-XSS-Protection: 1; mode=block
```

### 15.7 CORS Policy

Allowed origins: `https://<project>.web.app`, `https://<project>.firebaseapp.com`, `http://localhost:5173`, `http://localhost:3000`.

---

## 16. Live Price Feeds

### 16.1 Mutual Fund NAV

- Source: AMFI India public API.
- Users enter the AMFI scheme code; app fetches current NAV.
- NAV is used to show current value of lumpsum investments.

### 16.2 Stock Prices

- Source: Third-party stock price API (configured via environment variable).
- Symbol format: NSE symbol (e.g., RELIANCE, INFY, TCS).
- Daily cap enforced (`pricePerDay` limit in Firestore `priceUsage/{uid}_{date}`).

### 16.3 Cryptocurrency Prices

- Primary source: CoinGecko API.
- Fallback: CoinNinja API.
- Supported symbols: BTC, ETH, BNB, SOL, XRP, DOGE, ADA, AVAX, MATIC, DOT, LINK, LTC.
- Prices returned in INR.

### 16.4 Gold Price

- Source: Gold spot price API.
- Conversion: Troy oz → gram (÷ 31.1035).
- Import duty and making charges adjustment applied to arrive at retail INR/gram.

---

## 17. Security Model

### 17.1 Threat Model

| Threat | Mitigation |
|---|---|
| Server compromise | Zero-knowledge encryption — server stores only ciphertext |
| MITM attack | HTTPS enforced, HSTS |
| XSS stealing passphrase | non-extractable CryptoKey; passphrase cleared from state after key derivation |
| Firestore direct access | All rules deny; Admin SDK only |
| Replay attacks on API | Firebase ID token (1h TTL), App Check |
| Brute-force passphrase | 250,000 PBKDF2 iterations; no server-side verification possible |
| API abuse | Rate limiting on AI and price endpoints; daily/hourly caps |
| Clickjacking | X-Frame-Options: DENY |
| CSRF | SameSite cookies + Firebase ID token in Authorization header |

### 17.2 App Check

Firebase App Check with reCAPTCHA v3 verifies that requests originate from the legitimate app, not bots or scrapers.

### 17.3 Data at Rest

Firestore stores:
- `state/{uid}.clientEncryptedData` — AES-256-GCM ciphertext (unreadable without passphrase)
- `state/{uid}.passphraseHint` — Optional hint string (user-controlled, unencrypted)
- `aiUsage/{uid}` — Request counters only, no financial data
- `priceUsage/{uid}_{date}` — Request counters only

No PII beyond the Firebase UID is stored.

---

## 18. PWA & Offline Support

**Module**: [pwa-utils.js](public/pwa-utils.js)

- Service Worker registered at `/sw.js`.
- Static assets and the app shell are cached on first load.
- The app loads offline; calculations against cached state are possible.
- Online/offline status is tracked and displayed in the UI.
- An **Add to Home Screen** prompt is shown after the browser's install criteria are met.
- When a new version is deployed, the Service Worker update fires a notification prompting the user to reload.

---

## 19. Theme System

The app supports **dark** (default) and **light** themes, toggled via a button in the header. The preference is persisted in `localStorage`.

### 19.1 CSS Variable Tokens

| Token | Dark | Light | Usage |
|---|---|---|---|
| `--accent` | `#9add79` | `#478b25` | Primary interactive color |
| `--bg` | `#0a0a0a` | `#f0f0f0` | Page background |
| `--card` | `#151515` | `#eaeaea` | Card / panel background |
| `--text` | `#f5f5f5` | `#0a0a0a` | Primary text |
| `--text-muted` | `#999` | `#666` | Secondary / label text |
| `--border` | `rgba(70,70,70,0.65)` | `rgba(185,185,185,0.65)` | Card borders |
| `--success` | `#10b981` | `#10b981` | Positive values |
| `--danger` | `#f43f5e` | `#f43f5e` | Negative values / warnings |
| `--warning` | `#f59e0b` | `#f59e0b` | Caution states |

All components reference these tokens, ensuring consistent theming without per-component overrides.

---

## 20. File Structure

```
FinCalc/
│
├── public/                         ← Frontend source (Vite serves this)
│   ├── main.jsx                   ← React entry point, StrictMode wrapper
│   ├── finance-planner.jsx        ← Root component: router, theme, auth gate
│   ├── dashboard.jsx              ← Main dashboard (all tabs)
│   ├── new-tax-calculator.jsx     ← New regime tax calculator (standalone page)
│   ├── old-tax-calculator.jsx     ← Old regime tax calculator (standalone page)
│   ├── sip-calculator.jsx         ← SIP/FD/RD calculator (standalone page)
│   ├── swp-calculator.jsx         ← SWP calculator (standalone page)
│   ├── loan-calculator.jsx        ← Loan/EMI calculator (standalone page)
│   ├── returns-calculator.jsx     ← XIRR/returns calculator (standalone page)
│   ├── goal-planner.jsx           ← Goal planner (embedded in dashboard)
│   ├── ai-insights.jsx            ← Gemini AI insights panel
│   ├── health-score-card.jsx      ← Habit board, milestones, streaks
│   ├── report-generator.js        ← HTML report builder (PDF export)
│   ├── shared-ui.jsx              ← Reusable UI components (Button, Card, Input, etc.)
│   ├── auth-context.jsx           ← Auth + global state + encryption + debounced save
│   ├── api.js                     ← Fetch wrapper with retry, timeout, token injection
│   ├── firebase-config.jsx        ← Firebase app initialization
│   ├── crypto-utils.jsx           ← AES-256-GCM encrypt/decrypt, PBKDF2 key derivation
│   ├── calc-engine.js             ← Shared financial formulas (EMI, SIP FV, etc.)
│   ├── progression.js             ← Milestone engine, streak logic, habit tracking
│   ├── milestones.config.js       ← 80+ milestone definitions (single source of truth)
│   ├── help-content.js            ← Field tooltips and help text
│   ├── error-boundary.jsx         ← React error boundary with user-friendly fallback
│   ├── logger.js                  ← Structured console logging
│   ├── use-mobile.js              ← Mobile viewport detection hook
│   └── pwa-utils.js               ← Service Worker registration, install prompt
│
├── functions/                     ← Firebase Cloud Functions (backend)
│   ├── index.js                   ← Express app, all route definitions
│   ├── calc.js                    ← All financial calculation logic (tax, SIP, loan, XIRR)
│   ├── values.config.js           ← Tier limits (free / pro / admin) + financial constants
│   └── package.json
│
├── index.html                     ← HTML template (Vite entry)
├── vite.config.js                 ← Vite build config
├── firebase.json                  ← Hosting rewrites + Functions config
├── firestore.rules                ← Security rules (deny all direct access)
└── package.json                   ← Frontend dependencies
```

### 20.1 Route Map

| URL | Component | Auth Required |
|---|---|---|
| `/` | `dashboard.jsx` | Yes |
| `/new-tax` | `new-tax-calculator.jsx` | Yes |
| `/old-tax` | `old-tax-calculator.jsx` | Yes |
| `/sip` | `sip-calculator.jsx` | Yes |
| `/swp` | `swp-calculator.jsx` | Yes |
| `/loan` | `loan-calculator.jsx` | Yes |
| `/returns` | `returns-calculator.jsx` | Yes |
| `/learn` | Educational content | Yes |
| `/terms` | Terms & Conditions | No |

---

## 21. Schema Versioning & Migrations

The state schema is versioned. The current version is **4**.

When the app loads persisted state, it checks the `schemaVersion` field and runs migrations sequentially:

| Migration | Change |
|---|---|
| v0 → v1 | Split `pfBalance` into separate EPF/NPS fields |
| v1 → v2 | Removed static balance fields that moved to instrument items |
| v2 → v3 | Converted RD instrument schema to new format |
| v3 → v4 | Standardised goal target date format from JS Date to `"M-YYYY"` string |

After migration, the new schema version is set and the state is saved back. Missing fields are auto-populated from `DEFAULTS` so the app never crashes on missing properties.

---

## Appendix: Key Constants & Numbers

| Constant | Value | Source |
|---|---|---|
| EPF return rate | 8.25% p.a. | EPFO FY 2023-24 rate |
| NPS default return | 10% p.a. | Conservative equity NPS estimate |
| PBKDF2 iterations | 250,000 | OWASP recommendation for SHA-256 |
| AES-IV length | 12 bytes | GCM standard |
| AES-AuthTag length | 16 bytes | GCM standard |
| Debounce delay | 1,500 ms | State save debounce |
| AI session cache TTL | 3,600 s (1 hour) | Client-side cache |
| AI cooldown | 30 s | Between generations |
| Admin SDK cache | 300 s (5 min) | Per Cloud Function instance |
| LTCG rate (equity) | 12.5% | Finance Act 2024 |
| STCG rate (equity) | 20% | Finance Act 2024 |
| LTCG exemption | ₹1,25,000/year | Finance Act 2024 |
| Cess | 4% | On income tax + surcharge |
| Gold troy-oz to gram | 31.1035 | Standard conversion |
| Standard Deduction (new) | ₹75,000 | Finance Act 2024 |
| Rebate limit (new) | ₹12,00,000 | Finance Act 2024 |
| Rebate limit (old) | ₹5,00,000 | Section 87A |

---

## 22. Developer Tools

### 22.1 Firestore Crypto Helper

**File**: [tools/firestore-crypto.js](tools/firestore-crypto.js)

A standalone Node.js 18+ CLI tool for manually decrypting and re-encrypting a user's Firestore blob outside the browser app. Useful for data migrations, corruption fixes, or direct schema patches that would be impractical through the UI.

Uses the **identical algorithm** as [public/crypto-utils.jsx](public/crypto-utils.jsx):

| Parameter | Value |
|---|---|
| Key derivation | PBKDF2, SHA-256, 250 000 iterations |
| Salt | Firebase Auth UID (UTF-8 encoded) |
| Cipher | AES-256-GCM |
| IV | 12 bytes (random per encryption) |
| Wire format | `base64( IV[12] \|\| ciphertext+authTag[N+16] )` |

#### Usage

```bash
# Decrypt a blob to JSON
node tools/firestore-crypto.js decrypt [--in tools/input.b64] [--out tools/output.json]

# Re-encrypt edited JSON to a new blob
node tools/firestore-crypto.js encrypt [--in tools/input.json] [--out tools/output.b64]
```

Credentials are read from environment variables or prompted interactively:

```bash
# Optional: set credentials in env to skip prompts
FINCALC_UID=<firebase-uid> FINCALC_PASS=<passphrase> node tools/firestore-crypto.js decrypt
```

#### Step-by-step Workflow

**Decrypt:**
1. Firebase console → Firestore → `users/{uid}` → copy the value of `clientEncryptedData`
2. Paste it into `tools/input.b64` (plain text file)
3. `node tools/firestore-crypto.js decrypt`
4. Edit `tools/output.json` as needed

**Re-encrypt and write back:**
1. `node tools/firestore-crypto.js encrypt --in tools/output.json --out tools/output.b64`
2. Open `tools/output.b64`, copy its entire contents
3. Firebase console → Firestore → `users/{uid}` → edit `clientEncryptedData` → paste → Save
4. Delete `tools/input.b64`, `tools/output.json`, `tools/output.b64`

#### Security

- The `tools/` directory has its own `.gitignore` that excludes `*.json`, `*.b64`, and `*.txt` — output files are never committed.
- The script makes **no network calls** — it is entirely offline.
- The derived key lives only in process memory and is never written to disk.
- Do not set `FINCALC_PASS` in shell history; use the interactive prompt or a secrets manager.
- Delete all working files immediately after use — decrypted output contains full plaintext financial data.

---

*This document covers the complete implementation of FinCalc as of schema version 4. For questions or contributions, reference the source files listed above.*
