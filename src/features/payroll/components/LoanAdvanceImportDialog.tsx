"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";

import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import DownloadIcon from "@mui/icons-material/Download";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";

import BlockingLoader from "@/components/shared/BlockingLoader";
import {
  LOAN_ADVANCE_IMPORT_MAX_FILE_BYTES,
  loanAdvanceImportService,
  type LoanAdvanceImportCommitResult,
  type LoanAdvanceImportPreview,
  type LoanAdvanceImportPreviewRow,
  type LoanAdvanceImportStatus,
} from "@/features/payroll/services/loanAdvanceImportService";

type Translate = (strKey: string, strFallback: string) => string;

type Props = {
  blnOpen: boolean;
  /** Optional payroll run: only its employees are accepted. Without one (Loans & Advances list) any active employee. */
  strRunID?: string | null;
  objStatus: LoanAdvanceImportStatus | null;
  t: Translate;
  onClose: () => void;
  onImported: (strMessage: string) => void;
};

export function formatImportAmount(decValue: number | null | undefined): string {
  if (decValue === null || decValue === undefined) return "-";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(decValue);
}

export function formatImportDate(strValue: string | null | undefined): string {
  if (!strValue) return "-";
  const objDate = new Date(`${strValue}T00:00:00`);
  return Number.isNaN(objDate.getTime()) ? strValue : new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(objDate);
}

function rowKey(objRow: Pick<LoanAdvanceImportPreviewRow, "intExcelRowNumber">): number {
  return objRow.intExcelRowNumber ?? -1;
}

function SummaryCard({ strLabel, intValue, strTone, strHint }: { strLabel: string; intValue: number | string; strTone: string; strHint?: string }) {
  return (
    <Box sx={{ border: "1px solid #e2e8f0", borderLeft: `4px solid ${strTone}`, borderRadius: "8px", px: 1.5, py: 1, bgcolor: "#fff", minWidth: 0 }}>
      <Typography sx={{ fontSize: "0.75rem", color: "#64748b", fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.3 }}>{strLabel}</Typography>
      <Typography sx={{ fontSize: "1.45rem", fontWeight: 800, color: "#0f172a", lineHeight: 1.3 }}>{intValue}</Typography>
      {strHint ? <Typography sx={{ fontSize: "0.72rem", color: "#64748b" }}>{strHint}</Typography> : null}
    </Box>
  );
}

