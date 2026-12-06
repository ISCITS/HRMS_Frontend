"use client";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button } from "@mui/material";
import { useMemo, useState, type ReactNode } from "react";

import RegisterViewer, { type RegisterViewerColumn } from "./RegisterViewer";
import PageNotices from "@/Common/components/PageNotices";
import { PayrollReportActions, PayrollReportFilters, PayrollReportLayout } from "./PayrollReportLayout";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { ReportMoreFilters, SingleSelectFilter } from "@/features/reports/components/ReportFilterUi";
import {
  hasPayrollReportCriteria,
  usePayrollReportFilterOptions,
} from "@/features/reports/hooks/usePayrollReportFilterOptions";
import { payrollReportService } from "@/features/reports/services/payrollReportService";
import type { VariablePayRegisterRow } from "@/features/payroll/types";

const strVariablePayCriteriaMessage = "Select an employee, payroll month, run or variable pay type, then search.";

type SearchForm = {
  strSearchEmployee: string;
  strSearchRun: string;
  strStatus: string;
  strPayrollMonth: string;
  strVariablePayType: string;
  strAllocationEntity: string;
};

const dicEmptySearch: SearchForm = {
  strSearchEmployee: "",
  strSearchRun: "",
  strStatus: "All",
  strPayrollMonth: "",
  strVariablePayType: "",
  strAllocationEntity: "",
};
const lstRowsPerPageOptions = [10, 20, 50];
const lstColumnGroups = ["Employee Information", "Variable Pay", "Allocation Entities", "Payroll Summary"];
type MoreFiltersForm = Pick<SearchForm, "strVariablePayType" | "strAllocationEntity">;
const dicEmptyMoreFilters: MoreFiltersForm = { strVariablePayType: "", strAllocationEntity: "" };

type VariablePayRegisterLabels = {
  strEmployeeCode: string;
  strEmployeeName: string;
  strVariablePayType: string;
  strComponent: string;
  strPayrollPeriod: string;
  strInputAmount: string;
  strApprovedAmount: string;
  strFinalAmount: string;
  strTransactionStatus: string;
  strTaxRegime: string;
  strGrossEarnings: string;
  strTaxDeducted: string;
  strNetPay: string;
  strRunStatus: string;
  strTotal: string;
  strReportTitle: string;
};

type LabelFn = (strKey: string, strFallback?: string) => string;

const INT_ENTITY_COLUMN_WIDTH = 140;

