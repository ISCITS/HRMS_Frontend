"use client";

import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import RadioButtonUncheckedRoundedIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { Box, Button, Chip, Link, Typography } from "@mui/material";
import { type ReactNode, useCallback, useEffect, useState } from "react";

import PayrollInputPayableDaysImportDialog from "@/features/payroll/components/PayrollInputPayableDaysImportDialog";
import PayrollInputTdsImportDialog from "@/features/payroll/components/PayrollInputTdsImportDialog";
import { loanRecoveryService } from "@/features/payroll/services/loanRecoveryService";
import { payableDaysImportService, type PayableDaysImportStatus } from "@/features/payroll/services/payableDaysImportService";
import { tdsService, type TdsImportStatus } from "@/features/payroll/services/tdsService";
import type { PayrollRunDetailRecord, PayrollRunPermissions } from "@/features/payroll/types";
import {
  buildRunReportLinks,
  getRunWorkflowSteps,
  summarizeLoanRecovery,
  type LoanRecoveryStatus,
} from "@/features/payroll/utils/payrollRunWorkflow";

type Translate = (strKey: string, strFallback: string) => string;

const objCardSx = {
  background: "#fff",
  border: "1px solid #e5e7eb",
  borderRadius: "12px",
  minWidth: 0,
  p: 1.25,
};

const objTitleSx = { color: "#0f172a", fontSize: "1rem", fontWeight: 900 };
const objButtonSx = { height: 32, minHeight: 32 };

function formatDateTime(strDate: string | null | undefined) {
  if (!strDate) return "—";
  const objDate = new Date(strDate);
  if (Number.isNaN(objDate.getTime())) return strDate;
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(objDate);
}

function StatusChip({ strLabel, strTone }: { strLabel: string; strTone: "green" | "amber" | "slate" }) {
  const dicTone = {
    green: { bg: "#ecfdf5", fg: "#15803d", bd: "#bbf7d0" },
    amber: { bg: "#fff7ed", fg: "#c2410c", bd: "#fed7aa" },
    slate: { bg: "#f8fafc", fg: "#475569", bd: "#e2e8f0" },
  }[strTone];
  return <Chip size="small" label={strLabel} sx={{ background: dicTone.bg, border: `1px solid ${dicTone.bd}`, color: dicTone.fg, fontWeight: 800, height: 24 }} />;
}

