# About: sources

Research for `data/content/about.json` (imported by `scripts/content/about.ts`). Checked on 2026-11-30.

## What the page reads

- `pages` row `about`: `title` (hero heading) and `body_md` (the article above the cards). New rows are drafts.
- `site_settings.social_links`: the "Official links" grid (label and URL).
- `site_settings.fandom`: `name`, `name_native`, `debut_date` (the Debut and Fandom cards). `color` is not written.
- The timeline on the page is built from the `albums` and `events` tables (music and schedule data), not from this file. So the milestones of kind `release` and `tour` stay in the JSON as a sourced record but are left out of `body_md`; origin, debut, fandom and award milestones go into the body under "Milestones".
- The Members card counts published `members` rows; nothing to import for it.

## Sources used

| Source                                                                                                                                                                                                                            | Used for                                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| https://beliftlab.com/artist/profile/Illit                                                                                                                                                                                        | Debut date 2024-03-25, the five members, the outbound official links (YouTube, Instagram, two X accounts, Weverse link)           |
| https://weverse.io/illit                                                                                                                                                                                                          | Official community; its "Connect with ILLIT" block lists YouTube, Instagram, X (official and members), TikTok, Japan X and others |
| https://weverse.io/illit/notice/22094                                                                                                                                                                                             | Official notice: fan club name GLLIT, its meaning (from "glitter"), membership opening on 2024-09-05; states no colour            |
| https://soompi.com/article/1685400wpp/illit-announces-new-official-fan-club-name                                                                                                                                                  | Announcement date 2024-09-01                                                                                                      |
| https://weverse.io/illit/artist/1-148933312                                                                                                                                                                                       | Official member post that uses the Korean spelling 글릿                                                                           |
| https://www.koreajoongangdaily.com/entertainment/hybes-latest-girl-group-ill-it-to-release-debut-album-on-march-25/12451906                                                                                                       | Debut on March 25 as an EP, BELIFT LAB under HYBE, five members (published 2024-02-21)                                            |
| https://www.koreajoongangdaily.com/entertainment/r-u-next-winners-form-girl-group-ill-it-ahead-of-debut/11253682                                                                                                                  | R U Next? finale, name reveal, how the line-up was chosen, name reading (published 2023-09-03)                                    |
| https://www.koreaherald.com/article/3138298                                                                                                                                                                                       | R U Next? on JTBC, BELIFT LAB, premiere June 30 (published 2023-06-01)                                                            |
| https://www.allkpop.com/video/2023/06/hybe-labels-x-belift-lab-survival-program-r-u-next-unveils-profile-films-of-its-22-contestants                                                                                              | 22 contestants (read from the page title in search results only)                                                                  |
| https://www.koreatimes.co.kr/www/art/2024/11/398_386906.html                                                                                                                                                                      | MAMA 2024: Best New Female Artist, Dolby Theatre, Los Angeles                                                                     |
| https://www.mydaily.co.kr/page/view/2024113020025433563                                                                                                                                                                           | Melon Music Awards 2024, 2024-11-30, Inspire Arena Incheon, new artist prize                                                      |
| https://www.soompi.com/article/1704940wpp/newjeans-txt-le-sserafim-and-illit-win-at-the-66th-japan-record-awards and https://www.allkpop.com/article/2024/11/illit-wins-rookie-of-the-year-award-in-japan-ahead-of-official-debut | 66th Japan Record Awards New Artist Award; winners announced 2024-11-21, ceremony 2024-12-30                                      |
| https://www.oricon.co.jp/news/2362744/full/ and https://soompi.com/article/1713809wpp/winners-of-2025-golden-disc-awards-day-1                                                                                                    | 39th Golden Disc Awards, 2025-01-04, Fukuoka: rookie prize (shared with TWS) and digital song bonsang                             |
| https://www.oricon.co.jp/news/2368347/full/ and https://billboard-japan.com/special/detail/4799                                                                                                                                   | Almond Chocolate: first Japanese original song, Japan 1st Digital Single, released 2025-02-14                                     |
| https://www.starnewskorea.com/foreign/starViewEng.html?no=2025032516356942472                                                                                                                                                     | GLITTER DAY: first fan concert, Olympic Hall Seoul, June 7-8 2025, announced 2025-03-25                                           |
| https://www.starnewskorea.com/en/music/2026/01/22/2026012214520886780 and https://www.allkpop.com/article/2026/01/illit-announces-first-ever-world-tour-kicking-off-in-seoul                                                      | First tour PRESS START: announced 2026-01-22, Seoul March 14-15 at TicketLink Live Arena                                          |
| https://www.koreatimes.co.kr/entertainment/k-pop/20261026/illit-does-math-on-one-sided-love-in-5th-ep-break-even                                                                                                                  | Fifth EP Break Even, released 2026-10-26, lead single "You're Under Arrest"                                                       |

