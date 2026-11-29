import type { PGlite } from "@electric-sql/pglite";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { Db } from "@/lib/db/client";
import { createMigratedDb } from "../db/helpers";
import {
  ALICE,
  BANNED,
  BOB,
  DONE_ITEMS,
  EDITOR,
  PNG,
  SAMPLE_REPLY,
  seedJob,
  seedProfiles,
} from "./helpers";

// --- mocks: sign-in, the Neon connections, Vercel Blob and the model client are replaced; routes, queries and the
// database are real. Nothing here touches the network. ---

type TestUser = {
  id: string;
  role: "fan" | "editor" | "admin";
  isBanned: boolean;
};
const world = vi.hoisted(() => ({
  user: null as null | {
    id: string;
    role: "fan" | "editor" | "admin";
    isBanned: boolean;
  },
  pg: null as unknown,
  put: vi.fn(),
  del: vi.fn(),
  parse: vi.fn(),
  fetchImage: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => world.user,
  getSessionUserId: async () => world.user?.id ?? null,
}));

vi.mock("@/lib/db/client", async () => {
  const { withUserOn, ownerDb } = await import("./helpers");
  return {
    withUser: async (id: string | null, fn: (db: Db) => Promise<unknown>) =>
      withUserOn(world.pg as PGlite, id, fn),
    adminDb: () => ownerDb(world.pg as PGlite),
  };
});

vi.mock("@vercel/blob", () => ({
  put: (...args: unknown[]) => world.put(...args),
  del: (...args: unknown[]) => world.del(...args),
}));

// The real generateStructured, but always with a fake client: the SDK never sees a network.
vi.mock("@/lib/ai", async (orig) => {
  const real = await orig<typeof import("@/lib/ai")>();
  return {
    ...real,
    generateStructured: (
      input: Parameters<typeof real.generateStructured>[0],
    ) =>
      real.generateStructured({
        ...input,
        client: { messages: { parse: world.parse } } as never,
      }),
  };
});

vi.mock("@/lib/fan/notice-read", async (orig) => {
  const real = await orig<typeof import("@/lib/fan/notice-read")>();
  return {
    ...real,
    readNotice: (userId: string, id: string) =>
      real.readNotice(userId, id, {
        loadImage: world.fetchImage,
        now: () => new Date("2030-05-04T00:00:00Z"),
      }),
  };
});

import { GET as ics } from "@/app/api/fan/ics/route";
import { POST as upload } from "@/app/api/fan/notice/route";
import { POST as read } from "@/app/api/fan/notice/[id]/read/route";
import { POST as reminders } from "@/app/api/fan/notice/[id]/reminders/route";
import { POST as schedule } from "@/app/api/fan/notice/[id]/schedule/route";
import { DAILY_JOB_LIMIT } from "@/lib/fan/notice-core";

let pg: PGlite;
const signedIn = (
  id: string,
  role: TestUser["role"] = "fan",
  isBanned = false,
) => {
  world.user = { id, role, isBanned };
};

beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
  await seedProfiles(pg);
}, 120_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec(
    "delete from event_reminders; delete from notice_jobs; delete from events; delete from rate_limits",
  );
  await pg.exec("delete from media where path like 'notices/%'");
  signedIn(ALICE);
  process.env.AI_API_KEY = "test-key";
  process.env.AI_MODEL = "test-model";
  process.env.BLOB_READ_WRITE_TOKEN = "test-token";
  world.put.mockReset().mockImplementation(async (path: string) => ({
    pathname: path.replace(/\.(\w+)$/, "-r4nd.$1"),
    url: `https://blob.test/${path}`,
  }));
  world.del.mockReset().mockResolvedValue(undefined);
  world.parse.mockReset().mockResolvedValue({
    stop_reason: "end_turn",
    parsed_output: SAMPLE_REPLY,
  });
  world.fetchImage.mockReset().mockResolvedValue(PNG);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

