import type { SalaryRegisterRow } from "@/features/reports/services/salaryRegisterReportService";
import type { SalaryRegisterArrearLayout } from "@/features/reports/utils/salaryRegisterArrearLayout";

function collapseValues(lstRows: SalaryRegisterRow[], fnGetValue: (dicRow: SalaryRegisterRow) => string | null | undefined, strFallback: string) {
  const setValues = new Set(lstRows.map((dicRow) => (fnGetValue(dicRow) || "").trim()).filter(Boolean));
  if (setValues.size === 1) return Array.from(setValues)[0];
  return strFallback;
}

function formatExportTimestamp(objDate: Date) {
  const fnPad = (intValue: number) => String(intValue).padStart(2, "0");
  let intHours = objDate.getHours();
  const strMeridiem = intHours >= 12 ? "PM" : "AM";
  intHours = intHours % 12 || 12;
  return `${fnPad(objDate.getMonth() + 1)}/${fnPad(objDate.getDate())}/${objDate.getFullYear()} ${fnPad(intHours)}:${fnPad(objDate.getMinutes())}:${fnPad(objDate.getSeconds())} ${strMeridiem}`;
}

// Numeric export cell: null = explicitly unknown ("-"), missing/zero = blank, otherwise a real number
// so Excel can sum/format it.
function toExportNumber(decValue: number | null | undefined): number | string | null {
  if (decValue === null) return "-";
  if (decValue === undefined) return null;
  const decNumber = Number(decValue);
  return Math.round(decNumber * 100) / 100;
}

// Screen cell for an amount: same rules as the Excel cell, as text.
function toScreenAmount(decValue: number | null | undefined): string {
  if (decValue === null) return "-";
  const decNumber = Number(decValue ?? 0);
  if (!decNumber) return "";
  return Number.isInteger(decNumber) ? String(decNumber) : decNumber.toFixed(2);
}

const LST_MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2007-09-01" -> "01-Sep-2007" (the payslip style); anything unreadable -> "".
export function formatDateOfJoining(strValue: string | null | undefined): string {
  const objMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec((strValue || "").trim());
  if (!objMatch) return "";
  const intMonth = Number(objMatch[2]);
  if (intMonth < 1 || intMonth > 12) return "";
  return `${objMatch[3]}-${LST_MONTH_NAMES[intMonth - 1]}-${objMatch[1]}`;
}

// A real Excel date (UTC midnight, so no timezone shift) that sorts and filters as a date.
function toExportDate(strValue: string | null | undefined): Date | null {
  const objMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec((strValue || "").trim());
  if (!objMatch) return null;
  return new Date(Date.UTC(Number(objMatch[1]), Number(objMatch[2]) - 1, Number(objMatch[3])));
}

// Rows are listed alphabetically by Employee Name (Employee No breaks ties), on screen and in Excel.
export function sortSalaryRegisterRows(lstRows: SalaryRegisterRow[]): SalaryRegisterRow[] {
  return [...lstRows].sort((dicLeft, dicRight) =>
    dicLeft.strEmployeeName.trim().localeCompare(dicRight.strEmployeeName.trim(), undefined, { sensitivity: "base" })
    || dicLeft.strEmployeeCode.localeCompare(dicRight.strEmployeeCode, undefined, { numeric: true }));
}

export type SalaryRegisterColumnKind = "serial" | "text" | "date" | "amount";

/** One Salary Register column, shared by the screen grid and the Excel export. */
export type SalaryRegisterColumn = {
  strKey: string;
  strLabel: string;
  strKind: SalaryRegisterColumnKind;
  intScreenWidth: number;
  intExcelWidth: number;
  fnExcel: (dicRow: SalaryRegisterRow, intIndex: number) => string | number | Date | null;
  fnScreen: (dicRow: SalaryRegisterRow, intIndex: number) => string;
  /** Grand Total for amount columns; absent = blank. */
  fnTotal?: (lstRows: SalaryRegisterRow[]) => number;
};

