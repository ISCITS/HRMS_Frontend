"use client";

import ListFiltersChangedNotice from "@/Common/components/ListFiltersChangedNotice";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import MailOutlineRoundedIcon from "@mui/icons-material/MailOutlineRounded";
import MoreHorizRoundedIcon from "@mui/icons-material/MoreHorizRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import {
  Box,
  Button,
  Checkbox,
  Drawer,
  FormControlLabel,
  IconButton,
  Link,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useRef, useState, type InputHTMLAttributes } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import reportTableStyles from "@/features/reports/components/ReportTable.module.css";
import RegisterViewer, { type RegisterViewerColumn } from "@/features/reports/components/RegisterViewer";
import { exportRegisterViewPdf, registerNodeText } from "@/features/reports/utils/registerViewExport";
import { ReportBreadcrumbs } from "@/features/reports/components/ReportsHubBreadcrumb";
import { MasterBreadcrumbs, MasterGridSkeleton, dicMasterRowSx, onSearchEnter } from "@/components/master/MasterListUi";
import { ReportMonthField, SingleSelectFilter } from "@/features/reports/components/ReportFilterUi";
import PayrollRunFilter from "@/features/reports/components/PayrollRunFilter";
import masterStyles from "@/components/master/MasterScreen.module.css";
import CommonPayrollDialog from "@/features/payroll/components/CommonPayrollDialog";
import { usePersistedListState, writeListState } from "@/Common/utils/listState";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import ReportMultiSelectField from "@/features/reports/components/ReportMultiSelectField";
import { payrollResultService } from "@/features/payroll/services/payrollResultService";
import BlockingLoader from "@/components/shared/BlockingLoader";
import PayrollJobProgressDialog from "@/features/payroll/components/PayrollJobProgressDialog";
import { usePayslipGenerationProgress } from "@/features/payroll/hooks/usePayslipGenerationProgress";
import { payslipService, type PayslipDocumentView } from "@/features/payroll/services/payslipService";
import { FormattedPayslipPreview } from "./PayslipHtmlPreview";
import PayslipEmailDialog, { EmailStatusPill, PayslipEmailLogDialog } from "./PayslipEmailDialog";
import { emailStatusKey, getLatestEmailByPayslip } from "@/features/payroll/utils/payslipEmail";
import { FormattedViewer } from "@/features/reports/components/ReportViewerFramework";
import FiltersChangedIndicator from "@/features/reports/components/FiltersChangedIndicator";
import { useReportFiltersChanged } from "@/features/reports/hooks/useReportFiltersChanged";
import { getPayslipSwitchView, getPayslipTabRequestView } from "@/features/payroll/utils/payslipViewChoice";
import { usePayslipViewChooser } from "@/features/payroll/components/PayslipViewChooser";
import PayrollDataChangedNotice from "@/features/payroll/components/PayrollDataChangedNotice";
import { usePayrollDataFreshness } from "@/features/payroll/hooks/usePayrollDataFreshness";
import { authApiService } from "@/services";
import { formatPayrollMonth } from "@/lib/payrollMonth";
import type {
  PayrollResultDetailRecord,
  PayrollResultListRecord,
  PayslipEmailLogRecord,
  PayslipEmailPermissions,
} from "@/features/payroll/types";
import {
  buildPayslipFileName,
  downloadPayslipHtml,
  printPayslipHtml,
} from "@/features/payroll/utils/payslipDocument";
import {
  buildPayslipFilterOptions,
  buildPayslipRunFilterOptions,
  buildPayslipFilterOptionsFromLookup,
  filterPayslipRows,
  getPayslipMonthKeys,
  getPayslipRunServerFilter,
  hasPayslipSearchCriteria,
  type PayslipFilterLookup,
} from "@/features/payroll/utils/payslipListFilters";
import { buildRunNameLabels } from "@/features/payroll/utils/payrollRunName";
import {
  getLatestResultMonth,
  getResultRunOptions,
  getResultRunStatusOptions,
  selectResultMonth,
  selectResultRuns,
  type PayrollResultRun,
} from "@/features/payroll/utils/payrollResultFilters";
import { AutoSelectSingleOption, selectClearAdornment } from "@/Common/components/SelectSingleOptionHelpers";

type PayrollResultListPageProps = {
  blnPayslipScreen?: boolean;
  blnSelfOnly?: boolean;
  blnEssMode?: boolean;
};

type SearchForm = {
  strSearchEmployee: string;
  strSearchRun: string;
  strStatus: string;
  strDepartment: string;
  strLocation: string;
  strPayrollMonth: string;
};

const dicEmptySearch: SearchForm = {
  strSearchEmployee: "",
  strSearchRun: "",
  strStatus: "All",
  strDepartment: "",
  strLocation: "",
  strPayrollMonth: "",
};

function normalizeQueryMonth(strValue: string | null) {
  const strTrimmed = String(strValue ?? "").trim();
  return /^\d{4}-\d{2}/.test(strTrimmed) ? strTrimmed.slice(0, 7) : "";
}

function buildInitialSearchFromQuery(objSearchParams: { get: (strKey: string) => string | null }): SearchForm {
  const strPayrollMonth = normalizeQueryMonth(objSearchParams.get("month"));
  return strPayrollMonth
    ? { ...dicEmptySearch, strPayrollMonth }
    : dicEmptySearch;
}

// Keep these aliases aligned with tplPayrollResultFallbackModuleCodes in
// HRMS_Backend/app/api/v1/PayrollRoutes.py so the UI warning matches API access.
const lstPayrollResultAccessModuleHints = [
  "EMPLOYEE_PAYROLL_RESULT",
  "EMPLOYEE_PAYROLL_RESULTS",
  "PAYROLL_RESULT",
  "PAYROLL_RESULTS",
  "PAYROLL_PAYROLL_RESULT",
  "PAYROLL_PAYSLIP",
  "PAYROLL_PAYSLIPS",
  "REPORT_PAYROLL_RESULT",
  "REPORT_PAYROLL_RESULTS",
  "PAYSLIP",
  "PAYSLIPS",
  "MY_PAYSLIP",
  "MY_PAYSLIPS",
  "PAYROLL_RUN",
  "PAYROLL_RUNS",
  "PAYROLL_PAYROLL_RUN",
  "REPORTS",
  "PAYROLL_REGISTER",
  "REPORT_PAYROLL_REGISTER",
  "BANK_FILE",
  "REPORT_BANK_FILE",
  "STATUTORY_REPORT",
  "REPORT_STATUTORY",
  "PAYROLL",
  "PAYROLLS",
];

const strResultsCriteriaMessage = "Select a payroll run, payroll month or employee, then click Search to view payroll results.";

function formatMonth(strDate: string | null) {
  return formatPayrollMonth(strDate);
}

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

function formatCurrency(decValue: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(decValue || 0);
}

/** Latest payroll month ("YYYY-MM") that has payslips in the filter lookup, or "". */
function getLatestLookupMonth(objLookup: PayslipFilterLookup | null) {
  return (objLookup?.lstRuns ?? [])
    .map((dicRun) => String(dicRun.dtPayrollMonth ?? "").slice(0, 7))
    .filter((strMonth) => /^\d{4}-\d{2}$/.test(strMonth))
    .sort()
    .pop() ?? "";
}

function getStatusPillSx(strStatus: string) {
  const dicToneByStatus: Record<string, { background: string; color: string }> = {
    Calculated: { background: "#2563eb", color: "#fff" },
    Approved: { background: "#16a34a", color: "#fff" },
    Published: { background: "#7c3aed", color: "#fff" },
    Paid: { background: "#0f766e", color: "#fff" },
    Generated: { background: "#0f766e", color: "#fff" },
    Validated: { background: "#2563eb", color: "#fff" },
    Processed: { background: "#2563eb", color: "#fff" },
    Finalized: { background: "#16a34a", color: "#fff" },
    Cancelled: { background: "#dc2626", color: "#fff" },
  };
  return dicToneByStatus[strStatus] ?? { background: "#475569", color: "#fff" };
}

function hasDisplayAmount(decAmount: number | null | undefined) {
  return Number(decAmount ?? 0) > 0;
}

function toLabelKey(strValue: string | null | undefined) {
  return String(strValue ?? "")
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
}

function formatDynamicFallback(strValue: string | null | undefined) {
  const strTrimmed = String(strValue ?? "").trim();
  if (!strTrimmed) {
    return "-";
  }
  return strTrimmed
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (strChar) => strChar.toUpperCase());
}

function translateDynamicLabel(
  t: (strKey: string, strFallback?: string) => string,
  strValue: string | null | undefined,
  strPrefix = ""
) {
  const strKey = toLabelKey(strValue);
  if (!strKey) {
    return "-";
  }
  return t(strPrefix ? `${strPrefix}_${strKey}` : strKey, formatDynamicFallback(strValue));
}

