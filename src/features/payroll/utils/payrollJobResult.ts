import type { PayrollJobStatus, PayrollProcessSummary } from "@/features/payroll/types";

export type PayrollJobResultSeverity = "success" | "warning" | "error";

/** What the Process / Reprocess result dialog shows once the progress bar has finished. */
export type PayrollJobResult = {
  strSeverity: PayrollJobResultSeverity;
  strTitle: string;
  strMessage: string;
  /** Employee-level errors, "CODE: message", at most INT_MAX_DETAILS. */
  lstDetails: string[];
  /** How many more errors exist beyond lstDetails. */
  intMoreCount: number;
  /** Closing the dialog moves the focus to the Validation Summary, where the issues are listed. */
  blnFocusValidationSummary?: boolean;
};

export type PayrollJobKind = "process" | "reprocess";

const INT_MAX_DETAILS = 20;

function actionLabel(strKind: PayrollJobKind) {
  return strKind === "reprocess" ? "Reprocessing" : "Processing";
}

const strNextStep =
  "Next step: check the results in Review Results. When they are correct, Lock the payroll run and then Finalize it.";

function exceptionDetails(dicSummary: PayrollProcessSummary | null | undefined) {
  const lstAll = (dicSummary?.lstExceptions ?? [])
    .map((dicException) => {
      const strMessage = String(dicException.strMessage ?? "").trim();
      const strCode = String(dicException.strEmployeeCode ?? "").trim();
      return strCode ? `${strCode}: ${strMessage}` : strMessage;
    })
    .filter(Boolean);
  return { lstDetails: lstAll.slice(0, INT_MAX_DETAILS), intMoreCount: Math.max(0, lstAll.length - INT_MAX_DETAILS) };
}

/** Result of a process/reprocess job that ran to its end (completed or failed on the server). */
export function buildPayrollJobResult(strKind: PayrollJobKind, dicFinal: PayrollJobStatus): PayrollJobResult {
  const strAction = actionLabel(strKind);
  if (dicFinal.strStatus === "failed") {
    return buildPayrollJobError(strKind, dicFinal.strError);
  }
  const dicSummary = dicFinal.dicSummary as PayrollProcessSummary | null | undefined;
  if (dicFinal.strStatus === "idle" || !dicSummary) {
    return {
      strSeverity: "warning",
      strTitle: `${strAction} status unknown`,
      strMessage: "The progress of this payroll job is no longer available. Refresh the page to see the current state of the run.",
      lstDetails: [],
      intMoreCount: 0,
    };
  }
  const { lstDetails, intMoreCount } = exceptionDetails(dicSummary);
  if (dicSummary.strStatus === "ValidationFailed") {
    const intBlocking = dicSummary.dicValidationSummary?.intBlockingErrorCount ?? 0;
    return {
      strSeverity: "error",
      strTitle: `${strAction} blocked`,
      strMessage: `${strAction} was blocked by ${intBlocking} validation error(s). Resolve them in the Validation Summary and try again.`,
      lstDetails,
      intMoreCount,
      blnFocusValidationSummary: true,
    };
  }
  const intProcessed = Number(dicSummary.intProcessedEmployeeCount ?? 0);
  const intFailed = Number(dicSummary.intFailedEmployeeCount ?? 0);
  if (dicSummary.strStatus === "Failed" || (intProcessed === 0 && intFailed > 0)) {
    return {
      strSeverity: "error",
      strTitle: `${strAction} failed`,
      strMessage: `${strAction} failed for ${intFailed} employee(s). Fix the errors below and try again.`,
      lstDetails,
      intMoreCount,
    };
  }
  if (intFailed > 0) {
    return {
      strSeverity: "warning",
      strTitle: `${strAction} completed with errors`,
      strMessage: `${intProcessed} employee(s) processed, ${intFailed} employee(s) failed. Fix the errors below and reprocess. ${strNextStep}`,
      lstDetails,
      intMoreCount,
    };
  }
  return {
    strSeverity: "success",
    strTitle: `${strAction} successful`,
    strMessage: `The payroll ${strKind === "reprocess" ? "reprocess" : "process"} is successful for ${intProcessed} ${intProcessed === 1 ? "employee" : "employees"}.\nReview Results and after verification Lock and finalize payroll`,
    lstDetails: [],
    intMoreCount: 0,
  };
}

/** The job could not be started or followed (request rejected, network, server error). */
export function buildPayrollJobError(strKind: PayrollJobKind, strError?: string | null): PayrollJobResult {
  const strAction = actionLabel(strKind);
  return {
    strSeverity: "error",
    strTitle: `${strAction} failed`,
    strMessage: String(strError ?? "").trim() || `Unable to ${strKind === "reprocess" ? "reprocess" : "process"} the payroll run.`,
    lstDetails: [],
    intMoreCount: 0,
  };
}
