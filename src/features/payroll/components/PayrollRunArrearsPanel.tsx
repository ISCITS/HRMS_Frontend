"use client";

import DownloadIcon from "@mui/icons-material/Download";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useState } from "react";

import PageNotices from "@/Common/components/PageNotices";
import { createApiRequestError } from "@/Common/utils/apiErrorHandler";
import { DottedLoader } from "@/components/shared/BlockingLoader";
import { payrollRunService } from "@/features/payroll/services/payrollRunService";
import type { ArrearLineRecord, RunArrearEmployeeRecord, RunArrearsRecord } from "@/features/payroll/types";
import { getArrearTabSummary, getArrearTotals, isArrearPreview, isRunFinalizedForArrears } from "@/features/payroll/utils/runArrearsTab";
import { useActionRights } from "@/features/security/hooks/useActionRights";
import { formatPayrollMonth } from "@/lib/payrollMonth";

const ARREAR_HOLD_RIGHT = "payroll_arrear_hold";
const ARREAR_REGISTER_RIGHT = "report_arrear_register";

type Props = {
  strRunID: string;
  strRunStatus: string;
  strRunLabel: string;
  /** Hold, Release and Import reprocess the employee straight after, so they need that right too. */
  blnCanReprocess: boolean;
  /** "Mark arrears reviewed" belongs to the Finalize right. */
  blnCanReview: boolean;
  /** Reprocess one employee after Hold / Release (the run screen's own reprocess). */
  onReprocessEmployee: (intEmployeeID: number, strReason: string) => Promise<void>;
  onMessage: (strMessage: string, strSeverity: "success" | "error") => void;
  /** Reports the employee count and whether "Mark arrears reviewed" is still pending (tab badge). */
  onSummaryChange?: (dicSummary: { intEmployeeCount: number; blnReviewPending: boolean }) => void;
};

