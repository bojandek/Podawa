"use client";
import { ArrowLeft, Sparkles, ThumbsDown, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { aiDraft, aiHooks, aiRewrite, markPublished, postStep, saveMetrics, savePost, schedulePost, shareDraft, type Result } from "@/app/actions";
import { coach } from "@/lib/coach";
import { pretty } from "@/lib/time";
import type { OldText } from "@/lib/posts";
import type { Post } from "@/lib/types";
import { CoachPanel, MarkedEditor, Preview } from "./draft";
import { ActionForm, CopyButton, Note } from "./form";
import { HistoryPanel } from "./history";
import { Pictures } from "./pictures";
import { paper, StatusChip } from "./ui";

interface Props {
  post: Post; canEdit: boolean; canApprove: boolean; connected: boolean; linkedinOn: boolean; ai: { ready: boolean; left: number; trains: boolean };
  circles: { id: string; name: string }[]; suggested: string; free: string | null; history: OldText[]; maxImages: number;
  feedback: { id: string; circle: string; stale: boolean; notes: { user_id: string; name: string; would_read: boolean; body: string }[] }[];
}
type Tab = "coach" | "ai" | "circle" | "history" | "preview";

export function Editor(p: Props) {
  const { post } = p;
  const router = useRouter();
  const locked = !p.canEdit || post.status === "published" || post.status === "publishing";
  const [body, setBody] = useState(post.body);
  const [topic, setTopic] = useState(post.topic);
  const [saved, setSaved] = useState({ body: post.body, topic: post.topic, version: post.version });
  const [state, setState] = useState<"saved" | "saving" | "error">("saved");
  const [saveError, setSaveError] = useState("");
  const [tab, setTab] = useState<Tab>("coach");
  const [note, setNote] = useState<Result<unknown>>({});
  const [pending, start] = useTransition();
  const usedAi = useRef(false);
  const aiJustNow = useRef(false);
  const dirty = body !== saved.body || topic !== saved.topic;
  const slow = useDeferredValue(body);
  const report = useMemo(() => coach(slow), [slow]);

  const inFlight = useRef<Promise<number | null> | null>(null);
  const latest = useRef({ body, topic, saved });
  latest.current = { body, topic, saved };

  /** Saves one at a time and returns the version on the server, or null when saving failed. */
  const flush = useCallback(async (): Promise<number | null> => {
    while (inFlight.current) await inFlight.current;
    const now = latest.current;
    if (now.body === now.saved.body && now.topic === now.saved.topic) return now.saved.version;
    setState("saving");
    const job = (async () => {
      const r = await savePost(post.id, { body: now.body, topic: now.topic, version: now.saved.version, ai: aiJustNow.current })
        .catch((): Result<{ version: number }> => ({ error: "Not saved. Check your connection." }));
      if (r.error || !r.data) { setState("error"); setSaveError(r.error ?? "Not saved."); return null; }
      const next = { body: now.body, topic: now.topic, version: r.data.version };
      latest.current.saved = next;
      if (latest.current.body === now.body) aiJustNow.current = false;
      setSaved(next); setState("saved"); setSaveError("");
      return r.data.version;
    })();
    inFlight.current = job;
    const v = await job;
    inFlight.current = null;
    return v;
  }, [post.id]);

  /** Pictures count as part of the version, so they wait their turn with the saves. Returns what went wrong, or nothing. */
  const change = useCallback(async (fn: (version: number) => Promise<Result<{ version: number }>>) => {
    setNote({});
    if ((await flush()) === null) return "Save the text first.";
    let error = "";
    const job = fn(latest.current.saved.version).catch((): Result<{ version: number }> => ({ error: "No connection. Try again." })).then((r) => {
      if (!r.data) { error = r.error ?? "That did not work. Try again."; return null; }
      latest.current.saved = { ...latest.current.saved, version: r.data.version };
      setSaved(latest.current.saved);
      return r.data.version;
    });
    inFlight.current = job;
    await job;
    inFlight.current = null;
    router.refresh();
    return error;
  }, [flush, router]);

  useEffect(() => {
    if (!dirty || locked) return;
    const t = setTimeout(() => void flush(), 900);
    return () => clearTimeout(t);
  }, [body, topic, dirty, locked, flush]);
  useEffect(() => { if (dirty) setNote({}); }, [dirty]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const go = (fn: (version: number) => Promise<Result<unknown>>) => start(async () => {
    const v = await flush();
    if (v === null) return;
    setNote((await fn(v).catch(() => ({ error: "No connection. Try again." }))) ?? {});
    router.refresh();
  });
  const step = (s: Parameters<typeof postStep>[2], text = "") => go((v) => postStep(post.id, v, s, text));
  const use = (text: string) => { usedAi.current = aiJustNow.current = true; setBody(text); };

  const notes = p.feedback.reduce((n, f) => n + f.notes.length, 0);
  const tabs: [Tab, string][] = [["coach", "Coach"], ...(locked ? [] : [["ai", "AI"] as [Tab, string]]), ["circle", notes ? `Circle (${notes})` : "Circle"], ["history", "History"], ["preview", "Preview"]];
  // Text on screen that the server has not seen yet is always an unapproved draft.
  const status = body !== saved.body && !locked ? "draft" : post.status;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href="/app/write" className="btn btn-quiet -ml-3"><ArrowLeft size={18} aria-hidden /> All posts</Link>
        <StatusChip status={status} />
        {(post.ai_assisted || usedAi.current) && <span className="chip border text-soft"><Sparkles size={14} aria-hidden /> AI-assisted</span>}
        <span aria-live="polite" className={`ml-auto text-sm ${state === "error" ? "font-medium text-red" : "text-soft"}`}>
          {locked ? "" : state === "error" ? saveError : state === "saving" || dirty ? "Saving…" : "Saved"}
        </span>
      </div>
      <h1 className="sr-only">Edit post for {post.author_name}</h1>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {post.review_note && status === "draft" && <p className="mb-4 rounded-lg bg-paper-gold px-4 py-3 "><strong>Changes asked:</strong> {post.review_note}</p>}
          {post.last_error && ["failed", "needs_manual"].includes(status) && <p className="mb-4 rounded-lg bg-red-wash px-4 py-3 text-red">{post.last_error}</p>}
          <MarkedEditor label="Post text" value={body} onChange={setBody} checks={tab === "coach" ? report.checks : []} disabled={locked} rows={15} stock={status === "failed" ? "bg-card" : paper[status]} placeholder="What happened, and why should a stranger care?" />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2"><span className="text-sm font-semibold">Topic</span><input className="field w-44" value={topic} maxLength={60} disabled={locked} onChange={(e) => setTopic(e.target.value)} placeholder="For insights" /></label>
            <p className={`text-sm tabular-nums ${report.chars > 3000 ? "font-semibold text-red" : "text-soft"}`}>{report.chars} / 3000 for {post.author_name}</p>
          </div>

          <Pictures postId={post.id} images={post.images} locked={locked} change={change} max={p.maxImages} />

          <section aria-label="Publishing" className="card mt-6 p-4 sm:p-5">
            <Publishing {...p} status={status} pending={pending} step={step} go={go} text={body} blockers={report.blockers} />
            <div className="mt-3 empty:hidden"><Note r={note} /></div>
          </section>
          {post.status === "published" && p.canEdit && <Numbers post={post} />}
          {p.canEdit && post.status !== "publishing" && <Delete run={() => step("delete")} pending={pending} />}
        </div>

        <div className="min-w-0">
          <div role="tablist" aria-label="Help" className="mb-5 flex overflow-x-auto border-b">
            {tabs.map(([k, t]) => <button key={k} role="tab" id={`tab-${k}`} aria-selected={tab === k} aria-controls="help-panel" onClick={() => setTab(k)} className={`-mb-px min-h-11 border-b-3 px-3 font-semibold ${tab === k ? "border-ink text-ink" : "border-transparent text-soft hover:text-ink"}`}>{t}</button>)}
          </div>
          <div role="tabpanel" id="help-panel" aria-labelledby={`tab-${tab}`}>
            {tab === "coach" && <CoachPanel report={report} />}
            {tab === "ai" && <AiPanel authorId={post.author_id} body={body} use={use} ai={p.ai} />}
            {tab === "circle" && <CirclePanel {...p} locked={locked} flush={flush} />}
            {tab === "history" && <HistoryPanel old={p.history} body={body} timezone={post.timezone} use={locked ? undefined : setBody} />}
            {tab === "preview" && <Preview name={post.author_name} headline={post.author_headline} body={body} images={post.images} />}
          </div>
        </div>
      </div>
    </>
  );
}

function Publishing(p: Props & { status: Post["status"]; pending: boolean; text: string; blockers: string[]; step: (s: Parameters<typeof postStep>[2], n?: string) => void; go: (fn: (v: number) => Promise<Result<unknown>>) => void }) {
  const [when, setWhen] = useState(p.suggested);
  const [url, setUrl] = useState("");
  const [back, setBack] = useState("");
  const { post, status, pending } = p;
  const off = pending || p.blockers.length > 0;
  const blocked = p.blockers.length > 0 && p.text.trim() !== "" && <p className="mt-3 text-sm font-medium text-red">{p.blockers[0]}</p>;
  const title = (t: string, d: string) => <><h2 className="text-lg font-semibold">{t}</h2><p className="hint mb-4 mt-0.5">{d}</p></>;
  const manual = (
    <div className="mt-4 flex flex-wrap items-end gap-3 border-t pt-4">
      {post.images.length > 0 && <p className="w-full text-sm">Press a picture above to save it, then add it to the post on LinkedIn.</p>}
      <CopyButton text={p.text} label="Copy the post" className={status === "needs_manual" ? "btn btn-main" : "btn btn-plain"} />
      <label className="min-w-52 grow"><span className="label">Link to the live post</span><input className="field" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Optional" /></label>
      <button className="btn btn-plain" disabled={pending} onClick={() => p.go(() => markPublished(post.id, url))}>I posted it</button>
    </div>
  );
  const sendBack = p.canApprove && (
    <details className="mt-4 border-t pt-3"><summary className="min-h-11 content-center font-semibold text-ink">Ask for changes</summary>
      <label className="mt-2 block"><span className="label">What should change?</span><textarea className="field" rows={3} value={back} onChange={(e) => setBack(e.target.value)} /></label>
      <button className="btn btn-plain mt-3" disabled={pending || !back.trim()} onClick={() => p.step("changes", back)}>Send back</button>
    </details>
  );

  if (status === "published") return <>{title("Published", post.published_at ? pretty(post.published_at, post.timezone) : "")}{post.url ? <a className="link" href={post.url} target="_blank" rel="noopener noreferrer">Open on LinkedIn</a> : p.canEdit && manual}</>;
  if (status === "publishing") return title("Publishing now", "Reload in a moment to see the result.");
  if (status === "draft" || status === "in_review" || (status === "failed" && post.approved_version !== post.version)) {
    const waiting = status === "in_review";
    if (p.canApprove) return <>
      {title(waiting ? "Waiting for your approval" : "Ready?", "Approving covers exactly what you see here. Any later edit needs a new approval.")}
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-main" disabled={off} onClick={() => p.step("approve")}>Approve this text</button>
        {p.canEdit && !waiting && <button className="btn btn-plain" disabled={off} onClick={() => p.step("review")}>Ask someone else to approve</button>}
      </div>{blocked}{waiting && sendBack}</>;
    return <>{title(waiting ? "Waiting for approval" : "Ready?", waiting ? "The owner or the client reads it next." : "The owner or the client approves posts here.")}{!waiting && <button className="btn btn-main" disabled={off} onClick={() => p.step("review")}>Send for approval</button>}{blocked}</>;
  }
  if (!p.canEdit) return <>{title(status === "scheduled" ? `Goes out ${pretty(post.scheduled_at!, post.timezone)}` : "Approved", "The team takes it from here.")}{status === "approved" && sendBack}</>;
  if (status === "needs_manual") return <>{title("Time to post", "Copy the text, post it on LinkedIn, then come back and press “I posted it”.")}{manual}<button className="btn btn-quiet mt-3" disabled={pending} onClick={() => p.step("unschedule")}>Not now</button></>;

  const how = p.connected ? "It goes out by itself through LinkedIn." : p.linkedinOn ? "LinkedIn is not connected, so we remind you here to post it by hand." : "We remind you here when it is time to post it by hand.";
  return <>
    {status === "scheduled" ? title(`Goes out ${pretty(post.scheduled_at!, post.timezone)}`, how) : status === "failed" ? title("Try again?", "Only do this once you have checked that the post is not on your profile.") : title("Approved", how)}
    {status === "approved" && (p.free
      ? <div className="mb-4 border-b pb-4"><button className="btn btn-main" disabled={pending} onClick={() => p.go(() => schedulePost(post.id, "next"))}>Next free time: {p.free}</button></div>
      : <p className="mb-4"><Link className="link" href="/app/settings#voice">Set weekly posting times</Link> and posts line up by themselves.</p>)}
    <div className="flex flex-wrap items-end gap-3">
      <label><span className="label">Time in {post.timezone.replace(/_/g, " ")}</span><input type="datetime-local" className="field" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
      <button className={`btn ${p.free && status === "approved" ? "btn-plain" : "btn-main"}`} disabled={pending} onClick={() => p.go(() => schedulePost(post.id, when))}>{status === "scheduled" ? "Move" : "Schedule"}</button>
      {p.connected && status !== "scheduled" && <button className="btn btn-plain" disabled={pending} onClick={() => p.go(() => schedulePost(post.id, "now"))}>Publish now</button>}
      {status === "scheduled" && <button className="btn btn-quiet" disabled={pending} onClick={() => p.step("unschedule")}>Take off schedule</button>}
    </div>
    {status !== "scheduled" && manual}
  </>;
}

function AiPanel({ authorId, body, use, ai }: { authorId: string; body: string; use: (t: string) => void; ai: Props["ai"] }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const [wish, setWish] = useState("");
  const [drafts, setDrafts] = useState<{ angle: string; body: string }[]>([]);
  const [hooks, setHooks] = useState<string[]>([]);
  const [rewrite, setRewrite] = useState<{ body: string; changes: string[] } | null>(null);
  const [before, setBefore] = useState<string | null>(null);
  if (!ai.ready) return <div className="space-y-2"><p className="font-semibold">AI writing is not switched on.</p><p className="text-soft">Add an OpenRouter API key to the server settings. The coach, circles and scheduling work without it.</p></div>;
  const run = <T,>(fn: () => Promise<Result<T>>, ok: (d: T) => void) => start(async () => {
    setErr(""); setDrafts([]); setHooks([]); setRewrite(null);
    const r = await fn().catch((): Result<T> => ({ error: "No connection. Try again." }));
    if (r.error || r.data === undefined) setErr(r.error ?? "No answer. Try again."); else ok(r.data);
  });
  const apply = (t: string) => { setBefore(body); use(t); };
  const firstLineSwap = (hook: string) => { const lines = body.split("\n"); const i = lines.findIndex((l) => l.trim()); if (i < 0) return hook; lines[i] = hook; return lines.join("\n"); };
  const wishes = ["Shorter", "More concrete", "Simpler words", "Calmer tone"];
  const no = pending || !body.trim();
  return (
    <div className="space-y-5">
      <p className="hint">AI-written text can be wrong. You edit and approve it before it goes anywhere. {ai.left} actions left this month.</p>
      {ai.trains && <p className="rounded-lg bg-paper-gold px-4 py-3">The free AI models may keep your draft and train on it. Leave out names and anything confidential.</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-main" disabled={no} onClick={() => run(() => aiDraft(authorId, body), setDrafts)}>Draft from my notes</button>
        <button className="btn btn-plain" disabled={no} onClick={() => run(() => aiHooks(authorId, body), setHooks)}>Five openings</button>
      </div>
      <div><p className="label">Rewrite it</p><div className="flex flex-wrap gap-2">{wishes.map((w) => <button key={w} className="btn btn-plain px-3" disabled={no} onClick={() => run(() => aiRewrite(authorId, body, w), setRewrite)}>{w}</button>)}</div>
        <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => aiRewrite(authorId, body, wish), setRewrite); }}><input className="field" aria-label="Your own instruction" placeholder="Or say what you want" value={wish} maxLength={300} onChange={(e) => setWish(e.target.value)} /><button className="btn btn-plain" disabled={no || !wish.trim()}>Go</button></form></div>
      <div aria-live="polite">{pending && <p className="font-medium">Writing. This can take half a minute.</p>}{err && <p className="font-medium text-red">{err}</p>}</div>
      {before !== null && <button className="btn btn-quiet -ml-3" onClick={() => { use(before); setBefore(null); }}>Bring back my text</button>}
      {drafts.map((d) => <Suggestion key={d.angle} title={d.angle} onUse={() => apply(d.body)}>{d.body}</Suggestion>)}
      {hooks.map((h) => <Suggestion key={h} onUse={() => apply(firstLineSwap(h))}>{h}</Suggestion>)}
      {rewrite && <Suggestion title={rewrite.changes.join(" ")} onUse={() => apply(rewrite.body)}>{rewrite.body}</Suggestion>}
    </div>
  );
}
function Suggestion({ title, children, onUse }: { title?: string; children: string; onUse: () => void }) {
  return <div className="card p-4">{title && <p className="mb-2 text-sm font-semibold">{title}</p>}<p dir="auto" className="whitespace-pre-wrap break-words">{children}</p><button className="btn btn-plain mt-3" onClick={onUse}>Use this</button></div>;
}

