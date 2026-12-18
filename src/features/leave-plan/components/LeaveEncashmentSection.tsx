"use client";

// LEAVEPOL02 - HR leave encashment during service, on the Employee Leave Plan screen.
// HR encashes the part of a balance above the policy's "Min retained balance" (e.g. EL above 45).
// Saving debits the balance and adds an earning line to the chosen draft payroll run; Cancel reverses
// both while that run is still a draft.

import PaymentsRoundedIcon from "@mui/icons-material/PaymentsRounded";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useMemo, useState } from "react";

import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import { createApiRequestError } from "@/Common/utils/apiErrorHandler";
import { leavePlanService } from "@/features/leave-plan/services/leavePlanService";
import type { LeaveEncashmentOptions, LeaveEncashmentRecord } from "@/features/leave-plan/types/LeavePlanTypes";

const objSectionSx = { borderRadius: "24px", p: 2.5, border: "1px solid rgba(148,163,184,0.18)" } as const;

type EncashForm = {
  intBalanceID: number | "";
  strDays: string;
  strRatePerDay: string;
  intPayrollRunID: number | "";
  intSalaryComponentID: number | "";
  strRemarks: string;
};

const objEmptyForm: EncashForm = { intBalanceID: "", strDays: "", strRatePerDay: "", intPayrollRunID: "", intSalaryComponentID: "", strRemarks: "" };

