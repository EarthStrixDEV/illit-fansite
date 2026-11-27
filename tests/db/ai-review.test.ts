import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createMigratedDb } from "./helpers";

let db: PGlite;

const JOB = {
  drafted: "60000000-0000-0000-0000-000000000001",
  failed: "60000000-0000-0000-0000-000000000002",
  pending: "60000000-0000-0000-0000-000000000003",
};

beforeAll(async () => {
  db = await createMigratedDb();
  await db.exec(`
    insert into profiles (id, display_name, role) values
      ('u-admin', 'Admin', 'admin'), ('u-editor', 'Editor', 'editor'), ('u-fan', 'Fan', 'fan');
    insert into ai_jobs (id, run_date, prompt, model, state, context, output) values
      ('${JOB.drafted}', '2030-01-01', 'p', 'm', 'drafted', '{"items":[]}', '{"title":"t"}'),
      ('${JOB.failed}',  '2030-01-02', 'p', 'm', 'failed',  null, null),
      ('${JOB.pending}', '2030-01-03', 'p', 'm', 'pending', null, null);
  `);
});
afterAll(async () => {
  await db.close();
});

const state = async (id: string) =>
  (
    await db.query<{ state: string }>(
      "select state from ai_jobs where id = $1",
      [id],
    )
  ).rows[0].state;
const review = (user: string | null, id: string, to: string) =>
  as(db, user, (tx) => tx.query("select app.review_ai_job($1, $2)", [id, to]));

describe("app.review_ai_job", () => {
  it("lets an editor approve, reject and move a job back to drafted", async () => {
    await review("u-editor", JOB.drafted, "approved");
    expect(await state(JOB.drafted)).toBe("approved");
    await review("u-editor", JOB.drafted, "rejected");
    expect(await state(JOB.drafted)).toBe("rejected");
    await review("u-editor", JOB.drafted, "drafted");
    expect(await state(JOB.drafted)).toBe("drafted");
  });

  it("is closed to fans and guests", async () => {
    await expect(review("u-fan", JOB.drafted, "approved")).rejects.toThrow(
      /editor only/,
    );
    await expect(review(null, JOB.drafted, "approved")).rejects.toThrow(
      /editor only/,
    );
  });

  it("only moves between the review states, never to pending or failed", async () => {
    await expect(review("u-editor", JOB.drafted, "failed")).rejects.toThrow(
      /invalid review state/,
    );
    await expect(review("u-editor", JOB.drafted, "pending")).rejects.toThrow(
      /invalid review state/,
    );
  });

  it("refuses jobs that never produced a draft", async () => {
    await expect(review("u-editor", JOB.failed, "approved")).rejects.toThrow(
      /cannot be reviewed/,
    );
    await expect(review("u-editor", JOB.pending, "approved")).rejects.toThrow(
      /cannot be reviewed/,
    );
  });

  it("reports an unknown job", async () => {
    await expect(
      review("u-editor", "60000000-0000-0000-0000-0000000000ff", "approved"),
    ).rejects.toThrow(/not found/);
  });

  it("does not open ai_jobs writes to editors", async () => {
    await expect(
      as(db, "u-editor", (tx) =>
        tx.query("update ai_jobs set state = 'approved' returning id"),
      ),
    ).resolves.toMatchObject({ rows: [] });
    await expect(
      as(db, "u-editor", (tx) =>
        tx.query("update ai_jobs set output = '{}' returning id"),
      ),
    ).resolves.toMatchObject({ rows: [] });
  });

  it("lets editors read the stored context and output", async () => {
    const rows = await as(db, "u-editor", (tx) =>
      tx.query<{ context: unknown; output: unknown }>(
        "select context, output from ai_jobs where id = $1",
        [JOB.drafted],
      ),
    );
    expect(rows.rows[0].output).toEqual({ title: "t" });
  });
});
