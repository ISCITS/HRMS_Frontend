"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";

import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import {
  Alert,
  Box,
  Button,
  Chip,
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
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";

import { attendanceService } from "@/features/attendance/services/attendanceService";
import BlockingLoader from "@/components/shared/BlockingLoader";
import {
  SHIFT_IMPORT_MAX_FILE_BYTES,
  shiftAssignmentImportService,
  type ShiftImportOverrides,
  type ShiftImportPreview,
  type ShiftImportResult,
  type ShiftImportRow,
  type ShiftImportShiftOption,
} from "@/features/attendance/services/shiftAssignmentImportService";

type Props = {
  blnOpen: boolean;
  t: (strKey: string, strDefault: string) => string;
  onClose: () => void;
  /** Called after a successful import, when the dialog closes, so the screen can refresh. */
  onImported: (strMessage: string) => void;
};

function todayIso(): string {
  const objNow = new Date();
  return `${objNow.getFullYear()}-${String(objNow.getMonth() + 1).padStart(2, "0")}-${String(objNow.getDate()).padStart(2, "0")}`;
}

function SummaryCard({ strLabel, intValue, strTone, strHint }: { strLabel: string; intValue: number; strTone: string; strHint?: string }) {
  return (
    <Box sx={{ border: "1px solid #e2e8f0", borderLeft: `4px solid ${strTone}`, borderRadius: "8px", px: 1.5, py: 1, bgcolor: "#fff", minWidth: 0 }}>
      <Typography sx={{ fontSize: "0.75rem", color: "#64748b", fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.3 }}>{strLabel}</Typography>
      <Typography sx={{ fontSize: "1.45rem", fontWeight: 800, color: "#0f172a", lineHeight: 1.3 }}>{intValue}</Typography>
      {strHint ? <Typography sx={{ fontSize: "0.72rem", color: "#64748b" }}>{strHint}</Typography> : null}
    </Box>
  );
}

export default function ShiftAssignmentImportDialog({ blnOpen, t, onClose, onImported }: Props) {
  const objFileInputRef = useRef<HTMLInputElement | null>(null);
  const [blnBusy, setBlnBusy] = useState(false);
  const [objFile, setObjFile] = useState<File | null>(null);
  const [strEffectiveFrom, setStrEffectiveFrom] = useState(todayIso);
  const [objPreview, setObjPreview] = useState<ShiftImportPreview | null>(null);
  const [strError, setStrError] = useState("");
  const [blnConfirmOpen, setBlnConfirmOpen] = useState(false);
  const [objResult, setObjResult] = useState<ShiftImportResult | null>(null);

  // Shifts HR picked for error rows (Excel row number -> policy id); sent with preview and commit.
  const [dicOverrides, setDicOverrides] = useState<ShiftImportOverrides>({});
  const [objResolveRow, setObjResolveRow] = useState<ShiftImportRow | null>(null);
  const [lstFallbackShifts, setLstFallbackShifts] = useState<ShiftImportShiftOption[]>([]);
  const lstShiftOptions = objPreview?.lstShiftOptions?.length ? objPreview.lstShiftOptions : lstFallbackShifts;
  const [intPickedPolicyID, setIntPickedPolicyID] = useState<number | "">("");

  // Unknown employee codes are not listed here: they go to Attendance Exceptions > Employees not found.
  const lstUnknownRows = useMemo(() => (objPreview ? objPreview.lstRows.filter((objRow) => objRow.blnUnknownCode) : []), [objPreview]);
  const lstErrorRows = useMemo(
    () => (objPreview ? objPreview.lstRows.filter((objRow) => objRow.lstErrors.length > 0 && !objRow.blnUnknownCode) : []),
    [objPreview],
  );
  const intWillAssign = objPreview?.objSummary.intWillAssign ?? 0;

  const intUnknownCodes = objPreview?.lstRows.filter((objRow) => objRow.blnUnknownCode).length ?? 0;

  // Re-run the preview whenever the file or the effective date changes (it is read-only).
  useEffect(() => {
    if (!objFile || !strEffectiveFrom) return;
    let blnCancelled = false;
    setBlnBusy(true);
    setStrError("");
    shiftAssignmentImportService
      .preview(objFile, strEffectiveFrom, dicOverrides)
      .then((objData) => { if (!blnCancelled) setObjPreview(objData); })
      .catch((objError) => {
        if (blnCancelled) return;
        setObjPreview(null);
        setStrError(objError instanceof Error ? objError.message : t("shift_import_preview_failed", "Failed to read the uploaded file."));
      })
      .finally(() => { if (!blnCancelled) setBlnBusy(false); });
    return () => { blnCancelled = true; };
  }, [objFile, strEffectiveFrom, dicOverrides]); // eslint-disable-line react-hooks/exhaustive-deps

  function reset() {
    setObjFile(null);
    setObjPreview(null);
    setStrError("");
    setObjResult(null);
    setBlnConfirmOpen(false);
    setDicOverrides({});
    setObjResolveRow(null);
  }

  function handleClose() {
    if (blnBusy) return;
    const objDone = objResult;
    reset();
    if (objDone) {
      onImported(
        t("shift_import_done_message", "Shift import saved: {{count}} employee(s) assigned.").replace("{{count}}", String(objDone.intAssigned)),
      );
      return;
    }
    onClose();
  }

  function handleFileSelected(objEvent: ChangeEvent<HTMLInputElement>) {
    const objSelected = objEvent.target.files?.[0];
    objEvent.target.value = "";
    if (!objSelected) return;
    setObjPreview(null);
    setDicOverrides({});
    setStrError("");
    if (!/\.(xlsx|xls)$/i.test(objSelected.name)) {
      setObjFile(null);
      setStrError(t("shift_import_only_excel", "Only .xlsx and .xls files can be imported."));
      return;
    }
    if (objSelected.size > SHIFT_IMPORT_MAX_FILE_BYTES) {
      setObjFile(null);
      setStrError(t("shift_import_too_large", "The file is larger than 5 MB."));
      return;
    }
    setObjFile(objSelected);
  }

  async function handleImport() {
    if (!objFile || !objPreview) return;
    setBlnConfirmOpen(false);
    setStrError("");
    try {
      setBlnBusy(true);
      setObjResult(await shiftAssignmentImportService.commit(objFile, objPreview, dicOverrides));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : t("shift_import_failed", "Shift import failed. Nothing was saved."));
    } finally {
      setBlnBusy(false);
    }
  }

  function openResolve(objRow: ShiftImportRow) {
    if (!objPreview?.lstShiftOptions?.length && lstFallbackShifts.length === 0) {
      attendanceService.listPolicies({ blnIsActive: true, intPage: 1, intPageSize: 100 })
        .then((objList) => setLstFallbackShifts(objList.lstItems.map((objPolicy) => ({
          intPolicyID: objPolicy.intID,
          strShiftName: objPolicy.strPolicyName || objPolicy.strPolicyCode,
          strTiming: [objPolicy.strInTime, objPolicy.strOutTime].filter(Boolean).join(" - "),
        }))))
        .catch(() => undefined);
    }
    setObjResolveRow(objRow);
    setIntPickedPolicyID(dicOverrides[objRow.intExcelRowNumber] ?? objRow.intPolicyID ?? "");
  }

  function applyResolve() {
    if (!objResolveRow || intPickedPolicyID === "") return;
    setDicOverrides((dicPrev) => ({ ...dicPrev, [objResolveRow.intExcelRowNumber]: intPickedPolicyID }));
    setObjResolveRow(null);
  }

  function outcomeChip(objRow: ShiftImportRow) {
    if (objRow.strOutcome === "assign") return <Chip size="small" color="success" label={t("shift_import_will_assign", "Will assign")} />;
    if (objRow.strOutcome === "unchanged") return <Chip size="small" label={t("shift_import_already", "Already on this shift")} />;
    return <Chip size="small" color="error" label={t("shift_import_error", "Error")} />;
  }

  const objSummary = objPreview?.objSummary;

  return (
    <>
      <Dialog open={blnOpen} onClose={handleClose} maxWidth="lg" fullWidth data-control-id="attendance.shift-import.dialog">
        <BlockingLoader blnOpen={blnBusy} strLabel={t("working", "Please wait...")} />
        <DialogTitle>{t("shift_import_title", "Import Shift Assignment")}</DialogTitle>
        <DialogContent dividers sx={{ bgcolor: "#f8fafc" }}>
          {objResult ? (
            <Alert icon={<CheckCircleRoundedIcon />} severity="success" data-control-id="attendance.shift-import.result">
              <Typography sx={{ fontWeight: 800 }}>{t("shift_import_saved", "Shift import saved")}</Typography>
              {objResult.intAssigned} {t("shift_import_assigned", "employee(s) assigned")} · {objResult.intUnchanged}{" "}
              {t("shift_import_left_alone", "already on that shift (left as is)")} · {objResult.intSkippedWithErrors}{" "}
              {t("shift_import_skipped", "skipped because of errors")}
              {objResult.intUnmatchedRecorded > 0 ? (
                <Typography sx={{ fontSize: "0.85rem" }}>
                  {objResult.intUnmatchedRecorded} {t("shift_import_unmatched_saved", "unknown employee code(s) saved on the Attendance Exceptions screen.")}
                </Typography>
              ) : null}
            </Alert>
          ) : (
            <>
              <Box sx={{ border: "1px solid #e2e8f0", borderRadius: "10px", bgcolor: "#fff", p: 2, mb: 2 }}>
                <Typography sx={{ fontWeight: 800, mb: 1.5 }}>1. {t("shift_import_step_file", "Choose the sheet and the effective date")}</Typography>
                <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", alignItems: "center" }}>
                  <TextField
                    data-control-id="attendance.shift-import.effective-from.input"
                    type="date"
                    size="small"
                    required
                    label={t("effective_from", "Effective From")}
                    InputLabelProps={{ shrink: true }}
                    value={strEffectiveFrom}
                    onChange={(objEvent) => setStrEffectiveFrom(objEvent.target.value)}
                    sx={{ width: 175 }}
                  />
                  <Button variant="contained" startIcon={<UploadFileIcon />} onClick={() => objFileInputRef.current?.click()} disabled={!strEffectiveFrom} data-control-id="attendance.shift-import.upload.button">
                    {t("shift_import_upload", "Upload File")}
                  </Button>
                  <input ref={objFileInputRef} type="file" accept=".xlsx,.xls" hidden onChange={handleFileSelected} data-control-id="attendance.shift-import.file-input" />
                  <Typography variant="body2" color="text.secondary">
                    {objFile?.name ?? t("shift_import_no_file", "No file selected (.xlsx or .xls)")}
                  </Typography>
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                  {t(
                    "shift_import_help",
                    "Only Employee Code and Shift are used; other columns are ignored. Shift can be a shift code/name or like \"General @ 8.30\" (matched by start time). Employees already on that shift are left alone; others move to it from the effective date, and their previous shift ends the day before.",
                  )}
                </Typography>
              </Box>

              {strError ? (
                <Alert severity="error" sx={{ mb: 2, whiteSpace: "pre-line" }} onClose={() => setStrError("")} data-control-id="attendance.shift-import.error.alert">
                  {strError}
                </Alert>
              ) : null}

              {objPreview && objSummary ? (
                <Box sx={{ border: "1px solid #e2e8f0", borderRadius: "10px", bgcolor: "#fff", p: 2 }} data-control-id="attendance.shift-import.summary">
                  <Typography sx={{ fontWeight: 800, mb: 1.5 }}>2. {t("shift_import_step_preview", "Preview")}</Typography>
                  <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 1.25, mb: 2 }}>
                    <SummaryCard strLabel={t("shift_import_card_rows", "Rows in file")} intValue={objSummary.intTotalRows} strTone="#64748b" />
                    <SummaryCard strLabel={t("shift_import_card_assign", "Will assign")} intValue={objSummary.intWillAssign} strTone="#16a34a" />
                    <SummaryCard strLabel={t("shift_import_card_unchanged", "Already on shift")} intValue={objSummary.intUnchanged} strTone="#0284c7" strHint={t("shift_import_card_unchanged_hint", "left as is")} />
                    <SummaryCard strLabel={t("shift_import_card_errors", "Errors")} intValue={objSummary.intError} strTone="#dc2626" strHint={t("shift_import_card_errors_hint", "not imported")} />
                  </Box>

                  {lstUnknownRows.length > 0 ? (
                    <Alert severity="warning" sx={{ mb: 1.5 }} data-control-id="attendance.shift-import.unknown.alert">
                      <Typography sx={{ fontWeight: 700, fontSize: "0.88rem" }}>
                        {lstUnknownRows.length} {t("shift_import_unknown_rows", "employee code(s) were not found in this company")}
                      </Typography>
                      <Typography sx={{ fontSize: "0.82rem" }}>
                        {t("shift_import_unknown_hint", "They are not assigned. On import they are sent to Attendance Exceptions > Employees not found, where you can link or ignore them. Import the file again after that.")}
                      </Typography>
                    </Alert>
                  ) : null}

                  {lstErrorRows.length > 0 ? (
                    <Alert severity="error" sx={{ mb: 1.5 }} data-control-id="attendance.shift-import.errors.alert">
                      <Typography sx={{ fontWeight: 700, fontSize: "0.88rem" }}>
                        {lstErrorRows.length} {t("shift_import_error_rows", "row(s) have errors and will be skipped; the rest can still be imported")}. {t("shift_import_click_to_resolve", "Click a row to resolve it by choosing a shift.")}
                      </Typography>
                      <Box component="ul" sx={{ m: 0, pl: 2.5, fontSize: "0.82rem", maxHeight: 180, overflowY: "auto" }}>
                        {lstErrorRows.map((objRow) => (
                          <li key={objRow.intExcelRowNumber}>
                            <Box
                              component="button" type="button" onClick={() => openResolve(objRow)}
                              data-control-id={`attendance.shift-import.error.${objRow.intExcelRowNumber}.resolve.button`}
                              sx={{ all: "unset", cursor: "pointer", color: "inherit", textDecoration: "underline", "&:hover": { color: "#7f1d1d" }, "&:focus-visible": { outline: "2px solid #dc2626" } }}
                            >
                              {t("shift_import_row", "Row")} {objRow.intExcelRowNumber} · {objRow.strEmployeeCode || "-"}: {objRow.lstErrors.join(" ")}
                            </Box>
                          </li>
                        ))}
                      </Box>
                    </Alert>
                  ) : null}

                  <TableContainer sx={{ maxHeight: 340, border: "1px solid #e2e8f0", borderRadius: "8px" }}>
                    <Table size="small" stickyHeader data-control-id="attendance.shift-import.rows.table">
                      <TableHead>
                        <TableRow>
                          <TableCell>{t("shift_import_col_row", "Row")}</TableCell>
                          <TableCell>{t("shift_import_col_employee", "Employee")}</TableCell>
                          <TableCell>{t("shift_import_col_in_file", "Shift in file")}</TableCell>
                          <TableCell>{t("shift_import_col_current", "Current shift")}</TableCell>
                          <TableCell>{t("shift_import_col_new", "New shift")}</TableCell>
                          <TableCell>{t("shift_import_col_result", "Result")}</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {objPreview.lstRows.map((objRow) => (
                          <TableRow key={objRow.intExcelRowNumber} hover>
                            <TableCell>{objRow.intExcelRowNumber}</TableCell>
                            <TableCell>
                              {objRow.strEmployeeName ?? "-"}
                              <Typography component="span" sx={{ display: "block", fontSize: "0.75rem", color: "#64748b" }}>{objRow.strEmployeeCode}</Typography>
                            </TableCell>
                            <TableCell>{objRow.strShiftInFile || "-"}</TableCell>
                            <TableCell>{objRow.strCurrentShift ?? t("company_default", "Company Default")}</TableCell>
                            <TableCell>{objRow.strShiftName ?? "-"}</TableCell>
                            <TableCell sx={{ fontSize: "0.8rem" }}>
                              {outcomeChip(objRow)}
                              {objRow.blnShiftOverridden ? <Typography sx={{ fontSize: "0.75rem", color: "#0369a1" }}>{t("shift_import_shift_chosen", "Shift chosen here")}</Typography> : null}
                              {objRow.lstErrors.map((strMessage) => <Typography key={strMessage} sx={{ fontSize: "0.75rem", color: "#b91c1c" }}>{strMessage}</Typography>)}
                              {objRow.lstWarnings.map((strMessage) => <Typography key={strMessage} sx={{ fontSize: "0.75rem", color: "#b45309" }}>{strMessage}</Typography>)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Box>
              ) : null}
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose} disabled={blnBusy} data-control-id="attendance.shift-import.cancel.button">
            {objResult ? t("close", "Close") : t("cancel", "Cancel")}
          </Button>
          {!objResult ? (
            <Button variant="contained" onClick={() => setBlnConfirmOpen(true)} disabled={blnBusy || !objPreview || (intWillAssign === 0 && intUnknownCodes === 0)} data-control-id="attendance.shift-import.confirm.button">
              {intWillAssign === 0 && intUnknownCodes > 0
                ? t("shift_import_save_unmatched", "Save Unknown Codes")
                : `${t("shift_import_assign", "Assign")} ${objPreview ? `(${intWillAssign})` : ""}`}
            </Button>
          ) : null}
        </DialogActions>
      </Dialog>

      <Dialog open={objResolveRow !== null} onClose={() => setObjResolveRow(null)} maxWidth="xs" fullWidth data-control-id="attendance.shift-import.resolve.dialog">
        <DialogTitle>{t("shift_import_resolve_title", "Resolve row")} {objResolveRow?.intExcelRowNumber}</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: "0.9rem", fontWeight: 700 }}>
            {objResolveRow?.strEmployeeName ?? objResolveRow?.strEmployeeCode}
            <Typography component="span" sx={{ ml: 1, fontSize: "0.8rem", color: "#64748b" }}>{objResolveRow?.strEmployeeCode}</Typography>
          </Typography>
          <Typography sx={{ fontSize: "0.82rem", color: "#64748b", mb: 1 }}>
            {t("shift_import_col_in_file", "Shift in file")}: {objResolveRow?.strShiftInFile || "-"}
          </Typography>
          <Alert severity="error" sx={{ mb: 2 }}>{objResolveRow?.lstErrors.join(" ")}</Alert>
          <TextField
            select fullWidth size="small" label={t("shift_import_assign_shift", "Assign this shift")} value={intPickedPolicyID}
            onChange={(objEvent) => setIntPickedPolicyID(objEvent.target.value === "" ? "" : Number(objEvent.target.value))}
            InputLabelProps={{ shrink: true }} data-control-id="attendance.shift-import.resolve.shift.select"
          >
            {lstShiftOptions.map((objShift) => (
              <MenuItem key={objShift.intPolicyID} value={objShift.intPolicyID}>
                {objShift.strShiftName}{objShift.strTiming ? ` (${objShift.strTiming})` : ""}
              </MenuItem>
            ))}
          </TextField>
          <Typography sx={{ fontSize: "0.75rem", color: "#64748b", mt: 1 }}>
            {t("shift_import_resolve_hint", "The file is checked again with this shift. Problems that are not about the shift (for example an existing later assignment) stay and must be fixed elsewhere.")}
          </Typography>
        </DialogContent>
        <DialogActions>
          {objResolveRow && dicOverrides[objResolveRow.intExcelRowNumber] !== undefined ? (
            <Button color="inherit" onClick={() => { const intRow = objResolveRow.intExcelRowNumber; setDicOverrides((dicPrev) => { const dicNext = { ...dicPrev }; delete dicNext[intRow]; return dicNext; }); setObjResolveRow(null); }}>
              {t("shift_import_clear_choice", "Use file value")}
            </Button>
          ) : null}
          <Button onClick={() => setObjResolveRow(null)}>{t("cancel", "Cancel")}</Button>
          <Button variant="contained" disabled={intPickedPolicyID === ""} onClick={applyResolve} data-control-id="attendance.shift-import.resolve.apply.button">
            {t("shift_import_apply_shift", "Apply shift")}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={blnConfirmOpen} onClose={() => setBlnConfirmOpen(false)} maxWidth="sm" fullWidth data-control-id="attendance.shift-import.final-confirm.dialog">
        <DialogTitle>{intWillAssign === 0 ? t("shift_import_confirm_unmatched_title", "Save unknown employee codes?") : t("shift_import_confirm_title", "Assign these shifts?")}</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: "0.9rem" }}>
            {intWillAssign > 0
              ? t(
                "shift_import_confirm_text",
                "{{count}} employee(s) will be moved to their shift from {{date}}; each previous shift ends the day before. Rows with errors are skipped. All are saved together; if anything fails, nothing is saved.",
              ).replace("{{count}}", String(intWillAssign)).replace("{{date}}", strEffectiveFrom)
              : null}
            {intUnknownCodes > 0 ? ` ${t("shift_import_confirm_unmatched", "Unknown employee codes are saved on the Attendance Exceptions screen. Import the file again after adding those employees.")}` : null}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBlnConfirmOpen(false)} data-control-id="attendance.shift-import.final-confirm.cancel.button">{t("cancel", "Cancel")}</Button>
          <Button variant="contained" onClick={() => void handleImport()} data-control-id="attendance.shift-import.final-confirm.ok.button">
            {intWillAssign === 0 ? t("shift_import_save_unmatched", "Save Unknown Codes") : `${t("shift_import_assign", "Assign")} (${intWillAssign})`}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
