"use client";

/**
 * Payroll run checks that need no decision of their own (read-only):
 * - FetchAttendanceResultDialog: after Fetch from Attendance, who is behind each number (changed,
 *   first filled, kept as imported / typed in, blocked, locked).
 * - PreLockReview: inside the Lock dialog, net pay against the previous run of the same payroll,
 *   employees new to / missing from the run, and payment blockers.
 */

import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Link, Typography } from "@mui/material";
import { useEffect, useState } from "react";

import { CheckEmployeeList, PreCheckRow, STR_RUN_INK, STR_RUN_MUTED, objOutlineButtonSx, objRunLinkSx } from "@/features/payroll/components/PayrollRunWorkspaceCards";
import { attendancePayrollService } from "@/features/payroll/services/attendancePayrollService";
import type { AttendanceValidateRunResult, PayrollRunPreLockReview } from "@/features/payroll/types";

type Translate = (strKey: string, strFallback: string) => string;

function employeeLabel(objItem: { strEmployeeCode: string | null; strEmployeeName: string | null }) {
  return `${objItem.strEmployeeCode || "—"} – ${objItem.strEmployeeName || "—"}`;
}

function formatMoney(strValue: string | null | undefined) {
  if (strValue === null || strValue === undefined || strValue === "") return "—";
  const decValue = Number(strValue);
  if (!Number.isFinite(decValue)) return strValue;
  return new Intl.NumberFormat("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(decValue);
}

function formatMonth(strDate: string | null | undefined) {
  if (!strDate) return "—";
  const objDate = new Date(`${strDate.slice(0, 10)}T00:00:00`);
  return Number.isNaN(objDate.getTime())
    ? strDate
    : `${objDate.toLocaleDateString("en-GB", { month: "short" })}-${objDate.getFullYear()}`;
}

export function FetchAttendanceResultDialog({
  objResult,
  onClose,
  onViewBlocked,
  onViewPayrollInputs,
  t,
}: {
  objResult: AttendanceValidateRunResult | null;
  onClose: () => void;
  /** Omitted where the screen itself is the place to look (Payroll Input). */
  onViewBlocked?: () => void;
  onViewPayrollInputs?: () => void;
  t: Translate;
}) {
  const objDetails = objResult?.dicFetchDetails;
  const intUnchanged = Math.max(
    (objResult?.intAppliedCount ?? 0) - (objDetails?.intChangedCount ?? 0) - (objDetails?.intFirstFillCount ?? 0),
    0,
  );
  return (
    <Dialog open={objResult !== null} onClose={onClose} maxWidth="sm" fullWidth data-testid="payroll.run-detail.fetch-result.dialog">
      <DialogTitle sx={{ color: STR_RUN_INK, fontWeight: 800 }}>{t("fetch_result_title", "Attendance fetched")}</DialogTitle>
      <DialogContent>
        {objResult ? (
          <>
            <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.92rem", mb: 1 }}>
              {objResult.intTotalEmployees} {t("fetch_result_employees_checked", "employee(s) checked")}: {objResult.intAppliedCount}{" "}
              {t("fetch_result_updated", "updated from attendance")}
              {objResult.intBlockedCount ? `, ${objResult.intBlockedCount} ${t("fetch_result_blocked_short", "blocked")}` : ""}
              {objResult.intPreservedManualCount ? `, ${objResult.intPreservedManualCount} ${t("fetch_result_kept_short", "kept as entered")}` : ""}.
            </Typography>
            {objDetails ? (
              <Box>
                {objDetails.intChangedCount > 0 ? (
                  <PreCheckRow
                    strTestId="payroll.run-detail.fetch-result.changed"
                    strState="warning"
                    strLabel={`${t("fetch_result_changed", "Paid days changed")} (${objDetails.intChangedCount})`}
                    strDetail={t("fetch_result_changed_hint", "These employees now have different paid days than before this fetch.")}
                  >
                    <CheckEmployeeList
                      lstLines={objDetails.lstChanged.map((objItem) => ({
                        strKey: `c-${objItem.intEmployeeID}`,
                        strText: `${employeeLabel(objItem)} – ${objItem.decOldPaidDays ?? "—"} → ${objItem.decPaidDays ?? "—"}`,
                      }))}
                      intTotal={objDetails.intChangedCount}
                      strTestId="payroll.run-detail.fetch-result.changed.list"
                      t={t}
                    />
                  </PreCheckRow>
                ) : null}
                {objDetails.intFirstFillCount > 0 ? (
                  <PreCheckRow
                    strTestId="payroll.run-detail.fetch-result.first-fill"
                    strState="ok"
                    strLabel={`${t("fetch_result_first_fill", "Filled for the first time")} (${objDetails.intFirstFillCount})`}
                    strDetail={t("fetch_result_first_fill_hint", "Payable days loaded from attendance and leave.")}
                  />
                ) : null}
                {intUnchanged > 0 ? (
                  <PreCheckRow
                    strTestId="payroll.run-detail.fetch-result.unchanged"
                    strState="ok"
                    strLabel={`${t("fetch_result_unchanged", "No change")} (${intUnchanged})`}
                    strDetail={t("fetch_result_unchanged_hint", "Attendance gives the same paid days as before.")}
                  />
                ) : null}
                {objDetails.intKeptCount > 0 ? (
                  <PreCheckRow
                    strTestId="payroll.run-detail.fetch-result.kept"
                    strState="warning"
                    strLabel={`${t("fetch_result_kept", "Kept as imported or entered")} (${objDetails.intKeptCount})`}
                    strDetail={t(
                      "fetch_result_kept_hint",
                      "Their days were imported or typed in, so the fetch did not replace them. Use Attendance Figures on the employee's Payroll Input to switch back.",
                    )}
                  >
                    <CheckEmployeeList
                      lstLines={objDetails.lstKept.map((objItem) => ({ strKey: `k-${objItem.intEmployeeID}`, strText: employeeLabel(objItem) }))}
                      intTotal={objDetails.intKeptCount}
                      strTestId="payroll.run-detail.fetch-result.kept.list"
                      t={t}
                    />
                  </PreCheckRow>
                ) : null}
                {objDetails.intBlockedCount > 0 ? (
                  <PreCheckRow
                    strTestId="payroll.run-detail.fetch-result.blocked"
                    strState="blocked"
                    strLabel={`${t("fetch_result_blocked", "Blocked by attendance issues")} (${objDetails.intBlockedCount})`}
                    strDetail={t(
                      "fetch_result_blocked_hint",
                      "No days were loaded for them. Mark the missing attendance (or import payable days for them), then fetch again.",
                    )}
                  >
                    <CheckEmployeeList
                      lstLines={objDetails.lstBlocked.map((objItem) => ({
                        strKey: `b-${objItem.intEmployeeID}`,
                        strText: `${employeeLabel(objItem)} – ${objItem.strDetail || ""}`,
                      }))}
                      intTotal={objDetails.intBlockedCount}
                      strTestId="payroll.run-detail.fetch-result.blocked.list"
                      t={t}
                    />
                    {onViewBlocked ? (
                      <Link component="button" type="button" underline="hover" onClick={onViewBlocked} sx={{ ...objRunLinkSx, display: "inline-block", mt: 1 }}>
                        {t("fetch_result_view_blocked", "View in Validation Summary →")}
                      </Link>
                    ) : null}
                  </PreCheckRow>
                ) : null}
                {objDetails.intLockedCount > 0 ? (
                  <PreCheckRow
                    strTestId="payroll.run-detail.fetch-result.locked"
                    strState="warning"
                    strLabel={`${t("fetch_result_locked", "Not changed - locked")} (${objDetails.intLockedCount})`}
                    strDetail={t("fetch_result_locked_hint", "The employee's payroll input or the run's attendance inputs are locked.")}
                  >
                    <CheckEmployeeList
                      lstLines={objDetails.lstLocked.map((objItem) => ({ strKey: `l-${objItem.intEmployeeID}`, strText: employeeLabel(objItem) }))}
                      intTotal={objDetails.intLockedCount}
                      strTestId="payroll.run-detail.fetch-result.locked.list"
                      t={t}
                    />
                  </PreCheckRow>
                ) : null}
                {objResult.intSkippedCount > 0 ? (
                  <PreCheckRow
                    strTestId="payroll.run-detail.fetch-result.skipped"
                    strState="ok"
                    strLabel={`${t("fetch_result_skipped", "No service days this month")} (${objResult.intSkippedCount})`}
                    strDetail={t("fetch_result_skipped_hint", "Not employed in the payroll period; nothing to fetch.")}
                  />
                ) : null}
              </Box>
            ) : null}
          </>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        {onViewPayrollInputs ? (
          <Button sx={objOutlineButtonSx} onClick={onViewPayrollInputs}>{t("view_payroll_inputs", "View Payroll Inputs")}</Button>
        ) : null}
        <Button sx={objOutlineButtonSx} onClick={onClose} data-testid="payroll.run-detail.fetch-result.close.button">{t("close", "Close")}</Button>
      </DialogActions>
    </Dialog>
  );
}

/** Lock dialog body: read-only review of the processed results before locking. */
export function PreLockReview({ strRunID, blnOpen, t }: { strRunID: string; blnOpen: boolean; t: Translate }) {
  const [objReview, setObjReview] = useState<PayrollRunPreLockReview | null>(null);
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");

  useEffect(() => {
    if (!blnOpen) return;
    let blnCurrent = true;
    setBlnLoading(true);
    setStrError("");
    attendancePayrollService
      .getPreLockReview(strRunID)
      .then(
        (objResult) => blnCurrent && setObjReview(objResult),
        (objError: unknown) => {
          if (!blnCurrent) return;
          setObjReview(null);
          setStrError(objError instanceof Error ? objError.message : String(objError));
        },
      )
      .finally(() => blnCurrent && setBlnLoading(false));
    return () => {
      blnCurrent = false;
    };
  }, [blnOpen, strRunID]);

  if (blnLoading) {
    return (
      <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.92rem", py: 1.5 }} data-testid="payroll.run-detail.pre-lock.loading">
        {t("pre_lock_loading", "Reviewing results...")}
      </Typography>
    );
  }
  if (strError) {
    return (
      <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.88rem", py: 1 }} data-testid="payroll.run-detail.pre-lock.error">
        {t("pre_lock_unavailable", "Review not available:")} {strError}
      </Typography>
    );
  }
  if (!objReview) return null;

  const objPrevious = objReview.objPreviousRun;
  const strThreshold = objReview.decChangePercentThreshold ? Number(objReview.decChangePercentThreshold).toString() : "20";
  return (
    <Box sx={{ mb: 2 }} data-testid="payroll.run-detail.pre-lock.review">
      <PreCheckRow
        strTestId="payroll.run-detail.pre-lock.payment-blockers"
        strState={objReview.intPaymentBlockerCount > 0 ? "warning" : "ok"}
        strLabel={`${t("pre_lock_payment_blockers", "Payment blockers")}${objReview.intPaymentBlockerCount ? ` (${objReview.intPaymentBlockerCount})` : ""}`}
        strDetail={
          objReview.intPaymentBlockerCount > 0
            ? t("pre_lock_payment_blockers_hint", "Fix these or put the salary on hold before locking. Employees on hold are not listed.")
            : t("pre_lock_payment_blockers_none", "No zero net pay, missing bank account, PAN or UAN.")
        }
      >
        <CheckEmployeeList
          lstLines={objReview.lstPaymentBlockers.map((objItem) => ({
            strKey: `pb-${objItem.intEmployeeID}`,
            strText: `${employeeLabel(objItem)} – ${objItem.strReason}`,
          }))}
          intTotal={objReview.intPaymentBlockerCount}
          strTestId="payroll.run-detail.pre-lock.payment-blockers.list"
          t={t}
        />
      </PreCheckRow>
      {objPrevious ? (
        <>
          <PreCheckRow
            strTestId="payroll.run-detail.pre-lock.compare"
            strState="ok"
            strLabel={`${t("pre_lock_compare", "Compared with")} ${formatMonth(objPrevious.dtPayrollMonth)} (${objPrevious.strRunCode})`}
            strDetail={`${t("pre_lock_employees", "Employees")} ${objPrevious.intEmployeeCount} → ${objReview.intEmployeeCount} · ${t("pre_lock_net_pay", "Net pay")} ${formatMoney(objPrevious.decNetPayTotal)} → ${formatMoney(objReview.decNetPayTotal)}`}
          />
          <PreCheckRow
            strTestId="payroll.run-detail.pre-lock.net-pay-changes"
            strState={objReview.intNetPayChangeCount > 0 ? "warning" : "ok"}
            strLabel={`${t("pre_lock_net_pay_changes", "Net pay changed by")} ${strThreshold}% ${t("pre_lock_or_more", "or more")}${objReview.intNetPayChangeCount ? ` (${objReview.intNetPayChangeCount})` : ""}`}
            strDetail={
              objReview.intNetPayChangeCount > 0
                ? t("pre_lock_net_pay_changes_hint", "Check these against last month (paid days shown in brackets).")
                : t("pre_lock_net_pay_changes_none", "No employee's net pay moved that much.")
            }
          >
            <CheckEmployeeList
              lstLines={objReview.lstNetPayChanges.map((objItem) => ({
                strKey: `np-${objItem.intEmployeeID}`,
                strText: `${employeeLabel(objItem)} – ${formatMoney(objItem.decPreviousNetPay)} → ${formatMoney(objItem.decNetPay)} (${
                  objItem.decChangePercent !== null ? `${Number(objItem.decChangePercent) > 0 ? "+" : ""}${objItem.decChangePercent}%` : t("pre_lock_new_pay", "was zero")
                }) [${objItem.decPreviousPaidDays ?? "—"} → ${objItem.decPaidDays ?? "—"}]`,
              }))}
              intTotal={objReview.intNetPayChangeCount}
              strTestId="payroll.run-detail.pre-lock.net-pay-changes.list"
              t={t}
            />
          </PreCheckRow>
          {objReview.intNewEmployeeCount > 0 ? (
            <PreCheckRow
              strTestId="payroll.run-detail.pre-lock.new-employees"
              strState="warning"
              strLabel={`${t("pre_lock_new_employees", "New in this run")} (${objReview.intNewEmployeeCount})`}
              strDetail={t("pre_lock_new_employees_hint", "Not paid in the previous run.")}
            >
              <CheckEmployeeList
                lstLines={objReview.lstNewEmployees.map((objItem) => ({
                  strKey: `ne-${objItem.intEmployeeID}`,
                  strText: `${employeeLabel(objItem)} – ${t("pre_lock_net", "net")} ${formatMoney(objItem.decNetPay)}`,
                }))}
                intTotal={objReview.intNewEmployeeCount}
                strTestId="payroll.run-detail.pre-lock.new-employees.list"
                t={t}
              />
            </PreCheckRow>
          ) : null}
          {objReview.intMissingEmployeeCount > 0 ? (
            <PreCheckRow
              strTestId="payroll.run-detail.pre-lock.missing-employees"
              strState="warning"
              strLabel={`${t("pre_lock_missing_employees", "Paid last time, not in this run")} (${objReview.intMissingEmployeeCount})`}
              strDetail={t("pre_lock_missing_employees_hint", "Check that each one has left or is meant to be excluded.")}
            >
              <CheckEmployeeList
                lstLines={objReview.lstMissingEmployees.map((objItem) => ({
                  strKey: `me-${objItem.intEmployeeID}`,
                  strText: `${employeeLabel(objItem)}${objItem.dtExitDate ? ` – ${t("pre_lock_exit", "exit")} ${objItem.dtExitDate}` : ` – ${t("pre_lock_no_exit", "no exit date")}`}`,
                  blnStrong: !objItem.dtExitDate,
                }))}
                intTotal={objReview.intMissingEmployeeCount}
                strTestId="payroll.run-detail.pre-lock.missing-employees.list"
                t={t}
              />
            </PreCheckRow>
          ) : null}
        </>
      ) : (
        <PreCheckRow
          strTestId="payroll.run-detail.pre-lock.no-previous"
          strState="ok"
          strLabel={t("pre_lock_no_previous", "No previous run to compare")}
          strDetail={t("pre_lock_no_previous_hint", "There is no earlier processed run of this payroll.")}
        />
      )}
    </Box>
  );
}
