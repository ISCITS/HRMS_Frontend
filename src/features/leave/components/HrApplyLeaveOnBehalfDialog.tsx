"use client";

import AttachFileRoundedIcon from "@mui/icons-material/AttachFileRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormHelperText,
  Grid,
  IconButton,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";

import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import { createApiRequestError } from "@/Common/utils/apiErrorHandler";
import FileRowActions from "@/components/shared/files/FileRowActions";
import FileUploadButton from "@/components/shared/files/FileUploadButton";
import LeavePreviewPanel from "@/features/leave/components/LeavePreviewPanel";
import { leaveService } from "@/features/leave/services/leaveService";
import { formatLeaveDate, type LeaveApplyRequest, type LeavePreviewDto, type LeaveTypeDto, type RestrictedHolidayDto } from "@/features/leave/types";

type Props = {
  blnOpen: boolean;
  intEmployeeID: number;
  strEmployeeName: string;
  strEmployeeCode?: string | null;
  strInitialDate: string;
  fnOnClose: () => void;
  // Receives the saved status: "approved" after "Submit & Approve" (LEAVEAPPLY02).
  fnOnSubmitted: (strStatus?: string) => void;
  // LEAVEAPPLY02: the employee's Employment Type allows "On Behalf Approval on Submit?", the user holds
  // the leave approve right and it is not their own leave. Submit then asks whether to approve too.
  blnCanApproveOnSubmit?: boolean;
};

type LeaveDuration = "full" | "half";
type LeaveHalfSession = "first" | "second" | "";

// Same rules as the employee's ESS Apply Leave (EssLeaveApplicationPanel).
function fnIsHourUnit(objType: LeaveTypeDto | null | undefined): boolean {
  return String(objType?.strUnit ?? "").toLowerCase() === "hour";
}

/** Total Hours = End Time - Start Time, or null while the window is incomplete or inverted. */
function fnHourSpan(strStartTime: string, strEndTime: string): number | null {
  if (!strStartTime || !strEndTime) return null;
  const [intStartHour, intStartMinute] = strStartTime.split(":").map(Number);
  const [intEndHour, intEndMinute] = strEndTime.split(":").map(Number);
  if ([intStartHour, intStartMinute, intEndHour, intEndMinute].some((intPart) => !Number.isFinite(intPart))) return null;
  const intMinutes = (intEndHour * 60 + intEndMinute) - (intStartHour * 60 + intStartMinute);
  if (intMinutes <= 0) return null;
  return Math.round((intMinutes / 60) * 100) / 100;
}

function fnFormatHours(decHours: number): string {
  return `${Number.isInteger(decHours) ? decHours : decHours.toFixed(2)} hour(s)`;
}

function DurationSelect({ strLabel, strValue, blnDisabled, fnOnChange, strControlId }: { strLabel: string; strValue: LeaveDuration; blnDisabled?: boolean; fnOnChange: (strValue: LeaveDuration) => void; strControlId: string }) {
  return (
    <TextField select fullWidth size="small" label={strLabel} value={strValue} disabled={blnDisabled} onChange={(objEvent) => fnOnChange(objEvent.target.value as LeaveDuration)} inputProps={{ "data-control-id": strControlId }}>
      <MenuItem value="full">Full Day</MenuItem>
      <MenuItem value="half">Half Day</MenuItem>
    </TextField>
  );
}

function SessionSelect({ strLabel, strValue, fnOnChange, strControlId }: { strLabel: string; strValue: LeaveHalfSession; fnOnChange: (strValue: LeaveHalfSession) => void; strControlId: string }) {
  const blnMissing = strValue === "";
  return (
    <TextField select fullWidth size="small" required label={strLabel} value={strValue} onChange={(objEvent) => fnOnChange(objEvent.target.value as LeaveHalfSession)} error={blnMissing} helperText={blnMissing ? "Select the half-day session." : undefined} inputProps={{ "data-control-id": strControlId }}>
      <MenuItem value="first">First Half</MenuItem>
      <MenuItem value="second">Second Half</MenuItem>
    </TextField>
  );
}

