"use client";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import EventAvailableRoundedIcon from "@mui/icons-material/EventAvailableRounded";
import EventRepeatRoundedIcon from "@mui/icons-material/EventRepeatRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import {
  Alert,
  Box,
  Button,
  Chip,
  InputAdornment,
  Link,
  MenuItem,
  TextField,
  Tooltip,
  Typography
} from "@mui/material";
import Snackbar from "@/components/shared/AppSnackbar";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import { MasterBreadcrumbs, MasterGridSkeleton, MasterStatusPill, dicMasterRowSx, onSearchEnter } from "@/components/master/MasterListUi";
import styles from "@/components/master/MasterScreen.module.css";
import { withBasePath } from "@/lib/basePath";
import EmployeeFilterSelect, { type EmployeeFilterOption } from "@/components/shared/EmployeeFilterSelect";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import BlockingLoader from "@/components/shared/BlockingLoader";
import PayrollInputAttendanceArrearDialog from "@/features/payroll/components/PayrollInputAttendanceArrearDialog";
import PayrollInputPayableDaysImportDialog from "@/features/payroll/components/PayrollInputPayableDaysImportDialog";
import PayrollInputTdsImportDialog from "@/features/payroll/components/PayrollInputTdsImportDialog";
import { FetchAttendanceResultDialog } from "@/features/payroll/components/PayrollRunCheckDialogs";
import { attendancePayrollService } from "@/features/payroll/services/attendancePayrollService";
import { employeePayrollInputService } from "@/features/payroll/services/employeePayrollInputService";
import { payableDaysImportService, type PayableDaysImportStatus } from "@/features/payroll/services/payableDaysImportService";
import { payrollRunService } from "@/features/payroll/services/payrollRunService";
import { tdsService, type TdsImportStatus } from "@/features/payroll/services/tdsService";
import type {
  AttendanceIntegrationStatusRecord,
  AttendanceValidateRunResult,
  EmployeePayrollInputListRecord,
  PayrollRunOption,
  PayrollRunPermissions,
} from "@/features/payroll/types";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import {
  formatPayrollRunStatus,
  readPayrollInputListSearch,
  savePayrollInputListSearch,
  type PayrollInputListSearch,
} from "@/features/payroll/utils/payrollInputListSearch";
import { buildRunNameLabels } from "@/features/payroll/utils/payrollRunName";
import { formatPayrollMonth, payrollMonthSortValue } from "@/lib/payrollMonth";
import { AutoSelectSingleOption, selectClearAdornment } from "@/Common/components/SelectSingleOptionHelpers";

type SearchForm = PayrollInputListSearch;

type ToastState = {
  blnOpen: boolean;
  strMessage: string;
  strSeverity: "success" | "error";
};

const dicEmptySearch: SearchForm = {
  strSearchEmployee: "",
  intPayrollRunID: null,
};
const strInputCriteriaMessage = "Select a payroll run and/or an employee, then click Search.";

function hasInputSearchCriteria(objFilters: SearchForm) {
  return Boolean(objFilters.intPayrollRunID || objFilters.strSearchEmployee.trim());
}

const lstEmployeePayrollInputModuleCodes =["EMPLOYEE_PAYROLL_INPUT", "EMPLOYEE_PAYROLL_INPUTS", "PAYROLL_INPUT", "PAYROLL_INPUTS"];
// Fetch from Attendance (formerly the separate "Attendance & Leave Inputs" screen): the same rights
// the backend checks for /attendance/validate. There is no Finalize step: the fetch is the final load.
const lstAttendanceInputModuleCodes = [
  "PAYROLL_ATTENDANCE_INTEGRATION",
  "PAYROLL_ATTENDANCE",
  "ATTENDANCE_PAYROLL_INTEGRATION",
  "ATTENDANCE_LEAVE_INPUTS",
  "ATTENDANCE_LEAVE_INPUT",
  "PAYROLL_RUN",
  "PAYROLL_RUNS",
];
const STR_ATTENDANCE_ISSUE_PREFIX = "PAY_";

function formatNumber(decValue: number | null) {
  if (decValue === null) {
    return "-";
  }
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(decValue);
}

/**
 * "Payable days: 48 of 49 loaded" after an import or a fetch: green when everyone in the run has
 * payable days, amber otherwise. The tooltip says where the days came from and who is missing.
 */
function PayableDaysLoadedChip({ objStatus, t }: { objStatus: PayableDaysImportStatus; t: (strKey: string, strFallback: string) => string }) {
  const intScope = objStatus.intScopeEmployeeCount ?? 0;
  const intLoaded = objStatus.intEmployeesWithPayableDays ?? 0;
  const intMissing = objStatus.intEmployeesMissingPayableDays ?? 0;
  const dicSources = objStatus.dicPayableDaysSources;
  const lstMissing = objStatus.lstEmployeesMissingPayableDays ?? [];
  const objTooltip = (
    <Box sx={{ fontSize: "0.8rem" }}>
      {dicSources ? (
        <Box>
          {t("payable_days_source_imported", "Imported")}: {dicSources.intImported} · {t("payable_days_source_fetched", "Fetched from attendance")}: {dicSources.intFetched} · {t("payable_days_source_entered", "Entered")}: {dicSources.intEntered}
        </Box>
      ) : null}
      {intMissing > 0 ? (
        <Box sx={{ mt: 0.5 }}>
          {t("payable_days_missing_for", "Missing")}: {lstMissing.map((objItem) => objItem.strEmployeeCode).join(", ")}
          {intMissing > lstMissing.length ? ` +${intMissing - lstMissing.length} ${t("more", "more")}` : ""}
        </Box>
      ) : null}
    </Box>
  );
  return (
    <Tooltip title={objTooltip} arrow>
      <Chip
        size="small"
        data-controlid="employee-payroll-input.list.payable-days-loaded.chip"
        color={intMissing > 0 ? "warning" : "success"}
        label={`${t("payable_days_loaded_label", "Payable days")}: ${intLoaded} ${t("of", "of")} ${intScope} ${t("payable_days_loaded_tail", "loaded")}`}
      />
    </Tooltip>
  );
}

