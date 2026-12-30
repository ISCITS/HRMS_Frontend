"use client";

import ListFiltersChangedNotice from "@/Common/components/ListFiltersChangedNotice";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button, Link, Typography } from "@mui/material";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import { usePersistedListState } from "@/Common/utils/listState";
import { MasterBreadcrumbs, MasterGridSkeleton, dicMasterRowSx, onSearchEnter } from "@/components/master/MasterListUi";
import styles from "@/components/master/MasterScreen.module.css";
import { RunStatusPill } from "@/features/payroll/components/PayrollRunWorkspaceCards";
import { usePayrollProcessLogLabels } from "@/features/payroll-process-logs/hooks/usePayrollProcessLogLabels";
import { payrollProcessLogService } from "@/features/payroll-process-logs/services/payrollProcessLogService";
import type { PayrollRunLogFilters, PayrollRunLogRow } from "@/features/payroll-process-logs/types";
import { formatLogDateTime } from "@/features/payroll-process-logs/utils/formatLogDateTime";
import { ReportMonthField } from "@/features/reports/components/ReportFilterUi";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { formatPayrollMonth, payrollMonthSortValue } from "@/lib/payrollMonth";

const lstModuleCodes = ["PAYROLL_PROCESS_LOG", "PAYROLL_PROCESS_LOGS", "MASTER_PAYROLL_PROCESS_LOG"];

const dicEmptyFilters: PayrollRunLogFilters = { strPayrollMonth: "", strRunStatus: "", strSearchText: "" };

