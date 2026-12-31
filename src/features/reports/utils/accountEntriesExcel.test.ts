import { beforeAll, describe, expect, it } from "vitest";

import type { AccountEntryRow, JournalVoucher } from "@/features/reports/services/accountEntriesReportService";

import { pickVoucherView, postingStatus, voucherStatus, voucherViews } from "./accountVoucherViews";
import { accountEntriesFileName, buildAccountEntriesWorkbook, buildJournalVoucherWorkbook, voucherFileName } from "./accountEntriesExcel";

function makeRow(dicOverrides: Partial<AccountEntryRow>): AccountEntryRow {
  return {
    intID: 1, strSite: "AZAD AUTOMOBILES PRIVATE LIMITED", strPayCode: "101", strDescription: "BASIC", strPaymentMode: "Current Payment",
    strEmployeeCategory: "Staff", strDrAccountCode: "0401001", strDrAccountDescription: "Salary", strCrAccountCode: "2001", strCrAccountDescription: "Salary Payable",
    strTransactionMode: "Payments", blnMapped: true, strIssue: "", decAmount: 100.1,
    ...dicOverrides,
  };
}

// The first load of the Excel library alone can take longer than a test may.
beforeAll(async () => { await import("exceljs"); }, 60_000);

describe("account entries Excel", () => {
  it("has the client's headers plus Amount, text codes and a total", async () => {
    const objSheet = (await buildAccountEntriesWorkbook([
      makeRow({}),
      makeRow({ intID: 2, strPayCode: "", strDrAccountCode: "", strCrAccountCode: "", blnMapped: false, decAmount: 200.2 }),
    ])).worksheets[0];
    const values = (intRow: number) => Array.from({ length: 11 }, (_, intIndex) => objSheet.getRow(intRow).getCell(intIndex + 1).value);

    expect(values(1)).toEqual([
      "Site", "Pay Code", "Description", "Payment Mode:", "Employee Category", "Dr. Account Code", "Account Code Desc",
      "Cr. Account Code", "Account Code Desc", "Transaction Mode ", "Amount",
    ]);
    expect(objSheet.getCell("B2").value).toBe("101");
    expect(objSheet.getCell("F2").value).toBe("0401001");
    expect(objSheet.getCell("K2").value).toBe(100.1);
    expect(objSheet.getCell("K2").numFmt).toBe("0.00");
    expect(objSheet.getCell("A2").fill).toBeUndefined();
    expect(objSheet.getCell("A3").fill).toMatchObject({ fgColor: { argb: "FFFFF2CC" } });
    expect([objSheet.getCell("A4").value, objSheet.getCell("K4").value]).toEqual(["Total", 300.3]);
    expect(objSheet.rowCount).toBe(4);
  });

  it("writes the journal voucher in the client's layout, one sheet per site", async () => {
    const makeVoucher = (strSiteCode: string, blnDraft = false) => ({
      strKey: "current", strLabel: "", intSavedID: null, intDifference: null, blnDraft, strTitle: "Journal Voucher Detail Report",
      strSiteCode, strCompanyName: "AZAD AUTOMOBILES PRIVATE LIMITED", decDebitTotal: 938885.5, decCreditTotal: 938885.5,
      lstLines: [
        { strAccountCode: "408201", strAccountDescription: "Basic Paid to Workmen", strAccountType: "Expense", decDebit: 820742.5, decCredit: 0 },
        { strAccountCode: "100915", strAccountDescription: "Wages & Salaries Payable-New", strAccountType: "Salary Payable", decDebit: 118143, decCredit: 938885.5 },
      ],
    });
    // The second code is the same to Excel, and too long.
    const strLong = "A VERY LONG SITE CODE / WITH SIGNS [X]";
    const lstSheets = (await buildJournalVoucherWorkbook([makeVoucher("AZAD"), makeVoucher("azad"), makeVoucher(strLong)], "2026-10")).worksheets;
    expect(lstSheets.map((objSheet) => objSheet.name).slice(0, 2)).toEqual(["AZAD Oct-2026", "2 azad Oct-2026"]);
    expect(lstSheets[2].name.length).toBeLessThanOrEqual(31);
    const objSheet = lstSheets[0];
    const values = (intRow: number) => [1, 2, 3].map((intColumn) => objSheet.getRow(intRow).getCell(intColumn).value);
    expect([objSheet.getCell("A1").value, objSheet.getCell("A2").value]).toEqual(["Journal Voucher Detail Report", "AZAD (AZAD AUTOMOBILES PRIVATE LIMITED)"]);
    expect(objSheet.getCell("C1").isMerged && objSheet.getCell("C2").isMerged).toBe(true);
    expect(values(3)).toEqual(["Account Code and Description", "Domestic Currency (Dr)", "Domestic Currency (Cr)"]);
    expect(values(4)).toEqual(["408201 ( Basic Paid to Workmen )", 820742.5, 0]);
    expect(values(6).slice(1)).toEqual([{ formula: "SUM(B4:B5)", result: 938885.5 }, { formula: "SUM(C4:C5)", result: 938885.5 }]);
    expect(objSheet.getCell("B4").numFmt).toBe("#,##0.00");
    expect(voucherFileName([makeVoucher("AZAD")], "2026-10")).toBe("JournalVoucher_AZAD_Oct-2026.xlsx");
    expect(voucherFileName([makeVoucher("AZAD"), makeVoucher("RPL", true)], "2026-10")).toBe("DRAFT_JournalVoucher_All_Oct-2026.xlsx");
  });

  it("shows the latest saved voucher, and marks what is not posted as a draft", async () => {
    const line = (decDebit: number) => ({ lstLines: [{ strAccountCode: "1", strAccountDescription: "A", strAccountType: "Expense", decDebit, decCredit: 0 }], decDebitTotal: decDebit, decCreditTotal: decDebit });
    const saved = (intSequence: number) => ({ ...line(intSequence), intID: intSequence + 10, intSequence, strVoucherTitle: "JV", strSiteCode: "OLD", strCompanyName: "C", dtSavedOn: "2026-11-02T10:00:00Z", strSavedBy: "Asha" });
    const objReport = { strVoucherTitle: "JV", blnReady: true };
    const objLive: JournalVoucher = { ...line(9), intAllocationEntityID: 4, strSiteCode: "AZAD", strCompanyName: "C", decMissing: 0, lstSaved: [], dicDifference: null, strVersion: "v" };
    const shown = (objVoucher: JournalVoucher, strKey = "") => pickVoucherView(voucherViews(objVoucher, objReport), strKey);

    expect(shown(objLive)).toMatchObject({ strKey: "current", blnDraft: false });
    expect(voucherStatus(objLive, true).strLabel).toBe("Ready to post");
    expect(voucherStatus(objLive, false).strLabel).toBe("Draft");

    const objChanged = { ...objLive, lstSaved: [saved(1), saved(2)], dicDifference: line(5) };
    expect(voucherStatus({ ...objChanged, dicDifference: null }, false).strLabel).toBe("Saved");
    expect(voucherStatus(objChanged, true).strLabel).toBe("Changed since saved");
    const lstViews = voucherViews(objChanged, objReport);
    expect(lstViews.map((objView) => [objView.strLabel, objView.blnDraft])).toEqual([["Voucher 1", false], ["Difference 2", false], ["Difference 3 (not saved)", true], ["Current entries", true]]);
    // A saved voucher keeps the site code it was saved with.
    expect(voucherFileName([shown(objChanged)], "2026-10")).toBe("JournalVoucher_OLD_Oct-2026_Difference-2.xlsx");
    expect(voucherFileName([shown(objChanged, "difference")], "2026-10")).toBe("DRAFT_JournalVoucher_AZAD_Oct-2026_Difference-3.xlsx");
    const lstSheets = (await buildJournalVoucherWorkbook(lstViews.slice(0, 2), "2026-10")).worksheets;
    expect(lstSheets.map((objSheet) => objSheet.name)).toEqual(["OLD Oct-2026", "OLD Oct-2026 Diff 2"]);
    expect(lstSheets[1].getCell("A1").value).toBe("JV - Difference 2");
  });

  it("tells where a voucher stands in the accounts system", () => {
    const posting = (strStatus: "POSTED" | "FAILED" | "UNCONFIRMED", strReferenceNo = "") => postingStatus({ strStatus, strReferenceNo, blnManual: false, strMessage: "", dtUpdatedOn: "", strUpdatedBy: "" })?.strLabel;
    expect([postingStatus(null), posting("POSTED", "JV-7"), posting("POSTED"), posting("FAILED"), posting("UNCONFIRMED")]).toEqual([null, "Posted: JV-7", "Posted", "Not posted", "Posting not confirmed"]);
  });

  it("names the file by site and month", () => {
    expect(accountEntriesFileName([makeRow({})], "2026-10")).toBe("AccountEntries_AZAD AUTOMOBILES PRIVATE LIMITED_Oct-2026.xlsx");
    expect(accountEntriesFileName([makeRow({}), makeRow({ strSite: "PUNE" })], "2026-10")).toBe("AccountEntries_All_Oct-2026.xlsx");
  });
});
