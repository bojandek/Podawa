import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

/**
 * Asks for structured output and keeps going down a list of models until one gives a usable answer.
 * OpenRouter switches model by itself when one returns an error. The loop here covers what it cannot see:
 * a model that hangs, declines, or sends something that does not match the schema.
 *
 * Only free models are used unless AI_PAID=on. In free mode every request also carries a price cap of zero,
 * so OpenRouter refuses it rather than spend credit. With AI_PAID=on and ANTHROPIC_API_KEY set, Claude is
 * called directly when OpenRouter as a whole is unavailable.
 */
export const PAID_MODELS = ["anthropic/claude-opus-5.6", "openai/gpt-6.2-sol", "google/gemini-4-neon"];
/** Most free hosts train on what they are sent. These, checked in December 2026, accept data_collection "deny". */
export const FREE_MODELS = ["z-ai/glm-5.3:free", "recursive/flint-v1.1:free", "google/gemma-4-31b-it:free", "google/gemma-4-26b-a4b-it:free"];
/** Quicker and less crowded, but their hosts may keep prompts and train on them. Used only with AI_TRAINING=allow. */
export const OPEN_MODELS = ["particle-ai/particle-1:free", "nvidia/nemotron-3.5-super-vl:free", "prime-intellect/intellect-4:free"];
/** OpenRouter takes at most three models in one request. */
const PER_REQUEST = 3;
export const paidAi = () => process.env.AI_PAID === "on";
/** True when the hosts may train on drafts. The AI panel and the privacy page then say so. */
export const aiTrains = () => !paidAi() && process.env.AI_TRAINING === "allow";
const ATTEMPT_MS = Number(process.env.AI_ATTEMPT_MS) || 60_000;
const TOTAL_MS = 150_000;
const MAX_TOKENS = 16_000;

export const models = () => {
  const own = (process.env.AI_MODELS ?? "").split(",").map((m) => m.trim()).filter(Boolean);
  if (paidAi()) return own.length ? own : PAID_MODELS;
  const free = own.filter((m) => m.endsWith(":free"));
  return free.length ? free : aiTrains() ? OPEN_MODELS : FREE_MODELS;
};
export const llmReady = () => Boolean(process.env.OPENROUTER_API_KEY || (paidAi() && process.env.ANTHROPIC_API_KEY));

export type Failure = "declined" | "key" | "credit" | "busy" | "down";
export class LlmError extends Error {
  constructor(readonly reason: Failure, detail: string) { super(`${reason}: ${detail}`); }
}

interface Ask<T> { system: string; prompt: string; name: string; schema: z.ZodType<T> }
export interface Answer<T> { data: T; model: string }
interface Completion {
  model?: string;
  error?: { code?: number | string; message?: string };
  choices?: { finish_reason?: string; error?: { message?: string }; message?: { content?: string | null; refusal?: string | null } }[];
}

function read<T>(schema: z.ZodType<T>, text: string): T | null {
  try {
    const r = schema.safeParse(JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, "")));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

