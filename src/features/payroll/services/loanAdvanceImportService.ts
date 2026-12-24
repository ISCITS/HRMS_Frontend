import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { createApiRequestError, requestEncryptedApi } from "@/Common/utils/apiErrorHandler";
import { axiosInstance, type ApiRequestConfig } from "@/lib/axiosInstance";

export type LoanAdvanceImportStatus = {
  blnEnabled: boolean;
  objLastImport: {
    intImportBatchID: number;
    strFileName: string | null;
    dtImportedOn: string | null;
    intCreatedCount: number;
  } | null;
  /** False when this payroll run cannot take imports (locked, finalized, ...). */
  blnImportEnabled?: boolean;
  strImportDisabledReason?: string | null;
};

export type LoanAdvanceImportPreviewRow = {
  intExcelRowNumber: number | null;
  strEmployeeCode: string;
  strEmployeeName: string | null;
  intEmployeeID: number | null;
  strCategoryCode: string;
  strCategoryName: string | null;
  decRequestedAmount: number | null;
  decInstallmentAmount: number | null;
  intNumberOfInstallments: number | null;
  dtRecoveryStartMonth: string | null;
  dtDisbursementDate: string | null;
  strPaymentModeCode: string;
  strRemarks: string | null;
  strWillCreateAs: "active";
  lstErrors: string[];
  lstWarnings: string[];
};

export type LoanAdvanceImportPreview = {
  strFileName: string | null;
  strFileChecksum: string;
  objSummary: {
    intTotalRows: number;
    intWillCreate: number;
    intError: number;
    intNeedsConfirmation: number;
    decTotalAmount: number;
  };
  lstRows: LoanAdvanceImportPreviewRow[];
};

export type LoanAdvanceImportCommitResult = {
  intImportBatchID: number;
  intCreated: number;
};

export const LOAN_ADVANCE_IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024;

// Loans are imported from the Loans & Advances list (no run: any active employee). The run-scoped
// path (only that run's employees) stays for callers that pass a run.
function importPath(strRunID?: string | null) {
  return strRunID ? `/payroll/runs/${encodeURIComponent(strRunID)}/loan-import` : "/payroll/loans-advances/import";
}
function importMenuAction(strRunID?: string | null) {
  return strRunID ? "PAYROLL_RUN_IMPORT_LOANS" : "LOAN_ADV_CREATE";
}

function saveBlob(objBlob: Blob, strFileName: string) {
  const strObjectUrl = URL.createObjectURL(objBlob);
  const objAnchor = document.createElement("a");
  objAnchor.href = strObjectUrl;
  objAnchor.download = strFileName;
  document.body.appendChild(objAnchor);
  objAnchor.click();
  document.body.removeChild(objAnchor);
  URL.revokeObjectURL(strObjectUrl);
}

export const loanAdvanceImportService = {
  async getStatus(strRunID?: string | null): Promise<LoanAdvanceImportStatus> {
    const objResult = await requestEncryptedApi<LoanAdvanceImportStatus>({
      strPath: `${ApiRoutePrefix.ApiV1}${importPath(strRunID)}/status`,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: importMenuAction(strRunID),
      blnUseAuthHeader: true,
    });
    return objResult.Data;
  },

  async downloadTemplate(strRunID?: string | null): Promise<void> {
    try {
      const objResponse = await axiosInstance.request<Blob>({
        method: ApiRequestMethod.Get,
        url: `${ApiRoutePrefix.ApiV1}${importPath(strRunID)}/template`,
        responseType: "blob",
        csrfMenuAction: importMenuAction(strRunID),
      } as ApiRequestConfig);
      saveBlob(objResponse.data, "loan_advance_import.xlsx");
    } catch (objError) {
      throw await createApiRequestError<void>(objError);
    }
  },

  async previewImport(strRunID: string | null | undefined, objFile: File): Promise<LoanAdvanceImportPreview> {
    const objFormData = new FormData();
    objFormData.append("objFile", objFile);
    try {
      const objResponse = await axiosInstance.request<{ Data: LoanAdvanceImportPreview }>({
        method: ApiRequestMethod.Post,
        url: `${ApiRoutePrefix.ApiV1}${importPath(strRunID)}/preview`,
        data: objFormData,
        csrfMenuAction: importMenuAction(strRunID),
      } as ApiRequestConfig);
      return objResponse.data.Data;
    } catch (objError) {
      throw await createApiRequestError<LoanAdvanceImportPreview>(objError);
    }
  },

  async commitImport(strRunID: string | null | undefined, objPreview: LoanAdvanceImportPreview): Promise<LoanAdvanceImportCommitResult> {
    const lstRows = objPreview.lstRows
      .filter((objRow) => objRow.lstErrors.length === 0)
      .map((objRow) => ({
        intExcelRowNumber: objRow.intExcelRowNumber,
        strEmployeeCode: objRow.strEmployeeCode,
        strCategoryCode: objRow.strCategoryCode,
        decRequestedAmount: objRow.decRequestedAmount,
        decInstallmentAmount: objRow.decInstallmentAmount,
        intNumberOfInstallments: objRow.intNumberOfInstallments,
        dtRecoveryStartMonth: objRow.dtRecoveryStartMonth,
        dtDisbursementDate: objRow.dtDisbursementDate,
        strPaymentModeCode: objRow.strPaymentModeCode,
        strRemarks: objRow.strRemarks,
      }));
    const objResult = await requestEncryptedApi<LoanAdvanceImportCommitResult>({
      strPath: `${ApiRoutePrefix.ApiV1}${importPath(strRunID)}/commit`,
      strMethod: ApiRequestMethod.Post,
      objBody: {
        strFileName: objPreview.strFileName,
        strFileChecksum: objPreview.strFileChecksum,
        intFileRowCount: objPreview.objSummary.intTotalRows,
        lstRows,
      },
      strMenuAction: importMenuAction(strRunID),
      blnUseAuthHeader: true,
    });
    return objResult.Data;
  },

  downloadErrorRows(objPreview: LoanAdvanceImportPreview) {
    const lstHeader = ["Row", "Employee Code", "Employee Name", "Problem"];
    const lstLines = objPreview.lstRows
      .filter((objRow) => objRow.lstErrors.length > 0)
      .map((objRow) => [String(objRow.intExcelRowNumber ?? ""), objRow.strEmployeeCode, objRow.strEmployeeName ?? "", objRow.lstErrors.join(" ")]);
    const strCsv = [lstHeader, ...lstLines]
      .map((lstCells) => lstCells.map((strCell) => `"${String(strCell).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    saveBlob(new Blob([`﻿${strCsv}`], { type: "text/csv;charset=utf-8" }), "loan_advance_import_errors.csv");
  },
};
