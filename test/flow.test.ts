import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/lib/db";
import type { Ctx } from "@/lib/types";

// Empties the tables, so point TEST_DATABASE_URL only at a throwaway database.
let calls: { headers: Record<string, unknown>; body: string; url: string; method: string }[] = [];
let refuse = "";
let answer: { status: number; headers?: Record<string, string>; body?: string } | "drop" = { status: 201 };
let server: Server;
let db: Db;
let ana: Ctx, ben: Ctx;

const mod = {
  db: () => import("@/lib/db"), accounts: () => import("@/lib/accounts"), posts: () => import("@/lib/posts"),
  circles: () => import("@/lib/circles"), publisher: () => import("@/lib/publisher"), crypto: () => import("@/lib/crypto"),
};
const later = () => new Date(Date.now() + 3_600_000);
const BODY = "We cut onboarding from 9 days to 3.\n\nThe fix was one checklist.";

async function newUser(email: string): Promise<Ctx> {
  const a = await mod.accounts();
  const id = await a.register({ name: email.split("@")[0]!, email, password: "long enough pw", timezone: "Europe/Sarajevo" });
  return (await a.resolveSession((await a.openSession(id)).token))!;
}
async function newPost(ctx: Ctx, body = BODY) {
  const [author] = await (await mod.accounts()).listAuthors(ctx);
  return (await mod.posts()).createPost(ctx, author!.id, body);
}
async function scheduled(ctx: Ctx) {
  const P = await mod.posts();
  const id = await newPost(ctx);
  await P.approve(ctx, id, 1);
  await P.schedule(ctx, id, later());
  await db.q("update posts set scheduled_at = now() - interval '1 minute' where id = $1", [id]);
  return id;
}
async function connect(ctx: Ctx, days = 30) {
  await db.q("update authors set linkedin_sub = 'abc', linkedin_token = $2, linkedin_expires_at = now() + make_interval(days => $3) where workspace_id = $1",
    [ctx.workspace.id, (await mod.crypto()).seal("secret-token"), days]);
}

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d)).on("end", () => {
      calls.push({ headers: req.headers, body, url: req.url!, method: req.method! });
      if (req.url!.startsWith("/rest/images")) return void res.end(JSON.stringify({ value: { uploadUrl: `${process.env.LINKEDIN_API_BASE}/up/${calls.length}`, image: `urn:li:image:${calls.length}` } }));
      if (req.url!.startsWith("/up/")) return void res.writeHead(refuse ? 400 : 201).end();
      if (answer === "drop") return void req.socket.destroy();
      res.writeHead(answer.status, { "x-restli-id": "urn:li:share:77", "content-type": "application/json", ...answer.headers }).end(answer.body ?? "");
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  vi.stubEnv("LINKEDIN_API_BASE", base);
  const d = await mod.db();
  if (process.env.TEST_DATABASE_URL) {
    vi.stubEnv("DATABASE_URL", process.env.TEST_DATABASE_URL);
    db = await d.getDb();
  } else {
    db = await d.openEmbedded();
    await d.migrate(db);
    d.setDb(db);
  }
  await d.migrate(db);
});
afterAll(async () => { server.close(); await db.close(); });
beforeEach(async () => {
  calls = [];
  answer = { status: 201 };
  refuse = "";
  await db.exec("delete from circles; delete from workspaces; delete from users; delete from login_attempts;");
  ana = await newUser("ana@example.com");
  ben = await newUser("ben@example.com");
});

describe("accounts", () => {
  it("rejects wrong passwords and locks out after repeated tries", async () => {
    const { login } = await mod.accounts();
    expect(await login("ANA@example.com", "long enough pw")).toBe(ana.user.id);
    for (let i = 0; i < 8; i++) await expect(login("ana@example.com", "wrong")).rejects.toThrow(/do not match/);
    await expect(login("ana@example.com", "long enough pw")).rejects.toThrow(/Too many/);
  });
  it("lets an invite be used once, and holds the client role to reading and approving", async () => {
    const A = await mod.accounts(), P = await mod.posts();
    const token = await A.createInvite(ana, "client");
    await A.acceptInvite(ben.user.id, token);
    await expect(A.acceptInvite(ben.user.id, token)).rejects.toThrow(/already used/);
    const client: Ctx = { ...ana, user: ben.user, role: "client" };
    const id = await newPost(ana);
    await expect(P.savePost(client, id, { body: "x", topic: "", version: 1 })).rejects.toThrow(/read and approve/);
    await expect(A.createInvite(client, "editor")).rejects.toThrow(/owner/);
    await P.approve(client, id, 1);
    expect((await P.getPost(ana, id)).status).toBe("approved");
  });
  it("keeps workspaces apart", async () => {
    const P = await mod.posts();
    const id = await newPost(ana);
    await expect(P.getPost(ben, id)).rejects.toThrow(/does not exist/);
    await expect(P.deletePost(ben, id)).rejects.toThrow(/does not exist/);
    const [a] = await (await mod.accounts()).listAuthors(ana);
    await expect(P.createPost(ben, a!.id, "x")).rejects.toThrow(/author/);
  });
});

