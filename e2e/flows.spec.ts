import { test } from "@playwright/test";

// Signed-in flows. They need a real sign-in (Neon Auth with an editor account and a fan account) and a database
// with seed data, which the guest environment does not have. They are written as skipped tests with the exact steps,
// so whoever has a seeded preview environment can fill in the sign-in and turn them on. NOT verified in this repo.

const NEEDS_SIGN_IN =
  "Needs a signed-in account (Neon Auth) and a seeded database; not available in the guest/no-database environment.";

test.describe("editor", () => {
  test.skip("an editor publishes a member and sees it live", async ({
    page,
  }) => {
    test
      .info()
      .annotations.push({ type: "reason", description: NEEDS_SIGN_IN });
    // 1. Sign in as an editor at /auth/sign-in.
    // 2. Open /admin/members, create a member with a stage name and a slug, set the status to Published, save.
    // 3. Open /members in a second guest context: the new member card is listed (the Members tag was revalidated).
    // 4. Open /members/<slug>: the profile renders and the page title contains the stage name.
    // 5. Unpublish the member: /members/<slug> now answers 404 and the card is gone from /members.
    void page;
  });
});

test.describe("fan", () => {
  test.skip("a fan plays the game and sees their score", async ({ page }) => {
    test
      .info()
      .annotations.push({ type: "reason", description: NEEDS_SIGN_IN });
    // 1. Sign in as a fan; open /game.
    // 2. Start a round and answer every question.
    // 3. The result card shows "Perfect round!", "Nice round!" or "Good try!" with the score.
    // 4. Reload /game: the fan's score is on the season leaderboard with the same number.
    //    (/game is restyled by another session: re-read its markup for the exact button names before enabling.)
    void page;
  });

  test.skip("the bias persists across a reload", async ({ page }) => {
    test
      .info()
      .annotations.push({ type: "reason", description: NEEDS_SIGN_IN });
    // 1. Sign in as a fan; open /fan and press a member's name in the member stage (MemberStage) to pick the bias.
    // 2. Reload /fan: the same member is in the spotlight and the era colors still apply.
    // 3. Open /fan in a fresh context signed in as the same fan: the bias is the same (it is saved on the profile).
    void page;
  });

  test.skip("the photocard binder cycles a card through its states", async ({
    page,
  }) => {
    test
      .info()
      .annotations.push({ type: "reason", description: NEEDS_SIGN_IN });
    // 1. Sign in as a fan; open /fan/binder and pick a set.
    // 2. Press one slot (aria-label "<member> version <n>, <state>") three times: it cycles
    //    missing -> have -> want -> missing, and the Have / Want tallies in the header follow each press.
    // 3. Reload: every slot keeps the state it ended on.
    void page;
  });

  test.skip("the time capsule seals", async ({ page }) => {
    test
      .info()
      .annotations.push({ type: "reason", description: NEEDS_SIGN_IN });
    // 1. Sign in as a fan; open /fan/capsule and write a letter.
    // 2. Press the "Seal until <date>" button: the form is replaced by a status that reads
    //    "Sealed. See you on <date>." (the opening date is the next debut anniversary).
    // 3. Reload: the capsule is still sealed and the text field is gone.
    void page;
  });
});