// HR applies leave FOR an employee (balance, plan and approval route are the employee's; the HR user
// is the recorded actor). Same form as the employee's ESS Apply Leave: Leave Type, Restricted Holiday,
// dates, Full/Half Day with session, hour window, Reason, Attachments and the Live Preview.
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
  const [lstRestrictedHolidays, setLstRestrictedHolidays] = useState<RestrictedHolidayDto[]>([]);
  const [blnTypesLoading, setBlnTypesLoading] = useState(false);
  const [intLeaveTypeID, setIntLeaveTypeID] = useState<number | "">("");
  const [intRestrictedHolidayID, setIntRestrictedHolidayID] = useState<number>(0);
  const [strFromDate, setStrFromDate] = useState(strInitialDate);
  const [strToDate, setStrToDate] = useState(strInitialDate);
  const [strFromDuration, setStrFromDuration] = useState<LeaveDuration>("full");
  const [strFromSession, setStrFromSession] = useState<LeaveHalfSession>("");
  const [strToDuration, setStrToDuration] = useState<LeaveDuration>("full");
  const [strToSession, setStrToSession] = useState<LeaveHalfSession>("");
  const [tmStartTime, setTmStartTime] = useState("");
  const [tmEndTime, setTmEndTime] = useState("");
  const [strReason, setStrReason] = useState("");
  const [lstFiles, setLstFiles] = useState<File[]>([]);
  const [intUploadProgress, setIntUploadProgress] = useState(0);
  const [objPreview, setObjPreview] = useState<LeavePreviewDto | null>(null);
  const [blnPreviewLoading, setBlnPreviewLoading] = useState(false);
  const [blnSaving, setBlnSaving] = useState(false);
  const [strError, setStrError] = useState("");
  const [blnAskApprove, setBlnAskApprove] = useState(false);

  const objType = useMemo(() => lstTypes.find((objItem) => objItem.intID === intLeaveTypeID) ?? null, [lstTypes, intLeaveTypeID]);
  const blnHourUnit = fnIsHourUnit(objType);
  const blnRestrictedHolidayType = String(objType?.strLeaveCategoryCode ?? "").toUpperCase() === "RESTRICTED_HOLIDAY";
  const blnSingleDay = Boolean(strFromDate) && strFromDate === strToDate;
  // Half-day and hour are mutually exclusive ways of taking part of a day; a Restricted Holiday is a full day.
  const blnAllowHalfDay = Boolean(objType?.blnAllowHalfDay) && !blnHourUnit && !blnRestrictedHolidayType;
  const decRequestedHours = blnHourUnit ? fnHourSpan(tmStartTime, tmEndTime) : null;
  const strPolicyHelp = objType?.strEmployeeHelpText || objType?.strDescription || "";

  // Reset the form each time the dialog opens for a (possibly different) day/employee.
  useEffect(() => {
    if (!blnOpen) return;
    setStrFromDate(strInitialDate);
    setStrToDate(strInitialDate);
    setStrFromDuration("full");
    setStrFromSession("");
    setStrToDuration("full");
    setStrToSession("");
    setTmStartTime("");
    setTmEndTime("");
    setStrReason("");
    setLstFiles([]);
    setIntRestrictedHolidayID(0);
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
    // The Restricted Holiday list is only needed for that leave category; a failure just leaves it empty.
    leaveService
      .getOnBehalfRestrictedHolidays(intEmployeeID)
      .then((lstResult) => { if (blnActive) setLstRestrictedHolidays(lstResult); })
      .catch(() => { if (blnActive) setLstRestrictedHolidays([]); });
    return () => {
      blnActive = false;
    };
  }, [blnOpen, intEmployeeID, strInitialDate]);

  // Same clean-up rules as ESS: no half day where the type does not allow it, one date for hour leave,
  // the To side only on a multi-day leave, and no session on a Full Day boundary.
  useEffect(() => {
    if (!blnAllowHalfDay) {
      setStrFromDuration("full"); setStrFromSession("");
      setStrToDuration("full"); setStrToSession("");
    }
  }, [blnAllowHalfDay]);
  useEffect(() => {
    if (blnHourUnit && strFromDate && strToDate !== strFromDate) setStrToDate(strFromDate);
    if (!blnHourUnit) { setTmStartTime(""); setTmEndTime(""); }
  }, [blnHourUnit, strFromDate, strToDate]);
  useEffect(() => {
    if (blnSingleDay) { setStrToDuration("full"); setStrToSession(""); }
  }, [blnSingleDay]);
  useEffect(() => { if (strFromDuration !== "half") setStrFromSession(""); }, [strFromDuration]);
  useEffect(() => { if (strToDuration !== "half") setStrToSession(""); }, [strToDuration]);

  const blnSessionsReady = (strFromDuration !== "half" || strFromSession !== "")
    && (blnSingleDay || strToDuration !== "half" || strToSession !== "");

  const objPayload = useMemo<LeaveApplyRequest | null>(() => {
    if (!intLeaveTypeID || !strFromDate || !strToDate || strToDate < strFromDate) return null;
    if (blnRestrictedHolidayType && !intRestrictedHolidayID) return null;
    if (blnHourUnit && (!tmStartTime || !tmEndTime)) return null;
    // Single-day leave carries its half-day on the "from" end only; multi-day maps each boundary.
    const blnFromHalf = !blnHourUnit && strFromDuration === "half";
    const blnToHalf = !blnHourUnit && !blnSingleDay && strToDuration === "half";
    return {
      intLeaveTypeID: Number(intLeaveTypeID),
      dtFromDate: strFromDate,
      dtToDate: blnHourUnit ? strFromDate : strToDate,
      blnFromHalf,
      blnToHalf,
      strFromHalfSession: blnFromHalf && strFromSession ? strFromSession : null,
      strToHalfSession: blnToHalf && strToSession ? strToSession : null,
      tmStartTime: blnHourUnit ? tmStartTime : null,
      tmEndTime: blnHourUnit ? tmEndTime : null,
      strReason: strReason.trim() || null,
    };
  }, [intLeaveTypeID, strFromDate, strToDate, blnRestrictedHolidayType, intRestrictedHolidayID, blnHourUnit, blnSingleDay, strFromDuration, strFromSession, strToDuration, strToSession, tmStartTime, tmEndTime, strReason]);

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
  const blnProofMissing = Boolean(objPreview?.blnProofRequired) && lstFiles.length === 0;
  const blnHourWindowReady = !blnHourUnit || decRequestedHours !== null;
  const blnCanSubmit = Boolean(objPayload && objPreview?.blnValid && blnSessionsReady && blnHourWindowReady && !blnProofMissing && !blnPreviewLoading && !blnSaving);

  async function submit(blnApprove = false) {
    if (!objPayload) return;
    setBlnAskApprove(false);
    setBlnSaving(true);
    setIntUploadProgress(0);
    setStrError("");
    try {
      // Submit & Approve is one server call: the leave is saved already approved by this user.
      const objSaved = lstFiles.length
        ? await leaveService.applyLeaveOnBehalfWithFiles(intEmployeeID, objPayload, lstFiles, blnApprove, setIntUploadProgress)
        : await leaveService.applyLeaveOnBehalf(intEmployeeID, objPayload, blnApprove);
      fnOnSubmitted(objSaved?.strStatus);
    } catch (objError) {
      const objHandled = await createApiRequestError(objError);
      setStrError(objHandled.message);
    } finally {
      setBlnSaving(false);
    }
  }

  function previewQueuedFile(objFile: File) {
    const strUrl = URL.createObjectURL(objFile);
    window.open(strUrl, "_blank", "noopener,noreferrer");
    window.setTimeout(() => URL.revokeObjectURL(strUrl), 30000);
  }

  const lstPreviewMessages = objPreview && !blnPreviewLoading
    ? [...objPreview.lstErrors.filter((objMessage) => objMessage.strCode !== "PROOF_REQUIRED").map((objMessage) => ({ ...objMessage, strSeverity: "error" as const })), ...objPreview.lstWarnings.map((objMessage) => ({ ...objMessage, strSeverity: "warning" as const }))]
    : [];

  return (
    <Dialog open={blnOpen} onClose={blnSaving ? undefined : fnOnClose} fullWidth maxWidth={lstTypes.length ? "lg" : "sm"} data-control-id="attendance.review.apply-leave.dialog">
      <DialogTitle sx={{ fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Box>
          Apply Leave on Behalf
          <Typography variant="body2" color="text.secondary">
            {strEmployeeName}
            {strEmployeeCode ? ` (${strEmployeeCode})` : ""}
          </Typography>
        </Box>
        <IconButton aria-label="Close" onClick={fnOnClose} disabled={blnSaving}><CloseRoundedIcon /></IconButton>
      </DialogTitle>
      {blnSaving ? <LinearProgress variant={lstFiles.length ? "determinate" : "indeterminate"} value={intUploadProgress} /> : null}
      <DialogContent dividers sx={{ bgcolor: "#f8fafc", p: { xs: 1.5, md: 2.5 } }}>
        {strError ? <Alert severity="error" sx={{ mb: 2 }}>{strError}</Alert> : null}
        {blnTypesLoading ? (
          <Box sx={{ display: "grid", placeItems: "center", py: 3 }}><CircularProgress size={24} /></Box>
        ) : lstTypes.length === 0 ? (
          <Alert severity="warning">No leave type allows HR to apply on behalf of employees.</Alert>
        ) : (
          <Grid container spacing={2}>
            <Grid item xs={12} md={7}>
              <Stack spacing={2}>
                <Paper sx={{ p: 2, borderRadius: "16px", border: "1px solid #e2e8f0" }}>
                  <Typography component="h3" sx={{ fontWeight: 800, mb: 1.5 }}>Request Details</Typography>
                  <Grid container spacing={1.5}>
                    <Grid item xs={12} sm={6}>
                      <CommonSearchableSelect
                        controlId="leave.apply-on-behalf.type"
                        label="Leave Type"
                        value={intLeaveTypeID}
                        options={lstTypes.map((objItem) => ({ ...objItem, strLabel: `${objItem.strTypeName} (${objItem.strTypeCode})` }))}
                        onChange={(intValue) => { setIntLeaveTypeID(intValue === "" ? "" : Number(intValue)); setIntRestrictedHolidayID(0); }}
                        fullWidth
                      />
                    </Grid>
                    {blnRestrictedHolidayType ? (
                      <Grid item xs={12} sm={6}>
                        <CommonSearchableSelect
                          controlId="leave.apply-on-behalf.restricted-holiday"
                          required
                          label="Restricted Holiday"
                          placeholder="Select Restricted Holiday"
                          value={intRestrictedHolidayID || ""}
                          options={lstRestrictedHolidays.map((objHoliday) => ({ ...objHoliday, strLabel: `${objHoliday.strHolidayName} (${formatLeaveDate(objHoliday.dtHolidayDate)})` }))}
                          onChange={(intValue) => {
                            const intHolidayID = intValue === "" ? 0 : Number(intValue);
                            setIntRestrictedHolidayID(intHolidayID);
                            const objHoliday = lstRestrictedHolidays.find((objItem) => objItem.intID === intHolidayID);
                            if (objHoliday) { setStrFromDate(objHoliday.dtHolidayDate); setStrToDate(objHoliday.dtHolidayDate); }
                          }}
                          fullWidth
                        />
                      </Grid>
                    ) : null}
                    {strPolicyHelp ? <Grid item xs={12}><Alert severity="info">{strPolicyHelp}</Alert></Grid> : null}
                    <Grid item xs={12} sm={6}>
                      <TextField
                        size="small"
                        type="date"
                        label={blnHourUnit ? "Leave Date" : "From Date"}
                        value={strFromDate}
                        disabled={blnRestrictedHolidayType}
                        onChange={(objEvent) => {
                          const strNew = objEvent.target.value;
                          setStrFromDate(strNew);
                          if (strNew && (blnHourUnit || !strToDate || strNew > strToDate)) setStrToDate(strNew);
                        }}
                        InputLabelProps={{ shrink: true }}
                        inputProps={{ "data-control-id": "leave.apply-on-behalf.from-date" }}
                        fullWidth
                      />
                    </Grid>
                    {!blnHourUnit ? (
                      <Grid item xs={12} sm={6}>
                        <TextField
                          size="small"
                          type="date"
                          label="To Date"
                          value={strToDate}
                          disabled={blnRestrictedHolidayType}
                          onChange={(objEvent) => setStrToDate(objEvent.target.value)}
                          error={Boolean(strToDate && strFromDate && strToDate < strFromDate)}
                          helperText={strToDate && strFromDate && strToDate < strFromDate ? "To Date cannot be earlier than From Date." : undefined}
                          inputProps={{ min: strFromDate || undefined, "data-control-id": "leave.apply-on-behalf.to-date" }}
                          InputLabelProps={{ shrink: true }}
                          fullWidth
                        />
                      </Grid>
                    ) : null}
                    {blnHourUnit ? (
                      <>
                        <Grid item xs={12} sm={6}>
                          <TextField size="small" type="time" label="Start Time" value={tmStartTime} onChange={(objEvent) => setTmStartTime(objEvent.target.value)} InputLabelProps={{ shrink: true }} fullWidth />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            size="small"
                            type="time"
                            label="End Time"
                            value={tmEndTime}
                            onChange={(objEvent) => setTmEndTime(objEvent.target.value)}
                            error={Boolean(tmStartTime && tmEndTime && decRequestedHours === null)}
                            helperText={tmStartTime && tmEndTime && decRequestedHours === null ? "End Time must be later than Start Time." : undefined}
                            InputLabelProps={{ shrink: true }}
                            fullWidth
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            value={decRequestedHours === null ? "" : fnFormatHours(decRequestedHours)}
                            fullWidth
                            size="small"
                            disabled
                            label="Total Hours"
                            InputLabelProps={{ shrink: true }}
                            helperText={objType?.decMaxHourLimit ? `Maximum ${Number(objType.decMaxHourLimit)} hour(s) per request.` : undefined}
                          />
                        </Grid>
                      </>
                    ) : null}
                    {blnAllowHalfDay && blnSingleDay ? (
                      <>
                        <Grid item xs={12} sm={6}>
                          <DurationSelect strLabel="Leave Duration" strValue={strFromDuration} fnOnChange={setStrFromDuration} strControlId="leave.apply-on-behalf.duration" />
                        </Grid>
                        {strFromDuration === "half" ? (
                          <Grid item xs={12} sm={6}>
                            <SessionSelect strLabel="Half-Day Session" strValue={strFromSession} fnOnChange={setStrFromSession} strControlId="leave.apply-on-behalf.session" />
                          </Grid>
                        ) : null}
                      </>
                    ) : null}
                    {blnAllowHalfDay && !blnSingleDay ? (
                      <>
                        <Grid item xs={12} sm={6}>
                          <DurationSelect strLabel="From Date Duration" strValue={strFromDuration} fnOnChange={setStrFromDuration} strControlId="leave.apply-on-behalf.from-duration" />
                        </Grid>
                        {strFromDuration === "half" ? (
                          <Grid item xs={12} sm={6}>
                            <SessionSelect strLabel="From Date Session" strValue={strFromSession} fnOnChange={setStrFromSession} strControlId="leave.apply-on-behalf.from-session" />
                          </Grid>
                        ) : null}
                        <Grid item xs={12} sm={6}>
                          <DurationSelect strLabel="To Date Duration" strValue={strToDuration} fnOnChange={setStrToDuration} strControlId="leave.apply-on-behalf.to-duration" />
                        </Grid>
                        {strToDuration === "half" ? (
                          <Grid item xs={12} sm={6}>
                            <SessionSelect strLabel="To Date Session" strValue={strToSession} fnOnChange={setStrToSession} strControlId="leave.apply-on-behalf.to-session" />
                          </Grid>
                        ) : null}
                      </>
                    ) : null}
                    <Grid item xs={12}>
                      <TextField
                        size="small"
                        required={blnReasonRequired}
                        error={blnReasonRequired && !strReason.trim()}
                        label="Reason"
                        value={strReason}
                        onChange={(objEvent) => setStrReason(objEvent.target.value)}
                        multiline
                        minRows={3}
                        inputProps={{ maxLength: 1000, "data-control-id": "leave.apply-on-behalf.reason" }}
                        fullWidth
                      />
                    </Grid>
                  </Grid>
                </Paper>

                {lstPreviewMessages.length ? (
                  <Stack spacing={0.75}>
                    {lstPreviewMessages.map((objMessage) => (
                      <Alert key={`${objMessage.strSeverity}-${objMessage.strCode}-${objMessage.strField}`} severity={objMessage.strSeverity} sx={{ py: 0 }}>{objMessage.strMessage}</Alert>
                    ))}
                  </Stack>
                ) : null}

                <Paper sx={{ p: 2, borderRadius: "16px", border: `1px solid ${blnProofMissing ? "#fca5a5" : "#e2e8f0"}` }}>
                  <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1} alignItems={{ xs: "stretch", sm: "center" }}>
                    <Box>
                      <Typography component="h3" sx={{ fontWeight: 800 }}>Attachments</Typography>
                      <Typography sx={{ fontSize: ".76rem", color: blnProofMissing ? "#b91c1c" : "#64748b" }}>
                        {objPreview?.blnProofRequired ? "Proof is required for this request." : "Documents are optional for this request."}
                      </Typography>
                    </Box>
                    <FileUploadButton
                      controlId="leave.apply-on-behalf.attachments.upload.button"
                      label="Add files"
                      startIcon={<AttachFileRoundedIcon />}
                      multiple
                      disabled={blnSaving}
                      isUploading={blnSaving && lstFiles.length > 0}
                      progress={blnSaving && lstFiles.length > 0 ? intUploadProgress : undefined}
                      onFilesSelected={(lstSelected) => setLstFiles((lstPrevious) => [...lstPrevious, ...lstSelected])}
                      onValidationError={(strMessage) => setStrError(strMessage)}
                    />
                  </Stack>
                  <Box sx={{ display: "grid", gap: 0.75, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, mt: 1.25 }}>
                    {lstFiles.map((objFile, intIndex) => (
                      <Stack key={`${objFile.name}-${intIndex}`} direction="row" spacing={1} alignItems="center" sx={{ p: 0.75, borderRadius: "10px", bgcolor: "#f8fafc", border: "1px solid #e2e8f0" }}>
                        <AttachFileRoundedIcon fontSize="small" color="action" />
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Typography noWrap sx={{ fontWeight: 700, fontSize: ".8rem" }}>{objFile.name}</Typography>
                          <Typography sx={{ fontSize: ".68rem", color: "#64748b" }}>{Math.max(1, Math.round(objFile.size / 1024))} KB</Typography>
                        </Box>
                        <FileRowActions
                          strFileName={objFile.name}
                          controlIdPrefix="leave.apply-on-behalf.attachment"
                          onPreview={() => previewQueuedFile(objFile)}
                          onReplace={(objNewFile) => setLstFiles((lstPrevious) => lstPrevious.map((objItem, intItemIndex) => (intItemIndex === intIndex ? objNewFile : objItem)))}
                          onDelete={() => setLstFiles((lstPrevious) => lstPrevious.filter((_objItem, intItemIndex) => intItemIndex !== intIndex))}
                        />
                      </Stack>
                    ))}
                    {!lstFiles.length ? <FormHelperText error={blnProofMissing}>No attachments added.</FormHelperText> : null}
                  </Box>
                </Paper>
              </Stack>
            </Grid>
            <Grid item xs={12} md={5}>
              {/* Same Live Preview as the employee's ESS Apply Leave (day counts, balance, date-wise). */}
              <LeavePreviewPanel objPreview={objPreview} blnLoading={blnPreviewLoading} blnHourUnit={blnHourUnit} />
            </Grid>
          </Grid>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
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
        <DialogTitle>Approve this leave?</DialogTitle>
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
