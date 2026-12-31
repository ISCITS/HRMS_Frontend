"use client";

import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { createApiRequestError, requestEncryptedApi } from "@/Common/utils/apiErrorHandler";
import { axiosInstance, type ApiRequestConfig } from "@/lib/axiosInstance";

const strBasePath = `${ApiRoutePrefix.ApiV1}/account-code-masters`;
const menuAction = (strAction: string) => `ACCOUNT_CONFIGURATION_${strAction}`;

/** strAccountType empty = taken from the description. */
export type GlAccountForm = { strAccountCode: string; strAccountDescription: string; strAccountType: string; blnIsActive: boolean };
export type GlAccountRecord = GlAccountForm & { intID: number };

/**
 * strPayCode is the Component Code of the salary component; strClientPayCode the client's own number (101).
 * strPayCode empty = a client number no component uses; intID below 0 = nothing is mapped to it yet.
 */
export type PayCodeRecord = {
  intID: number; strPayCode: string; strDescription: string; strClientPayCode: string; strClientDescription: string; lstComponentKeys: string[];
};

export type AccountMappingSaveRow = {
  intID: number | null;
  intPayCodeID: number | null;
  strPaymentMode: string;
  strEmployeeCategory: string;
  intDrAccountID: number;
  intCrAccountID: number;
  blnIsActive: boolean;
};
export type AccountMappingCopy = {
  intFromEntityID: number;
  intToEntityID: number;
  strFromCategory: string | null;
  strToCategory: string | null;
  blnReplace: boolean;
};
export type AccountMappingRecord = {
  intID: number;
  intAllocationEntityID: number;
  strSiteName: string;
  strEntityName: string;
  intPayCodeID: number;
  strPayCode: string;
  strDescription: string;
  strPaymentMode: string;
  strEmployeeCategory: string;
  intDrAccountID: number;
  strDrAccountCode: string;
  strDrAccountDescription: string;
  intCrAccountID: number;
  strCrAccountCode: string;
  strCrAccountDescription: string;
  strTransactionMode: string;
  blnIsActive: boolean;
};

export type AccountCodeOptions = {
  lstEntities: Array<{ intID: number; strEntityName: string; blnIsActive: boolean }>;
  lstCategories: string[];
  lstPaymentModes: string[];
  lstAccountTypes: string[];
  /** blnPosted false = never part of the entries (CTC provisions), so no pay code is needed. */
  lstComponentKeys: Array<{ strKey: string; strPayCode: string; strLabel: string; strType: string; blnPosted: boolean }>;
  /** Months with a processed run, newest first. */
  lstMonths: string[];
};

/** A payroll amount of the month without an account code; decAmount only for users who may open the report. */
export type MissingAccountCode = {
  intID: number;
  intPayCodeID: number | null;
  strPayCode: string;
  strDescription: string;
  strComponentKey: string;
  strPaymentMode: string;
  strEmployeeCategory: string;
  strTransactionMode: string;
  strIssue: string;
  decAmount: number | null;
};

export type FnfMonthBasis = "LAST_WORKING_DAY" | "SETTLEMENT_MONTH";
export type VoucherSettings = {
  strReportTitle: string;
  strFnfMonthBasis: FnfMonthBasis;
  lstSites: Array<{ intAllocationEntityID: number; strEntityName: string; strSiteCode: string; strCompanyName: string }>;
};

export type AccountCodeMasters = { lstMappings: AccountMappingRecord[]; lstGlAccounts: GlAccountRecord[]; lstPayCodes: PayCodeRecord[] };

export type AccountMappingImportPreview = {
  strFileSite: string;
  strEntityName: string;
  lstRows: Array<{
    intExcelRowNumber: number;
    strStatus: "New" | "Update" | "No Change" | "Error";
    lstMessages: string[];
    strPayCode: string;
    strDescription: string;
    strPaymentMode: string;
    strEmployeeCategory: string;
    strDrAccountCode: string;
    strCrAccountCode: string;
  }>;
  lstPayCodes: Array<{ strPayCode: string; strDescription: string; lstComponentKeys: string[]; strComponents: string; blnIsNew: boolean; blnClientCode: boolean }>;
  intRowCount: number;
  intNewCount: number;
  intUpdateCount: number;
  intNoChangeCount: number;
  intErrorCount: number;
};
export type AccountMappingImportResult = { intCreatedCount: number; intUpdatedCount: number; intUnchangedCount: number; intSkippedCount: number };

