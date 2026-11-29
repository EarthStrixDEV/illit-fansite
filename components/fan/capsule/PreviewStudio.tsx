"use client";

import { useRef } from "react";
import type { SealFn } from "./api-client";
import { CapsuleStudio } from "./CapsuleStudio";
import {
  sampleProps,
  SAMPLE_OPEN_AT,
  type PreviewOptions,
} from "./sample-data";

/** /kit-fan-capsule: the real studio with sample data and a fake seal call (no database, no sign-in). */
export function PreviewStudio({ options }: { options: PreviewOptions }) {
  const failed = useRef(false);
  const seal: SealFn = async () => {
    await new Promise((r) => setTimeout(r, 400));
    if (options.fail && !failed.current) {
      failed.current = true;
      return {
        ok: false,
        error:
          "Couldn’t seal your letter. Nothing was saved, please try again.",
      };
    }
    return { ok: true, openAt: SAMPLE_OPEN_AT };
  };
  return <CapsuleStudio {...sampleProps(options)} seal={seal} />;
}
