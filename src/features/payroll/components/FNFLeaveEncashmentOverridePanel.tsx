"use client";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import FNFCollapsibleSection from "@/features/payroll/components/FNFCollapsibleSection";
import { formatCurrency } from "@/features/payroll/components/FNFSettlementPanels";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { fnfSettlementService } from "@/features/payroll/services/fnfSettlementService";
import type { FNFLeaveEncashmentResponse, FNFLeaveEncashmentRow } from "@/features/payroll/types";
import {
  type FNFLeaveOverrideForm,
  buildFNFLeaveOverrideForm,
  describeFNFLeaveSource,
  previewFNFLeaveDaysAmount,
  validateFNFLeaveOverride,
} from "@/features/payroll/utils/fnfLeaveEncashment";

type FNFLeaveEncashmentOverridePanelProps = {
  /** record_uuid of the settlement. */
  strSettlementID: string;
  /** Settlement status: reloaded when it changes (e.g. after Calculate). */
  strSettlementStatus: string;
  /** User holds the F&F Edit right. */
  blnCanEdit: boolean;
  onSaved: (strMessage: string) => Promise<void> | void;
  onError: (strMessage: string) => void;
};

function fmtDays(decDays: number | null | undefined): string {
  return decDays == null ? "-" : `${decDays}`;
}

/**
 * Leave Encashment (EL FNF): per leave type, the balance on the last working date and what it pays
 * (from the last Calculate), HR's override (days priced at the F&F rule's per-day rate, or an amount
 * paid as entered) and what the settlement pays now.
 */
