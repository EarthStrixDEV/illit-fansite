# Content sources: events

Research date: 2026-11-30 (clock of the research machine). `data/content/events.json` has 40 rows: 13 concert and tour stops, 4 showcases, 7 festivals, 13 broadcast appearances and 3 awards shows (type other).
Past and upcoming are decided by the date: at the research date the upcoming rows are the Chiba encore (Dec 23, 24, 26, 27), Pokapoka (Dec 1), the 2026 FNS Music Festival (Dec 2) and the 77th Kohaku (Dec 31); `CDTV Live! Live!` (Nov 30, 19:00 JST) had just aired.

## How the sources were read

- "Page read" means the page was opened and the values were read from its text.
- "Search result" means a web search result (title and summary) named the value, but the page itself could not be opened (HTTP 403 or blocked host). These are marked below and an editor should check them before publishing.
- Rows with no start time use the date only, and the importer then assumes 18:00 local time. That time is a placeholder, not a published time. The `notes` field of each row says whether the time is confirmed. (The `events` table has no notes column, so `notes` stays in the JSON for editors and is not imported.)
- No cancelled or postponed event was found, so every `isCancelled` is `false`.

## Official sources (best quality)

| URL                                                               | Used for                                                                                                                                              |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| https://illit-official.jp/news/45f3fab57f90                       | Encore in Japan: Chiba dates, doors and start times, prices, ticket page link (page read)                                                             |
| https://illit-official.jp/ticket/d6d185cff566/175106175f07        | Ticket application page for the Chiba encore (link taken from the page above)                                                                         |
| https://weverse.io/illit/notice/37977                             | Global fan-club presale for the Chiba encore: same dates and times (page read)                                                                        |
| https://prtimes.jp/main/html/rd/p/000000726.000045862.html        | HYBE JAPAN release of July 27, 2026: encore in Incheon (Oct 17 to 18) and Chiba (page read)                                                           |
| https://prtimes.jp/main/html/rd/p/000000730.000045862.html        | HYBE JAPAN release of July 31, 2026: Chiba times (page read)                                                                                          |
| https://illit-official.jp/schedule                                | Official Japan schedule list (page read)                                                                                                              |
| https://illit-official.jp/schedule/ec7c4134bc63                   | 77th Kohaku: Dec 31, 19:20, NHK General (page read)                                                                                                   |
| https://illit-official.jp/schedule/aa2750183efe                   | Pokapoka: Dec 1, 11:47 to 13:50 (page read)                                                                                                           |
| https://illit-official.jp/schedule/ea6cee70a0e6                   | CDTV Live! Live!: Nov 30, from 19:00 (page read)                                                                                                      |
| https://illit-official.jp/schedule/6481865dba32                   | Best Artist 2026: Nov 28, part 2 19:00 to 22:54 (page read)                                                                                           |
| https://weverse.io/illit/notice/17875?hl=ko                       | Debut showcase: Mar 25, 2024, 21:00 KST, Blue Square Mastercard Hall (page read)                                                                      |
| https://weverse.io/illit/notice/26641                             | GLITTER DAY IN JAPAN: Yokohama and Osaka dates, venues, doors and start times (page read)                                                             |
| https://weverse.io/illit/notice/31539                             | GLITTER DAY ENCORE: Nov 8 to 9, 2025, Olympic Hall (page read; the notice gives only the opening hours of the fan booth, not the show start)          |
| https://world.nol.com/en/ticket/places/25000301/products/25004131 | Official ticket page of GLITTER DAY IN SEOUL: June 7 to 8, 2025, Olympic Hall (page read)                                                             |
| https://hcp-hybecinefest2026.jp/                                  | Read to check whether the HYBE CHEERING PARTY cinema screenings are an ILLIT activity: they are a multi-artist screening, so they are not in the file |

## Reputable reports (page read)

