import type { SalaryRegisterColumn } from "./salaryRegisterExcel";
import type { SalaryRegisterRow } from "../services/salaryRegisterReportService";

const amountFormat = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function reportColumnGroup(column: SalaryRegisterColumn): string {
  if (column.strKey === "decTotalPresentDays") return "Attendance";
  if (column.strKey.startsWith("pay:")) return "Earnings";
  if (column.strKey.startsWith("rec:") || ["decSystemTds", "strTdsSource"].includes(column.strKey)) return "Deductions";
  if (column.strKind === "amount") return "Summary";
  return "Employee Information";
}
export function reportCellValue(column: SalaryRegisterColumn, row: SalaryRegisterRow, index: number): string {
  if (column.strKind !== "amount") return column.fnScreen(row, index);
  const value = column.fnExcel(row, index);
  return typeof value === "number" ? amountFormat.format(value) : String(value ?? "");
}
export function reportColumnTotal(column: SalaryRegisterColumn, rows: SalaryRegisterRow[]): string {
  if (!column.fnTotal) return "";
  const values = rows.map((row, index) => column.fnExcel(row, index));
  if (values.includes("Not yet computed")) return "Not yet computed";
  if (!values.some((value) => typeof value === "number")) return "—";
  return amountFormat.format(column.fnTotal(rows));
}