async function requestMaster<TData>(strPath: string, strMethod: ApiRequestMethod, strAction: string, objBody?: unknown): Promise<TData> {
  const objResult = await requestEncryptedApi<TData>({
    strPath: `${strBasePath}/${strPath}`, strMethod, objBody, strMenuAction: menuAction(strAction), blnUseAuthHeader: true,
  });
  return objResult.Data;
}

async function postFile<TData>(strStep: "preview" | "commit", intAllocationEntityID: number, objFile: File): Promise<TData> {
  const objFormData = new FormData();
  objFormData.append("intAllocationEntityID", String(intAllocationEntityID));
  objFormData.append("objFile", objFile);
  try {
    const objResponse = await axiosInstance.request<{ Data: TData }>({
      method: ApiRequestMethod.Post,
      url: `${strBasePath}/import/${strStep}`,
      data: objFormData,
      csrfMenuAction: menuAction("IMPORT"),
    } as ApiRequestConfig);
    return objResponse.data.Data;
  } catch (objError) {
    throw await createApiRequestError<TData>(objError);
  }
}

export const accountCodeMappingService = {
  getOptions: () => requestMaster<AccountCodeOptions>("options", ApiRequestMethod.Get, "VIEW"),

  async getMasters(): Promise<AccountCodeMasters> {
    const [lstMappings, lstGlAccounts, lstPayCodes] = await Promise.all([
      requestMaster<AccountMappingRecord[]>("mappings", ApiRequestMethod.Get, "VIEW"),
      requestMaster<GlAccountRecord[]>("gl-accounts", ApiRequestMethod.Get, "VIEW"),
      requestMaster<PayCodeRecord[]>("pay-codes", ApiRequestMethod.Get, "VIEW"),
    ]);
    return { lstMappings: lstMappings ?? [], lstGlAccounts: lstGlAccounts ?? [], lstPayCodes: lstPayCodes ?? [] };
  },

  async saveGlAccount(objForm: GlAccountForm, intID: number | null): Promise<void> {
    await requestMaster(intID ? `gl-accounts/${intID}` : "gl-accounts", intID ? ApiRequestMethod.Put : ApiRequestMethod.Post, intID ? "EDIT" : "ADD", objForm);
  },

  async removeGlAccount(intID: number): Promise<void> {
    await requestMaster(`gl-accounts/${intID}`, ApiRequestMethod.Delete, "DELETE");
  },

  /** All changes of one site's grid, saved together or not at all. */
  saveMappings: (intAllocationEntityID: number, lstRows: AccountMappingSaveRow[], lstDeletedIDs: number[]) =>
    requestMaster<unknown>("mappings", ApiRequestMethod.Put, "EDIT", { intAllocationEntityID, lstRows, lstDeletedIDs }),
  copyMappings: (objBody: AccountMappingCopy) =>
    requestMaster<{ intCreatedCount: number; intUpdatedCount: number; intSkippedCount: number }>("mappings/copy", ApiRequestMethod.Post, "EDIT", objBody),
  loadClientSheet: (intAllocationEntityID: number, blnStaffPAsStaff: boolean) =>
    requestMaster<{ intCreatedCount: number }>("mappings/client-sheet", ApiRequestMethod.Post, "EDIT", { intAllocationEntityID, blnStaffPAsStaff }),
  async getMissing(strMonth: string, intAllocationEntityID: number): Promise<MissingAccountCode[]> {
    const objData = await requestMaster<{ lstMissing: MissingAccountCode[] }>(`coverage?month=${strMonth}&site=${intAllocationEntityID}`, ApiRequestMethod.Get, "VIEW");
    return objData.lstMissing ?? [];
  },
  savePayCodeLinks: (lstLinks: Array<{ strComponentKey: string; intPayCodeID: number | null }>) =>
    requestMaster<unknown>("pay-codes/links", ApiRequestMethod.Put, "EDIT", { lstLinks }),
  getVoucherSettings: () => requestMaster<VoucherSettings>("voucher-settings", ApiRequestMethod.Get, "VIEW"),
  saveVoucherSettings: (objSettings: VoucherSettings) => requestMaster<VoucherSettings>("voucher-settings", ApiRequestMethod.Put, "EDIT", objSettings),

  previewImport: (intAllocationEntityID: number, objFile: File) => postFile<AccountMappingImportPreview>("preview", intAllocationEntityID, objFile),
  commitImport: (intAllocationEntityID: number, objFile: File) => postFile<AccountMappingImportResult>("commit", intAllocationEntityID, objFile),
};
