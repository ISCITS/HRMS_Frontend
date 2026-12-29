import type { ReactNode } from "react";

import type { RegisterExportView, RegisterViewerColumn } from "@/features/reports/components/RegisterViewer";

/**
 * Export what a RegisterViewer screen shows right now: only its visible columns, in the screen's
 * order, rows in the screen's sort order. Hiding a column on screen leaves it out of the file.
 * Applies to every report built on RegisterViewer.
 */
export type RegisterViewExportInput<Row> = {
  strTitle: string;
  strSubtitle?: string;
  lstColumns: RegisterViewerColumn<Row>[];
  objView: RegisterExportView<Row>;
  /** Optional cell value override; by default the value comes from the column itself (see registerColumnValue). */
  fnValue?: (objRow: Row, strKey: string) => string | number | null | undefined;
  /** Rows counted in the Excel total row; by default every row. */
  fnInTotal?: (objRow: Row) => boolean;
  /** Excel number format of amount / count columns; by default two decimals. */
  strNumberFormat?: string;
};

/** Plain text of a screen cell; unwraps simple React elements (e.g. a coloured span) to their text. */
export function registerNodeText(objValue: ReactNode): string {
  if (objValue === null || objValue === undefined || typeof objValue === "boolean") return "";
  if (Array.isArray(objValue)) return objValue.map(registerNodeText).join("");
  if (typeof objValue === "object" && "props" in objValue) {
    return registerNodeText((objValue as { props?: { children?: ReactNode } }).props?.children);
  }
  return String(objValue);
}

/** Cell text as shown on screen. */
export function registerCellText(objRow: Record<string, unknown>, strKey: string) {
  const objValue = objRow[strKey];
  return objValue === null || objValue === undefined ? "" : String(objValue);
}

/** Excel cell value: amount / rate columns ("dec..." with a numeric "<key>SortValue") as numbers, the rest as shown. */
export function registerCellValue(objRow: Record<string, unknown>, strKey: string) {
  const objSort = objRow[`${strKey}SortValue`];
  if (strKey.startsWith("dec") && typeof objSort === "number") return objSort;
  const objValue = objRow[strKey];
  if (typeof objValue === "number") return objValue;
  return registerCellText(objRow, strKey);
}

/**
 * Excel cell value taken from the column definition: a right-aligned (amount / count) column whose
 * sort value is a number exports that number; everything else exports the text shown on screen.
 */
export function registerColumnValue<Row>(objColumn: RegisterViewerColumn<Row>, objRow: Row): string | number {
  const objCell = objColumn.fnCell(objRow, 0);
  if (typeof objCell === "number") return objCell;
  if (objColumn.strAlign === "right") {
    const objSort = objColumn.fnSort?.(objRow);
    if (typeof objSort === "number" && Number.isFinite(objSort)) return objSort;
  }
  return registerNodeText(objCell);
}

function visibleColumns<Row>(objInput: RegisterViewExportInput<Row>) {
  const dicByKey = new Map(objInput.lstColumns.map((objColumn) => [objColumn.strKey, objColumn]));
  return objInput.objView.lstColumnKeys
    .map((strKey) => dicByKey.get(strKey))
    .filter((objColumn): objColumn is RegisterViewerColumn<Row> => Boolean(objColumn));
}

function cellValue<Row>(objInput: RegisterViewExportInput<Row>, objColumn: RegisterViewerColumn<Row>, objRow: Row) {
  return objInput.fnValue ? objInput.fnValue(objRow, objColumn.strKey) : registerColumnValue(objColumn, objRow);
}

function hasTotal<Row>(objColumn: RegisterViewerColumn<Row>) {
  return objColumn.objTotal !== undefined && objColumn.objTotal !== null && objColumn.objTotal !== "";
}

function sumColumn<Row>(objInput: RegisterViewExportInput<Row>, objColumn: RegisterViewerColumn<Row>) {
  return objInput.objView.lstRows.reduce((decTotal, objRow) => {
    if (objInput.fnInTotal && !objInput.fnInTotal(objRow)) return decTotal;
    const objValue = cellValue(objInput, objColumn, objRow);
    return decTotal + (typeof objValue === "number" ? objValue : 0);
  }, 0);
}

