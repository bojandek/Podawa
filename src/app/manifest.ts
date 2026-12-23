import type { MetadataRoute } from "next";
import { APP } from "@/lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return { name: APP, short_name: APP, start_url: "/app", display: "standalone", background_color: "#ffb9cf", theme_color: "#ffb9cf",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }, { src: "/apple-icon.png", sizes: "180x180", type: "image/png" }] };
}
