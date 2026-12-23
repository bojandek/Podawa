import { ThumbsDown, ThumbsUp } from "lucide-react";
import { notFound } from "next/navigation";
import { addToReadingList, giveFeedback, leaveCircle } from "@/app/actions";
import { ActionForm, CopyButton } from "@/components/form";
import { Empty, Head } from "@/components/ui";
import { circleDrafts, circleMembers, getCircle } from "@/lib/circles";
import { UserError } from "@/lib/errors";
import { requireCtx } from "@/lib/session";

export default async function Circle({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  const { id } = await params;
  const c = await getCircle(ctx, id).catch((e) => { if (e instanceof UserError) notFound(); throw e; });
  const [drafts, members] = await Promise.all([circleDrafts(ctx, id), circleMembers(ctx, id)]);
  const open = drafts.filter((d) => !d.reading_url), out = drafts.filter((d) => d.reading_url);
  return (
    <>
      <Head title={c.name} sub={c.about}><div className="flex items-center gap-3"><span className="hint">Invite code <strong className="font-mono text-ink">{c.invite_code}</strong></span><CopyButton text={c.invite_code} /></div></Head>
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="space-y-6">
          {!open.length && <Empty title="No drafts to read"><p>Open a post, choose the Circle tab and share it. Members see the text and your question, and can answer until it is published.</p></Empty>}
          {open.map((d) => {
            const own = d.shared_by === ctx.user.id, mine = d.feedback.find((f) => f.user_id === ctx.user.id);
            return (
              <article key={d.id} className="card p-4 sm:p-6">
                <h2 className="text-lg font-semibold">{own ? "Your draft" : `Draft by ${d.author_name}`}</h2>
                {d.question && <p className="mt-1"><span className="pen">{d.question}</span></p>}
                <p dir="auto" className="mt-4 max-w-prose whitespace-pre-wrap break-words">{d.body}</p>
                {d.feedback.length > 0 && <ul className="mt-5 divide-y border-t">{d.feedback.map((f) => <li key={f.user_id} className="py-3"><p className="flex items-center gap-2 text-sm font-semibold">{f.would_read ? <ThumbsUp size={16} className="text-leaf" aria-hidden /> : <ThumbsDown size={16} className="text-amber" aria-hidden />}{f.name} {f.would_read ? "would keep reading" : "would scroll past"}</p><p className="mt-1 whitespace-pre-wrap">{f.body}</p></li>)}</ul>}
                <div className="mt-5 border-t pt-4">
                  {own ? (
                    <ActionForm action={addToReadingList} submit="Close and add link" button="btn btn-plain" className="flex flex-wrap items-end gap-3"><input type="hidden" name="draft" value={d.id} /><label className="min-w-56 grow"><span className="label">Published it? Add the link for the reading list</span><input name="url" type="url" required className="field" /></label></ActionForm>
                  ) : (
                    <ActionForm action={giveFeedback} submit={mine ? "Update my note" : "Send note"} busy="Sending" className="space-y-4">
                      <input type="hidden" name="draft" value={d.id} />
                      <fieldset><legend className="label">Would you keep reading after the first line?</legend><div className="flex gap-5">{[["yes", "Yes"], ["no", "No"]].map(([v, l]) => <label key={v} className="flex min-h-11 items-center gap-2"><input type="radio" name="read" value={v} className="size-5 accent-leaf" defaultChecked={mine ? (v === "yes") === mine.would_read : false} />{l}</label>)}</div></fieldset>
                      <label className="block"><span className="label">What would make it better?</span><textarea name="body" rows={3} required maxLength={2000} defaultValue={mine?.body} className="field" /></label>
                    </ActionForm>
                  )}
                </div>
              </article>
            );
          })}
          {out.length > 0 && <section><h2 className="text-xl font-semibold">Reading list</h2><p className="hint mb-3">Posts that went out. Read what interests you. Nobody can see whether you did.</p><ul className="divide-y rounded-xl border bg-card">{out.map((d) => <li key={d.id}><a href={d.reading_url!} target="_blank" rel="noopener noreferrer" className="block px-4 py-3 hover:bg-mint"><span className="line-clamp-1 font-semibold">{d.body.split("\n")[0]}</span><span className="hint">{d.author_name}, opens LinkedIn</span></a></li>)}</ul></section>}
        </div>
        <aside><h2 className="mb-2 font-semibold">Members</h2>
          <ul className="space-y-1">{members.map((m) => <li key={m.id} className="flex min-h-11 items-center justify-between gap-2">{m.name}{c.created_by === ctx.user.id && m.id !== ctx.user.id && <ActionForm action={leaveCircle} submit="Remove" confirm="Remove them" button="btn btn-quiet text-soft" busy="Removing"><input type="hidden" name="circle" value={c.id} /><input type="hidden" name="member" value={m.id} /></ActionForm>}</li>)}</ul>
          <ActionForm action={leaveCircle} submit="Leave this circle" confirm="Leave and remove my drafts" button="btn btn-quiet -ml-3 text-soft" busy="Leaving" className="mt-4"><input type="hidden" name="circle" value={c.id} /></ActionForm>
        </aside>
      </div>
    </>
  );
}
