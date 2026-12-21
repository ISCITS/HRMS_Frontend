import { describe, expect, it } from "vitest";

import {
  buildRunReportLinks,
  canConfirmDataReadiness,
  canShowBackToPrepare,
  canShowEditRun,
  getEffectiveRunStatusLabel,
  getRunHeaderActions,
  getRunWorkflowSteps,
  needsReadinessBeforeValidate,
  summarizeLoanRecovery,
} from "./payrollRunWorkflow";

const dicAll = { edit: true, validate: true, process: true, reprocess: true, lock: true, unlock: true, finalize: true };

function run(strRunStatus: string, blnIsLocked = false, blnHasPayrollResults = false) {
  return {
    strRunStatus, blnIsLocked, blnHasPayrollResults,
    intProcessedEmployeeCount: blnHasPayrollResults ? 5 : 0, intFailedEmployeeCount: 0,
    dtDataReadinessConfirmedOn: "2026-12-01T10:00:00Z",
  };
}

function keys(lstActions: ReturnType<typeof getRunHeaderActions>) {
  return lstActions.map((objAction) => `${objAction.strKey}${objAction.blnPrimary ? "*" : ""}`);
}

describe("payroll run header actions", () => {
  it("offers one primary action per state, in screen order", () => {
    expect(keys(getRunHeaderActions(run("DRAFT"), dicAll))).toEqual(["validate*"]);
    expect(keys(getRunHeaderActions(run("VALIDATED"), dicAll))).toEqual(["process*"]);
    expect(keys(getRunHeaderActions(run("VALIDATED", false, true), dicAll))).toEqual(["reprocess*"]);
    expect(keys(getRunHeaderActions(run("PROCESSED", false, true), dicAll))).toEqual(["reprocess", "lock*"]);
    expect(keys(getRunHeaderActions(run("PROCESSED", true, true), dicAll))).toEqual(["unlock", "finalize*"]);
    expect(getRunHeaderActions(run("PROCESSED", true, true), dicAll).map((objAction) => objAction.strLabel)).toEqual(["Unlock", "Finalize"]);
    expect(getRunHeaderActions(run("PROCESSED", false, true), dicAll).map((objAction) => objAction.strLabel)).toEqual(["Reprocess", "Lock"]);
    expect(getRunHeaderActions(run("FINALIZED", true, true), dicAll)).toEqual([]);
    expect(getRunHeaderActions(run("CANCELLED"), dicAll)).toEqual([]);
  });

  it("hides an action without its right", () => {
    expect(getRunHeaderActions(run("DRAFT"), { ...dicAll, validate: false })).toEqual([]);
    expect(keys(getRunHeaderActions(run("PROCESSED", false, true), { ...dicAll, reprocess: false }))).toEqual(["lock*"]);
    expect(keys(getRunHeaderActions(run("PROCESSED", true, true), { ...dicAll, finalize: false }))).toEqual(["unlock"]);
  });

  it("shows Validate on a Draft and asks for data readiness first while it is pending", () => {
    const objPending = { ...run("DRAFT"), dtDataReadinessConfirmedOn: null };
    const [objValidate] = getRunHeaderActions(objPending, dicAll);
    expect(objValidate.strLabel).toBe("Validate");
    expect(objValidate.blnDisabled).toBe(false);
    expect(needsReadinessBeforeValidate(objPending)).toBe(true);
    expect(needsReadinessBeforeValidate(run("DRAFT"))).toBe(false);
    // A reopened run is a Draft again: readiness is asked again (the server cleared it).
    expect(needsReadinessBeforeValidate({ strRunStatus: "DRAFT", dtDataReadinessConfirmedOn: undefined })).toBe(true);
    expect(needsReadinessBeforeValidate({ ...objPending, strRunStatus: "PROCESSED" })).toBe(false);
  });

  it("lets a run whose employees all failed be processed again", () => {
    const objRun = { ...run("PROCESSED"), intFailedEmployeeCount: 3 };
    expect(keys(getRunHeaderActions(objRun, dicAll))).toEqual(["process*"]);
  });
});