/** One label / value pair of the run summary strip (run workspace mode). */
function RunSummaryItem({ strLabel, objValue, strTestId }: { strLabel: string; objValue: React.ReactNode; strTestId: string }) {
  return (
    <Box data-testid={strTestId} sx={{ display: "flex", flexDirection: "column", gap: 0.5, minWidth: 0 }}>
      <Typography sx={{ color: "#64748b", fontSize: "0.75rem", fontWeight: 600, lineHeight: 1.2 }}>{strLabel}</Typography>
      <Box sx={{ alignItems: "center", color: "#0f172a", display: "flex", fontSize: "0.92rem", fontWeight: 700, minHeight: 24 }}>{objValue}</Box>
    </Box>
  );
}

export default function EmployeePayrollInputListPage() {
  return (
    <Suspense fallback={<MasterGridSkeleton strControlId="employee-payroll-input.list.skeleton" intColumns={11} />}>
      <EmployeePayrollInputSearchPage />
    </Suspense>
  );
}

function EmployeePayrollInputSearchPage() {
  const objSearchParams = useSearchParams();
  const strRunID = objSearchParams.get("runId") ?? objSearchParams.get("intPayrollRunID");
  const intQueryRunID = strRunID && Number.isSafeInteger(Number(strRunID)) && Number(strRunID) > 0
    ? Number(strRunID)
    : null;
  return <EmployeePayrollInputList key={intQueryRunID ?? "all"} intInitialRunID={intQueryRunID} />;
}

