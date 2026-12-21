"use client";

import ListFiltersChangedNotice from "@/Common/components/ListFiltersChangedNotice";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  InputAdornment,
  Link,
  TextField,
  Typography
} from "@mui/material";
import Snackbar from "@/components/shared/AppSnackbar";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import { usePersistedListState } from "@/Common/utils/listState";
import { MasterBreadcrumbs, MasterGridSkeleton, dicMasterRowSx, onSearchEnter } from "@/components/master/MasterListUi";
import styles from "@/components/master/MasterScreen.module.css";
import { usePayrollProcessLogLabels } from "@/features/payroll-process-logs/hooks/usePayrollProcessLogLabels";
import {
  createInitialPayrollProcessLogFilters,
  payrollProcessLogService
} from "@/features/payroll-process-logs/services/payrollProcessLogService";
import type {
  PayrollProcessLogFilters,
  PayrollProcessLogFormOptions,
  PayrollProcessLogListRecord
} from "@/features/payroll-process-logs/types";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";

type ToastState = {
  blnOpen: boolean;
  strMessage: string;
  strSeverity: "success" | "error";
};

type PayrollProcessLogPageProps = {
  strInitialPayrollRunRecordUUID?: string;
};

const lstModuleCodes = ["PAYROLL_PROCESS_LOG", "PAYROLL_PROCESS_LOGS", "MASTER_PAYROLL_PROCESS_LOG"];

const dicEmptyOptions: PayrollProcessLogFormOptions = {
  lstEmployees: [],
  lstProcessStages: [],
  lstProcessStatuses: []
};

const strLogCriteriaMessage = "Select an employee, process stage or status, or enter search text, then search.";

function hasLogSearchCriteria(dicFilters: PayrollProcessLogFilters) {
  return Boolean(
    dicFilters.strPayrollRunRecordUUID
    || dicFilters.intEmployeeID
    || dicFilters.strProcessStage
    || dicFilters.strProcessStatus
    || dicFilters.strSearchText.trim()
  );
}

