import { APP } from "./brand";
import { hashPassword, hashToken, newToken, verifyPassword } from "./crypto";
import { getDb } from "./db";
import { UserError } from "./errors";
import { sendMail } from "./mail";
import { plans, type PlanId } from "./plans";
import { DAYS, validZone } from "./time";
import type { Author, Ctx, Role, Slot, Voice } from "./types";

const SESSION_DAYS = 30;

function cleanEmail(raw: string) {
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserError("Enter a valid email address.");
  return email;
}
function checkPassword(pw: string) {
  if (pw.length < 10) throw new UserError("Use at least 10 characters for the password.");
  if (pw.length > 200) throw new UserError("Use at most 200 characters for the password.");
}

/** Counts one attempt and says whether the key is still within its limit for the last 15 minutes. */
async function attempt(key: string, max: number) {
  const db = await getDb();
  await db.q("delete from login_attempts where at < now() - interval '15 minutes'");
  const [{ n } = { n: 0 }] = await db.q<{ n: number }>("select count(*)::int n from login_attempts where key = $1", [key]);
  if (n >= max) return false;
  await db.q("insert into login_attempts (key) values ($1)", [key]);
  return true;
}
const forget = async (key: string) => (await getDb()).q("delete from login_attempts where key = $1", [key]);
const TOO_MANY = "Too many attempts. Try again in 15 minutes.";

export async function register(input: { name: string; email: string; password: string; timezone: string }) {
  const email = cleanEmail(input.email);
  checkPassword(input.password);
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new UserError("Enter your name.");
  const hash = await hashPassword(input.password);
  const db = await getDb();
  const id = await db.tx(async (t) => {
    const [user] = await t.q<{ id: string }>(
      "insert into users (email, name, password_hash) values ($1,$2,$3) on conflict (email) do nothing returning id", [email, name, hash]);
    if (!user) throw new UserError("There is already an account with this email. Log in instead.");
    const [ws] = await t.q<{ id: string }>("insert into workspaces (name) values ($1) returning id", [`${name}'s desk`]);
    await t.q("insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner')", [ws!.id, user.id]);
    await t.q("insert into authors (workspace_id, name, timezone) values ($1,$2,$3)",
      [ws!.id, name, validZone(input.timezone) ? input.timezone : "UTC"]);
    return user.id;
  });
  await sendVerification(id);
  return id;
}

// Compared against when the email is unknown, so both paths take the same time.
const decoy = hashPassword("no such user");

export async function login(emailRaw: string, password: string) {
  const email = emailRaw.trim().toLowerCase();
  if (!(await attempt(email, 8))) throw new UserError(TOO_MANY);
  const db = await getDb();
  const [u] = await db.q<{ id: string; password_hash: string }>("select id, password_hash from users where email = $1", [email]);
  const ok = await verifyPassword(password, u?.password_hash ?? (await decoy));
  if (!u || !ok) throw new UserError("That email and password do not match.");
  await forget(email);
  return u.id;
}

// Links sent by email
async function newLink(userId: string, email: string, kind: "verify" | "reset", hours: number) {
  const token = newToken();
  const db = await getDb();
  await db.q("delete from email_tokens where expires_at < now()");
  await db.q("insert into email_tokens (token_hash, user_id, kind, email, expires_at) values ($1,$2,$3,$4, now() + make_interval(hours => $5))",
    [hashToken(token), userId, kind, email, hours]);
  return `/${kind}/${token}`;
}

export async function sendVerification(userId: string) {
  const [u] = await (await getDb()).q<{ email: string }>("select email from users where id = $1 and email_verified_at is null", [userId]);
  if (!u) return;
  if (!(await attempt(`verify:${userId}`, 3))) throw new UserError("We sent a few already. Check your spam folder, or try again in 15 minutes.");
  await sendMail({
    to: u.email, subject: `Confirm your email for ${APP}`, label: "Confirm this address", path: await newLink(userId, u.email, "verify", 7 * 24),
    body: "Press the button so we can tell you when a post needs approval or is due.\n\nIf you did not create an account, ignore this email.",
  });
}

