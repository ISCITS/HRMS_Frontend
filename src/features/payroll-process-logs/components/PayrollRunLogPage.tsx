"use client";

import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import {
  Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Link,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography,
} from "@mui/material";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import { MasterBreadcrumbs, MasterGridSkeleton } from "@/components/master/MasterListUi";
import styles from "@/components/master/MasterScreen.module.css";
import { RunStatusPill } from "@/features/payroll/components/PayrollRunWorkspaceCards";
import { usePayrollProcessLogLabels } from "@/features/payroll-process-logs/hooks/usePayrollProcessLogLabels";
import { payrollProcessLogService } from "@/features/payroll-process-logs/services/payrollProcessLogService";
import type { PayrollRunLog, PayrollRunLogActivity } from "@/features/payroll-process-logs/types";
import { formatLogDateTime, formatLogDuration } from "@/features/payroll-process-logs/utils/formatLogDateTime";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { formatPayrollMonth } from "@/lib/payrollMonth";

const lstModuleCodes = ["PAYROLL_PROCESS_LOG", "PAYROLL_PROCESS_LOGS", "MASTER_PAYROLL_PROCESS_LOG"];

const dicStatusColors: Record<PayrollRunLogActivity["strStatus"], "success" | "warning" | "error" | "default"> = {
  Success: "success",
  Partial: "warning",
  Failed: "error",
  "Not completed": "default",
};

