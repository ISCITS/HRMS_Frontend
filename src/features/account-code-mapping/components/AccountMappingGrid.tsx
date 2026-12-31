"use client";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import {
  Box, Button, Checkbox, Chip, FormControlLabel, IconButton, InputAdornment, MenuItem, Paper, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, Tooltip, Typography,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";

import { AutoSelectSingleOption, selectClearAdornment } from "@/Common/components/SelectSingleOptionHelpers";
import BlockingLoader, { DottedLoader } from "@/components/shared/BlockingLoader";
import { AddMappingRowsDialog, ClientSheetDialog, CopyMappingDialog, SetAccountsDialog } from "@/features/account-code-mapping/components/AccountMappingDialogs";
import AccountMappingImportDialog from "@/features/account-code-mapping/components/AccountMappingImportDialog";
import PickCell from "@/features/account-code-mapping/components/PickCell";
import {
  accountCodeMappingService, type AccountCodeMasters, type AccountCodeOptions, type MissingAccountCode,
} from "@/features/account-code-mapping/services/accountCodeMappingService";
import { addDrafts, buildDrafts, collectChanges, transactionModeOf, type AccountMappingDraft } from "@/features/account-code-mapping/utils/accountMappingDraft";
import { exportAccountMappingExcel } from "@/features/reports/utils/accountEntriesExcel";
import SettingsHeaderActions from "@/features/settings/components/SettingsHeaderActions";
import { formatPayrollMonth } from "@/lib/payrollMonth";

type DialogCode = "add" | "accounts" | "copy" | "client-sheet" | "import";
type Props = {
  dicOptions: AccountCodeOptions;
  dicMasters: AccountCodeMasters;
  strEntityID: string;
  onEntityChange: (strEntityID: string) => void;
  blnCanEdit: boolean;
  blnCanImport: boolean;
  blnCanExport: boolean;
  /** Runs the action, after asking when there are unsaved changes. */
  guard: (fnAction: () => void) => void;
  onDirtyChange: (blnDirty: boolean) => void;
  reload: () => Promise<void>;
  onMessage: (strMessage: string, strSeverity: "success" | "error") => void;
  objHeaderActionsContainer: HTMLElement | null;
};

const lstHeaders = ["Pay Code", "Description", "Payment Mode", "Employee Category", "Dr. Account Code", "Dr. Account Desc", "Cr. Account Code", "Cr. Account Desc", "Transaction Mode", "Active"];

/** Account Configuration > Account Mapping: one site's Pay Code vs Account Code sheet, edited in place. */
export default function AccountMappingGrid({
  dicOptions, dicMasters, strEntityID, onEntityChange, blnCanEdit, blnCanImport, blnCanExport, guard, onDirtyChange, reload, onMessage, objHeaderActionsContainer,
}: Props) {
  const intEntityID = Number(strEntityID);
  const lstEntities = useMemo(() => dicOptions.lstEntities.filter((objEntity) => objEntity.blnIsActive || dicMasters.lstMappings.some((objRow) => objRow.intAllocationEntityID === objEntity.intID)), [dicOptions.lstEntities, dicMasters.lstMappings]);
  // Rows of a client number that no salary component uses (115 ADVANCE) are kept, but there is nothing to post under them.
  const lstSaved = useMemo(() => dicMasters.lstMappings.filter((objRow) => objRow.intAllocationEntityID === intEntityID && objRow.strPayCode), [dicMasters.lstMappings, intEntityID]);
  const [strMonth, setStrMonth] = useState(dicOptions.lstMonths[0] ?? "");
  const [lstMissing, setLstMissing] = useState<MissingAccountCode[]>([]);
  const [blnChecking, setBlnChecking] = useState(false);
  const [lstDrafts, setLstDrafts] = useState<AccountMappingDraft[]>([]);
  const [setTicked, setSetTicked] = useState<Set<string>>(new Set());
  const [strText, setStrText] = useState("");
  const [strMode, setStrMode] = useState("");
  const [blnMissingOnly, setBlnMissingOnly] = useState(false);
  const [strDialog, setStrDialog] = useState<DialogCode | null>(null);
  const [blnSaving, setBlnSaving] = useState(false);
  const [blnShowErrors, setBlnShowErrors] = useState(false);

  const showError = (objError: unknown) => onMessage(objError instanceof Error ? objError.message : "Request failed.", "error");

  useEffect(() => {
    setLstMissing([]);
    if (!intEntityID || !strMonth) return;
    let blnCurrent = true;
    setBlnChecking(true);
    accountCodeMappingService.getMissing(strMonth, intEntityID)
      .then((lstFound) => { if (blnCurrent) setLstMissing(lstFound); })
      .catch((objError) => { if (blnCurrent) showError(objError); })
      .finally(() => { if (blnCurrent) setBlnChecking(false); });
    return () => { blnCurrent = false; };
    // dicMasters: a save changes what is missing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intEntityID, strMonth, dicMasters]);

  function resetDrafts() {
    setLstDrafts(buildDrafts(lstSaved, lstMissing));
    setSetTicked(new Set());
    setBlnShowErrors(false);
  }

  // The site, month and saved rows change only after "guard", and the month's check cannot be edited over (the grid waits for it).
  useEffect(resetDrafts, [lstSaved, lstMissing]);

  const objChanges = useMemo(() => collectChanges(lstDrafts, lstSaved), [lstDrafts, lstSaved]);
  const blnDirty = objChanges.intCount > 0;
  useEffect(() => { onDirtyChange(blnDirty); return () => onDirtyChange(false); }, [blnDirty, onDirtyChange]);

  const mapAccounts = useMemo(() => new Map(dicMasters.lstGlAccounts.map((objAccount) => [objAccount.intID, objAccount])), [dicMasters.lstGlAccounts]);
  const lstAccountOptions = useMemo(() => dicMasters.lstGlAccounts.map((objAccount) => ({ ...objAccount, strLabel: `${objAccount.strAccountCode} - ${objAccount.strAccountDescription}` })), [dicMasters.lstGlAccounts]);
  const lstVisible = useMemo(() => {
    const strNeedle = strText.trim().toLowerCase();
    const accountText = (intID: number | null) => { const objAccount = intID ? mapAccounts.get(intID) : undefined; return objAccount ? `${objAccount.strAccountCode} ${objAccount.strAccountDescription}` : ""; };
    return lstDrafts.filter((objRow) =>
      (!blnMissingOnly || Boolean(objRow.strIssue))
      && (!strMode || objRow.strPaymentMode === strMode)
      && (!strNeedle || [objRow.strPayCode, objRow.strDescription, objRow.strEmployeeCategory, accountText(objRow.intDrAccountID), accountText(objRow.intCrAccountID)].some((strValue) => strValue.toLowerCase().includes(strNeedle))));
  }, [lstDrafts, strText, strMode, blnMissingOnly, mapAccounts]);
  // An amount without a pay code needs its salary component first.
  const lstTickable = lstVisible.filter((objRow) => objRow.intPayCodeID !== null);
  const lstTickedRows = lstDrafts.filter((objRow) => setTicked.has(objRow.strKey));
  const intMissing = lstDrafts.filter((objRow) => objRow.strIssue).length;
  const strSiteName = lstEntities.find((objEntity) => objEntity.intID === intEntityID)?.strEntityName ?? "";
  const blnBusy = blnSaving || blnChecking;

  const change = (strKey: string, dicChange: Partial<AccountMappingDraft>) => setLstDrafts((lstPrevious) => lstPrevious.map((objRow) => (objRow.strKey === strKey ? { ...objRow, ...dicChange } : objRow)));
  const tick = (lstKeys: string[], blnTicked: boolean) => setSetTicked((setPrevious) => {
    const setNext = new Set(setPrevious);
    lstKeys.forEach((strKey) => (blnTicked ? setNext.add(strKey) : setNext.delete(strKey)));
    return setNext;
  });

  function removeTicked() {
    setLstDrafts((lstPrevious) => lstPrevious.flatMap((objRow) => {
      if (!setTicked.has(objRow.strKey)) return [objRow];
      // An amount payroll needs stays in the list, without accounts.
      return objRow.strIssue && objRow.intID === null ? [{ ...objRow, intDrAccountID: null, intCrAccountID: null }] : [];
    }));
    setSetTicked(new Set());
  }

  /** Runs a change on the server, then loads everything again. */
  async function run(fnChange: () => Promise<string>) {
    setBlnSaving(true);
    try {
      const strMessage = await fnChange();
      setStrDialog(null);
      await reload();
      onMessage(strMessage, "success");
    } catch (objError) {
      showError(objError);
    } finally {
      setBlnSaving(false);
    }
  }

  function save() {
    if (objChanges.setInvalid.size) {
      setBlnShowErrors(true);
      onMessage(`${objChanges.setInvalid.size} row(s) need two different accounts: Dr. and Cr.`, "error");
      return;
    }
    void run(async () => {
      await accountCodeMappingService.saveMappings(intEntityID, objChanges.lstRows, objChanges.lstDeletedIDs);
      return "Account mapping saved successfully.";
    });
  }

  function exportExcel() {
    const lstRows = lstVisible.filter((objRow) => objRow.intID !== null).map((objRow, intIndex) => {
      const objDr = mapAccounts.get(objRow.intDrAccountID ?? 0);
      const objCr = mapAccounts.get(objRow.intCrAccountID ?? 0);
      return {
        intID: intIndex + 1, strSite: lstSaved[0]?.strSiteName ?? strSiteName, strPayCode: objRow.strPayCode, strDescription: objRow.strDescription, strPaymentMode: objRow.strPaymentMode,
        strEmployeeCategory: objRow.strEmployeeCategory, strDrAccountCode: objDr?.strAccountCode ?? "", strDrAccountDescription: objDr?.strAccountDescription ?? "",
        strCrAccountCode: objCr?.strAccountCode ?? "", strCrAccountDescription: objCr?.strAccountDescription ?? "", strTransactionMode: transactionModeOf(objRow.strPaymentMode),
      };
    });
    exportAccountMappingExcel(lstRows, strSiteName).catch(showError);
  }

  const startButtons = (
    <>
      {blnCanEdit ? <Button className="app-btn app-btn-outline" startIcon={<ContentCopyRoundedIcon />} disabled={blnBusy} onClick={() => guard(() => setStrDialog("copy"))} data-controlid="account-entries.mapping.copy.button">Copy</Button> : null}
      {blnCanImport ? <Button className="app-btn app-btn-outline" startIcon={<UploadFileIcon />} disabled={blnBusy} onClick={() => guard(() => setStrDialog("import"))} data-controlid="account-entries.mapping.import.button">Import</Button> : null}
    </>
  );

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: "8px", borderColor: "#dfe9f5", position: "relative" }}>
      {blnCanEdit ? (
        <SettingsHeaderActions objContainer={objHeaderActionsContainer}>
          <Button className="app-btn app-btn-outline" onClick={resetDrafts} disabled={blnBusy || !blnDirty} controlId="account-configuration.cancel.button">Cancel</Button>
          <Button className="app-btn app-btn-primary" onClick={save} disabled={blnBusy || !blnDirty} controlId="account-configuration.save.button">Save{blnDirty ? ` (${objChanges.intCount})` : ""}</Button>
        </SettingsHeaderActions>
      ) : null}

      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.25, alignItems: "center", mb: 1.5 }}>
        <AutoSelectSingleOption lstValues={lstEntities.map((objEntity) => String(objEntity.intID))} value={strEntityID} onSelect={onEntityChange} blnDisabled={blnBusy} />
        <TextField
          className="app-mui-text-field" size="small" select required label="Site" value={strEntityID} disabled={blnBusy} sx={{ width: 200 }}
          onChange={(objEvent) => { const strNext = objEvent.target.value; guard(() => onEntityChange(strNext)); }}
          InputProps={{ endAdornment: selectClearAdornment(strEntityID, () => guard(() => onEntityChange("")), blnBusy, "Site") }}
          inputProps={{ "data-controlid": "account-entries.mapping.site.select" }}
        >
          {lstEntities.map((objEntity) => <MenuItem key={objEntity.intID} value={String(objEntity.intID)}>{objEntity.strEntityName}</MenuItem>)}
        </TextField>
        {intEntityID ? (
          <>
            <TextField
              className="app-mui-text-field" size="small" label="Pay Code / Account / Category" value={strText} onChange={(objEvent) => setStrText(objEvent.target.value)} sx={{ flex: "1 1 220px", maxWidth: 340 }}
              InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon className="app-search-adornment-icon" /></InputAdornment> }}
              inputProps={{ "data-controlid": "account-entries.mapping.search.input" }}
            />
            <TextField
              className="app-mui-text-field" size="small" select label="Payment Mode" value={strMode} onChange={(objEvent) => setStrMode(objEvent.target.value)} sx={{ width: 180 }}
              InputProps={{ endAdornment: selectClearAdornment(strMode, () => setStrMode(""), false, "Payment Mode") }}
              inputProps={{ "data-controlid": "account-entries.mapping.mode.select" }}
            >
              {dicOptions.lstPaymentModes.map((strValue) => <MenuItem key={strValue} value={strValue}>{strValue}</MenuItem>)}
            </TextField>
            {dicOptions.lstMonths.length ? (
              <>
                <TextField
                  className="app-mui-text-field" size="small" select label="Check Month" value={strMonth} disabled={blnBusy} sx={{ width: 140 }}
                  onChange={(objEvent) => { const strNext = objEvent.target.value; guard(() => setStrMonth(strNext)); }}
                  inputProps={{ "data-controlid": "account-entries.mapping.month.select" }}
                >
                  {dicOptions.lstMonths.map((strValue) => <MenuItem key={strValue} value={strValue}>{formatPayrollMonth(strValue, "")}</MenuItem>)}
                </TextField>
                <FormControlLabel
                  sx={{ ml: 0.5 }}
                  control={<Switch size="small" checked={blnMissingOnly} onChange={(objEvent) => setBlnMissingOnly(objEvent.target.checked)} />}
                  label={<Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>Missing only {blnChecking ? <DottedLoader intSize={16} /> : <Chip size="small" color={intMissing ? "warning" : "success"} label={intMissing} />}</Box>}
                />
              </>
            ) : null}
          </>
        ) : null}
      </Box>

      {!intEntityID ? (
        <Typography sx={{ py: 5, textAlign: "center", color: "text.secondary" }}>Select a site.</Typography>
      ) : blnChecking ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 5 }}><DottedLoader /></Box>
      ) : (
        <>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center", mb: 1 }}>
            {blnCanEdit ? <Button className="app-btn app-btn-primary" startIcon={<AddRoundedIcon />} disabled={blnBusy} onClick={() => setStrDialog("add")} data-controlid="account-entries.mapping.add.button">Add Rows</Button> : null}
            {startButtons}
            {blnCanEdit && !lstSaved.length ? <Button className="app-btn app-btn-outline" disabled={blnBusy} onClick={() => guard(() => setStrDialog("client-sheet"))} data-controlid="account-entries.mapping.client-sheet.button">Use Client Sheet</Button> : null}
            {blnCanExport && lstSaved.length ? (
              <Tooltip title={blnDirty ? "Save your changes first" : ""}>
                <span><Button className="app-btn app-btn-outline" startIcon={<FileDownloadOutlinedIcon />} disabled={blnBusy || blnDirty || !lstVisible.some((objRow) => objRow.intID !== null)} onClick={exportExcel} data-controlid="account-entries.mapping.export.button">Export</Button></span>
              </Tooltip>
            ) : null}
            {blnCanEdit && lstTickedRows.length ? (
              <>
                <Button className="app-btn app-btn-outline" onClick={() => setStrDialog("accounts")} data-controlid="account-entries.mapping.set-accounts.button">Set Accounts ({lstTickedRows.length})</Button>
                <Button className="app-btn app-btn-outline" color="error" startIcon={<DeleteOutlineRoundedIcon />} onClick={removeTicked} data-controlid="account-entries.mapping.delete.button">Delete ({lstTickedRows.length})</Button>
              </>
            ) : null}
            <Typography variant="body2" color="text.secondary" sx={{ ml: "auto" }}>{lstVisible.length} of {lstDrafts.length} rows</Typography>
          </Box>
          <TableContainer sx={{ maxHeight: "calc(100vh - 330px)", minHeight: 220 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  {blnCanEdit ? (
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        inputProps={{ "aria-label": "Select all rows" }}
                        checked={lstTickable.length > 0 && lstTickable.every((objRow) => setTicked.has(objRow.strKey))}
                        indeterminate={lstTickable.some((objRow) => setTicked.has(objRow.strKey)) && !lstTickable.every((objRow) => setTicked.has(objRow.strKey))}
                        onChange={(objEvent) => tick(lstTickable.map((objRow) => objRow.strKey), objEvent.target.checked)}
                      />
                    </TableCell>
                  ) : null}
                  {lstHeaders.map((strHeader) => <TableCell key={strHeader}>{strHeader}</TableCell>)}
                </TableRow>
              </TableHead>
              <TableBody>
                {lstVisible.map((objRow) => {
                  const blnError = blnShowErrors && objChanges.setInvalid.has(objRow.strKey);
                  const accountCells = (strSide: "Dr" | "Cr") => {
                    const strField = strSide === "Dr" ? "intDrAccountID" as const : "intCrAccountID" as const;
                    const objAccount = mapAccounts.get(objRow[strField] ?? 0);
                    return (
                      <>
                        <TableCell>
                          <PickCell
                            strLabel={`${strSide}. Account Code`} strText={objAccount?.strAccountCode ?? ""} intValue={objRow[strField]} lstOptions={lstAccountOptions}
                            blnReadOnly={!blnCanEdit || objRow.intPayCodeID === null} blnError={blnError} onChange={(intID) => change(objRow.strKey, { [strField]: intID })}
                            strControlId={`account-entries.mapping.row.${strSide.toLowerCase()}.select`}
                          />
                        </TableCell>
                        <TableCell>{objAccount?.strAccountDescription ?? ""}</TableCell>
                      </>
                    );
                  };
                  return (
                    <TableRow key={objRow.strKey} hover sx={objRow.strIssue ? { "& > td": { backgroundColor: "#fff8e1" } } : undefined}>
                      {blnCanEdit ? (
                        <TableCell padding="checkbox">
                          <Checkbox size="small" inputProps={{ "aria-label": `Select ${objRow.strPayCode} ${objRow.strPaymentMode} ${objRow.strEmployeeCategory}` }} disabled={objRow.intPayCodeID === null} checked={setTicked.has(objRow.strKey)} onChange={(objEvent) => tick([objRow.strKey], objEvent.target.checked)} />
                        </TableCell>
                      ) : null}
                      <TableCell>{objRow.strPayCode || "-"}</TableCell>
                      <TableCell>
                        {objRow.strDescription}
                        {objRow.strIssue ? (
                          <Typography component="div" sx={{ fontSize: "0.72rem", color: "warning.dark" }}>
                            {objRow.strIssue}{objRow.decAmount !== null ? ` Amount ${objRow.decAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}` : ""}
                          </Typography>
                        ) : null}
                      </TableCell>
                      <TableCell>{objRow.strPaymentMode}</TableCell>
                      <TableCell>{objRow.strEmployeeCategory}</TableCell>
                      {accountCells("Dr")}
                      {accountCells("Cr")}
                      <TableCell>{transactionModeOf(objRow.strPaymentMode)}</TableCell>
                      <TableCell>
                        {objRow.intID !== null
                          ? <Switch size="small" checked={objRow.blnIsActive} disabled={!blnCanEdit} onChange={(objEvent) => change(objRow.strKey, { blnIsActive: objEvent.target.checked })} inputProps={{ "aria-label": "Active" }} />
                          : !objRow.strIssue ? <IconButton size="small" aria-label="Remove row" onClick={() => setLstDrafts((lstPrevious) => lstPrevious.filter((objItem) => objItem.strKey !== objRow.strKey))}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton> : null}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {!lstVisible.length ? (
                  <TableRow><TableCell colSpan={lstHeaders.length + 1} sx={{ textAlign: "center", py: 4 }}>{lstDrafts.length ? "No records found." : "No account mapping for this site yet."}</TableCell></TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}

      {strDialog === "add" ? (
        <AddMappingRowsDialog
          lstPayCodes={dicMasters.lstPayCodes.filter((objPayCode) => objPayCode.strPayCode)} lstPaymentModes={dicOptions.lstPaymentModes} lstCategories={dicOptions.lstCategories} lstAccounts={lstAccountOptions} onClose={() => setStrDialog(null)}
          onAdd={(objPayCode, lstModes, lstCategories, intDr, intCr) => {
            const objResult = addDrafts(lstDrafts, objPayCode, lstModes, lstCategories, intDr, intCr);
            setLstDrafts(objResult.lstDrafts);
            setStrDialog(null);
            const strSkipped = objResult.intSkipped ? ` ${objResult.intSkipped} already in the list.` : "";
            onMessage(objResult.intAdded ? `${objResult.intAdded} row(s) added.${strSkipped} Click Save to keep them.` : `Nothing added.${strSkipped}`, objResult.intAdded ? "success" : "error");
          }}
        />
      ) : null}
      {strDialog === "accounts" ? (
        <SetAccountsDialog
          intRowCount={lstTickedRows.length} lstAccounts={lstAccountOptions} onClose={() => setStrDialog(null)}
          onApply={(intDr, intCr) => {
            setLstDrafts((lstPrevious) => lstPrevious.map((objRow) => (setTicked.has(objRow.strKey) ? { ...objRow, intDrAccountID: intDr ?? objRow.intDrAccountID, intCrAccountID: intCr ?? objRow.intCrAccountID } : objRow)));
            setSetTicked(new Set());
            setStrDialog(null);
          }}
        />
      ) : null}
      {strDialog === "copy" ? (
        <CopyMappingDialog
          intToEntityID={intEntityID} lstEntities={lstEntities} lstCategories={dicOptions.lstCategories} onClose={() => setStrDialog(null)}
          onCopy={(objCopy) => void run(async () => {
            const objResult = await accountCodeMappingService.copyMappings(objCopy);
            return `Copied: ${objResult.intCreatedCount} added, ${objResult.intUpdatedCount} updated, ${objResult.intSkippedCount} left as they were.`;
          })}
        />
      ) : null}
      {strDialog === "client-sheet" ? (
        <ClientSheetDialog
          strSiteName={strSiteName} onClose={() => setStrDialog(null)}
          onLoad={(blnStaffPAsStaff) => void run(async () => `${(await accountCodeMappingService.loadClientSheet(intEntityID, blnStaffPAsStaff)).intCreatedCount} rows added.`)}
        />
      ) : null}
      <AccountMappingImportDialog
        blnOpen={strDialog === "import"} lstEntities={lstEntities} strDefaultEntityID={strEntityID} onClose={() => setStrDialog(null)}
        onImported={(strMessage, strImportedID) => { onEntityChange(strImportedID); void run(async () => strMessage); }}
      />
      <BlockingLoader blnOpen={blnSaving} strLabel="Processing..." intZIndex={1400} />
    </Paper>
  );
}
