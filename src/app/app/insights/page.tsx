import Link from "next/link";
import { importCsv } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Empty, firstLine, Head } from "@/components/ui";
import { listAuthors } from "@/lib/accounts";
import { BANDS, best, byTime, byTopic, MIN_SAMPLE, summary, type Group } from "@/lib/insights";
import { listPosts } from "@/lib/posts";
import { requireCtx } from "@/lib/session";
import { DAYS } from "@/lib/time";

const num = (n: number) => Math.round(n).toLocaleString("en");
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

export default async function Insights({ searchParams }: { searchParams: Promise<{ author?: string }> }) {
  const ctx = await requireCtx();
  const [all, authors] = await Promise.all([listPosts(ctx, 2000), listAuthors(ctx)]);
  const asked = (await searchParams).author;
  const author = authors.find((a) => a.id === asked) ?? authors[0];
  const mine = all.filter((p) => p.status === "published" && p.author_id === author?.id);
  const posts = mine.filter((p) => p.impressions !== null && p.published_at);
  const data = posts.map((p) => ({ topic: p.topic, at: p.published_at!, tz: p.timezone, impressions: p.impressions!, reactions: p.reactions!, comments: p.comments!, reposts: p.reposts! }));
  const s = summary(data), topics = byTopic(data), times = byTime(data), t = best(topics), w = best(times);
  const slotName = (k: string) => { const [d, b] = k.split(":").map(Number); return `${DAYS[d!]}, ${BANDS[b!]!.toLowerCase()}`; };
  const top = [...posts].sort((a, b) => b.impressions! - a.impressions!).slice(0, 5);
  return (
    <>
      <Head title="Insights" sub={mine.length > posts.length ? `${mine.length - posts.length} published ${mine.length - posts.length === 1 ? "post has" : "posts have"} no numbers yet.` : undefined}>
        {authors.length > 1 && <nav aria-label="Author" className="flex flex-wrap gap-2">{authors.map((a) => <Link key={a.id} href={`?author=${a.id}`} aria-current={a.id === author?.id ? "page" : undefined} className={`btn ${a.id === author?.id ? "bg-ink text-white" : "btn-plain"}`}>{a.name}</Link>)}</nav>}
      </Head>
      {posts.length ? <>
        <p className="max-w-3xl font-display text-2xl font-semibold leading-snug sm:text-3xl">
          {t || w ? <>{t && <>Your posts on <span className="pen">{t.key}</span> get seen the most. </>}{w && <>Your strongest slot so far is <span className="pen">{slotName(w.key)}</span>.</>}</> : <>Not enough posts to name a pattern yet. It takes at least {MIN_SAMPLE} posts on one topic or in one time slot.</>}
        </p>
        <dl className="my-8 grid grid-cols-2 gap-x-6 gap-y-5 border-y py-6 md:grid-cols-4">
          {[["Posts with numbers", num(s.posts)], ["Median impressions", num(s.median)], ["Engagement rate", pct(s.rate)], ["Comments", num(s.comments)]].map(([l, v]) => <div key={l}><dt className="hint">{l}</dt><dd className="font-display text-3xl font-bold tabular-nums">{v}</dd></div>)}
        </dl>
        <div className="grid gap-10 xl:grid-cols-2">
          <Bars title="By topic" groups={topics.slice(0, 8)} name={(k) => k} />
          <Heat groups={times} />
        </div>
        <section className="mt-10"><h2 className="mb-3 text-xl font-semibold">Most seen</h2>
          <ul className="divide-y rounded-xl border bg-card">{top.map((p) => <li key={p.id}><Link href={`/app/write/${p.id}`} className="flex flex-wrap items-baseline gap-x-4 px-4 py-3 hover:bg-mint"><span className="line-clamp-1 min-w-52 grow basis-1/2 font-semibold">{p.body ? firstLine(p.body) : p.url}</span><span className="hint tabular-nums">{num(p.impressions!)} impressions, {num(p.comments!)} comments</span></Link></li>)}</ul></section>
      </> : <Empty title="No numbers yet"><p>Add them on any published post, or import a CSV of past posts below.</p></Empty>}

      {ctx.role !== "client" && <section className="mt-12 max-w-2xl"><h2 className="text-xl font-semibold">Import past posts</h2>
        <p className="mb-4 mt-1 text-soft">A CSV with the columns <code>url</code>, <code>date</code> and <code>impressions</code>. Optional: <code>reactions</code>, <code>comments</code>, <code>reposts</code>, <code>topic</code>, <code>text</code>. Write dates as 2026-12-31 09:30. Importing again updates the numbers.</p>
        <ActionForm action={importCsv} submit="Import" busy="Importing" button="btn btn-plain" clear className="space-y-4"><input type="hidden" name="author" value={author?.id ?? ""} /><label className="block"><span className="label">CSV file{authors.length > 1 ? ` for ${author?.name}` : ""}</span><input type="file" name="file" accept=".csv,text/csv" required className="field" /></label></ActionForm></section>}
    </>
  );
}

function Bars({ title, groups, name }: { title: string; groups: Group[]; name: (k: string) => string }) {
  const max = Math.max(1, ...groups.map((g) => g.impressions));
  return (
    <section><h2 className="text-xl font-semibold">{title}</h2><p className="hint mb-4">Median impressions per post</p>
      <ul className="space-y-3">{groups.map((g) => (
        <li key={g.key}><div className="flex justify-between gap-4 text-sm"><span className="font-semibold">{name(g.key)} <span className="font-normal text-soft">{g.posts} {g.posts === 1 ? "post" : "posts"}</span></span><span className="tabular-nums">{num(g.impressions)}, {pct(g.rate)} engaged</span></div>
          <div className="mt-1 h-3 rounded-r bg-mint"><div className={`h-full rounded-r ${g.posts >= MIN_SAMPLE ? "bg-leaf" : "bg-[#8fb5a5]"}`} style={{ width: `${Math.max(1, (g.impressions / max) * 100)}%` }} /></div></li>))}</ul>
      {groups.some((g) => g.posts < MIN_SAMPLE) && <p className="hint mt-3">Pale bars rest on fewer than {MIN_SAMPLE} posts.</p>}
    </section>
  );
}

function Heat({ groups }: { groups: Group[] }) {
  const max = Math.max(1, ...groups.map((g) => g.impressions));
  return (
    <section className="min-w-0"><h2 className="text-xl font-semibold">By day and time</h2><p className="hint mb-4">Median impressions, with the number of posts below</p>
      <div className="overflow-x-auto"><table className="w-full min-w-[26rem] table-fixed border-separate border-spacing-1 text-center text-sm">
        <thead><tr><th className="w-16"><span className="sr-only">Time</span></th>{DAYS.map((d) => <th key={d} scope="col" className="font-semibold text-soft">{d}</th>)}</tr></thead>
        <tbody>{BANDS.map((b, i) => <tr key={b}><th scope="row" className="text-left font-normal text-soft">{b}</th>{DAYS.map((d, j) => {
          const g = groups.find((x) => x.key === `${j}:${i}`);
          const k = g ? 0.15 + 0.85 * (g.impressions / max) : 0;
          return <td key={d} className="h-12 rounded-md tabular-nums" style={g ? { background: `color-mix(in oklab, var(--color-leaf) ${Math.round(k * 100)}%, white)`, color: k > 0.55 ? "white" : "var(--color-ink)" } : { background: "#eaf0ec" }}>{g && <><span className="block font-semibold leading-tight">{num(g.impressions)}</span><span className="block text-xs leading-tight">{g.posts}</span></>}</td>;
        })}</tr>)}</tbody></table></div>
    </section>
  );
}
