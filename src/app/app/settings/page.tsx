import { addAuthor, changeEmail, changePassword, createInvite, deleteAccount, removeAuthor, removeMember, resendVerification, saveSlots, updateAuthor, updateProfile, updateWorkspace } from "@/app/actions";
import { PaymentCheck } from "@/components/checkout";
import { ActionForm, InviteForm, TimezoneField } from "@/components/form";
import { PlanSection } from "@/components/plan";
import { Head } from "@/components/ui";
import { getAccount, listAuthors, listMembers } from "@/lib/accounts";
import { aiUsed } from "@/lib/ai";
import { getBilling } from "@/lib/billing";
import { linkedinReady } from "@/lib/linkedin";
import { mailReady } from "@/lib/mail";
import { plans } from "@/lib/plans";
import { requireCtx } from "@/lib/session";
import { DAYS } from "@/lib/time";
import { emptyVoice, type Author } from "@/lib/types";

const notice: Record<string, [string, boolean]> = {
  connected: ["LinkedIn is connected. Approved posts will go out by themselves.", true],
  cancelled: ["You cancelled the LinkedIn sign-in. Nothing changed.", false],
  failed: ["LinkedIn did not connect. Try again.", false],
  off: ["LinkedIn sign-in is not set up on this server yet.", false],
  confirmed: ["Your email is confirmed.", true],
  on: ["Payment received. Your plan is on.", true],
};
const sections = [["voice", "Voice"], ["workspace", "Workspace"], ["people", "People"], ["plan", "Plan"], ["account", "Your account"]];
const roleName = { owner: "Owner", editor: "Editor", client: "Client" };

export default async function Settings({ searchParams }: { searchParams: Promise<{ linkedin?: string; email?: string; billing?: string }> }) {
  const ctx = await requireCtx();
  const [authors, members, used, account, billing, q] = await Promise.all([listAuthors(ctx), listMembers(ctx), aiUsed(ctx), getAccount(ctx), getBilling(ctx), searchParams]);
  const n = notice[q.linkedin ?? q.email ?? q.billing ?? ""];
  const plan = plans[ctx.workspace.plan], owner = ctx.role === "owner";
  return (
    <>
      <Head title="Settings" />
      {n && <p role="status" className={`mb-6 rounded-lg px-4 py-3 font-medium ${n[1] ? "bg-paper-blue" : "bg-paper-gold"}`}>{n[0]}</p>}
      {q.billing === "done" && owner && <PaymentCheck />}
      <nav aria-label="On this page" className="-mx-3 mb-6 flex flex-wrap">{sections.map(([id, t]) => <a key={id} href={`#${id}`} className="btn btn-quiet">{t}</a>)}</nav>
      <div className="max-w-3xl space-y-14 [&>section]:scroll-mt-6">
        <section id="voice"><h2 className="text-2xl font-bold">Voice</h2><p className="mb-5 mt-1 text-soft">Who the posts are for and how they should sound. AI drafts follow this.</p>
          <div className="space-y-6">{authors.map((a, i) => <AuthorCard key={a.id} a={a} open={i === 0} edit={ctx.role !== "client"} removable={owner && authors.length > 1} />)}</div>
          {owner && (authors.length < plan.authors ? <ActionForm action={addAuthor} submit="Add author" busy="Adding" button="btn btn-plain" clear className="mt-6 flex flex-wrap items-end gap-3"><label className="grow"><span className="label">Another person you write for</span><input name="name" required maxLength={80} className="field" /></label><TimezoneField /></ActionForm> : <p className="hint mt-4">Your plan includes {plan.authors} {plan.authors === 1 ? "author" : "authors"}.</p>)}
        </section>
        <section id="workspace"><h2 className="mb-4 text-2xl font-bold">Workspace and approval</h2>
          <ActionForm action={updateWorkspace} submit="Save" className="space-y-4"><fieldset disabled={!owner} className="space-y-4">
            <label className="block"><span className="label">Name</span><input name="name" defaultValue={ctx.workspace.name} required maxLength={80} className="field" /></label>
            <label className="block"><span className="label">Who approves posts?</span><select name="policy" defaultValue={ctx.workspace.approval_policy} className="field"><option value="team">Anyone in the workspace</option><option value="owner_or_client">Only the owner or the client</option></select></label></fieldset></ActionForm></section>
        <section id="people"><h2 className="mb-4 text-2xl font-bold">People</h2>
          <ul className="mb-6 divide-y rounded-xl border bg-card">{members.map((m) => <li key={m.id} className="flex flex-wrap items-center gap-x-4 px-4 py-3"><span className="grow"><span className="font-semibold">{m.name}</span><span className="hint block">{m.email}</span></span><span className="hint">{roleName[m.role]}</span>{owner && m.role !== "owner" && <ActionForm action={removeMember} submit="Remove" confirm="Remove them" button="btn btn-quiet text-soft" busy="Removing"><input type="hidden" name="user" value={m.id} /></ActionForm>}</li>)}</ul>
          {owner && <InviteForm action={createInvite} />}</section>
        <PlanSection billing={billing} used={used} owner={owner} />
        <section id="account"><h2 className="mb-4 text-2xl font-bold">Your account</h2>
          {mailReady() && !account.verified && <div className="mb-6 rounded-lg bg-paper-gold px-4 py-3"><p className="mb-2">Confirm {ctx.user.email} to get reminders and approvals by email. The link is in your inbox.</p><ActionForm action={resendVerification} submit="Send it again" busy="Sending" button="btn btn-plain" /></div>}
          <ActionForm action={updateProfile} submit="Save" className="space-y-4">
            <label className="block"><span className="label">Your name</span><input name="name" defaultValue={ctx.user.name} required maxLength={80} autoComplete="name" className="field" /></label>
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="notify" defaultChecked={account.notify} className="size-5 accent-ink" /><span>Email me when a post needs approval, comes back with changes, or is due</span></label>
          </ActionForm>
          <div className="mt-8 divide-y rounded-xl border bg-card">
            <Fold t="Change email" d={ctx.user.email}><ActionForm action={changeEmail} submit="Change email" clear className="space-y-4"><Secret l="New email" n="email" type="email" ac="email" /><Secret l="Current password" n="password" ac="current-password" /></ActionForm></Fold>
            <Fold t="Change password"><ActionForm action={changePassword} submit="Change password" clear className="space-y-4"><Secret l="Current password" n="current" ac="current-password" /><Secret l="New password, at least 10 characters" n="next" ac="new-password" min={10} /></ActionForm></Fold>
            <Fold t="Download your data"><p className="mb-4 text-soft">One JSON file with your account, posts, numbers, ideas and feedback.</p><a className="btn btn-plain" href="/api/export" download>Download</a></Fold>
            <Fold t="Delete account"><p className="mb-4 text-soft">This removes you and every workspace you own, with its drafts, numbers and people. It cannot be undone.</p><ActionForm action={deleteAccount} submit="Delete my account" confirm="Delete everything" busy="Deleting" button="btn btn-red" className="space-y-4"><Secret l="Current password" n="password" ac="current-password" /></ActionForm></Fold>
          </div></section>
      </div>
    </>
  );
}

