"use client";

import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { requestEncryptedApi } from "@/Common/utils/apiErrorHandler";

export type SalaryRegisterRow = {
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  // ISO "YYYY-MM-DD" (null when not recorded).
  dtDateOfJoining?: string | null;
  strDepartment: string | null;
  strDesignation: string | null;
  strLocation: string | null;
  strAllocationEntity: string | null;
  strEmployeeCategory: string | null;
  strState: string | null;
  strPayCycle: string | null;
  strEmploymentStatus: string | null;
  strCostCenter: string | null;
  strGrade: string | null;
  strPaymentMode: string | null;
  strWorkgroup: string | null;
  strBankName: string | null;
  strBranchName: string | null;
  strAccountNumber: string | null;
  strIfscCode: string | null;
  strPanNumber: string | null;
  strUanNumber: string | null;
  strDataSource: "Processed" | "Configured";
  decTotalPresentDays: number | null;
  dicPayments: Record<string, number>;
  dicRecoveries: Record<string, number>;
  decGrossEarning: number;
  decGrossDeduction: number;
  decNetEarning: number;
  blnStatutoryPending: boolean;
  // System-calculated TDS and the source of the deducted TDS (processed rows only).
  decSystemTds?: number | null;
  strTdsSource?: string | null;
};

export type SalaryRegisterRun = {
  intPayrollRunID: number;
  strRunCode: string;
  strRunName: string;
  strRunStatus: string;
};

export type SalaryRegisterEnvelope = {
  lstItems: SalaryRegisterRow[];
  intTotal: number;
  intPage: number;
  intPageSize: number;
  strScope: string;
  strMonth: string;
  strMonthLabel: string;
  strCompanyName: string;
  lstPaymentColumns: string[];
  lstRecoveryColumns: string[];
  // Payment/Recovery column labels that come from arrear lines (subset of the two lists above).
  lstArrearColumns?: string[];
};

function buildQuery(dicFilters: Record<string, string | number | undefined | null>): string {
  const objParams = new URLSearchParams();
  Object.entries(dicFilters).forEach(([strKey, objValue]) => {
    if (objValue !== undefined && objValue !== null && String(objValue).trim() !== "") {
      objParams.set(strKey, String(objValue).trim());
    }
  });
  const strQuery = objParams.toString();
  return strQuery ? `?${strQuery}` : "";
}

// Fetch all matching pages so client pagination, export and totals use the same dataset.
// Must stay <= the backend route's page_size cap (see getSalaryRegisterReport in ReportRoutes.py).
const REPORT_PAGE_SIZE = 1000;

export const salaryRegisterReportService = {
  async getSalaryRegister(dicFilters: Record<string, string | number | undefined>): Promise<SalaryRegisterEnvelope> {
    async function fetchPage(page: number) {
      const strQuery = buildQuery({ ...dicFilters, page, page_size: REPORT_PAGE_SIZE });
      const result = await requestEncryptedApi<SalaryRegisterEnvelope>({
        strPath: `${ApiRoutePrefix.ApiV1}/reports/salary/register${strQuery}`,
        strMethod: ApiRequestMethod.Get,
        strMenuAction: "SALARY_REGISTER",
        blnUseAuthHeader: true,
      });
      return result.Data;
    }
    const first = await fetchPage(1);
    const items = [...first.lstItems];
    for (let page = 2; items.length < first.intTotal; page += 1) {
      const next = await fetchPage(page);
      if (!next.lstItems.length) throw new Error("The report changed while loading. Please search again.");
      items.push(...next.lstItems);
    }
    return { ...first, lstItems: items };
  },
  /** The month's processed salary runs ("YYYY-MM"): choices of the Payroll Run filter, newest first. */
  async getRuns(strPeriod: string): Promise<SalaryRegisterRun[]> {
    const [strYear, strMonth] = strPeriod.split("-");
    const result = await requestEncryptedApi<{ lstRuns: SalaryRegisterRun[] }>({
      strPath: `${ApiRoutePrefix.ApiV1}/reports/salary/register/runs${buildQuery({ year: strYear, month: Number(strMonth) })}`,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: "SALARY_REGISTER",
      blnUseAuthHeader: true,
    });
    return result.Data?.lstRuns ?? [];
  },
  /** "YYYY-MM" of the latest processed / finalized salary run, or null when none is processed yet. */
  async getLatestProcessedPeriod(): Promise<string | null> {
    const result = await requestEncryptedApi<{ strPeriod: string | null }>({
      strPath: `${ApiRoutePrefix.ApiV1}/reports/salary/register/latest-period`,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: "SALARY_REGISTER",
      blnUseAuthHeader: true,
    });
    return result.Data?.strPeriod ?? null;
  },
};
