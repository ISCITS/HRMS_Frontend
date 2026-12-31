import { describe, expect, it } from "vitest";

import { buildRunNameLabels, getNextRunName } from "./payrollRunName";

describe("getNextRunName", () => {
  it("follows the suggestion until the user types a name", () => {
    expect(getNextRunName("", "Dec-2026 Payroll", "", "Dec-2026", "")).toBe("Dec-2026 Payroll");
    expect(getNextRunName("Nov-2026 Payroll", "Dec-2026 Sec 58 Payroll", "Nov-2026 Payroll", "Dec-2026", "Nov-2026")).toBe("Dec-2026 Sec 58 Payroll");
  });

  it("changes only the month inside a typed name", () => {
    expect(getNextRunName("Nov-2026 Bonus", "Dec-2026 Payroll", "Nov-2026 Payroll", "Dec-2026", "Nov-2026")).toBe("Dec-2026 Bonus");
    expect(getNextRunName("Diwali Bonus", "Dec-2026 Payroll", "Nov-2026 Payroll", "Dec-2026", "Nov-2026")).toBe("Diwali Bonus");
  });
});

describe("buildRunNameLabels", () => {
  it("shows the name only, whichever way the label is written", () => {
    expect(buildRunNameLabels(["Nov-2026 Azad Payroll (PR-202611-002) · Finalized", "PR-202611-001 - Nov-2026 Payroll"]))
      .toEqual(["Nov-2026 Azad Payroll", "Nov-2026 Payroll"]);
  });

  it("keeps the code when two runs share a name", () => {
    expect(buildRunNameLabels(["Nov-2026 Payroll (PR-1) · Draft", "Nov-2026 Payroll (PR-2) · Draft"]))
      .toEqual(["Nov-2026 Payroll (PR-1)", "Nov-2026 Payroll (PR-2)"]);
  });
});