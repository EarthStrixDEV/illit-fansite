# Discography sources

Research for `data/content/discography.json` (22 releases, 51 tracks), imported by `scripts/content/discography.ts`. Checked on 2026-11-30.

## How values were taken

- **Tracklists, track numbers, durations, Spotify URLs:** the Spotify album and track pages themselves (`og:` and `music:` meta tags: album, track number, duration, release date). The track and album IDs were first listed by kworb.net (`https://kworb.net/spotify/artist/36cgvBn0aadzOijnjjwqMN_songs.html` and `_albums.html`, a third-party index of the official Spotify artist page) and then every URL was re-checked against `https://open.spotify.com/oembed` (69 URLs, 0 failures). Durations are Spotify's whole seconds; Wikipedia sometimes differs by one second.
- **Titles, album type, title track, descriptions:** the official BELIFT LAB discography pages (`https://beliftlab.com/artist/discography/ILLIT` and `/8`, `/11`, `/13`, `/15`, `/16`, `/18`, `/22`), confirmed by Wikipedia (`https://en.wikipedia.org/wiki/Illit_discography`, `https://en.wikipedia.org/wiki/Illit` and the single pages). Descriptions are written in our own words.
- **Release dates:** the local release date (KST for Korean releases, JST for Japanese ones). Spotify shows the date in a US time zone, so for Japanese midnight releases it is one day earlier (Almond Chocolate 02-13, Topping 08-10, Toki Yo Tomare 08-31, Bubee 04-05); the Japanese press dates were used instead (see per-release table).
- **YouTube:** only IDs that exist and come from an official channel, checked through `https://www.youtube.com/oembed`. The MV IDs for the six BELIFT LAB pages come from the video lists on those official pages (channel HYBE LABELS). Later MVs (Toki Yo Tomare, Sunday Morning, I Got Your Back, Iconic by Mistake) are on HYBE LABELS (found by YouTube search, author checked). Audio-only links (Baby It's Both, Topping, Bubee, ALL FOR YOU, Swingin' Magic) are the auto-generated "ILLIT - Topic" artist channel.

## Per release

| Slug                        | Date       | Main sources                                                                                                                                                                      |
| --------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| super-real-me               | 2024-03-25 | BELIFT LAB /8, Spotify, Wikipedia                                                                                                                                                 |
| ill-like-you                | 2024-10-21 | BELIFT LAB /11, Spotify, Wikipedia                                                                                                                                                |
| baby-its-both               | 2024-11-22 | Spotify, Wikipedia (Illit page)                                                                                                                                                   |
| almond-chocolate            | 2025-02-14 | BELIFT LAB /13 (states "Valentine's Day (February 14)"), Spotify, Wikipedia                                                                                                       |
| almond-chocolate-korean-ver | 2025-03-10 | BELIFT LAB /13, Spotify                                                                                                                                                           |
| see-u-tonight               | 2025-05-07 | Spotify (track credits Kylie Cantrall and ILLIT; album B.O.Y. 2025-05-07), Wikipedia (Illit page)                                                                                 |
| bomb                        | 2025-06-16 | BELIFT LAB /15, Spotify, Wikipedia                                                                                                                                                |
| jellyous-feat-sophie-powers | 2025-08-01 | Spotify, Wikipedia (Illit page says "August")                                                                                                                                     |
| topping                     | 2025-08-11 | Wikipedia (Illit page: pre-released 11 August), Spotify                                                                                                                           |
| toki-yo-tomare              | 2025-09-01 | Oricon `https://www.oricon.co.jp/news/2395522/full/` (debut 1 September), press search result for CD 3 September, Billboard JAPAN product list (3 September), Spotify (4 songs)   |
| secret-quest                | 2025-11-04 | Spotify, Wikipedia                                                                                                                                                                |
| not-cute-anymore            | 2025-11-24 | BELIFT LAB /16, Spotify, Wikipedia                                                                                                                                                |
| all-for-you                 | 2025-12-16 | allkpop and Sports Khan (released at noon KST on 16 December), Spotify                                                                                                            |
| sunday-morning              | 2026-01-13 | THE FIRST TIMES `https://www.thefirsttimes.jp/?p=749651` ("2026.01.13 ON SALE", second Japanese digital single)                                                                   |
| bubee                       | 2026-04-06 | Sports Khan `https://sports.khan.co.kr/article/202603220942003` (6 April), Spotify                                                                                                |
| bubee-korean-ver            | 2026-04-13 | Korea Herald `https://www.koreaherald.com/article/10715745`, Spotify                                                                                                              |
| mamihlapinatapai            | 2026-04-30 | BELIFT LAB /18, Spotify, Wikipedia                                                                                                                                                |
| iconic-by-mistake           | 2026-06-12 | Wikipedia, GMA News, Spotify                                                                                                                                                      |
| i-got-your-back             | 2026-07-26 | Oricon `https://www.oricon.co.jp/news/2469522/full/` (digital 26 July, CD 29 July), Billboard JAPAN `https://www.billboard-japan.com/goods/detail/783367` (CD tracklist, 3 songs) |
| i-got-your-back-korean-ver  | 2026-08-17 | Korea JoongAng Daily (released on Monday 17 August), Spotify                                                                                                                      |
| swingin-magic               | 2026-09-21 | Sports Khan `https://sports.khan.co.kr/en/article/202609212154007`, Spotify                                                                                                       |
| break-even                  | 2026-10-26 | BELIFT LAB /22, Spotify, Wikipedia                                                                                                                                                |

