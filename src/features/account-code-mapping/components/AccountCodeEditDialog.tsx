"use client";

import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { Autocomplete, Box, Button, IconButton, MenuItem, TextField, Typography } from "@mui/material";
import { useEffect, useState } from "react";

import CommonMasterDialog from "@/Common/components/CommonMasterDialog";
import ActiveStatusSwitch from "@/components/master/ActiveStatusSwitch";
import styles from "@/components/master/MasterScreen.module.css";
import type {
  AccountCodeMasters, AccountCodeOptions, AccountMappingForm, AccountMappingRecord, GlAccountForm, GlAccountRecord, PayCodeForm, PayCodeRecord,
} from "@/features/account-code-mapping/services/accountCodeMappingService";
import { dicActiveSwitchSx } from "@/features/allocation-masters/components/allocationMasterUi";
import CheckboxMultiSelectFilter from "@/features/reports/components/CheckboxMultiSelectFilter";
import { AutoSelectSingleOption, selectClearAdornment } from "@/Common/components/SelectSingleOptionHelpers";

/** The record being added (objRecord null) or edited, by tab. */
export type AccountCodeEdit =
  | { strTab: "mappings"; objRecord: AccountMappingRecord | null }
  | { strTab: "gl-accounts"; objRecord: GlAccountRecord | null }
  | { strTab: "pay-codes"; objRecord: PayCodeRecord | null };

type FormValues = GlAccountForm & PayCodeForm & AccountMappingForm;

const dicEmptyForm: FormValues = {
  strAccountCode: "", strAccountDescription: "", strPayCode: "", strDescription: "", lstComponentKeys: [],
  intAllocationEntityID: null, strSiteName: "", intPayCodeID: null, strPaymentMode: "", strEmployeeCategory: "All",
  intDrAccountID: null, intCrAccountID: null, blnIsActive: true,
};
const dicTitles = { mappings: "Account Mapping", "gl-accounts": "GL Account", "pay-codes": "Pay Code" };

type Props = {
  objEdit: AccountCodeEdit | null;
  dicOptions: AccountCodeOptions;
  dicMasters: AccountCodeMasters;
  blnReadOnly: boolean;
  blnCanDelete: boolean;
  blnSaving: boolean;
  onClose: () => void;
  onSave: (objForm: GlAccountForm | PayCodeForm | AccountMappingForm) => void;
  onDelete: () => void;
};

