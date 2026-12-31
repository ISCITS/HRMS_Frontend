import { describe, expect, it } from "vitest";

import {
  buildPayslipFilterOptions,
  buildPayslipFilterOptionsFromLookup,
  filterPayslipRows,
  formatPayslipMonthOption,
  getPayslipMonthKeys,
  getPayslipRunServerFilter,
  hasPayslipSearchCriteria,
  type PayslipFilterRow,
  type PayslipFilterValues,
} from "./payslipListFilters";

function row(strEmployeeCode: string, strRunCode: string, strRunName: string, dtPayrollMonth: string): PayslipFilterRow {
  return { strEmployeeCode, strEmployeeName: `Employee ${strEmployeeCode}`, strRunCode, strRunName, dtPayrollMonth, strPayslipStatus: "Processed" };
}

// The same run name is used in different months.
const lstRows = [
  row("E1", "PR-202609-003", "Sept 2026 Payroll", "2026-09-11"),
  row("E1", "PR-202604-003", "Sept 2026 Payroll", "2026-04-01"),
  row("E2", "PR-202608-001", "Aug 2026 Payroll", "2026-08-01"),
  row("E2", "PR-202609-001", "Sept 2026 Payroll for loan recovery", "2026-09-01"),
];

const dicNoFilters: PayslipFilterValues = {
  strSearchEmployee: "", strSearchRun: "", strPayrollMonth: "", strStatus: "All", strDepartment: "", strLocation: "",
};

describe("payslip list filters", () => {
  it("offers one option per run (name and code) and every month, newest first", () => {
    const dicOptions = buildPayslipFilterOptions(lstRows, dicNoFilters);
    expect(dicOptions.lstRuns).toEqual([
      "Sept 2026 Payroll (PR-202609-003)",
      "Sept 2026 Payroll for loan recovery (PR-202609-001)",
      "Aug 2026 Payroll (PR-202608-001)",
      "Sept 2026 Payroll (PR-202604-003)",
    ]);
    expect(dicOptions.lstMonths).toEqual(["Sep 2026", "Aug 2026", "Apr 2026"]);
  });

  it("lists only the chosen month's runs and the chosen run's months", () => {
    const dicOptions = buildPayslipFilterOptions(lstRows, { strSearchRun: "Sept 2026 Payroll (PR-202604-003)", strPayrollMonth: "Sep 2026" });
    expect(dicOptions.lstRuns).toEqual(["Sept 2026 Payroll (PR-202609-003)", "Sept 2026 Payroll for loan recovery (PR-202609-001)"]);
    expect(dicOptions.lstMonths).toEqual(["Apr 2026"]);
  });

  it("matches a chosen run exactly, not every run with the same name", () => {
    const lstFound = filterPayslipRows(lstRows, { ...dicNoFilters, strSearchRun: "Sept 2026 Payroll (PR-202609-003)" });
    expect(lstFound.map((dicRow) => dicRow.strRunCode)).toEqual(["PR-202609-003"]);
  });

  it("still finds runs by typed text or code", () => {
    expect(filterPayslipRows(lstRows, { ...dicNoFilters, strSearchRun: "loan" }).map((dicRow) => dicRow.strRunCode)).toEqual(["PR-202609-001"]);
    expect(filterPayslipRows(lstRows, { ...dicNoFilters, strSearchRun: "pr-202608-001" })).toHaveLength(1);
  });

  it("filters by chosen or typed month, and by month and employee together", () => {
    expect(filterPayslipRows(lstRows, { ...dicNoFilters, strPayrollMonth: "Sep 2026" })).toHaveLength(2);
    expect(filterPayslipRows(lstRows, { ...dicNoFilters, strPayrollMonth: "2026-04" })).toHaveLength(1);
    expect(filterPayslipRows(lstRows, { ...dicNoFilters, strPayrollMonth: "Sep 2026, Aug 2026", strSearchEmployee: "E2" })).toHaveLength(2);
  });

  it("reads month options back as month keys", () => {
    expect(getPayslipMonthKeys("Sep 2026, 2026-04, September 2025")).toEqual(["2026-09", "2026-04", "2025-09"]);
    expect(formatPayslipMonthOption("2026-12")).toBe("Dec 2026");
  });
});

