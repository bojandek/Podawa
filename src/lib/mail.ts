import { APP } from "./brand";
import { getDb } from "./db";
import { appUrl } from "./linkedin";

export interface Mail { to: string; subject: string; body: string; label: string; path: string }

const hasKey = () => Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
/** While developing, messages are printed in the terminal instead of being sent. */
const toTerminal = () => !hasKey() && process.env.NODE_ENV === "development";
export const mailReady = () => hasKey() || toTerminal();

/** Queues a message and tries to send it straight away. The publisher loop picks up whatever is left. */
export async function sendMail(m: Mail) {
  if (!mailReady()) return;
  await (await getDb()).q("insert into outbox (to_email, subject, body, link_label, link) values ($1,$2,$3,$4,$5)",
    [m.to, m.subject.replace(/\s+/g, " ").slice(0, 200), m.body, m.label, `${appUrl()}${m.path}`]);
  void drainMail().catch((e) => console.error("[mail]", e));
}

interface Row { id: string; to_email: string; subject: string; body: string; link_label: string; link: string; attempts: number }
const MAX_TRIES = 6;

/** Safe to run from several processes: taking a message moves its next try into the future. */
export async function drainMail() {
  if (!mailReady()) return;
  const db = await getDb();
  for (let i = 0; i < 200; i++) {
    const [m] = await db.q<Row>(
      `update outbox set attempts = attempts + 1, next_at = now() + make_interval(mins => (array[1,5,15,60,240,240])[least(attempts + 1, 6)])
       where id = (select id from outbox where next_at <= now() order by next_at limit 1 for update skip locked) returning *`);
    if (!m) return;
    const r = await deliver(m);
    if (r !== "sent") console.error(`[mail] ${r}`);
    if (r === "sent" || r.startsWith("refused") || m.attempts >= MAX_TRIES) await db.q("delete from outbox where id = $1", [m.id]);
  }
}

async function deliver(m: Row): Promise<string> {
  const text = `${m.body}\n\n${m.link_label}: ${m.link}`;
  if (toTerminal()) {
    console.log(`\n[mail] To: ${m.to_email}\n[mail] ${m.subject}\n${text}\n`);
    return "sent";
  }
  try {
    const res = await fetch(`${process.env.RESEND_API_BASE || "https://api.resend.com"}/emails`, {
      method: "POST",
      // The key makes a repeat after a lost answer harmless.
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json", "idempotency-key": m.id },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: m.to_email, subject: m.subject, text, html: html(m), reply_to: process.env.CONTACT_EMAIL || undefined }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return "sent";
    // A bad key, a used-up quota or a clash with a running send can clear up. Anything else in the 400s will not.
    const later = res.status >= 500 || [401, 403, 409, 429].includes(res.status);
    return `${later ? "try later" : "refused"}: ${res.status} ${(await res.text()).slice(0, 200)}`;
  } catch (e) {
    return `try later: ${e instanceof Error ? e.message : e}`;
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const html = (m: Row) => `<!doctype html><html lang="en"><body style="margin:0;background:#ffb9cf;padding:32px 16px;font-family:Arial,sans-serif;font-size:16px;line-height:1.55;color:#171a2e">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:3px;padding:28px">
<p style="margin:0 0 20px;font-family:Georgia,serif;font-size:24px;font-weight:bold">${APP}</p>
${m.body.split("\n\n").map((p) => `<p style="margin:0 0 16px">${esc(p).replaceAll("\n", "<br>")}</p>`).join("\n")}
<p style="margin:24px 0 0"><a href="${esc(m.link)}" style="display:inline-block;background:#171a2e;color:#ffffff;text-decoration:none;font-weight:bold;border-radius:4px;padding:12px 18px">${esc(m.link_label)}</a></p>
</div></body></html>`;
