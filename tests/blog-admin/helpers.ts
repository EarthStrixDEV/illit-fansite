import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { BlogDb } from "@/lib/blog/admin-queries";
import type { AiContext, AiDraft } from "@/lib/blog/ai-output";
import * as schema from "@/lib/db/schema";
import { as } from "../db/helpers";

/** Like withUser(): one transaction on the site_app role (RLS applies) for the given user. */
export function withUserOn<T>(
  pg: PGlite,
  userId: string | null,
  fn: (db: BlogDb) => Promise<T>,
): Promise<T> {
  return as(pg, userId, (tx) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as BlogDb),
  );
}

export const EDITOR = "u-editor";
export const ADMIN = "u-admin";
export const FAN = "u-fan";

export const COVER_OK = "20000000-0000-4000-8000-000000000001";
export const COVER_TODO = "20000000-0000-4000-8000-000000000002";
export const MEMBER = "30000000-0000-4000-8000-000000000001";
export const TAG = {
  trivia: "40000000-0000-4000-8000-000000000001",
  fun: "40000000-0000-4000-8000-000000000002",
};

/** Profiles, a licensed and an unlicensed image, one member and two tags. */
export async function seedBasics(pg: PGlite) {
  await pg.exec(`
    insert into profiles (id, display_name, role) values
      ('${ADMIN}', 'Admin', 'admin'), ('${EDITOR}', 'Editor', 'editor'), ('${FAN}', 'Fan', 'fan');
    insert into media (id, path, url, mime_type, credit, license, alt) values
      ('${COVER_OK}', 'media/ok.webp', 'https://blob.test/ok.webp', 'image/webp', 'Fan Hub', 'own', 'Cover'),
      ('${COVER_TODO}', 'media/todo.webp', 'https://blob.test/todo.webp', 'image/webp', 'Unknown', 'todo', 'Cover');
    insert into members (id, slug, stage_name, color_hex, status)
      values ('${MEMBER}', 'sample-member', 'Sample Member', '#ffffff', 'published');
    insert into tags (id, slug, name) values
      ('${TAG.trivia}', 'trivia', 'Trivia'), ('${TAG.fun}', 'fun', 'Fun');
  `);
}

/** Placeholder facts only, so no test states anything about the group. */
export const CONTEXT: AiContext = {
  generatedAt: "2026-11-27T02:00:00.000Z",
  items: [
    {
      id: "album:sample",
      kind: "album",
      title: "Sample Album",
      facts: ["Sample Album was released on 2000-01-01"],
    },
  ],
};

export const CLEAN_DRAFT: AiDraft = {
  title: "Sample draft",
  tag: "fun",
  excerpt: "Sample excerpt.",
  paragraphs: [
    {
      text: "Sample Album was released on 2000-01-01.",
      sourceIds: ["album:sample"],
    },
    { text: "A second sourced sentence.", sourceIds: ["album:sample"] },
  ],
};

/** The second paragraph cites nothing: reviewDraft flags it. */
export const FLAGGED_DRAFT: AiDraft = {
  ...CLEAN_DRAFT,
  paragraphs: [
    CLEAN_DRAFT.paragraphs[0],
    { text: "A claim with no source at all.", sourceIds: [] },
  ],
};

let n = 0;
/**
 * An AI job and the post it wrote (a draft, source 'ai'), inserted by the owner like the cron does.
 * The job's run date is unique, so every call gets its own day.
 */
export async function seedJob(
  pg: PGlite,
  draft: AiDraft,
  over: { state?: string; bodyMd?: string; slug?: string } = {},
) {
  n += 1;
  const postId = `50000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const jobId = `60000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const slug = over.slug ?? `ai-post-${n}`;
  const body =
    over.bodyMd ?? draft.paragraphs.map((p) => p.text.trim()).join("\n\n");
  await pg.query(
    `insert into posts (id, slug, title, excerpt, body_md, source, status)
     values ($1, $2, $3, $4, $5, 'ai', 'draft')`,
    [postId, slug, draft.title, draft.excerpt, body],
  );
  await pg.query(
    `insert into ai_jobs (id, run_date, prompt, model, post_id, state, context, output, topic)
     values ($1, $2, 'p', 'sample-model', $3, $4, $5::jsonb, $6::jsonb, 'Sample topic')`,
    [
      jobId,
      `2030-01-${String(n).padStart(2, "0")}`,
      postId,
      over.state ?? "drafted",
      JSON.stringify(CONTEXT),
      JSON.stringify(draft),
    ],
  );
  return { postId, jobId, slug };
}

export async function postRow(pg: PGlite, id: string) {
  return (
    await pg.query<{
      status: string;
      published_at: Date | null;
      body_md: string;
      slug: string;
      source: string;
      read_minutes: number | null;
      excerpt: string | null;
    }>(
      "select status, published_at, body_md, slug, source, read_minutes, excerpt from posts where id = $1",
      [id],
    )
  ).rows[0];
}

export async function jobState(pg: PGlite, id: string) {
  return (
    await pg.query<{ state: string; output: unknown }>(
      "select state, output from ai_jobs where id = $1",
      [id],
    )
  ).rows[0];
}
