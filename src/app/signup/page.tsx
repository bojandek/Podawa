import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Entry } from "@/components/entry";
import { readInvite } from "@/lib/accounts";
import { currentCtx } from "@/lib/session";

export const metadata: Metadata = { title: "Create an account" };
export default async function Page({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  const { invite = "" } = await searchParams;
  if (await currentCtx()) redirect(invite ? `/invite/${encodeURIComponent(invite)}` : "/app");
  return <Entry mode="signup" invite={invite} team={invite ? (await readInvite(invite))?.name : undefined} />;
}
