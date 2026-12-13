import type { SalaryRegisterRow } from "@/features/reports/services/salaryRegisterReportService";
import {
  clientCompanyName, DEDUCTION_COLUMNS, EARNING_COLUMNS, isOneOf, resolveColumns, round2, type ComponentColumn, type ResolvedColumn,
} from "@/features/reports/utils/salaryRegisterClientExcel";
import { formatExportTimestamp } from "@/features/reports/utils/salaryRegisterExcel";

/**
 * "Preformatted 2": the client's per-company register ("Salary_Register_AZAD JULY26"): heading block,
 * employee / bank details, amounts and a Grand Total. Their file holds one company, so each company
 * gets its own sheet. Arrears are added into their main component.
 */

// Our allocation entity name -> the registered company name the client prints (others print as they are).
const COMPANY_LEGAL_NAMES: Record<string, string> = {
  azad: "AZAD AUTOMOBILES PRIVATE LIMITED",
  rpl: "RESISTOFLEX PRIVATE LIMITED",
  "sec 58": "RESISTOFLEX DYNAMICS PRIVATE LIMITED",
  "gr noida": "RESISTOFLEX DYNAMICS PRIVATE LIMITED",
};

const INCOME_TAX_HEADER = "INCOME TAX RECOVERY";
const RECOVERY_COLUMNS: ComponentColumn[] = [
  { strHeader: "ADVANCE RECOVERY", intWidth: 12, fnMatch: isOneOf("advance", "advance recovery", "salary advance", "salary advance recovery") },
  ...DEDUCTION_COLUMNS.map((objColumn) => (objColumn.strHeader === "INCOME TAX" ? { ...objColumn, strHeader: INCOME_TAX_HEADER } : objColumn)),
];

type SheetColumn = {
  strHeader: string;
  intWidth: number;
  strAlign: "left" | "center" | "right";
  fnValue: (dicRow: SalaryRegisterRow, intIndex: number) => string | number | null;
  /** Grand Total cell; absent = "-". */
  fnTotal?: (lstRows: SalaryRegisterRow[]) => string | number;
};

const NOT_COMPUTED = "Not yet computed";
// Columns covered by the "Grand Total" label (Sl No .. Site).
const TOTAL_LABEL_COLUMNS = 5;

function monthParts(strPeriod: string) {
  const [intYear, intMonth] = strPeriod.split("-").map(Number);
  const strMonth = new Date(intYear, intMonth - 1, 1).toLocaleDateString("en-US", { month: "long" });
  return { strMonth, intYear };
}

/** Rows split by company, companies in name order (no company last), employees by employee number. */
function groupByCompany(lstRows: SalaryRegisterRow[]) {
  const dicGroups = new Map<string, SalaryRegisterRow[]>();
  lstRows.forEach((dicRow) => {
    const strEntity = (dicRow.strAllocationEntity ?? "").trim();
    dicGroups.set(strEntity, [...(dicGroups.get(strEntity) ?? []), dicRow]);
  });
  return Array.from(dicGroups, ([strEntity, lstGroup]) => ({
    strEntity,
    lstRows: lstGroup.sort((dicLeft, dicRight) => dicLeft.strEmployeeCode.localeCompare(dicRight.strEmployeeCode, "en", { numeric: true })),
  })).sort((objLeft, objRight) => Number(!objLeft.strEntity) - Number(!objRight.strEntity)
    || clientCompanyName(objLeft.strEntity).localeCompare(clientCompanyName(objRight.strEntity), "en", { numeric: true }));
}

/** "Salary_Register_AZAD JULY26.xlsx"; without a company name when the result covers several. */
export function companyRegisterFileName(lstRows: SalaryRegisterRow[], strPeriod: string): string {
  const { strMonth, intYear } = monthParts(strPeriod);
  const lstGroups = groupByCompany(lstRows);
  const strCompany = lstGroups.length === 1 ? clientCompanyName(lstGroups[0].strEntity) : "";
  return `Salary_Register_${strCompany ? `${strCompany} ` : ""}${strMonth.toUpperCase()}${String(intYear).slice(-2)}.xlsx`;
}

