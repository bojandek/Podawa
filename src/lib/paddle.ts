import { createHmac, timingSafeEqual } from "node:crypto";

/** The parts of Paddle's API that billing uses. Paddle is the seller of record: it charges cards, adds VAT and sends invoices. */
export class PaddleError extends Error {
  constructor(public status: number, public code: string, detail: string) { super(`Paddle ${status} ${code}: ${detail}`); }
}

const sandbox = () => (process.env.PADDLE_API_KEY ?? "").startsWith("pdl_sdbx_");
const base = () => process.env.PADDLE_API_BASE || (sandbox() ? "https://sandbox-api.paddle.com" : "https://api.paddle.com");

export async function paddle<T>(method: "GET" | "POST" | "PATCH", path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(base() + path, {
      method,
      headers: { authorization: `Bearer ${process.env.PADDLE_API_KEY}`, "paddle-version": "1", ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(method === "GET" ? 4_000 : 20_000),
    });
  } catch (e) {
    throw new PaddleError(0, "no_answer", e instanceof Error ? e.message : String(e));
  }
  const json = (await res.json().catch(() => null)) as { data?: T; error?: { code?: string; detail?: string } } | null;
  if (!res.ok || !json?.data) throw new PaddleError(res.status, json?.error?.code ?? "unknown", json?.error?.detail ?? "no details");
  return json.data;
}

/** Header: "ts=…;h1=…", where h1 is an HMAC of "ts:body". There can be several h1 while a secret is being replaced. */
export function signatureOk(header: string, body: string, secret: string, now = Date.now()) {
  const parts = header.split(";").map((p) => p.split("=") as [string, string | undefined]);
  const ts = parts.find(([k]) => k === "ts")?.[1];
  if (!ts || !/^\d+$/.test(ts) || Math.abs(now / 1000 - Number(ts)) > 300) return false;
  const want = createHmac("sha256", secret).update(`${ts}:${body}`).digest();
  return parts.some(([k, v]) => {
    const got = k === "h1" && v ? Buffer.from(v, "hex") : null;
    return got?.length === want.length && timingSafeEqual(got, want);
  });
}
