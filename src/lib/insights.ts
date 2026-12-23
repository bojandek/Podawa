import { slot } from "./time";

export interface Measured { topic: string; at: Date; tz: string; impressions: number; reactions: number; comments: number; reposts: number }
export interface Group { key: string; posts: number; impressions: number; rate: number }

/** Below this many posts a group is shown but never called "best". */
export const MIN_SAMPLE = 3;

const engaged = (p: Measured) => p.reactions + p.comments + p.reposts;

export function summary(posts: Measured[]) {
  const impressions = posts.reduce((n, p) => n + p.impressions, 0);
  return {
    posts: posts.length,
    impressions,
    median: median(posts.map((p) => p.impressions)),
    rate: impressions ? posts.reduce((n, p) => n + engaged(p), 0) / impressions : 0,
    comments: posts.reduce((n, p) => n + p.comments, 0),
  };
}

export function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function group(posts: Measured[], key: (p: Measured) => string): Group[] {
  const by = new Map<string, Measured[]>();
  for (const p of posts) by.set(key(p), [...(by.get(key(p)) ?? []), p]);
  return [...by].map(([k, ps]) => {
    const s = summary(ps);
    // Median, so one viral post does not crown its topic or its hour.
    return { key: k, posts: ps.length, impressions: s.median, rate: s.rate };
  }).sort((a, b) => b.impressions - a.impressions);
}

export const byTopic = (posts: Measured[]) => group(posts, (p) => p.topic || "No topic");

const band = (h: number) => (h < 7 ? 0 : h < 10 ? 1 : h < 13 ? 2 : h < 17 ? 3 : h < 21 ? 4 : 5);
export const BANDS = ["Before 7", "7 to 10", "10 to 13", "13 to 17", "17 to 21", "After 21"];

export const byTime = (posts: Measured[]) =>
  group(posts, (p) => {
    const s = slot(p.at, p.tz);
    return `${s.day}:${band(s.hour)}`;
  });

export const best = (groups: Group[]) => groups.find((g) => g.posts >= MIN_SAMPLE && g.key !== "No topic") ?? null;
