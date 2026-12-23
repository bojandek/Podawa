import type { Metadata } from "next";
import { Site } from "@/components/site";
import { APP } from "@/lib/brand";

export const metadata: Metadata = { title: "How we handle data" };
export const dynamic = "force-dynamic";
const items = [
  ["What we store", "Your account, your drafts, your voice notes, the numbers you enter or import, and notes from your circles."],
  ["LinkedIn", "If you connect LinkedIn we receive your name, your member ID and permission to post. We never see your password. The access token is stored encrypted, lasts up to 60 days, and is used only to publish posts you approved and scheduled."],
  ["AI", "When you press an AI button, the draft and your voice notes go through OpenRouter to an AI model that writes the answer: Claude from Anthropic, or a backup from OpenAI or Google when it is unavailable. We ask OpenRouter to use only hosts that do not collect that data. Drafts are not sent anywhere until you press one. AI text can be wrong, so check facts before you approve it."],
  ["Payments", "Paid plans are sold by Paddle, our payment partner. Paddle takes your card, adds tax and sends the invoice. We never see your card number. We keep which plan you have and when it renews."],
  ["Email", "We email you a link when you confirm your address or forget your password, and a reminder when a post needs you. The reminders carry the first line of that post. Resend delivers our email. You can turn reminders off in Settings."],
  ["Your rights", "Wherever you live, you can see, correct, download and delete your data in Settings, without asking us. Deleting your account removes your workspace, its drafts, numbers and LinkedIn connection right away. Database backups that still hold it expire within days."],
  ["Cookies", "Two, both needed to keep you logged in and in the right workspace. No advertising or tracking cookies, and we do not sell data."],
  ["Where data goes", "The app and its database run at our hosting company. OpenRouter, Paddle, Resend and LinkedIn receive only what is described above, and may process it in another country than yours."],
  ["Circles", "Members of a circle see the drafts you share there, your name, and the notes people leave. They do not see your other posts or your numbers."],
];
export default function Privacy() {
  const owner = process.env.LEGAL_NAME, contact = process.env.CONTACT_EMAIL;
  return (
    <Site stock="bg-paper-blue" top={<>
        <h1 className="text-4xl font-black tracking-[-0.03em] sm:text-7xl">How we handle data</h1>
    </>}>
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6"><div className="max-w-3xl">
        <div className="mt-8 space-y-7">{items.map(([t, d]) => <section key={t}><h2 className="text-xl font-bold">{t}</h2><p className="mt-1 text-soft">{d}</p></section>)}
          {(owner || contact) && <section><h2 className="text-xl font-bold">Who is responsible</h2><p className="mt-1 text-soft">{owner && `${APP} is run by ${owner}. `}{contact && <>Write to <a className="link" href={`mailto:${contact}`}>{contact}</a> with any question about your data.</>}</p></section>}
        </div>
      </div></div>
    </Site>
  );
}
