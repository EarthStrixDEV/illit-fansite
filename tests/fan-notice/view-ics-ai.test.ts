import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { generateStructured } from "@/lib/ai";
import { buildIcs } from "@/lib/fan/ics";
import { MAX_IMAGE_BYTES } from "@/lib/fan/notice-core";
import { sniffNoticeImage } from "@/lib/fan/notice-image";
import {
  eventView,
  pickError,
  stepStates,
  timedCount,
} from "@/lib/fan/notice-view";
import { PNG } from "./helpers";

describe("event view", () => {
  it("shows Korean and Thai time and the Korean date", () => {
    const v = eventView(
      {
        title_ko: "샘플",
        title_th: "ตัวอย่าง",
        starts_at: "2030-05-04T08:00:00.000Z",
        confidence: 0.9,
      },
      0,
    );
    expect(v).toMatchObject({
      mon: "MAY",
      day: "4",
      kst: "17:00",
      ict: "15:00",
      title: "ตัวอย่าง",
      hasTime: true,
      check: false,
    });
  });

  it("adds the Thai date when it differs from the Korean one", () => {
    const v = eventView(
      {
        title_ko: "샘플",
        title_th: "",
        starts_at: "2030-05-04T15:30:00.000Z",
        confidence: 0.9,
      },
      1,
    );
    expect(v.day).toBe("5");
    expect(v.kst).toBe("00:30");
    expect(v.ict).toContain("May 4");
    expect(v.ict).toContain("22:30");
    expect(v.title).toBe("샘플");
  });

  it("marks a line without a time as TBA and 'check original'", () => {
    const v = eventView(
      { title_ko: "샘플", title_th: "x", starts_at: null, confidence: 1 },
      3,
    );
    expect(v).toMatchObject({
      mon: "TBA",
      kst: "TBA",
      ict: "TBA",
      hasTime: false,
      check: true,
    });
  });

  it("counts timed lines and reports the three steps per phase", () => {
    expect(
      timedCount([
        { title_ko: "a", title_th: "", starts_at: null, confidence: 1 },
        {
          title_ko: "b",
          title_th: "",
          starts_at: "2030-05-04T08:00:00Z",
          confidence: 1,
        },
      ]),
    ).toBe(1);
    expect(stepStates("idle")).toEqual(["todo", "todo", "todo"]);
    expect(stepStates("reading")).toEqual(["active", "active", "todo"]);
    expect(stepStates("done")).toEqual(["done", "done", "done"]);
  });

  it("checks a picked file in the browser", () => {
    expect(
      pickError({ type: "image/png", size: 100 }, MAX_IMAGE_BYTES),
    ).toBeNull();
    expect(
      pickError({ type: "image/svg+xml", size: 100 }, MAX_IMAGE_BYTES),
    ).toMatch(/PNG, JPEG or WebP/);
    expect(pickError({ type: "image/png", size: 0 }, MAX_IMAGE_BYTES)).toMatch(
      /8 MB/,
    );
    expect(
      pickError(
        { type: "image/png", size: MAX_IMAGE_BYTES + 1 },
        MAX_IMAGE_BYTES,
      ),
    ).toMatch(/8 MB/);
  });
});

describe("image bytes", () => {
  it("accepts a real png and reads its size", () => {
    expect(sniffNoticeImage(PNG)).toEqual({
      ext: "png",
      mime: "image/png",
      width: 1,
      height: 1,
    });
  });

  it("rejects text, svg, empty and oversized input whatever its name says", () => {
    const enc = new TextEncoder();
    expect(sniffNoticeImage(enc.encode("hello"))).toBeNull();
    expect(
      sniffNoticeImage(
        enc.encode(
          '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
        ),
      ),
    ).toBeNull();
    expect(sniffNoticeImage(new Uint8Array(0))).toBeNull();
    expect(sniffNoticeImage(new Uint8Array(MAX_IMAGE_BYTES + 1))).toBeNull();
  });
});

describe("calendar file", () => {
  const at = new Date("2030-05-04T08:00:00Z");
  const now = new Date("2030-05-01T00:00:00Z");

  it("writes UTC times, a one hour end and escapes text", () => {
    const ics = buildIcs(
      [
        {
          uid: "j-0",
          title: "Show; live, now",
          startsAt: at,
          description: "line1\nline2",
        },
      ],
      now,
    );
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("UID:j-0@illit-fan-site\r\n");
    expect(ics).toContain("DTSTART:20300504T080000Z\r\n");
    expect(ics).toContain("DTEND:20300504T090000Z\r\n");
    expect(ics).toContain("SUMMARY:Show\\; live\\, now\r\n");
    expect(ics).toContain("DESCRIPTION:line1\\nline2\r\n");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("folds long lines at 75 octets without cutting a Thai or Korean character", () => {
    const ics = buildIcs(
      [
        {
          uid: "j-1",
          title: "ตัวอย่างกิจกรรมที่ยาวมากมายหลายตัวอักษรเพื่อทดสอบการพับบรรทัด".repeat(2),
          startsAt: at,
        },
      ],
      now,
    );
    for (const line of ics.split("\r\n"))
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    // Unfolding restores the title exactly.
    expect(ics.replace(/\r\n /g, "")).toContain(
      `SUMMARY:${"ตัวอย่างกิจกรรมที่ยาวมากมายหลายตัวอักษรเพื่อทดสอบการพับบรรทัด".repeat(2)}`,
    );
  });
});

describe("generateStructured with images", () => {
  const Schema = z.object({ ok: z.boolean() });
  const client = () => {
    const parse = vi.fn().mockResolvedValue({
      stop_reason: "end_turn",
      parsed_output: { ok: true },
    });
    return { client: { messages: { parse } } as never, parse };
  };

  it("sends the image block first, then the prompt text", async () => {
    process.env.AI_API_KEY = "k";
    process.env.AI_MODEL = "m";
    const { client: c, parse } = client();
    await generateStructured({
      system: "s",
      prompt: "read it",
      images: [{ mediaType: "image/png", data: "QUJD" }],
      schema: Schema,
      client: c,
    });
    expect(parse.mock.calls[0][0].messages).toEqual([
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: "image/png", data: "QUJD" },
          },
          { type: "text", text: "read it" },
        ],
      },
    ]);
  });

  it("keeps a plain string prompt when there are no images", async () => {
    process.env.AI_API_KEY = "k";
    process.env.AI_MODEL = "m";
    const { client: c, parse } = client();
    await generateStructured({
      system: "s",
      prompt: "p",
      images: [],
      schema: Schema,
      client: c,
    });
    expect(parse.mock.calls[0][0].messages).toEqual([
      { role: "user", content: "p" },
    ]);
  });
});
