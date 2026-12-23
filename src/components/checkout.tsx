"use client";
import Script from "next/script";
import { useEffect, useState } from "react";
import { finishCheckout } from "@/app/actions";

interface PaddleJs {
  Environment: { set(e: "sandbox"): void };
  Initialize(o: { token: string; checkout: { settings: { successUrl: string } } }): void;
}

/** Paddle.js opens the payment named in the address (_ptxn) by itself once it starts. */
export function PaddleCheckout({ token, done }: { token: string; done: string }) {
  const [state, set] = useState<"loading" | "open" | "failed">("loading");
  return (
    <>
      <Script src="https://cdn.paddle.com/paddle/v2/paddle.js" onError={() => set("failed")} onReady={() => {
        const w = window as unknown as { Paddle?: PaddleJs; pinkdraftPaddle?: boolean };
        if (!w.Paddle) return set("failed");
        if (!w.pinkdraftPaddle) {
          w.pinkdraftPaddle = true;
          if (token.startsWith("test_")) w.Paddle.Environment.set("sandbox");
          w.Paddle.Initialize({ token, checkout: { settings: { successUrl: done } } });
        }
        set("open");
      }} />
      <p role="status" className="mt-4 text-soft">
        {state === "failed" ? "The payment window was blocked. Turn off your ad blocker for this page and reload it." : state === "open" ? "Payment opens in a window on this page. Paddle handles the card, tax and the invoice. Reload the page if you closed it." : "Opening the payment window…"}
      </p>
    </>
  );
}

/** Shown after paying, until the plan is on. */
export function PaymentCheck() {
  const [state, set] = useState<"checking" | "late">("checking");
  useEffect(() => {
    let stop = false;
    void (async () => {
      for (let i = 0; i < 8 && !stop; i++) {
        const r = await finishCheckout().catch(() => null);
        if (r?.data) return location.replace("/app/settings?billing=on#plan");
        await new Promise((ok) => setTimeout(ok, 2500));
      }
      if (!stop) set("late");
    })();
    return () => { stop = true; };
  }, []);
  return <p role="status" className="mb-6 rounded-lg bg-wash px-4 py-3 font-medium text-ink">{state === "checking" ? "Checking your payment…" : "The payment is not confirmed yet. Your plan switches on by itself as soon as it is, so you can close this page."}</p>;
}
