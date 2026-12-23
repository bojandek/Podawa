import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    await (await getDb()).q("select 1");
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[health]", e);
    return Response.json({ ok: false }, { status: 503 });
  }
}
