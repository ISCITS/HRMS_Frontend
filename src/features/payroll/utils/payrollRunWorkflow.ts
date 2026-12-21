/**
 * Payroll run workspace (workflow v1.3): the read-only step indicator, which action buttons the
 * header shows, the loan-recovery status line and the report links. Pure functions so they can be
 * unit tested; the screen only renders what these return.
 */

export type RunWorkflowStepKey = "prepare" | "validate" | "process" | "review" | "finalize";

export type RunWorkflowStep = {
  strKey: RunWorkflowStepKey;
  strLabel: string;
  strState: "done" | "current" | "upcoming";
};

export type RunActionKey = "validate" | "process" | "reprocess" | "lock" | "unlock" | "finalize";

export type RunHeaderAction = {
  strKey: RunActionKey;
  strLabel: string;
  blnPrimary: boolean;
  /** Shown but not clickable (Validate Payroll before data readiness is confirmed). */
  blnDisabled?: boolean;
  strDisabledReason?: string;
};

type RunLike = {
  strRunStatus: string;
  blnIsLocked: boolean;
  blnHasPayrollResults: boolean;
  intProcessedEmployeeCount?: number | null;
  intFailedEmployeeCount?: number | null;
  dtDataReadinessConfirmedOn?: string | null;
};

export const STR_READINESS_REQUIRED = "Confirm data readiness before validating this payroll run.";

type RunRights = Partial<Record<"edit" | "validate" | "process" | "reprocess" | "lock" | "unlock" | "finalize", boolean>>;

const LST_STEPS: Array<{ strKey: RunWorkflowStepKey; strLabel: string }> = [
  { strKey: "prepare", strLabel: "Prepare inputs" },
  { strKey: "validate", strLabel: "Validate" },
  { strKey: "process", strLabel: "Process" },
  { strKey: "review", strLabel: "Review & lock" },
  { strKey: "finalize", strLabel: "Finalize" },
];

/** Index of the step the run is on (5 = all done). */
export function getCurrentStepIndex(objRun: Pick<RunLike, "strRunStatus" | "blnIsLocked">): number {
  switch (objRun.strRunStatus) {
    case "FINALIZED":
      return LST_STEPS.length;
    case "PROCESSED":
      return objRun.blnIsLocked ? 4 : 3;
    case "VALIDATED":
      return 2;
    default:
      return 0;
  }
}

/** Non-interactive indicator: Prepare inputs > Validate > Process > Review & lock > Finalize. */
export function getRunWorkflowSteps(objRun: Pick<RunLike, "strRunStatus" | "blnIsLocked">): RunWorkflowStep[] {
  const intCurrent = objRun.strRunStatus === "CANCELLED" ? -1 : getCurrentStepIndex(objRun);
  return LST_STEPS.map((objStep, intIndex) => ({
    ...objStep,
    strState: intCurrent < 0 ? "upcoming" : intIndex < intCurrent ? "done" : intIndex === intCurrent ? "current" : "upcoming",
  }));
}

/** Status pill text: a locked processed run shows "Locked". */
export function getEffectiveRunStatusLabel(objRun: Pick<RunLike, "strRunStatus" | "blnIsLocked">): string {
  if (objRun.strRunStatus === "PROCESSED" && objRun.blnIsLocked) return "Locked";
  const dicLabels: Record<string, string> = {
    DRAFT: "Draft",
    VALIDATED: "Validated",
    PROCESSED: "Processed",
    FINALIZED: "Finalized",
    CANCELLED: "Cancelled",
  };
  return dicLabels[objRun.strRunStatus] ?? objRun.strRunStatus;
}

/** A processed run whose every employee failed can be processed again with the Process right. */
function isFailedOnlyProcessedRun(objRun: RunLike) {
  return (
    objRun.strRunStatus === "PROCESSED" &&
    !objRun.blnHasPayrollResults &&
    (objRun.intProcessedEmployeeCount ?? 0) <= 0 &&
    (objRun.intFailedEmployeeCount ?? 0) > 0
  );
}

/**
 * Header buttons for the run's state, in screen order, each only with its right:
 * Draft -> Validate (asks for the data readiness confirmation first while it is pending);
 * Validated -> Process (Reprocess once it has results);
 * Processed -> Reprocess, Lock; Locked -> Unlock, Finalize; Finalized / Cancelled -> none.
 */
export function getRunHeaderActions(objRun: RunLike, dicRights: RunRights | null | undefined): RunHeaderAction[] {
  const dicCan = dicRights ?? {};
  const lstActions: RunHeaderAction[] = [];
  const add = (strKey: RunActionKey, strLabel: string, blnPrimary: boolean, blnAllowed: boolean | undefined, strDisabledReason?: string) => {
    if (blnAllowed) lstActions.push({ strKey, strLabel, blnPrimary, blnDisabled: Boolean(strDisabledReason), strDisabledReason });
  };
  switch (objRun.strRunStatus) {
    case "DRAFT":
      add("validate", "Validate", true, dicCan.validate);
      break;
    case "VALIDATED":
      if (objRun.blnHasPayrollResults) add("reprocess", "Reprocess", true, dicCan.reprocess);
      else add("process", "Process", true, dicCan.process);
      break;
    case "PROCESSED":
      if (objRun.blnIsLocked) {
        add("unlock", "Unlock", false, dicCan.unlock);
        add("finalize", "Finalize", true, dicCan.finalize);
      } else if (isFailedOnlyProcessedRun(objRun)) {
        add("process", "Process", true, dicCan.process);
      } else {
        add("reprocess", "Reprocess", false, dicCan.reprocess && objRun.blnHasPayrollResults);
        add("lock", "Lock", true, dicCan.lock);
      }
      break;
    default:
      break;
  }
  return lstActions;
}