describe("payroll run step indicator", () => {
  it("marks done / current / upcoming", () => {
    expect(getRunWorkflowSteps(run("DRAFT")).map((objStep) => objStep.strState)).toEqual(["current", "upcoming", "upcoming", "upcoming", "upcoming"]);
    expect(getRunWorkflowSteps(run("VALIDATED")).map((objStep) => objStep.strState)).toEqual(["done", "done", "current", "upcoming", "upcoming"]);
    expect(getRunWorkflowSteps(run("PROCESSED", false, true))[3].strState).toBe("current");
    expect(getRunWorkflowSteps(run("PROCESSED", true, true))[4].strState).toBe("current");
    expect(getRunWorkflowSteps(run("FINALIZED", true, true)).every((objStep) => objStep.strState === "done")).toBe(true);
  });

  it("shows Locked for a locked processed run", () => {
    expect(getEffectiveRunStatusLabel(run("PROCESSED", true))).toBe("Locked");
    expect(getEffectiveRunStatusLabel(run("PROCESSED"))).toBe("Processed");
    expect(getEffectiveRunStatusLabel(run("FINALIZED", true))).toBe("Finalized");
  });
});

describe("edit run and readiness", () => {
  it("only on an unlocked draft with the edit right", () => {
    expect(canShowEditRun(run("DRAFT"), true)).toBe(true);
    // Edit Run is Draft-only; a Validated run offers Back to Prepare Inputs instead.
    expect(canShowEditRun(run("VALIDATED"), true)).toBe(false);
    expect(canShowBackToPrepare(run("VALIDATED"), true)).toBe(true);
    expect(canShowBackToPrepare(run("VALIDATED"), false)).toBe(false);
    expect(canShowBackToPrepare(run("DRAFT"), true)).toBe(false);
    expect(canShowBackToPrepare(run("PROCESSED"), true)).toBe(false);
    expect(canShowEditRun(run("DRAFT"), false)).toBe(false);
    expect(canShowEditRun(run("PROCESSED"), true)).toBe(false);
    expect(canConfirmDataReadiness(run("FINALIZED", true), true)).toBe(false);
  });
});

describe("loan recovery status", () => {
  it("is Pending, Posted or No dues", () => {
    expect(summarizeLoanRecovery([]).strState).toBe("none");
    expect(summarizeLoanRecovery([{ intPayrollPostingStatus: 0 }, { intPayrollPostingStatus: 10 }])).toEqual({ strState: "pending", intDue: 2, intPosted: 1 });
    expect(summarizeLoanRecovery([{ intPayrollPostingStatus: 10 }, { intPayrollPostingStatus: 20 }]).strState).toBe("posted");
    // Reversed (30) and posting errors (90) are not posted.
    expect(summarizeLoanRecovery([{ intPayrollPostingStatus: 30 }, { intPayrollPostingStatus: 90 }])).toEqual({ strState: "pending", intDue: 2, intPosted: 0 });
  });
});

describe("report links", () => {
  it("carry the month and run", () => {
    const lstLinks = buildRunReportLinks({ intID: 66, dtPayrollMonth: "2026-10-01", strRunStatus: "PROCESSED" }, false);
    expect(lstLinks.map((objLink) => objLink.strKey)).toEqual(["salary-register", "payroll-register", "account-entries"]);
    expect(lstLinks[0].strHref).toBe("/reports/salary-register?month=2026-10&run=66");
    const objNamed = buildRunReportLinks({ intID: 66, dtPayrollMonth: "2026-10-01", strRunStatus: "PROCESSED", strRunName: "Oct 2026", strRunCode: "PR-10" }, false);
    expect(objNamed[1].strHref).toBe("/reports/payroll-register?month=2026-10&run=66&runKey=Oct%202026%20(PR-10)");
    expect(buildRunReportLinks({ intID: 66, dtPayrollMonth: "2026-10-01", strRunStatus: "FINALIZED" }, true)).toHaveLength(6);
    // Every report opened from the run knows which run to go back to.
    const strRunUUID = "3f2b8c1e-5a6d-4e7f-8a9b-0c1d2e3f4a5b";
    const lstFromRun = buildRunReportLinks({ intID: 66, strRecordUUID: strRunUUID, dtPayrollMonth: "2026-10-01", strRunStatus: "FINALIZED" }, true);
    expect(lstFromRun.every((objLink) => objLink.strHref.endsWith(`&fromRun=${strRunUUID}`))).toBe(true);
  });
});
