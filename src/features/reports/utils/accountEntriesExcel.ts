import type { AccountEntryRow } from "@/features/reports/services/accountEntriesReportService";
import type { ShownVoucher } from "@/features/reports/utils/accountVoucherViews";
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

/** blnWithAmount false = the account mapping itself: the client's ten columns, without Amount and Total. */
export async function buildAccountEntriesWorkbook(lstRows: AccountEntryRow[], blnWithAmount = true) {
  const lstColumns = blnWithAmount ? lstSheetColumns : lstSheetColumns.slice(0, -1);
  const { Workbook } = await import("exceljs");
  const objWorkbook = new Workbook();
  const objSheet = objWorkbook.addWorksheet("sheet");
  objSheet.columns = lstColumns.map((objColumn) => ({ width: objColumn.intWidth }));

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

  addRow(lstColumns.map((objColumn) => objColumn.strHeader), true);
  lstRows.forEach((objRow) => {
    const objSheetRow = addRow(lstColumns.map((objColumn) => objColumn.fnValue(objRow)), false);
    if (objRow.blnMapped) return;
    // An amount without account codes stands out, as on screen.
    lstColumns.forEach((_, intIndex) => {
      objSheetRow.getCell(intIndex + 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2CC" } };
    });
  });
  if (blnWithAmount) addRow(lstColumns.map((_, intIndex) => (intIndex === 0 ? "Total" : intIndex + 1 === intAmountColumn ? sumAccountEntries(lstRows) : "")), true);
  return objWorkbook;
}

/** strSuffix tells the entries behind a saved voucher from the current ones. */
export async function exportAccountEntriesExcel(lstRows: AccountEntryRow[], strMonth: string, strSuffix = "") {
  await downloadWorkbook(await buildAccountEntriesWorkbook(lstRows), accountEntriesFileName(lstRows, strMonth).replace(/\.xlsx$/, `${strSuffix}.xlsx`));
}

/** "408201 ( Basic Paid to Workmen )", as the client writes an account. */
export const voucherAccountText = (objLine: { strAccountCode: string; strAccountDescription: string }) => `${objLine.strAccountCode} ( ${objLine.strAccountDescription} )`;
export const voucherSiteText = (objVoucher: Pick<ShownVoucher, "strSiteCode" | "strCompanyName">) => `${objVoucher.strSiteCode} (${objVoucher.strCompanyName})`;

/** [DRAFT_]JournalVoucher_<Site|All>_<MMM-YYYY>[_Difference-2].xlsx */
export function voucherFileName(lstVouchers: ShownVoucher[], strMonth: string) {
  const setSites = new Set(lstVouchers.map((objVoucher) => objVoucher.strSiteCode));
  const strDifference = lstVouchers.length === 1 && lstVouchers[0].intDifference ? `_Difference-${lstVouchers[0].intDifference}` : "";
  const strSite = (setSites.size === 1 ? lstVouchers[0].strSiteCode : "All").replace(/[\\/:*?"<>|]+/g, " ").trim() || "All";
  return `${lstVouchers.some((objVoucher) => objVoucher.blnDraft) ? "DRAFT_" : ""}JournalVoucher_${strSite}_${formatPayrollMonth(strMonth, "")}${strDifference}.xlsx`;
}

/** The client's Journal Voucher Detail Report (their Azad.xlsx, RPL.xlsx ...): one sheet per voucher. */
export async function buildJournalVoucherWorkbook(lstVouchers: ShownVoucher[], strMonth: string) {
  const { Workbook } = await import("exceljs");
  const objWorkbook = new Workbook();
  const objGrey = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFACA8A8" } };
  const objThin = { style: "thin" as const };
  const objBorder = { top: objThin, left: objThin, bottom: objThin, right: objThin };
  const setNames = new Set<string>();
  lstVouchers.forEach((objVoucher, intIndex) => {
    // Excel: at most 31 characters, none of []:*?/\\ and no quote at an end, unique whatever the case.
    const strMonthText = `${formatPayrollMonth(strMonth, "")}${objVoucher.intDifference ? ` Diff ${objVoucher.intDifference}` : ""}`;
    let strName = `${objVoucher.strSiteCode.replace(/[[\]:*?/\\']+/g, " ").trim().slice(0, 30 - strMonthText.length)} ${strMonthText}`.trim();
    if (setNames.has(strName.toLowerCase())) strName = `${intIndex + 1} ${strName}`.slice(0, 31);
    setNames.add(strName.toLowerCase());
    const objSheet = objWorkbook.addWorksheet(strName);
    objSheet.columns = [{ width: 55 }, { width: 30 }, { width: 30 }];
    [[objVoucher.strTitle, 15], [voucherSiteText(objVoucher), 11]].forEach(([strText, intSize], intRow) => {
      objSheet.mergeCells(intRow + 1, 1, intRow + 1, 3);
      const objCell = objSheet.getCell(intRow + 1, 1);
      objCell.value = strText;
      objCell.font = { name: "Arial", size: Number(intSize), bold: intRow === 0 };
      objCell.alignment = { horizontal: "center" };
      if (intRow === 0) objCell.fill = objGrey;
    });
    const objHeader = objSheet.addRow(["Account Code and Description", "Domestic Currency (Dr)", "Domestic Currency (Cr)"]);
    objHeader.eachCell((objCell) => {
      objCell.font = { name: "Arial", size: 12, bold: true };
      objCell.alignment = { horizontal: "center" };
      objCell.fill = objGrey;
      objCell.border = objBorder;
    });
    objVoucher.lstLines.forEach((objLine) => {
      objSheet.addRow([voucherAccountText(objLine), objLine.decDebit, objLine.decCredit]).eachCell((objCell, intColumn) => {
        objCell.border = objBorder;
        objCell.alignment = { horizontal: intColumn === 1 ? "left" : "right" };
        if (intColumn > 1) objCell.numFmt = "#,##0.00";
      });
    });
    const intLast = objSheet.rowCount;
    const fnTotal = (strColumn: string, decTotal: number) => (intLast > 3 ? { formula: `SUM(${strColumn}4:${strColumn}${intLast})`, result: decTotal } : 0);
    objSheet.addRow(["", fnTotal("B", objVoucher.decDebitTotal), fnTotal("C", objVoucher.decCreditTotal)]).eachCell((objCell, intColumn) => {
      if (intColumn === 1) return;
      objCell.border = objBorder;
      objCell.font = { name: "Calibri", size: 11, bold: true };
      objCell.numFmt = "#,##0.00";
    });
  });
  return objWorkbook;
}

export async function exportJournalVoucherExcel(lstVouchers: ShownVoucher[], strMonth: string) {
  await downloadWorkbook(await buildJournalVoucherWorkbook(lstVouchers, strMonth), voucherFileName(lstVouchers, strMonth));
}

/** The mapping of one site in the client's sheet, which Import reads back. */
export async function exportAccountMappingExcel(lstRows: Array<Omit<AccountEntryRow, "decAmount" | "blnMapped" | "strIssue">>, strSite: string) {
  const objWorkbook = await buildAccountEntriesWorkbook(lstRows.map((objRow) => ({ ...objRow, decAmount: 0, blnMapped: true, strIssue: "" })), false);
  await downloadWorkbook(objWorkbook, `PayCodeVsAccountCode_${strSite.replace(/[\\/:*?"<>|]+/g, " ").trim()}.xlsx`);
}

async function downloadWorkbook(objWorkbook: Awaited<ReturnType<typeof buildAccountEntriesWorkbook>>, strFileName: string) {
  const objBuffer = await objWorkbook.xlsx.writeBuffer();
  const strUrl = URL.createObjectURL(new Blob([objBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const objLink = document.createElement("a");
  objLink.href = strUrl;
  objLink.download = strFileName;
  objLink.click();
  URL.revokeObjectURL(strUrl);
}