function money(decValue: number | null | undefined): string {
  return Number(decValue || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function monthLabel(strIsoDate: string): string {
  return formatPayrollMonth(strIsoDate);
}

/**
 * Arrears of this run (arrear automation): summary, employees with arrears, month x component
 * detail and Hold / Release. Shown on the run's "Review Arrears" tab; says so when there are none.
 */
export default function PayrollRunArrearsPanel({ strRunID, strRunStatus, blnCanReprocess, blnCanReview, onReprocessEmployee, onMessage, onSummaryChange }: Props) {
  const { canDo } = useActionRights();
  const blnCanHold = canDo("payroll_runs", ARREAR_HOLD_RIGHT) && blnCanReprocess;
  const blnCanRegister = canDo("salary_register", ARREAR_REGISTER_RIGHT);

  async function downloadRegister() {
    try {
      await payrollRunService.downloadArrearRegister(strRunID);
    } catch (objError) {
      onMessage((await createApiRequestError(objError)).message, "error");
    }
  }
  const [objData, setObjData] = useState<RunArrearsRecord | null>(null);
  const [blnLoading, setBlnLoading] = useState(true);
  const [objDetailEmployee, setObjDetailEmployee] = useState<RunArrearEmployeeRecord | null>(null);
  const [lstDetailLines, setLstDetailLines] = useState<ArrearLineRecord[]>([]);
  const [blnBusy, setBlnBusy] = useState(false);
  const blnFinalized = isRunFinalizedForArrears(strRunStatus);

  const load = useCallback(async () => {
    try {
      setObjData(await payrollRunService.getRunArrears(strRunID));
    } catch (objError) {
      onMessage((await createApiRequestError(objError)).message, "error");
    } finally {
      setBlnLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strRunID]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    onSummaryChange?.(getArrearTabSummary(objData, blnFinalized));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [objData, blnFinalized]);

  async function openDetail(objEmployee: RunArrearEmployeeRecord) {
    setObjDetailEmployee(objEmployee);
    setLstDetailLines([]);
    try {
      setLstDetailLines(await payrollRunService.getEmployeeArrearLines(strRunID, objEmployee.intEmployeeID));
    } catch (objError) {
      onMessage((await createApiRequestError(objError)).message, "error");
    }
  }

  async function toggleHold(objEmployee: RunArrearEmployeeRecord) {
    setBlnBusy(true);
    try {
      const blnHold = !objEmployee.blnHeld;
      await payrollRunService.setEmployeeArrearHold(strRunID, objEmployee.intEmployeeID, blnHold);
      await onReprocessEmployee(
        objEmployee.intEmployeeID,
        blnHold ? "Arrear held to a later run." : "Held arrear released.",
      );
      onMessage(blnHold ? `Arrear of ${objEmployee.strEmployeeCode} held; it will be checked again next run.` : `Arrear of ${objEmployee.strEmployeeCode} released.`, "success");
      await load();
    } catch (objError) {
      onMessage((await createApiRequestError(objError)).message, "error");
    } finally {
      setBlnBusy(false);
    }
  }

  async function acknowledge() {
    setBlnBusy(true);
    try {
      await payrollRunService.acknowledgeRunArrears(strRunID);
      onMessage("Arrears marked as reviewed. The run can now be finalized.", "success");
      await load();
    } catch (objError) {
      onMessage((await createApiRequestError(objError)).message, "error");
    } finally {
      setBlnBusy(false);
    }
  }

  const objTitle = (strRight: string) => (
    <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1, justifyContent: "space-between", mb: 1.25 }}>
      <Typography sx={{ color: "#0f2747", fontSize: "1.15rem", fontWeight: 800 }}>Review Arrears</Typography>
      <Typography sx={{ color: "#5b6b82", fontSize: "0.92rem" }}>{strRight}</Typography>
    </Box>
  );
  if (blnLoading) {
    return <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}><DottedLoader /></Box>;
  }
  // Arrears are calculated automatically by the arrear engine; there is no routine import here.
  if (!objData?.blnAvailable || (!objData.lstEmployees.length && !(objData.dicSummary?.lstFailures?.length))) {
    return (
      <Box sx={{ backgroundColor: "#fff", border: "1px solid #dce4ef", borderRadius: "12px", p: 2 }} data-testid="payroll.run-detail.arrears.empty">
        {objTitle("0 arrear entries")}
        <Typography sx={{ color: "#5b6b82", fontSize: "0.92rem" }}>No arrears in this run.</Typography>
      </Box>
    );
  }
  // Imported arrears are paid even while automatic arrears are in preview.
  const blnPreview = isArrearPreview(objData);
  const objSummary = objData.dicSummary;
  const { decArrearTotal: decTotal, decRecoveryTotal: decRecovery } = getArrearTotals(objData);
  const blnShowEsi = objData.lstEmployees.some((objEmployee) => Number(objEmployee.decEsiEmployee || 0) !== 0);
  const objHeadSx = { backgroundColor: "#eaf0f8", color: "#0f2747", fontWeight: 800, borderBottom: "none" };

  return (
    <Box
      sx={{ border: "1px solid #dce4ef", borderRadius: "12px", p: 2, backgroundColor: "#fff" }}
      data-testid="payroll.run-detail.arrears"
    >
      {objTitle(`${objData.lstEmployees.length} arrear ${objData.lstEmployees.length === 1 ? "entry" : "entries"}`)}
      <Stack direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ md: "center" }} justifyContent="space-between">
        <Stack direction="row" spacing={1} alignItems="center">
          <Chip size="small" color={blnPreview ? "default" : "primary"} label={blnPreview ? "Preview - not paid" : "Paid in this run"} />
          <PageNotices
            blnSmall
            strControlId="payroll.run-detail.arrears.notices"
            lstNotices={[
              objSummary?.lstFailures?.length
                ? {
                    strKey: "arrear-failures",
                    strSeverity: "warning",
                    objMessage: `Arrears could not be calculated for ${objSummary.lstFailures.map((objItem) => objItem.strEmployeeCode).join(", ")}. Their regular salary is not affected; see the validation results.`,
                    blnToast: false,
                  }
                : null,
            ]}
          />
        </Stack>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography sx={{ color: "#48638d", fontSize: "0.85rem" }}>
            Arrears {money(decTotal)}
            {decRecovery ? ` - recoveries ${money(decRecovery)}` : ""}
          </Typography>
          {blnCanRegister ? (
            <Button size="small" className="app-btn app-btn-outline" startIcon={<DownloadIcon />} onClick={() => void downloadRegister()} controlId="payroll.run-detail.arrears.register.button">
              Arrear Register
            </Button>
          ) : null}
        </Stack>
      </Stack>
      {blnPreview ? (
        <Typography sx={{ color: "#60749b", fontSize: "0.75rem", mt: 0.5 }}>
          Calculated for checking only. Net pay, TDS, PF, ESI, payslips and registers do not include these amounts.
        </Typography>
      ) : null}
      {objData.blnRequiresReviewAck && !blnPreview && !blnFinalized ? (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
          {objData.blnReviewAcknowledged ? (
            <Chip size="small" color="success" icon={<TaskAltRoundedIcon />} label="Arrears reviewed" />
          ) : (
            <Button size="small" className="app-btn app-btn-primary" startIcon={<TaskAltRoundedIcon />} onClick={() => void acknowledge()} disabled={blnBusy || !blnCanReview} controlId="payroll.run-detail.arrears.review-ack.button">
              Mark arrears reviewed
            </Button>
          )}
        </Stack>
      ) : null}
      <Table size="small" sx={{ mt: 1.25, "& td": { borderColor: "#dce4ef", py: 1.25 } }}>
        <TableHead>
          <TableRow>
            <TableCell sx={{ ...objHeadSx, borderRadius: "8px 0 0 8px" }}>Employee</TableCell>
            <TableCell sx={objHeadSx}>Months</TableCell>
            <TableCell sx={objHeadSx}>Arrear</TableCell>
            <TableCell sx={objHeadSx}>Recovery</TableCell>
            <TableCell sx={objHeadSx}>PF on arrears</TableCell>
            {blnShowEsi ? <TableCell sx={objHeadSx}>ESI on arrears</TableCell> : null}
            <TableCell sx={objHeadSx}>Status</TableCell>
            <TableCell sx={{ ...objHeadSx, borderRadius: "0 8px 8px 0" }} />
          </TableRow>
        </TableHead>
        <TableBody>
          {objData.lstEmployees.map((objEmployee) => {
            const strStatus = objEmployee.blnHeld ? "Held" : objEmployee.strStatus === "PAID" ? "Paid" : objEmployee.strStatus === "PAYABLE" ? "To pay" : "Preview";
            const objTone = objEmployee.blnHeld ? { bg: "#fdf1dc", fg: "#94600b" } : strStatus === "Preview" ? { bg: "#e9edf2", fg: "#3d4c63" } : { bg: "#e6f4ea", fg: "#17703c" };
            return (
              <TableRow key={objEmployee.intEmployeeID} hover sx={{ cursor: "pointer" }} onClick={() => void openDetail(objEmployee)}>
                <TableCell>
                  <Typography component="span" title={objEmployee.strEmployeeCode} sx={{ color: "#1f5fa8", fontSize: "inherit", fontWeight: 800 }}>
                    {objEmployee.strEmployeeName || objEmployee.strEmployeeCode}
                  </Typography>
                </TableCell>
                <TableCell>{objEmployee.strPeriodLabel}</TableCell>
                <TableCell>₹{money(objEmployee.decArrearAmount)}</TableCell>
                <TableCell>₹{money(objEmployee.decRecoveryAmount)}</TableCell>
                <TableCell>₹{money(objEmployee.decPfEmployee)}</TableCell>
                {blnShowEsi ? <TableCell>₹{money(objEmployee.decEsiEmployee)}</TableCell> : null}
                <TableCell>
                  <Box component="span" sx={{ background: objTone.bg, borderRadius: "999px", color: objTone.fg, display: "inline-flex", fontSize: "0.82rem", fontWeight: 800, px: 1.25, py: 0.5, whiteSpace: "nowrap" }}>
                    {strStatus}
                  </Box>
                </TableCell>
                <TableCell onClick={(objEvent) => objEvent.stopPropagation()}>
                  {blnCanHold && !blnFinalized ? (
                    <Button
                      size="small"
                      variant="text"
                      onClick={() => void toggleHold(objEmployee)}
                      disabled={blnBusy}
                      controlId={`payroll.run-detail.arrears.${objEmployee.intEmployeeID}.hold.button`}
                      sx={{ color: "#0f2747", fontWeight: 500, minWidth: 0, textTransform: "none" }}
                    >
                      {objEmployee.blnHeld ? "Release" : "Hold"}
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <Dialog open={Boolean(objDetailEmployee)} onClose={() => setObjDetailEmployee(null)} maxWidth="lg" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>
          Arrears - {objDetailEmployee?.strEmployeeCode} {objDetailEmployee?.strEmployeeName}
        </DialogTitle>
        <DialogContent dividers>
          <Typography sx={{ color: "#60749b", fontSize: "0.78rem", mb: 1 }}>
            Arrear = correct amount - amount paid - arrear already paid, each month with that month&apos;s own paid days. PF / ESI use that month&apos;s rules.
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Month</TableCell>
                <TableCell>Item</TableCell>
                <TableCell align="right">Paid days</TableCell>
                <TableCell align="right">Old rate</TableCell>
                <TableCell align="right">New rate</TableCell>
                <TableCell align="right">Paid</TableCell>
                <TableCell align="right">Correct</TableCell>
                <TableCell align="right">Already paid</TableCell>
                <TableCell align="right">Arrear</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {lstDetailLines.map((objLine) => (
                <TableRow key={objLine.intID}>
                  <TableCell>{monthLabel(objLine.dtOriginalPayrollMonth)}</TableCell>
                  <TableCell>{objLine.strLineKind === "earning" ? objLine.strComponentName || objLine.strComponentCode : objLine.strLineKindLabel}</TableCell>
                  <TableCell align="right">{objLine.decPaidDays} / {objLine.decCalendarDays}</TableCell>
                  <TableCell align="right">{objLine.decPaidRate === null ? "" : money(objLine.decPaidRate)}</TableCell>
                  <TableCell align="right">{objLine.decCorrectRate === null ? "" : money(objLine.decCorrectRate)}</TableCell>
                  <TableCell align="right">{money(objLine.decPaidAmount)}</TableCell>
                  <TableCell align="right">{money(objLine.decCorrectAmount)}</TableCell>
                  <TableCell align="right">{objLine.decAlreadyArrearedAmount ? money(objLine.decAlreadyArrearedAmount) : ""}</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>{money(objLine.decArrearAmount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setObjDetailEmployee(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
