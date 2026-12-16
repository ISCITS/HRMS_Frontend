"use client";

import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Checkbox,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";

import { createApiRequestError } from "@/Common/utils/apiErrorHandler";
import { leaveService } from "@/features/leave/services/leaveService";
import type { LeaveApplyRequest, LeavePreviewDto, LeaveTypeDto } from "@/features/leave/types";

type Props = {
  blnOpen: boolean;
  intEmployeeID: number;
  strEmployeeName: string;
  strEmployeeCode?: string | null;
  strInitialDate: string;
  fnOnClose: () => void;
  // Receives the saved status: "approved" after "Submit & Approve" (LEAVEAPPLY02).
  fnOnSubmitted: (strStatus?: string) => void;
  // LEAVEAPPLY02: the employee's Employment Type is On Behalf + "Approve on Submit?", the user holds
  // the leave approve right and it is not their own leave. Submit then asks whether to approve too.
  blnCanApproveOnSubmit?: boolean;
};

// HR applies leave FOR an employee (balance, plan and approval route are the employee's; the HR user
// is the recorded actor). Reached from the Employee Attendance day menu.
export default function HrApplyLeaveOnBehalfDialog({
  blnOpen,
  intEmployeeID,
  strEmployeeName,
  strEmployeeCode,
  strInitialDate,
  fnOnClose,
  fnOnSubmitted,
  blnCanApproveOnSubmit = false,
}: Props) {
  const [lstTypes, setLstTypes] = useState<LeaveTypeDto[]>([]);
  const [blnTypesLoading, setBlnTypesLoading] = useState(false);
  const [intLeaveTypeID, setIntLeaveTypeID] = useState<number | "">("");
  const [strFromDate, setStrFromDate] = useState(strInitialDate);
  const [strToDate, setStrToDate] = useState(strInitialDate);
  const [blnFromHalf, setBlnFromHalf] = useState(false);
  const [blnToHalf, setBlnToHalf] = useState(false);
  const [tmStartTime, setTmStartTime] = useState("");
  const [tmEndTime, setTmEndTime] = useState("");
  const [strReason, setStrReason] = useState("");
  const [objPreview, setObjPreview] = useState<LeavePreviewDto | null>(null);
  const [blnPreviewLoading, setBlnPreviewLoading] = useState(false);
  const [blnSaving, setBlnSaving] = useState(false);
  const [strError, setStrError] = useState("");
  const [blnAskApprove, setBlnAskApprove] = useState(false);

  const objType = useMemo(() => lstTypes.find((objItem) => objItem.intID === intLeaveTypeID) ?? null, [lstTypes, intLeaveTypeID]);
  const blnHourBased = objType?.strUnit === "hour";

  // Reset the form each time the dialog opens for a (possibly different) day/employee.
  useEffect(() => {
    if (!blnOpen) return;
    setStrFromDate(strInitialDate);
    setStrToDate(strInitialDate);
    setBlnFromHalf(false);
    setBlnToHalf(false);
    setTmStartTime("");
    setTmEndTime("");
    setStrReason("");
    setObjPreview(null);
    setStrError("");
    setIntLeaveTypeID("");
  }, [blnOpen, strInitialDate, intEmployeeID]);

  useEffect(() => {
    if (!blnOpen) return;
    let blnActive = true;
    setBlnTypesLoading(true);
    leaveService
      .getOnBehalfLeaveTypes(intEmployeeID, strInitialDate)
      .then((lstResult) => {
        if (!blnActive) return;
        setLstTypes(lstResult);
        setIntLeaveTypeID(lstResult[0]?.intID ?? "");
      })
      .catch(async (objError) => {
        const objHandled = await createApiRequestError(objError);
        if (blnActive) {
          setLstTypes([]);
          setStrError(objHandled.message);
        }
      })
      .finally(() => {
        if (blnActive) setBlnTypesLoading(false);
      });
    return () => {
      blnActive = false;
    };
  }, [blnOpen, intEmployeeID, strInitialDate]);

  const objPayload = useMemo<LeaveApplyRequest | null>(() => {
    if (!intLeaveTypeID || !strFromDate || !strToDate || strToDate < strFromDate) return null;
    if (blnHourBased && (!tmStartTime || !tmEndTime)) return null;
    return {
      intLeaveTypeID: Number(intLeaveTypeID),
      dtFromDate: strFromDate,
      dtToDate: blnHourBased ? strFromDate : strToDate,
      blnFromHalf: blnHourBased ? false : blnFromHalf,
      blnToHalf: blnHourBased ? false : blnToHalf,
      strFromHalfSession: !blnHourBased && blnFromHalf ? "first" : null,
      strToHalfSession: !blnHourBased && blnToHalf ? "second" : null,
      tmStartTime: blnHourBased ? tmStartTime : null,
      tmEndTime: blnHourBased ? tmEndTime : null,
      strReason: strReason.trim() || null,
    };
  }, [intLeaveTypeID, strFromDate, strToDate, blnFromHalf, blnToHalf, blnHourBased, tmStartTime, tmEndTime, strReason]);

  // Live server-side validation (balance, policy rules) for the chosen employee.
  useEffect(() => {
    if (!blnOpen || !objPayload) {
      setObjPreview(null);
      return;
    }
    let blnActive = true;
    setBlnPreviewLoading(true);
    const objTimer = window.setTimeout(() => {
      leaveService
        .previewOnBehalfLeave(intEmployeeID, objPayload)
        .then((objResult) => {
          if (blnActive) {
            setObjPreview(objResult);
            setStrError("");
          }
        })
        .catch(async (objError) => {
          const objHandled = await createApiRequestError(objError);
          if (blnActive) {
            setObjPreview(null);
            setStrError(objHandled.message);
          }
        })
        .finally(() => {
          if (blnActive) setBlnPreviewLoading(false);
        });
    }, 400);
    return () => {
      blnActive = false;
      window.clearTimeout(objTimer);
    };
  }, [blnOpen, intEmployeeID, objPayload]);

  // The type flag OR the leave policy (only known server-side) can make the reason mandatory; the
  // preview reports the latter as REASON_REQUIRED, so the field label follows whichever applies.
  const blnReasonRequired = Boolean(objType?.blnRequiresReason) || Boolean(objPreview?.lstErrors.some((objMessage) => objMessage.strCode === "REASON_REQUIRED"));
  const blnProofBlocked =Boolean(objPreview?.blnProofRequired);
  const blnCanSubmit = Boolean(objPayload && objPreview?.blnValid && !blnProofBlocked && !blnPreviewLoading && !blnSaving);

  async function submit(blnApprove = false) {
    if (!objPayload) return;
    setBlnAskApprove(false);
    setBlnSaving(true);
    setStrError("");
    try {
      // Submit & Approve is one server call: the leave is saved already approved by this user.
      const objSaved = await leaveService.applyLeaveOnBehalf(intEmployeeID, objPayload, blnApprove);
      fnOnSubmitted(objSaved?.strStatus);
    } catch (objError) {
      const objHandled = await createApiRequestError(objError);
      setStrError(objHandled.message);
    } finally {
      setBlnSaving(false);
    }
  }

  return (
    <Dialog open={blnOpen} onClose={blnSaving ? undefined : fnOnClose} fullWidth maxWidth="sm" data-control-id="attendance.review.apply-leave.dialog">
      <DialogTitle sx={{ fontWeight: 800 }}>
        Apply leave on behalf
        <Typography variant="body2" color="text.secondary">
          {strEmployeeName}
          {strEmployeeCode ? ` (${strEmployeeCode})` : ""}
        </Typography>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={1.75} sx={{ pt: 1 }}>
          {strError ? <Alert severity="error">{strError}</Alert> : null}
          {blnTypesLoading ? (
            <Box sx={{ display: "grid", placeItems: "center", py: 3 }}><CircularProgress size={24} /></Box>
          ) : lstTypes.length === 0 ? (
            <Alert severity="warning">
              No leave type allows HR to apply on behalf of employees.
            </Alert>
          ) : (
            <>
              <TextField
                select
                size="small"
                label="Leave type"
                value={intLeaveTypeID}
                onChange={(objEvent) => setIntLeaveTypeID(Number(objEvent.target.value))}
                fullWidth
              >
                {lstTypes.map((objItem) => (
                  <MenuItem key={objItem.intID} value={objItem.intID}>{objItem.strTypeName}</MenuItem>
                ))}
              </TextField>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                <TextField
                  size="small"
                  type="date"
                  label="From date"
                  value={strFromDate}
                  onChange={(objEvent) => {
                    setStrFromDate(objEvent.target.value);
                    if (strToDate < objEvent.target.value) setStrToDate(objEvent.target.value);
                  }}
                  InputLabelProps={{ shrink: true }}
                  fullWidth
                />
                {blnHourBased ? null : (
                  <TextField
                    size="small"
                    type="date"
                    label="To date"
                    value={strToDate}
                    onChange={(objEvent) => setStrToDate(objEvent.target.value)}
                    inputProps={{ min: strFromDate }}
                    InputLabelProps={{ shrink: true }}
                    fullWidth
                  />
                )}
              </Stack>
              {blnHourBased ? (
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                  <TextField size="small" type="time" label="Start time" value={tmStartTime} onChange={(objEvent) => setTmStartTime(objEvent.target.value)} InputLabelProps={{ shrink: true }} fullWidth />
                  <TextField size="small" type="time" label="End time" value={tmEndTime} onChange={(objEvent) => setTmEndTime(objEvent.target.value)} InputLabelProps={{ shrink: true }} fullWidth />
                </Stack>
              ) : objType?.blnAllowHalfDay ? (
                <Stack direction="row" spacing={2} flexWrap="wrap">
                  <FormControlLabel control={<Checkbox size="small" checked={blnFromHalf} onChange={(objEvent) => setBlnFromHalf(objEvent.target.checked)} />} label="Half day on first date" />
                  <FormControlLabel control={<Checkbox size="small" checked={blnToHalf} onChange={(objEvent) => setBlnToHalf(objEvent.target.checked)} />} label="Half day on last date" />
                </Stack>
              ) : null}
              <TextField
                size="small"
                required={blnReasonRequired}
                error={blnReasonRequired && !strReason.trim()}
                label={blnReasonRequired ? "Reason" : "Reason (optional)"}
                value={strReason}
                onChange={(objEvent) => setStrReason(objEvent.target.value)}
                multiline
                minRows={2}
                inputProps={{ maxLength: 1000 }}
                fullWidth
              />

              {blnPreviewLoading ? (
                <Stack direction="row" spacing={1} alignItems="center"><CircularProgress size={14} /><Typography variant="caption">Checking leave rules...</Typography></Stack>
              ) : objPreview ? (
                <Stack spacing={0.75}>
                  {objPreview.blnValid ? (
                    <Alert severity="success" sx={{ py: 0 }}>
                      {objPreview.decCalculatedDays} {objPreview.strUnit === "hour" ? "hour(s)" : "day(s)"} will be charged
                      {objPreview.decAvailableBefore != null && objPreview.decAvailableAfter != null
                        ? ` - balance ${objPreview.decAvailableBefore} → ${objPreview.decAvailableAfter}`
                        : ""}
                      .
                    </Alert>
                  ) : null}
                  {objPreview.lstErrors.map((objMessage) => (
                    <Alert key={`${objMessage.strCode}-${objMessage.strField}`} severity="error" sx={{ py: 0 }}>{objMessage.strMessage}</Alert>
                  ))}
                  {objPreview.lstWarnings.map((objMessage) => (
                    <Alert key={`${objMessage.strCode}-${objMessage.strField}`} severity="warning" sx={{ py: 0 }}>{objMessage.strMessage}</Alert>
                  ))}
                  {blnProofBlocked ? (
                    <Alert severity="warning" sx={{ py: 0 }}>
                      This leave type requires a supporting attachment, which can&apos;t be added here. Ask the employee to apply for it themselves.
                    </Alert>
                  ) : null}
                </Stack>
              ) : null}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button data-control-id="attendance.review.apply-leave.cancel.button" onClick={fnOnClose} disabled={blnSaving}>Cancel</Button>
        <Button
          data-control-id="attendance.review.apply-leave.submit.button"
          variant="contained"
          disabled={!blnCanSubmit}
          onClick={() => (blnCanApproveOnSubmit ? setBlnAskApprove(true) : void submit())}
        >
          {blnSaving ? "Submitting..." : "Submit"}
        </Button>
      </DialogActions>

      <Dialog open={blnAskApprove} onClose={() => setBlnAskApprove(false)} maxWidth="xs" fullWidth data-control-id="leave.apply-on-behalf.approve-confirm.dialog">
        <DialogTitle sx={{ fontWeight: 800 }}>Approve this leave?</DialogTitle>
        <DialogContent>
          <Typography>Do you also want to approve this leave?</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Submit &amp; Approve: the leave is approved now, by you. Submit for Approval: it goes to {strEmployeeName}&apos;s normal approvers.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ flexWrap: "wrap", gap: 1 }}>
          <Button data-control-id="leave.apply-on-behalf.approve-confirm.cancel.button" onClick={() => setBlnAskApprove(false)}>Cancel</Button>
          <Button data-control-id="leave.apply-on-behalf.approve-confirm.submit-only.button" variant="outlined" onClick={() => void submit(false)}>
            Submit for Approval
          </Button>
          <Button data-control-id="leave.apply-on-behalf.approve-confirm.submit-approve.button" variant="contained" color="success" onClick={() => void submit(true)}>
            Submit &amp; Approve
          </Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );
}