describe("approval", () => {
  it("covers one exact version", async () => {
    const P = await mod.posts();
    const id = await newPost(ana);
    await expect(P.schedule(ana, id, later())).rejects.toThrow(/Approve this version/);
    await P.approve(ana, id, 1);
    await P.schedule(ana, id, later());
    await P.savePost(ana, id, { body: `${BODY} Edited.`, topic: "", version: 1 });
    expect(await P.getPost(ana, id)).toMatchObject({ status: "draft", approved_version: null, version: 2 });
    await expect(P.approve(ana, id, 1)).rejects.toThrow(/changed/);
    await expect(P.savePost(ana, id, { body: "stale", topic: "", version: 1 })).rejects.toThrow(/Someone else/);
  });
  it("changing only the topic keeps the approval", async () => {
    const P = await mod.posts();
    const id = await newPost(ana);
    await P.approve(ana, id, 1);
    await P.savePost(ana, id, { body: BODY, topic: "Ops", version: 1 });
    expect((await P.getPost(ana, id)).status).toBe("approved");
  });
  it("stops editors when only the owner or client may approve, and stops unfinished text", async () => {
    const P = await mod.posts();
    const editor: Ctx = { ...ana, role: "editor", workspace: { ...ana.workspace, approval_policy: "owner_or_client" } };
    const id = await newPost(ana);
    await expect(P.approve(editor, id, 1)).rejects.toThrow(/owner or the client/);
    await P.requestReview(editor, id, 1);
    const gap = await newPost(ana, "It took [[add: days]].");
    await expect(P.approve(ana, gap, 1)).rejects.toThrow(/real fact/);
  });
  it("enforces the monthly plan limit", async () => {
    const P = await mod.posts();
    const at = later();
    for (let i = 0; i < 5; i++) { const id = await newPost(ana); await P.approve(ana, id, 1); await P.schedule(ana, id, at); }
    const id = await newPost(ana);
    await P.approve(ana, id, 1);
    await expect(P.schedule(ana, id, at)).rejects.toThrow(/includes 5/);
  });
});

describe("publishing", () => {
  it("posts once, even when two workers run together", async () => {
    await connect(ana);
    const id = await scheduled(ana);
    const { tick } = await mod.publisher();
    await Promise.all([tick(), tick(), tick()]);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.headers).toMatchObject({ authorization: "Bearer secret-token", "x-restli-protocol-version": "2.0.0" });
    expect(JSON.parse(calls[0]!.body)).toMatchObject({ author: "urn:li:person:abc", lifecycleState: "PUBLISHED" });
    expect(await (await mod.posts()).getPost(ana, id)).toMatchObject({ status: "published", url: "https://www.linkedin.com/feed/update/urn:li:share:77" });
  });
  it("never retries when it cannot know whether the post went out", async () => {
    await connect(ana);
    const { tick } = await mod.publisher();
    const P = await mod.posts();
    for (const a of ["drop", { status: 502 }] as const) {
      calls = [];
      answer = a;
      const id = await scheduled(ana);
      await tick(); await tick();
      expect(calls).toHaveLength(1);
      const p = await P.getPost(ana, id);
      expect(p.status).toBe("failed");
      expect(p.last_error).toMatch(/may be live/);
    }
  });
  it("hands over to the person when not connected, expired or signed out", async () => {
    const { tick } = await mod.publisher();
    const P = await mod.posts();
    const a = await scheduled(ana);
    await tick();
    expect((await P.getPost(ana, a)).status).toBe("needs_manual");
    await connect(ana, -1);
    const b = await scheduled(ana);
    await tick();
    expect((await P.getPost(ana, b)).last_error).toMatch(/expired/);
    expect(calls).toHaveLength(0);
    await connect(ana);
    answer = { status: 401 };
    const c = await scheduled(ana);
    await tick();
    expect((await P.getPost(ana, c)).last_error).toMatch(/sign in again/);
    await P.markPublished(ana, a, "https://www.linkedin.com/posts/ana_1");
    expect((await P.getPost(ana, a)).status).toBe("published");
  });
  it("surfaces a post stuck mid-publish instead of sending it again", async () => {
    await connect(ana);
    const id = await scheduled(ana);
    await db.q("update posts set status = 'publishing', claimed_at = now() - interval '11 minutes' where id = $1", [id]);
    await (await mod.publisher()).tick();
    expect(calls).toHaveLength(0);
    expect((await (await mod.posts()).getPost(ana, id)).status).toBe("failed");
  });
});