function CirclePanel({ post, circles, feedback, locked, flush }: Props & { locked: boolean; flush: () => Promise<number | null> }) {
  const [circle, setCircle] = useState(circles[0]?.id ?? "");
  const [q, setQ] = useState("");
  const [r, setR] = useState<Result<unknown>>({});
  const [pending, start] = useTransition();
  const router = useRouter();
  if (!circles.length) return <div className="space-y-3"><p className="text-soft">A circle is a few people who read your drafts before they go out and tell you the truth.</p><Link className="btn btn-main" href="/app/circles">Start or join a circle</Link></div>;
  return (
    <div className="space-y-6">
      {!locked && <div className="space-y-3">
        {circles.length > 1 && <label className="block"><span className="label">Circle</span><select className="field" value={circle} onChange={(e) => setCircle(e.target.value)}>{circles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
        <label className="block"><span className="label">What do you want to know?</span><input className="field" value={q} maxLength={300} onChange={(e) => setQ(e.target.value)} placeholder="Is the first line clear?" /></label>
        <button className="btn btn-main" disabled={pending} onClick={() => start(async () => { if ((await flush()) === null) return; setR(await shareDraft(post.id, circle, q)); router.refresh(); })}>Share with {circles.length > 1 ? "this circle" : circles[0]!.name}</button> <Note r={r} />
        {feedback.length > 0 && <p className="hint">Sharing again replaces the earlier version and its notes.</p>}
      </div>}
      {feedback.map((f) => <section key={f.id}><h2 className="font-semibold">{f.circle}</h2>
        {f.stale && <p className="hint">You edited the draft after sharing it.</p>}
        {f.notes.length ? <ul className="mt-2 divide-y">{f.notes.map((n) => <li key={n.user_id} className="py-3"><p className="flex items-center gap-2 text-sm font-semibold">{n.would_read ? <ThumbsUp size={16} className="text-good" aria-hidden /> : <ThumbsDown size={16} className="text-warn" aria-hidden />}{n.name} {n.would_read ? "would keep reading" : "would scroll past"}</p><p className="mt-1 whitespace-pre-wrap">{n.body}</p></li>)}</ul> : <p className="mt-1 text-soft">No notes yet.</p>}
      </section>)}
    </div>
  );
}

function Numbers({ post }: { post: Post }) {
  const f = [["impressions", "Impressions"], ["reactions", "Reactions"], ["comments", "Comments"], ["reposts", "Reposts"]] as const;
  return (
    <section className="card mt-6 p-4 sm:p-5"><h2 className="text-lg font-semibold">How it did</h2><p className="hint mb-4">Copy these from the post&apos;s analytics on LinkedIn.</p>
      <ActionForm action={saveMetrics.bind(null, post.id)} submit="Save numbers" className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{f.map(([k, l]) => <label key={k}><span className="label">{l}</span><input className="field tabular-nums" name={k} type="number" min={0} step={1} inputMode="numeric" defaultValue={post[k] ?? ""} /></label>)}</div>
      </ActionForm>
    </section>
  );
}
function Delete({ run, pending }: { run: () => void; pending: boolean }) {
  const [sure, set] = useState(false);
  return <div className="mt-6 flex flex-wrap items-center gap-2">{sure ? <><span className="font-medium">Delete this post here for good?</span><button className="btn btn-red" disabled={pending} onClick={run}>Delete</button><button className="btn btn-quiet" onClick={() => set(false)}>Keep it</button></> : <button className="btn btn-quiet -ml-3 text-soft" onClick={() => set(true)}>Delete</button>}</div>;
}
