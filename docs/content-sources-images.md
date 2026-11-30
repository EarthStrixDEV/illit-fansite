# Content sources: images

Result: **0 images accepted**. `data/content/images.json` is `[]`, and nothing was downloaded into `public/images/commons/`.

Why: every Commons file that shows ILLIT or a member is a frame cut out of a YouTube video (the file page says `{{From YouTube}}` or a `{{YouTube CC-BY}}` licence template). The brief forbids screenshots of videos, and the footage comes from media-outlet channels (press footage). Those files do carry a CC BY or CC BY-SA label on Commons, so this is an owner decision, not a licence problem. See "Decision for the owner" at the end.

Checked on 2026-11-30. Everything below comes from the MediaWiki API on commons.wikimedia.org (`list=search` in namespace 6, `list=categorymembers`, `prop=imageinfo` with `extmetadata` for `Artist`, `LicenseShortName`, `LicenseUrl`, and `prop=revisions` for the file page source and review templates). File page URL of a file = `https://commons.wikimedia.org/wiki/File:<title with underscores>`.

## Sources consulted

- Commons search (`srnamespace=6`): ILLIT, ILLIT group, ILLIT + each member name, ILLIT + Canada Goose / Chanel / airport / Music Bank / KBS, and the Korean name. A second set of searches (Lotte, Lollapalooza, fansign, concert, `incategory:`) was refused by the API rate limit and not repeated; the category listings below cover the same ground.
- Commons categories, all listed in full: `Category:Illit`, `Illit in 2024`, `Illit in 2026` (`Illit in 2025` is empty), `Illit by year`, `Illit logos`, `Members of Illit`, `Sakai Moka`, `Park Min-ju`, `Yunah`, `Iroha Hokazono`, `Wonhee (singer)`, `Minju`.
- WebSearch `site:commons.wikimedia.org ILLIT K-pop group photo`: no Commons page returned (only Wikipedia mirrors); nothing used.

## Accepted

None.

## Rejected

Total: 77 files that show ILLIT or one member (76 read one by one, 1 only seen in a category list), plus 2 files of other people and 12 non-photo files.

### A. ILLIT files, all rejected for the same two reasons (77)

Reason 1: each one is a frame extracted from a YouTube video, and the brief excludes video screenshots.
Reason 2: the author is a media channel (TV10 / Ten Asia, K-POPIT, theMEGASTUDY advert making-of), so these are press-style footage; the licence is the channel's YouTube "CC BY" setting, relayed by a Commons uploader, not a grant from a photographer on the file.

Per group (author is the YouTube channel named on the file page; licence from `extmetadata`):

| Files (count)                                                                                                                                                                                                                                                                  | Subject by description or category    | Taken         | Author                   | Licence     | Commons licence review                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- | ------------- | ------------------------ | ----------- | ------------------------------------------------ |
| `03102026 ILLIT Wonhee Airport Departure 1-4.jpg` (4), `03102026 ILLIT Yunah Airport Departure 1.png` (1)                                                                                                                                                                      | Wonhee, Yunah                         | 2026-10-03    | K-POPIT                  | CC BY 4.0   | pending (`{{LicenseReview}}` not yet done)       |
| `07072026 ILLIT MINJU Kerastase PhotoCall 1-11.png` (11)                                                                                                                                                                                                                       | Minju                                 | 2026-07-07    | K-POPIT                  | CC BY 4.0   | pending                                          |
| `26022026 ILLIT MOKA Estee Lauder 1-15.png` (15)                                                                                                                                                                                                                               | Moka                                  | 2026-02-26    | K-POPIT                  | CC BY 4.0   | pending                                          |
| `2605206 ILLIT WONHEE CHANEL Photo Call 1, 2, 3, 6, 7.jpg` (5)                                                                                                                                                                                                                 | Wonhee                                | 2026-05-26    | K-POPIT                  | CC BY 4.0   | pending                                          |
| `27082026 Iroha ILLIT Airport Departure 1-2.png`, `27082026 Min-ju ILLIT Airport Departure 1-2.png` (4)                                                                                                                                                                        | Iroha, Minju                          | 2026-08-14    | K-POPIT                  | CC BY 4.0   | pending                                          |
| `29102026 ILLIT TOP TEN AWARDS.png` (1)                                                                                                                                                                                                                                        | group, four members in categories     | 2026-10-29    | K-POPIT                  | CC BY 4.0   | pending                                          |
| `251106 Hokazono Iroha / Lee Wonhee / Noh Yunah / Park Minju / Sakai Moka from ILLIT.png` (5)                                                                                                                                                                                  | one member each, named in the title   | 2025-11-06    | theMEGASTUDY             | CC BY 4.0   | pending                                          |
| `ILLIT MOKA Estee Lauder.png` and its crop (2)                                                                                                                                                                                                                                 | Moka                                  | 2026-02-26    | TV10                     | CC BY 4.0   | done                                             |
| `ILLIT WONHEE CHANEL Photo Call.png` (CC BY-SA 4.0), `... (cropped).png` (CC BY 4.0), `원희(아일릿), 샤넬 2026 공방 컬렉션 ... (1).png` (CC BY-SA 3.0) (3)                                                                                                                     | Wonhee                                | 2026-05-26/27 | TV10                     | as listed   | none recorded                                    |
| `Illit in January 2026.png` (1)                                                                                                                                                                                                                                                | group                                 | 2026-01-15    | TV10                     | CC BY 4.0   | done                                             |
| `241120 ILLIT.jpg`, `250221 ILLIT.png`, `ILLIT Music Bank 20240329.jpg`, `ILLIT Wonhee March 2024.jpg`, `ILLIT Wonhee April 2024.jpg`, `Illit 240326.jpg`, `아일릿 (ILLIT) 가요광장 출근길 (1).jpg`, `... (2).jpg`, `아일릿 (I'LL-IT) 인천공항 출국 (1).jpg` and its crop (10) | group or Wonhee                       | 2024          | TV10                     | CC BY 3.0   | done for 9, none recorded for `Illit 240326.jpg` |
| `Illit at Canada Goose Photo Call, December 11, 2024.png`, `Illit Yunah at Canada Goose Photo Call, December 11, 2024 (cropped).png` (2)                                                                                                                                       | group, Yunah                          | 2024-12-11    | TV10                     | CC BY 3.0   | done                                             |
| `ILLIT Yunah / Minju / Moka / Wonhee / Iroha at Canada Goose Photo Call.png` (5), crops of Wonhee and Iroha (2)                                                                                                                                                                | one member each, named in the title   | 2024-12-11    | K-POPIT                  | CC BY 3.0   | none recorded                                    |
| `ILLIT Yunah February 2024.png` and 2 crops, `ILLIT Minju February 2024.png` and 1 crop (5)                                                                                                                                                                                    | Yunah, Minju                          | 2024-02-26    | TV10                     | CC BY 3.0   | none recorded                                    |
| `251106 ILLIT.png` (1), listed in `Category:Illit`, not fetched individually                                                                                                                                                                                                   | same video series as the 251106 files | 2025-11-06    | theMEGASTUDY (by series) | not checked | not checked                                      |

