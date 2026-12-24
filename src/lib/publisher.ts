import { getDb } from "./db";
import { publish, type Picture } from "./linkedin";
import { drainMail } from "./mail";
import { notify } from "./notify";

interface Claimed { id: string; body: string; linkedin_sub: string | null; linkedin_token: string | null; linkedin_expires_at: Date | null; author_id: string; workspace_id: string; scheduled_by: string | null }

/** Publishes everything that is due. Safe to run from several processes at once. */
export async function tick(): Promise<number> {
  const db = await getDb();
  // A process that died mid-publish leaves no way to know whether LinkedIn got the post, so a person decides.
  const stuck = await db.q<Pick<Claimed, "id" | "body" | "workspace_id" | "scheduled_by"> & { last_error: string }>(`update posts set status = 'failed', updated_at = now(),
      last_error = 'Publishing was interrupted. Check your profile before trying again, because the post may be live.'
    where status = 'publishing' and claimed_at < now() - interval '10 minutes'
    returning id, body, workspace_id, scheduled_by, last_error`);
  for (const p of stuck) await notify("failed", { ...p, note: p.last_error });

  let handled = 0;
  for (; handled < 100; handled++) {
    const [job] = await db.q<Claimed>(
      `with due as (
         select id from posts where status = 'scheduled' and scheduled_at <= now() and approved_version = version
         order by scheduled_at limit 1 for update skip locked)
       update posts p set status = 'publishing', claimed_at = now() from due, authors a
       where p.id = due.id and a.id = p.author_id
       returning p.id, p.body, p.author_id, p.workspace_id, p.scheduled_by, a.linkedin_sub, a.linkedin_token, a.linkedin_expires_at`);
    if (!job) break;

    const set = async (status: "needs_manual" | "failed", error: string | null) => {
      await db.q("update posts set status = $2, last_error = $3, updated_at = now() where id = $1", [job.id, status, error]);
      await notify(status === "failed" ? "failed" : "by_hand", { ...job, note: error });
    };

    if (!job.linkedin_sub || !job.linkedin_token) { await set("needs_manual", null); continue; }
    if (!job.linkedin_expires_at || job.linkedin_expires_at < new Date()) {
      await set("needs_manual", "The LinkedIn connection expired. Post this one by hand, then reconnect in Settings.");
      continue;
    }
    const pics = await db.q<Picture>("select mime, data, alt from post_images where post_id = $1 order by created_at, id", [job.id]);
    const r = await publish(job.linkedin_sub, job.linkedin_token, job.body, pics);
    if (r.kind === "published") {
      await db.q("update posts set status = 'published', published_at = now(), url = $2, last_error = null, updated_at = now() where id = $1",
        [job.id, r.urn ? `https://www.linkedin.com/feed/update/${r.urn}` : null]);
    } else if (r.kind === "reconnect") {
      await db.q("update authors set linkedin_token = null, linkedin_expires_at = null where id = $1", [job.author_id]);
      await set("needs_manual", "LinkedIn asked you to sign in again. Post this one by hand, then reconnect in Settings.");
    } else await set("failed", r.message);
  }
  return handled;
}

export function startLoop(everyMs = 20_000) {
  let stopped = false;
  let timer: NodeJS.Timeout;
  const run = async () => {
    try {
      const n = await tick();
      if (n) console.log(`[publisher] handled ${n}`);
      await drainMail();
    } catch (e) {
      console.error("[publisher]", e);
    }
    if (!stopped) timer = setTimeout(run, everyMs);
  };
  void run();
  return () => { stopped = true; clearTimeout(timer); };
}
