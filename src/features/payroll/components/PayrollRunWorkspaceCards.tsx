"use client";

/**
 * Payroll run workspace, laid out as in "NavHR Payroll Run UI Visual Reference" (screens) and
 * "Payroll Run UI & Workflow Developer Notes v1.3" (behaviour): header (breadcrumb, title + status,
 * subtitle, the state's buttons), numbered step card, and the Run Summary cards of each state
 * (Draft / Validated: Data Collection & Readiness + Payroll Inputs; Processed / Locked / Finalized:
 * Payroll Totals + Reports). Display only: every figure comes from the run and existing services.
 */

import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { Box, Breadcrumbs, Button, ButtonBase, Checkbox, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Link, Typography } from "@mui/material";
import NextLink from "next/link";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import PageNotices, { type PageNoticeInput } from "@/Common/components/PageNotices";
import PayrollInputPayableDaysImportDialog from "@/features/payroll/components/PayrollInputPayableDaysImportDialog";
import PayrollInputTdsImportDialog from "@/features/payroll/components/PayrollInputTdsImportDialog";
import { attendancePayrollService } from "@/features/payroll/services/attendancePayrollService";
import { loanRecoveryService } from "@/features/payroll/services/loanRecoveryService";
import { payableDaysImportService, type PayableDaysImportStatus } from "@/features/payroll/services/payableDaysImportService";
import { tdsService, type TdsImportStatus } from "@/features/payroll/services/tdsService";
import type { PayrollRunDetailRecord, PayrollRunPermissions, PayrollRunPreValidateChecks } from "@/features/payroll/types";
import {
  buildRunReportLinks,
  getRunWorkflowSteps,
  summarizeLoanRecovery,
  type LoanRecoveryStatus,
} from "@/features/payroll/utils/payrollRunWorkflow";
import { buildPreValidateWarnings, type PreValidateInputs, type PreValidateWarning } from "@/features/payroll/utils/payrollValidateChecks";

type Translate = (strKey: string, strFallback: string) => string;

export const STR_RUN_INK = "#1b2f4b";
export const STR_RUN_MUTED = "#5b6b82";
export const STR_RUN_BLUE = "#1a5a9a";
const STR_BORDER = "#d8e1ec";
const STR_GREEN = "#17703c";

export const objWorkspaceCardSx = {
  background: "#fff",
  border: `1px solid ${STR_BORDER}`,
  borderRadius: "12px",
  minWidth: 0,
  p: { xs: 1.5, md: 2 },
};

/** A column that takes the free height of its flex parent and never shrinks below its content. */
export const objFillColumnSx = { display: "flex", flex: "1 0 auto", flexDirection: "column", minWidth: 0 } as const;

export const objCardTitleSx = { color: STR_RUN_INK, fontSize: "1.15rem", fontWeight: 800, lineHeight: 1.3 };

// Buttons use the app-wide button tokens (common.css --app-button-*), the same values as the
// primaryButton / secondaryButton classes of the other screens.
export const objOutlineButtonSx = {
  background: "var(--app-button-secondary-background)",
  border: "1px solid var(--app-button-secondary-border)",
  borderRadius: "var(--app-button-radius)",
  color: "var(--app-button-secondary-text)",
  fontSize: "var(--app-button-font-size)",
  fontWeight: "var(--app-button-font-weight)",
  minHeight: "var(--app-button-height)",
  px: "var(--app-button-horizontal-padding)",
  py: 0,
  textTransform: "none",
  whiteSpace: "nowrap",
  "&:hover": { background: "var(--app-grid-row-hover-background)" },
  "&.Mui-disabled": { color: "rgba(0, 0, 0, 0.26)" },
};
export const objPrimaryButtonSx = {
  background: "var(--app-button-primary-background)",
  borderRadius: "var(--app-button-radius)",
  boxShadow: "var(--app-button-primary-shadow)",
  color: "var(--app-button-primary-text)",
  fontSize: "var(--app-button-font-size)",
  fontWeight: "var(--app-button-font-weight)",
  minHeight: "var(--app-button-height)",
  px: "var(--app-button-horizontal-padding)",
  py: 0,
  textTransform: "none",
  whiteSpace: "nowrap",
  "&:hover": { background: "var(--app-button-primary-hover)" },
  "&.Mui-disabled": { background: "rgba(0, 0, 0, 0.12)", boxShadow: "none", color: "rgba(0, 0, 0, 0.26)" },
};
const objIconButtonSx = {
  background: "var(--app-button-secondary-background)",
  border: "1px solid var(--app-button-secondary-border)",
  borderRadius: "var(--app-button-radius)",
  color: "var(--app-button-secondary-text)",
  height: "var(--app-button-height)",
  width: "var(--app-button-height)",
};
/** Wide row button of the Payroll Inputs card (text on the left, as in the mockups). */
const objRowButtonSx = { ...objOutlineButtonSx, justifyContent: "flex-start", px: 1.5, width: "100%" };
export const objRunLinkSx = { color: STR_RUN_BLUE, fontSize: "0.92rem", fontWeight: 800, textAlign: "left" };

export const objWorkspaceButtonSx = { outline: objOutlineButtonSx, primary: objPrimaryButtonSx, icon: objIconButtonSx, row: objRowButtonSx };

function formatDate(strDate: string | null | undefined, blnWithTime = false) {
  if (!strDate) return "—";
  const objDate = new Date(strDate);
  if (Number.isNaN(objDate.getTime())) return strDate;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(blnWithTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(objDate);
}

function formatAmount(decValue: number | null | undefined) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(decValue ?? 0));
}

export type ChipTone = "green" | "amber" | "slate" | "blue" | "red";

const DIC_CHIP_TONES: Record<ChipTone, { bg: string; fg: string }> = {
  green: { bg: "#e6f4ea", fg: STR_GREEN },
  amber: { bg: "#fdf1dc", fg: "#94600b" },
  slate: { bg: "#e9edf2", fg: "#3d4c63" },
  blue: { bg: "#e5eefa", fg: STR_RUN_BLUE },
  red: { bg: "#fde8e8", fg: "#b42318" },
};

