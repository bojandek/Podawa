/** Creates the three paid plans in Paddle and prints the lines for .env.local. Safe to run again: plans that exist are reused. */
import { paddle } from "../src/lib/paddle";
import { CURRENCY, isPaid, plans } from "../src/lib/plans";

if (!process.env.PADDLE_API_KEY) {
  console.error("Set PADDLE_API_KEY first. Start with a sandbox key, which begins with pdl_sdbx_.");
  process.exit(1);
}
type Price = { id: string; custom_data: { pinkdraft_plan?: string } | null; unit_price: { amount: string; currency_code: string } };
const existing = await paddle<Price[]>("GET", "/prices?status=active&per_page=200");
for (const p of Object.values(plans).filter((x) => isPaid(x.id))) {
  const amount = String(p.price * 100);
  let price = existing.find((x) => x.custom_data?.pinkdraft_plan === p.id && x.unit_price.amount === amount && x.unit_price.currency_code === CURRENCY);
  if (!price) {
    const product = await paddle<{ id: string }>("POST", "/products", { name: `Pinkdraft ${p.name}`, tax_category: "saas", description: p.for });
    price = await paddle<Price>("POST", "/prices", {
      product_id: product.id, description: `${p.name}, monthly`, name: "Monthly",
      unit_price: { amount, currency_code: CURRENCY }, billing_cycle: { interval: "month", frequency: 1 },
      tax_mode: "external", quantity: { minimum: 1, maximum: 1 }, custom_data: { pinkdraft_plan: p.id },
    });
  }
  console.log(`PADDLE_PRICE_${p.id.toUpperCase()}=${price.id}`);
}
