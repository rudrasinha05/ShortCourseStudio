import "@/app/public-restyle.css";
import { Clock, Home, LifeBuoy, LogIn } from "lucide-react";
import { Frame } from "@/app/ui";
import { portalRoleOf, safePortalTarget, type PortalRoleSession } from "@/lib/portal-session";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Session expired",
  description: "Your Short Course Studio portal session has expired. Sign in again to continue where you left off.",
  robots: NOINDEX_ROBOTS,
  referrer: "same-origin" as const,
};

const ALLOWED_ROOTS = ["/student", "/faculty", "/admin", "/staff", "/profile", "/apply"] as const;

function sanitizeReturnTarget(raw: string | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.length > 700) {
    return "/student";
  }
  try {
    const parsed = new URL(raw, "https://portal.invalid");
    if (parsed.origin !== "https://portal.invalid") return "/student";
    const allowed = ALLOWED_ROOTS.some(
      (root) => parsed.pathname === root || parsed.pathname.startsWith(root + "/"),
    );
    if (!allowed) return safePortalTarget(raw);
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return "/student";
  }
}

function resolveRole(rawRole: string | undefined, target: string): PortalRoleSession {
  if (rawRole === "student" || rawRole === "faculty" || rawRole === "staff" || rawRole === "admin") {
    return rawRole;
  }
  return portalRoleOf(target);
}

function loginDestination(role: PortalRoleSession, target: string): string {
  if (role === "admin") return "/admin/login";
  if (role === "faculty") return "/faculty/login";
  return "/login?return_to=" + encodeURIComponent(target);
}

const ROLE_LABELS: Record<PortalRoleSession, string> = {
  student: "Student Portal",
  faculty: "Instructor Portal",
  staff: "Staff Portal",
  admin: "Admin Portal",
};

const REASON_COPY: Record<string, string> = {
  timeout: "For your account security, portal sessions automatically sign out after a period of inactivity.",
  revoked: "Your previous sign-in session is no longer active. Sign in again to start a fresh session.",
  signed_out: "You are signed out of this portal. Sign in again whenever you are ready to continue.",
};

export default async function SessionExpiredPage({
  searchParams,
}: {
  searchParams: Promise<{ return_to?: string; role?: string; reason?: string }>;
}) {
  const params = await searchParams;
  const target = sanitizeReturnTarget(typeof params.return_to === "string" ? params.return_to : undefined);
  const role = resolveRole(typeof params.role === "string" ? params.role : undefined, target);
  const signInHref = loginDestination(role, target);
  const reasonText =
    (typeof params.reason === "string" && REASON_COPY[params.reason]) || REASON_COPY.timeout;

  return (
    <Frame>
      <section className="wrap narrow prose">
        <div className="panel formpanel" role="status">
          <span className="mini" aria-hidden="true"><Clock size={21} /></span>
          <span className="eyebrow"><i /> SESSION EXPIRED</span>
          <h1>Your session has expired</h1>
          <p>{reasonText}</p>
          <p>
            Your saved applications, payment records, attendance, and certificates remain safely on
            record. Sign in again to continue to <strong>{ROLE_LABELS[role]}</strong>.
          </p>
          <div>
            <span className="k-code-chip">Return target: {target}</span>
          </div>
          <div className="actions">
            <a className="btn primary" href={signInHref}>
              <LogIn size={16} aria-hidden="true" /> Sign in to continue
            </a>
            <a className="btn secondary" href="/">
              <Home size={16} aria-hidden="true" /> Back to home
            </a>
            <a className="btn secondary" href="/help#sign-in">
              <LifeBuoy size={16} aria-hidden="true" /> Sign-in help
            </a>
          </div>
        </div>
      </section>
    </Frame>
  );
}
