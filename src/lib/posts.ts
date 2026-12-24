import { mustEdit } from "./accounts";
import { coach } from "./coach";
import { cleanLinkedInUrl, type ImportRow } from "./csv";
import { getDb, type Db } from "./db";
import { UserError } from "./errors";
import { notify } from "./notify";
import { plans } from "./plans";
import { nextFree } from "./time";
import type { Ctx, Post, Slot, Status } from "./types";

const SELECT = `select p.*, a.name author_name, a.headline author_headline, a.timezone,
  m.impressions, m.reactions, m.comments, m.reposts,
  coalesce((select json_agg(json_build_object('id', i.id, 'width', i.width, 'height', i.height, 'alt', i.alt) order by i.created_at, i.id)
    from post_images i where i.post_id = p.id), '[]'::json) images
  from posts p join authors a on a.id = p.author_id left join metrics m on m.post_id = p.id`;

export const listPosts = async (ctx: Ctx, limit = 200) =>
  (await getDb()).q<Post>(`${SELECT} where p.workspace_id = $1 order by p.updated_at desc limit $2`, [ctx.workspace.id, limit]);

export const listScheduledBetween = async (ctx: Ctx, from: Date, to: Date) =>
  (await getDb()).q<Post>(
    `${SELECT} where p.workspace_id = $1 and coalesce(p.published_at, p.scheduled_at) >= $2 and coalesce(p.published_at, p.scheduled_at) < $3
     order by coalesce(p.published_at, p.scheduled_at)`, [ctx.workspace.id, from, to]);

export async function getPost(ctx: Ctx, id: string, db?: Db, lock = false) {
  const [p] = await (db ?? (await getDb())).q<Post>(`${SELECT} where p.workspace_id = $1 and p.id::text = $2 ${lock ? "for update of p" : ""}`, [ctx.workspace.id, id]);
  if (!p) throw new UserError("That post does not exist.");
  return p;
}

export function mayApprove(ctx: Ctx) {
  return ctx.role !== "editor" || ctx.workspace.approval_policy === "team";
}

export async function createPost(ctx: Ctx, authorId: string, body = "", topic = "", ai = false) {
  mustEdit(ctx);
  const [p] = await (await getDb()).q<{ id: string }>(
    `insert into posts (workspace_id, author_id, body, topic, ai_assisted)
     select workspace_id, id, $3, $4, $5 from authors where workspace_id = $1 and id::text = $2 returning id`,
    [ctx.workspace.id, authorId, body, topic.slice(0, 60), ai]);
  if (!p) throw new UserError("Choose an author first.");
  return p.id;
}

const LOCKED = new Set(["publishing", "published"]);

const KEEP = 50;
/**
 * Keeps the text that is about to be replaced. Saving happens at every pause in typing, so an ordinary draft
 * is kept every ten minutes; a text that someone has read, or that the AI is replacing, is always kept.
 */
async function keepText(t: Db, p: Post, ai: boolean) {
  if (!p.body.trim()) return;
  if (p.status === "draft" && !ai && (await t.q("select 1 from post_history where post_id = $1 and kept_at > now() - interval '10 minutes' limit 1", [p.id])).length) return;
  const [last] = await t.q<{ body: string; status: string }>("select body, status from post_history where post_id = $1 order by version desc limit 1", [p.id]);
  if (last?.body === p.body && (p.status === "draft" || last.status === p.status)) return;
  await t.q("insert into post_history (post_id, version, body, status, written_at) values ($1,$2,$3,$4,$5)", [p.id, p.version, p.body, p.status, p.updated_at]);
  await t.q("delete from post_history where id in (select id from post_history where post_id = $1 order by version desc offset $2)", [p.id, KEEP]);
}

export interface OldText { id: string; version: number; body: string; status: Status; written_at: Date }
export const listHistory = async (ctx: Ctx, id: string) =>
  (await getDb()).q<OldText>(
    `select h.id, h.version, h.body, h.status, h.written_at from post_history h join posts p on p.id = h.post_id
     where p.workspace_id = $1 and p.id::text = $2 order by h.version desc`, [ctx.workspace.id, id]);

