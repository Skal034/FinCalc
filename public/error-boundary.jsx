// ─────────────────────────────────────────────────────────────────────────────
// ERROR BOUNDARY  •  catches JS runtime errors in the React tree
// ─────────────────────────────────────────────────────────────────────────────
import React from "react";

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
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none"
              stroke="#f59e0b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
          </div>
          <h1 style={{ color: "#f1f5f9", fontWeight: 800, fontSize: 22, margin: "0 0 10px" }}>
            Something went wrong
          </h1>
          <p style={{ color: "#94a3b8", fontSize: 14, lineHeight: 1.65, margin: "0 0 28px" }}>
            FinCalc encountered an unexpected error. Your saved data is safe — it is encrypted on the server and unaffected by this issue.
          </p>
          <p style={{ color: "var(--color-slate)", fontSize: 12, lineHeight: 1.6, margin: "0 0 24px",
            background: "rgba(0,0,0,0.25)", borderRadius: "var(--radius-md)", padding: "10px 12px",
            textAlign: "left", fontFamily: "monospace", wordBreak: "break-word" }}>
            {this.state.error?.message || "Unknown error"}
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              width: "100%", padding: 13, borderRadius: "var(--radius-md)", border: "none",
              background: "linear-gradient(135deg, #10b981, #059669)",
              color: "var(--button-text)", fontWeight: 700, fontSize: 14, cursor: "pointer",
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
              color: "#94a3b8", fontWeight: 600, fontSize: 13, cursor: "pointer",
            }}
          >
            Go to Home
          </button>
        </div>
      </div>
    );
  }
}
