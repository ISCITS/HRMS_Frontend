"use client";

import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import CurrencyRupeeRoundedIcon from "@mui/icons-material/CurrencyRupeeRounded";
import DescriptionRoundedIcon from "@mui/icons-material/DescriptionRounded";
import EditNoteRoundedIcon from "@mui/icons-material/EditNoteRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import GroupRoundedIcon from "@mui/icons-material/GroupRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import LockOpenRoundedIcon from "@mui/icons-material/LockOpenRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import PaidRoundedIcon from "@mui/icons-material/PaidRounded";
import PauseCircleOutlineRoundedIcon from "@mui/icons-material/PauseCircleOutlineRounded";
import PlayCircleOutlineRoundedIcon from "@mui/icons-material/PlayCircleOutlineRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import RestartAltRoundedIcon from "@mui/icons-material/RestartAltRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import SummarizeRoundedIcon from "@mui/icons-material/SummarizeRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import WalletRoundedIcon from "@mui/icons-material/WalletRounded";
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
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import { type InputHTMLAttributes, type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { readListState, usePersistedListState } from "@/Common/utils/listState";
import { usePathname, useRouter } from "next/navigation";

import PageNotices from "@/Common/components/PageNotices";
import { DetailPageHeader, onSearchEnter } from "@/components/master/MasterListUi";
import BlockingLoader from "@/components/shared/BlockingLoader";
import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import masterStyles from "@/components/master/MasterScreen.module.css";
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
import PayrollRunImportActionsPanel, { hasAnyRunImportPermission } from "@/features/payroll/components/PayrollRunImportActionsPanel";
import PayslipHtmlPreview from "@/features/payroll/components/PayslipHtmlPreview";
import { usePayslipViewChooser } from "@/features/payroll/components/PayslipViewChooser";
import ResultLinesTable from "@/features/payroll/components/ResultLinesTable";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { payrollResultService } from "@/features/payroll/services/payrollResultService";
import { payslipService, type PayslipDocumentView, type PayslipView } from "@/features/payroll/services/payslipService";
import { getPayslipSwitchView, getPayslipTabRequestView } from "@/features/payroll/utils/payslipViewChoice";
import { shouldShowArrearsTab } from "@/features/payroll/utils/runArrearsTab";
import { payrollRunService } from "@/features/payroll/services/payrollRunService";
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
// Payslips need no step of their own: until Finalize every payslip is built from the latest
// results whenever it is opened, and Finalize saves the official copies.
const lstWorkflowStepNames = ["Draft", "Validate", "Process", "Lock", "Finalize"] as const;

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

function getPayrollRunStatusLabel(strStatus: string) {
  const dicLabels: Record<string, string> = {
    DRAFT: "Draft",
    VALIDATED: "Validated",
    PROCESSED: "Processed",
    FINALIZED: "Finalized",
    CANCELLED: "Cancelled",
  };
  return dicLabels[strStatus] ?? strStatus;
}

function getWorkflowSteps(strRunStatus: string, blnIsLocked: boolean) {
  const strCurrentStep =
    strRunStatus === "FINALIZED" || (strRunStatus === "PROCESSED" && blnIsLocked)
      ? "Finalize"
      : strRunStatus === "PROCESSED"
        ? "Lock"
        : strRunStatus === "VALIDATED"
          ? "Process"
          : "Validate";
  return lstWorkflowStepNames.map((strStep) => ({
    strStep,
    blnActive: strStep === strCurrentStep,
  }));
}

function canProcessPayrollRun(objRun: PayrollRunDetailRecord, blnCanProcess: boolean) {
  if (!blnCanProcess) {
    return false;
  }
  if (objRun.strRunStatus === "VALIDATED") {
    return true;
  }
  // A processed run can be reprocessed from this step until it is locked.
  if (objRun.strRunStatus === "PROCESSED" && objRun.blnHasPayrollResults) {
    return !objRun.blnIsLocked;
  }
  return (
    objRun.strRunStatus === "PROCESSED" &&
    (objRun.intProcessedEmployeeCount || objRun.dicSummary.intProcessedCount || 0) <= 0 &&
    (objRun.intFailedEmployeeCount || 0) > 0
  );
}

/** The Process step is called Reprocess once the run has results; it is the only Reprocess button. */
function isReprocessStep(objRun: PayrollRunDetailRecord) {
  return objRun.blnHasPayrollResults && (["DRAFT", "VALIDATED", "PROCESSED"].includes(objRun.strRunStatus) || (objRun.intReprocessCount ?? 0) > 0);
}

function isWorkflowStepEnabled(
  strStep: string,
  objRun: PayrollRunDetailRecord,
  blnSaving: boolean,
  blnPayslipLoading: boolean,
  blnCanValidate: boolean,
  blnCanProcess: boolean,
  blnCanFinalize: boolean,
  blnCanLock: boolean,
) {
  if (blnSaving || objRun.strRunStatus === "CANCELLED") {
    return false;
  }
  switch (strStep) {
    case "Draft":
      return false;
    case "Validate":
      return blnCanValidate && objRun.strRunStatus === "DRAFT";
    case "Process":
      return canProcessPayrollRun(objRun, blnCanProcess);
    case "Lock":
      // A Finalized run stays locked (Reopen unlocks it).
      return blnCanLock && objRun.strRunStatus === "PROCESSED";
    case "Finalize":
      return blnCanFinalize && !blnPayslipLoading && objRun.strRunStatus === "PROCESSED";
    default:
      return false;
  }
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

function StatusPill({ strStatus }: { strStatus: string }) {
  const objTone = ["VALIDATED", "PROCESSED"].includes(strStatus)
    ? getToneStyles("green")
    : strStatus === "CANCELLED"
      ? getToneStyles("red")
      : strStatus === "FINALIZED"
        ? getToneStyles("slate")
        : getToneStyles("blue");

  return (
    <Chip
      label={getPayrollRunStatusLabel(strStatus)}
      size="small"
      sx={{
        background: objTone.soft,
        border: `1px solid ${objTone.border}`,
        color: objTone.text,
        fontWeight: 800,
        height: 24,
        minWidth: 78,
      }}
    />
  );
}

function KpiTile({ objIcon, strLabel, strValue, strTone }: { objIcon: ReactNode; strLabel: string; strValue: string; strTone: Tone }) {
  const objTone = getToneStyles(strTone);
  return (
    <Box sx={{ alignItems: "center", display: "flex", gap: 1, minHeight: 58, minWidth: 0 }}>
      <Box
        sx={{
          alignItems: "center",
          background: objTone.soft,
          borderRadius: "10px",
          color: objTone.text,
          display: "flex",
          flex: "0 0 auto",
          height: 40,
          justifyContent: "center",
          width: 40,
        }}
      >
        {objIcon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ color: "#475569", fontSize: "0.75rem", fontWeight: 700, lineHeight: 1.15, overflow: "hidden", textOverflow: "ellipsis" }}>
          {strLabel}
        </Typography>
        <Typography
          title={strValue}
          sx={{
            color: "#0f172a",
            fontSize: "clamp(0.82rem, 0.78rem + 0.12vw, 0.94rem)",
            fontWeight: 900,
            lineHeight: 1.2,
            mt: 0.35,
            overflow: "hidden",
            overflowWrap: "anywhere",
            textOverflow: "ellipsis",
          }}
        >
          {strValue}
        </Typography>
      </Box>
    </Box>
  );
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

function getWorkflowStepIcon(strStep: string) {
  if (strStep === "Draft") {
    return <TaskAltRoundedIcon sx={{ fontSize: 18 }} />;
  }
  if (strStep === "Validate") {
    return <ShieldOutlinedIcon sx={{ fontSize: 18 }} />;
  }
  if (strStep === "Process") {
    return <PlayArrowRoundedIcon sx={{ fontSize: 18 }} />;
  }
  if (strStep === "Lock") {
    return <LockRoundedIcon sx={{ fontSize: 18 }} />;
  }
  return <TaskAltRoundedIcon sx={{ fontSize: 18 }} />;
}

function getWorkflowButtonSx(strVariant: "complete" | "current" | "available" | "disabled") {
  const objBase = {
    borderRadius: "8px",
    boxShadow: "none",
    fontSize: "0.84rem",
    fontWeight: 800,
    height: 38,
    minWidth: 0,
    px: 1.35,
    whiteSpace: "nowrap",
  } as const;

  if (strVariant === "current") {
    return {
      ...objBase,
      background: "#0B5ED7",
      border: "1px solid #0B5ED7",
      color: "#fff",
      "&:hover": { background: "#084298", borderColor: "#084298" },
      "&.Mui-disabled": { background: "#F1F3F6", borderColor: "#DCE4EF", color: "#9AA5B5" },
    };
  }
  if (strVariant === "complete") {
    return {
      ...objBase,
      background: "#F2FBF6",
      border: "1px solid #9BE1B8",
      color: "#159455",
      "&:hover": { background: "#E8F8EF" },
      "&.Mui-disabled": { background: "#F2FBF6", borderColor: "#9BE1B8", color: "#159455" },
    };
  }
  if (strVariant === "available") {
    return {
      ...objBase,
      background: "#fff",
      border: "1px solid #8FB8F9",
      color: "#0B5ED7",
      "&:hover": { background: "#EEF5FF", borderColor: "#0B5ED7" },
      "&.Mui-disabled": { background: "#F1F3F6", borderColor: "#DCE4EF", color: "#9AA5B5" },
    };
  }
  return {
    ...objBase,
    background: "#F1F3F6",
    border: "1px solid #DCE4EF",
    color: "#9AA5B5",
  };
}

function getWorkflowButtonVariant(strStep: string, objRun: PayrollRunDetailRecord, blnActive: boolean, blnEnabled: boolean) {
  if (objRun.strRunStatus === "CANCELLED") {
    return "disabled";
  }
  if (strStep === "Draft") {
    return "complete";
  }
  if (strStep === "Validate") {
    if (["VALIDATED", "PROCESSED", "FINALIZED"].includes(objRun.strRunStatus)) {
      return "complete";
    }
    return blnEnabled || blnActive ? "current" : "disabled";
  }
  if (strStep === "Process") {
    if (["PROCESSED", "FINALIZED"].includes(objRun.strRunStatus)) {
      // Still clickable (Reprocess) until the run is locked; Lock stays the highlighted next step.
      return blnEnabled ? "available" : "complete";
    }
    return blnEnabled || blnActive ? "current" : "disabled";
  }
  if (strStep === "Lock") {
    if (objRun.strRunStatus === "FINALIZED" || (objRun.strRunStatus === "PROCESSED" && objRun.blnIsLocked)) {
      return "complete";
    }
    return blnEnabled || blnActive ? "current" : "disabled";
  }
  if (strStep === "Finalize") {
    if (objRun.strRunStatus === "FINALIZED") {
      return "complete";
    }
    if (blnActive) {
      return "current";
    }
    // Not locked yet: Lock is the current step, so Finalize is not highlighted (a click explains it).
    return blnEnabled ? "available" : "disabled";
  }
  return blnEnabled ? "available" : "disabled";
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
  const [blnReviewHintDismissed, setBlnReviewHintDismissed] = useState(false);
  const [blnIsLocked, setBlnIsLocked] = useState(false);
  const [objValidationSummary, setObjValidationSummary] = useState<PayrollValidationSummary | null>(null);
  // Validation warnings/blockings are only meaningful until the run is processed (processing
  // already passed them). Once Processed/Finalized they are hidden, unless the user just ran
  // Validate again on this page.
  const [blnValidationJustRun, setBlnValidationJustRun] = useState(false);
  const [blnShowAllValidations, setBlnShowAllValidations] = useState(false);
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
  const [strPayslipView, setStrPayslipView] = useState<PayslipDocumentView>("monthly");
  const { choosePayslipView, blnCanSwitchView: blnCanSwitchPayslipView, objPayslipViewChooser } = usePayslipViewChooser();
  const [objPreviewPayslipRow, setObjPreviewPayslipRow] = useState<PayslipRunListRecord | null>(null);
  const [blnReprocessDialogOpen, setBlnReprocessDialogOpen] = useState(false);
  const [strReprocessReason, setStrReprocessReason] = useState("");
  const [blnReopenDialogOpen, setBlnReopenDialogOpen] = useState(false);
  const [strReopenReason, setStrReopenReason] = useState("");
  const [blnCancelDialogOpen, setBlnCancelDialogOpen] = useState(false);
  const [objActionsAnchor, setObjActionsAnchor] = useState<null | HTMLElement>(null);
  const [objAttendanceValidationResult, setObjAttendanceValidationResult] = useState<AttendanceValidateRunResult | null>(null);
  const [blnAttendanceBlockedFilterActive, setBlnAttendanceBlockedFilterActive] = useState(false);
  const [strActiveTab, setStrActiveTab] = usePersistedListState<"run" | "valid" | "arrears" | "review" | "payslips" | "variablePay" | "declaration" | "actions">(`${strListStateKey}.tab`, "run");
  // A tab restored on return wins over the run type's default landing tab.
  const refTabRestored = useRef(readListState(`${strListStateKey}.tab`) !== undefined);
  const [dicArrearSummary, setDicArrearSummary] = useState<{ intEmployeeCount: number; blnReviewPending: boolean }>({ intEmployeeCount: 0, blnReviewPending: false });
  const refDefaultedTabForRunID = useRef<number | null>(null);
  const [lstRunResults, setLstRunResults] = useState<PayrollResultListRecord[]>([]);
  // Salary payment hold (Review Results tab): held employees keep their calculated result but get
  // no payslip and are left out of the salary register and bank file until released.
  const [objPaymentHoldSummary, setObjPaymentHoldSummary] = useState<PayrollRunPaymentHoldSummary | null>(null);
  const [strPaymentHoldFilter, setStrPaymentHoldFilter] = usePersistedListState<PaymentHoldFilter>(`${strListStateKey}.paymentHoldFilterApplied`, "all");
  const [strPaymentHoldFilterDraft, setStrPaymentHoldFilterDraft] = usePersistedListState<PaymentHoldFilter>(`${strListStateKey}.paymentHoldFilterDraft`, "all");
  const [setSelectedHoldEmployeeIDs, setSetSelectedHoldEmployeeIDs] = useState<Set<number>>(new Set());
  const [objHoldDialog, setObjHoldDialog] = useState<{ strMode: "hold" | "release"; lstEmployeeIDs: number[] } | null>(null);
  const [strHoldDialogText, setStrHoldDialogText] = useState("");
  const [strHoldDialogError, setStrHoldDialogError] = useState("");
  const [lstVariablePayValidationIssues, setLstVariablePayValidationIssues] = useState<PayrollValidationResultRecord[]>([]);
  const [objResultLinesRecord, setObjResultLinesRecord] = useState<PayrollResultDetailRecord | null>(null);
  const [blnResultLinesLoading, setBlnResultLinesLoading] = useState(false);
  const blnCanView = canViewAny() || canDoAny("list");
  // Each run action has its own user right; the server sends the same answer it enforces. Kept
  // apart from objRun, which the action responses (without these) replace.
  const [dicPermissions, setDicPermissions] = useState<PayrollRunPermissions | null>(null);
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
    // The Validation Summary tab is hidden once a run is processed (see blnHideValidationIssues).
    if (
      strActiveTab === "valid" &&
      objRun &&
      ["PROCESSED", "FINALIZED"].includes(objRun.strRunStatus) &&
      !blnValidationJustRun
    ) {
      setStrActiveTab("run");
    }
  }, [strActiveTab, objRun, blnValidationJustRun, setStrActiveTab]);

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
        // Unlock moved the run to Draft: the earlier validation/process figures no longer apply.
        setObjValidationSummary(null);
        setObjProcessSummary(null);
        setBlnValidationJustRun(false);
        await loadRun(false);
      }
      setObjJobResult({
        strSeverity: "success",
        strTitle: dicRun.blnIsLocked
          ? t("lock_success_title", "Payroll Locked Successfully")
          : t("unlock_success_title", "Payroll Unlocked Successfully"),
        strMessage: dicRun.blnIsLocked
          ? t("lock_success_message", "Payroll has been locked successfully.\n\nYou can now proceed with payroll finalization.")
          : t("unlock_success_message", "Payroll has been unlocked successfully.\n\nYou can now make the necessary corrections, validate and reprocess the payroll."),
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
      // Arrear automation: arrears for this month already paid in later runs.
      const lstArrearWarnings = dicRun.lstArrearWarnings ?? [];
      setStrSuccess(
        [t("reopen_complete", "Payroll run reopened successfully."), ...lstArrearWarnings].join(" ")
      );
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

  async function validateRun() {
    if (!blnCanValidate) {
      return;
    }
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
      if (dicAttendanceResult.intAppliedCount === 0 && dicAttendanceResult.intBlockedCount > 0) {
        setStrError(
          t(
            "fetch_attendance_blocked",
            `${dicAttendanceResult.intBlockedCount} employee(s) have blocking attendance issues - open View Attendance & Leave Inputs to resolve them.`,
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
    if (!blnCanEdit) {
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
      setStrSuccess(t("finalize_payslips_saved", `Payroll run finalized. ${dicGenerated.intGeneratedCount} payslips saved as the official copy.`));
    } else if (strKind === "validate") {
      setBlnValidationJustRun(true);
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
            "validation_failed_message",
            "Some issues need to be resolved before payroll can be processed.\n\nPlease review the Validation Summary, make the necessary corrections and validate again.",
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
      const blnHasPayrollResults = (dicReloadedRun ?? objRun)?.blnHasPayrollResults;
      setObjJobResult({
        strSeverity: "success",
        strTitle: t("validation_success_title", "Payroll Validation Successful"),
        strMessage: blnHasPayrollResults
          ? t("validation_success_reprocess_message", "Payroll validation has been completed successfully.\n\nYou can now proceed with payroll reprocessing.")
          : t("validation_success_process_message", "Payroll validation has been completed successfully.\n\nYou can now proceed with payroll processing."),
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

  async function processRun() {
    if (!(objRun?.blnHasPayrollResults ? blnCanReprocess : blnCanProcess)) {
      return;
    }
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
        t("reprocess_locked_message", "Reprocess is not allowed while the payroll run is locked. Unlock the payroll run first; it moves back to Draft so you can validate and reprocess it."),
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
        t("finalize_lock_required_message", "A payroll run must be locked before it can be finalized. Check the results, click Lock, then Finalize."),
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
        setStrSuccess(t("finalize_complete", "Payroll run finalized."));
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

  function goToAttendanceLeaveInputs() {
    handleCloseActions();
    objRouter.push(`/payroll/attendance-leave-inputs?runId=${strRunID}`);
  }

  function goToPayrollInputs() {
    handleCloseActions();
    objRouter.push(`/payroll/inputs?runId=${objRun?.intID ?? ""}`);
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

  // Prior-month tax history gaps are expected (the engine estimates them) - never listed here, even
  // when older saved validation rows still carry them.
  const setHiddenValidationCodes = new Set(["TAX_YTD_INCOMPLETE_FOR_JOINING_DATE"]);
  const blnHideValidationIssues =
    ["PROCESSED", "FINALIZED"].includes(objRun.strRunStatus) && !blnValidationJustRun;
  const lstAllValidationRows = (blnHideValidationIssues ? [] : [
    ...(objValidationSummary?.lstIssues ?? objRun.lstValidationResults),
    ...(objRun.strRunTypeCode === "VARIABLE_PAY" ? lstVariablePayValidationIssues : []),
  ]).filter((dicIssue) => !setHiddenValidationCodes.has(dicIssue.strValidationCode));
  const setAttendanceBlockingCodes = new Set(["PAY_ATT_MISSING_DAY", "PAY_ATT_NO_POLICY", "PAY_ATT_BLOCKING_EXCEPTION"]);
  // Warnings that can change what an employee is paid (or how it is paid) - everything else
  // (payslip-section gaps, override/proration notices, info rows, ...) is hidden by default.
  const setImportantWarningCodes = new Set([
    "MISSING_STATUTORY_PROFILE",
    "STATUTORY_APPLICABLE_BUT_RULE_DISABLED",
    "MISSING_TAX_PROFILE",
    "MISSING_BANK_ACCOUNT",
    "FLEXI_ALLOCATION_MISSING",
    "REIMBURSEMENT_PENDING_PUSH",
    "PAY_ATT_PENDING_REG",
    "PAY_ARREAR_PENDING",
    "PAY_DAYS_NEGATIVE",
    "PAY_DAYS_EXCEED_PERIOD",
    "PAY_DAYS_EXCEED_JOINING",
  ]);
  const fnIsKeyIssue = (dicIssue: PayrollValidationResultRecord) =>
    dicIssue.blnIsBlocking || (dicIssue.strSeverity !== "INFO" && setImportantWarningCodes.has(dicIssue.strValidationCode));
  const lstScopedValidationRows = blnAttendanceBlockedFilterActive
    ? lstAllValidationRows.filter(
        (dicIssue) => dicIssue.blnIsBlocking && setAttendanceBlockingCodes.has(dicIssue.strValidationCode),
      )
    : lstAllValidationRows;
  const lstValidationRows = blnShowAllValidations ? lstScopedValidationRows : lstScopedValidationRows.filter(fnIsKeyIssue);
  const intHiddenValidationCount = lstScopedValidationRows.length - lstScopedValidationRows.filter(fnIsKeyIssue).length;
  const intBlockingCount = lstValidationRows.filter((dicIssue) => dicIssue.blnIsBlocking).length;
  const intWarningCount = lstValidationRows.filter((dicIssue) => !dicIssue.blnIsBlocking).length;
  const strScopeLabel = objRun.strScopeType === "SelectedEmployee"
    ? (objRun.strScopedEmployeeName
        ? `${objRun.strScopedEmployeeName}${objRun.strScopedEmployeeCode ? ` (${objRun.strScopedEmployeeCode})` : ""}`
        : `${t("scope_selected_employee", "Selected Employees")} #${objRun.intScopedEmployeeID ?? "-"}`)
    : objRun.strScopeType === "AllocationEntity"
      ? `${t("scope_entity", "Entity")}: ${objRun.strScopedAllocationEntityName ?? `#${objRun.intScopedAllocationEntityID ?? "-"}`}`
      : (objRun.strPayrollGroupName ?? t("scope_payroll_group", "Payroll Group"));
  // Actions tab: imports into this run (Payable Days, TDS, Loans, Arrears), each by its own right.
  const blnShowActionsTab = hasAnyRunImportPermission(dicPermissions, blnCanReprocess);
  const lstWorkflowSteps = getWorkflowSteps(objRun.strRunStatus, blnIsLocked);
  const blnShowReviewResults = ["PROCESSED", "FINALIZED"].includes(objRun.strRunStatus);
  // Arrears get their own step between Run Summary and Review Results (salary runs only).
  const blnShowArrearsTab = shouldShowArrearsTab(objRun.strRunStatus, objRun.strRunTypeCode);
  const blnShowPayslipsTab = blnShowReviewResults && objRun.strRunTypeCode !== "VARIABLE_PAY";

  const objCardSx = {
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: "12px",
    boxShadow: "0 8px 24px rgba(15, 23, 42, 0.04)",
  };

  const lstRunDetailItems = [
    { strLabel: t("payroll_month", "Payroll Month"), strValue: formatMonth(objRun.dtPayrollMonth), objIcon: <CalendarMonthRoundedIcon sx={{ fontSize: 16 }} />, strTone: "blue" as Tone },
    { strLabel: t("run_scope", "Payroll Group / Scope"), strValue: strScopeLabel, objIcon: <GroupRoundedIcon sx={{ fontSize: 16 }} />, strTone: "blue" as Tone },
    { strLabel: t("employees_in_run", "Employees in Run"), strValue: String(objRun.intEmployeeCount || objRun.dicSummary.intInputCount), objIcon: <TaskAltRoundedIcon sx={{ fontSize: 16 }} />, strTone: "green" as Tone },
    { strLabel: t("total_lwp", "Total LWP Days"), strValue: String(objRun.dicSummary.decTotalLwpDays ?? 0), objIcon: <CalendarMonthRoundedIcon sx={{ fontSize: 16 }} />, strTone: "amber" as Tone },
    { strLabel: t("total_lop", "Total LOP Days"), strValue: String(objRun.dicSummary.decTotalLopDays ?? 0), objIcon: <CalendarMonthRoundedIcon sx={{ fontSize: 16 }} />, strTone: "amber" as Tone },
  ];
  const lstPayrollTotalTiles = [
    { strLabel: t("gross_pay", "Gross Pay"), strValue: formatCurrency(objRun.decGrossPayTotal), objIcon: <PaidRoundedIcon sx={{ fontSize: 18 }} />, strTone: "blue" as Tone },
    { strLabel: t("deduction_total", "Employee Deductions"), strValue: formatCurrency(objRun.decDeductionTotal), objIcon: <WalletRoundedIcon sx={{ fontSize: 18 }} />, strTone: "red" as Tone },
    { strLabel: t("tax_total", "Tax"), strValue: formatCurrency(objRun.decTaxTotal), objIcon: <SummarizeRoundedIcon sx={{ fontSize: 18 }} />, strTone: "amber" as Tone },
    { strLabel: t("employer_contribution_total", "Employer Contributions"), strValue: formatCurrency(objRun.decEmployerContributionTotal), objIcon: <WalletRoundedIcon sx={{ fontSize: 18 }} />, strTone: "slate" as Tone },
  ];
  // Before Finalize every payslip is current by construction (built when opened); after it, the
  // count is how many official copies are saved.
  const blnRunFinalized = objRun.strRunStatus === "FINALIZED";
  const intGeneratedPayslipCount = blnRunFinalized
    ? lstPayslips.filter((dicPayslip) => dicPayslip.blnGenerated).length
    : lstPayslips.length;
  const intPayslipProgressPercent = lstPayslips.length ? Math.round((intGeneratedPayslipCount / lstPayslips.length) * 100) : 0;
  const objSummaryPanelSx = { border: "1px solid #DCE4EF", borderRadius: "10px", minWidth: 0, p: 1.25 };
  const objSummaryPanelTitleSx = { color: "#64748b", fontSize: "0.72rem", fontWeight: 800, letterSpacing: "0.04em", mb: 0.5, textTransform: "uppercase" };

  function applyPayslipSearch() {
    setStrPayslipSearch(strPayslipSearchDraft);
  }
  function clearPayslipSearch() {
    setStrPayslipSearchDraft("");
    setStrPayslipSearch("");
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
          color: "#334155", cursor: "pointer", fontSize: "inherit", fontWeight: 500,
          textAlign: "left", textUnderlineOffset: "3px", userSelect: "text", WebkitUserSelect: "text",
          "&:hover": { color: "#0066df", textDecoration: "underline" },
          "&:focus-visible": { outline: "2px solid #0066df", outlineOffset: 3 },
        }}
      >
        {dicPayslip.strEmployeeName}
      </Link>
    ),
    strEmployeeNameSortValue: dicPayslip.strEmployeeName,
    strEmployeeCode: dicPayslip.strEmployeeCode,
    strPayslipNumber: dicPayslip.strPayslipNumber || "-",
    decNetPay: formatCurrency(dicPayslip.decNetPay),
    decNetPaySortValue: Number(dicPayslip.decNetPay ?? 0),
    strPayslipStatus: (
      <Chip
        label={dicPayslip.strPayslipStatus}
        size="small"
        sx={dicPayslip.blnGenerated
          ? { background: "#ecfdf5", border: "1px solid #bbf7d0", color: "#15803d", fontWeight: 800, height: 22 }
          : { background: "#f1f5f9", border: "1px solid #cbd5e1", color: "#475569", fontWeight: 800, height: 22 }}
      />
    ),
    strPayslipStatusSortValue: dicPayslip.strPayslipStatus,
    dtGeneratedOn: formatDateTime(dicPayslip.dtGeneratedOn),
    dtGeneratedOnSortValue: dicPayslip.dtGeneratedOn ? new Date(dicPayslip.dtGeneratedOn).getTime() : 0,
  }));

  const lstPayslipColumns: CommonTableColumn<(typeof lstPayslipRows)[number]>[] = [
    { field: "strEmployeeName", headerName: t("employee_name", "Employee Name"), width: 220, sortAccessor: (dicRow) => dicRow.strEmployeeNameSortValue },
    { field: "strEmployeeCode", headerName: t("employee_code", "Employee Code"), width: 130 },
    { field: "strPayslipNumber", headerName: t("payslip_no", "Payslip No."), width: 240 },
    { field: "decNetPay", headerName: t("net_pay", "Net Pay"), align: "right", width: 140, sortAccessor: (dicRow) => dicRow.decNetPaySortValue },
    { field: "strPayslipStatus", headerName: t("status", "Status"), width: 120, sortAccessor: (dicRow) => dicRow.strPayslipStatusSortValue },
    { field: "dtGeneratedOn", headerName: t("generated_on", "Generated On"), width: 170, sortAccessor: (dicRow) => dicRow.dtGeneratedOnSortValue },
  ];

  const lstValidationTableRows = lstValidationRows.map((dicIssue, intIndex) => {
    const strSeverity = dicIssue.strSeverity ?? (dicIssue.blnIsBlocking ? "BLOCKING" : "WARNING");
    const dicSeverityTone =
      strSeverity === "BLOCKING"
        ? { background: "#fef2f2", border: "#fecaca", color: "#dc2626", label: t("blocking", "Blocking") }
        : strSeverity === "INFO"
          ? { background: "#eff6ff", border: "#bfdbfe", color: "#1d4ed8", label: t("info", "Info") }
          : { background: "#fff7ed", border: "#fed7aa", color: "#ea580c", label: t("warning", "Warning") };
    return {
      id: `${dicIssue.strValidationCode}-${dicIssue.intEmployeeID ?? "run"}-${intIndex}`,
      strLevel: (
        <Chip
          label={dicSeverityTone.label}
          size="small"
          sx={{ background: dicSeverityTone.background, border: `1px solid ${dicSeverityTone.border}`, color: dicSeverityTone.color, fontWeight: 800, height: 22 }}
        />
      ),
      strLevelSortValue: strSeverity,
      strCategory: (
        <Tooltip title={dicIssue.strValidationCode} arrow>
          <span>{dicIssue.strCategory ?? t("category_general", "General")}</span>
        </Tooltip>
      ),
      strEmployee:
        dicIssue.strEmployeeName || dicIssue.strEmployeeCode
          ? `${dicIssue.strEmployeeName || dicIssue.strEmployeeCode}${dicIssue.strEmployeeCode ? ` (${dicIssue.strEmployeeCode})` : ""}`
          : dicIssue.intEmployeeID ?? "-",
      strMessage: (
        <Tooltip title={dicIssue.strValidationMessage} arrow>
          <span>{dicIssue.strValidationMessage}</span>
        </Tooltip>
      ),
      strFix:
        dicIssue.objNavigationTarget?.strEntityName === "tblemployee_payroll_input" ? (
          <Button
            size="small"
            onClick={() => objRouter.push(`/payroll/inputs?runId=${objRun?.intID ?? ""}${dicIssue.intEmployeeID ? `&employeeId=${dicIssue.intEmployeeID}` : ""}`)}
            controlId="payroll.run-detail.validation.fix-link.button"
            data-row-key={`${dicIssue.strValidationCode}-${dicIssue.intEmployeeID ?? "run"}-${intIndex}`}
            sx={{ minWidth: 0, fontSize: "0.76rem", fontWeight: 800 }}
          >
            {t("fix", "Fix")}
          </Button>
        ) : dicIssue.objNavigationTarget?.strEntityName === "tblemployee_tax_ytd" ? (
          <Button
            size="small"
            onClick={() =>
              objRouter.push(
                `/payroll/employee-monthly-tax?${dicIssue.intEmployeeID ? `employeeId=${dicIssue.intEmployeeID}&` : ""}financialYearCode=${objValidationSummary?.strFinancialYearCode ?? ""}`,
              )
            }
            controlId="payroll.run-detail.validation.fix-link.button"
            data-row-key={`${dicIssue.strValidationCode}-${dicIssue.intEmployeeID ?? "run"}-${intIndex}`}
            sx={{ minWidth: 0, fontSize: "0.76rem", fontWeight: 800 }}
          >
            {t("fix", "Fix")}
          </Button>
        ) : dicIssue.objNavigationTarget?.strEntityName === "variable_pay_tab" ? (
          <Button
            size="small"
            onClick={() => setStrActiveTab("variablePay")}
            controlId="payroll.run-detail.validation.fix-link.button"
            data-row-key={`${dicIssue.strValidationCode}-${dicIssue.intEmployeeID ?? "run"}-${intIndex}`}
            sx={{ minWidth: 0, fontSize: "0.76rem", fontWeight: 800 }}
          >
            {t("fix", "Fix")}
          </Button>
        ) : (
          "-"
        ),
    };
  });

  const lstValidationTableColumns: CommonTableColumn<(typeof lstValidationTableRows)[number]>[] = [
    { field: "strEmployee", headerName: t("employee", "Employee"), width: 200 },
    { field: "strLevel", headerName: t("level", "Level"), width: 110, sortAccessor: (dicRow) => dicRow.strLevelSortValue },
    { field: "strCategory", headerName: t("category", "Category"), width: 190 },
    { field: "strMessage", headerName: t("message", "Message"), width: 420, sortable: false },
    { field: "strFix", headerName: t("actions", "Actions"), width: 96, sortable: false, exportable: false },
  ];

  function applyReviewResultSearch() {
    setStrReviewResultSearch(strReviewResultSearchDraft);
    setStrPaymentHoldFilter(strPaymentHoldFilterDraft);
  }
  function clearReviewResultSearch() {
    setStrReviewResultSearchDraft("");
    setStrReviewResultSearch("");
    setStrPaymentHoldFilterDraft("all");
    setStrPaymentHoldFilter("all");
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
        <Box
          component="span"
          sx={{
            background: blnHeld ? "#fff7ed" : "#ecfdf5",
            border: `1px solid ${blnHeld ? "#fed7aa" : "#bbf7d0"}`,
            borderRadius: "999px",
            color: blnHeld ? "#c2410c" : "#15803d",
            display: "inline-block",
            fontSize: "0.74rem",
            fontWeight: 800,
            lineHeight: "20px",
            px: 1,
            whiteSpace: "nowrap",
          }}
        >
          {blnHeld
            ? t("payment_on_hold", "On Hold")
            : dicRow.strPaymentHoldStatus === "RELEASED"
              ? t("payment_released", "Released")
              : t("payment_payable", "Payable")}
        </Box>
      );
      return strTooltip ? (
        <Tooltip title={strTooltip} arrow>
          <span>{objBadge}</span>
        </Tooltip>
      ) : objBadge;
    })(),
    strPaymentStatusSortValue: isPaymentHeld(dicRow) ? "1-held" : dicRow.strPaymentHoldStatus === "RELEASED" ? "2-released" : "3-payable",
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
          color: "#334155", cursor: "pointer", fontSize: "inherit", fontWeight: 500,
          textAlign: "left", textUnderlineOffset: "3px", userSelect: "text", WebkitUserSelect: "text",
          "&:hover": { color: "#0066df", textDecoration: "underline" },
          "&:focus-visible": { outline: "2px solid #0066df", outlineOffset: 3 },
        }}
      >
        {dicRow.strEmployeeName}
      </Link>
    ),
    strEmployeeCode: dicRow.strEmployeeCode,
    strRunName: dicRow.strRunName,
    dtPayrollMonth: dicRow.dtPayrollMonth ? formatMonth(dicRow.dtPayrollMonth) : "-",
    dtPayrollMonthSortValue: dicRow.dtPayrollMonth ? new Date(dicRow.dtPayrollMonth).getTime() : 0,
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
    { field: "strEmployeeName", headerName: t("employee_name", "Employee Name"), width: 200, sortAccessor: (dicRow) => dicRow.strEmployeeNameSortValue },
    { field: "strEmployeeCode", headerName: t("employee_code", "Employee Code"), width: 120 },
    { field: "strRunName", headerName: t("payroll_run", "Payroll Run"), width: 180 },
    { field: "dtPayrollMonth", headerName: t("payroll_month", "Payroll Month"), width: 120, sortAccessor: (dicRow) => dicRow.dtPayrollMonthSortValue },
    { field: "decGrossEarningsAmount", headerName: t("gross_earnings", "Gross Earnings"), align: "right", width: 140, sortAccessor: (dicRow) => dicRow.decGrossEarningsAmountSortValue },
    { field: "decEmployeeDeductionTotal", headerName: t("deduction_total", "Employee Deductions"), align: "right", width: 140, sortAccessor: (dicRow) => dicRow.decEmployeeDeductionTotalSortValue },
    { field: "decTaxTotal", headerName: t("tax_total", "Tax"), align: "right", width: 140, sortAccessor: (dicRow) => dicRow.decTaxTotalSortValue },
    { field: "decNetPayAmount", headerName: t("net_pay", "Net Pay"), align: "right", width: 140, sortAccessor: (dicRow) => dicRow.decNetPayAmountSortValue },
    { field: "strPaymentStatus", headerName: t("payment_status", "Payment"), width: 130, sortAccessor: (dicRow) => dicRow.strPaymentStatusSortValue },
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
      <DetailPageHeader
        strSection={t("breadcrumb_section", "Payroll")}
        strListTitle={t("breadcrumb_title", "Payroll Runs")}
        strListHref="/payroll/runs"
        strCurrent={objRun.strRunName}
        objCurrentAdornment={<StatusPill strStatus={objRun.strRunStatus} />}
        lstNotices={[
          strRightsError && !blnRightsErrorDismissed ? { strKey: "rights", strSeverity: "warning", objMessage: strRightsError, fnDismiss: () => setBlnRightsErrorDismissed(true) } : null,
          { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
          { strKey: "success", strSeverity: "success", objMessage: strSuccess, fnDismiss: () => setStrSuccess("") },
          objRun.strRunStatus === "PROCESSED" && objRun.strRunTypeCode !== "VARIABLE_PAY" && !blnReviewHintDismissed
            ? { strKey: "review-hint", strSeverity: "info", objMessage: t("payroll_results_help", "Review processed payroll calculations before generating payslips."), fnDismiss: () => setBlnReviewHintDismissed(true) }
            : null,
        ]}
      >
          <Box sx={{ alignItems: "center", display: "flex", flex: "0 1 auto", gap: 0.75, minWidth: 0, overflowX: "auto", pb: 0.25 }}>
            {lstWorkflowSteps.map((dicStep, intIndex) => {
              const blnReprocessStep = dicStep.strStep === "Process" && isReprocessStep(objRun);
              // The Lock step turns into Unlock while a processed run is locked.
              const blnUnlockStep = dicStep.strStep === "Lock" && blnIsLocked && objRun.strRunStatus === "PROCESSED";
              // Processing a run that already has results needs the Reprocess right, as on the server.
              const blnCanRunProcessStep = objRun.blnHasPayrollResults ? blnCanReprocess : blnCanProcess;
              const blnEnabled = isWorkflowStepEnabled(dicStep.strStep, objRun, blnSaving, blnPayslipLoading, blnCanValidate, blnCanRunProcessStep, blnCanFinalize, blnUnlockStep ? blnCanUnlock : blnCanLock);
              const fnOnClick =
                dicStep.strStep === "Validate"
                  ? validateRun
                  : dicStep.strStep === "Process"
                    ? (blnReprocessStep ? openReprocessDialog : processRun)
                    : dicStep.strStep === "Lock"
                      ? () => setBlnLockTarget(!blnIsLocked)
                      : dicStep.strStep === "Finalize"
                        ? openFinalizeDialog
                        : undefined;
              const strVariant = getWorkflowButtonVariant(dicStep.strStep, objRun, dicStep.blnActive, blnEnabled);
              return (
                <Box key={dicStep.strStep} sx={{ alignItems: "center", display: "flex", gap: 0.75 }}>
                  {intIndex > 0 ? <ChevronRightRoundedIcon sx={{ color: "#0B5ED7", fontSize: 18, flex: "0 0 auto" }} /> : null}
                  <Button
                    startIcon={blnUnlockStep ? <LockOpenRoundedIcon sx={{ fontSize: 18 }} /> : getWorkflowStepIcon(dicStep.strStep)}
                    onClick={fnOnClick}
                    disabled={!fnOnClick || !blnEnabled}
                    sx={getWorkflowButtonSx(strVariant)}
                    controlId={dicStep.strStep === "Lock" ? "payroll.run-detail.locked.button" : `payroll.run-detail.workflow.${dicStep.strStep.toLowerCase().replaceAll(" ", "-")}.button`}
                  >
                    {blnReprocessStep ? t("workflow_reprocess", "Reprocess") : blnUnlockStep ? t("unlock", "Unlock") : t(`workflow_${dicStep.strStep.toLowerCase().replaceAll(" ", "_")}`, dicStep.strStep)}
                  </Button>
                </Box>
              );
            })}
          </Box>

          <Box sx={{ alignItems: "center", display: "flex", flex: "0 0 auto", gap: 0.75 }}>
            <Button
              className={styles.secondaryButton}
              startIcon={<ArrowBackRoundedIcon />}
              onClick={() => objRouter.push("/payroll/runs")}
              sx={{ flex: "0 0 auto", height: 38, minHeight: 38 }}
              controlId="payroll.run-detail.back-to-list.button"
            >
              {t("back_to_list", "Back to List")}
            </Button>
            <IconButton
              onClick={handleOpenActions}
              sx={{ border: "1px solid #8FB8F9", borderRadius: "8px", color: "#0B5ED7", flex: "0 0 auto", height: 38, width: 38 }}
              controlId="payroll.run-detail.actions.menu.button"
              aria-label={t("more_actions", "More actions")}
            >
              <MoreVertRoundedIcon />
            </IconButton>
          </Box>

        <Menu anchorEl={objActionsAnchor} open={Boolean(objActionsAnchor)} onClose={handleCloseActions}>
          <MenuItem onClick={goToPayrollInputs} data-controlid="payroll.run-detail.actions.payroll-inputs.menu-item">
            {t("view_payroll_inputs", "View Payroll Inputs")}
          </MenuItem>
          <MenuItem onClick={goToProcessingHistory} data-controlid="payroll.run-detail.actions.processing-history.menu-item">
            {t("view_processing_history", "View Processing History")}
          </MenuItem>
          {objRun.strRunStatus === "FINALIZED" && blnCanReopen ? (
            <MenuItem onClick={() => { handleCloseActions(); openReopenDialog(); }} data-controlid="payroll.run-detail.actions.reopen.menu-item">
              {t("reopen_run", "Reopen Payroll")}
            </MenuItem>
          ) : null}
        </Menu>
      </DetailPageHeader>

      <Box sx={{ ...objCardSx, borderColor: "#DCE4EF", overflow: "hidden", p: 0 }}>
        <Tabs
          value={
            (strActiveTab === "review" && !blnShowReviewResults) ||
            (strActiveTab === "arrears" && !blnShowArrearsTab) ||
            (strActiveTab === "payslips" && !blnShowPayslipsTab) ||
            (strActiveTab === "valid" && blnHideValidationIssues) ||
            (strActiveTab === "actions" && !blnShowActionsTab)
              ? "run"
              : strActiveTab
          }
          onChange={(_objEvent, strValue) => setStrActiveTab(strValue)}
          variant="scrollable"
          scrollButtons="auto"
          className="app-employee-tabs"
          sx={{ borderBottom: "1px solid #DCE4EF", px: { xs: 1, md: 1.5 } }}
          data-controlid="payroll.run-detail.tabs"
        >
          {objRun.strRunTypeCode === "VARIABLE_PAY" ? (
            <Tab
              value="declaration"
              label={<span className="app-employee-tab-label">{t("declaration_tab", "Declaration")}</span>}
              icon={<EditNoteRoundedIcon sx={{ fontSize: 18 }} />}
              iconPosition="start"
              data-controlid="payroll.run-detail.tab.declaration.button"
            />
          ) : null}
          {objRun.strRunTypeCode === "VARIABLE_PAY" ? (
            <Tab
              value="variablePay"
              label={<span className="app-employee-tab-label">{t("variable_pay_tab", "Variable Pay")}</span>}
              icon={<PaidRoundedIcon sx={{ fontSize: 18 }} />}
              iconPosition="start"
              data-controlid="payroll.run-detail.tab.variable-pay.button"
            />
          ) : null}
          <Tab
            value="run"
            label={<span className="app-employee-tab-label">{t("summary_title", "Run Summary")}</span>}
            icon={<TaskAltRoundedIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            data-controlid="payroll.run-detail.tab.run.button"
          />
          {blnShowArrearsTab ? (
            <Tab
              value="arrears"
              label={
                <Box component="span" className="app-employee-tab-label" sx={{ gap: 0.6 }}>
                  <span>{t("workflow_review_arrears", "Review Arrears")}</span>
                  {dicArrearSummary.intEmployeeCount ? (
                    <Box
                      component="span"
                      title={dicArrearSummary.blnReviewPending ? t("arrears_review_pending", "Arrears not yet marked reviewed") : undefined}
                      sx={{
                        background: dicArrearSummary.blnReviewPending ? "#fff7ed" : "#eff6ff",
                        borderRadius: "999px",
                        color: dicArrearSummary.blnReviewPending ? "#c2410c" : "#1d4ed8",
                        fontSize: "0.68rem",
                        fontWeight: 800,
                        px: 0.9,
                        py: 0.15,
                      }}
                    >
                      {dicArrearSummary.intEmployeeCount}
                    </Box>
                  ) : null}
                </Box>
              }
              icon={<CurrencyRupeeRoundedIcon sx={{ fontSize: 18 }} />}
              iconPosition="start"
              data-controlid="payroll.run-detail.tab.arrears.button"
            />
          ) : null}
          {blnShowReviewResults ? (
            <Tab
              value="review"
              label={
                <Box component="span" className="app-employee-tab-label" sx={{ gap: 0.6 }}>
                  <span>{t("workflow_review_results", "Review Results")}</span>
                  {lstRunResults.length ? (
                    <Box
                      component="span"
                      sx={{ background: "#eff6ff", borderRadius: "999px", color: "#1d4ed8", fontSize: "0.68rem", fontWeight: 800, px: 0.9, py: 0.15 }}
                    >
                      {lstRunResults.length}
                    </Box>
                  ) : null}
                  {dicPaymentHoldTotals.intHeldCount ? (
                    <Box
                      component="span"
                      title={t("payment_on_hold_badge", "Salary payments on hold")}
                      sx={{ background: "#fff7ed", borderRadius: "999px", color: "#c2410c", fontSize: "0.68rem", fontWeight: 800, px: 0.9, py: 0.15 }}
                    >
                      {t("payment_on_hold", "On Hold")} {dicPaymentHoldTotals.intHeldCount}
                    </Box>
                  ) : null}
                </Box>
              }
              icon={<ReceiptLongRoundedIcon sx={{ fontSize: 18 }} />}
              iconPosition="start"
              data-controlid="payroll.run-detail.tab.review.button"
            />
          ) : null}
          {blnShowPayslipsTab ? (
            <Tab
              value="payslips"
              label={
                <Box component="span" className="app-employee-tab-label" sx={{ gap: 0.6 }}>
                  <span>{t("payslip_panel", "Payslips")}</span>
                  {lstPayslips.length ? (
                    <Box
                      component="span"
                      sx={{ background: "#ecfdf5", borderRadius: "999px", color: "#15803d", fontSize: "0.68rem", fontWeight: 800, px: 0.9, py: 0.15 }}
                    >
                      {intGeneratedPayslipCount}/{lstPayslips.length}
                    </Box>
                  ) : null}
                </Box>
              }
              icon={<DescriptionRoundedIcon sx={{ fontSize: 18 }} />}
              iconPosition="start"
              data-controlid="payroll.run-detail.tab.payslips.button"
            />
          ) : null}
          {!blnHideValidationIssues ? (
          <Tab
            value="valid"
            label={
              <Box component="span" className="app-employee-tab-label" sx={{ gap: 0.6 }}>
                <span>{t("validation_summary", "Validation Summary")}</span>
                {lstAllValidationRows.filter(fnIsKeyIssue).length ? (
                  <Box
                    component="span"
                    sx={{ background: "#fef2f2", borderRadius: "999px", color: "#dc2626", fontSize: "0.68rem", fontWeight: 800, px: 0.9, py: 0.15 }}
                  >
                    {lstAllValidationRows.filter(fnIsKeyIssue).length}
                  </Box>
                ) : null}
              </Box>
            }
            icon={<SummarizeRoundedIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            data-controlid="payroll.run-detail.tab.valid.button"
          />
          ) : null}
          {blnShowActionsTab ? (
            <Tab
              value="actions"
              label={<span className="app-employee-tab-label">{t("actions_tab", "Actions")}</span>}
              icon={<UploadFileRoundedIcon sx={{ fontSize: 18 }} />}
              iconPosition="start"
              data-controlid="payroll.run-detail.tab.actions.button"
            />
          ) : null}
        </Tabs>

        <Box sx={{ p: { xs: 1.1, md: 1.35 } }}>
        {strActiveTab === "run" ? (
        <>
        <Box id="payroll-run-summary" sx={{ ...objCardSx, scrollMarginTop: 88, minWidth: 0, p: 1.25 }}>
          <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1, justifyContent: "space-between", mb: 1.25 }}>
            <Typography sx={{ alignItems: "center", display: "flex", fontSize: "1rem", fontWeight: 900, gap: 0.75 }}>
              <TaskAltRoundedIcon sx={{ color: "#2563eb", fontSize: 20 }} />
              {t("summary_title", "Run Summary")}
            </Typography>
            <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 0.75 }}>
              {objRun.strRunTypeCode !== "VARIABLE_PAY" ? (
                <>
                  <Button
                    className={styles.secondaryButton}
                    onClick={goToAttendanceLeaveInputs}
                    startIcon={<ShieldOutlinedIcon sx={{ fontSize: 16 }} />}
                    sx={{ height: 32, minHeight: 32 }}
                    controlId="payroll.run-detail.open-attendance-leave-inputs.button"
                  >
                    {tAttendance("ATTENDANCE_OPEN_SCREEN_BUTTON_SHORT", "Attendance Inputs")}
                  </Button>
                  {blnCanEdit ? (
                    <Tooltip title={t("fetch_attendance_tooltip", "Pull approved attendance & leave data into this payroll run's inputs. Skip this if you want to process payroll from manual inputs only.")}>
                      <span>
                        <Button
                          className={styles.secondaryButton}
                          onClick={fetchAttendanceInPayroll}
                          startIcon={<RestartAltRoundedIcon sx={{ fontSize: 16 }} />}
                          disabled={blnSaving}
                          sx={{ height: 32, minHeight: 32 }}
                          controlId="payroll.run-detail.fetch-in-payroll.button"
                        >
                          {tAttendance("ATTENDANCE_FETCH_IN_PAYROLL_BUTTON", "Fetch in Payroll")}
                        </Button>
                      </span>
                    </Tooltip>
                  ) : null}
                </>
              ) : null}
              {objRun.strRunTypeCode === "VARIABLE_PAY" ? (
                <>
                  <Button
                    className={styles.secondaryButton}
                    onClick={() => setStrActiveTab("variablePay")}
                    startIcon={<PaidRoundedIcon sx={{ fontSize: 16 }} />}
                    sx={{ height: 32, minHeight: 32 }}
                    controlId="payroll.run-detail.open-variable-pay-inputs.button"
                  >
                    {t("variable_pay_inputs_button", "Variable Pay Inputs")}
                  </Button>
                  {blnCanEdit ? (
                    <Tooltip title={t("fetch_variable_pay_tooltip", "Pull APPROVED Variable Pay transactions into this payroll run's inputs. Idempotent - safe to run again.")}>
                      <span>
                        <Button
                          className={styles.secondaryButton}
                          onClick={fetchVariablePayInPayroll}
                          startIcon={<RestartAltRoundedIcon sx={{ fontSize: 16 }} />}
                          disabled={blnSaving}
                          sx={{ height: 32, minHeight: 32 }}
                          controlId="payroll.run-detail.fetch-variable-pay.button"
                        >
                          {t("fetch_variable_pay_button", "Fetch Variable Pay")}
                        </Button>
                      </span>
                    </Tooltip>
                  ) : null}
                </>
              ) : null}
            </Box>
          </Box>
          <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1fr) minmax(0, 2fr)" } }}>
            <Box sx={objSummaryPanelSx} data-controlid="payroll.run-detail.summary.details">
              <Typography sx={objSummaryPanelTitleSx}>{t("run_details", "Run Details")}</Typography>
              {lstRunDetailItems.map((dicItem) => {
                const objTone = getToneStyles(dicItem.strTone);
                return (
                  <Box key={dicItem.strLabel} sx={{ alignItems: "center", borderBottom: "1px solid #EEF2F7", display: "flex", gap: 1, py: 0.75 }}>
                    <Box sx={{ alignItems: "center", background: objTone.soft, borderRadius: "8px", color: objTone.text, display: "flex", flex: "0 0 auto", height: 28, justifyContent: "center", width: 28 }}>
                      {dicItem.objIcon}
                    </Box>
                    <Typography sx={{ color: "#475569", flex: 1, fontSize: "0.8rem", fontWeight: 700, minWidth: 0 }}>{dicItem.strLabel}</Typography>
                    <Typography title={dicItem.strValue} sx={{ color: "#0f172a", fontSize: "0.86rem", fontWeight: 900, overflow: "hidden", textAlign: "right", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {dicItem.strValue}
                    </Typography>
                  </Box>
                );
              })}
              {blnShowPayslipsTab ? (
                <Box sx={{ pt: 1 }} data-controlid="payroll.run-detail.summary.payslip-progress">
                  <Box sx={{ alignItems: "center", display: "flex", justifyContent: "space-between", mb: 0.5 }}>
                    <Link component="button" type="button" underline="hover" onClick={() => setStrActiveTab("payslips")} sx={{ color: "#475569", fontSize: "0.8rem", fontWeight: 700 }}>
                      {blnRunFinalized
                        ? t("payslips_saved", "Payslips Saved (official copy)")
                        : t("payslips_latest", "Payslips (always latest until Finalize)")}
                    </Link>
                    <Typography sx={{ color: "#0f172a", fontSize: "0.86rem", fontWeight: 900 }}>
                      {intGeneratedPayslipCount} / {lstPayslips.length}
                    </Typography>
                  </Box>
                  <Box sx={{ background: "#EEF2F7", borderRadius: "999px", height: 6, overflow: "hidden" }}>
                    <Box sx={{ background: intPayslipProgressPercent === 100 ? "#16a34a" : "#2563eb", height: "100%", transition: "width 200ms ease", width: `${intPayslipProgressPercent}%` }} />
                  </Box>
                </Box>
              ) : null}
            </Box>

            <Box sx={{ ...objSummaryPanelSx, display: "flex", flexDirection: "column", gap: 1 }} data-controlid="payroll.run-detail.summary.totals">
              <Typography sx={{ ...objSummaryPanelTitleSx, mb: 0 }}>{t("payroll_totals", "Payroll Totals")}</Typography>
              <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", xl: "repeat(4, minmax(0, 1fr))" } }}>
                {lstPayrollTotalTiles.map((dicTile) => (
                  <MetricTile key={dicTile.strLabel} objIcon={dicTile.objIcon} strLabel={dicTile.strLabel} strValue={dicTile.strValue} strTone={dicTile.strTone} />
                ))}
              </Box>
              <Box
                sx={{
                  alignItems: "center",
                  background: "#f0fdf4",
                  border: "1px solid #bbf7d0",
                  borderRadius: "10px",
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 1.5,
                  justifyContent: "space-between",
                  mt: "auto",
                  px: 1.5,
                  py: 1.1,
                }}
                data-controlid="payroll.run-detail.summary.net-pay"
              >
                <Box sx={{ alignItems: "center", display: "flex", gap: 1, minWidth: 0 }}>
                  <Box sx={{ alignItems: "center", background: "#dcfce7", borderRadius: "10px", color: "#15803d", display: "flex", height: 38, justifyContent: "center", width: 38 }}>
                    <PaidRoundedIcon sx={{ fontSize: 20 }} />
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ color: "#0f172a", fontSize: "0.9rem", fontWeight: 900 }}>{t("net_total", "Net Pay")}</Typography>
                    <Typography sx={{ color: "#64748b", fontSize: "0.76rem" }}>
                      {t("net_pay_formula", "Gross Pay − Employee Deductions − Tax")}
                    </Typography>
                  </Box>
                </Box>
                <Typography sx={{ color: "#15803d", fontSize: "1.35rem", fontWeight: 900, whiteSpace: "nowrap" }}>
                  {formatCurrency(objRun.decNetPayTotal)}
                </Typography>
              </Box>
            </Box>
          </Box>
          {!blnHideValidationIssues && objRun.strRunTypeCode !== "VARIABLE_PAY" && objAttendanceValidationResult && objAttendanceValidationResult.intBlockedCount > 0 ? (
            <Box sx={{ mt: 1 }}>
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

        </>
        ) : null}

        {strActiveTab === "payslips" && blnShowPayslipsTab ? (
        <Box className={masterStyles.controlsCard} sx={{ display: "flex", flexDirection: "column", minWidth: 0, p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
          <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1.25, mb: 1, mt: 0.75 }} onKeyDown={onSearchEnter(applyPayslipSearch)}>
            <TextField
              className="app-mui-text-field"
              label={t("review_results_search_label", "Employee name or code")}
              value={strPayslipSearchDraft}
              onChange={(objEvent) => setStrPayslipSearchDraft(objEvent.target.value)}
              placeholder={t("payslip_search_placeholder", "Search by employee name or code")}
              size="small"
              sx={{ width: { xs: "100%", sm: 340 } }}
              inputProps={{ "aria-label": t("payslip_search_placeholder", "Search by employee name or code") }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRoundedIcon sx={{ color: "#94a3b8", fontSize: 20 }} />
                  </InputAdornment>
                ),
                endAdornment: strPayslipSearchDraft ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      aria-label={t("clear_search", "Clear search")}
                      onClick={() => setStrPayslipSearchDraft("")}
                      controlId="payroll.run-detail.payslips.search.clear.icon-button"
                    >
                      <CloseRoundedIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : undefined,
              }}
              controlId="payroll.run-detail.payslips.search.input"
            />
            <Box className={masterStyles.searchActions}>
              <Button className={masterStyles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={applyPayslipSearch} controlId="payroll.run-detail.payslips.search.button">
                {t("search", "Search")}
              </Button>
            </Box>
            <Box className={masterStyles.searchActions}>
              <Button className={masterStyles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearPayslipSearch} controlId="payroll.run-detail.payslips.clear.button">
                {t("clear", "Clear")}
              </Button>
            </Box>
            <Typography sx={{ alignItems: "center", color: "#64748b", display: "flex", fontSize: "0.78rem", gap: 0.5 }}>
              <InfoOutlinedIcon sx={{ fontSize: 16 }} />
              {t("payslip_row_click_hint", "Click a row to open the payslip in a new tab.")}
            </Typography>
          </Box>
          <CommonTable
            key={strPayslipSearchNormalized}
            columns={lstPayslipColumns}
            rows={lstPayslipRows}
            rowIdField="id"
            minTableWidth={980}
            defaultPageSize={50}
            showPaginationSummary
            hideRowClickHint
            showExportOptions={blnCanExport}
            exportFileName={`payslips-${objRun.strRunCode || objRun.intID}`}
            onRowClick={(dicRow) => {
              const dicPayslip = dicPayslipByRowID.get(String(dicRow.id));
              if (dicPayslip) void openPayslipFromRow(dicPayslip);
            }}
            getRowSx={() => ({
              backgroundColor: "#fff",
              cursor: "pointer",
              "&.MuiTableRow-hover:hover": { backgroundColor: "#f8fbff" },
              "&.MuiTableRow-hover:hover td:first-of-type .MuiLink-root": { textDecoration: "underline" },
            })}
            sx={{ p: 0, boxShadow: "none", background: "transparent" }}
            emptyMessage={strPayslipSearchNormalized
              ? t("payslip_search_empty", "No employees match your search.")
              : t("payslip_empty", "No processed payroll results are available for payslip generation.")}
            testIdPrefix="payroll.run-detail.payslips"
          />
        </Box>
        ) : null}

        {strActiveTab === "valid" && !blnHideValidationIssues ? (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
        <Box id="payroll-run-validation-summary" tabIndex={-1} sx={{ ...objCardSx, outline: "none", display: "flex", flexDirection: "column", scrollMarginTop: 88, minHeight: 0, minWidth: 0, p: 1.25 }}>
          <Box sx={{ alignItems: "flex-start", display: "flex", flexWrap: "wrap", gap: 1, justifyContent: "space-between", mb: 1 }}>
            <Typography sx={{ alignItems: "center", display: "flex", fontSize: "1rem", fontWeight: 900, gap: 0.75 }}>
              <SummarizeRoundedIcon sx={{ color: "#2563eb", fontSize: 20 }} />
              {t("validation_summary", "Validation Summary")}
            </Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, justifyContent: "flex-end" }}>
              {blnAttendanceBlockedFilterActive ? (
                <Chip
                  label={tAttendance("ATTENDANCE_BLOCKED_FILTER_CLEAR", "Showing blocked employees only ✕")}
                  size="small"
                  onClick={() => setBlnAttendanceBlockedFilterActive(false)}
                  sx={{ background: "#eff6ff", border: "1px solid #bfdbfe", color: "#1d4ed8", cursor: "pointer", fontWeight: 800 }}
                  controlId="payroll.run-detail.clear-blocked-filter.chip"
                />
              ) : null}
              <Chip label={`${intBlockingCount} ${t("blocking", "Blocking")}`} size="small" sx={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#dc2626", fontWeight: 800 }} />
              <Chip label={`${intWarningCount} ${t("warning", "Warning")}`} size="small" sx={{ background: "#fff7ed", border: "1px solid #fed7aa", color: "#ea580c", fontWeight: 800 }} />
              {intHiddenValidationCount > 0 || blnShowAllValidations ? (
                <Chip
                  label={
                    blnShowAllValidations
                      ? t("validation_show_key_only", "Show key issues only")
                      : `${t("validation_show_all", "Show all")} (+${intHiddenValidationCount})`
                  }
                  size="small"
                  onClick={() => setBlnShowAllValidations((blnPrev) => !blnPrev)}
                  sx={{ background: "#f1f5f9", border: "1px solid #cbd5e1", color: "#334155", cursor: "pointer", fontWeight: 800 }}
                  controlId="payroll.run-detail.validation.toggle-all.chip"
                />
              ) : null}
            </Box>
          </Box>
          <CommonTable
            columns={lstValidationTableColumns}
            rows={lstValidationTableRows}
            rowIdField="id"
            withPaper={false}
            minTableWidth={720}
            defaultPageSize={50}
            pageSizeOptions={[10, 20, 50]}
            showPaginationSummary
            hideRowClickHint
            emptyMessage={t("validation_empty", "No recent validations to show.")}
            testIdPrefix="payroll.run-detail.validation"
          />
        </Box>
        </Box>
        ) : null}

        {blnShowArrearsTab ? (
        // Kept mounted (hidden) while the run is processed so the tab badge shows the arrear
        // count and a pending "Mark arrears reviewed" without opening the tab first.
        <Box
          className={masterStyles.controlsCard}
          sx={{ display: strActiveTab === "arrears" ? "flex" : "none", flexDirection: "column", minWidth: 0, p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}
        >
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

        {strActiveTab === "actions" && blnShowActionsTab ? (
        <Box
          className={masterStyles.controlsCard}
          sx={{ display: "flex", flexDirection: "column", minWidth: 0, p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}
        >
          <PayrollRunImportActionsPanel
            strRunID={strRunID}
            objRun={objRun}
            dicPermissions={dicPermissions}
            blnCanReprocess={blnCanReprocess}
            t={t}
            onReprocessEmployees={async (lstEmployeeIDs, strReason) => {
              // Arrears change a processed run's pay at once; a draft run picks them up at Process.
              if (objRun.strRunStatus === "PROCESSED" && lstEmployeeIDs.length) {
                await payrollRunService.reprocessPayrollRun(strRunID, strReason, lstEmployeeIDs);
              }
              await loadRun(false);
            }}
            onImported={(strMessage) => {
              setStrSuccess(strMessage);
              loadRun(false).catch(() => undefined);
            }}
            onError={setStrError}
          />
        </Box>
        ) : null}

        {strActiveTab === "review" ? (
        <Box id="payroll-run-review-results" tabIndex={-1} className={masterStyles.controlsCard} sx={{ display: "flex", flexDirection: "column", minWidth: 0, outline: "none", p: "12px !important", borderRadius: "10px !important", boxShadow: "none", scrollMarginTop: 88 }}>
          <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1, mb: 1, mt: 0.75 }} onKeyDown={onSearchEnter(applyReviewResultSearch)}>
          <TextField
            className="app-mui-text-field"
            label={t("review_results_search_label", "Employee name or code")}
            value={strReviewResultSearchDraft}
            onChange={(objEvent) => setStrReviewResultSearchDraft(objEvent.target.value)}
            placeholder={t("review_results_search_placeholder", "Search by employee name or code")}
            size="small"
            sx={{ width: { xs: "100%", sm: 300 } }}
            inputProps={{ "aria-label": t("review_results_search_placeholder", "Search by employee name or code") }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon sx={{ color: "#94a3b8", fontSize: 20 }} />
                </InputAdornment>
              ),
              endAdornment: strReviewResultSearchDraft ? (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    aria-label={t("clear_search", "Clear search")}
                    onClick={() => setStrReviewResultSearchDraft("")}
                    controlId="payroll.run-detail.review-results.search.clear.icon-button"
                  >
                    <CloseRoundedIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : undefined,
            }}
            controlId="payroll.run-detail.review-results.search.input"
          />
          <ToggleButtonGroup
            exclusive
            size="small"
            value={strPaymentHoldFilterDraft}
            onChange={(_objEvent, strValue: PaymentHoldFilter | null) => {
              if (strValue) setStrPaymentHoldFilterDraft(strValue);
            }}
            aria-label={t("payment_hold_filter", "Payment hold filter")}
            data-controlid="payroll.run-detail.review-results.payment-hold-filter"
            sx={{ "& .MuiToggleButton-root": { fontSize: "0.76rem", fontWeight: 800, height: 36, px: 1.25, textTransform: "none" } }}
          >
            <ToggleButton value="all" data-controlid="payroll.run-detail.review-results.payment-hold-filter.all">
              {t("payment_filter_all", "All")} ({lstRunResults.length})
            </ToggleButton>
            <ToggleButton value="held" data-controlid="payroll.run-detail.review-results.payment-hold-filter.held">
              {t("payment_filter_held", "On Hold")} ({dicPaymentHoldTotals.intHeldCount})
            </ToggleButton>
            <ToggleButton value="not_held" data-controlid="payroll.run-detail.review-results.payment-hold-filter.not-held">
              {t("payment_filter_payable", "Payable")} ({dicPaymentHoldTotals.intPayableCount})
            </ToggleButton>
          </ToggleButtonGroup>
          <Box className={masterStyles.searchActions}>
            <Button className={masterStyles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={applyReviewResultSearch} controlId="payroll.run-detail.review-results.search.button">
              {t("search", "Search")}
            </Button>
          </Box>
          <Box className={masterStyles.searchActions}>
            <Button className={masterStyles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearReviewResultSearch} controlId="payroll.run-detail.review-results.clear.button">
              {t("clear", "Clear")}
            </Button>
          </Box>
          {dicPaymentHoldTotals.intHeldCount ? (
            <Tooltip title={t("payment_hold_summary_tip", "Held salaries stay calculated in this run but get no payslip and are left out of the salary register and bank file until released.")} arrow>
              <Typography component="span" sx={{ color: "#c2410c", fontSize: "0.8rem", fontWeight: 800 }}>
                {t("payment_held_net", "Net pay on hold")}: {formatCurrency(dicPaymentHoldTotals.decHeldNetPay)}
              </Typography>
            </Tooltip>
          ) : null}
          {blnShowHoldSelection ? (
            <Box sx={{ alignItems: "center", display: "flex", gap: 0.75, ml: { sm: "auto" } }}>
              {setSelectedHoldEmployeeIDs.size ? (
                <Typography component="span" sx={{ color: "#64748b", fontSize: "0.8rem", fontWeight: 700 }}>
                  {setSelectedHoldEmployeeIDs.size} {t("selected_lower", "selected")}
                </Typography>
              ) : null}
              {blnCanHoldPayment ? (
                <Button
                  className={styles.secondaryButton}
                  startIcon={<PauseCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />}
                  onClick={() => openHoldDialog("hold", lstSelectedToHold)}
                  disabled={blnSaving || lstSelectedToHold.length === 0}
                  sx={{ height: 34, minHeight: 34 }}
                  controlId="payroll.run-detail.review-results.hold-payment.button"
                >
                  {t("hold_payment", "Hold Payment")}{lstSelectedToHold.length ? ` (${lstSelectedToHold.length})` : ""}
                </Button>
              ) : null}
              {blnCanReleasePayment ? (
                <Button
                  className={styles.secondaryButton}
                  startIcon={<PlayCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />}
                  onClick={() => openHoldDialog("release", lstSelectedToRelease)}
                  disabled={blnSaving || lstSelectedToRelease.length === 0}
                  sx={{ height: 34, minHeight: 34 }}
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
            minTableWidth={980}
            defaultPageSize={50}
            showPaginationSummary
            hideRowClickHint
            showExportOptions={blnCanExport}
            exportFileName={`payroll-results-${objRun.strRunCode || objRun.intID}`}
            onRowClick={(dicRow) => openResultLinesDialog(String(dicRow.strRecordUUID))}
            getRowSx={(dicRow) => ({
              backgroundColor: setSelectedHoldEmployeeIDs.has(dicRow.intEmployeeID) ? "rgba(37, 99, 235, 0.06)" : "#fff",
              "&.MuiTableRow-hover:hover": { backgroundColor: "#f8fbff" },
              "&.MuiTableRow-hover:hover td .MuiLink-root": { textDecoration: "underline" },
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
        <DialogTitle>{t("reopen_reason", "Reason for reopening this payroll run")}</DialogTitle>
        <DialogContent>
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
              : t("unlock_confirm_message", "Unlocking the payroll will allow you to make corrections to payroll inputs.\n\nYou will need to validate and reprocess the payroll before locking it again.")}
          </Typography>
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
            ? t("reprocessing_run", "Reprocessing payroll run...")
            : objJobProgress?.strKind === "validate"
              ? t("validating_run", "Validating payroll run...")
              : objJobProgress?.strKind === "payslips"
                ? t("saving_finalized_payslips", "Finalizing - saving payslips...")
                : t("processing_run", "Processing payroll run...")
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
