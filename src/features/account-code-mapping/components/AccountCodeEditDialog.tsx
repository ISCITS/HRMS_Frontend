"use client";

import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { Box, Button, IconButton, MenuItem, TextField, Typography } from "@mui/material";
import { useEffect, useState } from "react";

import CommonMasterDialog from "@/Common/components/CommonMasterDialog";
import ActiveStatusSwitch from "@/components/master/ActiveStatusSwitch";
import styles from "@/components/master/MasterScreen.module.css";
import type { AccountCodeOptions, GlAccountForm, GlAccountRecord } from "@/features/account-code-mapping/services/accountCodeMappingService";
import { dicActiveSwitchSx } from "@/features/allocation-masters/components/allocationMasterUi";
import { selectClearAdornment } from "@/Common/components/SelectSingleOptionHelpers";

type FormField = keyof GlAccountForm;

const dicEmptyForm: GlAccountForm = { strAccountCode: "", strAccountDescription: "", strAccountType: "", blnIsActive: true };
const lstRequired: FormField[] = ["strAccountCode", "strAccountDescription"];

type Props = {
  /** The account being edited; objRecord null = a new one. */
  objEdit: { objRecord: GlAccountRecord | null } | null;
  dicOptions: AccountCodeOptions;
  blnReadOnly: boolean;
  blnCanDelete: boolean;
  blnSaving: boolean;
  onClose: () => void;
  onSave: (objForm: GlAccountForm) => void;
  onDelete: () => void;
};

export default function AccountCodeEditDialog({ objEdit, dicOptions, blnReadOnly, blnCanDelete, blnSaving, onClose, onSave, onDelete }: Props) {
  const [dicForm, setDicForm] = useState<GlAccountForm>(dicEmptyForm);
  const [blnShowErrors, setBlnShowErrors] = useState(false);

  useEffect(() => {
    if (!objEdit) return;
    setBlnShowErrors(false);
    setDicForm({ ...dicEmptyForm, ...objEdit.objRecord });
  }, [objEdit]);

  if (!objEdit) return null;

  const set = <TKey extends FormField>(strKey: TKey, objValue: GlAccountForm[TKey]) => setDicForm((dicPrevious) => ({ ...dicPrevious, [strKey]: objValue }));
  const isMissing = (strKey: FormField) => lstRequired.includes(strKey) && !String(dicForm[strKey] ?? "").trim();
  const errorProps = (strKey: FormField) => {
    const blnError = blnShowErrors && isMissing(strKey);
    return { error: blnError, helperText: blnError ? "Required." : undefined };
  };

  function save() {
    if (lstRequired.some(isMissing)) {
      setBlnShowErrors(true);
      return;
    }
    onSave({ strAccountCode: dicForm.strAccountCode, strAccountDescription: dicForm.strAccountDescription, strAccountType: dicForm.strAccountType, blnIsActive: dicForm.blnIsActive });
  }

  const textField = (strKey: "strAccountCode" | "strAccountDescription", strLabel: string, intMaxLength: number) => (
    <TextField
      className="app-mui-text-field"
      size="small"
      fullWidth
      label={strLabel}
      required={lstRequired.includes(strKey)}
      value={dicForm[strKey] ?? ""}
      onChange={(objEvent) => set(strKey, objEvent.target.value)}
      disabled={blnReadOnly}
      inputProps={{ maxLength: intMaxLength, "data-controlid": `account-code-mapping.dialog.${strKey}.input` }}
      {...errorProps(strKey)}
    />
  );

  return (
    <CommonMasterDialog
      blnOpen
      onClose={onClose}
      onDialogClose={(_, strReason) => { if (strReason !== "backdropClick") onClose(); }}
      rootTestId="account-code-mapping.dialog"
      cancelButtonTestId="account-code-mapping.dialog.cancel.button"
      primaryButtonTestId="account-code-mapping.dialog.save.button"
      strTitle={`${blnReadOnly ? "View" : objEdit.objRecord ? "Edit" : "Add"} GL Account`}
      strSecondaryLabel={blnReadOnly ? "Close" : "Cancel"}
      strPrimaryLabel={blnSaving ? "Saving..." : "Save"}
      strSecondaryButtonClassName="app-btn app-btn-outline"
      strPrimaryButtonClassName="app-btn app-btn-primary"
      onPrimaryAction={save}
      blnPrimaryDisabled={blnSaving}
      blnHidePrimary={blnReadOnly}
      paperClassName={styles.departmentDialogPaper}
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
            {textField("strAccountCode", "Account Code", 50)}
            {textField("strAccountDescription", "Description", 250)}
            <TextField
              className="app-mui-text-field"
              size="small"
              select
              fullWidth
              label="Account Type"
              value={dicForm.strAccountType}
              onChange={(objEvent) => set("strAccountType", objEvent.target.value)}
              disabled={blnReadOnly}
              InputLabelProps={{ shrink: true }}
              SelectProps={{ displayEmpty: true }}
              InputProps={{ endAdornment: selectClearAdornment(dicForm.strAccountType, () => set("strAccountType", ""), blnReadOnly, "Account Type") }}
              inputProps={{ "data-controlid": "account-code-mapping.dialog.strAccountType.select" }}
            >
              <MenuItem value="">From description</MenuItem>
              {dicOptions.lstAccountTypes.map((strType) => <MenuItem key={strType} value={strType}>{strType}</MenuItem>)}
            </TextField>
        </Box>
      )}
    />
  );
}
