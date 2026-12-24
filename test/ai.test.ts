import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/lib/db";
import type { Author, Ctx } from "@/lib/types";

type Reply = { status?: number; json: unknown } | "hang";
let queue: Reply[] = [];
let calls: { path: string; auth?: string; body: Record<string, unknown> & { models?: string[] } }[] = [];
let server: Server, db: Db, ctx: Ctx, author: Author;
let AI: typeof import("@/lib/ai");
const [A, B, C] = ["anthropic/claude-opus-5.6", "openai/gpt-6.2-sol", "google/gemini-4-neon"] as const;

const good = JSON.stringify({ hooks: ["One", "Two"] });
const chat = (model: string, content: string | null, finish_reason = "stop"): Reply => ({ json: { model: `${model}-20261221`, choices: [{ finish_reason, message: { content } }] } });
const claude = (text: string): Reply => ({ json: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", content: [{ type: "text", text }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
const hooks = () => AI.aiHooks(ctx, author, "We cut onboarding from 9 days to 3.");
const lastModel = async () => (await db.q<{ model: string }>("select model from ai_usage"))[0]?.model;

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d)).on("end", () => {
      calls.push({ path: req.url!, auth: req.headers.authorization, body: JSON.parse(raw) });
      const r = queue.shift() ?? { status: 500, json: {} };
      if (r !== "hang") res.writeHead(r.status ?? 200, { "content-type": "application/json" }).end(JSON.stringify(r.json));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  vi.stubEnv("OPENROUTER_BASE_URL", base);
  vi.stubEnv("ANTHROPIC_BASE_URL", base);
  vi.stubEnv("AI_ATTEMPT_MS", "400");
  const d = await import("@/lib/db"), acc = await import("@/lib/accounts");
  AI = await import("@/lib/ai");
  db = await d.openEmbedded();
  await d.migrate(db);
  d.setDb(db);
  const id = await acc.register({ name: "Ana", email: "ana@example.com", password: "long enough pw", timezone: "UTC" });
  ctx = (await acc.resolveSession((await acc.openSession(id)).token))!;
  author = (await acc.listAuthors(ctx))[0]!;
});
afterAll(async () => { server.closeAllConnections(); server.close(); await db.close(); });
beforeEach(async () => {
  queue = []; calls = [];
  vi.stubEnv("OPENROUTER_API_KEY", "or-test");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("AI_MODELS", "");
  vi.stubEnv("AI_PAID", "on");
  vi.stubEnv("AI_TRAINING", "");
  await db.exec("delete from ai_usage");
});

describe("free AI", () => {
  const F = "z-ai/glm-5.3:free", LAST = "google/gemma-4-26b-a4b-it:free";
  beforeEach(() => vi.stubEnv("AI_PAID", ""));
  it("asks only free models, with a price cap of zero, and tries the rest of the list when the first three are busy", async () => {
    queue = [{ status: 429, json: { error: { code: 429, message: "x" } } }, chat(LAST, "```json\n" + good + "\n```")];
    expect((await hooks()).hooks).toEqual(["One", "Two"]);
    expect(calls).toHaveLength(2);
    expect(calls[0]!.body.models).toHaveLength(3);
    expect(calls[1]!.body.models).toEqual([LAST]);
    for (const c of calls) {
      expect(c.body.models!.every((m) => m.endsWith(":free"))).toBe(true);
      expect(c.body.provider).toEqual({ require_parameters: true, data_collection: "deny", max_price: { prompt: 0, completion: 0 } });
    }
  });
  it("uses hosts that train on drafts only when told to", async () => {
    vi.stubEnv("AI_TRAINING", "allow");
    queue = [chat("particle-ai/particle-1:free", good)];
    await hooks();
    expect(calls[0]!.body.provider).toMatchObject({ data_collection: "allow", max_price: { prompt: 0, completion: 0 } });
    expect(calls[0]!.body.models!.every((m) => m.endsWith(":free"))).toBe(true);
    vi.stubEnv("AI_PAID", "on");
    queue = [chat(A, good)];
    await hooks();
    expect(calls[1]!.body.provider).toMatchObject({ data_collection: "deny" });
  });
  it("skips paid names in the settings and never falls back to the paid Claude key", async () => {
    vi.stubEnv("AI_MODELS", `${A},${F}`);
    vi.stubEnv("ANTHROPIC_API_KEY", "direct");
    queue = [{ status: 503, json: { error: { code: 503, message: "down" } } }];
    await expect(hooks()).rejects.toThrow(/None of the AI models/);
    expect(calls.map((c) => [c.path, c.body.models])).toEqual([["/chat/completions", [F]]]);
  });
});

describe("AI models", () => {
  it("hands OpenRouter the whole list and records which model answered", async () => {
    queue = [chat(B, good)];
    expect((await hooks()).hooks).toEqual(["One", "Two"]);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ path: "/chat/completions", auth: "Bearer or-test", body: { models: [A, B, C], provider: { require_parameters: true, data_collection: "deny" }, response_format: { type: "json_schema" } } });
    expect(await lastModel()).toContain(B);
  });
  it("moves on when a model hangs, declines or sends broken output", async () => {
    queue = ["hang", chat(B, '{"hooks": "nope"}'), chat(C, good)];
    await hooks();
    expect(calls.map((c) => c.body.models)).toEqual([[A, B, C], [B, C], [C]]);
    calls = [];
    queue = [chat(B, null, "content_filter"), chat(C, good)];
    await hooks();
    expect(calls.map((c) => c.body.models)).toEqual([[A, B, C], [C]]);
  });
  it("calls Claude directly when OpenRouter is down and a second key is set", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "direct");
    queue = [{ status: 503, json: { error: { code: 503, message: "down" } } }, claude(good)];
    await hooks();
    expect(calls.map((c) => c.path.split("?")[0])).toEqual(["/chat/completions", "/v1/messages"]);
    expect(await lastModel()).toBe("claude-opus-5-6");
  });
  it("explains account problems at once and gives the action back", async () => {
    for (const [status, text] of [[401, /key was not accepted/], [402, /out of credit/], [429, /busy/], [503, /None of the AI models/]] as const) {
      calls = [];
      queue = [{ status, json: { error: { code: status, message: "x" } } }];
      await expect(hooks()).rejects.toThrow(text);
      expect(calls).toHaveLength(1);
    }
    expect(await AI.aiUsed(ctx)).toBe(0);
  });
  it("uses a custom order and stops at the plan limit before spending anything", async () => {
    vi.stubEnv("AI_MODELS", " x/one , y/two ");
    queue = [chat("x/one", good)];
    await hooks();
    expect(calls[0]!.body.models).toEqual(["x/one", "y/two"]);
    await db.q("insert into ai_usage (workspace_id, kind) select $1, 'x' from generate_series(1, 9)", [ctx.workspace.id]);
    calls = [];
    await expect(hooks()).rejects.toThrow(/all 10/);
    expect(calls).toHaveLength(0);
  });
});