const post = (
  url: string,
  body?: unknown,
  headers: Record<string, string> = {},
) =>
  new Request(`http://localhost${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const fileRequest = (
  bytes: Uint8Array,
  name = "notice.png",
  headers: Record<string, string> = {},
) => {
  const form = new FormData();
  form.set("file", new File([bytes as BlobPart], name, { type: "image/png" }));
  return new Request("http://localhost/api/fan/notice", {
    method: "POST",
    body: form,
    headers,
  });
};
const jobState = async (id: string) =>
  (
    await pg.query<{
      state: string;
      model: string | null;
      error: string | null;
    }>("select state, model, error from notice_jobs where id = $1", [id])
  ).rows[0];

describe("POST /api/fan/notice (upload)", () => {
  it("stores the image under notices/, a private media row and a queued job", async () => {
    const res = await upload(fileRequest(PNG));
    expect(res.status).toBe(201);
    const { id } = await res.json();
    expect(world.put).toHaveBeenCalledTimes(1);
    const [key, , options] = world.put.mock.calls[0];
    expect(key).toMatch(/^notices\/[0-9a-f-]{36}\.png$/);
    expect(options).toMatchObject({
      access: "public",
      addRandomSuffix: true,
      contentType: "image/png",
    });
    expect(await jobState(id)).toMatchObject({ state: "queued" });
    const media = await pg.query(
      "select path, credit, kind, license, uploaded_by, width, height from media where path like 'notices/%'",
    );
    expect(media.rows).toEqual([
      {
        path: expect.stringMatching(/^notices\/.+-r4nd\.png$/),
        credit: "Fan upload",
        kind: "graphics",
        license: "todo",
        uploaded_by: ALICE,
        width: 1,
        height: 1,
      },
    ]);
  });

  it("needs a signed-in, non-banned fan", async () => {
    world.user = null;
    expect((await upload(fileRequest(PNG))).status).toBe(401);
    signedIn(BANNED, "fan", true);
    expect((await upload(fileRequest(PNG))).status).toBe(401);
    expect(world.put).not.toHaveBeenCalled();
  });

  it("refuses a request from another site", async () => {
    const res = await upload(
      fileRequest(PNG, "n.png", { origin: "https://evil.example" }),
    );
    expect(res.status).toBe(403);
    expect(world.put).not.toHaveBeenCalled();
  });

  it("checks the bytes, not the name or the declared type", async () => {
    const text = new TextEncoder().encode(
      "<svg xmlns='http://www.w3.org/2000/svg'/>",
    );
    expect((await upload(fileRequest(text, "notice.png"))).status).toBe(415);
    expect((await upload(fileRequest(new Uint8Array(0)))).status).toBe(413);
    const form = new FormData();
    form.set("other", "x");
    const none = await upload(
      new Request("http://localhost/api/fan/notice", {
        method: "POST",
        body: form,
      }),
    );
    expect(none.status).toBe(400);
    const huge = await upload(
      fileRequest(PNG, "n.png", { "content-length": String(20 * 1024 * 1024) }),
    );
    expect(huge.status).toBe(413);
    expect(world.put).not.toHaveBeenCalled();
  });

  it("answers 429 after 10 jobs in a day, before storing anything", async () => {
    for (let i = 0; i < DAILY_JOB_LIMIT; i++) await seedJob(pg, ALICE);
    const res = await upload(fileRequest(PNG));
    expect(res.status).toBe(429);
    expect((await res.json()).error).toMatch(/10 notices per day/);
    expect(world.put).not.toHaveBeenCalled();
  });

  it("deletes the stored file when the database refuses it", async () => {
    // The same blob path twice: the media table's unique path rejects the second row.
    world.put.mockImplementation(async () => ({
      pathname: "notices/same.png",
      url: "https://blob.test/notices/same.png",
    }));
    expect((await upload(fileRequest(PNG))).status).toBe(201);
    const res = await upload(fileRequest(PNG));
    expect(res.status).toBe(409);
    expect(world.del).toHaveBeenCalledWith(
      "https://blob.test/notices/same.png",
    );
  });

  it("says so when storage is not configured", async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    expect((await upload(fileRequest(PNG))).status).toBe(503);
  });
});

describe("POST /api/fan/notice/[id]/read", () => {
  it("reads the image with the model and stores the converted result", async () => {
    const id = await seedJob(pg, ALICE);
    const res = await read(post(`/api/fan/notice/${id}/read`), ctx(id));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.state).toBe("done");
    expect(body.items).toEqual([
      {
        title_ko: "샘플 일정 1",
        title_th: "Sample line 1",
        starts_at: "2030-05-04T08:00:00.000Z",
        confidence: 0.95,
      },
      {
        title_ko: "샘플 일정 2",
        title_th: "",
        starts_at: null,
        confidence: 0.4,
      },
    ]);
    expect(await jobState(id)).toMatchObject({
      state: "done",
      model: "test-model",
      error: null,
    });
    const stored = await pg.query<{ result: unknown }>(
      "select result from notice_jobs where id = $1",
      [id],
    );
    expect(stored.rows[0].result).toEqual(body.items);
  });

  it("sends the image and the no-invention rule to the model", async () => {
    const id = await seedJob(pg, ALICE);
    await read(post(`/api/fan/notice/${id}/read`), ctx(id));
    const args = world.parse.mock.calls[0][0];
    expect(args.model).toBe("test-model");
    expect(args.system).toMatch(/Never invent an event/);
    expect(args.messages[0].content[0]).toEqual({
      type: "image",
      source: {
        type: "base64",
        media_type: "image/png",
        data: Buffer.from(PNG).toString("base64"),
      },
    });
    expect(args.messages[0].content[1].text).toContain(
      "Today in Korea is 2030-05-04",
    );
  });

  it("never reads a notice of another fan", async () => {
    const theirs = await seedJob(pg, BOB);
    const res = await read(post(`/api/fan/notice/${theirs}/read`), ctx(theirs));
    expect(res.status).toBe(404);
    expect(world.parse).not.toHaveBeenCalled();
    expect(world.fetchImage).not.toHaveBeenCalled();
    expect(await jobState(theirs)).toMatchObject({ state: "queued" });
  });

  it("needs sign-in, the same origin and a real id", async () => {
    const id = await seedJob(pg, ALICE);
    world.user = null;
    expect(
      (await read(post(`/api/fan/notice/${id}/read`), ctx(id))).status,
    ).toBe(401);
    signedIn(ALICE);
    expect(
      (
        await read(
          post(`/api/fan/notice/${id}/read`, undefined, {
            origin: "https://evil.example",
          }),
          ctx(id),
        )
      ).status,
    ).toBe(403);
    expect(
      (await read(post("/api/fan/notice/x/read"), ctx("not-a-uuid"))).status,
    ).toBe(404);
    expect(world.parse).not.toHaveBeenCalled();
  });

  it("does not read twice: a finished job answers from the database, a running one is refused", async () => {
    const done = await seedJob(pg, ALICE, {
      state: "done",
      result: DONE_ITEMS,
    });
    const again = await read(post(`/api/fan/notice/${done}/read`), ctx(done));
    expect(again.status).toBe(200);
    expect((await again.json()).items).toEqual(DONE_ITEMS);
    const running = await seedJob(pg, ALICE, { state: "reading" });
    expect(
      (await read(post(`/api/fan/notice/${running}/read`), ctx(running)))
        .status,
    ).toBe(409);
    expect(world.parse).not.toHaveBeenCalled();
  });

  it("does not spend the model when AI is not configured, and leaves the job queued", async () => {
    const id = await seedJob(pg, ALICE);
    delete process.env.AI_API_KEY;
    expect(
      (await read(post(`/api/fan/notice/${id}/read`), ctx(id))).status,
    ).toBe(503);
    expect(await jobState(id)).toMatchObject({ state: "queued" });
  });

  const failed = async (id: string, friendly: RegExp) => {
    const res = await read(post(`/api/fan/notice/${id}/read`), ctx(id));
    expect(res.status).toBe(200); // a failed read is a normal outcome, never a crash
    const body = await res.json();
    expect(body.state).toBe("failed");
    expect(body.error).toMatch(friendly);
    expect(await jobState(id)).toMatchObject({
      state: "failed",
      error: body.error,
    });
  };

  it("stores `failed` when the reply has the wrong shape", async () => {
    const id = await seedJob(pg, ALICE);
    world.parse.mockResolvedValue({
      stop_reason: "end_turn",
      parsed_output: {
        items: [
          { title_ko: "x", title_th: "", starts_at_kst: null, confidence: 7 },
        ],
      },
    });
    await failed(id, /expected format/);
  });

  it("stores `failed` when the model returns nothing parseable", async () => {
    const id = await seedJob(pg, ALICE);
    world.parse.mockResolvedValue({
      stop_reason: "end_turn",
      parsed_output: null,
    });
    await failed(id, /expected format/);
    world.parse.mockRejectedValue(new Error("Unexpected token < in JSON"));
    await failed(id, /expected format/);
  });

  it("stores `failed` for a refusal, a cut-off answer, an API error or a missing image", async () => {
    const id = await seedJob(pg, ALICE);
    world.parse.mockResolvedValue({
      stop_reason: "refusal",
      parsed_output: null,
    });
    await failed(id, /couldn't read this image/);
    world.parse.mockResolvedValue({
      stop_reason: "max_tokens",
      parsed_output: null,
    });
    await failed(id, /couldn't read this image/);
    world.fetchImage.mockRejectedValue(new Error("stored image answered 404"));
    await failed(id, /couldn't read this image/);
    world.fetchImage.mockResolvedValue(
      new TextEncoder().encode("not an image"),
    );
    await failed(id, /couldn't read this image/);
    expect(world.parse).toHaveBeenCalledTimes(2);
  });

  it("lets a failed job be read again and succeed", async () => {
    const id = await seedJob(pg, ALICE);
    world.parse.mockResolvedValueOnce({
      stop_reason: "end_turn",
      parsed_output: { items: "nope" },
    });
    expect(
      (await (await read(post(`/api/fan/notice/${id}/read`), ctx(id))).json())
        .state,
    ).toBe("failed");
    const second = await (
      await read(post(`/api/fan/notice/${id}/read`), ctx(id))
    ).json();
    expect(second.state).toBe("done");
    expect(await jobState(id)).toMatchObject({ state: "done", error: null });
  });

  it("treats an image with no events as a finished empty reading", async () => {
    const id = await seedJob(pg, ALICE);
    world.parse.mockResolvedValue({
      stop_reason: "end_turn",
      parsed_output: { items: [] },
    });
    const body = await (
      await read(post(`/api/fan/notice/${id}/read`), ctx(id))
    ).json();
    expect(body).toEqual({ state: "done", items: [] });
  });
});

describe("GET /api/fan/ics", () => {
  const get = (qs: string) =>
    ics(new Request(`http://localhost/api/fan/ics?${qs}`));

  it("returns a calendar file in UTC for one event or all of them", async () => {
    const id = await seedJob(pg, ALICE, { state: "done", result: DONE_ITEMS });
    const one = await get(`job=${id}&i=0`);
    expect(one.status).toBe(200);
    expect(one.headers.get("content-type")).toContain("text/calendar");
    expect(one.headers.get("content-disposition")).toContain(
      "illit-event-1.ics",
    );
    const text = await one.text();
    expect(text).toContain("DTSTART:20300504T080000Z");
    expect(text).toContain("SUMMARY:Sample line 1");
    const all = await (await get(`job=${id}&i=all`)).text();
    expect(all.match(/BEGIN:VEVENT/g)).toHaveLength(1); // the line without a time is left out
  });

  it("redirects to a Google Calendar link for one event", async () => {
    const id = await seedJob(pg, ALICE, { state: "done", result: DONE_ITEMS });
    const res = await get(`job=${id}&i=0&format=google`);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain(
      "https://calendar.google.com/calendar/render?action=TEMPLATE",
    );
    // "all" with one timed line is still one event; with two, a Google link cannot carry them.
    expect((await get(`job=${id}&i=all&format=google`)).status).toBe(302);
    const two = [
      DONE_ITEMS[0],
      { ...DONE_ITEMS[0], starts_at: "2030-05-05T08:00:00.000Z" },
    ];
    const many = await seedJob(pg, ALICE, { state: "done", result: two });
    expect((await get(`job=${many}&i=all&format=google`)).status).toBe(400);
  });

  it("answers 404 for a line without a time, another fan's job or an unfinished one", async () => {
    const id = await seedJob(pg, ALICE, { state: "done", result: DONE_ITEMS });
    expect((await get(`job=${id}&i=1`)).status).toBe(404);
    expect((await get(`job=${id}&i=7`)).status).toBe(404);
    const theirs = await seedJob(pg, BOB, {
      state: "done",
      result: DONE_ITEMS,
    });
    expect((await get(`job=${theirs}&i=0`)).status).toBe(404);
    const queued = await seedJob(pg, ALICE);
    expect((await get(`job=${queued}&i=all`)).status).toBe(404);
  });

  it("needs sign-in and valid parameters", async () => {
    const id = await seedJob(pg, ALICE, { state: "done", result: DONE_ITEMS });
    expect((await get(`job=${id}`)).status).toBe(400);
    expect((await get(`job=${id}&i=abc`)).status).toBe(400);
    expect((await get(`job=${id}&i=0&format=pdf`)).status).toBe(400);
    world.user = null;
    expect((await get(`job=${id}&i=0`)).status).toBe(401);
  });
});