function buildVariablePayRegisterLabels(t: LabelFn): VariablePayRegisterLabels {
  return {
    strEmployeeCode: t("employee_code", "Employee Code"),
    strEmployeeName: t("employee_name", "Employee Name"),
    strVariablePayType: t("variable_pay_type", "Variable Pay Type"),
    strComponent: t("component", "Component"),
    strPayrollPeriod: t("payroll_period", "Payroll Period"),
    strInputAmount: t("input_amount", "Input Amount"),
    strApprovedAmount: t("approved_amount", "Approved Amount"),
    strFinalAmount: t("final_amount", "Final Amount"),
    strTransactionStatus: t("transaction_status", "Transaction Status"),
    strTaxRegime: t("tax_regime", "Tax Regime"),
    strGrossEarnings: t("gross_earnings", "Gross Earnings"),
    strTaxDeducted: t("tax_deducted", "Tax Deducted"),
    strNetPay: t("net_pay", "Net Pay"),
    strRunStatus: t("run_status", "Run Status"),
    strTotal: t("grand_total", "Grand Total"),
    strReportTitle: t("variable_pay_register", "Variable Pay Register"),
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

/** Allocation entities (e.g. RPL / AZAD) present in the rows, in entity display order - one
 * register column each, showing how much of the paid incentive belongs to that entity. */
function getEntityColumnNames(lstRows: VariablePayRegisterRow[]): string[] {
  const dicOrderByName = new Map<string, number>();
  lstRows.forEach((dicRow) => (dicRow.lstEntityBreakup ?? []).forEach((dicEntity) => {
    const intOrder = dicOrderByName.get(dicEntity.strEntityName);
    if (intOrder === undefined || dicEntity.intDisplayOrder < intOrder) {
      dicOrderByName.set(dicEntity.strEntityName, dicEntity.intDisplayOrder);
    }
  }));
  return [...dicOrderByName.entries()]
    .sort(([strNameA, intOrderA], [strNameB, intOrderB]) => intOrderA - intOrderB || strNameA.localeCompare(strNameB))
    .map(([strName]) => strName);
}

function getEntityAmount(dicRow: VariablePayRegisterRow, strEntityName: string): number {
  return (dicRow.lstEntityBreakup ?? [])
    .filter((dicEntity) => dicEntity.strEntityName === strEntityName)
    .reduce((decTotal, dicEntity) => decTotal + (dicEntity.decAmount || 0), 0);
}

function downloadCsv(strFileName: string, lstRows: VariablePayRegisterRow[], dicLabels: VariablePayRegisterLabels) {
  const lstEntityNames = getEntityColumnNames(lstRows);
  const lstHeaders = [
    dicLabels.strEmployeeCode,
    dicLabels.strEmployeeName,
    dicLabels.strVariablePayType,
    dicLabels.strComponent,
    dicLabels.strPayrollPeriod,
    dicLabels.strInputAmount,
    dicLabels.strApprovedAmount,
    dicLabels.strFinalAmount,
    ...lstEntityNames,
    dicLabels.strTransactionStatus,
    dicLabels.strTaxRegime,
    dicLabels.strGrossEarnings,
    dicLabels.strTaxDeducted,
    dicLabels.strNetPay,
    dicLabels.strRunStatus,
  ];
  const lstLines = [
    lstHeaders.join(","),
    ...lstRows.map((dicRow) =>
      [
        dicRow.strEmployeeCode,
        dicRow.strEmployeeName,
        dicRow.strVariablePayTypeName,
        dicRow.strComponentName,
        dicRow.dtPayrollMonth ?? "",
        dicRow.decInputAmount ?? 0,
        dicRow.decApprovedAmount ?? 0,
        dicRow.decFinalAmount ?? 0,
        ...lstEntityNames.map((strEntityName) => getEntityAmount(dicRow, strEntityName)),
        dicRow.strTransactionStatus,
        dicRow.strRegimeUsed ?? "",
        dicRow.decGrossEarningsAmount ?? 0,
        dicRow.decTaxTotal ?? 0,
        dicRow.decNetPayAmount ?? 0,
        dicRow.strPayrollRunStatus,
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

function exportPdf(strTitle: string, lstRows: VariablePayRegisterRow[], dicLabels: VariablePayRegisterLabels) {
  const objWindow = window.open("", "_blank", "width=1280,height=800");
  if (!objWindow) {
    return;
  }
  const lstEntityNames = getEntityColumnNames(lstRows);
  const strRows = lstRows.map((dicRow) => `
    <tr>
      <td>${dicRow.strEmployeeCode}</td>
      <td>${dicRow.strEmployeeName}</td>
      <td>${dicRow.strVariablePayTypeName}</td>
      <td>${dicRow.strComponentName}</td>
      <td>${formatMonth(dicRow.dtPayrollMonth)}</td>
      <td>${formatCurrency(dicRow.decInputAmount)}</td>
      <td>${formatCurrency(dicRow.decApprovedAmount)}</td>
      <td>${formatCurrency(dicRow.decFinalAmount)}</td>
      ${lstEntityNames.map((strEntityName) => `<td>${formatCurrency(getEntityAmount(dicRow, strEntityName))}</td>`).join("")}
      <td>${dicRow.strTransactionStatus}</td>
      <td>${dicRow.strRegimeUsed ?? "-"}</td>
      <td>${formatCurrency(dicRow.decGrossEarningsAmount)}</td>
      <td>${formatCurrency(dicRow.decTaxTotal)}</td>
      <td>${formatCurrency(dicRow.decNetPayAmount)}</td>
      <td>${dicRow.strPayrollRunStatus}</td>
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
              <th>${dicLabels.strVariablePayType}</th>
              <th>${dicLabels.strComponent}</th>
              <th>${dicLabels.strPayrollPeriod}</th>
              <th>${dicLabels.strInputAmount}</th>
              <th>${dicLabels.strApprovedAmount}</th>
              <th>${dicLabels.strFinalAmount}</th>
              ${lstEntityNames.map((strEntityName) => `<th>${strEntityName}</th>`).join("")}
              <th>${dicLabels.strTransactionStatus}</th>
              <th>${dicLabels.strTaxRegime}</th>
              <th>${dicLabels.strGrossEarnings}</th>
              <th>${dicLabels.strTaxDeducted}</th>
              <th>${dicLabels.strNetPay}</th>
              <th>${dicLabels.strRunStatus}</th>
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

export default function VariablePayRegisterReportPage() {
  const { t } = useModuleLabels("reports");
  const dicLabels = useMemo(() => buildVariablePayRegisterLabels(t), [t]);
  const { blnLoading: blnRightsLoading, canDoAny, canViewAny } = useModuleActionAccess([
    "REPORTS",
    "VARIABLE_PAY_REGISTER",
    "REPORT_VARIABLE_PAY_REGISTER",
    "PAYROLL_RESULTS",
    "PAYROLL_RESULT",
  ]);
  const [lstRows, setLstRows] = useState<VariablePayRegisterRow[]>([]);
  const [blnLoading, setBlnLoading] = useState(false);
  const [dicMoreFiltersDraft, setDicMoreFiltersDraft] = useState<MoreFiltersForm>(dicEmptyMoreFilters);
  const [strError, setStrError] = useState("");
  const [dicSearchDraft, setDicSearchDraft] = useState<SearchForm>(dicEmptySearch);
  const [dicAppliedSearch, setDicAppliedSearch] = useState<SearchForm>(dicEmptySearch);
  const blnCanView = canViewAny() || canDoAny("view") || canDoAny("list");
  const blnPageLoading = blnRightsLoading || blnLoading;

  // Search-first: nothing loads on open; dropdowns come from a light lookup (Variable Pay runs only).
  const { dicFilterOptions, getRunOptions, strLookupError, setStrLookupError } = usePayrollReportFilterOptions(blnCanView, true);
  const [blnHasSearched, setBlnHasSearched] = useState(false);
  const [blnShowCriteriaHint, setBlnShowCriteriaHint] = useState(false);
  const hasCriteria = (objFilters: SearchForm) =>
    hasPayrollReportCriteria(objFilters) || Boolean(objFilters.strVariablePayType.trim());

  async function loadRows(objFilters: SearchForm) {
    if (!hasCriteria(objFilters)) {
      setLstRows([]);
      setBlnHasSearched(false);
      return;
    }
    setDicAppliedSearch(objFilters);
    setBlnShowCriteriaHint(false);
    setBlnLoading(true);
    setStrError("");
    try {
      setLstRows(await payrollReportService.getVariablePayRegisterRows(objFilters));
      setBlnHasSearched(true);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load Variable Pay register.");
    } finally {
      setBlnLoading(false);
    }
  }

  const lstEntityNames = useMemo(() => getEntityColumnNames(lstRows), [lstRows]);
  const lstEntityTotals = useMemo(
    () => lstEntityNames.map((strEntityName) => lstRows.reduce((decTotal, dicRow) => decTotal + getEntityAmount(dicRow, strEntityName), 0)),
    [lstEntityNames, lstRows],
  );
  const dicTotals = useMemo(() => lstRows.reduce(
    (dicAccumulator, dicRow) => ({
      decInput: dicAccumulator.decInput + (dicRow.decInputAmount || 0),
      decApproved: dicAccumulator.decApproved + (dicRow.decApprovedAmount || 0),
      decFinal: dicAccumulator.decFinal + (dicRow.decFinalAmount || 0),
      decGross: dicAccumulator.decGross + (dicRow.decGrossEarningsAmount || 0),
      decTax: dicAccumulator.decTax + (dicRow.decTaxTotal || 0),
      decNet: dicAccumulator.decNet + (dicRow.decNetPayAmount || 0),
    }),
    { decInput: 0, decApproved: 0, decFinal: 0, decGross: 0, decTax: 0, decNet: 0 },
  ), [lstRows]);

  function applyFilters(dicFilters: SearchForm) {
    setDicSearchDraft(dicFilters);
    if (!hasCriteria(dicFilters)) {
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

  function valueColumn(
    strGroup: string,
    strKey: string,
    strLabel: string,
    intScreenWidth: number,
    fnCell: (row: VariablePayRegisterRow) => ReactNode,
    fnSort: (row: VariablePayRegisterRow) => unknown = fnCell,
  ): RegisterViewerColumn<VariablePayRegisterRow> {
    return { strGroup, strKey, strLabel, intScreenWidth, fnCell, fnSort };
  }

  function amountColumn(
    strGroup: string,
    strKey: string,
    strLabel: string,
    intScreenWidth: number,
    fnAmount: (row: VariablePayRegisterRow) => number,
    decTotal: number,
  ): RegisterViewerColumn<VariablePayRegisterRow> {
    return {
      ...valueColumn(strGroup, strKey, strLabel, intScreenWidth, (row) => formatCurrency(fnAmount(row)), fnAmount),
      strAlign: "right",
      objTotal: formatCurrency(decTotal),
    };
  }

  const [strIdentity, strVariablePay, strEntities, strSummary] = lstColumnGroups;
  const lstTableColumns: RegisterViewerColumn<VariablePayRegisterRow>[] = [
    valueColumn(strIdentity, "strEmployeeName", dicLabels.strEmployeeName, 200, (row) => row.strEmployeeName),
    valueColumn(strIdentity, "strEmployeeCode", dicLabels.strEmployeeCode, 150, (row) => row.strEmployeeCode),
    valueColumn(strVariablePay, "strVariablePayTypeName", dicLabels.strVariablePayType, 160, (row) => row.strVariablePayTypeName || "-"),
    valueColumn(strVariablePay, "strComponentName", dicLabels.strComponent, 160, (row) => row.strComponentName || "-"),
    valueColumn(strVariablePay, "strPayrollPeriod", dicLabels.strPayrollPeriod, 140, (row) => formatMonth(row.dtPayrollMonth), (row) => row.dtPayrollMonth ? new Date(row.dtPayrollMonth).getTime() : 0),
    amountColumn(strVariablePay, "decInputAmount", dicLabels.strInputAmount, 150, (row) => row.decInputAmount ?? 0, dicTotals.decInput),
    amountColumn(strVariablePay, "decApprovedAmount", dicLabels.strApprovedAmount, 160, (row) => row.decApprovedAmount ?? 0, dicTotals.decApproved),
    amountColumn(strVariablePay, "decFinalAmount", dicLabels.strFinalAmount, 150, (row) => row.decFinalAmount ?? 0, dicTotals.decFinal),
    ...lstEntityNames.map((name, index) => amountColumn(strEntities, `entity:${name}`, name, INT_ENTITY_COLUMN_WIDTH, (row) => getEntityAmount(row, name), lstEntityTotals[index])),
    valueColumn(strSummary, "strTransactionStatus", dicLabels.strTransactionStatus, 150, (row) => row.strTransactionStatus),
    valueColumn(strSummary, "strRegimeUsed", dicLabels.strTaxRegime, 130, (row) => row.strRegimeUsed || "-"),
    amountColumn(strSummary, "decGrossEarningsAmount", dicLabels.strGrossEarnings, 150, (row) => row.decGrossEarningsAmount ?? 0, dicTotals.decGross),
    amountColumn(strSummary, "decTaxTotal", dicLabels.strTaxDeducted, 140, (row) => row.decTaxTotal ?? 0, dicTotals.decTax),
    amountColumn(strSummary, "decNetPayAmount", dicLabels.strNetPay, 140, (row) => row.decNetPayAmount ?? 0, dicTotals.decNet),
    valueColumn(strSummary, "strPayrollRunStatus", dicLabels.strRunStatus, 130, (row) => row.strPayrollRunStatus),
  ];

  return (
    <PayrollReportLayout>
      <PayrollReportFilters>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Employee" strValue={dicSearchDraft.strSearchEmployee} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchEmployee: strValue }))} lstOptions={dicFilterOptions.lstEmployees} strPlaceholder="Search by employee code or name" strControlId="reports.variable-pay-register.employee-search.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Payroll Run" strValue={dicSearchDraft.strSearchRun} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchRun: strValue }))} lstOptions={getRunOptions(dicSearchDraft.strPayrollMonth)} strPlaceholder="Payroll run" strControlId="reports.variable-pay-register.run-search.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Payroll Month" strValue={dicSearchDraft.strPayrollMonth} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strPayrollMonth: strValue }))} lstOptions={dicFilterOptions.lstMonths} strPlaceholder="Payroll Month" strControlId="reports.variable-pay-register.payroll-month.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Run Status" strValue={dicSearchDraft.strStatus === "All" ? "" : dicSearchDraft.strStatus} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strStatus: strValue || "All" }))} lstOptions={dicFilterOptions.lstStatuses.length ? dicFilterOptions.lstStatuses : ["Processed", "Finalized"]} strPlaceholder="All Statuses" strControlId="reports.variable-pay-register.status.select" blnDisabled={blnPageLoading} />
        </Box>
        <PayrollReportActions>
          <ReportMoreFilters
            strControlPrefix="reports.variable-pay-register"
            intActiveCount={(dicSearchDraft.strVariablePayType ? 1 : 0) + (dicSearchDraft.strAllocationEntity ? 1 : 0)}
            blnDisabled={blnPageLoading}
            onOpen={() => setDicMoreFiltersDraft({ strVariablePayType: dicSearchDraft.strVariablePayType, strAllocationEntity: dicSearchDraft.strAllocationEntity })}
            onApply={applyMoreFilters}
            onClearAll={() => setDicMoreFiltersDraft(dicEmptyMoreFilters)}
          >
            <SingleSelectFilter strLabel="Variable Pay Type" strValue={dicMoreFiltersDraft.strVariablePayType} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strVariablePayType: strValue }))} lstOptions={dicFilterOptions.lstVariablePayTypes} strPlaceholder="All" strControlId="reports.variable-pay-register.variable-pay-type.input" blnDisabled={blnPageLoading} />
            <SingleSelectFilter strLabel="Allocation Entity" strValue={dicMoreFiltersDraft.strAllocationEntity} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strAllocationEntity: strValue }))} lstOptions={dicFilterOptions.lstAllocationEntities} strPlaceholder="All" strControlId="reports.variable-pay-register.allocation-entity.input" blnDisabled={blnPageLoading} />
          </ReportMoreFilters>
          <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => applyFilters(dicSearchDraft)} disabled={blnPageLoading} data-controlid="reports.variable-pay-register.search.button">Search</Button>
          <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnPageLoading} data-controlid="reports.variable-pay-register.clear.button">Clear</Button>
          <PageNotices
            strControlId="reports.variable-pay-register.notices"
            lstNotices={[
              !blnRightsLoading && !blnCanView && !strError ? { strKey: "rights", strSeverity: "warning", objMessage: "Variable Pay register view access is not available for your user group." } : null,
              { strKey: "criteria", strSeverity: "warning", objMessage: blnShowCriteriaHint ? strVariablePayCriteriaMessage : "", fnDismiss: () => setBlnShowCriteriaHint(false) },
              { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
              { strKey: "lookup-error", strSeverity: "error", objMessage: strLookupError, fnDismiss: () => setStrLookupError("") },
            ]}
          />
        </PayrollReportActions>
      </PayrollReportFilters>

      <Box sx={{ display: "flex", flexDirection: "column", flex: "1 0 260px" }}>
        <RegisterViewer
          title={dicLabels.strReportTitle}
          columns={lstTableColumns}
          rows={lstRows}
          rowKey={(row) => row.intID}
          groups={lstColumnGroups}
          loading={blnPageLoading}
          hasSearched={blnHasSearched}
          error={strError}
          exports={canDoAny("export") ? [
            { label: "CSV (.csv)", controlId: "reports.variable-pay-register.export-excel.button", run: () => downloadCsv("variable-pay-register.csv", lstRows, dicLabels) },
            { label: "Download PDF", controlId: "reports.variable-pay-register.download-pdf.button", run: () => exportPdf(dicLabels.strReportTitle, lstRows, dicLabels) },
          ] : []}
          pageSizes={lstRowsPerPageOptions}
          pageResetKey={lstRows}
          searchPrompt={strVariablePayCriteriaMessage}
          totalLabel={dicLabels.strTotal}
          onRetry={() => void loadRows(dicAppliedSearch)}
          controlPrefix="reports.variable-pay-register"
        />
      </Box>
    </PayrollReportLayout>
  );
}