## Official links: how each was checked

| Label                 | URL                                                    | Check                                                                                                                                                     |
| --------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BELIFT LAB (official) | https://beliftlab.com/artist/profile/Illit             | Page fetched                                                                                                                                              |
| YouTube               | https://www.youtube.com/@ILLIT_official                | Linked from the BELIFT LAB page and Weverse; page title "ILLIT - YouTube"                                                                                 |
| Instagram             | https://www.instagram.com/ILLIT_official/              | Page fetched: "ILLIT 아일릿", verified badge; linked from both official pages                                                                             |
| X (official)          | https://x.com/ILLIT_official                           | Named the official X account in the Weverse block; also on the BELIFT LAB page. x.com refused automated fetches (HTTP 402)                                |
| X (members)           | https://x.com/ILLIT_twt                                | Named the member X account in the Weverse block; also on the BELIFT LAB page. Same fetch limit                                                            |
| Weverse               | https://weverse.io/illit                               | Page fetched                                                                                                                                              |
| Spotify               | https://open.spotify.com/artist/36cgvBn0aadzOijnjjwqMN | Page fetched, title "Listen to ILLIT Songs"; same ID as the kworb.net chart page. Neither official page links to Spotify, so it is matched by name and ID |

## Not found, not verified, or left out

- Fandom colour: no official source states one (the Weverse notice does not). `fandom.color` is not set and keeps the site's existing value.
- Group name meaning: only press reports of the R U Next? finale describe it (blend of "I'll" and "it"). The JSON labels it as press-reported, not as an official statement.
- Left out for lack of a second checked source: TikTok (https://www.tiktok.com/@illit_official) and the Japan X account (https://x.com/ILLITjpofficial). Both appear in the official Weverse block but the pages could not be read. Facebook, Weibo, Bilibili and Douyin are also listed there and were not added.
- Not added to the timeline because no fetched page confirmed them: the 2025 iHeartRadio Music Awards and 2025 Melon Music Awards wins (named on Wikipedia only), and the other releases and tour stops (those belong to the discography and events data).
- R U Next? finale date: JoongAng Daily ("wrapped up on Saturday", so Sept 2) and Wikipedia (Sept 1) give different days in 2023, so the entry uses the month only.
- Seoul tour dates: Starnews and allKpop say March 14-15, one Korea Herald report says March 13-14. The entry uses the announcement report (March 14-15).
- The Spotify, Korean-language and Japanese-language searches turned up no other official source for the fandom colour.
- Page fetches that failed: news.jtbc.co.kr, biz.chosun.com, m.entertain.naver.com (blocked for the fetch tool), Billboard (redirect), koreaherald.com/article/10907399 (404), allkpop 2024/09 fandom article (403).
- Member health or hiatus news appeared in search results and was deliberately not used.

## Second review (2026-12-01)

Independent editor pass on `data/content/about.json`. Every source was opened again unless noted. Checked: 12 timeline entries, 7 official links, 5 group basics, the fandom entry and the page copy.

Confirmed unchanged:

- Debut 2024-03-25, five members, BELIFT LAB under HYBE (BELIFT LAB profile page source, JoongAng Daily 2024-02-21, en/ja/ko Wikipedia).
- R U Next? premiere 2023-06-30 on JTBC, 10 episodes (Korea Herald); finale in September 2023 with the name shown (JoongAng Daily 2023-09-03; the finale day differs between sources, so the month only).
- GLLIT: Korean spelling 글릿 (member posts on Weverse), meaning from "glitter", announced 2024-09-01 (Soompi, same day). The Weverse notice itself shows no date, only the membership opening on 2024-09-05; search results agree on 1 September. No colour is stated anywhere official.
- MAMA 2024 Best New Female Artist, Dolby Theatre, Los Angeles (Korea Times, 22 Nov 2024). en Wikipedia says "Best New Artist"; ko Wikipedia says "Best New Female Artist".
- Melon Music Awards 2024, new artist prize (올해의 신인상), 2024-11-30, Inspire Arena Incheon (My Daily).
- 66th Japan Record Awards New Artist Award for "Magnetic": winners announced 2024-11-21, ceremony 2024-12-30 (Soompi).
- 39th Golden Disc Awards, 2025-01-04, PayPay Dome, Fukuoka: rookie award (shared with TWS) and digital song bonsang (Soompi, Oricon).
- "Almond Chocolate", released 2025-02-14, first Japanese original song, film tie-in (Billboard Japan, Oricon).
- GLITTER DAY announced 2025-03-25; Seoul Olympic Hall June 7-8, then Yokohama and Osaka (Starnews Korea).
- PRESS START announced 2026-01-22, Seoul TicketLink Live Arena March 14-15 (Starnews Korea).
- Break Even, fifth EP, 2026-10-26, lead single "You're Under Arrest" (Korea Times 2026-10-26; en Wikipedia agrees).
- Spotify artist ID: the same ID is the Spotify artist ID in Wikidata (P1902) for the group.

### Corrections

| Item                                                               | Old -> new                                                                                                                                       | Why                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `group.nameMeaning`                                                | "no separate official page stating it was found" -> BELIFT LAB profile text ("I will" plus "It") as main source; press reading kept as secondary | The official profile does state the meaning (page source read). The first pass was wrong.                                                                                                                                                                                           |
| Page section "Where the group came from", second paragraph         | press reading "I'll" + "it" -> BELIFT LAB's explanation; official page added to its sources                                                      | Same.                                                                                                                                                                                                                                                                               |
| Official link labels "X (official)" and "X (members)"              | -> "X (@ILLIT_official)" and "X (@ILLIT_twt)"                                                                                                    | The BELIFT LAB page labels @ILLIT_twt "X Artist" and @ILLIT_official "X member", while Soompi and kbizoom call @ILLIT_official the group account and @ILLIT_twt the members' account. Both handles are on the official page; labels by handle make no claim the sources contradict. |
| `verifiedVia` texts (YouTube, Instagram, Weverse, Spotify, both X) | rewritten                                                                                                                                        | They described fetches that could not be reproduced (an Instagram "Verified" badge, a Weverse "Connect with ILLIT" block). They now state only what was checked.                                                                                                                    |
| Timeline Melon Music Awards summary                                | removed "accepting by video"; added "shared with TWS"                                                                                            | The acceptance detail adds nothing and can invite speculation; the shared prize is in the source.                                                                                                                                                                                   |
| Timeline PRESS START summary                                       | "with stops in Japan and Hong Kong later in 2026" -> "announced January 22, 2026 as a tour of seven cities in Korea, Japan and Hong Kong"        | The announcement is the sourced fact; later stops were not re-verified and the Tokyo dates differ between sources.                                                                                                                                                                  |
| Timeline "R U Next? premieres"                                     | en Wikipedia R U Next? added to its sources                                                                                                      | The "22 contestants" figure is on that page; the Korea Herald page does not state it and the allKpop page returned 403.                                                                                                                                                             |

### Claims removed

- "accepting by video" (Melon Music Awards entry): sourced but unneeded.
- "stops in Japan and Hong Kong later in 2026" (tour entry): replaced by the announcement wording.

### Still only weakly sourced (kept)

- 22 contestants: en Wikipedia plus an allKpop page title (page returned 403).
- X accounts: x.com cannot be fetched; both handles are on the BELIFT LAB page and reported by Soompi and kbizoom.
- Spotify page: matched by Wikidata ID; not linked from the BELIFT LAB page.
- Weverse community: a JavaScript app that the fetch tool cannot render; linked from the BELIFT LAB page.
- Japan Record Awards date split: Soompi only (allKpop returned 403).
- Golden Disc digital song bonsang: one of several winners; the copy does not claim it was won alone.

Not added: the 2025 iHeartRadio and Melon Music Awards entries (not verified here), TikTok and the Japan X account, and any member health or hiatus news.

Hold back from publishing: none.
