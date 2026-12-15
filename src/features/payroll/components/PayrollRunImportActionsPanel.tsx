"use client";

import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import CurrencyRupeeRoundedIcon from "@mui/icons-material/CurrencyRupeeRounded";
import PercentRoundedIcon from "@mui/icons-material/PercentRounded";
import RequestQuoteRoundedIcon from "@mui/icons-material/RequestQuoteRounded";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { Box, Button, Chip, Tooltip, Typography } from "@mui/material";
import { type ReactNode, useCallback, useEffect, useState } from "react";

import LoanAdvanceImportDialog from "@/features/payroll/components/LoanAdvanceImportDialog";
import PayrollInputPayableDaysImportDialog from "@/features/payroll/components/PayrollInputPayableDaysImportDialog";
import PayrollInputTdsImportDialog from "@/features/payroll/components/PayrollInputTdsImportDialog";
import PayrollRunArrearImportDialog from "@/features/payroll/components/PayrollRunArrearImportDialog";
import { arrearImportService, type ArrearImportStatus } from "@/features/payroll/services/arrearImportService";
import { loanAdvanceImportService, type LoanAdvanceImportStatus } from "@/features/payroll/services/loanAdvanceImportService";
import { payableDaysImportService, type PayableDaysImportStatus } from "@/features/payroll/services/payableDaysImportService";
import { tdsService, type TdsImportStatus } from "@/features/payroll/services/tdsService";
import type { PayrollRunDetailRecord, PayrollRunPermissions } from "@/features/payroll/types";

type Translate = (strKey: string, strFallback: string) => string;

type ImportKey = "payableDays" | "tds" | "loans" | "arrears";

type Props = {
  strRunID: string;
  objRun: PayrollRunDetailRecord;
  dicPermissions: PayrollRunPermissions | null;
  /** Arrear import reprocesses the employees straight after, so it also needs the reprocess right. */
  blnCanReprocess: boolean;
  t: Translate;
  /** Reprocess the employees whose imported arrears changed (processed runs only). */
  onReprocessEmployees: (lstEmployeeIDs: number[], strReason: string) => Promise<void>;
  /** Reload the run after any import so totals, inputs and arrears show the new data. */
  onImported: (strMessage: string) => void;
  onError: (strMessage: string) => void;
};

/** Whether the Actions tab has anything to offer this user. */
export function hasAnyRunImportPermission(dicPermissions: PayrollRunPermissions | null, blnCanReprocess: boolean): boolean {
  return Boolean(
    dicPermissions?.import_payable_days ||
      dicPermissions?.import_tds ||
      dicPermissions?.import_loans ||
      (dicPermissions?.import_arrears && blnCanReprocess)
  );
}

function ImportCard({
  strControlId,
  objIcon,
  strTitle,
  strDescription,
  strLastImport,
  strDisabledReason,
  blnLoading,
  strButtonLabel,
  onOpen,
}: {
  strControlId: string;
  objIcon: ReactNode;
  strTitle: string;
  strDescription: string;
  strLastImport: string;
  strDisabledReason: string | null;
  blnLoading: boolean;
  strButtonLabel: string;
  onOpen: () => void;
}) {
  const blnDisabled = blnLoading || Boolean(strDisabledReason);
  return (
    <Box
      data-controlid={strControlId}
      sx={{
        border: "1px solid #e2e8f0",
        borderRadius: "10px",
        background: "#fff",
        display: "flex",
        flexDirection: "column",
        gap: 1,
        minWidth: 0,
        p: 1.5,
      }}
    >
      <Box sx={{ alignItems: "center", display: "flex", gap: 1 }}>
        <Box sx={{ alignItems: "center", background: "#eff6ff", borderRadius: "8px", color: "#2563eb", display: "flex", p: 0.75 }}>{objIcon}</Box>
        <Typography sx={{ color: "#0f172a", fontSize: "0.95rem", fontWeight: 800 }}>{strTitle}</Typography>
      </Box>
      <Typography sx={{ color: "#475569", fontSize: "0.8rem" }}>{strDescription}</Typography>
      {strLastImport ? <Typography sx={{ color: "#64748b", fontSize: "0.75rem" }}>{strLastImport}</Typography> : null}
      <Box sx={{ mt: "auto" }}>
        <Tooltip title={strDisabledReason ?? ""}>
          <span>
            <Button
              size="small"
              className="app-btn app-btn-outline"
              startIcon={<UploadFileIcon />}
              disabled={blnDisabled}
              onClick={onOpen}
              controlId={`${strControlId}.button`}
            >
              {strButtonLabel}
            </Button>
          </span>
        </Tooltip>
      </Box>
    </Box>
  );
}

function formatDateTime(strValue: string | null | undefined): string {
  return strValue ? new Date(strValue).toLocaleString("en-IN") : "";
}

/**
 * Payroll run > Actions: imports into this run (Payable Days, TDS, Loans, Arrears). Each import
 * accepts only the run's employees (for an entity run, the entity's employees); the imported data
 * shows on its own list screen as before. Each card appears only with its right.
 */