describe("picked values match exactly, typed text by contains", () => {
  const lstPeople: PayslipFilterRow[] = [
    { ...row("1000003", "R1", "Nov Payroll", "2026-11-01"), strDepartmentName: "Production", strLocationName: "Noida" },
    { ...row("10000037", "R1", "Nov Payroll", "2026-11-01"), strDepartmentName: "Production Support", strLocationName: "Noida Sec 63" },
    { ...row("2000001", "R1", "Nov Payroll", "2026-11-01"), strDepartmentName: "Accounts", strLocationName: "Delhi", strPayslipStatus: "Finalized" },
  ];
  const codes = (dicFilters: Partial<PayslipFilterValues>) =>
    filterPayslipRows(lstPeople, { ...dicNoFilters, ...dicFilters }).map((dicRow) => dicRow.strEmployeeCode);

  it("employee code, department and location pick only that value", () => {
    expect(codes({ strSearchEmployee: "1000003" })).toEqual(["1000003"]);
    expect(codes({ strSearchEmployee: "10000037 - Employee 10000037" })).toEqual(["10000037"]);
    expect(codes({ strDepartment: "Production" })).toEqual(["1000003"]);
    expect(codes({ strLocation: "Noida" })).toEqual(["1000003"]);
    expect(codes({ strDepartment: "Production, Accounts" })).toEqual(["1000003", "2000001"]);
    expect(codes({ strStatus: "Finalized" })).toEqual(["2000001"]);
  });

  it("typed text that is no exact value still matches by contains", () => {
    expect(codes({ strDepartment: "produc" })).toEqual(["1000003", "10000037"]);
    expect(codes({ strSearchEmployee: "100000" })).toEqual(["1000003", "10000037"]);
  });

  it("filters combine", () => {
    expect(codes({ strDepartment: "Production Support", strLocation: "Noida" })).toEqual([]);
    expect(codes({ strDepartment: "Production Support", strLocation: "Noida Sec 63" })).toEqual(["10000037"]);
  });

  it("sends a picked run's code to the server, typed text as typed", () => {
    expect(getPayslipRunServerFilter("Nov Payroll (PR-202611-001), Oct Payroll (PR-202610-001)")).toBe("PR-202611-001,PR-202610-001");
    expect(getPayslipRunServerFilter("loan")).toBe("loan");
    expect(getPayslipRunServerFilter("")).toBe("");
  });
});

describe("payslip search-first screen", () => {
  it("needs an employee, month, run, department or location before loading", () => {
    expect(hasPayslipSearchCriteria({ strSearchEmployee: "", strPayrollMonth: "" })).toBe(false);
    expect(hasPayslipSearchCriteria({ strSearchEmployee: "E001", strPayrollMonth: "" })).toBe(true);
    expect(hasPayslipSearchCriteria({ strSearchEmployee: "", strPayrollMonth: "Sep 2026" })).toBe(true);
    expect(hasPayslipSearchCriteria({ strSearchEmployee: "", strPayrollMonth: "", strSearchRun: "Nov Payroll (R1)" })).toBe(true);
    expect(hasPayslipSearchCriteria({ strSearchEmployee: "", strPayrollMonth: "", strDepartment: "Accounts" })).toBe(true);
    expect(hasPayslipSearchCriteria({ strSearchEmployee: "", strPayrollMonth: "", strLocation: "Delhi" })).toBe(true);
  });

  it("builds dropdowns from the light lookup", () => {
    const dicOptions = buildPayslipFilterOptionsFromLookup(
      {
        lstEmployees: [{ intEmployeeID: 1, strEmployeeCode: "E001", strEmployeeName: "Asha", strDepartmentName: "HR", strLocationName: "Pune" }],
        lstRuns: [
          { strRunCode: "R1", strRunName: "Aug Payroll", dtPayrollMonth: "2026-08-01", strPayslipStatus: "Finalized" },
          { strRunCode: "R2", strRunName: "Sep Payroll", dtPayrollMonth: "2026-09-01", strPayslipStatus: "Processed" },
        ],
      },
      { strSearchRun: "", strPayrollMonth: "Sep 2026" }
    );
    // One option per employee: "code - name", not the code and the name again on their own.
    expect(dicOptions.lstEmployees).toEqual(["E001 - Asha"]);
    expect(dicOptions.lstMonths).toEqual(["Sep 2026", "Aug 2026"]);
    expect(dicOptions.lstRuns).toEqual(["Sep Payroll (R2)"]);
    expect(dicOptions.lstDepartments).toEqual(["HR"]);
    expect(dicOptions.lstStatuses).toEqual(["Finalized", "Processed"]);
  });
});

describe("payroll run filter labels", () => {
  it("shows the run name only, with the code only when two runs share a name", async () => {
    const { buildPayslipRunFilterOptions } = await import("./payslipListFilters");
    expect(buildPayslipRunFilterOptions(["Jan-2027 Payroll (PR-202701-001)", "Jan-2027 Bonus (PR-202701-002)"])).toEqual([
      { strValue: "Jan-2027 Payroll (PR-202701-001)", strLabel: "Jan-2027 Payroll" },
      { strValue: "Jan-2027 Bonus (PR-202701-002)", strLabel: "Jan-2027 Bonus" },
    ]);
    expect(buildPayslipRunFilterOptions(["Sept 2026 Payroll (PR-1)", "Sept 2026 Payroll (PR-2)"]).map((objOption) => objOption.strLabel))
      .toEqual(["Sept 2026 Payroll (PR-1)", "Sept 2026 Payroll (PR-2)"]);
  });
});
