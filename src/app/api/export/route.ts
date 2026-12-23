import { exportData } from "@/lib/accounts";
import { currentCtx } from "@/lib/session";

export async function GET() {
  const ctx = await currentCtx();
  if (!ctx) return new Response("Log in first", { status: 401 });
  return new Response(JSON.stringify(await exportData(ctx), null, 2), {
    headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="pinkdraft-data.json"', "cache-control": "no-store" },
  });
}
