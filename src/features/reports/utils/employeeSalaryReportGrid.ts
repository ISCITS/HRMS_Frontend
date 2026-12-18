import type { RegisterViewerColumn } from "../components/RegisterViewer";
import type { EmployeeSalaryComponentColumn, EmployeeSalaryReportRow } from "../services/employeeSalaryReportService";
import { formatDateOfJoining } from "./salaryRegisterExcel";

export const employeeSalaryIdentityGroup = "Employee Information";
export const employeeSalaryRevisionGroup = "Salary Revision";
export const employeeSalarySummaryGroup = "Salary Summary";
/** Pinned on the left and always shown. */
export const employeeSalaryFrozenKeys = ["strEmployeeName", "strEmployeeCode"];
/** Available from the Columns picker, hidden at first. */
export const employeeSalaryDefaultHiddenKeys = ["strState", "strCostCenter", "dtDateOfExit", "dtEffectiveTo", "strRevisionReason"];

const componentGroupOrder: EmployeeSalaryComponentColumn["strGroupCode"][] = [
  "EARNING", "DEDUCTION", "EMPLOYER_CONTRIBUTION", "CTC_PROVISION", "OTHER",
];

const amountFormat = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatSalaryAmount = (decValue: number | null | undefined) =>
  decValue === null || decValue === undefined ? "" : amountFormat.format(decValue);

type Column = RegisterViewerColumn<EmployeeSalaryReportRow>;
type TextKey = {
  [K in keyof EmployeeSalaryReportRow]: EmployeeSalaryReportRow[K] extends string | null ? K : never
}[keyof EmployeeSalaryReportRow];

function textColumn(strGroup: string, strKey: TextKey, strLabel: string, intScreenWidth: number): Column {
  const blnDate = strKey.startsWith("dt");
  return {
    strGroup, strKey, strLabel, intScreenWidth,
    fnCell: (row) => (blnDate ? formatDateOfJoining(row[strKey]) : row[strKey]) ?? "",
    fnSort: (row) => row[strKey] ?? "",
  };
}

function amountColumn(strGroup: string, strKey: string, strLabel: string, fnValue: (row: EmployeeSalaryReportRow) => number | undefined, rows: EmployeeSalaryReportRow[]): Column {
  const decTotal = rows.reduce((decSum, row) => decSum + (fnValue(row) ?? 0), 0);
  return {
    strGroup, strKey, strLabel, intScreenWidth: 140, strAlign: "right",
    fnCell: (row) => formatSalaryAmount(fnValue(row)),
    // Numeric sort value: also what the Excel export writes for right-aligned columns.
    fnSort: (row) => fnValue(row) ?? 0,
    objTotal: formatSalaryAmount(Math.round(decTotal * 100) / 100),
  };
}

/** Column groups in screen order: identity, revision, each component group present, summary. */
export function employeeSalaryGroups(lstComponentColumns: EmployeeSalaryComponentColumn[]): string[] {
  const lstComponentGroups = componentGroupOrder
    .map((strCode) => lstComponentColumns.find((column) => column.strGroupCode === strCode)?.strGroup)
    .filter((strGroup): strGroup is string => Boolean(strGroup));
  return [employeeSalaryIdentityGroup, employeeSalaryRevisionGroup, ...lstComponentGroups, employeeSalarySummaryGroup];
}

/**
 * Employee details, the revision in force, one column per salary component (monthly amount, in the
 * order the backend sends: group, then Salary Component display order), then the totals. Gross
 * Salary closes the Earnings group and Total Deductions the Deductions group.
 */
export function buildEmployeeSalaryColumns(
  lstComponentColumns: EmployeeSalaryComponentColumn[],
  rows: EmployeeSalaryReportRow[],
): Column[] {
  const lstColumns: Column[] = [
    textColumn(employeeSalaryIdentityGroup, "strEmployeeName", "Employee Name", 220),
    textColumn(employeeSalaryIdentityGroup, "strEmployeeCode", "Employee Code", 130),
    textColumn(employeeSalaryIdentityGroup, "strDepartment", "Department", 170),
    textColumn(employeeSalaryIdentityGroup, "strDesignation", "Designation", 170),
    textColumn(employeeSalaryIdentityGroup, "strLocation", "Location", 150),
    textColumn(employeeSalaryIdentityGroup, "strState", "State", 130),
    textColumn(employeeSalaryIdentityGroup, "strAllocationEntity", "Allocation Entity", 160),
    textColumn(employeeSalaryIdentityGroup, "strEmployeeCategory", "Employee Category", 160),
    textColumn(employeeSalaryIdentityGroup, "strGrade", "Grade", 120),
    textColumn(employeeSalaryIdentityGroup, "strCostCenter", "Cost Center", 140),
    textColumn(employeeSalaryIdentityGroup, "dtDateOfJoining", "Date of Joining", 135),
    textColumn(employeeSalaryIdentityGroup, "dtDateOfExit", "Date of Exit", 125),
    textColumn(employeeSalaryIdentityGroup, "strEmploymentStatus", "Employment Status", 150),
    textColumn(employeeSalaryRevisionGroup, "strSalaryStructure", "Salary Structure", 180),
    textColumn(employeeSalaryRevisionGroup, "dtEffectiveFrom", "Effective From", 130),
    textColumn(employeeSalaryRevisionGroup, "dtEffectiveTo", "Effective To", 125),
    textColumn(employeeSalaryRevisionGroup, "strRevisionReason", "Revision Reason", 240),
  ];
  for (const strGroupCode of componentGroupOrder) {
    const lstGroupColumns = lstComponentColumns.filter((column) => column.strGroupCode === strGroupCode);
    if (!lstGroupColumns.length) continue;
    const strGroup = lstGroupColumns[0].strGroup;
    lstColumns.push(...lstGroupColumns.map((column) =>
      amountColumn(strGroup, `amount.${column.strKey}`, column.strLabel, (row) => row.dicAmounts[column.strKey], rows)));
    if (strGroupCode === "EARNING") {
      lstColumns.push(amountColumn(strGroup, "decGrossMonthly", "Gross Salary", (row) => row.decGrossMonthly, rows));
    }
    if (strGroupCode === "DEDUCTION") {
      lstColumns.push(amountColumn(strGroup, "decTotalDeductions", "Total Deductions", (row) => row.decTotalDeductions, rows));
    }
  }
  if (!lstComponentColumns.some((column) => column.strGroupCode === "EARNING")) {
    lstColumns.push(amountColumn(employeeSalarySummaryGroup, "decGrossMonthly", "Gross Salary", (row) => row.decGrossMonthly, rows));
  }
  lstColumns.push(
    amountColumn(employeeSalarySummaryGroup, "decNetMonthly", "Net Salary", (row) => row.decNetMonthly, rows),
    amountColumn(employeeSalarySummaryGroup, "decCtcMonthly", "Monthly CTC", (row) => row.decCtcMonthly, rows),
    amountColumn(employeeSalarySummaryGroup, "decCtcAnnual", "Annual CTC", (row) => row.decCtcAnnual, rows),
  );
  return lstColumns;
}

/** Current month as "YYYY-MM" (local time), the report's default Effective Month. */
export function currentEffectiveMonth(objToday = new Date()): string {
  return `${objToday.getFullYear()}-${String(objToday.getMonth() + 1).padStart(2, "0")}`;
}
