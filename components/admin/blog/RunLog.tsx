import { runTone, type RunRow } from "@/lib/blog/admin-view";

/** Recent AI jobs, newest first: when it ran, what happened, which model and topic, and the error if it failed. */
export function RunLog({ runs }: { runs: RunRow[] }) {
  return (
    <section className="adm-card adm-bl-runs" aria-labelledby="run-log-h">
      <div className="adm-bl-runs-head">
        <h2 id="run-log-h" className="text-base font-semibold">
          Run log
        </h2>
        <span className="adm-hint">
          The daily job writes one draft per day.
        </span>
      </div>
      {runs.length === 0 ? (
        <p className="adm-hint p-6 text-center">No runs yet.</p>
      ) : (
        // The table scrolls sideways on a phone and holds no controls, so the region takes focus itself.
        <div
          className="adm-table-scroll"
          role="region"
          aria-labelledby="run-log-h"
          tabIndex={0}
        >
          <table className="adm-table">
            <thead>
              <tr>
                <th scope="col">Run date</th>
                <th scope="col">State</th>
                <th scope="col">Model</th>
                <th scope="col">Topic</th>
                <th scope="col">Error</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td className="adm-mono">{r.runDate}</td>
                  <td>
                    <span className={`adm-badge adm-badge-${runTone(r.state)}`}>
                      {r.state}
                    </span>
                  </td>
                  <td className="adm-mono">{r.model}</td>
                  <td>{r.topic ?? "—"}</td>
                  <td className="adm-bl-run-error">{r.error ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
