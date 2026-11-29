import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import type { Dashboard as DashboardData } from "@/lib/dashboard/types";
import { EVENT_WINDOW_DAYS } from "@/lib/dashboard/types";
import { formatInZone } from "@/lib/time";
import {
  activityHref,
  activityParts,
  activityTone,
  draftRows,
  eventWhen,
  nextAiRun,
  quickLinksFor,
  timeAgo,
  todayLabel,
  totalDrafts,
} from "@/lib/dashboard/view";

type Props = { data: DashboardData; role: "editor" | "admin"; now: Date };

function Stat({
  label,
  value,
  href,
  hint,
}: {
  label: string;
  value: number;
  href: string;
  hint: string;
}) {
  return (
    <Link href={href} className="adm-card adm-dash-stat">
      <span className="adm-dash-stat-label">{label}</span>
      <span className="adm-dash-stat-value">{value}</span>
      <span className="adm-dash-stat-hint">{hint}</span>
    </Link>
  );
}

function Card({
  id,
  title,
  aside,
  flush,
  children,
}: {
  id: string;
  title: string;
  /** Right side of the heading: a link, or a badge. */
  aside?: React.ReactNode;
  /** List cards run their rows edge to edge; the rest pad their content. */
  flush?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`adm-card adm-dash-card${flush ? " adm-dash-flush" : ""}`}
      aria-labelledby={id}
    >
      <header className="adm-dash-card-head">
        <h2 id={id}>{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

const stateBadge: Record<string, string> = {
  drafted: "adm-badge-acc",
  approved: "adm-badge-ok",
  rejected: "adm-badge-neutral",
  failed: "adm-badge-bad",
  pending: "adm-badge-warn",
};

const toneColor = {
  ok: "var(--ok)",
  bad: "var(--bad)",
  muted: "var(--muted)",
} as const;

/** The admin home: what needs a decision, what is coming up, what just changed. */
export function Dashboard({ data, role, now }: Props) {
  const drafts = draftRows(data.drafts);
  const draftTotal = totalDrafts(data.drafts);
  const { ai } = data;
  const lastState = ai.last?.state ?? null;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`ILLIT site · ${todayLabel(now)}`}
        actions={
          <>
            <Link href="/admin/schedule" className="adm-btn">
              Add event
            </Link>
            <Link href="/admin/blog" className="adm-btn adm-btn-primary">
              Review AI drafts ({ai.waiting})
            </Link>
          </>
        }
      />

      <div className="adm-dash-stats">
        <Stat
          label="Drafts waiting to publish"
          value={draftTotal}
          href="#drafts"
          hint={draftTotal ? "Across the sections below" : "Nothing waiting"}
        />
        <Stat
          label="AI drafts to review"
          value={ai.waiting}
          href="/admin/blog"
          hint={ai.waiting ? "Open the AI Queue" : "Queue is clear"}
        />
        <Stat
          label={`Events in ${EVENT_WINDOW_DAYS} days`}
          value={data.events.length}
          href="/admin/schedule"
          hint={data.events.length ? "See the schedule" : "No events soon"}
        />
      </div>

      <div className="adm-dash-grid">
        <div className="adm-dash-col adm-dash-main">
          <div id="drafts">
            <Card
              id="dash-drafts"
              title="Drafts waiting to publish"
              flush
              aside={
                <span
                  className={`adm-badge ${draftTotal ? "adm-badge-acc" : "adm-badge-neutral"}`}
                >
                  {draftTotal} draft{draftTotal === 1 ? "" : "s"}
                </span>
              }
            >
              {drafts.length === 0 ? (
                <p className="adm-dash-empty">
                  Every section is published. Nothing is waiting.
                </p>
              ) : (
                <ul className="adm-dash-list">
                  {drafts.map((d) => (
                    <li key={d.key} className="adm-dash-item">
                      <div className="adm-dash-item-text">
                        <strong>{d.label}</strong>
                        <span className="adm-badge adm-badge-warn">
                          {d.count} draft{d.count === 1 ? "" : "s"}
                        </span>
                      </div>
                      <Link href={d.href} className="adm-btn adm-dash-sm">
                        Review
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card id="dash-links" title="Quick links">
            <div className="adm-dash-links">
              {quickLinksFor(role).map((l) => (
                <Link key={l.href + l.label} href={l.href} className="adm-btn">
                  {l.label}
                </Link>
              ))}
            </div>
          </Card>
        </div>

        <div className="adm-dash-col adm-dash-side">
          <Card
            id="dash-ai"
            title="AI daily post"
            aside={
              <span
                className={`adm-badge ${lastState ? (stateBadge[lastState] ?? "adm-badge-neutral") : "adm-badge-neutral"}`}
              >
                <span className="adm-dash-dot" aria-hidden="true" />
                {lastState ?? "No run yet"}
              </span>
            }
          >
            <dl className="adm-dash-dl">
              <dt>Schedule</dt>
              <dd>Every day · 09:00 Asia/Bangkok</dd>
              <dt>Last run</dt>
              <dd>{ai.last ? ai.last.runDate : "No run yet"}</dd>
              <dt>Next run</dt>
              <dd>{formatInZone(nextAiRun(now), "Asia/Bangkok")} ICT</dd>
              <dt>Waiting</dt>
              <dd>{ai.waiting} for review</dd>
              <dt>Publishing</dt>
              <dd>Human review required</dd>
            </dl>
            {lastState === "failed" && ai.last?.error ? (
              <p className="adm-dash-error">{ai.last.error}</p>
            ) : null}
            <Link href="/admin/blog" className="adm-btn adm-btn-primary">
              Open AI Queue
            </Link>
          </Card>

          <Card
            id="dash-events"
            title={`Events in the next ${EVENT_WINDOW_DAYS} days`}
            aside={
              <Link href="/admin/schedule" className="adm-dash-link">
                Open schedule
              </Link>
            }
          >
            {data.events.length === 0 ? (
              <div className="adm-dash-dashed">
                <strong>No events in this window</strong>
                <span className="adm-dash-sub">
                  Add one from an official notice.
                </span>
              </div>
            ) : (
              <ul className="adm-dash-events">
                {data.events.map((e) => (
                  <li key={e.id} className="adm-dash-event">
                    <div>
                      <strong>{e.title}</strong>
                      <span className="adm-dash-sub">
                        {eventWhen(e)}
                        {e.city ? ` · ${e.city}` : ""}
                      </span>
                    </div>
                    <div className="adm-dash-tags">
                      {e.isCancelled ? (
                        <span className="adm-badge adm-badge-bad">
                          Cancelled
                        </span>
                      ) : null}
                      {e.status !== "published" ? (
                        <span className="adm-badge adm-badge-warn">
                          {e.status}
                        </span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card id="dash-activity" title="Recent activity">
            {data.activity.length === 0 ? (
              <p className="adm-dash-empty">No changes recorded yet.</p>
            ) : (
              <ol className="adm-dash-activity">
                {data.activity.map((a) => {
                  const href = activityHref(a.entity);
                  const { who, what } = activityParts(a);
                  const text = (
                    <>
                      <strong>{who}</strong> {what}
                    </>
                  );
                  return (
                    <li key={a.id}>
                      <span
                        className="adm-dash-marker"
                        style={{
                          background: toneColor[activityTone(a.action)],
                        }}
                        aria-hidden="true"
                      />
                      <span>
                        {href ? <Link href={href}>{text}</Link> : text}
                        <time dateTime={a.at} className="adm-dash-sub">
                          {timeAgo(a.at, now)}
                        </time>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
