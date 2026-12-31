import type { AccountEntriesReport, JournalVoucher, VoucherLine, VoucherPosting } from "@/features/reports/services/accountEntriesReportService";

/** One voucher as it is shown and exported: saved, the difference not saved yet, or the month's current entries. */
export type ShownVoucher = {
  /** "saved-<id>", "difference" or "current". */
  strKey: string;
  strLabel: string;
  intSavedID: number | null;
  /** 2 and up for a difference; null for a whole voucher. */
  intDifference: number | null;
  blnDraft: boolean;
  strTitle: string;
  strSiteCode: string;
  strCompanyName: string;
  lstLines: VoucherLine[];
  decDebitTotal: number;
  decCreditTotal: number;
};

/** Everything that can be shown for a site: saved ones first, in the order they were saved. */
export function voucherViews(objVoucher: JournalVoucher, objReport: Pick<AccountEntriesReport, "strVoucherTitle" | "blnReady">): ShownVoucher[] {
  const lstSaved = objVoucher.lstSaved ?? [];
  const title = (strTitle: string, intDifference: number | null) => (intDifference ? `${strTitle} - Difference ${intDifference}` : strTitle);
  const lstViews: ShownVoucher[] = lstSaved.map((objSaved) => {
    const intDifference = objSaved.intSequence > 1 ? objSaved.intSequence : null;
    return {
      strKey: `saved-${objSaved.intID}`, strLabel: intDifference ? `Difference ${intDifference}` : "Voucher 1", intSavedID: objSaved.intID, intDifference, blnDraft: false,
      strTitle: title(objSaved.strVoucherTitle, intDifference), strSiteCode: objSaved.strSiteCode, strCompanyName: objSaved.strCompanyName,
      lstLines: objSaved.lstLines, decDebitTotal: objSaved.decDebitTotal, decCreditTotal: objSaved.decCreditTotal,
    };
  });
  const dicSite = { strSiteCode: objVoucher.strSiteCode, strCompanyName: objVoucher.strCompanyName, intSavedID: null };
  if (objVoucher.dicDifference) {
    const intDifference = lstSaved.length + 1;
    lstViews.push({ ...dicSite, ...objVoucher.dicDifference, strKey: "difference", strLabel: `Difference ${intDifference} (not saved)`, intDifference, blnDraft: true, strTitle: title(objReport.strVoucherTitle, intDifference) });
  }
  lstViews.push({
    ...dicSite, strKey: "current", strLabel: "Current entries", intDifference: null,
    // Once a voucher is saved, that one is posted, not the current entries.
    blnDraft: !objReport.blnReady || lstSaved.length > 0,
    strTitle: objReport.strVoucherTitle, lstLines: objVoucher.lstLines, decDebitTotal: objVoucher.decDebitTotal, decCreditTotal: objVoucher.decCreditTotal,
  });
  return lstViews;
}

/** The chosen one; otherwise the latest saved, or the current entries when nothing is saved. */
export function pickVoucherView(lstViews: ShownVoucher[], strKey: string): ShownVoucher {
  const lstSaved = lstViews.filter((objView) => objView.intSavedID !== null);
  return lstViews.find((objView) => objView.strKey === strKey) ?? lstSaved[lstSaved.length - 1] ?? lstViews[lstViews.length - 1];
}

export function postingStatus(dicPosting: VoucherPosting | null | undefined): { strLabel: string; strColor: "success" | "warning" | "error" } | null {
  if (!dicPosting) return null;
  if (dicPosting.strStatus === "POSTED") return { strLabel: dicPosting.strReferenceNo ? `Posted: ${dicPosting.strReferenceNo}` : "Posted", strColor: "success" };
  return dicPosting.strStatus === "FAILED" ? { strLabel: "Not posted", strColor: "error" } : { strLabel: "Posting not confirmed", strColor: "warning" };
}

export function voucherStatus(objVoucher: JournalVoucher, blnReady: boolean): { strLabel: string; strColor: "success" | "warning" } {
  if (objVoucher.dicDifference) return { strLabel: "Changed since saved", strColor: "warning" };
  if (objVoucher.lstSaved?.length) return { strLabel: "Saved", strColor: "success" };
  return blnReady ? { strLabel: "Ready to post", strColor: "success" } : { strLabel: "Draft", strColor: "warning" };
}
