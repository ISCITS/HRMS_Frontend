import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { createApiRequestError } from "@/Common/utils/apiErrorHandler";
import { axiosInstance, type ApiRequestConfig } from "@/lib/axiosInstance";

export type ShiftImportOutcome = "assign" | "unchanged" | "error";

export type ShiftImportRow = {
  intExcelRowNumber: number;
  strEmployeeCode: string;
  strEmployeeName: string | null;
  intEmployeeID: number | null;
  strShiftInFile: string;
  intPolicyID: number | null;
  strShiftName: string | null;
  strCurrentShift: string | null;
  strOutcome: ShiftImportOutcome;
  lstErrors: string[];
  lstWarnings: string[];
};

export type ShiftImportPreview = {
  strFileName: string | null;
  strFileChecksum: string;
  dtEffectiveFrom: string;
  objSummary: { intTotalRows: number; intWillAssign: number; intUnchanged: number; intError: number; intWarning: number };
  lstRows: ShiftImportRow[];
};

export type ShiftImportResult = {
  intAssigned: number;
  intPreviousClosed: number;
  intUnchanged: number;
  intSkippedWithErrors: number;
};

export const SHIFT_IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024;

const strBasePath = `${ApiRoutePrefix.ApiV1}/attendance/policies/assignments/import`;
const ATTENDANCE_MANAGE = "ATTENDANCE_MANAGE";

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

// FormData bodies skip JSON payload-encryption (see axiosInstance.ts), so these call axiosInstance
// directly, the same as attendanceService.previewImport.
export const shiftAssignmentImportService = {
  async downloadTemplate(): Promise<void> {
    try {
      const objResponse = await axiosInstance.request<Blob>({
        method: ApiRequestMethod.Get,
        url: `${strBasePath}/template`,
        responseType: "blob",
        csrfMenuAction: ATTENDANCE_MANAGE,
      } as ApiRequestConfig);
      saveBlob(objResponse.data, "shift_assignment_import.xlsx");
    } catch (objError) {
      throw await createApiRequestError<void>(objError);
    }
  },

  async preview(objFile: File, strEffectiveFrom: string): Promise<ShiftImportPreview> {
    const objFormData = new FormData();
    objFormData.append("objFile", objFile);
    objFormData.append("effectiveFrom", strEffectiveFrom);
    try {
      const objResponse = await axiosInstance.request<{ Data: ShiftImportPreview }>({
        method: ApiRequestMethod.Post,
        url: `${strBasePath}/preview`,
        data: objFormData,
        csrfMenuAction: ATTENDANCE_MANAGE,
      } as ApiRequestConfig);
      return objResponse.data.Data;
    } catch (objError) {
      throw await createApiRequestError<ShiftImportPreview>(objError);
    }
  },

  async commit(objFile: File, objPreview: ShiftImportPreview): Promise<ShiftImportResult> {
    const objFormData = new FormData();
    objFormData.append("objFile", objFile);
    objFormData.append("effectiveFrom", objPreview.dtEffectiveFrom);
    objFormData.append("fileChecksum", objPreview.strFileChecksum);
    try {
      const objResponse = await axiosInstance.request<{ Data: ShiftImportResult }>({
        method: ApiRequestMethod.Post,
        url: `${strBasePath}/commit`,
        data: objFormData,
        csrfMenuAction: ATTENDANCE_MANAGE,
      } as ApiRequestConfig);
      return objResponse.data.Data;
    } catch (objError) {
      throw await createApiRequestError<ShiftImportResult>(objError);
    }
  },

  downloadErrorRows(objPreview: ShiftImportPreview) {
    const lstHeader = ["Row", "Employee Code", "Employee Name", "Shift in file", "Problem"];
    const lstLines = objPreview.lstRows
      .filter((objRow) => objRow.lstErrors.length > 0)
      .map((objRow) => [String(objRow.intExcelRowNumber), objRow.strEmployeeCode, objRow.strEmployeeName ?? "", objRow.strShiftInFile, objRow.lstErrors.join(" ")]);
    const strCsv = [lstHeader, ...lstLines]
      .map((lstCells) => lstCells.map((strCell) => `"${String(strCell).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    saveBlob(new Blob([`﻿${strCsv}`], { type: "text/csv;charset=utf-8" }), "shift_assignment_import_errors.csv");
  },
};
