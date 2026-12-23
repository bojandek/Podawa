import { mustOwn } from "./accounts";
import { getDb } from "./db";
import { UserError } from "./errors";
import { paddle, PaddleError } from "./paddle";
import { isPaid, plans, type PaidPlan, type PlanId } from "./plans";
import type { Ctx } from "./types";

const priceIds = (): Record<PaidPlan, string | undefined> => ({
  solo: process.env.PADDLE_PRICE_SOLO, pro: process.env.PADDLE_PRICE_PRO, agency: process.env.PADDLE_PRICE_AGENCY,
});
export const billingReady = () =>
  Boolean(process.env.PADDLE_API_KEY && process.env.PADDLE_CLIENT_TOKEN && process.env.PADDLE_WEBHOOK_SECRET && Object.values(priceIds()).every(Boolean));

export interface Subscription {
  id: string;
  status: "active" | "trialing" | "past_due" | "paused" | "canceled";
  customer_id: string;
  updated_at: string;
  custom_data: { workspace_id?: string } | null;
  current_billing_period: { ends_at: string } | null;
  scheduled_change: { action: "cancel" | "pause" | "resume"; effective_at: string } | null;
  items: { price: { id: string } }[];
}
// While Paddle retries a failed card the plan stays on.
const LIVE = ["active", "trialing", "past_due"];

export interface Billing {
  plan: PlanId; status: Subscription["status"] | null; periodEnd: Date | null; endsAt: Date | null;
  subscription: string | null; customer: string | null; transaction: string | null; live: boolean;
}

export async function getBilling(ctx: Ctx): Promise<Billing> {
  const [r] = await (await getDb()).q<Omit<Billing, "live">>(
    `select plan, billing_status status, billing_period_end "periodEnd", billing_ends_at "endsAt",
       paddle_subscription_id subscription, paddle_customer_id customer, paddle_transaction_id transaction
     from workspaces where id = $1`, [ctx.workspace.id]);
  if (!r) throw new UserError("That workspace does not exist.");
  return { ...r, live: Boolean(r.subscription && r.status && LIVE.includes(r.status)) };
}

/** Copies what Paddle says onto the workspace. Safe to repeat, and older news never overwrites newer. */
export async function applySubscription(sub: Subscription) {
  const found = sub.items.map((i) => (Object.entries(priceIds()) as [PaidPlan, string | undefined][]).find(([, id]) => id === i.price.id)?.[0]).find(Boolean);
  const live = LIVE.includes(sub.status);
  if (live && !found) throw new Error(`Subscription ${sub.id} has a price that is not in PADDLE_PRICE_*`);
  const plan: PlanId = live ? found! : "free";
  const ends = sub.scheduled_change?.action === "cancel" ? sub.scheduled_change.effective_at : null;

  await (await getDb()).tx(async (t) => {
    const [ws] = await t.q<{ id: string; current: string | null; status: string | null }>(
      `select id, paddle_subscription_id current, billing_status status from workspaces
       where paddle_subscription_id = $1 or id::text = $2 order by (paddle_subscription_id = $1) desc nulls last limit 1 for update`,
      [sub.id, sub.custom_data?.workspace_id ?? ""]);
    if (!ws) return console.error(`[billing] ${sub.id} belongs to no workspace here`);
    if (ws.current !== sub.id) {
      if (ws.current && ws.status && LIVE.includes(ws.status)) {
        if (live) console.error(`[billing] workspace ${ws.id} already pays with ${ws.current}. Cancel and refund ${sub.id} in Paddle.`);
        return;
      }
      if (!live) return;
      await t.q("update workspaces set billing_updated_at = null where id = $1", [ws.id]);
    }
    await t.q(
      `update workspaces set plan = $2, paddle_subscription_id = $3, paddle_customer_id = $4, billing_status = $5, billing_period_end = $6,
         billing_ends_at = $7, billing_updated_at = $8, paddle_transaction_id = null
       where id = $1 and (billing_updated_at is null or billing_updated_at <= $8)`,
      [ws.id, plan, sub.id, sub.customer_id, sub.status, sub.current_billing_period?.ends_at ?? null, ends, sub.updated_at]);
  });
}

/** Webhooks can arrive late, twice or out of order, so they are only a hint to go and read the current state. */
export async function syncSubscription(id: string) {
  await applySubscription(await paddle<Subscription>("GET", `/subscriptions/${id}`));
}

