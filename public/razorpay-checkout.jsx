// ─────────────────────────────────────────────────────────────────────────────
// RAZORPAY CHECKOUT HOOK  •  public/razorpay-checkout.jsx
//
// useRazorpayCheckout() — call initiateCheckout() to open the payment modal.
// Handles script loading, order creation, modal lifecycle, and verification.
// KEY_SECRET never touches this file; all sensitive work is on the backend.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useCallback } from "react";
import { apiFetch } from "./api.js";
import { useAuth } from "./auth-context.jsx";


function loadRazorpayScript() {
  return new Promise(resolve => {
    if (window.Razorpay) { resolve(true); return; }
    const existing = document.getElementById("razorpay-checkout-js");
    if (existing) {
      existing.addEventListener("load",  () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.id      = "razorpay-checkout-js";
    script.src     = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload  = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/**
 * Hook that manages the full Razorpay Standard Checkout flow.
 *
 * @param {object}   [opts]
 * @param {Function} [opts.onSuccess] - called after payment is verified server-side
 * @param {Function} [opts.onError]   - called with Error when payment fails (not on cancel)
 *
 * @returns {{ initiateCheckout, loading, error }}
 *   initiateCheckout({ name, email }) — opens the Razorpay modal
 */
export function useRazorpayCheckout({ onSuccess, onError } = {}) {
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);
  const { proPlan }           = useAuth();

  const initiateCheckout = useCallback(async ({ name = "", email = "" } = {}) => {
    setLoading(true);
    setError(null);

    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) throw new Error("Could not load payment library — check your connection.");

      // Amount and currency are set server-side; we never trust the client for these.
      const order = await apiFetch("/api/razorpay/create-order", {});

      await new Promise((resolve, reject) => {
        const rzp = new window.Razorpay({
          key:         order.keyId,
          amount:      order.amount,
          currency:    order.currency,
          order_id:    order.order_id,
          name:        "FinCalc",
          description: `Pro Access — ${proPlan?.durationDays ?? 30} Days`,
          // Razorpay's theme.color must be a literal hex; resolve from --accent-primary at click time
          // so it follows light/dark theme instead of being baked in.
          theme:       { color: (getComputedStyle(document.documentElement).getPropertyValue("--accent-primary") || "#478b25").trim() },
          prefill:     { name, email },

          handler: async function (response) {
            try {
              await apiFetch("/api/razorpay/verify-payment", {
                razorpay_order_id:   response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature:  response.razorpay_signature,
              });
              resolve();
            } catch (verifyErr) {
              reject(verifyErr);
            }
          },

          modal: {
            ondismiss: () => reject(new Error("__cancelled__")),
          },
        });

        rzp.on("payment.failed", resp => {
          reject(new Error(resp.error?.description || "Payment failed"));
        });

        rzp.open();
      });

      onSuccess?.();
    } catch (err) {
      if (err.message !== "__cancelled__") {
        const msg = err.message || "Payment failed. Please try again.";
        setError(msg);
        onError?.(err);
      }
    } finally {
      setLoading(false);
    }
  }, [onSuccess, onError, proPlan]);

  return { initiateCheckout, loading, error };
}