/** Payroll Process Logs: one row per payroll run; a row opens what was done on that run. */
export default function PayrollProcessLogPage() {
  const objRouter = useRouter();
  const { t } = usePayrollProcessLogLabels();
  const { blnLoading: blnRightsLoading, strError: strRightsError, canDoAny, canViewAny } = useModuleActionAccess(lstModuleCodes);
  const [lstRuns, setLstRuns] = useState<PayrollRunLogRow[]>([]);
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");
  const [dicDraft, setDicDraft] = usePersistedListState<PayrollRunLogFilters>("payroll-run-logs.searchDraft", dicEmptyFilters);
  // Filters of the last Search (null = not searched yet); used to reload the grid on return.
  const [dicApplied, setDicApplied] = usePersistedListState<PayrollRunLogFilters | null>("payroll-run-logs.searchApplied", null);
  const blnRestoreDoneRef = useRef(false);
  // Every run, loaded once, feeds the Payroll Run dropdown (narrowed by the chosen month).
  const [lstRunOptionsSource, setLstRunOptionsSource] = useState<PayrollRunLogRow[]>([]);

  const blnCanView = canViewAny();
  const blnCanExport = canDoAny("export");
  const blnBusy = blnLoading || blnRightsLoading;

  async function loadRuns(dicFilters: PayrollRunLogFilters) {
    if (!blnCanView) return;
    setBlnLoading(true);
    setStrError("");
    try {
      setLstRuns(await payrollProcessLogService.getRuns(dicFilters));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : t("load_logs_failed", "Unable to load payroll process logs."));
    } finally {
      setBlnLoading(false);
    }
  }

  useEffect(() => {
    if (blnRightsLoading || blnRestoreDoneRef.current) return;
    blnRestoreDoneRef.current = true;
    if (dicApplied) void loadRuns(dicApplied);
    if (blnCanView) {
      payrollProcessLogService.getRuns(dicEmptyFilters).then(setLstRunOptionsSource).catch(() => setLstRunOptionsSource([]));
    }
    // Runs once after rights load; later loads come from the Search button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnRightsLoading]);

  function applySearch() {
    if (blnBusy || !blnCanView) return;
    setDicApplied(dicDraft);
    void loadRuns(dicDraft);
  }

  function clearFilters() {
    setDicDraft(dicEmptyFilters);
    setDicApplied(null);
    setLstRuns([]);
    setStrError("");
  }

  function openRun(strRecordUUID: string) {
    objRouter.push(`/payroll/process-log/run/${strRecordUUID}`);
  }

  const lstStatusOptions = [
    { intID: "", strLabel: t("status_all", "All") },
    { intID: "DRAFT", strLabel: t("status_draft", "Draft") },
    { intID: "VALIDATED", strLabel: t("status_validated", "Validated") },
    { intID: "PROCESSED", strLabel: t("status_processed", "Processed") },
    { intID: "LOCKED", strLabel: t("status_locked", "Locked") },
    { intID: "FINALIZED", strLabel: t("status_finalized", "Finalized") },
    { intID: "CANCELLED", strLabel: t("status_cancelled", "Cancelled") },
  ];

  const lstRunOptions = useMemo(() => {
    const setSeen = new Set<string>();
    return lstRunOptionsSource
      .filter((dicRun) => !dicDraft.strPayrollMonth || String(dicRun.dtPayrollMonth || "").slice(0, 7) === dicDraft.strPayrollMonth)
      .filter((dicRun) => (setSeen.has(dicRun.strRunName) ? false : (setSeen.add(dicRun.strRunName), true)))
      .map((dicRun) => ({ intID: dicRun.strRunName, strLabel: dicRun.strRunName }));
  }, [dicDraft.strPayrollMonth, lstRunOptionsSource]);

  const lstRows = useMemo(
    () => lstRuns
      // The run is picked from a dropdown, so match it exactly (the API filter is a contains match).
      .filter((dicRun) => !dicApplied?.strSearchText || dicRun.strRunName === dicApplied.strSearchText)
      .map((dicRun) => ({
      id: dicRun.strRecordUUID,
      strRunNameText: dicRun.strRunName,
      strRunName: (
        <Link
          className="app-master-first-column-link"
          component="button"
          type="button"
          underline="none"
          data-controlid="payroll-process-logs.list.row.run.link"
          data-row-key={dicRun.strRecordUUID}
          onClick={(objEvent) => { objEvent.stopPropagation(); openRun(dicRun.strRecordUUID); }}
        >
          {dicRun.strRunName}
        </Link>
      ),
      dtPayrollMonth: formatPayrollMonth(dicRun.dtPayrollMonth),
      intMonthSort: payrollMonthSortValue(dicRun.dtPayrollMonth),
      strStatusText: dicRun.strRunStatus === "PROCESSED" && dicRun.blnIsLocked ? "LOCKED" : dicRun.strRunStatus,
      strRunStatus: <RunStatusPill strStatus={dicRun.strRunStatus} blnIsLocked={dicRun.blnIsLocked} t={t} />,
      intEmployeeCount: dicRun.intEmployeeCount,
      intProcessedCount: dicRun.intProcessedCount,
      intFailedCount: dicRun.intFailedCount,
      intReprocessCount: dicRun.intReprocessCount,
      dtLastProcessedOn: formatLogDateTime(dicRun.dtLastProcessedOn),
      intLastProcessedSort: dicRun.dtLastProcessedOn ? new Date(dicRun.dtLastProcessedOn).getTime() : 0,
      strLastProcessedBy: dicRun.strLastProcessedBy || "-",
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lstRuns, dicApplied, t],
  );

  const lstColumns: CommonTableColumn<(typeof lstRows)[number]>[] = [
    { field: "strRunName", headerName: t("payroll_run", "Payroll Run"), width: 260, sortAccessor: (dicRow) => dicRow.strRunNameText, exportAccessor: (dicRow) => dicRow.strRunNameText },
    { field: "dtPayrollMonth", headerName: t("payroll_month", "Payroll Month"), sortAccessor: (dicRow) => dicRow.intMonthSort },
    { field: "strRunStatus", headerName: t("status", "Status"), sortAccessor: (dicRow) => dicRow.strStatusText, exportAccessor: (dicRow) => dicRow.strStatusText },
    { field: "intEmployeeCount", headerName: t("employees", "Employees"), align: "right" },
    { field: "intProcessedCount", headerName: t("processed", "Processed"), align: "right" },
    { field: "intFailedCount", headerName: t("failed", "Failed"), align: "right" },
    { field: "intReprocessCount", headerName: t("times_reprocessed", "Times Reprocessed"), align: "right" },
    { field: "dtLastProcessedOn", headerName: t("last_processed", "Last Processed"), width: 180, sortAccessor: (dicRow) => dicRow.intLastProcessedSort },
    { field: "strLastProcessedBy", headerName: t("last_processed_by", "Last Processed By"), width: 170 },
  ];

  return (
    <Box className={styles.page}>
      <MasterBreadcrumbs
        strSection={t("breadcrumb_section", "Payroll")}
        strTitle={t("breadcrumb_title", "Payroll Process Logs")}
        lstNotices={[
          strRightsError && !blnCanView && !blnBusy ? { strKey: "rights", strSeverity: "warning", objMessage: strRightsError } : null,
          { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
        ]}
      />

      <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
        <Box
          className={styles.searchRow}
          aria-busy={blnBusy}
          onKeyDown={onSearchEnter(applySearch)}
          sx={{
            alignItems: "center",
            "&&": { gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "minmax(170px, 0.8fr) minmax(220px, 1.4fr) minmax(150px, 0.8fr) max-content max-content" } },
            "& .MuiButton-root": { alignSelf: "center", whiteSpace: "nowrap" },
          }}
        >
          <ReportMonthField
            strLabel={t("payroll_month", "Payroll Month")}
            strValue={dicDraft.strPayrollMonth}
            // A run picked for another month no longer fits, so it is cleared.
            fnOnChange={(strValue) => setDicDraft((dicPrevious) => ({
              ...dicPrevious,
              strPayrollMonth: strValue,
              strSearchText: strValue && dicPrevious.strSearchText && !lstRunOptionsSource.some((dicRun) => dicRun.strRunName === dicPrevious.strSearchText && String(dicRun.dtPayrollMonth || "").slice(0, 7) === strValue) ? "" : dicPrevious.strSearchText,
            }))}
            strControlId="payroll-process-logs.list.month.input"
            blnDisabled={blnBusy || !blnCanView}
          />
          <CommonSearchableSelect
            className="app-mui-text-field"
            controlId="payroll-process-logs.list.run.select"
            label={t("payroll_run", "Payroll Run")}
            value={dicDraft.strSearchText}
            options={lstRunOptions}
            onChange={(strValue) => setDicDraft((dicPrevious) => ({ ...dicPrevious, strSearchText: String(strValue || "") }))}
            size="small"
            disabled={blnBusy || !blnCanView}
            fullWidth
          />
          <CommonSearchableSelect
            className="app-mui-text-field"
            controlId="payroll-process-logs.list.status.select"
            label={t("status", "Status")}
            value={dicDraft.strRunStatus}
            options={lstStatusOptions}
            onChange={(strValue) => setDicDraft((dicPrevious) => ({ ...dicPrevious, strRunStatus: String(strValue || "") }))}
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
          <MasterGridSkeleton strControlId="payroll-process-logs.list.skeleton" intColumns={9} />
        ) : !blnCanView ? (
          <Box className={styles.emptyState}>
            <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>
              {t("access_denied", "Payroll process log access is not available for your user group.")}
            </Typography>
          </Box>
        ) : (
          <CommonTable
            toolbarNotice={<ListFiltersChangedNotice blnInline objDraft={dicDraft} objApplied={dicApplied ?? dicEmptyFilters} blnHasResult={Boolean(dicApplied)} strControlId="payroll-process-logs.list.filters-changed.notice" />}
            columns={lstColumns}
            rows={lstRows}
            rowIdField="id"
            exportFileName="payroll_process_logs"
            exportFormats={["excel"]}
            showExportOptions={blnCanExport}
            showPaginationSummary
            emptyMessage={t("empty_runs_message", "No payroll runs found for the selected filters.")}
            searchPromptMessage={dicApplied ? undefined : t("search_runs_prompt", "Pick a payroll month or run, then click Search.")}
            testIdPrefix="payroll-process-logs.list"
            onRowClick={(dicRow) => openRun(String(dicRow.id))}
            minTableWidth={1250}
            hideRowClickHint
            getRowSx={() => dicMasterRowSx}
            sx={{ p: 0, boxShadow: "none", background: "transparent" }}
          />
        )}
      </Box>
    </Box>
  );
}
