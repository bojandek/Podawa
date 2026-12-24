import Link from "next/link";
import { addIdea, aiIdeas, deleteIdea, newPost } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Steps } from "@/components/steps";
import { Empty, firstLine, Head } from "@/components/ui";
import { getAccount, listAuthors } from "@/lib/accounts";
import { aiReady } from "@/lib/ai";
import { getBilling } from "@/lib/billing";
import { listCircles } from "@/lib/circles";
import { aiTrains } from "@/lib/llm";
import { linkedinReady } from "@/lib/linkedin";
import { mailReady } from "@/lib/mail";
import { listIdeas, listPosts, mayApprove } from "@/lib/posts";
import { requireCtx } from "@/lib/session";
import { pretty } from "@/lib/time";

export default async function Today() {
  const ctx = await requireCtx();
  const [posts, ideas, circles, authors, account, billing] = await Promise.all([listPosts(ctx), listIdeas(ctx), listCircles(ctx), listAuthors(ctx), getAccount(ctx), getBilling(ctx)]);
  const edit = ctx.role !== "client";
  const mine = posts.filter((p) => p.source === "app"), a0 = authors[0];
  const steps = [
    { done: Boolean(a0?.voice.audience || a0?.voice.tone || a0?.voice.samples), what: "Say who you write for", why: "Two lines about your readers and your tone. AI drafts follow them.", href: "/app/settings#voice" },
    { done: mine.length > 0, what: "Write a first draft", why: "Two honest sentences are enough. The coach marks what is weak.", href: "/app/write" },
    { done: circles.some((c) => c.members > 1), what: "Find one honest reader", why: "Start a circle and send its code to someone who will tell you the truth.", href: "/app/circles" },
    { done: authors.some((a) => a.slots.length > 0), what: "Pick your weekly posting times", why: "Then an approved post takes the next free time with one press.", href: "/app/settings#voice" },
    { done: mine.some((p) => ["scheduled", "published", "publishing", "needs_manual"].includes(p.status)), what: "Schedule a post", why: "Open a draft, approve the text and pick a time.", href: "/app/write" },
  ];
  const guide = edit && !account.steps_hidden && steps.some((s) => !s.done);
  const soon = Date.now() + 7 * 86_400_000;
  const todo: { key: string; href: string; what: string; why: string }[] = [
    ...posts.filter((p) => p.status === "needs_manual").map((p) => ({ key: p.id, href: `/app/write/${p.id}`, what: `Post “${firstLine(p.body)}”`, why: p.last_error ?? "It is time. Copy the text and post it on LinkedIn." })),
    ...posts.filter((p) => p.status === "failed").map((p) => ({ key: p.id, href: `/app/write/${p.id}`, what: `Check “${firstLine(p.body)}”`, why: p.last_error ?? "Publishing did not finish." })),
    ...(mayApprove(ctx) ? posts.filter((p) => p.status === "in_review") : []).map((p) => ({ key: p.id, href: `/app/write/${p.id}`, what: `Read and approve “${firstLine(p.body)}”`, why: `For ${p.author_name}` })),
    ...posts.filter((p) => p.status === "draft" && p.review_note).map((p) => ({ key: p.id, href: `/app/write/${p.id}`, what: `Rework “${firstLine(p.body)}”`, why: p.review_note })),
    ...circles.filter((c) => c.waiting).map((c) => ({ key: c.id, href: `/app/circles/${c.id}`, what: `${c.waiting} ${c.waiting === 1 ? "draft" : "drafts"} to read in ${c.name}`, why: "Only if you have something useful to say." })),
    ...(linkedinReady() && edit ? authors.filter((a) => a.linkedin_sub && (!a.linkedin_expires_at || a.linkedin_expires_at.getTime() < soon)) : []).map((a) => ({ key: a.id, href: "/app/settings", what: `Reconnect LinkedIn for ${a.name}`, why: "The connection lasts 60 days and is about to end." })),
    ...(billing.status === "past_due" && ctx.role === "owner" ? [{ key: "billing", href: "/app/settings#plan", what: "Update your card", why: "The last payment failed. Your plan stays on while we try again." }] : []),
    ...(mailReady() && !account.verified ? [{ key: "email", href: "/app/settings#account", what: "Confirm your email", why: "Then we can tell you when a post needs approval or is due." }] : []),
  ];
  const next = posts.filter((p) => p.status === "scheduled").sort((a, b) => a.scheduled_at!.getTime() - b.scheduled_at!.getTime()).slice(0, 5);
  return (
    <>
      <Head title={`Hello, ${ctx.user.name.split(" ")[0]}`}>{edit && <ActionForm action={newPost} submit="New post" busy="Opening" />}</Head>
      {guide && <Steps steps={steps} />}
      {!posts.length && todo.every((t) => t.key === "email") ? (
        <Empty title="Start with something that happened this week">
          <p>A question a client asked, a mistake that cost you a day, a decision you changed your mind about. Two sentences are enough to begin.</p>
          {edit && <ActionForm action={newPost} submit="Write the first draft" busy="Opening" />}
        </Empty>
      ) : (
        <div className="grid gap-10 xl:grid-cols-2">
          <section><h2 className="mb-3 text-xl font-bold">Waiting for you</h2>
            {todo.length ? <ul className="divide-y rounded-xl border bg-card">{todo.map((t) => <li key={t.key}><Link href={t.href} className="block px-4 py-3 hover:bg-wash"><span className="line-clamp-2 font-semibold">{t.what}</span><span className="hint line-clamp-2">{t.why}</span></Link></li>)}</ul> : <p className="text-soft">Nothing. Good time to write.</p>}
          </section>
          <section><h2 className="mb-3 text-xl font-bold">Going out next</h2>
            {next.length ? <ul className="divide-y divide-ink/20 rounded-xl bg-paper-yellow">{next.map((p) => <li key={p.id}><Link href={`/app/write/${p.id}`} className="block px-4 py-3 hover:bg-ink/8"><span className="font-semibold tabular-nums">{pretty(p.scheduled_at!, p.timezone)}</span><span className="line-clamp-1">{firstLine(p.body)}</span></Link></li>)}</ul> : <p className="text-soft">Nothing is scheduled.</p>}
          </section>
        </div>
      )}

      <section className="mt-12">
        <h2 className="mb-1 text-xl font-bold">Ideas</h2><p className="hint mb-4">Catch it now, write it later.</p>
        {edit && <ActionForm action={addIdea} submit="Keep" clear className="mb-4 flex flex-wrap items-end gap-3" button="btn btn-plain">
          <label className="min-w-56 grow"><span className="label">What happened?</span><input name="title" required maxLength={300} className="field" /></label>
          <label className="w-40"><span className="label">Topic</span><input name="topic" maxLength={60} className="field" /></label>
        </ActionForm>}
        {ideas.length > 0 && <ul className="divide-y rounded-xl border bg-card">{ideas.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <p className="min-w-52 grow basis-1/2">{i.title}{i.topic && <span className="chip ml-2 bg-wash">{i.topic}</span>}</p>
            {edit && <div className="flex gap-1">
              <ActionForm action={newPost} submit="Write it" button="btn btn-quiet" busy="Opening"><input type="hidden" name="idea" value={i.id} /><input type="hidden" name="body" value={i.title} /><input type="hidden" name="topic" value={i.topic} /></ActionForm>
              <ActionForm action={deleteIdea} submit="Remove" button="btn btn-quiet text-soft" busy="Removing"><input type="hidden" name="id" value={i.id} /></ActionForm>
            </div>}
          </li>))}</ul>}
        {edit && aiReady() && <ActionForm action={aiIdeas} submit="Suggest six ideas with AI" busy="Thinking" button="btn btn-quiet" className="mt-3 flex flex-wrap items-center gap-2">
          {authors.length > 1 ? <select name="author" aria-label="Author" className="field w-auto">{authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select> : <input type="hidden" name="author" value={authors[0]?.id ?? ""} />}
        {aiTrains() && <p className="hint w-full">The free AI models may keep your voice notes and train on them.</p>}
        </ActionForm>}
      </section>
    </>
  );
}
