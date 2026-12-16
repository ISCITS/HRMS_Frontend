"use client";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  Box,
  Button,
  Link,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import { MasterBreadcrumbs, MasterGridSkeleton, dicMasterRowSx, onSearchEnter } from "@/components/master/MasterListUi";
import masterStyles from "@/components/master/MasterScreen.module.css";
import { usePersistedListState } from "@/Common/utils/listState";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import { objWorkspaceButtonSx, RunStatusPill } from "@/features/payroll/components/PayrollRunWorkspaceCards";
import { payrollRunService } from "@/features/payroll/services/payrollRunService";
import type { PayrollRunListRecord } from "@/features/payroll/types";
import { canShowEditRun } from "@/features/payroll/utils/payrollRunWorkflow";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { formatPayrollMonth, payrollMonthSortValue } from "@/lib/payrollMonth";

type RunStatusFilter = "All" | "DRAFT" | "VALIDATED" | "PROCESSED" | "LOCKED" | "FINALIZED" | "CANCELLED";

type SearchForm = {
  strSearch: string;
  /** "MMM-YYYY" (e.g. "Dec-2026"), "" = any month. */
  strSearchMonth: string;
  /** Scope label as shown in the Scope column, "All" = all scopes. */
  strScope?: string;
  strStatus: RunStatusFilter;
};

const dicEmptySearch: SearchForm = {
  strSearch: "",
  strSearchMonth: "",
  strScope: "All",
  strStatus: "All",
};

const lstPayrollRunModuleCodes = ["PAYROLL_RUN", "PAYROLL_RUNS", "PAYROLL_PROCESS", "PAYROLL_PROCESSES"];

/** "Dec 2026" for the grid. */
function formatGridMonth(strDate: string) {
  return formatPayrollMonth(strDate).replace("-", " ");
}

/** Payroll Month filter: the last 24 months and the next 2, newest first; value "MMM-YYYY". */
function buildMonthOptions(strAll: string) {
  const objToday = new Date();
  const lstOptions: Array<{ intID: string; strLabel: string }> = [{ intID: "", strLabel: strAll }];
  for (let intOffset = 2; intOffset >= -24; intOffset -= 1) {
    const objMonth = new Date(objToday.getFullYear(), objToday.getMonth() + intOffset, 1);
    const strIso = `${objMonth.getFullYear()}-${String(objMonth.getMonth() + 1).padStart(2, "0")}-01`;
    lstOptions.push({
      intID: formatPayrollMonth(strIso),
      strLabel: new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(objMonth),
    });
  }
  return lstOptions;
}

/** Scope column: the entity for an Entity run, "Selected Employees", or the payroll group ("All Employees" when none). */
function getRunScopeLabel(dicRow: PayrollRunListRecord, t: (strKey: string, strFallback: string) => string) {
  if (dicRow.strScopeType === "AllocationEntity") {
    return dicRow.strScopedAllocationEntityName || t("scope_entity", "Entity");
  }
  if (dicRow.strScopeType === "SelectedEmployee") {
    return dicRow.strScopedEmployeeName || t("scope_selected_employee", "Selected Employees");
  }
  return dicRow.strPayrollGroupName || t("scope_all_employees", "All Employees");
}

function getRunStatusKey(dicRow: PayrollRunListRecord): RunStatusFilter {
  return dicRow.strRunStatus === "PROCESSED" && dicRow.blnIsLocked ? "LOCKED" : (dicRow.strRunStatus as RunStatusFilter);
}

