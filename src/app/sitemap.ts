import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/linkedin";

export const dynamic = "force-dynamic";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/pricing", "/tools", "/tools/post-checker", "/tools/fold-preview", "/tools/engagement-rate", "/privacy", "/terms", "/refunds", "/signup"].map((p) => ({ url: appUrl() + p }));
}