function textColumn(strKey: string, strLabel: string, fnValue: (dicRow: SalaryRegisterRow) => string | null | undefined, strFallback = "", intScreenWidth = 150, intExcelWidth = 22): SalaryRegisterColumn {
  return {
    strKey, strLabel, strKind: "text", intScreenWidth, intExcelWidth,
    fnExcel: (dicRow) => fnValue(dicRow) ?? strFallback,
    fnScreen: (dicRow) => fnValue(dicRow) ?? strFallback,
  };
}

function amountColumn(
  strKey: string,
  strLabel: string,
  fnValue: (dicRow: SalaryRegisterRow) => number | null | undefined,
  objOptions: { blnPendingAware?: boolean; fnTotalValue?: (dicRow: SalaryRegisterRow) => number | null | undefined; intScreenWidth?: number } = {},
): SalaryRegisterColumn {
  const fnPending = (dicRow: SalaryRegisterRow) => Boolean(objOptions.blnPendingAware && dicRow.blnStatutoryPending);
  const fnTotalValue = objOptions.fnTotalValue ?? fnValue;
  return {
    strKey, strLabel, strKind: "amount", intScreenWidth: objOptions.intScreenWidth ?? 140, intExcelWidth: 18,
    fnExcel: (dicRow) => (fnPending(dicRow) ? "Not yet computed" : toExportNumber(fnValue(dicRow))),
    fnScreen: (dicRow) => (fnPending(dicRow) ? "Not yet computed" : toScreenAmount(fnValue(dicRow))),
    fnTotal: (lstRows) => lstRows.reduce((decTotal, dicRow) => decTotal + (Number(fnTotalValue(dicRow)) || 0), 0),
  };
}

function negativeNet(dicRow: SalaryRegisterRow) {
  // Only a processed, fully-computed negative net shows here; projected rows have no final net.
  return !dicRow.blnStatutoryPending && dicRow.decNetEarning < 0 ? dicRow.decNetEarning : undefined;
}

/**
 * The Salary Register columns, in order. The screen and the Excel sheet both use this list, so
 * they always show the same columns. Arrear columns (toggle ON) sit just before the gross they
 * belong to.
 */
