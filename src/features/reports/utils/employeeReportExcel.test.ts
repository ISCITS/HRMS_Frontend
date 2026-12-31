import { Workbook } from "exceljs";
import { expect, it } from "vitest";
import type { RegisterViewerColumn } from "../components/RegisterViewer";
import { buildEmployeeReportWorkbook } from "./employeeReportExcel";

type GridRow = Record<string, string>;
const columns: RegisterViewerColumn<GridRow>[] = [
  ["strFullName", "Employee Name", "Employee Information"],
  ["strEmployeeCode", "Employee Code", "Employee Information"],
  ["department", "Department", "Employment Info"],
  ["status", "Employment Status", "Employment Info"],
  ["account", "Account Number", "Bank Details"],
].map(([strKey, strLabel, strGroup]) => ({
  strKey, strLabel, strGroup, intScreenWidth: 160, fnCell: (row) => row[strKey],
}));

it("exports visible column groups and sorted grid rows with the requested header colors", async () => {
  const generated = await buildEmployeeReportWorkbook(columns, {
    lstColumnKeys: ["strFullName", "strEmployeeCode", "status", "department"],
    lstRows: [
      { strFullName: "Second Employee", strEmployeeCode: "0002", status: "Active", department: "Operations", account: "Hidden" },
      { strFullName: "First Employee", strEmployeeCode: "0001", status: "Inactive", department: "Finance", account: "Hidden" },
    ],
  }, { companyName: "Example Company", generatedAt: new Date("2026-12-10T09:00:00Z") });
  const workbook = new Workbook();
  await workbook.xlsx.load(await generated.xlsx.writeBuffer());
  expect(workbook.worksheets.map(({ name }) => name)).toEqual(["Employee Report"]);

  const sheet = workbook.worksheets[0];
  expect(sheet.getCell("A1").value).toBe("Example Company");
  expect(sheet.getCell("A2").value).toBe("Employee Report");
  expect(sheet.getCell("A3").value).toMatch(/14:30:00|2:30:00/);
  for (const row of [1, 2, 3]) {
    expect(sheet.getCell(`B${row}`).master.address).toBe(`A${row}`);
    expect(sheet.getCell(`C${row}`).isMerged).toBe(false);
  }
  expect(sheet.getCell("A4").value).toBe("Employee Information");
  expect(sheet.getCell("B4").master.address).toBe("A4");
  expect(sheet.getCell("C4").value).toBe("Employment Info");
  expect(sheet.getCell("D4").master.address).toBe("C4");
  expect(sheet.getCell("A2").alignment.horizontal).toBe("center");
  expect(sheet.getCell("C4").alignment.horizontal).toBe("center");
  expect(sheet.getCell("A4").fill).toMatchObject({ fgColor: { argb: "FFDCE6F2" } });
  expect(sheet.getCell("C4").fill).toMatchObject({ fgColor: { argb: "FFDCE6F2" } });
  expect(sheet.getCell("A5").fill).toMatchObject({ fgColor: { argb: "FFF1F2F4" } });
  expect(sheet.getCell("A6").border.right?.style).toBe("thin");
  expect(sheet.getCell("B6").border.right).toMatchObject({ style: "thin", color: { argb: "FF94A3B8" } });
  expect(sheet.getCell("A6").fill).toMatchObject({ fgColor: { argb: "FFFFFFFF" } });
  expect(sheet.getRow(5).values).toEqual([, "Employee Name", "Employee Code", "Employment Status", "Department"]);
  expect(sheet.getRow(6).values).toEqual([, "Second Employee", "0002", "Active", "Operations"]);
  expect(sheet.getRow(7).values).toEqual([, "First Employee", "0001", "Inactive", "Finance"]);
  expect(sheet.columnCount).toBe(4);
});
