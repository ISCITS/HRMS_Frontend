import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { createApiRequestError, requestEncryptedApi, type ApiEnvelope } from "@/Common/utils/apiErrorHandler";
import { axiosInstance, type ApiRequestConfig } from "@/lib/axiosInstance";
import type {
  RegularPayrollPolicyResponse,
  RegularPayrollPolicySaveRequest,
  SeparationCancelCheck,
  SeparationDetail,
  SeparationEmployeeOption,
  SeparationHistoryEntry,
  SeparationImportPreview,
  SeparationListQuery,
  SeparationListResponse,
  SeparationLookups,
  SeparationPreview,
  SeparationRequest,
} from "@/features/employeeSeparation/types";

async function requestApi<TData>(objOptions: {
  strPath: string;
  strMethod: "GET" | "POST" | "PUT";
  objBody?: unknown;
  strMenuAction: string;
}): Promise<ApiEnvelope<TData>> {
  return requestEncryptedApi<TData>({
    strPath: `${ApiRoutePrefix.ApiV1}${objOptions.strPath}`,
    strMethod: objOptions.strMethod as ApiRequestMethod,
    objBody: objOptions.objBody,
    strMenuAction: objOptions.strMenuAction,
    blnUseAuthHeader: true,
  });
}

function toQuery(dicValues: Record<string, string | number | undefined | null>): string {
  const objParams = new URLSearchParams();
  Object.entries(dicValues).forEach(([strKey, objValue]) => {
    if (objValue !== undefined && objValue !== null && String(objValue).trim() !== "") objParams.set(strKey, String(objValue));
  });
  const strQuery = objParams.toString();
  return strQuery ? `?${strQuery}` : "";
}

function encodeID(strID: string) {
  return encodeURIComponent(strID);
}

