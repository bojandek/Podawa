import Link from "next/link";
import { cancelPlan, changePlan, choosePlan, keepPlan, openPortal } from "@/app/actions";
import { billingReady, type Billing } from "@/lib/billing";
import { limitText, money, plans, type PaidPlan } from "@/lib/plans";
import { ActionForm } from "./form";

const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const paid: PaidPlan[] = ["solo", "pro", "agency"];

export function PlanSection({ billing: b, used, owner }: { billing: Billing; used: number; owner: boolean }) {
  const plan = plans[b.plan], open = billingReady() && owner;
  return (
    <section id="plan">
      <h2 className="mb-3 text-2xl font-semibold">Plan: {plan.name}</h2>
      <p className="text-soft">{used} of {limitText(plan.ai)} AI actions used this month. {limitText(plan.scheduled)} scheduled posts a month. <Link className="link" href="/pricing">Compare plans</Link></p>
      {b.live && (b.endsAt ? <p className="mt-3 font-medium">Cancelled. The plan stays on until {day(b.endsAt)}, then the workspace moves to Free.</p>
        : b.status === "past_due" ? <p className="mt-3 rounded-lg bg-amber-wash px-4 py-3 font-medium text-amber">The last payment failed. Update your card, or the plan will end.</p>
        : b.periodEnd && <p className="mt-3">Renews on {day(b.periodEnd)} for {money(plan.price)} plus tax.</p>)}
      {open && b.endsAt && <ActionForm action={keepPlan} submit={`Keep ${plan.name}`} className="mt-5" />}
      {open && !b.endsAt && b.status !== "past_due" && (
        <ul className="mt-6 divide-y rounded-xl border bg-card">{paid.map((id) => {
          const p = plans[id], mine = b.live && b.plan === id, up = p.price > plan.price;
          return (
            <li key={id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4">
              <div className="min-w-52 grow basis-1/2"><p><span className="font-semibold">{p.name}</span> <span className="tabular-nums">{money(p.price)} a month</span></p>
                <p className="hint">{p.authors} {p.authors === 1 ? "author" : "authors"}, {limitText(p.ai)} AI actions, {limitText(p.circles).toLowerCase()} circles</p>
                {b.live && !mine && <p className="hint">{up ? "You pay the difference for the rest of this month now." : "The smaller limits start now. What you already paid comes off the next bill."}</p>}</div>
              {mine ? <span className="chip bg-mint text-leaf">Your plan</span>
                : b.live ? <ActionForm action={changePlan} submit={`Move to ${p.name}`} confirm={up ? "Yes, charge my card" : "Yes, move down"} busy="Changing" button="btn btn-plain"><input type="hidden" name="plan" value={id} /></ActionForm>
                : <ActionForm action={choosePlan} submit={`Get ${p.name}`} busy="Opening" button={id === "pro" ? "btn btn-main" : "btn btn-plain"}><input type="hidden" name="plan" value={id} /></ActionForm>}
            </li>);
        })}</ul>)}
      {open && b.customer && <div className="mt-5 flex flex-wrap gap-3">
        <ActionForm action={openPortal} submit="Invoices and card" busy="Opening" button="btn btn-plain" />
        {b.live && !b.endsAt && <ActionForm action={cancelPlan} submit="Cancel plan" confirm="Cancel at the end of the month" busy="Cancelling" button="btn btn-quiet text-soft" />}
      </div>}
      {!owner && <p className="hint mt-3">The workspace owner manages the plan.</p>}
      {owner && !billingReady() && <p className="hint mt-3">Online payment is not open yet.</p>}
    </section>
  );
}