export async function readEmailToken(token: string, kind: "verify" | "reset") {
  const [r] = await (await getDb()).q<{ email: string }>(
    `select u.email from email_tokens e join users u on u.id = e.user_id and u.email = e.email
     where e.token_hash = $1 and e.kind = $2 and e.expires_at > now()`, [hashToken(token), kind]);
  return r?.email ?? null;
}

export async function verifyEmail(token: string) {
  const [r] = await (await getDb()).q(
    `with used as (delete from email_tokens where token_hash = $1 and kind = 'verify' and expires_at > now() returning user_id, email)
     update users u set email_verified_at = coalesce(email_verified_at, now()) from used where u.id = used.user_id and u.email = used.email returning u.id`, [hashToken(token)]);
  if (!r) throw new UserError("This link has expired or was already used. Ask for a new one in Settings.");
}

/** Says nothing about whether the account exists. The caller shows the same answer either way. */
export async function requestReset(emailRaw: string) {
  const email = emailRaw.trim().toLowerCase();
  if (!(await attempt(`reset:${email}`, 3))) return;
  const [u] = await (await getDb()).q<{ id: string }>("select id from users where email = $1", [email]);
  if (!u) return;
  await sendMail({
    to: email, subject: `Choose a new password for ${APP}`, label: "Choose a new password", path: await newLink(u.id, email, "reset", 1),
    body: "Someone asked for a new password for this account. The link works once, for one hour.\n\nIf it was not you, ignore this email and your password stays the same.",
  });
}

export async function resetPassword(token: string, password: string) {
  checkPassword(password);
  const hash = await hashPassword(password);
  const db = await getDb();
  return db.tx(async (t) => {
    const [r] = await t.q<{ id: string; email: string }>(
      `with used as (delete from email_tokens where token_hash = $1 and kind = 'reset' and expires_at > now() returning user_id, email)
       update users u set password_hash = $2, email_verified_at = coalesce(email_verified_at, now())
       from used where u.id = used.user_id and u.email = used.email returning u.id, u.email`, [hashToken(token), hash]);
    if (!r) throw new UserError("This link has expired or was already used. Ask for a new one.");
    // Whoever knew the old password, or holds another link, is out.
    await t.q("delete from sessions where user_id = $1", [r.id]);
    await t.q("delete from email_tokens where user_id = $1", [r.id]);
    await t.q("delete from login_attempts where key = $1", [r.email]);
    return r.id;
  });
}

// The person's own account
export async function getAccount(ctx: Ctx) {
  const [u] = await (await getDb()).q<{ verified: boolean; notify: boolean; steps_hidden: boolean }>("select email_verified_at is not null verified, notify, steps_hidden from users where id = $1", [ctx.user.id]);
  return u ?? { verified: false, notify: true, steps_hidden: false };
}

async function confirmPassword(ctx: Ctx, password: string) {
  const key = `confirm:${ctx.user.id}`;
  if (!(await attempt(key, 8))) throw new UserError(TOO_MANY);
  const [u] = await (await getDb()).q<{ password_hash: string }>("select password_hash from users where id = $1", [ctx.user.id]);
  if (!u || !(await verifyPassword(password, u.password_hash))) throw new UserError("That is not your current password.");
  await forget(key);
}

export async function updateProfile(ctx: Ctx, name: string, notify: boolean) {
  if (!name.trim()) throw new UserError("Enter your name.");
  await (await getDb()).q("update users set name = $2, notify = $3 where id = $1", [ctx.user.id, name.trim().slice(0, 80), notify]);
}

export async function hideSteps(ctx: Ctx) {
  await (await getDb()).q("update users set steps_hidden = true where id = $1", [ctx.user.id]);
}

export async function changeEmail(ctx: Ctx, emailRaw: string, password: string) {
  const email = cleanEmail(emailRaw);
  if (email === ctx.user.email) throw new UserError("That is already your email.");
  await confirmPassword(ctx, password);
  const { verified } = await getAccount(ctx);
  await (await getDb()).tx(async (t) => {
    if ((await t.q("select 1 from users where email = $1", [email])).length) throw new UserError("Another account already uses that email.");
    await t.q("update users set email = $2, email_verified_at = null where id = $1", [ctx.user.id, email]);
    await t.q("delete from email_tokens where user_id = $1", [ctx.user.id]);
  });
  await forget(`verify:${ctx.user.id}`);
  await sendVerification(ctx.user.id);
  if (verified) await sendMail({
    to: ctx.user.email, subject: `Your ${APP} email was changed`, label: `Open ${APP}`, path: "/login",
    body: `Your account now uses ${email}. If you did not do this, choose a new password right away${process.env.CONTACT_EMAIL ? ` and write to ${process.env.CONTACT_EMAIL}` : ""}.`,
  });
}