export default function PayrollRunListPage() {
  const objRouter = useRouter();
  const { t } = useModuleLabels("payroll-runs");
  const { blnLoading: blnRightsLoading, strError: strRightsError, canDoAny, canViewAny } = useModuleActionAccess(lstPayrollRunModuleCodes);
  const [lstRuns, setLstRuns] = useState<PayrollRunListRecord[]>([]);
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");
  // Search-first: the grid stays empty until the user clicks Search.
  const [blnHasSearched, setBlnHasSearched] = usePersistedListState("payroll-runs.hasSearched", false);
  const [dicSearchDraft, setDicSearchDraft] = usePersistedListState<SearchForm>("payroll-runs.searchDraft", dicEmptySearch);
  const [dicSearchApplied, setDicSearchApplied] = usePersistedListState<SearchForm>("payroll-runs.searchApplied", dicEmptySearch);
  // Coming back from a run page: reload the grid with the restored filters once rights are known.
  const blnRestoreLoadDoneRef = useRef(false);
  const blnCanView = canViewAny() || canDoAny("list");
  const blnCanAdd = canDoAny("add");
  const blnCanExport = canDoAny("export");
  const blnCanEdit = canDoAny("edit");
  const lstMonthOptions = useMemo(() => buildMonthOptions(t("month_all", "All months")), [t]);
  const lstStatusOptions = useMemo(() => ([
    { intID: "All", strLabel: t("status_all", "All") },
    { intID: "DRAFT", strLabel: t("status_draft", "Draft") },
    { intID: "VALIDATED", strLabel: t("status_validated", "Validated") },
    { intID: "PROCESSED", strLabel: t("status_processed", "Processed") },
    { intID: "LOCKED", strLabel: t("status_locked", "Locked") },
    { intID: "FINALIZED", strLabel: t("status_finalized", "Finalized") },
    { intID: "CANCELLED", strLabel: t("status_cancelled", "Cancelled") },
  ]), [t]);
  // Scopes come from the runs loaded by the last search (the list is search-first).
  const lstScopeOptions = useMemo(() => {
    const setScopes = new Set(lstRuns.map((dicRun) => getRunScopeLabel(dicRun, t)));
    const strDraftScope = dicSearchDraft.strScope ?? "All";
    if (strDraftScope !== "All") setScopes.add(strDraftScope);
    return [
      { intID: "All", strLabel: t("scope_all", "All scopes") },
      ...Array.from(setScopes).sort().map((strScope) => ({ intID: strScope, strLabel: strScope })),
    ];
  }, [lstRuns, t, dicSearchDraft.strScope]);

  async function loadRuns(objFilters: SearchForm = dicSearchApplied) {
    if (!blnCanView) {
      setLstRuns([]);
      setBlnLoading(false);
      return;
    }

    setBlnLoading(true);
    setStrError("");
    setBlnHasSearched(true);
    try {
      // "Locked" is a Processed run with the lock on: ask the server for Processed, split below.
      setLstRuns(await payrollRunService.getPayrollRuns({
        strSearch: objFilters.strSearch,
        strStatus: objFilters.strStatus === "LOCKED" ? "PROCESSED" : objFilters.strStatus,
      }));
    } catch (objError) {
      setStrError(
        objError instanceof Error
          ? objError.message
          : "Unable to load payroll runs."
      );
    } finally {
      setBlnLoading(false);
    }
  }

  useEffect(() => {
    if (blnRestoreLoadDoneRef.current || blnRightsLoading) return;
    blnRestoreLoadDoneRef.current = true;
    if (blnHasSearched) {
      loadRuns(dicSearchApplied).catch(() => undefined);
    }
    // Runs once after rights load; later loads come from the Search button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnRightsLoading]);

  const lstFilteredRows = useMemo(() => {
    const strSearch = dicSearchApplied.strSearch.trim().toLowerCase();
    const strMonth = dicSearchApplied.strSearchMonth.trim().toLowerCase();
    const strScope = dicSearchApplied.strScope ?? "All";
    return lstRuns.filter((dicRow) => {
      const blnSearchMatch = !strSearch || dicRow.strRunName.toLowerCase().includes(strSearch);
      const blnMonthMatch = !strMonth || formatPayrollMonth(dicRow.dtPayrollMonth).toLowerCase() === strMonth;
      const blnScopeMatch = strScope === "All" || getRunScopeLabel(dicRow, t) === strScope;
      const blnStatusMatch = dicSearchApplied.strStatus === "All" || getRunStatusKey(dicRow) === dicSearchApplied.strStatus;
      return blnSearchMatch && blnMonthMatch && blnScopeMatch && blnStatusMatch;
    });
  }, [dicSearchApplied, lstRuns, t]);

  function openRun(strRecordUUID: string) {
    objRouter.push(`/payroll/runs/${strRecordUUID}`);
  }

  const lstTableRows = useMemo(
    () =>
      lstFilteredRows.map((dicRow) => {
        // A Draft has not counted its employees yet: a dash, not 0.
        const intEmployees = dicRow.strRunStatus === "DRAFT" ? 0 : dicRow.intEmployeeCount || dicRow.dicSummary.intInputCount || 0;
        return {
          id: dicRow.intID,
          strRecordUUID: dicRow.strRecordUUID,
          strRunNameSort: dicRow.strRunName,
          strRunNameExport: dicRow.strRunName,
          strRunName: (
            <Link
              className="app-master-first-column-link"
              component="button"
              type="button"
              underline="none"
              data-controlid="payroll-runs.list.row.name.link"
              data-row-key={String(dicRow.intID)}
              onClick={(objEvent) => { objEvent.stopPropagation(); openRun(dicRow.strRecordUUID); }}
            >
              {dicRow.strRunName}
            </Link>
          ),
          dtPayrollMonth: formatGridMonth(dicRow.dtPayrollMonth),
          intPayrollMonthSort: payrollMonthSortValue(dicRow.dtPayrollMonth),
          strScope: getRunScopeLabel(dicRow, t),
          intEmployees: intEmployees || "—",
          intEmployeesSort: intEmployees,
          strStatusExport: getRunStatusKey(dicRow),
          strRunStatus: <RunStatusPill strStatus={dicRow.strRunStatus} blnIsLocked={dicRow.blnIsLocked} t={t} />,
          dtLastProcessedOn: dicRow.dtLastExecutedOn
            ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(dicRow.dtLastExecutedOn))
            : "—",
          objActions: canShowEditRun(dicRow, blnCanEdit) ? (
            <Link
              component="button"
              type="button"
              underline="hover"
              data-controlid="payroll-runs.list.row.edit.link"
              data-row-key={String(dicRow.intID)}
              onClick={(objEvent) => { objEvent.stopPropagation(); objRouter.push(`/payroll/runs/${dicRow.strRecordUUID}/edit`); }}
            >
              {t("edit", "Edit")}
            </Link>
          ) : "",
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lstFilteredRows, objRouter, t, blnCanEdit]
  );

  const lstTableColumns = useMemo<CommonTableColumn<(typeof lstTableRows)[number]>[]>(
    () => [
      { field: "strRunName", headerName: t("run_name_column", "Run Name"), sortAccessor: (dicRow) => dicRow.strRunNameSort, exportAccessor: (dicRow) => dicRow.strRunNameExport },
      { field: "dtPayrollMonth", headerName: t("payroll_month", "Payroll Month"), sortAccessor: (dicRow) => dicRow.intPayrollMonthSort },
      { field: "strScope", headerName: t("scope", "Scope") },
      { field: "intEmployees", headerName: t("employees", "Employees"), sortAccessor: (dicRow) => dicRow.intEmployeesSort },
      { field: "strRunStatus", headerName: t("status", "Status"), sortable: false, filterable: false, width: 140, exportAccessor: (dicRow) => dicRow.strStatusExport },
      { field: "dtLastProcessedOn", headerName: t("last_processed", "Last Processed") },
      ...(blnCanEdit ? [{ field: "objActions" as const, headerName: t("actions", "Actions"), sortable: false, filterable: false, exportable: false, width: 90 }] : []),
    ],
    [t, blnCanEdit]
  );

  const blnBusy = blnLoading || blnRightsLoading;

  function applySearch() {
    if (blnBusy) return;
    setDicSearchApplied(dicSearchDraft);
    loadRuns(dicSearchDraft).catch(() => undefined);
  }

  return (
    <Box className={masterStyles.page}>
      <MasterBreadcrumbs
        strSection={t("breadcrumb_section", "Payroll")}
        strTitle={t("breadcrumb_title", "Payroll Runs")}
        lstNotices={[
          { strKey: "rights", strSeverity: "warning", objMessage: strRightsError },
          { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
        ]}
      />

      <Box sx={{ alignItems: { xs: "flex-start", sm: "center" }, display: "flex", flexDirection: { xs: "column", sm: "row" }, gap: 1.5, justifyContent: "space-between", py: 0.5 }}>
        <Typography component="h1" sx={{ color: "#0f2747", fontSize: { xs: "1.35rem", md: "1.6rem" }, fontWeight: 800, lineHeight: 1.2 }}>
          {t("page_title", "Payroll Runs")}
        </Typography>
        {blnCanAdd ? (
          <Button
            controlId="payroll-runs.list.add.button"
            sx={{ ...objWorkspaceButtonSx.primary, flexShrink: 0, "& .MuiButton-startIcon": { mr: 0.75 } }}
            startIcon={<AddRoundedIcon sx={{ fontSize: "20px !important" }} />}
            onClick={() => objRouter.push("/payroll/runs/new")}
          >
            {t("add_button", "Add Payroll Run")}
          </Button>
        ) : null}
      </Box>

      <Box className={masterStyles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
        <Box
          className={masterStyles.searchRow}
          aria-busy={blnBusy}
          onKeyDown={onSearchEnter(applySearch)}
          sx={{
            alignItems: "center",
            "&&": { gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "minmax(170px, 1fr) minmax(180px, 1.1fr) minmax(140px, 0.8fr) minmax(200px, 1.2fr) max-content max-content" } },
            "& .MuiButton-root": { alignSelf: "center", whiteSpace: "nowrap" },
          }}
        >
          <CommonSearchableSelect
            className="app-mui-text-field"
            controlId="payroll-runs.list.search-month.select"
            label={t("payroll_month", "Payroll Month")}
            value={dicSearchDraft.strSearchMonth}
            options={lstMonthOptions}
            onChange={(value) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchMonth: String(value || "") }))}
            size="small"
            disabled={blnBusy}
            fullWidth
          />
          <CommonSearchableSelect
            className="app-mui-text-field"
            controlId="payroll-runs.list.search-scope.select"
            label={t("scope_entity_filter", "Scope / Entity")}
            value={dicSearchDraft.strScope ?? "All"}
            options={lstScopeOptions}
            onChange={(value) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strScope: String(value || "All") }))}
            size="small"
            disabled={blnBusy}
            fullWidth
          />
          <CommonSearchableSelect
            className="app-mui-text-field"
            controlId="payroll-runs.list.search-status.select"
            label={t("status", "Status")}
            value={dicSearchDraft.strStatus}
            options={lstStatusOptions}
            onChange={(value) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strStatus: (value || "All") as RunStatusFilter }))}
            size="small"
            disabled={blnBusy}
            fullWidth
          />
          <TextField
            className="app-mui-text-field"
            size="small"
            controlId="payroll-runs.list.search.input"
            label={t("run_name_column", "Run Name")}
            value={dicSearchDraft.strSearch}
            onChange={(objEvent) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearch: objEvent.target.value }))}
            placeholder={t("search_placeholder", "Search by run name")}
            disabled={blnBusy}
            fullWidth
          />
          <Box className={masterStyles.searchActions}>
            <Button controlId="payroll-runs.list.search.button" className={masterStyles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={applySearch} disabled={blnBusy}>
              {t("search", "Search")}
            </Button>
          </Box>
          <Box className={masterStyles.searchActions}>
            <Button
              controlId="payroll-runs.list.clear.button"
              className={masterStyles.secondaryButton}
              startIcon={<ClearRoundedIcon />}
              onClick={() => {
                setDicSearchDraft(dicEmptySearch);
                setDicSearchApplied(dicEmptySearch);
                setLstRuns([]);
                setBlnHasSearched(false);
                setStrError("");
              }}
              disabled={blnBusy}
            >
              {t("clear", "Clear")}
            </Button>
          </Box>
        </Box>
      </Box>

      <Box className={masterStyles.tableCard} sx={{ position: "relative", p: "0 !important", borderRadius: "10px !important", boxShadow: "none" }}>
        {blnCanView && !blnBusy ? (
          <Box sx={{ alignItems: "baseline", display: "flex", justifyContent: "space-between", px: 2.25, pt: 1.75 }} data-testid="payroll-runs.list.table-header">
            <Typography sx={{ color: "#1b2f4b", fontSize: "1.15rem", fontWeight: 800 }}>{t("table_title", "Payroll runs")}</Typography>
            {blnHasSearched ? (
              <Typography sx={{ color: "#5b6b82", fontSize: "0.92rem" }}>
                {lstTableRows.length} {lstTableRows.length === 1 ? t("record", "record") : t("records", "records")}
              </Typography>
            ) : null}
          </Box>
        ) : null}
        {blnBusy ? (
          <MasterGridSkeleton strControlId="payroll-runs.list.skeleton" intColumns={7} />
        ) : !blnCanView ? (
          <Box className={masterStyles.emptyState}>
            <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>{t("access_denied", "Payroll run access is not available for your user group.")}</Typography>
            <Typography sx={{ mt: 1, color: "#64748b" }}>{t("access_denied_help", "Contact your administrator if you need payroll run visibility.")}</Typography>
          </Box>
        ) : (
          <CommonTable
            columns={lstTableColumns}
            rows={lstTableRows}
            rowIdField="id"
            exportFileName="payroll-runs"
            showExportOptions={blnCanExport}
            showPaginationSummary
            emptyMessage={t("empty_message", "No payroll runs found for the current filters.")}
            searchPromptMessage={blnHasSearched ? undefined : "Select filters and click Search to view payroll runs."}
            testIdPrefix="payroll-runs.list"
            onRowClick={(dicRow) => openRun(dicRow.strRecordUUID)}
            minTableWidth={900}
            hideRowClickHint
            getRowSx={() => dicMasterRowSx}
            sx={{ p: 0, boxShadow: "none", background: "transparent" }}
          />
        )}
      </Box>
    </Box>
  );
}
