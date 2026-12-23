import Link from "next/link";
import { redirect } from "next/navigation";
import { acceptInvite } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Slip } from "@/components/ui";
import { readInvite } from "@/lib/accounts";
import { currentCtx } from "@/lib/session";

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await readInvite(token);
  const ctx = await currentCtx();
  if (invite && !ctx) redirect(`/signup?invite=${encodeURIComponent(token)}`);
  return (
    <Slip stock="var(--color-paper-yellow)">
      {invite ? (
        <><h1 className="text-4xl font-extrabold">Join {invite.name}</h1>
          <p className="mb-6 mt-3 text-soft">{invite.role === "client" ? "You will be able to read and approve posts." : "You will be able to write and schedule posts."}</p>
          <ActionForm action={acceptInvite} submit="Join" busy="Joining"><input type="hidden" name="invite" value={token} /></ActionForm></>
      ) : (
        <><h1 className="text-4xl font-extrabold">This invite no longer works</h1><p className="mt-3 text-soft">It expired or was already used. Ask for a new link.</p><Link className="btn btn-plain mt-6" href="/">Go to the front page</Link></>
      )}
    </Slip>
  );
}
