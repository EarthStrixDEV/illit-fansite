"use client";

import { STATUS_LABEL, STATUS_TONE } from "@/lib/members/admin-view";
import {
  formatReleaseDate,
  themeGradient,
  type AdminAlbumSummary,
} from "@/lib/music/admin-view";
import { ALBUM_TYPE_LABEL } from "@/lib/music/types";

type Props = {
  items: AdminAlbumSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

const plural = (n: number) => `${n} ${n === 1 ? "track" : "tracks"}`;

/** The release list. Selecting a row opens it in the editor; nothing is reordered here (the site sorts by date). */
export function ReleaseTable({ items, selectedId, onSelect }: Props) {
  return (
    <div className="adm-table-scroll">
      <table className="adm-table adm-m-table">
        <thead>
          <tr>
            <th scope="col">Release</th>
            <th scope="col" className="adm-m-hide-sm">
              Type
            </th>
            <th scope="col" className="adm-m-hide-sm">
              Date
            </th>
            <th scope="col">Tracks</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => {
            const selected = r.id === selectedId;
            const gradient = themeGradient(r.themeFrom, r.themeTo);
            return (
              <tr
                key={r.id}
                className={`adm-m-row${selected ? " adm-m-row-sel" : ""}`}
                data-slug={r.slug}
              >
                <td>
                  <button
                    type="button"
                    className="adm-m-rowbtn"
                    aria-pressed={selected}
                    aria-label={`Edit ${r.title}`}
                    onClick={() => onSelect(r.id)}
                  >
                    <span
                      className="adm-m-swatch"
                      style={{
                        backgroundImage: r.coverUrl
                          ? `url("${r.coverUrl}")`
                          : (gradient ?? undefined),
                      }}
                      aria-hidden="true"
                    />
                    <span className="flex flex-col">
                      <span>{r.title}</span>
                      <span className="adm-m-sub adm-r-sub-sm">
                        {ALBUM_TYPE_LABEL[r.albumType]} ·{" "}
                        {formatReleaseDate(r.releaseDate)}
                      </span>
                    </span>
                  </button>
                </td>
                <td className="adm-m-hide-sm whitespace-nowrap text-[var(--muted)]">
                  {ALBUM_TYPE_LABEL[r.albumType]}
                </td>
                <td className="adm-m-hide-sm adm-mono whitespace-nowrap text-[13px]">
                  {formatReleaseDate(r.releaseDate)}
                </td>
                <td>
                  {r.tracklistComplete ? (
                    <span className="adm-badge adm-badge-ok">
                      {plural(r.trackCount)}
                    </span>
                  ) : (
                    <span className="flex flex-col items-start gap-1">
                      <span className="adm-badge adm-badge-warn">
                        Tracklist unchecked
                      </span>
                      <span className="adm-m-sub">{plural(r.trackCount)}</span>
                    </span>
                  )}
                </td>
                <td>
                  <span
                    className={`adm-badge adm-badge-${STATUS_TONE[r.status]}`}
                  >
                    {STATUS_LABEL[r.status]}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
