// ─────────────────────────────────────────────────────────────────────────────
// PLANS PAGE  •  /plans
//
// Free vs Pro tier comparison. All limit values come from /api/me (tierLimits)
// via auth context — no numbers are hardcoded here.
// ─────────────────────────────────────────────────────────────────────────────

import { useNavigate } from "react-router-dom";
import { ChevronLeft, Crown, Check } from "lucide-react";
import { useAuth } from "./auth-context";
import { useRazorpayCheckout } from "./razorpay-checkout";

const FEATURE_ROWS = [
  { label: "SIP / FD / RD instruments",  key: "sip" },
  { label: "Loan instruments",            key: "loan" },
  { label: "SWP instruments",             key: "swp" },
  { label: "Insurance policies",          key: "policy" },
  { label: "Financial goals",             key: "goal" },
  { label: "Stock holdings",              key: "stock" },
  { label: "Crypto holdings",             key: "crypto" },
  { label: "Watchlist items",             key: "watchlistCount" },
  { label: "AI insights per hour",        key: "aiPerHour" },
  { label: "AI insights per month",       key: "aiPerMonth" },
  { label: "Reports per month",           key: "reports" },
];

export default function PlansPage() {
  const navigate = useNavigate();
  const { user, isPro, isAdmin, proExpiresAt, proPlan, tierLimits, refreshProStatus } = useAuth();
  const { initiateCheckout, loading, error } = useRazorpayCheckout({ onSuccess: () => refreshProStatus() });

  // No hardcoded price/duration fallbacks — these would lie when config changes.
  // /api/me is awaited before rendering, so proPlan is always populated.
  const price    = proPlan?.priceINR;
  const duration = proPlan?.durationDays;

  const daysLeft     = proExpiresAt ? Math.ceil((new Date(proExpiresAt) - Date.now()) / 86_400_000) : null;
  const expiringSoon = daysLeft != null && daysLeft <= 7;

  const freeL = tierLimits?.free ?? {};
  const proL  = tierLimits?.pro  ?? {};

  const handleCheckout = () => {
    initiateCheckout({ name: user?.displayName || "", email: user?.email || "" });
  };

  // ── Status banner config ────────────────────────────────────────────────────
  let badgeLabel, badgeBg, bannerBorder, bannerBg, statusLine, showCTA;
  if (isAdmin) {
    badgeLabel  = "ADMIN";
    badgeBg     = "var(--color-orange)";
    bannerBg    = "rgba(var(--accent-primary-rgb),0.06)";
    bannerBorder = "rgba(var(--accent-primary-rgb),0.2)";
    statusLine  = "You have full admin access with no limits.";
    showCTA     = false;
  } else if (isPro) {
    badgeLabel  = "PRO";
    badgeBg     = expiringSoon ? "var(--color-orange)" : "var(--accent-primary)";
    bannerBg    = expiringSoon ? "rgba(255,140,0,0.06)" : "rgba(var(--accent-primary-rgb),0.06)";
    bannerBorder = expiringSoon ? "rgba(255,140,0,0.25)" : "rgba(var(--accent-primary-rgb),0.2)";
    const expDate = new Date(proExpiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
    statusLine  = expiringSoon
      ? `Pro expires in ${daysLeft <= 0 ? "less than a day" : `${daysLeft} day${daysLeft === 1 ? "" : "s"}`}. Renew to keep your limits.`
      : `Active until ${expDate}.`;
    showCTA = expiringSoon;
  } else {
    badgeLabel  = "FREE";
    badgeBg     = "var(--text-muted)";
    bannerBg    = "var(--card-bg)";
    bannerBorder = "var(--card-border)";
    statusLine  = `Upgrade to Pro for ${duration} days at ₹${price} — higher limits on all features. No subscription.`;
    showCTA     = true;
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--app-bg)", paddingBottom: 64 }}>

      {/* ── Sticky header ──────────────────────────────────────────────────── */}
      <div style={{
        background: "var(--header-bg)", borderBottom: "1px solid var(--card-border)",
        padding: "13px 20px", display: "flex", alignItems: "center", gap: 12,
        position: "sticky", top: 0, zIndex: 50,
      }}>
        <button
          onClick={() => navigate(-1)}
          aria-label="Go back"
          style={{
            display: "flex", alignItems: "center", justifyContent: "center",
            width: 34, height: 34, borderRadius: "50%",
            background: "var(--chip-bg)", border: "1px solid var(--card-border)",
            cursor: "pointer", color: "var(--text-secondary)", flexShrink: 0,
          }}
        >
          <ChevronLeft size={18} />
        </button>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: "var(--fs-subheading)", fontWeight: "var(--fw-bold)", color: "var(--text-primary)" }}>Plans</div>
          <div style={{ fontSize: "var(--fs-subtext)", color: "var(--text-secondary)" }}>Free vs Pro — feature comparison</div>
        </div>
      </div>

      <div style={{ maxWidth: 600, margin: "0 auto", padding: "20px 16px" }}>

        {/* ── Current plan status banner ───────────────────────────────────── */}
        <div style={{
          background: bannerBg,
          border: `1px solid ${bannerBorder}`,
          borderRadius: "var(--radius-lg)",
          padding: "16px 18px",
          display: "flex", alignItems: "center", gap: 14,
          marginBottom: 20,
        }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span style={{
                fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", letterSpacing: 0.8, padding: "2px 7px",
                borderRadius: "var(--radius-full)",
                background: badgeBg, color: "var(--button-text)",
              }}>
                {badgeLabel}
              </span>
              {expiringSoon && <Crown size={14} color="var(--color-orange)" />}
            </div>
            <div style={{ fontSize: "var(--fs-text)", color: "var(--text-secondary)", lineHeight: 1.55 }}>
              {statusLine}
            </div>
          </div>
          {showCTA && (
            <button
              onClick={handleCheckout}
              disabled={loading}
              aria-label={isPro ? "Renew Pro plan" : "Upgrade to Pro"}
              style={{
                flexShrink: 0, padding: "9px 16px", borderRadius: "var(--radius-md)",
                border: "none",
                background: loading ? "var(--text-muted)" : "var(--accent-primary)",
                color: "var(--button-text)",
                fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: loading ? "not-allowed" : "pointer",
              }}
            >
              {loading ? "Processing..." : isPro ? `Renew — ₹${price}` : `Upgrade — ₹${price}`}
            </button>
          )}
        </div>

        {error && (
          <div style={{
            fontSize: "var(--fs-subtext)", color: "var(--accent-danger)", marginBottom: 14,
            padding: "8px 12px",
            background: "rgba(var(--accent-danger-rgb),0.08)",
            borderRadius: "var(--radius-md)",
            border: "1px solid rgba(var(--accent-danger-rgb),0.2)",
          }}>
            {error}
          </div>
        )}

        {/* ── Comparison table ─────────────────────────────────────────────── */}
        <div style={{
          background: "var(--card-bg)", border: "1px solid var(--card-border)",
          borderRadius: "var(--radius-lg)", overflow: "hidden",
        }}>

          {/* Column headers */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 88px 88px", borderBottom: "1px solid var(--card-border)" }}>
            <div style={{ padding: "11px 16px", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: 0.6, color: "var(--text-muted)" }}>
              Feature
            </div>
            <div style={{ padding: "11px 0", textAlign: "center", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)", color: "var(--text-secondary)" }}>
              Free
            </div>
            <div style={{
              padding: "11px 0", textAlign: "center", fontSize: "var(--fs-subtext)", fontWeight: "var(--fw-bold)",
              color: "var(--accent-primary)",
              background: "rgba(var(--accent-primary-rgb),0.07)",
              borderLeft: "1px solid rgba(var(--accent-primary-rgb),0.15)",
            }}>
              Pro
            </div>
          </div>

          {/* Feature rows */}
          {FEATURE_ROWS.map((row, i) => {
            const fVal = freeL[row.key];
            const pVal = proL[row.key];
            const isLast = i === FEATURE_ROWS.length - 1;
            return (
              <div
                key={row.key}
                style={{
                  display: "grid", gridTemplateColumns: "1fr 88px 88px",
                  borderBottom: isLast ? "none" : "1px solid var(--row-border)",
                }}
              >
                <div style={{ padding: "11px 16px", fontSize: "var(--fs-text)", color: "var(--text-primary)", display: "flex", alignItems: "center" }}>
                  {row.label}
                </div>
                <div style={{
                  padding: "11px 0", textAlign: "center", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
                  color: "var(--text-secondary)", display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  {fVal == null ? "—" : fVal}
                </div>
                <div style={{
                  padding: "11px 0", textAlign: "center", fontSize: "var(--fs-text)", fontWeight: "var(--fw-bold)",
                  color: "var(--accent-primary)", display: "flex", alignItems: "center", justifyContent: "center",
                  background: "rgba(var(--accent-primary-rgb),0.04)",
                  borderLeft: "1px solid rgba(var(--accent-primary-rgb),0.12)",
                }}>
                  {pVal == null ? "—" : pVal}
                </div>
              </div>
            );
          })}
        </div>

        {/* ── Pricing note ─────────────────────────────────────────────────── */}
        <div style={{ marginTop: 14, fontSize: "var(--fs-subtext)", color: "var(--text-muted)", textAlign: "center", lineHeight: 1.7 }}>
          {`₹${price} for ${duration} days · No subscription · Pay only when you need it`}
        </div>

        {/* ── Bottom CTA — shown only for free users ────────────────────────── */}
        {!isPro && !isAdmin && (
          <div style={{ marginTop: 20 }}>
            <button
              onClick={handleCheckout}
              disabled={loading}
              aria-label="Upgrade to Pro"
              style={{
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                width: "100%", padding: "14px 0",
                borderRadius: "var(--radius-md)", border: "none",
                background: loading ? "var(--text-muted)" : "var(--accent-primary)",
                color: "var(--button-text)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-subheading)",
                cursor: loading ? "not-allowed" : "pointer",
              }}
            >
              <Check size={17} />
              {loading ? "Processing..." : `Upgrade to Pro — ₹${price}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
