// Serve the exact verification URL through the Worker. Cloudflare's static HTML
// canonicalization redirects files under public/ to extensionless paths.
export function GET() {
  return new Response("google-site-verification: google4a0a8946ac36aee7.html", {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" },
  });
}
export function HEAD() {
  return new Response(null, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" },
  });
}
