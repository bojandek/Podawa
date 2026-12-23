import type { Metadata } from "next";
import { Site } from "@/components/site";

export const metadata: Metadata = { title: "How we handle data" };
const items = [
  ["What we store", "Your account, your drafts, your voice notes, the numbers you enter or import, and notes from your circles."],
  ["LinkedIn", "If you connect LinkedIn we receive your name, your member ID and permission to post. We never see your password. The access token is stored encrypted, lasts up to 60 days, and is used only to publish posts you approved and scheduled."],
  ["AI", "When you press an AI button, the draft and your voice notes go through OpenRouter to an AI model that writes the answer: Claude from Anthropic, or a backup from OpenAI or Google when it is unavailable. We ask OpenRouter to use only hosts that do not collect that data. Drafts are not sent anywhere until you press one. AI text can be wrong, so check facts before you approve it."],
  ["Circles", "Members of a circle see the drafts you share there, your name, and the notes people leave. They do not see your other posts or your numbers."],
];
export default function Privacy() {
  return (
    <Site>
      <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
        <h1 className="text-4xl font-extrabold">How we handle data</h1>
        <div className="mt-8 space-y-7">{items.map(([t, d]) => <section key={t}><h2 className="text-xl font-semibold">{t}</h2><p className="mt-1 text-soft">{d}</p></section>)}</div>
      </div>
    </Site>
  );
}
