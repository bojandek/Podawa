import type { Metadata } from "next";
import Link from "next/link";
import { forgotPassword } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Logo } from "@/components/ui";
import { mailReady } from "@/lib/mail";

export const metadata: Metadata = { title: "Forgot your password?" };
export const dynamic = "force-dynamic";
export default function Page() {
  return (
    <main className="mx-auto max-w-md px-4 py-8 sm:py-16">
      <Logo />
      <h1 className="mt-8 text-4xl font-extrabold">Forgot your password?</h1>
      {mailReady() ? <>
        <p className="mt-4 text-soft">Enter the email you signed up with. We send a link for choosing a new one.</p>
        <ActionForm action={forgotPassword} submit="Send the link" busy="Sending" className="mt-8 space-y-5">
          <label className="block"><span className="label">Email</span><input className="field" type="email" name="email" autoComplete="email" required /></label>
        </ActionForm>
      </> : <p className="mt-4 text-soft">Email is not set up on this server yet, so passwords cannot be changed this way.</p>}
      <p className="mt-8"><Link className="link" href="/login">Back to log in</Link></p>
    </main>
  );
}