export function WorkspaceChip({ strLabel, strTone }: { strLabel: string; strTone: ChipTone }) {
  const objTone = DIC_CHIP_TONES[strTone];
  return (
    <Box component="span" sx={{ background: objTone.bg, borderRadius: "999px", color: objTone.fg, display: "inline-flex", fontSize: "0.86rem", fontWeight: 800, lineHeight: 1.2, px: 1.25, py: 0.6, whiteSpace: "nowrap" }}>
      {strLabel}
    </Box>
  );
}

/** Status pill next to the title: Draft / Validated (blue), Processed (green), Locked (amber), Finalized (grey), Cancelled (red). */
export function RunStatusPill({ strStatus, blnIsLocked, t }: { strStatus: string; blnIsLocked: boolean; t: Translate }) {
  const blnLocked = strStatus === "PROCESSED" && blnIsLocked;
  const dicByStatus: Record<string, [string, string, ChipTone]> = {
    DRAFT: ["status_draft", "Draft", "blue"],
    VALIDATED: ["status_validated", "Validated", "blue"],
    PROCESSED: ["status_processed", "Processed", "green"],
    FINALIZED: ["status_finalized", "Finalized", "slate"],
    CANCELLED: ["status_cancelled", "Cancelled", "red"],
  };
  const [strKey, strFallback, strTone] = blnLocked ? ["status_locked", "Locked", "amber" as ChipTone] : dicByStatus[strStatus] ?? ["", strStatus, "slate" as ChipTone];
  return (
    <span data-testid="payroll.run-detail.status-pill">
      <WorkspaceChip strLabel={strKey ? t(strKey, strFallback) : strFallback} strTone={strTone} />
    </span>
  );
}

/**
 * Page header shared by the run screens: breadcrumb "Payroll / Payroll Runs" (+ notices icon), large
 * title with an optional status pill, a "·"-separated subtitle, and the buttons on the right.
 */
export function RunWorkspaceHeader({
  strTitle,
  objStatus,
  strSubtitle,
  lstNotices,
  children,
  t,
  strSection,
  strListTitle,
  strListHref = "/payroll/runs",
  strTestId = "payroll.run-detail.header",
}: {
  strTitle: string;
  objStatus?: ReactNode;
  strSubtitle?: string;
  lstNotices?: PageNoticeInput[];
  children?: ReactNode;
  t: Translate;
  strSection?: string;
  strListTitle?: string;
  strListHref?: string;
  strTestId?: string;
}) {
  return (
    <Box sx={{ pb: 0.5 }} data-testid={strTestId}>
      <Box sx={{ alignItems: "center", display: "flex", gap: 1, minHeight: 24 }}>
        <Breadcrumbs aria-label="breadcrumb" separator={<NavigateNextRoundedIcon sx={{ fontSize: 16 }} />} sx={{ color: STR_RUN_MUTED, fontSize: "0.92rem" }}>
          <Typography sx={{ color: STR_RUN_MUTED, fontSize: "inherit" }}>{strSection ?? t("breadcrumb_section", "Payroll")}</Typography>
          <Link component={NextLink} href={strListHref} underline="hover" sx={{ color: STR_RUN_MUTED, fontSize: "inherit" }}>
            {strListTitle ?? t("breadcrumb_title", "Payroll Runs")}
          </Link>
        </Breadcrumbs>
        {lstNotices?.length ? <PageNotices lstNotices={lstNotices} strControlId="page.notices.icon" /> : null}
      </Box>
      <Box sx={{ alignItems: { md: "flex-start" }, display: "flex", flexDirection: { xs: "column", md: "row" }, gap: 1.5, justifyContent: "space-between", mt: 1 }}>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1.5 }}>
            <Typography component="h1" sx={{ color: STR_RUN_INK, fontSize: { xs: "1.35rem", md: "1.6rem" }, fontWeight: 800, lineHeight: 1.2, minWidth: 0, overflowWrap: "anywhere" }}>
              {strTitle}
            </Typography>
            {objStatus}
          </Box>
          {strSubtitle ? (
            <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.98rem", mt: 0.6 }} data-testid={`${strTestId}.subtitle`}>
              {strSubtitle}
            </Typography>
          ) : null}
        </Box>
        {children ? <Box sx={{ alignItems: "center", display: "flex", flex: "0 0 auto", flexWrap: "wrap", gap: 1 }}>{children}</Box> : null}
      </Box>
    </Box>
  );
}