export function buildSalaryRegisterColumns(objLayout: SalaryRegisterArrearLayout): SalaryRegisterColumn[] {
  const { lstPaymentColumns, lstArrearPaymentColumns, lstRecoveryColumns, lstArrearRecoveryColumns, fnGrossEarning, fnGrossDeduction } = objLayout;
  return [
    {
      strKey: "intSlNo", strLabel: "Sl No", strKind: "serial", intScreenWidth: 70, intExcelWidth: 8,
      fnExcel: (_dicRow, intIndex) => intIndex + 1, fnScreen: (_dicRow, intIndex) => String(intIndex + 1),
    },
    textColumn("strEmployeeCode", "Employee No", (dicRow) => dicRow.strEmployeeCode, "", 120),
    textColumn("strEmployeeName", "Employee Name", (dicRow) => dicRow.strEmployeeName, "", 190, 30),
    {
      strKey: "dtDateOfJoining", strLabel: "Date of Joining", strKind: "date", intScreenWidth: 130, intExcelWidth: 22,
      fnExcel: (dicRow) => toExportDate(dicRow.dtDateOfJoining),
      fnScreen: (dicRow) => formatDateOfJoining(dicRow.dtDateOfJoining) || "-",
    },
    textColumn("strEmploymentStatus", "Status", (dicRow) => dicRow.strEmploymentStatus, "", 110),
    textColumn("strAllocationEntity", "Site", (dicRow) => dicRow.strAllocationEntity, "", 170),
    textColumn("strCostCenter", "Cost Center", (dicRow) => dicRow.strCostCenter),
    textColumn("strGrade", "Grade", (dicRow) => dicRow.strGrade, "", 110),
    textColumn("strDepartment", "Department", (dicRow) => dicRow.strDepartment, "-"),
    textColumn("strDesignation", "Designation", (dicRow) => dicRow.strDesignation, "-", 230),
    textColumn("strLocation", "Location", (dicRow) => dicRow.strLocation, "-", 140),
    textColumn("strEmployeeCategory", "Category", (dicRow) => dicRow.strEmployeeCategory),
    textColumn("strPaymentMode", "Payment Mode", (dicRow) => dicRow.strPaymentMode, "", 130),
    textColumn("strBankName", "Bank Name", (dicRow) => dicRow.strBankName, "", 170),
    textColumn("strBranchName", "Branch Name", (dicRow) => dicRow.strBranchName, "", 170),
    textColumn("strAccountNumber", "Bank Account No", (dicRow) => dicRow.strAccountNumber, "", 170),
    textColumn("strIfscCode", "IFSC Code", (dicRow) => dicRow.strIfscCode, "", 130),
    textColumn("strPanNumber", "PAN No", (dicRow) => dicRow.strPanNumber, "", 130),
    amountColumn("decTotalPresentDays", "Payable Days", (dicRow) => dicRow.decTotalPresentDays, { intScreenWidth: 120 }),
    amountColumn("decNegativeSalary", "Negative Salary Dtl", negativeNet),
    ...lstPaymentColumns.map((strColumn) => amountColumn(`pay:${strColumn}`, strColumn, (dicRow) => dicRow.dicPayments[strColumn], { intScreenWidth: 150 })),
    ...lstArrearPaymentColumns.map((strColumn) => amountColumn(`pay:${strColumn}`, strColumn, (dicRow) => dicRow.dicPayments[strColumn], { intScreenWidth: 150 })),
    amountColumn("decGrossEarning", "Gross Earning", fnGrossEarning),
    ...lstRecoveryColumns.map((strColumn) => amountColumn(`rec:${strColumn}`, strColumn, (dicRow) => dicRow.dicRecoveries[strColumn], { intScreenWidth: 150 })),
    ...lstArrearRecoveryColumns.map((strColumn) => amountColumn(`rec:${strColumn}`, strColumn, (dicRow) => dicRow.dicRecoveries[strColumn], { intScreenWidth: 150 })),
    amountColumn("decGrossDeduction", "Gross Deduction", fnGrossDeduction, { blnPendingAware: true }),
    amountColumn("decNetEarning", "Net Earning", (dicRow) => dicRow.decNetEarning, { blnPendingAware: true }),
    // System-calculated TDS: "-" when the row has none (e.g. not processed yet).
    amountColumn("decSystemTds", "System TDS", (dicRow) => dicRow.decSystemTds ?? null, { fnTotalValue: (dicRow) => dicRow.decSystemTds ?? 0, intScreenWidth: 130 }),
    textColumn("strTdsSource", "TDS Source", (dicRow) => dicRow.strTdsSource, "-", 170),
    textColumn("strSalaryReleasedFor", "Salary Released For", () => ""), // no source data yet
    textColumn("strUanNumber", "Employee UAN", (dicRow) => dicRow.strUanNumber, "", 150),
    textColumn("strWorkgroup", "WorkGroup Name", (dicRow) => dicRow.strWorkgroup, "", 160),
  ];
}

