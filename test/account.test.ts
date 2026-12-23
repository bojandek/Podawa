import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as A from "@/lib/accounts";
import * as B from "@/lib/billing";
import * as C from "@/lib/circles";
import { getDb, migrate, openEmbedded, setDb, type Db } from "@/lib/db";
import { drainMail } from "@/lib/mail";
import { signatureOk } from "@/lib/paddle";
import * as P from "@/lib/posts";
import { tick } from "@/lib/publisher";
import type { Ctx } from "@/lib/types";
import { POST as webhook } from "@/app/api/paddle/webhook/route";

// Stand-ins for Resend and Paddle on one local server.
interface Sent { to: string; subject: string; text: string; html: string; key: string }
let mails: Sent[] = [], mailStatus = 200;
let calls: { method: string; path: string; body: any }[] = [];
let subs: Record<string, B.Subscription> = {};
let declined = false;
let server: Server, db: Db;
let ana: Ctx, ben: Ctx;

const PW = "long enough pw", SECRET = "whsec";
async function user(name: string, verified = true): Promise<Ctx> {
  const id = await A.register({ name, email: `${name}@example.com`, password: PW, timezone: "Europe/Sarajevo" });
  if (verified) await db.q("update users set email_verified_at = now() where id = $1", [id]);
  return fresh(id);
}
const fresh = async (id: string) => (await A.resolveSession((await A.openSession(id)).token))!;
const mailTo = (to: string, subject: RegExp) => vi.waitFor(() => {
  const m = mails.find((x) => x.to === to && subject.test(x.subject));
  if (!m) throw new Error(`no mail to ${to} like ${subject}: ${mails.map((x) => `${x.to} ${x.subject}`)}`);
  return m;
});
const token = (m: Sent) => /\/(?:reset|verify)\/([\w-]+)/.exec(m.text)![1]!;
const quiet = async () => { await drainMail(); await new Promise((r) => setTimeout(r, 50)); };
let clock = 0;
const sub = (over: Partial<B.Subscription> = {}): B.Subscription => ({
  id: "sub_1", status: "active", customer_id: "ctm_1", updated_at: new Date(1_800_000_000_000 + ++clock * 1000).toISOString(),
  custom_data: { workspace_id: ana.workspace.id }, current_billing_period: { ends_at: "2027-02-01T00:00:00Z" }, scheduled_change: null,
  items: [{ price: { id: "pri_pro" } }], ...over,
});
const planOf = async (ctx: Ctx) => (await fresh(ctx.user.id)).workspace.plan;
const send = (event: object, secret = SECRET) => {
  const body = JSON.stringify(event), ts = Math.floor(Date.now() / 1000);
  return webhook(new Request("http://x/api/paddle/webhook", { method: "POST", body, headers: { "paddle-signature": `ts=${ts};h1=${createHmac("sha256", secret).update(`${ts}:${body}`).digest("hex")}` } }));
};

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d)).on("end", () => {
      const body = raw ? JSON.parse(raw) : null, path = req.url!;
      const json = (status: number, data: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(data));
      if (path === "/emails") {
        if (mailStatus === 200) mails.push({ ...body, key: req.headers["idempotency-key"] });
        return json(mailStatus, { id: "m" });
      }
      calls.push({ method: req.method!, path, body });
      if (path === "/transactions") return json(201, { data: { id: "txn_1" } });
      if (path === "/transactions/txn_1") return json(200, { data: { subscription_id: Object.keys(subs)[0] ?? null } });
      const id = /^\/subscriptions\/(\w+)/.exec(path)?.[1];
      const s = id && subs[id];
      if (!s) return json(404, { error: { code: "not_found", detail: "x" } });
      if (req.method !== "GET") {
        if (declined) return json(400, { error: { code: "subscription_payment_declined", detail: "x" } });
        if (path.endsWith("/cancel")) s.scheduled_change = { action: "cancel", effective_at: s.current_billing_period!.ends_at };
        else if (body.items) s.items = [{ price: { id: body.items[0].price_id } }];
        else s.scheduled_change = null;
        s.updated_at = sub().updated_at;
      }
      json(200, { data: s });
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  for (const [k, v] of Object.entries({
    RESEND_API_KEY: "re_x", MAIL_FROM: "Pinkdraft <a@b.c>", RESEND_API_BASE: base, APP_URL: "https://app.test",
    PADDLE_API_BASE: base, PADDLE_API_KEY: "x", PADDLE_CLIENT_TOKEN: "test_x", PADDLE_WEBHOOK_SECRET: SECRET,
    PADDLE_PRICE_SOLO: "pri_solo", PADDLE_PRICE_PRO: "pri_pro", PADDLE_PRICE_AGENCY: "pri_agency",
  })) vi.stubEnv(k, v);
  if (process.env.TEST_DATABASE_URL) {
    vi.stubEnv("DATABASE_URL", process.env.TEST_DATABASE_URL);
    db = await getDb();
  } else setDb((db = await openEmbedded()));
  await migrate(db);
});
afterAll(async () => { await quiet(); server.close(); await db.close(); });
beforeEach(async () => {
  await db.exec("delete from outbox; delete from circles; delete from workspaces; delete from users; delete from login_attempts;");
  [mails, calls, subs, mailStatus, declined] = [[], [], {}, 200, false];
  ana = await user("ana");
  ben = await user("ben");
});