describe("circles", () => {
  it("give feedback on drafts and close once the post is out", async () => {
    const C = await mod.circles();
    const id = await C.createCircle(ana, "Founders", "Honest reads");
    const { invite_code } = await C.getCircle(ana, id);
    await expect(C.circleDrafts(ben, id)).rejects.toThrow(/not in that circle/);
    await C.joinCircle(ben, invite_code.toLowerCase());
    const post = await newPost(ana);
    await expect(C.shareDraft(ana, post, id, "Please like this post")).rejects.toThrow(/not for asking/);
    await C.shareDraft(ana, post, id, "Is the first line clear?");
    const [d] = await C.circleDrafts(ben, id);
    expect((await C.listCircles(ben))[0]).toMatchObject({ members: 2, waiting: 1 });
    await expect(C.giveFeedback(ana, d!.id, true, "I think it is great")).rejects.toThrow(/own draft/);
    await C.giveFeedback(ben, d!.id, true, "Name the checklist in line two.");
    expect((await C.feedbackForPost(ana, post))[0]!.feedback[0]).toMatchObject({ name: "ben", would_read: true });
    expect((await C.listCircles(ben))[0]!.waiting).toBe(0);
    await C.addToReadingList(ana, d!.id, "https://www.linkedin.com/posts/ana_1");
    await expect(C.giveFeedback(ben, d!.id, true, "One more thought here.")).rejects.toThrow(/closed/);
    await expect(C.leaveCircle(ben, id, ana.user.id)).rejects.toThrow(/Only the person who started/);
  });
});

describe("import", () => {
  it("updates numbers on a second import without duplicating posts", async () => {
    const P = await mod.posts();
    const [a] = await (await mod.accounts()).listAuthors(ana);
    const row = { url: "https://www.linkedin.com/posts/x", date: new Date(), text: "", topic: "Ops", impressions: 10, reactions: 1, comments: 0, reposts: 0 };
    expect(await P.importMetrics(ana, a!.id, [row])).toEqual({ added: 1, updated: 0 });
    expect(await P.importMetrics(ana, a!.id, [{ ...row, impressions: 99 }])).toEqual({ added: 0, updated: 1 });
    expect((await P.listPosts(ana)).map((p) => p.impressions)).toEqual([99]);
  });
});

/** The first bytes of a PNG: enough to read its size. */
const png = (w = 40, h = 30) => { const b = Buffer.alloc(64); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); b.write("IHDR", 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };

