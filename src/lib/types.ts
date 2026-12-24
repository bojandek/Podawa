import type { PlanId } from "./plans";
export type Role = "owner" | "editor" | "client";
export type Status = "draft" | "in_review" | "approved" | "scheduled" | "publishing" | "needs_manual" | "published" | "failed";

export interface Voice { audience: string; tone: string; topics: string[]; avoid: string[]; samples: string; language: string }
export const emptyVoice: Voice = { audience: "", tone: "", topics: [], avoid: [], samples: "", language: "English" };

/** A weekly posting time. Monday is day 0, and the time is the author's own. */
export interface Slot { day: number; time: string }
export interface PostImage { id: string; width: number; height: number; alt: string }

export interface Ctx {
  user: { id: string; name: string; email: string };
  workspace: { id: string; name: string; plan: PlanId; approval_policy: "team" | "owner_or_client" };
  role: Role;
}
export interface Author {
  id: string; name: string; headline: string; timezone: string; voice: Partial<Voice>; slots: Slot[];
  linkedin_sub: string | null; linkedin_expires_at: Date | null;
}
export interface Post {
  id: string; workspace_id: string; author_id: string; author_name: string; author_headline: string; timezone: string;
  body: string; topic: string; status: Status; source: "app" | "import"; ai_assisted: boolean; version: number;
  approved_version: number | null; review_note: string; review_by: string | null; scheduled_by: string | null; scheduled_at: Date | null; published_at: Date | null;
  url: string | null; last_error: string | null; updated_at: Date;
  images: PostImage[];
  impressions: number | null; reactions: number | null; comments: number | null; reposts: number | null;
}
export const statusLabel: Record<Status, string> = {
  draft: "Draft", in_review: "Waiting for approval", approved: "Approved", scheduled: "Scheduled",
  publishing: "Publishing", needs_manual: "Post by hand", published: "Published", failed: "Needs a look",
};
