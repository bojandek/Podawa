"use server";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import * as A from "@/lib/accounts";
import * as AI from "@/lib/ai";
import * as C from "@/lib/circles";
import { readMetricsCsv } from "@/lib/csv";
import { UserError } from "@/lib/errors";
import { appUrl } from "@/lib/linkedin";
import * as P from "@/lib/posts";
import { tick } from "@/lib/publisher";
import { chooseWorkspace, currentCtx, endSession, requireCtx, startSession } from "@/lib/session";
import { fromLocalInput } from "@/lib/time";
import type { Voice } from "@/lib/types";

export interface Result<T = undefined> { error?: string; ok?: string; data?: T }

async function act<T>(fn: () => Promise<Result<T> | void>): Promise<Result<T>> {
  try {
    const r = (await fn()) ?? {};
    revalidatePath("/app", "layout");
    return r;
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof UserError) return { error: e.message };
    console.error(e);
    return { error: "Something went wrong on our side. Try again." };
  }
}
const s = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };
const list = (v: string) => v.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 20).map((x) => x.slice(0, 60));

// Accounts
async function finishEntry(userId: string, invite: string) {
  await startSession(userId);
  if (invite) await chooseWorkspace(await A.acceptInvite(userId, invite));
}
export async function signup(f: FormData) {
  return act(async () => {
    const invite = s(f, "invite");
    if (invite && !(await A.readInvite(invite))) throw new UserError("This invite has expired or was already used. Ask for a new one.");
    await finishEntry(await A.register({ name: s(f, "name"), email: s(f, "email"), password: s(f, "password"), timezone: s(f, "timezone") }), invite);
    redirect("/app");
  });
}
export async function login(f: FormData) {
  return act(async () => { await finishEntry(await A.login(s(f, "email"), s(f, "password")), s(f, "invite")); redirect("/app"); });
}
export async function logout() { await endSession(); redirect("/"); }
export async function acceptInvite(f: FormData) {
  return act(async () => {
    const ctx = await currentCtx();
    if (!ctx) redirect("/login");
    await chooseWorkspace(await A.acceptInvite(ctx.user.id, s(f, "invite")));
    redirect("/app");
  });
}
export async function switchWorkspace(f: FormData) { await requireCtx(); await chooseWorkspace(s(f, "workspace")); redirect("/app"); }

// Posts
export async function newPost(f: FormData) {
  return act(async () => {
    const ctx = await requireCtx();
    const id = await P.createPost(ctx, s(f, "author") || (await A.listAuthors(ctx))[0]?.id || "", s(f, "body"), s(f, "topic"));
    redirect(`/app/write/${id}`);
  });
}
export async function savePost(id: string, input: { body: string; topic: string; version: number; ai: boolean }) {
  return act(async () => ({ data: await P.savePost(await requireCtx(), id, input) }));
}
export async function postStep(id: string, version: number, step: "review" | "approve" | "changes" | "unschedule" | "delete", note = "") {
  return act(async () => {
    const ctx = await requireCtx();
    if (step === "review") { await P.requestReview(ctx, id, version); return { ok: "Sent for approval." }; }
    if (step === "approve") { await P.approve(ctx, id, version); return { ok: "Approved. Pick a time below." }; }
    if (step === "changes") { await P.askForChanges(ctx, id, note); return { ok: "Sent back with your note." }; }
    if (step === "unschedule") { await P.unschedule(ctx, id); return { ok: "Taken off the schedule." }; }
    if (step === "delete") { await P.deletePost(ctx, id); redirect("/app/write"); }
  });
}
export async function schedulePost(id: string, local: string | "now") {
  return act(async () => {
    const ctx = await requireCtx();
    if (local === "now") {
      await P.schedule(ctx, id, new Date());
      await tick();
      const p = await P.getPost(ctx, id);
      return p.status === "published" ? { ok: "Published." } : {};
    }
    const at = fromLocalInput(local, (await P.getPost(ctx, id)).timezone);
    if (!at) throw new UserError("Pick a valid date and time.");
    await P.schedule(ctx, id, at);
    return { ok: "Scheduled." };
  });
}
export async function markPublished(id: string, url: string) {
  return act(async () => { await P.markPublished(await requireCtx(), id, url); return { ok: "Marked as published." }; });
}
export async function saveMetrics(id: string, f: FormData) {
  return act(async () => {
    const n = (k: string) => (s(f, k).trim() === "" ? 0 : Number(s(f, k)));
    if (s(f, "impressions").trim() === "") throw new UserError("Enter the number of impressions.");
    await P.saveMetrics(await requireCtx(), id, { impressions: n("impressions"), reactions: n("reactions"), comments: n("comments"), reposts: n("reposts") });
    return { ok: "Numbers saved." };
  });
}
export async function importCsv(f: FormData) {
  return act(async () => {
    const ctx = await requireCtx();
    const file = f.get("file");
    if (!(file instanceof File) || !file.size) throw new UserError("Choose a CSV file.");
    if (file.size > 900_000) throw new UserError("That file is over 900 KB. Split it into smaller ones.");
    const { rows, errors } = readMetricsCsv(await file.text());
    if (!rows.length) throw new UserError(errors.slice(0, 3).join(" ") || "No posts found in that file.");
    const r = await P.importMetrics(ctx, s(f, "author"), rows);
    return { ok: `${r.added} added, ${r.updated} updated.${errors.length ? ` ${errors.length} skipped: ${errors.slice(0, 3).join(" ")}` : ""}` };
  });
}

