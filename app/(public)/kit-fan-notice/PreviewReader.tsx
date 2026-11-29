"use client";

import { useMemo } from "react";
import { NoticeReader } from "@/components/fan/notice/NoticeReader";
import { SAMPLE_ITEMS, sampleApi, type PreviewOptions } from "./sample-data";

/** The real reader with the sample API in place of /api/fan/notice. */
export function PreviewReader({ options }: { options: PreviewOptions }) {
  const api = useMemo(() => sampleApi(options), [options]);
  const initial =
    options.state === "idle"
      ? null
      : options.state === "done"
        ? {
            jobId: "sample-job",
            phase: "done" as const,
            items: SAMPLE_ITEMS,
            error: null,
            imageUrl: null,
          }
        : {
            jobId: "sample-job",
            phase: "failed" as const,
            items: [],
            error:
              "The AI service couldn't read this image. Try reading again.",
            imageUrl: null,
          };
  return (
    <NoticeReader
      ready={!options.notReady}
      isEditor={options.editor}
      initial={initial}
      initialReminders={options.state === "done" ? ["1h"] : []}
      api={api}
    />
  );
}