/** Ends every session. The caller opens a fresh one for the person who made the change. */
export async function changePassword(ctx: Ctx, current: string, next: string) {
  checkPassword(next);
  await confirmPassword(ctx, current);
  const hash = await hashPassword(next);
  await (await getDb()).tx(async (t) => {
    await t.q("update users set password_hash = $2 where id = $1", [ctx.user.id, hash]);
    await t.q("delete from sessions where user_id = $1", [ctx.user.id]);
    await t.q("delete from email_tokens where user_id = $1 and kind = 'reset'", [ctx.user.id]);
  });
}

/** Everything the person and the workspaces they own have stored here, without passwords or tokens. */
export async function exportData(ctx: Ctx) {
  const db = await getDb(), id = ctx.user.id;
  const own = "workspace_id in (select workspace_id from memberships where user_id = $1 and role = 'owner')";
  const [account, workspaces, authors, posts, history, images, ideas, circles, shared, feedback] = await Promise.all([
    db.q("select email, name, created_at, email_verified_at, notify from users where id = $1", [id]),
    db.q("select w.id, w.name, w.plan, w.billing_status, w.created_at, m.role from memberships m join workspaces w on w.id = m.workspace_id where m.user_id = $1", [id]),
    db.q(`select id, workspace_id, name, headline, timezone, voice, slots, linkedin_sub, linkedin_expires_at, created_at from authors where ${own}`, [id]),
    db.q(`select p.id, p.workspace_id, p.author_id, p.body, p.topic, p.status, p.ai_assisted, p.review_note, p.scheduled_at, p.published_at, p.url, p.created_at, p.updated_at,
        m.impressions, m.reactions, m.comments, m.reposts from posts p left join metrics m on m.post_id = p.id where p.${own} order by p.created_at`, [id]),
    db.q(`select h.post_id, h.version, h.body, h.status, h.written_at from post_history h join posts p on p.id = h.post_id where p.${own} order by h.post_id, h.version`, [id]),
    db.q(`select i.post_id, i.alt, i.mime, encode(i.data, 'base64') data_base64 from post_images i join posts p on p.id = i.post_id where p.${own} order by i.post_id, i.created_at`, [id]),
    db.q(`select workspace_id, title, topic, created_at from ideas where ${own}`, [id]),
    db.q("select c.name, c.about, m.joined_at from circle_members m join circles c on c.id = m.circle_id where m.user_id = $1", [id]),
    db.q("select body, question, reading_url, shared_at from circle_drafts where shared_by = $1", [id]),
    db.q("select would_read, body, created_at from feedback where user_id = $1", [id]),
  ]);
  return { exported_at: new Date(), account: account[0], workspaces, authors, posts, earlier_versions: history, images, ideas, circles, shared_drafts: shared, feedback_given: feedback };
}

export async function deleteAccount(ctx: Ctx, password: string) {
  await confirmPassword(ctx, password);
  const id = ctx.user.id;
  await (await getDb()).tx(async (t) => {
    const owned = await t.q<{ id: string; paying: boolean }>(
      `select w.id, w.billing_status in ('active','trialing','past_due') and w.billing_ends_at is null paying
       from workspaces w join memberships m on m.workspace_id = w.id where m.user_id = $1 and m.role = 'owner' for update of w`, [id]);
    if (owned.some((w) => w.paying)) throw new UserError("Cancel your paid plan first, so you are not charged again.");
    // Circles belong to their members, so they pass to the person who has been there longest.
    await t.q(`update circles c set created_by = n.user_id from (
        select distinct on (circle_id) circle_id, user_id from circle_members where user_id <> $1 order by circle_id, joined_at) n
      where n.circle_id = c.id and c.created_by = $1`, [id]);
    await t.q("delete from workspaces where id = any($1::uuid[])", [owned.map((w) => w.id)]);
    await t.q("delete from login_attempts where key = $1", [ctx.user.email]);
    await t.q("delete from users where id = $1", [id]);
  });
}

