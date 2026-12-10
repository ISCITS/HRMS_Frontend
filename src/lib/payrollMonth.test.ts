import { describe, expect, it } from "vitest";

import { formatPayrollMonth, payrollMonthSortValue } from "@/lib/payrollMonth";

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
