import type { Metadata } from "next";
import Link from "next/link";
import { verifyEmail } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Logo } from "@/components/ui";
import { readEmailToken } from "@/lib/accounts";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false }, referrer: "no-referrer" };
/** Mail scanners open links on their own, so opening this page confirms nothing until the button is pressed. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const email = await readEmailToken(token, "verify");
  return (
    <main className="mx-auto max-w-md px-4 py-8 sm:py-16">
      <Logo />
      <h1 className="mt-8 text-4xl font-extrabold">{email ? "Confirm your email" : "This link no longer works"}</h1>
      <p className="mb-8 mt-4 text-soft">{email ? `We will send reminders to ${email}.` : "It was already used, or it is older than a week. You can send a new one from Settings."}</p>
      {email ? <ActionForm action={verifyEmail} submit="Yes, this is my address" busy="Confirming"><input type="hidden" name="token" value={token} /></ActionForm> : <Link href="/app/settings#account" className="btn btn-main">Open Settings</Link>}
    </main>
  );
}
