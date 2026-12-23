import type { Clause } from "@/lib/legal";
import { operator } from "@/lib/legal";
import { Site } from "./site";

/** Turns bare addresses into links. */
const linked = (text: string) => text.split(/(https:\/\/[^\s,]*[^\s,.]|[^\s@[\]]+@[^\s@]+\.[a-z]+)/i).map((t, i) => (i % 2 ? <a key={i} className="link break-words" href={t.startsWith("https:") ? t : `mailto:${t}`}>{t}</a> : t));

export function Legal({ title, clauses, stock }: { title: string; clauses: (o: ReturnType<typeof operator>) => Clause[]; stock: string }) {
  const o = operator();
  return (
    <Site stock={stock} top={<>
      <h1 className="text-4xl font-black tracking-[-0.03em] sm:text-7xl">{title}</h1>
      <p className="mt-6 text-lg">{o.inForce ? `In force since ${o.since}` : <strong className="inline-block rounded-lg bg-ink px-4 py-2 text-white">Draft for review, not in force yet</strong>}</p>
    </>}>
      <div className="mx-auto max-w-6xl px-4 pt-14 sm:px-6"><div className="max-w-3xl space-y-9">
        {clauses(o).map(([t, ...ps]) => <section key={t}><h2 className="text-xl font-bold">{t}</h2>{ps.map((p) => <p key={p} className="mt-2">{linked(p)}</p>)}</section>)}
      </div></div>
    </Site>
  );
}
