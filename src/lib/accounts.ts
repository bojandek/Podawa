import { hashPassword, hashToken, newToken, verifyPassword } from "./crypto";
import { getDb } from "./db";
import { UserError } from "./errors";
import { plans, type PlanId } from "./plans";
import { validZone } from "./time";
import type { Author, Ctx, Role, Voice } from "./types";

const SESSION_DAYS = 30;

export async function register(input: { name: string; email: string; password: string; timezone: string }) {
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserError("Enter a valid email address.");
  if (input.password.length < 10) throw new UserError("Use at least 10 characters for the password.");
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new UserError("Enter your name.");
  const hash = await hashPassword(input.password);
  const db = await getDb();
  return db.tx(async (t) => {
    const [user] = await t.q<{ id: string }>(
      "insert into users (email, name, password_hash) values ($1,$2,$3) on conflict (email) do nothing returning id", [email, name, hash]);
    if (!user) throw new UserError("There is already an account with this email. Log in instead.");
    const [ws] = await t.q<{ id: string }>("insert into workspaces (name) values ($1) returning id", [`${name}'s desk`]);
    await t.q("insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner')", [ws!.id, user.id]);
    await t.q("insert into authors (workspace_id, name, timezone) values ($1,$2,$3)",
      [ws!.id, name, validZone(input.timezone) ? input.timezone : "Europe/Sarajevo"]);
    return user.id;
  });
}

// Compared against when the email is unknown, so both paths take the same time.
const decoy = hashPassword("no such user");

export async function login(emailRaw: string, password: string) {
  const email = emailRaw.trim().toLowerCase();
  const db = await getDb();
  await db.q("delete from login_attempts where at < now() - interval '15 minutes'");
  const [{ n } = { n: 0 }] = await db.q<{ n: number }>("select count(*)::int n from login_attempts where key = $1", [email]);
  if (n >= 8) throw new UserError("Too many attempts. Try again in 15 minutes.");
  await db.q("insert into login_attempts (key) values ($1)", [email]);
  const [u] = await db.q<{ id: string; password_hash: string }>("select id, password_hash from users where email = $1", [email]);
  const ok = await verifyPassword(password, u?.password_hash ?? (await decoy));
  if (!u || !ok) throw new UserError("That email and password do not match.");
  await db.q("delete from login_attempts where key = $1", [email]);
  return u.id;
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
const AUTHOR_COLS = "id, name, headline, timezone, voice, linkedin_sub, linkedin_expires_at";
export const listAuthors = async (ctx: Ctx) =>
  (await getDb()).q<Author>(`select ${AUTHOR_COLS} from authors where workspace_id = $1 order by created_at`, [ctx.workspace.id]);

export async function getAuthor(ctx: Ctx, id: string) {
  const [a] = await (await getDb()).q<Author>(`select ${AUTHOR_COLS} from authors where workspace_id = $1 and id::text = $2`, [ctx.workspace.id, id]);
  if (!a) throw new UserError("That author does not exist.");
  return a;
}

export async function addAuthor(ctx: Ctx, name: string) {
  mustOwn(ctx);
  if (!name.trim()) throw new UserError("Enter the author's name.");
  const max = plans[ctx.workspace.plan].authors;
  await (await getDb()).tx(async (t) => {
    await t.q("select 1 from workspaces where id = $1 for update", [ctx.workspace.id]);
    const [{ n } = { n: 0 }] = await t.q<{ n: number }>("select count(*)::int n from authors where workspace_id = $1", [ctx.workspace.id]);
    if (n >= max) throw new UserError(`Your plan includes ${max} ${max === 1 ? "author" : "authors"}. Upgrade to add more.`);
    await t.q("insert into authors (workspace_id, name) values ($1,$2)", [ctx.workspace.id, name.trim().slice(0, 80)]);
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
