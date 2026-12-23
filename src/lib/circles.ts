import { randomInt } from "node:crypto";
import { hasEngagementBait } from "./coach";
import { cleanLinkedInUrl } from "./csv";
import { getDb } from "./db";
import { UserError } from "./errors";
import { limitText, plans } from "./plans";
import { getPost } from "./posts";
import type { Ctx } from "./types";
import { mustEdit } from "./accounts";

/**
 * Circles give feedback on drafts BEFORE they are published. By design there are no points, quotas,
 * reciprocity, reminders to engage, or tracking of who opened or reacted to a published post.
 * Adding any of those would turn a circle into an engagement pod, which LinkedIn prohibits.
 */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

export interface CircleRow { id: string; name: string; about: string; members: number; waiting: number }
export const listCircles = async (ctx: Ctx) =>
  (await getDb()).q<CircleRow>(
    `select c.id, c.name, c.about,
       (select count(*)::int from circle_members x where x.circle_id = c.id) members,
       (select count(*)::int from circle_drafts d where d.circle_id = c.id and d.reading_url is null and d.shared_by <> $1
          and d.shared_at > now() - interval '14 days'
          and not exists (select 1 from feedback f where f.draft_id = d.id and f.user_id = $1)) waiting
     from circles c join circle_members m on m.circle_id = c.id and m.user_id = $1 order by m.joined_at`, [ctx.user.id]);

async function mustHaveRoom(ctx: Ctx) {
  const max = plans[ctx.workspace.plan].circles;
  const [{ n } = { n: 0 }] = await (await getDb()).q<{ n: number }>("select count(*)::int n from circle_members where user_id = $1", [ctx.user.id]);
  if (n >= max) throw new UserError(`Your plan includes ${limitText(max)} ${max === 1 ? "circle" : "circles"}. Upgrade or leave one first.`);
}

export async function createCircle(ctx: Ctx, name: string, about: string) {
  if (!name.trim()) throw new UserError("Give the circle a name.");
  if (hasEngagementBait(about)) throw new UserError("Circles are for feedback on drafts, not for trading likes or comments.");
  await mustHaveRoom(ctx);
  return (await getDb()).tx(async (t) => {
    const [c] = await t.q<{ id: string }>("insert into circles (name, about, invite_code, created_by) values ($1,$2,$3,$4) returning id",
      [name.trim().slice(0, 80), about.trim().slice(0, 300), newCode(), ctx.user.id]);
    await t.q("insert into circle_members (circle_id, user_id) values ($1,$2)", [c!.id, ctx.user.id]);
    return c!.id;
  });
}

export async function joinCircle(ctx: Ctx, code: string) {
  const db = await getDb();
  const [c] = await db.q<{ id: string }>("select id from circles where invite_code = $1", [code.trim().toUpperCase()]);
  if (!c) throw new UserError("No circle has that code. Check it with the person who sent it.");
  if ((await db.q("select 1 from circle_members where circle_id = $1 and user_id = $2", [c.id, ctx.user.id])).length) return c.id;
  await mustHaveRoom(ctx);
  await db.q("insert into circle_members (circle_id, user_id) values ($1,$2) on conflict do nothing", [c.id, ctx.user.id]);
  return c.id;
}

export async function getCircle(ctx: Ctx, id: string) {
  const [c] = await (await getDb()).q<{ id: string; name: string; about: string; invite_code: string; created_by: string }>(
    "select c.* from circles c join circle_members m on m.circle_id = c.id where c.id::text = $1 and m.user_id = $2", [id, ctx.user.id]);
  if (!c) throw new UserError("You are not in that circle.");
  return c;
}

export async function circleMembers(ctx: Ctx, id: string) {
  await getCircle(ctx, id);
  return (await getDb()).q<{ id: string; name: string }>(
    "select u.id, u.name from circle_members m join users u on u.id = m.user_id where m.circle_id::text = $1 order by m.joined_at", [id]);
}

