import { afterEach, describe, expect, it, vi } from "vitest";
import { SEAL_FAILED, sealViaApi } from "@/components/fan/capsule/api-client";
import {
  EMPTY_ERROR,
  MAX_BODY,
  SealInput,
  paperColor,
  toLabel,
} from "@/lib/fan/capsule-schema";

const input = {
  toKind: "group",
  paper: "sky",
  body: "hello",
  fanbookOptIn: false,
} as const;
const reply = (status: number, body: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );

afterEach(() => vi.unstubAllGlobals());

describe("sealViaApi", () => {
  it("posts the letter as JSON and returns the opening instant", async () => {
    reply(200, { ok: true, openAt: "2027-03-24T15:00:00.000Z" });
    expect(await sealViaApi(input)).toEqual({
      ok: true,
      openAt: "2027-03-24T15:00:00.000Z",
    });
    const [url, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0] as [string, RequestInit];
    expect(url).toBe("/api/fan/capsule");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual(input);
  });

  it("shows the server's message, and flags a signed-out fan", async () => {
    reply(400, { error: EMPTY_ERROR });
    expect(await sealViaApi(input)).toEqual({
      ok: false,
      error: EMPTY_ERROR,
      loginRequired: false,
    });
    reply(401, { error: "Sign in to seal a letter" });
    expect(await sealViaApi(input)).toMatchObject({
      ok: false,
      loginRequired: true,
    });
  });

  it("falls back to a friendly message for an odd answer or a dead network", async () => {
    reply(200, { nothing: true });
    expect(await sealViaApi(input)).toMatchObject({
      ok: false,
      error: SEAL_FAILED,
    });
    reply(503, "not json at all");
    expect(await sealViaApi(input)).toMatchObject({
      ok: false,
      error: SEAL_FAILED,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("network");
      }),
    );
    expect(await sealViaApi(input)).toEqual({ ok: false, error: SEAL_FAILED });
  });
});

describe("SealInput", () => {
  it("accepts 1 to 1,000 characters and refuses empty, blank and longer", () => {
    expect(SealInput.safeParse(input).success).toBe(true);
    expect(
      SealInput.safeParse({ ...input, body: "x".repeat(MAX_BODY) }).success,
    ).toBe(true);
    const empty = SealInput.safeParse({ ...input, body: "" });
    expect(empty.success).toBe(false);
    expect(empty.error?.issues[0].message).toBe(EMPTY_ERROR);
    expect(SealInput.safeParse({ ...input, body: "  \n " }).success).toBe(
      false,
    );
    expect(
      SealInput.safeParse({ ...input, body: "x".repeat(MAX_BODY + 1) }).success,
    ).toBe(false);
  });

  it("only knows the four papers and the two recipients", () => {
    for (const paper of ["sky", "blush", "lilac", "lemon"])
      expect(SealInput.safeParse({ ...input, paper }).success).toBe(true);
    expect(SealInput.safeParse({ ...input, paper: "red" }).success).toBe(false);
    expect(SealInput.safeParse({ ...input, toKind: "member" }).success).toBe(
      false,
    );
  });

  it("labels recipients and falls back to the first paper for an unknown id", () => {
    expect(toLabel("group")).toBe("GLLIT");
    expect(toLabel("self")).toBe("Future me");
    expect(paperColor("lemon")).toBe("#FFF6C9");
    expect(paperColor("nope")).toBe("#DDF0FF");
  });
});