export default function FNFLeaveEncashmentOverridePanel({ strSettlementID, strSettlementStatus, blnCanEdit, onSaved, onError }: FNFLeaveEncashmentOverridePanelProps) {
  const [objData, setObjData] = useState<FNFLeaveEncashmentResponse | null>(null);
  const [objForm, setObjForm] = useState<FNFLeaveOverrideForm | null>(null);
  const [blnNewType, setBlnNewType] = useState(false);
  const [strFormError, setStrFormError] = useState("");
  const [blnSaving, setBlnSaving] = useState(false);

  async function load() {
    try {
      setObjData(await fnfSettlementService.getLeaveEncashment(strSettlementID));
    } catch (objError) {
      onError(objError instanceof Error ? objError.message : "Unable to load leave encashment.");
    }
  }

  useEffect(() => {
    load().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strSettlementID, strSettlementStatus]);

  const blnEditable = Boolean(objData?.blnEditable) && blnCanEdit;
  const decPerDay = objData?.objSummary?.per_day ?? null;
  const lstRows = objData?.lstRows ?? [];

  function openForm(objRow: FNFLeaveEncashmentRow | null) {
    const strDefault = objData?.lstLeaveTypes.find((objType) => objType.strCode === "EL")?.strCode || objData?.lstLeaveTypes[0]?.strCode || "EL";
    setObjForm(buildFNFLeaveOverrideForm(objRow, strDefault));
    setBlnNewType(!objRow);
    setStrFormError("");
  }

  function updateForm(objChange: Partial<FNFLeaveOverrideForm>) {
    setObjForm((objCurrent) => (objCurrent ? { ...objCurrent, ...objChange } : objCurrent));
    setStrFormError("");
  }

  async function saveForm() {
    if (!objForm) return;
    const strValidation = validateFNFLeaveOverride(objForm);
    if (strValidation) {
      setStrFormError(strValidation);
      return;
    }
    setBlnSaving(true);
    try {
      const strDays = objForm.strDays.trim();
      const objResult = await fnfSettlementService.saveLeaveOverride(strSettlementID, {
        strLeaveTypeCode: objForm.strLeaveTypeCode,
        strLeaveTypeName: objData?.lstLeaveTypes.find((objType) => objType.strCode === objForm.strLeaveTypeCode)?.strLabel ?? null,
        strMode: objForm.strMode,
        decDays: strDays ? Number(strDays) : null,
        decAmount: objForm.strMode === "AMOUNT" ? Number(objForm.strAmount.trim()) : null,
        strReason: objForm.strReason,
      });
      setObjData(objResult);
      setObjForm(null);
      await onSaved("Leave encashment override saved. Calculate the settlement to apply it to totals, TDS and the F&F report.");
    } catch (objError) {
      setStrFormError(objError instanceof Error ? objError.message : "Unable to save the leave encashment override.");
    } finally {
      setBlnSaving(false);
    }
  }

  async function removeOverride(strCode: string) {
    setBlnSaving(true);
    try {
      setObjData(await fnfSettlementService.removeLeaveOverride(strSettlementID, strCode));
      await onSaved("Leave encashment override removed. Calculate the settlement to pay from the leave balance.");
    } catch (objError) {
      onError(objError instanceof Error ? objError.message : "Unable to remove the leave encashment override.");
    } finally {
      setBlnSaving(false);
    }
  }

  const objSummary = objData?.objSummary;
  const strRate = objSummary?.per_day
    ? `${formatCurrency(objSummary.per_day)} per day (${formatCurrency(objSummary.basis ?? 0)}${objSummary.basis_components?.length ? ` ${objSummary.basis_components.join(" + ")}` : ""} ÷ ${objSummary.divisor})`
    : null;
  const decDaysPreview = objForm && objForm.strMode === "DAYS" ? previewFNFLeaveDaysAmount(objForm.strDays, decPerDay) : null;

  const lstPaid = lstRows.filter((objRow) => objRow.objPaid);
  const strSummary = !objData
    ? null
    : lstPaid.length
      ? `${formatCurrency(lstPaid.reduce((decTotal, objRow) => decTotal + Number(objRow.objPaid?.decAmount || 0), 0))}${lstRows.some((objRow) => objRow.objOverride) ? " (overridden)" : ""}`
      : "Nothing paid";

  return (
    <FNFCollapsibleSection
      strTitle="Leave Encashment"
      strSummary={strSummary}
      controlId="payroll.fnf-settlement.leave-override.toggle.button"
      action={blnEditable ? (
        <Button className={styles.secondaryButton} size="small" startIcon={<AddRoundedIcon />} onClick={() => openForm(null)} disabled={blnSaving} controlId="payroll.fnf-settlement.leave-override.add.button">
          Override Leave
        </Button>
      ) : null}
    >
      {strRate ? <Typography sx={{ color: "#64748b", fontSize: "0.78rem", mb: 0.75 }}>Rate: {strRate}</Typography> : null}
      {!objData ? null : !lstRows.length ? (
        <Typography sx={{ color: "#64748b", fontSize: "0.84rem" }}>
          {objSummary ? "No leave balance on the last working date. Use Override Leave to pay leave encashment (e.g. from the client's F&F sheet)." : "Calculate the settlement to see the leave balance."}
        </Typography>
      ) : (
        <Box className={styles.tableWrap}>
          <table className={`${styles.table} ${styles.fnfDenseTable}`}>
            <thead>
              <tr>
                <th>Leave Type</th>
                <th>Balance on LWD</th>
                <th>System Days</th>
                <th>System Amount</th>
                <th>Override</th>
                <th>Paid Days</th>
                <th>Paid Amount</th>
                <th>From</th>
                {blnEditable ? <th /> : null}
              </tr>
            </thead>
            <tbody>
              {lstRows.map((objRow) => {
                const objOverride = objRow.objOverride;
                const strOverride = !objOverride
                  ? "-"
                  : objOverride.strMode === "AMOUNT"
                    ? `${formatCurrency(objOverride.decAmount ?? 0)}${objOverride.decDays ? ` (${objOverride.decDays} days)` : ""}`
                    : `${objOverride.decDays} days`;
                return (
                  <tr key={objRow.strLeaveTypeCode}>
                    <td>{objRow.strLeaveTypeName}{objRow.strLeaveTypeName !== objRow.strLeaveTypeCode ? ` (${objRow.strLeaveTypeCode})` : ""}</td>
                    <td>{fmtDays(objRow.decBalanceOnLwd)}</td>
                    <td>{fmtDays(objRow.decSystemDays)}</td>
                    <td>{objRow.decSystemAmount != null ? formatCurrency(objRow.decSystemAmount) : "-"}</td>
                    <td title={objOverride?.strReason || undefined}>{strOverride}{objOverride?.strReason ? <Typography component="div" sx={{ color: "#64748b", fontSize: "0.74rem" }}>{objOverride.strReason}</Typography> : null}</td>
                    <td>{fmtDays(objRow.objPaid?.decDays)}</td>
                    <td>{objRow.objPaid ? formatCurrency(objRow.objPaid.decAmount) : "-"}</td>
                    <td>{describeFNFLeaveSource(objRow)}</td>
                    {blnEditable ? (
                      <td>
                        <Stack direction="row" spacing={0.5}>
                          <Button size="small" startIcon={<EditRoundedIcon />} onClick={() => openForm(objRow)} disabled={blnSaving} controlId="payroll.fnf-settlement.leave-override.edit.button">
                            {objOverride ? "Edit" : "Override"}
                          </Button>
                          {objOverride ? (
                            <Button size="small" color="error" startIcon={<DeleteOutlineRoundedIcon />} onClick={() => void removeOverride(objRow.strLeaveTypeCode)} disabled={blnSaving} controlId="payroll.fnf-settlement.leave-override.remove.button">
                              Remove
                            </Button>
                          ) : null}
                        </Stack>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Box>
      )}
      {lstRows.some((objRow) => objRow.objOverride) && strSettlementStatus === "draft" ? (
        <Typography sx={{ color: "#b45309", fontSize: "0.8rem", mt: 0.75 }}>Paid figures are from the last Calculate. Calculate again to apply override changes.</Typography>
      ) : null}

      <Dialog open={Boolean(objForm)} onClose={() => (blnSaving ? undefined : setObjForm(null))} fullWidth maxWidth="xs">
        <DialogTitle>Override Leave Encashment</DialogTitle>
        <DialogContent>
          {objForm ? (
            <Stack spacing={1.5} sx={{ pt: 1 }}>
              <TextField
                select
                label="Leave Type"
                value={objForm.strLeaveTypeCode}
                onChange={(objEvent) => updateForm({ strLeaveTypeCode: objEvent.target.value })}
                disabled={!blnNewType}
                inputProps={{ "data-controlid": "payroll.fnf-settlement.leave-override.type.select" }}
                fullWidth
              >
                {(objData?.lstLeaveTypes.some((objType) => objType.strCode === objForm.strLeaveTypeCode) ? [] : [{ strCode: objForm.strLeaveTypeCode, strLabel: objForm.strLeaveTypeCode }])
                  .concat(objData?.lstLeaveTypes ?? [])
                  .map((objType) => (
                    <MenuItem key={objType.strCode} value={objType.strCode}>{objType.strLabel} ({objType.strCode})</MenuItem>
                  ))}
              </TextField>
              <RadioGroup row value={objForm.strMode} onChange={(_, strValue) => updateForm({ strMode: strValue as FNFLeaveOverrideForm["strMode"] })}>
                <FormControlLabel value="DAYS" control={<Radio size="small" />} label={<Typography sx={{ fontSize: "0.85rem" }}>Days</Typography>} />
                <FormControlLabel value="AMOUNT" control={<Radio size="small" />} label={<Typography sx={{ fontSize: "0.85rem" }}>Amount</Typography>} />
              </RadioGroup>
              <TextField
                label={objForm.strMode === "DAYS" ? "Days to Encash" : "Days (optional, for the F&F report)"}
                value={objForm.strDays}
                onChange={(objEvent) => updateForm({ strDays: objEvent.target.value })}
                inputProps={{ inputMode: "decimal", "data-controlid": "payroll.fnf-settlement.leave-override.days.input" }}
                helperText={objForm.strMode === "DAYS"
                  ? (decDaysPreview != null ? `About ${formatCurrency(decDaysPreview)} at ${formatCurrency(decPerDay ?? 0)} per day` : "Priced at the F&F rule's per-day rate on Calculate.")
                  : undefined}
                required={objForm.strMode === "DAYS"}
                fullWidth
              />
              {objForm.strMode === "AMOUNT" ? (
                <TextField
                  label="Encashment Amount"
                  value={objForm.strAmount}
                  onChange={(objEvent) => updateForm({ strAmount: objEvent.target.value })}
                  inputProps={{ inputMode: "decimal", "data-controlid": "payroll.fnf-settlement.leave-override.amount.input" }}
                  helperText="Paid as entered. Enter 0 to pay no leave encashment."
                  required
                  fullWidth
                />
              ) : null}
              <TextField
                label="Reason"
                value={objForm.strReason}
                onChange={(objEvent) => updateForm({ strReason: objEvent.target.value })}
                inputProps={{ maxLength: 300, "data-controlid": "payroll.fnf-settlement.leave-override.reason.input" }}
                required
                multiline
                minRows={2}
                fullWidth
              />
              {strFormError ? <Alert severity="error" sx={{ py: 0 }}>{strFormError}</Alert> : null}
            </Stack>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setObjForm(null)} disabled={blnSaving} controlId="payroll.fnf-settlement.leave-override.cancel.button">Cancel</Button>
          <Button variant="contained" startIcon={<SaveRoundedIcon />} onClick={() => void saveForm()} disabled={blnSaving} controlId="payroll.fnf-settlement.leave-override.save.button">
            {blnSaving ? "Saving..." : "Save Override"}
          </Button>
        </DialogActions>
      </Dialog>
    </FNFCollapsibleSection>
  );
}
