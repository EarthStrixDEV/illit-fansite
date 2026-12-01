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

Album titles follow the official and Spotify casing (SUPER REAL ME, I'LL LIKE YOU, NOT CUTE ANYMORE, MAMIHLAPINATAPAI, BREAK EVEN, bomb), changed in the second review. Track titles follow the official or Spotify spelling (little monster, jellyous, paw, paw!). Korean-version tracks use "(Korean Ver.)" like their album title, where Spotify writes " - Korean Ver.".

## Second review (2026-12-01)

Independent re-check of all 22 releases and 51 tracks. Method: every Spotify album and track URL (69) and every YouTube URL (23) was opened through its oEmbed (name matched; YouTube authors are HYBE LABELS or "ILLIT - Topic"), every album and track page was read for `music:*` tags (track number, duration, release date, artists), the seven BELIFT LAB pages and the Wikipedia discography (en) were re-read, and the dated claims were re-checked against Oricon, Billboard JAPAN, THE FIRST TIMES, Sports Khan, Korea Herald, Korea Times, Korea JoongAng Daily and GMA News. Result: all 22 releases exist and none is a remix or instrumental-only item; all 51 durations, all album types, all title tracks and all 69 Spotify URLs are correct; all 23 YouTube links are the right song on an official channel.

### Corrections

- Album titles SUPER REAL ME, I'LL LIKE YOU, NOT CUTE ANYMORE, MAMIHLAPINATAPAI, BREAK EVEN: title case -> official capitals (BELIFT LAB and Spotify both print them in capitals). Revert if the owner prefers readable case; the seeded mock rows used title case.
- baby-its-both title: "Baby It's Both (Tick-Tack English Ver.)" -> "Baby It's Both (Tick-Tack English Ver.) (Feat. Ava Max)" (the Spotify album title; the track row already had it).
- secret-quest title and description: "Pokemon" -> "Pokémon" (Spotify spelling); the description now says the song is the ending theme of the Korean-language broadcast (kpopjuice: "Korean version TV anime"), not of the series in general. Source added: kpopjuice.
- all-for-you title: "ALL FOR YOU" -> "ALL FOR YOU, 2027" (Spotify album title); the description now names the Korean title and the sponsor (Megastudy's 2027 MegaPass campaign, from Sports Khan).
- swingin-magic description: "second part of the anime" -> "season 2" (Sports Khan 2026-09-21 and 2026-09-04: Bubee was the opening of season 1, Swingin' Magic is the opening of season 2). Source added: Sports Khan 2026-09-04.
- jellyous-feat-sophie-powers description: "August 2025" -> "1 August 2025" (mxdwn press piece dated 2025-08-01; Daum: "released on Friday", and 1 August 2025 was a Friday; Spotify 2025-08-01). The date in the JSON did not change. Source added: mxdwn.
- see-u-tonight: `memberSlugs` ["yunah","minju"] added to the track. Belift Lab's own announcement, relayed by Korea Herald (2025-05-02) and Korea Times/Yonhap (2025-05-02), names Yunah and Minju as the members featured; Wikipedia says the same. Both articles added as sources, description reworded.
- i-got-your-back description: now says the streaming release (Spotify) holds two songs and the CD of 29 July holds three. The tracklist in the JSON is the CD tracklist (Billboard JAPAN product page: 1 title song, 2 Sunday Morning, 3 title song Korean Ver.), so it stays at three tracks. Track 3 has no number in the Spotify album (its link goes to the separate Korean single, released 2026-08-17 KST, track 1 there). Wikipedia added as a source.
- topping: source added for the 11 August pre-release date (mdpr.jp 2025-08-11: digital pre-release of Topping from 11 August, ahead of the 1 September single). Spotify shows 08-10 because it uses a US date.

### Removed

None. Nothing that was found could not be confirmed.

### Checked and left as is

- Dates: Spotify's US-time date is one day earlier than the local one for midnight Japanese or Korean releases (Almond Chocolate 02-13 vs 02-14, Topping 08-10 vs 08-11, Toki Yo Tomare 08-31 vs 09-01, Bubee 04-05 vs 04-06, I Got Your Back (Korean Ver.) 08-16 vs 08-17); the local dates are confirmed by BELIFT LAB /13, mdpr, Oricon (2025-07-14: digital 1 September, CD 3 September; 2026-07: digital 26 July at 8 pm JST, CD 29 July), Sports Khan, Korea Herald ("Monday") and JoongAng Daily (17 August). Sunday Morning (13 January 2026) is dated by THE FIRST TIMES ("Japan 2nd digital single"), Iconic by Mistake (12 June 2026, 1 pm) by Korea Times and Oricon.
- Collabs: Spotify credits ILLIT on See U Tonight ("Kylie Cantrall, ILLIT"), Iconic by Mistake ("LE SSERAFIM, ILLIT, KATSEYE"), Baby It's Both ("ILLIT, Ava Max"), jellyous (Feat. Sophie Powers) and I Got Your Back ("ILLIT, HANA"). The Iconic by Mistake title keeps the group names in brackets and the See U Tonight title keeps the artists, to show whose release it is.
- Bubee is the "third Japanese digital single" (Sports Khan, quoting BELIFT LAB); Sunday Morning the second (THE FIRST TIMES). The Wikipedia Illit page also calls Sunday Morning the "second Japanese single"; the descriptions avoid ordinals except the Bubee one, which has a direct source.
- Official BELIFT LAB pages list 'little monster MV' as "Brand Film (little monster MV)"; the YouTube link used (HYBE LABELS, "'bomb' Brand Film (little monster MV)") is that official video.

### Still weakly sourced

- almond-chocolate-korean-ver and the Japanese release dates: no first-party page prints the dates; they rest on Japanese and Korean press plus Spotify.
- sunday-morning: no standalone Spotify album, no tracklist page; `tracklistComplete` stays false, release `spotifyUrl` null.
- iconic-by-mistake: Spotify shows three entries (song, a second entry with the same title and the same length 178 s, instrumental). The duplicate is left out and the instrumental is numbered 2 (Spotify: 3), so `tracklistComplete` stays false. The Spotify album page is filed under LE SSERAFIM as main artist.
- see-u-tonight: album `spotifyUrl` null (the song sits on Kylie Cantrall's EP B.O.Y., where it is track 2, JSON track number 1 is for this single-song entry); `tracklistComplete` false.
- all-for-you: the allkpop link could not be opened in this review (Cloudflare block); the Sports Khan page and Spotify cover the date and the campaign. Wikipedia lists the song as "All for You" (promotional single), Spotify as "ALL FOR YOU, 2027".
- almond-chocolate: no official MV on HYBE LABELS found (only a Special Film on 14 February 2025), so no YouTube link; Wikipedia lists an MV by DQM, but no link was confirmed.
- Duplicate or sibling rows on Spotify that were not imported: a second "Swingin' Magic" song entry and the remix, sped-up and holiday versions.

Hold back from publishing: none. Every release is verified; the only ones with a thinner trail (sunday-morning, iconic-by-mistake, see-u-tonight) are flagged by `tracklistComplete: false` and a null album link, which the public page can show as partial lists.
