"use client";

import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useMemo, useState } from "react";

import BlockingLoader from "@/components/shared/BlockingLoader";
import EmployeeFilterSelect, { type EmployeeFilterOption } from "@/components/shared/EmployeeFilterSelect";
import {
  attendanceArrearService,
  type AttendanceArrearMonth,
  type AttendanceArrearPreview,
  type AttendanceArrearStatus,
} from "@/features/payroll/services/attendanceArrearService";
import { formatPayrollMonth } from "@/lib/payrollMonth";

type Translate = (strKey: string, strFallback: string) => string;

type Props = {
  intPayrollRunID: number;
  strRunLabel: string;
  t: Translate;
  onClose: (blnChanged: boolean) => void;
};

const objMoney = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const objDays = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

function errorText(objError: unknown, strFallback: string) {
  return objError instanceof Error && objError.message ? objError.message : strFallback;
}

/** Days entered: whole or half days, not zero. */
function parseDays(strValue: string): number | null {
  const decValue = Number(strValue);
  if (!strValue.trim() || !Number.isFinite(decValue) || decValue === 0) return null;
  return Number.isInteger(decValue * 2) ? decValue : null;
}

/**
 * Payroll Input > Attendance Arrear: employee -> finalized month -> days -> amounts show -> Add.
 * Each entry is paid in this run as an arrear of that month (PF/ESI/tax per the Arrears settings).
 */
