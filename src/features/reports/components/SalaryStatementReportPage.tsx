"use client";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Autocomplete, Box, Button, MenuItem, TextField } from "@mui/material";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import ReportViewerFramework from "./ReportViewerFramework";
import PageNotices from "@/Common/components/PageNotices";
import BlockingLoader from "@/components/shared/BlockingLoader";
import { employeeService } from "@/features/employee/services/employeeService";
import type { EmployeeListRecord } from "@/features/employee/types";
import { payrollResultService } from "@/features/payroll/services/payrollResultService";
import screen from "@/components/master/MasterScreen.module.css";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { payrollReportService } from "@/features/reports/services/payrollReportService";
import { getUniqueOptions } from "@/features/reports/components/ReportMultiSelectField";
import { usePayrollReportFilterOptions } from "@/features/reports/hooks/usePayrollReportFilterOptions";
import { useReportFiltersChanged } from "@/features/reports/hooks/useReportFiltersChanged";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import type { PayrollResultDetailRecord, PayrollResultLineRecord, PayrollResultListRecord } from "@/features/payroll/types";

type SearchForm = {
  intEmployeeID: number | "";
  intFinancialYearStart: number;
};

type MonthColumn = {
  intMonth: number;
  intYear: number;
  strKey: string;
  strLabel: string;
};

type SalaryStatementLine = {
  strKey: string;
  strComponent: string;
  strSection: "earnings" | "deductions" | "employer" | "summary";
  intOrder: number;
  dicAmounts: Record<string, number>;
  blnSummary?: boolean;
};

const lstMonthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// A4 landscape at 96 dpi, split into pages like the CTC Statement viewer.
const intPageWidth = Math.floor((297 / 25.4) * 96);
const intPageHeight = Math.floor((210 / 25.4) * 96);
const intPagePadding = 24;
const intFooterSpace = 32;

function getCurrentFinancialYearStart() {
  const objDate = new Date();
  return objDate.getMonth() + 1 >= 4 ? objDate.getFullYear() : objDate.getFullYear() - 1;
}

function buildMonthColumns(intFinancialYearStart: number): MonthColumn[] {
  return [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3].map((intMonth) => {
    const intYear = intMonth >= 4 ? intFinancialYearStart : intFinancialYearStart + 1;
    return {
      intMonth,
      intYear,
      strKey: `${intYear}-${String(intMonth).padStart(2, "0")}`,
      strLabel: lstMonthNames[intMonth - 1],
    };
  });
}

function getFinancialYearStart(strDate: string | null | undefined) {
  if (!strDate) return null;
  const objDate = new Date(strDate);
  if (Number.isNaN(objDate.getTime())) return null;
  return objDate.getMonth() + 1 >= 4 ? objDate.getFullYear() : objDate.getFullYear() - 1;
}

function getNumber(decValue: number | null | undefined) {
  return Number(decValue ?? 0);
}

function formatAmount(decValue: number) {
  if (!decValue) return "";
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(decValue);
}

