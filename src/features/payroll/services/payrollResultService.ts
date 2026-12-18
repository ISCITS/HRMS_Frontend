import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { requestEncryptedApi, type ApiEnvelope } from "@/Common/utils/apiErrorHandler";
import type {
  PaymentHoldFilter,
  PayrollResultDetailRecord,
  PayrollResultListRecord,
  StatutoryReportCode,
  StatutoryReportRow,
  TaxCalculationDetailRecord,
  TdsReportRow,
  VariablePayRegisterRow,
} from "@/features/payroll/types";
import type { PayslipFilterLookup } from "@/features/payroll/utils/payslipListFilters";

export type PayrollReportFilterLookup = {
  lstEmployees: Array<{ intEmployeeID: number; strEmployeeCode: string; strEmployeeName: string }>;
  lstRuns: Array<{ strRunCode: string; strRunName: string; dtPayrollMonth: string | null; strRunStatus?: string | null }>;
  lstDepartments: string[];
  lstLocations: string[];
  lstAllocationEntities: string[];
  lstStatuses: string[];
  lstVariablePayTypes: string[];
};

async function requestApi<TData>(objOptions: {
  strPath: string;
  strMethod: ApiRequestMethod | "GET";
  strMenuAction: string;
}): Promise<ApiEnvelope<TData>> {
  return requestEncryptedApi<TData>({
    strPath: `${ApiRoutePrefix.ApiV1}${objOptions.strPath}`,
    strMethod: objOptions.strMethod as ApiRequestMethod,
    strMenuAction: objOptions.strMenuAction,
    blnUseAuthHeader: true,
  });
}

