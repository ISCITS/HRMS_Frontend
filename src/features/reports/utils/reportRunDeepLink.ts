/**
 * Payroll run page -> report links open the report already filtered: `?month=YYYY-MM&run=<run id>`.
 * Read once on open (window.location, so the page needs no Suspense boundary). Null when absent or invalid.
 */
export type ReportRunDeepLink = { strMonth: string; strRunID: string; strRunKey: string };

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
