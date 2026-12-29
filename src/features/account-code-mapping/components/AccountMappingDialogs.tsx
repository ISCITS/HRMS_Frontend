"use client";

import { Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Radio, RadioGroup, TextField, Typography } from "@mui/material";
import { useState, type ReactNode } from "react";

import { AutoSelectSingleOption, selectClearAdornment } from "@/Common/components/SelectSingleOptionHelpers";
import { PickField, type PickOption } from "@/features/account-code-mapping/components/PickCell";
import type { AccountCodeOptions, AccountMappingCopy, PayCodeRecord } from "@/features/account-code-mapping/services/accountCodeMappingService";
import CheckboxMultiSelectFilter from "@/features/reports/components/CheckboxMultiSelectFilter";

/** Each dialog is mounted only while open, so it always starts empty. */
function MappingDialog({ strTitle, strConfirmLabel, blnConfirmDisabled, onConfirm, onClose, strControlId, children }: {
  strTitle: string; strConfirmLabel: string; blnConfirmDisabled: boolean; onConfirm: () => void; onClose: () => void; strControlId: string; children: ReactNode;
}) {
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth data-controlid={`account-entries.${strControlId}.dialog`}>
      <DialogTitle>{strTitle}</DialogTitle>
      <DialogContent dividers><Box sx={{ display: "grid", gap: 1.75, pt: 0.5 }}>{children}</Box></DialogContent>
      <DialogActions>
        <Button className="app-btn app-btn-outline" onClick={onClose}>Cancel</Button>
        <Button className="app-btn app-btn-primary" onClick={onConfirm} disabled={blnConfirmDisabled} data-controlid={`account-entries.${strControlId}.confirm.button`}>{strConfirmLabel}</Button>
      </DialogActions>
    </Dialog>
  );
}

export function AddMappingRowsDialog({ lstPayCodes, lstPaymentModes, lstCategories, lstAccounts, onAdd, onClose }: {
  lstPayCodes: PayCodeRecord[]; lstPaymentModes: string[]; lstCategories: string[]; lstAccounts: PickOption[];
  onAdd: (objPayCode: PayCodeRecord, lstModes: string[], lstCategories: string[], intDrAccountID: number, intCrAccountID: number) => void; onClose: () => void;
}) {
  const [intPayCodeID, setIntPayCodeID] = useState<number | null>(null);
  const [strModes, setStrModes] = useState("");
  const [strCategories, setStrCategories] = useState("");
  const [intDr, setIntDr] = useState<number | null>(null);
  const [intCr, setIntCr] = useState<number | null>(null);
  const objPayCode = lstPayCodes.find((objItem) => objItem.intID === intPayCodeID);
  const blnSame = Boolean(intDr) && intDr === intCr;
  const toOptions = (lstValues: string[]) => lstValues.map((strValue) => ({ strValue, strLabel: strValue }));
  return (
    <MappingDialog
      strTitle="Add Rows"
      strConfirmLabel="Add"
      strControlId="add-rows"
      blnConfirmDisabled={!objPayCode || !strModes || !strCategories || !intDr || !intCr || blnSame}
      onConfirm={() => { if (objPayCode && intDr && intCr) onAdd(objPayCode, strModes.split(","), strCategories.split(","), intDr, intCr); }}
      onClose={onClose}
    >
      <PickField strLabel="Pay Code" intValue={intPayCodeID} lstOptions={lstPayCodes.map((objItem) => ({ intID: objItem.intID, blnIsActive: true, strLabel: `${objItem.strPayCode} - ${objItem.strDescription}` }))} onChange={setIntPayCodeID} blnRequired strControlId="account-entries.add-rows.pay-code.select" />
      <CheckboxMultiSelectFilter strLabel="Payment Mode *" strPlaceholder="Select" strValue={strModes} fnOnChange={setStrModes} lstOptions={toOptions(lstPaymentModes)} strControlId="account-entries.add-rows.mode.select" />
      <CheckboxMultiSelectFilter strLabel="Employee Category *" strPlaceholder="Select" strValue={strCategories} fnOnChange={setStrCategories} lstOptions={toOptions(lstCategories)} strControlId="account-entries.add-rows.category.select" />
      <PickField strLabel="Dr. Account" intValue={intDr} lstOptions={lstAccounts} onChange={setIntDr} blnRequired strControlId="account-entries.add-rows.dr.select" />
      <PickField strLabel="Cr. Account" intValue={intCr} lstOptions={lstAccounts} onChange={setIntCr} blnRequired strControlId="account-entries.add-rows.cr.select" />
      {blnSame ? <Typography variant="body2" color="error">Dr. and Cr. Account cannot be the same.</Typography> : null}
    </MappingDialog>
  );
}

