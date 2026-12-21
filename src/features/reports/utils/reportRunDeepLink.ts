/**
 * Payroll run page -> report links open the report already filtered: `?month=YYYY-MM&run=<run id>`.
 * Read once on open (window.location, so the page needs no Suspense boundary). Null when absent or invalid.
 */
export type ReportRunDeepLink = { strMonth: string; strRunID: string; strRunKey: string };

/** Page of the payroll run the report was opened from (`&fromRun=<run uuid>`), or null when it was opened another way. */
export function getFromRunHref(strFromRun: string | null | undefined): string | null {
  const strRunUUID = (strFromRun ?? "").trim();
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(strRunUUID) ? `/payroll/runs/${strRunUUID}` : null;
}

export function readReportRunDeepLink(strSearch?: string): ReportRunDeepLink | null {
  const strQuery = strSearch ?? (typeof window === "undefined" ? "" : window.location.search);
  if (!strQuery) return null;
  const objParams = new URLSearchParams(strQuery);
  const strMonth = (objParams.get("month") ?? "").trim();
  const strRunID = (objParams.get("run") ?? "").trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(strMonth)) return null;
  // runKey: "Run Name (RUN_CODE)" for the screens whose run filter matches by name and code.
  const strRunKey = (objParams.get("runKey") ?? "").trim().slice(0, 300);
  return { strMonth, strRunID: /^\d+$/.test(strRunID) ? strRunID : "", strRunKey };
}
