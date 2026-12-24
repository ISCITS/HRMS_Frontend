import type { Row } from "exceljs";
import type { RegisterExportView, RegisterViewerColumn } from "../components/RegisterViewer";
import { registerColumnValue } from "./registerViewExport";

type ReportHeader = {
  companyName: string;
  generatedAt: Date;
  /** Report title (caption and sheet name); default "Employee Report". */
  title?: string;
  /** Optional caption line under the title, e.g. "Effective Month: December 2026". */
  subtitle?: string;
  /** Leading identity columns frozen in the sheet; default Employee Name + Employee Code. */
  identityKeys?: string[];
  /** Download file name; default "employee-report.xlsx". */
  fileName?: string;
};

const reportTimestampFormat = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit", month: "short", year: "numeric",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
  timeZone: "Asia/Kolkata", timeZoneName: "short",
});

export async function buildEmployeeReportWorkbook<GridRow>(
  columns: RegisterViewerColumn<GridRow>[],
  view: RegisterExportView<GridRow>,
  reportHeader: ReportHeader,
) {
  const { Workbook } = await import("exceljs");
  const columnsByKey = new Map(columns.map((column) => [column.strKey, column]));
  const visibleColumns = view.lstColumnKeys.flatMap((key) => {
    const column = columnsByKey.get(key);
    return column ? [column] : [];
  });
  const columnCount = visibleColumns.length;
  if (!columnCount) throw new Error("Select at least one column to export.");

  const workbook = new Workbook();
  const title = reportHeader.title ?? "Employee Report";
  const identityKeys = reportHeader.identityKeys ?? ["strFullName", "strEmployeeCode"];
  const captions = [reportHeader.companyName, title, ...(reportHeader.subtitle ? [reportHeader.subtitle] : []),
    reportTimestampFormat.format(reportHeader.generatedAt)];
  const columnHeaderRow = captions.length + 2;
  const identityCount = visibleColumns.filter(({ strKey }) => identityKeys.includes(strKey)).length;
  // Keep the centered captions inside the visible frozen pane on wide reports.
  const captionSpan = identityCount || Math.min(2, columnCount);
  const sheet = workbook.addWorksheet(title.slice(0, 31), {
    views: [{ state: "frozen", xSplit: identityCount, ySplit: columnHeaderRow }],
  });
  sheet.columns = visibleColumns.map(({ intScreenWidth }) => ({ width: Math.max(14, Math.round(intScreenWidth / 7)) }));

  const border = { style: "thin", color: { argb: "FFD4D4D4" } } as const;
  const groupBorder = { style: "thin", color: { argb: "FF94A3B8" } } as const;
  const groupColor = "FFDCE6F2";
  const columnColor = "FFF1F2F4";
  function styleRow(row: Row, color: string) {
    for (let index = 1; index <= columnCount; index += 1) {
      const cell = row.getCell(index);
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: color } };
      const group = visibleColumns[index - 1].strGroup;
      cell.border = {
        top: border,
        bottom: border,
        left: index > 1 && visibleColumns[index - 2].strGroup !== group ? groupBorder : border,
        right: index < columnCount && visibleColumns[index].strGroup !== group ? groupBorder : border,
      };
    }
  }

  captions
    .forEach((text, index) => {
      const row = sheet.addRow([text]);
      if (captionSpan > 1) sheet.mergeCells(row.number, 1, row.number, captionSpan);
      row.getCell(1).font = { bold: index < 2, size: index === 0 ? 15 : 11 };
      row.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
    });

  const groupRow = sheet.addRow([]);
  groupRow.height = 22;
  styleRow(groupRow, groupColor);
  // Merge only contiguous columns, preserving the order supplied by the viewer.
  for (let start = 0; start < columnCount;) {
    const { strGroup } = visibleColumns[start];
    let end = start + 1;
    while (end < columnCount && visibleColumns[end].strGroup === strGroup) end += 1;
    if (end > start + 1) sheet.mergeCells(groupRow.number, start + 1, groupRow.number, end);
    const cell = groupRow.getCell(start + 1);
    cell.value = strGroup;
    cell.font = { bold: true };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: border, bottom: border,
      left: start > 0 ? groupBorder : border,
      right: end < columnCount ? groupBorder : border,
    };
    start = end;
  }

  const header = sheet.addRow(visibleColumns.map(({ strLabel }) => strLabel));
  header.height = 28;
  styleRow(header, columnColor);
  header.eachCell((cell) => {
    cell.font = { bold: true };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });

  view.lstRows.forEach((row) => {
    const sheetRow = sheet.addRow(visibleColumns.map((column) => registerColumnValue(column, row)));
    styleRow(sheetRow, "FFFFFFFF");
  });
  sheet.autoFilter = {
    from: { row: columnHeaderRow, column: 1 },
    to: { row: columnHeaderRow, column: columnCount },
  };
  return workbook;
}

export async function exportEmployeeReport<GridRow>(
  columns: RegisterViewerColumn<GridRow>[],
  view: RegisterExportView<GridRow>,
  reportHeader: ReportHeader,
) {
  const workbook = await buildEmployeeReportWorkbook(columns, view, reportHeader);
  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  }));
  const link = document.createElement("a");
  link.href = url;
  link.download = reportHeader.fileName ?? "employee-report.xlsx";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
