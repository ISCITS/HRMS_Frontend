import type { AccountEntryRow } from "@/features/reports/services/accountEntriesReportService";
import { formatPayrollMonth } from "@/lib/payrollMonth";

/**
 * Account Entries in the client's own sheet (ExportedPayCodeVsAcctCodeDetails.xls) plus Amount.
 * Header texts are the client's, letter for letter: the colon in "Payment Mode:", the two
 * "Account Code Desc" columns and the space after "Transaction Mode " are all in their file.
 */
const lstSheetColumns: Array<{ strHeader: string; intWidth: number; fnValue: (objRow: AccountEntryRow) => string | number }> = [
  { strHeader: "Site", intWidth: 33, fnValue: (objRow) => objRow.strSite },
  { strHeader: "Pay Code", intWidth: 9.71, fnValue: (objRow) => objRow.strPayCode },
  { strHeader: "Description", intWidth: 25.43, fnValue: (objRow) => objRow.strDescription },
  { strHeader: "Payment Mode:", intWidth: 15.71, fnValue: (objRow) => objRow.strPaymentMode },
  { strHeader: "Employee Category", intWidth: 19.57, fnValue: (objRow) => objRow.strEmployeeCategory },
  { strHeader: "Dr. Account Code", intWidth: 17.29, fnValue: (objRow) => objRow.strDrAccountCode },
  { strHeader: "Account Code Desc", intWidth: 38, fnValue: (objRow) => objRow.strDrAccountDescription },
  { strHeader: "Cr. Account Code", intWidth: 17.14, fnValue: (objRow) => objRow.strCrAccountCode },
  { strHeader: "Account Code Desc", intWidth: 39.71, fnValue: (objRow) => objRow.strCrAccountDescription },
  { strHeader: "Transaction Mode ", intWidth: 18.43, fnValue: (objRow) => objRow.strTransactionMode },
  { strHeader: "Amount", intWidth: 16, fnValue: (objRow) => objRow.decAmount },
];

const intAmountColumn = lstSheetColumns.length;

/** AccountEntries_<Site>_<MMM-YYYY>.xlsx; "All" when the rows are of several sites. */
export function accountEntriesFileName(lstRows: AccountEntryRow[], strMonth: string, strExtension = "xlsx") {
  const lstSites = [...new Set(lstRows.map((objRow) => objRow.strSite))];
  const strSite = (lstSites.length === 1 ? lstSites[0] : "All").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() || "All";
  return `AccountEntries_${strSite}_${formatPayrollMonth(strMonth, "")}.${strExtension}`;
}

export function sumAccountEntries(lstRows: Array<Pick<AccountEntryRow, "decAmount">>) {
  return Math.round(lstRows.reduce((decTotal, objRow) => decTotal + Number(objRow.decAmount || 0), 0) * 100) / 100;
}

export async function buildAccountEntriesWorkbook(lstRows: AccountEntryRow[]) {
  const { Workbook } = await import("exceljs");
  const objWorkbook = new Workbook();
  const objSheet = objWorkbook.addWorksheet("sheet");
  objSheet.columns = lstSheetColumns.map((objColumn) => ({ width: objColumn.intWidth }));

  const addRow = (lstValues: Array<string | number>, blnBold: boolean) => {
    const objRow = objSheet.addRow(lstValues);
    lstValues.forEach((_, intIndex) => {
      const objCell = objRow.getCell(intIndex + 1);
      objCell.font = { name: "Arial", size: 10, bold: blnBold };
      // Codes stay text (never 101 or 1.01E+2); only Amount is a number.
      objCell.numFmt = intIndex + 1 === intAmountColumn ? "0.00" : "@";
    });
    return objRow;
  };

  addRow(lstSheetColumns.map((objColumn) => objColumn.strHeader), true);
  lstRows.forEach((objRow) => {
    const objSheetRow = addRow(lstSheetColumns.map((objColumn) => objColumn.fnValue(objRow)), false);
    if (objRow.blnMapped) return;
    // An amount without account codes stands out, as on screen.
    lstSheetColumns.forEach((_, intIndex) => {
      objSheetRow.getCell(intIndex + 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2CC" } };
    });
  });
  addRow(lstSheetColumns.map((_, intIndex) => (intIndex === 0 ? "Total" : intIndex + 1 === intAmountColumn ? sumAccountEntries(lstRows) : "")), true);
  return objWorkbook;
}

export async function exportAccountEntriesExcel(lstRows: AccountEntryRow[], strMonth: string) {
  const objBuffer = await (await buildAccountEntriesWorkbook(lstRows)).xlsx.writeBuffer();
  const strUrl = URL.createObjectURL(new Blob([objBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const objLink = document.createElement("a");
  objLink.href = strUrl;
  objLink.download = accountEntriesFileName(lstRows, strMonth);
  objLink.click();
  URL.revokeObjectURL(strUrl);
}