describe("pictures", () => {
  it("count as part of what was approved", async () => {
    const P = await mod.posts(), I = await import("@/lib/images");
    const id = await newPost(ana);
    await P.approve(ana, id, 1);
    const { version } = await I.addImage(ana, id, 1, png());
    const p = await P.getPost(ana, id);
    expect(p).toMatchObject({ status: "draft", approved_version: null, version: 2, images: [{ width: 40, height: 30, alt: "" }] });
    await expect(I.addImage(ana, id, 1, png())).rejects.toThrow(/Someone else/);
    await expect(I.addImage(ana, id, version, Buffer.from("<svg onload=alert(1)>                "))).rejects.toThrow(/JPG or PNG/);
    await expect(I.addImage(ana, id, version, png(9000, 9000))).rejects.toThrow(/more pixels/);
    await expect(I.addImage({ ...ana, role: "client" }, id, version, png())).rejects.toThrow(/read and approve/);
    expect(await I.openImage(ben, p.images[0]!.id)).toBeNull();
    expect(Buffer.from((await I.openImage(ana, p.images[0]!.id))!.data).equals(png())).toBe(true);
  });
  it("reads the size of a JPG", async () => {
    const { readImage } = await import("@/lib/images");
    expect(readImage(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, 0xff, 0xc0, 0, 11, 8, 0, 30, 0, 40, 3, 0, 0]))).toEqual({ mime: "image/jpeg", width: 40, height: 30 });
    expect(readImage(Uint8Array.from([0xff, 0xd8, 0xff]))).toBeNull();
  });
  it("go to LinkedIn before the post, and stop it when one is refused", async () => {
    const P = await mod.posts(), I = await import("@/lib/images"), { tick } = await mod.publisher();
    await connect(ana);
    for (const n of [1, 2]) {
      calls = [];
      answer = { status: 201, headers: { "x-restli-id": `urn:li:share:${n}` } };
      const id = await newPost(ana);
      let v = 1;
      for (let i = 0; i < n; i++) v = (await I.addImage(ana, id, v, png())).version;
      v = (await I.describeImage(ana, id, v, (await P.getPost(ana, id)).images[0]!.id, "A checklist on a wall")).version;
      await P.approve(ana, id, v); await P.schedule(ana, id, new Date()); await tick();
      expect((await P.getPost(ana, id)).status).toBe("published");
      expect(calls.filter((c) => c.method === "PUT")).toHaveLength(n);
      const { content } = JSON.parse(calls.at(-1)!.body);
      const first = { id: expect.stringMatching(/^urn:li:image:/), altText: "A checklist on a wall" };
      expect(content).toEqual(n === 1 ? { media: first } : { multiImage: { images: [first, { id: expect.stringMatching(/^urn:li:image:/) }] } });
    }
    calls = []; refuse = "yes";
    const id = await newPost(ana);
    await P.approve(ana, id, (await I.addImage(ana, id, 1, png())).version); await P.schedule(ana, id, new Date()); await tick();
    expect(await P.getPost(ana, id)).toMatchObject({ status: "failed", last_error: expect.stringMatching(/nothing was posted/) });
    expect(calls.some((c) => c.url === "/rest/posts")).toBe(false);
  });
});

describe("history", () => {
  it("keeps every text somebody read, and not every pause in typing", async () => {
    const P = await mod.posts();
    const id = await newPost(ana);
    let version = 1;
    const write = async (body: string, ai = false) => { version = (await P.savePost(ana, id, { body, topic: "", version, ai })).version; };
    await write("Two."); await write("Three.");
    expect((await P.listHistory(ana, id)).map((h) => h.body)).toEqual([BODY]);
    await P.approve(ana, id, version);
    await write("Four."); await write("Five, by the AI.", true);
    expect((await P.listHistory(ana, id)).map((h) => [h.body, h.status])).toEqual([["Four.", "draft"], ["Three.", "approved"], [BODY, "draft"]]);
    expect(await P.listHistory(ben, id)).toEqual([]);
    // A new picture or a "please change this" also ends an approval, and the approved text must survive that.
    await P.approve(ana, id, version);
    version = (await (await import("@/lib/images")).addImage(ana, id, version, png())).version;
    await write("Six.");
    expect((await P.listHistory(ana, id))[0]).toMatchObject({ body: "Five, by the AI.", status: "approved" });
    await P.requestReview(ana, id, version); await P.askForChanges(ana, id, "Shorter."); await write("Seven.");
    expect((await P.listHistory(ana, id)).slice(0, 2).map((h) => [h.body, h.status])).toEqual([["Six.", "in_review"], ["Five, by the AI.", "approved"]]);
  });
});

describe("weekly posting times", () => {
  it("fill up one after another, in the author's own time zone", async () => {
    const P = await mod.posts(), A = await mod.accounts();
    const [a] = await A.listAuthors(ana);
    const ready = async () => { const id = await newPost(ana); await P.approve(ana, id, 1); return id; };
    const now = new Date("2027-03-26T12:00:00Z"); // A Friday. Sarajevo changes its clocks that Sunday.
    await expect(P.schedule(ana, await ready(), "next", now)).rejects.toThrow(/posting times/);
    await expect(A.saveSlots(ana, a!.id, [{ day: 0, time: "25:00" }])).rejects.toThrow(/09:00/);
    await A.saveSlots(ana, a!.id, [{ day: 5, time: "09:00" }, { day: 0, time: "09:00" }, { day: 0, time: "09:00" }]);
    const got = [];
    for (let i = 0; i < 3; i++) got.push((await P.schedule(ana, await ready(), "next", now)).toISOString());
    expect(got).toEqual(["2027-03-27T08:00:00.000Z", "2027-03-29T07:00:00.000Z", "2027-04-03T07:00:00.000Z"]);
  });
});