function buildColumns(lstRows: SalaryRegisterRow[], lstPaymentColumns: string[], lstRecoveryColumns: string[], strSite: string): SheetColumn[] {
  const fnAmounts = (lstResolved: ResolvedColumn[], fnDict: (dicRow: SalaryRegisterRow) => Record<string, number>): SheetColumn[] =>
    lstResolved.map(({ strHeader, lstNames }) => {
      const fnValue = (dicRow: SalaryRegisterRow) => round2(lstNames.reduce((decTotal, strName) => decTotal + (Number(fnDict(dicRow)[strName]) || 0), 0));
      return amountColumn(strHeader, fnValue);
    });
  const lstEarnings = resolveColumns(EARNING_COLUMNS, lstPaymentColumns, (strName) => lstRows.some((dicRow) => Number(dicRow.dicPayments[strName])));
  // The client's sheet has no tax column when nobody in the company paid tax.
  const lstDeductions = resolveColumns(RECOVERY_COLUMNS, lstRecoveryColumns, (strName) => lstRows.some((dicRow) => Number(dicRow.dicRecoveries[strName])))
    .filter(({ strHeader, lstNames }) => strHeader !== INCOME_TAX_HEADER || lstRows.some((dicRow) => lstNames.some((strName) => Number(dicRow.dicRecoveries[strName]))));
  return [
    { strHeader: "Sl No", intWidth: 8.9, strAlign: "left", fnValue: (_dicRow, intIndex) => intIndex + 1 },
    { strHeader: "EMPLOYEE NO", intWidth: 14.7, strAlign: "center", fnValue: (dicRow) => dicRow.strEmployeeCode.trim() },
    { strHeader: "EMPLOYEE NAME", intWidth: 29.3, strAlign: "left", fnValue: (dicRow) => dicRow.strEmployeeName.trim().toUpperCase() },
    { strHeader: "Status", intWidth: 9.7, strAlign: "left", fnValue: (dicRow) => dicRow.strEmploymentStatus },
    { strHeader: "Site", intWidth: 38, strAlign: "left", fnValue: () => strSite },
    textColumn("COST CENTER", 14, (dicRow) => dicRow.strCostCenter),
    textColumn("GRADE", 11.7, (dicRow) => dicRow.strGrade),
    textColumn("DESIGNATION", 32, (dicRow) => dicRow.strDesignation),
    textColumn("CATEGORY", 13, (dicRow) => dicRow.strEmployeeCategory),
    textColumn("PAYMENT MODE", 11.7, (dicRow) => dicRow.strPaymentMode?.toUpperCase()),
    textColumn("BANK NAME", 27, (dicRow) => dicRow.strBankName),
    textColumn("BRANCH NAME", 27, (dicRow) => dicRow.strBranchName),
    // Account / UAN stay text: Excel would round a long number.
    textColumn("BANK ACCOUNT NO", 20, (dicRow) => dicRow.strAccountNumber),
    textColumn("IFSC CODE", 13.5, (dicRow) => dicRow.strIfscCode),
    textColumn("PAN NO", 12.5, (dicRow) => dicRow.strPanNumber),
    { strHeader: "TOTAL PRESENT DAYS", intWidth: 11.7, strAlign: "right", fnValue: (dicRow) => dicRow.decTotalPresentDays },
    // Always blank in the client's sheet, with a zero total.
    { strHeader: "NEGATIVE SALARY DTL", intWidth: 11.7, strAlign: "right", fnValue: () => null, fnTotal: () => 0 },
    ...fnAmounts(lstEarnings, (dicRow) => dicRow.dicPayments),
    amountColumn("GROSS EARNING", (dicRow) => round2(Number(dicRow.decGrossEarning) || 0)),
    ...fnAmounts(lstDeductions, (dicRow) => dicRow.dicRecoveries),
    amountColumn("GROSS DEDUCTION", (dicRow) => (dicRow.blnStatutoryPending ? NOT_COMPUTED : round2(Number(dicRow.decGrossDeduction) || 0))),
    amountColumn("NET EARNING", (dicRow) => (dicRow.blnStatutoryPending ? NOT_COMPUTED : round2(Number(dicRow.decNetEarning) || 0))),
    { strHeader: "Salary Released For", intWidth: 11.7, strAlign: "right", fnValue: () => null, fnTotal: () => 0 },
    { ...textColumn("Employee UAN", 15, (dicRow) => dicRow.strUanNumber), fnTotal: () => 0 },
    { ...textColumn("WorkGroup Name", 18, (dicRow) => dicRow.strWorkgroup), fnTotal: () => 0 },
  ];
}

function textColumn(strHeader: string, intWidth: number, fnText: (dicRow: SalaryRegisterRow) => string | null | undefined): SheetColumn {
  return { strHeader, intWidth, strAlign: "right", fnValue: (dicRow) => fnText(dicRow)?.trim() || null };
}

function amountColumn(strHeader: string, fnValue: (dicRow: SalaryRegisterRow) => number | string): SheetColumn {
  return {
    strHeader, intWidth: 13, strAlign: "right", fnValue,
    fnTotal: (lstRows) => {
      const lstValues = lstRows.map(fnValue);
      return lstValues.includes(NOT_COMPUTED) ? NOT_COMPUTED : round2(lstValues.reduce<number>((decTotal, value) => decTotal + Number(value), 0));
    },
  };
}

