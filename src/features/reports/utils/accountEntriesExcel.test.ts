import { beforeAll, describe, expect, it } from "vitest";

import type { AccountEntryRow } from "@/features/reports/services/accountEntriesReportService";

import { accountEntriesFileName, buildAccountEntriesWorkbook } from "./accountEntriesExcel";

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

  it("names the file by site and month", () => {
    expect(accountEntriesFileName([makeRow({})], "2026-10")).toBe("AccountEntries_AZAD AUTOMOBILES PRIVATE LIMITED_Oct-2026.xlsx");
    expect(accountEntriesFileName([makeRow({}), makeRow({ strSite: "PUNE" })], "2026-10")).toBe("AccountEntries_All_Oct-2026.xlsx");
  });
});
