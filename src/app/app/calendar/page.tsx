import Link from "next/link";
import { firstLine, Head, StatusChip } from "@/components/ui";
import { listAuthors } from "@/lib/accounts";
import { listScheduledBetween } from "@/lib/posts";
import { requireCtx } from "@/lib/session";
import { DAYS, toLocalInput } from "@/lib/time";

const iso = (d: Date) => d.toISOString().slice(0, 10);
export default async function Calendar({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const ctx = await requireCtx();
  const tz = (await listAuthors(ctx))[0]?.timezone ?? "UTC";
  const today = toLocalInput(new Date(), tz).slice(0, 10);
  const asked = (await searchParams).month;
  const month = asked && /^20\d{2}-(0[1-9]|1[0-2])$/.test(asked) ? asked : today.slice(0, 7);
  const first = new Date(`${month}-01T00:00:00Z`);
  const shift = (n: number) => iso(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + n, 1))).slice(0, 7);
  const begin = new Date(first.getTime() - ((first.getUTCDay() + 6) % 7) * 86_400_000);
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  const weeks = Math.ceil(((last.getTime() - begin.getTime()) / 86_400_000 + 1) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => iso(new Date(begin.getTime() + i * 86_400_000)));
  // A day of slack on both sides covers every time zone.
  const posts = await listScheduledBetween(ctx, new Date(begin.getTime() - 86_400_000), new Date(begin.getTime() + (weeks * 7 + 1) * 86_400_000));
  const on = (d: string) => posts.filter((p) => toLocalInput((p.published_at ?? p.scheduled_at)!, tz).slice(0, 10) === d);
  const time = (p: (typeof posts)[number]) => toLocalInput((p.published_at ?? p.scheduled_at)!, tz).slice(11);
  const busy = days.filter((d) => d.startsWith(month) && on(d).length);
  const long = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(d));
  return (
    <>
      <Head title={new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(first)} sub={`Times in ${tz.replace(/_/g, " ")}`}>
        <nav aria-label="Month" className="flex gap-2"><Link className="btn btn-plain" href={`?month=${shift(-1)}`}>Earlier</Link><Link className="btn btn-plain" href="/app/calendar">Today</Link><Link className="btn btn-plain" href={`?month=${shift(1)}`}>Later</Link></nav>
      </Head>
      <div className="hidden overflow-hidden rounded-xl border bg-line md:grid md:grid-cols-7 md:gap-px">
        {DAYS.map((d) => <div key={d} className="bg-page px-2 py-2 text-sm font-semibold text-soft">{d}</div>)}
        {days.map((d) => (
          <div key={d} className={`min-h-28 min-w-0 p-1.5 ${d.startsWith(month) ? "bg-card" : "bg-page"}`}>
            <span className={`inline-grid size-7 place-items-center rounded-md text-sm tabular-nums ${d === today ? "bg-pen font-bold" : "text-soft"}`}>{Number(d.slice(8))}</span>
            {on(d).map((p) => <Link key={p.id} href={`/app/write/${p.id}`} className={`mt-1 block rounded-md px-1.5 py-1 text-sm hover:underline ${p.status === "published" ? "bg-page" : p.status === "scheduled" ? "bg-mint text-leaf-dark" : "bg-amber-wash text-amber"}`}><span className="font-semibold tabular-nums">{time(p)}</span> <span className="line-clamp-2">{firstLine(p.body)}</span></Link>)}
          </div>
        ))}
      </div>
      <div className="space-y-6 md:hidden">
        {busy.length ? busy.map((d) => <section key={d}><h2 className="mb-2 font-semibold">{long(d)}</h2><ul className="divide-y rounded-xl border bg-card">{on(d).map((p) => <li key={p.id}><Link className="flex items-center gap-3 px-4 py-3" href={`/app/write/${p.id}`}><span className="font-semibold tabular-nums">{time(p)}</span><span className="line-clamp-1 grow">{firstLine(p.body)}</span><StatusChip status={p.status} /></Link></li>)}</ul></section>) : <p className="text-soft">Nothing this month.</p>}
      </div>
      {!busy.length && <p className="mt-4 text-soft max-md:hidden">Nothing this month. Approve a draft and pick a time to see it here.</p>}
    </>
  );
}
