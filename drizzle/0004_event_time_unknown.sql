-- 0004 Event time unknown: some official notices give only the day of an event, not its start time.
--
-- events.starts_at and event_shows.starts_at stay NOT NULL, so an event with no known time keeps a placeholder
-- instant (18:00 local at the venue) that is only used for sorting and for telling past from upcoming.
-- time_unknown marks such an event: every page then shows the date only and never the placeholder time.
-- Existing rows keep false (their times were entered or imported as real times).

alter table events add column time_unknown boolean not null default false;