describe("POST /api/fan/notice/[id]/reminders", () => {
  const set = (id: string, body: unknown) =>
    reminders(post(`/api/fan/notice/${id}/reminders`, body), ctx(id));

  it("saves and removes reminders for the fan's finished job", async () => {
    const id = await seedJob(pg, ALICE, {
      state: "done",
      result: [{ ...DONE_ITEMS[0], starts_at: "2099-05-04T08:00:00.000Z" }],
    });
    const on = await set(id, { kind: "1h", on: true });
    expect(on.status).toBe(200);
    expect(await on.json()).toEqual({ kind: "1h", on: true, count: 1 });
    expect(
      (await pg.query("select kind, user_id from event_reminders")).rows,
    ).toEqual([{ kind: "1h", user_id: ALICE }]);
    expect(await (await set(id, { kind: "1h", on: false })).json()).toEqual({
      kind: "1h",
      on: false,
      count: 0,
    });
    expect((await pg.query("select 1 from event_reminders")).rows).toHaveLength(
      0,
    );
  });

  it("answers on:false when every moment has passed", async () => {
    const id = await seedJob(pg, ALICE, { state: "done", result: DONE_ITEMS });
    // Move the only timed line into the past, so no reminder can still fire.
    await pg.query("update notice_jobs set result = $2 where id = $1", [
      id,
      JSON.stringify([
        { ...DONE_ITEMS[0], starts_at: "2001-01-01T00:00:00.000Z" },
      ]),
    ]);
    expect(await (await set(id, { kind: "15m", on: true })).json()).toEqual({
      kind: "15m",
      on: false,
      count: 0,
    });
  });

  it("validates the body and the owner", async () => {
    const id = await seedJob(pg, ALICE, { state: "done", result: DONE_ITEMS });
    expect((await set(id, { kind: "2h", on: true })).status).toBe(400);
    expect((await set(id, { kind: "1h" })).status).toBe(400);
    const theirs = await seedJob(pg, BOB, {
      state: "done",
      result: DONE_ITEMS,
    });
    expect((await set(theirs, { kind: "1h", on: true })).status).toBe(404);
    world.user = null;
    expect((await set(id, { kind: "1h", on: true })).status).toBe(401);
  });
});

