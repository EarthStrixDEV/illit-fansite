// Time capsule data layer. Every function takes the `db` handed out by `withUser(userId, ...)`, so RLS applies:
// a letter is sealed until open_at, never editable, and its author only sees metadata (app.my_capsules()) before it opens.
import { randomUUID } from "node:crypto";
import { and, desc, eq, lte, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { capsuleLetters, fanProfiles } from "../db/schema";
import type { SealInput } from "./capsule-schema";

export type ShelfLetter = {
  id: string;
  toKind: "group" | "self";
  paper: string;
  createdAt: string;
  openAt: string;
};

export type OpenedLetter = ShelfLetter & { body: string };

const iso = (v: unknown): string => new Date(v as string | Date).toISOString();

/**
 * Seals a letter. The id is generated here and the insert has NO `returning`: the new row is not selectable until
 * open_at, so RETURNING would fail the select policy. The fan book opt-in only applies to letters to the group.
 */
export async function sealLetter(
  db: Db,
  userId: string,
  letter: SealInput,
  openAt: Date,
): Promise<string> {
  const id = randomUUID();
  await db.insert(capsuleLetters).values({
    id,
    userId,
    toKind: letter.toKind,
    paper: letter.paper,
    body: letter.body,
    openAt,
    fanbookOptIn: letter.toKind === "group" && letter.fanbookOptIn,
  });
  return id;
}

/** The fan's own letters, newest first. Metadata only: app.my_capsules() never returns the body. */
export async function listMyLetters(db: Db): Promise<ShelfLetter[]> {
  const res = await db.execute<{
    id: string;
    to_kind: "group" | "self";
    paper: string;
    created_at: string | Date;
    open_at: string | Date;
  }>(
    sql`select id, to_kind, paper, created_at, open_at from app.my_capsules()`,
  );
  return res.rows.map((r) => ({
    id: r.id,
    toKind: r.to_kind,
    paper: r.paper,
    createdAt: iso(r.created_at),
    openAt: iso(r.open_at),
  }));
}

/** The fan's letters whose open_at has passed, with their text, newest first. RLS only ever lets the author read them. */
export async function listOpenedLetters(
  db: Db,
  userId: string,
): Promise<OpenedLetter[]> {
  const rows = await db
    .select()
    .from(capsuleLetters)
    .where(
      and(
        eq(capsuleLetters.userId, userId),
        lte(capsuleLetters.openAt, sql`now()`),
      ),
    )
    .orderBy(desc(capsuleLetters.openAt), desc(capsuleLetters.createdAt));
  return rows.map((r) => ({
    id: r.id,
    toKind: r.toKind as "group" | "self",
    paper: r.paper,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    openAt: r.openAt.toISOString(),
  }));
}

/** "Fandom capsule [COUNT]": letters to the group whose authors opted in. One aggregate, never a row. */
export async function countFandomLetters(db: Db): Promise<number> {
  const res = await db.execute<{ n: number }>(
    sql`select app.fandom_capsule_count() as n`,
  );
  return Number(res.rows[0]?.n ?? 0);
}

/** The fan's nickname for the signature line, or null before the first hub visit. */
export async function getNickname(
  db: Db,
  userId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ nickname: fanProfiles.nickname })
    .from(fanProfiles)
    .where(eq(fanProfiles.userId, userId));
  return row?.nickname ?? null;
}