function formatDateTime(strValue: string | null | undefined) {
  if (!strValue) {
    return "-";
  }

  const objDate = new Date(strValue);
  if (Number.isNaN(objDate.getTime())) {
    return strValue;
  }

  return objDate.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export default function PayrollProcessLogPage({ strInitialPayrollRunRecordUUID }: PayrollProcessLogPageProps) {
  const objRouter = useRouter();
  const { t } = usePayrollProcessLogLabels();
  const { blnLoading: blnRightsLoading, strError: strRightsError, canDoAny, canViewAny, isReadOnly } = useModuleActionAccess(lstModuleCodes);
  const dicInitialFilters = useMemo(
    () => createInitialPayrollProcessLogFilters(strInitialPayrollRunRecordUUID),
    [strInitialPayrollRunRecordUUID]
  );

  const [lstLogs, setLstLogs] = useState<PayrollProcessLogListRecord[]>([]);
  // Filters survive opening a run's log page and coming back; a run-scoped page keeps its own key.
  const strListStateKey = strInitialPayrollRunRecordUUID
    ? `payroll-process-logs.run.${strInitialPayrollRunRecordUUID}`
    : "payroll-process-logs";
  const [dicFiltersDraft, setDicFiltersDraft] = usePersistedListState<PayrollProcessLogFilters>(`${strListStateKey}.searchDraft`, dicInitialFilters);
  // Filters of the last Search (null = not searched yet); used to reload the grid on return.
  const [dicFiltersApplied, setDicFiltersApplied] = usePersistedListState<PayrollProcessLogFilters | null>(`${strListStateKey}.searchApplied`, null);
  const [dicOptions, setDicOptions] = useState<PayrollProcessLogFormOptions>(dicEmptyOptions);
  const [blnLoading, setBlnLoading] = useState(true);
  const [objToast, setObjToast] = useState<ToastState>({ blnOpen: false, strMessage: "", strSeverity: "success" });

  const blnCanView = canViewAny();
  const blnCanExport = canDoAny("export");
  const blnReadOnly = isReadOnly();
  const blnRunScoped = Boolean(strInitialPayrollRunRecordUUID);

  function showToast(strMessage: string, strSeverity: ToastState["strSeverity"] = "success") {
    setObjToast({ blnOpen: true, strMessage, strSeverity });
  }

  async function loadFormOptions() {
    try {
      setDicOptions(await payrollProcessLogService.getFormOptions());
    } catch (objError) {
      showToast(objError instanceof Error ? objError.message : t("load_filter_options_failed", "Unable to load payroll process log filter options."), "error");
    }
  }

  // Search-first: the log table grows with every run x employee x stage and has no paging, so the
  // full list no longer loads on open. A run-scoped page (from a payroll run) still loads directly.
  const [blnHasSearched, setBlnHasSearched] = useState(false);
  const [blnShowCriteriaHint, setBlnShowCriteriaHint] = useState(false);

  async function loadLogs(dicFilters: PayrollProcessLogFilters) {
    if (!blnCanView || !hasLogSearchCriteria(dicFilters)) {
      setLstLogs([]);
      setBlnHasSearched(false);
      setBlnLoading(false);
      return;
    }

    setBlnShowCriteriaHint(false);
    setBlnLoading(true);
    try {
      setLstLogs(await payrollProcessLogService.getPayrollProcessLogs(dicFilters));
      setBlnHasSearched(true);
    } catch (objError) {
      showToast(objError instanceof Error ? objError.message : t("load_logs_failed", "Unable to load payroll process logs."), "error");
    } finally {
      setBlnLoading(false);
    }
  }

  useEffect(() => {
    if (blnRightsLoading) {
      return;
    }

    loadFormOptions().catch(() => undefined);
    loadLogs(dicFiltersApplied ?? dicInitialFilters).catch(() => undefined);
  }, [blnRightsLoading, dicInitialFilters]);

  const lstTableRows = useMemo(
    () => lstLogs.map((dicRow) => ({
      id: dicRow.strRecordUUID,
      strPayrollRunRecordUUID: dicRow.strPayrollRunRecordUUID,
      employeeSort: dicRow.strEmployeeName ?? "",
      employee: (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.25, alignItems: "flex-start" }}>
          <Link
            className="app-master-first-column-link"
            component="button"
            type="button"
            underline="none"
            data-controlid="payroll-process-logs.list.row.employee.link"
            data-row-key={dicRow.strRecordUUID}
            onClick={(objEvent) => { objEvent.stopPropagation(); openLog(dicRow.strPayrollRunRecordUUID); }}
          >
            {dicRow.strEmployeeName ?? "-"}
          </Link>
          {dicRow.strEmployeeCode ? (
            <Typography sx={{ fontSize: "0.78rem", color: "#64748b" }}>
              {dicRow.strEmployeeCode}
            </Typography>
          ) : null}
        </Box>
      ),
      strProcessStage: dicRow.strProcessStage,
      strProcessStatus: (
        <span className={`${styles.statusPill} ${dicRow.strProcessStatus.toLowerCase().includes("success") ? styles.statusActive : styles.statusInactive}`}>
          {dicRow.strProcessStatus}
        </span>
      ),
      entity: dicRow.strEntityName ? `${dicRow.strEntityName}${dicRow.intEntityID ? ` #${dicRow.intEntityID}` : ""}` : "-",
      message: (
        <Box sx={{ whiteSpace: "normal", minWidth: 320, maxWidth: 540, lineHeight: 1.45 }}>
          {dicRow.strMessageText}
        </Box>
      ),
      dtAddedOn: formatDateTime(dicRow.dtAddedOn),
      dtAddedOnSortValue: dicRow.dtAddedOn ? new Date(dicRow.dtAddedOn).getTime() : 0
    })),
    [lstLogs, objRouter]
  );

  const lstTableColumns = useMemo<CommonTableColumn<(typeof lstTableRows)[number]>[]>(
    () => [
      { field: "employee", headerName: t("employee", "Employee"), filterable: false, width: 220, sortAccessor: (dicRow) => dicRow.employeeSort },
      { field: "strProcessStage", headerName: t("process_stage", "Process Stage") },
      { field: "strProcessStatus", headerName: t("process_status", "Process Status"), sortable: false, filterable: false, width: 150 },
      { field: "entity", headerName: t("entity", "Entity"), sortable: false, filterable: false, width: 220 },
      { field: "message", headerName: t("message_text", "Message"), sortable: false, filterable: false, width: 420 },
      { field: "dtAddedOn", headerName: t("logged_on", "Logged On"), sortAccessor: (dicRow) => dicRow.dtAddedOnSortValue }
    ],
    [lstTableRows, t]
  );

  function openLog(strPayrollRunRecordUUID: string) {
    objRouter.push(`/payroll/process-log/run/${strPayrollRunRecordUUID}`);
  }

  function applySearch() {
    if (!hasLogSearchCriteria(dicFiltersDraft)) {
      setBlnShowCriteriaHint(true);
      return;
    }
    setDicFiltersApplied(dicFiltersDraft);
    loadLogs(dicFiltersDraft).catch(() => undefined);
  }

  function clearFilters() {
    const dicReset = dicInitialFilters;
    setDicFiltersDraft(dicReset);
    setDicFiltersApplied(null);
    setBlnShowCriteriaHint(false);
    loadLogs(dicReset).catch(() => undefined);
  }

  const blnBusy = blnLoading || blnRightsLoading;

  return (
    <Box className={styles.page}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1.5, flexWrap: "wrap" }}>
        <MasterBreadcrumbs
          strSection={t("breadcrumb_section", "Payroll")}
          strTitle={t("breadcrumb_title", "Payroll Process Logs")}
          lstNotices={[
            blnRunScoped ? { strKey: "run-scoped", strSeverity: "info", objMessage: t("run_scoped_message", "Showing payroll process logs for the selected payroll run only.") } : null,
            blnReadOnly ? { strKey: "read-only", strSeverity: "info", objMessage: t("read_only_mode", "You have view-only access for Payroll Process Logs.") } : null,
            strRightsError && !blnCanView && !blnBusy ? { strKey: "rights", strSeverity: "warning", objMessage: strRightsError } : null,
            blnShowCriteriaHint ? { strKey: "criteria", strSeverity: "warning", objMessage: strLogCriteriaMessage, fnDismiss: () => setBlnShowCriteriaHint(false) } : null,
          ]}
        />
        {blnRunScoped ? (
          <Button
            data-controlid="payroll-process-logs.view.back.button"
            className={styles.secondaryButton}
            startIcon={<ArrowBackRoundedIcon />}
            onClick={() => objRouter.push("/payroll/process-log")}
          >
            {t("back_to_list", "Back to List")}
          </Button>
        ) : null}
      </Box>

      <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
        <Box
          className={styles.searchRow}
          aria-busy={blnBusy}
          onKeyDown={onSearchEnter(() => { if (!blnBusy && blnCanView) applySearch(); })}
          sx={{
            alignItems: "center",
            "&&": { gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "minmax(200px, 1.2fr) minmax(160px, 1fr) minmax(160px, 1fr) minmax(200px, 1.2fr) max-content max-content" } },
            "& .MuiButton-root": { alignSelf: "center", whiteSpace: "nowrap" },
          }}
        >
          <Autocomplete
            size="small"
            options={dicOptions.lstEmployees}
            value={dicOptions.lstEmployees.find((dicOption) => dicOption.intID === dicFiltersDraft.intEmployeeID) ?? null}
            getOptionLabel={(dicOption) => dicOption.strLabel}
            isOptionEqualToValue={(dicA, dicB) => dicA.intID === dicB.intID}
            onChange={(_objEvent, dicOption) =>
              setDicFiltersDraft((dicPrevious) => ({
                ...dicPrevious,
                intEmployeeID: dicOption ? dicOption.intID : ""
              }))
            }
            disabled={blnBusy || !blnCanView}
            renderInput={(params) => (
              <TextField {...params} className="app-mui-text-field" size="small" label={t("employee", "Employee")} placeholder={t("search_employee", "Search employee...")}
                InputProps={{ ...params.InputProps, startAdornment: (<><InputAdornment position="start"><SearchRoundedIcon sx={{ fontSize: 18, color: "#94a3b8" }} /></InputAdornment>{params.InputProps.startAdornment}</>) }} />
            )}
          />
          <CommonSearchableSelect
            className="app-mui-text-field"
            label={t("process_stage", "Process Stage")}
            value={dicFiltersDraft.strProcessStage}
            options={dicOptions.lstProcessStages.map((strStage) => ({ intID: strStage, strLabel: strStage }))}
            onChange={(strValue) => setDicFiltersDraft((dicPrevious) => ({ ...dicPrevious, strProcessStage: strValue }))}
            placeholder={t("all_stages", "All Stages")}
            size="small"
            disabled={blnBusy || !blnCanView}
            fullWidth
          />
          <CommonSearchableSelect
            className="app-mui-text-field"
            label={t("process_status", "Process Status")}
            value={dicFiltersDraft.strProcessStatus}
            options={dicOptions.lstProcessStatuses.map((strStatus) => ({ intID: strStatus, strLabel: strStatus }))}
            onChange={(strValue) => setDicFiltersDraft((dicPrevious) => ({ ...dicPrevious, strProcessStatus: strValue }))}
            placeholder={t("all_statuses", "All Statuses")}
            size="small"
            disabled={blnBusy || !blnCanView}
            fullWidth
          />
          <TextField
            className="app-mui-text-field"
            data-controlid="payroll-process-logs.list.search-text.input"
            inputProps={{ "data-controlid": "payroll-process-logs.list.search-text.input" }}
            label={t("search_text", "Search Text")}
            placeholder={t("search_text_placeholder", "Search message text")}
            value={dicFiltersDraft.strSearchText}
            onChange={(objEvent) => setDicFiltersDraft((dicPrevious) => ({ ...dicPrevious, strSearchText: objEvent.target.value }))}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon sx={{ fontSize: 18, color: "#94a3b8" }} /></InputAdornment> }}
            size="small"
            disabled={blnBusy || !blnCanView}
            fullWidth
          />
          <Box className={styles.searchActions}>
            <Button data-controlid="payroll-process-logs.list.search.button" className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={applySearch} disabled={blnBusy || !blnCanView}>
              {t("search", "Search")}
            </Button>
          </Box>
          <Box className={styles.searchActions}>
            <Button data-controlid="payroll-process-logs.list.clear.button" className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnBusy || !blnCanView}>
              {t("clear", "Clear")}
            </Button>
          </Box>
        </Box>
      </Box>

      <Box className={styles.tableCard} sx={{ position: "relative", p: "0 !important", borderRadius: "10px !important", boxShadow: "none" }}>
        {blnBusy ? (
          <MasterGridSkeleton strControlId="payroll-process-logs.list.skeleton" intColumns={6} />
        ) : !blnCanView ? (
          <Box className={styles.emptyState}>
            <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>
              {t("access_denied", "Payroll process log access is not available for your user group.")}
            </Typography>
            <Typography sx={{ mt: 1, color: "#64748b" }}>
              {t("access_denied_help", "Contact your administrator if you need payroll process log visibility.")}
            </Typography>
          </Box>
        ) : (
          <CommonTable toolbarNotice={<ListFiltersChangedNotice blnInline objDraft={dicFiltersDraft} objApplied={dicFiltersApplied ?? dicInitialFilters} blnHasResult={blnHasSearched} strControlId="payroll-process-logs.list.filters-changed.notice" />}
            columns={lstTableColumns}
            rows={lstTableRows}
            rowIdField="id"
            exportFileName="payroll_process_logs"
            showExportOptions={blnCanExport}
            showPaginationSummary
            emptyMessage={t("empty_message", "No payroll process logs found for the selected filters.")}
            searchPromptMessage={blnHasSearched ? undefined : t("select_criteria_message", strLogCriteriaMessage)}
            testIdPrefix="payroll-process-logs.list"
            onRowClick={(dicRow) => openLog(dicRow.strPayrollRunRecordUUID)}
            minTableWidth={1300}
            hideRowClickHint
            getRowSx={() => dicMasterRowSx}
            sx={{ p: 0, boxShadow: "none", background: "transparent" }}
          />
        )}
      </Box>

      <Snackbar
        open={objToast.blnOpen}
        autoHideDuration={3500}
        onClose={() => setObjToast((objPrevious) => ({ ...objPrevious, blnOpen: false }))}
        anchorOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <Alert onClose={() => setObjToast((objPrevious) => ({ ...objPrevious, blnOpen: false }))} severity={objToast.strSeverity} variant="filled">
          {objToast.strMessage}
        </Alert>
      </Snackbar>
    </Box>
  );
}