## The five seeded mock rows

All five exist and the seeded slug, type and date were correct: super-real-me (2024-03-25, mini), ill-like-you (2024-10-21, mini), bomb (2025-06-16, mini), not-cute-anymore (2025-11-24, single album), mamihlapinatapai (2026-04-30, mini). Only the one-track rows are replaced. The seed's "lead" tracks were also correct (Magnetic, Cherish (My Love), Do the Dance, Not Cute Anymore, It's Me). Break Even is real and new.

## Not verified or left open

- **Official Spotify and YouTube lists:** no first-party page lists the Japanese releases. Their dates rest on Japanese press (Oricon, THE FIRST TIMES, Billboard JAPAN) and Spotify.
- **sunday-morning:** no standalone Spotify album was found (the song is on the I Got Your Back single), so `spotifyUrl` of the release is null and the track uses the link on that single. No published tracklist, so `tracklistComplete` is false.
- **iconic-by-mistake:** Spotify's album page shows three entries: the song, a second entry with the identical title, and the instrumental. The second entry was left out because its role is unclear, so `tracklistComplete` is false and the instrumental is numbered 2.
- **see-u-tonight:** the song belongs to Kylie Cantrall's EP, so the album has no Spotify URL and `tracklistComplete` is false. The report that Yunah and Minju feature on it comes from Wikipedia only, so no `memberSlugs` were set.
- **jellyous-feat-sophie-powers:** day 1 August comes from Spotify only; the press and Wikipedia say "August".
- **topping and toki-yo-tomare:** the 11 August pre-release date and the 1/3 September dates come from Wikipedia and Japanese press, not from an official page.
- **Almond Chocolate:** no official MV link was found on the official channel (only a "Special Film" on HYBE LABELS, which is not an MV), so `youtubeUrl` is null.
- **ALL FOR YOU title and type:** Spotify names the release "ALL FOR YOU, 2027"; Wikipedia calls it a promotional single. The title was shortened.
- **Secret Quest:** called an OST single (Pokemon Horizons ending theme) by Wikipedia; Spotify's title is "Pokemon | Secret Quest (Original Soundtrack)". The Korean broadcast title of the anime was not confirmed.
- **Member credits per track:** no official credit page was found, so no `memberSlugs` anywhere.
- The BELIFT LAB pages do not print release dates or full tracklists as text; counts ("four-track", "five tracks") were matched against Spotify and Wikipedia.

## Left out on purpose

Remix, sped-up, slowed, holiday-remix and instrumental-only releases (Super Real Me (Sped Up), Magnetic (Remixes), Cherish (My Love) (Remixes), Do the Dance (Remixes), NOT CUTE ANYMORE (Holiday Remixes), You're Under Arrest (Remixes) and the Korean-title remixes), plus the Kylie Cantrall "See U Tonight (Remix)" single. They are alternate versions of listed songs. Appearances only on other artists' releases beyond the ones above were not searched for.

## Title styling

Official styling is capitalised on the BELIFT LAB pages (SUPER REAL ME, I'LL LIKE YOU, MAMIHLAPINATAPAI, BREAK EVEN). Album titles keep title case for readability; track titles follow the official or Spotify spelling (little monster, jellyous, paw, paw!, NOT CUTE ANYMORE).
