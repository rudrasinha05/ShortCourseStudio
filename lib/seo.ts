import type { Metadata } from "next";
import { headers } from "next/headers";
import { env } from "cloudflare:workers";
import { SITE_NAME } from "./programme";

function parseOrigin(raw?: string | null): URL | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    return new URL(url.origin);
  } catch {
    return undefined;
  }
}

export async function getSiteBaseUrl(): Promise<URL | undefined> {
  const cfEnv = env as { SITE_URL?: string; NEXT_PUBLIC_SITE_URL?: string };
  const configured =
    parseOrigin(cfEnv.SITE_URL) ??
    parseOrigin(cfEnv.NEXT_PUBLIC_SITE_URL) ??
    parseOrigin(process.env.SITE_URL) ??
    parseOrigin(process.env.NEXT_PUBLIC_SITE_URL);
  if (configured) return configured;

  try {
    const requestHeaders = await headers();
    const host = (requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "")
      .split(",")[0]
      ?.trim();
    if (!host || !/^[a-z0-9.-]+(?::\d+)?$/i.test(host)) return undefined;
    const protoHeader = (requestHeaders.get("x-forwarded-proto") ?? "")
      .split(",")[0]
      ?.trim()
      .toLowerCase();
    const protocol =
      protoHeader === "http" || protoHeader === "https"
        ? protoHeader
        : /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)
          ? "http"
          : "https";
    return new URL(`${protocol}://${host}`);
  } catch {
    return undefined;
  }
}

export const OG_IMAGE={url:"/og-image.png",width:1200,height:630,alt:"Short Course Studio, powered by GL Bajaj"};

export function publicPageMetadata({
  title,
  description,
  path,
  absoluteTitle,
}: {
  title?: string;
  description: string;
  path: string;
  absoluteTitle?: string;
}): Metadata {
  const ogTitle = absoluteTitle ?? (title ? `${title} | ${SITE_NAME}` : SITE_NAME);
  return {
    ...(absoluteTitle ? { title: { absolute: absoluteTitle } } : title ? { title } : {}),
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "en_IN",
      siteName: SITE_NAME,
      title: ogTitle,
      description,
      url: path,
      images: [OG_IMAGE],
    },
    twitter: { card: "summary_large_image", title: ogTitle, description, images: [OG_IMAGE.url] },
  };
}

export const NOINDEX_ROBOTS: NonNullable<Metadata["robots"]> = {
  index: false,
  follow: false,
};
