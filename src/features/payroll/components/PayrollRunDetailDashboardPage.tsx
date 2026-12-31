"use client";

import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import GroupRoundedIcon from "@mui/icons-material/GroupRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import LockOpenRoundedIcon from "@mui/icons-material/LockOpenRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import PaidRoundedIcon from "@mui/icons-material/PaidRounded";
import RestartAltRoundedIcon from "@mui/icons-material/RestartAltRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  Link,
  Menu,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { type InputHTMLAttributes, type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { readListState, usePersistedListState } from "@/Common/utils/listState";
import { usePathname, useRouter } from "next/navigation";

import PageNotices from "@/Common/components/PageNotices";
import BlockingLoader from "@/components/shared/BlockingLoader";
import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import PayrollJobProgressDialog from "@/features/payroll/components/PayrollJobProgressDialog";
import PayrollJobResultDialog from "@/features/payroll/components/PayrollJobResultDialog";
import {
  buildPayrollJobError,
  buildPayrollJobResult,
  type PayrollJobResult,
} from "@/features/payroll/utils/payrollJobResult";
import { formatPayrollMonth } from "@/lib/payrollMonth";
import PayrollRunArrearsPanel from "@/features/payroll/components/PayrollRunArrearsPanel";
import { FetchAttendanceResultDialog, PreLockReview } from "@/features/payroll/components/PayrollRunCheckDialogs";
import {
  objCardTitleSx,
  objFillColumnSx,
  objRunLinkSx,
  objWorkspaceButtonSx,
  objWorkspaceCardSx,
  ProcessRunDialog,
  ValidateRunDialog,
  RunHintStrip,
  RunInputsCard,
  RunReadinessCard,
  RunReportsCard,
  RunStatusPill,
  RunStepIndicator,
  RunTotalsCard,
  RunValidationSummaryCard,
  RunWorkspaceHeader,
  STR_RUN_BLUE,
  STR_RUN_MUTED,
  WorkspaceChip,
} from "@/features/payroll/components/PayrollRunWorkspaceCards";
import {
  canShowBackToPrepare,
  canShowEditRun,
  getRunHeaderActions,
  type RunActionKey,
} from "@/features/payroll/utils/payrollRunWorkflow";
import PayslipHtmlPreview from "@/features/payroll/components/PayslipHtmlPreview";
import { usePayslipViewChooser } from "@/features/payroll/components/PayslipViewChooser";
import ResultLinesTable from "@/features/payroll/components/ResultLinesTable";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { payrollResultService } from "@/features/payroll/services/payrollResultService";
import { payslipService, type PayslipDocumentView, type PayslipView } from "@/features/payroll/services/payslipService";
import { getPayslipSwitchView, getPayslipTabRequestView } from "@/features/payroll/utils/payslipViewChoice";
import { shouldShowArrearsTab } from "@/features/payroll/utils/runArrearsTab";
import { summarizeValidationIssues } from "@/features/payroll/utils/payrollValidateChecks";
import { payrollRunService } from "@/features/payroll/services/payrollRunService";
import { tdsService, type TdsCarryForwardReview } from "@/features/payroll/services/tdsService";
import { TdsCarryForwardDialog } from "@/features/payroll/components/TdsCarryForwardDialog";
import { attendancePayrollService } from "@/features/payroll/services/attendancePayrollService";
import { variablePayService } from "@/features/variable-pay/services/variablePayService";
import PayrollRunVariablePayTab from "@/features/variable-pay-calculation/components/PayrollRunVariablePayTab";
import type {
  PayslipRunListRecord,
  PayslipPreviewRecord,
  PayrollJobStatus,
  PayslipGenerateAllSummary,
  PayrollProcessSummary,
  PayrollResultDetailRecord,
  PayrollResultListRecord,
  PayrollRunDetailRecord,
  PayrollRunPaymentHoldSummary,
  PayrollRunPermissions,
  PaymentHoldFilter,
  PayrollValidationResultRecord,
  PayrollValidationSummary,
  AttendanceValidateRunResult,
} from "@/features/payroll/types";
import {
  INT_PAYMENT_HOLD_REASON_MAX_LENGTH,
  describePaymentHold,
  filterRowsByPaymentHold,
  isPaymentHeld,
  pruneSelection,
  splitSelectionForHoldActions,
  summarizePaymentHolds,
  validateHoldReason,
} from "@/features/payroll/utils/paymentHold";
import {
  buildPayslipFileName,
  downloadPayslipHtml,
  printPayslipHtml,
} from "@/features/payroll/utils/payslipDocument";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";

type PayrollRunDetailDashboardPageProps = {
  /** record_uuid from the URL. Screens and services not yet migrated read objRun.intID instead. */
  strRunID: string;
};

type Tone = "blue" | "green" | "amber" | "red" | "slate";

const lstPayrollRunModuleCodes = ["PAYROLL_RUN", "PAYROLL_RUNS", "PAYROLL_PROCESS", "PAYROLL_PROCESSES"];

function formatDateTime(strDate: string | null) {
  if (!strDate) {
    return "-";
  }
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(strDate));
}

function formatMonth(strDate: string) {
  return formatPayrollMonth(strDate);
}

function formatCurrency(decValue: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(decValue || 0);
}



function getToneStyles(strTone: Tone) {
  const dicTone = {
    blue: { soft: "#eff6ff", text: "#2563eb", border: "#bfdbfe" },
    green: { soft: "#ecfdf5", text: "#15803d", border: "#bbf7d0" },
    amber: { soft: "#fff7ed", text: "#ea580c", border: "#fed7aa" },
    red: { soft: "#fef2f2", text: "#dc2626", border: "#fecaca" },
    slate: { soft: "#f8fafc", text: "#475569", border: "#e2e8f0" },
  } as const;
  return dicTone[strTone];
}

function MetricTile({ objIcon, strLabel, strValue, strTone, onClick, controlId }: { objIcon: ReactNode; strLabel: string; strValue: string | number; strTone: Tone; onClick?: () => void; controlId?: string }) {
  const objTone = getToneStyles(strTone);
  return (
    <Box
      onClick={onClick}
      data-controlid={onClick ? controlId : undefined}
      sx={{
        alignItems: "center",
        border: "1px solid #e5e7eb",
        borderRadius: "8px",
        cursor: onClick ? "pointer" : "default",
        display: "flex",
        gap: 1,
        minHeight: 62,
        p: 1,
        transition: "border-color 120ms ease",
        ...(onClick ? { "&:hover": { borderColor: "#94a3b8" } } : {}),
      }}
    >
      <Box
        sx={{
          alignItems: "center",
          background: objTone.soft,
          borderRadius: "8px",
          color: objTone.text,
          display: "flex",
          flex: "0 0 auto",
          height: 34,
          justifyContent: "center",
          width: 34,
        }}
      >
        {objIcon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ color: "#64748b", fontSize: "0.74rem", fontWeight: 700, lineHeight: 1.1 }}>{strLabel}</Typography>
        <Typography sx={{ color: "#0f172a", fontSize: "0.94rem", fontWeight: 900, lineHeight: 1.2, mt: 0.35 }}>{strValue}</Typography>
      </Box>
    </Box>
  );
}

/** Search box of the Review Results / Payslips cards: filters the loaded rows as you type. */
function RunTableSearch({ strValue, onChange, strPlaceholder, strClearLabel, strControlId }: { strValue: string; onChange: (strValue: string) => void; strPlaceholder: string; strClearLabel: string; strControlId: string }) {
  return (
    <TextField
      className="app-mui-text-field"
      value={strValue}
      onChange={(objEvent) => onChange(objEvent.target.value)}
      placeholder={strPlaceholder}
      size="small"
      sx={{ width: { xs: "100%", sm: 320 } }}
      inputProps={{ "aria-label": strPlaceholder }}
      InputProps={{
        startAdornment: (
          <InputAdornment position="start">
            <SearchRoundedIcon sx={{ color: "#94a3b8", fontSize: 20 }} />
          </InputAdornment>
        ),
        endAdornment: strValue ? (
          <InputAdornment position="end">
            <IconButton size="small" aria-label={strClearLabel} onClick={() => onChange("")} controlId={`${strControlId}.clear.icon-button`}>
              <CloseRoundedIcon fontSize="small" />
            </IconButton>
          </InputAdornment>
        ) : undefined,
      }}
      controlId={strControlId}
    />
  );
}

