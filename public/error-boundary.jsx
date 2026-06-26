// ─────────────────────────────────────────────────────────────────────────────
// ERROR BOUNDARY  •  catches JS runtime errors in the React tree
// ─────────────────────────────────────────────────────────────────────────────
import React from "react";
import { AlertTriangle } from "lucide-react";

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("FinCalc — uncaught error:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    // Hardcoded hex is intentional here (SKILL.md rule 2 exception):
    // ErrorBoundary may render BEFORE the app's CSS loads or AFTER it's been
    // unmounted by a fatal error. Relying on --token CSS vars would risk an
    // unstyled white screen on top of the crash. Keep colors literal.
    return (
      <div style={{
        minHeight: "100vh",
        display: "flex", alignItems: "center", justifyContent: "center",
        background: "linear-gradient(160deg, #0f0c29, #1a1a40, #24243e)",
        padding: 24,
      }}>
        <div style={{
          maxWidth: 420, width: "100%", textAlign: "center",
          background: "rgba(255,255,255,0.07)",
          border: "1px solid rgba(255,255,255,0.10)",
          borderRadius: "var(--radius-lg)", padding: "44px 36px",
          boxShadow: "0 8px 40px rgba(0,0,0,0.4)",
        }}>
          <div style={{ marginBottom: 20 }}>
            <AlertTriangle size={48} color="#f59e0b" />
          </div>
          <h1 style={{ color: "#f1f5f9", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-display)", margin: "0 0 10px" }}>
            Something went wrong
          </h1>
          <p style={{ color: "#94a3b8", fontSize: "var(--fs-text)", lineHeight: 1.65, margin: "0 0 28px" }}>
            FinCalc encountered an unexpected error. Your saved data is safe — it is encrypted on the server and unaffected by this issue.
          </p>
          <p style={{ color: "var(--color-slate)", fontSize: "var(--fs-subtext)", lineHeight: 1.6, margin: "0 0 24px",
            background: "rgba(0,0,0,0.25)", borderRadius: "var(--radius-md)", padding: "10px 12px",
            textAlign: "left", fontFamily: "monospace", wordBreak: "break-word" }}>
            {this.state.error?.message || "Unknown error"}
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              width: "100%", padding: 13, borderRadius: "var(--radius-md)", border: "none",
              background: "var(--accent-primary)",
              color: "var(--button-text)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: "pointer",
              marginBottom: 12,
            }}
          >
            Reload FinCalc
          </button>
          <button
            onClick={() => { this.setState({ error: null }); window.location.href = "/"; }}
            style={{
              width: "100%", padding: 11, borderRadius: "var(--radius-md)",
              border: "1px solid rgba(255,255,255,0.12)", background: "transparent",
              color: "#94a3b8", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-text)", cursor: "pointer",
            }}
          >
            Go to Home
          </button>
        </div>
      </div>
    );
  }
}
