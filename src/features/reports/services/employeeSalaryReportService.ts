"use client";

import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { requestEncryptedApi } from "@/Common/utils/apiErrorHandler";

/** Menu code of the Employee Salary Report (Reports Hub > Employee Information). */
export const EMPLOYEE_SALARY_REPORT_MENU = "EMPLOYEE_SALARY_REPORT";

export type EmployeeSalaryComponentColumn = {
  /** Key into a row's dicAmounts ("c<salary component id>"). */
  strKey: string;
  strLabel: string;
  strComponentCode: string | null;
  strGroupCode: "EARNING" | "DEDUCTION" | "EMPLOYER_CONTRIBUTION" | "CTC_PROVISION" | "OTHER";
  /** Column group label: Earnings, Deductions, Employer Contributions, CTC Provisions, Other Components. */
  strGroup: string;
};

export type EmployeeSalaryReportRow = {
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  dtDateOfJoining: string | null;
  dtDateOfExit: string | null;
  strEmploymentStatus: string | null;
  strDepartment: string | null;
  strDesignation: string | null;
  strLocation: string | null;
  strState: string | null;
  strAllocationEntity: string | null;
  strEmployeeCategory: string | null;
  strGrade: string | null;
  strCostCenter: string | null;
  strSalaryStructure: string | null;
  /** The salary revision in force for the month (ISO dates). */
  dtEffectiveFrom: string | null;
  dtEffectiveTo: string | null;
  blnIsCurrent: boolean;
  strRevisionReason: string | null;
  /** Monthly amount per component column key. */
  dicAmounts: Record<string, number>;
  decGrossMonthly: number;
  decTotalDeductions: number;
  decNetMonthly: number;
  decCtcMonthly: number;
  decCtcAnnual: number;
};

export type EmployeeSalaryReportEnvelope = {
  lstItems: EmployeeSalaryReportRow[];
  lstComponentColumns: EmployeeSalaryComponentColumn[];
  intTotal: number;
  strScope: string;
  strMonth: string;
  strMonthLabel: string;
  strCompanyName: string;
};

export type EmployeeSalaryReportFilters = {
  month: string;
  employee_id?: string;
  department_id?: string;
  location_id?: string;
  designation_id?: string;
  allocation_entity_id?: string;
  employee_category_id?: string;
  employment_status?: string;
  /** Date of joining range, ISO YYYY-MM-DD (inclusive). */
  joining_from?: string;
  joining_to?: string;
};

export const employeeSalaryReportService = {
  async getReport(dicFilters: EmployeeSalaryReportFilters): Promise<EmployeeSalaryReportEnvelope> {
    const objParams = new URLSearchParams();
    Object.entries(dicFilters).forEach(([strKey, strValue]) => {
      if (strValue && String(strValue).trim()) objParams.set(strKey, String(strValue).trim());
    });
    const objResult = await requestEncryptedApi<EmployeeSalaryReportEnvelope>({
      strPath: `${ApiRoutePrefix.ApiV1}/reports/employee-salary?${objParams.toString()}`,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: EMPLOYEE_SALARY_REPORT_MENU,
      blnUseAuthHeader: true,
    });
    return objResult.Data;
  },
};