describe("email links", () => {
  it("resets a password once, ends old sessions and says nothing about unknown addresses", async () => {
    const old = await A.openSession(ana.user.id);
    await A.requestReset("nobody@example.com");
    await A.requestReset(" ANA@example.com ");
    const m = await mailTo("ana@example.com", /new password/);
    expect(mails.some((x) => x.to === "nobody@example.com")).toBe(false);
    expect(m.key).toBeTruthy();
    await expect(A.resetPassword(token(m), "short")).rejects.toThrow(/10 characters/);
    expect(await A.resetPassword(token(m), "a brand new pw")).toBe(ana.user.id);
    await expect(A.resetPassword(token(m), "another new pw")).rejects.toThrow(/already used/);
    expect(await A.resolveSession(old.token)).toBeNull();
    await expect(A.login("ana@example.com", PW)).rejects.toThrow(/do not match/);
    expect(await A.login("ana@example.com", "a brand new pw")).toBe(ana.user.id);
  });
  it("sends at most three reset links in 15 minutes, and old ones expire", async () => {
    for (let i = 0; i < 5; i++) await A.requestReset("ana@example.com");
    await vi.waitFor(() => expect(mails.filter((m) => /new password/.test(m.subject))).toHaveLength(3));
    await db.q("update email_tokens set expires_at = now() - interval '1 second'");
    await expect(A.resetPassword(token(await mailTo("ana@example.com", /new password/)), "a brand new pw")).rejects.toThrow(/expired/);
  });
  it("confirms only the address the link was sent to", async () => {
    const eva = await user("eva", false);
    const first = token(await mailTo("eva@example.com", /Confirm/));
    await A.changeEmail(eva, "eva2@example.com", PW);
    await expect(A.verifyEmail(first)).rejects.toThrow(/expired/);
    expect((await A.getAccount(eva)).verified).toBe(false);
    await A.verifyEmail(token(await mailTo("eva2@example.com", /Confirm/)));
    expect((await A.getAccount(eva)).verified).toBe(true);
  });
  it("keeps a message when the mail service is down and drops it once it is refused for good", async () => {
    mailStatus = 500;
    await A.requestReset("ana@example.com");
    await vi.waitFor(async () => expect((await db.q<{ attempts: number }>("select attempts from outbox where subject like 'Choose%'"))[0]?.attempts).toBe(1));
    await quiet();
    mailStatus = 200;
    await db.q("update outbox set next_at = now()");
    await Promise.all([drainMail(), drainMail()]);
    expect(mails.filter((m) => /new password/.test(m.subject))).toHaveLength(1);
    mailStatus = 422;
    await A.requestReset("ben@example.com");
    await vi.waitFor(async () => expect(await db.q("select 1 from outbox")).toHaveLength(0));
  });
});

