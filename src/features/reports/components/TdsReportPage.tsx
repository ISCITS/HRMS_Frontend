"use client";

import PayrollDataChangedNotice from "@/features/payroll/components/PayrollDataChangedNotice";
import { usePayrollDataFreshness } from "@/features/payroll/hooks/usePayrollDataFreshness";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Alert, Autocomplete, Box, Breadcrumbs, Button, Divider, FormControlLabel, IconButton, Popover, Switch, TextField, Typography } from "@mui/material";
import { type InputHTMLAttributes, useMemo, useState } from "react";

import { DottedLoader } from "@/components/shared/BlockingLoader";
import PageNotices from "@/Common/components/PageNotices";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import type { TdsReportRow } from "@/features/payroll/types";
import {
  hasPayrollReportCriteria,
  strPayrollReportCriteriaMessage,
  usePayrollReportFilterOptions,
} from "@/features/reports/hooks/usePayrollReportFilterOptions";
import { payrollReportService } from "@/features/reports/services/payrollReportService";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";

import RegisterViewer, { registerColumnsFor } from "./RegisterViewer";
import { ReportsHubBreadcrumb } from "./ReportsHubBreadcrumb";

type SearchForm = {
  strSearchEmployee: string;
  strSearchRun: string;
  strStatus: string;
  strDepartment: string;
  strLocation: string;
  strAllocationEntity: string;
  strPayrollMonth: string;
};

const dicEmptySearch: SearchForm = {
  strSearchEmployee: "",
  strSearchRun: "",
  strStatus: "All",
  strDepartment: "",
  strLocation: "",
  strAllocationEntity: "",
  strPayrollMonth: "",
};
const lstRowsPerPageOptions = [10, 20, 50];
const lstColumnGroups = ["Employee Information", "Payroll Details", "Income Tax", "TDS Deductions", "Status"];
type MoreFiltersForm = Pick<SearchForm, "strDepartment" | "strLocation" | "strAllocationEntity">;
const dicEmptyMoreFilters: MoreFiltersForm = { strDepartment: "", strLocation: "", strAllocationEntity: "" };

function formatMonth(strDate: string | null) {
  if (!strDate) {
    return "-";
  }
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(new Date(strDate));
}

function formatCurrency(decValue: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(decValue || 0);
}

function toCsvValue(objValue: unknown) {
  return `"${String(objValue ?? "").replace(/"/g, '""')}"`;
}

