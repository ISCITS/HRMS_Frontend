import { describe, expect, it } from "vitest";

import { formatPayrollRunStatus } from "@/features/payroll/utils/payrollInputListSearch";

describe("formatPayrollRunStatus", () => {
  it("shows the run status, and Locked only for an open run", () => {
    expect(formatPayrollRunStatus("DRAFT", false)).toBe("Draft");
    expect(formatPayrollRunStatus("processed", true)).toBe("Processed - Locked");
    expect(formatPayrollRunStatus("FINALIZED", true)).toBe("Finalized");
    expect(formatPayrollRunStatus("", false)).toBe("");
    expect(formatPayrollRunStatus("ON_HOLD", false)).toBe("On_hold");
  });
});