/** For everything besides the text that readers will see. Like an edit, it makes a new version that nobody has approved. */
export async function revise(ctx: Ctx, id: string, version: number, change: (t: Db, p: Post) => Promise<void>) {
  mustEdit(ctx);
  return (await getDb()).tx(async (t) => {
    await t.q("select 1 from workspaces where id = $1 for update", [ctx.workspace.id]);
    const p = await getPost(ctx, id, t, true);
    if (LOCKED.has(p.status)) throw new UserError("This post is already published, so it is locked.");
    if (p.version !== version) throw new UserError("Someone else changed this post. Reload to see their version.");
    if (p.status !== "draft") await keepText(t, p, false);
    await change(t, p);
    const [r] = await t.q<{ version: number }>(
      "update posts set version = version + 1, status = 'draft', approved_version = null, approved_by = null, updated_at = now() where id = $1 returning version", [p.id]);
    return r!;
  });
}

/** Changing the text makes a new version, which drops any approval and takes the post off the schedule. */
export async function savePost(ctx: Ctx, id: string, input: { body: string; topic: string; version: number; ai?: boolean }) {
  mustEdit(ctx);
  if (input.body.length > 10_000) throw new UserError("That is far longer than a LinkedIn post can be.");
  const db = await getDb();
  return db.tx(async (t) => {
    const p = await getPost(ctx, id, t, true);
    if (LOCKED.has(p.status)) throw new UserError("This post is already published, so its text is locked.");
    if (p.version !== input.version) throw new UserError("Someone else changed this post. Reload to see their version.");
    const changed = p.body !== input.body;
    if (changed) await keepText(t, p, input.ai ?? false);
    const [r] = await t.q<{ version: number; status: string }>(
      `update posts set body = $2, topic = $3, ai_assisted = ai_assisted or $4, updated_at = now(),
         version = version + $5::int,
         status = case when $5::int = 1 then 'draft' else status end,
         approved_version = case when $5::int = 1 then null else approved_version end,
         approved_by = case when $5::int = 1 then null else approved_by end
       where id = $1 returning version, status`,
      [p.id, input.body, input.topic.trim().slice(0, 60), input.ai ?? false, changed ? 1 : 0]);
    return r!;
  });
}

function mustBeReady(body: string) {
  const { blockers } = coach(body);
  if (blockers.length) throw new UserError(blockers[0]!);
}

export async function requestReview(ctx: Ctx, id: string, version: number) {
  mustEdit(ctx);
  const p = await getPost(ctx, id);
  mustBeReady(p.body);
  const done = await (await getDb()).q(
    "update posts set status = 'in_review', review_by = $3, review_note = '', updated_at = now() where id = $1 and version = $2 and status in ('draft','failed') returning id", [p.id, version, ctx.user.id]);
  if (!done.length) throw new UserError("This post changed in the meantime. Reload and try again.");
  await notify("review", { ...p, workspace: ctx.workspace, by: ctx.user });
}

export async function approve(ctx: Ctx, id: string, version: number) {
  if (!mayApprove(ctx)) throw new UserError("In this workspace the owner or the client approves posts.");
  const p = await getPost(ctx, id);
  mustBeReady(p.body);
  // The version pins approval to the exact text the person had on screen.
  const done = await (await getDb()).q(
    `update posts set status = 'approved', approved_version = version, approved_by = $3, review_note = '', updated_at = now()
     where id = $1 and version = $2 and status in ('draft','in_review','failed') returning id`, [p.id, version, ctx.user.id]);
  if (!done.length) throw new UserError("The text changed after you opened it. Reload and read it again before approving.");
  if (p.status === "in_review") await notify("approved", { ...p, workspace: ctx.workspace, by: ctx.user });
}

export async function askForChanges(ctx: Ctx, id: string, note: string) {
  if (!mayApprove(ctx)) throw new UserError("In this workspace the owner or the client reviews posts.");
  if (!note.trim()) throw new UserError("Say what should change.");
  const p = await (await getDb()).tx(async (t) => {
    const p = await getPost(ctx, id, t, true);
    if (!["in_review", "approved"].includes(p.status)) throw new UserError("This post is not waiting for approval any more.");
    await keepText(t, p, false);
    await t.q("update posts set status = 'draft', approved_version = null, approved_by = null, review_note = $2, updated_at = now() where id = $1", [p.id, note.trim().slice(0, 1000)]);
    return p;
  });
  await notify("changes", { ...p, workspace: ctx.workspace, by: ctx.user, note: note.trim().slice(0, 1000) });
}

