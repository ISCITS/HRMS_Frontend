import { describe, expect, it } from "vitest";

import type { SalaryRegisterRow } from "@/features/reports/services/salaryRegisterReportService";

import { buildSalaryRegisterArrearLayout } from "./salaryRegisterArrearLayout";
import { buildSalaryRegisterColumns, buildSalaryRegisterWorkbook, formatDateOfJoining } from "./salaryRegisterExcel";

function makeRow(dicOverrides: Partial<SalaryRegisterRow>): SalaryRegisterRow {
  return {
    intEmployeeID: 1, strEmployeeCode: "E001", strEmployeeName: "Asha", strDepartment: null,
    strDesignation: null, strLocation: null, strAllocationEntity: null, strEmployeeCategory: null,
    strState: null, strPayCycle: null, strEmploymentStatus: null, strCostCenter: null, strGrade: null,
    strPaymentMode: null, strWorkgroup: null, strBankName: null, strBranchName: null, strAccountNumber: null,
    strIfscCode: null, strPanNumber: null, strUanNumber: null, strDataSource: "Processed", decTotalPresentDays: 30,
    dicPayments: {}, dicRecoveries: {}, decGrossEarning: 0, decGrossDeduction: 0, decNetEarning: 0,
    blnStatutoryPending: false,
    ...dicOverrides,
  };
}

// Asha: Basic 10000 + HRA 4000 + Basic Arrear 2000; PF 500 + PF on Arrears 240; net 15260.
// Ben (no arrears): Basic 8000 + HRA 3000; PF 400; net 10600.
const lstRows = [
  makeRow({
    intEmployeeID: 1, strEmployeeCode: "E001", strEmployeeName: "Asha", dtDateOfJoining: "2007-09-01",
    dicPayments: { Basic: 10000, HRA: 4000, "Basic Arrear": 2000 }, dicRecoveries: { PF: 500, "PF on Arrears": 240 },
    decGrossEarning: 16000, decGrossDeduction: 740, decNetEarning: 15260,
  }),
  makeRow({
    intEmployeeID: 2, strEmployeeCode: "E002", strEmployeeName: "Ben",
    dicPayments: { Basic: 8000, HRA: 3000 }, dicRecoveries: { PF: 400 },
    decGrossEarning: 11000, decGrossDeduction: 400, decNetEarning: 10600,
  }),
];
const lstPayments = ["Basic", "HRA", "Basic Arrear"];
const lstRecoveries = ["PF", "PF on Arrears"];
const lstArrears = ["Basic Arrear", "PF on Arrears"];

// Reads the sheet back as { header labels -> value } per data row, plus the Grand Total row.
async function readSheet(blnShowArrearColumns: boolean) {
  const objLayout = buildSalaryRegisterArrearLayout(lstPayments, lstRecoveries, lstArrears, blnShowArrearColumns);
  const objWorkbook = await buildSalaryRegisterWorkbook(lstRows, objLayout, "Acme", "October 2026");
  const objSheet = objWorkbook.getWorksheet("Salary Register")!;
  let intHeaderRow = 0;
  objSheet.eachRow((objRow, intRowNumber) => { if (objRow.getCell(1).value === "Sl No") intHeaderRow = intRowNumber; });
  const lstHeaders = (objSheet.getRow(intHeaderRow).values as unknown[]).slice(1).map(String);
  const fnRead = (intRowNumber: number) => {
    const lstValues = (objSheet.getRow(intRowNumber).values as unknown[]).slice(1);
    return Object.fromEntries(lstHeaders.map((strHeader, intIndex) => [strHeader, lstValues[intIndex] ?? null]));
  };
  return {
    lstHeaders,
    dicAsha: fnRead(intHeaderRow + 1), // rows are sorted by name: Asha, Ben
    dicBen: fnRead(intHeaderRow + 2),
    dicTotal: fnRead(intHeaderRow + 3),
  };
}

function amountColumns(lstHeaders: string[]) {
  return lstHeaders.slice(lstHeaders.indexOf("Negative Salary Dtl") + 1, lstHeaders.indexOf("Salary Released For"));
}