// Builds the Salary Register Excel workbook: the same columns, in the same order, as the screen.
export async function buildSalaryRegisterWorkbook(
  lstRows: SalaryRegisterRow[],
  objLayout: SalaryRegisterArrearLayout,
  strCompanyName: string,
  strMonthLabel: string
) {
  const { Workbook } = await import("exceljs");
  const strState = collapseValues(lstRows, (dicRow) => dicRow.strState, "All");
  const strAllocationEntity = collapseValues(lstRows, (dicRow) => dicRow.strAllocationEntity, "All");
  const strPayCycle = collapseValues(lstRows, (dicRow) => dicRow.strPayCycle, "Monthly");
  const strEmployeeCategory = collapseValues(lstRows, (dicRow) => dicRow.strEmployeeCategory, "All");

  const lstColumns = buildSalaryRegisterColumns(objLayout);
  const intColumnCount = lstColumns.length;
  // Grand Total label spans every column before the first amount column.
  const intLeadingCount = Math.max(1, lstColumns.findIndex((objColumn) => objColumn.strKind === "amount"));

  const objWorkbook = new Workbook();
  const objSheet = objWorkbook.addWorksheet("Salary Register");
  objSheet.columns = lstColumns.map((objColumn) => ({ width: objColumn.intExcelWidth }));
  const objThinBorder = { top: { style: "thin" as const }, left: { style: "thin" as const }, bottom: { style: "thin" as const }, right: { style: "thin" as const } };

  const fnTitleRow = (strText: string, intSize: number) => {
    const objRow = objSheet.addRow([strText]);
    objSheet.mergeCells(objRow.number, 1, objRow.number, intColumnCount);
    objRow.getCell(1).font = { bold: true, size: intSize };
    objRow.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
  };
  fnTitleRow(strCompanyName, 14);
  fnTitleRow(`Salary register for the month ${strMonthLabel}`, 12);

  const fnMetaRow = (strLabel: string, strValue: string) => {
    const objRow = objSheet.addRow([strLabel, "", "", strValue]);
    objSheet.mergeCells(objRow.number, 1, objRow.number, 3);
    objSheet.mergeCells(objRow.number, 4, objRow.number, Math.max(4, intColumnCount));
    objRow.getCell(1).font = { bold: true };
    objRow.getCell(1).alignment = { horizontal: "left" };
    objRow.getCell(4).alignment = { horizontal: "left" };
  };
  fnMetaRow("Date And Time:", formatExportTimestamp(new Date()));
  fnMetaRow("State Name:", strState);
  fnMetaRow("Payroll Month:", strMonthLabel);
  fnMetaRow("Allocation Entity:", strAllocationEntity);
  fnMetaRow("Pay Cycle:", strPayCycle);
  fnMetaRow("Employee Category:", strEmployeeCategory);
  // Month without a processed payroll: the figures are a projection, said so on the sheet itself.
  if (lstRows.some((dicRow) => dicRow.strDataSource === "Configured")) {
    fnMetaRow("Figures:", "Projected from salary structures - no payroll processed for this month");
    objSheet.lastRow!.getCell(4).font = { bold: true, color: { argb: "FFC00000" } };
  }
  objSheet.addRow([]);

  const objHeaderRow = objSheet.addRow(lstColumns.map((objColumn) => objColumn.strLabel));
  objHeaderRow.eachCell((objCell) => {
    objCell.font = { bold: true };
    objCell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    objCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F4F6" } };
    objCell.border = objThinBorder;
  });

  const fnStyleDataRow = (objRow: ReturnType<typeof objSheet.addRow>, blnBold: boolean) => {
    lstColumns.forEach((objColumn, intIndex) => {
      const objCell = objRow.getCell(intIndex + 1);
      objCell.border = objThinBorder;
      objCell.font = { bold: blnBold };
      if (objColumn.strKind === "serial") objCell.alignment = { horizontal: "center" };
      else if (objColumn.strKind === "date") {
        objCell.alignment = { horizontal: "center" };
        objCell.numFmt = "dd-mmm-yyyy";
      } else if (objColumn.strKind === "amount") {
        objCell.alignment = { horizontal: "right" };
        objCell.numFmt = "#,##,##0.00";
      } else objCell.alignment = { horizontal: "left" };
    });
  };

  sortSalaryRegisterRows(lstRows).forEach((dicRow, intIndex) => {
    const objRow = objSheet.addRow(lstColumns.map((objColumn) => objColumn.fnExcel(dicRow, intIndex)));
    fnStyleDataRow(objRow, false);
  });

  const objTotalRow = objSheet.addRow(lstColumns.map((objColumn, intIndex) => {
    if (intIndex === 0) return "Grand Total";
    if (!objColumn.fnTotal) return "";
    const values = lstRows.map((row, index) => objColumn.fnExcel(row, index));
    if (values.includes("Not yet computed")) return "Not yet computed";
    if (!values.some((value) => typeof value === "number")) return "-";
    return objColumn.fnTotal(lstRows);
  }));
  objSheet.mergeCells(objTotalRow.number, 1, objTotalRow.number, intLeadingCount);
  fnStyleDataRow(objTotalRow, true);
  objTotalRow.getCell(1).alignment = { horizontal: "center" };
  return objWorkbook;
}
