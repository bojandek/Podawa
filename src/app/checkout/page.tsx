import type { Metadata } from "next";
import Link from "next/link";
import { PaddleCheckout } from "@/components/checkout";
import { Site } from "@/components/site";
import { billingReady } from "@/lib/billing";
import { appUrl } from "@/lib/linkedin";

export const metadata: Metadata = { title: "Checkout", robots: { index: false }, referrer: "no-referrer" };
/** Paddle also sends people here to pay an open invoice, so the page works without being logged in. */
export default async function Page({ searchParams }: { searchParams: Promise<{ _ptxn?: string }> }) {
  const { _ptxn } = await searchParams;
  return (
    <Site stock="bg-paper-pink" top={<>
        <h1 className="text-4xl font-black tracking-[-0.03em] sm:text-7xl">Checkout</h1>
    </>}>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-14">
        {billingReady() && _ptxn ? <PaddleCheckout token={process.env.PADDLE_CLIENT_TOKEN!} done={`${appUrl()}/app/settings?billing=done#plan`} />
          : <p className="mt-4 text-soft">There is nothing to pay here.</p>}
        <p className="mt-6"><Link className="link" href="/app/settings#plan">Back to your plan</Link></p>
      </div>
    </Site>
  );
}
