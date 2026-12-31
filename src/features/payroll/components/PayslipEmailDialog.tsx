"use client";

import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  InputBase,
  LinearProgress,
  MenuItem,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";

import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import { payslipService } from "@/features/payroll/services/payslipService";
import type {
  PayslipEmailBatchStatus,
  PayslipEmailLogRecord,
  PayslipEmailPermissions,
  PayslipEmailQueueSummary,
  PayslipEmailStatus,
} from "@/features/payroll/types";
import {
  buildEmailDialogRows,
  buildEmailSendItems,
  DIC_EMAIL_STATUS_LABELS,
  describeEmailIssue,
  describeQueueSummary,
  getEmailIssue,
  getEmailRowState,
  getEmailStatusTone,
  getLatestEmailByPayslip,
  getRetryableEmails,
  isEmailEdited,
  summarizeEmailDialog,
  type PayslipEmailDialogRow,
} from "@/features/payroll/utils/payslipEmail";
import { formatPayrollMonth } from "@/lib/payrollMonth";

const INT_PAGE_SIZE = 50;
const INT_POLL_MS = 2000;
const DIC_FORMAT_NAMES: Record<string, string> = { client: "Format 1", format3: "Format 3" };

function formatDateTime(strDate: string | null | undefined) {
  if (!strDate) return "-";
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(strDate));
}

export function EmailStatusPill({ strStatus }: { strStatus: PayslipEmailStatus | "NOT_SENT" }) {
  return (
    <span className={styles.statusPill} style={getEmailStatusTone(strStatus)}>
      {DIC_EMAIL_STATUS_LABELS[strStatus]}
    </span>
  );
}

function getErrorMessage(objError: unknown, strFallback: string) {
  return objError instanceof Error ? objError.message : strFallback;
}

/** Follows a queued batch until every email is sent or failed. */
function useEmailBatchProgress() {
  const [objBatch, setObjBatch] = useState<PayslipEmailBatchStatus | null>(null);
  const [strBatchID, setStrBatchID] = useState<string | null>(null);
  const [strPollError, setStrPollError] = useState("");
  const refTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!strBatchID) return undefined;
    let blnCancelled = false;
    async function poll() {
      try {
        const objStatus = await payslipService.getEmailBatch(strBatchID as string);
        if (blnCancelled) return;
        setObjBatch(objStatus);
        setStrPollError("");
        if (objStatus.blnActive) refTimer.current = setTimeout(poll, INT_POLL_MS);
      } catch (objError) {
        if (blnCancelled) return;
        setStrPollError(getErrorMessage(objError, "Unable to read the sending progress."));
        refTimer.current = setTimeout(poll, INT_POLL_MS * 2);
      }
    }
    void poll();
    return () => {
      blnCancelled = true;
      if (refTimer.current) clearTimeout(refTimer.current);
    };
  }, [strBatchID]);

  return {
    objBatch,
    strPollError,
    follow(strNextBatchID: string) {
      setObjBatch(null);
      setStrBatchID(strNextBatchID);
    },
    reset() {
      setObjBatch(null);
      setStrBatchID(null);
    },
  };
}

type PayslipEmailDialogProps = {
  blnOpen: boolean;
  lstItems: Array<{ strRunID: string; intEmployeeID: number }>;
  objPermissions: PayslipEmailPermissions | null;
  onClose: (blnChanged: boolean) => void;
};

/**
 * Send Email (Reports > Payslips): each selected employee's code, name and master email, which can
 * be corrected for this send (or saved to the employee master too). Missing / invalid emails are
 * highlighted and not sent. Sending runs in the background; the progress and failures show here,
 * with Retry for the failed ones.
 */