export default function AccountCodeEditDialog({ objEdit, dicOptions, dicMasters, blnReadOnly, blnCanDelete, blnSaving, onClose, onSave, onDelete }: Props) {
  const [dicForm, setDicForm] = useState<FormValues>(dicEmptyForm);
  const [blnShowErrors, setBlnShowErrors] = useState(false);

  useEffect(() => {
    if (!objEdit) return;
    setBlnShowErrors(false);
    setDicForm({ ...dicEmptyForm, ...objEdit.objRecord });
  }, [objEdit]);

  if (!objEdit) return null;

  const strTab = objEdit.strTab;
  const set = <TKey extends keyof FormValues>(strKey: TKey, objValue: FormValues[TKey]) => setDicForm((dicPrevious) => ({ ...dicPrevious, [strKey]: objValue }));
  const lstRequired: Array<keyof FormValues> =
    strTab === "gl-accounts" ? ["strAccountCode", "strAccountDescription"]
      : strTab === "pay-codes" ? ["strPayCode", "strDescription"]
        : ["intAllocationEntityID", "intPayCodeID", "strPaymentMode", "strEmployeeCategory", "intDrAccountID", "intCrAccountID"];
  const isMissing = (strKey: keyof FormValues) => lstRequired.includes(strKey) && !String(dicForm[strKey] ?? "").trim();
  const errorProps = (strKey: keyof FormValues) => {
    const blnError = blnShowErrors && isMissing(strKey);
    return { error: blnError, helperText: blnError ? "Required." : undefined };
  };

  function save() {
    if (lstRequired.some(isMissing)) {
      setBlnShowErrors(true);
      return;
    }
    if (strTab === "gl-accounts") {
      onSave({ strAccountCode: dicForm.strAccountCode, strAccountDescription: dicForm.strAccountDescription, blnIsActive: dicForm.blnIsActive });
    } else if (strTab === "pay-codes") {
      onSave({ strPayCode: dicForm.strPayCode, strDescription: dicForm.strDescription, lstComponentKeys: dicForm.lstComponentKeys, blnIsActive: dicForm.blnIsActive });
    } else {
      onSave({
        intAllocationEntityID: dicForm.intAllocationEntityID, strSiteName: dicForm.strSiteName, intPayCodeID: dicForm.intPayCodeID,
        strPaymentMode: dicForm.strPaymentMode, strEmployeeCategory: dicForm.strEmployeeCategory,
        intDrAccountID: dicForm.intDrAccountID, intCrAccountID: dicForm.intCrAccountID, blnIsActive: dicForm.blnIsActive,
      });
    }
  }

  const textField = (strKey: "strAccountCode" | "strAccountDescription" | "strPayCode" | "strDescription" | "strSiteName", strLabel: string, intMaxLength: number, strPlaceholder?: string) => (
    <TextField
      className="app-mui-text-field"
      size="small"
      fullWidth
      label={strLabel}
      required={lstRequired.includes(strKey)}
      value={dicForm[strKey] ?? ""}
      onChange={(objEvent) => set(strKey, objEvent.target.value)}
      disabled={blnReadOnly}
      placeholder={strPlaceholder}
      inputProps={{ maxLength: intMaxLength, "data-controlid": `account-code-mapping.dialog.${strKey}.input` }}
      {...errorProps(strKey)}
    />
  );

  const selectField = (strKey: "strPaymentMode" | "strEmployeeCategory", strLabel: string, lstValues: string[]) => (
    <>
    {strKey === "strPaymentMode" ? <AutoSelectSingleOption lstValues={lstValues} value={dicForm[strKey]} onSelect={(v) => set(strKey, v)} blnDisabled={blnReadOnly} /> : null}
    <TextField
      className="app-mui-text-field"
      size="small"
      select
      fullWidth
      required
      label={strLabel}
      value={dicForm[strKey]}
      onChange={(objEvent) => set(strKey, objEvent.target.value)}
      disabled={blnReadOnly}
      inputProps={{ "data-controlid": `account-code-mapping.dialog.${strKey}.select` }}
      InputProps={strKey === "strPaymentMode" ? { endAdornment: selectClearAdornment(dicForm[strKey], () => set(strKey, ""), blnReadOnly, strLabel) } : undefined}
      {...errorProps(strKey)}
    >
      {[...new Set([...lstValues, ...(dicForm[strKey] ? [dicForm[strKey]] : [])])].map((strValue) => <MenuItem key={strValue} value={strValue}>{strValue}</MenuItem>)}
    </TextField>
    </>
  );

  const pickField = (
    strKey: "intAllocationEntityID" | "intPayCodeID" | "intDrAccountID" | "intCrAccountID", strLabel: string,
    lstRecords: Array<{ intID: number; strLabel: string; blnIsActive: boolean }>,
  ) => (
    <Autocomplete
      size="small"
      // An inactive record stays pickable only where it is already used.
      options={lstRecords.filter((objRecord) => objRecord.blnIsActive || objRecord.intID === dicForm[strKey])}
      value={lstRecords.find((objRecord) => objRecord.intID === dicForm[strKey]) ?? null}
      getOptionLabel={(objRecord) => objRecord.strLabel}
      isOptionEqualToValue={(objOption, objValue) => objOption.intID === objValue.intID}
      renderOption={(objOptionProps, objRecord) => <li {...objOptionProps} key={objRecord.intID}>{objRecord.strLabel}</li>}
      onChange={(_, objRecord) => set(strKey, objRecord?.intID ?? null)}
      disabled={blnReadOnly}
      renderInput={(objParams) => (
        <TextField
          {...objParams}
          className="app-mui-text-field"
          label={strLabel}
          required
          inputProps={{ ...objParams.inputProps, "data-controlid": `account-code-mapping.dialog.${strKey}.select` }}
          {...errorProps(strKey)}
        />
      )}
    />
  );

  const lstAccounts = dicMasters.lstGlAccounts.map((objAccount) => ({ ...objAccount, strLabel: `${objAccount.strAccountCode} - ${objAccount.strAccountDescription}` }));

  return (
    <CommonMasterDialog
      blnOpen
      onClose={onClose}
      onDialogClose={(_, strReason) => { if (strReason !== "backdropClick") onClose(); }}
      rootTestId="account-code-mapping.dialog"
      cancelButtonTestId="account-code-mapping.dialog.cancel.button"
      primaryButtonTestId="account-code-mapping.dialog.save.button"
      strTitle={`${blnReadOnly ? "View" : objEdit.objRecord ? "Edit" : "Add"} ${dicTitles[strTab]}`}
      strSecondaryLabel={blnReadOnly ? "Close" : "Cancel"}
      strPrimaryLabel={blnSaving ? "Saving..." : "Save"}
      strSecondaryButtonClassName="app-btn app-btn-outline"
      strPrimaryButtonClassName="app-btn app-btn-primary"
      onPrimaryAction={save}
      blnPrimaryDisabled={blnSaving}
      blnHidePrimary={blnReadOnly}
      paperClassName={strTab === "mappings" ? styles.departmentDialogPaperWide760 : styles.departmentDialogPaper}
      maxWidth={false}
      fullWidth={false}
      contentClassName="app-master-dialog-content-compact"
      nodeFooterStart={objEdit.objRecord && blnCanDelete ? (
        <Button className="app-btn app-btn-outline" color="error" onClick={onDelete} disabled={blnSaving} data-controlid="account-code-mapping.dialog.delete.button">Delete</Button>
      ) : undefined}
      nodeTitleAction={(
        <Box className={`${styles.switchRow} app-master-dialog-status-row`}>
          <ActiveStatusSwitch
            className="app-master-dialog-status-switch"
            testId="account-code-mapping.dialog.active.switch"
            blnIsActive={dicForm.blnIsActive}
            disabled={blnReadOnly}
            sx={dicActiveSwitchSx}
            onChange={(blnChecked) => set("blnIsActive", blnChecked)}
          />
          <Typography className={`${styles.switchLabel} app-master-dialog-status-text`}>Active</Typography>
          <IconButton aria-label="Close" onClick={onClose} size="small" className="app-master-dialog-close-button app-master-dialog-close-button-spaced">
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </Box>
      )}
      nodeContent={(
        <Box sx={{ display: "grid", columnGap: 1.6, rowGap: "12px", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" }, alignItems: "start", pt: 0.5 }}>
          {strTab === "gl-accounts" ? <>
            {textField("strAccountCode", "Account Code", 50)}
            {textField("strAccountDescription", "Description", 250)}
          </> : null}
          {strTab === "pay-codes" ? <>
            {textField("strPayCode", "Pay Code", 50)}
            {textField("strDescription", "Description", 250)}
            <Box sx={{ gridColumn: "1 / -1" }}>
              <CheckboxMultiSelectFilter
                strLabel="Payroll Components"
                strValue={dicForm.lstComponentKeys.join(",")}
                fnOnChange={(strValue) => set("lstComponentKeys", strValue ? strValue.split(",") : [])}
                lstOptions={dicOptions.lstComponentKeys.map((objKey) => ({ strValue: objKey.strKey, strLabel: objKey.strLabel }))}
                strPlaceholder="Select the payroll amounts posted under this pay code"
                strControlId="account-code-mapping.dialog.components.select"
                blnDisabled={blnReadOnly}
              />
            </Box>
          </> : null}
          {strTab === "mappings" ? <>
            {pickField("intAllocationEntityID", "Site", dicOptions.lstEntities.map((objEntity) => ({ ...objEntity, strLabel: objEntity.strEntityName })))}
            {textField("strSiteName", "Site Name on Report", 250, "Same as the site's other rows")}
            {pickField("intPayCodeID", "Pay Code", dicMasters.lstPayCodes.map((objPayCode) => ({ ...objPayCode, strLabel: `${objPayCode.strPayCode} - ${objPayCode.strDescription}` })))}
            {selectField("strPaymentMode", "Payment Mode", dicOptions.lstPaymentModes)}
            {selectField("strEmployeeCategory", "Employee Category", ["All", ...dicOptions.lstCategories])}
            <TextField className="app-mui-text-field" size="small" fullWidth label="Transaction Mode" value={dicForm.strPaymentMode ? (dicForm.strPaymentMode.endsWith("Recovery") ? "Recoveries" : "Payments") : ""} InputLabelProps={{ shrink: true }} disabled />
            {pickField("intDrAccountID", "Dr. Account", lstAccounts)}
            {pickField("intCrAccountID", "Cr. Account", lstAccounts)}
          </> : null}
        </Box>
      )}
    />
  );
}