export default function PayrollRunDetailDashboardPage({ strRunID }: PayrollRunDetailDashboardPageProps) {
  const objRouter = useRouter();
  const strPathname = usePathname();
  const { t } = useModuleLabels("payroll-runs");
  const { t: tCommon } = useModuleLabels("common");
  const { t: tAttendance } = useModuleLabels("payroll-attendance-integration");
  const { blnLoading: blnRightsLoading, strError: strRightsError, canDoAny, canViewAny } = useModuleActionAccess(lstPayrollRunModuleCodes);
  const [objRun, setObjRun] = useState<PayrollRunDetailRecord | null>(null);
  const [blnLoading, setBlnLoading] = useState(true);
  const [blnSaving, setBlnSaving] = useState(false);
  const [strError, setStrError] = useState("");
  const [strSuccess, setStrSuccess] = useState("");
  const [blnRightsErrorDismissed, setBlnRightsErrorDismissed] = useState(false);
  const [blnIsLocked, setBlnIsLocked] = useState(false);
  const [objValidationSummary, setObjValidationSummary] = useState<PayrollValidationSummary | null>(null);
  // Validation warnings/blockings are only meaningful until the run is processed (processing
  // already passed them). Once Processed/Finalized they are hidden, unless the user just ran
  // Validate again on this page.
  const [blnValidationJustRun, setBlnValidationJustRun] = useState(false);
  // Issues table filter; null = Errors when there are any, otherwise All.
  const [strIssueFilter, setStrIssueFilter] = useState<"errors" | "warnings" | "all" | null>(null);
  const [objProcessSummary, setObjProcessSummary] = useState<PayrollProcessSummary | null>(null);
  const [lstPayslips, setLstPayslips] = useState<PayslipRunListRecord[]>([]);
  // Tab filters: the controls edit the *Draft values; the grids use the applied values set on Search.
  // Tab and tab filters are kept per run for the browser tab, so coming back from a page opened
  // here (inputs, process log, monthly tax...) shows the run as it was left.
  const strListStateKey = `payroll-run-detail.${strRunID}`;
  const [strPayslipSearch, setStrPayslipSearch] = usePersistedListState(`${strListStateKey}.payslipSearchApplied`, "");
  const [strPayslipSearchDraft, setStrPayslipSearchDraft] = usePersistedListState(`${strListStateKey}.payslipSearchDraft`, "");
  const [strReviewResultSearch, setStrReviewResultSearch] = usePersistedListState(`${strListStateKey}.reviewSearchApplied`, "");
  const [strReviewResultSearchDraft, setStrReviewResultSearchDraft] = usePersistedListState(`${strListStateKey}.reviewSearchDraft`, "");
  const [strPayslipPreviewHtml, setStrPayslipPreviewHtml] = useState("");
  const [intPreviewResultID, setIntPreviewResultID] = useState<number | null>(null);
  const [blnPayslipLoading, setBlnPayslipLoading] = useState(false);
  const [strActionLoaderLabel, setStrActionLoaderLabel] = useState("");
  const [objJobProgress, setObjJobProgress] = useState<PayrollJobStatus | null>(null);
  // Process/Reprocess outcome (success + next step, or the errors) and lock warnings, in a dialog.
  const [objJobResult, setObjJobResult] = useState<PayrollJobResult | null>(null);
  const refResumedJobRunID = useRef<string | null>(null);
  const [blnPayslipDialogOpen, setBlnPayslipDialogOpen] = useState(false);
  const [blnFinalizeDialogOpen, setBlnFinalizeDialogOpen] = useState(false);
  const [blnLockTarget, setBlnLockTarget] = useState<boolean | null>(null);
  // Fetch from Attendance outcome by employee (FetchAttendanceResultDialog).
  const [objFetchResult, setObjFetchResult] = useState<Awaited<ReturnType<typeof attendancePayrollService.validateRunAttendance>> | null>(null);
  const [strPayslipView, setStrPayslipView] = useState<PayslipDocumentView>("monthly");
  const { choosePayslipView, blnCanSwitchView: blnCanSwitchPayslipView, objPayslipViewChooser } = usePayslipViewChooser();
  const [objPreviewPayslipRow, setObjPreviewPayslipRow] = useState<PayslipRunListRecord | null>(null);
  const [blnReprocessDialogOpen, setBlnReprocessDialogOpen] = useState(false);
  const [strReprocessReason, setStrReprocessReason] = useState("");
  const [blnReopenDialogOpen, setBlnReopenDialogOpen] = useState(false);
  const [strReopenReason, setStrReopenReason] = useState("");
  const [blnCancelDialogOpen, setBlnCancelDialogOpen] = useState(false);
  // Validate on a Draft whose data readiness is not confirmed asks for the confirmation first.
  const [blnReadinessDialogOpen, setBlnReadinessDialogOpen] = useState(false);
  // Carry Forward TDS month: the carried-forward TDS check shown before the Validate confirmation.
  const [objTdsCarryForward, setObjTdsCarryForward] = useState<TdsCarryForwardReview | null>(null);
  // Validated -> Draft ("Back to Prepare Inputs"), confirmed in a small dialog.
  const [blnBackToDraftOpen, setBlnBackToDraftOpen] = useState(false);
  const [blnProcessDialogOpen, setBlnProcessDialogOpen] = useState(false);
  // Set by a successful Reopen: the Draft shows "Payroll reopened successfully..." until validated.
  const [blnJustReopened, setBlnJustReopened] = useState(false);
  const [objActionsAnchor, setObjActionsAnchor] = useState<null | HTMLElement>(null);
  const [objAttendanceValidationResult, setObjAttendanceValidationResult] = useState<AttendanceValidateRunResult | null>(null);
  const [blnAttendanceBlockedFilterActive, setBlnAttendanceBlockedFilterActive] = useState(false);
  type RunDetailTab = "run" | "valid" | "arrears" | "review" | "payslips" | "variablePay" | "declaration";
  const [strStoredActiveTab, setStrActiveTab] = usePersistedListState<RunDetailTab>(`${strListStateKey}.tab`, "run");
  // Each run action has its own user right; the server sends the same answer it enforces. Kept
  // apart from objRun, which the action responses (without these) replace.
  const [dicPermissions, setDicPermissions] = useState<PayrollRunPermissions | null>(null);
  const blnCanViewVariablePay = dicPermissions?.view_variable_pay ?? false;
  // A tab saved before a tab was removed (e.g. the old "actions" tab), or a variable pay tab the user
  // may no longer see, falls back to the Run tab.
  const strActiveTab: RunDetailTab =
    (["run", "valid", "arrears", "review", "payslips", "variablePay", "declaration"] as const).includes(strStoredActiveTab) &&
    (blnCanViewVariablePay || !["variablePay", "declaration"].includes(strStoredActiveTab))
      ? strStoredActiveTab
      : "run";
  // A tab restored on return wins over the run type's default landing tab.
  const refTabRestored = useRef(readListState(`${strListStateKey}.tab`) !== undefined);
  const [dicArrearSummary, setDicArrearSummary] = useState<{ intEmployeeCount: number; blnReviewPending: boolean }>({ intEmployeeCount: 0, blnReviewPending: false });
  const refDefaultedTabForRunID = useRef<number | null>(null);
  const [lstRunResults, setLstRunResults] = useState<PayrollResultListRecord[]>([]);
  // Salary payment hold (Review Results tab): held employees keep their calculated result but get
  // no payslip and are left out of the salary register and bank file until released.
  const [objPaymentHoldSummary, setObjPaymentHoldSummary] = useState<PayrollRunPaymentHoldSummary | null>(null);
  const [strPaymentHoldFilter, setStrPaymentHoldFilter] = usePersistedListState<PaymentHoldFilter>(`${strListStateKey}.paymentHoldFilterApplied`, "all");
  const [setSelectedHoldEmployeeIDs, setSetSelectedHoldEmployeeIDs] = useState<Set<number>>(new Set());
  const [objHoldDialog, setObjHoldDialog] = useState<{ strMode: "hold" | "release"; lstEmployeeIDs: number[] } | null>(null);
  const [strHoldDialogText, setStrHoldDialogText] = useState("");
  const [strHoldDialogError, setStrHoldDialogError] = useState("");
  const [lstVariablePayValidationIssues, setLstVariablePayValidationIssues] = useState<PayrollValidationResultRecord[]>([]);
  const [objResultLinesRecord, setObjResultLinesRecord] = useState<PayrollResultDetailRecord | null>(null);
  const [blnResultLinesLoading, setBlnResultLinesLoading] = useState(false);
  const blnCanView = canViewAny() || canDoAny("list");
  const blnCanEdit = dicPermissions?.edit ?? false;
  const blnCanValidate = dicPermissions?.validate ?? false;
  const blnCanProcess = dicPermissions?.process ?? false;
  const blnCanReprocess = dicPermissions?.reprocess ?? false;
  const blnCanLock = dicPermissions?.lock ?? false;
  const blnCanUnlock = dicPermissions?.unlock ?? false;
  const blnCanFinalize = dicPermissions?.finalize ?? false;
  const blnCanReopen = dicPermissions?.reopen ?? false;
  const blnCanCancel = dicPermissions?.cancel ?? false;
  const blnCanExport = canDoAny("export");

  async function loadRun(blnShowLoader = true) {
    if (!blnCanView) {
      setBlnLoading(false);
      return;
    }

    if (blnShowLoader) {
      setBlnLoading(true);
    }
    setStrError("");
    try {
      const dicRun = await payrollRunService.getPayrollRunById(strRunID);
      setObjRun(dicRun);
      setDicPermissions(dicRun.dicPermissions ?? null);
      setBlnIsLocked(dicRun.blnIsLocked);
      // Land on the Declaration tab by default for a Separate Payroll run - declare the entity
      // adjustments first, then move to Variable Pay/Run Summary/Validation. Only applies the
      // default once per run (not on every refresh after a Calculate/Approve action).
      if (refDefaultedTabForRunID.current !== dicRun.intID) {
        refDefaultedTabForRunID.current = dicRun.intID;
        if (dicRun.strRunTypeCode === "VARIABLE_PAY" && !refTabRestored.current) {
          setStrActiveTab("declaration");
        }
      }
      if (["PROCESSED", "FINALIZED"].includes(dicRun.strRunStatus) && dicRun.strRunTypeCode !== "VARIABLE_PAY") {
        // Both lists are independent, so fetch them together; the results request is scoped to
        // this run on the server instead of downloading every run's results.
        const [lstRunPayslips, lstResults, dicHoldSummary] = await Promise.all([
          payslipService.getRunPayslips(strRunID),
          payrollResultService
            .getPayrollResults({ strPayrollRunID: strRunID, blnExcludeCalculationDetails: true })
            .catch(() => null),
          // Optional: the tab still works (read-only) if the hold summary cannot be loaded.
          payrollRunService.getRunPaymentHolds(strRunID).catch(() => null),
        ]);
        setLstPayslips(lstRunPayslips);
        const lstRunOwnResults = lstResults ? lstResults.filter((dicResult) => dicResult.intPayrollRunID === dicRun.intID) : [];
        setLstRunResults(lstRunOwnResults);
        setObjPaymentHoldSummary(dicHoldSummary);
        setSetSelectedHoldEmployeeIDs((setPrevious) => pruneSelection(setPrevious, lstRunOwnResults));
      } else {
        setLstPayslips([]);
        setLstRunResults([]);
        setObjPaymentHoldSummary(null);
        setSetSelectedHoldEmployeeIDs(new Set());
      }
      return dicRun;
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load payroll run.");
    } finally {
      if (blnShowLoader) {
        setBlnLoading(false);
      }
    }
  }

  useEffect(() => {
    if (blnRightsLoading) {
      return;
    }
    loadRun().catch(() => undefined);
  }, [strRunID, blnRightsLoading, blnCanView]);

  useEffect(() => {
    if (
      (strActiveTab === "review" || strActiveTab === "arrears") &&
      objRun &&
      (!["PROCESSED", "FINALIZED"].includes(objRun.strRunStatus) || (strActiveTab === "arrears" && objRun.strRunTypeCode === "VARIABLE_PAY"))
    ) {
      setStrActiveTab("run");
    }
  }, [strActiveTab, objRun, setStrActiveTab]);

  async function saveLockState(blnNextLocked: boolean) {
    if (!(blnNextLocked ? blnCanLock : blnCanUnlock) || !objRun) {
      return;
    }
    setBlnLockTarget(null);
    setBlnSaving(true);
    setStrActionLoaderLabel(tCommon("saving", "Saving..."));
    setStrError("");
    setStrSuccess("");
    try {
      const dicRun = await payrollRunService.updatePayrollRunLock(strRunID, blnNextLocked);
      setObjRun(dicRun);
      setBlnIsLocked(dicRun.blnIsLocked);
      if (!dicRun.blnIsLocked) {
        // Unlock sends the run back to Draft: reload so the steps, inputs and actions are current.
        await loadRun(false);
      }
      setObjJobResult({
        strSeverity: "success",
        strTitle: dicRun.blnIsLocked
          ? t("lock_success_title", "Payroll Locked Successfully")
          : t("unlock_success_title", "Payroll Unlocked Successfully"),
        strMessage: dicRun.blnIsLocked
          ? t("lock_success_message_v13", "Payroll locked successfully. You can now finalize the payroll.")
          : t("unlock_success_message_draft", "Payroll unlocked and moved back to Draft. Make your corrections, then validate and reprocess."),
        objActionLabels: { strConfirm: t("lock_state_success_ok", "OK") },
        lstDetails: [],
        intMoreCount: 0,
      });
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to update payroll run status.");
    } finally {
      setBlnSaving(false);
      setStrActionLoaderLabel("");
    }
  }

  function openReopenDialog() {
    if (!blnCanReopen) {
      return;
    }
    setStrReopenReason("");
    setStrError("");
    setBlnReopenDialogOpen(true);
  }

  async function reopenRun() {
    const strReason = strReopenReason.trim();
    if (!blnCanReopen || !strReason) {
      return;
    }
    setBlnReopenDialogOpen(false);
    setBlnSaving(true);
    setStrActionLoaderLabel(t("reopening_run", "Reopening payroll run..."));
    setStrError("");
    setStrSuccess("");
    try {
      const dicRun = await payrollRunService.reopenPayrollRun(strRunID, strReason);
      setObjRun(dicRun);
      setBlnIsLocked(dicRun.blnIsLocked);
      // The Draft's green strip says it was reopened; the readiness / inputs are shown again.
      setBlnJustReopened(true);
      setStrActiveTab("run");
      await loadRun(false);
      // Arrear automation: arrears for this month already paid in later runs.
      const lstArrearWarnings = dicRun.lstArrearWarnings ?? [];
      if (lstArrearWarnings.length) {
        setStrSuccess(lstArrearWarnings.join(" "));
      }
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to reopen payroll run.");
    } finally {
      setBlnSaving(false);
      setStrActionLoaderLabel("");
    }
  }

  function openCancelDialog() {
    if (!blnCanCancel) {
      return;
    }
    setStrError("");
    setBlnCancelDialogOpen(true);
  }

  async function cancelRun() {
    if (!blnCanCancel) {
      return;
    }
    setBlnCancelDialogOpen(false);
    setBlnSaving(true);
    setStrActionLoaderLabel(t("cancelling_run", "Cancelling payroll run..."));
    setStrError("");
    setStrSuccess("");
    try {
      const dicRun = await payrollRunService.cancelPayrollRun(strRunID);
      setObjRun(dicRun);
      setStrSuccess(t("cancel_complete", "Payroll run cancelled."));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to cancel payroll run.");
    } finally {
      setBlnSaving(false);
      setStrActionLoaderLabel("");
    }
  }

  // Validate: "Are you sure?" first, then (Draft / Validated salary runs) the inputs still missing,
  // which can be skipped (ValidateRunDialog). Saying Yes on a pending Draft records the readiness.
  async function requestValidate() {
    if (!blnCanValidate || !objRun) {
      return;
    }
    setStrError("");
    // Carry Forward TDS month: confirm or change the carried-forward TDS first (client point 6.1).
    if (["DRAFT", "VALIDATED"].includes(objRun.strRunStatus) && objRun.strRunTypeCode !== "VARIABLE_PAY") {
      try {
        const objReview = await tdsService.getCarryForwardReview(strRunID);
        if (objReview.blnCarryForward && objReview.lstRows.length > 0) {
          setObjTdsCarryForward(objReview);
          return;
        }
      } catch {
        // The check is a convenience: validation lists the same warnings, so carry on.
      }
    }
    setBlnReadinessDialogOpen(true);
  }

  async function returnRunToDraft() {
    setBlnSaving(true);
    setStrActionLoaderLabel(t("back_to_prepare_loading", "Returning to Prepare Inputs..."));
    setStrError("");
    setStrSuccess("");
    try {
      await payrollRunService.returnToDraft(strRunID);
      setBlnBackToDraftOpen(false);
      setStrIssueFilter(null);
      setStrActiveTab("run");
      await loadRun(false);
      setStrSuccess(t("back_to_prepare_done", "Payroll run is back in Draft. Update the inputs or run details, then validate again."));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to return the payroll run to Draft.");
    } finally {
      setBlnSaving(false);
      setStrActionLoaderLabel("");
    }
  }

  async function confirmReadinessAndValidate(blnConfirmReadiness: boolean) {
    if (!blnConfirmReadiness) {
      setBlnReadinessDialogOpen(false);
      await validateRun();
      return;
    }
    setBlnSaving(true);
    setStrActionLoaderLabel(t("confirming_readiness", "Confirming data readiness..."));
    setStrError("");
    setStrSuccess("");
    try {
      await payrollRunService.confirmDataReadiness(strRunID);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to confirm data readiness.");
      setBlnSaving(false);
      setStrActionLoaderLabel("");
      return;
    }
    setBlnReadinessDialogOpen(false);
    setStrActionLoaderLabel("");
    await loadRun(false);
    await validateRun();
  }

  async function validateRun() {
    if (!blnCanValidate) {
      return;
    }
    setBlnJustReopened(false);
    setObjProcessSummary(null);
    await runPayrollJob("validate", () => payrollRunService.startValidatePayrollRun(strRunID));
  }

  async function fetchAttendanceInPayroll() {
    if (!blnCanEdit) {
      return;
    }
    setBlnSaving(true);
    setStrActionLoaderLabel(t("fetching_attendance", "Fetching attendance & leave data..."));
    setStrError("");
    setStrSuccess("");
    try {
      const dicAttendanceResult = await attendancePayrollService.validateRunAttendance(strRunID);
      setObjAttendanceValidationResult(dicAttendanceResult);
      await loadRun(false);
      if (dicAttendanceResult.dicFetchDetails) {
        // The result dialog names who changed, was kept, or is blocked; no banner on top.
        setObjFetchResult(dicAttendanceResult);
      } else if (dicAttendanceResult.intAppliedCount === 0 && dicAttendanceResult.intBlockedCount > 0) {
        setStrError(
          t(
            "fetch_attendance_blocked",
            `${dicAttendanceResult.intBlockedCount} employee(s) have blocking attendance issues - see the Attendance Issue column on Payroll Input.`,
          ),
        );
      } else {
        setStrSuccess(t("fetch_attendance_success", "Attendance & leave data fetched into this payroll run."));
      }
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to fetch attendance & leave data.");
    } finally {
      setBlnSaving(false);
      setStrActionLoaderLabel("");
    }
  }

  async function fetchVariablePayInPayroll() {
    if (!dicPermissions?.fetch_variable_pay) {
      return;
    }
    setBlnSaving(true);
    setStrActionLoaderLabel(t("fetching_variable_pay", "Fetching Variable Pay data..."));
    setStrError("");
    setStrSuccess("");
    try {
      const dicResult = await variablePayService.fetchVariablePay(objRun!.intID);
      await loadRun(false);
      setStrSuccess(
        t(
          "fetch_variable_pay_success",
          `Fetched ${dicResult.intFetchedCount} Variable Pay transaction(s) into this payroll run.`,
        ),
      );
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to fetch Variable Pay data.");
    } finally {
      setBlnSaving(false);
      setStrActionLoaderLabel("");
    }
  }

  function viewBlockedAttendanceEmployees() {
    if (!objAttendanceValidationResult || objAttendanceValidationResult.intBlockedCount <= 0) {
      return;
    }
    setBlnAttendanceBlockedFilterActive(true);
    focusValidationSummary();
  }

  /** Opens the Validation Summary tab and moves the keyboard focus and the scroll position to it. */
  function focusValidationSummary() {
    openTabSection("valid", "payroll-run-validation-summary");
  }

  function openTabSection(strTab: "valid" | "review", strSectionID: string) {
    setStrActiveTab(strTab);
    window.setTimeout(() => {
      const objSection = document.getElementById(strSectionID);
      objSection?.focus({ preventScroll: true });
      objSection?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  }

  function closeJobResult() {
    const blnFocusValidationSummary = Boolean(objJobResult?.blnFocusValidationSummary);
    setObjJobResult(null);
    if (blnFocusValidationSummary) {
      focusValidationSummary();
    }
  }

  // Process/Reprocess run as a background job on the server (a large run takes minutes, longer
  // than a browser/proxy will wait on one request). These helpers poll its live progress.
  function waitMilliseconds(intMilliseconds: number) {
    return new Promise<void>((fnResolve) => window.setTimeout(fnResolve, intMilliseconds));
  }

  async function followRunJob(): Promise<PayrollJobStatus> {
    let intConsecutiveErrors = 0;
    for (;;) {
      try {
        const dicStatus = await payrollRunService.getRunJobStatus(strRunID);
        intConsecutiveErrors = 0;
        setObjJobProgress(dicStatus);
        if (dicStatus.strStatus !== "running") {
          return dicStatus;
        }
      } catch (objError) {
        // A brief network blip must not abandon a job that is still running on the server.
        intConsecutiveErrors += 1;
        if (intConsecutiveErrors >= 8) {
          throw objError;
        }
      }
      await waitMilliseconds(1000);
    }
  }

  async function finishRunJob(dicFinal: PayrollJobStatus, strKind: "process" | "reprocess" | "validate" | "payslips") {
    let blnValidationPassed = false;
    if (dicFinal.strStatus === "completed") {
      // Let the bar sit at 100% for a moment, then remove it.
      setObjJobProgress({ ...dicFinal, intPercent: 100 });
      await waitMilliseconds(1600);
    }
    setObjJobProgress(null);
    const objResult = strKind === "process" || strKind === "reprocess"
      ? buildPayrollJobResult(strKind, dicFinal, t)
      : null;
    if (objResult && !objResult.objSuccess) {
      setObjJobResult(objResult);
    }
    if (dicFinal.strStatus === "failed") {
      setStrError(
        dicFinal.strError ||
          (strKind === "process"
            ? "Unable to process payroll run."
            : strKind === "validate"
              ? "Unable to validate payroll run."
              : strKind === "payslips"
                ? "Saving the finalized payslips stopped. The run is finalized; any payslip not saved yet is saved when it is first opened."
                : "Unable to reprocess payroll run."),
      );
    } else if (dicFinal.strStatus === "idle" || !dicFinal.dicSummary) {
      setStrError(t("job_status_unavailable", "The progress of this payroll job is no longer available. Refresh the page to see the current state of the run."));
    } else if (strKind === "payslips") {
      const dicGenerated = dicFinal.dicSummary as PayslipGenerateAllSummary;
      setStrSuccess(t("finalize_payslips_saved_v13", `Payroll finalized successfully. You can now view the final results and generate applicable reports. ${dicGenerated.intGeneratedCount} payslips saved as the official copy.`));
    } else if (strKind === "validate") {
      setBlnValidationJustRun(true);
      setStrIssueFilter(null);
      const dicValidation = dicFinal.dicSummary as PayrollValidationSummary;
      setObjValidationSummary(dicValidation);
      setObjAttendanceValidationResult(dicValidation.dicAttendanceSync ?? null);
      blnValidationPassed = dicValidation.strStatus === "Passed";
      if (!blnValidationPassed) {
        // The message's "View Validation Summary" button opens the tab, with every issue listed.
        setBlnAttendanceBlockedFilterActive(false);
        setObjJobResult({
          strSeverity: "error",
          strTitle: t("validation_failed_title", "Payroll Validation Failed"),
          strMessage: t(
            "validation_failed_message_v13",
            "Payroll validation found issues. Please review and correct them before processing.",
          ),
          objActionLabels: {
            strDismiss: t("validation_failed_close", "Close"),
            strConfirm: t("validation_failed_view_summary", "View Validation Summary"),
          },
          lstDetails: [],
          intMoreCount: 0,
          blnFocusValidationSummary: true,
        });
      }
    } else {
      // Process/reprocess supersedes any earlier validation view.
      setBlnValidationJustRun(false);
      const dicSummary = dicFinal.dicSummary as PayrollProcessSummary;
      setObjProcessSummary(dicSummary);
      setObjValidationSummary(dicSummary.dicValidationSummary ?? null);
      if (strKind === "reprocess") {
        setObjAttendanceValidationResult(dicSummary.dicAttendanceSync ?? null);
        setStrSuccess(t("reprocess_complete", "Payroll reprocessing completed."));
      } else if (dicSummary.strStatus === "ValidationFailed") {
        setBlnValidationJustRun(true);
        setBlnAttendanceBlockedFilterActive(false);
        const intBlockingCount = dicSummary.dicValidationSummary?.intBlockingErrorCount ?? 0;
        setStrError(t("process_validation_failed", `Payroll processing blocked by ${intBlockingCount} validation error(s). Resolve the issues in the Validation Summary and process again.`));
      } else if (dicSummary.strStatus === "Failed") {
        setStrError(t("process_failed", "Payroll processing failed. Review the processing summary below and process again after fixing the issue."));
      } else {
        setStrSuccess(t("process_complete", "Payroll processing completed."));
      }
    }
    // The run (status, totals, results, payslips) is reloaded so the screen shows the fresh payroll.
    const dicReloadedRun = await loadRun(false);
    if (blnValidationPassed) {
      // A passed validation lands on the Validation Summary tab (mockup: Validated).
      setStrActiveTab("valid");
      const blnHasPayrollResults = (dicReloadedRun ?? objRun)?.blnHasPayrollResults;
      setObjJobResult({
        strSeverity: "success",
        strTitle: t("validation_success_title", "Payroll Validation Successful"),
        strMessage: blnHasPayrollResults
          ? t("validation_success_reprocess_message_v13", "Validation completed successfully. You can now proceed to Reprocess Payroll.")
          : t("validation_success_process_message_v13", "Validation completed successfully. You can now proceed to Process Payroll."),
        objActionLabels: { strConfirm: t("validation_success_ok", "OK") },
        lstDetails: [],
        intMoreCount: 0,
      });
    } else if (objResult?.objSuccess) {
      setObjJobResult(objResult);
    }
  }

  async function runPayrollJob(strKind: "process" | "reprocess" | "validate" | "payslips", fnStart: () => Promise<PayrollJobStatus>) {
    setBlnSaving(true);
    setStrError("");
    setStrSuccess("");
    setObjJobProgress({ strStatus: "running", blnActive: true, intPercent: 0, strPhase: "queued", strKind });
    try {
      await fnStart();
      await finishRunJob(await followRunJob(), strKind);
    } catch (objError) {
      setObjJobProgress(null);
      if (strKind === "process" || strKind === "reprocess") {
        setObjJobResult(buildPayrollJobError(strKind, objError instanceof Error ? objError.message : null));
      }
      setStrError(
        objError instanceof Error
          ? objError.message
          : strKind === "process"
            ? "Unable to process payroll run."
            : strKind === "validate"
              ? "Unable to validate payroll run."
              : strKind === "payslips"
                ? "Unable to generate payslips."
                : "Unable to reprocess payroll run.",
      );
    } finally {
      setBlnSaving(false);
    }
  }

  // If the page is opened (or refreshed) while a job is still running, pick its progress back up.
  useEffect(() => {
    if (blnRightsLoading || !blnCanView || refResumedJobRunID.current === strRunID) {
      return;
    }
    refResumedJobRunID.current = strRunID;
    payrollRunService
      .getRunJobStatus(strRunID)
      .then(async (dicStatus) => {
        if (dicStatus.strStatus !== "running") {
          return;
        }
        setBlnSaving(true);
        setObjJobProgress(dicStatus);
        try {
          await finishRunJob(await followRunJob(), dicStatus.strKind ?? "process");
        } catch (objError) {
          setObjJobProgress(null);
          setStrError(objError instanceof Error ? objError.message : "Unable to read the payroll job progress.");
        } finally {
          setBlnSaving(false);
        }
      })
      .catch(() => undefined);
  }, [strRunID, blnRightsLoading, blnCanView]);

  // Process: "Are you sure?" first (ProcessRunDialog), like Validate.
  function requestProcess() {
    if (!(objRun?.blnHasPayrollResults ? blnCanReprocess : blnCanProcess)) {
      return;
    }
    setBlnProcessDialogOpen(true);
  }

  async function processRun() {
    setBlnProcessDialogOpen(false);
    await runPayrollJob("process", () => payrollRunService.startProcessPayrollRun(strRunID));
  }

  function showRunLockedWarning(strTitle: string, strMessage: string) {
    setObjJobResult({ strSeverity: "warning", strTitle, strMessage, lstDetails: [], intMoreCount: 0 });
  }

  function openReprocessDialog() {
    if (!blnCanReprocess) {
      return;
    }
    if (blnIsLocked) {
      showRunLockedWarning(
        t("reprocess_locked_title", "Payroll run is locked"),
        t("reprocess_locked_message_v13", "Reprocess is not allowed while the payroll run is locked. Unlock the payroll run first, make the corrections and reprocess."),
      );
      return;
    }
    setStrReprocessReason("");
    setStrError("");
    setBlnReprocessDialogOpen(true);
  }

  async function reprocessRun() {
    const strReason = strReprocessReason.trim();
    if (!blnCanReprocess || !strReason) {
      return;
    }
    setBlnReprocessDialogOpen(false);
    await runPayrollJob("reprocess", () => payrollRunService.startReprocessPayrollRun(strRunID, strReason));
  }

  async function reloadPayslips() {
    if (!objRun || !["PROCESSED", "FINALIZED"].includes(objRun.strRunStatus)) {
      setLstPayslips([]);
      return;
    }
    setLstPayslips(await payslipService.getRunPayslips(strRunID));
  }

  function openFinalizeDialog() {
    if (!blnCanFinalize) {
      return;
    }
    if (!blnIsLocked) {
      showRunLockedWarning(
        t("finalize_lock_required_title", "Lock the payroll run first"),
        t("finalize_lock_required_message_v13", "A payroll run must be locked before it can be finalized. Review the results, click Lock Payroll, then Finalize Payroll."),
      );
      return;
    }
    setStrError("");
    setBlnFinalizeDialogOpen(true);
  }

  // Finalize locks the run and issues the payslips: the server saves every employee's official
  // copy in the background, shown here with the same progress bar as processing.
  async function finalizeRun() {
    if (!blnCanFinalize) {
      return;
    }
    setBlnFinalizeDialogOpen(false);
    setBlnSaving(true);
    setStrActionLoaderLabel(t("finalizing_run", "Finalizing payroll run..."));
    setStrError("");
    setStrSuccess("");
    try {
      const dicRun = await payrollRunService.closePayrollRun(strRunID);
      setObjRun(dicRun);
      setBlnIsLocked(dicRun.blnIsLocked);
      if (dicRun.dicPayslipJob?.blnActive) {
        setObjJobProgress({ ...dicRun.dicPayslipJob, strKind: "payslips" });
        await finishRunJob(await followRunJob(), "payslips");
      } else {
        setStrSuccess(t("finalize_complete_v13", "Payroll finalized successfully. You can now view the final results and generate applicable reports."));
        await loadRun(false);
      }
    } catch (objError) {
      setObjJobProgress(null);
      setStrError(objError instanceof Error ? objError.message : "Unable to finalize payroll run.");
    } finally {
      setBlnSaving(false);
      setStrActionLoaderLabel("");
    }
  }

  // Every payslip opened here shows the latest figures: built from the processed result until the
  // run is finalized, the saved official copy after - no Generate step.
  async function loadPayslipDocument(dicRow: PayslipRunListRecord, strView: PayslipDocumentView, strPurpose: "view" | "export") {
    return payslipService.getPayslipDocument(strRunID, dicRow.intEmployeeID, strView, strPurpose);
  }

  async function viewPayslip(dicRow: PayslipRunListRecord, strView: PayslipDocumentView = strPayslipView) {
    setBlnPayslipLoading(true);
    setStrActionLoaderLabel(t("preparing_latest_payslip", "Preparing latest payslip..."));
    setStrError("");
    try {
      const strHtml = await loadPayslipDocument(dicRow, strView, "view");
      setObjPreviewPayslipRow(dicRow);
      setIntPreviewResultID(lstRunResults.find((dicResult) => dicResult.intEmployeeID === dicRow.intEmployeeID)?.intID ?? null);
      setStrPayslipPreviewHtml(strHtml);
      setBlnPayslipDialogOpen(true);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load payslip preview.");
    } finally {
      setBlnPayslipLoading(false);
      setStrActionLoaderLabel("");
    }
  }

  function changePreviewView(strView: PayslipView) {
    setStrPayslipView(strView);
    if (objPreviewPayslipRow) {
      void viewPayslip(objPreviewPayslipRow, strView);
    }
  }

  async function openPayslipDocument(dicRow: PayslipRunListRecord, blnPrint: boolean, strView: PayslipDocumentView = strPayslipView) {
    if (!blnCanExport) {
      return;
    }
    setBlnPayslipLoading(true);
    setStrActionLoaderLabel(blnPrint ? t("opening_payslip_tab", "Opening payslip...") : t("preparing_download", "Preparing download..."));
    setStrError("");
    try {
      // With both views allowed the new tab gets the detailed payslip so its own Monthly / Detailed
      // switch works; it opens in the chosen view.
      const strHtml = await loadPayslipDocument(dicRow, blnPrint ? getPayslipTabRequestView(strView, blnCanSwitchPayslipView) : strView, "export");
      const strFileName = buildPayslipFileName("payslip", dicRow.strPayslipNumber, dicRow.strEmployeeCode, objRun?.dtPayrollMonth?.slice(0, 7));
      if (blnPrint) {
        // Employee's result in this run -> the same tax page the Payroll Results "i" opens.
        const strBackRoute = encodeURIComponent(`/payroll/runs/${strRunID}`);
        const strResultUUID = lstRunResults.find((dicResult) => dicResult.intEmployeeID === dicRow.intEmployeeID)?.strRecordUUID;
        const strTaxInformationUrl = strResultUUID
          ? `/payroll/results/${strResultUUID}/tax-information?backRoute=${strBackRoute}`
          : undefined;
        printPayslipHtml(strHtml, strFileName, strTaxInformationUrl, strView, blnCanSwitchPayslipView);
      } else {
        downloadPayslipHtml(strHtml, strFileName);
      }
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to download payslip document.");
    } finally {
      setBlnPayslipLoading(false);
      setStrActionLoaderLabel("");
    }
  }

  function handleOpenActions(objEvent: MouseEvent<HTMLButtonElement>) {
    setObjActionsAnchor(objEvent.currentTarget);
  }

  function handleCloseActions() {
    setObjActionsAnchor(null);
  }

  function goToPayrollInputs() {
    handleCloseActions();
    objRouter.push(`/payroll/inputs?runId=${objRun?.intID ?? ""}`);
  }

  function goToLoanRecovery() {
    handleCloseActions();
    objRouter.push(`/payroll/loan-finalization?runId=${encodeURIComponent(objRun?.strRecordUUID ?? strRunID)}`);
  }

  function goToProcessingHistory() {
    handleCloseActions();
    objRouter.push(`/payroll/process-log/run/${objRun?.strRecordUUID ?? strRunID}`);
  }

  function openHoldDialog(strMode: "hold" | "release", lstEmployeeIDs: number[]) {
    if (!lstEmployeeIDs.length) return;
    setStrHoldDialogText("");
    setStrHoldDialogError("");
    setStrError("");
    setObjHoldDialog({ strMode, lstEmployeeIDs });
  }

  // Hold / release changes nothing in the calculation, so no reprocess: the run reloads so the
  // results, payslips and counts show the new state.
  async function submitHoldDialog() {
    if (!objHoldDialog) return;
    const { strMode, lstEmployeeIDs } = objHoldDialog;
    if (strMode === "hold") {
      const strValidation = validateHoldReason(strHoldDialogText);
      if (strValidation) {
        setStrHoldDialogError(strValidation);
        return;
      }
    }
    setObjHoldDialog(null);
    setBlnSaving(true);
    setStrActionLoaderLabel(strMode === "hold" ? t("holding_payment", "Holding salary payment...") : t("releasing_payment", "Releasing salary payment..."));
    setStrError("");
    setStrSuccess("");
    try {
      if (strMode === "hold") {
        const dicResult = await payrollRunService.holdRunPayments(strRunID, lstEmployeeIDs, strHoldDialogText.trim());
        setStrSuccess(
          `${t("payment_hold_done", "Salary payment put on hold for")} ${dicResult.intHeldCount ?? 0} ${t("employees_lower", "employee(s)")}.` +
            (dicResult.intSkippedCount ? ` ${dicResult.intSkippedCount} ${t("payment_already_held", "already on hold")}.` : ""),
        );
      } else {
        const dicResult = await payrollRunService.releaseRunPayments(strRunID, lstEmployeeIDs, strHoldDialogText);
        setStrSuccess(
          `${t("payment_release_done", "Salary payment released for")} ${dicResult.intReleasedCount ?? 0} ${t("employees_lower", "employee(s)")}.` +
            (dicResult.intSkippedCount ? ` ${dicResult.intSkippedCount} ${t("payment_not_held", "were not on hold")}.` : ""),
        );
      }
      setSetSelectedHoldEmployeeIDs(new Set());
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to update the salary payment hold.");
    } finally {
      await loadRun(false).catch(() => undefined);
      setBlnSaving(false);
      setStrActionLoaderLabel("");
    }
  }

  async function openResultLinesDialog(strResultID: string) {
    setBlnResultLinesLoading(true);
    setStrActionLoaderLabel(t("opening_result_lines", "Opening earnings & deductions..."));
    setStrError("");
    try {
      setObjResultLinesRecord(await payrollResultService.getPayrollResultById(strResultID));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load earnings & deductions.");
    } finally {
      setBlnResultLinesLoading(false);
      setStrActionLoaderLabel("");
    }
  }

  if (blnLoading || blnRightsLoading) {
    return <BlockingLoader blnOpen strLabel={t("loading_run", "Loading payroll run...")} />;
  }

  if (!blnCanView) {
    return (
      <Box className={styles.page}>
        <Alert severity="warning">{t("access_denied", "Payroll run access is not available for your user group.")}</Alert>
      </Box>
    );
  }

  if (!objRun) {
    return (
      <Box className={styles.page}>
        <Alert severity="error">{strError || t("not_found", "Payroll run not found.")}</Alert>
      </Box>
    );
  }

  // Only what needs action: one row per employee and issue, warnings that need nothing left out
  // (summarizeValidationIssues).
  const blnHideValidationIssues =
    ["PROCESSED", "FINALIZED"].includes(objRun.strRunStatus) && !blnValidationJustRun;
  const lstAllValidationRows = summarizeValidationIssues(blnHideValidationIssues ? [] : [
    ...(objValidationSummary?.lstIssues ?? objRun.lstValidationResults),
    ...(objRun.strRunTypeCode === "VARIABLE_PAY" ? lstVariablePayValidationIssues : []),
  ], t);
  const setAttendanceBlockingCodes = new Set(["PAY_ATT_MISSING_DAY", "PAY_ATT_NO_POLICY", "PAY_ATT_BLOCKING_EXCEPTION"]);
  const lstScopedValidationRows = blnAttendanceBlockedFilterActive
    ? lstAllValidationRows.filter(
        (dicIssue) => dicIssue.blnIsBlocking && setAttendanceBlockingCodes.has(dicIssue.strValidationCode),
      )
    : lstAllValidationRows;
  // Errors first, then warnings; the filter opens on Errors whenever there are errors.
  const lstErrorRows = lstScopedValidationRows.filter((dicIssue) => dicIssue.blnIsBlocking);
  const lstWarningRows = lstScopedValidationRows.filter((dicIssue) => !dicIssue.blnIsBlocking);
  const strEffectiveIssueFilter = strIssueFilter ?? (lstErrorRows.length ? "errors" : "all");
  const lstValidationRows = strEffectiveIssueFilter === "errors"
    ? lstErrorRows
    : strEffectiveIssueFilter === "warnings"
      ? lstWarningRows
      : [...lstErrorRows, ...lstWarningRows];
  const strScopeLabel = objRun.strScopeType === "SelectedEmployee"
    ? (objRun.strScopedEmployeeName
        ? `${objRun.strScopedEmployeeName}${objRun.strScopedEmployeeCode ? ` (${objRun.strScopedEmployeeCode})` : ""}`
        : `${t("scope_selected_employee", "Selected Employees")} #${objRun.intScopedEmployeeID ?? "-"}`)
    : objRun.strScopeType === "AllocationEntity"
      ? (objRun.strScopedAllocationEntityName ?? `${t("scope_entity", "Entity")} #${objRun.intScopedAllocationEntityID ?? "-"}`)
      : (objRun.strPayrollGroupName ?? t("scope_all_employees", "All Employees"));
  // Header: the state's buttons in screen order, each by its right (workflow notes v1.3).
  const objRunState = { ...objRun, blnIsLocked };
  const lstHeaderActions = getRunHeaderActions(objRunState, dicPermissions);
  const dicHeaderActionHandlers: Record<RunActionKey, () => void> = {
    validate: () => void requestValidate(),
    process: requestProcess,
    reprocess: openReprocessDialog,
    lock: () => setBlnLockTarget(true),
    unlock: () => setBlnLockTarget(false),
    finalize: openFinalizeDialog,
  };
  const strRunTypeLabel =
    objRun.strRunTypeCode === "VARIABLE_PAY"
      ? t("run_type_variable_pay", "Variable Pay")
      : !objRun.strRunTypeCode || objRun.strRunTypeCode === "REGULAR"
        ? t("run_type_regular_payroll", "Regular Payroll")
        : objRun.strRunTypeCode.charAt(0) + objRun.strRunTypeCode.slice(1).toLowerCase().replaceAll("_", " ");
  const strRunSubtitle = [objRun.strRunCode, formatMonth(objRun.dtPayrollMonth), strRunTypeLabel, strScopeLabel].filter(Boolean).join(" · ");
  const blnRunLocked = objRun.strRunStatus === "PROCESSED" && blnIsLocked;
  // Locked shows only Back / Unlock / Finalize (mockup 20); every other state has the ⋮ menu.
  const blnShowMoreActions = !blnRunLocked;
  // Draft / Validated: the run is still being prepared (readiness + inputs).
  const blnPreparing = ["DRAFT", "VALIDATED"].includes(objRun.strRunStatus);
  const blnShowReviewResults = ["PROCESSED", "FINALIZED"].includes(objRun.strRunStatus);
  // Arrears get their own step between Run Summary and Review Results (salary runs only).
  const blnShowArrearsTab = shouldShowArrearsTab(objRun.strRunStatus, objRun.strRunTypeCode);
  const blnShowPayslipsTab = blnShowReviewResults && objRun.strRunTypeCode !== "VARIABLE_PAY";

  // Validation Summary card: banner + Employees validated / Errors / Warnings.
  const intAllBlockingCount = lstAllValidationRows.filter((dicIssue) => dicIssue.blnIsBlocking).length;
  const intAllWarningCount = lstAllValidationRows.filter((dicIssue) => !dicIssue.blnIsBlocking).length;
  const intEmployeesValidated = objValidationSummary?.intEmployeesChecked ?? objRun.intEmployeeCount ?? 0;
  // Payable days not loaded for anyone is one run-level line, but every employee is affected.
  const blnNoPayableDaysLoaded = lstAllValidationRows.some((dicIssue) => dicIssue.blnIsBlocking && dicIssue.strValidationCode === "PAYABLE_DAYS_NOT_LOADED");
  const intBlockedEmployeeCount = blnNoPayableDaysLoaded ? intEmployeesValidated : new Set(
    lstAllValidationRows.filter((dicIssue) => dicIssue.blnIsBlocking && dicIssue.intEmployeeID != null).map((dicIssue) => dicIssue.intEmployeeID),
  ).size;
  const strValidationState: "not_run" | "passed" | "issues" | "processed" = blnHideValidationIssues
    ? "processed"
    : intAllBlockingCount > 0 || objRun.strValidationStatus === "Failed" || (objValidationSummary !== null && objValidationSummary.strStatus !== "Passed")
      ? "issues"
      : objRun.strRunStatus === "VALIDATED" || objRun.strValidationStatus === "Passed" || objValidationSummary?.strStatus === "Passed"
        ? "passed"
        : "not_run";

  const objCardSx = {
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: "12px",
    boxShadow: "0 8px 24px rgba(15, 23, 42, 0.04)",
  };

  const blnRunFinalized = objRun.strRunStatus === "FINALIZED";

  // Payslips / Review Results search filter the loaded rows as you type (mockups 16-17).
  function changePayslipSearch(strValue: string) {
    setStrPayslipSearchDraft(strValue);
    setStrPayslipSearch(strValue);
  }
  const strPayslipSearchNormalized = strPayslipSearch.trim().toLowerCase();
  const lstFilteredPayslips = strPayslipSearchNormalized
    ? lstPayslips.filter(
        (dicPayslip) =>
          dicPayslip.strEmployeeName.toLowerCase().includes(strPayslipSearchNormalized) ||
          dicPayslip.strEmployeeCode.toLowerCase().includes(strPayslipSearchNormalized),
      )
    : lstPayslips;

  // Row click first asks the format and Monthly or Detailed (only the views the user's group holds),
  // then opens the payslip in a new tab (Print / Download live in that tab's toolbar; the client
  // format downloads as a PDF); users without export rights get the in-page preview dialog instead.
  async function openPayslipFromRow(dicPayslip: PayslipRunListRecord) {
    if (blnPayslipLoading) return;
    let strView: PayslipDocumentView | null;
    try {
      strView = await choosePayslipView({ blnClientFormat: true });
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to open payslip.");
      return;
    }
    if (!strView) return;
    setStrPayslipView(strView);
    if (blnCanExport) {
      void openPayslipDocument(dicPayslip, true, strView);
    } else {
      void viewPayslip(dicPayslip, strView);
    }
  }

  const dicPayslipByRowID = new Map(lstFilteredPayslips.map((dicPayslip) => [`${dicPayslip.intPayrollRunID}-${dicPayslip.intEmployeeID}`, dicPayslip]));
  const lstPayslipRows = lstFilteredPayslips.map((dicPayslip) => ({
    id: `${dicPayslip.intPayrollRunID}-${dicPayslip.intEmployeeID}`,
    strEmployeeName: (
      <Link
        component="button"
        type="button"
        underline="none"
        onClick={(objEvent) => {
          objEvent.stopPropagation();
          if (window.getSelection()?.toString()) return;
          void openPayslipFromRow(dicPayslip);
        }}
        sx={{
          ...objRunLinkSx, cursor: "pointer", fontSize: "inherit",
          textUnderlineOffset: "3px", userSelect: "text", WebkitUserSelect: "text",
          "&:hover": { textDecoration: "underline" },
          "&:focus-visible": { outline: `2px solid ${STR_RUN_BLUE}`, outlineOffset: 3 },
        }}
      >
        {dicPayslip.strEmployeeName}
      </Link>
    ),
    strEmployeeNameSortValue: dicPayslip.strEmployeeName,
    strEmployeeCode: dicPayslip.strEmployeeCode,
    strPayslipNumber: dicPayslip.strPayslipNumber || "—",
    decNetPay: formatCurrency(dicPayslip.decNetPay),
    decNetPaySortValue: Number(dicPayslip.decNetPay ?? 0),
    // A plain chip span so the Excel export reads the text.
    strPayslipStatus: <WorkspaceChip strLabel={dicPayslip.strPayslipStatus} strTone={dicPayslip.blnGenerated || !blnRunFinalized ? "green" : "slate"} />,
    strPayslipStatusSortValue: dicPayslip.strPayslipStatus,
    dtGeneratedOn: formatDateTime(dicPayslip.dtGeneratedOn),
    dtGeneratedOnSortValue: dicPayslip.dtGeneratedOn ? new Date(dicPayslip.dtGeneratedOn).getTime() : 0,
    strView: (
      <Link
        component="button"
        type="button"
        underline="hover"
        onClick={(objEvent) => {
          objEvent.stopPropagation();
          void openPayslipFromRow(dicPayslip);
        }}
        sx={objRunLinkSx}
        data-controlid="payroll.run-detail.payslips.row.view.link"
        data-row-key={`${dicPayslip.intPayrollRunID}-${dicPayslip.intEmployeeID}`}
      >
        {t("view_payslip", "View Payslip")}
      </Link>
    ),
  }));

  const lstPayslipColumns: CommonTableColumn<(typeof lstPayslipRows)[number]>[] = [
    { field: "strEmployeeName", headerName: t("employee", "Employee"), width: 240, sortAccessor: (dicRow) => dicRow.strEmployeeNameSortValue },
    { field: "strEmployeeCode", headerName: t("employee_code", "Employee Code"), width: 150 },
    { field: "strPayslipNumber", headerName: t("payslip_no", "Payslip No."), width: 220 },
    { field: "decNetPay", headerName: t("net_pay", "Net Pay"), align: "right", width: 150, sortAccessor: (dicRow) => dicRow.decNetPaySortValue },
    { field: "strPayslipStatus", headerName: t("status", "Status"), width: 130, sortAccessor: (dicRow) => dicRow.strPayslipStatusSortValue, exportAccessor: (dicRow) => dicRow.strPayslipStatusSortValue },
    ...(blnRunFinalized
      ? [{ field: "dtGeneratedOn", headerName: t("generated_on", "Generated On"), width: 170, sortAccessor: (dicRow: (typeof lstPayslipRows)[number]) => dicRow.dtGeneratedOnSortValue } as CommonTableColumn<(typeof lstPayslipRows)[number]>]
      : []),
    { field: "strView", headerName: "", width: 130, sortable: false, exportable: false },
  ];

  // Issues table: Type (Error blocks processing / Warning does not), who, the area, the issue, and
  // a link to the page where it is corrected (the issue's own target first, else by its area).
  const strReturnToRun = encodeURIComponent(`/payroll/runs/${objRun.strRecordUUID || strRunID}`);
  function getIssueFix(dicIssue: PayrollValidationResultRecord): { strLabel: string; fnOpen?: () => void } | null {
    const strEntity = dicIssue.objNavigationTarget?.strEntityName;
    const strCode = dicIssue.strValidationCode || "";
    const strCategory = dicIssue.strCategory || "";
    const strEmployeeUUID = dicIssue.strEmployeeRecordUUID || "";
    const objInputs = {
      strLabel: t("view_payroll_inputs", "View Payroll Inputs"),
      fnOpen: () => objRouter.push(`/payroll/inputs?runId=${objRun?.intID ?? ""}${dicIssue.intEmployeeID ? `&employeeId=${dicIssue.intEmployeeID}` : ""}`),
    };
    const objMonthlyTax = {
      strLabel: t("view_monthly_tax", "View Monthly Tax"),
      fnOpen: () =>
        objRouter.push(
          `/payroll/employee-monthly-tax?${dicIssue.intEmployeeID ? `employeeId=${dicIssue.intEmployeeID}&` : ""}financialYearCode=${objValidationSummary?.strFinancialYearCode ?? ""}`,
        ),
    };
    const objEmployee = strEmployeeUUID
      ? { strLabel: t("view_employee", "View Employee"), fnOpen: () => objRouter.push(`/employees/view/${strEmployeeUUID}`) }
      : null;
    const objSalary = strEmployeeUUID
      ? { strLabel: t("open_employee_salary", "Open Employee Salary"), fnOpen: () => objRouter.push(`/employee-salary/${strEmployeeUUID}?returnTo=${strReturnToRun}`) }
      : null;
    if (strEntity === "tblemployee_payroll_input") return objInputs;
    if (strEntity === "tblemployee_tax_ytd") return objMonthlyTax;
    if (strEntity === "variable_pay_tab") return !blnCanViewVariablePay ? null : { strLabel: t("open_variable_pay", "Open Variable Pay"), fnOpen: () => setStrActiveTab("variablePay") };
    if (strCode.startsWith("PAY_ATT_")) return objInputs;
    // "Attendance & Leave Inputs" is the old name of the Attendance area (kept for saved rows).
    if (["Payable Days", "Attendance", "Attendance & Leave Inputs", "Payroll Adjustments"].includes(strCategory ?? "")) return objInputs;
    if (strCategory === "Tax") return dicIssue.intEmployeeID ? objMonthlyTax : { strLabel: t("fix_in_tax_settings", "Tax settings (admin)") };
    if (strCategory === "Statutory" || strCode === "MISSING_BANK_ACCOUNT") return objEmployee;
    if (strCategory === "Employee & Salary Setup") return dicIssue.intEmployeeID ? objSalary : { strLabel: t("fix_in_salary_setup", "Salary structure setup (admin)") };
    return dicIssue.intEmployeeID ? objInputs : { strLabel: t("fix_in_payroll_settings", "Payroll settings (admin)") };
  }

  const lstValidationTableRows = lstValidationRows.map((dicIssue, intIndex) => {
    const strRowKey = `${dicIssue.strValidationCode}-${dicIssue.intEmployeeID ?? "run"}-${intIndex}`;
    const objFix = getIssueFix(dicIssue);
    const strType = dicIssue.blnIsBlocking ? t("issue_type_error", "Error") : dicIssue.strSeverity === "INFO" ? t("issue_type_info", "Info") : t("issue_type_warning", "Warning");
    return {
      id: strRowKey,
      strType: <WorkspaceChip strLabel={strType} strTone={dicIssue.blnIsBlocking ? "red" : dicIssue.strSeverity === "INFO" ? "slate" : "amber"} />,
      strTypeText: strType,
      strTypeSortValue: dicIssue.blnIsBlocking ? 0 : dicIssue.strSeverity === "INFO" ? 2 : 1,
      strEmployeeCode: dicIssue.strEmployeeCode ? (
        <Typography component="span" sx={{ ...objRunLinkSx, fontSize: "inherit" }}>{dicIssue.strEmployeeCode}</Typography>
      ) : "—",
      strEmployeeCodeSortValue: dicIssue.strEmployeeCode ?? "",
      strEmployee: dicIssue.strEmployeeName || (dicIssue.intEmployeeID ? `#${dicIssue.intEmployeeID}` : t("whole_run", "Whole run")),
      strArea: dicIssue.strCategory || "—",
      strMessage: (
        <Tooltip title={dicIssue.strValidationCode} arrow placement="top-start">
          <span>{dicIssue.strValidationMessage}</span>
        </Tooltip>
      ),
      strFixText: objFix?.strLabel ?? "",
      strFix: objFix?.fnOpen ? (
        <Link component="button" type="button" underline="hover" onClick={objFix.fnOpen} sx={objRunLinkSx}
          data-controlid="payroll.run-detail.validation.fix-link.button" data-row-key={strRowKey}>
          {objFix.strLabel} →
        </Link>
      ) : objFix ? (
        <Typography component="span" sx={{ color: STR_RUN_MUTED, fontSize: "0.88rem" }}>{objFix.strLabel}</Typography>
      ) : "",
    };
  });

  const lstValidationTableColumns: CommonTableColumn<(typeof lstValidationTableRows)[number]>[] = [
    { field: "strType", headerName: t("issue_type", "Type"), width: 100, sortAccessor: (dicRow) => dicRow.strTypeSortValue, exportAccessor: (dicRow) => dicRow.strTypeText },
    { field: "strEmployeeCode", headerName: t("employee_code", "Employee Code"), width: 140, sortAccessor: (dicRow) => dicRow.strEmployeeCodeSortValue },
    { field: "strEmployee", headerName: t("employee", "Employee"), width: 200 },
    { field: "strArea", headerName: t("issue_area", "Area"), width: 170 },
    { field: "strMessage", headerName: t("issue", "Issue"), width: 420, sortable: false },
    { field: "strFix", headerName: t("where_to_fix", "Where to fix"), width: 200, sortable: false, exportAccessor: (dicRow) => dicRow.strFixText },
  ];

  function changeReviewResultSearch(strValue: string) {
    setStrReviewResultSearchDraft(strValue);
    setStrReviewResultSearch(strValue);
  }
  function changePaymentHoldFilter(strValue: PaymentHoldFilter) {
    setStrPaymentHoldFilter(strValue);
  }
  const strReviewResultSearchNormalized = strReviewResultSearch.trim().toLowerCase();
  const lstSearchedReviewResults = strReviewResultSearchNormalized
    ? lstRunResults.filter((dicRow) =>
        dicRow.strEmployeeName.toLowerCase().includes(strReviewResultSearchNormalized) ||
        dicRow.strEmployeeCode.toLowerCase().includes(strReviewResultSearchNormalized),
      )
    : lstRunResults;
  const lstFilteredReviewResults = filterRowsByPaymentHold(lstSearchedReviewResults, strPaymentHoldFilter);
  // Hold / release is offered only to users with the right, on a Processed/Finalized salary run.
  const blnCanHoldPayment = Boolean(objPaymentHoldSummary?.blnCanHold);
  const blnCanReleasePayment = Boolean(objPaymentHoldSummary?.blnCanRelease);
  const blnShowHoldSelection = blnCanHoldPayment || blnCanReleasePayment;
  const dicPaymentHoldTotals = summarizePaymentHolds(lstRunResults);
  const { lstToHold: lstSelectedToHold, lstToRelease: lstSelectedToRelease } = splitSelectionForHoldActions(lstRunResults, setSelectedHoldEmployeeIDs);
  const blnAllVisibleSelected = lstFilteredReviewResults.length > 0 && lstFilteredReviewResults.every((dicRow) => setSelectedHoldEmployeeIDs.has(dicRow.intEmployeeID));
  const blnSomeVisibleSelected = !blnAllVisibleSelected && lstFilteredReviewResults.some((dicRow) => setSelectedHoldEmployeeIDs.has(dicRow.intEmployeeID));

  function toggleHoldSelection(intEmployeeID: number, blnChecked: boolean) {
    setSetSelectedHoldEmployeeIDs((setPrevious) => {
      const setNext = new Set(setPrevious);
      if (blnChecked) setNext.add(intEmployeeID);
      else setNext.delete(intEmployeeID);
      return setNext;
    });
  }

  function toggleAllVisibleHoldSelection(blnChecked: boolean) {
    setSetSelectedHoldEmployeeIDs((setPrevious) => {
      const setNext = new Set(setPrevious);
      lstFilteredReviewResults.forEach((dicRow) => {
        if (blnChecked) setNext.add(dicRow.intEmployeeID);
        else setNext.delete(dicRow.intEmployeeID);
      });
      return setNext;
    });
  }

  const lstReviewResultRows = lstFilteredReviewResults.map((dicRow) => ({
    id: dicRow.intID,
    intEmployeeID: dicRow.intEmployeeID,
    strRecordUUID: dicRow.strRecordUUID,
    rowSelect: (
      <Checkbox
        size="small"
        checked={setSelectedHoldEmployeeIDs.has(dicRow.intEmployeeID)}
        onClick={(objEvent) => objEvent.stopPropagation()}
        onChange={(objEvent) => toggleHoldSelection(dicRow.intEmployeeID, objEvent.target.checked)}
        inputProps={{ "controlId": "payroll.run-detail.review-results.row.select.checkbox", "data-row-key": String(dicRow.intID), "aria-label": `Select ${dicRow.strEmployeeName}` } as InputHTMLAttributes<HTMLInputElement>}
      />
    ),
    // A plain span (not a Chip) so the table's Excel export reads the text.
    strPaymentStatus: (() => {
      const blnHeld = isPaymentHeld(dicRow);
      const strTooltip = describePaymentHold(dicRow, (strValue) => formatDateTime(strValue ?? null));
      const objBadge = (
        <WorkspaceChip
          strTone={blnHeld ? "amber" : "green"}
          strLabel={blnHeld
            ? t("payment_on_hold", "On hold")
            : dicRow.strPaymentHoldStatus === "RELEASED"
              ? t("payment_released", "Released")
              : t("payment_payable", "Payable")}
        />
      );
      return strTooltip ? (
        <Tooltip title={strTooltip} arrow>
          <span>{objBadge}</span>
        </Tooltip>
      ) : objBadge;
    })(),
    strPaymentStatusSortValue: isPaymentHeld(dicRow) ? "1-held" : dicRow.strPaymentHoldStatus === "RELEASED" ? "2-released" : "3-payable",
    strPaymentStatusText: isPaymentHeld(dicRow)
      ? t("payment_on_hold", "On hold")
      : dicRow.strPaymentHoldStatus === "RELEASED"
        ? t("payment_released", "Released")
        : t("payment_payable", "Payable"),
    strEmployeeNameSortValue: dicRow.strEmployeeName,
    strEmployeeName: (
      <Link
        component="button"
        type="button"
        underline="none"
        data-controlid="payroll.run-detail.review-results.row.employee-name.button"
        data-row-key={dicRow.intID}
        onClick={(objEvent) => {
          objEvent.stopPropagation();
          if (window.getSelection()?.toString()) return;
          openResultLinesDialog(dicRow.strRecordUUID);
        }}
        sx={{
          ...objRunLinkSx, cursor: "pointer", fontSize: "inherit",
          textUnderlineOffset: "3px", userSelect: "text", WebkitUserSelect: "text",
          "&:hover": { textDecoration: "underline" },
          "&:focus-visible": { outline: `2px solid ${STR_RUN_BLUE}`, outlineOffset: 3 },
        }}
      >
        {dicRow.strEmployeeName}
      </Link>
    ),
    strEmployeeCode: dicRow.strEmployeeCode,
    strView: (
      <Link
        component="button"
        type="button"
        underline="hover"
        onClick={(objEvent) => {
          objEvent.stopPropagation();
          openResultLinesDialog(dicRow.strRecordUUID);
        }}
        sx={objRunLinkSx}
        data-controlid="payroll.run-detail.review-results.row.view.link"
        data-row-key={dicRow.intID}
      >
        {t("view", "View")}
      </Link>
    ),
    decGrossEarningsAmount: formatCurrency(dicRow.decGrossEarningsAmount),
    decGrossEarningsAmountSortValue: Number(dicRow.decGrossEarningsAmount ?? 0),
    decEmployeeDeductionTotal: formatCurrency(dicRow.decEmployeeDeductionTotal),
    decEmployeeDeductionTotalSortValue: Number(dicRow.decEmployeeDeductionTotal ?? 0),
    decTaxTotal: formatCurrency(dicRow.decTaxTotal),
    decTaxTotalSortValue: Number(dicRow.decTaxTotal ?? 0),
    decNetPayAmount: formatCurrency(dicRow.decNetPayAmount),
    decNetPayAmountSortValue: Number(dicRow.decNetPayAmount ?? 0),
  }));

  const lstReviewResultColumns: CommonTableColumn<(typeof lstReviewResultRows)[number]>[] = [
    { field: "strEmployeeName", headerName: t("employee", "Employee"), width: 220, sortAccessor: (dicRow) => dicRow.strEmployeeNameSortValue },
    { field: "strEmployeeCode", headerName: t("code", "Code"), width: 110 },
    { field: "decGrossEarningsAmount", headerName: t("gross_earnings", "Gross Earnings"), align: "right", width: 140, sortAccessor: (dicRow) => dicRow.decGrossEarningsAmountSortValue },
    { field: "decEmployeeDeductionTotal", headerName: t("deductions", "Deductions"), align: "right", width: 130, sortAccessor: (dicRow) => dicRow.decEmployeeDeductionTotalSortValue },
    { field: "decTaxTotal", headerName: t("tax_total", "Tax"), align: "right", width: 120, sortAccessor: (dicRow) => dicRow.decTaxTotalSortValue },
    { field: "decNetPayAmount", headerName: t("net_pay", "Net Pay"), align: "right", width: 140, sortAccessor: (dicRow) => dicRow.decNetPayAmountSortValue },
    { field: "strPaymentStatus", headerName: t("payment_status", "Payment"), width: 120, sortAccessor: (dicRow) => dicRow.strPaymentStatusSortValue, exportAccessor: (dicRow) => dicRow.strPaymentStatusText },
    { field: "strView", headerName: "", width: 80, sortable: false, exportable: false },
  ];
  if (blnShowHoldSelection) {
    lstReviewResultColumns.unshift({
      field: "rowSelect",
      headerName: (
        <Checkbox
          size="small"
          checked={blnAllVisibleSelected}
          indeterminate={blnSomeVisibleSelected}
          disabled={lstFilteredReviewResults.length === 0}
          onChange={(objEvent) => toggleAllVisibleHoldSelection(objEvent.target.checked)}
          inputProps={{ "controlId": "payroll.run-detail.review-results.select-all.checkbox", "aria-label": "Select all shown employees" } as InputHTMLAttributes<HTMLInputElement>}
        />
      ),
      sortable: false,
      filterable: false,
      exportable: false,
      width: 52,
    });
  }

  return (
    <Box
      sx={{
        background: "#F6F8FC",
        color: "#0F2747",
        display: "flex",
        flexDirection: "column",
        gap: 1.25,
        height: "100%",
        minHeight: 0,
        overflow: "auto",
        p: { xs: 1.25, md: 1.5 },
        // Sections keep their natural height and the page scrolls. Without this, the flex column
        // shrinks the tabs card (it has overflow: hidden) to fit the viewport, which clipped the
        // Payslips section and left it unreachable at any zoom level.
        "& > *": { flexShrink: 0 },
      }}
    >
      <RunWorkspaceHeader
        strTitle={objRun.strRunName || objRun.strRunCode}
        objStatus={<RunStatusPill strStatus={objRun.strRunStatus} blnIsLocked={blnIsLocked} t={t} />}
        strSubtitle={strRunSubtitle}
        t={t}
        lstNotices={[
          strRightsError && !blnRightsErrorDismissed ? { strKey: "rights", strSeverity: "warning", objMessage: strRightsError, fnDismiss: () => setBlnRightsErrorDismissed(true) } : null,
          { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
          { strKey: "success", strSeverity: "success", objMessage: strSuccess, fnDismiss: () => setStrSuccess("") },
        ]}
      >
        <Button sx={objWorkspaceButtonSx.outline} onClick={() => objRouter.push("/payroll/runs")} data-testid="payroll.run-detail.back-to-list.button" startIcon={<ArrowBackRoundedIcon />}>
          {t("back", "Back")}
        </Button>
        {canShowEditRun(objRunState, blnCanEdit) ? (
          <Button
            sx={objWorkspaceButtonSx.outline}
            onClick={() => objRouter.push(`/payroll/runs/${objRun.strRecordUUID || strRunID}/edit`)}
            disabled={blnSaving}
            data-testid="payroll.run-detail.edit-run.button"
          >
            {t("edit_run", "Edit Run")}
          </Button>
        ) : null}
        {canShowBackToPrepare(objRunState, blnCanEdit) ? (
          <Button
            sx={objWorkspaceButtonSx.outline}
            onClick={() => setBlnBackToDraftOpen(true)}
            disabled={blnSaving}
            data-testid="payroll.run-detail.back-to-prepare.button"
          >
            {t("back_to_prepare", "← Back to Prepare Inputs")}
          </Button>
        ) : null}
        {lstHeaderActions.map((objAction) => (
          <Button
            key={objAction.strKey}
            sx={objAction.blnPrimary ? objWorkspaceButtonSx.primary : objWorkspaceButtonSx.outline}
            onClick={dicHeaderActionHandlers[objAction.strKey]}
            disabled={blnSaving || blnPayslipLoading}
            data-testid={`payroll.run-detail.action.${objAction.strKey}.button`}
          >
            {t(`workflow_action_${objAction.strKey}`, objAction.strLabel)}
          </Button>
        ))}
        {blnShowMoreActions ? (
          <IconButton
            onClick={handleOpenActions}
            sx={objWorkspaceButtonSx.icon}
            controlId="payroll.run-detail.actions.menu.button"
            aria-label={t("more_actions", "More actions")}
          >
            <MoreVertRoundedIcon />
          </IconButton>
        ) : null}
        <Menu anchorEl={objActionsAnchor} open={Boolean(objActionsAnchor)} onClose={handleCloseActions}>
          <MenuItem onClick={goToPayrollInputs} data-controlid="payroll.run-detail.actions.payroll-inputs.menu-item">
            {t("view_payroll_inputs", "View Payroll Inputs")}
          </MenuItem>
          <MenuItem onClick={goToProcessingHistory} data-controlid="payroll.run-detail.actions.processing-history.menu-item">
            {t("view_processing_history", "View Processing History")}
          </MenuItem>
          {objRun.strRunStatus === "FINALIZED" && blnCanReopen ? (
            <MenuItem onClick={() => { handleCloseActions(); openReopenDialog(); }} sx={{ color: "#b42318", fontWeight: 700 }} data-controlid="payroll.run-detail.actions.reopen.menu-item">
              {t("reopen_run", "Reopen Payroll")}
            </MenuItem>
          ) : null}
          {objRun.strRunStatus === "DRAFT" && blnCanCancel && !objRun.blnHasPayrollResults ? (
            <MenuItem onClick={() => { handleCloseActions(); openCancelDialog(); }} data-controlid="payroll.run-detail.actions.cancel.menu-item">
              {t("cancel_run", "Cancel Payroll Run")}
            </MenuItem>
          ) : null}
        </Menu>
      </RunWorkspaceHeader>

      {objRun.strRunStatus !== "CANCELLED" ? <RunStepIndicator objRun={objRunState} t={t} /> : null}

      {/* Validation Summary fills the page height, so only its grid scrolls under a fixed header. */}
      <Box sx={strActiveTab === "valid" ? objFillColumnSx : undefined}>
        <Tabs
          value={
            (strActiveTab === "review" && !blnShowReviewResults) ||
            (strActiveTab === "arrears" && !blnShowArrearsTab) ||
            (strActiveTab === "payslips" && !blnShowPayslipsTab)
              ? "run"
              : strActiveTab
          }
          onChange={(_objEvent, strValue) => setStrActiveTab(strValue)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            borderBottom: "1px solid #dce4ef",
            minHeight: 44,
            "& .MuiTab-root": { color: "#5b6b82", fontSize: "0.95rem", fontWeight: 800, minHeight: 44, px: 1.5, textTransform: "none" },
            "& .MuiTab-root.Mui-selected": { color: "#1f5fa8" },
            "& .MuiTabs-indicator": { backgroundColor: "#1f5fa8", height: 3 },
          }}
          data-controlid="payroll.run-detail.tabs"
        >
          <Tab value="run" label={t("summary_title", "Run Summary")} data-controlid="payroll.run-detail.tab.run.button" />
          <Tab value="valid" label={t("validation_summary", "Validation Summary")} data-controlid="payroll.run-detail.tab.valid.button" />
          {objRun.strRunTypeCode === "VARIABLE_PAY" && blnCanViewVariablePay ? (
            <Tab value="declaration" label={t("declaration_tab", "Declaration")} data-controlid="payroll.run-detail.tab.declaration.button" />
          ) : null}
          {objRun.strRunTypeCode === "VARIABLE_PAY" && blnCanViewVariablePay ? (
            <Tab value="variablePay" label={t("variable_pay_tab", "Variable Pay")} data-controlid="payroll.run-detail.tab.variable-pay.button" />
          ) : null}
          {blnShowArrearsTab ? (
            <Tab
              value="arrears"
              label={`${t("workflow_review_arrears", "Review Arrears")} (${dicArrearSummary.intEmployeeCount})`}
              data-controlid="payroll.run-detail.tab.arrears.button"
            />
          ) : null}
          {blnShowReviewResults ? (
            <Tab
              value="review"
              label={`${t("workflow_review_results", "Review Results")} (${lstRunResults.length})`}
              data-controlid="payroll.run-detail.tab.review.button"
            />
          ) : null}
          {blnShowPayslipsTab ? (
            <Tab
              value="payslips"
              label={`${t("payslip_panel", "Payslips")} (${lstPayslips.length})`}
              data-controlid="payroll.run-detail.tab.payslips.button"
            />
          ) : null}
        </Tabs>

        <Box sx={{ pt: 1.5, ...(strActiveTab === "valid" ? objFillColumnSx : {}) }}>
        {strActiveTab === "run" ? (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }} id="payroll-run-summary">
            {blnPreparing ? (
              <>
                {objRun.strRunStatus === "VALIDATED" ? (
                  <RunHintStrip strTone="green" strText={t("validated_hint", "Validation completed successfully. You can now proceed to process payroll.")} />
                ) : blnJustReopened ? (
                  <RunHintStrip strTone="green" strText={t("reopened_hint", "Payroll reopened successfully. Review payroll inputs before processing.")} />
                ) : (
                  <RunHintStrip strText={t("prepare_hint_v13", "Complete the applicable employee updates and payroll inputs before validation.")} />
                )}
                <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1fr) minmax(0, 1fr)" } }}>
                  <RunReadinessCard objRun={objRun} t={t} />
                  <RunInputsCard
                    objRun={objRun}
                    dicPermissions={dicPermissions}
                    blnCanEdit={blnCanEdit}
                    blnBusy={blnSaving}
                    onFetchAttendance={() => void fetchAttendanceInPayroll()}
                    onViewPayrollInputs={goToPayrollInputs}
                    onOpenLoanRecovery={goToLoanRecovery}
                    onOpenVariablePay={() => setStrActiveTab("variablePay")}
                    onFetchVariablePay={() => void fetchVariablePayInPayroll()}
                    onImported={(strMessage) => {
                      setStrSuccess(strMessage);
                      loadRun(false).catch(() => undefined);
                    }}
                    onError={setStrError}
                    t={t}
                  />
                </Box>
              </>
            ) : null}
            {["PROCESSED", "FINALIZED"].includes(objRun.strRunStatus) ? (
              <>
                <RunTotalsCard objRun={objRun} t={t} />
                <RunReportsCard
                  objRun={objRun}
                  onViewPayrollInputs={objRun.strRunStatus === "PROCESSED" && !blnRunLocked ? goToPayrollInputs : undefined}
                  t={t}
                />
                {blnRunFinalized ? (
                  <RunHintStrip strTone="green" strText={t("finalized_hint", "Payroll finalized successfully.")} />
                ) : blnRunLocked ? (
                  <RunHintStrip strTone="green" strText={t("locked_hint_v13", "Payroll locked successfully. You can now finalize payroll.")} />
                ) : (
                  <RunHintStrip strTone="green" strText={t("processed_hint", "Payroll processed successfully. Review arrears, results and payslips before locking.")} />
                )}
              </>
            ) : null}
            {objRun.strRunStatus === "CANCELLED" ? (
              <RunHintStrip strText={t("cancelled_hint", "This payroll run was cancelled.")} />
            ) : null}
            {!blnHideValidationIssues && objRun.strRunTypeCode !== "VARIABLE_PAY" && objAttendanceValidationResult && objAttendanceValidationResult.intBlockedCount > 0 ? (
              <Box>
                <Chip
                  label={tAttendance(
                    "ATTENDANCE_BLOCKED_SUMMARY_CHIP",
                    `${objAttendanceValidationResult.intBlockedCount} attendance issue(s) blocking - view in Validation Summary`,
                  )}
                  size="small"
                  onClick={viewBlockedAttendanceEmployees}
                  icon={<ErrorOutlineRoundedIcon sx={{ fontSize: 16 }} />}
                  sx={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#dc2626", cursor: "pointer", fontWeight: 800, height: 26 }}
                  controlId="payroll.run-detail.attendance-blocked-summary.chip"
                />
              </Box>
            ) : null}
          </Box>
        ) : null}

        {strActiveTab === "payslips" && blnShowPayslipsTab ? (
        <Box sx={{ ...objWorkspaceCardSx, display: "flex", flexDirection: "column", minWidth: 0 }} data-testid="payroll.run-detail.payslips.card">
          <Typography sx={objCardTitleSx}>{t("payslip_panel", "Payslips")}</Typography>
          <CommonTable
            key={strPayslipSearchNormalized}
            columns={lstPayslipColumns}
            rows={lstPayslipRows}
            rowIdField="id"
            withPaper={false}
            minTableWidth={980}
            defaultPageSize={50}
            showPaginationSummary
            hideRowClickHint
            showExportOptions={blnCanExport}
            exportFormats={["excel"]}
            exportFileName={`payslips-${objRun.strRunCode || objRun.intID}`}
            toolbarLeft={
              <RunTableSearch
                strValue={strPayslipSearchDraft}
                onChange={changePayslipSearch}
                strPlaceholder={t("search_employee_name_or_code", "Search employee name or code")}
                strClearLabel={t("clear_search", "Clear search")}
                strControlId="payroll.run-detail.payslips.search.input"
              />
            }
            onRowClick={(dicRow) => {
              const dicPayslip = dicPayslipByRowID.get(String(dicRow.id));
              if (dicPayslip) void openPayslipFromRow(dicPayslip);
            }}
            getRowSx={() => ({
              backgroundColor: "#fff",
              cursor: "pointer",
              "&.MuiTableRow-hover:hover": { backgroundColor: "#f8fbff" },
            })}
            sx={{ p: 0, boxShadow: "none", background: "transparent" }}
            emptyMessage={strPayslipSearchNormalized
              ? t("payslip_search_empty", "No employees match your search.")
              : t("payslip_empty", "No processed payroll results are available for payslip generation.")}
            testIdPrefix="payroll.run-detail.payslips"
          />
        </Box>
        ) : null}

        {strActiveTab === "valid" ? (
        <Box id="payroll-run-validation-summary" tabIndex={-1} sx={{ outline: "none", scrollMarginTop: 88, ...objFillColumnSx }}>
          <RunValidationSummaryCard
            strState={strValidationState}
            intEmployeesValidated={strValidationState === "processed" ? objRun.intEmployeeCount || objRun.intProcessedEmployeeCount : intEmployeesValidated}
            intErrors={strValidationState === "processed" ? objRun.dicSummary?.intValidationErrorCount ?? 0 : intAllBlockingCount}
            intWarnings={strValidationState === "processed" ? objRun.dicSummary?.intValidationWarningCount ?? 0 : intAllWarningCount}
            intBlockedEmployees={intBlockedEmployeeCount}
            t={t}
          >
            {!blnHideValidationIssues && lstAllValidationRows.length > 0 ? (
              <>
                <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 2.5, justifyContent: "space-between", mb: 0.5 }}>
                  <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 2.5 }} role="group" aria-label={t("issue_filter", "Issue filter")}>
                    {([
                      ["errors", t("issue_filter_errors", "Errors"), lstErrorRows.length],
                      ["warnings", t("issue_filter_warnings", "Warnings"), lstWarningRows.length],
                      ["all", t("issue_filter_all", "All"), lstScopedValidationRows.length],
                    ] as Array<["errors" | "warnings" | "all", string, number]>).map(([strValue, strLabel, intCount]) => (
                      <Link
                        key={strValue}
                        component="button"
                        type="button"
                        underline={strEffectiveIssueFilter === strValue ? "always" : "hover"}
                        onClick={() => setStrIssueFilter(strValue)}
                        aria-pressed={strEffectiveIssueFilter === strValue}
                        sx={{ ...objRunLinkSx, color: strEffectiveIssueFilter === strValue ? (strValue === "errors" ? "#b42318" : STR_RUN_BLUE) : STR_RUN_MUTED, textUnderlineOffset: "5px" }}
                        data-controlid={`payroll.run-detail.validation.filter.${strValue}`}
                      >
                        {strLabel} ({intCount})
                      </Link>
                    ))}
                  </Box>
                  {blnAttendanceBlockedFilterActive ? (
                    <Link component="button" type="button" underline="hover" onClick={() => setBlnAttendanceBlockedFilterActive(false)} sx={objRunLinkSx}
                      data-controlid="payroll.run-detail.clear-blocked-filter.chip">
                      {tAttendance("ATTENDANCE_BLOCKED_FILTER_CLEAR", "Showing blocked employees only ✕")}
                    </Link>
                  ) : null}
                </Box>
                <Box sx={{ display: "flex", flex: "1 0 340px", flexDirection: "column", minHeight: 0, overflow: "hidden", "&& > *": { flex: "1 1 0", height: "auto", minHeight: 0 } }}>
                <CommonTable
                  key={strEffectiveIssueFilter}
                  columns={lstValidationTableColumns}
                  rows={lstValidationTableRows}
                  rowIdField="id"
                  withPaper={false}
                  minTableWidth={1100}
                  defaultPageSize={50}
                  pageSizeOptions={[10, 20, 50]}
                  showPaginationSummary
                  hideRowClickHint
                  showExportOptions={blnCanExport}
                  exportFormats={["excel"]}
                  exportFileName={`validation-issues-${objRun.strRunCode || objRun.intID}`}
                  emptyMessage={strEffectiveIssueFilter === "errors"
                    ? t("validation_no_errors", "No errors - nothing blocks processing.")
                    : t("validation_empty", "No recent validations to show.")}
                  testIdPrefix="payroll.run-detail.validation"
                />
                </Box>
              </>
            ) : null}
          </RunValidationSummaryCard>
        </Box>
        ) : null}

        {blnShowArrearsTab ? (
        // Kept mounted (hidden) while the run is processed so the tab shows the arrear count
        // without opening the tab first. The panel draws its own card.
        <Box sx={{ display: strActiveTab === "arrears" ? "block" : "none", minWidth: 0 }}>
          <PayrollRunArrearsPanel
            key={`${objRun.intID}-${objRun.dtLastModifiedOn ?? ""}`}
            strRunID={strRunID}
            strRunStatus={objRun.strRunStatus}
            strRunLabel={objRun.strRunName || objRun.strRunCode || ""}
            blnCanReprocess={blnCanReprocess}
            blnCanReview={blnCanFinalize}
            onReprocessEmployee={async (intEmployeeID, strReason) => {
              await payrollRunService.reprocessPayrollRun(strRunID, strReason, [intEmployeeID]);
              await loadRun(false);
            }}
            onMessage={(strMessage, strSeverity) => (strSeverity === "success" ? setStrSuccess(strMessage) : setStrError(strMessage))}
            onSummaryChange={setDicArrearSummary}
          />
        </Box>
        ) : null}

        {strActiveTab === "review" ? (
        <Box id="payroll-run-review-results" tabIndex={-1} sx={{ ...objWorkspaceCardSx, display: "flex", flexDirection: "column", minWidth: 0, outline: "none", scrollMarginTop: 88 }} data-testid="payroll.run-detail.review-results.card">
          <Typography sx={objCardTitleSx}>{t("workflow_review_results", "Review Results")}</Typography>
          <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1.5, justifyContent: "space-between", mt: 1 }}>
            <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 2.5 }} role="group" aria-label={t("payment_hold_filter", "Payment hold filter")}
              data-controlid="payroll.run-detail.review-results.payment-hold-filter">
              {([
                ["all", t("payment_filter_all", "All"), lstRunResults.length],
                ["held", t("payment_filter_held", "On Hold"), dicPaymentHoldTotals.intHeldCount],
                ["not_held", t("payment_filter_payable", "Payable"), dicPaymentHoldTotals.intPayableCount],
              ] as Array<[PaymentHoldFilter, string, number]>).map(([strValue, strLabel, intCount]) => (
                <Link
                  key={strValue}
                  component="button"
                  type="button"
                  underline={strPaymentHoldFilter === strValue ? "always" : "hover"}
                  onClick={() => changePaymentHoldFilter(strValue)}
                  aria-pressed={strPaymentHoldFilter === strValue}
                  sx={{ ...objRunLinkSx, color: strPaymentHoldFilter === strValue ? STR_RUN_BLUE : STR_RUN_MUTED, textUnderlineOffset: "5px" }}
                  data-controlid={`payroll.run-detail.review-results.payment-hold-filter.${strValue.replace("_", "-")}`}
                >
                  {strLabel} ({intCount})
                </Link>
              ))}
              {dicPaymentHoldTotals.intHeldCount ? (
                <Tooltip title={t("payment_hold_summary_tip", "Held salaries stay calculated in this run but get no payslip and are left out of the salary register and bank file until released.")} arrow>
                  <Typography component="span" sx={{ color: "#94600b", fontSize: "0.85rem", fontWeight: 700 }}>
                    {t("payment_held_net", "Net pay on hold")}: {formatCurrency(dicPaymentHoldTotals.decHeldNetPay)}
                  </Typography>
                </Tooltip>
              ) : null}
            </Box>
            {blnShowHoldSelection ? (
              <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1 }}>
                {setSelectedHoldEmployeeIDs.size ? (
                  <Typography component="span" sx={{ color: STR_RUN_MUTED, fontSize: "0.85rem", fontWeight: 700 }}>
                    {setSelectedHoldEmployeeIDs.size} {t("selected_lower", "selected")}
                  </Typography>
                ) : null}
                {blnCanHoldPayment ? (
                  <Button
                    sx={objWorkspaceButtonSx.outline}
                    onClick={() => openHoldDialog("hold", lstSelectedToHold)}
                    disabled={blnSaving || lstSelectedToHold.length === 0}
                    controlId="payroll.run-detail.review-results.hold-payment.button"
                  >
                    {t("hold_payment", "Hold Payment")}{lstSelectedToHold.length ? ` (${lstSelectedToHold.length})` : ""}
                  </Button>
                ) : null}
                {blnCanReleasePayment ? (
                  <Button
                    sx={objWorkspaceButtonSx.outline}
                    onClick={() => openHoldDialog("release", lstSelectedToRelease)}
                    disabled={blnSaving || lstSelectedToRelease.length === 0}
                    controlId="payroll.run-detail.review-results.release-payment.button"
                  >
                    {t("release_payment", "Release Payment")}{lstSelectedToRelease.length ? ` (${lstSelectedToRelease.length})` : ""}
                  </Button>
                ) : null}
              </Box>
            ) : null}
          </Box>
          <CommonTable
            key={`${strReviewResultSearchNormalized}-${strPaymentHoldFilter}`}
            columns={lstReviewResultColumns}
            rows={lstReviewResultRows}
            rowIdField="id"
            withPaper={false}
            minTableWidth={980}
            defaultPageSize={50}
            showPaginationSummary
            hideRowClickHint
            showExportOptions={blnCanExport}
            exportFormats={["excel"]}
            exportFileName={`payroll-results-${objRun.strRunCode || objRun.intID}`}
            toolbarLeft={
              <RunTableSearch
                strValue={strReviewResultSearchDraft}
                onChange={changeReviewResultSearch}
                strPlaceholder={t("search_employee_name_or_code", "Search employee name or code")}
                strClearLabel={t("clear_search", "Clear search")}
                strControlId="payroll.run-detail.review-results.search.input"
              />
            }
            onRowClick={(dicRow) => openResultLinesDialog(String(dicRow.strRecordUUID))}
            getRowSx={(dicRow) => ({
              backgroundColor: setSelectedHoldEmployeeIDs.has(dicRow.intEmployeeID) ? "rgba(37, 99, 235, 0.06)" : "#fff",
              "&.MuiTableRow-hover:hover": { backgroundColor: "#f8fbff" },
            })}
            sx={{ p: 0, boxShadow: "none", background: "transparent" }}
            emptyMessage={strReviewResultSearchNormalized
              ? t("review_results_search_empty", "No employees match your search.")
              : strPaymentHoldFilter === "held"
                ? t("review_results_no_held", "No salary payment is on hold in this run.")
                : t("review_results_empty", "No processed payroll results are available for this run.")}
            testIdPrefix="payroll.run-detail.review-results"
          />
        </Box>
        ) : null}
        {(strActiveTab === "variablePay" || strActiveTab === "declaration") && objRun.strRunTypeCode === "VARIABLE_PAY" ? (
          <PayrollRunVariablePayTab
            intPayrollRunID={objRun.intID}
            strView={strActiveTab === "declaration" ? "declaration" : "grid"}
            dicPermissions={dicPermissions}
            onRunRefreshNeeded={async () => { await loadRun(false); }}
            onValidationIssuesChanged={setLstVariablePayValidationIssues}
          />
        ) : null}
        </Box>
      </Box>

      {objProcessSummary ? (
        <Box sx={{ ...objCardSx, p: 1.25 }}>
          <Stack direction="row" alignItems="center" spacing={0.5} sx={{ mb: 1 }}>
            <Typography sx={{ fontSize: "1rem", fontWeight: 900 }}>{t("process_summary", "Processing Summary")}</Typography>
            <PageNotices
              blnSmall
              strControlId="payroll.run-detail.process-exceptions.notices"
              lstNotices={objProcessSummary.lstExceptions.map((dicException, intIndex) => ({ strKey: `exception-${intIndex}`, strSeverity: "warning" as const, objMessage: dicException.strMessage, blnToast: false }))}
            />
          </Stack>
          <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", xl: "repeat(4, minmax(0, 1fr))" } }}>
            <MetricTile objIcon={<TaskAltRoundedIcon sx={{ fontSize: 18 }} />} strLabel={t("status", "Status")} strValue={objProcessSummary.strStatus} strTone={objProcessSummary.strStatus === "Failed" ? "red" : "green"} />
            <MetricTile objIcon={<GroupRoundedIcon sx={{ fontSize: 18 }} />} strLabel={t("processed", "Processed")} strValue={objProcessSummary.intProcessedEmployeeCount} strTone="blue" />
            <MetricTile objIcon={<ErrorOutlineRoundedIcon sx={{ fontSize: 18 }} />} strLabel={t("failed", "Failed")} strValue={objProcessSummary.intFailedEmployeeCount} strTone="red" />
            <MetricTile objIcon={<PaidRoundedIcon sx={{ fontSize: 18 }} />} strLabel={t("net_total", "Net Pay")} strValue={formatCurrency(objProcessSummary.decNetPayTotal || 0)} strTone="green" />
          </Box>
        </Box>
      ) : null}

      <Dialog
        open={Boolean(objHoldDialog)}
        onClose={() => setObjHoldDialog(null)}
        maxWidth="sm"
        fullWidth
        controlId="payroll.run-detail.payment-hold.dialog"
      >
        {objHoldDialog ? (() => {
          const blnHold = objHoldDialog.strMode === "hold";
          const setDialogIDs = new Set(objHoldDialog.lstEmployeeIDs);
          const lstDialogRows = lstRunResults.filter((dicRow) => setDialogIDs.has(dicRow.intEmployeeID));
          const decDialogNet = lstDialogRows.reduce((decTotal, dicRow) => decTotal + (Number(dicRow.decNetPayAmount) || 0), 0);
          return (
            <>
              <DialogTitle sx={{ fontWeight: 900 }}>
                {blnHold ? t("hold_payment_title", "Hold Salary Payment") : t("release_payment_title", "Release Salary Payment")}
              </DialogTitle>
              <DialogContent>
                <Typography sx={{ fontSize: "0.9rem", mb: 1 }}>
                  {lstDialogRows.length === 1
                    ? `${lstDialogRows[0].strEmployeeName} (${lstDialogRows[0].strEmployeeCode})`
                    : `${lstDialogRows.length} ${t("employees_lower", "employee(s)")}`}
                  {" - "}
                  {t("net_pay", "Net Pay")} {formatCurrency(decDialogNet)}
                </Typography>
                <Alert severity={blnHold ? "warning" : "info"} sx={{ mb: 1.5 }}>
                  {blnHold
                    ? t(
                        "hold_payment_ack",
                        "The salary stays calculated exactly as processed (totals, tax and statutory figures do not change). Until released, these employees get no payslip and are left out of the salary register and the bank file. No reprocess is needed to release.",
                      )
                    : objRun.strRunStatus === "FINALIZED"
                      ? t("release_payment_ack_finalized", "The payslip is issued now and these employees come back into the salary register and the bank file. Nothing is recalculated.")
                      : t("release_payment_ack", "These employees come back into payslips, the salary register and the bank file. Nothing is recalculated.")}
                </Alert>
                <TextField
                  className="app-mui-text-field"
                  autoFocus
                  fullWidth
                  multiline
                  minRows={2}
                  required={blnHold}
                  label={blnHold ? t("hold_reason", "Reason for hold") : t("release_remarks", "Remarks (optional)")}
                  value={strHoldDialogText}
                  onChange={(objEvent) => {
                    setStrHoldDialogText(objEvent.target.value);
                    setStrHoldDialogError("");
                  }}
                  error={Boolean(strHoldDialogError)}
                  helperText={strHoldDialogError || `${strHoldDialogText.trim().length}/${INT_PAYMENT_HOLD_REASON_MAX_LENGTH}`}
                  inputProps={{ maxLength: INT_PAYMENT_HOLD_REASON_MAX_LENGTH }}
                  controlId="payroll.run-detail.payment-hold.reason.input"
                />
              </DialogContent>
              <DialogActions sx={{ px: 3, pb: 2 }}>
                <Button className={styles.secondaryButton} onClick={() => setObjHoldDialog(null)} controlId="payroll.run-detail.payment-hold.cancel.button">
                  {tCommon("cancel", "Cancel")}
                </Button>
                <Button
                  className={styles.primaryButton}
                  onClick={() => void submitHoldDialog()}
                  disabled={blnSaving || (blnHold && !strHoldDialogText.trim())}
                  controlId="payroll.run-detail.payment-hold.confirm.button"
                >
                  {blnHold ? t("confirm_hold_payment", "Confirm Hold") : t("confirm_release_payment", "Confirm Release")}
                </Button>
              </DialogActions>
            </>
          );
        })() : null}
      </Dialog>

      <Dialog
        open={Boolean(objResultLinesRecord)}
        onClose={() => setObjResultLinesRecord(null)}
        maxWidth="md"
        fullWidth
        controlId="payroll.run-detail.result-lines.dialog"
      >
        <DialogTitle sx={{ alignItems: "center", display: "flex", justifyContent: "space-between", gap: 1 }}>
          {objResultLinesRecord
            ? `${objResultLinesRecord.strEmployeeName} (${objResultLinesRecord.strEmployeeCode})`
            : t("earnings_deductions", "Earnings & Deductions")}
          <IconButton onClick={() => setObjResultLinesRecord(null)} controlId="payroll.run-detail.result-lines.close.icon-button">
            <CloseRoundedIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {objResultLinesRecord ? <ResultLinesTable objResult={objResultLinesRecord} blnFlush /> : null}
        </DialogContent>
      </Dialog>

      {objPayslipViewChooser}
      <Dialog open={blnPayslipDialogOpen} onClose={() => setBlnPayslipDialogOpen(false)} maxWidth="lg" fullWidth controlId="payroll.run-detail.payslip-preview.dialog">
        <DialogTitle sx={{ alignItems: "center", display: "flex", justifyContent: "space-between", gap: 1 }}>
          {t("payslip_preview", "Payslip Preview")}
          <Stack direction="row" spacing={1} alignItems="center">
            {intPreviewResultID ? (
              <Tooltip title="Tax Information" arrow>
                <IconButton
                  size="small"
                  onClick={() =>
                    window.open(
                      `/reports/payslips/${intPreviewResultID}/tax-information?backRoute=${encodeURIComponent(strPathname)}`,
                      "_blank",
                      "noopener,noreferrer"
                    )
                  }
                  sx={{
                    color: "#fff",
                    backgroundColor: "#1d4ed8",
                    border: "1px solid #1d4ed8",
                    width: 38,
                    height: 38,
                    padding: 0,
                    boxShadow: "0 2px 6px rgba(29, 78, 216, 0.35)",
                    "&:hover": { backgroundColor: "#1e40af" },
                  }}
                  controlId="payroll.run-detail.payslip-preview.tax-information.button"
                >
                  <InfoOutlinedIcon sx={{ fontSize: 22 }} />
                </IconButton>
              </Tooltip>
            ) : null}
            <IconButton onClick={() => setBlnPayslipDialogOpen(false)} controlId="payroll.run-detail.payslip-preview.close.icon-button">
              <CloseRoundedIcon />
            </IconButton>
          </Stack>
        </DialogTitle>
        <DialogContent dividers>
          {strPayslipPreviewHtml ? (
            <PayslipHtmlPreview
              strHtml={strPayslipPreviewHtml}
              strTaxInformationUrl={
                intPreviewResultID
                  ? `/reports/payslips/${intPreviewResultID}/tax-information?backRoute=${encodeURIComponent(strPathname)}`
                  : undefined
              }
              strView={getPayslipSwitchView(strPayslipView, blnCanSwitchPayslipView)}
              onViewChange={getPayslipSwitchView(strPayslipView, blnCanSwitchPayslipView) ? changePreviewView : undefined}
              blnViewChanging={blnPayslipLoading}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <Dialog
        open={blnFinalizeDialogOpen}
        onClose={() => !blnSaving && setBlnFinalizeDialogOpen(false)}
        maxWidth="sm"
        fullWidth
        controlId="payroll.run-detail.finalize.dialog"
      >
        <DialogTitle>{t("finalize_confirm_title", "Finalize Payroll?")}</DialogTitle>
        <DialogContent>
          <Typography>{t("finalize_confirm_intro", "Once finalized:")}</Typography>
          <Box component="ul" sx={{ my: 1, pl: 3, listStyle: "disc" }}>
            <Typography component="li">{t("finalize_confirm_results", "Payroll results will be treated as final.")}</Typography>
            <Typography component="li">{t("finalize_confirm_recoveries", "Reimbursements, arrears and loan recoveries will be confirmed.")}</Typography>
            <Typography component="li">{t("finalize_confirm_payslips", "Final payslips will be generated and made available in ESS as per the release settings.")}</Typography>
          </Box>
          <Typography sx={{ mb: 1 }}>{t("finalize_confirm_reopen", "Any further changes will require reopening the payroll by an authorized user.")}</Typography>
          <Typography sx={{ fontWeight: 700 }}>{t("finalize_confirm_question", "Are you sure you want to finalize this payroll?")}</Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            className={styles.secondaryButton}
            onClick={() => setBlnFinalizeDialogOpen(false)}
            disabled={blnSaving}
            controlId="payroll.run-detail.finalize.cancel.button"
          >
            {tCommon("cancel", "Cancel")}
          </Button>
          <Button
            className={styles.primaryButton}
            startIcon={<CheckCircleOutlineRoundedIcon />}
            onClick={finalizeRun}
            disabled={blnSaving}
            controlId="payroll.run-detail.finalize.submit.button"
          >
            {t("finalize_confirm_submit", "Yes, Finalize")}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={blnReprocessDialogOpen}
        onClose={() => !blnSaving && setBlnReprocessDialogOpen(false)}
        maxWidth="sm"
        fullWidth
        controlId="payroll.run-detail.reprocess.dialog"
      >
        <DialogTitle>{t("reprocess_reason", "Reason for reprocess")}</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            multiline
            minRows={3}
            value={strReprocessReason}
            onChange={(objEvent) => setStrReprocessReason(objEvent.target.value)}
            placeholder={t("reprocess_reason_placeholder", "Enter the business reason for reprocessing this payroll run")}
            sx={{ mt: 1 }}
            controlId="payroll.run-detail.reprocess.reason.textarea"
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            className={styles.secondaryButton}
            onClick={() => setBlnReprocessDialogOpen(false)}
            disabled={blnSaving}
            controlId="payroll.run-detail.reprocess.cancel.button"
          >
            {tCommon("cancel", "Cancel")}
          </Button>
          <Button
            className={styles.primaryButton}
            startIcon={<RestartAltRoundedIcon />}
            onClick={reprocessRun}
            disabled={blnSaving || !strReprocessReason.trim()}
            controlId="payroll.run-detail.reprocess.submit.button"
          >
            {t("reprocess", "Reprocess")}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={blnReopenDialogOpen}
        onClose={() => !blnSaving && setBlnReopenDialogOpen(false)}
        maxWidth="sm"
        fullWidth
        controlId="payroll.run-detail.reopen.dialog"
      >
        <DialogTitle>{t("reopen_confirm_title_v13", "Reopen Payroll?")}</DialogTitle>
        <DialogContent>
          <Typography sx={{ color: "#334155", fontSize: "0.92rem", whiteSpace: "pre-line" }}>
            {t(
              "reopen_confirm_message_v13",
              "Reopening will return this payroll to Draft. You will need to reconfirm data readiness, validate, process, lock and finalize it again. Do you want to reopen this payroll?",
            )}
          </Typography>
          <Typography sx={{ color: "#5B6B82", fontSize: "0.82rem", mt: 1 }}>
            {t("reopen_reason", "Reason for reopening this payroll run")}
          </Typography>
          <TextField
            autoFocus
            fullWidth
            multiline
            minRows={3}
            value={strReopenReason}
            onChange={(objEvent) => setStrReopenReason(objEvent.target.value)}
            placeholder={t("reopen_reason_placeholder", "Enter the business reason for reopening this finalized payroll run")}
            sx={{ mt: 1 }}
            controlId="payroll.run-detail.reopen.reason.textarea"
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            className={styles.secondaryButton}
            onClick={() => setBlnReopenDialogOpen(false)}
            disabled={blnSaving}
            controlId="payroll.run-detail.reopen.cancel.button"
          >
            {tCommon("cancel", "Cancel")}
          </Button>
          <Button
            className={styles.primaryButton}
            startIcon={<RestartAltRoundedIcon />}
            onClick={reopenRun}
            disabled={blnSaving || !strReopenReason.trim()}
            controlId="payroll.run-detail.reopen.submit.button"
          >
            {t("reopen_run", "Reopen Payroll")}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={blnCancelDialogOpen}
        onClose={() => !blnSaving && setBlnCancelDialogOpen(false)}
        maxWidth="sm"
        fullWidth
        controlId="payroll.run-detail.cancel.dialog"
      >
        <DialogTitle>{t("cancel_run_confirm_title", "Cancel this payroll run?")}</DialogTitle>
        <DialogContent>
          <Typography sx={{ color: "#5B6B82" }}>
            {t("cancel_run_confirm_message", "This payroll run has not been validated or processed yet. Cancelling it cannot be undone.")}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            className={styles.secondaryButton}
            onClick={() => setBlnCancelDialogOpen(false)}
            disabled={blnSaving}
            controlId="payroll.run-detail.cancel-confirm.dismiss.button"
          >
            {tCommon("no", "No")}
          </Button>
          <Button
            className={styles.primaryButton}
            startIcon={<CloseRoundedIcon />}
            onClick={cancelRun}
            disabled={blnSaving}
            sx={{ background: "#dc2626", "&:hover": { background: "#b91c1c" } }}
            controlId="payroll.run-detail.cancel-confirm.submit.button"
          >
            {t("cancel_run_confirm_submit", "Yes, Cancel Run")}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={blnBackToDraftOpen}
        onClose={() => setBlnBackToDraftOpen(false)}
        maxWidth="sm"
        fullWidth
        aria-labelledby="payroll-back-to-prepare-title"
        controlId="payroll.run-detail.back-to-prepare.dialog"
      >
        <DialogTitle id="payroll-back-to-prepare-title">{t("back_to_prepare_title", "Back to Prepare Inputs?")}</DialogTitle>
        <DialogContent>
          <Typography sx={{ whiteSpace: "pre-line", mb: 2 }}>
            {t(
              "back_to_prepare_message",
              "The payroll run will return to Draft so you can change its inputs or run details.\n\nNothing is recalculated or deleted. You will need to validate it again before processing.",
            )}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button className={styles.secondaryButton} onClick={() => setBlnBackToDraftOpen(false)} controlId="payroll.run-detail.back-to-prepare.cancel.button">
            {tCommon("cancel", "Cancel")}
          </Button>
          <Button className={styles.primaryButton} onClick={() => void returnRunToDraft()} disabled={blnSaving} controlId="payroll.run-detail.back-to-prepare.submit.button">
            {t("back_to_prepare_submit", "Yes, Back to Draft")}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={blnLockTarget !== null}
        onClose={() => setBlnLockTarget(null)}
        maxWidth="sm"
        fullWidth
        aria-labelledby="payroll-lock-confirm-title"
        controlId="payroll.run-detail.lock-confirm.dialog"
      >
        <DialogTitle id="payroll-lock-confirm-title" sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          {blnLockTarget ? <LockRoundedIcon color="primary" /> : <LockOpenRoundedIcon color="primary" />}
          {blnLockTarget ? t("lock_confirm_title", "Lock Payroll?") : t("unlock_confirm_title", "Unlock Payroll?")}
        </DialogTitle>
        <DialogContent>
          <Typography sx={{ whiteSpace: "pre-line", mb: 2 }}>
            {blnLockTarget
              ? t("lock_confirm_message", "Locking the payroll will prevent further changes and reprocessing.\n\nOnce locked, you can proceed with payroll finalization.")
              : t("unlock_confirm_message_draft", "Unlocking moves the payroll back to Draft so you can make corrections. The results are kept.\n\nValidate and reprocess, then lock it again. Until it is reprocessed, reports leave this run out.")}
          </Typography>
          {blnLockTarget ? <PreLockReview strRunID={strRunID} blnOpen={blnLockTarget === true} t={t} /> : null}
          <Typography sx={{ fontWeight: 700 }}>
            {blnLockTarget
              ? t("lock_confirm_question", "Are you sure you want to lock this payroll?")
              : t("unlock_confirm_question", "Are you sure you want to unlock this payroll?")}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            className={styles.secondaryButton}
            onClick={() => setBlnLockTarget(null)}
            controlId="payroll.run-detail.lock-confirm.cancel.button"
          >
            {tCommon("cancel", "Cancel")}
          </Button>
          <Button
            className={styles.primaryButton}
            onClick={() => blnLockTarget !== null && void saveLockState(blnLockTarget)}
            disabled={blnSaving}
            controlId="payroll.run-detail.lock-confirm.submit.button"
          >
            {blnLockTarget ? t("lock_confirm_submit", "Yes, Lock") : t("unlock_confirm_submit", "Yes, Unlock")}
          </Button>
        </DialogActions>
      </Dialog>
      <TdsCarryForwardDialog
        strRunID={strRunID}
        objReview={objTdsCarryForward}
        onCancel={() => setObjTdsCarryForward(null)}
        onConfirmed={() => {
          setObjTdsCarryForward(null);
          setBlnReadinessDialogOpen(true);
        }}
        t={t}
      />
      {objRun ? (
        <ProcessRunDialog
          objRun={objRun}
          blnOpen={blnProcessDialogOpen}
          blnBusy={blnSaving}
          onCancel={() => setBlnProcessDialogOpen(false)}
          onProcess={() => void processRun()}
          t={t}
        />
      ) : null}
      {objRun ? (
        <ValidateRunDialog
          objRun={objRun}
          blnOpen={blnReadinessDialogOpen}
          blnBusy={blnSaving}
          blnCheckInputs={["DRAFT", "VALIDATED"].includes(objRun.strRunStatus) && objRun.strRunTypeCode !== "VARIABLE_PAY"}
          onCancel={() => setBlnReadinessDialogOpen(false)}
          onValidate={(blnConfirmReadiness) => void confirmReadinessAndValidate(blnConfirmReadiness)}
          onViewPayrollInputs={() => {
            setBlnReadinessDialogOpen(false);
            goToPayrollInputs();
          }}
          t={t}
        />
      ) : null}
      <FetchAttendanceResultDialog
        objResult={objFetchResult}
        onClose={() => setObjFetchResult(null)}
        onViewBlocked={() => {
          setObjFetchResult(null);
          viewBlockedAttendanceEmployees();
        }}
        onViewPayrollInputs={() => {
          setObjFetchResult(null);
          goToPayrollInputs();
        }}
        t={t}
      />
      <PayrollJobResultDialog
        objResult={objJobResult}
        onClose={objJobResult?.objActionLabels ? () => setObjJobResult(null) : closeJobResult}
        onConfirm={() => {
          closeJobResult();
          if (objJobResult?.objSuccess) {
            openTabSection("review", "payroll-run-review-results");
          }
        }}
      />
      <PayrollJobProgressDialog
        objJob={objJobProgress}
        strTitle={
          objJobProgress?.strKind === "reprocess"
            ? t("reprocessing_payroll", "Reprocessing payroll...")
            : objJobProgress?.strKind === "validate"
              ? t("validating_payroll", "Validating payroll...")
              : objJobProgress?.strKind === "payslips"
                ? t("saving_finalized_payslips", "Finalizing - saving payslips...")
                : t("processing_payroll", "Processing payroll...")
        }
        strFallbackPhaseLabel={t("job_starting", "Starting")}
        strEmployeesLabel={t("job_employees", "employees")}
        fnTranslate={t}
      />
      <BlockingLoader
        blnOpen={(blnSaving && !objJobProgress) || blnPayslipLoading || blnResultLinesLoading}
        strLabel={strActionLoaderLabel || tCommon("processing", "Processing...")}
      />
    </Box>
  );
}
