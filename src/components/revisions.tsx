"use client";
import { useState } from "react";

const cut = (t: string, at: string) => <del className="strike no-underline" style={{ "--at": at } as React.CSSProperties}>{t}</del>;
const final = <><p>Last spring we took onboarding from 9 days to 3.</p><p>Seven of those days were waiting: for a laptop, a login, a manager with an hour to spare.</p><p>So the new person got the checklist, not the manager.</p></>;
const stages = [
  { tab: "Draft", stock: "#ffffff", title: "The coach marks what is weak",
    body: <><p>{cut("Hello everyone! In today’s fast-paced world, onboarding is a game-changer.", ".35s")}</p><p>Last spring we took it from 9 days to 3. The fix was one checklist that the new person fills in, not the manager.</p><p>{cut("Comment YES and I’ll send it to you.", "1s")}</p></>,
    notes: ["Start with the 3 days.", "Asking for comments costs you reach."] },
  { tab: "Readers", stock: "var(--color-paper-blue)", title: "People you trust answer first",
    body: <><p>Last spring we took onboarding from 9 days to 3.</p><p>The fix was one checklist that the new person <span className="pen">fills in</span>, not the manager.</p></>,
    notes: ["Mira would keep reading: “What took nine days?”", "Jonas would scroll past: “Say who waited for whom.”"] },
  { tab: "Approved", stock: "var(--color-paper-pink)", title: "You approve this exact text", body: final, notes: ["Change one word and it turns back into a white draft."] },
  { tab: "Scheduled", stock: "var(--color-paper-yellow)", title: "It waits for its hour", body: final, notes: ["Tuesday at 09:00, through LinkedIn’s official API."] },
  { tab: "Published", stock: "var(--color-paper-green)", title: "It is out, and you learn from it", body: final, notes: ["Numbers are compared by the median, so one lucky post does not fool you."] },
];

/** One post on its way through the five papers. */
export function Revisions() {
  const [on, set] = useState(0);
  const s = stages[on]!;
  const move = (e: React.KeyboardEvent) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    const next = (on + d + stages.length) % stages.length;
    set(next); document.getElementById(`rev-${next}`)?.focus();
  };
  return (
    <div className="relative pb-6 pr-6">
      <div role="tablist" aria-label="The life of a post" className="relative z-10 flex items-end gap-0.5 sm:gap-1 sm:pr-7" onKeyDown={move}>
        {stages.map((x, i) => (
          <button key={x.tab} role="tab" id={`rev-${i}`} aria-selected={i === on} aria-controls="rev-sheet" tabIndex={i === on ? 0 : -1} onClick={() => set(i)}
            className={`min-w-0 flex-auto rounded-t-[4px] border-[1.5px] border-b-0 border-ink px-1 text-[0.8rem] font-semibold tracking-tight sm:tracking-normal transition-[min-height] sm:px-3 sm:text-base ${i === on ? "relative z-20 -mb-[1.5px] min-h-12 pb-[1.5px]" : "min-h-11"}`} style={{ background: x.stock }}>{x.tab}</button>
        ))}
      </div>
      <div className="relative">
        {/* The papers still to come, under the one you hold. */}
        {stages.slice(on + 1).map((x, i) => <div key={x.tab} aria-hidden className="absolute inset-0 border-[1.5px] border-ink" style={{ background: x.stock, transform: `translate(${(i + 1) * 6}px, ${(i + 1) * 6}px)`, zIndex: -i }} />)}
        <div key={on} role="tabpanel" id="rev-sheet" aria-labelledby={`rev-${on}`} className="turn relative z-10 grid border-[1.5px] border-ink content-start gap-x-8 gap-y-6 px-5 py-6 sm:min-h-[27rem] lg:min-h-[28.5rem] sm:px-9 sm:py-9 md:grid-cols-[1.55fr_1fr]" style={{ background: s.stock }}>
          <div><h2 className="font-sans text-base font-bold tracking-normal">{s.title}</h2><div className="mt-4 space-y-4 font-display text-lg leading-[1.6] sm:text-[1.35rem]">{s.body}</div></div>
          <ul className="space-y-4 self-start border-t-2 border-red pt-4 md:mt-10 md:border-l-2 md:border-t-0 md:pl-5 md:pt-0">{s.notes.map((n) => <li key={n} className="font-medium leading-snug">{n}</li>)}</ul>
        </div>
      </div>
    </div>
  );
}
