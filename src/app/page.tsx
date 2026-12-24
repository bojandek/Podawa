import Link from "next/link";
import { Revisions } from "@/components/revisions";
import { Site } from "@/components/site";
import { LiveCoach, SAMPLE } from "@/components/tools";

const never = [
  ["Bought or traded reactions", "LinkedIn does not allow groups that like and comment to lift each other's posts."],
  ["Comments written and posted for you", "LinkedIn hides automated comments and can restrict the account that posts them."],
  ["Your LinkedIn password or browser session", "You connect through LinkedIn's own sign-in, and you can withdraw it there at any time."],
];
const week = [["Mon", ""], ["Tue", "bg-paper-green"], ["Wed", ""], ["Thu", "bg-paper-yellow"], ["Fri", "bg-paper-pink"], ["Sat", ""], ["Sun", ""]];

export default function Home() {
  return (
    <Site top={<>
      <h1 className="max-w-5xl text-[clamp(2.7rem,8.6vw,6.75rem)] font-black leading-[0.96] tracking-[-0.04em]">LinkedIn posts worth answering</h1>
      <div className="mt-8 grid gap-10 lg:-mb-32 lg:mt-12 lg:grid-cols-[1fr_1.9fr] lg:gap-14">
        <div>
          <p className="max-w-md text-lg sm:text-xl">See what is weak in a draft. Let people you trust read it before it goes out. Then publish on schedule, with no pods and no bots.</p>
          <div className="mt-7 flex flex-wrap gap-3"><Link href="/signup" className="btn btn-main px-6 text-lg">Start free</Link><a href="#try" className="btn btn-plain px-6 text-lg">Try it on a draft</a></div>
        </div>
        <Revisions />
      </div>
    </>}>
      <section id="try" className="mx-auto max-w-6xl scroll-mt-6 px-4 pt-16 sm:px-6 lg:pt-48">
        <h2 className="max-w-3xl text-3xl font-extrabold sm:text-5xl">Edit this draft and watch the marks go</h2>
        <div className="mt-8"><LiveCoach sample={SAMPLE} short /></div>
      </section>

      <section className="mx-auto mt-28 max-w-6xl px-4 sm:px-6">
        <h2 className="max-w-2xl text-3xl font-extrabold sm:text-5xl">People first, publishing second</h2>
        <div className="mt-10 grid gap-5 lg:grid-cols-12">
          <Piece className="lg:col-span-7" title="Write in your own voice" text="Give the AI your audience, your topics and a few real posts. It drafts, you edit. Where it lacks a fact it leaves a gap instead of making one up.">
            <p className="font-display text-xl leading-relaxed sm:text-2xl">We lost the client in week two. The reason was <mark className="pen">[[add: what they told you]]</mark>.</p>
          </Piece>
          <Piece className="lg:col-span-5 lg:row-span-2" stock="var(--color-paper-blue)" title="Hear from your circle early" text="Share a draft with a few people whose judgement you trust. No points, no quotas, and nobody owes anybody a like.">
            <ul className="space-y-5 font-display text-xl leading-snug sm:text-2xl">
              <li>“Start with the 3 days. I only got interested in the second paragraph.”</li>
              <li>“You lost me at ‘game-changer’.”</li>
              <li>“What did the manager do with the free week?”</li>
            </ul>
            <p className="mt-4 text-sm">Three example notes on one draft</p>
          </Piece>
          <Piece className="lg:col-span-7" title="Publish and learn" text="Approved posts go out through LinkedIn's official API. Topics and times are compared by the median, and a best time needs at least three posts behind it.">
            <ol aria-label="Example week" className="grid grid-cols-7 gap-1 sm:gap-2">{week.map(([d, c]) => <li key={d} className="text-center text-sm font-semibold"><span className={`mb-1.5 block h-16 sm:h-20 ${c || "bg-wash"}`} />{d}</li>)}</ol>
          </Piece>
          <Piece className="lg:col-span-12" stock="var(--color-paper-pink)" title="See what changed since the yes" text="Every text somebody approved is kept. Open the history and the red pencil shows which words are gone and which are new. Bring any of them back with one press.">
            <p className="max-w-3xl font-display text-xl leading-relaxed sm:text-2xl">The fix was one <del className="decoration-red decoration-2">simple</del> checklist that <del className="decoration-red decoration-2">managers fill in</del> <ins className="bg-ink px-1 text-white no-underline">the new person fills in</ins>.</p>
          </Piece>
        </div>
      </section>

      <section className="mt-28 bg-ink text-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-[1fr_1.3fr] md:gap-16 md:py-24">
          <div>
            <h2 className="text-4xl font-extrabold sm:text-6xl">What we will never sell you</h2>
            <p className="mt-6 max-w-sm text-desk">Your profile took years to build. LinkedIn explains its position in <a className="font-semibold text-paper-pink underline underline-offset-4" href="https://news.linkedin.com/2026/authentic-content-and-conversations">its March 2026 statement</a>.</p>
          </div>
          <dl className="space-y-9">{never.map(([t, d]) => <div key={t}><dt className="font-display text-2xl font-bold"><span className="strike" style={{ animation: "none", backgroundImage: "linear-gradient(var(--color-paper-pink), var(--color-paper-pink))" }}>{t}</span></dt><dd className="mt-2 max-w-prose text-desk">{d}</dd></div>)}</dl>
        </div>
      </section>

      <section className="-mb-24 bg-paper-yellow">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
          <h2 className="max-w-4xl text-4xl font-extrabold sm:text-6xl">Bring the post you were about to publish</h2>
          <p className="mt-5 max-w-xl text-lg">The free plan covers 5 scheduled posts and 10 AI actions a month. No card needed.</p>
          <div className="mt-8 flex flex-wrap gap-3"><Link href="/signup" className="btn btn-main px-6 text-lg">Start free</Link><Link href="/pricing" className="btn btn-plain px-6 text-lg">See pricing</Link></div>
        </div>
      </section>
    </Site>
  );
}

function Piece({ title, text, children, className = "", stock = "#fff" }: { title: string; text: string; children: React.ReactNode; className?: string; stock?: string }) {
  return (
    <article className={`sheet flex flex-col justify-between gap-10 p-6 pr-9 sm:p-9 sm:pr-12 ${className}`} style={{ "--paper": stock } as React.CSSProperties}>
      <div>{children}</div>
      <div><h3 className="text-2xl font-bold">{title}</h3><p className="mt-2 max-w-prose">{text}</p></div>
    </article>
  );
}
