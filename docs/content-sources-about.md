# About: sources

Research for `data/content/about.json` (imported by `scripts/content/about.ts`). Checked on 2026-11-30.

## What the page reads

- `pages` row `about`: `title` (hero heading) and `body_md` (the article above the cards). New rows are drafts.
- `site_settings.social_links`: the "Official links" grid (label and URL).
- `site_settings.fandom`: `name`, `name_native`, `debut_date` (the Debut and Fandom cards). `color` is not written.
- The timeline on the page is built from the `albums` and `events` tables (music and schedule data), not from this file. So the milestones of kind `release` and `tour` stay in the JSON as a sourced record but are left out of `body_md`; origin, debut, fandom and award milestones go into the body under "Milestones".
- The Members card counts published `members` rows; nothing to import for it.

## Sources used

| Source | Used for |
| --- | --- |
| https://beliftlab.com/artist/profile/Illit | Debut date 2024-03-25, the five members, the outbound official links (YouTube, Instagram, two X accounts, Weverse link) |
| https://weverse.io/illit | Official community; its "Connect with ILLIT" block lists YouTube, Instagram, X (official and members), TikTok, Japan X and others |
| https://weverse.io/illit/notice/22094 | Official notice: fan club name GLLIT, its meaning (from "glitter"), membership opening on 2024-09-05; states no colour |
| https://soompi.com/article/1685400wpp/illit-announces-new-official-fan-club-name | Announcement date 2024-09-01 |
| https://weverse.io/illit/artist/1-148933312 | Official member post that uses the Korean spelling 글릿 |
| https://www.koreajoongangdaily.com/entertainment/hybes-latest-girl-group-ill-it-to-release-debut-album-on-march-25/12451906 | Debut on March 25 as an EP, BELIFT LAB under HYBE, five members (published 2024-02-21) |
| https://www.koreajoongangdaily.com/entertainment/r-u-next-winners-form-girl-group-ill-it-ahead-of-debut/11253682 | R U Next? finale, name reveal, how the line-up was chosen, name reading (published 2023-09-03) |
| https://www.koreaherald.com/article/3138298 | R U Next? on JTBC, BELIFT LAB, premiere June 30 (published 2023-06-01) |
| https://www.allkpop.com/video/2023/06/hybe-labels-x-belift-lab-survival-program-r-u-next-unveils-profile-films-of-its-22-contestants | 22 contestants (read from the page title in search results only) |
| https://www.koreatimes.co.kr/www/art/2024/11/398_386906.html | MAMA 2024: Best New Female Artist, Dolby Theatre, Los Angeles |
| https://www.mydaily.co.kr/page/view/2024113020025433563 | Melon Music Awards 2024, 2024-11-30, Inspire Arena Incheon, new artist prize |
| https://www.soompi.com/article/1704940wpp/newjeans-txt-le-sserafim-and-illit-win-at-the-66th-japan-record-awards and https://www.allkpop.com/article/2024/11/illit-wins-rookie-of-the-year-award-in-japan-ahead-of-official-debut | 66th Japan Record Awards New Artist Award; winners announced 2024-11-21, ceremony 2024-12-30 |
| https://www.oricon.co.jp/news/2362744/full/ and https://soompi.com/article/1713809wpp/winners-of-2025-golden-disc-awards-day-1 | 39th Golden Disc Awards, 2025-01-04, Fukuoka: rookie prize (shared with TWS) and digital song bonsang |
| https://www.oricon.co.jp/news/2368347/full/ and https://billboard-japan.com/special/detail/4799 | Almond Chocolate: first Japanese original song, Japan 1st Digital Single, released 2025-02-14 |
| https://www.starnewskorea.com/foreign/starViewEng.html?no=2025032516356942472 | GLITTER DAY: first fan concert, Olympic Hall Seoul, June 7-8 2025, announced 2025-03-25 |
| https://www.starnewskorea.com/en/music/2026/01/22/2026012214520886780 and https://www.allkpop.com/article/2026/01/illit-announces-first-ever-world-tour-kicking-off-in-seoul | First tour PRESS START: announced 2026-01-22, Seoul March 14-15 at TicketLink Live Arena |
| https://www.koreatimes.co.kr/entertainment/k-pop/20261026/illit-does-math-on-one-sided-love-in-5th-ep-break-even | Fifth EP Break Even, released 2026-10-26, lead single "You're Under Arrest" |

## Official links: how each was checked

| Label | URL | Check |
| --- | --- | --- |
| BELIFT LAB (official) | https://beliftlab.com/artist/profile/Illit | Page fetched |
| YouTube | https://www.youtube.com/@ILLIT_official | Linked from the BELIFT LAB page and Weverse; page title "ILLIT - YouTube" |
| Instagram | https://www.instagram.com/ILLIT_official/ | Page fetched: "ILLIT 아일릿", verified badge; linked from both official pages |
| X (official) | https://x.com/ILLIT_official | Named the official X account in the Weverse block; also on the BELIFT LAB page. x.com refused automated fetches (HTTP 402) |
| X (members) | https://x.com/ILLIT_twt | Named the member X account in the Weverse block; also on the BELIFT LAB page. Same fetch limit |
| Weverse | https://weverse.io/illit | Page fetched |
| Spotify | https://open.spotify.com/artist/36cgvBn0aadzOijnjjwqMN | Page fetched, title "Listen to ILLIT Songs"; same ID as the kworb.net chart page. Neither official page links to Spotify, so it is matched by name and ID |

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
