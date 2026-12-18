"use client";

import { useState } from "react";
import { Check, Copy, Printer, Share2 } from "lucide-react";

export function CertificateShare({
  verifyUrl,
  certId,
  issuedName,
  issuedCourse,
  qrViewBox,
  qrPath,
}: {
  verifyUrl: string;
  certId: string;
  issuedName: string;
  issuedCourse: string;
  qrViewBox: number;
  qrPath: string;
}) {
  const [status, setStatus] = useState("");

  const copyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(verifyUrl);
        setStatus("Verification link copied.");
        return;
      }
    } catch {
      // Fallback below
    }
    setStatus("Select and copy the verification link shown above.");
  };

  const shareLink = async () => {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({
          title: `${issuedName} — ${issuedCourse} Certificate`,
          text: `Verify Short Course Studio certificate ${certId}`,
          url: verifyUrl,
        });
        setStatus("Share dialog opened.");
        return;
      }
    } catch {
      // User cancelled or share unsupported; fall back to copy
    }
    await copyLink();
  };

  return (
    <section className="k-cert-share" aria-labelledby="cert-share-heading">
      <div className="k-cert-share-copy">
        <span className="eyebrow">SHARE &amp; VERIFY</span>
        <h3 id="cert-share-heading">Public verification link &amp; QR code</h3>
        <p>
          Share this verification URL or let employers and institutions scan the QR code to confirm
          certificate <strong>{certId}</strong>.
        </p>
        <code className="k-cert-share-url">{verifyUrl}</code>
        <div className="actions no-print">
          <button type="button" className="btn primary" onClick={copyLink}>
            {status === "Verification link copied." ? (
              <Check size={16} aria-hidden="true" />
            ) : (
              <Copy size={16} aria-hidden="true" />
            )}{" "}
            Copy link
          </button>
          <button type="button" className="btn secondary" onClick={shareLink}>
            <Share2 size={16} aria-hidden="true" /> Share
          </button>
          <button type="button" className="btn secondary" onClick={() => window.print()}>
            <Printer size={16} aria-hidden="true" /> Print
          </button>
        </div>
        {status && (
          <p role="status" className="success">
            {status}
          </p>
        )}
      </div>

      <div className="k-qr-box">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox={`0 0 ${qrViewBox} ${qrViewBox}`}
          role="img"
          aria-label={`QR code linking to public verification page for certificate ${certId}`}
          shapeRendering="crispEdges"
        >
          <rect width={qrViewBox} height={qrViewBox} fill="var(--on-media)" />
          <path d={qrPath} fill="var(--scrim)" />
        </svg>
        <span className="k-qr-caption">Scan to verify</span>
      </div>
    </section>
  );
}