| URL                                                                                                                                               | Used for                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| https://www.thefirsttimes.jp/?p=754611                                                                                                            | First tour, Japan leg: dates and venues (Jan 22, 2026)                                                                                                     |
| https://www.thefirsttimes.jp/?p=779303                                                                                                            | First tour: Seoul and Japan dates (Mar 16, 2026)                                                                                                           |
| https://www.soompi.com/article/1814078wpp/illit-announces-stops-for-press-start♥︎-tour-in-asia                                                     | Tour announcement: Seoul Mar 14 to 15, Ticketlink Live Arena, and the list of cities                                                                       |
| https://sports.khan.co.kr/en/article/202608250603007                                                                                              | Tour finished in Hong Kong, Aug 22 to 23, AsiaWorld-Expo Hall 10, 15 shows in 7 cities                                                                     |
| https://www.cineplay.co.kr/en-us/articles/28211                                                                                                   | Hong Kong second date added after a sell-out (the same article lists Japan dates that do not match the official ones, so only its Hong Kong data was used) |
| https://sports.khan.co.kr/en/article/202607271914007                                                                                              | Encore announcement: Incheon Inspire Arena Oct 17 to 18, Chiba                                                                                             |
| https://sports.khan.co.kr/en/article/202610200650007                                                                                              | Report dated Oct 20, 2026 that the Incheon encore took place                                                                                               |
| https://otakukart.com/illit-triumphs-in-seoul-tour-opener-with-new-era-mamihlapinatapai-announced-for-april-30/                                   | Seoul concert dates and venue confirmed (no showcase for MAMIHLAPINATAPAI was described)                                                                   |
| https://kpopofficial.com/schedule/illit/                                                                                                          | Cross-check of the nine tour stops, including Nagoya as the city of the Aichi venue (aggregator, not used as a primary source)                             |
| https://www.cdjournal.com/main/news/-/110436                                                                                                      | Rakuten GirlsAward 2024 S/S: May 3, 2024, National Yoyogi Gymnasium                                                                                        |
| https://www.soompi.com/article/1649037wpp/kcon-japan-2024-announces-1st-lineup                                                                    | KCON JAPAN 2024: ILLIT on May 12 at ZOZO Marine Stadium                                                                                                    |
| https://www.oricon.co.jp/news/2332938/full/                                                                                                       | THE MUSIC DAY 2024: July 6, programme times, ILLIT in the first 25 performers (page text was partly garbled)                                               |
| https://www.starnewskorea.com/stview.php?no=2024071010370395123                                                                                   | 2024 SBS Gayo Daejeon Summer: July 21, Inspire Arena, ILLIT among 20 acts                                                                                  |
| https://mdpr.jp/k-enta/4399000                                                                                                                    | SBS Inkigayo Live in Tokyo 2024: Oct 12, Saitama Super Arena                                                                                               |
| https://www.koreatimes.co.kr/www/art/2024/11/398_386906.html                                                                                      | 2024 MAMA Awards in Los Angeles: Dolby Theatre; ILLIT won Best New Female Artist (the page does not print the date)                                        |
| https://nlab.itmedia.co.jp/nl/articles/2412/31/news076.html                                                                                       | 75th Kohaku (Dec 31, 2024): ILLIT appeared and opened the show                                                                                             |
| https://magazine.weverse.io/article/view/1509?lang=en                                                                                             | 2025 Weverse Con Festival: May 31 and June 1, ILLIT in the BoA tribute (the page does not name the venue or ILLIT's day)                                   |
| https://www.koreajoongangdaily.com/entertainment/illit-celebrates-third-ep-release-with-showcase-at-yes24-live-hall-in-seoul-in-pictures/12384210 | bomb showcase: June 16, 2025, Yes24 Live Hall                                                                                                              |
| https://www.thefirsttimes.jp/?p=678628                                                                                                            | Japan 1st single showcase: Sept 1, 2025, TFT Hall                                                                                                          |
| https://osen.co.kr/article/G1112657392                                                                                                            | ROCK IN JAPAN FESTIVAL 2025: Sept 14, GRASS STAGE (the page does not name the park)                                                                        |
| https://sports.khan.co.kr/en/article/202512110853157                                                                                              | 2025 FNS Music Festival: Dec 10, 2025, ILLIT opened the show                                                                                               |
| https://www.thefirsttimes.jp/?p=733855                                                                                                            | CDTV Live! Live! Christmas LOVE SONG Fes.: Dec 15, 2025, 18:30 to 21:54                                                                                    |
| https://www.thefirsttimes.jp/?p=742890                                                                                                            | ILLIT performed at the 2025 SBS Gayo Daejeon (the page does not give the date or venue)                                                                    |
| https://sports.khan.co.kr/article/202511142002003                                                                                                 | 76th Kohaku lineup, second year in a row (Nov 14, 2025)                                                                                                    |
| https://sports.khan.co.kr/en/article/202611131417007                                                                                              | 77th Kohaku lineup, third year in a row (Nov 13, 2026)                                                                                                     |
| https://www.soompi.com/article/1824336wpp/2026-weverse-con-festival-announces-first-lineup                                                        | 2026 Weverse Con Festival: June 6 to 7, KSPO DOME and 88 Lawn Field, ILLIT in the first lineup (the page does not give ILLIT's day)                        |
| https://www.soompi.com/article/1828181wpp/kcon-la-2026-announces-lineup                                                                           | KCON LA 2026: ILLIT on Day 2, Aug 15 (stage not stated)                                                                                                    |
| https://www.cjenm.com/en/news/kcon-la-2026-to-bring-diverse-klifestyle-experiences-to-cryptocom-arena--los-angeles-convention-center-aug-1416/    | KCON LA 2026 dates and venues, Aug 14 to 16 (this page does not mention ILLIT)                                                                             |
| https://www.khan.co.kr/en/article/202610262000107                                                                                                 | BREAK EVEN showcase: Oct 26, 2026, Blue Square, Woori WON Banking Hall                                                                                     |
| https://www.koreatimes.co.kr/entertainment/k-pop/20261014/mma2026-brings-26-k-pop-acts-to-gocheok-dome-for-2-night-spectacle                      | MMA2026: Nov 14 to 15, Gocheok Sky Dome, ILLIT on the second night                                                                                         |
| https://sports.khan.co.kr/en/article/202610130901007                                                                                              | 2026 MAMA Awards: Nov 20 to 21, Kyocera Dome Osaka, ILLIT on the first night                                                                               |
| https://www.koreaherald.com/article/10924001                                                                                                      | 2026 FNS Music Festival: first night, Dec 2, Fuji TV                                                                                                       |
| https://en.wikipedia.org/wiki/Illit                                                                                                               | Reference list used to find candidates and the date of the Los Angeles MAMA ceremony (Nov 21, 2024); each value used was checked against another page      |

