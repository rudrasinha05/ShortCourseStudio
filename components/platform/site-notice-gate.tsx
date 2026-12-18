import { cfg, db } from "@/lib/enrollment";
import { flagEnabled } from "@/lib/feature-flags";
import { NoticeBoundary } from "./notice-boundary";
import { SiteNotice } from "./site-notice";

// Server gate so the essential cookie notice stays completely absent (zero DOM/text) while `cookie_notice` is OFF.
export async function SiteNoticeGate() {
  let enabled = false;
  try {
    if (cfg.DB) enabled = await flagEnabled(db(), "cookie_notice");
  } catch {
    enabled = false;
  }
  if (!enabled) return null;
  return <NoticeBoundary><SiteNotice /></NoticeBoundary>;
}
