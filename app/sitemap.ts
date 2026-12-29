import type { MetadataRoute } from "next";
import { COURSES } from "@/lib/courses";
import { getCourses, publicCatalogue } from "@/lib/enrollment";
import { getSiteBaseUrl } from "@/lib/seo";
import { visiblePrograms } from "@/lib/programs";
import { courseHref } from "@/lib/wishlist";

const PUBLIC_STATIC_ROUTES: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "/", changeFrequency: "daily", priority: 1.0 },
  { path: "/courses", changeFrequency: "daily", priority: 0.9 },
  { path: "/host", changeFrequency: "monthly", priority: 0.6 },
  { path: "/programs", changeFrequency: "monthly", priority: 0.7 },
  { path: "/programs/step", changeFrequency: "monthly", priority: 0.8 },
  { path: "/about", changeFrequency: "monthly", priority: 0.7 },
  { path: "/faq", changeFrequency: "monthly", priority: 0.7 },
  { path: "/help", changeFrequency: "monthly", priority: 0.6 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.6 },
  { path: "/guidelines/students", changeFrequency: "monthly", priority: 0.6 },
  { path: "/terms", changeFrequency: "monthly", priority: 0.4 },
  { path: "/privacy", changeFrequency: "monthly", priority: 0.4 },
  { path: "/fee-policy", changeFrequency: "monthly", priority: 0.4 },
  { path: "/accessibility", changeFrequency: "monthly", priority: 0.5 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = await getSiteBaseUrl();
  const origin = base?.origin ?? "https://www.shortcoursestudio.in";

  let courses: Array<{ slug: string; visibility?: string }>;
  try {
    courses = publicCatalogue(await getCourses()).filter(
      (c) => !c.visibility || c.visibility === "published"
    );
  } catch {
    courses = publicCatalogue(COURSES);
  }

  const seen = new Set<string>();
  const entries: MetadataRoute.Sitemap = [];

  for (const route of PUBLIC_STATIC_ROUTES) {
    const url = `${origin}${route.path}`;
    if (seen.has(url)) continue;
    seen.add(url);
    entries.push({
      url,
      changeFrequency: route.changeFrequency,
      priority: route.priority,
    });
  }

  for (const course of courses) {
    const url = `${origin}${courseHref(course.slug)}`;
    if (seen.has(url)) continue;
    seen.add(url);
    entries.push({
      url,
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }

  try{for(const pr of (await visiblePrograms())){const url=`${origin}/programs/${pr.slug}`;if(seen.has(url))continue;seen.add(url);entries.push({url,changeFrequency:"monthly",priority:0.7});}}catch{}

  return entries;
}
