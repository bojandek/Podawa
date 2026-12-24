"use client";
import { ImagePlus, X } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { dropImage, saveAlt, type Result } from "@/app/actions";
import type { PostImage } from "@/lib/types";

type Change = (version: number) => Promise<Result<{ version: number }>>;
const LONGEST = 2048;

/** Redraws the picture at a sensible size. That also drops hidden data such as where a photo was taken. */
async function prepare(file: File): Promise<Blob> {
  const src = await createImageBitmap(file);
  const k = Math.min(1, LONGEST / Math.max(src.width, src.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(src.width * k)); c.height = Math.max(1, Math.round(src.height * k));
  const g = c.getContext("2d")!;
  const save = (type: string) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("empty"))), type, 0.9));
  g.drawImage(src, 0, 0, c.width, c.height);
  // Screenshots and drawings stay sharp as PNG, unless that makes them heavy.
  if (file.type === "image/png") { const png = await save("image/png"); if (png.size < 1_500_000) return png; }
  g.globalCompositeOperation = "destination-over"; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  return save("image/jpeg");
}

export function Pictures({ postId, images, locked, change, max }: { postId: string; images: PostImage[]; locked: boolean; change: (fn: Change) => Promise<string>; max: number }) {
  const pick = useRef<HTMLInputElement>(null);
  const [busy, start] = useTransition();
  const [err, setErr] = useState("");
  const run = (fn: Change) => start(async () => setErr(await change(fn)));
  const add = (files: File[]) => start(async () => {
    setErr("");
    for (const f of files) {
      const blob = await prepare(f).catch(() => null);
      if (!blob) return setErr(`${f.name} is not a picture we can open. Use JPG or PNG.`);
      const e = await change(async (v) => (await fetch(`/api/posts/${postId}/images?version=${v}`, { method: "POST", body: blob })).json());
      if (e) return setErr(e);
    }
  });
  if (locked && !images.length) return null;
  return (
    <section aria-label="Pictures" className="mt-5">
      {images.length > 0 && <ul className="mb-3 grid gap-3">{images.map((i, n) => (
        <li key={i.id} className="card flex gap-3 p-2.5">
          <a href={`/api/images/${i.id}`} download={`picture-${n + 1}`} className="shrink-0" title="Download">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/images/${i.id}`} alt={i.alt || `Picture ${n + 1}`} width={i.width} height={i.height} className="size-24 rounded-md bg-wash object-cover" />
          </a>
          <div className="min-w-0 grow">
            <label className="block"><span className="label">Describe picture {n + 1}</span>
              <textarea rows={2} maxLength={1000} className="field text-sm" defaultValue={i.alt} disabled={locked} placeholder="For people who cannot see it"
                onBlur={(e) => { const alt = e.target.value.trim(); if (alt !== i.alt) run((v) => saveAlt(postId, v, i.id, alt)); }} /></label>
          </div>
          {!locked && <button className="btn btn-quiet self-start px-2.5" disabled={busy} aria-label={`Remove picture ${n + 1}`} onClick={() => run((v) => dropImage(postId, v, i.id))}><X size={18} aria-hidden /></button>}
        </li>))}</ul>}
      {!locked && <div className="flex flex-wrap items-center gap-3">
        <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ""; }} />
        {images.length < max && <button className="btn btn-plain" disabled={busy} onClick={() => pick.current?.click()}><ImagePlus size={18} aria-hidden /> {busy ? "Working…" : images.length ? "Add another" : "Add pictures"}</button>}
        <span aria-live="polite" className="text-sm font-medium text-red empty:absolute">{err}</span>
      </div>}
    </section>
  );
}
