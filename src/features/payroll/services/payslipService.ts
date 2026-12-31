import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { requestEncryptedApi, type ApiEnvelope } from "@/Common/utils/apiErrorHandler";
import { axiosInstance, type ApiRequestConfig } from "@/lib/axiosInstance";
import type {
  PayrollJobStatus,
  PayslipEmailBatchStatus,
  PayslipEmailLogRecord,
  PayslipEmailPermissions,
  PayslipEmailPrepareResult,
  PayslipEmailQueueSummary,
  PayslipEmailSendItem,
  PayslipGenerateAllSummary,
  PayslipPreviewRecord,
  PayslipRunListRecord,
} from "@/features/payroll/types";

async function requestApi<TData>(objOptions: {
  strPath: string;
  strMethod: ApiRequestMethod | "GET" | "POST";
  objBody?: unknown;
  strMenuAction: string;
}): Promise<ApiEnvelope<TData>> {
  return requestEncryptedApi<TData>({
    strPath: `${ApiRoutePrefix.ApiV1}${objOptions.strPath}`,
    strMethod: objOptions.strMethod as ApiRequestMethod,
    objBody: objOptions.objBody,
    strMenuAction: objOptions.strMenuAction,
    blnUseAuthHeader: true,
  });
}

function extractHtmlPayload(objData: unknown): string {
  if (typeof objData === "string") {
    return objData;
  }

  if (
    objData &&
    typeof objData === "object" &&
    "raw" in objData &&
    typeof (objData as { raw?: unknown }).raw === "string"
  ) {
    return (objData as { raw: string }).raw;
  }

  if (
    objData &&
    typeof objData === "object" &&
    "Data" in objData &&
    typeof (objData as { Data?: unknown }).Data === "string"
  ) {
    return (objData as { Data: string }).Data;
  }

  if (
    objData &&
    typeof objData === "object" &&
    "strHtml" in objData &&
    typeof (objData as { strHtml?: unknown }).strHtml === "string"
  ) {
    return (objData as { strHtml: string }).strHtml;
  }

  return "";
}

/** Monthly: this month only. Detailed: adds year-to-date and annual tax figures. */
export type PayslipView = "monthly" | "detailed";

/**
 * Default: the application's payslip page. Client: Format 1 (the client's layout). Format3: the
 * redesigned layout. Both layouts are monthly payslips shown on screen and downloaded as a PDF.
 */
export type PayslipFormat = "default" | "client" | "format3";
/** A payslip layout other than our own (no Monthly / Detailed views; Download saves a PDF). */
export type PayslipLayoutFormat = Exclude<PayslipFormat, "default">;
export const PAYSLIP_LAYOUT_FORMATS: readonly PayslipLayoutFormat[] = ["client", "format3"];

/**
 * Which payslip page to open: the default format's Monthly / Detailed view, or a layout format
 * ("client" = Format 1, "format3" = Format 3).
 */
export type PayslipDocumentView = PayslipView | PayslipLayoutFormat;

export function isPayslipLayoutView(strView: unknown): strView is PayslipLayoutFormat {
  return PAYSLIP_LAYOUT_FORMATS.includes(strView as PayslipLayoutFormat);
}

function buildViewQuery(strView: PayslipDocumentView) {
  return isPayslipLayoutView(strView) ? `view=monthly&format=${strView}` : `view=${strView}`;
}

async function getHtml(strPath: string, strCsrfMenuAction: string): Promise<string> {
  const objResponse = await axiosInstance.get(`${ApiRoutePrefix.ApiV1}${strPath}`, {
    csrfMenuAction: strCsrfMenuAction,
    responseType: "text",
    headers: {
      Accept: "text/html",
      "x-skip-payload-encryption": "true",
    },
  } as ApiRequestConfig);
  const strHtml = extractHtmlPayload(objResponse.data);
  if (!strHtml.trim()) {
    throw new Error("Payslip document is empty.");
  }
  return strHtml;
}

