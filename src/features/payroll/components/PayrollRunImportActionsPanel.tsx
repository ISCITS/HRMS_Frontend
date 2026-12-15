"use client";

import UploadFileIcon from "@mui/icons-material/UploadFile";
import { Box, Button, Tooltip, Typography } from "@mui/material";
import { useCallback, useEffect, useState } from "react";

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

function canImportArrears(dicPermissions: PayrollRunPermissions | null, blnCanReprocess: boolean, strRunTypeCode: string) {
  return Boolean(dicPermissions?.import_arrears) && blnCanReprocess && strRunTypeCode !== "VARIABLE_PAY";
}

/** Whether the Imports section has anything to offer this user on this run. */
export function hasAnyRunImportPermission(
  dicPermissions: PayrollRunPermissions | null,
  blnCanReprocess: boolean,
  strRunTypeCode: string
): boolean {
  return Boolean(
    dicPermissions?.import_payable_days ||
      dicPermissions?.import_tds ||
      dicPermissions?.import_loans ||
      canImportArrears(dicPermissions, blnCanReprocess, strRunTypeCode)
  );
}

/**
 * Payroll run > Run Summary > Imports: Payable Days, TDS, Loans, Arrears into this run. Each
 * import accepts only the run's employees (for an entity run, the entity's employees); the data
 * shows on its own list screen. A button appears only with its right; when the run cannot take
 * the import (locked, finalized, ...) it is disabled with the reason on hover.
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
  const blnArrears = canImportArrears(dicPermissions, blnCanReprocess, objRun.strRunTypeCode);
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

  const strNotLoaded = t("imports_status_unavailable", "Import status could not be loaded.");
  function disabledReason(objStatus: { blnImportEnabled?: boolean } | null, strReason: string | null | undefined) {
    if (!objStatus) return blnLoading ? null : strNotLoaded;
    return objStatus.blnImportEnabled === false ? strReason || t("imports_not_available", "Not available for this run.") : null;
  }

  const lstButtons: Array<{ strKey: ImportKey; blnShow: boolean; strLabel: string; strDisabledReason: string | null }> = [
    {
      strKey: "payableDays",
      blnShow: blnPayableDays,
      strLabel: t("payable_days_import_button", "Import Payable Days"),
      strDisabledReason: disabledReason(objPayableDaysStatus, objPayableDaysStatus?.strImportDisabledReason),
    },
    {
      strKey: "tds",
      blnShow: blnTds,
      strLabel: t("tds_import_button", "Import TDS"),
      strDisabledReason: disabledReason(objTdsStatus, objTdsStatus?.strImportDisabledReason),
    },
    {
      strKey: "loans",
      blnShow: blnLoans,
      strLabel: t("loan_advance_import_title", "Import Loans"),
      strDisabledReason: disabledReason(objLoanStatus, objLoanStatus?.strImportDisabledReason),
    },
    {
      strKey: "arrears",
      blnShow: blnArrears,
      strLabel: t("arrears_import_button", "Import Arrears"),
      strDisabledReason: disabledReason(objArrearStatus, objArrearStatus?.strDisabledReason),
    },
  ];

  return (
    <Box data-testid="payroll.run-detail.imports" sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1 }}>
      <Typography sx={{ color: "#0f172a", fontSize: "1rem", fontWeight: 900, mr: 1 }}>{t("imports_title", "Imports")}</Typography>
      {lstButtons
        .filter((objButton) => objButton.blnShow)
        .map((objButton) => (
          <Tooltip key={objButton.strKey} title={objButton.strDisabledReason ?? ""}>
            <span>
              <Button
                size="small"
                className="app-btn app-btn-outline"
                startIcon={<UploadFileIcon />}
                disabled={blnLoading || Boolean(objButton.strDisabledReason)}
                onClick={() => setStrOpenImport(objButton.strKey)}
                controlId={`payroll.run-detail.imports.${objButton.strKey}.button`}
              >
                {objButton.strLabel}
              </Button>
            </span>
          </Tooltip>
        ))}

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