export async function openSession(userId: string) {
  const token = newToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  const db = await getDb();
  await db.q("delete from sessions where expires_at < now()");
  await db.q("insert into sessions (token_hash, user_id, expires_at) values ($1,$2,$3)", [hashToken(token), userId, expires]);
  return { token, expires };
}

export async function closeSession(token: string) {
  await (await getDb()).q("delete from sessions where token_hash = $1", [hashToken(token)]);
}

export async function resolveSession(token: string, workspaceId?: string): Promise<Ctx | null> {
  const rows = await (await getDb()).q<Record<string, string>>(
    `select u.id uid, u.name uname, u.email, w.id wid, w.name wname, w.plan, w.approval_policy, m.role
     from sessions s join users u on u.id = s.user_id
     join memberships m on m.user_id = u.id join workspaces w on w.id = m.workspace_id
     where s.token_hash = $1 and s.expires_at > now() order by m.created_at`, [hashToken(token)]);
  const r = rows.find((x) => x.wid === workspaceId) ?? rows[0];
  if (!r) return null;
  return {
    user: { id: r.uid!, name: r.uname!, email: r.email! },
    workspace: { id: r.wid!, name: r.wname!, plan: r.plan as PlanId, approval_policy: r.approval_policy as "team" },
    role: r.role as Role,
  };
}

export const listWorkspaces = async (userId: string) =>
  (await getDb()).q<{ id: string; name: string }>(
    "select w.id, w.name from memberships m join workspaces w on w.id = m.workspace_id where m.user_id = $1 order by m.created_at", [userId]);

export function mustEdit(ctx: Ctx) {
  if (ctx.role === "client") throw new UserError("Your role can read and approve posts, but not change them.");
}
export function mustOwn(ctx: Ctx) {
  if (ctx.role !== "owner") throw new UserError("Only the workspace owner can do this.");
}

export const listMembers = async (ctx: Ctx) =>
  (await getDb()).q<{ id: string; name: string; email: string; role: Role }>(
    "select u.id, u.name, u.email, m.role from memberships m join users u on u.id = m.user_id where m.workspace_id = $1 order by m.created_at", [ctx.workspace.id]);

export async function createInvite(ctx: Ctx, role: string) {
  mustOwn(ctx);
  if (role !== "editor" && role !== "client") throw new UserError("Choose a role for the invite.");
  const token = newToken();
  await (await getDb()).q("insert into invites (token_hash, workspace_id, role, expires_at) values ($1,$2,$3, now() + interval '7 days')",
    [hashToken(token), ctx.workspace.id, role]);
  return token;
}

export async function readInvite(token: string) {
  const [r] = await (await getDb()).q<{ name: string; role: Role }>(
    `select w.name, i.role from invites i join workspaces w on w.id = i.workspace_id
     where i.token_hash = $1 and i.used_at is null and i.expires_at > now()`, [hashToken(token)]);
  return r ?? null;
}

export async function acceptInvite(userId: string, token: string) {
  const db = await getDb();
  return db.tx(async (t) => {
    const [i] = await t.q<{ workspace_id: string; role: Role }>(
      "update invites set used_at = now() where token_hash = $1 and used_at is null and expires_at > now() returning workspace_id, role", [hashToken(token)]);
    if (!i) throw new UserError("This invite has expired or was already used. Ask for a new one.");
    await t.q("insert into memberships (workspace_id, user_id, role) values ($1,$2,$3) on conflict do nothing", [i.workspace_id, userId, i.role]);
    return i.workspace_id;
  });
}

export async function removeMember(ctx: Ctx, userId: string) {
  mustOwn(ctx);
  if (userId === ctx.user.id) throw new UserError("You cannot remove yourself from your own workspace.");
  await (await getDb()).q("delete from memberships where workspace_id = $1 and user_id = $2 and role <> 'owner'", [ctx.workspace.id, userId]);
}