describe("salary register Excel follows the arrear toggle", () => {
  it("ON: each arrear column beside its main component, gross = regular salary only", async () => {
    const { lstHeaders, dicAsha, dicBen, dicTotal } = await readSheet(true);
    expect(amountColumns(lstHeaders)).toEqual([
      "Basic", "Basic Arrear", "HRA", "Gross Earning",
      "PF", "PF on Arrears", "Gross Deduction", "Net Earning", "System TDS", "TDS Source",
    ]);
    expect(dicAsha["Employee Name"]).toBe("Asha");
    expect(dicAsha["Gross Earning"]).toBe(14000);
    expect(dicAsha["Basic Arrear"]).toBe(2000);
    expect(dicAsha["Gross Deduction"]).toBe(500);
    expect(dicAsha["PF on Arrears"]).toBe(240);
    expect(dicAsha["Net Earning"]).toBe(15260);
    expect(dicBen["Gross Earning"]).toBe(11000);
    expect(dicBen["Basic Arrear"]).toBeNull();
    expect(dicTotal["Gross Earning"]).toBe(25000);
    expect(dicTotal["Basic Arrear"]).toBe(2000);
    expect(dicTotal["Gross Deduction"]).toBe(900);
    expect(dicTotal["PF on Arrears"]).toBe(240);
    expect(dicTotal["Net Earning"]).toBe(25860);
  });

  it("OFF: no arrear columns, arrear amounts added into gross", async () => {
    const { lstHeaders, dicAsha, dicBen, dicTotal } = await readSheet(false);
    expect(amountColumns(lstHeaders)).toEqual([
      "Basic", "HRA", "Gross Earning", "PF", "Gross Deduction", "Net Earning", "System TDS", "TDS Source",
    ]);
    expect(lstHeaders).not.toContain("Basic Arrear");
    expect(lstHeaders).not.toContain("PF on Arrears");
    expect(dicAsha["Gross Earning"]).toBe(16000);
    expect(dicAsha["Gross Deduction"]).toBe(740);
    expect(dicAsha["Net Earning"]).toBe(15260);
    expect(dicBen["Gross Earning"]).toBe(11000);
    expect(dicTotal["Gross Earning"]).toBe(27000);
    expect(dicTotal["Gross Deduction"]).toBe(1140);
    expect(dicTotal["Net Earning"]).toBe(25860);
  });

  it("lists Date of Joining after Employee Name as a real date, blank when missing", async () => {
    const objLayout = buildSalaryRegisterArrearLayout(lstPayments, lstRecoveries, lstArrears, true);
    const objWorkbook = await buildSalaryRegisterWorkbook(lstRows, objLayout, "Acme", "October 2026");
    const objSheet = objWorkbook.getWorksheet("Salary Register")!;
    const { lstHeaders, dicAsha, dicBen, dicTotal } = await readSheet(true);
    expect(lstHeaders.slice(0, 5)).toEqual(["Sl No", "Employee No", "Employee Name", "Date of Joining", "Status"]);
    const objJoined = dicAsha["Date of Joining"] as Date;
    expect(objJoined).toBeInstanceOf(Date);
    expect(objJoined.toISOString().slice(0, 10)).toBe("2007-09-01");
    expect(dicBen["Date of Joining"]).toBeNull();
    expect(dicTotal["Employee Name"]).toBe("Grand Total"); // merged leading cells still span the new column
    let intAshaRow = 0;
    objSheet.eachRow((objRow, intRowNumber) => { if (objRow.getCell(3).value === "Asha") intAshaRow = intRowNumber; });
    expect(objSheet.getRow(intAshaRow).getCell(4).numFmt).toBe("dd/mm/yyyy");
  });

  it("exports System TDS and TDS Source, '-' when the row has none", async () => {
    const objLayout = buildSalaryRegisterArrearLayout(lstPayments, lstRecoveries, lstArrears, true);
    const lstTdsRows = [
      makeRow({ intEmployeeID: 1, strEmployeeName: "Asha", decSystemTds: 1250, strTdsSource: "Automatic" }),
      makeRow({ intEmployeeID: 2, strEmployeeCode: "E002", strEmployeeName: "Ben" }),
    ];
    const objWorkbook = await buildSalaryRegisterWorkbook(lstTdsRows, objLayout, "Acme", "October 2026");
    const objSheet = objWorkbook.getWorksheet("Salary Register")!;
    let intHeaderRow = 0;
    objSheet.eachRow((objRow, intRowNumber) => { if (objRow.getCell(1).value === "Sl No") intHeaderRow = intRowNumber; });
    const lstHeaders = (objSheet.getRow(intHeaderRow).values as unknown[]).slice(1).map(String);
    const intTds = lstHeaders.indexOf("System TDS") + 1;
    const intSource = lstHeaders.indexOf("TDS Source") + 1;
    expect(objSheet.getRow(intHeaderRow + 1).getCell(intTds).value).toBe(1250);
    expect(objSheet.getRow(intHeaderRow + 1).getCell(intSource).value).toBe("Automatic");
    expect(objSheet.getRow(intHeaderRow + 2).getCell(intTds).value).toBe("-");
    expect(objSheet.getRow(intHeaderRow + 2).getCell(intSource).value).toBe("-");
    expect(objSheet.getRow(intHeaderRow + 3).getCell(intTds).value).toBe(1250); // Grand Total
  });

  it("marks projected figures (no payroll processed) on the sheet, and only then", async () => {
    const objLayout = buildSalaryRegisterArrearLayout(lstPayments, lstRecoveries, lstArrears, true);
    const fnFiguresRow = async (lstSheetRows: SalaryRegisterRow[]) => {
      const objWorkbook = await buildSalaryRegisterWorkbook(lstSheetRows, objLayout, "Acme", "November 2026");
      let strFigures: unknown = null;
      objWorkbook.getWorksheet("Salary Register")!.eachRow((objRow) => {
        if (objRow.getCell(1).value === "Figures:") strFigures = objRow.getCell(4).value;
      });
      return strFigures;
    };
    expect(await fnFiguresRow([makeRow({ strDataSource: "Configured" })])).toMatch(/Projected from salary structures/);
    expect(await fnFiguresRow(lstRows)).toBeNull();
  });

  it("screen and Excel share one column list", () => {
    const objLayout = buildSalaryRegisterArrearLayout(lstPayments, lstRecoveries, lstArrears, true);
    const lstLabels = buildSalaryRegisterColumns(objLayout).map((objColumn) => objColumn.strLabel);
    expect(lstLabels).toContain("Bank Account No");
    expect(lstLabels).toContain("Employee UAN");
    expect(lstLabels.indexOf("Basic Arrear")).toBe(lstLabels.indexOf("Basic") + 1);
    expect(lstLabels.indexOf("PF on Arrears")).toBe(lstLabels.indexOf("PF") + 1);
  });

  it("with the screen's view: only its columns, in its order, rows in its order, with group band", async () => {
    const objLayout = buildSalaryRegisterArrearLayout(lstPayments, lstRecoveries, lstArrears, true);
    // Screen: Ben first (sorted desc), Status hidden, identity columns first.
    const objView = {
      lstColumnKeys: ["strEmployeeName", "strEmployeeCode", "intSlNo", "pay:Basic", "pay:Basic Arrear", "decNetEarning"],
      lstRows: [lstRows[1], lstRows[0]],
    };
    const objWorkbook = await buildSalaryRegisterWorkbook(lstRows, objLayout, "Acme", "October 2026", objView);
    const objSheet = objWorkbook.getWorksheet("Salary Register")!;
    let intHeaderRow = 0;
    objSheet.eachRow((objRow, intRowNumber) => { if (objRow.getCell(1).value === "Employee Name") intHeaderRow = intRowNumber; });
    expect((objSheet.getRow(intHeaderRow).values as unknown[]).slice(1)).toEqual(["Employee Name", "Employee No", "Sl No", "Basic", "Basic Arrear", "Net Earning"]);
    expect(objSheet.getRow(intHeaderRow - 1).getCell(1).value).toBe("Employee Information");
    expect(objSheet.getRow(intHeaderRow - 1).getCell(4).value).toBe("Earnings");
    expect(objSheet.getRow(intHeaderRow + 1).getCell(1).value).toBe("Ben");
    expect(objSheet.getRow(intHeaderRow + 2).getCell(1).value).toBe("Asha");
  });

  it("formats the joining date for the screen", () => {
    expect(formatDateOfJoining("2007-09-01")).toBe("01/09/2007");
    expect(formatDateOfJoining("2026-12-31T00:00:00")).toBe("31/12/2026");
    expect(formatDateOfJoining(null)).toBe("");
    expect(formatDateOfJoining("not a date")).toBe("");
  });

  it("each data row foots in both modes: earnings - deductions = Net Earning", async () => {
    for (const blnShow of [true, false]) {
      const { lstHeaders, dicAsha, dicBen, dicTotal } = await readSheet(blnShow);
      for (const dicRow of [dicAsha, dicBen, dicTotal]) {
        const decArrearEarning = lstHeaders.includes("Basic Arrear") ? Number(dicRow["Basic Arrear"] || 0) : 0;
        const decArrearDeduction = lstHeaders.includes("PF on Arrears") ? Number(dicRow["PF on Arrears"] || 0) : 0;
        const decNet = Number(dicRow["Gross Earning"]) + decArrearEarning - Number(dicRow["Gross Deduction"]) - decArrearDeduction;
        expect(decNet).toBe(Number(dicRow["Net Earning"]));
      }
    }
  });
});
