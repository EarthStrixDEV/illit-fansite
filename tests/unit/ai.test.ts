import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { AiError, generateStructured } from "@/lib/ai";

const Schema = z.object({ title: z.string() });
const saved = { ...process.env };

beforeEach(() => {
  process.env.AI_API_KEY = "test-key";
  process.env.AI_MODEL = "claude-opus-5-5";
});
afterEach(() => {
  process.env = { ...saved };
});

const clientReturning = (response: unknown) => {
  const parse = vi.fn().mockResolvedValue(response);
  return { client: { messages: { parse } } as never, parse };
};
const call = (client: never) =>
  generateStructured({ system: "s", prompt: "p", schema: Schema, client });

describe("generateStructured", () => {
  it("returns the parsed output and sends the model, system and prompt", async () => {
    const { client, parse } = clientReturning({
      stop_reason: "end_turn",
      parsed_output: { title: "Hi" },
    });
    await expect(call(client)).resolves.toEqual({ title: "Hi" });
    const args = parse.mock.calls[0][0];
    expect(args.model).toBe("claude-opus-5-5");
    expect(args.system).toBe("s");
    expect(args.messages).toEqual([{ role: "user", content: "p" }]);
    expect(args.output_config.format).toBeDefined();
  });

  it("maps a refusal, a cut-off and an empty parse to typed errors", async () => {
    const refusal = clientReturning({
      stop_reason: "refusal",
      parsed_output: null,
    });
    await expect(call(refusal.client)).rejects.toMatchObject({
      kind: "refusal",
    });
    const cut = clientReturning({
      stop_reason: "max_tokens",
      parsed_output: null,
    });
    await expect(call(cut.client)).rejects.toMatchObject({ kind: "truncated" });
    const empty = clientReturning({
      stop_reason: "end_turn",
      parsed_output: null,
    });
    await expect(call(empty.client)).rejects.toMatchObject({ kind: "invalid" });
  });

  it("wraps a schema failure from the SDK parser as `invalid`", async () => {
    const parse = vi.fn().mockRejectedValue(new Error("bad json"));
    await expect(call({ messages: { parse } } as never)).rejects.toMatchObject({
      kind: "invalid",
      message: "bad json",
    });
  });

  it("reports a missing AI_MODEL or AI_API_KEY as a config error without calling the model", async () => {
    delete process.env.AI_MODEL;
    const { client, parse } = clientReturning({});
    await expect(call(client)).rejects.toMatchObject({ kind: "config" });
    expect(parse).not.toHaveBeenCalled();

    process.env.AI_MODEL = "m";
    delete process.env.AI_API_KEY;
    await expect(
      generateStructured({ system: "s", prompt: "p", schema: Schema }),
    ).rejects.toBeInstanceOf(AiError);
  });
});

describe("zodOutputFormat", () => {
  it("accepts a zod v4 schema", () => {
    expect(() => zodOutputFormat(Schema)).not.toThrow();
  });
});
