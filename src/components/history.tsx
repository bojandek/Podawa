"use client";
import { useMemo, useState } from "react";
import { diff } from "@/lib/diff";
import type { OldText } from "@/lib/posts";
import { pretty } from "@/lib/time";
import { paper, StatusChip } from "./ui";

/** Earlier texts, each on the paper it had reached, with the red pencil showing what changed since. */
export function HistoryPanel({ old, body, timezone, use }: { old: OldText[]; body: string; timezone: string; use?: (t: string) => void }) {
  // Opens on the last text that somebody read or approved, because "what changed since then" is the usual question.
  const [id, setId] = useState((old.find((o) => o.status !== "draft" && o.body !== body) ?? old[0])?.id);
  const pick = old.find((o) => o.id === id) ?? old[0];
  const pieces = useMemo(() => (pick ? diff(pick.body, body) : []), [pick, body]);
  if (!pick) return <p className="text-soft">Nothing here yet. As you rewrite, earlier texts are kept so you can compare them or go back.</p>;
  return (
    <div className="space-y-4">
      <ul aria-label="Earlier texts" className="flex max-h-56 flex-col gap-1 overflow-y-auto">{old.map((o) => (
        <li key={o.id}><button aria-pressed={o.id === pick.id} onClick={() => setId(o.id)} className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left ${o.id === pick.id ? "bg-wash ring-2 ring-inset ring-ink" : "hover:bg-wash"}`}>
          <span className="grow font-semibold tabular-nums">{pretty(o.written_at, timezone)}</span><StatusChip status={o.status} /></button></li>))}</ul>
      <div>
        <h2 className="mb-2 font-sans text-base font-semibold tracking-normal">What changed since then</h2>
        <p dir="auto" className={`whitespace-pre-wrap break-words rounded-xl border p-4 leading-relaxed ${pick.status === "failed" ? "bg-card" : paper[pick.status]}`}>
          {pieces.map((p, i) => p.kind === "same" ? <span key={i}>{p.t}</span>
            : p.kind === "gone" ? <del key={i} className="decoration-red decoration-2">{p.t}</del>
            : <ins key={i} className="bg-ink px-0.5 text-white no-underline [box-decoration-break:clone]">{p.t}</ins>)}
        </p>
        <p className="hint mt-2">{pick.body === body ? "This is the text you have now." : "Crossed out words are gone. Dark words are new."}</p>
      </div>
      {use && pick.body !== body && <button className="btn btn-plain" onClick={() => use(pick.body)}>Bring this text back</button>}
    </div>
  );
}