/** Five numbered steps, not clickable: done = green tick, current = filled blue number, upcoming = grey. */
export function RunStepIndicator({ objRun, t }: { objRun: Pick<PayrollRunDetailRecord, "strRunStatus" | "blnIsLocked">; t: Translate }) {
  const lstSteps = getRunWorkflowSteps(objRun);
  return (
    <Box
      component="ol"
      aria-label={t("workflow_steps", "Payroll run steps")}
      data-testid="payroll.run-detail.steps"
      sx={{ ...objWorkspaceCardSx, display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", sm: "repeat(5, minmax(0, 1fr))" }, listStyle: "none", m: 0, py: { xs: 1.25, md: 1.6 } }}
    >
      {lstSteps.map((objStep, intIndex) => {
        const blnDone = objStep.strState === "done";
        const blnCurrent = objStep.strState === "current";
        return (
          <Box component="li" key={objStep.strKey} aria-current={blnCurrent ? "step" : undefined} sx={{ alignItems: "center", display: "flex", gap: 1.25, minWidth: 0 }}>
            <Box
              sx={{
                alignItems: "center",
                background: blnDone ? "#e6f4ea" : blnCurrent ? STR_RUN_BLUE : "#e9edf2",
                borderRadius: "50%",
                color: blnDone ? STR_GREEN : blnCurrent ? "#fff" : STR_RUN_MUTED,
                display: "flex",
                flex: "0 0 auto",
                fontSize: "0.9rem",
                fontWeight: 800,
                height: 30,
                justifyContent: "center",
                width: 30,
              }}
            >
              {blnDone ? "✓" : intIndex + 1}
            </Box>
            <Typography sx={{ color: blnDone ? STR_GREEN : blnCurrent ? STR_RUN_BLUE : STR_RUN_MUTED, fontSize: "1rem", fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {t(`step_${objStep.strKey}`, objStep.strLabel)}
            </Typography>
          </Box>
        );
      })}
    </Box>
  );
}

const LST_READINESS_ITEMS: Array<[string, string]> = [
  ["readiness_item_joiners", "New joiners – employee and salary details"],
  ["readiness_item_separations", "Employee separations / F&F activation"],
  ["readiness_item_revisions", "Salary revisions / increments"],
  ["readiness_item_loans", "New loans & advances"],
  ["readiness_item_master", "Employee master changes, if applicable"],
];

/**
 * Data Collection & Readiness: the month's master updates are completed in their own modules. One
 * consolidated confirmation per run (who / when) is asked when Validate is clicked; see
 * ReadinessConfirmDialog. The footer shows Pending or who confirmed it and when.
 */
export function RunReadinessCard({ objRun, t }: { objRun: PayrollRunDetailRecord; t: Translate }) {
  const blnConfirmed = Boolean(objRun.dtDataReadinessConfirmedOn);
  return (
    <Box sx={{ ...objWorkspaceCardSx, display: "flex", flexDirection: "column" }} data-testid="payroll.run-detail.readiness">
      <Typography sx={objCardTitleSx}>{t("readiness_title", "Data Collection & Readiness")}</Typography>
      <Box component="ul" sx={{ color: STR_RUN_INK, display: "flex", flexDirection: "column", fontSize: "0.98rem", gap: 1.6, m: 0, mb: 3, mt: 1.75, pl: 3, "& li::marker": { color: STR_RUN_MUTED } }}>
        {LST_READINESS_ITEMS.map(([strKey, strFallback]) => (
          <li key={strKey}>{t(strKey, strFallback)}</li>
        ))}
      </Box>
      <Box sx={{ borderTop: `1px solid ${STR_BORDER}`, mt: "auto", pt: 4 }}>
        {blnConfirmed ? (
          <Typography sx={{ color: STR_GREEN, fontSize: "0.92rem" }} data-testid="payroll.run-detail.readiness.confirmed-by">
            {t("readiness_confirmed_by", "Confirmed by")} {objRun.strDataReadinessConfirmedBy || "—"} {t("readiness_confirmed_on", "on")} {formatDate(objRun.dtDataReadinessConfirmedOn, true)}
          </Typography>
        ) : (
          <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.92rem" }} data-testid="payroll.run-detail.readiness.pending">
            {t("readiness_confirm_hint", "Confirm applicable monthly updates are complete.")}
          </Typography>
        )}
      </Box>
    </Box>
  );
}

type CheckState = "ok" | "blocked" | "warning";

export function PreCheckRow({ strState, strLabel, strDetail, children, strTestId }: { strState: CheckState; strLabel: string; strDetail: ReactNode; children?: ReactNode; strTestId: string }) {
  const dicIcon = {
    ok: { bg: "#e6f4ea", fg: STR_GREEN, text: "✓" },
    blocked: { bg: "#fde8e8", fg: "#b42318", text: "✕" },
    warning: { bg: "#fdf1dc", fg: "#94600b", text: "!" },
  }[strState];
  return (
    <Box sx={{ borderTop: `1px solid ${STR_BORDER}`, display: "flex", gap: 1.5, py: 1.5 }} data-testid={strTestId} data-state={strState}>
      <Box sx={{ alignItems: "center", background: dicIcon.bg, borderRadius: "50%", color: dicIcon.fg, display: "flex", flex: "0 0 auto", fontSize: "0.85rem", fontWeight: 800, height: 26, justifyContent: "center", width: 26 }}>
        {dicIcon.text}
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography sx={{ color: STR_RUN_INK, fontSize: "1rem", fontWeight: 800 }}>{strLabel}</Typography>
        <Box sx={{ color: strState === "blocked" ? "#b42318" : STR_RUN_MUTED, fontSize: "0.9rem", mt: 0.4 }}>{strDetail}</Box>
        {children}
      </Box>
    </Box>
  );
}

/** A short scrollable list of "CODE – Name – detail" lines under a check row, with "+N more". */
export function CheckEmployeeList({ lstLines, intTotal, strTestId, t }: { lstLines: { strKey: string; strText: string; blnStrong?: boolean }[]; intTotal: number; strTestId: string; t: Translate }) {
  if (!lstLines.length) return null;
  return (
    <Box sx={{ background: "#f7f9fc", border: `1px solid ${STR_BORDER}`, borderRadius: "8px", color: STR_RUN_INK, fontSize: "0.86rem", maxHeight: 150, mt: 1, overflowY: "auto", px: 1.25, py: 0.75 }} data-testid={strTestId}>
      {lstLines.map((objLine) => (
        <Box key={objLine.strKey} sx={{ fontWeight: objLine.blnStrong ? 700 : 400 }}>{objLine.strText}</Box>
      ))}
      {intTotal > lstLines.length ? <Box sx={{ color: STR_RUN_MUTED }}>+{intTotal - lstLines.length} {t("more", "more")}</Box> : null}
    </Box>
  );
}

function employeeLabel(objItem: { strEmployeeCode: string | null; strEmployeeName: string | null }) {
  return `${objItem.strEmployeeCode || "—"} – ${objItem.strEmployeeName || "—"}`;
}

function shortDate(strDate: string | null | undefined) {
  if (!strDate) return "—";
  const objDate = new Date(`${strDate.slice(0, 10)}T00:00:00`);
  return Number.isNaN(objDate.getTime()) ? strDate : objDate.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

/**
 * Validate, in two steps:
 * 1. "Are you sure?" (on a Draft whose data readiness is still pending, saying Yes also records it);
 * 2. Draft / Validated salary runs only: the inputs still missing, one line each (payable days,
 *    attendance approvals / changes, joiners and leavers, manual TDS, loan instalments), with
 *    Validate Anyway. Nothing missing: validation starts straight away. What is skipped shows again
 *    in the Validation Summary, where missing payable days block processing.
 */
export function ValidateRunDialog({
  objRun,
  blnOpen,
  blnBusy,
  blnCheckInputs,
  onCancel,
  onValidate,
  onViewPayrollInputs,
  t,
}: {
  objRun: PayrollRunDetailRecord;
  blnOpen: boolean;
  blnBusy: boolean;
  /** Look for missing inputs after the confirmation (Draft / Validated salary runs). */
  blnCheckInputs: boolean;
  onCancel: () => void;
  /** blnConfirmReadiness: record the readiness confirmation before validating. */
  onValidate: (blnConfirmReadiness: boolean) => void;
  onViewPayrollInputs: () => void;
  t: Translate;
}) {
  const blnReadinessPending = objRun.strRunStatus === "DRAFT" && !objRun.dtDataReadinessConfirmedOn;
  const [strStep, setStrStep] = useState<"confirm" | "checking" | "warnings">("confirm");
  const [lstWarnings, setLstWarnings] = useState<PreValidateWarning[]>([]);
  // A check still loading when the dialog is closed must not start validation afterwards.
  const objCheckToken = useRef(0);

  function close() {
    objCheckToken.current += 1;
    onCancel();
  }

  async function confirmValidate() {
    if (!blnCheckInputs) {
      onValidate(blnReadinessPending);
      return;
    }
    const intToken = ++objCheckToken.current;
    setStrStep("checking");
    const lstFound = buildPreValidateWarnings(await loadPreValidateInputs(objRun), t);
    if (intToken !== objCheckToken.current) return;
    if (!lstFound.length) {
      onValidate(blnReadinessPending);
      return;
    }
    setLstWarnings(lstFound);
    setStrStep("warnings");
  }

  const strRunLabel = objRun.strRunName || objRun.strRunCode || "";
  return (
    <Dialog
      open={blnOpen}
      onClose={() => !blnBusy && close()}
      maxWidth="sm"
      fullWidth
      data-testid="payroll.run-detail.readiness.dialog"
      TransitionProps={{ onEnter: () => { setStrStep("confirm"); setLstWarnings([]); } }}
    >
      <DialogTitle sx={{ color: STR_RUN_INK, fontWeight: 800 }}>
        {strStep === "warnings" ? t("validate_missing_title", "Some inputs are missing") : t("validate_confirm_title", "Validate Payroll?")}
      </DialogTitle>
      <DialogContent>
        {strStep === "warnings" ? (
          <>
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }} data-testid="payroll.run-detail.validate.missing-list">
              {lstWarnings.map((objWarning) => (
                <Box component="li" key={objWarning.strKey} sx={{ alignItems: "flex-start", color: STR_RUN_INK, display: "flex", fontSize: "0.92rem", gap: 1, py: 0.6 }}>
                  <WarningAmberRoundedIcon sx={{ color: "#b54708", fontSize: 18, mt: "2px" }} />
                  <span>{objWarning.strText}</span>
                </Box>
              ))}
            </Box>
            <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.92rem", mt: 1.5 }}>
              {t("validate_missing_question", "Do you still want to validate? Anything that blocks processing is listed in the Validation Summary.")}
            </Typography>
          </>
        ) : (
          <>
            <Typography sx={{ color: STR_RUN_INK, fontSize: "0.95rem" }}>
              {t("validate_confirm_message", "Are you sure you want to validate this payroll run?")}{strRunLabel ? ` (${strRunLabel})` : ""}
            </Typography>
            {blnReadinessPending ? (
              <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.9rem", mt: 1 }}>
                {t("validate_confirm_readiness", "By validating, you confirm that all employee, salary and loan master updates for this payroll month and scope are complete.")}
              </Typography>
            ) : null}
            {strStep === "checking" ? (
              <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.9rem", mt: 1.5 }} data-testid="payroll.run-detail.pre-validate.loading">
                {t("pre_validate_loading", "Checking payroll inputs...")}
              </Typography>
            ) : null}
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button sx={objOutlineButtonSx} onClick={close} disabled={blnBusy} data-testid="payroll.run-detail.validate.cancel.button">
          {strStep === "warnings" ? t("cancel", "Cancel") : t("no", "No")}
        </Button>
        {strStep === "warnings" ? (
          <>
            <Button sx={objOutlineButtonSx} onClick={onViewPayrollInputs} disabled={blnBusy} data-testid="payroll.run-detail.validate.view-inputs.button">
              {t("view_payroll_inputs", "View Payroll Inputs")}
            </Button>
            <Button sx={objPrimaryButtonSx} onClick={() => onValidate(blnReadinessPending)} disabled={blnBusy} data-testid="payroll.run-detail.validate.anyway.button">
              {t("validate_anyway", "Validate Anyway")}
            </Button>
          </>
        ) : (
          <Button sx={objPrimaryButtonSx} onClick={() => void confirmValidate()} disabled={blnBusy || strStep === "checking"} data-testid="payroll.run-detail.readiness.dialog.confirm.button">
            {t("validate_confirm_yes", "Yes, Validate")}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

/** "Are you sure?" before Process, in the same style as Validate. */
export function ProcessRunDialog({
  objRun,
  blnOpen,
  blnBusy,
  onCancel,
  onProcess,
  t,
}: {
  objRun: PayrollRunDetailRecord;
  blnOpen: boolean;
  blnBusy: boolean;
  onCancel: () => void;
  onProcess: () => void;
  t: Translate;
}) {
  const strRunLabel = objRun.strRunName || objRun.strRunCode || "";
  return (
    <Dialog open={blnOpen} onClose={() => !blnBusy && onCancel()} maxWidth="sm" fullWidth data-testid="payroll.run-detail.process-confirm.dialog">
      <DialogTitle sx={{ color: STR_RUN_INK, fontWeight: 800 }}>{t("process_confirm_title", "Process Payroll?")}</DialogTitle>
      <DialogContent>
        <Typography sx={{ color: STR_RUN_INK, fontSize: "0.95rem" }}>
          {t("process_confirm_message", "Are you sure you want to process this payroll run?")}{strRunLabel ? ` (${strRunLabel})` : ""}
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button sx={objOutlineButtonSx} onClick={onCancel} disabled={blnBusy} data-testid="payroll.run-detail.process-confirm.cancel.button">
          {t("no", "No")}
        </Button>
        <Button sx={objPrimaryButtonSx} onClick={onProcess} disabled={blnBusy} data-testid="payroll.run-detail.process-confirm.submit.button">
          {t("process_confirm_yes", "Yes, Process")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** The inputs the missing-inputs step looks at; a source that fails to load is left out (the
 * payable-days check reports its error, validation checks the same on the server). */
async function loadPreValidateInputs(objRun: PayrollRunDetailRecord): Promise<PreValidateInputs> {
  const [dicPayableDays, objTds, lstLoanRows, objChecks] = await Promise.all([
    payableDaysImportService.getImportStatus(objRun.intID).then(
      (objStatus) => ({ objStatus, strError: "" }),
      (objError: unknown) => ({ objStatus: null, strError: objError instanceof Error ? objError.message : String(objError) }),
    ),
    tdsService.getImportStatus(objRun.intID).catch(() => null),
    loanRecoveryService.listEligible(objRun.strRecordUUID).then((objResult) => objResult.lstRows ?? [], () => null),
    attendancePayrollService.getPreValidateChecks(objRun.intID).catch(() => null),
  ]);
  return {
    objPayableDays: dicPayableDays.objStatus,
    strPayableDaysError: dicPayableDays.strError,
    objTds,
    objLoans: lstLoanRows ? summarizeLoanRecovery(lstLoanRows) : null,
    objChecks,
  };
}

function InputRow({
  strLabel,
  objChip,
  blnChipInline,
  objDetail,
  children,
  blnFirst,
  strTestId,
}: {
  strLabel: string;
  objChip?: ReactNode;
  blnChipInline?: boolean;
  objDetail?: ReactNode;
  children?: ReactNode;
  blnFirst?: boolean;
  strTestId?: string;
}) {
  return (
    <Box
      sx={{ alignItems: "center", borderTop: blnFirst ? "none" : `1px solid ${STR_BORDER}`, display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "minmax(0, 1fr) minmax(190px, 42%)" }, py: 1.75 }}
      data-testid={strTestId}
    >
      <Box sx={{ minWidth: 0 }}>
        <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 2 }}>
          <Typography sx={{ color: STR_RUN_INK, fontSize: "1.05rem", fontWeight: 800 }}>{strLabel}</Typography>
          {objChip && blnChipInline ? objChip : null}
        </Box>
        {objChip && !blnChipInline ? <Box sx={{ mt: 1 }}>{objChip}</Box> : null}
        {objDetail ? <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.9rem", mt: 1.25 }}>{objDetail}</Typography> : null}
      </Box>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>{children}</Box>
    </Box>
  );
}

/**
 * Payroll Inputs (Draft / Validated): only the input methods that apply to this run.
 * - Payable Days: Import Payable Days when the run takes an Excel import; Fetch from Attendance and
 *   Attendance Inputs when payable days come from Attendance & Leave instead.
 * - TDS: the run's TDS mode; Import TDS only in Manual mode (and with the right).
 * - Loan Instalment Recovery: Pending / Posted / No instalments due from the actual instalments;
 *   Post Loan Recovery opens the existing Loan Recovery page for this run.
 * A Variable Pay run shows its own Variable Pay inputs instead.
 */
export function RunInputsCard({
  objRun,
  dicPermissions,
  blnCanEdit,
  blnBusy,
  onFetchAttendance,
  onViewPayrollInputs,
  onOpenLoanRecovery,
  onOpenVariablePay,
  onFetchVariablePay,
  onImported,
  onError,
  t,
}: {
  objRun: PayrollRunDetailRecord;
  dicPermissions: PayrollRunPermissions | null;
  blnCanEdit: boolean;
  blnBusy: boolean;
  onFetchAttendance: () => void;
  onViewPayrollInputs: () => void;
  onOpenLoanRecovery: () => void;
  onOpenVariablePay: () => void;
  onFetchVariablePay: () => void;
  onImported: (strMessage: string) => void;
  onError: (strMessage: string) => void;
  t: Translate;
}) {
  const blnVariablePay = objRun.strRunTypeCode === "VARIABLE_PAY";
  const blnPayableDaysRight = Boolean(dicPermissions?.import_payable_days) && !blnVariablePay;
  const blnTdsImport = Boolean(dicPermissions?.import_tds) && !blnVariablePay;
  const strRunLabel = objRun.strRunName || objRun.strRunCode || "";
  const [objPayableDays, setObjPayableDays] = useState<PayableDaysImportStatus | null>(null);
  const [objTds, setObjTds] = useState<TdsImportStatus | null>(null);
  const [objLoans, setObjLoans] = useState<LoanRecoveryStatus | null>(null);
  const [blnLoansUnavailable, setBlnLoansUnavailable] = useState(false);
  const [strOpenImport, setStrOpenImport] = useState<"payableDays" | "tds" | null>(null);

  const loadStatuses = useCallback(async () => {
    if (blnVariablePay) return;
    const lstErrors: string[] = [];
    await Promise.all([
      payableDaysImportService.getImportStatus(objRun.intID).then(setObjPayableDays).catch((objError: unknown) => {
        setObjPayableDays(null);
        if (blnPayableDaysRight) lstErrors.push(objError instanceof Error ? objError.message : String(objError));
      }),
      tdsService.getImportStatus(objRun.intID).then(setObjTds).catch(() => setObjTds(null)),
      loanRecoveryService
        .listEligible(objRun.strRecordUUID)
        .then((objResult) => {
          setObjLoans(summarizeLoanRecovery(objResult.lstRows ?? []));
          setBlnLoansUnavailable(false);
        })
        .catch(() => {
          setObjLoans(null);
          setBlnLoansUnavailable(true);
        }),
    ]);
    if (lstErrors.length) onError(lstErrors[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [objRun.intID, objRun.strRecordUUID, blnPayableDaysRight, blnVariablePay]);

  useEffect(() => {
    void loadStatuses();
  }, [loadStatuses, objRun.dtLastModifiedOn]);

  function finishImport(strMessage: string) {
    setStrOpenImport(null);
    onImported(strMessage);
    void loadStatuses();
  }

  // Payable days: employees of the run with a payroll input row, against the run's employees.
  const intEmployees = Number(objRun.intEmployeeCount || 0);
  const intWithInputs = Number(objRun.dicSummary?.intInputCount || 0);
  const intImportedDays = objPayableDays?.intEmployeesWithImportedDays ?? 0;
  const blnAllUpdated = intEmployees > 0 && intWithInputs >= intEmployees;
  // Payable days come from either source: Fetch from Attendance (attendance and approved leave in
  // HRMS) or Import Payable Days (client sheet); both buttons are offered while the run is open.
  const blnImportMode = intImportedDays > 0;
  const strPayableDetail = intWithInputs <= 0
    ? t("payable_days_fetch_or_import", "Fetch from Attendance, import a sheet or enter days manually")
    : intImportedDays > 0
      ? t("payable_days_source_import", "Source: Excel Import")
      : t("payable_days_source_attendance", "Source: Attendance & Leave");
  const blnManualTds = objTds?.strTdsMode === "CLIENT_PROVIDED";
  const intManualTds = objTds?.intEmployeesWithClientTds ?? 0;

  return (
    <Box sx={objWorkspaceCardSx} data-testid="payroll.run-detail.inputs">
      <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1, justifyContent: "space-between" }}>
        <Typography sx={objCardTitleSx}>{t("payroll_inputs_title", "Payroll Inputs")}</Typography>
        <Link component="button" type="button" underline="hover" onClick={onViewPayrollInputs} sx={{ ...objRunLinkSx, mr: { md: 2 } }} data-testid="payroll.run-detail.inputs.view-payroll-inputs.link">
          {t("view_payroll_inputs_arrow", "View Payroll Inputs →")}
        </Link>
      </Box>

      {blnVariablePay ? (
        <InputRow blnFirst strLabel={t("input_variable_pay", "Variable Pay")} objDetail={t("variable_pay_inputs_hint", "Approved Variable Pay transactions for this run.")}>
          {dicPermissions?.fetch_variable_pay ? (
            <Button sx={objRowButtonSx} disabled={blnBusy} onClick={onFetchVariablePay} data-testid="payroll.run-detail.inputs.fetch-variable-pay.button">
              {t("fetch_variable_pay_button", "Fetch Variable Pay")}
            </Button>
          ) : null}
          {dicPermissions?.view_variable_pay ? (
            <Link component="button" type="button" underline="hover" onClick={onOpenVariablePay} sx={{ ...objRunLinkSx, px: 1 }}>
              {t("variable_pay_inputs_arrow", "Variable Pay Inputs →")}
            </Link>
          ) : null}
        </InputRow>
      ) : (
        <>
          <InputRow
            blnFirst
            strTestId="payroll.run-detail.inputs.payable-days"
            strLabel={t("input_payable_days", "Payable Days")}
            objChip={
              intWithInputs > 0
                ? <WorkspaceChip strLabel={`${intWithInputs} ${t("of", "of")} ${intEmployees || intWithInputs} ${t("updated", "updated")}`} strTone={blnAllUpdated ? "green" : "amber"} />
                : <WorkspaceChip strLabel={t("payable_days_not_loaded", "Not loaded")} strTone="amber" />
            }
            objDetail={strPayableDetail}
          >
            {blnCanEdit ? (
              <Button
                sx={objRowButtonSx}
                disabled={blnBusy}
                title={blnImportMode ? t("fetch_skips_imported", "Employees whose days were imported keep the imported days.") : ""}
                onClick={onFetchAttendance}
                data-testid="payroll.run-detail.inputs.fetch-attendance.button"
              >
                {t("fetch_from_attendance", "Fetch from Attendance")}
              </Button>
            ) : null}
            {blnPayableDaysRight ? (
              <Button
                sx={objRowButtonSx}
                disabled={blnBusy || !objPayableDays || objPayableDays.blnImportEnabled === false}
                title={objPayableDays?.blnImportEnabled === false ? objPayableDays.strImportDisabledReason ?? "" : ""}
                onClick={() => setStrOpenImport("payableDays")}
                data-testid="payroll.run-detail.inputs.import-payable-days.button"
              >
                {t("payable_days_import_button", "Import Payable Days")}
              </Button>
            ) : null}
          </InputRow>

          <InputRow
            strTestId="payroll.run-detail.inputs.tds"
            strLabel={t("input_tds", "TDS")}
            blnChipInline
            objChip={
              objTds
                ? <WorkspaceChip strLabel={blnManualTds ? t("tds_mode_manual_chip", "Manual TDS") : t("tds_mode_automatic_chip", "Automatic TDS")} strTone={blnManualTds ? "amber" : "green"} />
                : undefined
            }
            objDetail={
              !objTds
                ? "—"
                : blnManualTds
                  ? intManualTds > 0
                    ? `${intManualTds} ${t("manual_tds_entries", "manual TDS entries")}`
                    : t("no_manual_tds_entries", "No manual TDS entries imported")
                  : t("tds_calculated_by_hrms", "Calculated by HRMS")
            }
          >
            {blnTdsImport && blnManualTds ? (
              <Button
                sx={objRowButtonSx}
                disabled={blnBusy || objTds?.blnImportEnabled === false}
                title={objTds?.blnImportEnabled === false ? objTds.strImportDisabledReason ?? "" : ""}
                onClick={() => setStrOpenImport("tds")}
                data-testid="payroll.run-detail.inputs.import-tds.button"
              >
                {t("tds_import_button", "Import TDS")}
              </Button>
            ) : null}
          </InputRow>

          <InputRow
            strTestId="payroll.run-detail.inputs.loan-recovery"
            strLabel={t("input_loan_recovery", "Loan Instalment Recovery")}
            objChip={
              blnLoansUnavailable || !objLoans
                ? undefined
                : objLoans.strState === "none"
                  ? <WorkspaceChip strLabel={t("loan_recovery_none_chip", "No instalments due")} strTone="green" />
                  : objLoans.strState === "posted"
                    ? <WorkspaceChip strLabel={t("loan_recovery_posted_chip", "Posted")} strTone="green" />
                    : <WorkspaceChip strLabel={t("loan_recovery_pending_chip", "Pending posting")} strTone="amber" />
            }
            objDetail={blnLoansUnavailable ? "—" : undefined}
          >
            {!blnLoansUnavailable ? (
              <Button sx={objRowButtonSx} onClick={onOpenLoanRecovery} data-testid="payroll.run-detail.inputs.loan-recovery.button">
                {objLoans?.strState === "pending" ? t("post_loan_recovery", "Post Loan Recovery →") : t("view_loan_recovery", "View Loan Recovery →")}
              </Button>
            ) : null}
          </InputRow>
        </>
      )}

      {blnPayableDaysRight && strOpenImport === "payableDays" ? (
        <PayrollInputPayableDaysImportDialog blnOpen intPayrollRunID={objRun.intID} strRunLabel={strRunLabel} objStatus={objPayableDays} t={t}
          onClose={() => setStrOpenImport(null)} onImported={finishImport} />
      ) : null}
      {blnTdsImport && strOpenImport === "tds" ? (
        <PayrollInputTdsImportDialog blnOpen intPayrollRunID={objRun.intID} strRunLabel={strRunLabel} objStatus={objTds} t={t}
          onClose={() => setStrOpenImport(null)} onImported={finishImport} />
      ) : null}
    </Box>
  );
}

/** Soft full-width strip with the state's next step or the outcome of the last action. */
export function RunHintStrip({ strText, strTone = "blue", strTestId = "payroll.run-detail.hint" }: { strText: string; strTone?: "blue" | "green" | "amber" | "red"; strTestId?: string }) {
  const dicTones = {
    blue: { bg: "#e8f0fb", fg: "#264a75" },
    green: { bg: "#e9f6ee", fg: "#17603a" },
    amber: { bg: "#fdf3e1", fg: "#8a5a0b" },
    red: { bg: "#fdeee4", fg: "#a63a1f" },
  } as const;
  return (
    <Box sx={{ background: dicTones[strTone].bg, borderRadius: "10px", color: dicTones[strTone].fg, fontSize: "0.98rem", px: 2.25, py: 1.5 }} data-testid={strTestId}>
      {strText}
    </Box>
  );
}

function TotalTile({ strLabel, strValue, objNote, blnNet }: { strLabel: string; strValue: string; objNote?: ReactNode; blnNet?: boolean }) {
  return (
    <Box sx={{ background: blnNet ? "#e9f6ee" : "#f7f9fc", border: `1px solid ${blnNet ? "#cfe9d8" : "#e3e9f1"}`, borderRadius: "10px", minWidth: 0, px: 1.75, py: 1.25 }}>
      <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.92rem" }}>{strLabel}</Typography>
      <Typography sx={{ color: blnNet ? STR_GREEN : STR_RUN_INK, fontSize: { xs: "1.25rem", md: "1.45rem" }, fontWeight: 800, lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={strValue}>
        {strValue}
      </Typography>
      <Box sx={{ fontSize: "0.78rem", minHeight: "1.1em" }}>{objNote}</Box>
    </Box>
  );
}

/**
 * Payroll Totals of the processed run, as stored on the run (never recomputed here): Gross Earnings,
 * Other Deductions (the employee deductions total, which excludes TDS), Tax (TDS) with the TDS mode,
 * Net Pay and Employer Contributions; then processed / failed counts and the last processed date.
 */
export function RunTotalsCard({ objRun, t }: { objRun: PayrollRunDetailRecord; t: Translate }) {
  const [strTdsMode, setStrTdsMode] = useState<string | null>(null);
  useEffect(() => {
    if (objRun.strRunTypeCode === "VARIABLE_PAY") return;
    let blnCurrent = true;
    tdsService
      .getImportStatus(objRun.intID)
      .then((objStatus) => {
        if (blnCurrent) setStrTdsMode(objStatus.strTdsMode ?? null);
      })
      .catch(() => {
        if (blnCurrent) setStrTdsMode(null);
      });
    return () => {
      blnCurrent = false;
    };
  }, [objRun.intID, objRun.strRunTypeCode]);
  const strTdsNote =
    strTdsMode === "CLIENT_PROVIDED"
      ? t("tds_mode_manual_chip", "Manual TDS")
      : strTdsMode === "CARRY_FORWARD"
        ? t("tds_mode_carry_forward_chip", "Carried-forward TDS")
        : strTdsMode
          ? t("tds_mode_automatic_chip", "Automatic TDS")
          : "";
  return (
    <Box sx={objWorkspaceCardSx} data-testid="payroll.run-detail.totals">
      <Typography sx={objCardTitleSx}>{t("payroll_totals_title", "Payroll Totals")}</Typography>
      <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(5, minmax(0, 1fr))" }, mt: 1.5 }}>
        <TotalTile strLabel={t("gross_earnings", "Gross Earnings")} strValue={formatAmount(objRun.decGrossPayTotal)} />
        <TotalTile strLabel={t("other_deductions", "Other Deductions")} strValue={formatAmount(objRun.decDeductionTotal)}
          objNote={<Typography component="span" sx={{ color: STR_RUN_MUTED, fontSize: "inherit" }}>{t("excludes_tds", "Excludes TDS")}</Typography>} />
        <TotalTile strLabel={t("tax_tds", "Tax (TDS)")} strValue={formatAmount(objRun.decTaxTotal)}
          objNote={strTdsNote ? <Typography component="span" sx={{ color: strTdsMode === "CLIENT_PROVIDED" || strTdsMode === "CARRY_FORWARD" ? "#94600b" : STR_GREEN, fontSize: "inherit", fontWeight: 800 }}>{strTdsNote}</Typography> : undefined} />
        <TotalTile blnNet strLabel={t("net_pay", "Net Pay")} strValue={formatAmount(objRun.decNetPayTotal)} />
        <TotalTile strLabel={t("employer_contributions", "Employer Contributions")} strValue={formatAmount(objRun.decEmployerContributionTotal)} />
      </Box>
      <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.95rem", mt: 1.25 }} data-testid="payroll.run-detail.totals.counts">
        {objRun.intProcessedEmployeeCount ?? 0} {t("employees_processed", "employees processed")}
        {"  ·  "}
        {objRun.intFailedEmployeeCount ?? 0} {t("failed_lower", "failed")}
        {objRun.dtLastExecutedOn ? `  ·  ${t("last_processed", "Last processed")} ${formatDate(objRun.dtLastExecutedOn)}` : ""}
      </Typography>
    </Box>
  );
}

/**
 * Reports of the run, opened in the same tab already filtered to its month and run, with a "Back to
 * Payroll Run" button: Salary Register, Payroll Register and Account Entries once processed; Bank
 * File, PF ECR and ESIC added once finalized.
 * View Payroll Inputs on the right while the run can still be corrected (Processed, unlocked).
 */
export function RunReportsCard({ objRun, onViewPayrollInputs, t }: { objRun: PayrollRunDetailRecord; onViewPayrollInputs?: () => void; t: Translate }) {
  const blnFinalized = objRun.strRunStatus === "FINALIZED";
  const lstLinks = buildRunReportLinks(objRun, blnFinalized);
  return (
    <Box sx={objWorkspaceCardSx} data-testid="payroll.run-detail.reports">
      <Typography sx={objCardTitleSx}>{t("reports_title", "Reports")}</Typography>
      <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1.25, justifyContent: "space-between", mt: 1.25 }}>
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.25 }}>
          {lstLinks.map((objLink) => (
            <Button key={objLink.strKey} sx={{ ...objOutlineButtonSx, height: 40 }} component={NextLink} href={objLink.strHref}
              data-testid={`payroll.run-detail.reports.${objLink.strKey}.link`}>
              {t(`report_${objLink.strKey.replaceAll("-", "_")}`, objLink.strLabel)}
            </Button>
          ))}
        </Box>
        {onViewPayrollInputs ? (
          <Link component="button" type="button" underline="hover" onClick={onViewPayrollInputs} sx={{ ...objRunLinkSx, mr: { md: 6 } }} data-testid="payroll.run-detail.reports.view-payroll-inputs.link">
            {t("view_payroll_inputs_arrow", "View Payroll Inputs →")}
          </Link>
        ) : null}
      </Box>
    </Box>
  );
}

/**
 * Validation Summary card: the result banner, then the counts (Employees validated / Errors / Warnings)
 * when validation passed, and the issues table (children) when there are issues.
 */
export function RunValidationSummaryCard({
  strState,
  intEmployeesValidated,
  intErrors,
  intWarnings,
  intBlockedEmployees = 0,
  children,
  t,
}: {
  strState: "not_run" | "passed" | "issues" | "processed";
  intEmployeesValidated: number;
  intErrors: number;
  intWarnings: number;
  /** Issues state: employees with at least one error. */
  intBlockedEmployees?: number;
  children?: ReactNode;
  t: Translate;
}) {
  const dicBanner: Record<typeof strState, { strText: string; bg: string; fg: string }> = {
    not_run: { strText: t("validation_not_run", "Validation has not been run yet. Complete the payroll inputs, then click Validate."), bg: "#e8f0fb", fg: "#264a75" },
    passed: { strText: t("validation_passed_banner", "Validation successful. You can now proceed to process payroll."), bg: "#e9f6ee", fg: "#17603a" },
    issues: { strText: t("validation_issues_banner", "Validation found errors. Correct the issues and validate again."), bg: "#fdeee4", fg: "#a63a1f" },
    processed: { strText: t("validation_processed_banner", "Validation completed and payroll has been processed."), bg: "#e9f6ee", fg: "#17603a" },
  };
  const [blnStepsOpen, setBlnStepsOpen] = useState(false);
  const objBanner = dicBanner[strState];
  const lstStats: Array<[string, number, string]> = [
    strState === "issues"
      ? [t("employees_with_errors", "Employees with errors"), intBlockedEmployees, intBlockedEmployees > 0 ? "#b42318" : STR_GREEN]
      : [t("employees_validated", "Employees validated"), intEmployeesValidated, STR_GREEN],
    [t("errors_blocking", "Errors (block processing)"), intErrors, intErrors > 0 ? "#b42318" : STR_GREEN],
    [t("warnings_not_blocking", "Warnings (do not block)"), intWarnings, intWarnings > 0 ? "#94600b" : STR_GREEN],
  ];
  return (
    <Box sx={{ ...objWorkspaceCardSx, ...objFillColumnSx }} data-testid="payroll.run-detail.validation-summary">
      <Typography sx={objCardTitleSx}>{t("validation_summary", "Validation Summary")}</Typography>
      <Box sx={{ background: objBanner.bg, borderRadius: "8px", color: objBanner.fg, fontSize: "0.98rem", mt: 1.25, px: 2, py: 1.4 }}>{objBanner.strText}</Box>
      {strState !== "not_run" ? (
        <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" }, mt: 1.75, mb: 1 }}>
          {lstStats.map(([strLabel, intValue, strColor]) => (
            <Box key={strLabel} sx={{ alignItems: "baseline", display: "grid", gap: 2, gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", pr: { md: 3 } }}>
              <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.95rem" }}>{strLabel}</Typography>
              <Typography sx={{ color: strColor, fontSize: "1.45rem", fontWeight: 800 }}>{intValue}</Typography>
            </Box>
          ))}
        </Box>
      ) : null}
      {strState === "issues" ? (
        <Box sx={{ background: "#f7f9fc", border: "1px solid #e3e9f1", borderRadius: "8px", color: STR_RUN_INK, mt: 1.5 }} data-testid="payroll.run-detail.validation-summary.next-steps">
          <ButtonBase
            onClick={() => setBlnStepsOpen((blnOpen) => !blnOpen)}
            aria-expanded={blnStepsOpen}
            sx={{ borderRadius: "8px", justifyContent: "space-between", px: 2, py: 1, width: "100%" }}
            data-controlid="payroll.run-detail.validation-summary.next-steps.toggle"
          >
            <Typography component="span" sx={{ fontSize: "0.95rem", fontWeight: 800 }}>{t("validation_next_steps", "Next steps")}</Typography>
            <ExpandMoreRoundedIcon sx={{ transform: blnStepsOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s" }} />
          </ButtonBase>
          <Collapse in={blnStepsOpen}>
          <Box component="ol" sx={{ color: STR_RUN_MUTED, fontSize: "0.92rem", m: 0, pb: 1.25, pl: 4.5, pr: 2, "& li": { py: 0.15 } }}>
            <li>{t("validation_step_errors", "Fix every Error below: the link in each row opens the page where it is corrected. Errors stop processing.")}</li>
            <li>{t("validation_step_warnings", "Review the Warnings. They do not stop processing, but check that the salary will be right.")}</li>
            <li>{t("validation_step_again", "Click Validate again. When no errors are left, Process becomes available.")}</li>
          </Box>
          </Collapse>
        </Box>
      ) : null}
      {children ? <Box sx={{ mt: 1.5, ...objFillColumnSx }}>{children}</Box> : null}
    </Box>
  );
}
