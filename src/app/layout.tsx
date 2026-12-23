import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: { default: "Odziv: LinkedIn posts worth answering", template: "%s | Odziv" },
  description: "Write sharper LinkedIn posts, get honest feedback before you publish, and schedule through LinkedIn's official API.",
};
export const viewport: Viewport = { themeColor: "#f3f6f4" };

export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
