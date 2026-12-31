import type { PayrollRunPreValidateChecks, PayrollValidationResultRecord } from "@/features/payroll/types";
import type { PayableDaysImportStatus } from "@/features/payroll/services/payableDaysImportService";
import type { TdsImportStatus } from "@/features/payroll/services/tdsService";
import type { LoanRecoveryStatus } from "@/features/payroll/utils/payrollRunWorkflow";

type Translate = (strKey: string, strFallback: string) => string;

export type PreValidateInputs = {
  objPayableDays: PayableDaysImportStatus | null;
  strPayableDaysError: string;
  objTds: TdsImportStatus | null;
  objLoans: LoanRecoveryStatus | null;
  objChecks: PayrollRunPreValidateChecks | null;
};

export type PreValidateWarning = { strKey: string; strText: string };

/**
 * What is still missing before Validate, one line each (what to load first). The user can skip them
 * and validate anyway; whatever blocks processing shows again in the Validation Summary.
 */
export function buildPreValidateWarnings(objInputs: PreValidateInputs, t: Translate): PreValidateWarning[] {
  const { objPayableDays, strPayableDaysError, objTds, objLoans, objChecks } = objInputs;
  const lstWarnings: PreValidateWarning[] = [];

  if (strPayableDaysError) {
    lstWarnings.push({ strKey: "payable-days", strText: `${t("pre_validate_days_unknown", "Could not check payable days:")} ${strPayableDaysError}` });
  } else if (objPayableDays && objPayableDays.blnPayableDaysRequired !== false && (objPayableDays.intEmployeesMissingPayableDays ?? 0) > 0) {
    lstWarnings.push({
      strKey: "payable-days",
      strText: (objPayableDays.intEmployeesWithPayableDays ?? 0) <= 0
        ? t("pre_validate_line_days_none", "Payable days are not loaded. Import payable days or fetch them from Attendance first.")
        : `${t("pre_validate_line_days_missing", "Payable days are missing for")} ${objPayableDays.intEmployeesMissingPayableDays} ${t("pre_validate_line_days_missing_tail", "employee(s). Import, fetch or enter them first.")}`,
    });
  }

  if (objChecks?.blnApplicable) {
    const blnSomethingFetched = (objChecks.intFetchedEmployeeCount ?? 0) > 0 || objChecks.intChangedSinceFetchCount > 0;
    // Payable days imported and nothing fetched: nobody's pay depends on attendance approvals.
    const blnImportOnly = (objChecks.intImportedEmployeeCount ?? 0) > 0 && !blnSomethingFetched;
    const intPendingApprovals = objChecks.intPendingLeaveCount + objChecks.intPendingRegularizationCount;
    if (!blnImportOnly && (objChecks.intAttendanceCheckedCount ?? 0) > 0 && intPendingApprovals > 0) {
      lstWarnings.push({
        strKey: "approvals",
        strText: `${intPendingApprovals} ${t("pre_validate_line_approvals", "leave / regularisation approval(s) are pending. Approve or reject them first.")}`,
      });
    }
    if (blnSomethingFetched && objChecks.intChangedSinceFetchCount > 0) {
      lstWarnings.push({
        strKey: "changed",
        strText: `${t("pre_validate_line_changed", "Attendance changed for")} ${objChecks.intChangedSinceFetchCount} ${t("pre_validate_line_changed_tail", "employee(s) after it was fetched. Fetch attendance again first.")}`,
      });
    }
    const intOverpaid = objChecks.intOverpaidJoinerLeaverCount ?? 0;
    if (intOverpaid > 0) {
      lstWarnings.push({
        strKey: "joiners",
        strText: `${intOverpaid} ${t("pre_validate_line_joiners", "joiner(s) / leaver(s) have more paid days than days employed. Check their payable days first.")}`,
      });
    }
  }

  if (objTds?.strTdsMode === "CLIENT_PROVIDED" && (objTds.intEmployeesWithClientTds ?? 0) <= 0) {
    lstWarnings.push({ strKey: "tds", strText: t("pre_validate_line_tds", "Manual TDS is not imported. Import TDS first, or no TDS is deducted.") });
  }
  if (objLoans?.strState === "pending") {
    lstWarnings.push({ strKey: "loans", strText: t("pre_validate_line_loans", "Loan instalments are due but not posted. Post loan recovery first, or they are not deducted.") });
  }
  return lstWarnings;
}

