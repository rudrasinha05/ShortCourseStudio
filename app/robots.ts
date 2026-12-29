import type { MetadataRoute } from "next";
import { getSiteBaseUrl } from "@/lib/seo";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = await getSiteBaseUrl();
  const origin = base?.origin ?? "https://www.shortcoursestudio.in";

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/"],
        disallow: [
          "/admin",
          "/staff",
          "/faculty",
          "/experts",
          "/student",
          "/profile",
          "/api",
          "/forms",
          "/apply",
          "/application-status",
        ],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
