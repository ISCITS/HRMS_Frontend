import { describe, expect, it } from "vitest";

import { getJoinerExcessDays } from "@/features/payroll/utils/joinerPayableDays";

const dicBase = {
  dtDateOfJoining: "2026-11-12", dtPayrollMonth: "2026-11-01", decPayableDays: 30, decPaidDays: null, decLwpDays: null, decLopDays: null, strSource: "",
};

describe("getJoinerExcessDays", () => {
  it("flags more days than a mid-month joiner can have", () => {
    expect(getJoinerExcessDays(dicBase)).toEqual({ intMaxDays: 19, decPaidDays: 30 });
    expect(getJoinerExcessDays({ ...dicBase, decPayableDays: 19 })).toBeNull();
  });

  it("uses the days actually paid after LWP, except for imported net days", () => {
    expect(getJoinerExcessDays({ ...dicBase, decLwpDays: 11 })).toBeNull();
    expect(getJoinerExcessDays({ ...dicBase, decPayableDays: 20, decPaidDays: 20, decLwpDays: 5, strSource: "CLIENT_PAYABLE_DAYS_IMPORT" })).toEqual({ intMaxDays: 19, decPaidDays: 20 });
  });

  it("ignores other employees and empty days", () => {
    expect(getJoinerExcessDays({ ...dicBase, dtDateOfJoining: "2026-11-01" })).toBeNull();
    expect(getJoinerExcessDays({ ...dicBase, dtDateOfJoining: "2026-10-12" })).toBeNull();
    expect(getJoinerExcessDays({ ...dicBase, dtDateOfJoining: null })).toBeNull();
    expect(getJoinerExcessDays({ ...dicBase, decPayableDays: null })).toBeNull();
  });
});