function checkTime(at: Date, now: Date) {
  if (at.getTime() < now.getTime() - 60_000) throw new UserError("Pick a time in the future.");
  if (at.getTime() > now.getTime() + 366 * 86_400_000) throw new UserError("Pick a time within the next year.");
}

/** The author's first weekly posting time that no other post of theirs has taken. */
export async function nextSlot(ctx: Ctx, authorId: string, exceptPost: string, db?: Db, now = new Date()) {
  const q = db ?? (await getDb());
  const [a] = await q.q<{ slots: Slot[]; timezone: string }>("select slots, timezone from authors where workspace_id = $1 and id = $2", [ctx.workspace.id, authorId]);
  if (!a?.slots.length) return null;
  const taken = await q.q<{ scheduled_at: Date }>("select scheduled_at from posts where author_id = $1 and id <> $2 and status in ('scheduled','publishing') and scheduled_at is not null", [authorId, exceptPost]);
  return nextFree(a.slots, a.timezone, taken.map((x) => x.scheduled_at), now);
}

/** Without a time it takes the author's next free slot. Returns the time the post got. */
export async function schedule(ctx: Ctx, id: string, when: Date | "next", now = new Date()) {
  mustEdit(ctx);
  if (when !== "next") checkTime(when, now);
  const max = plans[ctx.workspace.plan].scheduled;
  return (await getDb()).tx(async (t) => {
    await t.q("select 1 from workspaces where id = $1 for update", [ctx.workspace.id]);
    const p = await getPost(ctx, id, t, true);
    const at = when === "next" ? await nextSlot(ctx, p.author_id, p.id, t, now) : when;
    if (!at) throw new UserError("Set your weekly posting times in Settings first.");
    if (!["approved", "scheduled"].includes(p.status) || p.approved_version !== p.version) throw new UserError("Approve this version before scheduling it.");
    // After a downgrade the extra authors stay, but only the ones the plan covers can post.
    const covered = await t.q<{ id: string }>("select id from authors where workspace_id = $1 order by created_at, id limit $2", [ctx.workspace.id, plans[ctx.workspace.plan].authors]);
    if (!covered.some((a) => a.id === p.author_id)) throw new UserError(`Your plan covers ${covered.length} ${covered.length === 1 ? "author" : "authors"}, and ${p.author_name} is not one of them. Upgrade to schedule this post.`);
    if (Number.isFinite(max)) {
      const [{ n } = { n: 0 }] = await t.q<{ n: number }>(
        `select count(*)::int n from posts where workspace_id = $1 and id <> $2 and source = 'app'
         and status in ('scheduled','publishing','needs_manual','published')
         and date_trunc('month', scheduled_at) = date_trunc('month', $3::timestamptz)`, [ctx.workspace.id, p.id, at]);
      if (n >= max) throw new UserError(`Your plan includes ${max} scheduled posts a month. Upgrade to schedule more.`);
    }
    await t.q("update posts set status = 'scheduled', scheduled_at = $2, scheduled_by = $3, last_error = null, updated_at = now() where id = $1", [p.id, at, ctx.user.id]);
    return at;
  });
}

export async function unschedule(ctx: Ctx, id: string) {
  mustEdit(ctx);
  const p = await getPost(ctx, id);
  const done = await (await getDb()).q(
    "update posts set status = 'approved', scheduled_at = null, updated_at = now() where id = $1 and status in ('scheduled','needs_manual') returning id", [p.id]);
  if (!done.length) throw new UserError("This post is already being published.");
}

