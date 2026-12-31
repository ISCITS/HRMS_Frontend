import { describe, expect, it } from "vitest";

import type { SalaryRegisterRow } from "@/features/reports/services/salaryRegisterReportService";

import { buildSalaryRegisterCompanyWorkbook, companyRegisterFileName } from "./salaryRegisterCompanyExcel";

function makeRow(dicOverrides: Partial<SalaryRegisterRow>): SalaryRegisterRow {
  return {
    intEmployeeID: 1, strEmployeeCode: "30000006", strEmployeeName: "Prem Singh", strDepartment: "ADMIN",
    strDesignation: "PEON", strLocation: null, strAllocationEntity: "AZAD", strEmployeeCategory: "WP",
    strState: null, strPayCycle: "Monthly", strEmploymentStatus: "Active", strCostCenter: "Cost Code1", strGrade: "Default",
    strPaymentMode: "Bank", strWorkgroup: "ADMIN", strBankName: "ICICI BANK", strBranchName: "PUNE", strAccountNumber: "0449636334",
    strIfscCode: "2003", strPanNumber: "AAAAA0000A", strUanNumber: "100000000001", strDataSource: "Processed", decTotalPresentDays: 31,
    dicPayments: { Basic: 23671 }, dicRecoveries: { "Employee PF": 1800 }, decGrossEarning: 23671, decGrossDeduction: 1800, decNetEarning: 21871,
    blnStatutoryPending: false,
    ...dicOverrides,
  };
}

// Row 10 of the client's file "Salary_Register_AZAD JULY26.xls".
const CLIENT_HEADERS = [
  "Sl No", "EMPLOYEE NO", "EMPLOYEE NAME", "Status", "Site", "COST CENTER", "GRADE", "DESIGNATION", "CATEGORY", "PAYMENT MODE",
  "BANK NAME", "BRANCH NAME", "BANK ACCOUNT NO", "IFSC CODE", "PAN NO", "TOTAL PRESENT DAYS", "NEGATIVE SALARY DTL", "BASIC PAYMENT",
  "CONVEYANCE ALLOWANCE PAYMENT", "HRA PAYMENT", "STIPEND PAYMENT", "GROSS EARNING", "ADVANCE RECOVERY", "ESI RECOVERY", "LOAN RECOVERY",
  "PROVIDENT FUND RECOVERY", "GROSS DEDUCTION", "NET EARNING", "Salary Released For", "Employee UAN", "WorkGroup Name",
];
const lstPayments = ["Basic", "Basic Arrear", "House Rent Allowance", "Conveyance Allowance", "Stipend"];
const lstRecoveries = ["Employee PF", "Employee ESIC", "Loan Recovery \u2013 Monthly Instalment", "Advance Recovery", "Income Tax (TDS)"];

const build = (lstRows: SalaryRegisterRow[]) =>
  buildSalaryRegisterCompanyWorkbook(lstRows, lstPayments, lstRecoveries, { strPeriod: "2026-07", strCompanyName: "Tenant Company" });

describe("salary register preformatted 2", () => {
  it("has the client's heading block, columns and grand total", async () => {
    const objSheet = (await build([
      makeRow({ strEmployeeCode: "30000033", dicPayments: { Basic: 100, "Basic Arrear": 50 }, dicRecoveries: {}, decGrossEarning: 150, decGrossDeduction: 0, decNetEarning: 150 }),
      makeRow({}),
    ])).getWorksheet("AZAD")!;
    const cell = (strAddress: string) => objSheet.getCell(strAddress).value;
    expect([cell("A2"), cell("A3"), cell("A7"), cell("C7"), cell("C8")]).toEqual([
      "AZAD AUTOMOBILES PRIVATE LIMITED", "Salary register for the month July 2026", "Site:", "AZAD AUTOMOBILES PRIVATE LIMITED", "Monthly",
    ]);
    expect((objSheet.getRow(10).values as unknown[]).slice(1)).toEqual(CLIENT_HEADERS);
    // Employee number order; account number keeps its leading zero; arrear is inside Basic.
    expect([cell("A11"), cell("B11"), cell("C11"), cell("J11"), cell("M11"), cell("R11"), cell("Z11"), cell("AB11")])
      .toEqual([1, "30000006", "PREM SINGH", "BANK", "0449636334", 23671, 1800, 21871]);
    expect([cell("B12"), cell("R12")]).toEqual(["30000033", 150]);
    expect([cell("A13"), cell("F13"), cell("P13"), cell("Q13"), cell("R13"), cell("V13"), cell("Z13"), cell("AB13"), cell("AE13")])
      .toEqual(["Grand Total", "-", "-", 0, 23821, 23821, 1800, 22021, 0]);
  }, 30000);

  it("gives each company its own sheet, and a tax column only where tax was deducted", async () => {
    const objWorkbook = await build([
      makeRow({ strAllocationEntity: "RPL", dicRecoveries: { "Income Tax (TDS)": 500 } }),
      makeRow({ strAllocationEntity: "Gr Noida" }), makeRow({ strAllocationEntity: "SEC 58" }), makeRow({}), makeRow({ strAllocationEntity: null }),
    ]);
    expect(objWorkbook.worksheets.map((objSheet) => objSheet.name)).toEqual(["AZAD", "RDPL 58", "RDPL GN", "RPL", "No Company"]);
    expect(objWorkbook.worksheets.map((objSheet) => objSheet.getCell("A2").value)).toEqual([
      "AZAD AUTOMOBILES PRIVATE LIMITED", "RESISTOFLEX DYNAMICS PRIVATE LIMITED", "RESISTOFLEX DYNAMICS PRIVATE LIMITED", "RESISTOFLEX PRIVATE LIMITED", "Tenant Company",
    ]);
    const lstHeaders = (objWorkbook.getWorksheet("RPL")!.getRow(10).values as unknown[]).slice(1);
    expect(lstHeaders.slice(23, 26)).toEqual(["ESI RECOVERY", "INCOME TAX RECOVERY", "LOAN RECOVERY"]);
    expect(objWorkbook.getWorksheet("RPL")!.getCell("Y11").value).toBe(500);
    expect((objWorkbook.getWorksheet("AZAD")!.getRow(10).values as unknown[]).slice(1)).toEqual(CLIENT_HEADERS);
  }, 30000);

  it("does not present projected deductions as final", async () => {
    const objSheet = (await build([makeRow({ blnStatutoryPending: true, strDataSource: "Configured" })])).worksheets[0];
    expect([objSheet.getCell("AB11").value, objSheet.getCell("AB12").value, objSheet.getCell("F9").value])
      .toEqual(["Not yet computed", "Not yet computed", "Projected - payroll not processed"]);
  }, 30000);

  it("names the file like the client's", () => {
    expect(companyRegisterFileName([makeRow({})], "2026-07")).toBe("Salary_Register_AZAD JULY26.xlsx");
    expect(companyRegisterFileName([makeRow({}), makeRow({ strAllocationEntity: "RPL" })], "2026-07")).toBe("Salary_Register_JULY26.xlsx");
  });
});
