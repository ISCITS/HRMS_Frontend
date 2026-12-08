"use client";

import { useMemo } from "react";

export const strFiltersChangedMessage = "Filters changed - please Search to generate the report again.";

function stableText(objValue: unknown): string {
  if (objValue === null || objValue === undefined) return "";
  if (Array.isArray(objValue)) return `[${objValue.map(stableText).join(",")}]`;
  if (typeof objValue === "object") {
    return `{${Object.keys(objValue as Record<string, unknown>)
      .sort()
      .map((strKey) => `${strKey}:${stableText((objValue as Record<string, unknown>)[strKey])}`)
      .join(",")}}`;
  }
  return String(objValue).trim();
}

/**
 * Every report: true once a report has been generated and the filters on screen no longer match
 * the ones it was generated with. The viewer then marks the shown figures as out of date until
 * the user searches again.
 */
export function useReportFiltersChanged(objDraft: unknown, objApplied: unknown, blnHasResult: boolean) {
  return useMemo(
    () => blnHasResult && stableText(objDraft) !== stableText(objApplied),
    [objDraft, objApplied, blnHasResult],
  );
}
