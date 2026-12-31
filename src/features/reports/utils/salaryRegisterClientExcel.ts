import type { SalaryRegisterRow } from "@/features/reports/services/salaryRegisterReportService";
import { arrearBaseName } from "@/features/reports/utils/salaryRegisterArrearLayout";

/**
 * The client's own Salary Register sheet ("Salary Register Month Of ..."): fixed columns, one header
 * row, no title and no total. Arrears are added into their main component, as the client does.
 */
export type ComponentColumn = { strHeader: string; intWidth: number; fnMatch: (strName: string) => boolean };

export const isOneOf = (...lstNames: string[]) => (strName: string) => lstNames.includes(strName);

export const EARNING_COLUMNS: ComponentColumn[] = [
  { strHeader: "BASIC PAYMENT", intWidth: 20.7, fnMatch: isOneOf("basic", "basic salary", "basic pay") },
  { strHeader: "CONVEYANCE ALLOWANCE PAYMENT", intWidth: 36.5, fnMatch: isOneOf("conveyance", "conveyance allowance") },
  { strHeader: "HRA PAYMENT", intWidth: 20.1, fnMatch: isOneOf("hra", "house rent allowance") },
  { strHeader: "STIPEND PAYMENT", intWidth: 20.1, fnMatch: isOneOf("stipend") },
];
export const DEDUCTION_COLUMNS: ComponentColumn[] = [
  { strHeader: "ESI RECOVERY", intWidth: 22.3, fnMatch: isOneOf("esi", "esic", "employee esi", "employee esic") },
  { strHeader: "INCOME TAX", intWidth: 22.3, fnMatch: isOneOf("tds", "income tax", "income tax (tds)", "tax deducted at source") },
  { strHeader: "LOAN RECOVERY", intWidth: 22.3, fnMatch: (strName) => strName === "loan" || strName.startsWith("loan recovery") },
  { strHeader: "PROVIDENT FUND RECOVERY", intWidth: 31.4, fnMatch: isOneOf("pf", "epf", "provident fund", "employee pf", "employee provident fund") },
];

// Our allocation entity name -> the name the client prints in COMPANY (others print as they are).
const CLIENT_COMPANY_NAMES: Record<string, string> = { "sec 58": "RDPL 58", "gr noida": "RDPL GN" };

export function clientCompanyName(strEntity: string | null): string {
  const strName = (strEntity ?? "").trim();
  return CLIENT_COMPANY_NAMES[strName.toLowerCase()] ?? strName;
}

function employeeNumber(strCode: string): string | number {
  const strClean = strCode.trim();
  // Numeric like the client's; codes a number would change (leading zero, very long) stay text.
  return /^[1-9]\d{0,14}$/.test(strClean) ? Number(strClean) : strClean;
}

export function round2(decValue: number) {
  return Math.round(decValue * 100) / 100;
}

export type ResolvedColumn = { strHeader: string; intWidth: number; lstNames: string[] };

// Client columns first; a component the client's sheet has no column for gets its own column after
// them (only when someone has an amount), so the components always add up to the gross.
export function resolveColumns(lstColumns: ComponentColumn[], lstNames: string[], fnHasAmount: (strName: string) => boolean): ResolvedColumn[] {
  const lstResolved: ResolvedColumn[] = lstColumns.map(({ strHeader, intWidth }) => ({ strHeader, intWidth, lstNames: [] }));
  lstNames.forEach((strName) => {
    const lstCandidates = [strName, arrearBaseName(strName)].map((strValue) => strValue.trim().toLowerCase());
    const intIndex = lstColumns.findIndex((objColumn) => lstCandidates.some(objColumn.fnMatch));
    if (intIndex >= 0) lstResolved[intIndex].lstNames.push(strName);
    else if (fnHasAmount(strName)) lstResolved.push({ strHeader: strName.toUpperCase(), intWidth: 22.3, lstNames: [strName] });
  });
  return lstResolved;
}