export async function leaveCircle(ctx: Ctx, id: string, memberId = ctx.user.id) {
  const c = await getCircle(ctx, id);
  if (memberId !== ctx.user.id && c.created_by !== ctx.user.id) throw new UserError("Only the person who started the circle can remove members.");
  const db = await getDb();
  await db.tx(async (t) => {
    await t.q("delete from circle_drafts where circle_id = $1 and shared_by::text = $2", [c.id, memberId]);
    await t.q("delete from circle_members where circle_id = $1 and user_id::text = $2", [c.id, memberId]);
    await t.q("delete from circles c where c.id = $1 and not exists (select 1 from circle_members m where m.circle_id = c.id)", [c.id]);
  });
}

export async function shareDraft(ctx: Ctx, postId: string, circleId: string, question: string) {
  mustEdit(ctx);
  const c = await getCircle(ctx, circleId);
  const p = await getPost(ctx, postId);
  if (p.status === "published" || p.status === "publishing") throw new UserError("Circles read drafts. This post is already out.");
  if (!p.body.trim()) throw new UserError("Write something first.");
  if (hasEngagementBait(question)) throw new UserError("Ask what you want to know about the draft. Circles are not for asking for likes or comments.");
  // Sharing again replaces the earlier snapshot, so the circle never reviews old text.
  await (await getDb()).tx(async (t) => {
    await t.q("delete from circle_drafts where circle_id = $1 and post_id = $2", [c.id, p.id]);
    await t.q("insert into circle_drafts (circle_id, post_id, shared_by, author_name, body, question) values ($1,$2,$3,$4,$5,$6)",
      [c.id, p.id, ctx.user.id, p.author_name, p.body, question.trim().slice(0, 300)]);
  });
}

export interface SharedDraft {
  id: string; author_name: string; shared_by: string; body: string; question: string; reading_url: string | null; shared_at: Date;
  feedback: { user_id: string; name: string; would_read: boolean; body: string }[];
}
const FEEDBACK = `coalesce((select json_agg(json_build_object('user_id', f.user_id, 'name', u.name, 'would_read', f.would_read, 'body', f.body) order by f.created_at)
  from feedback f join users u on u.id = f.user_id where f.draft_id = d.id), '[]'::json) feedback`;

export async function circleDrafts(ctx: Ctx, id: string) {
  const c = await getCircle(ctx, id);
  return (await getDb()).q<SharedDraft>(`select d.*, ${FEEDBACK} from circle_drafts d where d.circle_id = $1 order by d.shared_at desc limit 50`, [c.id]);
}

export async function feedbackForPost(ctx: Ctx, postId: string) {
  return (await getDb()).q<SharedDraft & { circle: string }>(
    `select d.*, c.name circle, ${FEEDBACK} from circle_drafts d join circles c on c.id = d.circle_id join posts p on p.id = d.post_id
     where p.workspace_id = $1 and p.id::text = $2 order by d.shared_at desc`, [ctx.workspace.id, postId]);
}

export async function giveFeedback(ctx: Ctx, draftId: string, wouldRead: boolean, body: string) {
  const db = await getDb();
  const [d] = await db.q<{ id: string; shared_by: string; reading_url: string | null }>(
    "select d.id, d.shared_by, d.reading_url from circle_drafts d join circle_members m on m.circle_id = d.circle_id and m.user_id = $2 where d.id::text = $1", [draftId, ctx.user.id]);
  if (!d) throw new UserError("That draft is no longer shared.");
  if (d.shared_by === ctx.user.id) throw new UserError("This is your own draft.");
  if (d.reading_url) throw new UserError("This post is already published, so feedback is closed.");
  if (body.trim().length < 15) throw new UserError("Write at least a sentence the author can act on.");
  await db.q(`insert into feedback (draft_id, user_id, would_read, body) values ($1,$2,$3,$4)
    on conflict (draft_id, user_id) do update set would_read = $3, body = $4, created_at = now()`, [d.id, ctx.user.id, wouldRead, body.trim().slice(0, 2000)]);
}

export async function addToReadingList(ctx: Ctx, draftId: string, rawUrl: string) {
  const url = cleanLinkedInUrl(rawUrl.trim());
  if (!url) throw new UserError("Paste the link to the published post, from linkedin.com.");
  const done = await (await getDb()).q("update circle_drafts set reading_url = $3 where id::text = $1 and shared_by = $2 returning id", [draftId, ctx.user.id, url]);
  if (!done.length) throw new UserError("Only the person who shared the draft can add its link.");
}