export async function updateWorkspace(ctx: Ctx, name: string, policy: string) {
  mustOwn(ctx);
  if (!name.trim()) throw new UserError("Give the workspace a name.");
  if (policy !== "team" && policy !== "owner_or_client") throw new UserError("Choose who can approve.");
  await (await getDb()).q("update workspaces set name = $2, approval_policy = $3 where id = $1", [ctx.workspace.id, name.trim().slice(0, 80), policy]);
}

// Authors: the people whose profiles the workspace writes for.
const AUTHOR_COLS = "id, name, headline, timezone, voice, slots, linkedin_sub, linkedin_expires_at";
export const listAuthors = async (ctx: Ctx) =>
  (await getDb()).q<Author>(`select ${AUTHOR_COLS} from authors where workspace_id = $1 order by created_at`, [ctx.workspace.id]);

export async function getAuthor(ctx: Ctx, id: string) {
  const [a] = await (await getDb()).q<Author>(`select ${AUTHOR_COLS} from authors where workspace_id = $1 and id::text = $2`, [ctx.workspace.id, id]);
  if (!a) throw new UserError("That author does not exist.");
  return a;
}

export async function addAuthor(ctx: Ctx, name: string, timezone = "") {
  mustOwn(ctx);
  if (!name.trim()) throw new UserError("Enter the author's name.");
  const max = plans[ctx.workspace.plan].authors;
  await (await getDb()).tx(async (t) => {
    await t.q("select 1 from workspaces where id = $1 for update", [ctx.workspace.id]);
    const [{ n } = { n: 0 }] = await t.q<{ n: number }>("select count(*)::int n from authors where workspace_id = $1", [ctx.workspace.id]);
    if (n >= max) throw new UserError(`Your plan includes ${max} ${max === 1 ? "author" : "authors"}. Upgrade to add more.`);
    await t.q("insert into authors (workspace_id, name, timezone) values ($1,$2,$3)", [ctx.workspace.id, name.trim().slice(0, 80), timezone && validZone(timezone) ? timezone : "UTC"]);
  });
}

/** Takes the author's posts and numbers along. */
export async function removeAuthor(ctx: Ctx, id: string) {
  mustOwn(ctx);
  const a = await getAuthor(ctx, id);
  await (await getDb()).tx(async (t) => {
    await t.q("select 1 from workspaces where id = $1 for update", [ctx.workspace.id]);
    if ((await t.q("select 1 from authors where workspace_id = $1", [ctx.workspace.id])).length < 2) throw new UserError("A workspace needs at least one author.");
    if ((await t.q("select 1 from posts where author_id = $1 and status = 'publishing'", [a.id])).length) throw new UserError("One of their posts is being published right now. Try again in a minute.");
    await t.q("delete from authors where id = $1", [a.id]);
  });
}

export async function updateAuthor(ctx: Ctx, id: string, a: { name: string; headline: string; timezone: string; voice: Voice }) {
  mustEdit(ctx);
  if (!a.name.trim()) throw new UserError("Enter the author's name.");
  if (!validZone(a.timezone)) throw new UserError("That time zone is not recognised.");
  await getAuthor(ctx, id);
  await (await getDb()).q("update authors set name=$2, headline=$3, timezone=$4, voice=$5 where id::text = $1",
    [id, a.name.trim().slice(0, 80), a.headline.trim().slice(0, 220), a.timezone, JSON.stringify(a.voice)]);
}

const PER_DAY = 5;
export async function saveSlots(ctx: Ctx, id: string, slots: Slot[]) {
  mustEdit(ctx);
  const a = await getAuthor(ctx, id);
  const clean = [...new Map(slots.map((s) => [`${s.day} ${s.time}`, s])).values()].sort((x, y) => x.day - y.day || x.time.localeCompare(y.time));
  if (clean.some((s) => !Number.isInteger(s.day) || s.day < 0 || s.day > 6 || !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time))) throw new UserError("Write times as 09:00, with commas between them.");
  if (DAYS.some((_, d) => clean.filter((s) => s.day === d).length > PER_DAY)) throw new UserError(`Pick at most ${PER_DAY} times a day.`);
  await (await getDb()).q("update authors set slots = $2 where id = $1", [a.id, JSON.stringify(clean)]);
}