const jsonSchema = (schema: z.ZodType) => {
  const { $schema: _, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  return rest;
};

/** Few free models can be held to a schema, so they get it in words and the answer is checked here. */
const format = <T>(ask: Ask<T>) => paidAi()
  ? {
      messages: [{ role: "system", content: ask.system }, { role: "user", content: ask.prompt }],
      response_format: { type: "json_schema", json_schema: { name: ask.name, strict: true, schema: jsonSchema(ask.schema) } },
      provider: { require_parameters: true, data_collection: "deny" },
    }
  : {
      messages: [
        { role: "system", content: `${ask.system}\n\nAnswer with one JSON object that fits this JSON Schema, and nothing else:\n${JSON.stringify(jsonSchema(ask.schema))}` },
        { role: "user", content: ask.prompt },
      ],
      response_format: { type: "json_object" },
      reasoning: { effort: "low" },
      provider: { require_parameters: true, data_collection: aiTrains() ? "allow" : "deny", max_price: { prompt: 0, completion: 0 } },
    };

async function viaOpenRouter<T>(ask: Ask<T>): Promise<Answer<T>> {
  const deadline = Date.now() + TOTAL_MS;
  let left = models();
  let last = new LlmError("down", "no model tried");
  while (left.length && Date.now() < deadline) {
    const batch = left.slice(0, PER_REQUEST);
    let used = batch[0]!;
    try {
      const res = await fetch(`${process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1"}/chat/completions`, {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({
          models: batch,
          max_tokens: MAX_TOKENS,
          // Unless AI_TRAINING=allow, only hosts that do not keep or train on customers' drafts.
          ...format(ask),
        }),
        signal: AbortSignal.timeout(Math.min(ATTEMPT_MS, deadline - Date.now())),
      });
      const body = (await res.json().catch(() => ({}))) as Completion;
      const code = res.ok ? Number(body.error?.code ?? 200) : res.status;
      const detail = `${code} ${body.error?.message?.slice(0, 200) ?? ""}`;
      // These concern the account, so no other model on OpenRouter would do better.
      if (code === 401) throw new LlmError("key", detail);
      if (code === 402) throw new LlmError("credit", detail);
      if (body.model) used = batch.find((m) => body.model === m || body.model!.startsWith(`${m}-`)) ?? used;
      if (code !== 200 || body.error) {
        // OpenRouter already walked this whole batch before giving up.
        last = new LlmError(code === 429 ? "busy" : "down", detail);
        console.warn("[ai]", last.message);
        left = left.slice(batch.length);
        continue;
      }
      const choice = body.choices?.[0];
      const data = choice?.finish_reason === "stop" ? read(ask.schema, choice.message?.content ?? "") : null;
      if (data) return { data, model: body.model ?? used };
      const declined = choice?.finish_reason === "content_filter" || Boolean(choice?.message?.refusal);
      last = new LlmError(declined ? "declined" : "down", `${used} gave no usable answer (${choice?.finish_reason ?? "empty"})`);
    } catch (e) {
      if (e instanceof LlmError) throw e;
      last = new LlmError("down", `${used}: ${e instanceof Error ? e.message : "request failed"}`);
    }
    console.warn("[ai]", last.message);
    left = left.slice(left.indexOf(used) + 1);
  }
  throw last;
}

async function viaAnthropic<T>(ask: Ask<T>): Promise<Answer<T>> {
  try {
    const res = await new Anthropic().beta.messages.create({
      model: "claude-opus-5-6",
      max_tokens: MAX_TOKENS,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema: jsonSchema(ask.schema) } },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: ask.system,
      messages: [{ role: "user", content: ask.prompt }],
    }, { timeout: ATTEMPT_MS, maxRetries: 1 });
    if (res.stop_reason === "refusal") throw new LlmError("declined", res.model);
    const data = res.stop_reason === "end_turn" ? read(ask.schema, res.content.map((b) => (b.type === "text" ? b.text : "")).join("")) : null;
    if (!data) throw new LlmError("down", `${res.model} gave no usable answer (${res.stop_reason})`);
    return { data, model: res.model };
  } catch (e) {
    if (e instanceof LlmError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new LlmError("key", "Anthropic key not accepted");
    if (e instanceof Anthropic.RateLimitError) throw new LlmError("busy", "Anthropic rate limit");
    throw new LlmError("down", e instanceof Error ? e.message : "request failed");
  }
}

export async function askModel<T>(ask: Ask<T>): Promise<Answer<T>> {
  const direct = paidAi() && Boolean(process.env.ANTHROPIC_API_KEY);
  if (!process.env.OPENROUTER_API_KEY) return viaAnthropic(ask);
  try {
    return await viaOpenRouter(ask);
  } catch (e) {
    if (!direct || (e instanceof LlmError && e.reason === "declined")) throw e;
    console.warn("[ai] OpenRouter failed, calling Claude directly.", e instanceof Error ? e.message : e);
    return viaAnthropic(ask);
  }
}