export async function markPublished(ctx: Ctx, id: string, rawUrl: string) {
  mustEdit(ctx);
  const url = rawUrl.trim() ? cleanLinkedInUrl(rawUrl.trim()) : null;
  if (rawUrl.trim() && !url) throw new UserError("Paste the link to the post itself, from linkedin.com.");
  const p = await getPost(ctx, id);
  const db = await getDb();
  if (url && (await db.q("select 1 from posts where workspace_id = $1 and url = $2 and id <> $3", [ctx.workspace.id, url, p.id])).length)
    throw new UserError("Another post here already uses that link.");
  // Also adds a link later to a post that was marked as published without one.
  const done = await db.q(
    `update posts set status = 'published', published_at = coalesce(published_at, now()), url = coalesce($2, url), last_error = null, updated_at = now()
     where id = $1 and (status in ('needs_manual','approved','scheduled','published') or (status = 'failed' and approved_version = version)) returning id`, [p.id, url]);
  if (!done.length) throw new UserError("Approve the post before marking it as published.");
}

export async function deletePost(ctx: Ctx, id: string) {
  mustEdit(ctx);
  const p = await getPost(ctx, id);
  const done = await (await getDb()).q("delete from posts where id = $1 and status <> 'publishing' returning id", [p.id]);
  if (!done.length) throw new UserError("This post is being published right now.");
}

export async function saveMetrics(ctx: Ctx, id: string, m: { impressions: number; reactions: number; comments: number; reposts: number }) {
  mustEdit(ctx);
  if (Object.values(m).some((n) => !Number.isInteger(n) || n < 0 || n > 2_000_000_000)) throw new UserError("Use whole numbers, zero or more.");
  const p = await getPost(ctx, id);
  if (p.status !== "published") throw new UserError("Numbers can be added once the post is published.");
  await upsertMetrics(await getDb(), p.id, m);
}

const upsertMetrics = (db: Db, id: string, m: { impressions: number; reactions: number; comments: number; reposts: number }) =>
  db.q(`insert into metrics (post_id, impressions, reactions, comments, reposts) values ($1,$2,$3,$4,$5)
        on conflict (post_id) do update set impressions = $2, reactions = $3, comments = $4, reposts = $5, updated_at = now()`,
    [id, m.impressions, m.reactions, m.comments, m.reposts]);

/** Matches on the post link, so importing the same file twice updates numbers and never duplicates posts. */
export async function importMetrics(ctx: Ctx, authorId: string, rows: ImportRow[]) {
  mustEdit(ctx);
  if (rows.length > 2000) throw new UserError("Import up to 2,000 posts at a time.");
  return (await getDb()).tx(async (t) => {
    const [a] = await t.q("select id from authors where workspace_id = $1 and id::text = $2", [ctx.workspace.id, authorId]);
    if (!a) throw new UserError("Choose an author first.");
    let added = 0;
    for (const r of rows) {
      const [old] = await t.q<{ id: string }>("select id from posts where workspace_id = $1 and url = $2", [ctx.workspace.id, r.url]);
      let id = old?.id;
      if (id) {
        if (r.topic) await t.q("update posts set topic = $2 where id = $1", [id, r.topic]);
      } else {
        const [n] = await t.q<{ id: string }>(
          `insert into posts (workspace_id, author_id, body, topic, status, source, published_at, url)
           values ($1,$2,$3,$4,'published','import',$5,$6) returning id`, [ctx.workspace.id, authorId, r.text, r.topic, r.date, r.url]);
        id = n!.id;
        added++;
      }
      await upsertMetrics(t, id, r);
    }
    return { added, updated: rows.length - added };
  });
}

export const listIdeas = async (ctx: Ctx) =>
  (await getDb()).q<{ id: string; title: string; topic: string }>("select id, title, topic from ideas where workspace_id = $1 order by created_at desc limit 100", [ctx.workspace.id]);

export async function addIdeas(ctx: Ctx, ideas: { title: string; topic: string }[]) {
  mustEdit(ctx);
  const db = await getDb();
  for (const i of ideas) {
    if (!i.title.trim()) throw new UserError("Write the idea first.");
    await db.q("insert into ideas (workspace_id, title, topic) values ($1,$2,$3)", [ctx.workspace.id, i.title.trim().slice(0, 300), i.topic.trim().slice(0, 60)]);
  }
}
export async function deleteIdea(ctx: Ctx, id: string) {
  mustEdit(ctx);
  await (await getDb()).q("delete from ideas where workspace_id = $1 and id::text = $2", [ctx.workspace.id, id]);
}
