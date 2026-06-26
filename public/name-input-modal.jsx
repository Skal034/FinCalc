// ─────────────────────────────────────────────────────────────────────────────
// NAME INPUT MODAL  •  Prompt user to name SIP/SWP/Loan items
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useRef, useEffect } from "react";
import { AlertTriangle } from "lucide-react";

export function NameInputModal({ isOpen, title = "Name Your Item", placeholder = "e.g., Aggressive SIP", initialValue = "", onConfirm, onCancel, existingNames = [] }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef(null);

  // Focus input when modal opens
  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
    setName(initialValue ?? "");
    setError("");
  }, [isOpen]);

  const handleConfirm = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Name cannot be empty");
      return;
    }
    if (existingNames.includes(trimmed)) {
      setError("This name already exists");
      return;
    }
    onConfirm(trimmed);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") handleConfirm();
    if (e.key === "Escape") onCancel();
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onCancel}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.75)",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          zIndex: 999,
        }}
      />

      {/* Modal */}
      <div
        style={{
          position: "fixed",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          zIndex: 1000,
          background: "var(--card-bg)",
          border: "1.5px solid var(--card-border)",
          borderRadius: "var(--radius-lg)",
          padding: "32px",
          maxWidth: 400,
          width: "calc(100% - 48px)",
          boxShadow: "0 24px 80px rgba(0,0,0,0.7)",
        }}
      >
        <h2 style={{
          margin: "0 0 8px",
          color: "var(--text-primary)",
          fontSize: "var(--fs-display)",
          fontWeight: "var(--fw-bold)",
          lineHeight: 1.2,
        }}>
          {title}
        </h2>
        <p style={{
          margin: "0 0 20px",
          color: "var(--text-secondary)",
          fontSize: "var(--fs-text)",
          lineHeight: 1.5,
        }}>
          Give this item a meaningful name for your dashboard
        </p>

        <div style={{ marginBottom: 6 }}>
          <input
            ref={inputRef}
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            maxLength={50}
            style={{
              width: "100%",
              padding: "12px 14px",
              fontSize: "var(--fs-text)",
              border: error ? "1.5px solid var(--accent-danger)" : "1.5px solid var(--input-border)",
              borderRadius: "var(--radius-md)",
              background: "var(--input-bg)",
              color: "var(--text-primary)",
              outline: "none",
              boxSizing: "border-box",
              transition: "border-color 0.2s",
            }}
            onFocus={(e) => {
              if (!error) e.target.style.borderColor = "var(--accent-primary)";
            }}
            onBlur={(e) => {
              e.target.style.borderColor = error ? "var(--accent-danger)" : "var(--input-border)";
            }}
          />
        </div>

        {error && (
          <div style={{
            color: "var(--accent-danger)",
            fontSize: "var(--fs-subtext)",
            fontWeight: "var(--fw-bold)",
            marginBottom: 16,
            display: "flex",
            alignItems: "center",
            gap: 4,
          }}>
            <AlertTriangle size={13} /> {error}
          </div>
        )}

        <span style={{
          display: "block",
          color: "var(--text-muted)",
          fontSize: "var(--fs-subtext)",
          fontWeight: "var(--fw-bold)",
          marginBottom: 20,
          textTransform: "uppercase",
          letterSpacing: 0.5,
        }}>
          {name.length}/50
        </span>

        <div style={{
          display: "flex",
          gap: 10,
        }}>
          <button
            onClick={onCancel}
            style={{
              flex: 1,
              padding: "11px 16px",
              borderRadius: "var(--radius-md)",
              border: "1.5px solid var(--card-border)",
              background: "transparent",
              color: "var(--text-secondary)",
              fontWeight: "var(--fw-bold)",
              fontSize: "var(--fs-text)",
              cursor: "pointer",
              transition: "all 0.2s",
            }}
            onMouseEnter={(e) => {
              e.target.style.background = "var(--chip-bg)";
              e.target.style.color = "var(--text-primary)";
            }}
            onMouseLeave={(e) => {
              e.target.style.background = "transparent";
              e.target.style.color = "var(--text-secondary)";
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            style={{
              flex: 1,
              padding: "11px 16px",
              borderRadius: "var(--radius-md)",
              border: "none",
              background: error ? "var(--chip-bg)" : "var(--accent-primary)",
              color: "var(--button-text)",
              fontWeight: "var(--fw-bold)",
              fontSize: "var(--fs-text)",
              cursor: error ? "not-allowed" : "pointer",
              transition: "all 0.2s",
              opacity: error ? 0.6 : 1,
            }}
            disabled={error ? true : false}
            onMouseEnter={(e) => {
              if (!error) e.target.style.transform = "translateY(-2px)";
            }}
            onMouseLeave={(e) => {
              e.target.style.transform = "translateY(0)";
            }}
          >
            Save Item
          </button>
        </div>
      </div>
    </>
  );
}
