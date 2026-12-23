import { billingReady, syncSubscription } from "@/lib/billing";
import { signatureOk } from "@/lib/paddle";

export async function POST(req: Request) {
  if (!billingReady()) return new Response("Billing is not set up", { status: 503 });
  const body = await req.text();
  if (!signatureOk(req.headers.get("paddle-signature") ?? "", body, process.env.PADDLE_WEBHOOK_SECRET!)) return new Response("Bad signature", { status: 401 });
  const event = JSON.parse(body) as { event_type?: string; data?: { id?: string } };
  const id = event.data?.id ?? "";
  if (event.event_type?.startsWith("subscription.") && /^sub_\w+$/.test(id)) {
    try {
      await syncSubscription(id);
    } catch (e) {
      // Anything but 200 makes Paddle send it again later.
      console.error("[billing] webhook", e instanceof Error ? e.message : e);
      return new Response("Try again", { status: 500 });
    }
  }
  return new Response("ok");
}
