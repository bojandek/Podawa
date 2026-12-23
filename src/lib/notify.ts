import { getDb } from "./db";
import { sendMail } from "./mail";

type Event = "review" | "approved" | "changes" | "by_hand" | "failed";
interface About {
  id: string; body: string; workspace_id: string; note?: string | null;
  review_by?: string | null; scheduled_by?: string | null;
  by?: { id: string; name: string };
  workspace?: { approval_policy: "team" | "owner_or_client" };
}

const quote = (body: string) => {
  const line = body.split("\n").find((l) => l.trim())?.trim() ?? "";
  return `“${line.length > 80 ? `${line.slice(0, 80).trimEnd()}…` : line}”`;
};

/** Emails the people who have to act next. Only confirmed addresses, and only those who left reminders on. */
export async function notify(event: Event, p: About) {
  const q = quote(p.body), who = p.by?.name ?? "";
  const [subject, body, label] = {
    review: [`Please read: ${q}`, `${who} asks for your approval.`, "Read the post"],
    approved: [`Approved: ${q}`, `${who} approved the text. It is ready to be scheduled.`, "Pick a time"],
    changes: [`Changes wanted: ${q}`, `${who} sent the post back:\n\n${p.note}`, "Open the draft"],
    by_hand: [`Time to post: ${q}`, p.note ?? "It is time. Copy the text and post it on LinkedIn.", "Copy the text"],
    failed: [`Check this post: ${q}`, p.note ?? "Publishing did not finish.", "Open the post"],
  }[event] as [string, string, string];
  try {
    const members = await (await getDb()).q<{ id: string; email: string; role: string; reachable: boolean }>(
      `select u.id, u.email, m.role, u.email_verified_at is not null and u.notify reachable
       from memberships m join users u on u.id = m.user_id where m.workspace_id = $1`, [p.workspace_id]);
    const doer = event === "review" ? null : event === "approved" || event === "changes" ? p.review_by : p.scheduled_by;
    const to = event === "review"
      ? members.filter((m) => p.workspace?.approval_policy === "team" || m.role !== "editor")
      : members.some((m) => m.id === doer) ? members.filter((m) => m.id === doer) : members.filter((m) => m.role === "owner");
    for (const m of to) if (m.reachable && m.id !== p.by?.id)
      await sendMail({ to: m.email, subject, body: `${body}\n\nYou can turn these emails off in Settings.`, label, path: `/app/write/${p.id}` });
  } catch (e) {
    // The post itself has already moved on; a missing reminder must not undo that.
    console.error("[notify]", e);
  }
}
