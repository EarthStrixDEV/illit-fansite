import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import * as schema from "@/lib/db/schema";
import { NOW, goodDraft, createFixtureDb, resetRuns } from "./helpers";

const world = vi.hoisted(() => ({
  pg: null as unknown,
  generate: vi.fn(),
}));

vi.mock("@/lib/db/client", () => ({
  adminDb: () => drizzle(world.pg as PGlite, { schema }),
}));
vi.mock("@/lib/ai", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/ai")>();
  return {
    ...original,
    generateStructured: world.generate,
  };
});

import { AiError } from "@/lib/ai";
import { GET } from "@/app/api/cron/ai-blog/route";

const call = (authorization?: string) =>
  GET(
    new Request("http://localhost/api/cron/ai-blog", {
      headers: authorization ? { authorization } : {},
    }),
  );

beforeAll(async () => {
  world.pg = await createFixtureDb();
});
afterAll(async () => {
  vi.useRealTimers();
  await (world.pg as PGlite).close();
});
beforeEach(async () => {
  // The route reads the real clock: pin it to the day the fixture events are upcoming.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.unstubAllEnvs();
  vi.stubEnv("CRON_SECRET", "test-secret");
  vi.stubEnv("AI_API_KEY", "test-key");
  vi.stubEnv("AI_MODEL", "test-model");
  world.generate.mockReset();
  await resetRuns(world.pg as PGlite);
});

const jobCount = async () =>
  Number(
    (
      await (world.pg as PGlite).query<{ n: string }>(
        "select count(*) n from ai_jobs",
      )
    ).rows[0].n,
  );

describe("GET /api/cron/ai-blog", () => {
  it("401 without the secret, 401 with a wrong one, and nothing runs", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Bearer nope")).status).toBe(401);
    expect(world.generate).not.toHaveBeenCalled();
    expect(await jobCount()).toBe(0);
  });

  it("500 when the server has no CRON_SECRET", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer test-secret")).status).toBe(500);
    expect(world.generate).not.toHaveBeenCalled();
  });

  it("500 and no job row when the model is not configured", async () => {
    vi.stubEnv("AI_MODEL", "");
    const res = await call("Bearer test-secret");
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "AI_MODEL is not set" });
    expect(await jobCount()).toBe(0);
  });

  it("500 and no job row when the API key is missing", async () => {
    vi.stubEnv("AI_API_KEY", "");
    const res = await call("Bearer test-secret");
    expect(res.status).toBe(500);
    expect(await jobCount()).toBe(0);
  });

  it("200 drafted with a valid secret, and 200 already_ran on the second call", async () => {
    world.generate.mockResolvedValue(goodDraft());
    const first = await call("Bearer test-secret");
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ status: "drafted" });

    const second = await call("Bearer test-secret");
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ status: "already_ran" });
    expect(world.generate).toHaveBeenCalledOnce();
  });

  it("200 failed (not an error status) when the model refuses", async () => {
    world.generate.mockRejectedValue(
      new AiError("refusal", "The model refused to write this post"),
    );
    const res = await call("Bearer test-secret");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      status: "failed",
      error: "The model refused to write this post",
    });
  });

  it("200 disabled when the setting is off", async () => {
    await (world.pg as PGlite).exec(
      "update site_settings set value = 'false' where key = 'ai_enabled'",
    );
    try {
      const res = await call("Bearer test-secret");
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ status: "disabled" });
      expect(await jobCount()).toBe(0);
    } finally {
      await (world.pg as PGlite).exec(
        "update site_settings set value = 'true' where key = 'ai_enabled'",
      );
    }
  });
});
