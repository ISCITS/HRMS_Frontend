import { useLayoutEffect, useRef, useState } from "react";
import type { CtcDocument } from "@/features/reports/services/ctcReportService";
import styles from "./CtcFormatReportPage.module.css";

const width = Math.floor(210 / 25.4 * 96);
const height = Math.floor(297 / 25.4 * 96);
const pagePadding = 24;
const footerSpace = 32;
const headerRows = 7;

function Worksheet({ report, rows }: { report: CtcDocument; rows: CtcDocument["rows"] }) {
  const totalWidth = report.widths.reduce((sum, column) => sum + column, 0);
  return <table className={styles.worksheet} aria-label="CTC statement">
    <colgroup>{report.widths.map((column, index) => <col key={index} style={{ width: `${column / totalWidth * 100}%` }} />)}</colgroup>
    <tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) =>
      <td key={cellIndex} colSpan={cell.span} style={{
        fontWeight: cell.bold ? 700 : 400,
        background: cell.background,
        color: cell.color || undefined,
        textAlign: cell.align,
        borderStyle: cell.borders.map(border => border ? "solid" : "none").join(" "),
      }}>{cell.text}</td>)}</tr>)}</tbody>
  </table>;
}

export function useCtcDocumentPages(report?: CtcDocument) {
  const measurement = useRef<HTMLDivElement>(null);
  const [pagination, setPagination] = useState<{ report: CtcDocument; pages: CtcDocument["rows"][] }>();

  useLayoutEffect(() => {
    const table = measurement.current?.querySelector("table");
    if (!report || !table) return;
    const rowHeights = Array.from(table.rows, row => row.getBoundingClientRect().height);
    const headerHeight = rowHeights.slice(0, headerRows).reduce((sum, size) => sum + size, 0);
    const pageCapacity = height - pagePadding * 2 - footerSpace;
    const headers = report.rows.slice(0, headerRows);
    const pages: CtcDocument["rows"][] = [];
    let rows = [...headers];
    let usedHeight = headerHeight;

    for (let index = headerRows; index < report.rows.length; index += 1) {
      if (rows.length > headers.length && usedHeight + rowHeights[index] > pageCapacity) {
        pages.push(rows);
        rows = [...headers];
        usedHeight = headerHeight;
      }
      rows.push(report.rows[index]);
      usedHeight += rowHeights[index];
    }
    pages.push(rows);
    setPagination({ report, pages });
  }, [report]);

  const pageRows = pagination && pagination.report === report ? pagination.pages : [];
  const pages = report ? pageRows.map((rows, index) => <div key={index} className={styles.documentPage} style={{ minHeight: height, padding: pagePadding }}>
    <Worksheet report={report} rows={rows} />
    <div className={styles.pageFooter}>Page {index + 1} of {pageRows.length}</div>
  </div>) : [];

  return {
    pages, width, height,
    measurement: report && <div ref={measurement} className={styles.measurement} aria-hidden="true" style={{ width: width - pagePadding * 2 }}>
      <Worksheet report={report} rows={report.rows} />
    </div>,
  };
}
