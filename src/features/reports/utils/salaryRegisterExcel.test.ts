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
  return lstHeaders.slice(lstHeaders.indexOf("Payable Days") + 1, lstHeaders.indexOf("Employee UAN"));
}

describe("salary register Excel header and columns", () => {
  it("has no Negative Salary Dtl / Salary Released For columns", async () => {
    const { lstHeaders } = await readSheet(true);
    expect(lstHeaders).not.toContain("Negative Salary Dtl");
    expect(lstHeaders).not.toContain("Salary Released For");
  });

  it("prints every search filter left-aligned as 'Label: value'", async () => {
    const objLayout = buildSalaryRegisterArrearLayout(lstPayments, lstRecoveries, lstArrears, true);
    const objWorkbook = await buildSalaryRegisterWorkbook(lstRows, objLayout, "Acme", "October 2026", undefined, [
      { strLabel: "Department", strValue: "Production, Quality" },
      { strLabel: "Location", strValue: "All" },
    ]);
    const objSheet = objWorkbook.getWorksheet("Salary Register")!;
    const lstLines: string[] = [];
    objSheet.eachRow((objRow) => {
      const objValue = objRow.getCell(1).value as { richText?: Array<{ text: string }> } | null;
      if (objValue && typeof objValue === "object" && objValue.richText) {
        lstLines.push(objValue.richText.map((objPart) => objPart.text).join(""));
        expect(objRow.getCell(1).alignment?.horizontal).toBe("left");
      }
    });
    expect(lstLines).toContain("Department: Production, Quality");
    expect(lstLines).toContain("Location: All");
    expect(lstLines).toContain("Payroll Month: October 2026");
  });
});

describe("salary register Excel follows the arrear toggle", () => {
  it("ON: each arrear column beside its main component, and also included in gross", async () => {
    const { lstHeaders, dicAsha, dicBen, dicTotal } = await readSheet(true);
    expect(amountColumns(lstHeaders)).toEqual([
      "Basic", "Basic Arrear", "HRA", "Gross Earning",
      "PF", "PF on Arrears", "Gross Deduction", "Net Earning",
    ]);
    expect(dicAsha["Employee Name"]).toBe("Asha");
    expect(dicAsha["Gross Earning"]).toBe(16000);
    expect(dicAsha["Basic Arrear"]).toBe(2000);
    expect(dicAsha["Gross Deduction"]).toBe(740);
    expect(dicAsha["PF on Arrears"]).toBe(240);
    expect(dicAsha["Net Earning"]).toBe(15260);
    expect(dicBen["Gross Earning"]).toBe(11000);
    expect(dicBen["Basic Arrear"]).toBeNull();
    expect(dicTotal["Gross Earning"]).toBe(27000);
    expect(dicTotal["Basic Arrear"]).toBe(2000);
    expect(dicTotal["Gross Deduction"]).toBe(1140);
    expect(dicTotal["PF on Arrears"]).toBe(240);
    expect(dicTotal["Net Earning"]).toBe(25860);
  });

  it("OFF: no arrear columns, arrear amounts added into gross", async () => {
    const { lstHeaders, dicAsha, dicBen, dicTotal } = await readSheet(false);
    expect(amountColumns(lstHeaders)).toEqual([
      "Basic", "HRA", "Gross Earning", "PF", "Gross Deduction", "Net Earning",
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

  it("shows TDS only as the deducted amount, without System TDS / TDS Source (those are in the TDS Register)", async () => {
    const objLayout = buildSalaryRegisterArrearLayout(lstPayments, [...lstRecoveries, "TDS"], lstArrears, true);
    const lstTdsRows = [
      makeRow({ intEmployeeID: 1, strEmployeeName: "Asha", dicRecoveries: { PF: 500, TDS: 1000 }, decSystemTds: 1250, strTdsSource: "Client" }),
    ];
    const objWorkbook = await buildSalaryRegisterWorkbook(lstTdsRows, objLayout, "Acme", "October 2026");
    const objSheet = objWorkbook.getWorksheet("Salary Register")!;
    let intHeaderRow = 0;
    objSheet.eachRow((objRow, intRowNumber) => { if (objRow.getCell(1).value === "Sl No") intHeaderRow = intRowNumber; });
    const lstHeaders = (objSheet.getRow(intHeaderRow).values as unknown[]).slice(1).map(String);
    expect(lstHeaders).not.toContain("System TDS");
    expect(lstHeaders).not.toContain("TDS Source");
    expect(objSheet.getRow(intHeaderRow + 1).getCell(lstHeaders.indexOf("TDS") + 1).value).toBe(1000);
  });

  it("marks projected figures (no payroll processed) on the sheet, and only then", async () => {
    const objLayout = buildSalaryRegisterArrearLayout(lstPayments, lstRecoveries, lstArrears, true);
    const fnFiguresRow = async (lstSheetRows: SalaryRegisterRow[]) => {
      const objWorkbook = await buildSalaryRegisterWorkbook(lstSheetRows, objLayout, "Acme", "November 2026");
      let strFigures: unknown = null;
      objWorkbook.getWorksheet("Salary Register")!.eachRow((objRow) => {
        const objValue = objRow.getCell(1).value as { richText?: Array<{ text: string }> } | null;
        const strText = objValue && typeof objValue === "object" && objValue.richText ? objValue.richText.map((objPart) => objPart.text).join("") : "";
        if (strText.startsWith("Figures: ")) strFigures = strText.slice("Figures: ".length);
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

  it("each data row foots in both modes: Gross Earning - Gross Deduction = Net Earning", async () => {
    for (const blnShow of [true, false]) {
      const { dicAsha, dicBen, dicTotal } = await readSheet(blnShow);
      for (const dicRow of [dicAsha, dicBen, dicTotal]) {
        const decNet = Number(dicRow["Gross Earning"]) - Number(dicRow["Gross Deduction"]);
        expect(decNet).toBe(Number(dicRow["Net Earning"]));
      }
    }
  });
});
