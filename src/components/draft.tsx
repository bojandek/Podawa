"use client";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { useMemo, useRef } from "react";
import { fold, type Check, type Report } from "@/lib/coach";
import type { PostImage } from "@/lib/types";

/** Splits text into plain and highlighted runs. Overlapping marks merge. */
function runs(text: string, marks: string[]) {
  const on = new Uint8Array(text.length);
  for (const m of marks) if (m) for (let i = text.indexOf(m); i >= 0; i = text.indexOf(m, i + m.length)) on.fill(1, i, i + m.length);
  const out: { t: string; m: boolean }[] = [];
  for (let i = 0; i < text.length; ) {
    let j = i;
    while (j < text.length && on[j] === on[i]) j++;
    out.push({ t: text.slice(i, j), m: on[i] === 1 });
    i = j;
  }
  return out;
}

/** A textarea with pencil marks drawn underneath the live text. */
export function MarkedEditor({ value, onChange, checks, disabled, label, placeholder, rows = 12, id, stock = "bg-card" }: {
  value: string; onChange: (v: string) => void; checks: Check[]; disabled?: boolean; label: string; placeholder?: string; rows?: number; id?: string; stock?: string;
}) {
  const back = useRef<HTMLDivElement>(null);
  const pieces = useMemo(() => runs(value, checks.filter((c) => c.level !== "good").flatMap((c) => c.marks)), [value, checks]);
  const type = "w-full whitespace-pre-wrap break-words px-4 py-4 text-[1.125rem] leading-[1.7] font-sans sm:px-5";
  return (
    <div className={`relative overflow-hidden rounded-xl border border-edge transition-colors duration-300 ${stock} focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ink`}>
      <div ref={back} aria-hidden dir="auto" className={`${type} pointer-events-none absolute inset-0 overflow-hidden text-transparent [scrollbar-gutter:stable]`}>
        {pieces.map((p, i) => (p.m ? <mark key={i} className="pen">{p.t}</mark> : <span key={i}>{p.t}</span>))}{"\n"}
      </div>
      <textarea id={id} dir="auto" aria-label={label} placeholder={placeholder} value={value} disabled={disabled} rows={rows} spellCheck
        onChange={(e) => onChange(e.target.value)} onScroll={(e) => { if (back.current) back.current.scrollTop = e.currentTarget.scrollTop; }}
        className={`${type} relative block resize-y bg-transparent outline-none placeholder:text-soft disabled:text-ink [scrollbar-gutter:stable]`} />
    </div>
  );
}

const icon = {
  good: <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-good" aria-label="Good" />,
  warn: <AlertTriangle size={18} className="mt-0.5 shrink-0 text-warn" aria-label="Could be better" />,
  bad: <XCircle size={18} className="mt-0.5 shrink-0 text-red" aria-label="Fix this" />,
};

export function CoachPanel({ report, short = false }: { report: Report; short?: boolean }) {
  if (!report.checks.length) return <p className="hint">Notes appear here as you write.</p>;
  const order = { bad: 0, warn: 1, good: 2 };
  const all = [...report.checks].sort((a, b) => order[a.level] - order[b.level]);
  const open = all.filter((c) => c.level !== "good"), fine = all.filter((c) => c.level === "good");
  return (
    <div>
      <p className="flex items-baseline gap-2"><strong className="font-display text-6xl font-black tracking-tight">{report.score}</strong><span className="hint">of 100 for clarity</span></p>
      <ul className="mt-4 space-y-3">
        {(short ? open.slice(0, 4) : open).map((c) => (
          <li key={c.id} className="flex gap-2.5">{icon[c.level]}<div><strong className="font-semibold">{c.label}</strong><p className="text-sm text-soft">{c.detail}</p></div></li>
        ))}
      </ul>
      {!open.length && <p className="font-medium">Nothing to fix. Read it aloud once and send it.</p>}
      {!short && fine.length > 0 && <p className="mt-4 flex gap-2.5 text-sm text-soft">{icon.good}<span>{fine.map((c) => c.label).join(", ")}</span></p>}
      {!short && <p className="mt-4 border-t pt-3 text-sm text-soft">These are writing rules of thumb. They do not predict reach.</p>}
    </div>
  );
}

export function Preview({ name, headline, body, images = [] }: { name: string; headline: string; body: string; images?: PostImage[] }) {
  const f = fold(body.trim());
  return (
    <div>
      <div className="rounded-xl border bg-card p-4">
        <div className="flex items-center gap-3">
          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-paper-pink font-display font-bold text-ink">{name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
          <div className="min-w-0"><p className="truncate font-semibold">{name}</p><p className="truncate text-sm text-soft">{headline || "Your headline"}</p></div>
        </div>
        <p dir="auto" className="mt-3 whitespace-pre-wrap break-words">{f.shown || <span className="text-soft">Your post shows up here.</span>}{f.hidden && <span className="text-soft"> …more</span>}</p>
        {f.hidden && <p dir="auto" className="mt-3 whitespace-pre-wrap break-words border-t border-dashed pt-3 text-soft">{body.trim().slice(f.shown.length).trimStart()}</p>}
        {images.length > 0 && <div className={`-mx-4 -mb-4 mt-4 grid gap-0.5 overflow-hidden ${images.length > 1 ? "grid-cols-2" : ""}`}>{images.slice(0, 4).map((i, n) => (
          <div key={i.id} className={`relative ${images.length === 3 && n === 0 ? "col-span-2" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/images/${i.id}`} alt={i.alt || `Picture ${n + 1}`} width={i.width} height={i.height} className={`w-full ${images.length > 1 ? "aspect-square object-cover" : "h-auto"}`} />
            {n === 3 && images.length > 4 && <span className="absolute inset-0 grid place-items-center bg-ink/70 text-3xl font-bold text-white">+{images.length - 4}</span>}
          </div>))}</div>}
      </div>
      <p className="hint mt-2">{f.hidden ? "Readers see the part above the dashed line first. The exact cut depends on their screen." : "Short enough to show in full."}</p>
    </div>
  );
}
