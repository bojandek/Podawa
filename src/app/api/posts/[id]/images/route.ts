import { UserError } from "@/lib/errors";
import { addImage, MAX_BYTES } from "@/lib/images";
import { currentCtx } from "@/lib/session";

/** A plain route, because server actions stop at 1 MB. Stops reading as soon as the file is too big. */
async function readBody(req: Request) {
  const parts: Uint8Array[] = [];
  let size = 0;
  if (req.body) for await (const c of req.body as unknown as AsyncIterable<Uint8Array>) {
    size += c.length;
    if (size > MAX_BYTES) throw new UserError("That picture is over 5 MB. Make it smaller first.");
    parts.push(c);
  }
  return new Uint8Array(Buffer.concat(parts));
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await currentCtx();
  if (!ctx) return Response.json({ error: "You are logged out. Log in again." }, { status: 401 });
  try {
    const version = Number(new URL(req.url).searchParams.get("version"));
    return Response.json({ data: await addImage(ctx, (await params).id, version, await readBody(req)) });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400 });
    console.error(e);
    return Response.json({ error: "Something went wrong on our side. Try again." }, { status: 500 });
  }
}