export function SetAccountsDialog({ intRowCount, lstAccounts, onApply, onClose }: {
  intRowCount: number; lstAccounts: PickOption[]; onApply: (intDrAccountID: number | null, intCrAccountID: number | null) => void; onClose: () => void;
}) {
  const [intDr, setIntDr] = useState<number | null>(null);
  const [intCr, setIntCr] = useState<number | null>(null);
  return (
    <MappingDialog strTitle={`Set Accounts for ${intRowCount} Row(s)`} strConfirmLabel="Apply" strControlId="set-accounts" blnConfirmDisabled={(!intDr && !intCr) || intDr === intCr} onConfirm={() => onApply(intDr, intCr)} onClose={onClose}>
      <PickField strLabel="Dr. Account (empty = no change)" intValue={intDr} lstOptions={lstAccounts} onChange={setIntDr} strControlId="account-entries.set-accounts.dr.select" />
      <PickField strLabel="Cr. Account (empty = no change)" intValue={intCr} lstOptions={lstAccounts} onChange={setIntCr} strControlId="account-entries.set-accounts.cr.select" />
    </MappingDialog>
  );
}

export function CopyMappingDialog({ intToEntityID, lstEntities, lstCategories, onCopy, onClose }: {
  intToEntityID: number; lstEntities: AccountCodeOptions["lstEntities"]; lstCategories: string[]; onCopy: (objCopy: AccountMappingCopy) => void; onClose: () => void;
}) {
  const [strFrom, setStrFrom] = useState("");
  const [strFromCategory, setStrFromCategory] = useState("");
  const [strToCategory, setStrToCategory] = useState("");
  const [blnReplace, setBlnReplace] = useState(false);
  const blnSameSite = Number(strFrom) === intToEntityID;
  const strToName = lstEntities.find((objEntity) => objEntity.intID === intToEntityID)?.strEntityName ?? "";
  const select = (strLabel: string, strValue: string, setValue: (strNext: string) => void, lstOptions: Array<[string, string]>, strControl: string, blnRequired: boolean) => (
    <Box>
      <TextField
        className="app-mui-text-field" select size="small" fullWidth required={blnRequired} label={strLabel} value={strValue}
        onChange={(objEvent) => setValue(objEvent.target.value)}
        InputProps={{ endAdornment: selectClearAdornment(strValue, () => setValue(""), false, strLabel) }}
        inputProps={{ "data-controlid": `account-entries.copy.${strControl}.select` }}
      >
        {lstOptions.map(([strOption, strText]) => <MenuItem key={strOption} value={strOption}>{strText}</MenuItem>)}
      </TextField>
    </Box>
  );
  return (
    <MappingDialog
      strTitle={`Copy to ${strToName}`}
      strConfirmLabel="Copy"
      strControlId="copy"
      blnConfirmDisabled={!strFrom || Boolean(strFromCategory) !== Boolean(strToCategory) || (blnSameSite && strFromCategory === strToCategory)}
      onConfirm={() => onCopy({ intFromEntityID: Number(strFrom), intToEntityID, strFromCategory: strFromCategory || null, strToCategory: strToCategory || null, blnReplace })}
      onClose={onClose}
    >
      <AutoSelectSingleOption lstValues={lstEntities.map((objEntity) => String(objEntity.intID))} value={strFrom} onSelect={setStrFrom} />
      {select("From Site", strFrom, setStrFrom, lstEntities.map((objEntity) => [String(objEntity.intID), objEntity.strEntityName]), "from-site", true)}
      {select("From Category (empty = all)", strFromCategory, setStrFromCategory, lstCategories.map((strName) => [strName, strName]), "from-category", blnSameSite)}
      {select("To Category (empty = same)", strToCategory, setStrToCategory, lstCategories.map((strName) => [strName, strName]), "to-category", blnSameSite)}
      <FormControlLabel control={<Checkbox checked={blnReplace} onChange={(objEvent) => setBlnReplace(objEvent.target.checked)} />} label={`Replace the accounts of rows ${strToName} already has`} />
    </MappingDialog>
  );
}

export function ClientSheetDialog({ strSiteName, onLoad, onClose }: { strSiteName: string; onLoad: (blnStaffPAsStaff: boolean) => void; onClose: () => void }) {
  const [strStaffP, setStrStaffP] = useState("");
  return (
    <MappingDialog strTitle={`Use Client Sheet for ${strSiteName}`} strConfirmLabel="Use Sheet" strControlId="client-sheet" blnConfirmDisabled={!strStaffP} onConfirm={() => onLoad(strStaffP === "staff")} onClose={onClose}>
      <Typography sx={{ fontWeight: 700 }}>Staff (P) is booked to</Typography>
      <RadioGroup value={strStaffP} onChange={(_, strValue) => setStrStaffP(strValue)}>
        <FormControlLabel value="staff" control={<Radio />} label="Staff accounts (RPL, SEC 58, RDPL GN)" />
        <FormControlLabel value="workmen" control={<Radio />} label="Workmen accounts (AZAD)" />
      </RadioGroup>
    </MappingDialog>
  );
}
