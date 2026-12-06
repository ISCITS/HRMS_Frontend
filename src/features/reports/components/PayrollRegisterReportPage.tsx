"use client";

import PayrollDataChangedNotice from "@/features/payroll/components/PayrollDataChangedNotice";
import { usePayrollDataFreshness } from "@/features/payroll/hooks/usePayrollDataFreshness";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button } from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

import RegisterViewer, { registerColumnsFor, type RegisterViewerColumn } from "./RegisterViewer";
import PageNotices from "@/Common/components/PageNotices";
import { PayrollReportActions, PayrollReportFilters, PayrollReportLayout } from "./PayrollReportLayout";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { ReportMoreFilters, SingleSelectFilter } from "@/features/reports/components/ReportFilterUi";
import {
  hasPayrollReportCriteria,
  strPayrollReportCriteriaMessage,
  usePayrollReportFilterOptions,
} from "@/features/reports/hooks/usePayrollReportFilterOptions";
import { payrollReportService } from "@/features/reports/services/payrollReportService";
import type { PayrollResultListRecord } from "@/features/payroll/types";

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
type MoreFiltersForm = Pick<SearchForm, "strDepartment" | "strLocation" | "strAllocationEntity">;
const dicEmptyMoreFilters: MoreFiltersForm = { strDepartment: "", strLocation: "", strAllocationEntity: "" };

function normalizeQueryMonth(strValue: string | null) {
  const strTrimmed = String(strValue ?? "").trim();
  return /^\d{4}-\d{2}/.test(strTrimmed) ? strTrimmed.slice(0, 7) : "";
}

function buildInitialSearchFromQuery(objSearchParams: { get: (strKey: string) => string | null }): SearchForm {
  const strPayrollMonth = normalizeQueryMonth(objSearchParams.get("month"));
  return strPayrollMonth ? { ...dicEmptySearch, strPayrollMonth } : dicEmptySearch;
}

type PayrollRegisterLabels = {
  strEmployeeCode: string;
  strEmployeeName: string;
  strTaxRegime: string;
  strPayrollRun: string;
  strPayrollPeriod: string;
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
  strStatus: string;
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
    strPayrollPeriod: t("payroll_period", "Payroll Period"),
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
    strStatus: t("status", "Status"),
    strTotal: t("grand_total", "Grand Total"),
    strReportTitle: t("payroll_register", "Payroll Register"),
  };
}

function formatMonth(strDate: string | null) {
  if (!strDate) {
    return "-";
  }
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(new Date(strDate));
}

function formatCurrency(decValue: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(decValue || 0);
}

