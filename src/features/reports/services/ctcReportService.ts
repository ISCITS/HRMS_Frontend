import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { requestEncryptedApi } from "@/Common/utils/apiErrorHandler";
import type { EmployeeListRecord } from "@/features/employee/types";
import type { EmployeeSalaryDetailRecord } from "@/features/employee-salary/types";

export type CtcEmployeeOption = Pick<EmployeeListRecord,
  "strRecordUUID" | "strEmployeeCode" | "strFullName" | "blnIsWorker"
> & Partial<Pick<EmployeeListRecord,
  "blnIsPartialSave"
>>;

export type CtcDocument = {
  allowedOutputs: Array<"export" | "pdf" | "excel" | "print">;
  sheetName: string; widths: number[]; version: string; warnings: string[];
  /** The format it was generated in, and the formats Settings > Payroll > CTC Format offers (two: the screen switches). */
  layout: CtcLayout; period: CtcPeriod; layouts: CtcLayout[];
  rows: Array<Array<{ text: string; span: number; bold: boolean; background: string; color: string | null; borders: boolean[]; align: "left" | "center" | "right" }>>;
};
type CtcDownload = { strFileName: string; strContentType: string; strBase64Content: string };
/** ours: the application's statement; format1: Format 1 (previous salary next to the current one). */
export type CtcLayout = "ours" | "format1";
export type CtcPeriod = "monthly" | "annual";

export function ctcFormatLabel(layout: CtcLayout, period: CtcPeriod) {
  return `${layout === "format1" ? "Format 1" : "Our format"} - ${period === "annual" ? "Annual" : "Monthly"}`;
}

/** Without layout / period the server opens the format and period set in Settings > Payroll > CTC Format. */
function query(month: string, zeroStatutory: boolean, layout?: CtcLayout, period?: CtcPeriod) {
  return `month=${encodeURIComponent(month)}&zero_statutory=${zeroStatutory}${layout ? `&layout=${layout}` : ""}${period ? `&period=${period}` : ""}`;
}

async function get<T>(path: string): Promise<T> {
  const result = await requestEncryptedApi<T>({
    strPath: `${ApiRoutePrefix.ApiV1}/reports/ctc-format/${path}`,
    strMethod: ApiRequestMethod.Get, strMenuAction: "REPORT_CTC_FORMAT", blnUseAuthHeader: true,
  });
  return result.Data;
}

export const ctcReportService = {
  /** month: "YYYY-MM" - the statement shows the salary in force that month. */
  document: (uuid: string, month: string, zeroStatutory = false, layout?: CtcLayout, period?: CtcPeriod) =>
    get<CtcDocument>(`document/${encodeURIComponent(uuid)}?${query(month, zeroStatutory, layout, period)}`),
  download: (uuid: string, format: "xlsx" | "pdf", version: string, month: string, zeroStatutory = false, layout?: CtcLayout, period?: CtcPeriod) =>
    get<CtcDownload>(`document/${encodeURIComponent(uuid)}?format=${format}&version=${encodeURIComponent(version)}&${query(month, zeroStatutory, layout, period)}`),
  /** period: the default from Settings > Payroll > CTC Format (the Period filter starts on it). */
  options: () => get<{ employees: CtcEmployeeOption[]; period?: CtcPeriod }>("options"),
  detail: (uuid: string, action: "view" | "export" = "view") =>
    get<EmployeeSalaryDetailRecord>(`employee/${encodeURIComponent(uuid)}?action=${action}`),
};