export const payslipService = {
  /** The payslip views this user may open (Payroll Runs rights; ESS employees get both). */
  async getAllowedViews(): Promise<PayslipView[]> {
    const objResult = await requestApi<{ lstViews: PayslipView[] }>({
      strPath: "/payroll/payslip-views",
      strMethod: "GET",
      strMenuAction: "PAYSLIP_VIEW",
    });
    return (objResult.Data?.lstViews ?? []).filter((strView) => strView === "monthly" || strView === "detailed");
  },

  /**
   * The payslip page with the latest figures for an employee's run - built from the processed
   * result until the run is finalized, the saved official copy after. No Generate step needed.
   * purpose "export" (print/download) needs the export right; "view" shows it on screen.
   */
  async getPayslipDocument(
    strRunID: string,
    intEmployeeID: number,
    strView: PayslipDocumentView,
    strPurpose: "view" | "export" = "view",
    // Reports > Payslips "Show Leave Balance" switch; undefined = the payroll setting.
    blnShowLeaveBalance?: boolean,
  ): Promise<string> {
    const strLeave = blnShowLeaveBalance === undefined ? "" : `&showLeaveBalance=${blnShowLeaveBalance}`;
    return getHtml(
      `/payroll/runs/${strRunID}/employees/${intEmployeeID}/payslip/document?${buildViewQuery(strView)}&purpose=${strPurpose}${strLeave}`,
      strPurpose === "export" ? "PAYSLIP_EXPORT" : "PAYSLIP_VIEW",
    );
  },

  /**
   * Several employees' payslips as one download (latest figures, one per page): Format 1 / Format 3
   * as one PDF, our format as one printable page. Needs the export right, like each single download.
   */
  async getBulkPayslipDocument(
    lstItems: Array<{ strRunID: string; intEmployeeID: number }>,
    strView: PayslipDocumentView,
    blnShowLeaveBalance?: boolean,
  ): Promise<{ strHtml: string; strFileName: string }> {
    const dicLeave = blnShowLeaveBalance === undefined ? {} : { blnShowLeaveBalance };
    const objResult = await requestApi<{ strHtml: string; strFileName: string }>({
      strPath: "/payroll/payslips/bulk-document",
      strMethod: "POST",
      objBody: isPayslipLayoutView(strView)
        ? { lstItems, strView: "monthly", strFormat: strView, ...dicLeave }
        : { lstItems, strView, strFormat: "default", ...dicLeave },
      strMenuAction: "PAYSLIP_EXPORT",
    });
    return objResult.Data;
  },

  async getPayslipPreview(
    strRunID: string,
    intEmployeeID: number
  ): Promise<PayslipPreviewRecord> {
    const objResult = await requestApi<PayslipPreviewRecord>({
      strPath: `/payroll/runs/${strRunID}/employees/${intEmployeeID}/payslip`,
      strMethod: "GET",
      strMenuAction: "PAYSLIP_VIEW",
    });
    return objResult.Data;
  },

  async generatePayslip(
    strRunID: string,
    intEmployeeID: number
  ): Promise<PayslipPreviewRecord> {
    const objResult = await requestApi<PayslipPreviewRecord>({
      strPath: `/payroll/runs/${strRunID}/employees/${intEmployeeID}/payslip/generate`,
      strMethod: "POST",
      strMenuAction: "PAYSLIP_GENERATE",
    });
    return objResult.Data;
  },

  async getRunPayslips(strRunID: string): Promise<PayslipRunListRecord[]> {
    const objResult = await requestApi<PayslipRunListRecord[]>({
      strPath: `/payroll/runs/${strRunID}/payslips`,
      strMethod: "GET",
      strMenuAction: "PAYSLIP_LIST",
    });
    return objResult.Data;
  },

  /** Starts bulk payslip generation in the background; follow it with payrollRunService.getRunJobStatus. */
  async startGenerateAll(strRunID: string): Promise<PayrollJobStatus> {
    const objResult = await requestApi<PayrollJobStatus>({
      strPath: `/payroll/runs/${strRunID}/payslips/generate-all?blnBackground=true`,
      strMethod: "POST",
      strMenuAction: "PAYSLIP_GENERATE_ALL",
    });
    return objResult.Data;
  },

  async generateAll(strRunID: string): Promise<PayslipGenerateAllSummary> {
    const objResult = await requestApi<PayslipGenerateAllSummary>({
      strPath: `/payroll/runs/${strRunID}/payslips/generate-all`,
      strMethod: "POST",
      strMenuAction: "PAYSLIP_GENERATE_ALL",
    });
    return objResult.Data;
  },

  async getPayslipSummary(
    strPayslipID: string
  ): Promise<{ intEmployeeID: number; intPayrollRunID: number; intEmployeePayrollResultID: number }> {
    const objResult = await requestApi<{
      intEmployeeID: number;
      intPayrollRunID: number;
      intEmployeePayrollResultID: number;
    }>({
      strPath: `/payslips/${strPayslipID}/summary`,
      strMethod: "GET",
      strMenuAction: "PAYSLIP_VIEW",
    });
    return objResult.Data;
  },

  /** A saved payslip's page; the server returns the latest figures if that copy is outdated. */
  async getDownloadHtml(strPayslipID: string, strView: PayslipDocumentView = "detailed"): Promise<string> {
    return getHtml(`/payslips/${strPayslipID}/download?${buildViewQuery(strView)}`, "PAYSLIP_EXPORT");
  },

  // ---------------------------------------------------------------- Email Payslip
  /** Whether this user may email payslips / update the employee master, and the email setup. */
  async getEmailPermissions(): Promise<PayslipEmailPermissions> {
    const objResult = await requestApi<PayslipEmailPermissions>({
      strPath: "/payroll/payslips/email/permissions",
      strMethod: "GET",
      strMenuAction: "PAYSLIP_VIEW",
    });
    return objResult.Data;
  },

  /** The Send Email dialog rows: code, name, master email and what stops each from being sent. */
  async prepareEmails(lstItems: Array<{ strRunID: string; intEmployeeID: number }>): Promise<PayslipEmailPrepareResult> {
    const objResult = await requestApi<PayslipEmailPrepareResult>({
      strPath: "/payroll/payslips/email/prepare",
      strMethod: "POST",
      objBody: { lstItems },
      strMenuAction: "PAYSLIP_EMAIL",
    });
    return objResult.Data;
  },

  /** Queues the emails; they are sent in the background (follow with getEmailBatch). */
  async sendEmails(lstItems: PayslipEmailSendItem[], blnResend: boolean): Promise<PayslipEmailQueueSummary> {
    const objResult = await requestApi<PayslipEmailQueueSummary>({
      strPath: "/payroll/payslips/email/send",
      strMethod: "POST",
      objBody: { lstItems, blnResend },
      strMenuAction: "PAYSLIP_EMAIL",
    });
    return objResult.Data;
  },

  /** Sends again (same address) every listed payslip whose last email failed. */
  async retryFailedEmails(lstItems: Array<{ strRunID: string; intEmployeeID: number }>): Promise<PayslipEmailQueueSummary> {
    const objResult = await requestApi<PayslipEmailQueueSummary>({
      strPath: "/payroll/payslips/email/retry",
      strMethod: "POST",
      objBody: { lstItems },
      strMenuAction: "PAYSLIP_EMAIL",
    });
    return objResult.Data;
  },

  async getEmailBatch(strBatchID: string): Promise<PayslipEmailBatchStatus> {
    const objResult = await requestApi<PayslipEmailBatchStatus>({
      strPath: `/payroll/payslips/email/batches/${encodeURIComponent(strBatchID)}`,
      strMethod: "GET",
      strMenuAction: "PAYSLIP_EMAIL",
    });
    return objResult.Data;
  },

  /** Every email attempt for these runs, newest first. */
  async getEmailLog(lstRunIDs: string[], intEmployeeID?: number): Promise<PayslipEmailLogRecord[]> {
    if (lstRunIDs.length === 0) return [];
    const strEmployee = intEmployeeID ? `&intEmployeeID=${intEmployeeID}` : "";
    const objResult = await requestApi<PayslipEmailLogRecord[]>({
      strPath: `/payroll/payslips/email/log?strRunIDs=${encodeURIComponent(lstRunIDs.join(","))}${strEmployee}`,
      strMethod: "GET",
      strMenuAction: "PAYSLIP_VIEW",
    });
    return objResult.Data ?? [];
  },
};
