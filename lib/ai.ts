import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { requireEnv } from "./env";

/** Why a model call produced no usable result. `kind` lets a caller log it and decide; the message is safe to store. */
export class AiError extends Error {
  constructor(
    readonly kind: "config" | "refusal" | "truncated" | "invalid" | "api",
    message: string,
  ) {
    super(message);
    this.name = "AiError";
  }
}

/** The one place the app talks to an LLM. Every feature calls `generateStructured`, never the SDK directly. */
let shared: Anthropic | undefined;
function defaultClient(): Anthropic {
  shared ??= new Anthropic({ apiKey: requireEnv("AI_API_KEY") });
  return shared;
}

export type GenerateInput<S extends z.ZodType> = {
  /** Standing instructions: tone, guardrails. */
  system: string;
  /** The task and the facts it may use. */
  prompt: string;
  schema: S;
  maxTokens?: number;
  /** Injected by tests. */
  client?: Pick<Anthropic, "messages">;
};

/** The model name in use, from AI_MODEL (spec: models are configuration, not code). */
export const aiModel = (): string => requireEnv("AI_MODEL");

/**
 * Asks the model for JSON that matches `schema` and returns it parsed and typed.
 * Throws `AiError` for a missing config, a refusal, a cut-off answer, an answer that does not match the
 * schema, or an API failure, so the caller can record `failed` + the message instead of crashing.
 */
export async function generateStructured<S extends z.ZodType>({
  system,
  prompt,
  schema,
  maxTokens = 8000,
  client,
}: GenerateInput<S>): Promise<z.infer<S>> {
  let model: string;
  let api: Pick<Anthropic, "messages">;
  try {
    model = aiModel();
    api = client ?? defaultClient();
  } catch (e) {
    throw new AiError("config", e instanceof Error ? e.message : String(e));
  }

  let response;
  try {
    response = await api.messages.parse({
      model,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: prompt }],
      output_config: { format: zodOutputFormat(schema) },
    });
  } catch (e) {
    if (e instanceof Anthropic.APIError) {
      throw new AiError("api", `${e.status ?? "network"}: ${e.message}`);
    }
    // An answer that fails the schema surfaces from the SDK's parser as a plain error.
    throw new AiError("invalid", e instanceof Error ? e.message : String(e));
  }

  if (response.stop_reason === "refusal") {
    throw new AiError("refusal", "The model refused to write this post");
  }
  if (response.stop_reason === "max_tokens") {
    throw new AiError(
      "truncated",
      "The model ran out of tokens before it finished",
    );
  }
  if (response.parsed_output == null) {
    throw new AiError("invalid", "The model returned no structured output");
  }
  return response.parsed_output as z.infer<S>;
}