The counts add up to 77. The last row is counted although its metadata was not read; it belongs to the same Commons series and fails reason 1 either way.

### B. Files of other people (2)

- `File:Jung Wonhee.jpg` (CC BY-SA 4.0, own work of Christophe DELORME, 2022): a different person at the Festival international des cinémas d'Asie 2022. Not the ILLIT member. Rejected.
- `File:Kim Minju 2024.jpg` (CC BY 3.0, K-POPIT): the actress Kim Min-ju (film press event), not ILLIT's Minju. Also a YouTube frame. Rejected.

### C. Not photos of the group (12, plus unrelated search hits)

- Album cover: `File:Illit Break Even EP cover.jpg` (album covers are not allowed).
- Logos: `Illit logo.svg`, `Illit logo.png`, `ILLIT "Almond Chocolate" Logo.svg`, `빌려온 고양이 (Do the Dance) logo.svg` (logos are not allowed).
- Signatures: `MOKA ILLIT signature 모카 아일릿.webp`, `Signature of Yunah (Illit).svg`, `Wonhee's signature.png` (not photos, licence not examined).
- Frames with "screenshot" in the title: `(4K) 아일릿, 너무 귀엽잖아 ... Canada Goose PhotoCall 2-35 screenshot.png`, `(EN) 백지헌 ... 최애캠핑 EP.05 10-58 screenshot.png`, `(FULL) ... 러브게임 250720 1-2 screenshot.png`, `... 1-29 screenshot.png` (video screenshots; licence not examined).
- Search hits that only share the word: Nazareth Illit, Modiin Illit, Beitar Illit, Poria Illit, Elite Factory (Israeli towns), Moka coffee pots and railways, Iroha trains and cosplay, and similar. Not about the group.

## Could not verify

- Whether the YouTube "CC BY" label really was set by the channel owner on each source video. The Commons licence review confirms this only for the files marked "done" above; 46 files are still pending review and 17 have no review recorded. I did not open YouTube.
- Whether the people shown agree to the use (some files carry the Commons `{{Personality rights}}` notice).
- The member in a group frame: for single-member files the name comes from the file title, description or category (not from the face).

## Decision for the owner

If you accept CC BY frames from YouTube videos, the safest subset is the files whose Commons licence review is "done" (14 files, CC BY 3.0 / 4.0, TV10 / Ten Asia), starting with:

- Group: `Illit at Canada Goose Photo Call, December 11, 2024.png` (3840 px wide, would need a 1600 px rendition), `Illit in January 2026.png`, `ILLIT Music Bank 20240329.jpg`.
- Single member: `ILLIT MOKA Estee Lauder.png` (Moka), `ILLIT Wonhee March 2024.jpg`, `ILLIT Wonhee April 2024.jpg` (Wonhee), `Illit Yunah at Canada Goose Photo Call, December 11, 2024 (cropped).png` (Yunah).

There is no usable avatar or cover for Minju or Iroha in the reviewed set. If you say go, the work left is: download those files into `public/images/commons/`, look at them, and fill `data/content/images.json` in the format of the brief. The importer `scripts/content/images.ts` and its tests are done and need no change.

## Pages and local images (read only, nothing edited)

- `components/members/Gallery.tsx`, `MemberCard.tsx`, `ProfileHero.tsx`, `MemberGrid.tsx` and `components/photos/PhotoImage.tsx` pass `media.url` to `next/image`. A root-relative URL like `/images/commons/x.jpg` works there: `next.config.ts` only lists `remotePatterns` for the Blob host, and local paths need no pattern (no `localPatterns` is set; a query string on a local path would need one).
- `lib/security-headers.ts`: `img-src 'self' ...` already allows same-origin images.
- No page code was found that accepts only Blob URLs for member or photo images. `app/api/fan/wrapped/[year]/image/[n]/route.ts` has a Blob-host check, but it is for the stored Wrapped PNG, not for `media.url`.
- `lib/media/schema.ts` (admin edit form): `sourceUrl` must be http(s); `media.url` itself is not edited there, so a local url survives an edit. `lib/media/blob.ts` `deleteBlob(url)` is also called on replace/delete; for a local url it logs an error and does not throw.
