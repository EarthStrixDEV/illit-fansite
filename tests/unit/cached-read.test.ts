import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cachedRead } from "@/lib/db/public";

vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn }));
vi.mock("@/lib/db/client", () => ({
  withUser: () => Promise.reject(new Error("the database was called")),
}));

const read = cachedRead("test", ["t"], async () => ["from the database"], [
  "empty",
]);
const saved = { ...process.env };

beforeEach(() => {
  delete process.env.DATABASE_URL_APP;
  delete process.env.NEXT_PHASE;
});
afterEach(() => {
  process.env = { ...saved };
  vi.unstubAllEnvs();
});

describe("cachedRead without a database", () => {
  it("returns the empty value in local dev and tests, so public pages still render", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await expect(read()).resolves.toEqual(["empty"]);
    vi.stubEnv("NODE_ENV", "test");
    await expect(read()).resolves.toEqual(["empty"]);
  });

  it("returns the empty value in an env-less production build", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    await expect(read()).resolves.toEqual(["empty"]);
  });

  it("fails loudly on a production server with no credentials", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(read()).rejects.toThrow(/database was called/);
  });

  it("reads the database whenever credentials exist", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL_APP", "postgres://example");
    await expect(read()).rejects.toThrow(/database was called/);
  });
});
