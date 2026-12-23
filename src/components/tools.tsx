"use client";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { coach } from "@/lib/coach";
import { CopyButton } from "./form";
import { CoachPanel, MarkedEditor, Preview } from "./draft";

export const SAMPLE = `Hello everyone! In today's fast-paced world, onboarding is a game-changer.

Last spring we took it from 9 days to 3. The fix was one checklist that the new person fills in, not the manager.

Comment YES and I'll send it to you.`;

export function LiveCoach({ sample = "", short = false }: { sample?: string; short?: boolean }) {
  const [text, setText] = useState(sample);
  const slow = useDeferredValue(text);
  const report = useMemo(() => coach(slow), [slow]);
  return (
    <div className="grid gap-6 md:grid-cols-[1.35fr_1fr] lg:gap-8">
      <div>
        <MarkedEditor label="Your post" value={text} onChange={setText} checks={report.checks} rows={short ? 11 : 14} placeholder="Paste your post here" />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="hint">{report.chars} characters. Checked in your browser, nothing is sent.</p>
          {!short && <CopyButton text={text} />}
        </div>
      </div>
      <CoachPanel report={report} short={short} />
    </div>
  );
}

export function FoldTool() {
  const [text, setText] = useState("");
  return (
    <div className="grid gap-6 md:grid-cols-2 lg:gap-8">
      <MarkedEditor label="Your post" value={text} onChange={setText} checks={[]} rows={14} placeholder="Paste your post here" />
      <Preview name="Your name" headline="Your headline" body={text} />
    </div>
  );
}

export function RateTool() {
  const [v, set] = useState({ impressions: "", reactions: "", comments: "", reposts: "" });
  const n = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Math.max(0, Number(x) || 0)])) as Record<keyof typeof v, number>;
  const rate = n.impressions ? ((n.reactions + n.comments + n.reposts) / n.impressions) * 100 : null;
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div className="grid grid-cols-2 gap-4">
        {(Object.keys(v) as (keyof typeof v)[]).map((k) => (
          <label key={k}><span className="label capitalize">{k}</span>
            <input className="field tabular-nums" type="number" min={0} inputMode="numeric" value={v[k]} onChange={(e) => set({ ...v, [k]: e.target.value })} /></label>
        ))}
      </div>
      <div aria-live="polite">
        <p className="font-display text-6xl font-extrabold tabular-nums tracking-tight">{rate === null ? "0%" : `${rate.toFixed(rate < 10 ? 2 : 1)}%`}</p>
        <p className="mt-2 text-soft">Reactions, comments and reposts divided by impressions. Compare it with your own past posts, because audiences of different sizes behave differently.</p>
        <p className="mt-4"><Link className="link" href="/signup">Track this for every post</Link></p>
      </div>
    </div>
  );
}
