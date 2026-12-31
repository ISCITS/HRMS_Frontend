import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { createApiRequestError, requestEncryptedApi, type ApiEnvelope } from "@/Common/utils/apiErrorHandler";
import { axiosInstance, type ApiRequestConfig } from "@/lib/axiosInstance";
import { currentPayrollMonth } from "@/lib/payrollMonth";
import type {
  ArrearLineRecord,
  ArrearRegisterRow,
  PaymentHoldActionResult,
  PayrollRunDetailRecord,
  PayrollRunEditState,
  PayrollRunEntityPreview,
  PayrollRunPaymentHoldSummary,
  PayrollRunFormOptions,
  PayrollRunFormValues,
  PayrollRunListRecord,
  PayrollJobStatus,
  PayrollProcessSummary,
  PayrollRunStatus,
  PayrollValidationSummary,
  RunArrearsRecord,
} from "@/features/payroll/types";

async function requestApi<TData>(objOptions: {
  strPath: string;
  strMethod: ApiRequestMethod | "GET" | "POST" | "PUT" | "DELETE";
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

export function createInitialPayrollRunForm(): PayrollRunFormValues {
  return {
    intPayrollCycleID: "",
    strRunName: "",
    strScopeType: "All",
    strProcessFor: "PayrollGroup",
    intScopedEmployeeID: "",
    intScopedAllocationEntityID: "",
    lstScopedEmployeeIDs: [],
    dtPayrollMonth: `${currentPayrollMonth()}-01`,
    strRunStatus: "DRAFT",
    blnIsLocked: false,
    strRemarks: "",
    intRunTypeID: "",
    dtPaymentDate: "",
    intVariablePayTypeID: "",
    intReferencePayrollRunID: "",
  };
}

// One employee selected keeps sending the existing 'SelectedEmployee' scope (unchanged wire
// behavior); two or more switches to the new 'EmployeeGroup' scope. The dropdown only ever sets
// strScopeType to "SelectedEmployee" as a mode marker - the actual employee count decides which
// of the two scope types is actually sent.
function resolveEffectiveScopeType(dicValues: PayrollRunFormValues): PayrollRunFormValues["strScopeType"] {
  if (dicValues.strScopeType !== "SelectedEmployee") {
    return dicValues.strScopeType;
  }
  return dicValues.lstScopedEmployeeIDs.length >= 2 ? "EmployeeGroup" : "SelectedEmployee";
}

function toPayload(dicValues: PayrollRunFormValues) {
  const strEffectiveScopeType = resolveEffectiveScopeType(dicValues);
  return {
    intPayrollCycleID: dicValues.intPayrollCycleID || undefined,
    strRunName: dicValues.strRunName.trim(),
    strScopeType: strEffectiveScopeType,
    intScopedEmployeeID:
      strEffectiveScopeType === "SelectedEmployee"
        ? Number(dicValues.lstScopedEmployeeIDs[0] ?? dicValues.intScopedEmployeeID)
        : null,
    lstScopedEmployeeIDs:
      strEffectiveScopeType === "EmployeeGroup" ? dicValues.lstScopedEmployeeIDs : undefined,
    intScopedAllocationEntityID:
      strEffectiveScopeType === "AllocationEntity" ? Number(dicValues.intScopedAllocationEntityID) : null,
    dtPayrollMonth: dicValues.dtPayrollMonth,
    strRunStatus: dicValues.strRunStatus,
    blnIsLocked: dicValues.blnIsLocked,
    strRemarks: dicValues.strRemarks.trim() || undefined,
    intRunTypeID: dicValues.intRunTypeID || undefined,
    dtPaymentDate: dicValues.dtPaymentDate || undefined,
    intVariablePayTypeID: dicValues.intVariablePayTypeID || undefined,
    intReferencePayrollRunID: dicValues.intReferencePayrollRunID || undefined,
  };
}

export const payrollRunService = {
  async getFormOptions(): Promise<PayrollRunFormOptions> {
    const objResult = await requestApi<PayrollRunFormOptions>({
      strPath: "/payroll/runs/form-options",
      strMethod: "GET",
      strMenuAction: "PAYROLL_RUN_VIEW",
    });
    return objResult.Data;
  },

  /** Process For = Entity: employees of the entity the run would cover. */
  async getEntityPreview(objParams: {
    intPayrollCycleID: number;
    dtPayrollMonth: string;
    intAllocationEntityID: number;
    intRunTypeID?: number | "";
  }): Promise<PayrollRunEntityPreview> {
    const objQuery = new URLSearchParams({
      intPayrollCycleID: String(objParams.intPayrollCycleID),
      dtPayrollMonth: objParams.dtPayrollMonth,
      intAllocationEntityID: String(objParams.intAllocationEntityID),
    });
    if (objParams.intRunTypeID) {
      objQuery.set("intRunTypeID", String(objParams.intRunTypeID));
    }
    const objResult = await requestApi<PayrollRunEntityPreview>({
      strPath: `/payroll/runs/entity-preview?${objQuery.toString()}`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RUN_VIEW",
    });
    return objResult.Data;
  },

  async getPayrollRuns(objFilters?: {
    strSearch?: string;
    strStatus?: string;
  }): Promise<PayrollRunListRecord[]> {
    const objParams = new URLSearchParams();
    if (objFilters?.strSearch?.trim()) {
      objParams.set("strSearch", objFilters.strSearch.trim());
    }
    if (objFilters?.strStatus?.trim() && objFilters.strStatus !== "All") {
      objParams.set("strStatus", objFilters.strStatus.trim());
    }
    const strQuery = objParams.toString();
    const objResult = await requestApi<PayrollRunListRecord[]>({
      strPath: `/payroll/runs${strQuery ? `?${strQuery}` : ""}`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RUN_LIST",
    });
    return objResult.Data;
  },

  async getPayrollRunById(strRunID: string): Promise<PayrollRunDetailRecord> {
    const objResult = await requestApi<PayrollRunDetailRecord>({
      strPath: `/payroll/runs/${strRunID}`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RUN_VIEW",
    });
    return objResult.Data;
  },

  async createPayrollRun(
    dicValues: PayrollRunFormValues
  ): Promise<PayrollRunDetailRecord> {
    const objResult = await requestApi<PayrollRunDetailRecord>({
      strPath: "/payroll/runs",
      strMethod: "POST",
      objBody: toPayload(dicValues),
      strMenuAction: "PAYROLL_RUN_CREATE",
    });
    return objResult.Data;
  },

  /** Edit Payroll Run (Draft only). Run code and status are never changed by an edit. */
  async updatePayrollRun(
    strRunID: string,
    dicValues: PayrollRunFormValues,
    strExpectedLastModifiedOn?: string | null
  ): Promise<{ objRun: PayrollRunDetailRecord & { blnStructuralChange?: boolean }; strMessage: string }> {
    const objPayload = toPayload(dicValues);
    const objResult = await requestApi<PayrollRunDetailRecord & { blnStructuralChange?: boolean }>({
      strPath: `/payroll/runs/${strRunID}`,
      strMethod: "PUT",
      objBody: {
        ...objPayload,
        // Sent even when empty so a cleared remark is saved as cleared.
        strRemarks: dicValues.strRemarks.trim(),
        strExpectedLastModifiedOn: strExpectedLastModifiedOn || undefined,
      },
      strMenuAction: "PAYROLL_RUN_EDIT",
    });
    return { objRun: objResult.Data, strMessage: objResult.Msg ?? "" };
  },

  async getPayrollRunEditState(strRunID: string): Promise<PayrollRunEditState> {
    const objResult = await requestApi<PayrollRunEditState>({
      strPath: `/payroll/runs/${strRunID}/edit-state`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RUN_VIEW",
    });
    return objResult.Data;
  },

  /** Data Collection & Readiness: records who confirmed and when. Never blocks validate/process. */
  async confirmDataReadiness(strRunID: string): Promise<PayrollRunDetailRecord> {
    const objResult = await requestApi<PayrollRunDetailRecord>({
      strPath: `/payroll/runs/${strRunID}/data-readiness`,
      strMethod: "POST",
      strMenuAction: "PAYROLL_RUN_EDIT",
    });
    return objResult.Data;
  },

  /** Back to Prepare Inputs: a Validated run returns to Draft (nothing recalculated or deleted). */
  async returnToDraft(strRunID: string): Promise<PayrollRunDetailRecord> {
    const objResult = await requestApi<PayrollRunDetailRecord>({
      strPath: `/payroll/runs/${strRunID}/back-to-draft`,
      strMethod: "POST",
      strMenuAction: "PAYROLL_RUN_EDIT",
    });
    return objResult.Data;
  },

  async updatePayrollRunStatus(
    strRunID: string,
    strRunStatus: PayrollRunStatus,
    blnIsLocked: boolean,
    strScopeType?: PayrollRunFormValues["strScopeType"],
    intScopedEmployeeID?: number | "",
    intScopedAllocationEntityID?: number | null
  ): Promise<PayrollRunDetailRecord> {
    const objResult = await requestApi<PayrollRunDetailRecord>({
      strPath: `/payroll/runs/${strRunID}/status`,
      strMethod: "PUT",
      objBody: {
        strRunStatus,
        blnIsLocked,
        strScopeType,
        intScopedEmployeeID:
          strScopeType === "SelectedEmployee" ? Number(intScopedEmployeeID) : null,
        intScopedAllocationEntityID:
          strScopeType === "AllocationEntity" ? intScopedAllocationEntityID ?? null : null,
      },
      strMenuAction: "PAYROLL_RUN_UPDATE_STATUS",
    });
    return objResult.Data;
  },

  async updatePayrollRunLock(strRunID: string, blnIsLocked: boolean): Promise<PayrollRunDetailRecord> {
    const objResult = await requestApi<PayrollRunDetailRecord>({
      strPath: `/payroll/runs/${strRunID}/lock`,
      strMethod: "PUT",
      objBody: { blnIsLocked },
      strMenuAction: "PAYROLL_RUN_LOCK",
    });
    return objResult.Data;
  },

  async validatePayrollRun(
    strRunID: string,
    lstEmployeeIDs?: number[]
  ): Promise<PayrollValidationSummary> {
    const objResult = await requestApi<PayrollValidationSummary>({
      strPath: `/payroll/runs/${strRunID}/validate`,
      strMethod: "POST",
      objBody: lstEmployeeIDs?.length ? { lstEmployeeIDs } : undefined,
      strMenuAction: "PAYROLL_RUN_VALIDATE",
    });
    return objResult.Data;
  },

  async processPayrollRun(
    strRunID: string,
    lstEmployeeIDs?: number[]
  ): Promise<PayrollProcessSummary> {
    const objResult = await requestApi<PayrollProcessSummary>({
      strPath: `/payroll/runs/${strRunID}/process`,
      strMethod: "POST",
      objBody: lstEmployeeIDs?.length ? { lstEmployeeIDs } : undefined,
      strMenuAction: "PAYROLL_RUN_PROCESS",
    });
    return objResult.Data;
  },

  async reprocessPayrollRun(
    strRunID: string,
    strReason: string,
    lstEmployeeIDs?: number[]
  ): Promise<PayrollProcessSummary> {
    const objResult = await requestApi<PayrollProcessSummary>({
      strPath: `/payroll/runs/${strRunID}/reprocess`,
      strMethod: "POST",
      objBody: {
        strReason,
        lstEmployeeIDs: lstEmployeeIDs?.length ? lstEmployeeIDs : undefined,
      },
      strMenuAction: "PAYROLL_RUN_REPROCESS",
    });
    return objResult.Data;
  },

  /** Starts validation in the background and returns at once; follow it with getRunJobStatus. */
  async startValidatePayrollRun(strRunID: string): Promise<PayrollJobStatus> {
    const objResult = await requestApi<PayrollJobStatus>({
      strPath: `/payroll/runs/${strRunID}/validate?blnBackground=true`,
      strMethod: "POST",
      strMenuAction: "PAYROLL_RUN_VALIDATE",
    });
    return objResult.Data;
  },

  /** Starts process in the background and returns at once; follow it with getRunJobStatus. */
  async startProcessPayrollRun(strRunID: string): Promise<PayrollJobStatus> {
    const objResult = await requestApi<PayrollJobStatus>({
      strPath: `/payroll/runs/${strRunID}/process?blnBackground=true`,
      strMethod: "POST",
      strMenuAction: "PAYROLL_RUN_PROCESS",
    });
    return objResult.Data;
  },

  // ---- Arrear automation (run screen) ----
  async getRunArrears(strRunID: string): Promise<RunArrearsRecord> {
    const objResult = await requestApi<RunArrearsRecord>({
      strPath: `/payroll/runs/${strRunID}/arrears`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RUN_VIEW",
    });
    return objResult.Data;
  },

  async getEmployeeArrearLines(strRunID: string, intEmployeeID: number): Promise<ArrearLineRecord[]> {
    const objResult = await requestApi<ArrearLineRecord[]>({
      strPath: `/payroll/runs/${strRunID}/employees/${intEmployeeID}/arrear-lines`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RUN_VIEW",
    });
    return objResult.Data;
  },

  async setEmployeeArrearHold(strRunID: string, intEmployeeID: number, blnHold: boolean, strReason?: string): Promise<void> {
    await requestApi<unknown>({
      strPath: `/payroll/runs/${strRunID}/employees/${intEmployeeID}/arrear-hold`,
      strMethod: blnHold ? "POST" : "DELETE",
      objBody: blnHold ? { strReason: strReason || null } : undefined,
      strMenuAction: "PAYROLL_RUN_REPROCESS",
    });
  },

  /** Arrear Register (CSV) of one run: employee x original month x item. */
  async downloadArrearRegister(strRunID: string): Promise<void> {
    try {
      const objResponse = await axiosInstance.request<Blob>({
        method: ApiRequestMethod.Get,
        url: `${ApiRoutePrefix.ApiV1}/payroll/runs/${strRunID}/arrears/register`,
        responseType: "blob",
        csrfMenuAction: "SALARY_REGISTER_ARREAR_REGISTER",
      } as ApiRequestConfig);
      const strObjectUrl = URL.createObjectURL(objResponse.data);
      const objAnchor = document.createElement("a");
      objAnchor.href = strObjectUrl;
      objAnchor.download = `arrear_register_${strRunID}.csv`;
      document.body.appendChild(objAnchor);
      objAnchor.click();
      document.body.removeChild(objAnchor);
      URL.revokeObjectURL(strObjectUrl);
    } catch (objError) {
      throw await createApiRequestError<void>(objError);
    }
  },

  /** Arrear Register (Reports > Salary Register > Arrear Register): rows of the runs paid in a month range. */
  async getArrearRegister(strFromMonth: string, strToMonth: string): Promise<ArrearRegisterRow[]> {
    const objResult = await requestApi<ArrearRegisterRow[]>({
      strPath: `/payroll/arrear-register?from_month=${encodeURIComponent(strFromMonth)}&to_month=${encodeURIComponent(strToMonth)}&format=json`,
      strMethod: "GET",
      strMenuAction: "SALARY_REGISTER_ARREAR_REGISTER",
    });
    return objResult.Data ?? [];
  },

  /** Same register as CSV, downloaded. */
  async downloadArrearRegisterRange(strFromMonth: string, strToMonth: string): Promise<void> {
    try {
      const objResponse = await axiosInstance.request<Blob>({
        method: ApiRequestMethod.Get,
        url: `${ApiRoutePrefix.ApiV1}/payroll/arrear-register?from_month=${encodeURIComponent(strFromMonth)}&to_month=${encodeURIComponent(strToMonth)}&format=csv`,
        responseType: "blob",
        csrfMenuAction: "SALARY_REGISTER_ARREAR_REGISTER",
      } as ApiRequestConfig);
      const strObjectUrl = URL.createObjectURL(objResponse.data);
      const objAnchor = document.createElement("a");
      objAnchor.href = strObjectUrl;
      objAnchor.download = `arrear_register_${strFromMonth}_${strToMonth}.csv`;
      document.body.appendChild(objAnchor);
      objAnchor.click();
      document.body.removeChild(objAnchor);
      URL.revokeObjectURL(strObjectUrl);
    } catch (objError) {
      throw await createApiRequestError<void>(objError);
    }
  },

  async acknowledgeRunArrears(strRunID: string): Promise<void> {
    await requestApi<unknown>({
      strPath: `/payroll/runs/${strRunID}/arrears/review-ack`,
      strMethod: "POST",
      strMenuAction: "PAYROLL_RUN_FINALIZE",
    });
  },

  /** Starts reprocess in the background and returns at once; follow it with getRunJobStatus. */
  async startReprocessPayrollRun(strRunID: string, strReason: string): Promise<PayrollJobStatus> {
    const objResult = await requestApi<PayrollJobStatus>({
      strPath: `/payroll/runs/${strRunID}/reprocess?blnBackground=true`,
      strMethod: "POST",
      objBody: { strReason },
      strMenuAction: "PAYROLL_RUN_REPROCESS",
    });
    return objResult.Data;
  },

  async getRunJobStatus(strRunID: string): Promise<PayrollJobStatus> {
    const objResult = await requestApi<PayrollJobStatus>({
      strPath: `/payroll/runs/${strRunID}/job-status`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RUN_VIEW",
    });
    return objResult.Data;
  },

  async closePayrollRun(strRunID: string): Promise<PayrollRunDetailRecord> {
    const objResult = await requestApi<PayrollRunDetailRecord>({
      strPath: `/payroll/runs/${strRunID}/close`,
      strMethod: "POST",
      strMenuAction: "PAYROLL_RUN_CLOSE",
    });
    return objResult.Data;
  },

  async reopenPayrollRun(strRunID: string, strReason: string): Promise<PayrollRunDetailRecord> {
    const objResult = await requestApi<PayrollRunDetailRecord>({
      strPath: `/payroll/runs/${strRunID}/reopen`,
      strMethod: "POST",
      objBody: { strReason },
      strMenuAction: "PAYROLL_RUN_REOPEN",
    });
    return objResult.Data;
  },

  async cancelPayrollRun(strRunID: string): Promise<PayrollRunDetailRecord> {
    const objResult = await requestApi<PayrollRunDetailRecord>({
      strPath: `/payroll/runs/${strRunID}/cancel`,
      strMethod: "POST",
      strMenuAction: "PAYROLL_RUN_CANCEL",
    });
    return objResult.Data;
  },

  /** Salary payment holds of a processed run (held / released) and the user's hold/release rights. */
  async getRunPaymentHolds(strRunID: string): Promise<PayrollRunPaymentHoldSummary> {
    const objResult = await requestApi<PayrollRunPaymentHoldSummary>({
      strPath: `/payroll/runs/${strRunID}/payment-holds`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RUN_PAYMENT_HOLD_VIEW",
    });
    return objResult.Data;
  },

  /** Holds the salary payment: no payslip, register or bank file row until released. No reprocess. */
  async holdRunPayments(strRunID: string, lstEmployeeIDs: number[], strReason: string): Promise<PaymentHoldActionResult> {
    const objResult = await requestApi<PaymentHoldActionResult>({
      strPath: `/payroll/runs/${strRunID}/payment-holds/hold`,
      strMethod: "POST",
      objBody: { lstEmployeeIDs, strReason },
      strMenuAction: "PAYROLL_RUN_PAYMENT_HOLD",
    });
    return objResult.Data;
  },

  async releaseRunPayments(strRunID: string, lstEmployeeIDs: number[], strRemarks: string): Promise<PaymentHoldActionResult> {
    const objResult = await requestApi<PaymentHoldActionResult>({
      strPath: `/payroll/runs/${strRunID}/payment-holds/release`,
      strMethod: "POST",
      objBody: { lstEmployeeIDs, strRemarks: strRemarks.trim() || null },
      strMenuAction: "PAYROLL_RUN_PAYMENT_RELEASE",
    });
    return objResult.Data;
  },
};
