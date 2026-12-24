import { Check } from "lucide-react";
import Link from "next/link";
import { hideSteps } from "@/app/actions";
import { ActionForm } from "./form";

export interface Step { done: boolean; what: string; why: string; href: string }

export function Steps({ steps }: { steps: Step[] }) {
  const next = steps.findIndex((s) => !s.done);
  return (
    <section aria-label="First steps" className="mb-10 rounded-xl bg-paper-blue p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3"><h2 className="text-2xl font-bold">First steps</h2>
        <ActionForm action={hideSteps} submit="Hide this" busy="Hiding" button="btn btn-quiet" /></div>
      <ol className="mt-3 divide-y divide-ink/20">{steps.map((s, i) => (
        <li key={s.what} className="flex items-start gap-3 py-3">
          <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-md border-[1.5px] border-ink ${s.done ? "bg-ink text-white" : ""}`}>{s.done && <Check size={16} aria-label="Done" />}</span>
          {s.done ? <p>{s.what}</p> : <div><Link href={s.href} className="link">{s.what}</Link>{i === next && <p className="mt-0.5">{s.why}</p>}</div>}
        </li>))}</ol>
    </section>
  );
}
