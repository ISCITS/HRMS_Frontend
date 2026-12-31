"use client";

import PayrollDataChangedNotice from "@/features/payroll/components/PayrollDataChangedNotice";
import { usePayrollDataFreshness } from "@/features/payroll/hooks/usePayrollDataFreshness";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button } from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

import { getRunNameOnly } from "@/features/payroll/utils/payrollRunName";
import PayrollRunFilter from "./PayrollRunFilter";
import RegisterViewer, { registerColumnsFor, type RegisterExportView, type RegisterViewerColumn } from "./RegisterViewer";
import { exportRegisterViewExcel, exportRegisterViewPdf } from "@/features/reports/utils/registerViewExport";
import PageNotices from "@/Common/components/PageNotices";
import { PayrollReportActions, PayrollReportFilters, PayrollReportLayout } from "./PayrollReportLayout";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { ReportMonthField, ReportMoreFilters, SingleSelectFilter } from "@/features/reports/components/ReportFilterUi";
import {
  hasPayrollReportCriteria,
  strPayrollReportCriteriaMessage,
  usePayrollReportFilterOptions,
} from "@/features/reports/hooks/usePayrollReportFilterOptions";
import { payrollReportService } from "@/features/reports/services/payrollReportService";
import { useReportFiltersChanged } from "@/features/reports/hooks/useReportFiltersChanged";
import type { PayrollResultListRecord } from "@/features/payroll/types";
import { formatPayrollMonth } from "@/lib/payrollMonth";

// Picked by Payroll Month, optionally narrowed to one of that month's runs (and employee etc.).
type SearchForm = {
  strSearchEmployee: string;
  strSearchRun: string;
  strDepartment: string;
  strLocation: string;
  strAllocationEntity: string;
  strPayrollMonth: string;
};

const dicEmptySearch: SearchForm = {
  strSearchEmployee: "",
  strSearchRun: "",
  strDepartment: "",
  strLocation: "",
  strAllocationEntity: "",
  strPayrollMonth: "",
};
const lstRowsPerPageOptions = [10, 20, 50];
// Department and Location sit in the search row; only Allocation Entity is under More filters.
type MoreFiltersForm = Pick<SearchForm, "strAllocationEntity">;
const dicEmptyMoreFilters: MoreFiltersForm = { strAllocationEntity: "" };

function normalizeQueryMonth(strValue: string | null) {
  const strTrimmed = String(strValue ?? "").trim();
  return /^\d{4}-\d{2}/.test(strTrimmed) ? strTrimmed.slice(0, 7) : "";
}

function buildInitialSearchFromQuery(objSearchParams: { get: (strKey: string) => string | null }): SearchForm {
  const strPayrollMonth = normalizeQueryMonth(objSearchParams.get("month"));
  // Opened from a payroll run: runKey is that run ("Run Name (RUN_CODE)").
  const strSearchRun = strPayrollMonth ? String(objSearchParams.get("runKey") ?? "").trim().slice(0, 300) : "";
  return strPayrollMonth ? { ...dicEmptySearch, strPayrollMonth, strSearchRun } : dicEmptySearch;
}

type PayrollRegisterLabels = {
  strEmployeeCode: string;
  strEmployeeName: string;
  strTaxRegime: string;
  strPayrollRun: string;
  strPayrollMonth: string;
  strCalendarDays: string;
  strPaidDays: string;
  strLwpDays: string;
  strLopDays: string;
  strOriginalSalary: string;
  strLwpReduction: string;
  strGrossEarnings: string;
  strEmployeeDeductions: string;
  strTax: string;
  strTaxableIncome: string;
  strAnnualTax: string;
  strMonthlyTds: string;
  strEmployerContributions: string;
  strNetPay: string;
  strTotal: string;
  strReportTitle: string;
};

type LabelFn = (strKey: string, strFallback?: string) => string;

function buildPayrollRegisterLabels(t: LabelFn): PayrollRegisterLabels {
  return {
    strEmployeeCode: t("employee_code", "Employee Code"),
    strEmployeeName: t("employee_name", "Employee Name"),
    strTaxRegime: t("tax_regime", "Tax Regime"),
    strPayrollRun: t("payroll_run", "Payroll Run"),
    strPayrollMonth: t("payroll_month", "Payroll Month"),
    strCalendarDays: t("calendar_days", "Calendar Days"),
    strPaidDays: t("paid_days", "Paid Days"),
    strLwpDays: t("lwp_days", "LWP Days"),
    strLopDays: t("lop_days", "LOP Days"),
    strOriginalSalary: t("original_salary", "Original Salary"),
    strLwpReduction: t("lwp_reduction", "LWP Reduction"),
    strGrossEarnings: t("gross_earnings", "Gross Earnings"),
    strEmployeeDeductions: t("employee_deductions", "Employee Deductions"),
    strTax: t("statutory_tax", "Statutory/Tax"),
    strTaxableIncome: t("taxable_income", "Taxable Income"),
    strAnnualTax: t("annual_tax", "Annual Tax"),
    strMonthlyTds: t("monthly_tds", "Monthly TDS"),
    strEmployerContributions: t("employer_contributions", "Employer Contributions"),
    strNetPay: t("net_pay", "Net Pay"),
    strTotal: t("grand_total", "Grand Total"),
    strReportTitle: t("payroll_register", "Payroll Register"),
  };
}

