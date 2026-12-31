"use client";

import PayrollDataChangedNotice from "@/features/payroll/components/PayrollDataChangedNotice";
import { usePayrollDataFreshness } from "@/features/payroll/hooks/usePayrollDataFreshness";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button, MenuItem, TextField } from "@mui/material";
import { useEffect, useMemo, useState } from "react";

import RegisterViewer, { registerColumnsFor, type RegisterExportView, type RegisterViewerColumn } from "./RegisterViewer";
import CheckboxMultiSelectFilter from "./CheckboxMultiSelectFilter";
import { getRunNameOnly } from "@/features/payroll/utils/payrollRunName";
import PayrollRunFilter from "./PayrollRunFilter";
import { exportRegisterViewExcel, registerCellValue } from "@/features/reports/utils/registerViewExport";
import PageNotices from "@/Common/components/PageNotices";
import { PayrollReportActions, PayrollReportFilters, PayrollReportLayout } from "./PayrollReportLayout";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import type { StatutoryReportCode, StatutoryReportRow } from "@/features/payroll/types";
import { ReportMonthField, ReportMoreFilters, SingleSelectFilter } from "@/features/reports/components/ReportFilterUi";
import {
  hasPayrollReportCriteria,
  strPayrollReportCriteriaMessage,
  usePayrollReportFilterOptions,
} from "@/features/reports/hooks/usePayrollReportFilterOptions";
import { payrollReportService } from "@/features/reports/services/payrollReportService";
import { useReportFiltersChanged } from "@/features/reports/hooks/useReportFiltersChanged";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { formatPayrollMonth } from "@/lib/payrollMonth";

type SearchForm = {
  strSearchEmployee: string;
  strSearchRun: string;
  strStatus: string;
  strStatutoryCode: StatutoryReportCode;
  strDepartment: string;
  strLocation: string;
  strAllocationEntity: string;
  strPayrollMonth: string;
};

const dicEmptySearch: SearchForm = {
  strSearchEmployee: "",
  strSearchRun: "",
  strStatus: "All",
  strStatutoryCode: "PF",
  strDepartment: "",
  strLocation: "",
  strAllocationEntity: "",
  strPayrollMonth: "",
};
const lstRowsPerPageOptions = [10, 20, 50];
type MoreFiltersForm = Pick<SearchForm, "strDepartment" | "strLocation" | "strAllocationEntity">;
const dicEmptyMoreFilters: MoreFiltersForm = { strDepartment: "", strLocation: "", strAllocationEntity: "" };
const lstReportTypes: Array<{ strCode: StatutoryReportCode; strLabel: string; strFile: string }> = [
  { strCode: "PF", strLabel: "PF Report", strFile: "pf-report" },
  { strCode: "ESI", strLabel: "ESI Report", strFile: "esi-report" },
  // Professional Tax and Labour Welfare Fund reports come back once their configuration is in place.
];

function formatMonth(strDate: string | null) {
  return formatPayrollMonth(strDate);
}

function formatCurrency(decValue: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(decValue || 0);
}

function formatPercent(decValue: number | null) {
  return decValue === null || decValue === undefined ? "-" : `${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 4 }).format(decValue)}%`;
}

function getReportMeta(strCode: StatutoryReportCode) {
  return lstReportTypes.find((dicType) => dicType.strCode === strCode) ?? lstReportTypes[0];
}

