import { describe, expect, it } from "vitest";
import {
  buildFNFLeaveOverrideForm,
  describeFNFLeaveSource,
  previewFNFLeaveDaysAmount,
  validateFNFLeaveOverride,
} from "@/features/payroll/utils/fnfLeaveEncashment";
import type { FNFLeaveEncashmentRow } from "@/features/payroll/types";

const objBalanceRow: FNFLeaveEncashmentRow = {
  strLeaveTypeCode: "EL",
  strLeaveTypeName: "Earned Leave",
  decBalanceOnLwd: 14,
  blnEncashable: true,
  decSystemDays: 14,
  decSystemAmount: 35000,
  objOverride: null,
  objPaid: { decDays: 14, decAmount: 35000 },
};

describe("fnfLeaveEncashment", () => {
  it("validates days and amount overrides", () => {
    const objBase = { strLeaveTypeCode: "EL", strMode: "DAYS" as const, strDays: "24.5", strAmount: "", strReason: "Client sheet" };
    expect(validateFNFLeaveOverride(objBase)).toBe("");
    expect(validateFNFLeaveOverride({ ...objBase, strDays: "0" })).toMatch(/more than 0/);
    expect(validateFNFLeaveOverride({ ...objBase, strDays: "1.234" })).toMatch(/2 decimals/);
    expect(validateFNFLeaveOverride({ ...objBase, strReason: " " })).toMatch(/reason/);
    expect(validateFNFLeaveOverride({ ...objBase, strMode: "AMOUNT", strAmount: "0", strDays: "" })).toBe("");
    expect(validateFNFLeaveOverride({ ...objBase, strMode: "AMOUNT", strAmount: "" })).toMatch(/amount/);
    expect(validateFNFLeaveOverride({ ...objBase, strLeaveTypeCode: "" })).toMatch(/leave type/);
  });

  it("previews the amount of a days override at the per-day rate", () => {
    expect(previewFNFLeaveDaysAmount("24.5", 2500)).toBe(61250);
    expect(previewFNFLeaveDaysAmount("abc", 2500)).toBeNull();
    expect(previewFNFLeaveDaysAmount("5", 0)).toBeNull();
  });

  it("prefills the form and describes the source", () => {
    expect(buildFNFLeaveOverrideForm(objBalanceRow)).toMatchObject({ strMode: "DAYS", strDays: "14", strReason: "" });
    const objOverridden = { ...objBalanceRow, objOverride: { strMode: "AMOUNT" as const, decDays: 24.5, decAmount: 61250, strReason: "Client", dtLastModifiedOn: null } };
    expect(buildFNFLeaveOverrideForm(objOverridden)).toMatchObject({ strMode: "AMOUNT", strAmount: "61250", strDays: "24.5", strReason: "Client" });
    expect(buildFNFLeaveOverrideForm(null).strLeaveTypeCode).toBe("EL");
    expect(describeFNFLeaveSource(objBalanceRow)).toBe("Leave balance");
    expect(describeFNFLeaveSource(objOverridden)).toBe("HR amount");
    expect(describeFNFLeaveSource({ ...objBalanceRow, decBalanceOnLwd: null })).toBe("No leave balance");
  });
});