export default function PayrollResultListPage({
  blnPayslipScreen = false,
  blnSelfOnly = false,
  blnEssMode = false,
}: PayrollResultListPageProps) {
  const objRouter = useRouter();
  const objSearchParams = useSearchParams();
  const dicInitialSearch = useMemo(() => buildInitialSearchFromQuery(objSearchParams), [objSearchParams]);
  const { t } = useModuleLabels("payslips");
  const blnReportsPayslips = usePathname().replace(/\/$/, "") === "/reports/payslips";
  const { objPayslipProgress, trackPayslipGeneration } = usePayslipGenerationProgress(
    t("preparing_latest_payslip", "Preparing latest payslip"),
  );
  const { choosePayslipView, blnCanSwitchView: blnCanSwitchPayslipView, objPayslipViewChooser } = usePayslipViewChooser();
  const objPayrollFreshness = usePayrollDataFreshness();
  const lstAccessModuleHints = blnPayslipScreen
    ? (blnEssMode
        ? ["PAYSLIP", "PAYSLIPS", "MY_PAYSLIPS"]
        : ["REPORT_PAYROLL_RESULTS", "PAYSLIPS", "PAYSLIP", "PAYROLL_PAYSLIPS", "PAYROLL_PAYSLIP"])
    : lstPayrollResultAccessModuleHints;
  const { blnLoading: blnRightsLoading, canDoAny, canViewAny } =
    useModuleActionAccess(lstAccessModuleHints);
  const [lstResults, setLstResults] = useState<PayrollResultListRecord[]>([]);
  const blnUseOpeningFilterDialog = false;
  // Reports > Payslips starts idle: rows load only on Generate, so it never opens on "Generating report...".
  const [blnLoading, setBlnLoading] = useState(!blnReportsPayslips);
  const [blnPageInitializing, setBlnPageInitializing] = useState(true);
  const [blnHasLoadedRows, setBlnHasLoadedRows] = useState(false);
  const [strError, setStrError] = useState("");
  // Filters survive opening a result / payslip page and coming back; a ?month= deep link still wins.
  const strListStateKey = blnPayslipScreen ? (blnEssMode ? "ess-payslips" : "payslips-report") : "payroll-results";
  useState(() => {
    if (normalizeQueryMonth(objSearchParams.get("month"))) {
      writeListState(`${strListStateKey}.searchDraft`, undefined);
      writeListState(`${strListStateKey}.searchApplied`, undefined);
    }
    return true;
  });
  const [dicSearchDraft, setDicSearchDraft] = usePersistedListState<SearchForm>(`${strListStateKey}.searchDraft`, dicInitialSearch);
  const [dicSearchApplied, setDicSearchApplied] =
    usePersistedListState<SearchForm>(`${strListStateKey}.searchApplied`, dicInitialSearch);
  const [objPreviewRecord, setObjPreviewRecord] =
    useState<PayrollResultDetailRecord | null>(null);
  const [payslipPreview, setPayslipPreview] = useState<{ row: PayrollResultListRecord; html: string; view: PayslipDocumentView } | null>(null);
  const [payslipPreviewError, setPayslipPreviewError] = useState("");
  const [intPayslipActionID, setIntPayslipActionID] = useState<number | null>(null);
  const [intSelfEmployeeID, setIntSelfEmployeeID] = useState<number | null>(null);
  // Payslips report: rows ticked for bulk download (cleared on every search).
  const [lstSelectedRowIDs, setLstSelectedRowIDs] = useState<number[]>([]);
  const [blnBulkDownloading, setBlnBulkDownloading] = useState(false);
  // Reports > Payslips: a payslip (or the ticked ones) being fetched. The viewer opens below the
  // filters at once and shows "Generating report..." like the CTC Statement, instead of a dialog.
  const [objPayslipOpening, setObjPayslipOpening] = useState<{ context: string } | null>(null);
  // Ticked payslips opened together in the on-screen viewer (Download / Print / Full screen there).
  const [objSelectedPreview, setObjSelectedPreview] = useState<{ html: string; fileName: string; view: PayslipDocumentView; count: number } | null>(null);
  // Payslips report "Show Leave Balance" switch; starts from Settings > Payroll once the lookup loads.
  const [blnShowLeaveBalance, setBlnShowLeaveBalance] = useState(true);
  // Payslips report: Send Email (finalized payslips, email_payslip right) and each row's latest email.
  const [objEmailPermissions, setObjEmailPermissions] = useState<PayslipEmailPermissions | null>(null);
  const [lstEmailItems, setLstEmailItems] = useState<Array<{ strRunID: string; intEmployeeID: number }> | null>(null);
  const [blnEmailLogOpen, setBlnEmailLogOpen] = useState(false);
  const [dicLatestEmail, setDicLatestEmail] = useState<Map<string, PayslipEmailLogRecord>>(new Map());
  const blnCanAccessResults =
    canViewAny() ||
    canDoAny("view") ||
    canDoAny("list") ||
    canDoAny("get") ||
    canDoAny("PAYROLL_RESULT_VIEW") ||
    canDoAny("PAYROLL_RESULT_LIST");
  const strEssBackRoute = encodeURIComponent("/ess/my-payslips");
  // Payslips report: nothing loads on open - the user picks an employee and/or month and searches.
  // The dropdowns come from a light lookup instead of the full list. ESS (own payslips) still auto-loads.
  const blnSearchFirst = blnPayslipScreen && !blnEssMode;
  const [objFilterLookup, setObjFilterLookup] = useState<PayslipFilterLookup | null>(null);
  const [blnShowCriteriaHint, setBlnShowCriteriaHint] = useState(false);
  const dicPayslipFilterOptions = useMemo(
    () => blnSearchFirst
      ? buildPayslipFilterOptionsFromLookup(objFilterLookup, dicSearchDraft)
      : buildPayslipFilterOptions(lstResults, dicSearchDraft),
    [blnSearchFirst, objFilterLookup, lstResults, dicSearchDraft]
  );

  // Payroll Results is search-first too: the grid stays empty until the user clicks Search.
  // Opened with ?month= (a link from another payroll screen) it still loads that month straight away.
  const blnResultsSearchFirst = !blnPayslipScreen;
  // Employee dropdown (searchable) for Payroll Results, from the same light lookup.
  const [lstResultsEmployeeOptions, setLstResultsEmployeeOptions] = useState<string[]>([]);
  const [lstResultsRuns, setLstResultsRuns] = useState<PayrollResultRun[]>([]);
  const lstResultsRunOptions = useMemo(() => getResultRunOptions(lstResultsRuns), [lstResultsRuns]);
  const dicResultsRunNames = useMemo(() => {
    const lstNames = buildRunNameLabels(lstResultsRunOptions);
    return new Map(lstResultsRunOptions.map((strRun, intIndex) => [strRun, lstNames[intIndex]]));
  }, [lstResultsRunOptions]);
  const lstResultsStatusOptions = useMemo(() => getResultRunStatusOptions(lstResultsRuns), [lstResultsRuns]);
  const strLatestResultsMonth = getLatestResultMonth(lstResultsRuns);
  const blnResultsDeepLink = blnResultsSearchFirst && Boolean(normalizeQueryMonth(objSearchParams.get("month")));

  function getResultsServerFilters(objFilters: SearchForm) {
    return {
      strSearchEmployee: objFilters.strSearchEmployee,
      strSearchRun: getPayslipRunServerFilter(objFilters.strSearchRun),
      strPayrollMonth: objFilters.strPayrollMonth,
      strRunStatus: objFilters.strStatus,
      blnExcludeCalculationDetails: true,
    };
  }

  async function loadResults(objFilters: SearchForm = dicSearchApplied) {
    if (blnSearchFirst && !hasPayslipSearchCriteria(objFilters)) {
      setLstResults([]);
      setLstSelectedRowIDs([]);
      setBlnHasLoadedRows(false);
      setBlnLoading(false);
      return;
    }
    setBlnLoading(true);
    setStrError("");
    setLstSelectedRowIDs([]);
    try {
      const lstMonthKeys = getPayslipMonthKeys(objFilters.strPayrollMonth);
      setLstResults(
        await objPayrollFreshness.trackLoad(() => payrollResultService.getPayrollResults(
          blnPayslipScreen
            ? {
                // Every employee with a payslip (Processed or Finalized run) - no Generate step.
                // The report screen narrows by employee, month, run, department and location on
                // the server; the exact selection and the payslip status are applied on screen.
                strStatus: "All",
                blnGeneratedPayslipsOnly: true,
                blnEssReleasedOnly: blnEssMode,
                blnExcludeCalculationDetails: true,
                ...(blnSearchFirst
                  ? {
                      strSearchEmployee: objFilters.strSearchEmployee,
                      strPayrollMonth: lstMonthKeys.join(","),
                      strSearchRun: getPayslipRunServerFilter(objFilters.strSearchRun),
                      strDepartment: objFilters.strDepartment,
                      strLocation: objFilters.strLocation,
                    }
                  : {}),
              }
            : getResultsServerFilters(objFilters)
        ), blnPayslipScreen ? lstMonthKeys : objFilters.strPayrollMonth)
      );
      setBlnHasLoadedRows(true);
    } catch (objError) {
      setStrError(
        objError instanceof Error
          ? objError.message
          : "Unable to load payroll results."
      );
    } finally {
      setBlnLoading(false);
    }
  }

  useEffect(() => {
    if (blnRightsLoading) {
      return;
    }

    let blnCancelled = false;

    async function initializePage() {
      setBlnPageInitializing(true);
      try {
        if (blnSelfOnly) {
          try {
            const objUserResult = await authApiService.getCurrentUser();
            if (!blnCancelled) {
              setIntSelfEmployeeID(objUserResult.Data.objUser.intEmployeeID ?? null);
            }
          } catch {
            if (!blnCancelled) {
              setIntSelfEmployeeID(null);
            }
          }
        }

        if (blnSearchFirst) {
          // Send Email is offered only to users with the email right; never blocks the screen.
          payslipService.getEmailPermissions()
            .then((objPermissions) => { if (!blnCancelled) setObjEmailPermissions(objPermissions); })
            .catch(() => { if (!blnCancelled) setObjEmailPermissions(null); });
          try {
            const objLookup = await payrollResultService.getPayslipFilterOptions(false);
            if (!blnCancelled) {
              setObjFilterLookup(objLookup);
              setBlnShowLeaveBalance(objLookup.blnShowLeaveBalance ?? true);
              // The month picker starts on the latest month with payslips (nothing loads until Search).
              const strLatestMonth = getLatestLookupMonth(objLookup);
              if (strLatestMonth) {
                setDicSearchDraft((dicPrevious) => dicPrevious.strPayrollMonth ? dicPrevious : { ...dicPrevious, strPayrollMonth: strLatestMonth });
              }
            }
          } catch (objError) {
            if (!blnCancelled) {
              setStrError(objError instanceof Error ? objError.message : "Unable to load payslip filters.");
            }
          }
        }

        if (!blnPayslipScreen) {
          try {
            const objLookup = await payrollResultService.getPayrollReportFilterOptions(false);
            if (!blnCancelled) {
              setLstResultsRuns(objLookup.lstRuns);
              // The month starts on the latest one with results (nothing loads until Search).
              const strLatestMonth = getLatestResultMonth(objLookup.lstRuns);
              setDicSearchDraft((dicPrevious) => dicPrevious.strPayrollMonth ? dicPrevious : { ...dicPrevious, strPayrollMonth: strLatestMonth });
              setLstResultsEmployeeOptions(objLookup.lstEmployees
                .map((dicEmployee) => `${dicEmployee.strEmployeeCode} - ${dicEmployee.strEmployeeName}`)
                .sort((strLeft, strRight) => strLeft.localeCompare(strRight)));
            }
          } catch (objError) {
            if (!blnCancelled) {
              setStrError(objError instanceof Error ? objError.message : "Unable to load payroll result filters.");
            }
          }
        }

        // Reports > Payslips never reloads a remembered search on open: only Generate loads the grid.
        if (blnSearchFirst || (blnResultsSearchFirst && !blnResultsDeepLink && !hasPayslipSearchCriteria(dicSearchApplied))) {
          if (!blnCancelled) setBlnLoading(false);
        } else {
          await loadResults();
        }
      } finally {
        if (!blnCancelled) {
          setBlnPageInitializing(false);
        }
      }
    }

    initializePage().catch(() => {
      if (!blnCancelled) {
        setBlnPageInitializing(false);
      }
    });

    return () => {
      blnCancelled = true;
    };
  }, [blnRightsLoading, blnSelfOnly, blnUseOpeningFilterDialog]);

  const lstFilteredRows = useMemo(() => {
    if (blnPayslipScreen) {
      return filterPayslipRows(lstResults, dicSearchApplied).filter(
        (dicRow) => !blnSelfOnly || (intSelfEmployeeID !== null && dicRow.intEmployeeID === intSelfEmployeeID)
      );
    }
    // Payroll Results: the server has already applied every filter.
    return lstResults.filter((dicRow) => !blnSelfOnly || (intSelfEmployeeID !== null && dicRow.intEmployeeID === intSelfEmployeeID));
  }, [blnPayslipScreen, blnSelfOnly, dicSearchApplied, intSelfEmployeeID, lstResults]);
  const lstPreviewLines = useMemo(
    () => (objPreviewRecord?.lstLines ?? []).filter((dicLine) => hasDisplayAmount(dicLine.decAmount)),
    [objPreviewRecord]
  );

  // Email Status column: the latest email of each payslip in the runs on screen.
  const [intEmailReload, setIntEmailReload] = useState(0);
  const lstEmailRunIDs = useMemo(
    () => blnSearchFirst
      ? Array.from(new Set(lstResults.map((dicRow) => dicRow.strPayrollRunRecordUUID ?? String(dicRow.intPayrollRunID))))
      : [],
    [blnSearchFirst, lstResults]
  );
  useEffect(() => {
    if (!blnSearchFirst || lstEmailRunIDs.length === 0) {
      setDicLatestEmail(new Map());
      return undefined;
    }
    let blnCancelled = false;
    payslipService
      .getEmailLog(lstEmailRunIDs)
      .then((lstLogs) => { if (!blnCancelled) setDicLatestEmail(getLatestEmailByPayslip(lstLogs)); })
      .catch(() => { if (!blnCancelled) setDicLatestEmail(new Map()); });
    return () => {
      blnCancelled = true;
    };
  }, [blnSearchFirst, lstEmailRunIDs, intEmailReload]);

  async function openPayslipDocument(dicRow: PayrollResultListRecord, blnPrint: boolean, nextView?: PayslipDocumentView) {
    if (intPayslipActionID !== null) return;
    const formatted = blnPayslipScreen && !blnEssMode && blnPrint;
    setStrError("");
    setPayslipPreviewError("");
    // First ask the format, and Monthly or Detailed - only the views the user's group holds.
    let strPayslipView: PayslipDocumentView | null;
    try {
      strPayslipView = nextView ?? await choosePayslipView({ blnClientFormat: true });
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to open payslip.");
      return;
    }
    if (!strPayslipView) {
      return;
    }
    setIntPayslipActionID(dicRow.intID);
    // A newly opened payslip replaces the list with the viewer straight away (filters stay on top);
    // a Monthly / Detailed switch keeps the payslip on screen while the other view loads.
    if (formatted && !nextView) {
      setPayslipPreview(null);
      setObjSelectedPreview(null);
      setObjPayslipOpening({ context: `${dicRow.strEmployeeCode} - ${dicRow.strEmployeeName} · ${formatMonth(dicRow.dtPayrollMonth)}` });
    }
    try {
      // Always the latest figures: built from the processed result until the run is finalized,
      // the saved official copy after - nothing to generate first. With both views allowed the new
      // tab gets the detailed payslip so its own Monthly / Detailed switch works; it opens in the
      // chosen view. The client format opens as chosen; its Download saves a PDF.
      const fnLoad = () =>
        payslipService.getPayslipDocument(
          dicRow.strPayrollRunRecordUUID ?? String(dicRow.intPayrollRunID),
          dicRow.intEmployeeID,
          blnPrint && !formatted ? getPayslipTabRequestView(strPayslipView, blnCanSwitchPayslipView) : strPayslipView,
          "export",
          blnSearchFirst ? blnShowLeaveBalance : undefined,
        );
      // The on-screen viewer shows its own "Generating report..." state; other paths keep the progress dialog.
      const strHtml = formatted ? await fnLoad() : await trackPayslipGeneration(fnLoad);
      const strFileName = buildPayslipFileName("payslip", dicRow.strPayslipNumber, dicRow.strEmployeeCode, dicRow.dtPayrollMonth?.slice(0, 7));
      if (formatted) {
        setPayslipPreview({ row: dicRow, html: strHtml, view: strPayslipView });
      } else if (blnPrint) {
        // Same tax page the Payroll Results "i" opens; ESS goes through the payslip report route.
        const strListRoute = blnEssMode ? "/ess/my-payslips" : blnPayslipScreen ? "/reports/payslips" : "/payroll/results";
        const strTaxBase = blnPayslipScreen ? "/reports/payslips" : "/payroll/results";
        printPayslipHtml(
          strHtml,
          strFileName,
          `${strTaxBase}/${dicRow.strRecordUUID}/tax-information?backRoute=${encodeURIComponent(strListRoute)}`,
          strPayslipView,
          blnCanSwitchPayslipView,
        );
      } else {
        downloadPayslipHtml(strHtml, strFileName);
      }
    } catch (objError) {
      const message = objError instanceof Error ? objError.message : "Unable to open payslip document.";
      if (nextView) setPayslipPreviewError(message);
      else setStrError(message);
    } finally {
      setIntPayslipActionID(null);
      setObjPayslipOpening(null);
    }
  }

  // Payslip screen: secondary amounts live in a details drawer (like the Employee master) so the grid fits without horizontal scroll.
  const [objDetailsRow, setObjDetailsRow] = useState<PayrollResultListRecord | null>(null);

  // Payslips report: rows ticked for one bulk download. Only rows the current filters show count,
  // so a selection never downloads a payslip that is no longer on screen.
  const blnBulkSelect = blnSearchFirst;
  const lstSelectedRows = useMemo(() => {
    const setSelected = new Set(lstSelectedRowIDs);
    return lstFilteredRows.filter((dicRow) => setSelected.has(dicRow.intID));
  }, [lstFilteredRows, lstSelectedRowIDs]);
  const blnAllRowsSelected = lstFilteredRows.length > 0 && lstSelectedRows.length === lstFilteredRows.length;

  function toggleRowSelected(intRowID: number) {
    setLstSelectedRowIDs((lstCurrent) =>
      lstCurrent.includes(intRowID) ? lstCurrent.filter((intID) => intID !== intRowID) : [...lstCurrent, intRowID]
    );
  }

  function toggleAllRowsSelected() {
    setLstSelectedRowIDs(blnAllRowsSelected ? [] : lstFilteredRows.map((dicRow) => dicRow.intID));
  }

  // Send Email: the ticked payslips (Select all = every filtered row, on every page).
  function openSendEmail() {
    if (lstSelectedRows.length === 0) return;
    setLstEmailItems(lstSelectedRows.map((dicRow) => ({
      strRunID: dicRow.strPayrollRunRecordUUID ?? String(dicRow.intPayrollRunID),
      intEmployeeID: dicRow.intEmployeeID,
    })));
  }

  // The ticked payslips open together in the on-screen viewer in place of the list; Download,
  // Print and Full screen are on the viewer's toolbar.
  async function openSelectedPayslips() {
    if (lstSelectedRows.length === 0) return;
    setStrError("");
    let strPayslipView: PayslipDocumentView | null;
    try {
      strPayslipView = await choosePayslipView({ blnClientFormat: true });
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to open payslips.");
      return;
    }
    if (!strPayslipView) return;
    setBlnBulkDownloading(true);
    setPayslipPreview(null);
    setObjSelectedPreview(null);
    setObjPayslipOpening({ context: `${lstSelectedRows.length} ${t("selected_payslips", "payslips selected")}` });
    try {
      const objDocument = await payslipService.getBulkPayslipDocument(
        lstSelectedRows.map((dicRow) => ({
          strRunID: dicRow.strPayrollRunRecordUUID ?? String(dicRow.intPayrollRunID),
          intEmployeeID: dicRow.intEmployeeID,
        })),
        strPayslipView,
        blnShowLeaveBalance,
      );
      setObjSelectedPreview({ html: objDocument.strHtml, fileName: objDocument.strFileName, view: strPayslipView, count: lstSelectedRows.length });
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to open payslips.");
    } finally {
      setBlnBulkDownloading(false);
      setObjPayslipOpening(null);
    }
  }

  function openResult(strRecordUUID: string) {
    objRouter.push(`/payroll/results/${strRecordUUID}`);
  }

  function applyFilters(dicFilters: SearchForm) {
    // A new search (or Clear) brings the list back in place of an open payslip.
    closePayslipViewer();
    setDicSearchDraft(dicFilters);
    setDicSearchApplied(dicFilters);
    loadResults(dicFilters).catch(() => undefined);
  }

  function clearFilters() {
    closePayslipViewer();
    setBlnShowCriteriaHint(false);
    // Payslips report and Payroll Results: Clear goes back to the latest month, as the screen opens.
    setDicSearchDraft({
      ...dicEmptySearch,
      strPayrollMonth: blnSearchFirst ? getLatestLookupMonth(objFilterLookup) : blnResultsSearchFirst ? strLatestResultsMonth : "",
    });
    setDicSearchApplied(dicEmptySearch);
    if (blnResultsSearchFirst) {
      setLstResults([]);
      setBlnHasLoadedRows(false);
      setStrError("");
      return;
    }
    loadResults(dicEmptySearch).catch(() => undefined);
  }

  const lstTableRows = useMemo(
    () =>
      lstFilteredRows.map((dicRow) => ({
        id: dicRow.intID,
        rowSelect: blnBulkSelect ? (
          <Checkbox
            size="small"
            checked={lstSelectedRowIDs.includes(dicRow.intID)}
            onClick={(objEvent) => objEvent.stopPropagation()}
            onChange={() => toggleRowSelected(dicRow.intID)}
            inputProps={{
              "aria-label": `${t("select", "Select")} ${dicRow.strEmployeeCode}`,
              "data-controlid": "payroll-results.list.row.select.checkbox",
              "data-row-key": String(dicRow.intID),
            } as InputHTMLAttributes<HTMLInputElement>}
          />
        ) : null,
        strRecordUUID: dicRow.strRecordUUID,
        strEmployeeCode: dicRow.strEmployeeCode,
        strEmployeeCodeSort: dicRow.strEmployeeCode,
        strEmployeeNameSort: dicRow.strEmployeeName,
        strEmployeeName: blnPayslipScreen || !blnCanAccessResults ? dicRow.strEmployeeName : (
          <Link
            className="app-master-first-column-link"
            component="button"
            type="button"
            underline="none"
            data-controlid="payroll-results.list.row.employee-name.link"
            data-row-key={String(dicRow.intID)}
            onClick={(objEvent) => { objEvent.stopPropagation(); openResult(dicRow.strRecordUUID); }}
          >
            {dicRow.strEmployeeName}
          </Link>
        ),
        strPayslipNumber: blnPayslipScreen && blnCanAccessResults ? (
          <Link
            className="app-master-first-column-link"
            component="button"
            type="button"
            underline="none"
            data-controlid="payroll-results.list.row.payslip-number.link"
            data-row-key={String(dicRow.intID)}
            onClick={(objEvent) => { objEvent.stopPropagation(); void openPayslipDocument(dicRow, true); }}
          >
            {/* A payslip number exists once the run is finalized (saved copy); before that it is built when opened. */}
            {dicRow.strPayslipNumber || t("open_latest_payslip", "Open payslip")}
          </Link>
        ) : dicRow.strPayslipNumber || "-",
        strPayslipNumberSort: dicRow.strPayslipNumber || "",
        intPayslipRowID: dicRow.intID,
        strRunName: dicRow.strRunName,
        dtPayrollMonth: formatMonth(dicRow.dtPayrollMonth),
        dtPayrollMonthSortValue: dicRow.dtPayrollMonth ? new Date(dicRow.dtPayrollMonth).getTime() : 0,
        decGrossEarningsAmount: formatCurrency(dicRow.decGrossEarningsAmount),
        decGrossEarningsAmountSortValue: Number(dicRow.decGrossEarningsAmount ?? 0),
        decEmployeeDeductionTotal: formatCurrency(dicRow.decEmployeeDeductionTotal),
        decEmployeeDeductionTotalSortValue: Number(dicRow.decEmployeeDeductionTotal ?? 0),
        decTaxTotal: formatCurrency(dicRow.decTaxTotal),
        decTaxTotalSortValue: Number(dicRow.decTaxTotal ?? 0),
        decNetPayAmount: formatCurrency(dicRow.decNetPayAmount),
        decNetPayAmountSortValue: Number(dicRow.decNetPayAmount ?? 0),
        decEmployerContributionTotal: formatCurrency(dicRow.decEmployerContributionTotal),
        decEmployerContributionTotalSortValue: Number(dicRow.decEmployerContributionTotal ?? 0),
        decTotalEmployerCost: formatCurrency(dicRow.decTotalEmployerCost),
        decTotalEmployerCostSortValue: Number(dicRow.decTotalEmployerCost ?? 0),
        strStatus: (
          <span
            className={styles.statusPill}
            style={getStatusPillSx(
              blnPayslipScreen
                ? dicRow.strPayslipStatus || "Processed"
                : dicRow.strRunStatus ?? ""
            )}
          >
            {blnPayslipScreen
              ? translateDynamicLabel(t, dicRow.strPayslipStatus || "Processed", "status")
              : translateDynamicLabel(t, dicRow.strRunStatus, "status")}
          </span>
        ),
        strEmailStatus: (() => {
          const dicEmail = dicLatestEmail.get(emailStatusKey(dicRow.intPayrollRunID, dicRow.intEmployeeID));
          if (!dicEmail) return <EmailStatusPill strStatus="NOT_SENT" />;
          const strTitle = dicEmail.strStatus === "SENT"
            ? `${dicEmail.strEmailTo ?? ""} · ${formatDateTime(dicEmail.dtSentOn)}${dicEmail.blnTestMode ? " (test)" : ""}`
            : dicEmail.strErrorMessage ?? dicEmail.strEmailTo ?? "";
          return <span title={strTitle}><EmailStatusPill strStatus={dicEmail.strStatus} /></span>;
        })(),
        strEmailStatusSort: dicLatestEmail.get(emailStatusKey(dicRow.intPayrollRunID, dicRow.intEmployeeID))?.strStatus ?? "",
        dtPayslipGeneratedOn: formatDateTime(dicRow.dtPayslipGeneratedOn),
        dtPayslipGeneratedOnSortValue: dicRow.dtPayslipGeneratedOn ? new Date(dicRow.dtPayslipGeneratedOn).getTime() : 0,
        details: blnEssMode ? (
          <IconButton
            data-controlid="payroll-results.list.row.details.button"
            data-row-key={String(dicRow.intID)}
            aria-label={`${t("more_details", "More details")} ${dicRow.strPayslipNumber || ""}`}
            size="small"
            onClick={(objEvent) => { objEvent.stopPropagation(); setObjDetailsRow(dicRow); }}
          >
            <MoreHorizRoundedIcon fontSize="small" />
          </IconButton>
        ) : null,
      })),
    // blnCanSwitchPayslipView: the payslip links must see the user's payslip view rights once loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [blnCanAccessResults, blnEssMode, blnPayslipScreen, lstFilteredRows, objRouter, t, blnCanSwitchPayslipView, blnBulkSelect, lstSelectedRowIDs, dicLatestEmail]
  );

  const lstTableColumns = useMemo<CommonTableColumn<(typeof lstTableRows)[number]>[]>(() => {
    const lstColumns: CommonTableColumn<(typeof lstTableRows)[number]>[] = [
      { field: "strEmployeeName", headerName: t("employee_name", "Employee Name"), width: 220, sortAccessor: (dicRow) => dicRow.strEmployeeNameSort },
      { field: "strEmployeeCode", headerName: t("employee_code", "Employee Code"), sortAccessor: (dicRow) => dicRow.strEmployeeCodeSort },
      { field: "strRunName", headerName: t("payroll_run", "Payroll Run"), width: 220 },
      { field: "dtPayrollMonth", headerName: t("payroll_month", "Payroll Month"), width: 140, sortAccessor: (dicRow) => dicRow.dtPayrollMonthSortValue },
      { field: "decGrossEarningsAmount", headerName: t("gross_earnings", "Gross Earnings"), align: "right", width: 160, sortAccessor: (dicRow) => dicRow.decGrossEarningsAmountSortValue },
      { field: "decEmployeeDeductionTotal", headerName: t("employee_deductions", "Employee Deductions"), align: "right", width: 180, sortAccessor: (dicRow) => dicRow.decEmployeeDeductionTotalSortValue },
      { field: "decTaxTotal", headerName: t("tax", "Tax"), align: "right", width: 140, sortAccessor: (dicRow) => dicRow.decTaxTotalSortValue },
      { field: "decNetPayAmount", headerName: t("net_pay", "Net Pay"), align: "right", width: 150, sortAccessor: (dicRow) => dicRow.decNetPayAmountSortValue },
      { field: "decEmployerContributionTotal", headerName: t("employer_contribution", "Employer Contributions"), align: "right", width: 190, sortAccessor: (dicRow) => dicRow.decEmployerContributionTotalSortValue },
      { field: "decTotalEmployerCost", headerName: t("total_employer_cost", "Total Employer Cost"), align: "right", width: 190, sortAccessor: (dicRow) => dicRow.decTotalEmployerCostSortValue },
    ];

    // Payroll results screen: the employee name (first column) opens the result.
    if (blnPayslipScreen) {
      const lstPayslipDetails: CommonTableColumn<(typeof lstTableRows)[number]>[] = blnEssMode ? [
        { field: "dtPayrollMonth", headerName: t("payroll_month", "Payroll Month"), width: 130, sortAccessor: (dicRow) => dicRow.dtPayrollMonthSortValue },
        { field: "decGrossEarningsAmount", headerName: t("gross_earnings", "Gross Earnings"), align: "right", width: 140, sortAccessor: (dicRow) => dicRow.decGrossEarningsAmountSortValue },
        { field: "decNetPayAmount", headerName: t("net_pay", "Net Pay"), align: "right", width: 140, sortAccessor: (dicRow) => dicRow.decNetPayAmountSortValue },
      ] : [
        ...lstColumns,
        { field: "dtPayslipGeneratedOn", headerName: t("generated_on", "Generated On"), width: 180, sortAccessor: (dicRow) => dicRow.dtPayslipGeneratedOnSortValue },
      ];
      return [
        ...(blnBulkSelect ? [{
          field: "rowSelect",
          headerName: (
            <Checkbox
              size="small"
              checked={blnAllRowsSelected}
              indeterminate={lstSelectedRows.length > 0 && !blnAllRowsSelected}
              disabled={lstFilteredRows.length === 0}
              onChange={toggleAllRowsSelected}
              inputProps={{
                "aria-label": t("select_all_payslips", "Select all payslips"),
                "data-controlid": "payroll-results.list.select-all.checkbox",
              } as InputHTMLAttributes<HTMLInputElement>}
            />
          ),
          sortable: false,
          filterable: false,
          exportable: false,
          width: 56,
        }] as CommonTableColumn<(typeof lstTableRows)[number]>[] : []),
        { field: "strPayslipNumber", headerName: t("payslip_no", "Payslip No."), width: 190, filterable: false, sortAccessor: (dicRow) => String(dicRow.strPayslipNumberSort) },
        ...lstPayslipDetails,
        { field: "strStatus", headerName: t("status", "Status"), sortable: false, filterable: false, width: 140 },
        ...(blnSearchFirst ? [{ field: "strEmailStatus" as const, headerName: t("email_status", "Email Status"), filterable: false, width: 130, sortAccessor: (dicRow: (typeof lstTableRows)[number]) => dicRow.strEmailStatusSort }] : []),
        ...(blnEssMode ? [{ field: "details" as const, headerName: "", sortable: false, filterable: false, exportable: false, width: 70 }] : []),
      ];
    }

    return [
      ...lstColumns,
      { field: "strStatus", headerName: t("run_status", "Run Status"), sortable: false, filterable: false, width: 140 },
    ];
    // The select-all checkbox follows the selection and the rows on screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnEssMode, blnPayslipScreen, t, blnBulkSelect, blnAllRowsSelected, lstSelectedRows.length, lstFilteredRows.length]);

  const strPayGroup = t("payroll_information", "Payroll Information");
  const strAmountsGroup = t("payroll_amounts", "Payroll Amounts");
  const lstPayslipReportColumns = useMemo<RegisterViewerColumn<(typeof lstTableRows)[number]>[]>(() =>
    lstTableColumns.map((column) => {
      const field = column.field;
      const isSelection = field === "rowSelect";
      const isEmployeeColumn = isSelection || field === "strEmployeeName" || field === "strEmployeeCode";
      return {
        strKey: field,
        strLabel: isSelection ? t("select", "Select") : registerNodeText(column.headerName),
        headerContent: isSelection ? column.headerName : undefined,
        strGroup: isEmployeeColumn ? "Employee Information" : field.startsWith("dec") ? strAmountsGroup : strPayGroup,
        intScreenWidth: column.width ?? 140,
        strAlign: column.align,
        fnCell: (row) => row[field],
        fnSort: column.sortable === false ? undefined : column.sortAccessor ?? ((row) => registerNodeText(row[field])),
      };
    }), [lstTableColumns, strAmountsGroup, strPayGroup, t]);

  const blnBusy =
    blnRightsLoading ||
    blnPageInitializing ||
    (blnLoading && (!blnUseOpeningFilterDialog || !blnHasLoadedRows)) ||
    // Filters wait while a payslip is generating in the viewer below them.
    objPayslipOpening !== null;

  // Reports > Payslips: filters edited after Search mark the list out of date until Search.
  const blnFiltersChanged = useReportFiltersChanged(dicSearchDraft, dicSearchApplied, blnSearchFirst && blnHasLoadedRows && !blnBusy);

  function applySearch() {
    if (blnBusy) return;
    if ((blnSearchFirst || blnResultsSearchFirst) && !hasPayslipSearchCriteria(dicSearchDraft)) {
      // With rows on screen the prompt is not visible, so say it as a message.
      if (blnResultsSearchFirst && blnHasLoadedRows) setStrError(strResultsCriteriaMessage);
      setBlnShowCriteriaHint(true);
      return;
    }
    setBlnShowCriteriaHint(false);
    applyFilters(dicSearchDraft);
  }

  // Reports > Payslips: an opened payslip shows like the CTC Statement - the breadcrumbs and
  // filters stay fixed on top and the framed viewer (Export / Print / zoom / full screen) opens
  // below them in place of the list. While the payslip is fetched the viewer shows
  // "Generating report...". The list stays mounted, only hidden; the page's Back button (top right)
  // closes the payslip and returns to the same search, page and selection.
  function closePayslipViewer() {
    setPayslipPreview(null);
    setPayslipPreviewError("");
    setObjSelectedPreview(null);
  }
  const objPayslipViewer = objPayslipOpening ? (
    <FormattedViewer
      title={t("payslip", "Payslip")}
      busy
      status={{ state: "loading", heading: t("generating_payslip", "Generating payslip…"), detail: `${t("preparing_payslip_for", "Preparing the payslip for")} ${objPayslipOpening.context}.` }}
    />
  ) : payslipPreview ? (() => {
    const { row, html, view } = payslipPreview;
    const switchView = getPayslipSwitchView(view, blnCanSwitchPayslipView);
    const fileName = buildPayslipFileName("payslip", row.strPayslipNumber, row.strEmployeeCode, row.dtPayrollMonth?.slice(0, 7));
    const taxUrl = `/reports/payslips/${row.strRecordUUID}/tax-information?backRoute=%2Freports%2Fpayslips`;
    const busy = intPayslipActionID !== null;
    return <FormattedPayslipPreview
      unframedPreview
      documentId={row.strRecordUUID}
      documentView={view}
      fileName={fileName}
      strHtml={html}
      strTaxInformationUrl={taxUrl}
      strView={switchView}
      onViewChange={next => void openPayslipDocument(row, true, next)}
      blnViewChanging={busy}
      outputError={payslipPreviewError}
      context={`${row.strEmployeeCode} - ${row.strEmployeeName} · ${formatMonth(row.dtPayrollMonth)}`}
    />;
  })() : objSelectedPreview ? (
    <FormattedPayslipPreview
      unframedPreview
      documentId={`selected-payslips-${objSelectedPreview.count}`}
      documentView={objSelectedPreview.view}
      fileName={objSelectedPreview.fileName}
      strHtml={objSelectedPreview.html}
      context={`${objSelectedPreview.count} ${t("selected_payslips", "payslips selected")}`}
    />
  ) : null;

  return (
    <>
    <Box className={masterStyles.page}>
      {/* Payroll Results / ESS print path only; the Reports > Payslips viewer has its own loading state. */}
      <BlockingLoader blnOpen={intPayslipActionID !== null && !payslipPreview && !objPayslipOpening} strLabel={t("opening_payslip_tab", "Opening payslip...")} />
      <PayrollJobProgressDialog
        objJob={objPayslipProgress}
        strTitle={t("preparing_latest_payslip", "Preparing latest payslip...")}
        strFallbackPhaseLabel={t("preparing_latest_payslip", "Preparing latest payslip")}
        strEmployeesLabel={t("job_employees", "employees")}
        fnTranslate={t}
      />
      <MasterBreadcrumbs
        objBreadcrumbs={blnReportsPayslips
          ? <ReportBreadcrumbs onBack={objPayslipViewer ? closePayslipViewer : undefined} />
          : undefined}
        strSection={blnPayslipScreen && blnEssMode ? t("ess_breadcrumb_section", "Employee Services") : t("breadcrumb_section", "Payroll")}
        strTitle={blnPayslipScreen
          ? (blnEssMode
              ? t("ess_breadcrumbs", "My Payslips")
              : t("payslip_breadcrumbs", "Payslips"))
          : t("payroll_results_breadcrumbs", "Payroll Results")}
        lstNotices={[
          !blnBusy && !blnCanAccessResults && !strError
            ? { strKey: "access-denied", strSeverity: "warning", objMessage: t("access_denied", "Payroll result view access is not available for your user group.") }
            : null,
          { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
        ]}
      />

      <Box className={masterStyles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
        {blnPayslipScreen ? (
          <Box
            className={masterStyles.searchRow}
            aria-busy={blnBusy}
            onKeyDown={onSearchEnter(applySearch)}
            sx={{
              alignItems: "center",
              "&&": {
                gridTemplateColumns: blnEssMode
                  ? { xs: "minmax(0, 1fr) max-content max-content", md: "minmax(220px, 320px) max-content max-content" }
                  : { xs: "repeat(2, minmax(0, 1fr))", md: "minmax(150px, 0.8fr) minmax(170px, 1.1fr) minmax(200px, 1.3fr) minmax(150px, 1fr) minmax(150px, 1fr) max-content max-content max-content max-content max-content max-content" },
              },
              "& .MuiButton-root": { alignSelf: "center", whiteSpace: "nowrap" },
            }}
          >
            {/* Single-value filters: payroll month (calendar, as on the Salary Register), employee,
                department, location. ESS is already scoped to the logged-in employee: month only. */}
            <ReportMonthField
              strLabel={t("payroll_month", "Payroll Month")}
              strValue={getPayslipMonthKeys(dicSearchDraft.strPayrollMonth)[0] ?? ""}
              fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strPayrollMonth: strValue }))}
              strControlId="payroll-results.list.payroll-month.input"
              blnDisabled={blnBusy}
              strMax={blnSearchFirst ? getLatestLookupMonth(objFilterLookup) || undefined : undefined}
            />
            {!blnEssMode ? (
              <>
                {/* The picked month's runs; picked on its own when the month has only one. */}
                <PayrollRunFilter
                  strLabel={t("payroll_run", "Payroll Run")}
                  strMonth={getPayslipMonthKeys(dicSearchDraft.strPayrollMonth)[0] ?? ""}
                  strValue={dicSearchDraft.strSearchRun}
                  fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchRun: strValue }))}
                  lstOptions={buildPayslipRunFilterOptions(dicPayslipFilterOptions.lstRuns)}
                  blnOptionsReady={!blnSearchFirst || objFilterLookup !== null}
                  strControlId="payroll-results.list.payroll-run.select"
                  blnDisabled={blnBusy}
                />
                <SingleSelectFilter strLabel={t("employee", "Employee")} strValue={dicSearchDraft.strSearchEmployee} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchEmployee: strValue }))} lstOptions={dicPayslipFilterOptions.lstEmployees} strPlaceholder={t("employee_search_placeholder", "Search by employee code or name")} strControlId="payroll-results.list.employee-search.input" blnDisabled={blnBusy} />
                <SingleSelectFilter strLabel={t("department", "Department")} strValue={dicSearchDraft.strDepartment} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strDepartment: strValue }))} lstOptions={dicPayslipFilterOptions.lstDepartments} strPlaceholder={t("department", "Department")} strControlId="payroll-results.list.department.input" blnDisabled={blnBusy} />
                <SingleSelectFilter strLabel={t("location", "Location")} strValue={dicSearchDraft.strLocation} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strLocation: strValue }))} lstOptions={dicPayslipFilterOptions.lstLocations} strPlaceholder={t("location", "Location")} strControlId="payroll-results.list.location.input" blnDisabled={blnBusy} />
              </>
            ) : null}
            <Box className={masterStyles.searchActions}>
              <Button controlId="payroll-results.list.search.button" className={masterStyles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={applySearch} disabled={blnBusy}>
                {blnEssMode ? t("search", "Search") : t("generate", "Generate")}
              </Button>
            </Box>
            <Box className={masterStyles.searchActions}>
              <Button controlId="payroll-results.list.clear.button" className={masterStyles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnBusy}>
                {t("clear", "Clear")}
              </Button>
            </Box>
            {blnBulkSelect ? (
              <Box className={masterStyles.searchActions}>
                <Button
                  controlId="payroll-results.list.open-selected.button"
                  className={masterStyles.secondaryButton}
                  startIcon={<VisibilityRoundedIcon />}
                  onClick={() => { void openSelectedPayslips(); }}
                  disabled={blnBusy || blnBulkDownloading || lstSelectedRows.length === 0}
                >
                  {lstSelectedRows.length > 0
                    ? `${t("open_selected", "Open selected")} (${lstSelectedRows.length})`
                    : t("open_selected", "Open selected")}
                </Button>
              </Box>
            ) : null}
            {blnBulkSelect && objEmailPermissions?.blnCanEmail ? (
              <Box className={masterStyles.searchActions}>
                <Button
                  controlId="payroll-results.list.send-email.button"
                  className={masterStyles.secondaryButton}
                  startIcon={<MailOutlineRoundedIcon />}
                  onClick={openSendEmail}
                  disabled={blnBusy || lstSelectedRows.length === 0}
                >
                  {lstSelectedRows.length > 0
                    ? `${t("send_email", "Send Email")} (${lstSelectedRows.length})`
                    : t("send_email", "Send Email")}
                </Button>
              </Box>
            ) : null}
            {blnBulkSelect && objEmailPermissions ? (
              <Box className={masterStyles.searchActions}>
                <Button
                  controlId="payroll-results.list.email-log.button"
                  className={masterStyles.secondaryButton}
                  startIcon={<HistoryRoundedIcon />}
                  onClick={() => setBlnEmailLogOpen(true)}
                  disabled={blnBusy || lstEmailRunIDs.length === 0}
                >
                  {t("email_log", "Email Log")}
                </Button>
              </Box>
            ) : null}
            {blnSearchFirst ? (
              // Leave balance panel of Format 1 / Format 3 payslips opened from this screen.
              <FormControlLabel
                sx={{ m: 0, whiteSpace: "nowrap" }}
                control={
                  <Switch
                    size="small"
                    checked={blnShowLeaveBalance}
                    onChange={(objEvent) => setBlnShowLeaveBalance(objEvent.target.checked)}
                    disabled={blnBusy}
                    inputProps={{ "data-controlid": "payroll-results.list.show-leave-balance.switch" } as InputHTMLAttributes<HTMLInputElement>}
                  />
                }
                label={t("show_leave_balance", "Show Leave Balance")}
              />
            ) : null}
          </Box>
        ) : (
          <Box
            className={masterStyles.searchRow}
            aria-busy={blnBusy}
            onKeyDown={onSearchEnter(applySearch)}
            sx={{
              alignItems: "center",
              "&&": { gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "minmax(220px, 1.4fr) minmax(150px, 0.8fr) minmax(200px, 1.2fr) minmax(130px, 0.7fr) max-content max-content" } },
              "& .MuiButton-root": { alignSelf: "center", whiteSpace: "nowrap" },
            }}
          >
            <ReportMultiSelectField
              blnCompact
              disabled={blnBusy}
              label={t("payroll_run", "Payroll Run")}
              value={dicSearchDraft.strSearchRun}
              onChange={(strValue) => setDicSearchDraft((dicPrevious) => selectResultRuns(dicPrevious, strValue, lstResultsRuns))}
              options={lstResultsRunOptions}
              fnGetLabel={(strRun) => dicResultsRunNames.get(strRun) ?? strRun}
              placeholder={t("run_select_placeholder", "Select payroll run")}
              controlId="payroll-results.list.run.input"
            />
            <ReportMonthField
              strLabel={t("payroll_month", "Payroll Month")}
              strValue={dicSearchDraft.strPayrollMonth}
              fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => selectResultMonth(dicPrevious, strValue, lstResultsRuns))}
              strControlId="payroll-results.list.month.input"
              blnDisabled={blnBusy}
              strMax={strLatestResultsMonth || undefined}
            />
            <ReportMultiSelectField
              blnCompact
              disabled={blnBusy}
              label={t("employee", "Employee")}
              value={dicSearchDraft.strSearchEmployee}
              onChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchEmployee: strValue }))}
              options={lstResultsEmployeeOptions}
              placeholder={t("employee_search_placeholder", "Search by employee code or name")}
              controlId="payroll-results.list.employee-search.input"
            />
            <AutoSelectSingleOption lstValues={lstResultsStatusOptions} value={dicSearchDraft.strStatus === "All" ? "" : dicSearchDraft.strStatus} onSelect={(v) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strStatus: v as SearchForm["strStatus"] }))} blnDisabled={blnBusy} />
            <TextField
              className="app-mui-text-field"
              size="small"
              select
              label={t("run_status", "Run Status")}
              value={dicSearchDraft.strStatus}
              onChange={(objEvent) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strStatus: objEvent.target.value as SearchForm["strStatus"] }))}
              disabled={blnBusy}
              InputProps={{ endAdornment: selectClearAdornment(dicSearchDraft.strStatus === "All" ? "" : dicSearchDraft.strStatus, () => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strStatus: "All" as SearchForm["strStatus"] })), blnBusy, t("run_status", "Run Status")) }}
              fullWidth
            >
              <MenuItem value="All">{t("status_all", "All statuses")}</MenuItem>
              {lstResultsStatusOptions.map((strStatus) => (
                <MenuItem key={strStatus} value={strStatus}>{translateDynamicLabel(t, strStatus, "status")}</MenuItem>
              ))}
            </TextField>
            <Box className={masterStyles.searchActions}>
              <Button controlId="payroll-results.list.search.button" className={masterStyles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={applySearch} disabled={blnBusy}>
                {t("search", "Search")}
              </Button>
            </Box>
            <Box className={masterStyles.searchActions}>
              <Button controlId="payroll-results.list.clear.button" className={masterStyles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnBusy}>
                {t("clear", "Clear")}
              </Button>
            </Box>
          </Box>
        )}
        {/* Payroll Results: the Payslips report shows its own indicator in the grid toolbar. */}
      </Box>

      <PayrollDataChangedNotice objFreshness={objPayrollFreshness} onRefresh={() => { if (!blnResultsSearchFirst || blnHasLoadedRows) void loadResults(); }} blnRefreshing={blnBusy} />

      {objPayslipViewChooser}

      {blnBulkSelect ? (
        <>
          <PayslipEmailDialog
            blnOpen={lstEmailItems !== null}
            lstItems={lstEmailItems ?? []}
            objPermissions={objEmailPermissions}
            onClose={(blnChanged) => {
              setLstEmailItems(null);
              if (blnChanged) setIntEmailReload((intValue) => intValue + 1);
            }}
          />
          <PayslipEmailLogDialog
            blnOpen={blnEmailLogOpen}
            lstRunIDs={lstEmailRunIDs}
            blnCanRetry={Boolean(objEmailPermissions?.blnCanEmail)}
            onClose={() => {
              setBlnEmailLogOpen(false);
              // The log may have shown newer outcomes (or a retry); refresh the column either way.
              setIntEmailReload((intValue) => intValue + 1);
            }}
          />
        </>
      ) : null}

      {objPayslipViewer}

      <Box className={masterStyles.tableCard} sx={{ position: "relative", p: "0 !important", borderRadius: "10px !important", boxShadow: "none", ...(objPayslipViewer ? { display: "none !important" } : {}) }}>
        {blnReportsPayslips ? (
          <RegisterViewer
            title={t("header_title", "Payslips")}
            columns={lstPayslipReportColumns}
            rows={lstTableRows}
            rowKey={(row) => row.id}
            groups={["Employee Information", strPayGroup, strAmountsGroup]}
            frozenKeys={["rowSelect", "strEmployeeName", "strEmployeeCode"]}
            // Opening the screen (rights and filter lists) is not a report run: show the Generate prompt then.
            loading={blnLoading || objPayslipOpening !== null}
            hasSearched={blnHasLoadedRows}
            error={strError}
            onRetry={() => void loadResults()}
            filtersChanged={blnFiltersChanged}
            exports={canDoAny("export") ? [{
              label: "Download PDF",
              run: (view) => exportRegisterViewPdf({
                strTitle: t("header_title", "Payslips"),
                lstColumns: lstPayslipReportColumns,
                objView: { ...view, lstColumnKeys: view.lstColumnKeys.filter((key) => key !== "rowSelect") },
              }),
            }] : []}
            exportsDisabled={blnFiltersChanged}
            onRowClick={!blnCanAccessResults ? undefined : (row) => {
              const sourceRow = lstFilteredRows.find((candidate) => candidate.intID === row.intPayslipRowID);
              if (sourceRow && intPayslipActionID === null) void openPayslipDocument(sourceRow, true);
            }}
            pageSizes={[25, 50, 100]}
            pageResetKey={lstFilteredRows}
            showTotals={false}
            suspendFullscreen={Boolean(objPayslipViewer)}
            searchPrompt={t("generate_payslip_filters_prompt", "Select a payroll month, employee, department or location, then click Generate to view payslips.")}
            emptyMessage={t("no_payslips_for_filters", "No payslips found for the selected filters.")}
            controlPrefix="reports.payslips"
          />
        ) : blnBusy ? (
          <MasterGridSkeleton strControlId="payroll-results.list.skeleton" intColumns={8} />
        ) : (blnSearchFirst || blnResultsSearchFirst) && !blnHasLoadedRows ? (
          <Box
            data-controlid="payroll-results.list.select-criteria"
            sx={{ py: 8, px: 2, textAlign: "center" }}
          >
            <SearchRoundedIcon sx={{ fontSize: 40, color: blnShowCriteriaHint ? "#d97706" : "#94a3b8", mb: 1 }} />
            <Typography sx={{ fontWeight: 600, color: blnShowCriteriaHint ? "#b45309" : "#334155" }}>
              {blnResultsSearchFirst
                ? strResultsCriteriaMessage
                : blnEssMode
                  ? t("select_payslip_filters_prompt_v2", "Select a payroll month, employee, department or location, then click Search to view payslips.")
                  : t("generate_payslip_filters_prompt", "Select a payroll month, employee, department or location, then click Generate to view payslips.")}
            </Typography>
          </Box>
        ) : (
        <CommonTable toolbarNotice={<ListFiltersChangedNotice blnInline objDraft={dicSearchDraft} objApplied={dicSearchApplied} blnHasResult={blnResultsSearchFirst && blnHasLoadedRows && !blnBusy} strControlId="payroll-results.list.filters-changed.notice" />}
          className={blnPayslipScreen && !blnEssMode ? reportTableStyles.columnDividers : undefined}
          columns={lstTableColumns}
          rows={lstTableRows}
          rowIdField="id"
          exportFileName={blnPayslipScreen ? "payslips" : "payroll-results"}
          showExportOptions={canDoAny("export")}
          exportFormats={blnPayslipScreen ? ["pdf"] : undefined}
          showPaginationSummary
          emptyMessage={blnSearchFirst
            ? t("no_payslips_for_filters", "No payslips found for the selected filters.")
            : blnPayslipScreen
            ? t(
                "empty_generated_payslip_message",
                "No generated payslips found. Generate payslips from a processed payroll run first."
              )
            : t(
                "empty_message",
                "No payroll results found for the current filters."
              )}
          testIdPrefix="payroll-results.list"
          toolbarLeft={blnFiltersChanged ? <FiltersChangedIndicator strControlId="reports.payslips.filters-changed" /> : undefined}
          onRowClick={!blnCanAccessResults ? undefined : (dicRow) => {
            if (!blnPayslipScreen) {
              openResult(dicRow.strRecordUUID);
              return;
            }
            const dicSourceRow = lstFilteredRows.find((dicCandidate) => dicCandidate.intID === dicRow.intPayslipRowID);
            if (dicSourceRow && intPayslipActionID === null) void openPayslipDocument(dicSourceRow, true);
          }}
          minTableWidth={blnPayslipScreen ? 0 : 1400}
          wrapColumnHeaders={blnPayslipScreen ? false : undefined}
          hideRowClickHint
          getRowSx={() => dicMasterRowSx}
          sx={{ p: 0, boxShadow: "none", background: "transparent" }}
        />
        )}
      </Box>

      {blnEssMode && <Drawer anchor="right" open={Boolean(objDetailsRow)} onClose={() => setObjDetailsRow(null)} PaperProps={{ className: masterStyles.employeeDetailsDrawer, "data-controlid": "payroll-results.list.details.drawer" } as object}>
        {objDetailsRow ? <>
          <Box className={masterStyles.employeeDetailsHeader}>
            <Box>
              <Typography variant="h6" fontWeight={700}>{objDetailsRow.strPayslipNumber || "-"}</Typography>
              <Typography color="text.secondary">{`${objDetailsRow.strEmployeeName} (${objDetailsRow.strEmployeeCode}) · ${formatMonth(objDetailsRow.dtPayrollMonth)}`}</Typography>
            </Box>
            <IconButton data-controlid="payroll-results.list.details.close.button" aria-label={t("close", "Close")} onClick={() => setObjDetailsRow(null)}><ClearRoundedIcon /></IconButton>
          </Box>
          <Box className={masterStyles.employeeDetailsContent}>
            {[
              [t("payroll_run", "Payroll Run"), objDetailsRow.strRunName],
              [t("gross_earnings", "Gross Earnings"), formatCurrency(objDetailsRow.decGrossEarningsAmount)],
              [t("employee_deductions", "Employee Deductions"), formatCurrency(objDetailsRow.decEmployeeDeductionTotal)],
              [t("tax", "Tax"), formatCurrency(objDetailsRow.decTaxTotal)],
              [t("net_pay", "Net Pay"), formatCurrency(objDetailsRow.decNetPayAmount)],
              [t("employer_contribution", "Employer Contributions"), formatCurrency(objDetailsRow.decEmployerContributionTotal)],
              [t("total_employer_cost", "Total Employer Cost"), formatCurrency(objDetailsRow.decTotalEmployerCost)],
              [t("generated_on", "Generated On"), formatDateTime(objDetailsRow.dtPayslipGeneratedOn)],
            ].map(([strLabel, strValue]) => (
              <Box key={strLabel} className={masterStyles.employeeDetailsField}>
                <Typography color="text.secondary" variant="body2">{strLabel}</Typography>
                <Typography>{strValue || "-"}</Typography>
              </Box>
            ))}
          </Box>
        </> : null}
      </Drawer>}

      <CommonPayrollDialog
        blnOpen={Boolean(objPreviewRecord)}
        onClose={() => setObjPreviewRecord(null)}
        strTitle={objPreviewRecord?.strEmployeeName ?? t("preview_title", "Payroll Result")}
        strSecondaryLabel={t("close", "Close")}
        blnHidePrimary
        maxWidth="lg"
        paperClassName={styles.dialogPaper}
        nodeContent={
          objPreviewRecord ? (
            <Stack spacing={2}>
              <Box
                sx={{
                  display: "grid",
                  gap: 1.25,
                  gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                }}
              >
                <Box>
                  <Typography sx={{ color: "#64748b", fontSize: "0.82rem" }}>
                    {t("employee", "Employee")}
                  </Typography>
                  <Typography sx={{ fontWeight: 700 }}>
                    {objPreviewRecord.strEmployeeName} ({objPreviewRecord.strEmployeeCode})
                  </Typography>
                </Box>
                <Box>
                  <Typography sx={{ color: "#64748b", fontSize: "0.82rem" }}>
                    {t("payroll_run", "Payroll Run")}
                  </Typography>
                  <Typography sx={{ fontWeight: 700 }}>
                    {objPreviewRecord.strRunName || objPreviewRecord.strRunCode}
                  </Typography>
                </Box>
              </Box>
              <Box
                sx={{
                  display: "grid",
                  gap: 1.25,
                  gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" },
                }}
              >
                <Box>
                  <Typography sx={{ color: "#64748b", fontSize: "0.82rem" }}>
                    {t("gross_earnings", "Gross Earnings")}
                  </Typography>
                  <Typography sx={{ fontWeight: 700 }}>
                    {formatCurrency(objPreviewRecord.decGrossEarningsAmount)}
                  </Typography>
                </Box>
                <Box>
                  <Typography sx={{ color: "#64748b", fontSize: "0.82rem" }}>
                    {t("employee_deductions", "Employee Deductions")}
                  </Typography>
                  <Typography sx={{ fontWeight: 700 }}>
                    {formatCurrency(objPreviewRecord.decEmployeeDeductionTotal)}
                  </Typography>
                </Box>
                <Box>
                  <Typography sx={{ color: "#64748b", fontSize: "0.82rem" }}>
                    {t("tax", "Tax")}
                  </Typography>
                  <Typography sx={{ fontWeight: 700 }}>
                    {formatCurrency(objPreviewRecord.decTaxTotal)}
                  </Typography>
                </Box>
                <Box>
                  <Typography sx={{ color: "#64748b", fontSize: "0.82rem" }}>
                    {t("net_pay", "Net Pay")}
                  </Typography>
                  <Typography sx={{ fontWeight: 700 }}>
                    {formatCurrency(objPreviewRecord.decNetPayAmount)}
                  </Typography>
                </Box>
              </Box>
              <Box>
                <Typography sx={{ color: "#64748b", fontSize: "0.82rem" }}>
                  {t("status", "Status")}
                </Typography>
                <Typography sx={{ fontWeight: 700 }}>
                  {translateDynamicLabel(t, objPreviewRecord.strStatus, "status")}
                </Typography>
              </Box>
              <Box>
                <Typography sx={{ color: "#64748b", fontSize: "0.82rem" }}>
                  {t("remarks", "Remarks")}
                </Typography>
                <Typography sx={{ fontWeight: 700 }}>
                  {objPreviewRecord.strRemarks || "-"}
                </Typography>
              </Box>
              <Box>
                <Typography sx={{ color: "#64748b", fontSize: "0.82rem", mb: 0.75 }}>
                  {t("result_lines", "Result Lines")}
                </Typography>
                <Box sx={{ border: "1px solid #d9e6ef", borderRadius: 2, overflow: "hidden" }}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>{t("component", "Component")}</th>
                        <th>{t("category", "Category")}</th>
                        <th>{t("line_type", "Line Type")}</th>
                        <th>{t("amount", "Amount")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lstPreviewLines.length === 0 ? (
                        <tr>
                          <td colSpan={4} className={styles.emptyState}>
                            {t("no_lines", "No payroll result lines recorded.")}
                          </td>
                        </tr>
                      ) : null}
                      {lstPreviewLines.map((dicLine) => (
                        <tr key={dicLine.intID}>
                          <td>{translateDynamicLabel(t, dicLine.strComponentName || dicLine.strComponentCode)}</td>
                          <td>{translateDynamicLabel(t, dicLine.strComponentCategory)}</td>
                          <td>{translateDynamicLabel(t, dicLine.strLineType)}</td>
                          <td>{formatCurrency(dicLine.decAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Box>
              </Box>
            </Stack>
          ) : null
        }
      />
    </Box>
    </>
  );
}
