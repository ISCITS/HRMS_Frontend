"use client";

import PayrollDataChangedNotice from "@/features/payroll/components/PayrollDataChangedNotice";
import { usePayrollDataFreshness } from "@/features/payroll/hooks/usePayrollDataFreshness";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button, MenuItem, TextField } from "@mui/material";
import { useMemo, useState } from "react";

import RegisterViewer, { registerColumnsFor, type RegisterViewerColumn } from "./RegisterViewer";
import PageNotices from "@/Common/components/PageNotices";
import { PayrollReportActions, PayrollReportFilters, PayrollReportLayout } from "./PayrollReportLayout";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import type { StatutoryReportCode, StatutoryReportRow } from "@/features/payroll/types";
import { ReportMoreFilters, SingleSelectFilter } from "@/features/reports/components/ReportFilterUi";
import {
  hasPayrollReportCriteria,
  strPayrollReportCriteriaMessage,
  usePayrollReportFilterOptions,
} from "@/features/reports/hooks/usePayrollReportFilterOptions";
import { payrollReportService } from "@/features/reports/services/payrollReportService";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";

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
  strStatutoryCode: "ALL",
  strDepartment: "",
  strLocation: "",
  strAllocationEntity: "",
  strPayrollMonth: "",
};
const lstRowsPerPageOptions = [10, 20, 50];
type MoreFiltersForm = Pick<SearchForm, "strSearchRun" | "strDepartment" | "strLocation" | "strAllocationEntity">;
const dicEmptyMoreFilters: MoreFiltersForm = { strSearchRun: "", strDepartment: "", strLocation: "", strAllocationEntity: "" };
const lstReportTypes: Array<{ strCode: StatutoryReportCode; strLabel: string; strFile: string }> = [
  { strCode: "ALL", strLabel: "Statutory Summary Report", strFile: "statutory-summary" },
  { strCode: "PF", strLabel: "PF Report / PF ECR Report", strFile: "pf-ecr-report" },
  { strCode: "ESI", strLabel: "ESI Report / ESI Contribution Report", strFile: "esi-contribution-report" },
  { strCode: "PT", strLabel: "Professional Tax Report", strFile: "professional-tax-report" },
  { strCode: "LWF", strLabel: "Labour Welfare Fund Report", strFile: "labour-welfare-fund-report" },
];

type StatutorySummaryRow = {
  intID: number;
  dtPayrollMonth: string | null;
  strEmployeeCode: string;
  strEmployeeName: string;
  strStatus: string;
  decPfBasis: number;
  decPfEmployee: number;
  decPfEmployer: number;
  decEsiBasis: number;
  decEsiEmployee: number;
  decEsiEmployer: number;
  decPtEmployee: number;
  decLwfEmployee: number;
  decGratuityBasis: number;
  decGratuityEmployer: number;
  decTotalEmployee: number;
  decTotalEmployer: number;
  decGrandTotal: number;
};

function formatMonth(strDate: string | null) {
  if (!strDate) {
    return "-";
  }
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(new Date(strDate));
}

function formatCurrency(decValue: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(decValue || 0);
}

function formatPercent(decValue: number | null) {
  return decValue === null || decValue === undefined ? "-" : `${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 4 }).format(decValue)}%`;
}

function toCsvValue(objValue: unknown) {
  return `"${String(objValue ?? "").replace(/"/g, '""')}"`;
}

function getReportMeta(strCode: StatutoryReportCode) {
  return lstReportTypes.find((dicType) => dicType.strCode === strCode) ?? lstReportTypes[0];
}

function getSummaryKey(dicRow: StatutoryReportRow) {
  return `${dicRow.intEmployeePayrollResultID}:${dicRow.intEmployeeID}:${dicRow.dtPayrollMonth ?? ""}`;
}

