import { notFound } from "next/navigation";
import { Editor } from "@/components/editor";
import { getAuthor } from "@/lib/accounts";
import { aiReady, aiUsed } from "@/lib/ai";
import { feedbackForPost, listCircles } from "@/lib/circles";
import { UserError } from "@/lib/errors";
import { MAX_IMAGES } from "@/lib/images";
import { aiTrains } from "@/lib/llm";
import { linkedinReady } from "@/lib/linkedin";
import { plans } from "@/lib/plans";
import { getPost, listHistory, mayApprove, nextSlot } from "@/lib/posts";
import { requireCtx } from "@/lib/session";
import { pretty, toLocalInput } from "@/lib/time";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  const { id } = await params;
  const post = await getPost(ctx, id).catch((e) => { if (e instanceof UserError) notFound(); throw e; });
  const [author, circles, feedback, used, history, free] = await Promise.all([getAuthor(ctx, post.author_id), listCircles(ctx), feedbackForPost(ctx, id), aiUsed(ctx), listHistory(ctx, id), nextSlot(ctx, post.author_id, post.id)]);
  const connected = Boolean(author.linkedin_sub && author.linkedin_expires_at && author.linkedin_expires_at > new Date());
  const suggested = post.scheduled_at && post.scheduled_at > new Date() ? toLocalInput(post.scheduled_at, post.timezone) : `${toLocalInput(new Date(Date.now() + 86_400_000), post.timezone).slice(0, 10)}T09:00`;
  return (
    <Editor key={post.id} post={post} canEdit={ctx.role !== "client"} canApprove={mayApprove(ctx)} connected={connected} linkedinOn={linkedinReady()}
      ai={{ ready: aiReady(), trains: aiTrains(), left: Math.max(0, plans[ctx.workspace.plan].ai - used) }} circles={circles.map((c) => ({ id: c.id, name: c.name }))}
      feedback={feedback.map((f) => ({ id: f.id, circle: f.circle, stale: f.body !== post.body, notes: f.feedback }))} suggested={suggested}
      free={free && pretty(free, post.timezone)} history={history} maxImages={MAX_IMAGES} />
  );
}
