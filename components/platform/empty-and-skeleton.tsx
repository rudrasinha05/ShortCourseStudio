import type { ReactNode } from "react";
import { Inbox } from "lucide-react";

// Reusable Kaksha-token loading skeletons and empty states.
// Server-safe, zero client JS, zero hardcoded hex, respects prefers-reduced-motion.

export function KCardListSkeleton({
  cards = 6,
  label = "Loading courses",
}: {
  cards?: number;
  label?: string;
}) {
  return (
    <section className="wrap k-skel-wrap" role="status" aria-busy="true" aria-label={label}>
      <span className="sr-only">{label}</span>
      <span className="k-skel-line k-skel-line-lg" aria-hidden="true" />
      <span className="k-skel-line k-skel-line-sm" aria-hidden="true" />
      <div className="k-skel-grid" aria-hidden="true">
        {Array.from({ length: cards }, (_, i) => (
          <div className="k-skel-card" key={i}>
            <span className="k-skel-line k-skel-line-sm" />
            <span className="k-skel-line k-skel-line-lg" />
            <span className="k-skel-line k-skel-line-full" />
            <span className="k-skel-line k-skel-line-mid" />
          </div>
        ))}
      </div>
    </section>
  );
}

export function KTableSkeleton({
  rows = 5,
  label = "Loading records",
}: {
  rows?: number;
  label?: string;
}) {
  return (
    <div className="k-table-wrap" role="status" aria-busy="true" aria-label={label}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">
        {Array.from({ length: rows }, (_, i) => (
          <div className="k-skel-row" key={i}>
            <span className="k-skel-line k-skel-line-mid" />
            <span className="k-skel-line k-skel-line-sm" />
            <span className="k-skel-line k-skel-line-sm" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function KPortalPageSkeleton({ label = "Loading workspace" }: { label?: string }) {
  return (
    <section className="wrap k-skel-wrap" role="status" aria-busy="true" aria-label={label}>
      <span className="sr-only">{label}</span>
      <div className="k-skel-card" aria-hidden="true">
        <span className="k-skel-line k-skel-line-sm" />
        <span className="k-skel-line k-skel-line-lg" />
        <span className="k-skel-line k-skel-line-mid" />
      </div>
      <div className="k-skel-grid" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div className="k-skel-card" key={i}>
            <span className="k-skel-line k-skel-line-sm" />
            <span className="k-skel-line k-skel-line-lg" />
          </div>
        ))}
      </div>
      <KTableSkeleton rows={4} label={label} />
    </section>
  );
}

export function KEmptyState({
  title,
  description,
  icon,
  actions,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="k-empty-rich">
      <span className="k-empty-icon" aria-hidden="true">
        {icon ?? <Inbox size={20} />}
      </span>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {actions && <div className="k-empty-actions">{actions}</div>}
    </div>
  );
}
