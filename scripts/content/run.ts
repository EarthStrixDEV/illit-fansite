import { importAbout } from "./about";
import { importDiscography } from "./discography";
import { importEvents } from "./events";
import { importImages } from "./images";
import { importMembers } from "./members";
import type { ContentDb, ImportResult } from "./shared";

/**
 * Runs every importer in dependency order: members first (images link to them), then the releases, the events,
 * the About page and settings, and the images last. Each importer skips itself when its JSON file is missing.
 */
export async function runContentImport(
  db: ContentDb,
): Promise<Record<string, ImportResult>> {
  return {
    members: await importMembers(db),
    discography: await importDiscography(db),
    events: await importEvents(db),
    about: await importAbout(db),
    images: await importImages(db),
  };
}