export async function buildSalaryRegisterCompanyWorkbook(
  lstRows: SalaryRegisterRow[],
  lstPaymentColumns: string[],
  lstRecoveryColumns: string[],
  objHeading: { strPeriod: string; strCompanyName: string; strCategories?: string },
) {
  const { Workbook } = await import("exceljs");
  const { strMonth, intYear } = monthParts(objHeading.strPeriod);
  const strTimestamp = formatExportTimestamp(new Date());
  const objWorkbook = new Workbook();
  const objGreyFill = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFC0C0C0" } };
  const objThinBorder = { top: { style: "thin" as const }, left: { style: "thin" as const }, bottom: { style: "thin" as const }, right: { style: "thin" as const } };

  groupByCompany(lstRows).forEach(({ strEntity, lstRows: lstCompanyRows }) => {
    const strLegalName = COMPANY_LEGAL_NAMES[strEntity.toLowerCase()] ?? (strEntity || objHeading.strCompanyName);
    const lstColumns = buildColumns(lstCompanyRows, lstPaymentColumns, lstRecoveryColumns, strLegalName);
    // Excel allows 31 characters and none of these in a sheet name.
    const objSheet = objWorkbook.addWorksheet((clientCompanyName(strEntity) || "No Company").replace(/[\\/?*[\]:]/g, " ").slice(0, 31));
    objSheet.columns = lstColumns.map((objColumn) => ({ width: objColumn.intWidth }));

    // Heading block: blank logo row, company, month, then two "label / value" pairs on each line.
    objSheet.getRow(1).height = 69.95;
    const fnTitle = (intRow: number, strText: string, intSize: number, intHeight: number, intLastColumn: number) => {
      objSheet.getRow(intRow).height = intHeight;
      objSheet.mergeCells(intRow, 1, intRow, intLastColumn);
      const objCell = objSheet.getCell(intRow, 1);
      objCell.value = strText;
      objCell.font = { name: "Arial", size: intSize, bold: true };
      objCell.alignment = { horizontal: "left", vertical: "middle" };
    };
    fnTitle(2, strLegalName, 13, 35.1, 15);
    fnTitle(3, `Salary register for the month ${strMonth} ${intYear}`, 14, 30, 7);
    const strPayCycles = Array.from(new Set(lstCompanyRows.map((dicRow) => (dicRow.strPayCycle ?? "").trim()).filter(Boolean))).join(", ") || "Monthly";
    // A month without a processed payroll shows projected figures: said on the sheet itself.
    const strPayStatus = lstCompanyRows.some((dicRow) => dicRow.strDataSource === "Configured") ? "Projected - payroll not processed" : "";
    const lstHeadingLines: Array<[string, string, string, string]> = [
      ["Date And Time:", strTimestamp, "", ""],
      ["State Name:", "", "Work Group:", ""],
      ["Cost Centre:", "", "Employee Category:", objHeading.strCategories ?? ""],
      ["Site:", strLegalName, "Employee Type:", ""],
      ["Pay Cycle:", strPayCycles, "Pay Period:", ""],
      ["Accounting Site Name:", "", "Pay Status:", strPayStatus],
    ];
    lstHeadingLines.forEach(([strLeft, strLeftValue, strRight, strRightValue], intIndex) => {
      const intRow = 4 + intIndex;
      objSheet.getRow(intRow).height = 15;
      objSheet.mergeCells(intRow, 1, intRow, 2);
      if (strRight) objSheet.mergeCells(intRow, 4, intRow, 5);
      const lstCells: Array<[number, string, boolean]> = [[1, strLeft, true], [3, strLeftValue, false], [4, strRight, true], [6, strRightValue, false]];
      lstCells.forEach(([intColumn, strText, blnLabel]) => {
        if (!strText) return;
        const objCell = objSheet.getCell(intRow, intColumn);
        objCell.value = strText;
        objCell.font = { name: "Arial", size: 11, bold: blnLabel };
        // The value beside a filled cell shrinks to fit instead of being cut off.
        objCell.alignment = { horizontal: "left", shrinkToFit: intColumn === 3 };
      });
    });

    const fnAddRow = (lstValues: Array<string | number | null>, strKind: "header" | "data" | "total", intHeight: number) => {
      const objRow = objSheet.addRow(lstValues);
      objRow.height = intHeight;
      lstColumns.forEach((objColumn, intIndex) => {
        const objCell = objRow.getCell(intIndex + 1);
        objCell.font = { name: "Arial", size: 8, bold: strKind !== "data" };
        objCell.border = objThinBorder;
        objCell.alignment = {
          horizontal: strKind === "header" && intIndex === 0 ? "center" : objColumn.strAlign,
          vertical: "middle",
          wrapText: strKind === "header",
        };
        if (strKind !== "data") objCell.fill = objGreyFill;
        if (strKind === "total") objCell.numFmt = "#,##0.00";
      });
      return objRow;
    };
    fnAddRow(lstColumns.map((objColumn) => objColumn.strHeader), "header", 32.1);
    lstCompanyRows.forEach((dicRow, intIndex) => fnAddRow(lstColumns.map((objColumn) => objColumn.fnValue(dicRow, intIndex)), "data", 14.1));
    const objTotalRow = fnAddRow(lstColumns.map((objColumn, intIndex) => {
      if (intIndex === 0) return "Grand Total";
      if (intIndex < TOTAL_LABEL_COLUMNS) return null;
      return objColumn.fnTotal ? objColumn.fnTotal(lstCompanyRows) : "-";
    }), "total", 20.1);
    objSheet.mergeCells(objTotalRow.number, 1, objTotalRow.number, TOTAL_LABEL_COLUMNS);
  });
  return objWorkbook;
}
