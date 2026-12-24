import { describe, expect, it } from "vitest";

import { currentPayrollMonth, formatPayrollMonth, payrollMonthSortValue, payrollRunMonthRange } from "@/lib/payrollMonth";

describe("formatPayrollMonth", () => {
  it("formats as MMM-YYYY", () => {
    expect(formatPayrollMonth("2026-11-01")).toBe("Nov-2026");
    expect(formatPayrollMonth("2026-11")).toBe("Nov-2026");
    expect(formatPayrollMonth("2026-01-01T00:00:00Z")).toBe("Jan-2026");
  });

  it("shows the fallback for empty values", () => {
    expect(formatPayrollMonth(null)).toBe("-");
    expect(formatPayrollMonth("", "")).toBe("");
  });

  it("returns unreadable text unchanged", () => {
    expect(formatPayrollMonth("not a month")).toBe("not a month");
  });

  it("sorts by year then month", () => {
    expect(payrollMonthSortValue("2026-11-01")).toBe(202611);
    expect(payrollMonthSortValue("2026-11-01")).toBeGreaterThan(payrollMonthSortValue("2026-09-01"));
    expect(payrollMonthSortValue(null)).toBe(0);
  });
});

describe("payrollRunMonthRange", () => {
  it("offers April to March of the current financial year", () => {
    expect(payrollRunMonthRange(new Date(2026, 11, 13))).toEqual({ strMin: "2026-04", strMax: "2027-03" });
    expect(payrollRunMonthRange(new Date(2027, 2, 31))).toEqual({ strMin: "2026-04", strMax: "2027-03" });
  });

  it("keeps the previous March available in April", () => {
    expect(payrollRunMonthRange(new Date(2027, 3, 2))).toEqual({ strMin: "2027-03", strMax: "2028-03" });
    expect(payrollRunMonthRange(new Date(2027, 4, 2))).toEqual({ strMin: "2027-04", strMax: "2028-03" });
  });

  it("reads the current month from the local calendar", () => {
    expect(currentPayrollMonth(new Date(2026, 11, 1, 0, 30))).toBe("2026-12");
  });
});
