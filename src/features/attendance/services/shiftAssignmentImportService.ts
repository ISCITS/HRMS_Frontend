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
  blnUnknownCode: boolean;
  blnShiftOverridden: boolean;
};

export type ShiftImportShiftOption = { intPolicyID: number; strShiftName: string; strTiming: string };

/** Excel row number -> policy id HR picked for that row in the preview. */
export type ShiftImportOverrides = Record<number, number>;

export type ShiftImportPreview = {
  strFileName: string | null;
  strFileChecksum: string;
  dtEffectiveFrom: string;
  objSummary: { intTotalRows: number; intWillAssign: number; intUnchanged: number; intError: number; intWarning: number };
  lstRows: ShiftImportRow[];
  lstShiftOptions: ShiftImportShiftOption[];
};

export type ShiftImportResult = {
  intAssigned: number;
  intUnmatchedRecorded: number;
  intPreviousClosed: number;
  intUnchanged: number;
  intSkippedWithErrors: number;
};

export const SHIFT_IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024;

const strBasePath = `${ApiRoutePrefix.ApiV1}/attendance/policies/assignments/import`;
const ATTENDANCE_MANAGE = "ATTENDANCE_MANAGE";

// FormData bodies skip JSON payload-encryption (see axiosInstance.ts), so these call axiosInstance
// directly, the same as attendanceService.previewImport.
export const shiftAssignmentImportService = {
  async preview(objFile: File, strEffectiveFrom: string, dicOverrides: ShiftImportOverrides = {}): Promise<ShiftImportPreview> {
    const objFormData = new FormData();
    objFormData.append("objFile", objFile);
    objFormData.append("effectiveFrom", strEffectiveFrom);
    objFormData.append("shiftOverrides", JSON.stringify(dicOverrides));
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

  async commit(objFile: File, objPreview: ShiftImportPreview, dicOverrides: ShiftImportOverrides = {}): Promise<ShiftImportResult> {
    const objFormData = new FormData();
    objFormData.append("objFile", objFile);
    objFormData.append("effectiveFrom", objPreview.dtEffectiveFrom);
    objFormData.append("shiftOverrides", JSON.stringify(dicOverrides));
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
};
