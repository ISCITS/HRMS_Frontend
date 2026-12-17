"use client";

/**
 * Payroll run workspace, laid out as in "NavHR Payroll Run UI Visual Reference" (screens) and
 * "Payroll Run UI & Workflow Developer Notes v1.3" (behaviour): header (breadcrumb, title + status,
 * subtitle, the state's buttons), numbered step card, and the Run Summary cards of each state
 * (Draft / Validated: Data Collection & Readiness + Payroll Inputs; Processed / Locked / Finalized:
 * Payroll Totals + Reports). Display only: every figure comes from the run and existing services.
 */

import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import { Box, Breadcrumbs, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Link, Typography } from "@mui/material";
import NextLink from "next/link";
import { type ReactNode, useCallback, useEffect, useState } from "react";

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
const objPrimaryButtonSx = {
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
 * "Before you validate" (workflow notes section 3 + pre-validate check), opened by Validate on a Draft /
 * Validated run. Checks what has to be loaded before validation:
 * - Payable Days for every employee in scope (fetched from Attendance, imported or entered) - holds
 *   Validate while any are missing (the server refuses too: the engine would pay them the full month);
 * - TDS (Manual mode): imported entries - a warning only;
 * - Loan instalments due but not posted - a warning only;
 * and, while it is pending, the data readiness confirmation (recorded on Validate).
 * A Variable Pay run checks only the confirmation.
 */
export function PreValidateCheckDialog({
  objRun,
  blnOpen,
  blnBusy,
  onCancel,
  onConfirm,
  onViewPayrollInputs,
  onOpenLoanRecovery,
  onRefetchEmployees,
  t,
}: {
  objRun: PayrollRunDetailRecord;
  blnOpen: boolean;
  blnBusy: boolean;
  onCancel: () => void;
  /** blnConfirmReadiness: record the readiness confirmation before validating. */
  onConfirm: (blnConfirmReadiness: boolean) => void;
  onViewPayrollInputs: () => void;
  onOpenLoanRecovery: () => void;
  /** Fetch from Attendance again for these employees only (absent without the right). */
  onRefetchEmployees?: (lstEmployeeIDs: number[]) => Promise<void>;
  t: Translate;
}) {
  const blnVariablePay = objRun.strRunTypeCode === "VARIABLE_PAY";
  const blnReadinessPending = objRun.strRunStatus === "DRAFT" && !objRun.dtDataReadinessConfirmedOn;
  const [blnAcknowledged, setBlnAcknowledged] = useState(false);
  const [blnLoading, setBlnLoading] = useState(false);
  const [objPayableDays, setObjPayableDays] = useState<PayableDaysImportStatus | null>(null);
  const [strPayableDaysError, setStrPayableDaysError] = useState("");
  const [objTds, setObjTds] = useState<TdsImportStatus | null>(null);
  const [objLoans, setObjLoans] = useState<LoanRecoveryStatus | null>(null);
  const [objChecks, setObjChecks] = useState<PayrollRunPreValidateChecks | null>(null);
  const [intReloadKey, setIntReloadKey] = useState(0);
  const [blnRefetching, setBlnRefetching] = useState(false);
  const [strRefetchError, setStrRefetchError] = useState("");

  async function refetchChangedEmployees(lstEmployeeIDs: number[]) {
    if (!onRefetchEmployees || !lstEmployeeIDs.length) return;
    setBlnRefetching(true);
    setStrRefetchError("");
    try {
      await onRefetchEmployees(lstEmployeeIDs);
      setIntReloadKey((intKey) => intKey + 1);
    } catch (objError) {
      setStrRefetchError(objError instanceof Error ? objError.message : String(objError));
    } finally {
      setBlnRefetching(false);
    }
  }

  useEffect(() => {
    if (!blnOpen || blnVariablePay) return;
    let blnCurrent = true;
    setBlnLoading(true);
    setStrPayableDaysError("");
    Promise.all([
      payableDaysImportService.getImportStatus(objRun.intID).then(
        (objStatus) => blnCurrent && setObjPayableDays(objStatus),
        (objError: unknown) => {
          if (!blnCurrent) return;
          setObjPayableDays(null);
          setStrPayableDaysError(objError instanceof Error ? objError.message : String(objError));
        },
      ),
      tdsService.getImportStatus(objRun.intID).then((objStatus) => blnCurrent && setObjTds(objStatus), () => blnCurrent && setObjTds(null)),
      loanRecoveryService
        .listEligible(objRun.strRecordUUID)
        .then((objResult) => blnCurrent && setObjLoans(summarizeLoanRecovery(objResult.lstRows ?? [])), () => blnCurrent && setObjLoans(null)),
      // Read-only extra checks; a failure only hides their rows.
      attendancePayrollService
        .getPreValidateChecks(objRun.intID)
        .then((objResult) => blnCurrent && setObjChecks(objResult), () => blnCurrent && setObjChecks(null)),
    ]).finally(() => blnCurrent && setBlnLoading(false));
    return () => {
      blnCurrent = false;
    };
  }, [blnOpen, blnVariablePay, objRun.intID, objRun.strRecordUUID, intReloadKey]);

  const intScope = objPayableDays?.intScopeEmployeeCount ?? 0;
  const intMissing = objPayableDays?.intEmployeesMissingPayableDays ?? 0;
  const intWithDays = objPayableDays?.intEmployeesWithPayableDays ?? 0;
  const blnDaysRequired = !blnVariablePay && objPayableDays?.blnPayableDaysRequired !== false;
  // Unknown (status failed to load) also holds Validate: the server makes the same check.
  const blnDaysBlocked = blnDaysRequired && (strPayableDaysError !== "" || (objPayableDays !== null && intMissing > 0));
  const blnManualTds = objTds?.strTdsMode === "CLIENT_PROVIDED";
  const intManualTds = objTds?.intEmployeesWithClientTds ?? 0;
  const blnLoansPending = objLoans?.strState === "pending";
  const lstMissing = objPayableDays?.lstEmployeesMissingPayableDays ?? [];
  const blnCanValidate = !blnLoading && !blnRefetching && !blnDaysBlocked && (!blnReadinessPending || blnAcknowledged);
  const blnShowChecks = Boolean(objChecks?.blnApplicable);
  const intUnsettled = (objChecks?.intPendingLeaveCount ?? 0) + (objChecks?.intPendingRegularizationCount ?? 0) + (objChecks?.intBlockingExceptionCount ?? 0);
  const lstUnsettledLines = objChecks
    ? [
        ...objChecks.lstBlockingExceptions.map((objItem) => ({
          strKey: `exc-${objItem.intEmployeeID}-${objItem.dtDate}`,
          strText: `${employeeLabel(objItem)} – ${t("pre_validate_blocking_exception", "blocking exception")} ${shortDate(objItem.dtDate)}`,
          blnStrong: true,
        })),
        ...objChecks.lstPendingLeave.map((objItem) => ({
          strKey: `leave-${objItem.intEmployeeID}-${objItem.dtFromDate}`,
          strText: `${employeeLabel(objItem)} – ${objItem.strLeaveType || t("leave", "Leave")} ${shortDate(objItem.dtFromDate)}${objItem.dtToDate !== objItem.dtFromDate ? ` to ${shortDate(objItem.dtToDate)}` : ""} (${objItem.strStatus === "withdrawal_pending" ? t("pre_validate_withdrawal_pending", "withdrawal pending") : t("pre_validate_pending_approval", "pending approval")})`,
        })),
        ...objChecks.lstPendingRegularizations.map((objItem) => ({
          strKey: `reg-${objItem.intEmployeeID}-${objItem.dtDate}`,
          strText: `${employeeLabel(objItem)} – ${t("pre_validate_pending_regularisation", "regularisation pending")} ${shortDate(objItem.dtDate)}`,
        })),
      ]
    : [];
  const intUnsettledListed = (objChecks?.lstBlockingExceptions.length ?? 0) + (objChecks?.lstPendingLeave.length ?? 0) + (objChecks?.lstPendingRegularizations.length ?? 0);
  // "Changed since the fetch" only means something once some employees' days came from a fetch.
  const blnSomethingFetched = (objChecks?.intFetchedEmployeeCount ?? 0) > 0 || (objChecks?.intChangedSinceFetchCount ?? 0) > 0;
  // Employees Fetch from Attendance cannot load (missing marks, no policy / roster, blocking exceptions).
  const intAttendanceIncomplete = objChecks?.intAttendanceIncompleteCount ?? 0;
  const intAttendanceChecked = objChecks?.intAttendanceCheckedCount ?? 0;
  const lstAttendanceIncomplete = objChecks?.lstAttendanceIncomplete ?? [];
  const lstChanged = objChecks?.lstChangedSinceFetch ?? [];
  const lstChangedIDs = lstChanged.map((objItem) => objItem.intEmployeeID).filter((intID): intID is number => typeof intID === "number");
  const lstJoinersLeavers = objChecks?.lstJoinersLeavers ?? [];
  const intOverpaid = objChecks?.intOverpaidJoinerLeaverCount ?? 0;

  return (
    <Dialog
      open={blnOpen}
      onClose={onCancel}
      maxWidth="sm"
      fullWidth
      data-testid="payroll.run-detail.readiness.dialog"
      TransitionProps={{ onEnter: () => setBlnAcknowledged(false) }}
    >
      <DialogTitle sx={{ color: STR_RUN_INK, fontWeight: 800 }}>{t("pre_validate_title", "Before you validate")}</DialogTitle>
      <DialogContent>
        <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.92rem", mb: 1 }}>
          {t("pre_validate_help", "These inputs must be loaded for this payroll month before validation can start.")}
        </Typography>

        {blnVariablePay ? null : blnLoading ? (
          <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.92rem", py: 2 }} data-testid="payroll.run-detail.pre-validate.loading">
            {t("pre_validate_loading", "Checking payroll inputs...")}
          </Typography>
        ) : (
          <Box data-testid="payroll.run-detail.pre-validate.checks">
            {blnDaysRequired ? (
              <PreCheckRow
                strTestId="payroll.run-detail.pre-validate.payable-days"
                strState={blnDaysBlocked ? "blocked" : "ok"}
                strLabel={t("input_payable_days", "Payable Days")}
                strDetail={
                  strPayableDaysError
                    ? `${t("pre_validate_days_unknown", "Could not check payable days:")} ${strPayableDaysError}`
                    : intMissing <= 0
                      ? `${intWithDays} ${t("of", "of")} ${intScope} ${t("pre_validate_days_loaded", "employees have payable days.")}`
                      : intWithDays <= 0
                        ? intAttendanceIncomplete > 0
                          ? `${t("pre_validate_days_none_attendance", "None loaded. Fetch from Attendance cannot load")} ${intAttendanceIncomplete} ${t("of", "of")} ${intScope} ${t("pre_validate_days_none_attendance_tail", "employees because their attendance is incomplete (see below). Mark the attendance, or import payable days instead.")}`
                          : t("pre_validate_days_none", "Not fetched or imported yet. Fetch from Attendance or import payable days first.")
                        : `${intMissing} ${t("of", "of")} ${intScope} ${t("pre_validate_days_missing", "employees have no payable days. Enter them (0 if not paid), fetch or import before validating.")}`
                }
              >
                {blnDaysBlocked && lstMissing.length && intWithDays > 0 ? (
                  <Box sx={{ background: "#f7f9fc", border: `1px solid ${STR_BORDER}`, borderRadius: "8px", color: STR_RUN_INK, fontSize: "0.86rem", maxHeight: 140, mt: 1, overflowY: "auto", px: 1.25, py: 0.75 }} data-testid="payroll.run-detail.pre-validate.missing-list">
                    {lstMissing.map((objItem) => (
                      <Box key={objItem.strEmployeeCode}>{objItem.strEmployeeCode} – {objItem.strEmployeeName || "—"}</Box>
                    ))}
                    {intMissing > lstMissing.length ? <Box sx={{ color: STR_RUN_MUTED }}>+{intMissing - lstMissing.length} {t("more", "more")}</Box> : null}
                  </Box>
                ) : null}
                {blnDaysBlocked ? (
                  <Link component="button" type="button" underline="hover" onClick={onViewPayrollInputs} sx={{ ...objRunLinkSx, display: "inline-block", mt: 1 }}>
                    {t("view_payroll_inputs_arrow", "View Payroll Inputs →")}
                  </Link>
                ) : null}
              </PreCheckRow>
            ) : null}
            {blnShowChecks && objChecks ? (
              <>
                {intAttendanceChecked > 0 ? (
                  <PreCheckRow
                    strTestId="payroll.run-detail.pre-validate.attendance-marked"
                    strState={intAttendanceIncomplete > 0 ? "blocked" : "ok"}
                    strLabel={t("pre_validate_attendance_marked", "Attendance marked for the month")}
                    strDetail={
                      intAttendanceIncomplete <= 0
                        ? `${t("pre_validate_attendance_marked_ok", "Every working day is marked for the")} ${intAttendanceChecked} ${t("pre_validate_attendance_marked_ok_tail", "employee(s) whose days come from attendance.")}`
                        : `${intAttendanceIncomplete} ${t("of", "of")} ${intAttendanceChecked} ${t(
                            "pre_validate_attendance_marked_missing",
                            "employee(s) have working days with no attendance, leave, holiday or weekly off, so their payable days cannot be fetched.",
                          )}`
                    }
                  >
                    <CheckEmployeeList
                      lstLines={lstAttendanceIncomplete.map((objItem) => ({
                        strKey: `inc-${objItem.intEmployeeID}`,
                        strText: `${employeeLabel(objItem)} – ${objItem.strDetail}`,
                      }))}
                      intTotal={intAttendanceIncomplete}
                      strTestId="payroll.run-detail.pre-validate.attendance-marked.list"
                      t={t}
                    />
                  </PreCheckRow>
                ) : null}
                <PreCheckRow
                  strTestId="payroll.run-detail.pre-validate.attendance-settled"
                  strState={intUnsettled > 0 ? "warning" : "ok"}
                  strLabel={t("pre_validate_attendance_settled", "Pending approvals")}
                  strDetail={
                    intUnsettled <= 0
                      ? t("pre_validate_attendance_settled_ok", "No leave or regularisation waiting for approval, no open blocking exception.")
                      : [
                          objChecks.intPendingLeaveCount ? `${objChecks.intPendingLeaveCount} ${t("pre_validate_pending_leave_count", "leave application(s) pending")}` : "",
                          objChecks.intPendingRegularizationCount ? `${objChecks.intPendingRegularizationCount} ${t("pre_validate_pending_reg_count", "regularisation(s) pending")}` : "",
                          objChecks.intBlockingExceptionCount ? `${objChecks.intBlockingExceptionCount} ${t("pre_validate_exception_count", "blocking exception(s) open")}` : "",
                        ]
                          .filter(Boolean)
                          .join(", ") +
                        `. ${
                          blnSomethingFetched
                            ? t("pre_validate_attendance_settled_hint", "Approve or reject them first, then fetch attendance again; otherwise the days are paid as they stand now.")
                            : t("pre_validate_attendance_settled_hint_before_fetch", "Approve or reject them before you fetch attendance, so the fetched days are final.")
                        }`
                  }
                >
                  <CheckEmployeeList lstLines={lstUnsettledLines} intTotal={Math.max(intUnsettled, intUnsettledListed)} strTestId="payroll.run-detail.pre-validate.attendance-settled.list" t={t} />
                </PreCheckRow>
                {blnSomethingFetched ? (
                <PreCheckRow
                  strTestId="payroll.run-detail.pre-validate.changed-since-fetch"
                  strState={objChecks.intChangedSinceFetchCount > 0 ? "warning" : "ok"}
                  strLabel={t("pre_validate_changed_since_fetch", "Attendance changed since the fetch")}
                  strDetail={
                    objChecks.intChangedSinceFetchCount <= 0
                      ? t("pre_validate_changed_none", "Fetched days still match attendance and leave.")
                      : `${objChecks.intChangedSinceFetchCount} ${t(
                          "pre_validate_changed_count",
                          "employee(s) have attendance or leave that changed after it was fetched. Their payroll still uses the old days.",
                        )}`
                  }
                >
                  <CheckEmployeeList
                    lstLines={lstChanged.map((objItem) => ({
                      strKey: `chg-${objItem.intEmployeeID}`,
                      strText: `${employeeLabel(objItem)} – ${objItem.strDetail || ""}`,
                      blnStrong: objItem.blnNowBlocked,
                    }))}
                    intTotal={objChecks.intChangedSinceFetchCount}
                    strTestId="payroll.run-detail.pre-validate.changed-since-fetch.list"
                    t={t}
                  />
                  {objChecks.intChangedSinceFetchCount > 0 && onRefetchEmployees && !objChecks.blnAttendanceFinalized ? (
                    <Button
                      sx={{ ...objOutlineButtonSx, mt: 1 }}
                      disabled={blnRefetching || blnBusy || !lstChangedIDs.length}
                      onClick={() => void refetchChangedEmployees(lstChangedIDs)}
                      data-testid="payroll.run-detail.pre-validate.refetch.button"
                    >
                      {blnRefetching
                        ? t("pre_validate_refetching", "Fetching...")
                        : `${t("pre_validate_refetch", "Fetch again for these")} ${lstChangedIDs.length}`}
                    </Button>
                  ) : null}
                  {objChecks.intChangedSinceFetchCount > 0 && objChecks.blnAttendanceFinalized ? (
                    <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.86rem", mt: 1 }}>
                      {t("pre_validate_refetch_finalized", "Attendance inputs are finalized for this run; an authorized override is needed to fetch again.")}
                    </Typography>
                  ) : null}
                  {strRefetchError ? (
                    <Typography sx={{ color: "#b42318", fontSize: "0.86rem", mt: 1 }}>{strRefetchError}</Typography>
                  ) : null}
                </PreCheckRow>
                ) : null}
                {lstJoinersLeavers.length ? (
                  <PreCheckRow
                    strTestId="payroll.run-detail.pre-validate.joiners-leavers"
                    strState={intOverpaid > 0 ? "warning" : "ok"}
                    strLabel={t("pre_validate_joiners_leavers", "Joiners and leavers")}
                    strDetail={
                      `${objChecks.intJoinerCount} ${t("pre_validate_joiners", "joiner(s)")}, ${objChecks.intLeaverCount} ${t("pre_validate_leavers", "leaver(s)")} ${t("pre_validate_this_month", "this month")}.` +
                      (intOverpaid > 0
                        ? ` ${intOverpaid} ${t("pre_validate_overpaid", "have more paid days than days employed - check their payable days.")}`
                        : "")
                    }
                  >
                    <CheckEmployeeList
                      lstLines={lstJoinersLeavers.map((objItem) => ({
                        strKey: `jl-${objItem.intEmployeeID}`,
                        strText: `${employeeLabel(objItem)} – ${
                          objItem.blnJoiner ? `${t("pre_validate_joined", "joined")} ${shortDate(objItem.dtDateOfJoining)}` : ""
                        }${objItem.blnJoiner && objItem.blnLeaver ? ", " : ""}${
                          objItem.blnLeaver ? `${t("pre_validate_left", "left")} ${shortDate(objItem.dtExitDate)}` : ""
                        } · ${t("pre_validate_employed_days", "employed")} ${objItem.decServiceDays ?? "—"} · ${t("pre_validate_paid_days", "paid")} ${objItem.decPaidDays ?? "—"}`,
                        blnStrong: objItem.blnPaidMoreThanService,
                      }))}
                      intTotal={lstJoinersLeavers.length >= 100 ? objChecks.intJoinerCount + objChecks.intLeaverCount : lstJoinersLeavers.length}
                      strTestId="payroll.run-detail.pre-validate.joiners-leavers.list"
                      t={t}
                    />
                  </PreCheckRow>
                ) : null}
              </>
            ) : null}
            {objTds ? (
              <PreCheckRow
                strTestId="payroll.run-detail.pre-validate.tds"
                strState={blnManualTds && intManualTds <= 0 ? "warning" : "ok"}
                strLabel={t("input_tds", "TDS")}
                strDetail={
                  !blnManualTds
                    ? t("tds_calculated_by_hrms", "Calculated by HRMS")
                    : intManualTds > 0
                      ? `${t("tds_mode_manual_chip", "Manual TDS")}: ${intManualTds} ${t("manual_tds_entries", "manual TDS entries")}`
                      : t("pre_validate_tds_none", "Manual TDS: nothing imported. Employees without an entry get no TDS.")
                }
              />
            ) : null}
            {objLoans ? (
              <PreCheckRow
                strTestId="payroll.run-detail.pre-validate.loans"
                strState={blnLoansPending ? "warning" : "ok"}
                strLabel={t("input_loan_recovery", "Loan Instalment Recovery")}
                strDetail={
                  objLoans.strState === "none"
                    ? t("loan_recovery_none_chip", "No instalments due")
                    : objLoans.strState === "posted"
                      ? t("loan_recovery_posted_chip", "Posted")
                      : t("pre_validate_loans_pending", "Instalments are due but not posted; they will not be deducted.")
                }
              >
                {blnLoansPending ? (
                  <Link component="button" type="button" underline="hover" onClick={onOpenLoanRecovery} sx={{ ...objRunLinkSx, display: "inline-block", mt: 1 }}>
                    {t("post_loan_recovery", "Post Loan Recovery →")}
                  </Link>
                ) : null}
              </PreCheckRow>
            ) : null}
          </Box>
        )}

        {blnReadinessPending ? (
          <Box sx={{ borderTop: blnVariablePay ? "none" : `1px solid ${STR_BORDER}`, pt: 1.5 }}>
            <FormControlLabel
              control={<Checkbox checked={blnAcknowledged} onChange={(objEvent) => setBlnAcknowledged(objEvent.target.checked)} />}
              label={t(
                "readiness_confirm_statement",
                "I confirm that all applicable employee, salary and loan master updates for this payroll month and scope have been completed.",
              )}
              sx={{ alignItems: "flex-start", "& .MuiCheckbox-root": { pt: 0.25 } }}
            />
          </Box>
        ) : null}
        {blnDaysBlocked && !blnLoading ? (
          <Typography sx={{ color: "#b42318", fontSize: "0.88rem", fontWeight: 700, mt: 1 }} data-testid="payroll.run-detail.pre-validate.held">
            {t("pre_validate_held", "Validate is on hold until payable days are loaded for every employee.")}
          </Typography>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button sx={objOutlineButtonSx} onClick={onCancel}>{t("cancel", "Cancel")}</Button>
        <Button sx={objPrimaryButtonSx} disabled={!blnCanValidate || blnBusy} onClick={() => onConfirm(blnReadinessPending)} data-testid="payroll.run-detail.readiness.dialog.confirm.button">
          {blnReadinessPending ? t("readiness_confirm_and_validate", "Confirm & Validate") : t("workflow_action_validate", "Validate")}
        </Button>
      </DialogActions>
    </Dialog>
  );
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
  onOpenAttendanceInputs,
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
  onOpenAttendanceInputs: () => void;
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
          {blnCanEdit ? (
            <Button sx={objRowButtonSx} disabled={blnBusy} onClick={onFetchVariablePay} data-testid="payroll.run-detail.inputs.fetch-variable-pay.button">
              {t("fetch_variable_pay_button", "Fetch Variable Pay")}
            </Button>
          ) : null}
          <Link component="button" type="button" underline="hover" onClick={onOpenVariablePay} sx={{ ...objRunLinkSx, px: 1 }}>
            {t("variable_pay_inputs_arrow", "Variable Pay Inputs →")}
          </Link>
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
            <Link component="button" type="button" underline="hover" onClick={onOpenAttendanceInputs} sx={{ ...objRunLinkSx, px: 1 }} data-testid="payroll.run-detail.inputs.attendance-inputs.link">
              {t("attendance_inputs_arrow", "Attendance Inputs →")}
            </Link>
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
  const strTdsNote = strTdsMode === "CLIENT_PROVIDED" ? t("tds_mode_manual_chip", "Manual TDS") : strTdsMode ? t("tds_mode_automatic_chip", "Automatic TDS") : "";
  return (
    <Box sx={objWorkspaceCardSx} data-testid="payroll.run-detail.totals">
      <Typography sx={objCardTitleSx}>{t("payroll_totals_title", "Payroll Totals")}</Typography>
      <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(5, minmax(0, 1fr))" }, mt: 1.5 }}>
        <TotalTile strLabel={t("gross_earnings", "Gross Earnings")} strValue={formatAmount(objRun.decGrossPayTotal)} />
        <TotalTile strLabel={t("other_deductions", "Other Deductions")} strValue={formatAmount(objRun.decDeductionTotal)}
          objNote={<Typography component="span" sx={{ color: STR_RUN_MUTED, fontSize: "inherit" }}>{t("excludes_tds", "Excludes TDS")}</Typography>} />
        <TotalTile strLabel={t("tax_tds", "Tax (TDS)")} strValue={formatAmount(objRun.decTaxTotal)}
          objNote={strTdsNote ? <Typography component="span" sx={{ color: strTdsMode === "CLIENT_PROVIDED" ? "#94600b" : STR_GREEN, fontSize: "inherit", fontWeight: 800 }}>{strTdsNote}</Typography> : undefined} />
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
 * Reports of the run, opened in a new browser tab already filtered to its month and run: Salary
 * Register and Payroll Register once processed; Bank File, PF ECR and ESIC added once finalized.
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
            <Button key={objLink.strKey} sx={{ ...objOutlineButtonSx, height: 40 }} component="a" href={objLink.strHref} target="_blank" rel="noopener"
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
  const objBanner = dicBanner[strState];
  const lstStats: Array<[string, number, string]> = [
    strState === "issues"
      ? [t("employees_with_errors", "Employees with errors"), intBlockedEmployees, intBlockedEmployees > 0 ? "#b42318" : STR_GREEN]
      : [t("employees_validated", "Employees validated"), intEmployeesValidated, STR_GREEN],
    [t("errors_blocking", "Errors (block processing)"), intErrors, intErrors > 0 ? "#b42318" : STR_GREEN],
    [t("warnings_not_blocking", "Warnings (do not block)"), intWarnings, intWarnings > 0 ? "#94600b" : STR_GREEN],
  ];
  return (
    <Box sx={objWorkspaceCardSx} data-testid="payroll.run-detail.validation-summary">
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
        <Box sx={{ background: "#f7f9fc", border: "1px solid #e3e9f1", borderRadius: "8px", color: STR_RUN_INK, mt: 1.5, px: 2, py: 1.25 }} data-testid="payroll.run-detail.validation-summary.next-steps">
          <Typography sx={{ fontSize: "0.95rem", fontWeight: 800 }}>{t("validation_next_steps", "Next steps")}</Typography>
          <Box component="ol" sx={{ color: STR_RUN_MUTED, fontSize: "0.92rem", m: 0, mt: 0.5, pl: 2.5, "& li": { py: 0.15 } }}>
            <li>{t("validation_step_errors", "Fix every Error below: the link in each row opens the page where it is corrected. Errors stop processing.")}</li>
            <li>{t("validation_step_warnings", "Review the Warnings. They do not stop processing, but check that the salary will be right.")}</li>
            <li>{t("validation_step_again", "Click Validate again. When no errors are left, Process becomes available.")}</li>
          </Box>
        </Box>
      ) : null}
      {children ? <Box sx={{ mt: 1.5 }}>{children}</Box> : null}
    </Box>
  );
}
