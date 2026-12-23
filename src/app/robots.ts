import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/linkedin";

export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/app", "/api", "/invite", "/reset", "/verify", "/checkout"] }, sitemap: `${appUrl()}/sitemap.xml` };
}
