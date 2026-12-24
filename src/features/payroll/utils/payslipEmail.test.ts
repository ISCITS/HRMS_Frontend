import { describe, expect, it } from "vitest";

import type { PayslipEmailLogRecord, PayslipEmailPrepareRow } from "@/features/payroll/types";
import {
  buildEmailDialogRows,
  buildEmailSendItems,
  describeQueueSummary,
  getEmailIssue,
  getEmailRowState,
  getLatestEmailByPayslip,
  getRetryableEmails,
  isEmailEdited,
  summarizeEmailDialog,
} from "./payslipEmail";

function prepared(dicOverrides: Partial<PayslipEmailPrepareRow> = {}): PayslipEmailPrepareRow {
  return {
    strRunID: "run-uuid",
    intPayrollRunID: 10,
    strRunName: "Oct 2026",
    dtPayrollMonth: "2026-10-01",
    intEmployeeID: 1,
    strEmployeeCode: "EMP001",
    strEmployeeName: "Asha Verma",
    strMasterEmail: "asha@example.com",
    strMasterEmailSource: "work",
    strEmailIssue: null,
    strBlockingIssue: null,
    strIssueMessage: null,
    blnSendable: true,
    blnAlreadySent: false,
    dtLastSentOn: null,
    strLastSentTo: null,
    ...dicOverrides,
  };
}

function log(intID: number, intEmployeeID: number, strStatus: PayslipEmailLogRecord["strStatus"]): PayslipEmailLogRecord {
  return {
    intID, strBatchID: "b", strRunID: "run-uuid", intPayrollRunID: 10, strRunName: "", dtPayrollMonth: null,
    intEmployeeID, strEmployeeCode: "", strEmployeeName: "", strEmailTo: "x@example.com", strEmailSource: "MASTER",
    strDeliveredTo: null, strStatus, strErrorMessage: null, blnIsResend: false, blnIsRetry: false,
    blnMasterUpdated: false, blnTestMode: false, strSentByName: null, dtSentOn: null, dtQueuedOn: null,
  };
}

describe("payslip email address", () => {
  it.each([
    ["asha@example.com", null],
    ["  first.last+pay@sub.example.co.in ", null],
    ["", "missing"],
    [null, "missing"],
    ["imran@@example", "invalid"],
    ["a@b", "invalid"],
    ["a b@example.com", "invalid"],
    [`${"x".repeat(140)}@example.com`, "invalid"],
  ])("%s -> %s", (strEmail, strIssue) => {
    expect(getEmailIssue(strEmail)).toBe(strIssue);
  });
});

describe("Send Email dialog", () => {
  it("starts from the master email, and an edit is for this send unless master update is ticked", () => {
    const [dicRow] = buildEmailDialogRows([prepared()]);
    expect(dicRow.strEmail).toBe("asha@example.com");
    expect(isEmailEdited(dicRow)).toBe(false);
    const dicEdited = { ...dicRow, strEmail: "asha.new@example.com" };
    expect(isEmailEdited(dicEdited)).toBe(true);
    expect(buildEmailSendItems([dicEdited], false)[0]).toEqual({
      strRunID: "run-uuid", intEmployeeID: 1, strEmail: "asha.new@example.com", blnUpdateMaster: false,
    });
    expect(buildEmailSendItems([{ ...dicEdited, blnUpdateMaster: true }], false)[0].blnUpdateMaster).toBe(true);
    // Ticking "update master" without changing the address updates nothing.
    expect(buildEmailSendItems([{ ...dicRow, blnUpdateMaster: true }], false)[0].blnUpdateMaster).toBe(false);
  });

  it("highlights missing / invalid emails and does not count them as sent", () => {
    const lstRows = buildEmailDialogRows([
      prepared(),
      prepared({ intEmployeeID: 2, strMasterEmail: "" }),
      prepared({ intEmployeeID: 3, strMasterEmail: "bad@" }),
      prepared({ intEmployeeID: 4, blnSendable: false, strBlockingIssue: "RUN_NOT_FINALIZED" }),
    ]);
    expect(lstRows.map((dicRow) => getEmailRowState(dicRow, false))).toEqual(["will_send", "email_problem", "email_problem", "blocked"]);
    expect(summarizeEmailDialog(lstRows, false)).toMatchObject({ intWillSend: 1, intEmailProblems: 2, intBlocked: 1 });
    // Email problems still go to the server, which logs them as not sent; blocked rows do not.
    expect(buildEmailSendItems(lstRows, false).map((dicItem) => dicItem.intEmployeeID)).toEqual([1, 2, 3]);
  });

  it("does not send an already-sent payslip unless Resend is chosen", () => {
    const lstRows = buildEmailDialogRows([prepared({ blnAlreadySent: true }), prepared({ intEmployeeID: 2 })]);
    expect(summarizeEmailDialog(lstRows, false)).toMatchObject({ intWillSend: 1, intAlreadySent: 1, blnHasAlreadySent: true });
    expect(buildEmailSendItems(lstRows, false).map((dicItem) => dicItem.intEmployeeID)).toEqual([2]);
    expect(buildEmailSendItems(lstRows, true).map((dicItem) => dicItem.intEmployeeID)).toEqual([1, 2]);
  });
});

describe("email status and retry", () => {
  it("takes the latest attempt per payslip and retries only failed ones", () => {
    const lstLogs = [log(5, 1, "SENT"), log(4, 2, "FAILED"), log(3, 1, "FAILED"), log(2, 3, "SKIPPED")];
    const dicLatest = getLatestEmailByPayslip(lstLogs);
    expect(dicLatest.get("10:1")?.strStatus).toBe("SENT");
    expect(dicLatest.get("10:2")?.strStatus).toBe("FAILED");
    expect(getRetryableEmails(lstLogs)).toEqual([{ strRunID: "run-uuid", intEmployeeID: 2 }]);
  });

  it("summarizes a queued send", () => {
    expect(describeQueueSummary({ intQueued: 3, intSkipped: 1, intAlreadySent: 2, intInProgress: 0, intMasterUpdated: 1 })).toBe(
      "3 email(s) queued · 1 not sent (missing / invalid email or no payslip) · 2 already sent (use Resend) · 1 employee master email(s) updated",
    );
  });
});