function downloadCsv(strFileName: string, lstRows: TdsReportRow[]) {
  const lstHeaders = ["Payroll Period", "Employee Code", "Employee Name", "Financial Year", "Regime", "Net Taxable Income", "Total Tax Liability", "TDS This Month", "System TDS", "Difference", "TDS Source", "TDS Deducted YTD", "Status"];
  const lstLines = [
    lstHeaders.join(","),
    ...lstRows.map((dicRow) => [
      dicRow.dtPayrollMonth ?? "",
      dicRow.strEmployeeCode,
      dicRow.strEmployeeName,
      dicRow.strFinancialYearCode ?? "",
      dicRow.strRegimeUsed ?? "",
      dicRow.decNetTaxableIncome,
      dicRow.decTotalTaxLiability,
      dicRow.decMonthlyTds,
      dicRow.decSystemTds ?? dicRow.decMonthlyTds,
      dicRow.decTdsDifference ?? 0,
      dicRow.strTdsSourceLabel ?? "System calculated",
      dicRow.decTaxDeductedYtd,
      dicRow.strStatus,
    ].map(toCsvValue).join(",")),
  ];
  const objBlob = new Blob([lstLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const strUrl = URL.createObjectURL(objBlob);
  const objLink = document.createElement("a");
  objLink.href = strUrl;
  objLink.download = strFileName;
  objLink.click();
  URL.revokeObjectURL(strUrl);
}

function exportPdf(strTitle: string, lstRows: TdsReportRow[]) {
  const objWindow = window.open("", "_blank", "width=1280,height=800");
  if (!objWindow) {
    return;
  }
  const strRows = lstRows.map((dicRow) => `
    <tr>
      <td>${formatMonth(dicRow.dtPayrollMonth)}</td><td>${dicRow.strEmployeeCode}</td><td>${dicRow.strEmployeeName}</td>
      <td>${dicRow.strFinancialYearCode ?? "-"}</td><td>${dicRow.strRegimeUsed ?? "-"}</td>
      <td>${formatCurrency(dicRow.decNetTaxableIncome)}</td><td>${formatCurrency(dicRow.decTotalTaxLiability)}</td>
      <td>${formatCurrency(dicRow.decMonthlyTds)}</td><td>${formatCurrency(dicRow.decSystemTds ?? dicRow.decMonthlyTds)}</td>
      <td>${formatCurrency(dicRow.decTdsDifference ?? 0)}</td><td>${dicRow.strTdsSourceLabel ?? "System calculated"}</td>
      <td>${formatCurrency(dicRow.decTaxDeductedYtd)}</td><td>${dicRow.strStatus}</td>
    </tr>`).join("");
  objWindow.document.write(`<html><head><title>${strTitle}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a}h1{margin:0 0 16px;font-size:22px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#e2e8f0}</style></head><body><h1>${strTitle}</h1><table><thead><tr><th>Payroll Period</th><th>Employee Code</th><th>Employee Name</th><th>Financial Year</th><th>Regime</th><th>Net Taxable Income</th><th>Total Tax Liability</th><th>TDS This Month</th><th>System TDS</th><th>Difference</th><th>TDS Source</th><th>TDS Deducted YTD</th><th>Status</th></tr></thead><tbody>${strRows}</tbody></table></body></html>`);
  objWindow.document.close();
  objWindow.focus();
  objWindow.print();
}

function SingleSelectFilter({
  strLabel,
  strValue,
  lstOptions,
  strPlaceholder,
  strControlId,
  fnOnChange,
  blnDisabled = false,
}: {
  strLabel: string;
  strValue: string;
  lstOptions: string[];
  strPlaceholder: string;
  strControlId: string;
  fnOnChange: (strValue: string) => void;
  blnDisabled?: boolean;
}) {
  return (
    <Autocomplete
      freeSolo
      size="small"
      options={lstOptions}
      value={strValue}
      disabled={blnDisabled}
      onInputChange={(_objEvent, strNextValue) => fnOnChange(strNextValue)}
      onChange={(_objEvent, strNextValue) => fnOnChange(String(strNextValue ?? ""))}
      renderInput={(objParams) => (
        <TextField
          {...objParams}
          className="app-mui-text-field"
          label={strLabel}
          placeholder={strPlaceholder}
          InputLabelProps={{ shrink: true }}
          inputProps={{ ...objParams.inputProps, "data-controlid": strControlId }}
          InputProps={{
            ...objParams.InputProps,
            startAdornment: (
              <>
                <SearchRoundedIcon fontSize="small" sx={{ color: "action.active", ml: 0.5, mr: -0.5 }} />
                {objParams.InputProps.startAdornment}
              </>
            ),
          }}
        />
      )}
    />
  );
}

export default function TdsReportPage() {
  const { blnLoading: blnRightsLoading, canDoAny, canViewAny } = useModuleActionAccess(["REPORTS", "TDS_REPORT", "REPORT_TDS", "PAYROLL_RESULTS", "PAYROLL_RESULT"]);
  const [lstRows, setLstRows] = useState<TdsReportRow[]>([]);
  const [blnLoading, setBlnLoading] = useState(false);
  const [objMoreFiltersAnchor, setObjMoreFiltersAnchor] = useState<HTMLElement | null>(null);
  const [dicMoreFiltersDraft, setDicMoreFiltersDraft] = useState<MoreFiltersForm>(dicEmptyMoreFilters);
  const [strError, setStrError] = useState("");
  const [objAppliedFilters, setObjAppliedFilters] = useState<SearchForm | null>(null);
  const [dicSearchDraft, setDicSearchDraft] = useState<SearchForm>(dicEmptySearch);
  // Variance view: only rows where the TDS deducted differs from the system-calculated TDS.
  const [blnOnlyDifferences, setBlnOnlyDifferences] = useState(false);
  const blnCanView = canViewAny() || canDoAny("view") || canDoAny("list");
  const blnMoreFiltersOpen = Boolean(objMoreFiltersAnchor);
  const blnPageLoading = blnRightsLoading || blnLoading;
  const objPayrollFreshness = usePayrollDataFreshness(blnCanView);
  // Search-first: nothing loads on open; dropdowns come from a light lookup.
  const { dicFilterOptions, strLookupError, setStrLookupError } = usePayrollReportFilterOptions(blnCanView);
  const [blnHasSearched, setBlnHasSearched] = useState(false);
  const [blnShowCriteriaHint, setBlnShowCriteriaHint] = useState(false);

  async function loadRows(objFilters: SearchForm) {
    if (!hasPayrollReportCriteria(objFilters)) {
      setLstRows([]);
      setStrError("");
      setObjAppliedFilters(null);
      setBlnHasSearched(false);
      return;
    }
    setBlnShowCriteriaHint(false);
    setObjAppliedFilters(objFilters);
    setBlnLoading(true);
    setStrError("");
    try {
      // Remembers the figures' version so a later reprocess shows the Refresh notice.
      setLstRows(await objPayrollFreshness.trackLoad(() => payrollReportService.getTdsReportRows(objFilters), objFilters.strPayrollMonth, () => loadRows(objFilters)));
      setBlnHasSearched(true);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load TDS report.");
    } finally {
      setBlnLoading(false);
    }
  }

  const lstVisibleRows = useMemo(
    () => (blnOnlyDifferences ? lstRows.filter((dicRow) => Math.abs(dicRow.decTdsDifference ?? 0) >= 0.005) : lstRows),
    [lstRows, blnOnlyDifferences],
  );
  const intDifferenceCount = useMemo(() => lstRows.filter((dicRow) => Math.abs(dicRow.decTdsDifference ?? 0) >= 0.005).length, [lstRows]);

  const dicTotals = useMemo(() => lstVisibleRows.reduce((dicAccumulator, dicRow) => ({
    decTotalTaxLiability: dicAccumulator.decTotalTaxLiability + (dicRow.decTotalTaxLiability || 0),
    decMonthlyTds: dicAccumulator.decMonthlyTds + (dicRow.decMonthlyTds || 0),
    decSystemTds: dicAccumulator.decSystemTds + (dicRow.decSystemTds ?? dicRow.decMonthlyTds ?? 0),
    decTdsDifference: dicAccumulator.decTdsDifference + (dicRow.decTdsDifference ?? 0),
    decTaxDeductedYtd: dicAccumulator.decTaxDeductedYtd + (dicRow.decTaxDeductedYtd || 0),
  }), { decTotalTaxLiability: 0, decMonthlyTds: 0, decSystemTds: 0, decTdsDifference: 0, decTaxDeductedYtd: 0 }), [lstVisibleRows]);

  function applyFilters(dicFilters: SearchForm) {
    setDicSearchDraft(dicFilters);
    if (!hasPayrollReportCriteria(dicFilters)) {
      setBlnShowCriteriaHint(true);
      return;
    }
    loadRows(dicFilters).catch(() => undefined);
  }

  function clearFilters() {
    setDicSearchDraft(dicEmptySearch);
    setDicMoreFiltersDraft(dicEmptyMoreFilters);
    setObjMoreFiltersAnchor(null);
    setBlnShowCriteriaHint(false);
    loadRows(dicEmptySearch).catch(() => undefined);
  }

  function clearMoreFilters() {
    setDicMoreFiltersDraft(dicEmptyMoreFilters);
  }

  function applyMoreFilters() {
    const dicNextFilters = { ...dicSearchDraft, ...dicMoreFiltersDraft };
    setDicSearchDraft(dicNextFilters);
    setObjMoreFiltersAnchor(null);
    applyFilters(dicNextFilters);
  }

  const lstTableRows = useMemo(
    () =>
      lstVisibleRows.map((dicRow) => ({
        intID: dicRow.intID,
        strPayrollPeriod: formatMonth(dicRow.dtPayrollMonth),
        strPayrollPeriodSortValue: dicRow.dtPayrollMonth ? new Date(dicRow.dtPayrollMonth).getTime() : 0,
        strEmployeeCode: dicRow.strEmployeeCode,
        strEmployeeName: dicRow.strEmployeeName,
        strFinancialYearCode: dicRow.strFinancialYearCode || "-",
        strRegimeUsed: dicRow.strRegimeUsed || "-",
        decNetTaxableIncome: formatCurrency(dicRow.decNetTaxableIncome),
        decNetTaxableIncomeSortValue: Number(dicRow.decNetTaxableIncome ?? 0),
        decTotalTaxLiability: formatCurrency(dicRow.decTotalTaxLiability),
        decTotalTaxLiabilitySortValue: Number(dicRow.decTotalTaxLiability ?? 0),
        decMonthlyTds: formatCurrency(dicRow.decMonthlyTds),
        decMonthlyTdsSortValue: Number(dicRow.decMonthlyTds ?? 0),
        decSystemTds: formatCurrency(dicRow.decSystemTds ?? dicRow.decMonthlyTds),
        decSystemTdsSortValue: Number(dicRow.decSystemTds ?? dicRow.decMonthlyTds ?? 0),
        decTdsDifference: formatCurrency(dicRow.decTdsDifference ?? 0),
        decTdsDifferenceSortValue: Number(dicRow.decTdsDifference ?? 0),
        strTdsSource: dicRow.strTdsSourceLabel ?? "System calculated",
        decTaxDeductedYtd: formatCurrency(dicRow.decTaxDeductedYtd),
        decTaxDeductedYtdSortValue: Number(dicRow.decTaxDeductedYtd ?? 0),
        strStatus: dicRow.strStatus,
      })),
    [lstVisibleRows],
  );

  const column = registerColumnsFor<(typeof lstTableRows)[number]>();
  const lstTableColumns = [
    column("Employee Information", "strEmployeeName", "Employee Name", 220),
    column("Employee Information", "strEmployeeCode", "Employee Code", 140),
    column("Payroll Details", "strPayrollPeriod", "Payroll Period", 140, { fnSort: (row) => row.strPayrollPeriodSortValue }),
    column("Payroll Details", "strFinancialYearCode", "Financial Year", 130),
    column("Income Tax", "strRegimeUsed", "Regime", 110),
    column("Income Tax", "decNetTaxableIncome", "Net Taxable Income", 170, { strAlign: "right", fnSort: (row) => row.decNetTaxableIncomeSortValue }),
    column("Income Tax", "decTotalTaxLiability", "Total Tax Liability", 170, { strAlign: "right", fnSort: (row) => row.decTotalTaxLiabilitySortValue, objTotal: formatCurrency(dicTotals.decTotalTaxLiability) }),
    column("TDS Deductions", "decMonthlyTds", "TDS This Month", 150, { strAlign: "right", fnSort: (row) => row.decMonthlyTdsSortValue, objTotal: formatCurrency(dicTotals.decMonthlyTds) }),
    column("TDS Deductions", "decSystemTds", "System TDS", 140, { strAlign: "right", fnSort: (row) => row.decSystemTdsSortValue, objTotal: formatCurrency(dicTotals.decSystemTds) }),
    column("TDS Deductions", "decTdsDifference", "Difference", 130, { strAlign: "right", fnSort: (row) => row.decTdsDifferenceSortValue, objTotal: formatCurrency(dicTotals.decTdsDifference) }),
    column("TDS Deductions", "strTdsSource", "TDS Source", 170),
    column("TDS Deductions", "decTaxDeductedYtd", "TDS Deducted YTD", 160, { strAlign: "right", fnSort: (row) => row.decTaxDeductedYtdSortValue, objTotal: formatCurrency(dicTotals.decTaxDeductedYtd) }),
    column("Status", "strStatus", "Status", 120),
  ];
  const blnFiltersChanged = objAppliedFilters !== null &&
    Object.entries(objAppliedFilters).some(([strKey, strValue]) => dicSearchDraft[strKey as keyof SearchForm] !== strValue);

  return (
    <Box className={styles.page} sx={{ "&&": { position: "absolute", inset: 0, height: "auto", width: "auto", minHeight: 0, overflow: "auto" } }}>
      <Breadcrumbs className="app-breadcrumbs app-breadcrumbs-master" separator={<NavigateNextRoundedIcon className="app-breadcrumb-separator-icon" />} aria-label="breadcrumb" sx={{ flexShrink: 0 }}>
        <ReportsHubBreadcrumb />
        <Typography className="app-breadcrumb-label">Payroll</Typography>
        <Typography component="h1" className="app-breadcrumb-heading" aria-current="page">TDS Register</Typography>
      </Breadcrumbs>
      <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
        <Box className={styles.reportSearchPanelRow} sx={{ "&&": { display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr)) auto" }, gap: 1 }, "&& > div": { minWidth: 0 } }}>
          <Box className={styles.reportSearchField}>
            <SingleSelectFilter strLabel="Employee" strValue={dicSearchDraft.strSearchEmployee} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchEmployee: strValue }))} lstOptions={dicFilterOptions.lstEmployees} strPlaceholder="Search by employee code or name" strControlId="reports.tds.employee-search.input" blnDisabled={blnPageLoading} />
          </Box>
          <Box className={styles.reportSearchField}>
            <SingleSelectFilter strLabel="Payroll Period / Run" strValue={dicSearchDraft.strSearchRun} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchRun: strValue }))} lstOptions={dicFilterOptions.lstRuns} strPlaceholder="Payroll period or run" strControlId="reports.tds.run-search.input" blnDisabled={blnPageLoading} />
          </Box>
          <Box className={styles.reportSearchField}>
            <SingleSelectFilter strLabel="Payroll Month" strValue={dicSearchDraft.strPayrollMonth} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strPayrollMonth: strValue }))} lstOptions={dicFilterOptions.lstMonths} strPlaceholder="Payroll Month" strControlId="reports.tds.payroll-month.input" blnDisabled={blnPageLoading} />
          </Box>
          <Box className={styles.reportSearchField}>
            <SingleSelectFilter strLabel="Status" strValue={dicSearchDraft.strStatus === "All" ? "" : dicSearchDraft.strStatus} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strStatus: strValue || "All" }))} lstOptions={dicFilterOptions.lstStatuses.length ? dicFilterOptions.lstStatuses : ["Calculated", "Approved", "Published", "Paid"]} strPlaceholder="All Statuses" strControlId="reports.tds.status.select" blnDisabled={blnPageLoading} />
          </Box>
          <Box className={styles.searchActions} sx={{ gridColumn: { xs: "1 / -1", lg: "auto" }, ml: "auto", flexWrap: "wrap" }}>
            <Button
              className={styles.secondaryButton}
              startIcon={<FilterListRoundedIcon />}
              onClick={(objEvent) => {
                setDicMoreFiltersDraft({ strDepartment: dicSearchDraft.strDepartment, strLocation: dicSearchDraft.strLocation, strAllocationEntity: dicSearchDraft.strAllocationEntity });
                setObjMoreFiltersAnchor(objEvent.currentTarget);
              }}
              aria-expanded={blnMoreFiltersOpen}
              aria-haspopup="dialog"
              disabled={blnPageLoading}
              controlId="reports.tds.more-filters.button"
            >
              More filters
            </Button>
            <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => applyFilters(dicSearchDraft)} disabled={blnPageLoading || !blnCanView} controlId="reports.tds.search.button">Search</Button>
            <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnPageLoading} controlId="reports.tds.clear.button">Clear</Button>
            <PageNotices
              strControlId="reports.tds.notices"
              lstNotices={[
                !blnRightsLoading && !blnCanView ? { strKey: "rights", strSeverity: "warning", objMessage: "TDS report view access is not available for your user group." } : null,
                { strKey: "criteria", strSeverity: "warning", objMessage: blnShowCriteriaHint ? strPayrollReportCriteriaMessage : "", fnDismiss: () => setBlnShowCriteriaHint(false) },
                { strKey: "lookup-error", strSeverity: "error", objMessage: strLookupError, fnDismiss: () => setStrLookupError("") },
              ]}
            />
          </Box>
        </Box>
        <Popover
          open={blnMoreFiltersOpen}
          anchorEl={objMoreFiltersAnchor}
          onClose={() => setObjMoreFiltersAnchor(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
          slotProps={{
            paper: {
              sx: {
                mt: 1,
                width: 374,
                maxWidth: "calc(100vw - 24px)",
                border: "1px solid #d8e2ef",
                borderRadius: "22px",
                boxShadow: "0 18px 42px rgba(15, 23, 42, 0.18)",
                overflow: "hidden",
              },
            },
          }}
        >
          <Box data-controlid="reports.tds.more-filters.panel">
            <Box sx={{ px: 2.5, pt: 2.25, pb: 1.5, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <Typography sx={{ fontSize: 15, fontWeight: 700, color: "#0f172a", lineHeight: 1.2 }}>More filters</Typography>
              <IconButton size="small" onClick={() => setObjMoreFiltersAnchor(null)} aria-label="Close more filters" data-controlid="reports.tds.more-filters.close.button" sx={{ color: "#64748b" }}>
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            </Box>
            <Box sx={{ px: 2.5, pb: 2, display: "grid", gap: 1.5 }}>
              <SingleSelectFilter strLabel="Department" strValue={dicMoreFiltersDraft.strDepartment} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strDepartment: strValue }))} lstOptions={dicFilterOptions.lstDepartments} strPlaceholder="All" strControlId="reports.tds.department.input" blnDisabled={blnPageLoading} />
              <SingleSelectFilter strLabel="Location" strValue={dicMoreFiltersDraft.strLocation} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strLocation: strValue }))} lstOptions={dicFilterOptions.lstLocations} strPlaceholder="All" strControlId="reports.tds.location.input" blnDisabled={blnPageLoading} />
              <SingleSelectFilter strLabel="Allocation Entity" strValue={dicMoreFiltersDraft.strAllocationEntity} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strAllocationEntity: strValue }))} lstOptions={dicFilterOptions.lstAllocationEntities} strPlaceholder="All" strControlId="reports.tds.allocation-entity.input" blnDisabled={blnPageLoading} />
            </Box>
            <Divider />
            <Box sx={{ px: 2.5, py: 1.75, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1.25 }}>
              <Button onClick={clearMoreFilters} disabled={blnPageLoading} data-controlid="reports.tds.more-filters.clear-all.button" sx={{ px: 0, minWidth: 0, fontWeight: 700, textTransform: "none", color: "var(--app-primary-color)", "&:hover": { backgroundColor: "var(--app-primary-soft)" } }}>
                Clear all
              </Button>
              <Box sx={{ display: "flex", gap: 1.25 }}>
                <Button className={styles.secondaryButton} onClick={() => setObjMoreFiltersAnchor(null)} disabled={blnPageLoading} data-controlid="reports.tds.more-filters.cancel.button">Cancel</Button>
                <Button className={styles.primaryButton} onClick={applyMoreFilters} disabled={blnPageLoading || !blnCanView} data-controlid="reports.tds.more-filters.apply.button">Apply</Button>
              </Box>
            </Box>
          </Box>
        </Popover>
      </Box>
      <PayrollDataChangedNotice objFreshness={objPayrollFreshness} blnRefreshing={blnPageLoading} />
      {blnFiltersChanged && <Alert severity="info" sx={{ flexShrink: 0 }}>Filters have changed. Click Search to update the report.</Alert>}

      <Box sx={{ display: "flex", flexDirection: "column", flex: "1 0 260px", minWidth: 0 }}>
        <RegisterViewer
          title="TDS Register"
          columns={lstTableColumns}
          rows={lstTableRows}
          groups={lstColumnGroups}
          rowKey={(row) => row.intID}
          loading={blnPageLoading}
          loadingIndicator={<DottedLoader intSize={32} sx={{ mx: "auto" }} />}
          hasSearched={blnHasSearched}
          error={strError}
          exports={canDoAny("export") ? [
            { label: "CSV (Excel)", controlId: "reports.tds.export-excel.button", run: () => downloadCsv("tds-deduction-summary.csv", lstVisibleRows) },
            { label: "PDF", controlId: "reports.tds.download-pdf.button", run: () => exportPdf("TDS / Income Tax Deduction Summary", lstVisibleRows) },
          ] : []}
          pageSizes={lstRowsPerPageOptions}
          pageResetKey={lstVisibleRows}
          searchPrompt={strPayrollReportCriteriaMessage}
          emptyMessage="No TDS report rows found for the current filters."
          totalLabel="Total"
          onRetry={objAppliedFilters && blnCanView ? () => void loadRows(objAppliedFilters) : undefined}
          controlPrefix="reports.tds"
          toolbarContent={
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={blnOnlyDifferences}
                  onChange={(objEvent) => setBlnOnlyDifferences(objEvent.target.checked)}
                  inputProps={{ "data-controlid": "reports.tds.only-differences.checkbox" } as InputHTMLAttributes<HTMLInputElement>}
                />
              }
              label={`Only TDS different from system (${intDifferenceCount})`}
              sx={{ m: 0, "& .MuiFormControlLabel-label": { fontSize: 14 } }}
            />
          }
        />
      </Box>
    </Box>
  );
}