/** Validate on a Draft whose data readiness is still pending first asks for the confirmation. */
export function needsReadinessBeforeValidate(objRun: Pick<RunLike, "strRunStatus" | "dtDataReadinessConfirmedOn">): boolean {
  return objRun.strRunStatus === "DRAFT" && !objRun.dtDataReadinessConfirmedOn;
}

/** Edit Run is offered only on an unlocked Draft run with the edit right. */
export function canShowEditRun(objRun: Pick<RunLike, "strRunStatus" | "blnIsLocked">, blnCanEdit: boolean): boolean {
  return blnCanEdit && objRun.strRunStatus === "DRAFT" && !objRun.blnIsLocked;
}

/** A Validated run offers "Back to Prepare Inputs" (back to Draft) instead of Edit Run. */
export function canShowBackToPrepare(objRun: Pick<RunLike, "strRunStatus" | "blnIsLocked">, blnCanEdit: boolean): boolean {
  return blnCanEdit && objRun.strRunStatus === "VALIDATED" && !objRun.blnIsLocked;
}

/** Data readiness can be confirmed while the run is still being prepared. */
export function canConfirmDataReadiness(objRun: Pick<RunLike, "strRunStatus" | "blnIsLocked">, blnCanEdit: boolean): boolean {
  return blnCanEdit && ["DRAFT", "VALIDATED"].includes(objRun.strRunStatus) && !objRun.blnIsLocked;
}

export type LoanRecoveryStatus = {
  strState: "pending" | "posted" | "none";
  intDue: number;
  intPosted: number;
};

/** Loan Instalment Recovery row: Pending (dues not posted), Posted (all posted) or No dues. */
export function summarizeLoanRecovery(lstRows: Array<{ intPayrollPostingStatus: number }>): LoanRecoveryStatus {
  const intDue = lstRows.length;
  // 10 = posted to payroll input, 20 = payroll processed; 0 / 30 (reversed) / 90 (error) still need posting.
  const intPosted = lstRows.filter((objRow) => objRow.intPayrollPostingStatus === 10 || objRow.intPayrollPostingStatus === 20).length;
  if (!intDue) return { strState: "none", intDue: 0, intPosted: 0 };
  return { strState: intPosted >= intDue ? "posted" : "pending", intDue, intPosted };
}

export type RunReportLink = { strKey: string; strLabel: string; strHref: string };

/** Report links that open a report already filtered to this run; fromRun gives the report its "Back to Payroll Run" button. */
export function buildRunReportLinks(
  objRun: { intID: number; strRecordUUID?: string | null; dtPayrollMonth: string; strRunStatus: string; strRunName?: string | null; strRunCode?: string | null },
  blnIncludePaymentReports: boolean
): RunReportLink[] {
  const strMonth = String(objRun.dtPayrollMonth || "").slice(0, 7);
  // runKey = "Run Name (RUN_CODE)": the value the name-matched run filters (Payroll Register, Bank File) use.
  const strName = String(objRun.strRunName ?? "").trim();
  const strCode = String(objRun.strRunCode ?? "").trim();
  const strRunKey = strName && strCode ? `${strName} (${strCode})` : strName || strCode;
  const strFromRun = String(objRun.strRecordUUID ?? "").trim();
  const strQuery = `?month=${encodeURIComponent(strMonth)}&run=${encodeURIComponent(String(objRun.intID))}${strRunKey ? `&runKey=${encodeURIComponent(strRunKey)}` : ""}${strFromRun ? `&fromRun=${encodeURIComponent(strFromRun)}` : ""}`;
  const lstLinks: RunReportLink[] = [
    { strKey: "salary-register", strLabel: "Salary Register", strHref: `/reports/salary-register${strQuery}` },
    { strKey: "payroll-register", strLabel: "Payroll Register", strHref: `/reports/payroll-register${strQuery}` },
    { strKey: "account-entries", strLabel: "Account Entries", strHref: `/reports/account-entries${strQuery}` },
  ];
  if (blnIncludePaymentReports) {
    lstLinks.push(
      { strKey: "bank-file", strLabel: "Bank File", strHref: `/reports/bank-file${strQuery}` },
      { strKey: "pf-ecr", strLabel: "PF ECR", strHref: `/reports/pf-ecr${strQuery}` },
      { strKey: "esic", strLabel: "ESIC", strHref: `/reports/esi-contribution${strQuery}` },
    );
  }
  return lstLinks;
}