describe("POST /api/fan/notice/[id]/schedule", () => {
  const send = (id: string, body: unknown = {}) =>
    schedule(post(`/api/fan/notice/${id}/schedule`, body), ctx(id));

  it("adds a draft event for an editor, once", async () => {
    signedIn(EDITOR, "editor");
    const id = await seedJob(pg, EDITOR, { state: "done", result: DONE_ITEMS });
    expect(await (await send(id)).json()).toEqual({
      created: 1,
      alreadyThere: 0,
      skippedNoTime: 1,
    });
    expect(await (await send(id)).json()).toEqual({
      created: 0,
      alreadyThere: 1,
      skippedNoTime: 1,
    });
    expect((await pg.query("select status from events")).rows).toEqual([
      { status: "draft" },
    ]);
  });

  it("refuses a fan, even with their own finished job", async () => {
    const id = await seedJob(pg, ALICE, { state: "done", result: DONE_ITEMS });
    expect((await send(id)).status).toBe(403);
    expect((await pg.query("select 1 from events")).rows).toHaveLength(0);
  });

  it("refuses a banned editor, a guest and a notice that is not the editor's own", async () => {
    const id = await seedJob(pg, EDITOR, { state: "done", result: DONE_ITEMS });
    signedIn(EDITOR, "editor", true);
    expect((await send(id)).status).toBe(401);
    world.user = null;
    expect((await send(id)).status).toBe(401);
    signedIn(EDITOR, "editor");
    const alices = await seedJob(pg, ALICE, {
      state: "done",
      result: DONE_ITEMS,
    });
    expect((await send(alices)).status).toBe(404);
    expect((await send(id, { indexes: [-1] })).status).toBe(400);
  });
});