export default function PayslipEmailDialog({ blnOpen, lstItems, objPermissions, onClose }: PayslipEmailDialogProps) {
  const { t } = useModuleLabels("payslips");
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");
  const [lstRows, setLstRows] = useState<PayslipEmailDialogRow[]>([]);
  const [strFormat, setStrFormat] = useState("");
  const [strTestRecipient, setStrTestRecipient] = useState<string | null>(null);
  const [blnEmailConfigured, setBlnEmailConfigured] = useState(true);
  const [blnCanUpdateMaster, setBlnCanUpdateMaster] = useState(false);
  const [blnResend, setBlnResend] = useState(false);
  const [blnOnlyAttention, setBlnOnlyAttention] = useState(false);
  const [intPage, setIntPage] = useState(0);
  const [blnSubmitting, setBlnSubmitting] = useState(false);
  const [objQueueSummary, setObjQueueSummary] = useState<PayslipEmailQueueSummary | null>(null);
  const { objBatch, strPollError, follow, reset } = useEmailBatchProgress();

  useEffect(() => {
    if (!blnOpen) return;
    let blnCancelled = false;
    setBlnLoading(true);
    setStrError("");
    setLstRows([]);
    setBlnResend(false);
    setBlnOnlyAttention(false);
    setIntPage(0);
    setObjQueueSummary(null);
    reset();
    payslipService
      .prepareEmails(lstItems)
      .then((objResult) => {
        if (blnCancelled) return;
        setLstRows(buildEmailDialogRows(objResult.lstRows));
        setStrFormat(objResult.strPayslipFormat);
        setStrTestRecipient(objResult.strTestRecipient);
        setBlnEmailConfigured(objResult.blnEmailConfigured);
        setBlnCanUpdateMaster(objResult.blnCanUpdateMaster);
      })
      .catch((objError) => !blnCancelled && setStrError(getErrorMessage(objError, "Unable to prepare the emails.")))
      .finally(() => !blnCancelled && setBlnLoading(false));
    return () => {
      blnCancelled = true;
    };
    // The selection is fixed while the dialog is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnOpen]);

  const dicSummary = useMemo(() => summarizeEmailDialog(lstRows, blnResend), [lstRows, blnResend]);
  const lstVisibleRows = useMemo(
    () => (blnOnlyAttention ? lstRows.filter((dicRow) => getEmailRowState(dicRow, blnResend) !== "will_send") : lstRows),
    [lstRows, blnOnlyAttention, blnResend],
  );
  const lstPageRows = lstVisibleRows.slice(intPage * INT_PAGE_SIZE, (intPage + 1) * INT_PAGE_SIZE);
  const blnSent = objQueueSummary !== null;
  const blnSending = Boolean(objBatch?.blnActive) || (blnSent && objQueueSummary.intQueued > 0 && !objBatch);

  function updateRow(intIndex: number, dicChanges: Partial<PayslipEmailDialogRow>) {
    setLstRows((lstCurrent) => lstCurrent.map((dicRow, intRowIndex) => (intRowIndex === intIndex ? { ...dicRow, ...dicChanges } : dicRow)));
  }

  async function submit() {
    setBlnSubmitting(true);
    setStrError("");
    try {
      const objSummary = await payslipService.sendEmails(buildEmailSendItems(lstRows, blnResend), blnResend);
      setObjQueueSummary(objSummary);
      if (objSummary.intQueued > 0) follow(objSummary.strBatchID);
    } catch (objError) {
      setStrError(getErrorMessage(objError, "Unable to send the emails."));
    } finally {
      setBlnSubmitting(false);
    }
  }

  async function retryFailed() {
    if (!objBatch) return;
    setBlnSubmitting(true);
    setStrError("");
    try {
      const objSummary = await payslipService.retryFailedEmails(getRetryableEmails(objBatch.lstRows));
      setObjQueueSummary(objSummary);
      if (objSummary.intQueued > 0) follow(objSummary.strBatchID);
    } catch (objError) {
      setStrError(getErrorMessage(objError, "Unable to retry the failed emails."));
    } finally {
      setBlnSubmitting(false);
    }
  }

  const lstFailedRows = (objBatch?.lstRows ?? []).filter((dicRow) => dicRow.strStatus === "FAILED");

  return (
    <Dialog open={blnOpen} onClose={() => !blnSubmitting && onClose(blnSent)} maxWidth="lg" fullWidth controlId="payslips.email.dialog">
      <DialogTitle sx={{ fontWeight: 900 }}>
        {t("send_payslip_email_title", "Send Payslip by Email")}
        <Typography component="span" sx={{ display: "block", fontSize: "0.85rem", fontWeight: 500, color: "text.secondary" }}>
          {`${lstItems.length} ${t("payslips_selected", "payslip(s) selected")}`}
        </Typography>
      </DialogTitle>
      <DialogContent>
        {strTestRecipient || objPermissions?.strTestRecipient ? (
          <Alert severity="warning" sx={{ mb: 1.5 }}>
            {t("payslip_email_test_mode", "Test mode: every email goes to")} <strong>{strTestRecipient || objPermissions?.strTestRecipient}</strong>
            {t("payslip_email_test_mode_suffix", ", not to the employees.")}
          </Alert>
        ) : null}
        {!blnEmailConfigured ? (
          <Alert severity="error" sx={{ mb: 1.5 }}>
            {t("payslip_email_not_configured", "Email is not set up on the server (SMTP settings). Ask your administrator.")}
          </Alert>
        ) : null}
        {strError ? <Alert severity="error" sx={{ mb: 1.5 }}>{strError}</Alert> : null}
        {blnLoading ? <LinearProgress sx={{ my: 2 }} /> : null}

        {!blnLoading && !blnSent && lstRows.length > 0 ? (
          <>
            <Typography sx={{ fontSize: "0.85rem", mb: 1, color: "text.secondary" }}>
              {t(
                "payslip_email_pdf_note",
                "Each employee gets only their own payslip as a password-protected PDF in a separate email. Password: date of birth (DDMMYYYY), or the employee code when there is no date of birth.",
              )}
              {strFormat ? ` ${t("payslip_format", "Format")}: ${DIC_FORMAT_NAMES[strFormat] ?? strFormat}.` : ""}
            </Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "center", mb: 1 }}>
              <Typography sx={{ fontSize: "0.9rem", fontWeight: 700 }}>
                {`${dicSummary.intWillSend} ${t("will_be_sent", "will be sent")}`}
                {dicSummary.intEmailProblems ? ` · ${dicSummary.intEmailProblems} ${t("missing_or_invalid_email", "missing / invalid email")}` : ""}
                {dicSummary.intAlreadySent ? ` · ${dicSummary.intAlreadySent} ${t("already_sent", "already sent")}` : ""}
                {dicSummary.intBlocked ? ` · ${dicSummary.intBlocked} ${t("cannot_be_sent", "cannot be sent")}` : ""}
              </Typography>
              {dicSummary.blnHasAlreadySent ? (
                <FormControlLabel
                  control={<Switch size="small" checked={blnResend} onChange={(objEvent) => setBlnResend(objEvent.target.checked)} />}
                  label={t("resend_already_sent", "Resend to employees already sent")}
                  controlId="payslips.email.resend.switch"
                />
              ) : null}
              <FormControlLabel
                control={<Switch size="small" checked={blnOnlyAttention} onChange={(objEvent) => { setBlnOnlyAttention(objEvent.target.checked); setIntPage(0); }} />}
                label={t("show_only_not_sending", "Show only rows not being sent")}
                controlId="payslips.email.attention.switch"
              />
            </Box>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ width: 120 }}>{t("employee_code", "Employee Code")}</TableCell>
                  <TableCell sx={{ width: 200 }}>{t("employee_name", "Employee Name")}</TableCell>
                  <TableCell sx={{ width: 120 }}>{t("payroll_month", "Payroll Month")}</TableCell>
                  <TableCell>{t("email", "Email")}</TableCell>
                  <TableCell sx={{ width: 170 }}>{t("also_update_master", "Also update employee master")}</TableCell>
                  <TableCell sx={{ width: 220 }}>{t("remarks", "Remarks")}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {lstPageRows.map((dicRow) => {
                  const intIndex = lstRows.indexOf(dicRow);
                  const strState = getEmailRowState(dicRow, blnResend);
                  const strIssue = dicRow.blnSendable ? getEmailIssue(dicRow.strEmail) : null;
                  const blnEdited = isEmailEdited(dicRow);
                  const strRemark = !dicRow.blnSendable
                    ? dicRow.strIssueMessage ?? t("cannot_be_sent", "cannot be sent")
                    : strIssue
                      ? describeEmailIssue(strIssue)
                      : strState === "already_sent"
                        ? `${t("already_sent_on", "Already sent on")} ${formatDateTime(dicRow.dtLastSentOn)} - ${t("use_resend", "turn on Resend to send again")}`
                        : blnEdited
                          ? dicRow.blnUpdateMaster ? t("master_will_be_updated", "Employee master will be updated") : t("this_send_only", "For this send only")
                          : "";
                  const blnProblem = strState === "blocked" || strState === "email_problem";
                  return (
                    <TableRow
                      key={`${dicRow.intPayrollRunID}:${dicRow.intEmployeeID}`}
                      sx={blnProblem ? { backgroundColor: "#fef2f2" } : strState === "already_sent" ? { backgroundColor: "#fffbeb" } : undefined}
                      data-row-key={`${dicRow.intPayrollRunID}:${dicRow.intEmployeeID}`}
                    >
                      <TableCell>{dicRow.strEmployeeCode}</TableCell>
                      <TableCell>{dicRow.strEmployeeName}</TableCell>
                      <TableCell>{formatPayrollMonth(dicRow.dtPayrollMonth)}</TableCell>
                      <TableCell>
                        <InputBase
                          value={dicRow.strEmail}
                          disabled={!dicRow.blnSendable}
                          onChange={(objEvent) => updateRow(intIndex, { strEmail: objEvent.target.value })}
                          placeholder={t("enter_email", "Enter email")}
                          inputProps={{ "aria-label": `${t("email", "Email")} ${dicRow.strEmployeeCode}`, maxLength: 150, "data-controlid": "payslips.email.row.email.input" }}
                          sx={{
                            width: "100%",
                            fontSize: "0.85rem",
                            px: 1,
                            py: 0.25,
                            border: "1px solid",
                            borderColor: strIssue ? "#dc2626" : blnEdited ? "#2563eb" : "#cbd5e1",
                            borderRadius: "6px",
                            backgroundColor: "#fff",
                          }}
                        />
                      </TableCell>
                      <TableCell>
                        <Tooltip title={blnCanUpdateMaster ? "" : t("no_master_edit_right", "You do not have the right to edit the employee master.")}>
                          <span>
                            <Checkbox
                              size="small"
                              checked={dicRow.blnUpdateMaster}
                              disabled={!blnCanUpdateMaster || !dicRow.blnSendable || !blnEdited || Boolean(strIssue)}
                              onChange={(objEvent) => updateRow(intIndex, { blnUpdateMaster: objEvent.target.checked })}
                              inputProps={{ "aria-label": `${t("also_update_master", "Also update employee master")} ${dicRow.strEmployeeCode}` }}
                              controlId="payslips.email.row.update-master.checkbox"
                            />
                          </span>
                        </Tooltip>
                      </TableCell>
                      <TableCell sx={{ fontSize: "0.8rem", color: blnProblem ? "#b91c1c" : "text.secondary" }}>{strRemark}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            {lstVisibleRows.length > INT_PAGE_SIZE ? (
              <TablePagination
                component="div"
                count={lstVisibleRows.length}
                page={intPage}
                rowsPerPage={INT_PAGE_SIZE}
                rowsPerPageOptions={[INT_PAGE_SIZE]}
                onPageChange={(_, intNextPage) => setIntPage(intNextPage)}
              />
            ) : null}
          </>
        ) : null}

        {blnSent ? (
          <Box>
            <Alert severity={objQueueSummary.intQueued ? "info" : "warning"} sx={{ mb: 1.5 }}>
              {describeQueueSummary(objQueueSummary)}
            </Alert>
            {objQueueSummary.lstMasterUpdateErrors.length ? (
              <Alert severity="warning" sx={{ mb: 1.5 }}>
                {objQueueSummary.lstMasterUpdateErrors.map((dicError) => `${dicError.strEmployeeCode}: ${dicError.strReason}`).join(" ")}
              </Alert>
            ) : null}
            {objQueueSummary.intQueued ? (
              <Box sx={{ mb: 1.5 }}>
                <Typography sx={{ fontSize: "0.9rem", fontWeight: 700, mb: 0.5 }}>
                  {blnSending
                    ? `${t("sending_in_background", "Sending in the background")}... ${objBatch?.intDone ?? 0} / ${objBatch?.intTotal ?? objQueueSummary.intQueued}`
                    : `${t("sending_finished", "Finished")}: ${objBatch?.intSent ?? 0} ${t("sent_lower", "sent")}, ${objBatch?.intFailed ?? 0} ${t("failed_lower", "failed")}`}
                </Typography>
                <LinearProgress variant="determinate" value={objBatch?.intPercent ?? 0} />
                <Typography sx={{ fontSize: "0.8rem", color: "text.secondary", mt: 0.5 }}>
                  {t("payslip_email_close_hint", "You can close this window; sending carries on. The Email Status column shows the outcome.")}
                </Typography>
              </Box>
            ) : null}
            {strPollError ? <Alert severity="warning" sx={{ mb: 1.5 }}>{strPollError}</Alert> : null}
            {lstFailedRows.length ? (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>{t("employee_code", "Employee Code")}</TableCell>
                    <TableCell>{t("employee_name", "Employee Name")}</TableCell>
                    <TableCell>{t("email", "Email")}</TableCell>
                    <TableCell>{t("status", "Status")}</TableCell>
                    <TableCell>{t("error", "Error")}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {lstFailedRows.map((dicRow) => (
                    <TableRow key={dicRow.intID}>
                      <TableCell>{dicRow.strEmployeeCode}</TableCell>
                      <TableCell>{dicRow.strEmployeeName}</TableCell>
                      <TableCell>{dicRow.strEmailTo ?? "-"}</TableCell>
                      <TableCell><EmailStatusPill strStatus={dicRow.strStatus} /></TableCell>
                      <TableCell sx={{ fontSize: "0.8rem", color: "#b91c1c" }}>{dicRow.strErrorMessage ?? "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : null}
          </Box>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button className={styles.secondaryButton} onClick={() => onClose(blnSent)} disabled={blnSubmitting} controlId="payslips.email.close.button">
          {blnSent ? t("close", "Close") : t("cancel", "Cancel")}
        </Button>
        {blnSent ? (
          lstFailedRows.length && !blnSending ? (
            <Button className={styles.primaryButton} onClick={() => void retryFailed()} disabled={blnSubmitting} controlId="payslips.email.retry.button">
              {`${t("retry_failed", "Retry failed")} (${lstFailedRows.length})`}
            </Button>
          ) : null
        ) : (
          <Button
            className={styles.primaryButton}
            onClick={() => void submit()}
            disabled={blnLoading || blnSubmitting || !blnEmailConfigured || dicSummary.intWillSend === 0}
            controlId="payslips.email.send.button"
          >
            {`${t("send_email", "Send Email")} (${dicSummary.intWillSend})`}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

type PayslipEmailLogDialogProps = {
  blnOpen: boolean;
  lstRunIDs: string[];
  blnCanRetry: boolean;
  onClose: (blnChanged: boolean) => void;
};

/** Email Log: every email attempt for the runs on screen, with Retry for the failed ones. */
export function PayslipEmailLogDialog({ blnOpen, lstRunIDs, blnCanRetry, onClose }: PayslipEmailLogDialogProps) {
  const { t } = useModuleLabels("payslips");
  const [lstLogs, setLstLogs] = useState<PayslipEmailLogRecord[]>([]);
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");
  const [strMessage, setStrMessage] = useState("");
  const [strStatusFilter, setStrStatusFilter] = useState<"ALL" | PayslipEmailStatus>("ALL");
  const [blnLatestOnly, setBlnLatestOnly] = useState(true);
  const [blnChanged, setBlnChanged] = useState(false);
  const [intPage, setIntPage] = useState(0);
  const [intReload, setIntReload] = useState(0);

  useEffect(() => {
    if (!blnOpen) return undefined;
    let blnCancelled = false;
    let objTimer: ReturnType<typeof setTimeout> | null = null;
    setBlnLoading(true);
    payslipService
      .getEmailLog(lstRunIDs)
      .then((lstRecords) => {
        if (blnCancelled) return;
        setLstLogs(lstRecords);
        setStrError("");
        // Refresh while anything is still being sent.
        if (Array.from(getLatestEmailByPayslip(lstRecords).values()).some((dicLog) => dicLog.strStatus === "QUEUED")) {
          objTimer = setTimeout(() => setIntReload((intValue) => intValue + 1), INT_POLL_MS * 2);
        }
      })
      .catch((objError) => !blnCancelled && setStrError(getErrorMessage(objError, "Unable to load the email log.")))
      .finally(() => !blnCancelled && setBlnLoading(false));
    return () => {
      blnCancelled = true;
      if (objTimer) clearTimeout(objTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnOpen, intReload]);

  useEffect(() => {
    if (blnOpen) {
      setStrMessage("");
      setBlnChanged(false);
      setIntPage(0);
    }
  }, [blnOpen]);

  const lstShown = useMemo(() => {
    const lstBase = blnLatestOnly ? Array.from(getLatestEmailByPayslip(lstLogs).values()) : lstLogs;
    return strStatusFilter === "ALL" ? lstBase : lstBase.filter((dicLog) => dicLog.strStatus === strStatusFilter);
  }, [lstLogs, blnLatestOnly, strStatusFilter]);
  const lstRetryable = useMemo(() => getRetryableEmails(lstLogs), [lstLogs]);

  async function retryFailed() {
    setStrError("");
    try {
      const objSummary = await payslipService.retryFailedEmails(lstRetryable);
      setStrMessage(describeQueueSummary(objSummary));
      setBlnChanged(true);
      setIntReload((intValue) => intValue + 1);
    } catch (objError) {
      setStrError(getErrorMessage(objError, "Unable to retry the failed emails."));
    }
  }

  return (
    <Dialog open={blnOpen} onClose={() => onClose(blnChanged)} maxWidth="lg" fullWidth controlId="payslips.email-log.dialog">
      <DialogTitle sx={{ fontWeight: 900 }}>{t("payslip_email_log", "Payslip Email Log")}</DialogTitle>
      <DialogContent>
        {strError ? <Alert severity="error" sx={{ mb: 1.5 }}>{strError}</Alert> : null}
        {strMessage ? <Alert severity="info" sx={{ mb: 1.5 }}>{strMessage}</Alert> : null}
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "center", mb: 1 }}>
          <TextField
            select
            size="small"
            className="app-mui-text-field"
            label={t("status", "Status")}
            value={strStatusFilter}
            onChange={(objEvent) => { setStrStatusFilter(objEvent.target.value as "ALL" | PayslipEmailStatus); setIntPage(0); }}
            sx={{ minWidth: 160 }}
            controlId="payslips.email-log.status.select"
          >
            <MenuItem value="ALL">{t("all", "All")}</MenuItem>
            <MenuItem value="SENT">{DIC_EMAIL_STATUS_LABELS.SENT}</MenuItem>
            <MenuItem value="FAILED">{DIC_EMAIL_STATUS_LABELS.FAILED}</MenuItem>
            <MenuItem value="QUEUED">{DIC_EMAIL_STATUS_LABELS.QUEUED}</MenuItem>
            <MenuItem value="SKIPPED">{t("skipped", "Skipped")}</MenuItem>
          </TextField>
          <FormControlLabel
            control={<Switch size="small" checked={blnLatestOnly} onChange={(objEvent) => { setBlnLatestOnly(objEvent.target.checked); setIntPage(0); }} />}
            label={t("latest_attempt_only", "Latest attempt per employee only")}
            controlId="payslips.email-log.latest.switch"
          />
        </Box>
        {blnLoading && lstLogs.length === 0 ? <LinearProgress sx={{ my: 2 }} /> : null}
        {!blnLoading && lstShown.length === 0 ? (
          <Typography sx={{ fontSize: "0.9rem", color: "text.secondary", my: 2 }}>{t("no_payslip_emails", "No payslip emails yet.")}</Typography>
        ) : null}
        {lstShown.length ? (
          <>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>{t("employee_code", "Employee Code")}</TableCell>
                  <TableCell>{t("employee_name", "Employee Name")}</TableCell>
                  <TableCell>{t("payroll_month", "Payroll Month")}</TableCell>
                  <TableCell>{t("email_used", "Email Used")}</TableCell>
                  <TableCell>{t("status", "Status")}</TableCell>
                  <TableCell>{t("error", "Error")}</TableCell>
                  <TableCell>{t("sent_by", "Sent By")}</TableCell>
                  <TableCell>{t("sent_on", "Sent On")}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {lstShown.slice(intPage * INT_PAGE_SIZE, (intPage + 1) * INT_PAGE_SIZE).map((dicLog) => (
                  <TableRow key={dicLog.intID}>
                    <TableCell>{dicLog.strEmployeeCode}</TableCell>
                    <TableCell>{dicLog.strEmployeeName}</TableCell>
                    <TableCell>{formatPayrollMonth(dicLog.dtPayrollMonth)}</TableCell>
                    <TableCell>
                      {dicLog.strEmailTo ?? "-"}
                      {dicLog.blnTestMode && dicLog.strDeliveredTo ? (
                        <Typography component="span" sx={{ display: "block", fontSize: "0.75rem", color: "text.secondary" }}>
                          {`${t("test_delivered_to", "Test - delivered to")} ${dicLog.strDeliveredTo}`}
                        </Typography>
                      ) : null}
                      {dicLog.blnIsResend || dicLog.blnIsRetry || dicLog.blnMasterUpdated ? (
                        <Typography component="span" sx={{ display: "block", fontSize: "0.75rem", color: "text.secondary" }}>
                          {[dicLog.blnIsResend ? t("resend", "Resend") : "", dicLog.blnIsRetry ? t("retry", "Retry") : "", dicLog.blnMasterUpdated ? t("master_updated", "Master updated") : ""].filter(Boolean).join(" · ")}
                        </Typography>
                      ) : null}
                    </TableCell>
                    <TableCell><EmailStatusPill strStatus={dicLog.strStatus} /></TableCell>
                    <TableCell sx={{ fontSize: "0.8rem", color: dicLog.strStatus === "FAILED" ? "#b91c1c" : "text.secondary", maxWidth: 280 }}>{dicLog.strErrorMessage ?? "-"}</TableCell>
                    <TableCell>{dicLog.strSentByName ?? "-"}</TableCell>
                    <TableCell>{formatDateTime(dicLog.dtSentOn ?? dicLog.dtQueuedOn)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {lstShown.length > INT_PAGE_SIZE ? (
              <TablePagination
                component="div"
                count={lstShown.length}
                page={intPage}
                rowsPerPage={INT_PAGE_SIZE}
                rowsPerPageOptions={[INT_PAGE_SIZE]}
                onPageChange={(_, intNextPage) => setIntPage(intNextPage)}
              />
            ) : null}
          </>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button className={styles.secondaryButton} onClick={() => onClose(blnChanged)} controlId="payslips.email-log.close.button">
          {t("close", "Close")}
        </Button>
        {blnCanRetry && lstRetryable.length ? (
          <Button className={styles.primaryButton} onClick={() => void retryFailed()} controlId="payslips.email-log.retry.button">
            {`${t("retry_failed", "Retry failed")} (${lstRetryable.length})`}
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  );
}
