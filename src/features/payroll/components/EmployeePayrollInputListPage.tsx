"use client";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  Alert,
  Box,
  Button,
  Chip,
  InputAdornment,
  Link,
  MenuItem,
  TextField,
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
import { employeePayrollInputService } from "@/features/payroll/services/employeePayrollInputService";
import { tdsService, type TdsImportStatus } from "@/features/payroll/services/tdsService";
import type {
  EmployeePayrollInputListRecord,
  PayrollRunOption,
} from "@/features/payroll/types";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import {
  readPayrollInputListSearch,
  payrollInputSourceGroup,
  savePayrollInputListSearch,
  type PayrollInputListSearch,
  type PayrollInputSourceFilter,
} from "@/features/payroll/utils/payrollInputListSearch";
import { formatPayrollMonth, payrollMonthSortValue } from "@/lib/payrollMonth";

type SearchForm = PayrollInputListSearch;

type ToastState = {
  blnOpen: boolean;
  strMessage: string;
  strSeverity: "success" | "error";
};

const dicEmptySearch: SearchForm = {
  strSearchEmployee: "",
  intPayrollRunID: null,
  strStatus: "All",
  strSource: "All",
};
const strInputCriteriaMessage = "Select a payroll run and/or an employee, then click Search.";

function hasInputSearchCriteria(objFilters: SearchForm) {
  return Boolean(objFilters.intPayrollRunID || objFilters.strSearchEmployee.trim());
}

const lstEmployeePayrollInputModuleCodes =["EMPLOYEE_PAYROLL_INPUT", "EMPLOYEE_PAYROLL_INPUTS", "PAYROLL_INPUT", "PAYROLL_INPUTS"];

