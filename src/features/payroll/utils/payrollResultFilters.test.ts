import { describe, expect, it } from "vitest";

import {
  getLatestResultMonth,
  getResultRunOptions,
  getResultRunStatusOptions,
  selectResultMonth,
  selectResultRuns,
} from "./payrollResultFilters";

const lstRuns = [
  { strRunCode: "PR-202610-001", strRunName: "OCT-2026 Payroll", dtPayrollMonth: "2026-10-01", strRunStatus: "Finalized" },
  { strRunCode: "PR-202612-001", strRunName: "Dec-2026 Payroll", dtPayrollMonth: "2026-12-12", strRunStatus: "Processed" },
  { strRunCode: "PR-202611-001", strRunName: "NOV-2026 Payroll", dtPayrollMonth: "2026-11-01", strRunStatus: "Draft" },
  { strRunCode: "PR-202611-002", strRunName: "NOV-2026 Payroll", dtPayrollMonth: "2026-11-01", strRunStatus: "Processed" },
];
const dicFilters = { strSearchRun: "", strPayrollMonth: "2026-12", strStatus: "All" };

describe("payroll results filters", () => {
  it("lists every run newest first, keeping runs with the same name apart", () => {
    expect(getResultRunOptions(lstRuns)).toEqual([
      "Dec-2026 Payroll (PR-202612-001)",
      "NOV-2026 Payroll (PR-202611-002)",
      "NOV-2026 Payroll (PR-202611-001)",
      "OCT-2026 Payroll (PR-202610-001)",
    ]);
    expect(getLatestResultMonth(lstRuns)).toBe("2026-12");
    expect(getLatestResultMonth([])).toBe("");
  });

  it("offers only statuses the runs have, in workflow order", () => {
    expect(getResultRunStatusOptions(lstRuns)).toEqual(["Draft", "Processed", "Finalized"]);
  });

  it("moves the month to the picked run's month", () => {
    expect(selectResultRuns(dicFilters, "OCT-2026 Payroll (PR-202610-001)", lstRuns)).toEqual({
      strSearchRun: "OCT-2026 Payroll (PR-202610-001)", strPayrollMonth: "2026-10", strStatus: "All",
    });
  });

  it("clears the month for runs of different months and keeps it for typed text", () => {
    const strTwoRuns = "OCT-2026 Payroll (PR-202610-001), Dec-2026 Payroll (PR-202612-001)";
    expect(selectResultRuns(dicFilters, strTwoRuns, lstRuns).strPayrollMonth).toBe("");
    expect(selectResultRuns(dicFilters, "payroll", lstRuns).strPayrollMonth).toBe("2026-12");
  });

  it("drops picked runs of another month when the month changes", () => {
    const dicPicked = { ...dicFilters, strSearchRun: "Dec-2026 Payroll (PR-202612-001), payroll" };
    expect(selectResultMonth(dicPicked, "2026-11", lstRuns)).toMatchObject({ strSearchRun: "payroll", strPayrollMonth: "2026-11" });
    expect(selectResultMonth(dicPicked, "", lstRuns).strSearchRun).toBe(dicPicked.strSearchRun);
  });
});
