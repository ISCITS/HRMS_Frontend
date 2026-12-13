import { describe, expect, it } from "vitest";

import type { SalaryRegisterRow } from "@/features/reports/services/salaryRegisterReportService";

import { buildSalaryRegisterClientWorkbook } from "./salaryRegisterClientExcel";

function makeRow(dicOverrides: Partial<SalaryRegisterRow>): SalaryRegisterRow {
  return {
    intEmployeeID: 1, strEmployeeCode: "30000661", strEmployeeName: "Asha Rao", strDepartment: null,
    strDesignation: null, strLocation: null, strAllocationEntity: "AZAD", strEmployeeCategory: null,
    strState: null, strPayCycle: null, strEmploymentStatus: null, strCostCenter: null, strGrade: null,
    strPaymentMode: null, strWorkgroup: null, strBankName: null, strBranchName: null, strAccountNumber: null,
    strIfscCode: null, strPanNumber: null, strUanNumber: null, strDataSource: "Processed", decTotalPresentDays: 31,
    dicPayments: {}, dicRecoveries: {}, decGrossEarning: 0, decGrossDeduction: 0, decNetEarning: 0,
    blnStatutoryPending: false,
    ...dicOverrides,
  };
}

const CLIENT_HEADERS = [
  "Sl No", "EMPLOYEE NO", "EMPLOYEE NAME", "TOTAL PRESENT DAYS", "BASIC PAYMENT", "CONVEYANCE ALLOWANCE PAYMENT", "HRA PAYMENT",
  "STIPEND PAYMENT", "GROSS EARNING", "ESI RECOVERY", "INCOME TAX", "LOAN RECOVERY", "PROVIDENT FUND RECOVERY",
  "GROSS DEDUCTION", "NET EARNING", "COMPANY",
];
const lstPayments = ["Basic", "Basic Arrear", "House Rent Allowance", "House Rent Allowance Arrear", "Conveyance Allowance", "Stipend"];
const lstRecoveries = ["Employee PF", "Employee ESIC", "TDS", "Loan Recovery \u2013 Monthly Instalment", "Advance Recovery"];

async function readRows(lstRows: SalaryRegisterRow[]) {
  const objSheet = (await buildSalaryRegisterClientWorkbook(lstRows, lstPayments, lstRecoveries)).getWorksheet("Sheet1")!;
  const lstResult: unknown[][] = [];
  objSheet.eachRow((objRow) => { lstResult.push((objRow.values as unknown[]).slice(1)); });
  return lstResult;
}

describe("salary register client format", () => {
  it("has the client's columns, with arrears added into their main component", async () => {
    const lstSheet = await readRows([makeRow({
      dicPayments: { Basic: 20000, "Basic Arrear": 600, "House Rent Allowance": 9000, "House Rent Allowance Arrear": 31, "Conveyance Allowance": 1600 },
      dicRecoveries: { "Employee PF": 2472, "Employee ESIC": 100, TDS: 500, "Loan Recovery \u2013 Monthly Instalment": 1000, "Advance Recovery": 0 },
      decGrossEarning: 31231, decGrossDeduction: 4072, decNetEarning: 27159,
    })]);
    expect(lstSheet).toEqual([
      CLIENT_HEADERS,
      [1, 30000661, "ASHA RAO", 31, 20600, 1600, 9031, 0, 31231, 100, 500, 1000, 2472, 4072, 27159, "AZAD"],
    ]);
  }, 30000);

  it("gives a component the client has no column for its own column", async () => {
    const [lstHeaders, lstValues] = await readRows([makeRow({ dicRecoveries: { "Advance Recovery": 700 }, decGrossDeduction: 700 })]);
    expect(lstHeaders[lstHeaders.indexOf("GROSS DEDUCTION") - 1]).toBe("ADVANCE RECOVERY");
    expect(lstValues[lstHeaders.indexOf("ADVANCE RECOVERY")]).toBe(700);
  }, 30000);

  it("puts our Income Tax (TDS) component in the client's INCOME TAX column", async () => {
    const objWorkbook = await buildSalaryRegisterClientWorkbook([makeRow({ dicRecoveries: { "Income Tax (TDS)": 500 } })], lstPayments, ["Income Tax (TDS)"]);
    const objSheet = objWorkbook.getWorksheet("Sheet1")!;
    expect((objSheet.getRow(1).values as unknown[]).slice(1)).toEqual(CLIENT_HEADERS);
    expect(objSheet.getCell("K2").value).toBe(500);
  }, 30000);

  it("uses the client's company names, grouped by company then employee number", async () => {
    const lstSheet = await readRows([
      makeRow({ strEmployeeCode: "10000009", strAllocationEntity: "RPL" }),
      makeRow({ strEmployeeCode: "0099", strAllocationEntity: null }),
      makeRow({ strEmployeeCode: "20020132", strAllocationEntity: "Gr Noida" }),
      makeRow({ strEmployeeCode: "20010048", strAllocationEntity: "SEC 58" }),
      makeRow({ strEmployeeCode: "20010007", strAllocationEntity: "SEC 58" }),
      makeRow({ strEmployeeCode: "30000661" }),
    ]);
    expect(lstSheet.slice(1).map((lstValues) => [lstValues[1], lstValues[15]])).toEqual([
      [30000661, "AZAD"], [20010007, "RDPL 58"], [20010048, "RDPL 58"], [20020132, "RDPL GN"], [10000009, "RPL"], ["0099", ""],
    ]);
  }, 30000);

  it("does not present projected deductions as final", async () => {
    const [lstHeaders, lstValues] = await readRows([makeRow({ blnStatutoryPending: true })]);
    expect(lstValues[lstHeaders.indexOf("NET EARNING")]).toBe("Not yet computed");
  }, 30000);
});