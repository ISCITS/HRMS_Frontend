import { describe, expect, it } from "vitest";

import type { PayrollRunPreValidateChecks, PayrollValidationResultRecord } from "@/features/payroll/types";
import type { PayableDaysImportStatus } from "@/features/payroll/services/payableDaysImportService";
import { buildPreValidateWarnings, summarizeValidationIssues, type PreValidateInputs } from "./payrollValidateChecks";

const t = (_strKey: string, strFallback: string) => strFallback;

function days(intWith: number, intMissing: number): PayableDaysImportStatus {
  return {
    blnPayableDaysRequired: true,
    intScopeEmployeeCount: intWith + intMissing,
    intEmployeesWithPayableDays: intWith,
    intEmployeesMissingPayableDays: intMissing,
    lstEmployeesMissingPayableDays: [],
  } as unknown as PayableDaysImportStatus;
}

function inputs(dicOverrides: Partial<PreValidateInputs> = {}): PreValidateInputs {
  return { objPayableDays: days(10, 0), strPayableDaysError: "", objTds: null, objLoans: null, objChecks: null, ...dicOverrides };
}

describe("buildPreValidateWarnings", () => {
  it("returns nothing when every input is loaded", () => {
    expect(buildPreValidateWarnings(inputs(), t)).toEqual([]);
  });

  it("gives one line per missing input", () => {
    const lstLines = buildPreValidateWarnings(inputs({
      objPayableDays: days(9, 1),
      objTds: { strTdsMode: "CLIENT_PROVIDED", intEmployeesWithClientTds: 0 } as PreValidateInputs["objTds"],
      objLoans: { strState: "pending" } as PreValidateInputs["objLoans"],
    }), t);
    expect(lstLines.map((objLine) => objLine.strKey)).toEqual(["payable-days", "tds", "loans"]);
    expect(lstLines[0].strText).toBe("Payable days are missing for 1 employee(s). Import, fetch or enter them first.");
  });

  it("says payable days are not loaded when nobody has them", () => {
    expect(buildPreValidateWarnings(inputs({ objPayableDays: days(0, 5) }), t)[0].strText).toMatch(/^Payable days are not loaded/);
  });

  it("skips attendance approvals when payable days were imported and nothing fetched", () => {
    const objChecks = {
      blnApplicable: true, intImportedEmployeeCount: 10, intFetchedEmployeeCount: 0, intChangedSinceFetchCount: 0,
      intAttendanceCheckedCount: 10, intPendingLeaveCount: 2, intPendingRegularizationCount: 1, intOverpaidJoinerLeaverCount: 0,
    } as unknown as PayrollRunPreValidateChecks;
    expect(buildPreValidateWarnings(inputs({ objChecks }), t)).toEqual([]);
    const objFetched = { ...objChecks, intImportedEmployeeCount: 0, intFetchedEmployeeCount: 10 };
    expect(buildPreValidateWarnings(inputs({ objChecks: objFetched }), t).map((objLine) => objLine.strKey)).toEqual(["approvals"]);
  });
});

function issue(strCode: string, intEmployeeID: number | null, strMessage: string, blnIsBlocking = true, dicExtra: Partial<PayrollValidationResultRecord> = {}): PayrollValidationResultRecord {
  return { strValidationCode: strCode, intEmployeeID, strValidationMessage: strMessage, blnIsBlocking, strValidationLevel: blnIsBlocking ? "error" : "warning", ...dicExtra };
}

describe("summarizeValidationIssues", () => {
  it("turns one row per missing attendance day into one row per employee", () => {
    const lstRows = summarizeValidationIssues([
      ...["2026-11-04", "2026-11-02", "2026-11-03"].map((strDay) => issue("PAY_ATT_MISSING_DAY", 7, `No attendance, leave, holiday, or weekly-off record found for ${strDay}.`)),
      issue("MISSING_ATTENDANCE_INPUT", 7, "Employee E7 has no payable days..."),
      issue("MISSING_ATTENDANCE_INPUT", 8, "Employee E8 has no payable days..."),
    ], t);
    expect(lstRows).toHaveLength(2);
    expect(lstRows[0]).toMatchObject({ intEmployeeID: 7, intOccurrences: 3, strValidationMessage: "Attendance not marked on 3 day(s): 02 Nov, 03 Nov, 04 Nov. Mark the attendance or import payable days." });
    expect(lstRows[1]).toMatchObject({ intEmployeeID: 8, strValidationCode: "MISSING_ATTENDANCE_INPUT" });
  });

  it("leaves out warnings that need no action but keeps errors and important warnings", () => {
    const lstRows = summarizeValidationIssues([
      issue("MISSING_TAX_PROFILE", 1, "no tax profile", false),
      issue("TDS_CLIENT_NOT_PROVIDED", null, "155 employee(s) have no manual TDS", false),
      issue("PAY_OVERRIDE_USED", 2, "override kept", false),
      issue("SOMETHING", 3, "just info", false, { strSeverity: "INFO", strValidationLevel: "info" }),
      issue("MISSING_BANK_ACCOUNT", 4, "no bank account", false),
      issue("MISSING_TAX_PROFILE", 5, "blocking on purpose", true),
    ], t);
    expect(lstRows.map((dicRow) => dicRow.strValidationCode)).toEqual(["MISSING_BANK_ACCOUNT", "MISSING_TAX_PROFILE"]);
  });

  it("keeps different run-level messages apart and counts repeats of the same issue", () => {
    const lstRows = summarizeValidationIssues([
      issue("MISSING_TAX_SLABS", null, "No slabs for old regime"),
      issue("MISSING_TAX_SLABS", null, "No slabs for new regime"),
      issue("REMUNERATION_FLAG_MISSING", 9, "Component A must define include_in_remuneration."),
      issue("REMUNERATION_FLAG_MISSING", 9, "Component B must define include_in_remuneration."),
    ], t);
    expect(lstRows).toHaveLength(3);
    expect(lstRows[2].strValidationMessage).toBe("Component A must define include_in_remuneration. (+1 more like this)");
  });
});