function formatNumber(decValue: number | null) {
  if (decValue === null) {
    return "-";
  }
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(decValue);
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
  // Only for the TDS mode chip; Import TDS itself is on the payroll run's Actions tab.
  const [objTdsStatus, setObjTdsStatus] = useState<TdsImportStatus | null>(null);

  const loadTdsStatus = useCallback(async (intRunID: number | null) => {
    if (!intRunID || !blnCanView) {
      setObjTdsStatus(null);
      return;
    }
    try {
      setObjTdsStatus(await tdsService.getImportStatus(intRunID));
    } catch {
      setObjTdsStatus(null);
    }
  }, [blnCanView]);

  useEffect(() => {
    if (blnRightsLoading) return;
    loadTdsStatus(intSelectedRunID).catch(() => undefined);
  }, [blnRightsLoading, intSelectedRunID, loadTdsStatus]);

  const objSelectedRun = useMemo(
    () => lstPayrollRuns.find((dicRun) => dicRun.intID === intSelectedRunID) ?? null,
    [lstPayrollRuns, intSelectedRunID],
  );
  // A locked payroll run takes no payroll input until it is unlocked on the payroll run screen.
  const blnSelectedRunLocked = Boolean(objSelectedRun?.blnIsLocked);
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
      const blnStatusMatch =
        dicSearchApplied.strStatus === "All" ||
        dicRow.strStatus.toLowerCase() === dicSearchApplied.strStatus.toLowerCase();
      const strSource = dicSearchApplied.strSource ?? "All";
      const blnSourceMatch = strSource === "All" || payrollInputSourceGroup(dicRow.strManualLwpSource) === strSource;
      return blnEmployeeMatch && blnRunMatch && blnStatusMatch && blnSourceMatch;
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
            ? t("source_attendance", "Attendance & Leave Inputs")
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
        strStatus: <MasterStatusPill blnActive={dicRow.strStatus !== "Locked"} strActiveLabel={dicRow.strStatus} strInactiveLabel={dicRow.strStatus} />,
      })),
    [lstFilteredRows, t, openInput]
  );

  const lstTableColumns = useMemo<CommonTableColumn<(typeof lstTableRows)[number]>[]>(
    () => [
      { field: "strEmployeeName", headerName: t("employee_name", "Employee Name"), sortAccessor: (dicRow) => dicRow.strEmployeeNameSort },
      { field: "strEmployeeCode", headerName: t("employee_code", "Employee Code") },
      { field: "strRunName", headerName: t("payroll_run", "Payroll Run") },
      { field: "dtPayrollMonth", headerName: t("payroll_month", "Payroll Month"), sortAccessor: (dicRow) => dicRow.dtPayrollMonthSortValue },
      { field: "strAttendanceSource", headerName: t("attendance_source", "Attendance Source") },
      { field: "decPayableDays", headerName: t("payable_days", "Payable Days"), align: "right", sortAccessor: (dicRow) => dicRow.decPayableDaysSortValue },
      { field: "decPaidDays", headerName: t("paid_days", "Paid Days"), align: "right", sortAccessor: (dicRow) => dicRow.decPaidDaysSortValue },
      { field: "decLwpDays", headerName: t("lwp_days", "LWP"), align: "right", sortAccessor: (dicRow) => dicRow.decLwpDaysSortValue },
      { field: "decLopDays", headerName: t("lop_days", "LOP"), align: "right", sortAccessor: (dicRow) => dicRow.decLopDaysSortValue },
      { field: "intAdjustmentLineCount", headerName: t("adjustments", "Adjustments"), align: "right" },
      { field: "strStatus", headerName: t("status", "Status"), sortable: false, filterable: false, width: 130 },
    ],
    [t]
  );

  const blnBusy = blnLoading || blnRightsLoading;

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

      <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
        <Box
          className={styles.searchRow}
          aria-busy={blnBusy}
          onKeyDown={onSearchEnter(applySearch)}
          sx={{
            alignItems: "center",
            "&&": { gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "minmax(220px, 1fr) minmax(280px, 1.5fr) minmax(150px, 0.8fr) minmax(190px, 0.9fr) max-content max-content" } },
            "& .MuiButton-root": { alignSelf: "center", whiteSpace: "nowrap" },
          }}
        >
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
            fullWidth
          >
            <MenuItem value="">{t("all_payroll_runs", "All payroll runs")}</MenuItem>
            {dicSearchDraft.intPayrollRunID && !lstPayrollRuns.some((dicRun) => dicRun.intID === dicSearchDraft.intPayrollRunID) ? (
              <MenuItem value={dicSearchDraft.intPayrollRunID}>
                {t("payroll_run", "Payroll Run")} #{dicSearchDraft.intPayrollRunID}
              </MenuItem>
            ) : null}
            {lstPayrollRuns.map((dicRun) => (
              <MenuItem key={dicRun.intID} value={dicRun.intID}>
                {dicRun.strLabel} ({dicRun.strCode})
              </MenuItem>
            ))}
          </TextField>
          <TextField
            className="app-mui-text-field"
            size="small"
            select
            label={t("status", "Status")}
            value={dicSearchDraft.strStatus}
            onChange={(objEvent) =>
              setDicSearchDraft((dicPrevious) => ({
                ...dicPrevious,
                strStatus: objEvent.target.value as SearchForm["strStatus"],
              }))
            }
            disabled={blnBusy}
            fullWidth
          >
            <MenuItem value="All">{t("status_all", "All statuses")}</MenuItem>
            <MenuItem value="Draft">{t("status_draft", "Draft")}</MenuItem>
            <MenuItem value="Submitted">{t("status_submitted", "Submitted")}</MenuItem>
            <MenuItem value="Locked">{t("status_locked", "Locked")}</MenuItem>
          </TextField>
          <TextField
            className="app-mui-text-field"
            size="small"
            select
            label={t("attendance_source", "Attendance Source")}
            value={dicSearchDraft.strSource ?? "All"}
            onChange={(objEvent) =>
              setDicSearchDraft((dicPrevious) => ({
                ...dicPrevious,
                strSource: objEvent.target.value as PayrollInputSourceFilter,
              }))
            }
            disabled={blnBusy}
            fullWidth
            data-controlid="employee-payroll-input.list.source.select"
          >
            <MenuItem value="All">{t("source_all", "All sources")}</MenuItem>
            <MenuItem value="SYSTEM_ATTENDANCE">{t("source_attendance", "Attendance & Leave Inputs")}</MenuItem>
            <MenuItem value="CLIENT_PAYABLE_DAYS_IMPORT">{t("source_client_import", "Client Payable Days Import")}</MenuItem>
            <MenuItem value="MANUAL">{t("source_manual", "Manual")}</MenuItem>
            <MenuItem value="NONE">{t("source_not_set", "Not Set")}</MenuItem>
          </TextField>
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
            toolbarLeft={blnCanAdd || objTdsStatus ? (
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
                {/* Imports (Payable Days, TDS, Loans, Arrears) are on the payroll run's Actions tab. */}
                {objTdsStatus ? (
                  <Chip
                    size="small"
                    data-controlid="employee-payroll-input.list.tds-mode.chip"
                    color={objTdsStatus.strTdsMode === "CLIENT_PROVIDED" ? "warning" : "default"}
                    label={`${t("tds_mode", "TDS mode")}: ${objTdsStatus.strTdsModeLabel}${
                      objTdsStatus.strTdsMode === "CLIENT_PROVIDED"
                        ? ` · ${objTdsStatus.intEmployeesWithClientTds} ${t("tds_with_client_tds", "with manual TDS")}`
                        : ""
                    }`}
                  />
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