export const payrollResultService = {
  async getPayrollResults(objFilters?: {
    strSearchEmployee?: string;
    strSearchRun?: string;
    strStatus?: string;
    strDepartment?: string;
    strLocation?: string;
    strAllocationEntity?: string;
    strPayrollMonth?: string;
    /** Payslip screens: every employee whose run has payslips (Processed or Finalized). */
    blnGeneratedPayslipsOnly?: boolean;
    /** ESS: only runs released to employees by the payslip template's release policy. */
    blnEssReleasedOnly?: boolean;
    strPayrollRunID?: string;
    /** Skip the per-employee calculation snapshot/trace (~7 KB each); list screens never show them. */
    blnExcludeCalculationDetails?: boolean;
    /** Salary payment hold: "not_held" leaves held employees out (registers, bank file), "held" keeps only them. */
    strPaymentHold?: PaymentHoldFilter;
    /** Bank Transfer File: also return the full account number (needs the "view_full_account" right). */
    blnFullBankAccount?: boolean;
    /** Status of the payroll run; strStatus is the result's own status, which is always "Calculated". */
    strRunStatus?: string;
  }): Promise<PayrollResultListRecord[]> {
    const objParams = new URLSearchParams();
    if (objFilters?.strRunStatus?.trim() && objFilters.strRunStatus !== "All") {
      objParams.set("strRunStatus", objFilters.strRunStatus.trim());
    }
    if (objFilters?.strPaymentHold && objFilters.strPaymentHold !== "all") {
      objParams.set("strPaymentHold", objFilters.strPaymentHold);
    }
    if (objFilters?.blnFullBankAccount) {
      objParams.set("blnFullBankAccount", "true");
    }
    if (objFilters?.blnExcludeCalculationDetails) {
      objParams.set("blnExcludeCalculationDetails", "true");
    }
    if (objFilters?.strPayrollRunID?.trim()) {
      objParams.set("strPayrollRunID", objFilters.strPayrollRunID.trim());
    }
    if (objFilters?.strSearchEmployee?.trim()) {
      objParams.set("strSearchEmployee", objFilters.strSearchEmployee.trim());
    }
    if (objFilters?.strSearchRun?.trim()) {
      objParams.set("strSearchRun", objFilters.strSearchRun.trim());
    }
    if (objFilters?.strStatus?.trim() && objFilters.strStatus !== "All") {
      objParams.set("strStatus", objFilters.strStatus.trim());
    }
    if (objFilters?.strDepartment?.trim()) {
      objParams.set("strDepartment", objFilters.strDepartment.trim());
    }
    if (objFilters?.strLocation?.trim()) {
      objParams.set("strLocation", objFilters.strLocation.trim());
    }
    if (objFilters?.strAllocationEntity?.trim()) {
      objParams.set("strAllocationEntity", objFilters.strAllocationEntity.trim());
    }
    if (objFilters?.strPayrollMonth?.trim()) {
      objParams.set("strPayrollMonth", objFilters.strPayrollMonth.trim());
    }
    if (objFilters?.blnGeneratedPayslipsOnly) {
      objParams.set("blnGeneratedPayslipsOnly", "true");
    }
    if (objFilters?.blnEssReleasedOnly) {
      objParams.set("blnEssReleasedOnly", "true");
    }
    const strQuery = objParams.toString();
    const objResult = await requestApi<PayrollResultListRecord[]>({
      strPath: `/payroll/results${strQuery ? `?${strQuery}` : ""}`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RESULT_LIST",
    });
    return objResult.Data;
  },

  /** Payslips screen dropdown choices (employees and runs with payslips) - no payroll figures. */
  async getPayslipFilterOptions(blnEssReleasedOnly = false): Promise<PayslipFilterLookup> {
    const objResult = await requestApi<PayslipFilterLookup>({
      strPath: `/payroll/results/payslip-filter-options${blnEssReleasedOnly ? "?blnEssReleasedOnly=true" : ""}`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RESULT_LIST",
    });
    return objResult.Data;
  },

  /** Payroll report screens' dropdown choices (employees, runs, months, departments, ...) - no figures. */
  async getPayrollReportFilterOptions(blnVariablePayRunsOnly = false): Promise<PayrollReportFilterLookup> {
    const objResult = await requestApi<PayrollReportFilterLookup>({
      strPath: `/payroll/results/report-filter-options${blnVariablePayRunsOnly ? "?blnVariablePayRunsOnly=true" : ""}`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RESULT_LIST",
    });
    return objResult.Data;
  },

  async getPayrollResultById(
    strResultID: string
  ): Promise<PayrollResultDetailRecord> {
    const objResult = await requestApi<PayrollResultDetailRecord>({
      strPath: `/payroll/results/${strResultID}`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RESULT_VIEW",
    });
    return objResult.Data;
  },

  async getStatutoryReportRows(objFilters?: {
    strSearchEmployee?: string;
    strSearchRun?: string;
    strStatus?: string;
    strDepartment?: string;
    strLocation?: string;
    strAllocationEntity?: string;
    strPayrollMonth?: string;
    strStatutoryCode?: StatutoryReportCode;
  }): Promise<StatutoryReportRow[]> {
    const objParams = new URLSearchParams();
    if (objFilters?.strSearchEmployee?.trim()) {
      objParams.set("strSearchEmployee", objFilters.strSearchEmployee.trim());
    }
    if (objFilters?.strSearchRun?.trim()) {
      objParams.set("strSearchRun", objFilters.strSearchRun.trim());
    }
    if (objFilters?.strStatus?.trim() && objFilters.strStatus !== "All") {
      objParams.set("strStatus", objFilters.strStatus.trim());
    }
    if (objFilters?.strDepartment?.trim()) {
      objParams.set("strDepartment", objFilters.strDepartment.trim());
    }
    if (objFilters?.strLocation?.trim()) {
      objParams.set("strLocation", objFilters.strLocation.trim());
    }
    if (objFilters?.strAllocationEntity?.trim()) {
      objParams.set("strAllocationEntity", objFilters.strAllocationEntity.trim());
    }
    if (objFilters?.strPayrollMonth?.trim()) {
      objParams.set("strPayrollMonth", objFilters.strPayrollMonth.trim());
    }
    if (objFilters?.strStatutoryCode && objFilters.strStatutoryCode !== "ALL") {
      objParams.set("strStatutoryCode", objFilters.strStatutoryCode);
    }
    const strQuery = objParams.toString();
    const objResult = await requestApi<StatutoryReportRow[]>({
      strPath: `/payroll/results/statutory-report${strQuery ? `?${strQuery}` : ""}`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RESULT_LIST",
    });
    return objResult.Data;
  },

  async getTdsReportRows(objFilters?: {
    strSearchEmployee?: string;
    strSearchRun?: string;
    strStatus?: string;
    strDepartment?: string;
    strLocation?: string;
    strAllocationEntity?: string;
    strPayrollMonth?: string;
  }): Promise<TdsReportRow[]> {
    const objParams = new URLSearchParams();
    if (objFilters?.strSearchEmployee?.trim()) {
      objParams.set("strSearchEmployee", objFilters.strSearchEmployee.trim());
    }
    if (objFilters?.strSearchRun?.trim()) {
      objParams.set("strSearchRun", objFilters.strSearchRun.trim());
    }
    if (objFilters?.strStatus?.trim() && objFilters.strStatus !== "All") {
      objParams.set("strStatus", objFilters.strStatus.trim());
    }
    if (objFilters?.strDepartment?.trim()) {
      objParams.set("strDepartment", objFilters.strDepartment.trim());
    }
    if (objFilters?.strLocation?.trim()) {
      objParams.set("strLocation", objFilters.strLocation.trim());
    }
    if (objFilters?.strAllocationEntity?.trim()) {
      objParams.set("strAllocationEntity", objFilters.strAllocationEntity.trim());
    }
    if (objFilters?.strPayrollMonth?.trim()) {
      objParams.set("strPayrollMonth", objFilters.strPayrollMonth.trim());
    }
    const strQuery = objParams.toString();
    const objResult = await requestApi<TdsReportRow[]>({
      strPath: `/payroll/results/tds-report${strQuery ? `?${strQuery}` : ""}`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RESULT_LIST",
    });
    return objResult.Data;
  },

  async getVariablePayRegisterRows(objFilters?: {
    strSearchEmployee?: string;
    strSearchRun?: string;
    strStatus?: string;
    strPayrollMonth?: string;
    strVariablePayType?: string;
    strAllocationEntity?: string;
  }): Promise<VariablePayRegisterRow[]> {
    const objParams = new URLSearchParams();
    if (objFilters?.strSearchEmployee?.trim()) {
      objParams.set("strSearchEmployee", objFilters.strSearchEmployee.trim());
    }
    if (objFilters?.strSearchRun?.trim()) {
      objParams.set("strSearchRun", objFilters.strSearchRun.trim());
    }
    if (objFilters?.strStatus?.trim() && objFilters.strStatus !== "All") {
      objParams.set("strStatus", objFilters.strStatus.trim());
    }
    if (objFilters?.strPayrollMonth?.trim()) {
      objParams.set("strPayrollMonth", objFilters.strPayrollMonth.trim());
    }
    if (objFilters?.strVariablePayType?.trim()) {
      objParams.set("strVariablePayType", objFilters.strVariablePayType.trim());
    }
    if (objFilters?.strAllocationEntity?.trim()) {
      objParams.set("strAllocationEntity", objFilters.strAllocationEntity.trim());
    }
    const strQuery = objParams.toString();
    const objResult = await requestApi<VariablePayRegisterRow[]>({
      strPath: `/payroll/results/variable-pay-register${strQuery ? `?${strQuery}` : ""}`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RESULT_LIST",
    });
    return objResult.Data;
  },

  async getTaxCalculationDetails(
    strResultID: string
  ): Promise<TaxCalculationDetailRecord> {
    const objResult = await requestApi<TaxCalculationDetailRecord>({
      strPath: `/payroll/results/${strResultID}/tax-information`,
      strMethod: "GET",
      strMenuAction: "PAYROLL_RESULT_VIEW",
    });
    return objResult.Data;
  },
};
