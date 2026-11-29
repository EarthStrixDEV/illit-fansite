// Everything /fan/capsule shows, as the props of <CapsuleStudio>. Runs per request: days left and Locked/Opened depend on the clock.
import { withUser } from "../db/client";
import { getPublicSettings } from "../settings/public";
import { BANGKOK, KST } from "../time";
import {
  anniversaryNumber,
  capsuleOpenAt,
  daysUntil,
  formatDay,
  openingMoment,
  ordinal,
} from "./capsule-open";
import {
  countFandomLetters,
  getNickname,
  listMyLetters,
  listOpenedLetters,
} from "./capsule-queries";

export type CapsulePageData = {
  nickname: string;
  anniversary: string;
  openLabel: string;
  whenText: string;
  daysLeft: number;
  fandomCount: number;
  shelf: {
    id: string;
    toKind: "group" | "self";
    paper: string;
    sealedOn: string;
    locked: boolean;
  }[];
  opened: {
    id: string;
    toKind: "group" | "self";
    paper: string;
    body: string;
    sealedOn: string;
    openedOn: string;
  }[];
};

export async function loadCapsulePage(
  userId: string,
  fallbackName: string | null,
  now: Date = new Date(),
): Promise<CapsulePageData> {
  const { fandom } = await getPublicSettings();
  const openAt = capsuleOpenAt(fandom.debut_date, now);

  const mine = await withUser(userId, async (db) => ({
    nickname: await getNickname(db, userId),
    letters: await listMyLetters(db),
    opened: await listOpenedLetters(db, userId),
    fandomCount: await countFandomLetters(db),
  }));

  return {
    nickname: (mine.nickname ?? fallbackName?.trim()) || "Fan",
    anniversary: ordinal(anniversaryNumber(fandom.debut_date, openAt)),
    openLabel: formatDay(openAt, KST),
    whenText: openingMoment(openAt),
    daysLeft: daysUntil(openAt, now),
    fandomCount: mine.fandomCount,
    shelf: mine.letters.map((l) => ({
      id: l.id,
      toKind: l.toKind,
      paper: l.paper,
      sealedOn: formatDay(l.createdAt, BANGKOK),
      locked: new Date(l.openAt).getTime() > now.getTime(),
    })),
    opened: mine.opened.map((l) => ({
      id: l.id,
      toKind: l.toKind,
      paper: l.paper,
      body: l.body,
      sealedOn: formatDay(l.createdAt, BANGKOK),
      openedOn: formatDay(l.openAt, KST),
    })),
  };
}
