import { authHelpers } from "@/lib/auth";
import { getCurrentUserKey } from "@/Common/utils/listState";

// 8.4: the columns a user hides in a report's Columns picker are remembered per tenant, company,
// user and report in this browser, so the same columns show after reopening or logging in again.
function buildKey(strReportKey: string): string {
  return `navhr.pref.report-columns:${authHelpers.getTenantID() ?? 0}:${authHelpers.getCompanyID() ?? 0}:${getCurrentUserKey()}:${strReportKey}`;
}

/** Saved hidden column keys, or null when this user never changed the columns of this report. */
export function loadReportHiddenColumns(strReportKey: string): string[] | null {
  try {
    const strSaved = window.localStorage.getItem(buildKey(strReportKey));
    if (strSaved === null) return null;
    const objSaved: unknown = JSON.parse(strSaved);
    return Array.isArray(objSaved) ? objSaved.filter((objValue): objValue is string => typeof objValue === "string") : null;
  } catch {
    return null;
  }
}

export function saveReportHiddenColumns(strReportKey: string, lstHidden: string[]): void {
  try {
    window.localStorage.setItem(buildKey(strReportKey), JSON.stringify(lstHidden));
  } catch {
    // Storage full or blocked: the choice still applies for this visit.
  }
}