/**
 * Warnings left out of the Validation Summary: expected or covered before Validate (tax estimated
 * without a profile or history, manual-TDS gaps, kept manual overrides, payslip set-up).
 * Errors are always listed.
 */
export const SET_HIDDEN_VALIDATION_CODES = new Set([
  "TAX_YTD_INCOMPLETE_FOR_JOINING_DATE",
  "MISSING_TAX_PROFILE",
  "TDS_CLIENT_NOT_PROVIDED",
  "PAY_OVERRIDE_USED",
  "PAYSLIP_SECTION_MISSING",
]);

export type SummarizedValidationIssue = PayrollValidationResultRecord & { intOccurrences: number };

const lstMonthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function shortDay(strIsoDate: string) {
  const [, strMonth, strDay] = strIsoDate.split("-");
  return `${strDay} ${lstMonthNames[Number(strMonth) - 1] ?? strMonth}`;
}

function isHidden(dicIssue: PayrollValidationResultRecord) {
  if (dicIssue.blnIsBlocking) return false;
  return SET_HIDDEN_VALIDATION_CODES.has(dicIssue.strValidationCode)
    || dicIssue.strSeverity === "INFO"
    || dicIssue.strValidationLevel?.trim().toLowerCase() === "info";
}

/**
 * Validation Summary rows: one per employee and issue (attendance gives one row per missing day,
 * so 18 missing days become one line naming the days), warnings that do not need action left out.
 * Run-level issues stay one per message.
 */
export function summarizeValidationIssues(lstIssues: PayrollValidationResultRecord[], t: Translate): SummarizedValidationIssue[] {
  const lstVisible = lstIssues.filter((dicIssue) => !isHidden(dicIssue));
  // An employee whose attendance has unmarked days is missing payable days because of it: the
  // attendance line says why, the generic "no payable days" line would only repeat it.
  const setAttendanceGapEmployees = new Set(
    lstVisible.filter((dicIssue) => dicIssue.strValidationCode === "PAY_ATT_MISSING_DAY" && dicIssue.intEmployeeID != null).map((dicIssue) => dicIssue.intEmployeeID),
  );
  const dicGroups = new Map<string, { objFirst: PayrollValidationResultRecord; lstAll: PayrollValidationResultRecord[] }>();
  for (const dicIssue of lstVisible) {
    if (dicIssue.strValidationCode === "MISSING_ATTENDANCE_INPUT" && setAttendanceGapEmployees.has(dicIssue.intEmployeeID)) continue;
    const strKey = dicIssue.intEmployeeID != null
      ? `${dicIssue.strValidationCode}|${dicIssue.intEmployeeID}`
      : `${dicIssue.strValidationCode}|run|${dicIssue.strValidationMessage}`;
    const objGroup = dicGroups.get(strKey);
    if (objGroup) objGroup.lstAll.push(dicIssue);
    else dicGroups.set(strKey, { objFirst: dicIssue, lstAll: [dicIssue] });
  }
  return [...dicGroups.values()].map(({ objFirst, lstAll }) => {
    const intCount = lstAll.length;
    let strMessage = objFirst.strValidationMessage;
    if (intCount > 1) {
      const lstDays = lstAll
        .map((dicIssue) => /\d{4}-\d{2}-\d{2}/.exec(dicIssue.strValidationMessage)?.[0])
        .filter((strDay): strDay is string => Boolean(strDay))
        .sort();
      if (objFirst.strValidationCode === "PAY_ATT_MISSING_DAY" && lstDays.length) {
        const strDays = lstDays.slice(0, 5).map(shortDay).join(", ") + (lstDays.length > 5 ? ` +${lstDays.length - 5} ${t("more", "more")}` : "");
        strMessage = `${t("validation_att_missing_days", "Attendance not marked on")} ${lstDays.length} ${t("validation_att_missing_days_tail", "day(s)")}: ${strDays}. ${t("validation_att_missing_days_fix", "Mark the attendance or import payable days.")}`;
      } else {
        strMessage = `${objFirst.strValidationMessage} (+${intCount - 1} ${t("validation_more_like_this", "more like this")})`;
      }
    }
    return {
      ...objFirst,
      strValidationMessage: strMessage,
      blnIsBlocking: lstAll.some((dicIssue) => dicIssue.blnIsBlocking),
      intOccurrences: intCount,
    };
  });
}
