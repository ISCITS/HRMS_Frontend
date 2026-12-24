"use client";

/**
 * TDS carry-forward check, shown when Validate is clicked in a month whose TDS mode is Carry
 * Forward (client point 6.1). Lists each employee's last finalized TDS and the figure this month
 * will use; the figures can be changed here. "Confirm & Continue" saves them (Payroll Input TDS
 * lines, audited) and carries on to the normal Validate confirmation.
 */

import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useMemo, useState } from "react";

import {
  STR_RUN_INK,
  STR_RUN_MUTED,
  objOutlineButtonSx,
  objPrimaryButtonSx,
} from "@/features/payroll/components/PayrollRunWorkspaceCards";
import { tdsService, type TdsCarryForwardReview } from "@/features/payroll/services/tdsService";

type Translate = (strKey: string, strFallback: string) => string;

function formatAmount(strValue: string | null | undefined) {
  if (strValue === null || strValue === undefined || strValue === "") return "-";
  const decValue = Number(strValue);
  return Number.isFinite(decValue)
    ? new Intl.NumberFormat("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(decValue)
    : strValue;
}

export function TdsCarryForwardDialog({
  strRunID,
  objReview,
  onCancel,
  onConfirmed,
  t,
}: {
  strRunID: string;
  /** null = closed. */
  objReview: TdsCarryForwardReview | null;
  onCancel: () => void;
  /** Called after the figures are saved (or when nothing could be saved because the run is read-only). */
  onConfirmed: () => void;
  t: Translate;
}) {
  const [dicEdits, setDicEdits] = useState<Record<number, string>>({});
  const [strSearch, setStrSearch] = useState("");
  const [blnSaving, setBlnSaving] = useState(false);
  const [strError, setStrError] = useState("");

  const lstRows = objReview?.lstRows ?? [];
  const lstVisible = useMemo(() => {
    const strNeedle = strSearch.trim().toLowerCase();
    if (!strNeedle) return lstRows;
    return lstRows.filter(
      (objRow) =>
        objRow.strEmployeeCode.toLowerCase().includes(strNeedle) || objRow.strEmployeeName.toLowerCase().includes(strNeedle)
    );
  }, [lstRows, strSearch]);

  const figureOf = (intEmployeeID: number, strDefault: string) => dicEdits[intEmployeeID] ?? strDefault;
  const lstInvalid = lstRows.filter((objRow) => {
    const strValue = figureOf(objRow.intEmployeeID, objRow.decThisMonthTds).trim();
    const decValue = Number(strValue);
    return strValue === "" || !Number.isFinite(decValue) || decValue < 0;
  });
  const intChanged = lstRows.filter(
    (objRow) => Number(figureOf(objRow.intEmployeeID, objRow.decThisMonthTds)) !== Number(objRow.decLastTds ?? 0)
  ).length;
  const decTotal = lstRows.reduce((decSum, objRow) => decSum + (Number(figureOf(objRow.intEmployeeID, objRow.decThisMonthTds)) || 0), 0);
  const blnEditable = Boolean(objReview?.blnEditable);

  function reset() {
    setDicEdits({});
    setStrSearch("");
    setStrError("");
    setBlnSaving(false);
  }

  async function confirm() {
    if (!objReview) return;
    if (!blnEditable) {
      onConfirmed();
      return;
    }
    if (lstInvalid.length) {
      setStrError(t("tds_cf_invalid", "Enter a TDS of zero or more for every employee."));
      return;
    }
    setBlnSaving(true);
    setStrError("");
    try {
      const objResult = await tdsService.confirmCarryForward(
        strRunID,
        lstRows
          .filter((objRow) => !objRow.blnInputLocked)
          .map((objRow) => ({
            intEmployeeID: objRow.intEmployeeID,
            decTdsAmount: Number(figureOf(objRow.intEmployeeID, objRow.decThisMonthTds)),
          }))
      );
      if (objResult.intSkipped > 0) {
        setStrError(
          `${t("tds_cf_skipped", "Not saved for")} ${objResult.intSkipped}: ${objResult.lstFailures
            .map((objFailure) => `${objFailure.strEmployeeCode ?? objFailure.intEmployeeID ?? ""} (${objFailure.strError ?? ""})`)
            .slice(0, 5)
            .join(", ")}`
        );
        setBlnSaving(false);
        return;
      }
      onConfirmed();
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : t("tds_cf_save_failed", "Unable to save the carried-forward TDS."));
    } finally {
      setBlnSaving(false);
    }
  }

  return (
    <Dialog
      open={Boolean(objReview)}
      onClose={() => !blnSaving && onCancel()}
      maxWidth="md"
      fullWidth
      data-testid="payroll.run-detail.tds-carry-forward.dialog"
      TransitionProps={{ onEnter: reset }}
    >
      <DialogTitle sx={{ color: STR_RUN_INK, fontWeight: 800, display: "flex", alignItems: "center", gap: 1 }}>
        <WarningAmberRoundedIcon sx={{ color: "#b54708" }} />
        {t("tds_cf_title", "TDS Carry Forward")}
        {objReview?.strPayrollMonth ? ` - ${objReview.strPayrollMonth}` : ""}
      </DialogTitle>
      <DialogContent dividers>
        <Typography sx={{ color: STR_RUN_INK, fontSize: "0.92rem", mb: 1 }}>
          {t(
            "tds_cf_message",
            "TDS for this month is carried forward: each employee's TDS is the TDS of their last finalized payroll. Confirm these figures or change them before validating."
          )}
        </Typography>
        {objReview && objReview.intNoHistoryCount > 0 ? (
          <Alert severity="warning" sx={{ mb: 1 }}>
            {objReview.intNoHistoryCount} {t("tds_cf_no_history", "employee(s) have no finalized TDS before this month and get 0 unless you enter a figure.")}
          </Alert>
        ) : null}
        {!blnEditable && objReview?.strNotEditableReason ? (
          <Alert severity="info" sx={{ mb: 1 }}>{objReview.strNotEditableReason}</Alert>
        ) : null}
        {strError ? <Alert severity="error" sx={{ mb: 1 }} onClose={() => setStrError("")}>{strError}</Alert> : null}

        <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 1 }}>
          <TextField
            size="small"
            placeholder={t("tds_cf_search", "Search employee")}
            value={strSearch}
            onChange={(objEvent) => setStrSearch(objEvent.target.value)}
            inputProps={{ "data-testid": "payroll.run-detail.tds-carry-forward.search.input" }}
          />
          <Typography sx={{ color: STR_RUN_MUTED, fontSize: "0.86rem", ml: "auto" }}>
            {lstRows.length} {t("tds_cf_employees", "employees")} · {intChanged} {t("tds_cf_changed", "changed")} ·{" "}
            {t("tds_cf_total", "Total TDS")} {formatAmount(String(decTotal))}
          </Typography>
        </Box>

        <TableContainer sx={{ maxHeight: 420 }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>{t("employee_code", "Employee Code")}</TableCell>
                <TableCell>{t("employee_name", "Employee Name")}</TableCell>
                <TableCell>{t("tds_cf_last_month", "Last finalized")}</TableCell>
                <TableCell align="right">{t("tds_cf_last_tds", "Last TDS")}</TableCell>
                <TableCell align="right" sx={{ width: 160 }}>{t("tds_cf_this_month", "TDS this month")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {lstVisible.map((objRow) => {
                const strValue = figureOf(objRow.intEmployeeID, objRow.decThisMonthTds);
                const blnDiffers = Number(strValue) !== Number(objRow.decLastTds ?? 0);
                return (
                  <TableRow key={objRow.intEmployeeID} hover>
                    <TableCell>{objRow.strEmployeeCode}</TableCell>
                    <TableCell>{objRow.strEmployeeName}</TableCell>
                    <TableCell sx={{ color: objRow.blnNoHistory ? "#b54708" : undefined }}>
                      {objRow.blnNoHistory ? t("tds_cf_none", "None") : objRow.strLastMonth}
                    </TableCell>
                    <TableCell align="right">{formatAmount(objRow.decLastTds)}</TableCell>
                    <TableCell align="right">
                      <TextField
                        size="small"
                        type="number"
                        value={strValue}
                        disabled={!blnEditable || objRow.blnInputLocked || blnSaving}
                        onChange={(objEvent) => setDicEdits((dicPrev) => ({ ...dicPrev, [objRow.intEmployeeID]: objEvent.target.value }))}
                        inputProps={{
                          min: 0,
                          step: "0.01",
                          style: { textAlign: "right" },
                          "data-testid": `payroll.run-detail.tds-carry-forward.amount.${objRow.strEmployeeCode}`,
                        }}
                        sx={{ width: 140, "& input": { fontWeight: blnDiffers ? 800 : 400, color: blnDiffers ? "#94600b" : undefined } }}
                        helperText={objRow.blnInputLocked ? t("tds_cf_locked", "Input locked") : undefined}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button sx={objOutlineButtonSx} onClick={onCancel} disabled={blnSaving} data-testid="payroll.run-detail.tds-carry-forward.cancel.button">
          {t("cancel", "Cancel")}
        </Button>
        {blnEditable && Object.keys(dicEdits).length > 0 ? (
          <Button sx={objOutlineButtonSx} onClick={() => setDicEdits({})} disabled={blnSaving} data-testid="payroll.run-detail.tds-carry-forward.reset.button">
            {t("tds_cf_reset", "Undo changes")}
          </Button>
        ) : null}
        <Button sx={objPrimaryButtonSx} onClick={() => void confirm()} disabled={blnSaving} data-testid="payroll.run-detail.tds-carry-forward.confirm.button">
          {blnSaving ? t("saving", "Saving...") : blnEditable ? t("tds_cf_confirm", "Confirm & Continue") : t("continue", "Continue")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
