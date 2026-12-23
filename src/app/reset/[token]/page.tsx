import type { Metadata } from "next";
import Link from "next/link";
import { resetPassword } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Logo } from "@/components/ui";
import { readEmailToken } from "@/lib/accounts";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false }, referrer: "no-referrer" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const email = await readEmailToken(token, "reset");
  return (
    <main className="mx-auto max-w-md px-4 py-8 sm:py-16">
      <Logo />
      <h1 className="mt-8 text-4xl font-extrabold">{email ? "Choose a new password" : "This link no longer works"}</h1>
      {email ? (
        <ActionForm action={resetPassword} submit="Save and log in" className="mt-8 space-y-5">
          <input type="hidden" name="token" value={token} /><input type="hidden" name="username" autoComplete="username" value={email} readOnly />
          <p className="text-soft">For {email}. Other devices are logged out.</p>
          <label className="block"><span className="label">New password</span><input className="field" type="password" name="password" autoComplete="new-password" required minLength={10} maxLength={200} /><span className="hint mt-1 block">At least 10 characters</span></label>
        </ActionForm>
      ) : <><p className="mt-4 text-soft">It was already used, or it is older than an hour.</p><Link href="/forgot" className="btn btn-main mt-6">Send a new link</Link></>}
    </main>
  );
}