## Taken from search results only (page could not be opened)

These rows rest on a search result that names the value; check them against the original before publishing.

- `2024 Weverse Con Festival` (June 15, Inspire Arena): https://mb.com.ph/2024/6/16/first-day-of-2024-weverse-con-festival-held-in-south-korea (HTTP 403). ILLIT is named on the reported day-one Inspire Arena bill; the festival ran June 15 to 16.
- `2025 SBS Gayo Daejeon` (Dec 25, 2025, Inspire Arena): the date and venue come from Korean press results and from the aespa Weverse notice for the same event (https://weverse.io/aespa/notice/32563). The ILLIT performance itself is read on the source page above.
- `ROCK IN JAPAN FESTIVAL 2025` venue (Soga Sports Park, Chiba): from search results and the Wikipedia reference; the cited Osen page gives the date and stage.
- `ILLIT LIVE 'PRESS START' in TOKYO` July 26 show: confirmed by Japanese press reports of July 26 to 27, 2026 (https://www.daily.co.jp/gossip/2026/07/27/0020637576.shtml, search result) and by the thefirsttimes.jp page above.
- `GLITTER DAY` Seoul and the Press Start Seoul times: no start time was found.
- Aichi venue: the Japanese announcement writes it as the Aichi Arts Center large hall (the same as the Aichi Prefectural Art Theater Grand Hall); the city Nagoya comes from the kpopofficial.com listing.

## Looked for and not included

- Not verified, left out: Show! Music Core in Japan 2024 (June 29 to 30), K-Wave Concert Inkigayo in Incheon (June 2, 2024), Tencent Music Entertainment Awards (July 19, 2024), Ulsan Summer Festival (Aug 12, 2024), K World Dream Awards (Aug 22, 2024), Korea-Japan Festival (Sept 22, 2024), KCON Germany (Sept 28, 2024), K-pop World Festival (Oct 25, 2024), Music Bank Global Festival in Japan (Dec 14 to 15, 2024; the venue is Mizuho PayPay Dome Fukuoka per https://kstyle.com/article.ksn?articleNo=2244922, but the page read did not show ILLIT in the lineup), SBS Gayo Daejeon Winter (Dec 25, 2024), the 2025 Japan Record Awards and other Dec 2025 TV, university festivals in 2026. These appear on Wikipedia's ILLIT page or in search results but no page that I could open gave ILLIT's participation together with the date.
- Not found: fansign events and mini fan meetings (many exist but each is a small per-album event; none was added), a dedicated live event for the 2nd debut anniversary on March 25, 2026 (press covered the anniversary, no event), a SBS Gayo Daejeon 2026 or other year-end Korean show lineup that includes ILLIT (nothing confirmed at the research date), start times for most concerts and for all showcases except the debut one, official ticket links for past events (left `null` since the sales are over).
- The `release` event type is not used: releases belong to the discography file.
- Mock rows in `app/(public)/kit-schedule/sample-data.ts` were not copied. Some of its dates match real ones (Seoul Mar 14 to 15, Aichi, Osaka, Fukuoka, Hyogo, Tokyo, Hong Kong, and the 2025 GLITTER DAY stops), but each row in the JSON was sourced on its own; the sample's "Sample Music Show", "Sample Fan Meeting" and "Sample Festival 2028" are invented and were not used. The sample's Hong Kong date (Aug 22 only) and its Aichi, Osaka and Fukuoka venue names were replaced by the sourced values.

## Second review (2026-12-01)

An independent re-check of all 40 rows against the pages named below (pages read unless marked "search result"). Result: 22 confirmed unchanged, 15 corrected, 3 weak, 0 removed.

### Corrections

| Row                                                | What was wrong or weak                                                                                | Fix and source                                                                                                                                                                                                                |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2024 Weverse Con Festival (Jun 15)                 | Source page was blocked (403); only a search snippet                                                  | Official Weverse Magazine says ILLIT opened the Con at Inspire Arena on day one (https://magazine.weverse.io/article/view/1139?lang=en); Daum, 16 Jun 2024, agrees (https://v.daum.net/v/20240616184214415)                   |
| THE MUSIC DAY 2024                                 | The cited Oricon page was garbled, so 15:00 and ILLIT were not read                                   | https://www.thefirsttimes.jp/?p=449731 lists "07/06 15:00 to 22:54" and ILLIT ('Magnetic'); 15:00 is the programme start                                                                                                      |
| 2025 Weverse Con Festival                          | Listed both days as ILLIT shows; day and venue unconfirmed                                            | Now May 31 only, Inspire Arena, per https://www.hankyung.com/article/202506018752H (one article, so the row is also WEAK); Osen confirms the indoor BoA Tribute Stage without a day                                           |
| ROCK IN JAPAN FESTIVAL 2025                        | Cited page did not name the venue                                                                     | Source now https://anime.eiga.com/event/171585/ (Sep 14, Chiba City Soga Sports Park, ILLIT listed); Osen still gives the GRASS STAGE                                                                                         |
| 2025 SBS Gayo Daejeon                              | Cited page gave neither date nor venue                                                                | Source now https://www.topstarnews.net/news/articleView.html?idxno=15916332 (ILLIT in lineup, Dec 25, 2025, Inspire Arena); the aespa Weverse notice 32563 agrees                                                             |
| PRESS START in SEOUL                               | Source was a press list of stops, not an official page                                                | Source now the official NOL ticket page https://world.nol.com/en/ticket/places/26000075/products/26001049 (Mar 14 to 15, TicketLINK Live Arena); no start time is published                                                   |
| PRESS START in AICHI, OSAKA, FUKUOKA, HYOGO, TOKYO | Times missing; dates and venues came from a press article                                             | Official Weverse notice https://weverse.io/illit/notice/34015 gives every date, venue, doors and start time (JST); shows now carry the start times. Aichi Arts Center is at Higashi-ku, Nagoya (venue address, search result) |
| PRESS START in HONG KONG                           | Times missing                                                                                         | 19:00 on Aug 22 and 23, from https://thebeat.asia/hong-kong/the-list/events/illit-live-press-start-in-hong-kong and HK01 (both quote the AsiaWorld-Expo listing; the listing itself was seen in a search result only)         |
| PRESS START ENCORE in KOREA                        | Times missing                                                                                         | Official NOL page https://nol.yanolja.com/ticket/products/26012865: Inspire Arena, Oct 17 at 18:00, Oct 18 at 17:00 KST; sales ended                                                                                          |
| PRESS START ENCORE in JAPAN                        | `ticketUrl` was the GLLIT Membership (JP) presale application: login required, closed on Aug 16, 2026 | `ticketUrl` is now the official announcement page https://illit-official.jp/news/45f3fab57f90. Dates, doors and start times were re-read on the official site and Weverse notice 37977 and are correct                        |
| 2026 Weverse Con Festival                          | Listed both days; ILLIT was on day one only                                                           | Now Jun 6 only, 88 Lawn Field, per https://news.mtn.co.kr/news-detail/2026060623423166218 (ILLIT on the outdoor Weverse Park stage in the evening); Newsis and NOL agree on the days and venues                               |
| 2026 FNS Music Festival                            | No time                                                                                               | 18:30 JST programme start (first night, Dec 2, 18:30 to 23:18) from https://www.thefirsttimes.jp/?p=911588; ILLIT's own slot is not published                                                                                 |

Notes were also refreshed for MMA2026 (a Korea Daily report confirms ILLIT took part on Nov 15), the 2026 MAMA Awards (a Topstarnews report confirms ILLIT took part on Nov 20 to 21), the 76th Kohaku, and the other broadcast rows (the stated time is the programme start, not ILLIT's slot).

### Weak rows (kept in the file, reason in `notes`)

| Row                       | Why it is weak                                                                                                                                                                                                    |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2025 Weverse Con Festival | The day (May 31) rests on one press article; the official Weverse Magazine piece does not name the day                                                                                                            |
| KCON LA 2026              | The date (Aug 15, Day 2) is from the Soompi lineup and a later report. Stage and time are not settled: a schedule blog says the Convention Center Artist Stage at about 11:20 PT, a listing says Crypto.com Arena |
| Best Artist 2026          | Appearance confirmed on the official Japan site, but it does not say whether ILLIT is in part 1 (16:00 to 17:00) or part 2 (19:00 to 22:54). The earlier 19:00 time had no source and was removed                 |

### Confirmed unchanged (22)

Debut Showcase (21:00 KST, Weverse notice 17875), Rakuten GirlsAward 2024, KCON JAPAN 2024, 2024 SBS Gayo Daejeon Summer, SBS Inkigayo Live in Tokyo 2024, 2024 MAMA Awards in Los Angeles (Best New Female Artist, Dolby Theatre, Nov 21), 75th Kohaku, GLITTER DAY IN SEOUL (official NOL page), 'bomb' showcase, GLITTER DAY IN JAPAN Yokohama and Osaka (Weverse notice 26641: PIA ARENA MM 17:00 on Aug 10 and 11, OSAKA-JO HALL 18:30 on Sep 3 and 4), Japan 1st single showcase, GLITTER DAY ENCORE (Weverse notice 31539), 2025 FNS Music Festival, CDTV Christmas LOVE SONG Fes., 76th Kohaku, BREAK EVEN showcase, MMA2026, 2026 MAMA Awards, CDTV Live! Live! (19:00 from, official site), Pokapoka (11:47 to 13:50, official site), 77th Kohaku (19:20, official site). Show count check for the first tour: Seoul 2 + Japan 11 + Hong Kong 2 = 15 shows in 7 cities (thefirsttimes.jp p=754611, Khan Aug 25, 2026).

### Open points

- LaLa arena TOKYO-BAY: the official sources say "Chiba"; the file uses Funabashi (the venue's address, from a search result).
- The Chiba encore general sale (L-Tike, to Dec 9, 2026) appeared in a search result only; the official page names only the GLLIT Membership (JP) presale and says there is no general sale of VIP seats.
- Rows with only a date have no published time. The importer gives them 18:00 local and the public schedule shows that time (KST and ICT), so for these rows the page would show a wrong time.

Hold back from publishing: these 23 rows stay draft until a real time is added, or until the page can hide the time of a date-only show.

1. Rakuten GirlsAward 2024 SPRING/SUMMER (2024-05-03)
2. KCON JAPAN 2024 (2024-05-12)
3. 2024 Weverse Con Festival (2024-06-15)
4. 2024 SBS Gayo Daejeon Summer (2024-07-21)
5. SBS Inkigayo Live in Tokyo 2024 (2024-10-12)
6. 2024 MAMA Awards (Los Angeles) (2024-11-21)
7. 75th NHK Kohaku Uta Gassen (2024-12-31)
8. 2025 Weverse Con Festival (2025-05-31), also WEAK
9. 2025 ILLIT GLITTER DAY IN SEOUL (2025-06-07)
10. ILLIT 'bomb' Release Showcase (2025-06-16)
11. ILLIT Japan 1st Single 'Toki yo Tomare' Release Commemoration Showcase (2025-09-01)
12. ROCK IN JAPAN FESTIVAL 2025 (2025-09-14)
13. 2025 ILLIT GLITTER DAY ENCORE (2025-11-08)
14. 2025 FNS Music Festival (2025-12-10)
15. 2025 SBS Gayo Daejeon (2025-12-25)
16. 76th NHK Kohaku Uta Gassen (2025-12-31)
17. ILLIT LIVE 'PRESS START' in SEOUL (2026-03-14)
18. 2026 Weverse Con Festival (2026-06-06)
19. KCON LA 2026 (2026-08-15), also WEAK
20. ILLIT 'BREAK EVEN' Showcase (2026-10-26)
21. 18th Melon Music Awards (MMA2026) (2026-11-15)
22. 2026 MAMA Awards (2026-11-20)
23. Best Artist 2026 (2026-11-28), also WEAK

Safe to publish (a real time or a real programme start): the debut showcase, GLITTER DAY IN JAPAN Yokohama and Osaka, the five Japan PRESS START stops, Hong Kong, the Incheon encore, the Chiba encore, THE MUSIC DAY 2024, CDTV Christmas LOVE SONG Fes., CDTV Live! Live!, Pokapoka, 2026 FNS Music Festival and the 77th Kohaku (broadcast rows show the programme start, which their notes say).