export default function LoanAdvanceImportDialog({ blnOpen, strRunID, objStatus, t, onClose, onImported }: Props) {
  const objFileInputRef = useRef<HTMLInputElement | null>(null);
  const [blnBusy, setBlnBusy] = useState(false);
  const [strFileName, setStrFileName] = useState<string | null>(null);
  const [objPreview, setObjPreview] = useState<LoanAdvanceImportPreview | null>(null);
  const [strError, setStrError] = useState("");
  const [blnConfirmOpen, setBlnConfirmOpen] = useState(false);
  const [objResult, setObjResult] = useState<LoanAdvanceImportCommitResult | null>(null);

  const lstValidRows = useMemo(() => (objPreview ? objPreview.lstRows.filter((objRow) => objRow.lstErrors.length === 0) : []), [objPreview]);
  const lstErrorRows = useMemo(() => (objPreview ? objPreview.lstRows.filter((objRow) => objRow.lstErrors.length > 0) : []), [objPreview]);

  function resetPreview() {
    setStrFileName(null);
    setObjPreview(null);
    setStrError("");
    setObjResult(null);
  }

  function handleClose() {
    if (blnBusy) return;
    const objDone = objResult;
    resetPreview();
    if (objDone) {
      onImported(t("loan_advance_import_done_message", "Loan import saved: {{count}} loan(s) created.").replace("{{count}}", String(objDone.intCreated)));
      return;
    }
    onClose();
  }

  async function handleDownloadTemplate() {
    setStrError("");
    try {
      setBlnBusy(true);
      await loanAdvanceImportService.downloadTemplate(strRunID);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : t("loan_advance_import_template_failed", "Failed to download the template."));
    } finally {
      setBlnBusy(false);
    }
  }

  async function handleFileSelected(objEvent: ChangeEvent<HTMLInputElement>) {
    const objFile = objEvent.target.files?.[0];
    objEvent.target.value = "";
    if (!objFile) return;
    resetPreview();
    if (!objFile.name.toLowerCase().endsWith(".xlsx")) {
      setStrError(t("loan_advance_import_only_xlsx", "Only .xlsx files can be imported. Use the template downloaded from this screen."));
      return;
    }
    if (objFile.size > LOAN_ADVANCE_IMPORT_MAX_FILE_BYTES) {
      setStrError(t("loan_advance_import_too_large", "The file is larger than 5 MB."));
      return;
    }
    setStrFileName(objFile.name);
    try {
      setBlnBusy(true);
      setObjPreview(await loanAdvanceImportService.previewImport(strRunID, objFile));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : t("loan_advance_import_preview_failed", "Failed to read the uploaded file."));
    } finally {
      setBlnBusy(false);
    }
  }

  async function handleImport() {
    if (!objPreview) return;
    setBlnConfirmOpen(false);
    setStrError("");
    try {
      setBlnBusy(true);
      setObjResult(await loanAdvanceImportService.commitImport(strRunID, objPreview));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : t("loan_advance_import_failed", "Loan import failed. Nothing was saved."));
    } finally {
      setBlnBusy(false);
    }
  }

  const objSummary = objPreview?.objSummary;

  return (
    <>
      <Dialog open={blnOpen} onClose={handleClose} maxWidth="lg" fullWidth data-controlid="loan-advance.import.dialog">
        <BlockingLoader blnOpen={blnBusy} strLabel={t("working", "Please wait...")} />
        <DialogTitle sx={{ fontWeight: 800 }}>{t("loan_advance_import_title", "Import Loans")}</DialogTitle>
        <DialogContent dividers sx={{ bgcolor: "#f8fafc" }}>
          {objResult ? (
            <Box data-controlid="loan-advance.import.result">
              <Alert icon={<CheckCircleRoundedIcon />} severity="success" sx={{ mb: 2 }}>
                <Typography sx={{ fontWeight: 800 }}>{t("loan_advance_import_saved", "Loan import saved")}</Typography>
                {objResult.intCreated} {t("loan_advance_import_created", "loan(s) created and active")} ·{" "}
                {t("loan_advance_import_reference", "Import reference")} #{objResult.intImportBatchID}
              </Alert>
            </Box>
          ) : (
            <>
              {objStatus?.objLastImport ? (
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                  {t("loan_advance_import_last", "Last import")}: {objStatus.objLastImport.strFileName ?? "-"} ·{" "}
                  {objStatus.objLastImport.intCreatedCount} {t("loan_advance_import_loans_created", "loan(s) created")} ·{" "}
                  {objStatus.objLastImport.dtImportedOn ? new Date(objStatus.objLastImport.dtImportedOn).toLocaleString("en-IN") : "-"}
                </Typography>
              ) : null}

              <Box sx={{ border: "1px solid #e2e8f0", borderRadius: "10px", bgcolor: "#fff", p: 2, mb: 2 }}>
                <Typography sx={{ fontWeight: 800, mb: 1.5 }}>1. {t("loan_advance_import_step_template", "Download the template")}</Typography>
                <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", alignItems: "center" }}>
                  <Button variant="outlined" startIcon={<DownloadIcon />} onClick={handleDownloadTemplate} data-controlid="loan-advance.import.template.button">
                    {t("loan_advance_import_download_template", "Download Template")}
                  </Button>
                  <Typography variant="body2" color="text.secondary" sx={{ flex: "1 1 280px" }}>
                    {t("loan_advance_import_template_help", "One row per new loan. Category and Payment Mode codes are on the reference sheets in the template.")}
                  </Typography>
                </Box>
                <Accordion disableGutters elevation={0} sx={{ mt: 1.5, border: "1px solid #e8eef5", borderRadius: "8px !important", "&:before": { display: "none" } }}>
                  <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />} data-controlid="loan-advance.import.howto.toggle">
                    <Typography sx={{ fontWeight: 700, fontSize: "0.9rem" }}>{t("loan_advance_import_howto", "How this works")}</Typography>
                  </AccordionSummary>
                  <AccordionDetails sx={{ fontSize: "0.85rem", color: "#334155" }}>
                    <Box component="ul" sx={{ m: 0, pl: 2.5, "& li": { mb: 0.5 } }}>
                      <li>{t("loan_advance_import_rule_row", "Each valid row is created, submitted, approved and disbursed in one step: the loan goes live as Active immediately.")}</li>
                      <li>{t("loan_advance_import_rule_required", "Every column is required: Employee Code, Category Code, Requested Amount, Installment Amount, Number of Installments, Recovery Start Month, Disbursement Date, Payment Mode.")}</li>
                      <li>{t("loan_advance_import_rule_run", "Only employees of this payroll run are accepted (for an entity run, that entity's employees); any other employee shows as an error.")}</li>
                      <li>{t("loan_advance_import_rule_allornone", "All rows are saved together: if any row fails at save time, nothing is saved.")}</li>
                      <li>{t("loan_advance_import_rule_format", "Only .xlsx files made from this template (max 5 MB). Do not rename the sheet or column headers.")}</li>
                    </Box>
                  </AccordionDetails>
                </Accordion>
              </Box>

              <Box sx={{ border: "1px solid #e2e8f0", borderRadius: "10px", bgcolor: "#fff", p: 2, mb: 2 }}>
                <Typography sx={{ fontWeight: 800, mb: 1.5 }}>2. {t("loan_advance_import_step_upload", "Upload the filled template")}</Typography>
                <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", alignItems: "center" }}>
                  <Button variant="contained" startIcon={<UploadFileIcon />} onClick={() => objFileInputRef.current?.click()} data-controlid="loan-advance.import.upload.button">
                    {t("loan_advance_import_upload", "Upload File")}
                  </Button>
                  <input
                    ref={objFileInputRef}
                    type="file"
                    accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    hidden
                    onChange={handleFileSelected}
                    data-controlid="loan-advance.import.file-input"
                  />
                  <Typography variant="body2" color="text.secondary">
                    {strFileName ?? t("loan_advance_import_no_file", "No file selected (.xlsx only)")}
                  </Typography>
                </Box>
              </Box>

              {strError ? (
                <Alert severity="error" sx={{ mb: 2, whiteSpace: "pre-line" }} onClose={() => setStrError("")} data-controlid="loan-advance.import.error.alert">
                  {strError}
                </Alert>
              ) : null}

              {objPreview && objSummary ? (
                <Box sx={{ border: "1px solid #e2e8f0", borderRadius: "10px", bgcolor: "#fff", p: 2 }} data-controlid="loan-advance.import.summary">
                  <Typography sx={{ fontWeight: 800, mb: 1.5 }}>3. {t("loan_advance_import_step_summary", "Summary")}</Typography>
                  <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 1.25, mb: 2 }}>
                    <SummaryCard strLabel={t("loan_advance_import_card_rows", "Rows in file")} intValue={objSummary.intTotalRows} strTone="#64748b" />
                    <SummaryCard strLabel={t("loan_advance_import_card_create", "Will create")} intValue={objSummary.intWillCreate} strTone="#16a34a" />
                    <SummaryCard strLabel={t("loan_advance_import_card_confirm", "Needs attention")} intValue={objSummary.intNeedsConfirmation} strTone="#f59e0b" strHint={t("loan_advance_import_card_confirm_hint", "warnings, still created")} />
                    <SummaryCard strLabel={t("loan_advance_import_card_errors", "Errors")} intValue={objSummary.intError} strTone="#dc2626" strHint={t("loan_advance_import_card_errors_hint", "not imported")} />
                    <SummaryCard strLabel={t("loan_advance_import_card_amount", "Total amount")} intValue={formatImportAmount(objSummary.decTotalAmount)} strTone="#0284c7" />
                  </Box>

                  {lstErrorRows.length > 0 ? (
                    <Alert
                      severity="error"
                      sx={{ mb: 1.5 }}
                      action={(
                        <Button color="inherit" size="small" onClick={() => loanAdvanceImportService.downloadErrorRows(objPreview)} data-controlid="loan-advance.import.errors.download.button">
                          {t("loan_advance_import_download_errors", "Download errors")}
                        </Button>
                      )}
                    >
                      <Typography sx={{ fontWeight: 700, fontSize: "0.88rem" }}>
                        {lstErrorRows.length} {t("loan_advance_import_error_rows", "row(s) have errors and will not be imported")}:
                      </Typography>
                      <Box component="ul" sx={{ m: 0, pl: 2.5, fontSize: "0.82rem" }}>
                        {lstErrorRows.slice(0, 8).map((objRow) => (
                          <li key={rowKey(objRow)}>
                            {t("loan_advance_import_row", "Row")} {objRow.intExcelRowNumber ?? "-"} · {objRow.strEmployeeCode || "-"}: {objRow.lstErrors.join(" ")}
                          </li>
                        ))}
                      </Box>
                      {lstErrorRows.length > 8 ? <Typography sx={{ fontSize: "0.8rem" }}>+{lstErrorRows.length - 8} {t("loan_advance_import_more", "more")}</Typography> : null}
                    </Alert>
                  ) : null}

                  {lstValidRows.length > 0 ? (
                    <TableContainer sx={{ maxHeight: 320, border: "1px solid #e2e8f0", borderRadius: "8px" }}>
                      <Table size="small" stickyHeader data-controlid="loan-advance.import.rows.table">
                        <TableHead>
                          <TableRow>
                            <TableCell>{t("loan_advance_import_col_employee", "Employee")}</TableCell>
                            <TableCell>{t("loan_advance_import_col_category", "Category")}</TableCell>
                            <TableCell align="right">{t("loan_advance_import_col_amount", "Amount")}</TableCell>
                            <TableCell align="right">{t("loan_advance_import_col_installment", "EMI")}</TableCell>
                            <TableCell align="right">{t("loan_advance_import_col_installments", "Installments")}</TableCell>
                            <TableCell>{t("loan_advance_import_col_recovery_start", "Recovery Start")}</TableCell>
                            <TableCell>{t("loan_advance_import_col_disbursement", "Disbursement Date")}</TableCell>
                            <TableCell>{t("loan_advance_import_col_warnings", "Warnings")}</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {lstValidRows.map((objRow) => (
                            <TableRow key={rowKey(objRow)} hover>
                              <TableCell>
                                {objRow.strEmployeeName ?? "-"}
                                <Typography component="span" sx={{ display: "block", fontSize: "0.75rem", color: "#64748b" }}>
                                  {objRow.strEmployeeCode}
                                </Typography>
                              </TableCell>
                              <TableCell>{objRow.strCategoryName ?? objRow.strCategoryCode}</TableCell>
                              <TableCell align="right">{formatImportAmount(objRow.decRequestedAmount)}</TableCell>
                              <TableCell align="right">{formatImportAmount(objRow.decInstallmentAmount)}</TableCell>
                              <TableCell align="right">{objRow.intNumberOfInstallments ?? "-"}</TableCell>
                              <TableCell>{formatImportDate(objRow.dtRecoveryStartMonth)}</TableCell>
                              <TableCell>{formatImportDate(objRow.dtDisbursementDate)}</TableCell>
                              <TableCell sx={{ fontSize: "0.78rem", color: "#b45309" }}>{objRow.lstWarnings.join(" ") || "-"}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  ) : (
                    <Alert severity="info">{t("loan_advance_import_nothing", "No row in this file can be imported as-is. Fix the errors above and re-upload.")}</Alert>
                  )}
                </Box>
              ) : null}
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose} disabled={blnBusy} data-controlid="loan-advance.import.cancel.button">
            {objResult ? t("close", "Close") : t("cancel", "Cancel")}
          </Button>
          {!objResult ? (
            <Button
              variant="contained"
              onClick={() => setBlnConfirmOpen(true)}
              disabled={blnBusy || !objPreview || lstValidRows.length === 0}
              data-controlid="loan-advance.import.confirm.button"
            >
              {t("loan_advance_import_import", "Import")} {objPreview ? `(${lstValidRows.length})` : ""}
            </Button>
          ) : null}
        </DialogActions>
      </Dialog>

      <Dialog open={blnConfirmOpen} onClose={() => setBlnConfirmOpen(false)} maxWidth="sm" fullWidth data-controlid="loan-advance.import.final-confirm.dialog">
        <DialogTitle sx={{ fontWeight: 800 }}>{t("loan_advance_import_confirm_title", "Create these loans?")}</DialogTitle>
        <DialogContent>
          <DialogContentText component="div" sx={{ fontSize: "0.9rem" }}>
            {t(
              "loan_advance_import_confirm_text",
              "This creates, approves and disburses {{count}} loan(s) totaling {{amount}}. They go live immediately. All are saved together; if one fails, nothing is saved."
            )
              .replace("{{count}}", String(lstValidRows.length))
              .replace("{{amount}}", formatImportAmount(objSummary?.decTotalAmount ?? 0))}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBlnConfirmOpen(false)} data-controlid="loan-advance.import.final-confirm.cancel.button">
            {t("cancel", "Cancel")}
          </Button>
          <Button variant="contained" onClick={handleImport} data-controlid="loan-advance.import.final-confirm.ok.button">
            {t("loan_advance_import_import", "Import")} ({lstValidRows.length})
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