function formatDate(strValue: string | null): string {
  if (!strValue) return "-";
  const objDate = new Date(strValue);
  return Number.isNaN(objDate.getTime()) ? strValue : objDate.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatAmount(decValue: number | null): string {
  return decValue == null ? "-" : decValue.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

type Props = {
  strEmployeeID: string;
  intLeaveYear: number;
  blnCanManage: boolean;
  // Called after a save or cancel so the page reloads the balances.
  fnOnChanged: () => Promise<unknown> | void;
};

export default function LeaveEncashmentSection({ strEmployeeID, intLeaveYear, blnCanManage, fnOnChanged }: Props) {
  const [lstRecords, setLstRecords] = useState<LeaveEncashmentRecord[]>([]);
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");
  const [strSuccess, setStrSuccess] = useState("");
  const [blnDialogOpen, setBlnDialogOpen] = useState(false);
  const [objOptions, setObjOptions] = useState<LeaveEncashmentOptions | null>(null);
  const [objForm, setObjForm] = useState<EncashForm>(objEmptyForm);
  const [strDialogError, setStrDialogError] = useState("");
  const [blnSaving, setBlnSaving] = useState(false);
  const [objCancelTarget, setObjCancelTarget] = useState<LeaveEncashmentRecord | null>(null);
  const [strCancelReason, setStrCancelReason] = useState("");

  const loadRecords = useCallback(async () => {
    setBlnLoading(true);
    setStrError("");
    try {
      setLstRecords(await leavePlanService.listEncashments(strEmployeeID, intLeaveYear));
    } catch (objError) {
      setStrError((await createApiRequestError(objError)).message);
    } finally {
      setBlnLoading(false);
    }
  }, [strEmployeeID, intLeaveYear]);

  useEffect(() => { void loadRecords(); }, [loadRecords]);

  async function openDialog() {
    setStrDialogError("");
    setStrSuccess("");
    setObjForm(objEmptyForm);
    setObjOptions(null);
    setBlnDialogOpen(true);
    try {
      const objResult = await leavePlanService.getEncashmentOptions(strEmployeeID, intLeaveYear);
      setObjOptions(objResult);
      const objFirst = objResult.lstBalances.find((objBalance) => objBalance.blnCanEncash);
      setObjForm({
        ...objEmptyForm,
        intBalanceID: objFirst?.intBalanceID ?? "",
        strDays: objFirst ? String(objFirst.decEncashableDays) : "",
        intPayrollRunID: objResult.lstPayrollRuns[0]?.intID ?? "",
      });
    } catch (objError) {
      setStrDialogError((await createApiRequestError(objError)).message);
    }
  }

  const objSelectedBalance = useMemo(
    () => objOptions?.lstBalances.find((objBalance) => objBalance.intBalanceID === objForm.intBalanceID) ?? null,
    [objOptions, objForm.intBalanceID],
  );
  const decDays = Number(objForm.strDays);
  const decRate = Number(objForm.strRatePerDay);
  const decAmount = decDays > 0 && decRate > 0 ? Math.round(decDays * decRate * 100) / 100 : 0;
  const strDaysError = !objForm.strDays
    ? ""
    : !(decDays > 0) || (decDays * 2) % 1 !== 0
      ? "Enter days in steps of 0.5."
      : objSelectedBalance && decDays > objSelectedBalance.decEncashableDays
        ? `At most ${objSelectedBalance.decEncashableDays} day(s).`
        : "";
  const blnCanSave = Boolean(
    objSelectedBalance?.blnCanEncash && objForm.intPayrollRunID && objForm.intSalaryComponentID
    && decDays > 0 && !strDaysError && decRate > 0,
  );

  async function saveEncashment() {
    if (!blnCanSave || objForm.intBalanceID === "" || objForm.intPayrollRunID === "" || objForm.intSalaryComponentID === "") return;
    setBlnSaving(true);
    setStrDialogError("");
    try {
      await leavePlanService.recordEncashment(strEmployeeID, {
        intBalanceID: objForm.intBalanceID,
        decDays,
        decRatePerDay: decRate,
        intPayrollRunID: objForm.intPayrollRunID,
        intSalaryComponentID: objForm.intSalaryComponentID,
        strRemarks: objForm.strRemarks.trim() || null,
      });
      setBlnDialogOpen(false);
      setStrSuccess("Leave encashment saved and added to the payroll run.");
      await Promise.all([loadRecords(), fnOnChanged()]);
    } catch (objError) {
      setStrDialogError((await createApiRequestError(objError)).message);
    } finally {
      setBlnSaving(false);
    }
  }

  async function confirmCancel() {
    if (!objCancelTarget || !strCancelReason.trim()) return;
    setBlnSaving(true);
    setStrError("");
    try {
      await leavePlanService.cancelEncashment(strEmployeeID, objCancelTarget.intID, strCancelReason.trim());
      setObjCancelTarget(null);
      setStrCancelReason("");
      setStrSuccess("Leave encashment cancelled. The days are back in the balance and the payroll line is removed.");
      await Promise.all([loadRecords(), fnOnChanged()]);
    } catch (objError) {
      setStrError((await createApiRequestError(objError)).message);
      setObjCancelTarget(null);
    } finally {
      setBlnSaving(false);
    }
  }

  return (
    <Paper sx={objSectionSx}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1.5, mb: 2, flexWrap: "wrap" }}>
        <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>Leave Encashment ({intLeaveYear})</Typography>
        {blnCanManage ? (
          <Button startIcon={<PaymentsRoundedIcon />} onClick={() => void openDialog()} data-control-id="employee-leave-plan.encashment.add.button">
            Encash Leave
          </Button>
        ) : null}
      </Box>
      {strError ? <Alert severity="error" sx={{ mb: 1.5 }}>{strError}</Alert> : null}
      {strSuccess ? <Alert severity="success" sx={{ mb: 1.5 }} onClose={() => setStrSuccess("")}>{strSuccess}</Alert> : null}
      <TableContainer>
        <Table size="small" sx={{ minWidth: 900 }}>
          <TableHead>
            <TableRow>
              {["Date", "Leave Type", "Days", "Rate / Day", "Amount", "Payroll Run", "Component", "Status", ""].map((strLabel) => (
                <TableCell key={strLabel || "actions"} sx={{ fontWeight: 800 }}>{strLabel}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {lstRecords.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} align="center">{blnLoading ? "Loading..." : "No leave encashment for this year."}</TableCell>
              </TableRow>
            ) : lstRecords.map((objRecord) => (
              <TableRow key={objRecord.intID}>
                <TableCell>{formatDate(objRecord.dtEncashmentDate)}</TableCell>
                <TableCell>{objRecord.strLeaveTypeName ?? `#${objRecord.intLeaveTypeID}`}</TableCell>
                <TableCell>{objRecord.decDays}</TableCell>
                <TableCell>{formatAmount(objRecord.decRatePerDay)}</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>{formatAmount(objRecord.decAmount)}</TableCell>
                <TableCell>{objRecord.strPayrollRunName ?? `#${objRecord.intPayrollRunID}`}</TableCell>
                <TableCell>{objRecord.strSalaryComponentName ?? "-"}</TableCell>
                <TableCell>
                  {objRecord.strStatus === "CANCELLED"
                    ? <Chip size="small" label="Cancelled" title={objRecord.strCancelReason ?? undefined} />
                    : <Chip size="small" color="success" variant="outlined" label="Recorded" />}
                </TableCell>
                <TableCell>
                  {blnCanManage && objRecord.blnCanCancel ? (
                    <Button size="small" color="warning" onClick={() => { setObjCancelTarget(objRecord); setStrCancelReason(""); }} data-control-id={`employee-leave-plan.encashment.${objRecord.intID}.cancel.button`}>
                      Cancel
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Encash dialog */}
      <Dialog open={blnDialogOpen} onClose={() => !blnSaving && setBlnDialogOpen(false)} fullWidth maxWidth="sm" PaperProps={{ "data-control-id": "employee-leave-plan.encashment.dialog" } as Record<string, string>}>
        <DialogTitle>Encash Leave</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 2, pt: "12px !important" }}>
          {strDialogError ? <Alert severity="error">{strDialogError}</Alert> : null}
          {!objOptions && !strDialogError ? <Typography color="text.secondary">Loading...</Typography> : null}
          {objOptions ? (
            <>
              <TextField
                select
                size="small"
                label="Leave Type"
                value={objForm.intBalanceID}
                onChange={(objEvent) => {
                  const intID = Number(objEvent.target.value);
                  const objBalance = objOptions.lstBalances.find((objRow) => objRow.intBalanceID === intID);
                  setObjForm((objPrev) => ({ ...objPrev, intBalanceID: intID, strDays: objBalance?.blnCanEncash ? String(objBalance.decEncashableDays) : "" }));
                }}
              >
                {objOptions.lstBalances.map((objBalance) => (
                  <MenuItem key={objBalance.intBalanceID} value={objBalance.intBalanceID} disabled={!objBalance.blnCanEncash}>
                    {objBalance.strLeaveTypeName ?? `#${objBalance.intLeaveTypeID}`}
                    {objBalance.blnCanEncash ? ` - up to ${objBalance.decEncashableDays} day(s)` : " - not encashable"}
                  </MenuItem>
                ))}
              </TextField>
              {objSelectedBalance ? (
                <Alert severity={objSelectedBalance.blnCanEncash ? "info" : "warning"}>
                  {objSelectedBalance.blnCanEncash
                    ? `Available ${objSelectedBalance.decAvailable}, must keep ${objSelectedBalance.decMinRetained}${objSelectedBalance.decMaxPerRequest != null ? `, max ${objSelectedBalance.decMaxPerRequest} per encashment` : ""}. You can encash up to ${objSelectedBalance.decEncashableDays} day(s).`
                    : objSelectedBalance.strReason}
                </Alert>
              ) : objOptions.lstBalances.every((objBalance) => !objBalance.blnCanEncash) ? (
                <Alert severity="warning">
                  No leave can be encashed for this employee in {intLeaveYear}. A leave type needs Encashment allowed with event &quot;Anytime&quot; and a balance above its minimum retained balance.
                </Alert>
              ) : null}
              <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
                <TextField
                  size="small"
                  type="number"
                  label="Days to Encash"
                  value={objForm.strDays}
                  onChange={(objEvent) => setObjForm((objPrev) => ({ ...objPrev, strDays: objEvent.target.value }))}
                  error={Boolean(strDaysError)}
                  helperText={strDaysError || " "}
                  inputProps={{ min: 0.5, step: 0.5 }}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Rate per Day"
                  value={objForm.strRatePerDay}
                  onChange={(objEvent) => setObjForm((objPrev) => ({ ...objPrev, strRatePerDay: objEvent.target.value }))}
                  helperText={decAmount > 0 ? `Amount: ${formatAmount(decAmount)}` : " "}
                  inputProps={{ min: 0, step: 0.01 }}
                />
              </Box>
              <CommonSearchableSelect
                label="Payroll Run (draft)"
                value={objForm.intPayrollRunID}
                options={objOptions.lstPayrollRuns.map((objRun) => ({ intID: objRun.intID, strLabel: objRun.strLabel }))}
                onChange={(objValue) => setObjForm((objPrev) => ({ ...objPrev, intPayrollRunID: objValue === "" ? "" : Number(objValue) }))}
                placeholder={objOptions.lstPayrollRuns.length ? "- Select -" : "No draft payroll run"}
                helperText={objOptions.lstPayrollRuns.length ? undefined : "Create the payroll run first; it must still be a draft."}
              />
              <CommonSearchableSelect
                label="Pay as Component (earning)"
                value={objForm.intSalaryComponentID}
                options={objOptions.lstSalaryComponents}
                onChange={(objValue) => setObjForm((objPrev) => ({ ...objPrev, intSalaryComponentID: objValue === "" ? "" : Number(objValue) }))}
                placeholder="- Select -"
              />
              <TextField
                size="small"
                label="Remarks (optional)"
                value={objForm.strRemarks}
                onChange={(objEvent) => setObjForm((objPrev) => ({ ...objPrev, strRemarks: objEvent.target.value }))}
                inputProps={{ maxLength: 500 }}
              />
            </>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBlnDialogOpen(false)} disabled={blnSaving}>Cancel</Button>
          <Button variant="contained" onClick={() => void saveEncashment()} disabled={!blnCanSave || blnSaving} data-control-id="employee-leave-plan.encashment.save.button">
            {blnSaving ? "Saving..." : "Save Encashment"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Cancel confirm */}
      <Dialog open={Boolean(objCancelTarget)} onClose={() => !blnSaving && setObjCancelTarget(null)} fullWidth maxWidth="xs">
        <DialogTitle>Cancel Encashment?</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 2, pt: "12px !important" }}>
          <Typography>
            {objCancelTarget ? `${objCancelTarget.decDays} day(s) go back to the balance and the ${formatAmount(objCancelTarget.decAmount)} line is removed from ${objCancelTarget.strPayrollRunName ?? "the payroll run"}.` : ""}
          </Typography>
          <TextField size="small" label="Reason" required value={strCancelReason} onChange={(objEvent) => setStrCancelReason(objEvent.target.value)} inputProps={{ maxLength: 500 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setObjCancelTarget(null)} disabled={blnSaving}>Keep</Button>
          <Button variant="contained" color="warning" onClick={() => void confirmCancel()} disabled={!strCancelReason.trim() || blnSaving}>
            Cancel Encashment
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
