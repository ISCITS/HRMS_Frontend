"use client";

import { Alert, Box, Button, TextField, Tooltip, Typography } from "@mui/material";
import { useState } from "react";

import CommonConfirmDialog from "@/Common/components/CommonConfirmDialog";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { accountEntriesReportService, type JournalVoucher } from "@/features/reports/services/accountEntriesReportService";
import type { ShownVoucher } from "@/features/reports/utils/accountVoucherViews";
import { formatPayrollMonth } from "@/lib/payrollMonth";

type AccountVoucherActionsProps = {
  objVoucher: JournalVoucher;
  objShown: ShownVoucher;
  strMonth: string;
  /** What the user should know before saving, though it does not stop them. */
  lstWarnings: string[];
  blnCanSave: boolean;
  blnCanCancel: boolean;
  blnCanPost: boolean;
  /** False until the finance department's accounts system is connected. */
  blnPostingConnected: boolean;
  blnDisabled: boolean;
  fnMoney: (decValue: number) => string;
  fnShowDifference: () => void;
  /** Something was saved: load the report again, on the same voucher when its key is given. */
  fnOnChanged: (strKeepView: string) => void;
};

type DialogKind = "save" | "cancel" | "post" | "markPosted" | "markNotPosted";

/** What can be done with the voucher on screen: save, compare, cancel, post to the accounts system. */
export default function AccountVoucherActions(objProps: AccountVoucherActionsProps) {
  const { objVoucher, objShown, strMonth } = objProps;
  // The kind stays while the dialog closes, so its text does not change under the closing animation.
  const [strDialog, setStrDialog] = useState<DialogKind>("save");
  const [blnOpen, setBlnOpen] = useState(false);
  const [strNote, setStrNote] = useState("");
  const [strError, setStrError] = useState("");
  const [blnBusy, setBlnBusy] = useState(false);

  const lstSaved = objVoucher.lstSaved ?? [];
  const objSaved = lstSaved.find((objItem) => objItem.intID === objShown.intSavedID);
  const blnLatestShown = Boolean(objSaved) && objSaved === lstSaved[lstSaved.length - 1];
  const strPosting = objSaved?.dicPosting?.strStatus ?? "";
  const blnNotPosted = strPosting === "" || strPosting === "FAILED";
  const blnShowSave = objProps.blnCanSave && Boolean(objVoucher.strVersion) && (lstSaved.length === 0 || objShown.strKey === "difference");
  const blnCanMarkNotPosted = strPosting === "UNCONFIRMED" || (strPosting === "POSTED" && Boolean(objSaved?.dicPosting?.blnManual));
  const strName = `${objShown.strSiteCode}, ${formatPayrollMonth(strMonth)}`;
  const strVoucher = `${objShown.strLabel} of ${strName} (${objProps.fnMoney(objShown.decDebitTotal)})`;
  const strSaveLabel = lstSaved.length ? "Save Difference" : "Save Voucher";
  const intSavedID = objSaved?.intID ?? 0;

  const dicDialogs: Record<DialogKind, { strTitle: string; strConfirm: string; strText: string; strNoteLabel?: string; fnRun: () => Promise<unknown> }> = {
    save: {
      strTitle: strSaveLabel, strConfirm: "Save",
      strText: `${strName}: ${lstSaved.length ? "difference" : "voucher"} of ${objProps.fnMoney(objShown.decDebitTotal)}. A saved voucher does not change. Later changes are saved as a difference.`,
      fnRun: () => accountEntriesReportService.saveVoucher(strMonth, Number(objVoucher.intAllocationEntityID), String(objVoucher.strVersion)),
    },
    cancel: {
      strTitle: "Cancel Voucher", strConfirm: "Cancel Voucher", strText: `Cancel ${strVoucher}? If finance already has it, tell them.`, strNoteLabel: "Reason",
      fnRun: () => accountEntriesReportService.cancelVoucher(intSavedID, strNote.trim()),
    },
    post: {
      strTitle: "Post to Accounts", strConfirm: "Post", strText: `Post ${strVoucher} to the accounts system? It cannot be cancelled here afterwards.`,
      fnRun: () => accountEntriesReportService.postVoucher(intSavedID),
    },
    markPosted: {
      strTitle: "Mark as Posted", strConfirm: "Mark as Posted", strText: `${strVoucher} is already in the accounts system.`, strNoteLabel: "Reference No. in the accounts system",
      fnRun: () => accountEntriesReportService.markVoucher(intSavedID, true, strNote.trim()),
    },
    markNotPosted: {
      strTitle: "Mark as Not Posted", strConfirm: "Mark as Not Posted", strText: `${strVoucher} is not in the accounts system. Check there first: it can be posted again after this.`, strNoteLabel: "Reason",
      fnRun: () => accountEntriesReportService.markVoucher(intSavedID, false, strNote.trim()),
    },
  };
  const dicDialog = dicDialogs[strDialog];

  function openDialog(strNext: DialogKind) {
    setStrNote("");
    setStrError("");
    setStrDialog(strNext);
    setBlnOpen(true);
  }

  async function confirm() {
    setBlnBusy(true);
    setStrError("");
    try {
      await dicDialog.fnRun();
      setBlnOpen(false);
      objProps.fnOnChanged(strDialog === "save" || strDialog === "cancel" ? "" : objShown.strKey);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to complete the action.");
    } finally {
      setBlnBusy(false);
    }
  }

  const button = (strLabel: string, strControl: string, fnOnClick: () => void, blnPrimary = false, blnOff = false) => (
    <Button className={blnPrimary ? styles.primaryButton : styles.secondaryButton} disabled={objProps.blnDisabled || blnOff} sx={{ "&&.Mui-disabled": { opacity: 0.45 } }} onClick={fnOnClick} data-controlid={`reports.account-entries.${strControl}.button`}>{strLabel}</Button>
  );
  return (
    <>
      {objVoucher.dicDifference && objShown.strKey !== "difference" ? button("Show Difference", "show-difference", objProps.fnShowDifference) : null}
      {blnShowSave ? button(strSaveLabel, "save-voucher", () => openDialog("save"), true) : null}
      {objProps.blnCanCancel && blnLatestShown && blnNotPosted ? button("Cancel Voucher", "cancel-voucher", () => openDialog("cancel")) : null}
      {objProps.blnCanPost && objSaved && blnCanMarkNotPosted ? button("Mark as Not Posted", "mark-not-posted", () => openDialog("markNotPosted")) : null}
      {objProps.blnCanPost && objSaved && strPosting !== "POSTED" ? button("Mark as Posted", "mark-posted", () => openDialog("markPosted")) : null}
      {objProps.blnCanPost && objSaved && blnNotPosted ? (
        <Tooltip title={objProps.blnPostingConnected ? "" : "The accounts system is not connected yet."}>
          <span>{button("Post to Accounts", "post-voucher", () => openDialog("post"), true, !objProps.blnPostingConnected)}</span>
        </Tooltip>
      ) : null}

      <CommonConfirmDialog
        blnOpen={blnOpen}
        strTitle={dicDialog.strTitle}
        strCancelLabel="Close"
        strConfirmLabel={blnBusy ? "Please wait..." : dicDialog.strConfirm}
        blnConfirmDisabled={blnBusy || Boolean(dicDialog.strNoteLabel && !strNote.trim())}
        blnCancelDisabled={blnBusy}
        onClose={() => { if (!blnBusy) setBlnOpen(false); }}
        onConfirm={() => void confirm()}
        rootControlId="reports.account-entries.voucher-dialog"
        nodeMessage={(
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, pt: 0.5 }}>
            <Typography variant="body2">{dicDialog.strText}</Typography>
            {dicDialog.strNoteLabel ? (
              <TextField
                className="app-mui-text-field" size="small" label={dicDialog.strNoteLabel} required autoFocus fullWidth value={strNote} disabled={blnBusy}
                onChange={(objEvent) => setStrNote(objEvent.target.value)} inputProps={{ maxLength: strDialog === "cancel" ? 500 : 100, "data-controlid": "reports.account-entries.voucher-note.input" }}
              />
            ) : null}
            {strDialog === "save" ? objProps.lstWarnings.map((strWarning) => <Alert key={strWarning} severity="warning">{strWarning}</Alert>) : null}
            {strError ? <Alert severity="error">{strError}</Alert> : null}
          </Box>
        )}
      />
    </>
  );
}