/** Five steps, not clickable: where the run is in Prepare inputs > Validate > Process > Review & lock > Finalize. */
export function RunStepIndicator({ objRun, t }: { objRun: PayrollRunDetailRecord; t: Translate }) {
  const lstSteps = getRunWorkflowSteps(objRun);
  return (
    <Box component="ol" aria-label={t("workflow_steps", "Payroll run steps")} data-testid="payroll.run-detail.steps"
      sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 0.5, listStyle: "none", m: 0, p: 0 }}>
      {lstSteps.map((objStep, intIndex) => {
        const blnDone = objStep.strState === "done";
        const blnCurrent = objStep.strState === "current";
        return (
          <Box component="li" key={objStep.strKey} aria-current={blnCurrent ? "step" : undefined} sx={{ alignItems: "center", display: "flex", gap: 0.5 }}>
            {intIndex > 0 ? <Box sx={{ background: blnDone || blnCurrent ? "#93c5fd" : "#e2e8f0", height: 2, width: 18 }} /> : null}
            <Box sx={{
              alignItems: "center",
              background: blnCurrent ? "#eff6ff" : "transparent",
              border: blnCurrent ? "1px solid #93c5fd" : "1px solid transparent",
              borderRadius: "999px",
              color: blnDone ? "#15803d" : blnCurrent ? "#1d4ed8" : "#94a3b8",
              display: "flex",
              fontSize: "0.8rem",
              fontWeight: blnCurrent ? 900 : 700,
              gap: 0.5,
              px: 1,
              py: 0.3,
              whiteSpace: "nowrap",
            }}>
              {blnDone ? <CheckCircleRoundedIcon sx={{ fontSize: 16 }} /> : <RadioButtonUncheckedRoundedIcon sx={{ fontSize: 14 }} />}
              {t(`step_${objStep.strKey}`, objStep.strLabel)}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

const LST_READINESS_ITEMS: Array<[string, string]> = [
  ["readiness_joiners", "New joiners added with salary structure"],
  ["readiness_separations", "Separations and F&F updated"],
  ["readiness_revisions", "Salary revisions entered"],
  ["readiness_loans", "New loans and advances approved"],
  ["readiness_other", "Other employee master changes saved"],
];

/** Data Collection & Readiness: HR confirms the month's master updates are done. Shown only - it never blocks Validate or Process. */
export function RunReadinessCard({
  objRun,
  blnCanConfirm,
  blnBusy,
  onConfirm,
  t,
}: {
  objRun: PayrollRunDetailRecord;
  blnCanConfirm: boolean;
  blnBusy: boolean;
  onConfirm: () => void;
  t: Translate;
}) {
  const blnConfirmed = Boolean(objRun.dtDataReadinessConfirmedOn);
  return (
    <Box sx={objCardSx} data-testid="payroll.run-detail.readiness">
      <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1, justifyContent: "space-between", mb: 1 }}>
        <Box sx={{ alignItems: "center", display: "flex", gap: 1 }}>
          <Typography sx={objTitleSx}>{t("readiness_title", "Data Collection & Readiness")}</Typography>
          <StatusChip strLabel={blnConfirmed ? t("readiness_confirmed", "Confirmed") : t("readiness_pending", "Pending")} strTone={blnConfirmed ? "green" : "amber"} />
        </Box>
        {blnCanConfirm ? (
          <Button className="app-btn app-btn-outline" size="small" sx={objButtonSx} disabled={blnBusy} onClick={onConfirm}
            data-testid="payroll.run-detail.readiness.confirm.button">
            {blnConfirmed ? t("readiness_confirm_again", "Confirm Again") : t("readiness_confirm", "Confirm Data Readiness")}
          </Button>
        ) : null}
      </Box>
      <Box component="ul" sx={{ color: "#334155", display: "grid", fontSize: "0.84rem", gap: 0.4, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" }, m: 0, pl: 2.25 }}>
        {LST_READINESS_ITEMS.map(([strKey, strFallback]) => (
          <li key={strKey}>{t(strKey, strFallback)}</li>
        ))}
      </Box>
      {blnConfirmed ? (
        <Typography sx={{ color: "#64748b", fontSize: "0.78rem", mt: 0.75 }}>
          {t("readiness_confirmed_by", "Confirmed by")} {objRun.strDataReadinessConfirmedBy || "—"} · {formatDateTime(objRun.dtDataReadinessConfirmedOn)}
        </Typography>
      ) : null}
    </Box>
  );
}

function InputRow({ strLabel, objStatus, objDetail, children }: { strLabel: string; objStatus: ReactNode; objDetail?: ReactNode; children?: ReactNode }) {
  return (
    <Box sx={{ alignItems: "center", borderTop: "1px solid #EEF2F7", display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", md: "200px minmax(0, 1fr) auto" }, py: 0.9 }}>
      <Typography sx={{ color: "#0f172a", fontSize: "0.86rem", fontWeight: 800 }}>{strLabel}</Typography>
      <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1, minWidth: 0 }}>
        {objStatus}
        {objDetail ? <Typography component="span" sx={{ color: "#64748b", fontSize: "0.78rem" }}>{objDetail}</Typography> : null}
      </Box>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, justifyContent: { md: "flex-end" } }}>{children}</Box>
    </Box>
  );
}

/**
 * Payroll Inputs card (Draft / Validated runs): payable days, TDS, loan instalment recovery. Each
 * import accepts only this run's employees; loans are created on Loans & Advances and only their
 * instalments are posted to the run from Loan Recovery.
 */
export function RunInputsCard({
  objRun,
  dicPermissions,
  blnCanEdit,
  blnBusy,
  onFetchAttendance,
  onOpenAttendanceInputs,
  onViewPayrollInputs,
  onOpenLoanRecovery,
  onImported,
  onError,
  t,
}: {
  objRun: PayrollRunDetailRecord;
  dicPermissions: PayrollRunPermissions | null;
  blnCanEdit: boolean;
  blnBusy: boolean;
  onFetchAttendance: () => void;
  onOpenAttendanceInputs: () => void;
  onViewPayrollInputs: () => void;
  onOpenLoanRecovery: () => void;
  onImported: (strMessage: string) => void;
  onError: (strMessage: string) => void;
  t: Translate;
}) {
  const blnPayableDaysImport = Boolean(dicPermissions?.import_payable_days);
  const blnTdsImport = Boolean(dicPermissions?.import_tds);
  const strRunLabel = objRun.strRunName || objRun.strRunCode || "";
  const [objPayableDays, setObjPayableDays] = useState<PayableDaysImportStatus | null>(null);
  const [objTds, setObjTds] = useState<TdsImportStatus | null>(null);
  const [objLoans, setObjLoans] = useState<LoanRecoveryStatus | null>(null);
  const [blnLoansUnavailable, setBlnLoansUnavailable] = useState(false);
  const [strOpenImport, setStrOpenImport] = useState<"payableDays" | "tds" | null>(null);

  const loadStatuses = useCallback(async () => {
    const lstErrors: string[] = [];
    await Promise.all([
      payableDaysImportService.getImportStatus(objRun.intID).then(setObjPayableDays).catch((objError: unknown) => {
        setObjPayableDays(null);
        if (blnPayableDaysImport) lstErrors.push(objError instanceof Error ? objError.message : String(objError));
      }),
      tdsService.getImportStatus(objRun.intID).then(setObjTds).catch(() => setObjTds(null)),
      loanRecoveryService
        .listEligible(objRun.strRecordUUID)
        .then((objResult) => {
          setObjLoans(summarizeLoanRecovery(objResult.lstRows ?? []));
          setBlnLoansUnavailable(false);
        })
        .catch(() => {
          setObjLoans(null);
          setBlnLoansUnavailable(true);
        }),
    ]);
    if (lstErrors.length) onError(lstErrors[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [objRun.intID, objRun.strRecordUUID, blnPayableDaysImport]);

  useEffect(() => {
    void loadStatuses();
  }, [loadStatuses, objRun.dtLastModifiedOn]);

  function finishImport(strMessage: string) {
    setStrOpenImport(null);
    onImported(strMessage);
    void loadStatuses();
  }

  const intImportedDays = objPayableDays?.intEmployeesWithImportedDays ?? 0;
  const blnManualTds = objTds?.strTdsMode === "CLIENT_PROVIDED";

  return (
    <Box sx={objCardSx} data-testid="payroll.run-detail.inputs">
      <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1, justifyContent: "space-between", mb: 0.5 }}>
        <Typography sx={objTitleSx}>{t("payroll_inputs_title", "Payroll Inputs")}</Typography>
        <Link component="button" type="button" underline="hover" onClick={onViewPayrollInputs} sx={{ fontSize: "0.84rem", fontWeight: 800 }}
          data-testid="payroll.run-detail.inputs.view-payroll-inputs.link">
          {t("view_payroll_inputs", "View Payroll Inputs")}
        </Link>
      </Box>

      <InputRow
        strLabel={t("input_payable_days", "Payable Days")}
        objStatus={
          intImportedDays > 0
            ? <StatusChip strLabel={t("payable_days_imported", "Imported")} strTone="green" />
            : <StatusChip strLabel={t("payable_days_from_attendance", "From attendance")} strTone="slate" />
        }
        objDetail={
          intImportedDays > 0
            ? `${intImportedDays} ${t("employees_lower", "employee(s)")} · ${formatDateTime(objPayableDays?.dtLastImportedOn)}`
            : undefined
        }
      >
        {blnCanEdit ? (
          <Button className="app-btn app-btn-outline" size="small" sx={objButtonSx} disabled={blnBusy} onClick={onFetchAttendance}
            data-testid="payroll.run-detail.inputs.fetch-attendance.button">
            {t("fetch_from_attendance", "Fetch from Attendance")}
          </Button>
        ) : null}
        <Button className="app-btn app-btn-outline" size="small" sx={objButtonSx} onClick={onOpenAttendanceInputs}
          data-testid="payroll.run-detail.inputs.attendance-inputs.button">
          {t("attendance_inputs", "Attendance Inputs")}
        </Button>
        {blnPayableDaysImport ? (
          <Button className="app-btn app-btn-outline" size="small" sx={objButtonSx} startIcon={<UploadFileIcon />}
            disabled={blnBusy || !objPayableDays || objPayableDays.blnImportEnabled === false}
            title={objPayableDays?.blnImportEnabled === false ? objPayableDays.strImportDisabledReason ?? "" : ""}
            onClick={() => setStrOpenImport("payableDays")} data-testid="payroll.run-detail.inputs.import-payable-days.button">
            {t("payable_days_import_button", "Import Payable Days")}
          </Button>
        ) : null}
      </InputRow>

      <InputRow
        strLabel={t("input_tds", "TDS")}
        objStatus={objTds ? <StatusChip strLabel={blnManualTds ? t("tds_mode_manual", "Manual") : t("tds_mode_automatic", "Automatic")} strTone="slate" /> : <Typography component="span" sx={{ color: "#94a3b8" }}>—</Typography>}
        objDetail={blnManualTds ? `${objTds?.intEmployeesWithClientTds ?? 0} ${t("employees_with_tds", "employee(s) with imported TDS")}` : undefined}
      >
        {blnTdsImport && blnManualTds ? (
          <Button className="app-btn app-btn-outline" size="small" sx={objButtonSx} startIcon={<UploadFileIcon />}
            disabled={blnBusy || objTds?.blnImportEnabled === false}
            title={objTds?.blnImportEnabled === false ? objTds.strImportDisabledReason ?? "" : ""}
            onClick={() => setStrOpenImport("tds")} data-testid="payroll.run-detail.inputs.import-tds.button">
            {t("tds_import_button", "Import TDS")}
          </Button>
        ) : null}
      </InputRow>

      <InputRow
        strLabel={t("input_loan_recovery", "Loan Instalment Recovery")}
        objStatus={
          blnLoansUnavailable || !objLoans
            ? <Typography component="span" sx={{ color: "#94a3b8" }}>—</Typography>
            : objLoans.strState === "none"
              ? <StatusChip strLabel={t("loan_recovery_none", "No dues")} strTone="slate" />
              : objLoans.strState === "posted"
                ? <StatusChip strLabel={t("loan_recovery_posted", "Posted")} strTone="green" />
                : <StatusChip strLabel={t("loan_recovery_pending", "Pending")} strTone="amber" />
        }
        objDetail={objLoans && objLoans.strState !== "none" ? `${objLoans.intPosted} / ${objLoans.intDue} ${t("loan_instalments_posted", "instalment(s) posted")}` : undefined}
      >
        {!blnLoansUnavailable ? (
          <Button className="app-btn app-btn-outline" size="small" sx={objButtonSx} onClick={onOpenLoanRecovery}
            data-testid="payroll.run-detail.inputs.loan-recovery.button">
            {t("post_loan_recovery", "Post Loan Recovery →")}
          </Button>
        ) : null}
      </InputRow>

      {blnPayableDaysImport && strOpenImport === "payableDays" ? (
        <PayrollInputPayableDaysImportDialog blnOpen intPayrollRunID={objRun.intID} strRunLabel={strRunLabel} objStatus={objPayableDays} t={t}
          onClose={() => setStrOpenImport(null)} onImported={finishImport} />
      ) : null}
      {blnTdsImport && strOpenImport === "tds" ? (
        <PayrollInputTdsImportDialog blnOpen intPayrollRunID={objRun.intID} strRunLabel={strRunLabel} objStatus={objTds} t={t}
          onClose={() => setStrOpenImport(null)} onImported={finishImport} />
      ) : null}
    </Box>
  );
}

/** Verify payroll (processed) / reports (finalized): in-run tabs plus reports opened in a new tab for this run. */
export function RunVerifyLinks({
  objRun,
  blnShowArrears,
  blnShowPayslips,
  onOpenTab,
  t,
}: {
  objRun: PayrollRunDetailRecord;
  blnShowArrears: boolean;
  blnShowPayslips: boolean;
  onOpenTab: (strTab: "arrears" | "review" | "payslips") => void;
  t: Translate;
}) {
  const blnFinalized = objRun.strRunStatus === "FINALIZED";
  const lstLinks = buildRunReportLinks(objRun, blnFinalized);
  return (
    <Box sx={{ ...objCardSx, alignItems: "center", display: "flex", flexWrap: "wrap", gap: 0.75 }} data-testid="payroll.run-detail.verify">
      <Typography sx={{ ...objTitleSx, mr: 1 }}>{blnFinalized ? t("run_reports", "Reports") : t("verify_payroll", "Verify payroll")}</Typography>
      {blnShowArrears ? (
        <Button className="app-btn app-btn-outline" size="small" sx={objButtonSx} onClick={() => onOpenTab("arrears")}>{t("workflow_review_arrears", "Review Arrears")}</Button>
      ) : null}
      <Button className="app-btn app-btn-outline" size="small" sx={objButtonSx} onClick={() => onOpenTab("review")}>{t("view_results", "View Results")}</Button>
      {blnShowPayslips ? (
        <Button className="app-btn app-btn-outline" size="small" sx={objButtonSx} onClick={() => onOpenTab("payslips")}>
          {blnFinalized ? t("view_payslips", "View Payslips") : t("preview_payslips", "Preview Payslips")}
        </Button>
      ) : null}
      {lstLinks.map((objLink) => (
        <Button key={objLink.strKey} className="app-btn app-btn-outline" size="small" sx={objButtonSx} endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 15 }} />}
          component="a" href={objLink.strHref} target="_blank" rel="noopener" data-testid={`payroll.run-detail.verify.${objLink.strKey}.link`}>
          {t(`report_${objLink.strKey.replaceAll("-", "_")}`, objLink.strLabel)}
        </Button>
      ))}
    </Box>
  );
}