// Ideas and AI
export async function addIdea(f: FormData) {
  return act(async () => P.addIdeas(await requireCtx(), [{ title: s(f, "title"), topic: s(f, "topic") }]));
}
export async function deleteIdea(f: FormData) { return act(async () => P.deleteIdea(await requireCtx(), s(f, "id"))); }
export async function aiIdeas(f: FormData) {
  return act(async () => {
    const ctx = await requireCtx();
    const { ideas } = await AI.aiIdeas(ctx, await A.getAuthor(ctx, s(f, "author")), null);
    await P.addIdeas(ctx, ideas.slice(0, 6));
    return { ok: `${Math.min(ideas.length, 6)} ideas added.` };
  });
}
const cap = (t: string, n = 6000) => { if (!t.trim()) throw new UserError("Write something first."); return t.slice(0, n); };
export async function aiDraft(authorId: string, idea: string) {
  return act(async () => { const c = await requireCtx(); return { data: (await AI.aiDraft(c, await A.getAuthor(c, authorId), cap(idea))).drafts }; });
}
export async function aiHooks(authorId: string, body: string) {
  return act(async () => { const c = await requireCtx(); return { data: (await AI.aiHooks(c, await A.getAuthor(c, authorId), cap(body))).hooks }; });
}
export async function aiRewrite(authorId: string, body: string, wish: string) {
  return act(async () => { const c = await requireCtx(); return { data: await AI.aiRewrite(c, await A.getAuthor(c, authorId), cap(body), cap(wish, 300)) }; });
}

// Circles
export async function createCircle(f: FormData) {
  return act(async () => { const id = await C.createCircle(await requireCtx(), s(f, "name"), s(f, "about")); redirect(`/app/circles/${id}`); });
}
export async function joinCircle(f: FormData) {
  return act(async () => { const id = await C.joinCircle(await requireCtx(), s(f, "code")); redirect(`/app/circles/${id}`); });
}
export async function leaveCircle(f: FormData) {
  return act(async () => {
    const member = s(f, "member");
    await C.leaveCircle(await requireCtx(), s(f, "circle"), member || undefined);
    if (!member) redirect("/app/circles");
  });
}
export async function shareDraft(postId: string, circleId: string, question: string) {
  return act(async () => { await C.shareDraft(await requireCtx(), postId, circleId, question); return { ok: "Shared. Their notes will show up here." }; });
}
export async function giveFeedback(f: FormData) {
  return act(async () => {
    if (!s(f, "read")) throw new UserError("Say whether you would keep reading.");
    await C.giveFeedback(await requireCtx(), s(f, "draft"), s(f, "read") === "yes", s(f, "body"));
    return { ok: "Sent to the author." };
  });
}
export async function addToReadingList(f: FormData) {
  return act(async () => C.addToReadingList(await requireCtx(), s(f, "draft"), s(f, "url")));
}

// Settings
export async function updateAuthor(f: FormData) {
  return act(async () => {
    const voice: Voice = {
      audience: s(f, "audience").slice(0, 300), tone: s(f, "tone").slice(0, 300), topics: list(s(f, "topics")), avoid: list(s(f, "avoid")),
      samples: s(f, "samples").slice(0, 8000), language: s(f, "language").slice(0, 40) || "English",
    };
    await A.updateAuthor(await requireCtx(), s(f, "id"), { name: s(f, "name"), headline: s(f, "headline"), timezone: s(f, "timezone"), voice });
    return { ok: "Saved." };
  });
}
export async function addAuthor(f: FormData) { return act(async () => { await A.addAuthor(await requireCtx(), s(f, "name")); return { ok: "Author added." }; }); }
export async function updateWorkspace(f: FormData) {
  return act(async () => { await A.updateWorkspace(await requireCtx(), s(f, "name"), s(f, "policy")); return { ok: "Saved." }; });
}
export async function createInvite(f: FormData) {
  return act(async () => ({ data: `${appUrl()}/invite/${await A.createInvite(await requireCtx(), s(f, "role"))}` }));
}
export async function removeMember(f: FormData) { return act(async () => A.removeMember(await requireCtx(), s(f, "user"))); }