export async function buildSalaryRegisterClientWorkbook(lstRows: SalaryRegisterRow[], lstPaymentColumns: string[], lstRecoveryColumns: string[]) {
  const { Workbook } = await import("exceljs");
  const lstEarnings = resolveColumns(EARNING_COLUMNS, lstPaymentColumns, (strName) => lstRows.some((dicRow) => Number(dicRow.dicPayments[strName])));
  const lstDeductions = resolveColumns(DEDUCTION_COLUMNS, lstRecoveryColumns, (strName) => lstRows.some((dicRow) => Number(dicRow.dicRecoveries[strName])));
  const fnSum = (dicAmounts: Record<string, number>, lstNames: string[]) => round2(lstNames.reduce((decTotal, strName) => decTotal + (Number(dicAmounts[strName]) || 0), 0));
  const fnFinal = (dicRow: SalaryRegisterRow, decValue: number) => (dicRow.blnStatutoryPending ? "Not yet computed" : round2(Number(decValue) || 0));

  const lstColumns: Array<{ strHeader: string; intWidth: number; fnValue: (dicRow: SalaryRegisterRow, intIndex: number) => string | number | null }> = [
    { strHeader: "Sl No", intWidth: 7.5, fnValue: (_dicRow, intIndex) => intIndex + 1 },
    { strHeader: "EMPLOYEE NO", intWidth: 14.9, fnValue: (dicRow) => employeeNumber(dicRow.strEmployeeCode) },
    { strHeader: "EMPLOYEE NAME", intWidth: 37.6, fnValue: (dicRow) => dicRow.strEmployeeName.trim().toUpperCase() },
    { strHeader: "TOTAL PRESENT DAYS", intWidth: 24.3, fnValue: (dicRow) => dicRow.decTotalPresentDays },
    ...lstEarnings.map((objColumn) => ({ ...objColumn, fnValue: (dicRow: SalaryRegisterRow) => fnSum(dicRow.dicPayments, objColumn.lstNames) })),
    { strHeader: "GROSS EARNING", intWidth: 22.3, fnValue: (dicRow) => round2(Number(dicRow.decGrossEarning) || 0) },
    ...lstDeductions.map((objColumn) => ({ ...objColumn, fnValue: (dicRow: SalaryRegisterRow) => fnSum(dicRow.dicRecoveries, objColumn.lstNames) })),
    { strHeader: "GROSS DEDUCTION", intWidth: 24.5, fnValue: (dicRow) => fnFinal(dicRow, dicRow.decGrossDeduction) },
    { strHeader: "NET EARNING", intWidth: 18.6, fnValue: (dicRow) => fnFinal(dicRow, dicRow.decNetEarning) },
    { strHeader: "COMPANY", intWidth: 15.9, fnValue: (dicRow) => clientCompanyName(dicRow.strAllocationEntity) },
  ];

  // Grouped by company like the client's sheet (no company last), then by employee number.
  const lstSorted = [...lstRows].sort((dicLeft, dicRight) => {
    const strLeft = clientCompanyName(dicLeft.strAllocationEntity);
    const strRight = clientCompanyName(dicRight.strAllocationEntity);
    return Number(!strLeft) - Number(!strRight)
      || strLeft.localeCompare(strRight, "en", { numeric: true })
      || dicLeft.strEmployeeCode.localeCompare(dicRight.strEmployeeCode, "en", { numeric: true });
  });

  const objWorkbook = new Workbook();
  const objSheet = objWorkbook.addWorksheet("Sheet1", { views: [{ state: "frozen", xSplit: 3, ySplit: 1 }] });
  objSheet.columns = lstColumns.map((objColumn) => ({ width: objColumn.intWidth }));
  const fnAddRow = (lstValues: Array<string | number | null>, blnHeader: boolean) => {
    const objRow = objSheet.addRow(lstValues);
    objRow.height = blnHeader ? 41 : 14.5;
    lstColumns.forEach((objColumn, intIndex) => {
      const objCell = objRow.getCell(intIndex + 1);
      objCell.border = { top: { style: "thin" }, left: { style: intIndex === 0 ? "medium" : "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
      if (objColumn.strHeader === "COMPANY" && !blnHeader) {
        objCell.font = { name: "Calibri", size: 11 };
        return;
      }
      objCell.font = { name: "Arial", size: 10, bold: true };
      objCell.alignment = { horizontal: objColumn.strHeader === "EMPLOYEE NAME" && !blnHeader ? "left" : "center", vertical: "middle", wrapText: true };
    });
  };
  fnAddRow(lstColumns.map((objColumn) => objColumn.strHeader), true);
  lstSorted.forEach((dicRow, intIndex) => fnAddRow(lstColumns.map((objColumn) => objColumn.fnValue(dicRow, intIndex)), false));
  return objWorkbook;
}