function buildSummaryRows(lstRows: StatutoryReportRow[]): StatutorySummaryRow[] {
  const mapRows = new Map<string, StatutorySummaryRow>();
  lstRows.forEach((dicRow) => {
    const strKey = getSummaryKey(dicRow);
    const dicSummary = mapRows.get(strKey) ?? {
      intID: dicRow.intEmployeePayrollResultID,
      dtPayrollMonth: dicRow.dtPayrollMonth,
      strEmployeeCode: dicRow.strEmployeeCode,
      strEmployeeName: dicRow.strEmployeeName,
      strStatus: dicRow.strStatus,
      decPfBasis: 0,
      decPfEmployee: 0,
      decPfEmployer: 0,
      decEsiBasis: 0,
      decEsiEmployee: 0,
      decEsiEmployer: 0,
      decPtEmployee: 0,
      decLwfEmployee: 0,
      decGratuityBasis: 0,
      decGratuityEmployer: 0,
      decTotalEmployee: 0,
      decTotalEmployer: 0,
      decGrandTotal: 0,
    };
    const strCode = dicRow.strStatutoryCode.toUpperCase();
    if (strCode === "PF") {
      dicSummary.decPfBasis += dicRow.decBasisAmount || 0;
      dicSummary.decPfEmployee += dicRow.decEmployeeAmount || 0;
      dicSummary.decPfEmployer += dicRow.decEmployerAmount || 0;
    } else if (strCode === "ESI") {
      dicSummary.decEsiBasis += dicRow.decBasisAmount || 0;
      dicSummary.decEsiEmployee += dicRow.decEmployeeAmount || 0;
      dicSummary.decEsiEmployer += dicRow.decEmployerAmount || 0;
    } else if (strCode === "PT") {
      dicSummary.decPtEmployee += dicRow.decEmployeeAmount || 0;
    } else if (strCode === "LWF") {
      dicSummary.decLwfEmployee += dicRow.decEmployeeAmount || 0;
    } else if (strCode === "GRATUITY") {
      dicSummary.decGratuityBasis += dicRow.decBasisAmount || 0;
      dicSummary.decGratuityEmployer += dicRow.decEmployerAmount || 0;
    }
    dicSummary.decTotalEmployee += dicRow.decEmployeeAmount || 0;
    dicSummary.decTotalEmployer += dicRow.decEmployerAmount || 0;
    dicSummary.decGrandTotal += dicRow.decTotalAmount || 0;
    mapRows.set(strKey, dicSummary);
  });
  return Array.from(mapRows.values());
}

