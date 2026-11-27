"use client";

import {
  STATUS_LABEL,
  STATUS_TONE,
  type AdminPage,
} from "@/lib/pages/admin-view";
import { formatUpdated } from "./draft";

type Props = {
  items: AdminPage[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

/** The pages, by title. On narrow screens the slug moves under the title and the date is dropped. */
export function PageList({ items, selectedId, onSelect }: Props) {
  return (
    <div className="adm-table-scroll">
      <table className="adm-table adm-m-table">
        <caption className="sr-only">Pages</caption>
        <thead>
          <tr>
            <th scope="col">Page</th>
            <th scope="col" className="adm-m-hide-sm">
              Slug
            </th>
            <th scope="col">Status</th>
            <th scope="col" className="adm-m-hide-sm">
              Updated
            </th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((p) => {
            const selected = p.id === selectedId;
            return (
              <tr
                key={p.id}
                className={`adm-m-row${selected ? " adm-m-row-sel" : ""}`}
              >
                <td>
                  <span className="flex flex-col">
                    <span className="font-semibold">{p.title}</span>
                    <span className="adm-m-sub adm-mono adm-r-sub-sm">
                      /{p.slug}
                    </span>
                  </span>
                </td>
                <td className="adm-m-hide-sm adm-mono text-[13px]">
                  /{p.slug}
                </td>
                <td>
                  <span
                    className={`adm-badge adm-badge-${STATUS_TONE[p.status]}`}
                  >
                    {STATUS_LABEL[p.status]}
                  </span>
                </td>
                <td className="adm-m-hide-sm whitespace-nowrap text-[13px]">
                  {formatUpdated(p.updatedAt)}
                </td>
                <td>
                  <button
                    type="button"
                    className="adm-btn adm-s-edit"
                    aria-pressed={selected}
                    aria-label={`Edit ${p.title}`}
                    onClick={() => onSelect(p.id)}
                  >
                    Edit
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
