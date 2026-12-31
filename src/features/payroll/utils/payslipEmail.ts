import type {
  PayslipEmailLogRecord,
  PayslipEmailPrepareRow,
  PayslipEmailSendItem,
  PayslipEmailStatus,
} from "@/features/payroll/types";

/** Email Payslip - screen logic for Reports > Payslips (kept here so it is unit tested). */

export const INT_EMAIL_MAX_LENGTH = 150;
// local@domain.tld - the same rule as the server (PayslipEmailService.OBJ_EMAIL_PATTERN).
const OBJ_EMAIL_PATTERN =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

export type EmailIssue = "missing" | "invalid";

export function getEmailIssue(strEmail: string | null | undefined): EmailIssue | null {
  const strClean = String(strEmail ?? "").trim();
  if (!strClean) return "missing";
  if (strClean.length > INT_EMAIL_MAX_LENGTH || !OBJ_EMAIL_PATTERN.test(strClean)) return "invalid";
  return null;
}

export function describeEmailIssue(strIssue: EmailIssue | null): string {
  if (strIssue === "missing") return "Email is missing - will not be sent.";
  if (strIssue === "invalid") return "Email is not valid - will not be sent.";
  return "";
}

/** A dialog row: the prepared payslip plus the address the user may correct. */
export type PayslipEmailDialogRow = PayslipEmailPrepareRow & {
  strEmail: string;
  blnUpdateMaster: boolean;
};

export function buildEmailDialogRows(lstRows: PayslipEmailPrepareRow[]): PayslipEmailDialogRow[] {
  return lstRows.map((dicRow) => ({ ...dicRow, strEmail: dicRow.strMasterEmail ?? "", blnUpdateMaster: false }));
}

export function isEmailEdited(dicRow: PayslipEmailDialogRow): boolean {
  return dicRow.strEmail.trim().toLowerCase() !== String(dicRow.strMasterEmail ?? "").trim().toLowerCase();
}

export type EmailRowState = "blocked" | "email_problem" | "already_sent" | "will_send";

/** What happens to the row on Send: blocked (run / hold), not sent (email), skipped (already sent) or sent. */
export function getEmailRowState(dicRow: PayslipEmailDialogRow, blnResend: boolean): EmailRowState {
  if (!dicRow.blnSendable) return "blocked";
  if (getEmailIssue(dicRow.strEmail)) return "email_problem";
  if (dicRow.blnAlreadySent && !blnResend) return "already_sent";
  return "will_send";
}

export function summarizeEmailDialog(lstRows: PayslipEmailDialogRow[], blnResend: boolean) {
  const dicCounts: Record<EmailRowState, number> = { blocked: 0, email_problem: 0, already_sent: 0, will_send: 0 };
  for (const dicRow of lstRows) dicCounts[getEmailRowState(dicRow, blnResend)] += 1;
  return {
    intWillSend: dicCounts.will_send,
    intBlocked: dicCounts.blocked,
    intEmailProblems: dicCounts.email_problem,
    intAlreadySent: dicCounts.already_sent,
    // Resend is offered only when some selected payslip was already sent.
    blnHasAlreadySent: lstRows.some((dicRow) => dicRow.blnSendable && dicRow.blnAlreadySent),
  };
}

/**
 * The send request: every selectable row, so the server logs the ones it cannot send (missing /
 * invalid email) as skipped. Rows blocked by the run or a payment hold, and already-sent rows
 * without Resend, are left out - nothing would happen to them.
 */
export function buildEmailSendItems(lstRows: PayslipEmailDialogRow[], blnResend: boolean): PayslipEmailSendItem[] {
  return lstRows
    .filter((dicRow) => {
      const strState = getEmailRowState(dicRow, blnResend);
      return strState === "will_send" || strState === "email_problem";
    })
    .map((dicRow) => ({
      strRunID: dicRow.strRunID,
      intEmployeeID: dicRow.intEmployeeID,
      strEmail: dicRow.strEmail.trim(),
      blnUpdateMaster: dicRow.blnUpdateMaster && isEmailEdited(dicRow),
    }));
}

export function emailStatusKey(intPayrollRunID: number, intEmployeeID: number): string {
  return `${intPayrollRunID}:${intEmployeeID}`;
}

/** Latest attempt per run + employee (the log comes newest first). */
export function getLatestEmailByPayslip(lstLogs: PayslipEmailLogRecord[]): Map<string, PayslipEmailLogRecord> {
  const dicLatest = new Map<string, PayslipEmailLogRecord>();
  for (const dicLog of lstLogs) {
    const strKey = emailStatusKey(dicLog.intPayrollRunID, dicLog.intEmployeeID);
    if (!dicLatest.has(strKey)) dicLatest.set(strKey, dicLog);
  }
  return dicLatest;
}

/** The payslips whose latest email failed - what Retry failed sends again. */
export function getRetryableEmails(lstLogs: PayslipEmailLogRecord[]): Array<{ strRunID: string; intEmployeeID: number }> {
  return Array.from(getLatestEmailByPayslip(lstLogs).values())
    .filter((dicLog) => dicLog.strStatus === "FAILED")
    .map((dicLog) => ({ strRunID: dicLog.strRunID, intEmployeeID: dicLog.intEmployeeID }));
}

export const DIC_EMAIL_STATUS_LABELS: Record<PayslipEmailStatus | "NOT_SENT", string> = {
  NOT_SENT: "Not sent",
  QUEUED: "Sending",
  SENT: "Sent",
  FAILED: "Failed",
  SKIPPED: "Not sent",
};

export function getEmailStatusTone(strStatus: PayslipEmailStatus | "NOT_SENT"): { background: string; color: string } {
  if (strStatus === "SENT") return { background: "#16a34a", color: "#fff" };
  if (strStatus === "FAILED") return { background: "#dc2626", color: "#fff" };
  if (strStatus === "QUEUED") return { background: "#2563eb", color: "#fff" };
  if (strStatus === "SKIPPED") return { background: "#d97706", color: "#fff" };
  return { background: "#e2e8f0", color: "#334155" };
}

/** One line after Send: what was queued and what was not, and why. */
export function describeQueueSummary(dicSummary: {
  intQueued: number;
  intSkipped: number;
  intAlreadySent: number;
  intInProgress: number;
  intMasterUpdated: number;
}): string {
  const lstParts = [`${dicSummary.intQueued} email(s) queued`];
  if (dicSummary.intSkipped) lstParts.push(`${dicSummary.intSkipped} not sent (missing / invalid email or no payslip)`);
  if (dicSummary.intAlreadySent) lstParts.push(`${dicSummary.intAlreadySent} already sent (use Resend)`);
  if (dicSummary.intInProgress) lstParts.push(`${dicSummary.intInProgress} still being sent`);
  if (dicSummary.intMasterUpdated) lstParts.push(`${dicSummary.intMasterUpdated} employee master email(s) updated`);
  return lstParts.join(" · ");
}