function downloadCsv(strFileName: string, lstRows: StatutoryReportRow[]) {
  const lstHeaders = ["Payroll Period", "Employee Code", "Employee Name", "Statutory", "Basis", "Employee Rate", "Employer Rate", "Employee Amount", "Employer Amount", "Total", "Ceiling", "Mode", "Status", "Remarks"];
  const lstLines = [
    lstHeaders.join(","),
    ...lstRows.map((dicRow) => [
      dicRow.dtPayrollMonth ?? "",
      dicRow.strEmployeeCode,
      dicRow.strEmployeeName,
      dicRow.strStatutoryName,
      dicRow.decBasisAmount,
      dicRow.decEmployeeRatePercent ?? "",
      dicRow.decEmployerRatePercent ?? "",
      dicRow.decEmployeeAmount,
      dicRow.decEmployerAmount,
      dicRow.decTotalAmount,
      dicRow.decCeilingAmount ?? "",
      dicRow.strCalculationMode ?? "",
      dicRow.strStatus,
      dicRow.strRemarks ?? "",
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

const lstSummaryExportHeaders = ["Payroll Period", "Employee Code", "Employee Name", "PF Employee", "PF Employer", "ESI Employee", "ESI Employer", "PT", "LWF", "Gratuity Employer", "Total Employee", "Total Employer", "Grand Total", "Status"];

function summaryExportValues(dicRow: StatutorySummaryRow, fnAmount: (decValue: number) => string | number) {
  return [
    dicRow.strEmployeeCode, dicRow.strEmployeeName,
    fnAmount(dicRow.decPfEmployee), fnAmount(dicRow.decPfEmployer), fnAmount(dicRow.decEsiEmployee), fnAmount(dicRow.decEsiEmployer),
    fnAmount(dicRow.decPtEmployee), fnAmount(dicRow.decLwfEmployee), fnAmount(dicRow.decGratuityEmployer),
    fnAmount(dicRow.decTotalEmployee), fnAmount(dicRow.decTotalEmployer), fnAmount(dicRow.decGrandTotal), dicRow.strStatus,
  ];
}

/** Summary report export: one row per employee with the same columns as the summary table. */
function downloadSummaryCsv(strFileName: string, lstRows: StatutorySummaryRow[]) {
  const lstLines = [
    lstSummaryExportHeaders.join(","),
    ...lstRows.map((dicRow) => [dicRow.dtPayrollMonth ?? "", ...summaryExportValues(dicRow, (decValue) => decValue)].map(toCsvValue).join(",")),
  ];
  const objBlob = new Blob([lstLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const strUrl = URL.createObjectURL(objBlob);
  const objLink = document.createElement("a");
  objLink.href = strUrl;
  objLink.download = strFileName;
  objLink.click();
  URL.revokeObjectURL(strUrl);
}

function exportSummaryPdf(strTitle: string, lstRows: StatutorySummaryRow[]) {
  const objWindow = window.open("", "_blank", "width=1280,height=800");
  if (!objWindow) {
    return;
  }
  const strRows = lstRows.map((dicRow) => `<tr>${[formatMonth(dicRow.dtPayrollMonth), ...summaryExportValues(dicRow, formatCurrency)].map((objValue) => `<td>${objValue}</td>`).join("")}</tr>`).join("");
  const strHeaders = lstSummaryExportHeaders.map((strHeader) => `<th>${strHeader}</th>`).join("");
  objWindow.document.write(`<html><head><title>${strTitle}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a}h1{margin:0 0 16px;font-size:22px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#e2e8f0}</style></head><body><h1>${strTitle}</h1><table><thead><tr>${strHeaders}</tr></thead><tbody>${strRows}</tbody></table></body></html>`);
  objWindow.document.close();
  objWindow.focus();
  objWindow.print();
}

function exportPdf(strTitle: string, lstRows: StatutoryReportRow[]) {
  const objWindow = window.open("", "_blank", "width=1280,height=800");
  if (!objWindow) {
    return;
  }
  const strRows = lstRows.map((dicRow) => `
    <tr>
      <td>${formatMonth(dicRow.dtPayrollMonth)}</td><td>${dicRow.strEmployeeCode}</td><td>${dicRow.strEmployeeName}</td>
      <td>${dicRow.strStatutoryName}</td><td>${formatCurrency(dicRow.decBasisAmount)}</td><td>${formatPercent(dicRow.decEmployeeRatePercent)}</td>
      <td>${formatPercent(dicRow.decEmployerRatePercent)}</td><td>${formatCurrency(dicRow.decEmployeeAmount)}</td>
      <td>${formatCurrency(dicRow.decEmployerAmount)}</td><td>${formatCurrency(dicRow.decTotalAmount)}</td><td>${dicRow.strStatus}</td>
    </tr>`).join("");
  objWindow.document.write(`<html><head><title>${strTitle}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a}h1{margin:0 0 16px;font-size:22px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#e2e8f0}</style></head><body><h1>${strTitle}</h1><table><thead><tr><th>Payroll Period</th><th>Employee Code</th><th>Employee Name</th><th>Statutory</th><th>Basis</th><th>Employee Rate</th><th>Employer Rate</th><th>Employee Amount</th><th>Employer Amount</th><th>Total</th><th>Status</th></tr></thead><tbody>${strRows}</tbody></table></body></html>`);
  objWindow.document.close();
  objWindow.focus();
  objWindow.print();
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
  const { dicFilterOptions, getRunOptions, strLookupError, setStrLookupError } = usePayrollReportFilterOptions(blnCanView);
  const [blnHasSearched, setBlnHasSearched] = useState(false);
  const [blnShowCriteriaHint, setBlnShowCriteriaHint] = useState(false);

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
  const blnSummaryReport = dicSearchApplied.strStatutoryCode === "ALL";
  const lstSummaryRows = useMemo(() => buildSummaryRows(lstFilteredRows), [lstFilteredRows]);
  const dicSummaryTotals = useMemo(() => lstSummaryRows.reduce((dicAccumulator, dicRow) => ({
    decPfEmployee: dicAccumulator.decPfEmployee + dicRow.decPfEmployee,
    decPfEmployer: dicAccumulator.decPfEmployer + dicRow.decPfEmployer,
    decEsiEmployee: dicAccumulator.decEsiEmployee + dicRow.decEsiEmployee,
    decEsiEmployer: dicAccumulator.decEsiEmployer + dicRow.decEsiEmployer,
    decPtEmployee: dicAccumulator.decPtEmployee + dicRow.decPtEmployee,
    decLwfEmployee: dicAccumulator.decLwfEmployee + dicRow.decLwfEmployee,
    decGratuityEmployer: dicAccumulator.decGratuityEmployer + dicRow.decGratuityEmployer,
    decTotalEmployee: dicAccumulator.decTotalEmployee + dicRow.decTotalEmployee,
    decTotalEmployer: dicAccumulator.decTotalEmployer + dicRow.decTotalEmployer,
    decGrandTotal: dicAccumulator.decGrandTotal + dicRow.decGrandTotal,
  }), { decPfEmployee: 0, decPfEmployer: 0, decEsiEmployee: 0, decEsiEmployer: 0, decPtEmployee: 0, decLwfEmployee: 0, decGratuityEmployer: 0, decTotalEmployee: 0, decTotalEmployer: 0, decGrandTotal: 0 }), [lstSummaryRows]);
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
    setDicSearchDraft(dicEmptySearch);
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
        strPayrollPeriod: formatMonth(dicRow.dtPayrollMonth),
        strPayrollPeriodSortValue: dicRow.dtPayrollMonth ? new Date(dicRow.dtPayrollMonth).getTime() : 0,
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
        decCeilingAmount: dicRow.decCeilingAmount === null ? "-" : formatCurrency(dicRow.decCeilingAmount),
        decCeilingAmountSortValue: Number(dicRow.decCeilingAmount ?? 0),
        strCalculationMode: dicRow.strCalculationMode || "-",
        strStatus: dicRow.strStatus,
      })),
    [lstFilteredRows],
  );

  const lstDetailColumnGroups = ["Employee Information", "Contributions", "Calculation"];
  const columnDetail = registerColumnsFor<(typeof lstDetailTableRows)[number]>();
  const lstDetailTableColumns: RegisterViewerColumn<(typeof lstDetailTableRows)[number]>[] = [
    columnDetail("Employee Information", "strEmployeeName", "Employee Name", 220),
    columnDetail("Employee Information", "strEmployeeCode", "Employee Code", 140),
    columnDetail("Employee Information", "strPayrollPeriod", "Payroll Period", 140, { fnSort: (row) => row.strPayrollPeriodSortValue }),
    columnDetail("Contributions", "strStatutoryName", "Statutory", 170),
    columnDetail("Contributions", "decBasisAmount", "Basis", 140, { fnSort: (row) => row.decBasisAmountSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decBasis) }),
    columnDetail("Contributions", "decEmployeeRatePercent", "Employee Rate", 130, { fnSort: (row) => row.decEmployeeRatePercentSortValue, strAlign: "right" }),
    columnDetail("Contributions", "decEmployerRatePercent", "Employer Rate", 130, { fnSort: (row) => row.decEmployerRatePercentSortValue, strAlign: "right" }),
    columnDetail("Contributions", "decEmployeeAmount", "Employee Amount", 150, { fnSort: (row) => row.decEmployeeAmountSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decEmployee) }),
    columnDetail("Contributions", "decEmployerAmount", "Employer Amount", 150, { fnSort: (row) => row.decEmployerAmountSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decEmployer) }),
    columnDetail("Contributions", "decTotalAmount", "Total", 140, { fnSort: (row) => row.decTotalAmountSortValue, strAlign: "right", objTotal: formatCurrency(dicTotals.decTotal) }),
    columnDetail("Contributions", "decCeilingAmount", "Ceiling", 130, { fnSort: (row) => row.decCeilingAmountSortValue, strAlign: "right" }),
    columnDetail("Calculation", "strCalculationMode", "Mode", 140),
    columnDetail("Calculation", "strStatus", "Status", 120),
  ];

  const lstSummaryTableRows = useMemo(
    () =>
      lstSummaryRows.map((dicRow) => ({
        intID: dicRow.intID,
        strPayrollPeriod: formatMonth(dicRow.dtPayrollMonth),
        strPayrollPeriodSortValue: dicRow.dtPayrollMonth ? new Date(dicRow.dtPayrollMonth).getTime() : 0,
        strEmployeeCode: dicRow.strEmployeeCode,
        strEmployeeName: dicRow.strEmployeeName,
        decPfEmployee: formatCurrency(dicRow.decPfEmployee),
        decPfEmployeeSortValue: Number(dicRow.decPfEmployee ?? 0),
        decPfEmployer: formatCurrency(dicRow.decPfEmployer),
        decPfEmployerSortValue: Number(dicRow.decPfEmployer ?? 0),
        decEsiEmployee: formatCurrency(dicRow.decEsiEmployee),
        decEsiEmployeeSortValue: Number(dicRow.decEsiEmployee ?? 0),
        decEsiEmployer: formatCurrency(dicRow.decEsiEmployer),
        decEsiEmployerSortValue: Number(dicRow.decEsiEmployer ?? 0),
        decPtEmployee: formatCurrency(dicRow.decPtEmployee),
        decPtEmployeeSortValue: Number(dicRow.decPtEmployee ?? 0),
        decLwfEmployee: formatCurrency(dicRow.decLwfEmployee),
        decLwfEmployeeSortValue: Number(dicRow.decLwfEmployee ?? 0),
        decGratuityEmployer: formatCurrency(dicRow.decGratuityEmployer),
        decGratuityEmployerSortValue: Number(dicRow.decGratuityEmployer ?? 0),
        decTotalEmployee: formatCurrency(dicRow.decTotalEmployee),
        decTotalEmployeeSortValue: Number(dicRow.decTotalEmployee ?? 0),
        decTotalEmployer: formatCurrency(dicRow.decTotalEmployer),
        decTotalEmployerSortValue: Number(dicRow.decTotalEmployer ?? 0),
        decGrandTotal: formatCurrency(dicRow.decGrandTotal),
        decGrandTotalSortValue: Number(dicRow.decGrandTotal ?? 0),
        strStatus: dicRow.strStatus,
      })),
    [lstSummaryRows],
  );

  const lstSummaryColumnGroups = ["Employee Information", "PF and ESI", "Other Contributions", "Summary"];
  const columnSummary = registerColumnsFor<(typeof lstSummaryTableRows)[number]>();
  const lstSummaryTableColumns: RegisterViewerColumn<(typeof lstSummaryTableRows)[number]>[] = [
    columnSummary("Employee Information", "strEmployeeName", "Employee Name", 220),
    columnSummary("Employee Information", "strEmployeeCode", "Employee Code", 140),
    columnSummary("Employee Information", "strPayrollPeriod", "Payroll Period", 140, { fnSort: (row) => row.strPayrollPeriodSortValue }),
    columnSummary("PF and ESI", "decPfEmployee", "PF Employee", 140, { fnSort: (row) => row.decPfEmployeeSortValue, strAlign: "right", objTotal: formatCurrency(dicSummaryTotals.decPfEmployee) }),
    columnSummary("PF and ESI", "decPfEmployer", "PF Employer", 140, { fnSort: (row) => row.decPfEmployerSortValue, strAlign: "right", objTotal: formatCurrency(dicSummaryTotals.decPfEmployer) }),
    columnSummary("PF and ESI", "decEsiEmployee", "ESI Employee", 140, { fnSort: (row) => row.decEsiEmployeeSortValue, strAlign: "right", objTotal: formatCurrency(dicSummaryTotals.decEsiEmployee) }),
    columnSummary("PF and ESI", "decEsiEmployer", "ESI Employer", 140, { fnSort: (row) => row.decEsiEmployerSortValue, strAlign: "right", objTotal: formatCurrency(dicSummaryTotals.decEsiEmployer) }),
    columnSummary("Other Contributions", "decPtEmployee", "PT", 110, { fnSort: (row) => row.decPtEmployeeSortValue, strAlign: "right", objTotal: formatCurrency(dicSummaryTotals.decPtEmployee) }),
    columnSummary("Other Contributions", "decLwfEmployee", "LWF", 110, { fnSort: (row) => row.decLwfEmployeeSortValue, strAlign: "right", objTotal: formatCurrency(dicSummaryTotals.decLwfEmployee) }),
    columnSummary("Other Contributions", "decGratuityEmployer", "Gratuity Employer", 170, { fnSort: (row) => row.decGratuityEmployerSortValue, strAlign: "right", objTotal: formatCurrency(dicSummaryTotals.decGratuityEmployer) }),
    columnSummary("Summary", "decTotalEmployee", "Total Employee", 150, { fnSort: (row) => row.decTotalEmployeeSortValue, strAlign: "right", objTotal: formatCurrency(dicSummaryTotals.decTotalEmployee) }),
    columnSummary("Summary", "decTotalEmployer", "Total Employer", 150, { fnSort: (row) => row.decTotalEmployerSortValue, strAlign: "right", objTotal: formatCurrency(dicSummaryTotals.decTotalEmployer) }),
    columnSummary("Summary", "decGrandTotal", "Grand Total", 150, { fnSort: (row) => row.decGrandTotalSortValue, strAlign: "right", objTotal: formatCurrency(dicSummaryTotals.decGrandTotal) }),
    columnSummary("Summary", "strStatus", "Status", 120),
  ];

  const objViewerProps = {
    title: "Statutory Reports",
    loading: blnPageLoading,
    hasSearched: blnHasSearched,
    error: strError,
    exports: canDoAny("export") ? [
      { label: "CSV (.csv)", controlId: "reports.statutory.export-excel.button", run: () => (blnSummaryReport ? downloadSummaryCsv(`${dicReportMeta.strFile}.csv`, lstSummaryRows) : downloadCsv(`${dicReportMeta.strFile}.csv`, lstFilteredRows)) },
      { label: "Download PDF", controlId: "reports.statutory.download-pdf.button", run: () => (blnSummaryReport ? exportSummaryPdf(dicReportMeta.strLabel, lstSummaryRows) : exportPdf(dicReportMeta.strLabel, lstFilteredRows)) },
    ] : [],
    pageSizes: lstRowsPerPageOptions,
    pageResetKey: lstFilteredRows,
    searchPrompt: strPayrollReportCriteriaMessage,
    emptyMessage: "No statutory report rows found for the current filters.",
    onRetry: () => void loadRows(dicSearchApplied),
    controlPrefix: "reports.statutory",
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
          <SingleSelectFilter strLabel="Employee" strValue={dicSearchDraft.strSearchEmployee} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchEmployee: strValue }))} lstOptions={dicFilterOptions.lstEmployees} strPlaceholder="Search by employee code or name" strControlId="reports.statutory.employee-search.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Payroll Month" strValue={dicSearchDraft.strPayrollMonth} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strPayrollMonth: strValue }))} lstOptions={dicFilterOptions.lstMonths} strPlaceholder="Payroll Month" strControlId="reports.statutory.payroll-month.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Status" strValue={dicSearchDraft.strStatus === "All" ? "" : dicSearchDraft.strStatus} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strStatus: strValue || "All" }))} lstOptions={dicFilterOptions.lstStatuses.length ? dicFilterOptions.lstStatuses : ["Calculated", "Approved", "Published", "Paid"]} strPlaceholder="All Statuses" strControlId="reports.statutory.status.select" blnDisabled={blnPageLoading} />
        </Box>
        <PayrollReportActions>
          <ReportMoreFilters
            strControlPrefix="reports.statutory"
            intActiveCount={(dicSearchDraft.strSearchRun ? 1 : 0) + (dicSearchDraft.strDepartment ? 1 : 0) + (dicSearchDraft.strLocation ? 1 : 0) + (dicSearchDraft.strAllocationEntity ? 1 : 0)}
            blnDisabled={blnPageLoading}
            onOpen={() => setDicMoreFiltersDraft({ strSearchRun: dicSearchDraft.strSearchRun, strDepartment: dicSearchDraft.strDepartment, strLocation: dicSearchDraft.strLocation, strAllocationEntity: dicSearchDraft.strAllocationEntity })}
            onApply={applyMoreFilters}
            onClearAll={() => setDicMoreFiltersDraft(dicEmptyMoreFilters)}
          >
            <SingleSelectFilter strLabel="Payroll Period / Run" strValue={dicMoreFiltersDraft.strSearchRun} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strSearchRun: strValue }))} lstOptions={getRunOptions(dicSearchDraft.strPayrollMonth)} strPlaceholder="Payroll period or run" strControlId="reports.statutory.run-search.input" blnDisabled={blnPageLoading} />
            <SingleSelectFilter strLabel="Department" strValue={dicMoreFiltersDraft.strDepartment} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strDepartment: strValue }))} lstOptions={dicFilterOptions.lstDepartments} strPlaceholder="All" strControlId="reports.statutory.department.input" blnDisabled={blnPageLoading} />
            <SingleSelectFilter strLabel="Location" strValue={dicMoreFiltersDraft.strLocation} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strLocation: strValue }))} lstOptions={dicFilterOptions.lstLocations} strPlaceholder="All" strControlId="reports.statutory.location.input" blnDisabled={blnPageLoading} />
            <SingleSelectFilter strLabel="Allocation Entity" strValue={dicMoreFiltersDraft.strAllocationEntity} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strAllocationEntity: strValue }))} lstOptions={dicFilterOptions.lstAllocationEntities} strPlaceholder="All" strControlId="reports.statutory.allocation-entity.input" blnDisabled={blnPageLoading} />
          </ReportMoreFilters>
          <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => applyFilters(dicSearchDraft)} disabled={blnPageLoading} controlId="reports.statutory.search.button">Search</Button>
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
        {blnSummaryReport ? (
          <RegisterViewer
            {...objViewerProps}
            columns={lstSummaryTableColumns}
            rows={lstSummaryTableRows}
            groups={lstSummaryColumnGroups}
            rowKey={(row) => row.intID}
          />
        ) : (
          <RegisterViewer
            {...objViewerProps}
            columns={lstDetailTableColumns}
            rows={lstDetailTableRows}
            groups={lstDetailColumnGroups}
            rowKey={(row) => row.intID}
          />
        )}
      </Box>
    </PayrollReportLayout>
  );
}