function toCsvValue(objValue: unknown) {
  return `"${String(objValue ?? "").replace(/"/g, '""')}"`;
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

function downloadCsv(strFileName: string, lstRows: PayrollResultListRecord[], dicLabels: PayrollRegisterLabels) {
  const lstHeaders = [
    dicLabels.strEmployeeCode,
    dicLabels.strEmployeeName,
    dicLabels.strTaxRegime,
    dicLabels.strPayrollRun,
    dicLabels.strPayrollMonth,
    dicLabels.strCalendarDays,
    dicLabels.strPaidDays,
    dicLabels.strLwpDays,
    dicLabels.strLopDays,
    dicLabels.strOriginalSalary,
    dicLabels.strLwpReduction,
    dicLabels.strGrossEarnings,
    dicLabels.strEmployeeDeductions,
    dicLabels.strTax,
    dicLabels.strTaxableIncome,
    dicLabels.strAnnualTax,
    dicLabels.strMonthlyTds,
    dicLabels.strEmployerContributions,
    dicLabels.strNetPay,
    dicLabels.strStatus,
  ];
  const lstLines = [
    lstHeaders.join(","),
    ...lstRows.map((dicRow) =>
      [
        dicRow.strEmployeeCode,
        dicRow.strEmployeeName,
        dicRow.strRegimeUsed ?? "",
        dicRow.strRunName,
        dicRow.dtPayrollMonth ?? "",
        dicRow.decCalendarDays ?? "",
        dicRow.decPaidDays ?? "",
        dicRow.decLwpDays ?? "",
        dicRow.decLopDays ?? "",
        dicRow.decOriginalSalaryAmount ?? 0,
        dicRow.decLwpReductionAmount ?? 0,
        getGrossEarnings(dicRow),
        getEmployeeDeductions(dicRow),
        getTaxAmount(dicRow),
        dicRow.decTaxableIncome,
        dicRow.decAnnualTaxAmount,
        dicRow.decMonthlyTds,
        dicRow.decEmployerContributionTotal ?? 0,
        dicRow.decNetPayAmount,
        dicRow.strStatus,
      ].map(toCsvValue).join(",")
    ),
  ];
  const objBlob = new Blob([lstLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const strUrl = URL.createObjectURL(objBlob);
  const objLink = document.createElement("a");
  objLink.href = strUrl;
  objLink.download = strFileName;
  objLink.click();
  URL.revokeObjectURL(strUrl);
}

function exportPdf(strTitle: string, lstRows: PayrollResultListRecord[], dicLabels: PayrollRegisterLabels) {
  const objWindow = window.open("", "_blank", "width=1280,height=800");
  if (!objWindow) {
    return;
  }
  const strRows = lstRows.map((dicRow) => `
    <tr>
      <td>${dicRow.strEmployeeCode}</td>
      <td>${dicRow.strEmployeeName}</td>
      <td>${dicRow.strRegimeUsed ?? "-"}</td>
      <td>${formatMonth(dicRow.dtPayrollMonth)}</td>
      <td>${dicRow.decCalendarDays ?? "-"}</td>
      <td>${dicRow.decPaidDays ?? "-"}</td>
      <td>${dicRow.decLwpDays ?? "-"}</td>
      <td>${dicRow.decLopDays ?? "-"}</td>
      <td>${formatCurrency(dicRow.decOriginalSalaryAmount ?? 0)}</td>
      <td>${formatCurrency(dicRow.decLwpReductionAmount ?? 0)}</td>
      <td>${formatCurrency(getGrossEarnings(dicRow))}</td>
      <td>${formatCurrency(getEmployeeDeductions(dicRow))}</td>
      <td>${formatCurrency(getTaxAmount(dicRow))}</td>
      <td>${formatCurrency(dicRow.decTaxableIncome)}</td>
      <td>${formatCurrency(dicRow.decAnnualTaxAmount)}</td>
      <td>${formatCurrency(dicRow.decMonthlyTds)}</td>
      <td>${formatCurrency(dicRow.decEmployerContributionTotal ?? 0)}</td>
      <td>${formatCurrency(dicRow.decNetPayAmount)}</td>
      <td>${dicRow.strStatus}</td>
    </tr>
  `).join("");
  objWindow.document.write(`
    <html>
      <head>
        <title>${strTitle}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 24px; color: #0f172a; }
          h1 { margin: 0 0 16px; font-size: 22px; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; }
          th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
          th { background: #e2e8f0; }
        </style>
      </head>
      <body>
        <h1>${strTitle}</h1>
        <table>
          <thead>
            <tr>
              <th>${dicLabels.strEmployeeCode}</th>
              <th>${dicLabels.strEmployeeName}</th>
              <th>${dicLabels.strTaxRegime}</th>
              <th>${dicLabels.strPayrollPeriod}</th>
              <th>${dicLabels.strCalendarDays}</th>
              <th>${dicLabels.strPaidDays}</th>
              <th>${dicLabels.strLwpDays}</th>
              <th>${dicLabels.strLopDays}</th>
              <th>${dicLabels.strOriginalSalary}</th>
              <th>${dicLabels.strLwpReduction}</th>
              <th>${dicLabels.strGrossEarnings}</th>
              <th>${dicLabels.strEmployeeDeductions}</th>
              <th>${dicLabels.strTax}</th>
              <th>${dicLabels.strTaxableIncome}</th>
              <th>${dicLabels.strAnnualTax}</th>
              <th>${dicLabels.strMonthlyTds}</th>
              <th>${dicLabels.strEmployerContributions}</th>
              <th>${dicLabels.strNetPay}</th>
              <th>${dicLabels.strStatus}</th>
            </tr>
          </thead>
          <tbody>${strRows}</tbody>
        </table>
      </body>
    </html>
  `);
  objWindow.document.close();
  objWindow.focus();
  objWindow.print();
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
  const { dicFilterOptions, getRunOptions, strLookupError, setStrLookupError } = usePayrollReportFilterOptions(blnCanView);
  const [blnHasSearched, setBlnHasSearched] = useState(false);
  const [blnShowCriteriaHint, setBlnShowCriteriaHint] = useState(false);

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
    setDicSearchDraft(dicEmptySearch);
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
        strStatus: dicRow.strStatus,
      })),
    [lstFilteredRows]
  );

  const lstColumnGroups = ["Employee Information", "Payroll Details", "Attendance", "Earnings", "Deductions and Tax", "Payroll Summary"];
  const column = registerColumnsFor<(typeof lstTableRows)[number]>();
  const lstTableColumns: RegisterViewerColumn<(typeof lstTableRows)[number]>[] = [
    column("Employee Information", "strEmployeeName", dicLabels.strEmployeeName, 220),
    column("Employee Information", "strEmployeeCode", dicLabels.strEmployeeCode, 150),
    column("Payroll Details", "strRegimeUsed", dicLabels.strTaxRegime, 140),
    column("Payroll Details", "strPayrollPeriod", dicLabels.strPayrollPeriod, 140, { fnSort: (row) => row.strPayrollPeriodSortValue }),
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
    column("Payroll Summary", "strStatus", dicLabels.strStatus, 120),
  ];

  const objViewerProps = {
    title: dicLabels.strReportTitle,
    loading: blnPageLoading,
    hasSearched: blnHasSearched,
    error: strError,
    exports: canDoAny("export") ? [
      { label: "CSV (.csv)", controlId: "reports.payroll-register.export-excel.button", run: () => downloadCsv("payroll-register.csv", lstFilteredRows, dicLabels) },
      { label: "Download PDF", controlId: "reports.payroll-register.download-pdf.button", run: () => exportPdf(dicLabels.strReportTitle, lstFilteredRows, dicLabels) },
    ] : [],
    totalLabel: dicLabels.strTotal,
    pageSizes: lstRowsPerPageOptions,
    pageResetKey: lstFilteredRows,
    searchPrompt: strPayrollReportCriteriaMessage,
    emptyMessage: "No payroll register rows found for the current filters.",
    onRetry: () => void loadRows(dicAppliedSearch),
    controlPrefix: "reports.payroll-register",
  };

  return (
    <PayrollReportLayout>
      <PayrollReportFilters>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Employee" strValue={dicSearchDraft.strSearchEmployee} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchEmployee: strValue }))} lstOptions={dicFilterOptions.lstEmployees} strPlaceholder="Search by employee code or name" strControlId="reports.payroll-register.employee-search.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Payroll Period / Run" strValue={dicSearchDraft.strSearchRun} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchRun: strValue }))} lstOptions={getRunOptions(dicSearchDraft.strPayrollMonth)} strPlaceholder="Payroll period or run" strControlId="reports.payroll-register.run-search.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Payroll Month" strValue={dicSearchDraft.strPayrollMonth} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strPayrollMonth: strValue }))} lstOptions={dicFilterOptions.lstMonths} strPlaceholder="Payroll Month" strControlId="reports.payroll-register.payroll-month.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Status" strValue={dicSearchDraft.strStatus === "All" ? "" : dicSearchDraft.strStatus} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strStatus: strValue || "All" }))} lstOptions={dicFilterOptions.lstStatuses.length ? dicFilterOptions.lstStatuses : ["Calculated", "Approved", "Published", "Paid"]} strPlaceholder="All Statuses" strControlId="reports.payroll-register.status.select" blnDisabled={blnPageLoading} />
        </Box>
        <PayrollReportActions>
          <ReportMoreFilters
            strControlPrefix="reports.payroll-register"
            intActiveCount={(dicSearchDraft.strDepartment ? 1 : 0) + (dicSearchDraft.strLocation ? 1 : 0) + (dicSearchDraft.strAllocationEntity ? 1 : 0)}
            blnDisabled={blnPageLoading}
            onOpen={() => setDicMoreFiltersDraft({ strDepartment: dicSearchDraft.strDepartment, strLocation: dicSearchDraft.strLocation, strAllocationEntity: dicSearchDraft.strAllocationEntity })}
            onApply={applyMoreFilters}
            onClearAll={() => setDicMoreFiltersDraft(dicEmptyMoreFilters)}
          >
            <SingleSelectFilter strLabel="Department" strValue={dicMoreFiltersDraft.strDepartment} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strDepartment: strValue }))} lstOptions={dicFilterOptions.lstDepartments} strPlaceholder="All" strControlId="reports.payroll-register.department.input" blnDisabled={blnPageLoading} />
            <SingleSelectFilter strLabel="Location" strValue={dicMoreFiltersDraft.strLocation} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strLocation: strValue }))} lstOptions={dicFilterOptions.lstLocations} strPlaceholder="All" strControlId="reports.payroll-register.location.input" blnDisabled={blnPageLoading} />
            <SingleSelectFilter strLabel="Allocation Entity" strValue={dicMoreFiltersDraft.strAllocationEntity} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strAllocationEntity: strValue }))} lstOptions={dicFilterOptions.lstAllocationEntities} strPlaceholder="All" strControlId="reports.payroll-register.allocation-entity.input" blnDisabled={blnPageLoading} />
          </ReportMoreFilters>
          <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => applyFilters(dicSearchDraft)} disabled={blnPageLoading} data-controlid="reports.payroll-register.search.button">Search</Button>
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
