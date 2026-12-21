"use client";

import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { createApiRequestError, requestEncryptedApi } from "@/Common/utils/apiErrorHandler";
import { axiosInstance, type ApiRequestConfig } from "@/lib/axiosInstance";

const strBasePath = `${ApiRoutePrefix.ApiV1}/account-code-masters`;
const menuAction = (strAction: string) => `ACCOUNT_CODE_MAPPING_${strAction}`;

export type GlAccountForm = { strAccountCode: string; strAccountDescription: string; blnIsActive: boolean };
export type GlAccountRecord = GlAccountForm & { intID: number };

export type PayCodeForm = { strPayCode: string; strDescription: string; lstComponentKeys: string[]; blnIsActive: boolean };
export type PayCodeRecord = PayCodeForm & { intID: number };

export type AccountMappingForm = {
  intAllocationEntityID: number | null;
  strSiteName: string;
  intPayCodeID: number | null;
  strPaymentMode: string;
  strEmployeeCategory: string;
  intDrAccountID: number | null;
  intCrAccountID: number | null;
  blnIsActive: boolean;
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
  lstTransactionModes: string[];
  lstComponentKeys: Array<{ strKey: string; strLabel: string }>;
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
  lstPayCodes: Array<{ strPayCode: string; strDescription: string; lstComponentKeys: string[]; strComponents: string; blnIsNew: boolean }>;
  intRowCount: number;
  intNewCount: number;
  intUpdateCount: number;
  intNoChangeCount: number;
  intErrorCount: number;
};
export type AccountMappingImportResult = { intCreatedCount: number; intUpdatedCount: number; intUnchangedCount: number; intSkippedCount: number };

type MasterPath = "gl-accounts" | "pay-codes" | "mappings";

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

  async save(strPath: MasterPath, objForm: GlAccountForm | PayCodeForm | AccountMappingForm, intID: number | null): Promise<void> {
    await requestMaster(
      intID ? `${strPath}/${intID}` : strPath, intID ? ApiRequestMethod.Put : ApiRequestMethod.Post, intID ? "EDIT" : "ADD", objForm,
    );
  },

  async remove(strPath: MasterPath, intID: number): Promise<void> {
    await requestMaster(`${strPath}/${intID}`, ApiRequestMethod.Delete, "DELETE");
  },

  previewImport: (intAllocationEntityID: number, objFile: File) => postFile<AccountMappingImportPreview>("preview", intAllocationEntityID, objFile),
  commitImport: (intAllocationEntityID: number, objFile: File) => postFile<AccountMappingImportResult>("commit", intAllocationEntityID, objFile),
};