/** What was done on one payroll run, newest first: one line per action, not per employee. */
export default function PayrollRunLogPage({ strRunRecordUUID }: { strRunRecordUUID: string }) {
  const objRouter = useRouter();
  const { t } = usePayrollProcessLogLabels();
  const { blnLoading: blnRightsLoading, strError: strRightsError, canDoAny, canViewAny } = useModuleActionAccess(lstModuleCodes);
  const [objLog, setObjLog] = useState<PayrollRunLog | null>(null);
  const [blnLoaded, setBlnLoaded] = useState(false);
  const [strError, setStrError] = useState("");
  const [objFailedActivity, setObjFailedActivity] = useState<PayrollRunLogActivity | null>(null);

  const blnCanView = canViewAny();
  const blnCanExport = canDoAny("export");

  useEffect(() => {
    if (blnRightsLoading || !blnCanView) return;
    let blnActive = true;
    payrollProcessLogService
      .getRunLog(strRunRecordUUID)
      .then((objResult) => { if (blnActive) setObjLog(objResult); })
      .catch((objError) => { if (blnActive) setStrError(objError instanceof Error ? objError.message : "Unable to load the payroll run log."); })
      .finally(() => { if (blnActive) setBlnLoaded(true); });
    return () => { blnActive = false; };
  }, [blnRightsLoading, blnCanView, strRunRecordUUID]);

  const lstRows = useMemo(
    () => (objLog?.lstActivities ?? []).map((objActivity) => ({
      id: objActivity.strActivityID,
      dtStartedOn: formatLogDateTime(objActivity.dtStartedOn),
      intStartedSort: new Date(objActivity.dtStartedOn).getTime(),
      strAction: objActivity.strAction,
      strStatusText: objActivity.strStatus,
      strStatus: <Chip size="small" label={objActivity.strStatus} color={dicStatusColors[objActivity.strStatus] ?? "default"} />,
      strDetailsText: objActivity.strDetails,
      strDetails: (
        <Box>
          {objActivity.strDetails || "-"}
          {objActivity.lstFailures.length ? (
            <Link
              component="button"
              type="button"
              underline="hover"
              onClick={() => setObjFailedActivity(objActivity)}
              sx={{ fontSize: "inherit", fontWeight: 700, ml: 1, verticalAlign: "baseline" }}
              data-controlid="payroll-process-logs.run.failures.link"
            >
              {t("view_reasons", "View reasons")}
            </Link>
          ) : null}
        </Box>
      ),
      strDuration: formatLogDuration(objActivity.dtStartedOn, objActivity.dtEndedOn) || "-",
      strUserName: objActivity.strUserName || "-",
    })),
    [objLog, t],
  );

  const lstColumns: CommonTableColumn<(typeof lstRows)[number]>[] = [
    { field: "dtStartedOn", headerName: t("logged_on", "Date & Time"), width: 180, sortAccessor: (dicRow) => dicRow.intStartedSort },
    { field: "strAction", headerName: t("action", "Action"), width: 220 },
    { field: "strStatus", headerName: t("result", "Result"), width: 130, sortAccessor: (dicRow) => dicRow.strStatusText, exportAccessor: (dicRow) => dicRow.strStatusText },
    { field: "strDetails", headerName: t("details", "Details"), sortable: false, exportAccessor: (dicRow) => dicRow.strDetailsText },
    { field: "strDuration", headerName: t("time_taken", "Time Taken"), sortable: false, width: 110 },
    { field: "strUserName", headerName: t("done_by", "Done By"), width: 180 },
  ];

  const objRun = objLog?.dicRun;
  const blnBusy = blnRightsLoading || (blnCanView && !blnLoaded);

  return (
    <Box className={styles.page}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1.5, flexWrap: "wrap" }}>
        <MasterBreadcrumbs
          strSection={t("breadcrumb_section", "Payroll")}
          strTitle={t("breadcrumb_title", "Payroll Process Logs")}
          lstNotices={[
            strRightsError && !blnCanView && !blnBusy ? { strKey: "rights", strSeverity: "warning", objMessage: strRightsError } : null,
            { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
          ]}
        />
        <Button data-controlid="payroll-process-logs.view.back.button" className={styles.secondaryButton} startIcon={<ArrowBackRoundedIcon />} onClick={() => objRouter.back()}>
          {t("back", "Back")}
        </Button>
      </Box>

      {objRun ? (
        <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1.5 }} data-testid="payroll-process-logs.run.header">
          <Typography component="h1" sx={{ color: "#0f2747", fontSize: { xs: "1.2rem", md: "1.4rem" }, fontWeight: 800 }}>{objRun.strRunName}</Typography>
          <RunStatusPill strStatus={objRun.strRunStatus} blnIsLocked={objRun.blnIsLocked} t={t} />
          <Typography sx={{ color: "#64748b", fontSize: "0.9rem" }}>
            {[
              formatPayrollMonth(objRun.dtPayrollMonth),
              `${objRun.intProcessedCount} ${t("employees_processed", "employees processed")}`,
              objRun.intFailedCount ? `${objRun.intFailedCount} ${t("failed_lower", "failed")}` : "",
            ].filter(Boolean).join(" · ")}
          </Typography>
        </Box>
      ) : null}

      <Box className={styles.tableCard} sx={{ position: "relative", p: "0 !important", borderRadius: "10px !important", boxShadow: "none" }}>
        {blnBusy ? (
          <MasterGridSkeleton strControlId="payroll-process-logs.run.skeleton" intColumns={6} />
        ) : !blnCanView ? (
          <Box className={styles.emptyState}>
            <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>
              {t("access_denied", "Payroll process log access is not available for your user group.")}
            </Typography>
          </Box>
        ) : (
          <CommonTable
            columns={lstColumns}
            rows={lstRows}
            rowIdField="id"
            exportFileName={`payroll_process_log_${objRun?.strRunName ?? "run"}`}
            exportFormats={["excel"]}
            showExportOptions={blnCanExport}
            showPaginationSummary
            emptyMessage={t("empty_message", "Nothing has been done on this payroll run yet.")}
            testIdPrefix="payroll-process-logs.run"
            minTableWidth={1100}
            hideRowClickHint
            sx={{ p: 0, boxShadow: "none", background: "transparent" }}
          />
        )}
      </Box>

      <Dialog open={Boolean(objFailedActivity)} onClose={() => setObjFailedActivity(null)} fullWidth maxWidth="md">
        <DialogTitle>{objFailedActivity?.strAction}: {objFailedActivity?.intFailedCount} {t("not_completed_lower", "not completed")}</DialogTitle>
        <DialogContent>
          <TableContainer sx={{ maxHeight: 420 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>{t("employee", "Employee")}</TableCell>
                  <TableCell>{t("reason", "Reason")}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(objFailedActivity?.lstFailures ?? []).map((objFailure, intIndex) => (
                  <TableRow key={intIndex}>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>{objFailure.strEmployee || "-"}</TableCell>
                    <TableCell>{objFailure.strMessage || "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {objFailedActivity && objFailedActivity.intFailedCount > objFailedActivity.lstFailures.length ? (
            <Typography sx={{ color: "#64748b", fontSize: "0.82rem", mt: 1 }}>
              {`Showing the first ${objFailedActivity.lstFailures.length} of ${objFailedActivity.intFailedCount}.`}
            </Typography>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setObjFailedActivity(null)}>{t("close", "Close")}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
