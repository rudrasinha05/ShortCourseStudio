"use client";

import { Printer } from "lucide-react";

export function PrintButton({
  label = "Print",
  variant = "secondary",
}: {
  label?: string;
  variant?: "primary" | "secondary";
}) {
  return (
    <button
      type="button"
      className={"btn " + variant}
      onClick={() => window.print()}
    >
      <Printer size={16} aria-hidden="true" /> {label}
    </button>
  );
}
