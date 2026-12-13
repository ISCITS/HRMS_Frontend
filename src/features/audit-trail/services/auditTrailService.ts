import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { requestEncryptedApi } from "@/Common/utils/apiErrorHandler";
import { authHelpers } from "@/lib/auth";
import type {
  AuditApiEventDetail,
  AuditCriticalPage,
  AuditEmployeeHistoryPage,
  AuditHistoryPage,
  AuditTimelinePage,
  AuditTrailFormOptions
} from "@/features/audit-trail/types";

const strBasePath = `${ApiRoutePrefix.ApiV1}/audit-trail`;
const strMenuAction = "AUDIT_TRAIL_VIEW";

type QueryValue = string | number | boolean | null | undefined;

async function getAudit<TData>(strPath: string, dicQuery: Record<string, QueryValue> = {}): Promise<TData> {
  const dicParams: Record<string, QueryValue> = { intLanguageID: authHelpers.getLanguageID() || 1 };
  Object.entries(dicQuery).forEach(([strKey, objValue]) => {
    if (objValue !== "" && objValue !== null && objValue !== undefined) {
      dicParams[strKey] = objValue;
    }
  });
  const objResult = await requestEncryptedApi<TData>({
    strPath: `${strBasePath}${strPath}`,
    strMethod: ApiRequestMethod.Get,
    objQueryParams: dicParams,
    strMenuAction,
    blnUseAuthHeader: true
  });
  return objResult.Data;
}

/** datetime-local (browser wall time) -> ISO UTC instant; the server queries UTC [from, to). */
export function toUtcIso(strLocalValue: string): string {
  return new Date(strLocalValue).toISOString();
}

export function toLocalInputValue(objDate: Date): string {
  const objLocal = new Date(objDate.getTime() - objDate.getTimezoneOffset() * 60000);
  return objLocal.toISOString().slice(0, 16);
}

export const auditTrailService = {
  getFormOptions: () => getAudit<AuditTrailFormOptions>("/form-options"),

  getActivity: (dicQuery: Record<string, QueryValue>) => getAudit<AuditTimelinePage>("/activity", dicQuery),

  getSecurityEvents: (dicQuery: Record<string, QueryValue>) => getAudit<AuditTimelinePage>("/security-events", dicQuery),

  getCriticalEvents: (dicQuery: Record<string, QueryValue>) => getAudit<AuditCriticalPage>("/critical-events", dicQuery),

  getDataChanges: (dicQuery: Record<string, QueryValue>) => getAudit<AuditHistoryPage>("/data-changes", dicQuery),

  getEmployeeHistory: (strEmployeeID: string, intPage: number, intPageSize = 20) =>
    getAudit<AuditEmployeeHistoryPage>(`/employees/${encodeURIComponent(strEmployeeID)}/history`, { intPage, intPageSize }),

  getApiEvent: (strApiUUID: string) => getAudit<AuditApiEventDetail>(`/api-events/${encodeURIComponent(strApiUUID)}`)
};
