import Link from "next/link";
import { addAuthor, createInvite, removeMember, updateAuthor, updateWorkspace } from "@/app/actions";
import { ActionForm, InviteForm } from "@/components/form";
import { Head } from "@/components/ui";
import { listAuthors, listMembers } from "@/lib/accounts";
import { aiUsed } from "@/lib/ai";
import { linkedinReady } from "@/lib/linkedin";
import { limitText, plans } from "@/lib/plans";
import { requireCtx } from "@/lib/session";
import { emptyVoice, type Author } from "@/lib/types";

const notice: Record<string, [string, boolean]> = {
  connected: ["LinkedIn is connected. Approved posts will go out by themselves.", true],
  cancelled: ["You cancelled the LinkedIn sign-in. Nothing changed.", false],
  failed: ["LinkedIn did not connect. Try again.", false],
  off: ["LinkedIn sign-in is not set up on this server yet.", false],
};
const roleName = { owner: "Owner", editor: "Editor", client: "Client" };

export default async function Settings({ searchParams }: { searchParams: Promise<{ linkedin?: string }> }) {
  const ctx = await requireCtx();
  const [authors, members, used] = await Promise.all([listAuthors(ctx), listMembers(ctx), aiUsed(ctx)]);
  const n = notice[(await searchParams).linkedin ?? ""];
  const plan = plans[ctx.workspace.plan], owner = ctx.role === "owner";
  return (
    <>
      <Head title="Settings" />
      {n && <p role="status" className={`mb-6 rounded-lg px-4 py-3 font-medium ${n[1] ? "bg-mint text-leaf" : "bg-amber-wash text-amber"}`}>{n[0]}</p>}
      <div className="max-w-3xl space-y-14">
        <section><h2 className="text-2xl font-semibold">Voice</h2><p className="mb-5 mt-1 text-soft">Who the posts are for and how they should sound. AI drafts follow this.</p>
          <div className="space-y-6">{authors.map((a, i) => <AuthorCard key={a.id} a={a} open={i === 0} edit={ctx.role !== "client"} />)}</div>
          {owner && (authors.length < plan.authors ? <ActionForm action={addAuthor} submit="Add author" busy="Adding" button="btn btn-plain" clear className="mt-6 flex flex-wrap items-end gap-3"><label className="grow"><span className="label">Another person you write for</span><input name="name" required maxLength={80} className="field" /></label></ActionForm> : <p className="hint mt-4">Your plan includes {plan.authors} {plan.authors === 1 ? "author" : "authors"}.</p>)}
        </section>
        <section><h2 className="mb-4 text-2xl font-semibold">Workspace and approval</h2>
          <ActionForm action={updateWorkspace} submit="Save" className="space-y-4"><fieldset disabled={!owner} className="space-y-4">
            <label className="block"><span className="label">Name</span><input name="name" defaultValue={ctx.workspace.name} required maxLength={80} className="field" /></label>
            <label className="block"><span className="label">Who approves posts?</span><select name="policy" defaultValue={ctx.workspace.approval_policy} className="field"><option value="team">Anyone in the workspace</option><option value="owner_or_client">Only the owner or the client</option></select></label></fieldset></ActionForm></section>
        <section><h2 className="mb-4 text-2xl font-semibold">People</h2>
          <ul className="mb-6 divide-y rounded-xl border bg-card">{members.map((m) => <li key={m.id} className="flex flex-wrap items-center gap-x-4 px-4 py-3"><span className="grow"><span className="font-semibold">{m.name}</span><span className="hint block">{m.email}</span></span><span className="hint">{roleName[m.role]}</span>{owner && m.role !== "owner" && <ActionForm action={removeMember} submit="Remove" confirm="Remove them" button="btn btn-quiet text-soft" busy="Removing"><input type="hidden" name="user" value={m.id} /></ActionForm>}</li>)}</ul>
          {owner && <InviteForm action={createInvite} />}</section>
        <section><h2 className="mb-3 text-2xl font-semibold">Plan: {plan.name}</h2><p className="text-soft">{used} of {limitText(plan.ai)} AI actions used this month. {limitText(plan.scheduled)} scheduled posts a month.</p><Link className="link mt-3 inline-block" href="/pricing">Compare plans</Link></section>
      </div>
    </>
  );
}

function AuthorCard({ a, open, edit }: { a: Author; open: boolean; edit: boolean }) {
  const v = { ...emptyVoice, ...a.voice };
  const live = a.linkedin_expires_at && a.linkedin_expires_at > new Date();
  return (
    <details open={open} className="card p-4 sm:p-6"><summary className="min-h-8 font-display text-xl font-semibold">{a.name}</summary>
      <div className="my-5 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-page px-4 py-3">
        <p>{live ? `LinkedIn is connected until ${a.linkedin_expires_at!.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}.` : a.linkedin_sub ? "The LinkedIn connection ended." : linkedinReady() ? "LinkedIn is not connected. You get a reminder to post by hand." : "Posting is by hand for now. This server has no LinkedIn app set up."}</p>
        {edit && linkedinReady() && <a className="btn btn-plain" href={`/api/linkedin/connect?author=${a.id}`}>{a.linkedin_sub ? "Reconnect" : "Connect LinkedIn"}</a>}
      </div>
      <ActionForm action={updateAuthor} submit="Save voice" className="space-y-4"><input type="hidden" name="id" value={a.id} />
        <fieldset disabled={!edit} className="grid gap-4 sm:grid-cols-2">
          <F l="Name" n="name" d={a.name} max={80} req /><F l="Headline" n="headline" d={a.headline} max={220} />
          <F l="Time zone" n="timezone" d={a.timezone} max={60} req ph="Europe/Sarajevo" /><F l="Language of posts" n="language" d={v.language} max={40} />
          <F l="Who should read this?" n="audience" d={v.audience} max={300} ph="Operations leads in logistics" /><F l="Tone" n="tone" d={v.tone} max={300} ph="Direct, dry, no hype" />
          <F l="Topics, separated by commas" n="topics" d={v.topics.join(", ")} max={600} /><F l="Words to avoid" n="avoid" d={v.avoid.join(", ")} max={600} />
          <label className="sm:col-span-2"><span className="label">Two or three posts that sound like you</span><textarea name="samples" rows={6} maxLength={8000} defaultValue={v.samples} className="field" /></label>
        </fieldset></ActionForm>
    </details>
  );
}
const F = ({ l, n, d, max, ph, req }: { l: string; n: string; d: string; max: number; ph?: string; req?: boolean }) => <label className="block"><span className="label">{l}</span><input name={n} defaultValue={d} maxLength={max} placeholder={ph} required={req} className="field" /></label>;