async function attempt<T>(fn: () => Promise<T>, message: string) {
  try {
    return await fn();
  } catch (e) {
    if (!(e instanceof PaddleError)) throw e;
    console.error("[billing]", e.message);
    throw new UserError(e.status === 0 || e.status >= 500 ? "The payment service did not answer. Wait a minute, then reload this page to see where things stand." : message);
  }
}
const NO_CHANGE = "Paddle did not accept the change, so your plan is the same as before. Check your card under “Invoices and card”.";

function mustBeOpen(ctx: Ctx) {
  mustOwn(ctx);
  if (!billingReady()) throw new UserError("Online payment is not open yet.");
}
async function liveBilling(ctx: Ctx) {
  mustBeOpen(ctx);
  const b = await getBilling(ctx);
  if (!b.live) throw new UserError("There is no paid plan on this workspace.");
  return { ...b, subscription: b.subscription!, customer: b.customer! };
}

/** Returns the page where the person pays. */
export async function startCheckout(ctx: Ctx, plan: string) {
  mustBeOpen(ctx);
  if (!isPaid(plan)) throw new UserError("Choose a plan.");
  const b = await getBilling(ctx);
  if (b.live) throw new UserError("This workspace already has a paid plan. Reload the page to change it.");
  const t = await attempt(() => paddle<{ id: string }>("POST", "/transactions", {
    items: [{ price_id: priceIds()[plan], quantity: 1 }],
    custom_data: { workspace_id: ctx.workspace.id },
  }), "Checkout could not be opened. Try again.");
  await (await getDb()).q("update workspaces set paddle_transaction_id = $2 where id = $1", [ctx.workspace.id, t.id]);
  return `/checkout?_ptxn=${encodeURIComponent(t.id)}`;
}

/** After paying, looks the payment up instead of waiting for the webhook. True once the paid plan is on. */
export async function finishCheckout(ctx: Ctx) {
  mustBeOpen(ctx);
  const b = await getBilling(ctx);
  if (b.live) return true;
  if (!b.transaction) return false;
  const t = await attempt(() => paddle<{ subscription_id: string | null }>("GET", `/transactions/${b.transaction}`), "The payment was not found.");
  if (!t.subscription_id) return false;
  await attempt(() => syncSubscription(t.subscription_id!), "The payment was not found.");
  return (await getBilling(ctx)).live;
}

export async function changePlan(ctx: Ctx, plan: string) {
  const b = await liveBilling(ctx);
  if (!isPaid(plan) || plan === b.plan) throw new UserError("Choose a different plan.");
  if (b.status === "past_due") throw new UserError("The last payment failed. Update your card under “Invoices and card” first.");
  if (b.endsAt) throw new UserError("Keep your plan first, then change it.");
  const up = plans[plan].price > plans[b.plan].price;
  await applySubscription(await attempt(() => paddle<Subscription>("PATCH", `/subscriptions/${b.subscription}`, {
    items: [{ price_id: priceIds()[plan], quantity: 1 }],
    proration_billing_mode: up ? "prorated_immediately" : "prorated_next_billing_period",
    on_payment_failure: "prevent_change",
  }), NO_CHANGE));
}

export async function cancelPlan(ctx: Ctx) {
  const b = await liveBilling(ctx);
  await applySubscription(await attempt(() => paddle<Subscription>("POST", `/subscriptions/${b.subscription}/cancel`, { effective_from: "next_billing_period" }), NO_CHANGE));
}
export async function keepPlan(ctx: Ctx) {
  const b = await liveBilling(ctx);
  await applySubscription(await attempt(() => paddle<Subscription>("PATCH", `/subscriptions/${b.subscription}`, { scheduled_change: null }), NO_CHANGE));
}

/** Paddle's own page for invoices and the card. The link signs the person in, so it is made fresh each time. */
export async function portalUrl(ctx: Ctx) {
  mustBeOpen(ctx);
  const { customer } = await getBilling(ctx);
  if (!customer) throw new UserError("There are no invoices yet.");
  const s = await attempt(() => paddle<{ urls: { general: { overview: string } } }>("POST", `/customers/${customer}/portal-sessions`, {}), "Invoices could not be opened. Try again.");
  return s.urls.general.overview;
}
