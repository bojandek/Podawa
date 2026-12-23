import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthor } from "@/lib/accounts";
import { appUrl, connectAuthor } from "@/lib/linkedin";
import { currentCtx } from "@/lib/session";

export async function GET(req: NextRequest) {
  const back = (r: string) => NextResponse.redirect(`${appUrl()}/app/settings?linkedin=${r}`);
  const jar = await cookies();
  const [state, authorId] = (jar.get("pinkdraft_oauth")?.value ?? "").split(".");
  jar.delete({ name: "pinkdraft_oauth", path: "/api/linkedin" });
  const q = req.nextUrl.searchParams;
  const code = q.get("code");
  if (q.get("error")) return back("cancelled");
  const ctx = await currentCtx();
  if (!ctx || ctx.role === "client" || !state || !authorId || !code || q.get("state") !== state) return back("failed");
  try {
    await connectAuthor((await getAuthor(ctx, authorId)).id, code);
    return back("connected");
  } catch (e) {
    console.error("[linkedin]", e instanceof Error ? e.message : e);
    return back("failed");
  }
}
