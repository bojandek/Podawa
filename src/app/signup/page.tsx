import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Entry } from "@/components/entry";
import { readInvite } from "@/lib/accounts";
import { isPaid } from "@/lib/plans";
import { currentCtx } from "@/lib/session";

export const metadata: Metadata = { title: "Create an account" };
export default async function Page({ searchParams }: { searchParams: Promise<{ invite?: string; plan?: string }> }) {
  const { invite = "", plan = "" } = await searchParams;
  if (await currentCtx()) redirect(invite ? `/invite/${encodeURIComponent(invite)}` : isPaid(plan) ? "/app/settings#plan" : "/app");
  return <Entry mode="signup" invite={invite} plan={isPaid(plan) ? plan : undefined} team={invite ? (await readInvite(invite))?.name : undefined} />;
}