describe("reminders", () => {
  const body = "We cut <b>onboarding</b> from 9 days to 3.\n\nThe fix was one checklist.";
  async function clientSetup() {
    await A.acceptInvite(ben.user.id, await A.createInvite(ana, "client"));
    const [a] = await A.listAuthors(ana);
    const client: Ctx = { ...ana, user: ben.user, role: "client" };
    return { client, id: await P.createPost(ana, a!.id, body) };
  }
  it("tell the person who has to act next, and nobody else", async () => {
    const { client, id } = await clientSetup();
    await quiet(); mails = [];
    await P.requestReview(ana, id, 1);
    const m = await mailTo("ben@example.com", /Please read/);
    expect(m.text).toContain(`https://app.test/app/write/${id}`);
    expect(m.html).not.toContain("<b>");
    await P.askForChanges(client, id, "Name the checklist.");
    expect((await mailTo("ana@example.com", /Changes wanted/)).text).toContain("Name the checklist.");
    await P.requestReview(ana, id, 1);
    await P.approve(client, id, 1);
    await mailTo("ana@example.com", /Approved/);
    await P.schedule(ana, id, new Date(Date.now() + 3_600_000));
    await db.q("update posts set scheduled_at = now() - interval '1 minute' where id = $1", [id]);
    await tick();
    await mailTo("ana@example.com", /Time to post/);
    await quiet();
    expect(mails.map((x) => x.to.slice(0, 3))).toEqual(["ben", "ana", "ben", "ana", "ana"]);
  });
  it("skip people who switched them off or never confirmed their address", async () => {
    const { id } = await clientSetup();
    await A.updateProfile(ben, "Ben", false);
    await quiet(); mails = [];
    await P.requestReview(ana, id, 1);
    await quiet();
    expect(mails).toHaveLength(0);
  });
});

describe("paid plans", () => {
  const buy = async (over: Partial<B.Subscription> = {}) => { const s = sub(over); subs[s.id] = s; await B.syncSubscription(s.id); return s; };

  it("opens checkout for the owner only, and turns the plan on after payment", async () => {
    await expect(B.startCheckout({ ...ana, role: "editor" }, "pro")).rejects.toThrow(/owner/);
    expect(await B.startCheckout(ana, "pro")).toBe("/checkout?_ptxn=txn_1");
    expect(calls[0]!.body).toEqual({ items: [{ price_id: "pri_pro", quantity: 1 }], custom_data: { workspace_id: ana.workspace.id } });
    expect(await B.finishCheckout(ana)).toBe(false);
    subs.sub_1 = sub();
    expect(await B.finishCheckout(ana)).toBe(true);
    expect(await planOf(ana)).toBe("pro");
    expect(await planOf(ben)).toBe("free");
    await expect(B.startCheckout(ana, "agency")).rejects.toThrow(/already has/);
  });
  it("accepts only signed webhooks and reads the current state instead of trusting the message", async () => {
    subs.sub_1 = sub();
    const event = { event_type: "subscription.updated", data: { id: "sub_1", status: "canceled" } };
    expect((await send(event, "wrong")).status).toBe(401);
    expect(await planOf(ana)).toBe("free");
    expect((await send(event)).status).toBe(200);
    expect(await planOf(ana)).toBe("pro");
    expect((await send({ event_type: "subscription.updated", data: { id: "sub_gone" } })).status).toBe(500);
    expect(signatureOk("ts=1;h1=00", "x", SECRET)).toBe(false);
    expect(signatureOk("", "x", SECRET)).toBe(false);
  });
  it("ignores old news, keeps the plan while a card is retried and ends it after that", async () => {
    const first = await buy();
    subs.sub_1 = sub({ status: "past_due" });
    await B.syncSubscription("sub_1");
    expect(await planOf(ana)).toBe("pro");
    await expect(B.changePlan(ana, "agency")).rejects.toThrow(/payment failed/);
    await B.applySubscription(sub({ status: "canceled" }));
    expect(await planOf(ana)).toBe("free");
    await B.applySubscription(first);
    expect(await planOf(ana)).toBe("free");
    // A new purchase after that works again.
    await buy({ id: "sub_2" });
    expect(await planOf(ana)).toBe("pro");
    await B.applySubscription(sub({ status: "canceled" }));
    expect(await planOf(ana)).toBe("pro");
  });
  it("changes, cancels and keeps a plan, and leaves everything as it was when the card is declined", async () => {
    await buy();
    await B.changePlan(ana, "agency");
    expect(calls.at(-1)!.body).toMatchObject({ proration_billing_mode: "prorated_immediately", on_payment_failure: "prevent_change" });
    await B.changePlan(ana, "solo");
    expect(calls.at(-1)!.body.proration_billing_mode).toBe("prorated_next_billing_period");
    expect(await planOf(ana)).toBe("solo");
    declined = true;
    await expect(B.changePlan(ana, "pro")).rejects.toThrow(/same as before/);
    declined = false;
    expect(await planOf(ana)).toBe("solo");
    await B.cancelPlan(ana);
    expect((await B.getBilling(ana)).endsAt).toBeTruthy();
    expect(await planOf(ana)).toBe("solo");
    await B.keepPlan(ana);
    expect((await B.getBilling(ana)).endsAt).toBeNull();
  });
  it("does not let a second subscription replace a running one", async () => {
    await buy();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await buy({ id: "sub_2", items: [{ price: { id: "pri_solo" } }] });
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/Cancel and refund sub_2/));
    log.mockRestore();
    expect((await B.getBilling(ana)).subscription).toBe("sub_1");
  });
  it("after a downgrade, only the authors the plan covers can be scheduled", async () => {
    await buy();
    const pro = await fresh(ana.user.id);
    await A.addAuthor(pro, "Second");
    const second = (await A.listAuthors(pro))[1]!;
    await B.changePlan(ana, "solo");
    const solo = await fresh(ana.user.id);
    const id = await P.createPost(solo, second.id, "We cut onboarding from 9 days to 3.");
    await P.approve(solo, id, 1);
    await expect(P.schedule(solo, id, new Date(Date.now() + 3_600_000))).rejects.toThrow(/covers 1 author/);
    await A.removeAuthor(solo, second.id);
    await expect(A.removeAuthor(solo, (await A.listAuthors(solo))[0]!.id)).rejects.toThrow(/at least one/);
  });
});