export const employeeSeparationService = {
  async listSeparations(dicQuery: SeparationListQuery): Promise<SeparationListResponse> {
    const objResult = await requestApi<SeparationListResponse>({
      strPath: `/employee-separations${toQuery(dicQuery)}`,
      strMethod: "GET",
      strMenuAction: "EMPLOYEE_SEPARATIONS_VIEW",
    });
    return objResult.Data;
  },

  async getLookups(): Promise<SeparationLookups> {
    const objResult = await requestApi<SeparationLookups>({ strPath: "/employee-separations/lookups", strMethod: "GET", strMenuAction: "EMPLOYEE_SEPARATIONS_VIEW" });
    return objResult.Data;
  },

  async listEmployeeOptions(strSearch: string, intLimit = 25): Promise<SeparationEmployeeOption[]> {
    const objResult = await requestApi<SeparationEmployeeOption[]>({
      strPath: `/employee-separations/employee-options${toQuery({ search: strSearch, limit: intLimit })}`,
      strMethod: "GET",
      strMenuAction: "EMPLOYEE_SEPARATIONS_ADD",
    });
    return objResult.Data;
  },

  async preview(objRequest: SeparationRequest): Promise<SeparationPreview> {
    const objResult = await requestApi<SeparationPreview>({ strPath: "/employee-separations/preview", strMethod: "POST", objBody: objRequest, strMenuAction: "EMPLOYEE_SEPARATIONS_ADD" });
    return objResult.Data;
  },

  async activate(objRequest: SeparationRequest): Promise<SeparationDetail> {
    const objResult = await requestApi<SeparationDetail>({ strPath: "/employee-separations", strMethod: "POST", objBody: objRequest, strMenuAction: "EMPLOYEE_SEPARATIONS_ADD" });
    return objResult.Data;
  },

  async getSeparation(strID: string): Promise<SeparationDetail> {
    const objResult = await requestApi<SeparationDetail>({ strPath: `/employee-separations/${encodeID(strID)}`, strMethod: "GET", strMenuAction: "EMPLOYEE_SEPARATIONS_VIEW" });
    return objResult.Data;
  },

  async getHistory(strID: string): Promise<SeparationHistoryEntry[]> {
    const objResult = await requestApi<SeparationHistoryEntry[]>({ strPath: `/employee-separations/${encodeID(strID)}/history`, strMethod: "GET", strMenuAction: "EMPLOYEE_SEPARATIONS_VIEW" });
    return objResult.Data;
  },

  async getCancelCheck(strID: string): Promise<SeparationCancelCheck> {
    const objResult = await requestApi<SeparationCancelCheck>({ strPath: `/employee-separations/${encodeID(strID)}/cancel-check`, strMethod: "GET", strMenuAction: "EMPLOYEE_SEPARATIONS_CANCEL" });
    return objResult.Data;
  },

  async cancel(strID: string, strReason: string, blnAcknowledgeWarnings: boolean): Promise<SeparationDetail> {
    const objResult = await requestApi<SeparationDetail>({
      strPath: `/employee-separations/${encodeID(strID)}/cancel`,
      strMethod: "POST",
      objBody: { strReason, blnAcknowledgeWarnings },
      strMenuAction: "EMPLOYEE_SEPARATIONS_CANCEL",
    });
    return objResult.Data;
  },

  // Bulk import (same "add" right as Add Separation).
  async downloadImportTemplate(): Promise<void> {
    try {
      const objResponse = await axiosInstance.request<Blob>({
        method: ApiRequestMethod.Get,
        url: `${ApiRoutePrefix.ApiV1}/employee-separations/import/template`,
        responseType: "blob",
        csrfMenuAction: "EMPLOYEE_SEPARATIONS_ADD",
      } as ApiRequestConfig);
      const strObjectUrl = URL.createObjectURL(objResponse.data);
      const objAnchor = document.createElement("a");
      objAnchor.href = strObjectUrl;
      objAnchor.download = "employee_separation_import.xlsx";
      document.body.appendChild(objAnchor);
      objAnchor.click();
      document.body.removeChild(objAnchor);
      URL.revokeObjectURL(strObjectUrl);
    } catch (objError) {
      throw await createApiRequestError<void>(objError);
    }
  },

  async previewImport(objFile: File): Promise<SeparationImportPreview> {
    const objFormData = new FormData();
    objFormData.append("objFile", objFile);
    try {
      const objResponse = await axiosInstance.request<{ Data: SeparationImportPreview }>({
        method: ApiRequestMethod.Post,
        url: `${ApiRoutePrefix.ApiV1}/employee-separations/import/preview`,
        data: objFormData,
        csrfMenuAction: "EMPLOYEE_SEPARATIONS_ADD",
      } as ApiRequestConfig);
      return objResponse.data.Data;
    } catch (objError) {
      throw await createApiRequestError<SeparationImportPreview>(objError);
    }
  },

  /** Sends the rows without errors; the server saves all of them or none. */
  async commitImport(objPreview: SeparationImportPreview, blnAcknowledged: boolean): Promise<{ intCreated: number }> {
    const lstRows = objPreview.lstRows
      .filter((objRow) => objRow.lstErrors.length === 0)
      .map((objRow) => ({
        intExcelRowNumber: objRow.intExcelRowNumber,
        strEmployeeCode: objRow.strEmployeeCode,
        strSeparationType: objRow.strSeparationType,
        dtResignationDate: objRow.dtResignationDate,
        dtLastWorkingDate: objRow.dtLastWorkingDate,
        strSeparationReason: objRow.strSeparationReason,
        strRemarks: objRow.strRemarks,
        // Only for rows that showed warnings, so a warning that appeared since is not accepted unseen.
        blnAcknowledgeWarnings: blnAcknowledged && objRow.lstWarnings.length > 0,
      }));
    const objResult = await requestApi<{ intCreated: number }>({ strPath: "/employee-separations/import/commit", strMethod: "POST", objBody: { strFileName: objPreview.strFileName, lstRows }, strMenuAction: "EMPLOYEE_SEPARATIONS_ADD" });
    return objResult.Data;
  },

  // F&F Rules > Regular Payroll Processing (F&F menu rights: view to read, approve to save).
  async getRegularPayrollPolicy(): Promise<RegularPayrollPolicyResponse> {
    const objResult = await requestApi<RegularPayrollPolicyResponse>({ strPath: "/payroll/fnf-settlements/regular-payroll-policy", strMethod: "GET", strMenuAction: "PAYROLL_FNF_VIEW" });
    return objResult.Data;
  },

  async saveRegularPayrollPolicy(objRequest: RegularPayrollPolicySaveRequest): Promise<RegularPayrollPolicyResponse> {
    const objResult = await requestApi<RegularPayrollPolicyResponse>({ strPath: "/payroll/fnf-settlements/regular-payroll-policy", strMethod: "PUT", objBody: objRequest, strMenuAction: "PAYROLL_FNF_APPROVE" });
    return objResult.Data;
  },
};
