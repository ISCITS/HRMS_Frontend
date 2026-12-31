import { expect, it } from "vitest";

import { groupReportMenu, reportCategoryName } from "./reportMenuGrouping";

type Node = { code: string; name: string; route: string | null; children: Node[] };
const leaf = (code: string, name: string, route: string): Node => ({ code, name, route, children: [] });

it("Reporting Hub lists Employee Salary Report in Employee Information, after Employee Report", () => {
  // Tenant 11 menu rows: every report directly under Reports, no Employee Information parent row.
  const { categories, other } = groupReportMenu([
    leaf("SALARY_REGISTER", "Salary Register", "/reports/salary-register"),
    leaf("EMPLOYEE_SALARY_REPORT", "Employee Salary Report", "/reports/employee-salary"),
    leaf("EMPLOYEE_REPORT", "Employee Report", "/reports/employee-report"),
  ], (node) => node);

  expect(other).toEqual([]);
  expect(categories.map(({ name }) => reportCategoryName(name))).toEqual(["Employee Information", "Payroll"]);
  expect(categories[0].reports.map((node) => node.code)).toEqual(["EMPLOYEE_REPORT", "EMPLOYEE_SALARY_REPORT"]);
});
