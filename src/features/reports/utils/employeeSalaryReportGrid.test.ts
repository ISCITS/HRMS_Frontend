import { expect, it } from "vitest";

import type { EmployeeSalaryComponentColumn, EmployeeSalaryReportRow } from "../services/employeeSalaryReportService";
import { registerColumnValue } from "./registerViewExport";
import {
  buildEmployeeSalaryColumns,
  currentEffectiveMonth,
  employeeSalaryFrozenKeys,
  employeeSalaryGroups,
} from "./employeeSalaryReportGrid";

const components: EmployeeSalaryComponentColumn[] = [
  { strKey: "c97", strLabel: "Basic", strComponentCode: "BASIC", strGroupCode: "EARNING", strGroup: "Earnings" },
  { strKey: "c98", strLabel: "House Rent Allowance", strComponentCode: "HRA", strGroupCode: "EARNING", strGroup: "Earnings" },
  { strKey: "c102", strLabel: "Employee PF", strComponentCode: "EMPLOYEE_PF", strGroupCode: "DEDUCTION", strGroup: "Deductions" },
  { strKey: "c101", strLabel: "Employer PF", strComponentCode: "EMPLOYER_PF", strGroupCode: "EMPLOYER_CONTRIBUTION", strGroup: "Employer Contributions" },
];

function row(intID: number, decBasic: number, decHra: number): EmployeeSalaryReportRow {
  return {
    intEmployeeID: intID, strEmployeeCode: `E${intID}`, strEmployeeName: `Employee ${intID}`,
    dtDateOfJoining: "2024-04-01", dtDateOfExit: null, strEmploymentStatus: "Active",
    strDepartment: "QC", strDesignation: null, strLocation: "Noida", strState: null, strAllocationEntity: null,
    strEmployeeCategory: "Staff", strGrade: null, strCostCenter: null, strSalaryStructure: "Staff Salary Structure",
    dtEffectiveFrom: "2026-09-01", dtEffectiveTo: null, blnIsCurrent: true, strRevisionReason: null,
    dicAmounts: { c97: decBasic, c98: decHra, c102: 1800, c101: 1800 },
    decGrossMonthly: decBasic + decHra, decTotalDeductions: 1800, decNetMonthly: decBasic + decHra - 1800,
    decCtcMonthly: decBasic + decHra + 1800, decCtcAnnual: (decBasic + decHra + 1800) * 12,
  };
}

const rows = [row(1, 20000, 9176), row(2, 28600, 14121)];

it("orders columns: employee, revision, earnings + gross, deductions + total, employer, summary", () => {
  const columns = buildEmployeeSalaryColumns(components, rows);
  const labels = columns.filter((column) => column.strAlign === "right").map((column) => `${column.strGroup}:${column.strLabel}`);
  expect(labels).toEqual([
    "Earnings:Basic", "Earnings:House Rent Allowance", "Earnings:Gross Salary",
    "Deductions:Employee PF", "Deductions:Total Deductions",
    "Employer Contributions:Employer PF",
    "Salary Summary:Net Salary", "Salary Summary:Monthly CTC", "Salary Summary:Annual CTC",
  ]);
  expect(columns.slice(0, 2).map((column) => column.strKey)).toEqual(employeeSalaryFrozenKeys);
  expect(employeeSalaryGroups(components)).toEqual([
    "Employee Information", "Salary Revision", "Earnings", "Deductions", "Employer Contributions", "Salary Summary",
  ]);
});

it("formats amounts on screen, totals them, and exports them as numbers", () => {
  const columns = buildEmployeeSalaryColumns(components, rows);
  const basic = columns.find((column) => column.strKey === "amount.c97")!;
  const gross = columns.find((column) => column.strKey === "decGrossMonthly")!;
  expect(basic.fnCell(rows[0], 0)).toBe("20,000.00");
  expect(basic.objTotal).toBe("48,600.00");
  expect(gross.objTotal).toBe("71,897.00");
  expect(registerColumnValue(basic, rows[1])).toBe(28600);
  const joined = columns.find((column) => column.strKey === "dtDateOfJoining")!;
  expect(joined.fnCell(rows[0], 0)).toBe("01/04/2024");
});

it("a component missing for an employee shows blank, not zero", () => {
  const columns = buildEmployeeSalaryColumns(components, rows);
  const hra = columns.find((column) => column.strKey === "amount.c98")!;
  const withoutHra = { ...rows[0], dicAmounts: { c97: 20000 } };
  expect(hra.fnCell(withoutHra, 0)).toBe("");
});

it("uses the current month as the default effective month", () => {
  expect(currentEffectiveMonth(new Date(2026, 11, 12))).toBe("2026-12");
  expect(currentEffectiveMonth(new Date(2027, 0, 1))).toBe("2027-01");
});
