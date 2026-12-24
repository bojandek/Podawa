import { openImage } from "@/lib/images";
import { currentCtx } from "@/lib/session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await currentCtx();
  const img = ctx && (await openImage(ctx, (await params).id));
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(img.data), { headers: { "content-type": img.mime, "cache-control": "private, max-age=86400" } });
}
