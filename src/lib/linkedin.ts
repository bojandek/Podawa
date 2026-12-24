import { seal, unseal } from "./crypto";
import { getDb } from "./db";

const AUTH = process.env.LINKEDIN_AUTH_BASE ?? "https://www.linkedin.com/oauth/v2";
const API = process.env.LINKEDIN_API_BASE ?? "https://api.linkedin.com";
const SCOPES = "openid profile w_member_social";

export const linkedinReady = () => Boolean(process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET);
/** Render tells the app its address, so APP_URL is needed only for a domain of your own. */
export const appUrl = () => (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000").replace(/\/$/, "");
const redirectUri = () => `${appUrl()}/api/linkedin/callback`;

export function authorizeUrl(state: string) {
  const q = new URLSearchParams({ response_type: "code", client_id: process.env.LINKEDIN_CLIENT_ID!, redirect_uri: redirectUri(), state, scope: SCOPES });
  return `${AUTH}/authorization?${q}`;
}

export async function connectAuthor(authorId: string, code: string) {
  const res = await fetch(`${AUTH}/accessToken`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code", code, redirect_uri: redirectUri(),
      client_id: process.env.LINKEDIN_CLIENT_ID!, client_secret: process.env.LINKEDIN_CLIENT_SECRET!,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`LinkedIn token exchange failed: ${res.status}`);
  const tok = (await res.json()) as { access_token: string; expires_in: number };
  const me = await fetch(`${API}/v2/userinfo`, { headers: { authorization: `Bearer ${tok.access_token}` }, signal: AbortSignal.timeout(15_000) });
  if (!me.ok) throw new Error(`LinkedIn userinfo failed: ${me.status}`);
  const { sub } = (await me.json()) as { sub: string };
  await (await getDb()).q("update authors set linkedin_sub = $2, linkedin_token = $3, linkedin_expires_at = $4 where id = $1",
    [authorId, sub, seal(tok.access_token), new Date(Date.now() + tok.expires_in * 1000)]);
}

/** LinkedIn's "little" text format: reserved characters are escaped, hashtags use the template so they stay clickable. */
export function toLittleText(text: string) {
  const esc = (s: string) => s.replace(/[\\|{}@[\]()<>#*_~]/g, "\\$&");
  let out = "", last = 0;
  for (const m of text.matchAll(/(?<![\p{L}\p{M}\p{N}_&#])#([\p{L}\p{M}\p{N}_]*\p{L}[\p{L}\p{M}\p{N}_]*)/gu)) {
    out += `${esc(text.slice(last, m.index))}{hashtag|\\#|${esc(m[1]!)}}`;
    last = m.index + m[0].length;
  }
  return out + esc(text.slice(last));
}

export type PublishResult =
  | { kind: "published"; urn: string }
  | { kind: "reconnect" }
  /** LinkedIn said no, so nothing was posted and trying again is safe. */
  | { kind: "rejected"; message: string }
  /** No clear answer. The post may be live, so it must never be retried automatically. */
  | { kind: "unknown"; message: string };

export interface Picture { mime: string; data: Uint8Array; alt: string }

/** Sends one picture and returns its LinkedIn id. Nothing is visible to anyone until a post uses it. */
async function upload(sub: string, headers: Record<string, string>, pic: Picture): Promise<string> {
  const must = (r: Response) => { if (!r.ok) throw r; return r; };
  const res = must(await fetch(`${API}/rest/images?action=initializeUpload`, {
    method: "POST", headers, body: JSON.stringify({ initializeUploadRequest: { owner: `urn:li:person:${sub}` } }), signal: AbortSignal.timeout(20_000),
  }));
  const { value } = (await res.json()) as { value: { uploadUrl: string; image: string } };
  must(await fetch(value.uploadUrl, { method: "PUT", headers: { authorization: headers.authorization!, "content-type": pic.mime }, body: new Uint8Array(pic.data), signal: AbortSignal.timeout(60_000) }));
  return value.image;
}

const media = (ids: string[], pics: Picture[]) => {
  const items = ids.map((id, i) => ({ id, ...(pics[i]!.alt && { altText: pics[i]!.alt }) }));
  return items.length === 0 ? {} : items.length === 1 ? { content: { media: items[0] } } : { content: { multiImage: { images: items } } };
};

export async function publish(sub: string, sealedToken: string, text: string, pics: Picture[] = []): Promise<PublishResult> {
  const headers = {
    authorization: `Bearer ${unseal(sealedToken)}`,
    "content-type": "application/json",
    "linkedin-version": process.env.LINKEDIN_API_VERSION || "202611",
    "x-restli-protocol-version": "2.0.0",
  };
  let ids: string[];
  try {
    ids = await Promise.all(pics.map((p) => upload(sub, headers, p)));
  } catch (e) {
    if (e instanceof Response && e.status === 401) return { kind: "reconnect" };
    return { kind: "rejected", message: `LinkedIn did not take the ${pics.length === 1 ? "picture" : "pictures"}, so nothing was posted. You can safely try again.` };
  }
  let res: Response;
  try {
    res = await fetch(`${API}/rest/posts`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        author: `urn:li:person:${sub}`,
        commentary: toLittleText(text),
        visibility: "PUBLIC",
        distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false,
        ...media(ids, pics),
      }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return { kind: "unknown", message: "The connection to LinkedIn dropped. Check your profile before trying again, because the post may be live." };
  }
  if (res.status === 201) return { kind: "published", urn: res.headers.get("x-restli-id") ?? "" };
  if (res.status === 401) return { kind: "reconnect" };
  if (res.status === 429) return { kind: "rejected", message: "LinkedIn's daily posting limit was reached. Schedule it again for tomorrow." };
  if (res.status < 500) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    return { kind: "rejected", message: `LinkedIn did not accept the post${body?.message ? `: ${body.message.slice(0, 200)}` : ` (error ${res.status}).`}` };
  }
  return { kind: "unknown", message: "LinkedIn had a problem while receiving the post. Check your profile before trying again, because it may be live." };
}