export default function StatutoryReportPage() {
  const { blnLoading: blnRightsLoading, canDoAny, canViewAny } = useModuleActionAccess(["REPORTS", "STATUTORY_REPORT", "REPORT_STATUTORY", "PAYROLL_RESULTS", "PAYROLL_RESULT"]);
  const [lstRows, setLstRows] = useState<StatutoryReportRow[]>([]);
  const [blnLoading, setBlnLoading] = useState(false);
  const [dicMoreFiltersDraft, setDicMoreFiltersDraft] = useState<MoreFiltersForm>(dicEmptyMoreFilters);
  const [strError, setStrError] = useState("");
  const [dicSearchDraft, setDicSearchDraft] = useState<SearchForm>(dicEmptySearch);
  const [dicSearchApplied, setDicSearchApplied] = useState<SearchForm>(dicEmptySearch);
  const blnCanView = canViewAny() || canDoAny("view") || canDoAny("list");
  const blnPageLoading = blnRightsLoading || blnLoading;
  const objPayrollFreshness = usePayrollDataFreshness(blnCanView);
  // Search-first: nothing loads on open; dropdowns come from a light lookup.
  const { dicFilterOptions, getMonthRunFilterOptions, blnLookupReady, strLookupError, setStrLookupError, lstEmployeeOptions, strLatestPayrollMonth } = usePayrollReportFilterOptions(blnCanView);
  const [blnHasSearched, setBlnHasSearched] = useState(false);
  const [blnShowCriteriaHint, setBlnShowCriteriaHint] = useState(false);
  // Payroll Month opens on the latest payroll month that has results.
  const dicDefaultSearch = useMemo<SearchForm>(() => ({ ...dicEmptySearch, strPayrollMonth: strLatestPayrollMonth }), [strLatestPayrollMonth]);
  useEffect(() => {
    if (!strLatestPayrollMonth) return;
    setDicSearchDraft((dicPrevious) => (dicPrevious.strPayrollMonth ? dicPrevious : { ...dicPrevious, strPayrollMonth: strLatestPayrollMonth }));
  }, [strLatestPayrollMonth]);
  // Filters edited after the report was generated: the grid is marked out of date until Search.
  const blnFiltersChanged = useReportFiltersChanged(dicSearchDraft, dicSearchApplied, blnHasSearched && !blnLoading);

  async function loadRows(objFilters: SearchForm) {
    if (!hasPayrollReportCriteria(objFilters)) {
      setLstRows([]);
      setBlnHasSearched(false);
      return;
    }
    setBlnShowCriteriaHint(false);
    setBlnLoading(true);
    setStrError("");
    try {
      // Remembers the figures' version so a later reprocess shows the Refresh notice.
      setLstRows(await objPayrollFreshness.trackLoad(() => payrollReportService.getStatutoryReportRows(objFilters), objFilters.strPayrollMonth, () => loadRows(objFilters)));
      setBlnHasSearched(true);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load statutory report.");
    } finally {
      setBlnLoading(false);
    }
  }

  const lstFilteredRows = lstRows;
  const dicTotals = useMemo(() => lstFilteredRows.reduce((dicAccumulator, dicRow) => ({
    decBasis: dicAccumulator.decBasis + (dicRow.decBasisAmount || 0),
    decEmployee: dicAccumulator.decEmployee + (dicRow.decEmployeeAmount || 0),
    decEmployer: dicAccumulator.decEmployer + (dicRow.decEmployerAmount || 0),
    decTotal: dicAccumulator.decTotal + (dicRow.decTotalAmount || 0),
  }), { decBasis: 0, decEmployee: 0, decEmployer: 0, decTotal: 0 }), [lstFilteredRows]);
  const dicReportMeta = getReportMeta(dicSearchApplied.strStatutoryCode);

  function applyFilters(dicFilters: SearchForm) {
    setDicSearchDraft(dicFilters);
    if (!hasPayrollReportCriteria(dicFilters)) {
      setBlnShowCriteriaHint(true);
      return;
    }
    setDicSearchApplied(dicFilters);
    loadRows(dicFilters).catch(() => undefined);
  }

  function clearFilters() {
    // Back to the opening state: latest payroll month picked, nothing loaded until Search.
    setDicSearchDraft(dicDefaultSearch);
    setDicSearchApplied(dicEmptySearch);
    setDicMoreFiltersDraft(dicEmptyMoreFilters);
    setBlnShowCriteriaHint(false);
    setStrError("");
    loadRows(dicEmptySearch).catch(() => undefined);
  }

  function applyMoreFilters() {
    applyFilters({ ...dicSearchDraft, ...dicMoreFiltersDraft });
  }

  const lstDetailTableRows = useMemo(
    () =>
      lstFilteredRows.map((dicRow) => ({
        intID: dicRow.intID,
        strPayrollMonth: formatMonth(dicRow.dtPayrollMonth),
        strPayrollMonthSortValue: dicRow.dtPayrollMonth ? new Date(dicRow.dtPayrollMonth).getTime() : 0,
        strEmployeeCode: dicRow.strEmployeeCode,
        strEmployeeName: dicRow.strEmployeeName,
        strStatutoryName: dicRow.strStatutoryName,
        decBasisAmount: formatCurrency(dicRow.decBasisAmount),
        decBasisAmountSortValue: Number(dicRow.decBasisAmount ?? 0),
        decEmployeeRatePercent: formatPercent(dicRow.decEmployeeRatePercent),
        decEmployeeRatePercentSortValue: Number(dicRow.decEmployeeRatePercent ?? 0),
        decEmployerRatePercent: formatPercent(dicRow.decEmployerRatePercent),
        decEmployerRatePercentSortValue: Number(dicRow.decEmployerRatePercent ?? 0),
        decEmployeeAmount: formatCurrency(dicRow.decEmployeeAmount),
        decEmployeeAmountSortValue: Number(dicRow.decEmployeeAmount ?? 0),
        decEmployerAmount: formatCurrency(dicRow.decEmployerAmount),
        decEmployerAmountSortValue: Number(dicRow.decEmployerAmount ?? 0),
        decTotalAmount: formatCurrency(dicRow.decTotalAmount),
        decTotalAmountSortValue: Number(dicRow.decTotalAmount ?? 0),
      })),
    [lstFilteredRows],
  );

  const lstDetailColumnGroups = ["Employee Information", "Contributions"];
  const columnDetail = registerColumnsFor<(typeof lstDetailTableRows)[number]>();
  const lstDetailTableColumns: RegisterViewerColumn<(typeof lstDetailTableRows)[number]>[] = [
    columnDetail("Employee Information", "strEmployeeName", "Employee Name", 220),
    columnDetail("Employee Information", "strEmployeeCode", "Employee Code", 140),
    columnDetail("Employee Information", "strPayrollMonth", "Payroll Month", 140, { fnSort: (row) => row.strPayrollMonthSortValue }),
    columnDetail("Contributions", "strStatutoryName", "Statutory", 170),
    columnDetail("Contributions", "decBasisAmount", "Basis", 140, { fnSort: (row) => row.decBasisAmountSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decBasis) }),
    columnDetail("Contributions", "decEmployeeRatePercent", "Employee Rate", 130, { fnSort: (row) => row.decEmployeeRatePercentSortValue, strAlign: "right" }),
    columnDetail("Contributions", "decEmployerRatePercent", "Employer Rate", 130, { fnSort: (row) => row.decEmployerRatePercentSortValue, strAlign: "right" }),
    columnDetail("Contributions", "decEmployeeAmount", "Employee Amount", 150, { fnSort: (row) => row.decEmployeeAmountSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decEmployee) }),
    columnDetail("Contributions", "decEmployerAmount", "Employer Amount", 150, { fnSort: (row) => row.decEmployerAmountSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decEmployer) }),
    columnDetail("Contributions", "decTotalAmount", "Total", 140, { fnSort: (row) => row.decTotalAmountSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decTotal) }),
  ];

  // Exports follow the screen: visible columns in screen order, rows in screen sort order.
  type StatutoryTableRow = Record<string, unknown>;
  const lstActiveColumns = lstDetailTableColumns as unknown as RegisterViewerColumn<StatutoryTableRow>[];
  const exportInput = (objView: RegisterExportView<StatutoryTableRow>) => ({
    strTitle: dicReportMeta.strLabel,
    strSubtitle: [
      dicSearchApplied.strPayrollMonth ? `Payroll Month: ${formatMonth(`${dicSearchApplied.strPayrollMonth}-01`)}` : "",
      dicSearchApplied.strSearchRun ? `Payroll Run: ${getRunNameOnly(dicSearchApplied.strSearchRun)}` : "",
    ].filter(Boolean).join(" · ") || undefined,
    lstColumns: lstActiveColumns,
    objView,
    // Amount / rate columns export as numbers, the rest as shown on screen.
    fnValue: registerCellValue,
  });

  const objViewerProps = {
    title: "Statutory Reports",
    // Only a report run shows "Generating report..."; opening the screen shows the Generate prompt.
    loading: blnLoading,
    hasSearched: blnHasSearched,
    error: strError,
    exports: canDoAny("export") ? [
      { label: "Excel (.xlsx)", controlId: "reports.statutory.export-excel.button", run: (objView: RegisterExportView<StatutoryTableRow>) => void exportRegisterViewExcel(`${dicReportMeta.strFile}-${dicSearchApplied.strPayrollMonth || "report"}.xlsx`, exportInput(objView)) },
    ] : [],
    pageSizes: lstRowsPerPageOptions,
    pageResetKey: lstFilteredRows,
    searchPrompt: strPayrollReportCriteriaMessage,
    emptyMessage: "No statutory report rows found for the current filters.",
    onRetry: () => void loadRows(dicSearchApplied),
    controlPrefix: "reports.statutory",
    filtersChanged: blnFiltersChanged,
  };

  return (
    <PayrollReportLayout>
      <PayrollReportFilters>
        <Box className={styles.reportSearchField}>
          <TextField className="app-mui-text-field" size="small" select label="Report Type" value={dicSearchDraft.strStatutoryCode} onChange={(objEvent) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strStatutoryCode: objEvent.target.value as StatutoryReportCode }))} disabled={blnPageLoading} fullWidth InputLabelProps={{ shrink: true }} controlId="reports.statutory.report-type.select">
            {lstReportTypes.map((dicType) => <MenuItem key={dicType.strCode} value={dicType.strCode}>{dicType.strLabel}</MenuItem>)}
          </TextField>
        </Box>
        <Box className={styles.reportSearchField}>
          <ReportMonthField strValue={dicSearchDraft.strPayrollMonth} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strPayrollMonth: strValue }))} strControlId="reports.statutory.payroll-month.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <PayrollRunFilter strMonth={dicSearchDraft.strPayrollMonth} strValue={dicSearchDraft.strSearchRun} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchRun: strValue }))} lstOptions={getMonthRunFilterOptions(dicSearchDraft.strPayrollMonth)} blnOptionsReady={blnLookupReady} strControlId="reports.statutory.payroll-run.select" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          {/* One entry per employee code (no code / name / "code - name" duplicates); pick one or many. */}
          <CheckboxMultiSelectFilter strLabel="Employee" strValue={dicSearchDraft.strSearchEmployee} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchEmployee: strValue }))} lstOptions={lstEmployeeOptions} strPlaceholder="All employees" strControlId="reports.statutory.employee-search.input" blnDisabled={blnPageLoading} />
        </Box>
        <PayrollReportActions>
          <ReportMoreFilters
            strControlPrefix="reports.statutory"
            intActiveCount={(dicSearchDraft.strDepartment ? 1 : 0) + (dicSearchDraft.strLocation ? 1 : 0) + (dicSearchDraft.strAllocationEntity ? 1 : 0)}
            blnDisabled={blnPageLoading}
            onOpen={() => setDicMoreFiltersDraft({ strDepartment: dicSearchDraft.strDepartment, strLocation: dicSearchDraft.strLocation, strAllocationEntity: dicSearchDraft.strAllocationEntity })}
            onApply={applyMoreFilters}
            onClearAll={() => setDicMoreFiltersDraft(dicEmptyMoreFilters)}
          >
            <SingleSelectFilter strLabel="Department" strValue={dicMoreFiltersDraft.strDepartment} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strDepartment: strValue }))} lstOptions={dicFilterOptions.lstDepartments} strPlaceholder="All" strControlId="reports.statutory.department.input" blnDisabled={blnPageLoading} />
            <SingleSelectFilter strLabel="Location" strValue={dicMoreFiltersDraft.strLocation} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strLocation: strValue }))} lstOptions={dicFilterOptions.lstLocations} strPlaceholder="All" strControlId="reports.statutory.location.input" blnDisabled={blnPageLoading} />
            <SingleSelectFilter strLabel="Allocation Entity" strValue={dicMoreFiltersDraft.strAllocationEntity} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strAllocationEntity: strValue }))} lstOptions={dicFilterOptions.lstAllocationEntities} strPlaceholder="All" strControlId="reports.statutory.allocation-entity.input" blnDisabled={blnPageLoading} />
          </ReportMoreFilters>
          <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => applyFilters(dicSearchDraft)} disabled={blnPageLoading} controlId="reports.statutory.search.button">Generate</Button>
          <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnPageLoading} controlId="reports.statutory.clear.button">Clear</Button>
          <PageNotices
            strControlId="reports.statutory.notices"
            lstNotices={[
              !blnRightsLoading && !blnCanView && !strError ? { strKey: "rights", strSeverity: "warning", objMessage: "Statutory report view access is not available for your user group." } : null,
              { strKey: "criteria", strSeverity: "warning", objMessage: blnShowCriteriaHint ? strPayrollReportCriteriaMessage : "", fnDismiss: () => setBlnShowCriteriaHint(false) },
              { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
              { strKey: "lookup-error", strSeverity: "error", objMessage: strLookupError, fnDismiss: () => setStrLookupError("") },
            ]}
          />
        </PayrollReportActions>
      </PayrollReportFilters>
      <PayrollDataChangedNotice objFreshness={objPayrollFreshness} blnRefreshing={blnPageLoading} />

      <Box sx={{ display: "flex", flexDirection: "column", flex: "1 0 260px" }}>
        <RegisterViewer
          {...objViewerProps}
          columns={lstDetailTableColumns}
          rows={lstDetailTableRows}
          groups={lstDetailColumnGroups}
          rowKey={(row) => row.intID}
        />
      </Box>
    </PayrollReportLayout>
  );
}
