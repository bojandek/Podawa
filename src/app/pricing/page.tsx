import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "@/components/site";
import { billingReady } from "@/lib/billing";
import { REFUND_DAYS } from "@/lib/legal";
import { limitText, money, plans } from "@/lib/plans";

export const metadata: Metadata = { title: "Pricing", description: "Free to start. Paid plans from $19 a month." };
export const dynamic = "force-dynamic";
export default function Pricing() {
  const open = billingReady();
  const all = Object.values(plans);
  const rows = [["Authors", "authors"], ["AI actions a month", "ai"], ["Scheduled posts a month", "scheduled"], ["Circles", "circles"]] as const;
  return (
    <Site stock="bg-paper-green" top={<>
        <h1 className="max-w-4xl text-4xl font-black tracking-[-0.03em] sm:text-7xl">Pay for writing help, not for likes</h1>
        <p className="mt-6 max-w-xl text-lg">Every plan has the coach, circles, pictures, version history, calendar and insights. Paid plans raise the limits. Prices are in US dollars and exclude tax. You can pay in your own currency where our payment partner supports it, and you can cancel any month. Changed your mind? You get a payment back within {REFUND_DAYS} days.</p>
        {!open && <p className="mt-4 max-w-xl rounded-lg bg-paper-gold px-4 py-3 ">Online payment is not open yet. Every account starts on the free plan.</p>}
    </>}>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-14">
        <ul className="mt-10 grid gap-px overflow-hidden rounded-xl border bg-line sm:grid-cols-2 lg:grid-cols-4">
          {all.map((p) => (
            <li key={p.id} className="flex flex-col bg-card p-6">
              <h2 className="text-2xl font-bold">{p.name}</h2>
              <p className="mt-1 text-soft lg:min-h-12">{p.for}</p>
              <p className="mt-5"><strong className="font-display text-5xl font-extrabold tracking-tight">{money(p.price)}</strong> <span className="text-soft">{p.price ? "a month" : "for good"}</span></p>
              <dl className="mt-6 grow space-y-2">{rows.map(([l, k]) => <div key={k} className="flex justify-between gap-3 border-t pt-2"><dt className="text-soft">{l}</dt><dd className="font-semibold">{limitText(p[k])}</dd></div>)}</dl>
              {p.id === "free" && <Link href="/signup" className="btn btn-main mt-6">Start free</Link>}
              {open && p.id !== "free" && <Link href={`/signup?plan=${p.id}`} className="btn btn-plain mt-6">Choose {p.name}</Link>}
            </li>
          ))}
        </ul>
      </div>
    </Site>
  );
}
