import { describe, expect, it } from "vitest";
import { buildSalaryRegisterColumns } from "./salaryRegisterExcel";
import { buildSalaryRegisterArrearLayout } from "./salaryRegisterArrearLayout";
import { reportCellValue, reportColumnGroup, reportColumnTotal } from "./salaryRegisterViewer";
import type { SalaryRegisterRow } from "../services/salaryRegisterReportService";

const layout = buildSalaryRegisterArrearLayout(["Basic"], ["PF"], [], true);
const columns = buildSalaryRegisterColumns(layout);
const column = (key: string) => columns.find((entry) => entry.strKey === key)!;
const row = (overrides: Partial<SalaryRegisterRow> = {}) => ({
  intEmployeeID: 1, strEmployeeName: "Asha", strEmployeeCode: "E001",
  dicPayments: { Basic: 150000 }, dicRecoveries: { PF: 12000 },
  decGrossEarning: 150000, decGrossDeduction: 12000, decNetEarning: 138000,
  blnStatutoryPending: false, ...overrides,
} as SalaryRegisterRow);

describe("Salary Register viewer figures", () => {
  it("formats amounts with Indian grouping and two decimal places", () => {
    expect(reportCellValue(column("pay:Basic"), row(), 0)).toBe("1,50,000.00");
  });
  it("distinguishes zero, missing, unknown and not yet computed values", () => {
    expect(reportCellValue(column("pay:Basic"), row({ dicPayments: { Basic: 0 } }), 0)).toBe("0.00");
    expect(reportCellValue(column("pay:Basic"), row({ dicPayments: {} }), 0)).toBe("");
    expect(reportCellValue(column("decTotalPresentDays"), row({ decTotalPresentDays: null }), 0)).toBe("-");
    expect(reportCellValue(column("decNetEarning"), row({ blnStatutoryPending: true }), 0)).toBe("Not yet computed");
  });
  it("totals the entire result set and retains pending totals", () => {
    expect(reportColumnTotal(column("decNetEarning"), Array.from({ length: 25 }, () => row()))).toBe("34,50,000.00");
    expect(reportColumnTotal(column("decNetEarning"), [row(), row({ blnStatutoryPending: true })])).toBe("Not yet computed");
    expect(reportColumnTotal(column("pay:Basic"), [row({ dicPayments: {} })])).toBe("—");
  });
  it("assigns dynamic components and identity fields to their header groups", () => {
    expect(reportColumnGroup(column("pay:Basic"))).toBe("Earnings");
    expect(reportColumnGroup(column("rec:PF"))).toBe("Deductions");
    expect(reportColumnGroup(column("strEmployeeName"))).toBe("Employee Information");
    expect(reportColumnGroup(column("decTotalPresentDays"))).toBe("Attendance");
    expect(reportColumnGroup(column("decGrossEarning"))).toBe("Earnings");
    expect(reportColumnGroup(column("decGrossDeduction"))).toBe("Deductions");
    expect(reportColumnGroup(column("decNetEarning"))).toBe("Summary");
  });
});
