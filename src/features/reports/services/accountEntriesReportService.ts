"use client";

import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { requestEncryptedApi } from "@/Common/utils/apiErrorHandler";

const REPORT_VIEW = "REPORT_ACCOUNT_ENTRIES_VIEW";

export type AccountEntryRow = {
  intID: number;
  strSite: string;
  strPayCode: string;
  strDescription: string;
  strPaymentMode: string;
  strEmployeeCategory: string;
  strDrAccountCode: string;
  strDrAccountDescription: string;
  strCrAccountCode: string;
  strCrAccountDescription: string;
  strTransactionMode: string;
  blnMapped: boolean;
  /** Why the amount has no account codes; empty when it is mapped. */
  strIssue: string;
  decAmount: number;
};

export type AccountEntriesReport = {
  strMonth: string;
  /** No mapping is saved yet: the account codes come from the client's sample sheet. */
  blnDefaultMapping: boolean;
  lstItems: AccountEntryRow[];
  decTotal: number;
  intUnmappedCount: number;
  decUnmappedTotal: number;
  dicBalance: {
    decPayments: number;
    decEmployerContributions: number;
    decRecoveries: number;
    decNetPay: number;
    decDifference: number;
    blnBalanced: boolean;
  };
  intHeldEmployees: number;
  intFnfNotInRun: number;
  intFnfNotApproved: number;
};

type Option = { strValue: string; strLabel: string };

export type AccountEntriesOptions = {
  lstRuns: Array<Option & { strMonth: string }>;
  strLatestMonth: string;
  lstSites: Option[];
  lstCategories: string[];
  lstEmployees: Option[];
  lstDepartments: string[];
  lstLocations: string[];
};

export type AccountEntriesFilters = {
  strPayrollMonth: string;
  strPayrollRun: string;
  strSites: string;
  strCategories: string;
  strEmployees: string;
  strDepartment: string;
  strLocation: string;
};

async function getReportData<TData>(strPath: string, objQueryParams?: Record<string, string | undefined>): Promise<TData> {
  const objResult = await requestEncryptedApi<TData>({
    strPath: `${ApiRoutePrefix.ApiV1}/reports/account-entries${strPath}`,
    strMethod: ApiRequestMethod.Get,
    objQueryParams,
    strMenuAction: REPORT_VIEW,
    blnUseAuthHeader: true,
  });
  return objResult.Data;
}

export const accountEntriesReportService = {
  getOptions(): Promise<AccountEntriesOptions> {
    return getReportData<AccountEntriesOptions>("/options");
  },

  getReport(objFilters: AccountEntriesFilters): Promise<AccountEntriesReport> {
    return getReportData<AccountEntriesReport>("", {
      month: objFilters.strPayrollMonth,
      run: objFilters.strPayrollRun || undefined,
      sites: objFilters.strSites || undefined,
      categories: objFilters.strCategories || undefined,
      employees: objFilters.strEmployees || undefined,
      department: objFilters.strDepartment.trim() || undefined,
      location: objFilters.strLocation.trim() || undefined,
    });
  },
};
