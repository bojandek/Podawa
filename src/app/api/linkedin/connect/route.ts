import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthor } from "@/lib/accounts";
import { newToken } from "@/lib/crypto";
import { appUrl, authorizeUrl, linkedinReady } from "@/lib/linkedin";
import { currentCtx } from "@/lib/session";

export async function GET(req: NextRequest) {
  const ctx = await currentCtx();
  if (!ctx) return NextResponse.redirect(`${appUrl()}/login`);
  if (!linkedinReady() || ctx.role === "client") return NextResponse.redirect(`${appUrl()}/app/settings?linkedin=off`);
  const author = await getAuthor(ctx, req.nextUrl.searchParams.get("author") ?? "").catch(() => null);
  if (!author) return NextResponse.redirect(`${appUrl()}/app/settings?linkedin=failed`);
  const state = newToken();
  (await cookies()).set("pinkdraft_oauth", `${state}.${author.id}`, { httpOnly: true, sameSite: "lax", secure: appUrl().startsWith("https://"), path: "/api/linkedin", maxAge: 600 });
  return NextResponse.redirect(authorizeUrl(state));
}
