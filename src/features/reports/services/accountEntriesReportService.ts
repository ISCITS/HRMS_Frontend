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

export type VoucherLine = {
  strAccountCode: string;
  strAccountDescription: string;
  strAccountType: string;
  decDebit: number;
  decCredit: number;
};

type VoucherAmounts = { lstLines: VoucherLine[]; decDebitTotal: number; decCreditTotal: number };

/** Where a saved voucher stands in the finance department's accounts system. */
export type VoucherPosting = {
  /** UNCONFIRMED = sent without a clear answer. */
  strStatus: "POSTED" | "FAILED" | "UNCONFIRMED";
  /** Marked by a user, not answered by the accounts system. */
  blnManual: boolean;
  strReferenceNo: string;
  strMessage: string;
  dtUpdatedOn: string;
  strUpdatedBy: string;
};

/** A voucher given to finance. Number 1 is the month's voucher, 2 and up hold differences only. */
export type SavedVoucher = VoucherAmounts & {
  intID: number;
  intSequence: number;
  strVoucherTitle: string;
  strSiteCode: string;
  strCompanyName: string;
  dtSavedOn: string;
  strSavedBy: string;
  dicPosting?: VoucherPosting | null;
};

/** One site's Journal Voucher: a line per account, in the client's order. */
export type JournalVoucher = {
  intAllocationEntityID: number | null;
  strSiteCode: string;
  strCompanyName: string;
  lstLines: VoucherLine[];
  decDebitTotal: number;
  decCreditTotal: number;
  /** Amounts without account codes, so not on the voucher. */
  decMissing: number;
  lstSaved?: SavedVoucher[];
  /** What changed since the last saved voucher; null when nothing did or part of the month is shown. */
  dicDifference?: VoucherAmounts | null;
  /** Marks what Save would store; null when there is nothing to save. */
  strVersion?: string | null;
};

export type VoucherCheck = {
  strCheck: string;
  strStatus: "OK" | "Check" | "Info";
  strRemark: string;
  decEntries: number | null;
  decPayroll: number | null;
  decDifference: number | null;
  /** This failed check stops Save Voucher. */
  blnBlocksSave?: boolean;
};

export type AccountEntriesReport = {
  strMonth: string;
  strVoucherTitle: string;
  lstVouchers: JournalVoucher[];
  /** False when vouchers cannot be saved here: database not updated yet, or the user sees some employees only. */
  blnVoucherSaving?: boolean;
  /** False until the database has the posting table. */
  blnVoucherPosting?: boolean;
  /** False until the accounts system's API is connected. */
  blnPostingConnected?: boolean;
  lstChecks: VoucherCheck[];
  /** Every check passed; until then the voucher file is a draft. */
  blnReady: boolean;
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

async function postVoucher(strPath: string, strAction: string, objBody: Record<string, unknown>): Promise<void> {
  await requestEncryptedApi<unknown>({
    strPath: `${ApiRoutePrefix.ApiV1}/reports/account-entries/vouchers${strPath}`,
    strMethod: ApiRequestMethod.Post,
    objBody,
    strMenuAction: `REPORT_ACCOUNT_ENTRIES_${strAction}`,
    blnUseAuthHeader: true,
  });
}

export const accountEntriesReportService = {
  saveVoucher: (strMonth: string, intAllocationEntityID: number, strVersion: string) =>
    postVoucher("", "VOUCHER_SAVE", { strMonth, intAllocationEntityID, strVersion }),

  cancelVoucher: (intID: number, strReason: string) => postVoucher(`/${intID}/cancel`, "VOUCHER_CANCEL", { strReason }),

  postVoucher: (intID: number) => postVoucher(`/${intID}/post`, "VOUCHER_POST", {}),

  /** strNote = the reference number when posted, the reason when not. */
  markVoucher: (intID: number, blnPosted: boolean, strNote: string) => postVoucher(`/${intID}/posting`, "VOUCHER_POST", { blnPosted, strNote }),

  /** The entries by pay code as they were when the voucher was saved. */
  getVoucherEntries: (intID: number) => getReportData<AccountEntryRow[]>(`/vouchers/${intID}/entries`),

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