function formatMonth(strDate: string | null) {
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

function getNumber(decValue: number | null | undefined) {
  return Number(decValue ?? 0);
}

function getGrossEarnings(dicRow: PayrollResultListRecord) {
  return getNumber(dicRow.decGrossEarningsAmount ?? dicRow.decGrossAmount);
}

function getEmployeeDeductions(dicRow: PayrollResultListRecord) {
  return getNumber(dicRow.decEmployeeDeductionTotal ?? dicRow.decDeductionAmount);
}

function getTaxAmount(dicRow: PayrollResultListRecord) {
  return getNumber(dicRow.decTaxTotal ?? dicRow.decTaxAmount);
}

export default function PayrollRegisterReportPage() {
  const objSearchParams = useSearchParams();
  const dicInitialSearch = useMemo(() => buildInitialSearchFromQuery(objSearchParams), [objSearchParams]);
  const { t } = useModuleLabels("reports");
  const dicLabels = useMemo(() => buildPayrollRegisterLabels(t), [t]);
  const { blnLoading: blnRightsLoading, canDoAny, canViewAny } = useModuleActionAccess([
    "REPORTS",
    "PAYROLL_REGISTER",
    "REPORT_PAYROLL_REGISTER",
    "PAYROLL_RESULTS",
    "PAYROLL_RESULT",
  ]);
  const [lstRows, setLstRows] = useState<PayrollResultListRecord[]>([]);
  const [blnLoading, setBlnLoading] = useState(false);
  const [dicMoreFiltersDraft, setDicMoreFiltersDraft] = useState<MoreFiltersForm>(dicEmptyMoreFilters);
  const [strError, setStrError] = useState("");
  const [dicSearchDraft, setDicSearchDraft] = useState<SearchForm>(dicInitialSearch);
  const [dicAppliedSearch, setDicAppliedSearch] = useState<SearchForm>(dicEmptySearch);
  const blnCanView = canViewAny() || canDoAny("view") || canDoAny("list");
  const blnPageLoading = blnRightsLoading || blnLoading;
  const objPayrollFreshness = usePayrollDataFreshness(blnCanView);
  // Search-first: nothing loads on open; dropdowns come from a light lookup.
  const { dicFilterOptions, getMonthRunFilterOptions, blnLookupReady, strLookupError, setStrLookupError, strLatestPayrollMonth } = usePayrollReportFilterOptions(blnCanView);
  const [blnHasSearched, setBlnHasSearched] = useState(false);
  const [blnShowCriteriaHint, setBlnShowCriteriaHint] = useState(false);
  // Payroll Month opens on the month of the last payroll generated (a ?month= link still wins).
  const dicDefaultSearch = useMemo<SearchForm>(() => ({ ...dicEmptySearch, strPayrollMonth: strLatestPayrollMonth }), [strLatestPayrollMonth]);
  useEffect(() => {
    if (!strLatestPayrollMonth) return;
    setDicSearchDraft((dicPrevious) => (dicPrevious.strPayrollMonth ? dicPrevious : { ...dicPrevious, strPayrollMonth: strLatestPayrollMonth }));
  }, [strLatestPayrollMonth]);
  // Filters edited after the report was generated: the grid is marked out of date until Search.
  const blnFiltersChanged = useReportFiltersChanged(dicSearchDraft, dicAppliedSearch, blnHasSearched && !blnLoading);
  // Opened from a payroll run (?month=&runKey=): generate that run's register at once.
  const blnDeepLinkLoadedRef = useRef(false);
  useEffect(() => {
    if (blnDeepLinkLoadedRef.current || blnRightsLoading || !blnCanView || !dicInitialSearch.strSearchRun) return;
    blnDeepLinkLoadedRef.current = true;
    loadRows(dicInitialSearch).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnRightsLoading, blnCanView, dicInitialSearch]);

  async function loadRows(objFilters: SearchForm) {
    if (!hasPayrollReportCriteria(objFilters)) {
      setLstRows([]);
      setBlnHasSearched(false);
      return;
    }
    setDicAppliedSearch(objFilters);
    setBlnShowCriteriaHint(false);
    setBlnLoading(true);
    setStrError("");
    try {
      // Remembers the figures' version so a later reprocess shows the Refresh notice.
      setLstRows(await objPayrollFreshness.trackLoad(() => payrollReportService.getPayrollRegisterRows(objFilters), objFilters.strPayrollMonth, () => loadRows(objFilters)));
      setBlnHasSearched(true);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load payroll register.");
    } finally {
      setBlnLoading(false);
    }
  }

  const lstFilteredRows = useMemo(() => lstRows, [lstRows]);

  const dicTotals = useMemo(() => lstFilteredRows.reduce(
    (dicAccumulator, dicRow) => ({
      decOriginalSalary: dicAccumulator.decOriginalSalary + (dicRow.decOriginalSalaryAmount || 0),
      decLwpReduction: dicAccumulator.decLwpReduction + (dicRow.decLwpReductionAmount || 0),
      decGross: dicAccumulator.decGross + getGrossEarnings(dicRow),
      decDeduction: dicAccumulator.decDeduction + getEmployeeDeductions(dicRow),
      decTax: dicAccumulator.decTax + getTaxAmount(dicRow),
      decEmployerContribution: dicAccumulator.decEmployerContribution + (dicRow.decEmployerContributionTotal || 0),
      decNet: dicAccumulator.decNet + (dicRow.decNetPayAmount || 0),
    }),
    { decOriginalSalary: 0, decLwpReduction: 0, decGross: 0, decDeduction: 0, decTax: 0, decEmployerContribution: 0, decNet: 0 },
  ), [lstFilteredRows]);

  function applyFilters(dicFilters: SearchForm) {
    setDicSearchDraft(dicFilters);
    if (!hasPayrollReportCriteria(dicFilters)) {
      setBlnShowCriteriaHint(true);
      return;
    }
    loadRows(dicFilters).catch(() => undefined);
  }

  function clearFilters() {
    setDicSearchDraft(dicDefaultSearch);
    setDicMoreFiltersDraft(dicEmptyMoreFilters);
    setBlnShowCriteriaHint(false);
    setStrError("");
    loadRows(dicEmptySearch).catch(() => undefined);
  }

  function applyMoreFilters() {
    applyFilters({ ...dicSearchDraft, ...dicMoreFiltersDraft });
  }

  useEffect(() => {
    if (!blnCanView) {
      return;
    }
    loadRows(dicInitialSearch).catch(() => undefined);
  }, [blnCanView, dicInitialSearch]);

  const lstTableRows = useMemo(
    () =>
      lstFilteredRows.map((dicRow) => ({
        intID: dicRow.intID,
        strEmployeeCode: dicRow.strEmployeeCode,
        strEmployeeName: dicRow.strEmployeeName,
        strRegimeUsed: dicRow.strRegimeUsed || "-",
        strPayrollPeriod: formatMonth(dicRow.dtPayrollMonth),
        strPayrollPeriodSortValue: dicRow.dtPayrollMonth ? new Date(dicRow.dtPayrollMonth).getTime() : 0,
        decCalendarDays: dicRow.decCalendarDays ?? "-",
        decPaidDays: dicRow.decPaidDays ?? "-",
        decLwpDays: dicRow.decLwpDays ?? "-",
        decLopDays: dicRow.decLopDays ?? "-",
        decOriginalSalaryAmount: formatCurrency(dicRow.decOriginalSalaryAmount ?? 0),
        decOriginalSalaryAmountSortValue: Number(dicRow.decOriginalSalaryAmount ?? 0),
        decLwpReductionAmount: formatCurrency(dicRow.decLwpReductionAmount ?? 0),
        decLwpReductionAmountSortValue: Number(dicRow.decLwpReductionAmount ?? 0),
        decGrossEarningsAmount: formatCurrency(getGrossEarnings(dicRow)),
        decGrossEarningsAmountSortValue: getGrossEarnings(dicRow),
        decEmployeeDeductionTotal: formatCurrency(getEmployeeDeductions(dicRow)),
        decEmployeeDeductionTotalSortValue: getEmployeeDeductions(dicRow),
        decTaxTotal: formatCurrency(getTaxAmount(dicRow)),
        decTaxTotalSortValue: getTaxAmount(dicRow),
        decTaxableIncome: formatCurrency(dicRow.decTaxableIncome),
        decTaxableIncomeSortValue: Number(dicRow.decTaxableIncome ?? 0),
        decAnnualTaxAmount: formatCurrency(dicRow.decAnnualTaxAmount),
        decAnnualTaxAmountSortValue: Number(dicRow.decAnnualTaxAmount ?? 0),
        decMonthlyTds: formatCurrency(dicRow.decMonthlyTds),
        decMonthlyTdsSortValue: Number(dicRow.decMonthlyTds ?? 0),
        decEmployerContributionTotal: formatCurrency(dicRow.decEmployerContributionTotal ?? 0),
        decEmployerContributionTotalSortValue: Number(dicRow.decEmployerContributionTotal ?? 0),
        decNetPayAmount: formatCurrency(dicRow.decNetPayAmount),
        decNetPayAmountSortValue: Number(dicRow.decNetPayAmount ?? 0),
      })),
    [lstFilteredRows]
  );

  const lstColumnGroups = ["Employee Information", "Payroll Details", "Attendance", "Earnings", "Deductions and Tax", "Payroll Summary"];
  const column = registerColumnsFor<(typeof lstTableRows)[number]>();
  const lstTableColumns: RegisterViewerColumn<(typeof lstTableRows)[number]>[] = [
    column("Employee Information", "strEmployeeName", dicLabels.strEmployeeName, 220),
    column("Employee Information", "strEmployeeCode", dicLabels.strEmployeeCode, 150),
    column("Payroll Details", "strRegimeUsed", dicLabels.strTaxRegime, 140),
    column("Payroll Details", "strPayrollPeriod", dicLabels.strPayrollMonth, 140, { fnSort: (row) => row.strPayrollPeriodSortValue }),
    column("Attendance", "decCalendarDays", dicLabels.strCalendarDays, 120, { fnSort: (row) => row.decCalendarDays, strAlign: "right" }),
    column("Attendance", "decPaidDays", dicLabels.strPaidDays, 110, { fnSort: (row) => row.decPaidDays, strAlign: "right" }),
    column("Attendance", "decLwpDays", dicLabels.strLwpDays, 110, { fnSort: (row) => row.decLwpDays, strAlign: "right" }),
    column("Attendance", "decLopDays", dicLabels.strLopDays, 110, { fnSort: (row) => row.decLopDays, strAlign: "right" }),
    column("Earnings", "decOriginalSalaryAmount", dicLabels.strOriginalSalary, 150, { fnSort: (row) => row.decOriginalSalaryAmountSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decOriginalSalary) }),
    column("Earnings", "decLwpReductionAmount", dicLabels.strLwpReduction, 150, { fnSort: (row) => row.decLwpReductionAmountSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decLwpReduction) }),
    column("Earnings", "decGrossEarningsAmount", dicLabels.strGrossEarnings, 150, { fnSort: (row) => row.decGrossEarningsAmountSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decGross) }),
    column("Deductions and Tax", "decEmployeeDeductionTotal", dicLabels.strEmployeeDeductions, 170, { fnSort: (row) => row.decEmployeeDeductionTotalSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decDeduction) }),
    column("Deductions and Tax", "decTaxTotal", dicLabels.strTax, 140, { fnSort: (row) => row.decTaxTotalSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decTax) }),
    column("Deductions and Tax", "decTaxableIncome", dicLabels.strTaxableIncome, 150, { fnSort: (row) => row.decTaxableIncomeSortValue, strAlign: "right" }),
    column("Deductions and Tax", "decAnnualTaxAmount", dicLabels.strAnnualTax, 140, { fnSort: (row) => row.decAnnualTaxAmountSortValue, strAlign: "right" }),
    column("Deductions and Tax", "decMonthlyTds", dicLabels.strMonthlyTds, 140, { fnSort: (row) => row.decMonthlyTdsSortValue, strAlign: "right" }),
    column("Payroll Summary", "decEmployerContributionTotal", dicLabels.strEmployerContributions, 180, { fnSort: (row) => row.decEmployerContributionTotalSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decEmployerContribution) }),
    column("Payroll Summary", "decNetPayAmount", dicLabels.strNetPay, 140, { fnSort: (row) => row.decNetPayAmountSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decNet) }),
  ];
  type PayrollRegisterTableRow = (typeof lstTableRows)[number];
  const registerExportInput = (objView: RegisterExportView<PayrollRegisterTableRow>) => ({
    strTitle: dicLabels.strReportTitle,
    strSubtitle: [
      dicAppliedSearch.strPayrollMonth ? `Payroll Month: ${formatMonth(`${dicAppliedSearch.strPayrollMonth}-01`)}` : "",
      dicAppliedSearch.strSearchRun ? `Payroll Run: ${getRunNameOnly(dicAppliedSearch.strSearchRun)}` : "",
    ].filter(Boolean).join(" · ") || undefined,
    lstColumns: lstTableColumns,
    objView,
  });

  const objViewerProps = {
    title: dicLabels.strReportTitle,
    // Only a report run shows "Generating report..."; opening the screen shows the Generate prompt.
    loading: blnLoading,
    hasSearched: blnHasSearched,
    error: strError,
    // Excel / PDF follow the screen: visible columns, their order and the current sort.
    exports: canDoAny("export") ? [
      { label: "Excel (.xlsx)", controlId: "reports.payroll-register.export-excel.button", run: (objView: RegisterExportView<PayrollRegisterTableRow>) => exportRegisterViewExcel(`payroll-register-${dicAppliedSearch.strPayrollMonth || "report"}.xlsx`, registerExportInput(objView)) },
      { label: "Download PDF", controlId: "reports.payroll-register.download-pdf.button", run: (objView: RegisterExportView<PayrollRegisterTableRow>) => exportRegisterViewPdf(registerExportInput(objView)) },
    ] : [],
    totalLabel: dicLabels.strTotal,
    pageSizes: lstRowsPerPageOptions,
    pageResetKey: lstFilteredRows,
    searchPrompt: strPayrollReportCriteriaMessage,
    emptyMessage: "No payroll register rows found for the current filters.",
    onRetry: () => void loadRows(dicAppliedSearch),
    controlPrefix: "reports.payroll-register",
    filtersChanged: blnFiltersChanged,
  };

  return (
    <PayrollReportLayout>
      <PayrollReportFilters>
        <Box className={styles.reportSearchField}>
          <ReportMonthField strValue={dicSearchDraft.strPayrollMonth} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strPayrollMonth: strValue }))} strControlId="reports.payroll-register.payroll-month.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <PayrollRunFilter strMonth={dicSearchDraft.strPayrollMonth} strValue={dicSearchDraft.strSearchRun} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchRun: strValue }))} lstOptions={getMonthRunFilterOptions(dicSearchDraft.strPayrollMonth)} blnOptionsReady={blnLookupReady} strControlId="reports.payroll-register.payroll-run.select" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Employee" strValue={dicSearchDraft.strSearchEmployee} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchEmployee: strValue }))} lstOptions={dicFilterOptions.lstEmployees} strPlaceholder="Search by employee code or name" strControlId="reports.payroll-register.employee-search.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Department" strValue={dicSearchDraft.strDepartment} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strDepartment: strValue }))} lstOptions={dicFilterOptions.lstDepartments} strPlaceholder="All" strControlId="reports.payroll-register.department.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Location" strValue={dicSearchDraft.strLocation} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strLocation: strValue }))} lstOptions={dicFilterOptions.lstLocations} strPlaceholder="All" strControlId="reports.payroll-register.location.input" blnDisabled={blnPageLoading} />
        </Box>
        <PayrollReportActions>
          <ReportMoreFilters
            strControlPrefix="reports.payroll-register"
            intActiveCount={dicSearchDraft.strAllocationEntity ? 1 : 0}
            blnDisabled={blnPageLoading}
            onOpen={() => setDicMoreFiltersDraft({ strAllocationEntity: dicSearchDraft.strAllocationEntity })}
            onApply={applyMoreFilters}
            onClearAll={() => setDicMoreFiltersDraft(dicEmptyMoreFilters)}
          >
            <SingleSelectFilter strLabel="Allocation Entity" strValue={dicMoreFiltersDraft.strAllocationEntity} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strAllocationEntity: strValue }))} lstOptions={dicFilterOptions.lstAllocationEntities} strPlaceholder="All" strControlId="reports.payroll-register.allocation-entity.input" blnDisabled={blnPageLoading} />
          </ReportMoreFilters>
          <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => applyFilters(dicSearchDraft)} disabled={blnPageLoading} data-controlid="reports.payroll-register.search.button">Generate</Button>
          <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnPageLoading} data-controlid="reports.payroll-register.clear.button">Clear</Button>
          <PageNotices
            strControlId="reports.payroll-register.notices"
            lstNotices={[
              !blnRightsLoading && !blnCanView && !strError ? { strKey: "rights", strSeverity: "warning", objMessage: "Payroll register view access is not available for your user group." } : null,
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
          columns={lstTableColumns}
          rows={lstTableRows}
          groups={lstColumnGroups}
          rowKey={(row) => row.intID}
        />
      </Box>
    </PayrollReportLayout>
  );
}
