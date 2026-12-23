export type PlanId = "free" | "solo" | "pro" | "agency";
export type PaidPlan = Exclude<PlanId, "free">;
export const isPaid = (p: string): p is PaidPlan => p === "solo" || p === "pro" || p === "agency";

export interface Plan {
  id: PlanId;
  name: string;
  price: number;
  for: string;
  authors: number;
  ai: number;
  scheduled: number;
  circles: number;
}

const ANY = Number.POSITIVE_INFINITY;

export const plans: Record<PlanId, Plan> = {
  free: { id: "free", name: "Free", price: 0, for: "Trying it on your next post", authors: 1, ai: 10, scheduled: 5, circles: 1 },
  solo: { id: "solo", name: "Solo", price: 19, for: "One person posting every week", authors: 1, ai: 150, scheduled: ANY, circles: 3 },
  pro: { id: "pro", name: "Pro", price: 39, for: "Founders and small teams", authors: 3, ai: 500, scheduled: ANY, circles: 10 },
  agency: { id: "agency", name: "Agency", price: 99, for: "Ghostwriters with client sign-off", authors: 10, ai: 2000, scheduled: ANY, circles: ANY },
};

/** One currency everywhere. Paddle converts it to the buyer's own at checkout. */
export const CURRENCY = "USD";
export const money = (n: number) => `$${n}`;
export const limitText = (n: number) => (n === ANY ? "Unlimited" : n.toLocaleString("en"));
