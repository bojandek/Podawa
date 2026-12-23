import { CalendarClock, MessageSquareText, PenLine } from "lucide-react";
import Link from "next/link";
import { Site } from "@/components/site";
import { LiveCoach, SAMPLE } from "@/components/tools";

const never = [
  ["Bought or traded reactions", "LinkedIn does not allow groups that like and comment to lift each other's posts."],
  ["Comments written and posted for you", "LinkedIn hides automated comments and can restrict the account that posts them."],
  ["Your LinkedIn password or browser session", "You connect through LinkedIn's own sign-in, and you can withdraw it there at any time."],
];

export default function Home() {
  return (
    <Site>
      <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-16">
        <h1 className="max-w-4xl text-[clamp(2.6rem,7.2vw,5.25rem)] font-extrabold leading-[0.98] tracking-[-0.035em]">LinkedIn posts <span className="pen px-1">worth answering</span></h1>
        <p className="mt-6 max-w-xl text-lg text-soft">See what is weak in a draft, let people you trust read it before it goes out, then publish on schedule. No pods and no bots, so your account stays yours.</p>
        <div className="mt-7 flex flex-wrap gap-3"><Link href="/signup" className="btn btn-main px-6 text-lg">Start free</Link><a href="#try" className="btn btn-plain px-6 text-lg">Try it on a draft</a></div>
      </section>

      <section id="try" className="mx-auto mt-14 max-w-6xl scroll-mt-6 px-4 sm:px-6">
        <div className="card p-4 sm:p-7">
          <h2 className="mb-5 text-2xl font-bold">Edit this draft and watch the marks go</h2>
          <LiveCoach sample={SAMPLE} short />
        </div>
      </section>

      <section className="mx-auto mt-24 max-w-6xl px-4 sm:px-6">
        <h2 className="max-w-2xl text-3xl font-bold sm:text-5xl">People first, publishing second</h2>
        <div className="mt-10 divide-y border-y">
          <Row icon={<PenLine aria-hidden />} title="Write in your own voice" text="Give the AI your audience, your topics and a few real posts. It drafts, you edit. Where it lacks a fact it leaves a gap instead of making one up, and nothing goes out until you approve that exact text.">
            <p className="rounded-lg border bg-card p-4">We lost the client in week two. The reason was <mark className="pen">[[add: what they told you]]</mark>.</p>
          </Row>
          <Row icon={<MessageSquareText aria-hidden />} title="Hear from your circle early" text="Share a draft with a few people whose judgement you trust. They say whether they would keep reading and what to change, while you can still change it. No points, no quotas, nobody owes anybody a like.">
            <blockquote className="rounded-lg border bg-card p-4">“Start with the 3 days. I only got interested in the second paragraph.”<footer className="hint mt-2">Example of a note on a draft</footer></blockquote>
          </Row>
          <Row icon={<CalendarClock aria-hidden />} title="Publish and learn" text="Approved posts go out through LinkedIn's official API at the time you set. Then compare topics and times by the median, so one lucky post does not send you the wrong way.">
            <p className="rounded-lg border bg-card p-4"><strong>Tuesday, 7 to 10</strong><br /><span className="text-soft">is only called your best time after at least three posts there</span></p>
          </Row>
        </div>
      </section>

      <section className="mt-24 bg-leaf-dark text-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-[1fr_1.4fr] md:py-20">
          <div>
            <h2 className="text-3xl font-bold sm:text-5xl">What we will never sell you</h2>
            <p className="mt-5 max-w-sm text-[#cfe3d9]">Your profile took years to build. LinkedIn explains its position in <a className="font-semibold text-pen underline underline-offset-4" href="https://news.linkedin.com/2026/authentic-content-and-conversations">its March 2026 statement</a>.</p>
          </div>
          <dl className="space-y-7">{never.map(([t, d]) => <div key={t}><dt className="font-display text-xl font-semibold">{t}</dt><dd className="mt-1 text-[#cfe3d9]">{d}</dd></div>)}</dl>
        </div>
      </section>

      <section className="mx-auto mt-24 max-w-6xl px-4 sm:px-6">
        <h2 className="text-3xl font-bold sm:text-5xl">Bring the post you were about to publish</h2>
        <p className="mt-4 max-w-xl text-lg text-soft">The free plan covers 5 scheduled posts and 10 AI actions a month. No card needed.</p>
        <div className="mt-7 flex flex-wrap gap-3"><Link href="/signup" className="btn btn-main px-6 text-lg">Start free</Link><Link href="/pricing" className="btn btn-plain px-6 text-lg">See pricing</Link></div>
      </section>
    </Site>
  );
}

function Row({ icon, title, text, children }: { icon: React.ReactNode; title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-6 py-9 md:grid-cols-[1.2fr_1fr] md:gap-12">
      <div className="flex gap-4"><span className="mt-1 shrink-0 text-leaf">{icon}</span><div><h3 className="text-2xl font-semibold">{title}</h3><p className="mt-2 max-w-prose text-soft">{text}</p></div></div>
      <div className="self-center">{children}</div>
    </div>
  );
}