const zones = (mine: string) => [...new Set([mine, ...Intl.supportedValuesOf("timeZone")])].sort();
function AuthorCard({ a, open, edit, removable }: { a: Author; open: boolean; edit: boolean; removable: boolean }) {
  const v = { ...emptyVoice, ...a.voice };
  const live = a.linkedin_expires_at && a.linkedin_expires_at > new Date();
  return (
    <details open={open} className="card p-4 sm:p-6"><summary className="min-h-8 font-display text-xl font-bold">{a.name}</summary>
      <div className="my-5 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-page px-4 py-3">
        <p>{live ? `LinkedIn is connected until ${a.linkedin_expires_at!.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}.` : a.linkedin_sub ? "The LinkedIn connection ended." : linkedinReady() ? "LinkedIn is not connected. You get a reminder to post by hand." : "Posting is by hand for now. This server has no LinkedIn app set up."}</p>
        {edit && linkedinReady() && <a className="btn btn-plain" href={`/api/linkedin/connect?author=${a.id}`}>{a.linkedin_sub ? "Reconnect" : "Connect LinkedIn"}</a>}
      </div>
      <ActionForm action={updateAuthor} submit="Save voice" className="space-y-4"><input type="hidden" name="id" value={a.id} />
        <fieldset disabled={!edit} className="grid gap-4 sm:grid-cols-2">
          <F l="Name" n="name" d={a.name} max={80} req /><F l="Headline" n="headline" d={a.headline} max={220} />
          <label className="block"><span className="label">Time zone</span><select name="timezone" defaultValue={a.timezone} className="field">{zones(a.timezone).map((z) => <option key={z} value={z}>{z.replaceAll("_", " ")}</option>)}</select></label><F l="Language of posts" n="language" d={v.language} max={40} />
          <F l="Who should read this?" n="audience" d={v.audience} max={300} ph="Operations leads in logistics" /><F l="Tone" n="tone" d={v.tone} max={300} ph="Direct, dry, no hype" />
          <F l="Topics, separated by commas" n="topics" d={v.topics.join(", ")} max={600} /><F l="Words to avoid" n="avoid" d={v.avoid.join(", ")} max={600} />
          <label className="sm:col-span-2"><span className="label">Two or three posts that sound like you</span><textarea name="samples" rows={6} maxLength={8000} defaultValue={v.samples} className="field" /></label>
        </fieldset></ActionForm>
      <ActionForm action={saveSlots} submit="Save times" button="btn btn-plain" className="mt-6 space-y-4 border-t pt-5"><input type="hidden" name="id" value={a.id} />
        <div><h3 className="text-lg font-bold">Weekly posting times</h3><p className="hint">Approved posts go to the next free one. Several a day are fine: 09:00, 16:30</p></div>
        <fieldset disabled={!edit} className="grid grid-cols-2 gap-3 sm:grid-cols-4">{DAYS.map((d, i) => <label key={d} className="block"><span className="label">{d}</span><input name={`day${i}`} defaultValue={a.slots.filter((s) => s.day === i).map((s) => s.time).join(", ")} maxLength={60} className="field tabular-nums" placeholder="None" /></label>)}</fieldset></ActionForm>
      {removable && <ActionForm action={removeAuthor} submit={`Remove ${a.name}`} confirm="Remove with all their posts" busy="Removing" button="btn btn-red" className="mt-6 border-t pt-5"><input type="hidden" name="id" value={a.id} /></ActionForm>}
    </details>
  );
}
const F = ({ l, n, d, max, ph, req }: { l: string; n: string; d: string; max: number; ph?: string; req?: boolean }) => <label className="block"><span className="label">{l}</span><input name={n} defaultValue={d} maxLength={max} placeholder={ph} required={req} className="field" /></label>;
const Secret = ({ l, n, ac, type = "password", min }: { l: string; n: string; ac: string; type?: string; min?: number }) => <label className="block"><span className="label">{l}</span><input type={type} name={n} autoComplete={ac} required minLength={min} className="field max-w-sm" /></label>;
const Fold = ({ t, d, children }: { t: string; d?: string; children: React.ReactNode }) => <details className="px-4 py-3"><summary className="min-h-8 font-semibold">{t}{d && <span className="hint ml-3 break-all font-normal">{d}</span>}</summary><div className="py-4">{children}</div></details>;
