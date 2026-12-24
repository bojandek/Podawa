import { getDb } from "./db";
import { UserError } from "./errors";
import { revise } from "./posts";
import type { Ctx } from "./types";

/** LinkedIn takes up to 20 pictures in a post. Nobody swipes through that many. */
export const MAX_IMAGES = 9;
export const MAX_BYTES = 5_000_000;
/** LinkedIn's own limit. */
const MAX_PIXELS = 36_152_320;
const ALT = 1000;
const room = (plan: string) => (plan === "free" ? 50 : 500) * 1_000_000;

/** Reads the type and size from the file itself, never from what the browser says it is. */
export function readImage(b: Uint8Array): { mime: "image/jpeg" | "image/png"; width: number; height: number } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length > 24 && v.getUint32(0) === 0x89504e47 && v.getUint32(4) === 0x0d0a1a0a && v.getUint32(12) === 0x49484452) return { mime: "image/png", width: v.getUint32(16), height: v.getUint32(20) };
  if (b.length < 4 || v.getUint16(0) !== 0xffd8) return null;
  for (let i = 2; i + 9 < b.length; ) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1]!;
    if (m === 0xff) { i++; continue; }
    // SOF markers carry the size. C4, C8 and CC share the range but mean something else.
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { mime: "image/jpeg", height: v.getUint16(i + 5), width: v.getUint16(i + 7) };
    i += 2 + v.getUint16(i + 2);
  }
  return null;
}

export async function addImage(ctx: Ctx, postId: string, version: number, data: Uint8Array) {
  if (data.length > MAX_BYTES) throw new UserError("That picture is over 5 MB. Make it smaller first.");
  const img = readImage(data);
  if (!img || !img.width || !img.height) throw new UserError("Use a JPG or PNG picture.");
  if (img.width * img.height >= MAX_PIXELS) throw new UserError("That picture has more pixels than LinkedIn accepts. Make it smaller first.");
  return revise(ctx, postId, version, async (t, p) => {
    if (p.images.length >= MAX_IMAGES) throw new UserError(`A post can have up to ${MAX_IMAGES} pictures here.`);
    const [{ n } = { n: 0 }] = await t.q<{ n: number }>("select coalesce(sum(i.bytes), 0)::float8 n from post_images i join posts p on p.id = i.post_id where p.workspace_id = $1", [ctx.workspace.id]);
    if (n + data.length > room(ctx.workspace.plan)) throw new UserError("This workspace has no room for more pictures. Remove some from older posts.");
    await t.q("insert into post_images (post_id, mime, width, height, bytes, data) values ($1,$2,$3,$4,$5,$6)", [p.id, img.mime, img.width, img.height, data.length, data]);
  });
}

export const removeImage = (ctx: Ctx, postId: string, version: number, imageId: string) =>
  revise(ctx, postId, version, async (t, p) => {
    if (!(await t.q("delete from post_images where post_id = $1 and id::text = $2 returning id", [p.id, imageId])).length) throw new UserError("That picture is already gone.");
  });

export const describeImage = (ctx: Ctx, postId: string, version: number, imageId: string, alt: string) =>
  revise(ctx, postId, version, async (t, p) => {
    if (!(await t.q("update post_images set alt = $3 where post_id = $1 and id::text = $2 returning id", [p.id, imageId, alt.trim().slice(0, ALT)])).length) throw new UserError("That picture is gone.");
  });

export async function openImage(ctx: Ctx, id: string) {
  const [i] = await (await getDb()).q<{ mime: string; data: Uint8Array }>(
    "select i.mime, i.data from post_images i join posts p on p.id = i.post_id where p.workspace_id = $1 and i.id::text = $2", [ctx.workspace.id, id]);
  return i ?? null;
}