export default function PayrollInputAttendanceArrearDialog({ intPayrollRunID, strRunLabel, t, onClose }: Props) {
  const [objStatus, setObjStatus] = useState<AttendanceArrearStatus | null>(null);
  const [blnLoading, setBlnLoading] = useState(true);
  const [blnSaving, setBlnSaving] = useState(false);
  const [blnChanged, setBlnChanged] = useState(false);
  const [strError, setStrError] = useState("");
  const [strSuccess, setStrSuccess] = useState("");

  const [strEmployeeID, setStrEmployeeID] = useState("");
  const [lstMonths, setLstMonths] = useState<AttendanceArrearMonth[]>([]);
  const [blnMonthsLoading, setBlnMonthsLoading] = useState(false);
  const [strMonth, setStrMonth] = useState("");
  const [strDays, setStrDays] = useState("");
  const [strRemarks, setStrRemarks] = useState("");
  const [objPreview, setObjPreview] = useState<AttendanceArrearPreview | null>(null);
  const [strPreviewError, setStrPreviewError] = useState("");
  const [blnPreviewing, setBlnPreviewing] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      setObjStatus(await attendanceArrearService.getStatus(intPayrollRunID));
    } catch (objError) {
      setStrError(errorText(objError, t("attendance_arrear_load_failed", "Unable to load attendance arrears.")));
    } finally {
      setBlnLoading(false);
    }
  }, [intPayrollRunID, t]);

  useEffect(() => {
    loadStatus().catch(() => undefined);
  }, [loadStatus]);

  const lstEmployeeOptions = useMemo<EmployeeFilterOption[]>(
    () =>
      (objStatus?.lstEmployees ?? []).map((objEmployee) => ({
        strValue: String(objEmployee.intEmployeeID),
        strEmployeeCode: objEmployee.strEmployeeCode,
        strEmployeeName: objEmployee.strEmployeeName ?? "",
      })),
    [objStatus],
  );

  // Employee picked -> that employee's finalized months, the latest one preselected.
  useEffect(() => {
    setLstMonths([]);
    setStrMonth("");
    setObjPreview(null);
    setStrPreviewError("");
    if (!strEmployeeID) return;
    let blnCurrent = true;
    setBlnMonthsLoading(true);
    attendanceArrearService
      .listMonths(intPayrollRunID, Number(strEmployeeID))
      .then((lstResult) => {
        if (!blnCurrent) return;
        setLstMonths(lstResult);
        if (lstResult.length) setStrMonth(lstResult[0].strForMonth);
        else setStrPreviewError(t("attendance_arrear_no_months", "This employee has no finalized month in the last 12 months."));
      })
      .catch((objError) => blnCurrent && setStrPreviewError(errorText(objError, t("attendance_arrear_months_failed", "Unable to load the months."))))
      .finally(() => blnCurrent && setBlnMonthsLoading(false));
    return () => {
      blnCurrent = false;
    };
  }, [intPayrollRunID, strEmployeeID, t]);

  const decDays = parseDays(strDays);
  const objSelectedMonth = lstMonths.find((objMonth) => objMonth.strForMonth === strMonth) ?? null;

  // Amounts appear as soon as employee, month and days are filled (no separate Calculate click).
  useEffect(() => {
    setObjPreview(null);
    if (!strEmployeeID || !strMonth || decDays === null) {
      setStrPreviewError(strDays.trim() && decDays === null ? t("attendance_arrear_days_invalid", "Enter whole or half days, e.g. 2 or 1.5 (negative to recover).") : "");
      return;
    }
    let blnCurrent = true;
    setStrPreviewError("");
    const intTimer = window.setTimeout(() => {
      setBlnPreviewing(true);
      attendanceArrearService
        .preview(intPayrollRunID, { intEmployeeID: Number(strEmployeeID), strForMonth: strMonth, decDays })
        .then((objResult) => blnCurrent && setObjPreview(objResult))
        .catch((objError) => blnCurrent && setStrPreviewError(errorText(objError, t("attendance_arrear_preview_failed", "Unable to calculate the arrear."))))
        .finally(() => blnCurrent && setBlnPreviewing(false));
    }, 350);
    return () => {
      blnCurrent = false;
      window.clearTimeout(intTimer);
    };
  }, [intPayrollRunID, strEmployeeID, strMonth, decDays, strDays, t]);

  async function handleAdd() {
    if (!objPreview || decDays === null) return;
    setStrError("");
    setStrSuccess("");
    setBlnSaving(true);
    try {
      await attendanceArrearService.add(intPayrollRunID, {
        intEmployeeID: Number(strEmployeeID),
        strForMonth: strMonth,
        decDays,
        strRemarks: strRemarks.trim() || null,
      });
      setStrSuccess(
        t("attendance_arrear_added", "Added {{amount}} for {{employee}} ({{month}}).")
          .replace("{{amount}}", objMoney.format(objPreview.decTotalAmount))
          .replace("{{employee}}", objPreview.strEmployeeCode)
          .replace("{{month}}", formatPayrollMonth(objPreview.strForMonth)),
      );
      setBlnChanged(true);
      // Ready for the next employee.
      setStrEmployeeID("");
      setStrDays("");
      setStrRemarks("");
      setObjPreview(null);
      await loadStatus();
    } catch (objError) {
      setStrError(errorText(objError, t("attendance_arrear_add_failed", "Unable to add the arrear.")));
    } finally {
      setBlnSaving(false);
    }
  }

  async function handleRemove(intBatchID: number) {
    setStrError("");
    setStrSuccess("");
    setBlnSaving(true);
    try {
      await attendanceArrearService.remove(intPayrollRunID, intBatchID);
      setBlnChanged(true);
      setStrSuccess(t("attendance_arrear_removed", "Removed."));
      await loadStatus();
    } catch (objError) {
      setStrError(errorText(objError, t("attendance_arrear_remove_failed", "Unable to remove the arrear.")));
    } finally {
      setBlnSaving(false);
    }
  }

  const lstEntries = objStatus?.lstEntries ?? [];
  const blnEnabled = Boolean(objStatus?.blnEnabled);

  return (
    <Dialog open onClose={() => !blnSaving && onClose(blnChanged)} maxWidth="lg" fullWidth data-controlid="employee-payroll-input.attendance-arrear.dialog">
      <BlockingLoader blnOpen={blnSaving} strLabel={t("working", "Please wait...")} />
      <DialogTitle>
        {t("attendance_arrear_title", "Attendance Arrear")} - {strRunLabel}
      </DialogTitle>
      <DialogContent dividers>
        {blnLoading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
            <CircularProgress size={28} />
          </Box>
        ) : (
          <>
            {objStatus && !blnEnabled ? (
              <Alert severity="warning" sx={{ mb: 2 }}>{objStatus.strDisabledReason}</Alert>
            ) : null}
            {strError ? <Alert severity="error" sx={{ mb: 2 }} onClose={() => setStrError("")}>{strError}</Alert> : null}
            {strSuccess ? <Alert severity="success" sx={{ mb: 2 }} onClose={() => setStrSuccess("")}>{strSuccess}</Alert> : null}

            {blnEnabled ? (
              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "2fr 1.6fr 0.8fr 1.6fr" }, gap: 1.5, alignItems: "start", mb: 2 }}>
                <EmployeeFilterSelect
                  lstOptions={lstEmployeeOptions}
                  strValue={strEmployeeID}
                  fnOnChange={(strValue) => setStrEmployeeID(strValue)}
                  strLabel={t("employee", "Employee")}
                  strControlId="employee-payroll-input.attendance-arrear.employee"
                  blnAutoSelectSingle={false}
                  intMinWidth={0}
                />
                <TextField
                  select
                  size="small"
                  label={t("attendance_arrear_month", "Month")}
                  value={strMonth}
                  onChange={(objEvent) => setStrMonth(objEvent.target.value)}
                  disabled={!strEmployeeID || blnMonthsLoading || !lstMonths.length}
                  InputLabelProps={{ shrink: true }}
                  inputProps={{ "data-controlid": "employee-payroll-input.attendance-arrear.month" }}
                >
                  {lstMonths.map((objMonth) => (
                    <MenuItem key={objMonth.strForMonth} value={objMonth.strForMonth}>
                      {formatPayrollMonth(objMonth.strForMonth)} · {t("attendance_arrear_paid", "paid")} {objDays.format(objMonth.decPaidDays + objMonth.decArrearDaysAlready)}/{objDays.format(objMonth.decCalendarDays)}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  size="small"
                  type="number"
                  label={t("attendance_arrear_days", "Days")}
                  value={strDays}
                  onChange={(objEvent) => setStrDays(objEvent.target.value)}
                  disabled={!strMonth}
                  inputProps={{ step: 0.5, "data-controlid": "employee-payroll-input.attendance-arrear.days" }}
                  InputLabelProps={{ shrink: true }}
                  placeholder={objStatus?.blnAllowRecovery ? "2 / -1" : "2"}
                />
                <TextField
                  size="small"
                  label={t("remarks", "Remarks")}
                  value={strRemarks}
                  onChange={(objEvent) => setStrRemarks(objEvent.target.value.slice(0, 200))}
                  disabled={!strMonth}
                  InputLabelProps={{ shrink: true }}
                  inputProps={{ "data-controlid": "employee-payroll-input.attendance-arrear.remarks" }}
                />
              </Box>
            ) : null}

            {objSelectedMonth && objSelectedMonth.decArrearDaysAlready ? (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                {t("attendance_arrear_already", "Earlier attendance arrears for this month")}: {objDays.format(objSelectedMonth.decArrearDaysAlready)} {t("days", "days")}
              </Typography>
            ) : null}
            {blnPreviewing ? <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{t("calculating", "Calculating...")}</Typography> : null}
            {strPreviewError ? <Alert severity="info" sx={{ mb: 2 }}>{strPreviewError}</Alert> : null}

            {objPreview ? (
              <Box sx={{ border: "1px solid #e2e8f0", borderRadius: 2, p: 1.5, mb: 2 }} data-controlid="employee-payroll-input.attendance-arrear.preview">
                <Box sx={{ display: "flex", gap: 3, flexWrap: "wrap", mb: 1 }}>
                  <Typography variant="body2">
                    {t("attendance_arrear_paid_days", "Paid days")} {formatPayrollMonth(objPreview.strForMonth)}:{" "}
                    <b>{objDays.format(objPreview.decPaidDaysBefore)} → {objDays.format(objPreview.decPaidDaysAfter)}</b> / {objDays.format(objPreview.decCalendarDays)}
                  </Typography>
                  <Typography variant="body2">
                    {t("total", "Total")}: <b>{objMoney.format(objPreview.decTotalAmount)}</b>
                  </Typography>
                </Box>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>{t("component", "Component")}</TableCell>
                        <TableCell align="right">{t("monthly_rate", "Monthly Rate")}</TableCell>
                        <TableCell align="right">{t("attendance_arrear_paid_then", "Paid")}</TableCell>
                        <TableCell align="right">{t("attendance_arrear_correct", "Should Be")}</TableCell>
                        <TableCell align="right">{t("arrear", "Arrear")}</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {objPreview.lstComponents.map((objRow) => (
                        <TableRow key={objRow.intSalaryComponentID}>
                          <TableCell>{objRow.strComponentName || objRow.strComponentCode}</TableCell>
                          <TableCell align="right">{objMoney.format(objRow.decMonthlyRate)}</TableCell>
                          <TableCell align="right">{objMoney.format(objRow.decPaidAmount)}</TableCell>
                          <TableCell align="right">{objMoney.format(objRow.decCorrectAmount)}</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700, color: objRow.decArrearAmount < 0 ? "#b91c1c" : undefined }}>
                            {objMoney.format(objRow.decArrearAmount)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
                {objPreview.lstWarnings.map((strWarning) => (
                  <Alert key={strWarning} severity="warning" sx={{ mt: 1 }}>{strWarning}</Alert>
                ))}
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>{objPreview.strStatutoryNote}</Typography>
              </Box>
            ) : null}

            <Typography sx={{ fontWeight: 700, mb: 1 }}>
              {t("attendance_arrear_added_list", "Added in this run")} ({lstEntries.length})
            </Typography>
            {lstEntries.length ? (
              <TableContainer sx={{ maxHeight: 280 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>{t("employee", "Employee")}</TableCell>
                      <TableCell>{t("attendance_arrear_month", "Month")}</TableCell>
                      <TableCell align="right">{t("attendance_arrear_days", "Days")}</TableCell>
                      <TableCell align="right">{t("attendance_arrear_paid_days", "Paid days")}</TableCell>
                      <TableCell align="right">{t("amount", "Amount")}</TableCell>
                      <TableCell>{t("remarks", "Remarks")}</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {lstEntries.map((objEntry) => (
                      <TableRow key={objEntry.intBatchID}>
                        <TableCell>{objEntry.strEmployeeCode}{objEntry.strEmployeeName ? ` - ${objEntry.strEmployeeName}` : ""}</TableCell>
                        <TableCell>{formatPayrollMonth(objEntry.strForMonth)}</TableCell>
                        <TableCell align="right">{objEntry.decDays === null ? "-" : objDays.format(objEntry.decDays)}</TableCell>
                        <TableCell align="right">
                          {objEntry.decPaidDaysBefore === null || objEntry.decPaidDaysAfter === null
                            ? "-"
                            : `${objDays.format(objEntry.decPaidDaysBefore)} → ${objDays.format(objEntry.decPaidDaysAfter)}`}
                        </TableCell>
                        <TableCell align="right">{objMoney.format(objEntry.decAmount)}</TableCell>
                        <TableCell>{objEntry.strRemarks ?? "-"}</TableCell>
                        <TableCell align="right" padding="checkbox">
                          {blnEnabled ? (
                            <Tooltip title={t("remove", "Remove")}>
                              <IconButton
                                size="small"
                                onClick={() => handleRemove(objEntry.intBatchID)}
                                data-controlid={`employee-payroll-input.attendance-arrear.remove-${objEntry.intBatchID}`}
                              >
                                <DeleteOutlineRoundedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <Typography variant="body2" color="text.secondary">{t("attendance_arrear_none", "None yet.")}</Typography>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => onClose(blnChanged)} disabled={blnSaving} data-controlid="employee-payroll-input.attendance-arrear.close.button">
          {t("close", "Close")}
        </Button>
        <Button
          variant="contained"
          onClick={handleAdd}
          disabled={!blnEnabled || blnSaving || blnPreviewing || !objPreview}
          data-controlid="employee-payroll-input.attendance-arrear.add.button"
        >
          {t("attendance_arrear_add", "Add to this run")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
