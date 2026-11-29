import { describe, expect, it, vi } from "vitest";

// lib/auth pulls in Neon Auth, which needs the Next runtime; the helper under test only needs its types.
vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => null }));
import { fanError, fanErrorResponse, sqlState } from "@/lib/fan/errors";
import { signInHref } from "@/lib/fan/session";
import { isKnownTag, TAG } from "@/lib/cache";

describe("fan errors", () => {
  it("maps the SQLSTATEs the fan SQL raises, even when drizzle wraps them", () => {
    expect(fanError({ code: "H2H01" })?.status).toBe(429);
    expect(fanError({ cause: { code: "H2H03" } })?.code).toBe("room_closed");
    expect(fanError({ cause: { cause: { code: "28000" } } })?.status).toBe(401);
    expect(fanError({ code: "42501" })?.code).toBe("not_allowed");
    expect(fanError({ code: "23514" })?.status).toBe(422);
    expect(fanError({ code: "23505" })?.status).toBe(409);
  });

  it("leaves unknown errors alone", () => {
    expect(fanError(new Error("boom"))).toBeNull();
    expect(fanError({ code: "XX000" })).toBeNull();
    expect(fanError(null)).toBeNull();
    expect(sqlState({ code: 42 })).toBeNull();
    expect(fanErrorResponse(new Error("boom"))).toBeNull();
  });

  it("answers with JSON and the right status", async () => {
    const res = fanErrorResponse({ code: "H2H02" });
    expect(res?.status).toBe(429);
    expect(await res?.json()).toMatchObject({ code: "stream_cap" });
  });
});

describe("signInHref", () => {
  it("returns to a same-site path and refuses anything else", () => {
    expect(signInHref("/fan/binder")).toBe(
      "/auth/sign-in?redirectTo=%2Ffan%2Fbinder",
    );
    expect(signInHref("//evil.example")).toBe(
      "/auth/sign-in?redirectTo=%2Ffan",
    );
    expect(signInHref("https://evil.example")).toBe(
      "/auth/sign-in?redirectTo=%2Ffan",
    );
  });
});

describe("fan cache tag", () => {
  it("is a known revalidation tag", () => {
    expect(TAG.fan).toBe("fan");
    expect(isKnownTag("fan")).toBe(true);
  });
});
