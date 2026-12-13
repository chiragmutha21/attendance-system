"use client";

import { Printer } from "lucide-react";

export default function PrintPolicyButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="legal-no-print"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "8px",
        padding: "9px 16px",
        borderRadius: "10px",
        background: "#ffffff",
        border: "1px solid #cbd5e1",
        color: "#10213d",
        fontSize: "0.86rem",
        fontWeight: 700,
        cursor: "pointer",
      }}
    >
      <Printer size={16} color="#3566ec" />
      Print / Save PDF
    </button>
  );
}