function escapeHtml(strValue: unknown) {
  return String(strValue ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function getLineSection(dicLine: PayrollResultLineRecord): SalaryStatementLine["strSection"] {
  const strLineType = String(dicLine.strLineType ?? "").toLowerCase();
  const strCategory = String(dicLine.strComponentCategory ?? "").toLowerCase();
  if (dicLine.blnIsEmployerContribution || strLineType.includes("employer")) return "employer";
  if (dicLine.blnIsEmployeeDeduction || dicLine.blnIsTaxLine || strLineType.includes("deduction") || strLineType.includes("tax") || strCategory.includes("deduction")) {
    return "deductions";
  }
  return "earnings";
}

function addAmount(dicAmounts: Record<string, number>, strMonthKey: string, decAmount: number) {
  dicAmounts[strMonthKey] = getNumber(dicAmounts[strMonthKey]) + getNumber(decAmount);
}

function buildSalaryStatementLines(lstDetails: PayrollResultDetailRecord[], lstMonths: MonthColumn[]) {
  const mapLines = new Map<string, SalaryStatementLine>();
  const dicGross: Record<string, number> = {};
  const dicDeduction: Record<string, number> = {};
  const dicNet: Record<string, number> = {};

  lstDetails.forEach((dicDetail) => {
    const strMonthKey = String(dicDetail.dtPayrollMonth ?? "").slice(0, 7);
    if (!lstMonths.some((dicMonth) => dicMonth.strKey === strMonthKey)) return;

    addAmount(dicGross, strMonthKey, getNumber(dicDetail.decGrossEarningsAmount ?? dicDetail.decGrossAmount));
    addAmount(dicDeduction, strMonthKey, getNumber(dicDetail.decEmployeeDeductionTotal ?? dicDetail.decDeductionAmount) + getNumber(dicDetail.decTaxTotal ?? dicDetail.decTaxAmount));
    addAmount(dicNet, strMonthKey, getNumber(dicDetail.decNetPayAmount));

    dicDetail.lstLines?.forEach((dicLine) => {
      if (!dicLine.blnIncludeInPayslip && !dicLine.blnIncludeInGross && !dicLine.blnIncludeInNetPay && !dicLine.blnIsEmployerContribution) return;
      const strSection = getLineSection(dicLine);
      const strKey = `${strSection}:${dicLine.strComponentCode || dicLine.intSalaryComponentID}:${dicLine.strComponentName}`;
      // Sections keep their fixed block (earnings, deductions, employer); within a block the
      // rows follow the display order set on the Salary Component screen.
      const intSectionBase = strSection === "earnings" ? 1_000_000 : strSection === "deductions" ? 3_000_000 : 5_000_000;
      const dicExisting = mapLines.get(strKey) ?? {
        strKey,
        strComponent: dicLine.strComponentName || dicLine.strComponentCode || "Salary Component",
        strSection,
        intOrder: intSectionBase + Number(dicLine.intDisplayOrder ?? 999_999),
        dicAmounts: {},
      };
      addAmount(dicExisting.dicAmounts, strMonthKey, getNumber(dicLine.decAmount));
      mapLines.set(strKey, dicExisting);
    });
  });

  const lstRows = Array.from(mapLines.values())
    .filter((dicLine) => lstMonths.some((dicMonth) => getNumber(dicLine.dicAmounts[dicMonth.strKey]) !== 0))
    .sort((dicLeft, dicRight) => dicLeft.intOrder - dicRight.intOrder || dicLeft.strComponent.localeCompare(dicRight.strComponent));

  const intFirstDeductionIndex = lstRows.findIndex((dicLine) => dicLine.strSection === "deductions");
  const intFirstEmployerIndex = lstRows.findIndex((dicLine) => dicLine.strSection === "employer");
  const dicGrossRow: SalaryStatementLine = { strKey: "summary:gross", strComponent: "Gross Pay", strSection: "summary", intOrder: 20, dicAmounts: dicGross, blnSummary: true };
  const dicDeductionRow: SalaryStatementLine = { strKey: "summary:deduction", strComponent: "Gross Deduction", strSection: "summary", intOrder: 40, dicAmounts: dicDeduction, blnSummary: true };
  const dicNetRow: SalaryStatementLine = { strKey: "summary:net", strComponent: "Net Pay", strSection: "summary", intOrder: 45, dicAmounts: dicNet, blnSummary: true };

  const lstWithSummaries = [...lstRows];
  lstWithSummaries.splice(intFirstDeductionIndex === -1 ? lstWithSummaries.length : intFirstDeductionIndex, 0, dicGrossRow);
  const intDeductionInsertIndex = intFirstEmployerIndex === -1 ? lstWithSummaries.length : lstWithSummaries.findIndex((dicLine) => dicLine.strSection === "employer");
  lstWithSummaries.splice(deduplicateIndex(intDeductionInsertIndex, lstWithSummaries.length), 0, dicDeductionRow, dicNetRow);
  return lstWithSummaries;
}

function deduplicateIndex(intIndex: number, intFallback: number) {
  return intIndex < 0 ? intFallback : intIndex;
}

function getRowTotal(dicLine: SalaryStatementLine, lstMonths: MonthColumn[]) {
  return lstMonths.reduce((decTotal, dicMonth) => decTotal + getNumber(dicLine.dicAmounts[dicMonth.strKey]), 0);
}

function printReport(strHtml: string) {
  const objWindow = window.open("", "_blank", "width=1280,height=800");
  if (!objWindow) return;
  objWindow.document.write(strHtml);
  objWindow.document.close();
  objWindow.focus();
  objWindow.print();
}

type StatementMeta = {
  strEmployeeCode: string;
  strEmployeeName: string;
  strDepartment: string;
  strLocation: string;
  strDesignation: string;
  strFinancialYear: string;
  intYearEnd: number;
};

const dicTableSx = {
  borderCollapse: "collapse",
  width: "100%",
  tableLayout: "fixed",
  "& th, & td": { border: "1px solid #6b7280", fontSize: 11.5, p: "3px 4px", lineHeight: 1.25, overflowWrap: "anywhere" },
  "& th": { fontWeight: 700, background: "#f3f4f6" },
  "& td:not(:first-of-type)": { textAlign: "right", whiteSpace: "nowrap" },
} as const;

function StatementHeader({ objMeta }: { objMeta: StatementMeta }) {
  const lstFields: Array<[string, string]> = [
    ["Employee ID", objMeta.strEmployeeCode],
    ["Department", objMeta.strDepartment],
    ["Name", objMeta.strEmployeeName],
    ["Location", objMeta.strLocation],
    ["Designation", objMeta.strDesignation],
    ["Financial Year", objMeta.strFinancialYear],
  ];
  return (
    <Box sx={{ border: "1px solid #4b5563", borderBottom: 0 }}>
      <Box sx={{ fontSize: 20, fontWeight: 800, textAlign: "center", pt: 1 }}>Salary Statement</Box>
      <Box sx={{ fontSize: 14, fontWeight: 700, textAlign: "center", py: 1 }}>YTD Salary Statement as on March {objMeta.intYearEnd}</Box>
      <Box sx={{ borderTop: "1px solid #6b7280", display: "grid", gridTemplateColumns: "1fr 1fr", fontSize: 12 }}>
        {lstFields.map(([strLabel, strValue]) => (
          <Box key={strLabel} sx={{ p: "4px 8px", display: "flex", gap: 1 }}>
            <Box component="b" sx={{ minWidth: 120 }}>{strLabel}</Box>
            <span>{strValue || "-"}</span>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function StatementTable({ lstLines, lstMonths }: { lstLines: SalaryStatementLine[]; lstMonths: MonthColumn[] }) {
  return (
    <Box component="table" sx={dicTableSx}>
      <colgroup>
        <col style={{ width: "19%" }} />
        {lstMonths.map((dicMonth) => <col key={dicMonth.strKey} />)}
        <col style={{ width: "7.5%" }} />
      </colgroup>
      <thead>
        <tr>
          <th>Component</th>
          {lstMonths.map((dicMonth) => <th key={dicMonth.strKey}>{dicMonth.strLabel}</th>)}
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
        {lstLines.map((dicLine) => (
          <tr key={dicLine.strKey} style={dicLine.blnSummary ? { background: "#c9c9c9", fontWeight: 700 } : undefined}>
            <td>{dicLine.strComponent}</td>
            {lstMonths.map((dicMonth) => <td key={dicMonth.strKey}>{formatAmount(getNumber(dicLine.dicAmounts[dicMonth.strKey]))}</td>)}
            <td>{formatAmount(getRowTotal(dicLine, lstMonths))}</td>
          </tr>
        ))}
      </tbody>
    </Box>
  );
}

/** Splits the statement into A4 landscape pages: the employee header on page 1, the column header on every page, "Page x of y" below. */
function useSalaryStatementPages(objMeta: StatementMeta | null, lstLines: SalaryStatementLine[], lstMonths: MonthColumn[]) {
  const objMeasureRef = useRef<HTMLDivElement>(null);
  const [objPagination, setObjPagination] = useState<{ lstLines: SalaryStatementLine[]; lstPages: number[][] }>();

  useLayoutEffect(() => {
    const objRoot = objMeasureRef.current;
    const objTable = objRoot?.querySelector("table");
    if (!objMeta || !lstLines.length || !objRoot || !objTable) return;
    const decHeaderHeight = (objRoot.querySelector("[data-part='header']") as HTMLElement | null)?.getBoundingClientRect().height ?? 0;
    const decTheadHeight = objTable.tHead?.getBoundingClientRect().height ?? 0;
    const lstRowHeights = Array.from(objTable.tBodies[0]?.rows ?? [], (objRow) => objRow.getBoundingClientRect().height);
    const decCapacity = intPageHeight - intPagePadding * 2 - intFooterSpace;
    const lstPages: number[][] = [];
    let lstCurrent: number[] = [];
    let decUsed = decHeaderHeight + decTheadHeight;
    lstRowHeights.forEach((decRowHeight, intIndex) => {
      if (lstCurrent.length && decUsed + decRowHeight > decCapacity) {
        lstPages.push(lstCurrent);
        lstCurrent = [];
        decUsed = decTheadHeight;
      }
      lstCurrent.push(intIndex);
      decUsed += decRowHeight;
    });
    lstPages.push(lstCurrent);
    setObjPagination({ lstLines, lstPages });
  }, [objMeta, lstLines, lstMonths]);

  const lstPageRows = objMeta && objPagination && objPagination.lstLines === lstLines ? objPagination.lstPages : [];
  const lstPages = objMeta ? lstPageRows.map((lstIndexes, intPage) => (
    <Box key={intPage} sx={{ boxSizing: "border-box", display: "flex", flexDirection: "column", minHeight: intPageHeight, p: `${intPagePadding}px`, background: "#fff", color: "#111827", fontFamily: "Arial, sans-serif" }}>
      {intPage === 0 ? <StatementHeader objMeta={objMeta} /> : null}
      <StatementTable lstLines={lstIndexes.map((intIndex) => lstLines[intIndex])} lstMonths={lstMonths} />
      <Box sx={{ borderTop: "1px solid #c7d5e6", pt: "6px", mt: "auto", textAlign: "center", fontSize: 11 }}>Page {intPage + 1} of {lstPageRows.length}</Box>
    </Box>
  )) : [];

  const objMeasurement = objMeta && lstLines.length ? (
    <Box ref={objMeasureRef} aria-hidden="true"
      sx={{ position: "fixed", inset: "0 auto auto 0", visibility: "hidden", pointerEvents: "none", width: intPageWidth - intPagePadding * 2, fontFamily: "Arial, sans-serif" }}>
      <div data-part="header"><StatementHeader objMeta={objMeta} /></div>
      <StatementTable lstLines={lstLines} lstMonths={lstMonths} />
    </Box>
  ) : null;

  return { lstPages, objMeasurement };
}

export default function SalaryStatementReportPage() {
  const { blnLoading: blnRightsLoading, canDoAny, canViewAny } = useModuleActionAccess([
    "REPORTS",
    "SALARY_STATEMENT",
    "SALARY_REGISTER",
    "REPORT_SALARY_REGISTER",
    "PAYROLL_RESULTS",
    "PAYROLL_RESULT",
  ]);
  const blnCanView = canViewAny() || canDoAny("view") || canDoAny("list");
  const blnCanExport = canDoAny("export");
  const [lstEmployees, setLstEmployees] = useState<EmployeeListRecord[]>([]);
  const [lstDetails, setLstDetails] = useState<PayrollResultDetailRecord[]>([]);
  const [blnLoadingMasters, setBlnLoadingMasters] = useState(true);
  const [blnLoadingReport, setBlnLoadingReport] = useState(false);
  const [strError, setStrError] = useState("");
  const [blnShowRequired, setBlnShowRequired] = useState(false);
  const [dicSearch, setDicSearch] = useState<SearchForm>({
    intEmployeeID: "",
    intFinancialYearStart: getCurrentFinancialYearStart(),
  });
  // What the shown document was generated for (the filters can change after Search).
  const [dicShown, setDicShown] = useState<SearchForm | null>(null);

  // The financial-year choices come from a light lookup of payroll months; the employee's results
  // load only on Search.
  const { dicFilterOptions, strLookupError, setStrLookupError } = usePayrollReportFilterOptions(blnCanView);
  const [blnFinancialYearDefaulted, setBlnFinancialYearDefaulted] = useState(false);

  useEffect(() => {
    if (!blnCanView) return;
    let blnActive = true;
    setBlnLoadingMasters(true);
    employeeService.getEmployees()
      .then((lstEmployeeRows) => {
        if (!blnActive) return;
        setLstEmployees(lstEmployeeRows.filter((dicEmployee) => !dicEmployee.blnIsPartialSave));
      })
      .catch((objError) => setStrError(objError instanceof Error ? objError.message : "Unable to load salary statement filters."))
      .finally(() => {
        if (blnActive) setBlnLoadingMasters(false);
      });
    return () => {
      blnActive = false;
    };
  }, [blnCanView]);

  const lstResultFinancialYears = useMemo(
    () => dicFilterOptions.lstMonths
      .map((strMonth) => getFinancialYearStart(`${strMonth}-01`))
      .filter((intYear): intYear is number => intYear !== null),
    [dicFilterOptions.lstMonths],
  );

  useEffect(() => {
    // Default once to the latest financial year that has payroll results.
    if (blnFinancialYearDefaulted || !lstResultFinancialYears.length) return;
    setBlnFinancialYearDefaulted(true);
    setDicSearch((dicPrevious) => ({ ...dicPrevious, intFinancialYearStart: Math.max(...lstResultFinancialYears) }));
  }, [blnFinancialYearDefaulted, lstResultFinancialYears]);

  const mapEmployeeByID = useMemo(() => new Map(lstEmployees.map((dicEmployee) => [dicEmployee.intID, dicEmployee])), [lstEmployees]);
  const lstFinancialYears = useMemo(() => {
    const lstYears = getUniqueOptions([
      ...lstResultFinancialYears.map(String),
      String(getCurrentFinancialYearStart()),
    ]).map(Number).filter(Boolean);
    return lstYears.sort((intLeft, intRight) => intRight - intLeft);
  }, [lstResultFinancialYears]);
  const dicSelectedEmployee = dicSearch.intEmployeeID ? mapEmployeeByID.get(dicSearch.intEmployeeID) : null;

  const intShownYear = dicShown?.intFinancialYearStart ?? dicSearch.intFinancialYearStart;
  const lstMonths = useMemo(() => buildMonthColumns(intShownYear), [intShownYear]);
  const lstStatementLines = useMemo(() => buildSalaryStatementLines(lstDetails, lstMonths), [lstDetails, lstMonths]);
  const dicShownEmployee = dicShown?.intEmployeeID ? mapEmployeeByID.get(dicShown.intEmployeeID) : null;
  const strFinancialYearLabel = `${intShownYear}-${String(intShownYear + 1).slice(-2)}`;
  const objMeta = useMemo<StatementMeta | null>(() => (dicShown && lstDetails.length ? {
    strEmployeeCode: dicShownEmployee?.strEmployeeCode ?? "-",
    strEmployeeName: dicShownEmployee?.strFullName ?? "-",
    strDepartment: dicShownEmployee?.strDepartmentName ?? "-",
    strLocation: dicShownEmployee?.strLocationName ?? "-",
    strDesignation: dicShownEmployee?.strDesignationName ?? "-",
    strFinancialYear: strFinancialYearLabel,
    intYearEnd: intShownYear + 1,
  } : null), [dicShown, dicShownEmployee, lstDetails.length, strFinancialYearLabel, intShownYear]);
  const { lstPages, objMeasurement } = useSalaryStatementPages(objMeta, lstStatementLines, lstMonths);
  // Filters edited after the statement was generated: the shown statement is marked out of date.
  const blnFiltersChanged = useReportFiltersChanged(dicSearch, dicShown, Boolean(dicShown) && !blnLoadingReport);

  async function loadEmployeePayrollRows(dicCriteria: SearchForm): Promise<PayrollResultListRecord[]> {
    // Server-side: only this employee's results for the 12 months of the selected financial year.
    const strEmployeeCode = mapEmployeeByID.get(Number(dicCriteria.intEmployeeID))?.strEmployeeCode ?? "";
    const lstRows = await payrollReportService.getPayrollRegisterRows({
      strSearchEmployee: strEmployeeCode,
      strPayrollMonth: buildMonthColumns(dicCriteria.intFinancialYearStart).map((dicMonth) => dicMonth.strKey).join(","),
    });
    return lstRows.filter((dicRow) =>
      dicRow.intEmployeeID === dicCriteria.intEmployeeID
      && getFinancialYearStart(dicRow.dtPayrollMonth) === dicCriteria.intFinancialYearStart);
  }

  async function loadReport() {
    if (blnLoadingReport) return;
    setStrError("");
    setLstDetails([]);
    setDicShown(null);
    // Search stays clickable; a missing employee is flagged on the field (as on the CTC Statement).
    if (!dicSearch.intEmployeeID) {
      setBlnShowRequired(true);
      return;
    }
    const dicCriteria = { ...dicSearch };
    setBlnLoadingReport(true);
    try {
      const lstRows = await loadEmployeePayrollRows(dicCriteria);
      if (!lstRows.length) {
        setStrError("No payroll results found for the selected employee and financial year.");
        return;
      }
      const lstDetailRows = await Promise.all(lstRows.map((dicRow) => payrollResultService.getPayrollResultById(dicRow.strRecordUUID)));
      setDicShown(dicCriteria);
      setLstDetails(lstDetailRows);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load Salary statement.");
    } finally {
      setBlnLoadingReport(false);
    }
  }

  function resetResult() {
    setLstDetails([]);
    setDicShown(null);
    setStrError("");
  }

  function clearFilters() {
    setDicSearch({ intEmployeeID: "", intFinancialYearStart: lstFinancialYears[0] ?? getCurrentFinancialYearStart() });
    setBlnShowRequired(false);
    resetResult();
  }

  const strReportMarkup = useMemo(() => {
    if (!objMeta) return "";
    const strRows = lstStatementLines.map((dicLine) => `
      <tr class="${dicLine.blnSummary ? "summary" : ""}">
        <td>${escapeHtml(dicLine.strComponent)}</td>
        ${lstMonths.map((dicMonth) => `<td>${formatAmount(getNumber(dicLine.dicAmounts[dicMonth.strKey]))}</td>`).join("")}
        <td>${formatAmount(getRowTotal(dicLine, lstMonths))}</td>
      </tr>
    `).join("");
    return `
      <html>
        <head>
          <title>Salary Statement - ${escapeHtml(objMeta.strEmployeeCode)} - ${escapeHtml(objMeta.strFinancialYear)}</title>
          <style>
            @page { size: A4 landscape; margin: 8mm; }
            body { font-family: Arial, sans-serif; margin: 0; color: #111827; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .head { border: 1px solid #4b5563; border-bottom: 0; }
            h1 { font-size: 20px; text-align: center; margin: 8px 0 6px; }
            h2 { font-size: 14px; text-align: center; margin: 0 0 8px; }
            .meta { display: grid; grid-template-columns: 1fr 1fr; border-top: 1px solid #6b7280; font-size: 12px; }
            .meta div { padding: 4px 8px; }
            .meta b { display: inline-block; min-width: 120px; }
            table { width: 100%; border-collapse: collapse; font-size: 11px; table-layout: fixed; }
            thead { display: table-header-group; }
            tr { page-break-inside: avoid; }
            th, td { border: 1px solid #6b7280; padding: 3px 4px; overflow-wrap: anywhere; }
            th { text-align: center; background: #f3f4f6; }
            td:not(:first-child) { text-align: right; white-space: nowrap; }
            col.component { width: 19%; } col.total { width: 7.5%; }
            .summary { background: #c9c9c9; font-weight: 700; }
          </style>
        </head>
        <body>
          <div class="head">
            <h1>Salary Statement</h1>
            <h2>YTD Salary Statement as on March ${objMeta.intYearEnd}</h2>
            <div class="meta">
              <div><b>Employee ID</b>${escapeHtml(objMeta.strEmployeeCode)}</div>
              <div><b>Department</b>${escapeHtml(objMeta.strDepartment)}</div>
              <div><b>Name</b>${escapeHtml(objMeta.strEmployeeName)}</div>
              <div><b>Location</b>${escapeHtml(objMeta.strLocation)}</div>
              <div><b>Designation</b>${escapeHtml(objMeta.strDesignation)}</div>
              <div><b>Financial Year</b>${escapeHtml(objMeta.strFinancialYear)}</div>
            </div>
          </div>
          <table>
            <colgroup><col class="component" />${lstMonths.map(() => "<col />").join("")}<col class="total" /></colgroup>
            <thead><tr><th>Component</th>${lstMonths.map((dicMonth) => `<th>${dicMonth.strLabel}</th>`).join("")}<th>Total</th></tr></thead>
            <tbody>${strRows}</tbody>
          </table>
        </body>
      </html>
    `;
  }, [objMeta, lstMonths, lstStatementLines]);

  if (blnRightsLoading || blnLoadingMasters) {
    return <BlockingLoader blnOpen strLabel="Loading salary statement..." />;
  }

  const blnNoResults = strError.startsWith("No payroll results");
  return (
    <>
      {blnCanView && objMeasurement}
      <ReportViewerFramework
        mode="formatted"
        title="Salary Statement"
        busy={blnLoadingReport}
        filtersChanged={blnFiltersChanged}
        notices={
          <PageNotices
            strControlId="reports.salary-statement.notices"
            lstNotices={[
              !blnCanView && !strError ? { strKey: "rights", strSeverity: "warning", objMessage: "Salary statement view access is not available for your user group." } : null,
              { strKey: "lookup-error", strSeverity: "error", objMessage: strLookupError, fnDismiss: () => setStrLookupError("") },
            ]}
          />
        }
        status={blnLoadingReport ? { state: "loading" } : strError
          ? (blnNoResults ? { state: "empty", detail: strError } : { state: "error", detail: strError, retry: () => void loadReport() })
          : undefined}
        parameters={
          <Box component="form" className={screen.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}
            onSubmit={(objEvent) => { objEvent.preventDefault(); void loadReport(); }}>
            <Box className={styles.reportSearchPanelRow}>
              <Box className={styles.reportSearchField} sx={{ flex: "1 1 320px", minWidth: 260 }}>
                <Autocomplete
                  options={lstEmployees}
                  value={dicSelectedEmployee ?? null}
                  size="small"
                  openOnFocus
                  autoHighlight
                  getOptionLabel={(dicEmployee) => `${dicEmployee.strEmployeeCode} - ${dicEmployee.strFullName}`}
                  isOptionEqualToValue={(objA, objB) => objA.intID === objB.intID}
                  disabled={blnLoadingReport || !blnCanView}
                  noOptionsText={lstEmployees.length ? "No matching employees." : "No employees available."}
                  onChange={(_, dicEmployee) => {
                    setStrError("");
                    if (dicEmployee) setBlnShowRequired(false);
                    setDicSearch((dicPrevious) => ({ ...dicPrevious, intEmployeeID: dicEmployee?.intID ?? "" }));
                  }}
                  renderInput={(objParams) => <TextField {...objParams} className="app-mui-text-field" size="small" InputLabelProps={{ shrink: true }} label="Employee" required
                    error={blnShowRequired && !dicSelectedEmployee} helperText={blnShowRequired && !dicSelectedEmployee ? "Select an employee" : undefined}
                    placeholder="Search employee..." data-controlid="reports.salary-statement.employee.input"
                    InputProps={{ ...objParams.InputProps, startAdornment: (<><SearchRoundedIcon fontSize="small" sx={{ color: "action.active", ml: 0.5, mr: -0.5 }} />{objParams.InputProps.startAdornment}</>) }} />}
                />
              </Box>
              <Box className={styles.reportSearchField} sx={{ flex: "0 1 230px", minWidth: 190 }}>
                <TextField className="app-mui-text-field" select size="small" label="Financial Year" required value={dicSearch.intFinancialYearStart} disabled={blnLoadingReport || !blnCanView}
                  onChange={(objEvent) => { setStrError(""); setDicSearch((dicPrevious) => ({ ...dicPrevious, intFinancialYearStart: Number(objEvent.target.value) })); }}
                  fullWidth InputLabelProps={{ shrink: true }} inputProps={{ "data-controlid": "reports.salary-statement.financial-year.select" }}>
                  {lstFinancialYears.map((intYear) => <MenuItem key={intYear} value={intYear}>{intYear}-{String(intYear + 1).slice(-2)}</MenuItem>)}
                </TextField>
              </Box>
              <Box className={styles.searchActions} sx={{ flex: "0 0 auto", ml: "auto" }}>
                <Button type="submit" className={screen.primaryButton} startIcon={<SearchRoundedIcon />} disabled={blnLoadingReport || !blnCanView} sx={{ minHeight: "30px !important", px: "8px !important", whiteSpace: "nowrap" }} data-controlid="reports.salary-statement.search.button">Generate</Button>
                <Button className={screen.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnLoadingReport} sx={{ minHeight: "30px !important", px: "8px !important", whiteSpace: "nowrap" }} data-controlid="reports.salary-statement.clear.button">Clear</Button>
              </Box>
            </Box>
          </Box>
        }
        document={blnCanView && objMeta && lstPages.length ? {
          id: `${dicShown?.intEmployeeID}-${strFinancialYearLabel}`,
          width: intPageWidth, height: intPageHeight,
          context: `${objMeta.strEmployeeCode} - ${objMeta.strEmployeeName} · FY ${objMeta.strFinancialYear}`,
          pages: lstPages,
        } : undefined}
        canPrint={blnCanExport}
        onPrint={() => printReport(strReportMarkup)}
        exports={blnCanExport ? [
          { label: "PDF (.pdf)", description: "Save from the print dialog", format: "pdf", run: () => printReport(strReportMarkup) },
        ] : undefined}
      />
    </>
  );
}
