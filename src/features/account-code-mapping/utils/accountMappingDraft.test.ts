import { describe, expect, it } from "vitest";

import type { AccountMappingRecord, MissingAccountCode, PayCodeRecord } from "@/features/account-code-mapping/services/accountCodeMappingService";
import { addDrafts, buildDrafts, collectChanges } from "./accountMappingDraft";

const saved = (intID: number, strPayCode: string, strEmployeeCategory: string, blnIsActive = true): AccountMappingRecord => ({
  intID, intAllocationEntityID: 4, strSiteName: "AZAD", strEntityName: "AZAD", intPayCodeID: Number(strPayCode), strPayCode, strDescription: `D${strPayCode}`,
  strPaymentMode: "Current Payment", strEmployeeCategory, intDrAccountID: 1, strDrAccountCode: "408701", strDrAccountDescription: "Dr", intCrAccountID: 2,
  strCrAccountCode: "100915", strCrAccountDescription: "Cr", strTransactionMode: "Payments", blnIsActive,
});
const missing = (intID: number, intPayCodeID: number | null, strEmployeeCategory: string): MissingAccountCode => ({
  intID, intPayCodeID, strPayCode: intPayCodeID ? String(intPayCodeID) : "", strDescription: "X", strComponentKey: "X", strPaymentMode: "Current Payment",
  strEmployeeCategory, strTransactionMode: "Payments", strIssue: "No account mapping", decAmount: 100,
});
const objPayCode: PayCodeRecord = { intID: 101, strPayCode: "101", strDescription: "BASIC", strClientPayCode: "", strClientDescription: "", lstComponentKeys: [] };
const lstSaved = [saved(1, "1802", "Staff"), saved(2, "101", "Staff"), saved(3, "101", "Worker (P)", false)];

describe("account mapping grid", () => {
  it("sorts by pay code number and shows missing amounts, reusing a switched-off row", () => {
    const lstDrafts = buildDrafts(lstSaved, [missing(1, 101, "Consultant"), missing(2, 101, "WORKER P"), missing(3, null, "Staff")]);
    expect(lstDrafts.map((objRow) => [objRow.strPayCode, objRow.strEmployeeCategory])).toEqual([
      ["101", "Consultant"], ["101", "Staff"], ["101", "Worker (P)"], ["1802", "Staff"], ["", "Staff"],
    ]);
    expect(lstDrafts[2]).toMatchObject({ intID: 3, strIssue: "This row is inactive.", decAmount: 100 });
  });

  it("saves nothing until something changes, then only the changed rows", () => {
    const lstDrafts = buildDrafts(lstSaved, [missing(1, 101, "Consultant")]);
    expect(collectChanges(lstDrafts, lstSaved).intCount).toBe(0);
    const lstChanged = lstDrafts
      .filter((objRow) => objRow.intID !== 1)
      .map((objRow) => (objRow.intID === 2 ? { ...objRow, intDrAccountID: 9 } : objRow.intID === null ? { ...objRow, intDrAccountID: 5, intCrAccountID: 6 } : objRow));
    const objChanges = collectChanges(lstChanged, lstSaved);
    expect(objChanges.lstDeletedIDs).toEqual([1]);
    expect(objChanges.lstRows.map((objRow) => [objRow.intID, objRow.intDrAccountID])).toEqual([[null, 5], [2, 9]]);
    expect(objChanges.setInvalid.size).toBe(0);
  });

  it("flags half filled rows and equal accounts", () => {
    const lstDrafts = buildDrafts(lstSaved, [missing(1, 101, "Consultant")])
      .map((objRow) => (objRow.intID === null ? { ...objRow, intDrAccountID: 5 } : objRow.intID === 2 ? { ...objRow, intDrAccountID: 2 } : objRow));
    expect(collectChanges(lstDrafts, lstSaved).setInvalid).toEqual(new Set(["missing-1", "saved-2"]));
  });

  it("adds every mode and category once and fills missing rows in place", () => {
    const objResult = addDrafts(buildDrafts(lstSaved, [missing(1, 101, "Consultant")]), objPayCode, ["Current Payment", "Arrear Payment"], ["Staff", "Consultant"], 7, 8);
    expect([objResult.intAdded, objResult.intSkipped]).toEqual([3, 1]);
    expect(objResult.lstDrafts).toHaveLength(6);
    expect(objResult.lstDrafts.find((objRow) => objRow.strKey === "missing-1")).toMatchObject({ intDrAccountID: 7, intCrAccountID: 8 });
    expect(collectChanges(objResult.lstDrafts, lstSaved).lstRows).toHaveLength(3);
  });
});
