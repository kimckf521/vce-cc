import type { Metadata } from "next";
import { OG_IMAGE_PATH, SITE_NAME } from "@/lib/site";

type OpenGraph = NonNullable<Metadata["openGraph"]>;

/**
 * Page-level `openGraph` REPLACES the root layout's object (Next merges
 * metadata shallowly), so a page that sets its own title/url silently loses
 * the share image, siteName and locale. And the root `twitter` block keeps
 * its homepage title, because Next only auto-fills twitter from openGraph
 * when no twitter title is inherited.
 *
 * Spread this instead of writing `openGraph: {...}` directly:
 *
 *     export const metadata = { title, ...socialMeta({ title, description, url }) };
 */
export function socialMeta(
  og: OpenGraph & { title?: string; description?: string }
): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: {
      siteName: SITE_NAME,
      locale: "en_AU",
      images: [{ url: OG_IMAGE_PATH, width: 1200, height: 630, alt: SITE_NAME }],
      ...og,
    } as OpenGraph,
    twitter: {
      card: "summary_large_image",
      ...(og.title ? { title: og.title } : {}),
      ...(og.description ? { description: og.description } : {}),
      images: [OG_IMAGE_PATH],
    },
  };
}