function EmployeePayrollInputList({ intInitialRunID }: { intInitialRunID: number | null }) {
  // A ?runId= link opens that run; otherwise the last search of this tab comes back (e.g. after
  // saving an input), so the grid does not reopen blank.
  const dicInitialSearch = useMemo<SearchForm>(
    () => (intInitialRunID ? { ...dicEmptySearch, intPayrollRunID: intInitialRunID } : readPayrollInputListSearch() ?? dicEmptySearch),
    [intInitialRunID],
  );
  const { t } = useModuleLabels("employee-payroll-input");
  const { blnLoading: blnRightsLoading, strError: strRightsError, canDoAny, canViewAny } = useModuleActionAccess(lstEmployeePayrollInputModuleCodes);
  const [lstInputs, setLstInputs] = useState<EmployeePayrollInputListRecord[]>([]);
  const [blnLoading, setBlnLoading] = useState(true);
  const [strError, setStrError] = useState("");
  const [lstPayrollRuns, setLstPayrollRuns] = useState<PayrollRunOption[]>([]);
  const lstPayrollRunNames = useMemo(() => buildRunNameLabels(lstPayrollRuns.map((dicRun) => `${dicRun.strLabel} (${dicRun.strCode})`)), [lstPayrollRuns]);
  const [blnRunsLoading, setBlnRunsLoading] = useState(true);
  const [lstEmployeeFilterOptions, setLstEmployeeFilterOptions] = useState<EmployeeFilterOption[]>([]);
  const [strRunOptionsError, setStrRunOptionsError] = useState("");
  const [dicSearchDraft, setDicSearchDraft] =
    useState<SearchForm>(dicInitialSearch);
  const [dicSearchApplied, setDicSearchApplied] = useState<SearchForm>(dicInitialSearch);
  const [objToast, setObjToast] = useState<ToastState>({
    blnOpen: false,
    strMessage: "",
    strSeverity: "success",
  });
  const blnCanView = canViewAny() || canDoAny("list");
  const blnCanAdd = canDoAny("add");
  const blnCanExport = canDoAny("export");
  const intSelectedRunID = dicSearchApplied.intPayrollRunID;
  const {
    blnLoading: blnAttendanceRightsLoading,
    canDoAny: canDoAttendanceAction,
  } = useModuleActionAccess(lstAttendanceInputModuleCodes);
  const blnCanFetchAttendance = !blnAttendanceRightsLoading && (canDoAttendanceAction("manage") || canDoAttendanceAction("edit"));
  const [objIntegrationStatus, setObjIntegrationStatus] = useState<AttendanceIntegrationStatusRecord | null>(null);
  // Attendance issue per employee (PAY_* validation rows of the run, then the last fetch's blocked list).
  const [dicAttendanceIssues, setDicAttendanceIssues] = useState<Map<number, string>>(() => new Map());
  const [objFetchResult, setObjFetchResult] = useState<AttendanceValidateRunResult | null>(null);
  const [strAttendanceActionLabel, setStrAttendanceActionLabel] = useState("");
  // Import TDS / Import Payable Days for the searched run: the same windows and rights as the
  // payroll run screen (dicPermissions comes with the run, see loadAttendanceContext).
  const [objTdsStatus, setObjTdsStatus] = useState<TdsImportStatus | null>(null);
  const [objPayableDaysStatus, setObjPayableDaysStatus] = useState<PayableDaysImportStatus | null>(null);
  const [dicRunPermissions, setDicRunPermissions] = useState<PayrollRunPermissions | null>(null);
  const [blnVariablePayRun, setBlnVariablePayRun] = useState(false);
  const [strOpenImport, setStrOpenImport] = useState<"payableDays" | "tds" | "attendanceArrear" | null>(null);

  const loadImportStatuses = useCallback(async (intRunID: number | null) => {
    if (!intRunID || !blnCanView) {
      setObjTdsStatus(null);
      setObjPayableDaysStatus(null);
      return;
    }
    await Promise.all([
      tdsService.getImportStatus(intRunID).then(setObjTdsStatus, () => setObjTdsStatus(null)),
      payableDaysImportService.getImportStatus(intRunID).then(setObjPayableDaysStatus, () => setObjPayableDaysStatus(null)),
    ]);
  }, [blnCanView]);

  useEffect(() => {
    if (blnRightsLoading) return;
    loadImportStatuses(intSelectedRunID).catch(() => undefined);
  }, [blnRightsLoading, intSelectedRunID, loadImportStatuses]);

  const objSelectedRun = useMemo(
    () => lstPayrollRuns.find((dicRun) => dicRun.intID === intSelectedRunID) ?? null,
    [lstPayrollRuns, intSelectedRunID],
  );
  // A locked payroll run takes no payroll input until it is unlocked on the payroll run screen.
  const blnSelectedRunLocked = Boolean(objSelectedRun?.blnIsLocked);
  const strSelectedRunStatus = String(objSelectedRun?.strStatus ?? "").toUpperCase();
  const strIntegrationStatus = objIntegrationStatus?.strIntegrationStatus ?? "NOT_STARTED";
  // Same rule as the payroll run screen: attendance is fetched while the run is in Draft. A run
  // finalized under the old screen is simply fetched again (the backend reopens it).
  const blnShowFetchAttendance = blnCanFetchAttendance && Boolean(objSelectedRun) && !blnSelectedRunLocked && strSelectedRunStatus === "DRAFT";
  // Opened from a payroll run (?runId=): a workspace for that run, not a search screen.
  const blnRunWorkspace = Boolean(intInitialRunID);

  const loadAttendanceContext = useCallback(async (intRunID: number | null) => {
    if (!intRunID || !blnCanView) {
      setObjIntegrationStatus(null);
      setDicAttendanceIssues(new Map());
      setDicRunPermissions(null);
      setBlnVariablePayRun(false);
      return;
    }
    const strRunKey = String(intRunID);
    const [objStatus, objRunDetail] = await Promise.all([
      attendancePayrollService.getIntegrationStatus(strRunKey).catch(() => null),
      payrollRunService.getPayrollRunById(strRunKey).catch(() => null),
    ]);
    setObjIntegrationStatus(objStatus);
    setDicRunPermissions(objRunDetail?.dicPermissions ?? null);
    setBlnVariablePayRun(objRunDetail?.strRunTypeCode === "VARIABLE_PAY");
    const dicIssues = new Map<number, string>();
    for (const dicIssue of objRunDetail?.lstValidationResults ?? []) {
      if (dicIssue.intEmployeeID == null || !dicIssue.strValidationCode.startsWith(STR_ATTENDANCE_ISSUE_PREFIX)) continue;
      // Blocking issues first: they are the ones that stop payroll.
      if (!dicIssues.has(dicIssue.intEmployeeID) || dicIssue.blnIsBlocking) {
        dicIssues.set(dicIssue.intEmployeeID, dicIssue.strValidationMessage ?? "");
      }
    }
    setDicAttendanceIssues(dicIssues);
  }, [blnCanView]);

  useEffect(() => {
    if (blnRightsLoading) return;
    loadAttendanceContext(intSelectedRunID).catch(() => undefined);
  }, [blnRightsLoading, intSelectedRunID, loadAttendanceContext]);
  const strRunLockedWarning = t(
    "payroll_run_locked_warning",
    "This payroll run is locked. Payroll input is allowed only after the payroll run is unlocked.",
  );

  // Search-first: nothing loads on open (every run x every employee was fetched before); the user
  // picks a payroll run and/or employee and searches. A ?runId= link still opens that run directly.
  const [blnHasSearched, setBlnHasSearched] = useState(false);
  const [blnShowCriteriaHint, setBlnShowCriteriaHint] = useState(false);

  const loadInputs = useCallback(async (objFilters: SearchForm) => {
    if (!blnCanView || !hasInputSearchCriteria(objFilters)) {
      setLstInputs([]);
      setBlnHasSearched(false);
      setBlnLoading(false);
      return;
    }

    setBlnShowCriteriaHint(false);
    setBlnLoading(true);
    setStrError("");
    try {
      setLstInputs(
        await employeePayrollInputService.getEmployeePayrollInputs(objFilters)
      );
      setBlnHasSearched(true);
    } catch (objError) {
      setStrError(
        objError instanceof Error
          ? objError.message
          : "Unable to load payroll inputs."
      );
    } finally {
      setBlnLoading(false);
    }
  }, [blnCanView]);

  useEffect(() => {
    if (blnRightsLoading) {
      return;
    }

    loadInputs(dicInitialSearch).catch(() => undefined);
  }, [blnRightsLoading, dicInitialSearch, loadInputs]);

  useEffect(() => {
    if (blnRightsLoading || !blnCanView) return;
    let blnCancelled = false;
    employeePayrollInputService.getFormOptions()
      .then((dicOptions) => {
        if (!blnCancelled) {
          setLstPayrollRuns(dicOptions.lstPayrollRuns);
          setLstEmployeeFilterOptions((dicOptions.lstEmployees ?? []).map((dicEmployee) => ({
            strValue: dicEmployee.strCode,
            strEmployeeCode: dicEmployee.strCode,
            strEmployeeName: dicEmployee.strLabel,
          })));
          setStrRunOptionsError("");
        }
      })
      .catch((objError: unknown) => {
        if (!blnCancelled) setStrRunOptionsError(objError instanceof Error ? objError.message : "Unable to load payroll runs.");
      })
      .finally(() => {
        if (!blnCancelled) setBlnRunsLoading(false);
      });
    return () => { blnCancelled = true; };
  }, [blnRightsLoading, blnCanView]);

  const lstFilteredRows = useMemo(() => {
    return lstInputs.filter((dicRow) => {
      // The employee filter holds the picked employee's code: match it exactly (E1 must not match E10).
      const strEmployeeSearch = dicSearchApplied.strSearchEmployee.trim().toLowerCase();
      const blnEmployeeMatch =
        !strEmployeeSearch ||
        dicRow.strEmployeeCode.toLowerCase() === strEmployeeSearch;
      const blnRunMatch =
        !dicSearchApplied.intPayrollRunID ||
        dicRow.intPayrollRunID === dicSearchApplied.intPayrollRunID;
      return blnEmployeeMatch && blnRunMatch;
    });
  }, [dicSearchApplied, lstInputs]);

  function showToast(
    strMessage: string,
    strSeverity: ToastState["strSeverity"] = "success"
  ) {
    setObjToast({ blnOpen: true, strMessage, strSeverity });
  }

  function navigateToFullScreen(strPath: string) {
    window.location.assign(withBasePath(strPath));
  }

  const openInput = useCallback((strRecordUUID: string) => {
    window.location.assign(withBasePath(`/payroll/employee-payroll-inputs/${strRecordUUID}/edit`));
  }, []);

  const lstTableRows = useMemo(
    () =>
      lstFilteredRows.map((dicRow) => ({
        id: dicRow.intID,
        strRecordUUID: dicRow.strRecordUUID,
        strEmployeeNameSort: dicRow.strEmployeeName,
        strEmployeeName: (
          <Link
            className="app-master-first-column-link"
            component="button"
            type="button"
            underline="none"
            data-controlid="employee-payroll-inputs.list.row.name.link"
            data-row-key={String(dicRow.intID)}
            onClick={(objEvent) => { objEvent.stopPropagation(); openInput(dicRow.strRecordUUID); }}
          >
            {dicRow.strEmployeeName}
          </Link>
        ),
        strEmployeeCode: dicRow.strEmployeeCode,
        strRunName: dicRow.strRunName,
        dtPayrollMonth: formatPayrollMonth(dicRow.dtPayrollMonth),
        dtPayrollMonthSortValue: payrollMonthSortValue(dicRow.dtPayrollMonth),
        strAttendanceSource:
          dicRow.strManualLwpSource === "CLIENT_PAYABLE_DAYS_IMPORT"
            ? t("source_client_import", "Client Payable Days Import")
            : dicRow.strManualLwpSource === "SYSTEM_ATTENDANCE"
            ? t("source_attendance", "Fetched from Attendance")
            : dicRow.strManualLwpSource
              ? t("source_manual", "Manual")
              : t("source_not_set", "Not Set"),
        decPayableDays: formatNumber(dicRow.decPayableDays),
        decPayableDaysSortValue: Number(dicRow.decPayableDays ?? 0),
        decPaidDays: formatNumber(dicRow.decPaidDays),
        decPaidDaysSortValue: Number(dicRow.decPaidDays ?? 0),
        decLwpDays: formatNumber(dicRow.decLwpDays),
        decLwpDaysSortValue: Number(dicRow.decLwpDays ?? 0),
        decLopDays: formatNumber(dicRow.decLopDays),
        decLopDaysSortValue: Number(dicRow.decLopDays ?? 0),
        intAdjustmentLineCount: dicRow.intAdjustmentLineCount ?? 0,
        strAttendanceIssue: dicAttendanceIssues.get(dicRow.intEmployeeID) ?? "",
        strStatus: <MasterStatusPill blnActive={dicRow.strStatus !== "Locked"} strActiveLabel={dicRow.strStatus} strInactiveLabel={dicRow.strStatus} />,
      })),
    [lstFilteredRows, t, openInput, dicAttendanceIssues]
  );

  const lstTableColumns = useMemo<CommonTableColumn<(typeof lstTableRows)[number]>[]>(
    () => [
      { field: "strEmployeeName", headerName: t("employee_name", "Employee Name"), sortAccessor: (dicRow) => dicRow.strEmployeeNameSort },
      { field: "strEmployeeCode", headerName: t("employee_code", "Employee Code") },
      // In the run workspace every row is the same run and month, so those columns are left out.
      ...(intInitialRunID
        ? []
        : [
            { field: "strRunName" as const, headerName: t("payroll_run", "Payroll Run") },
            { field: "dtPayrollMonth" as const, headerName: t("payroll_month", "Payroll Month"), sortAccessor: (dicRow: (typeof lstTableRows)[number]) => dicRow.dtPayrollMonthSortValue },
          ]),
      { field: "strAttendanceSource", headerName: t("attendance_source", "Attendance Source") },
      { field: "decPayableDays", headerName: t("payable_days", "Payable Days"), align: "right", sortAccessor: (dicRow) => dicRow.decPayableDaysSortValue },
      { field: "decPaidDays", headerName: t("paid_days", "Paid Days"), align: "right", sortAccessor: (dicRow) => dicRow.decPaidDaysSortValue },
      { field: "decLwpDays", headerName: t("lwp_days", "LWP"), align: "right", sortAccessor: (dicRow) => dicRow.decLwpDaysSortValue },
      { field: "decLopDays", headerName: t("lop_days", "LOP"), align: "right", sortAccessor: (dicRow) => dicRow.decLopDaysSortValue },
      { field: "intAdjustmentLineCount", headerName: t("adjustments", "Adjustments"), align: "right" },
      { field: "strStatus", headerName: t("status", "Status"), sortable: false, filterable: false, width: 130 },
      // Only when the run has attendance issues (was the separate Attendance & Leave Inputs screen).
      ...(dicAttendanceIssues.size
        ? [{ field: "strAttendanceIssue" as const, headerName: t("attendance_issue", "Attendance Issue"), minWidth: 260 }]
        : []),
    ],
    [t, dicAttendanceIssues.size, intInitialRunID]
  );

  const blnBusy = blnLoading || blnRightsLoading;
  // Status of the run picked in the Payroll Run filter (before Search too), read-only.
  const objDraftRun = lstPayrollRuns.find((dicRun) => dicRun.intID === dicSearchDraft.intPayrollRunID) ?? null;
  const strDraftRunStatus = objDraftRun ? formatPayrollRunStatus(objDraftRun.strStatus, objDraftRun.blnIsLocked) : "";
  const blnShowPayableDaysImport = Boolean(objSelectedRun && dicRunPermissions?.import_payable_days && !blnVariablePayRun && objPayableDaysStatus);
  const blnShowTdsImport = Boolean(
    objSelectedRun && dicRunPermissions?.import_tds && !blnVariablePayRun && objTdsStatus?.strTdsMode === "CLIENT_PROVIDED",
  );
  // Missed days of an earlier finalized month, paid in this run (same right as Import Arrears).
  const blnShowAttendanceArrear = Boolean(
    objSelectedRun && dicRunPermissions?.import_arrears && !blnVariablePayRun && !["FINALIZED", "CANCELLED"].includes(strSelectedRunStatus),
  );

  function closeAttendanceArrear(blnChanged: boolean) {
    if (blnChanged) {
      finishImport(t("attendance_arrear_reprocess", "Attendance arrears saved. Reprocess these employees to pay them."));
    } else {
      setStrOpenImport(null);
    }
  }

  function finishImport(strMessage: string) {
    setStrOpenImport(null);
    showToast(strMessage);
    Promise.all([loadInputs(dicSearchApplied), loadImportStatuses(intSelectedRunID)]).catch(() => undefined);
  }

  function applySearch() {
    if (blnBusy) return;
    if (!hasInputSearchCriteria(dicSearchDraft)) {
      setBlnShowCriteriaHint(true);
      return;
    }
    setDicSearchApplied(dicSearchDraft);
    savePayrollInputListSearch(dicSearchDraft);
    loadInputs(dicSearchDraft).catch(() => undefined);
  }

  function addPayrollInput() {
    if (blnSelectedRunLocked) {
      showToast(strRunLockedWarning, "error");
      return;
    }
    navigateToFullScreen("/payroll/employee-payroll-inputs/new");
  }

  /** Reloads the grid, the integration status and the issue column after an attendance action. */
  async function reloadAfterAttendanceAction() {
    // The payable-days count next to the buttons changes with every fetch.
    await Promise.all([loadInputs(dicSearchApplied), loadAttendanceContext(intSelectedRunID), loadImportStatuses(intSelectedRunID)]);
  }

  async function runAttendanceAction(strLabel: string, fnAction: () => Promise<void>) {
    if (!intSelectedRunID || strAttendanceActionLabel) return;
    setStrAttendanceActionLabel(strLabel);
    setStrError("");
    try {
      await fnAction();
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to update attendance inputs.");
    } finally {
      setStrAttendanceActionLabel("");
    }
  }

  function applyFetchResult(objResult: AttendanceValidateRunResult) {
    // Blocked employees have no days to show, so their reason goes in the issue column too.
    const lstBlocked = objResult.dicFetchDetails?.lstBlocked ?? [];
    if (lstBlocked.length) {
      setDicAttendanceIssues((dicPrevious) => {
        const dicNext = new Map(dicPrevious);
        for (const objItem of lstBlocked) {
          if (objItem.intEmployeeID != null && objItem.strDetail) dicNext.set(objItem.intEmployeeID, objItem.strDetail);
        }
        return dicNext;
      });
    }
    if (objResult.dicFetchDetails) {
      setObjFetchResult(objResult);
    } else if (objResult.intTotalEmployees === 0) {
      setStrError(t("fetch_no_employees", "No employees are in scope for this payroll run."));
    } else {
      showToast(t("fetch_attendance_success", "Attendance & leave data fetched into this payroll run."));
    }
  }

  function fetchAttendance() {
    runAttendanceAction(t("fetching_attendance", "Fetching attendance & leave data..."), async () => {
      const objResult = await attendancePayrollService.validateRunAttendance(String(intSelectedRunID));
      await reloadAfterAttendanceAction();
      applyFetchResult(objResult);
    }).catch(() => undefined);
  }

  /** Run workspace: the employee filter applies straight away (the run's rows are already loaded). */
  function filterWorkspaceEmployee(strValue: string) {
    setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchEmployee: strValue }));
    setDicSearchApplied((dicPrevious) => ({ ...dicPrevious, strSearchEmployee: strValue }));
  }

  const objAttendanceChip =
    objIntegrationStatus && strIntegrationStatus !== "NOT_STARTED" ? (
      <Chip
        size="small"
        data-controlid="employee-payroll-input.list.attendance-status.chip"
        color="success"
        label={`${t("attendance_status_fetched", "Fetched")}${objIntegrationStatus.intVersionNumber != null ? ` (v${objIntegrationStatus.intVersionNumber})` : ""}`}
      />
    ) : (
      <Chip size="small" data-controlid="employee-payroll-input.list.attendance-status.chip" label={t("attendance_status_not_fetched", "Not fetched")} />
    );
  const objTdsChip = objTdsStatus ? (
    <Chip
      size="small"
      data-controlid="employee-payroll-input.list.tds-mode.chip"
      color={objTdsStatus.strTdsMode === "CLIENT_PROVIDED" ? "warning" : "default"}
      label={`${objTdsStatus.strTdsModeLabel}${
        objTdsStatus.strTdsMode === "CLIENT_PROVIDED" ? ` · ${objTdsStatus.intEmployeesWithClientTds} ${t("tds_with_client_tds", "with manual TDS")}` : ""
      }`}
    />
  ) : null;
  const blnShowPayableDaysChip = Boolean(objPayableDaysStatus?.blnPayableDaysRequired && (objPayableDaysStatus.intScopeEmployeeCount ?? 0) > 0);

  return (
    <Box className={styles.page}>
      <MasterBreadcrumbs
        strSection={t("breadcrumb_section", "Payroll")}
        strTitle={t("breadcrumb_title", "Payroll Input")}
        lstNotices={[
          { strKey: "rights", strSeverity: "warning", objMessage: strRightsError },
          { strKey: "criteria", strSeverity: "warning", objMessage: blnShowCriteriaHint ? strInputCriteriaMessage : "", fnDismiss: () => setBlnShowCriteriaHint(false) },
          { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
          { strKey: "run-options-error", strSeverity: "error", objMessage: strRunOptionsError, fnDismiss: () => setStrRunOptionsError("") },
          { strKey: "run-locked", strSeverity: "warning", objMessage: blnSelectedRunLocked ? strRunLockedWarning : "" },
        ]}
      />

      {/* Mockup 7: title, the run it was opened from, and the way back to that run. */}
      <Box sx={{ alignItems: { sm: "center" }, display: "flex", flexDirection: { xs: "column", sm: "row" }, gap: 1.5, justifyContent: "space-between" }}>
        <Box>
          <Typography component="h1" sx={{ color: "#1b2f4b", fontSize: { xs: "1.35rem", md: "1.6rem" }, fontWeight: 800, lineHeight: 1.2 }}>
            {t("page_title", "Payroll Input")}
          </Typography>
          {objSelectedRun ? (
            <Typography sx={{ color: "#5b6b82", fontSize: "0.92rem", mt: 0.4 }} data-testid="payroll-input.list.run-subtitle">
              {objSelectedRun.strLabel}
            </Typography>
          ) : null}
        </Box>
        {intInitialRunID ? (
          <Button
            className={styles.secondaryButton}
            onClick={() => window.history.back()}
            data-testid="payroll-input.list.back-to-run.button"
          >
            {t("back_to_payroll_run", "Back to Payroll Run")}
          </Button>
        ) : null}
      </Box>

      {blnRunWorkspace ? null : (
      <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
        <Box
          className={styles.searchRow}
          aria-busy={blnBusy}
          onKeyDown={onSearchEnter(applySearch)}
          sx={{
            alignItems: "center",
            "&&": { gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "minmax(280px, 1.5fr) minmax(220px, 1fr) minmax(170px, 0.8fr) max-content max-content" } },
            "& .MuiButton-root": { alignSelf: "center", whiteSpace: "nowrap" },
          }}
        >
          <AutoSelectSingleOption lstValues={lstPayrollRuns.map((dicRun) => dicRun.intID)} value={dicSearchDraft.intPayrollRunID} onSelect={(v) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, intPayrollRunID: v }))} blnDisabled={blnBusy || blnRunsLoading} />
          <TextField
            className="app-mui-text-field"
            size="small"
            select
            controlId="employee-payroll-input.list.payroll-run.select"
            label={t("payroll_run", "Payroll Run")}
            value={dicSearchDraft.intPayrollRunID ?? ""}
            onChange={(objEvent) =>
              setDicSearchDraft((dicPrevious) => ({
                ...dicPrevious,
                intPayrollRunID: objEvent.target.value ? Number(objEvent.target.value) : null,
              }))
            }
            disabled={blnBusy || blnRunsLoading}
            InputProps={{ endAdornment: selectClearAdornment(dicSearchDraft.intPayrollRunID, () => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, intPayrollRunID: null })), blnBusy || blnRunsLoading, t("payroll_run", "Payroll Run")) }}
            fullWidth
          >
            <MenuItem value="">{t("all_payroll_runs", "All payroll runs")}</MenuItem>
            {dicSearchDraft.intPayrollRunID && !lstPayrollRuns.some((dicRun) => dicRun.intID === dicSearchDraft.intPayrollRunID) ? (
              <MenuItem value={dicSearchDraft.intPayrollRunID}>
                {t("payroll_run", "Payroll Run")} #{dicSearchDraft.intPayrollRunID}
              </MenuItem>
            ) : null}
            {lstPayrollRuns.map((dicRun, intIndex) => (
              <MenuItem key={dicRun.intID} value={dicRun.intID}>
                {lstPayrollRunNames[intIndex]}
              </MenuItem>
            ))}
          </TextField>
          <EmployeeFilterSelect
            lstOptions={lstEmployeeFilterOptions}
            strValue={dicSearchDraft.strSearchEmployee}
            fnOnChange={(strValue) =>
              setDicSearchDraft((dicPrevious) => ({
                ...dicPrevious,
                strSearchEmployee: strValue,
              }))
            }
            strLabel={t("employee", "Employee")}
            strPlaceholder={t("employee_search_placeholder", "Search by employee code or name")}
            strControlId="employee-payroll-input.list.employee-search.input"
            blnDisabled={blnBusy}
            blnLoading={blnRunsLoading}
            intMinWidth={0}
          />
          {/* Status of the payroll run chosen above (read-only). */}
          <TextField
            className="app-mui-text-field"
            size="small"
            label={t("run_status", "Status")}
            value={strDraftRunStatus}
            placeholder={t("run_status_placeholder", "Select a payroll run")}
            InputLabelProps={{ shrink: true }}
            InputProps={{ readOnly: true }}
            controlId="employee-payroll-input.list.run-status.input"
            fullWidth
          />
          <Box className={styles.searchActions}>
            <Button
              controlId="employee-payroll-input.list.search.button"
              className={styles.primaryButton}
              startIcon={<SearchRoundedIcon />}
              onClick={applySearch}
              disabled={blnBusy}
            >
              {t("search", "Search")}
            </Button>
          </Box>
          <Box className={styles.searchActions}>
            <Button
              controlId="employee-payroll-input.list.clear.button"
              className={styles.secondaryButton}
              startIcon={<ClearRoundedIcon />}
              onClick={() => {
                setDicSearchDraft(dicEmptySearch);
                setDicSearchApplied(dicEmptySearch);
                savePayrollInputListSearch(null);
                setBlnShowCriteriaHint(false);
                loadInputs(dicEmptySearch).catch(() => undefined);
              }}
              disabled={blnBusy}
            >
              {t("clear", "Clear")}
            </Button>
          </Box>
        </Box>
      </Box>
      )}

      {/* The searched / opened run at a glance: one aligned strip instead of chips among the buttons. */}
      {objSelectedRun ? (
        <Box
          className={styles.controlsCard}
          data-testid="payroll-input.run-summary"
          sx={{
            p: "12px 16px !important",
            borderRadius: "10px !important",
            boxShadow: "none",
            display: "grid",
            alignItems: "center",
            columnGap: 3,
            rowGap: 1.5,
            gridTemplateColumns: {
              xs: "repeat(2, minmax(0, 1fr))",
              md: blnRunWorkspace ? "repeat(5, max-content) minmax(260px, 1fr)" : "repeat(5, max-content)",
            },
          }}
        >
          <RunSummaryItem strTestId="payroll-input.run-summary.month" strLabel={t("payroll_month", "Payroll Month")} objValue={formatPayrollMonth(objSelectedRun.dtPayrollMonth)} />
          <RunSummaryItem
            strTestId="payroll-input.run-summary.status"
            strLabel={t("run_status", "Run Status")}
            objValue={formatPayrollRunStatus(objSelectedRun.strStatus, objSelectedRun.blnIsLocked)}
          />
          <RunSummaryItem
            strTestId="payroll-input.run-summary.payable-days"
            strLabel={t("payable_days", "Payable Days")}
            objValue={blnShowPayableDaysChip && objPayableDaysStatus ? <PayableDaysLoadedChip objStatus={objPayableDaysStatus} t={t} /> : "-"}
          />
          <RunSummaryItem strTestId="payroll-input.run-summary.attendance" strLabel={t("attendance", "Attendance")} objValue={objAttendanceChip} />
          <RunSummaryItem strTestId="payroll-input.run-summary.tds" strLabel={t("tds_mode", "TDS Mode")} objValue={objTdsChip ?? "-"} />
          {blnRunWorkspace ? (
            <Box sx={{ gridColumn: { xs: "1 / -1", md: "auto" }, justifySelf: { md: "end" }, width: { xs: "100%", md: 320 } }}>
              <EmployeeFilterSelect
                lstOptions={lstEmployeeFilterOptions}
                strValue={dicSearchApplied.strSearchEmployee}
                fnOnChange={filterWorkspaceEmployee}
                strLabel={t("employee", "Employee")}
                strPlaceholder={t("employee_search_placeholder", "Search by employee code or name")}
                strControlId="employee-payroll-input.workspace.employee-filter.input"
                blnDisabled={blnBusy}
                blnLoading={blnRunsLoading}
                intMinWidth={0}
              />
            </Box>
          ) : null}
        </Box>
      ) : null}

      <Box className={styles.tableCard} sx={{ position: "relative", p: "0 !important", borderRadius: "10px !important", boxShadow: "none" }}>
        {blnBusy ? (
          <MasterGridSkeleton strControlId="employee-payroll-input.list.skeleton" intColumns={11} />
        ) : !blnCanView ? (
          <Box className={styles.emptyState}>
            <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>{t("access_denied", "Payroll input access is not available for your user group.")}</Typography>
            <Typography sx={{ mt: 1, color: "#64748b" }}>{t("access_denied_help", "Contact your administrator if you need payroll input visibility.")}</Typography>
          </Box>
        ) : (
          <CommonTable
            columns={lstTableColumns}
            rows={lstTableRows}
            rowIdField="id"
            exportFileName="employee-payroll-inputs"
            showExportOptions={blnCanExport}
            showPaginationSummary
            emptyMessage={t("empty_message", "No payroll inputs found for the current filters.")}
            searchPromptMessage={blnHasSearched ? undefined : t("select_criteria_message", strInputCriteriaMessage)}
            testIdPrefix="employee-payroll-input.list"
            toolbarLeft={blnCanAdd || blnShowTdsImport || blnShowPayableDaysImport || blnShowFetchAttendance || blnShowAttendanceArrear || (!objSelectedRun && objTdsStatus) ? (
              <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
                {blnCanAdd ? (
                  <Button
                    controlId="employee-payroll-input.list.add.button"
                    className={styles.primaryButton}
                    startIcon={<AddRoundedIcon />}
                    onClick={addPayrollInput}
                  >
                    {t("employee_payroll_input_add_button", "Add Payroll Input")}
                  </Button>
                ) : null}
                {blnShowFetchAttendance ? (
                  <Button
                    controlId="employee-payroll-input.list.fetch-attendance.button"
                    className={styles.secondaryButton}
                    startIcon={<EventAvailableRoundedIcon />}
                    onClick={fetchAttendance}
                    disabled={Boolean(strAttendanceActionLabel)}
                  >
                    {t("fetch_from_attendance", "Fetch from Attendance")}
                  </Button>
                ) : null}
                {blnShowPayableDaysImport ? (
                  <Tooltip title={objPayableDaysStatus?.blnImportEnabled === false ? objPayableDaysStatus.strImportDisabledReason ?? "" : ""}>
                    <span>
                      <Button
                        controlId="employee-payroll-input.list.import-payable-days.button"
                        className={styles.secondaryButton}
                        startIcon={<UploadFileRoundedIcon />}
                        onClick={() => setStrOpenImport("payableDays")}
                        disabled={objPayableDaysStatus?.blnImportEnabled === false}
                      >
                        {t("payable_days_import_button", "Import Payable Days")}
                      </Button>
                    </span>
                  </Tooltip>
                ) : null}
                {blnShowAttendanceArrear ? (
                  <Tooltip title={blnSelectedRunLocked ? strRunLockedWarning : ""}>
                    <span>
                      <Button
                        controlId="employee-payroll-input.list.attendance-arrear.button"
                        className={styles.secondaryButton}
                        startIcon={<EventRepeatRoundedIcon />}
                        onClick={() => setStrOpenImport("attendanceArrear")}
                        disabled={blnSelectedRunLocked}
                      >
                        {t("attendance_arrear_button", "Attendance Arrear")}
                      </Button>
                    </span>
                  </Tooltip>
                ) : null}
                {blnShowTdsImport ? (
                  <Tooltip title={objTdsStatus?.blnImportEnabled === false ? objTdsStatus.strImportDisabledReason ?? "" : ""}>
                    <span>
                      <Button
                        controlId="employee-payroll-input.list.import-tds.button"
                        className={styles.secondaryButton}
                        startIcon={<UploadFileRoundedIcon />}
                        onClick={() => setStrOpenImport("tds")}
                        disabled={objTdsStatus?.blnImportEnabled === false}
                      >
                        {t("tds_import_button", "Import TDS")}
                      </Button>
                    </span>
                  </Tooltip>
                ) : null}
              </Box>
            ) : undefined}
            onRowClick={(dicRow) => openInput(dicRow.strRecordUUID)}
            minTableWidth={1300}
            hideRowClickHint
            getRowSx={() => dicMasterRowSx}
            sx={{ p: 0, boxShadow: "none", background: "transparent" }}
          />
        )}
      </Box>

      {objSelectedRun && blnShowPayableDaysImport && strOpenImport === "payableDays" ? (
        <PayrollInputPayableDaysImportDialog blnOpen intPayrollRunID={objSelectedRun.intID} strRunLabel={objSelectedRun.strLabel} objStatus={objPayableDaysStatus} t={t}
          onClose={() => setStrOpenImport(null)} onImported={finishImport} />
      ) : null}
      {objSelectedRun && blnShowTdsImport && strOpenImport === "tds" ? (
        <PayrollInputTdsImportDialog blnOpen intPayrollRunID={objSelectedRun.intID} strRunLabel={objSelectedRun.strLabel} objStatus={objTdsStatus} t={t}
          onClose={() => setStrOpenImport(null)} onImported={finishImport} />
      ) : null}

      {objSelectedRun && blnShowAttendanceArrear && strOpenImport === "attendanceArrear" ? (
        <PayrollInputAttendanceArrearDialog intPayrollRunID={objSelectedRun.intID} strRunLabel={objSelectedRun.strLabel} t={t} onClose={closeAttendanceArrear} />
      ) : null}

      <FetchAttendanceResultDialog objResult={objFetchResult} onClose={() => setObjFetchResult(null)} t={t} />

      <BlockingLoader blnOpen={Boolean(strAttendanceActionLabel)} strLabel={strAttendanceActionLabel} />

      <Snackbar
        open={objToast.blnOpen}
        autoHideDuration={3200}
        onClose={() =>
          setObjToast((objPrevious) => ({ ...objPrevious, blnOpen: false }))
        }
      >
        <Alert severity={objToast.strSeverity} variant="filled">
          {objToast.strMessage}
        </Alert>
      </Snackbar>
    </Box>
  );
}
