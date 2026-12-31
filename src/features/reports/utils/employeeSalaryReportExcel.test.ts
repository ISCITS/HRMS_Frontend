import { Workbook } from "exceljs";
import { expect, it } from "vitest";

import type { EmployeeSalaryComponentColumn, EmployeeSalaryReportRow } from "../services/employeeSalaryReportService";
import { buildEmployeeReportWorkbook } from "./employeeReportExcel";
import { buildEmployeeSalaryColumns, employeeSalaryFrozenKeys } from "./employeeSalaryReportGrid";

const components: EmployeeSalaryComponentColumn[] = [
  { strKey: "c97", strLabel: "Basic", strComponentCode: "BASIC", strGroupCode: "EARNING", strGroup: "Earnings" },
];
const rows = [1, 2].map((intID): EmployeeSalaryReportRow => ({
  intEmployeeID: intID, strEmployeeCode: `E${intID}`, strEmployeeName: `Employee ${intID}`,
  dtDateOfJoining: null, dtDateOfExit: null, strEmploymentStatus: "Active", strDepartment: null, strDesignation: null,
  strLocation: null, strState: null, strAllocationEntity: null, strEmployeeCategory: null, strGrade: null, strCostCenter: null,
  strSalaryStructure: null, dtEffectiveFrom: "2026-09-01", dtEffectiveTo: null, blnIsCurrent: true, strRevisionReason: null,
  dicAmounts: { c97: intID === 1 ? 20000 : 28600 }, decGrossMonthly: intID === 1 ? 29176 : 42721,
  decTotalDeductions: 0, decNetMonthly: 0, decCtcMonthly: 0, decCtcAnnual: 0,
}));

it("exports with the salary report title, month caption and frozen identity columns", async () => {
  const columns = buildEmployeeSalaryColumns(components, rows);
  const generated = await buildEmployeeReportWorkbook(columns, {
    lstColumnKeys: ["strEmployeeName", "strEmployeeCode", "amount.c97", "decGrossMonthly"],
    lstRows: rows,
  }, {
    companyName: "Test Co", generatedAt: new Date("2026-12-12T05:00:00Z"),
    title: "Employee Salary Report", subtitle: "Effective Month: December 2026", identityKeys: employeeSalaryFrozenKeys,
  });
  const workbook = new Workbook();
  await workbook.xlsx.load(await generated.xlsx.writeBuffer());
  const sheet = workbook.getWorksheet("Employee Salary Report")!;
  expect(sheet.getCell("A2").value).toBe("Employee Salary Report");
  expect(sheet.getCell("A3").value).toBe("Effective Month: December 2026");
  expect(sheet.getRow(6).values).toEqual([undefined, "Employee Name", "Employee Code", "Basic", "Gross Salary"]);
  expect(sheet.getRow(7).values).toEqual([undefined, "Employee 1", "E1", 20000, 29176]);
  expect(sheet.views[0]).toMatchObject({ state: "frozen", xSplit: 2, ySplit: 6 });
});
