import type { PGlite } from "@electric-sql/pglite";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { AdminPost, QueueItem } from "@/lib/blog/admin-view";
import { createMigratedDb } from "../db/helpers";
import {
  CLEAN_DRAFT,
  COVER_OK,
  COVER_TODO,
  EDITOR,
  FAN,
  FLAGGED_DRAFT,
  jobState,
  postRow,
  seedBasics,
  seedJob,
} from "./helpers";

// --- mocks: sign-in, the cache and the Neon connection are replaced; routes, queries and the database are real ---

const world = vi.hoisted(() => ({
  user: null as null | {
    id: string;
    role: "admin" | "editor" | "fan";
    isBanned: boolean;
  },
  pg: null as unknown,
}));

vi.mock("@/lib/auth", async () => {
  const { hasRole } = await import("@/lib/roles");
  // Same contract as lib/auth.ts checkRole.
  return {
    checkRole: async (min: "admin" | "editor") => {
      const u = world.user;
      if (!u)
        return {
          ok: false,
          response: Response.json({ error: "Unauthorized" }, { status: 401 }),
        };
      if (!hasRole(u, min))
        return {
          ok: false,
          response: Response.json({ error: "Forbidden" }, { status: 403 }),
        };
      return { ok: true, user: u };
    },
  };
});

vi.mock("@/lib/db/client", async () => {
  const { withUserOn } = await import("./helpers");
  return {
    withUser: (
      id: string | null,
      fn: Parameters<typeof import("./helpers").withUserOn>[2],
    ) => withUserOn(world.pg as PGlite, id, fn),
  };
});

vi.mock("@/lib/cache", async (importActual) => ({
  ...(await importActual<typeof import("@/lib/cache")>()),
  revalidate: vi.fn(),
}));
import { postTags, revalidate } from "@/lib/cache";

// --- routes under test ---

import {
  GET as listPostsRoute,
  POST as createRoute,
} from "@/app/api/admin/blog/posts/route";
import {
  GET as detailRoute,
  PATCH as patchRoute,
} from "@/app/api/admin/blog/posts/[id]/route";
import { GET as jobsRoute } from "@/app/api/admin/blog/jobs/route";
import { POST as reviewRoute } from "@/app/api/admin/blog/jobs/[id]/review/route";
import { POST as removeRoute } from "@/app/api/admin/blog/jobs/[id]/remove-paragraph/route";

let pg: PGlite;

beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
  await seedBasics(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(() => {
  world.user = { id: EDITOR, role: "editor", isBanned: false };
  vi.mocked(revalidate).mockClear();
});

const json = (body: unknown, method = "POST") =>
  new Request("http://test.local/x", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

const body = (over: Record<string, unknown> = {}) => ({
  title: "Route post",
  slug: "route-post",
  excerpt: "",
  bodyMd: "A body.",
  coverId: null,
  memberId: null,
  tags: [],
  status: "draft",
  publishedAt: null,
  ...over,
});

describe("posts routes", () => {
  it("401 for guests and 403 for fans on every route", async () => {
    for (const user of [
      null,
      { id: FAN, role: "fan" as const, isBanned: false },
    ]) {
      world.user = user;
      const status = user ? 403 : 401;
      expect((await listPostsRoute()).status).toBe(status);
      expect((await createRoute(json(body()))).status).toBe(status);
      expect((await detailRoute(json({}), ctx(FAN))).status).toBe(status);
      expect((await patchRoute(json(body()), ctx(FAN))).status).toBe(status);
      expect((await jobsRoute()).status).toBe(status);
      expect(
        (await reviewRoute(json({ action: "reject" }), ctx(FAN))).status,
      ).toBe(status);
      expect(
        (await removeRoute(json({ index: 0, text: "x" }), ctx(FAN))).status,
      ).toBe(status);
    }
    expect(revalidate).not.toHaveBeenCalled();
    const rows = await pg.query(
      "select 1 from posts where slug = 'route-post'",
    );
    expect(rows.rows).toHaveLength(0);
  });

  it("creates a post (201), then 409 for the same slug, and revalidates only after a save", async () => {
    const res = await createRoute(json(body()));
    expect(res.status).toBe(201);
    const post = (await res.json()) as AdminPost;
    expect(post).toMatchObject({ slug: "route-post", source: "human" });
    expect(revalidate).toHaveBeenCalledWith(postTags("route-post"));

    vi.mocked(revalidate).mockClear();
    const dup = await createRoute(json(body({ title: "Other" })));
    expect(dup.status).toBe(409);
    expect((await dup.json()).error).toMatch(/slug is already used/);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("400 for a bad body, an unlicensed cover and an unknown tag", async () => {
    expect((await createRoute(json(body({ slug: "Bad Slug" })))).status).toBe(
      400,
    );
    expect((await createRoute(json(body({ title: "  " })))).status).toBe(400);
    expect(
      (await createRoute(json(body({ status: "published", bodyMd: "  " }))))
        .status,
    ).toBe(400);
    const cover = await createRoute(
      json(body({ slug: "r-cover", coverId: COVER_TODO })),
    );
    expect(cover.status).toBe(400);
    expect((await cover.json()).error).toMatch(/no license/);
    expect(
      (await createRoute(json(body({ slug: "r-tag", tags: ["nope"] })))).status,
    ).toBe(400);
    const ok = await createRoute(
      json(body({ slug: "r-cover-ok", coverId: COVER_OK })),
    );
    expect(ok.status).toBe(201);
  });

  it("PATCH saves, revalidates the new and the old slug, and 409s on a taken slug", async () => {
    const created = (await (
      await createRoute(json(body({ slug: "patch-a" })))
    ).json()) as AdminPost;
    await createRoute(json(body({ slug: "patch-b" })));
    vi.mocked(revalidate).mockClear();

    const res = await patchRoute(
      json(body({ slug: "patch-a2", title: "Renamed" }), "PATCH"),
      ctx(created.id),
    );
    expect(res.status).toBe(200);
    expect(revalidate).toHaveBeenCalledWith(postTags("patch-a2", "patch-a"));

    vi.mocked(revalidate).mockClear();
    const clash = await patchRoute(
      json(body({ slug: "patch-b" }), "PATCH"),
      ctx(created.id),
    );
    expect(clash.status).toBe(409);
    expect(revalidate).not.toHaveBeenCalled();

    expect((await detailRoute(json({}), ctx(created.id))).status).toBe(200);
    expect(
      (
        await patchRoute(
          json(body(), "PATCH"),
          ctx("50000000-0000-4000-8000-0000000000ee"),
        )
      ).status,
    ).toBe(404);
    expect((await detailRoute(json({}), ctx("not-a-uuid"))).status).toBe(404);
  });

  it("409 when an editor tries to publish an AI draft through the post API", async () => {
    const { postId, slug } = await seedJob(pg, CLEAN_DRAFT, {
      slug: "r-ai-post",
    });
    const res = await patchRoute(
      json(body({ slug, status: "published", bodyMd: "x" }), "PATCH"),
      ctx(postId),
    );
    expect(res.status).toBe(409);
    expect((await postRow(pg, postId)).status).toBe("draft");
  });
});

describe("review routes", () => {
  it("GET jobs returns the queue and the run log", async () => {
    const { jobId } = await seedJob(pg, CLEAN_DRAFT, { slug: "r-jobs" });
    const res = await jobsRoute();
    expect(res.status).toBe(200);
    const out = (await res.json()) as {
      queue: QueueItem[];
      runs: { id: string; state: string }[];
    };
    expect(out.queue.some((q) => q.jobId === jobId)).toBe(true);
    expect(out.runs.some((r) => r.id === jobId)).toBe(true);
  });

  it("approve is blocked at the API while checks are open (409, code flagged), then goes through when confirmed", async () => {
    const { postId, jobId, slug } = await seedJob(pg, FLAGGED_DRAFT, {
      slug: "r-ap-1",
    });
    const blocked = await reviewRoute(json({ action: "approve" }), ctx(jobId));
    expect(blocked.status).toBe(409);
    expect(await blocked.json()).toMatchObject({ code: "flagged" });
    expect(revalidate).not.toHaveBeenCalled();
    expect((await postRow(pg, postId)).status).toBe("draft");

    const at = new Date(Date.now() + 86_400_000).toISOString();
    const done = await reviewRoute(
      json({ action: "approve", publishedAt: at, confirmFlagged: true }),
      ctx(jobId),
    );
    expect(done.status).toBe(200);
    expect(((await done.json()) as { item: QueueItem }).item.tab).toBe(
      "scheduled",
    );
    expect(revalidate).toHaveBeenCalledWith(postTags(slug));
    expect((await postRow(pg, postId)).published_at!.toISOString()).toBe(at);
    expect((await jobState(pg, jobId)).state).toBe("approved");
  });

  it("reject keeps the post a draft; move back to drafts reverses an approval", async () => {
    const a = await seedJob(pg, CLEAN_DRAFT, { slug: "r-rj" });
    expect(
      (await reviewRoute(json({ action: "reject" }), ctx(a.jobId))).status,
    ).toBe(200);
    expect((await postRow(pg, a.postId)).status).toBe("draft");
    expect((await jobState(pg, a.jobId)).state).toBe("rejected");

    const b = await seedJob(pg, CLEAN_DRAFT, { slug: "r-mb" });
    await reviewRoute(json({ action: "approve" }), ctx(b.jobId));
    expect((await postRow(pg, b.postId)).status).toBe("published");
    vi.mocked(revalidate).mockClear();
    expect(
      (await reviewRoute(json({ action: "draft" }), ctx(b.jobId))).status,
    ).toBe(200);
    expect(revalidate).toHaveBeenCalledWith(postTags("r-mb"));
    expect((await postRow(pg, b.postId)).status).toBe("draft");
    expect((await jobState(pg, b.jobId)).state).toBe("drafted");
  });

  it("400 for an unknown action or a bad time, 404 for an unknown job", async () => {
    const { jobId } = await seedJob(pg, CLEAN_DRAFT, { slug: "r-bad" });
    expect(
      (await reviewRoute(json({ action: "publish" }), ctx(jobId))).status,
    ).toBe(400);
    expect(
      (
        await reviewRoute(
          json({ action: "approve", publishedAt: "tomorrow" }),
          ctx(jobId),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await reviewRoute(
          json({ action: "reject" }),
          ctx("60000000-0000-4000-8000-0000000000ee"),
        )
      ).status,
    ).toBe(404);
  });

  it("remove-paragraph edits the post body and revalidates", async () => {
    const { postId, jobId, slug } = await seedJob(pg, FLAGGED_DRAFT, {
      slug: "r-rm",
    });
    const res = await removeRoute(
      json({ index: 1, text: "A claim with no source at all." }),
      ctx(jobId),
    );
    expect(res.status).toBe(200);
    expect(revalidate).toHaveBeenCalledWith(postTags(slug));
    expect((await postRow(pg, postId)).body_md).toBe(
      "Sample Album was released on 2000-01-01.",
    );
    const stale = await removeRoute(
      json({ index: 1, text: "A claim with no source at all." }),
      ctx(jobId),
    );
    expect(stale.status).toBe(409);
  });
});
