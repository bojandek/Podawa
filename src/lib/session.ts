import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { closeSession, openSession, resolveSession } from "./accounts";
import { appUrl } from "./linkedin";

const COOKIE = "pinkdraft_session";
const WS = "pinkdraft_workspace";
const base = () => ({ httpOnly: true, sameSite: "lax" as const, secure: appUrl().startsWith("https://"), path: "/" });

export const currentCtx = cache(async () => {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  return token ? resolveSession(token, jar.get(WS)?.value) : null;
});
export async function requireCtx() {
  return (await currentCtx()) ?? redirect("/login");
}
export async function startSession(userId: string) {
  const { token, expires } = await openSession(userId);
  (await cookies()).set(COOKIE, token, { ...base(), expires });
}
export async function endSession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await closeSession(t);
  jar.delete(COOKIE);
  jar.delete(WS);
}
export async function chooseWorkspace(id: string) {
  (await cookies()).set(WS, id, { ...base(), maxAge: 31_536_000 });
}
