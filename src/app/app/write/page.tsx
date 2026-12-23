import Link from "next/link";
import { newPost } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Empty, firstLine, Head, StatusChip } from "@/components/ui";
import { listAuthors } from "@/lib/accounts";
import { listPosts } from "@/lib/posts";
import { requireCtx } from "@/lib/session";
import { pretty } from "@/lib/time";

const tabs = { open: "In progress", published: "Published" } as const;
export default async function Write({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const ctx = await requireCtx();
  const show = (await searchParams).show === "published" ? "published" : "open";
  const [all, authors] = await Promise.all([listPosts(ctx, 500), listAuthors(ctx)]);
  const posts = all.filter((p) => (p.status === "published") === (show === "published"));
  return (
    <>
      <Head title="Write">{ctx.role !== "client" && <ActionForm action={newPost} submit="New post" busy="Opening" className="flex flex-wrap items-center gap-2">
        {authors.length > 1 && <select name="author" aria-label="Author" className="field w-auto">{authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>}
      </ActionForm>}</Head>
      <nav aria-label="Filter" className="mb-4 flex gap-2">{Object.entries(tabs).map(([k, t]) => <Link key={k} href={k === "open" ? "/app/write" : `/app/write?show=${k}`} aria-current={show === k ? "page" : undefined} className={`btn ${show === k ? "bg-ink text-white" : "btn-plain"}`}>{t}</Link>)}</nav>
      {posts.length ? (
        <ul className="divide-y rounded-xl border bg-card">{posts.map((p) => (
          <li key={p.id}><Link href={`/app/write/${p.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3.5 hover:bg-mint">
            <span className="line-clamp-1 min-w-52 grow basis-1/2 font-semibold">{firstLine(p.body)}</span>
            {authors.length > 1 && <span className="hint">{p.author_name}</span>}
            {p.topic && <span className="hint">{p.topic}</span>}
            <span className="hint tabular-nums">{p.status === "scheduled" ? pretty(p.scheduled_at!, p.timezone) : p.published_at ? pretty(p.published_at, p.timezone) : `Edited ${pretty(p.updated_at, p.timezone)}`}</span>
            <StatusChip status={p.status} />
          </Link></li>))}</ul>
      ) : <Empty title={show === "open" ? "No drafts yet" : "Nothing published yet"}><p>{show === "open" ? "Press “New post” and write two honest sentences. The coach takes it from there." : "Posts move here once they are live. You can also import past ones in Insights."}</p></Empty>}
    </>
  );
}