describe("own account", () => {
  it("changes the password only with the current one", async () => {
    await expect(A.changePassword(ana, "wrong", "a brand new pw")).rejects.toThrow(/current password/);
    await A.changePassword(ana, PW, "a brand new pw");
    expect(await A.login("ana@example.com", "a brand new pw")).toBe(ana.user.id);
  });
  it("exports the person's own data and nothing secret", async () => {
    await A.addAuthor({ ...ana, workspace: { ...ana.workspace, plan: "pro" } }, "Second", "Asia/Tokyo");
    await db.q("update authors set linkedin_token = 'sealed-token' where workspace_id = $1", [ana.workspace.id]);
    const [a] = await A.listAuthors(ana), [b] = await A.listAuthors(ben);
    await P.createPost(ana, a!.id, "mine"); await P.createPost(ben, b!.id, "not mine");
    const out = await A.exportData(ana);
    expect(out.authors.map((x) => x.timezone)).toEqual(["Europe/Sarajevo", "Asia/Tokyo"]);
    expect(out.posts.map((x) => x.body)).toEqual(["mine"]);
    expect(JSON.stringify(out)).not.toMatch(/sealed-token|password_hash|not mine/);
  });
  it("cannot be deleted while a plan would keep charging, and hands circles over", async () => {
    const circle = await C.createCircle(ana, "Founders", "");
    await C.joinCircle(ben, (await C.getCircle(ana, circle)).invite_code);
    subs.sub_1 = sub();
    await B.syncSubscription("sub_1");
    await expect(A.deleteAccount(ana, PW)).rejects.toThrow(/Cancel your paid plan/);
    await B.cancelPlan(ana);
    await expect(A.deleteAccount(ana, "wrong")).rejects.toThrow(/current password/);
    await A.deleteAccount(ana, PW);
    await expect(A.login("ana@example.com", PW)).rejects.toThrow(/do not match/);
    expect((await C.getCircle(ben, circle)).created_by).toBe(ben.user.id);
    expect(await db.q("select 1 from workspaces where id = $1", [ana.workspace.id])).toHaveLength(0);
  });
});
