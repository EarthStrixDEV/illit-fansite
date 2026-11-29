import { Chip } from "@/components/ui/Chip";
import { googleCalendarUrl, type NoticeItem } from "@/lib/fan/notice-core";
import { eventView } from "@/lib/fan/notice-view";

/** The events found in a notice, each with Korean and Thai time and its calendar links. */
export function EventList({
  items,
  jobId,
}: {
  items: NoticeItem[];
  jobId: string | null;
}) {
  return (
    <ul className="fn-list">
      {items.map((item, index) => {
        const v = eventView(item, index);
        return (
          <li key={index} className="fn-event">
            <div className="fn-date" style={{ background: v.tint }}>
              <span className="fn-mon">{v.mon}</span>
              <span className="fn-day">{v.day}</span>
            </div>
            <div className="fn-body">
              <span className="fn-ko" lang="ko">
                {v.titleKo}
              </span>
              <span className="fn-title">{v.title}</span>
              <span className="fn-time">
                KST {v.kst} · <b>Thai time {v.ict}</b>
              </span>
            </div>
            <div className="fn-side">
              <Chip tone={v.check ? "butter" : "mint"}>
                {v.check ? "Check original" : "Clear"}
              </Chip>
              {v.hasTime && jobId && item.starts_at && (
                <>
                  <a
                    className="btn btn-secondary fn-small"
                    href={googleCalendarUrl(v.title, item.starts_at)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Add to Google Calendar
                  </a>
                  <a
                    className="fn-dl"
                    href={`/api/fan/ics?job=${jobId}&i=${index}`}
                    download
                  >
                    .ics file
                  </a>
                </>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