export async function exportRegisterViewExcel<Row>(strFileName: string, objInput: RegisterViewExportInput<Row>) {
  const { Workbook } = await import("exceljs");
  const lstColumns = visibleColumns(objInput);
  const objWorkbook = new Workbook();
  const objSheet = objWorkbook.addWorksheet(objInput.strTitle.slice(0, 31) || "Report");
  objSheet.columns = lstColumns.map((objColumn) => ({ width: Math.max(12, Math.round(objColumn.intScreenWidth / 7)) }));
  const intCount = Math.max(1, lstColumns.length);
  const objBorder = { top: { style: "thin" as const }, left: { style: "thin" as const }, bottom: { style: "thin" as const }, right: { style: "thin" as const } };

  const fnTitle = (strText: string, intSize: number) => {
    const objRow = objSheet.addRow([strText]);
    objSheet.mergeCells(objRow.number, 1, objRow.number, intCount);
    objRow.getCell(1).font = { bold: true, size: intSize };
    objRow.getCell(1).alignment = { horizontal: "left", vertical: "middle" };
  };
  fnTitle(objInput.strTitle, 14);
  if (objInput.strSubtitle) fnTitle(objInput.strSubtitle, 11);
  objSheet.addRow([]);

  const objHeader = objSheet.addRow(lstColumns.map((objColumn) => objColumn.strLabel));
  objHeader.eachCell((objCell) => {
    objCell.font = { bold: true };
    objCell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    objCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F4F6" } };
    objCell.border = objBorder;
  });

  const fnStyle = (objRow: ReturnType<typeof objSheet.addRow>, blnBold: boolean) => {
    lstColumns.forEach((objColumn, intIndex) => {
      const objCell = objRow.getCell(intIndex + 1);
      objCell.border = objBorder;
      objCell.font = { bold: blnBold };
      const blnNumber = typeof objCell.value === "number";
      objCell.alignment = { horizontal: objColumn.strAlign === "right" || blnNumber ? "right" : "left" };
      if (blnNumber && objColumn.strAlign === "right") objCell.numFmt = objInput.strNumberFormat ?? "#,##,##0.00";
    });
  };

  objInput.objView.lstRows.forEach((objRow) => {
    fnStyle(objSheet.addRow(lstColumns.map((objColumn) => cellValue(objInput, objColumn, objRow) ?? "")), false);
  });

  if (lstColumns.some(hasTotal)) {
    const objTotalRow = objSheet.addRow(lstColumns.map((objColumn, intIndex) => {
      if (intIndex === 0) return "Total";
      return hasTotal(objColumn) ? sumColumn(objInput, objColumn) : "";
    }));
    fnStyle(objTotalRow, true);
  }

  const objBuffer = await objWorkbook.xlsx.writeBuffer();
  const strUrl = URL.createObjectURL(new Blob([objBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const objLink = document.createElement("a");
  objLink.href = strUrl;
  objLink.download = strFileName;
  objLink.click();
  URL.revokeObjectURL(strUrl);
}

/** CSV (e.g. a bank upload file) with only the visible columns, in screen order and sort; amounts as plain numbers. */
export function exportRegisterViewCsv<Row>(strFileName: string, objInput: RegisterViewExportInput<Row>) {
  const lstColumns = visibleColumns(objInput);
  const fnCsv = (objValue: unknown) => `"${String(objValue ?? "").replace(/"/g, '""')}"`;
  const lstLines = [
    lstColumns.map((objColumn) => fnCsv(objColumn.strLabel)).join(","),
    ...objInput.objView.lstRows.map((objRow) => lstColumns.map((objColumn) => fnCsv(cellValue(objInput, objColumn, objRow))).join(",")),
  ];
  const strUrl = URL.createObjectURL(new Blob([lstLines.join("\n")], { type: "text/csv;charset=utf-8;" }));
  const objLink = document.createElement("a");
  objLink.href = strUrl;
  objLink.download = strFileName;
  objLink.click();
  URL.revokeObjectURL(strUrl);
}

function escapeHtml(objValue: unknown) {
  return String(objValue ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Printable PDF (browser print) with the same columns and order as the screen. */
export function exportRegisterViewPdf<Row>(objInput: RegisterViewExportInput<Row>, fnDisplay?: (objRow: Row, strKey: string) => string) {
  const lstColumns = visibleColumns(objInput);
  const objWindow = window.open("", "_blank", "width=1280,height=800");
  if (!objWindow) return;
  const fnText = (objRow: Row, objColumn: RegisterViewerColumn<Row>) =>
    fnDisplay ? fnDisplay(objRow, objColumn.strKey) : registerNodeText(objColumn.fnCell(objRow, 0));
  const strHeaders = lstColumns.map((objColumn) => `<th>${escapeHtml(objColumn.strLabel)}</th>`).join("");
  const strRows = objInput.objView.lstRows.map((objRow) => `<tr>${lstColumns.map((objColumn) =>
    `<td class="${objColumn.strAlign === "right" ? "num" : ""}">${escapeHtml(fnText(objRow, objColumn))}</td>`).join("")}</tr>`).join("");
  const strTotal = lstColumns.some(hasTotal)
    ? `<tr class="total">${lstColumns.map((objColumn, intIndex) => `<td class="${objColumn.strAlign === "right" ? "num" : ""}">${intIndex === 0 ? "Total" : hasTotal(objColumn) ? escapeHtml(registerNodeText(objColumn.objTotal)) : ""}</td>`).join("")}</tr>`
    : "";
  objWindow.document.write(`<html><head><title>${escapeHtml(objInput.strTitle)}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a}h1{margin:0 0 4px;font-size:20px}p{margin:0 0 14px;color:#475569}table{width:100%;border-collapse:collapse;font-size:11px}th,td{border:1px solid #cbd5e1;padding:6px;text-align:left}th{background:#e2e8f0}td.num{text-align:right}tr.total td{font-weight:700}</style></head><body><h1>${escapeHtml(objInput.strTitle)}</h1>${objInput.strSubtitle ? `<p>${escapeHtml(objInput.strSubtitle)}</p>` : ""}<table><thead><tr>${strHeaders}</tr></thead><tbody>${strRows}${strTotal}</tbody></table></body></html>`);
  objWindow.document.close();
  objWindow.focus();
  objWindow.print();
}