export default function PayrollRunImportActionsPanel({
  strRunID,
  objRun,
  dicPermissions,
  blnCanReprocess,
  t,
  onReprocessEmployees,
  onImported,
  onError,
}: Props) {
  const blnPayableDays = Boolean(dicPermissions?.import_payable_days);
  const blnTds = Boolean(dicPermissions?.import_tds);
  const blnLoans = Boolean(dicPermissions?.import_loans);
  const blnArrears = Boolean(dicPermissions?.import_arrears) && blnCanReprocess && objRun.strRunTypeCode !== "VARIABLE_PAY";
  const strRunLabel = objRun.strRunName || objRun.strRunCode || "";

  const [objPayableDaysStatus, setObjPayableDaysStatus] = useState<PayableDaysImportStatus | null>(null);
  const [objTdsStatus, setObjTdsStatus] = useState<TdsImportStatus | null>(null);
  const [objLoanStatus, setObjLoanStatus] = useState<LoanAdvanceImportStatus | null>(null);
  const [objArrearStatus, setObjArrearStatus] = useState<ArrearImportStatus | null>(null);
  const [blnLoading, setBlnLoading] = useState(true);
  const [strOpenImport, setStrOpenImport] = useState<ImportKey | null>(null);

  const loadStatuses = useCallback(async () => {
    setBlnLoading(true);
    const lstErrors: string[] = [];
    const capture = async <T,>(blnAllowed: boolean, fnLoad: () => Promise<T>, fnSet: (objValue: T | null) => void) => {
      if (!blnAllowed) {
        fnSet(null);
        return;
      }
      try {
        fnSet(await fnLoad());
      } catch (objError) {
        fnSet(null);
        lstErrors.push(objError instanceof Error ? objError.message : String(objError));
      }
    };
    await Promise.all([
      capture(blnPayableDays, () => payableDaysImportService.getImportStatus(objRun.intID), setObjPayableDaysStatus),
      capture(blnTds, () => tdsService.getImportStatus(objRun.intID), setObjTdsStatus),
      capture(blnLoans, () => loanAdvanceImportService.getStatus(strRunID), setObjLoanStatus),
      capture(blnArrears, () => arrearImportService.getStatus(strRunID), setObjArrearStatus),
    ]);
    setBlnLoading(false);
    if (lstErrors.length) {
      onError(lstErrors[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strRunID, objRun.intID, blnPayableDays, blnTds, blnLoans, blnArrears]);

  useEffect(() => {
    void loadStatuses();
  }, [loadStatuses, objRun.dtLastModifiedOn]);

  function finishImport(strMessage: string) {
    setStrOpenImport(null);
    onImported(strMessage);
    void loadStatuses();
  }

  if (!blnPayableDays && !blnTds && !blnLoans && !blnArrears) {
    return (
      <Typography sx={{ color: "#64748b", fontSize: "0.85rem", py: 1 }} data-testid="payroll.run-detail.actions.empty">
        {t("actions_no_rights", "No import is available for your user group.")}
      </Typography>
    );
  }

  const strNotLoaded = t("actions_status_unavailable", "Import status could not be loaded.");

  return (
    <Box data-testid="payroll.run-detail.actions" sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
      <Box sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1 }}>
        <Typography sx={{ color: "#0f172a", fontSize: "1rem", fontWeight: 900 }}>{t("actions_imports_title", "Imports")}</Typography>
        {objRun.strScopeType === "AllocationEntity" && objRun.strScopedAllocationEntityName ? (
          <Chip
            size="small"
            color="primary"
            variant="outlined"
            label={`${t("scope_entity", "Entity")}: ${objRun.strScopedAllocationEntityName}`}
            data-controlid="payroll.run-detail.actions.entity.chip"
          />
        ) : null}
      </Box>

      <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))", xl: "repeat(4, minmax(0, 1fr))" } }}>
        {blnPayableDays ? (
          <ImportCard
            strControlId="payroll.run-detail.actions.payable-days"
            objIcon={<CalendarMonthRoundedIcon fontSize="small" />}
            strTitle={t("payable_days_import_button", "Import Payable Days")}
            strDescription={t("actions_payable_days_help", "Client payable / LOP days for this run's employees. Shows on Payroll Input.")}
            strLastImport={
              objPayableDaysStatus?.dtLastImportedOn
                ? `${t("actions_last_import", "Last import")}: ${formatDateTime(objPayableDaysStatus.dtLastImportedOn)} · ${objPayableDaysStatus.intEmployeesWithImportedDays} ${t("actions_employees", "employee(s)")}`
                : ""
            }
            strDisabledReason={objPayableDaysStatus ? (objPayableDaysStatus.blnImportEnabled ? null : objPayableDaysStatus.strImportDisabledReason) : blnLoading ? null : strNotLoaded}
            blnLoading={blnLoading}
            strButtonLabel={t("actions_import", "Import")}
            onOpen={() => setStrOpenImport("payableDays")}
          />
        ) : null}
        {blnTds ? (
          <ImportCard
            strControlId="payroll.run-detail.actions.tds"
            objIcon={<PercentRoundedIcon fontSize="small" />}
            strTitle={t("tds_import_button", "Import TDS")}
            strDescription={
              objTdsStatus
                ? `${t("actions_tds_help", "Client TDS for this run's employees. Shows on Payroll Input.")} ${t("tds_mode", "TDS mode")}: ${objTdsStatus.strTdsModeLabel}.`
                : t("actions_tds_help", "Client TDS for this run's employees. Shows on Payroll Input.")
            }
            strLastImport={
              objTdsStatus?.objLastImport
                ? `${t("actions_last_import", "Last import")}: ${objTdsStatus.objLastImport.strFileName ?? "-"} · ${formatDateTime(objTdsStatus.objLastImport.dtImportedOn)}`
                : ""
            }
            strDisabledReason={objTdsStatus ? (objTdsStatus.blnImportEnabled ? null : objTdsStatus.strImportDisabledReason) : blnLoading ? null : strNotLoaded}
            blnLoading={blnLoading}
            strButtonLabel={t("actions_import", "Import")}
            onOpen={() => setStrOpenImport("tds")}
          />
        ) : null}
        {blnLoans ? (
          <ImportCard
            strControlId="payroll.run-detail.actions.loans"
            objIcon={<RequestQuoteRoundedIcon fontSize="small" />}
            strTitle={t("loan_advance_import_title", "Import Loans")}
            strDescription={t("actions_loans_help", "New loans for this run's employees, created as Active. Shows on Loans & Advances.")}
            strLastImport={
              objLoanStatus?.objLastImport
                ? `${t("actions_last_import", "Last import")}: ${objLoanStatus.objLastImport.strFileName ?? "-"} · ${objLoanStatus.objLastImport.intCreatedCount} ${t("loan_advance_import_loans_created", "loan(s) created")}`
                : ""
            }
            strDisabledReason={
              objLoanStatus
                ? objLoanStatus.blnImportEnabled === false
                  ? objLoanStatus.strImportDisabledReason ?? null
                  : null
                : blnLoading
                  ? null
                  : strNotLoaded
            }
            blnLoading={blnLoading}
            strButtonLabel={t("actions_import", "Import")}
            onOpen={() => setStrOpenImport("loans")}
          />
        ) : null}
        {blnArrears ? (
          <ImportCard
            strControlId="payroll.run-detail.actions.arrears"
            objIcon={<CurrencyRupeeRoundedIcon fontSize="small" />}
            strTitle={t("actions_arrears_title", "Import Arrears")}
            strDescription={t("actions_arrears_help", "Arrears for this run's employees; they are reprocessed straight after. Shows on Review Arrears.")}
            strLastImport={
              objArrearStatus?.lstBatches?.length
                ? `${t("actions_imports_done", "Imports")}: ${objArrearStatus.lstBatches.length}`
                : ""
            }
            strDisabledReason={objArrearStatus ? (objArrearStatus.blnImportEnabled ? null : objArrearStatus.strDisabledReason) : blnLoading ? null : strNotLoaded}
            blnLoading={blnLoading}
            strButtonLabel={t("actions_import", "Import")}
            onOpen={() => setStrOpenImport("arrears")}
          />
        ) : null}
      </Box>

      {blnPayableDays && strOpenImport === "payableDays" ? (
        <PayrollInputPayableDaysImportDialog
          blnOpen
          intPayrollRunID={objRun.intID}
          strRunLabel={strRunLabel}
          objStatus={objPayableDaysStatus}
          t={t}
          onClose={() => setStrOpenImport(null)}
          onImported={finishImport}
        />
      ) : null}
      {blnTds && strOpenImport === "tds" ? (
        <PayrollInputTdsImportDialog
          blnOpen
          intPayrollRunID={objRun.intID}
          strRunLabel={strRunLabel}
          objStatus={objTdsStatus}
          t={t}
          onClose={() => setStrOpenImport(null)}
          onImported={finishImport}
        />
      ) : null}
      {blnLoans && strOpenImport === "loans" ? (
        <LoanAdvanceImportDialog
          blnOpen
          strRunID={strRunID}
          objStatus={objLoanStatus}
          t={t}
          onClose={() => setStrOpenImport(null)}
          onImported={finishImport}
        />
      ) : null}
      {blnArrears ? (
        <PayrollRunArrearImportDialog
          blnOpen={strOpenImport === "arrears"}
          strRunID={strRunID}
          strRunLabel={strRunLabel}
          onClose={() => {
            setStrOpenImport(null);
            void loadStatuses();
          }}
          onImported={async (lstEmployeeIDs, strReason) => {
            await onReprocessEmployees(lstEmployeeIDs, strReason);
          }}
        />
      ) : null}
    </Box>
  );
}
