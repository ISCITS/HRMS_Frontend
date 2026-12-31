import { describe, expect, it } from "vitest";

import {
  INT_PAYMENT_HOLD_REASON_MAX_LENGTH,
  describePaymentHold,
  filterRowsByPaymentHold,
  isPaymentHeld,
  pruneSelection,
  splitSelectionForHoldActions,
  summarizePaymentHolds,
  validateHoldReason,
} from "./paymentHold";

const lstRows = [
  { intEmployeeID: 1, decNetPayAmount: 30000, blnPaymentHeld: false, strPaymentHoldStatus: null },
  { intEmployeeID: 2, decNetPayAmount: 45000.55, blnPaymentHeld: true, strPaymentHoldStatus: "HELD" as const, strPaymentHoldReason: "Absconding", strPaymentHeldByName: "Payroll Admin", dtPaymentHeldOn: "2026-12-07T10:00:00" },
  { intEmployeeID: 3, decNetPayAmount: 25000, blnPaymentHeld: false, strPaymentHoldStatus: "RELEASED" as const, strPaymentHoldReason: "Docs pending", strPaymentReleaseRemarks: "Cleared", strPaymentReleasedByName: "HR", dtPaymentReleasedOn: "2026-12-08T10:00:00" },
];

describe("payment hold filter", () => {
  it("All shows everyone, On Hold only held, Payable everyone else (released counts as payable)", () => {
    expect(filterRowsByPaymentHold(lstRows, "all").map((r) => r.intEmployeeID)).toEqual([1, 2, 3]);
    expect(filterRowsByPaymentHold(lstRows, "held").map((r) => r.intEmployeeID)).toEqual([2]);
    expect(filterRowsByPaymentHold(lstRows, "not_held").map((r) => r.intEmployeeID)).toEqual([1, 3]);
  });

  it("rows without hold fields are payable", () => {
    expect(isPaymentHeld({})).toBe(false);
    expect(isPaymentHeld(null)).toBe(false);
    expect(filterRowsByPaymentHold([{ intEmployeeID: 9, strPaymentHoldStatus: null }], "not_held")).toHaveLength(1);
  });
});

describe("payment hold totals", () => {
  it("splits counts and net pay between held and payable", () => {
    expect(summarizePaymentHolds(lstRows)).toEqual({
      intHeldCount: 1,
      intPayableCount: 2,
      decHeldNetPay: 45000.55,
      decPayableNetPay: 55000,
    });
  });

  it("treats missing net pay as zero", () => {
    expect(summarizePaymentHolds([{ intEmployeeID: 1, blnPaymentHeld: true, decNetPayAmount: null }]).decHeldNetPay).toBe(0);
  });
});

describe("selection", () => {
  it("offers Hold for selected unheld employees and Release for selected held ones", () => {
    expect(splitSelectionForHoldActions(lstRows, new Set([1, 2, 3]))).toEqual({ lstToHold: [1, 3], lstToRelease: [2] });
    expect(splitSelectionForHoldActions(lstRows, new Set())).toEqual({ lstToHold: [], lstToRelease: [] });
  });

  it("drops selections that are no longer shown, keeping the same set when nothing changed", () => {
    const setSelected = new Set([1, 2]);
    expect(pruneSelection(setSelected, lstRows)).toBe(setSelected);
    expect([...pruneSelection(setSelected, [{ intEmployeeID: 2 }])]).toEqual([2]);
  });
});

describe("hold reason", () => {
  it("is required and limited to 500 characters", () => {
    expect(validateHoldReason("")).not.toBe("");
    expect(validateHoldReason("   ")).not.toBe("");
    expect(validateHoldReason("x".repeat(INT_PAYMENT_HOLD_REASON_MAX_LENGTH + 1))).not.toBe("");
    expect(validateHoldReason(" Absconding ")).toBe("");
  });
});

describe("hold tooltip", () => {
  const fnFormat = (strValue: string | null | undefined) => (strValue ? strValue.slice(0, 10) : "-");

  it("describes a held, a released and a never-held row", () => {
    expect(describePaymentHold(lstRows[1], fnFormat)).toBe("On hold: Absconding · Held by Payroll Admin on 2026-12-07");
    expect(describePaymentHold(lstRows[2], fnFormat)).toBe("Released by HR on 2026-12-08 · Cleared · Earlier hold: Docs pending");
    expect(describePaymentHold(lstRows[0], fnFormat)).toBe("");
  });
});
