import { afterEach, describe, expect, it } from "vitest";
import { requireCronSecret } from "@/lib/cron";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

const req = (auth?: string) =>
  new Request("https://x.test/api/cron/ai-blog", {
    headers: auth ? { authorization: auth } : {},
  });

describe("requireCronSecret", () => {
  it("refuses everything when CRON_SECRET is not set", async () => {
    delete process.env.CRON_SECRET;
    const res = requireCronSecret(req("Bearer anything"));
    expect(res?.status).toBe(500);
  });

  it("returns 401 for a missing, wrong or differently-sized secret", () => {
    process.env.CRON_SECRET = "s3cret";
    expect(requireCronSecret(req())?.status).toBe(401);
    expect(requireCronSecret(req("Bearer nope"))?.status).toBe(401);
    expect(requireCronSecret(req("Bearer s3cret-and-more"))?.status).toBe(401);
    expect(requireCronSecret(req("s3cret"))?.status).toBe(401);
  });

  it("lets the right bearer through", () => {
    process.env.CRON_SECRET = "s3cret";
    expect(requireCronSecret(req("Bearer s3cret"))).toBeNull();
  });
});
