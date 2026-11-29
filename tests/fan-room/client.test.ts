import { describe, expect, it, vi } from "vitest";
import { saveItemPlacement } from "@/lib/fan/room-client";

const spot = { x: 1, y: 0, z: -1, rot: 90 };
const reply = (status: number, body: unknown) =>
  vi.fn(async () => Response.json(body, { status })) as unknown as typeof fetch;

describe("saveItemPlacement", () => {
  it("sends the spot when placing and none when removing", async () => {
    const f = reply(200, { ok: true });
    await saveItemPlacement("a", { placed: true, placement: spot }, f);
    await saveItemPlacement("a", { placed: false, placement: spot }, f);
    const bodies = (f as unknown as ReturnType<typeof vi.fn>).mock.calls.map(
      ([, init]) => JSON.parse((init as RequestInit).body as string),
    );
    expect(bodies[0]).toEqual({ itemId: "a", placed: true, placement: spot });
    expect(bodies[1]).toEqual({ itemId: "a", placed: false });
  });

  it("uses PATCH on the room endpoint", async () => {
    const f = reply(200, { ok: true });
    await saveItemPlacement("a", { placed: false, placement: null }, f);
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0];
    expect(url).toBe("/api/fan/room");
    expect((init as RequestInit).method).toBe("PATCH");
  });

  it("reports success", async () => {
    expect(
      await saveItemPlacement(
        "a",
        { placed: true, placement: spot },
        reply(200, { ok: true }),
      ),
    ).toEqual({ ok: true });
  });

  it("returns the server's message when it refuses, so the UI can show it after the rollback", async () => {
    const out = await saveItemPlacement(
      "a",
      { placed: true, placement: spot },
      reply(404, { error: "That item is not unlocked" }),
    );
    expect(out).toEqual({ ok: false, message: "That item is not unlocked" });
  });

  it("falls back to a plain message for an unreadable answer or a network failure, and never throws", async () => {
    const html = vi.fn(
      async () => new Response("<html>", { status: 502 }),
    ) as unknown as typeof fetch;
    const down = vi.fn(async () => {
      throw new TypeError("network");
    }) as unknown as typeof fetch;
    for (const f of [html, down]) {
      const out = await saveItemPlacement(
        "a",
        { placed: true, placement: spot },
        f,
      );
      expect(out.ok).toBe(false);
      expect(out.ok === false && out.message).toMatch(/could not be saved/);
    }
  });
});
