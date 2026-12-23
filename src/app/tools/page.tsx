import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "@/components/site";

export const metadata: Metadata = { title: "Free LinkedIn tools", description: "Check a post, preview the fold and work out engagement rate. No account needed." };
const tools = [
  ["/tools/post-checker", "Post checker", "Marks long openings, worn phrases, dense paragraphs and begging for likes."],
  ["/tools/fold-preview", "Fold preview", "Shows which words people read before they have to press “more”."],
  ["/tools/engagement-rate", "Engagement rate calculator", "Turns impressions, reactions, comments and reposts into one rate."],
];
export default function Tools() {
  return (
    <Site>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <h1 className="text-4xl font-extrabold sm:text-6xl">Free tools for your next post</h1>
        <p className="mt-4 text-lg text-soft">They run in your browser. No account needed.</p>
        <ul className="mt-10 divide-y border-y">{tools.map(([h, t, d]) => (
          <li key={h}><Link href={h!} className="group block py-6"><h2 className="text-2xl font-semibold text-leaf underline decoration-1 underline-offset-4 group-hover:decoration-2">{t}</h2><p className="mt-1 text-soft">{d}</p></Link></li>
        ))}</ul>
      </div>
    </Site>
  );
}
