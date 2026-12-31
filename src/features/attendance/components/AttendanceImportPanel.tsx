"use client";

import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";

import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import FolderOpenIcon from "@mui/icons-material/FolderOpen";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  ListItemIcon,
  Menu,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";

import { attendanceService } from "@/features/attendance/services/attendanceService";
import type {
  AttendanceImportCommitRow,
  AttendanceImportInvalidRow,
  AttendanceImportMapping,
  AttendanceImportPreviewResult,
  ScheduledImportRunResult,
} from "@/features/attendance/types";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import BlockingLoader from "@/components/shared/BlockingLoader";
import ImportHistoryDialog from "@/features/attendance/components/ImportHistoryDialog";
import styles from "@/components/master/MasterScreen.module.css";

type SkippedRow = { intRow: number; strCode: string; strDate: string; strMessage: string };

type ImportSummary = {
  strFileName: string;
  intTotal: number;
  intCreated: number;
  intUpdated: number;
  intExceptionsRecorded: number;
  lstSkipped: SkippedRow[];
};

type AttendanceImportPanelProps = {
  blnCanManage: boolean;
  /** Called after rows were written to attendance (file import or folder import). */
  onImported?: (strLatestDate: string | null) => void;
  /** Rendered at the start of the action row (e.g. the Generate / Review / Finalize stepper). */
  nodeRowStart?: ReactNode;
  /** Rendered at the end of the action row, after the Import menu (e.g. Generate / Finalize buttons). */
  nodeRowEnd?: ReactNode;
  /** Buttons shown at the far right, just before Import History. */
  nodeRowRight?: ReactNode;
  /** Reports when an import is running so the screen can show its grid skeleton. */
  onBusyChange?: (blnBusy: boolean) => void;
  /** Bump this number to open the file picker (used by Import Review: "Import file again"). */
  intPickFileRequest?: number;
};

/**
 * Import / folder-import controls shown on the Daily Attendance screen.
 *
 * Flow: pick a file -> columns are auto-mapped (or the user aligns them) -> every row that
 * maps cleanly is imported straight away, the rest are reported in a "skipped rows" list.
 */
export default function AttendanceImportPanel({ blnCanManage, onImported, nodeRowStart, nodeRowEnd, nodeRowRight, onBusyChange, intPickFileRequest }: AttendanceImportPanelProps) {
  const { t } = useModuleLabels("attendance", "Unable to load attendance labels.");
  const [objImportMenuAnchor, setObjImportMenuAnchor] = useState<HTMLElement | null>(null);
  const objFileInputRef = useRef<HTMLInputElement | null>(null);
  const [blnBusy, setBlnBusy] = useState(false);
  const [objFile, setObjFile] = useState<File | null>(null);
  const [objMappingPreview, setObjMappingPreview] = useState<AttendanceImportPreviewResult | null>(null);
  const [dicMappingDraft, setDicMappingDraft] = useState<AttendanceImportMapping>({});
  const [objSummary, setObjSummary] = useState<ImportSummary | null>(null);
  const [strError, setStrError] = useState<string | null>(null);
  const [blnSkippedOpen, setBlnSkippedOpen] = useState(false);
  const [objReview, setObjReview] = useState<{ objPreview: AttendanceImportPreviewResult; strFileName: string } | null>(null);
  const [strReviewRows, setStrReviewRows] = useState<"valid" | "invalid" | null>(null);
  const [objScheduledResult, setObjScheduledResult] = useState<ScheduledImportRunResult | null>(null);
  const [blnHistoryOpen, setBlnHistoryOpen] = useState(false);
  useEffect(() => { onBusyChange?.(blnBusy); }, [blnBusy, onBusyChange]);
  useEffect(() => { if (intPickFileRequest && blnCanManage) objFileInputRef.current?.click(); }, [intPickFileRequest]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleRunScheduledImport() {
    try {
      setBlnBusy(true);
      setStrError(null);
      const objResult = await attendanceService.runScheduledImport();
      setObjScheduledResult(objResult);
      if (objResult.intCreated + objResult.intUpdated > 0) onImported?.(null);
    } catch (objErr) {
      setStrError((objErr as Error)?.message || t("scheduled_import_failed", "Failed to run the folder import."));
    } finally {
      setBlnBusy(false);
    }
  }

  async function handleFileSelected(objEvent: ChangeEvent<HTMLInputElement>) {
    const objPicked = objEvent.target.files?.[0];
    objEvent.target.value = "";
    if (!objPicked) return;
    setObjFile(objPicked);
    setObjSummary(null);
    setObjMappingPreview(null);
    setObjReview(null);
    setStrError(null);
    await runImport(objPicked);
  }

  // Step 1: validate only. Auto-maps when no mapping is given; re-runs with the user's mapping otherwise.
  async function runImport(objSource: File, dicMapping?: AttendanceImportMapping) {
    try {
      setBlnBusy(true);
      const objPreview = await attendanceService.previewImport(objSource, dicMapping);
      setDicMappingDraft(objPreview.dicMapping);
      if (objPreview.blnNeedsMapping) {
        setObjMappingPreview(objPreview);
        setObjReview(null);
        return;
      }
      setObjMappingPreview(null);
      setObjReview({ objPreview, strFileName: objSource.name });
    } catch (objErr) {
      setStrError((objErr as Error)?.message || t("import_preview_failed", "Failed to read the uploaded file."));
    } finally {
      setBlnBusy(false);
    }
  }

  function handleCancelReview() {
    setObjReview(null);
    setObjFile(null);
  }

  // Step 2: import the valid rows only; invalid rows are reported.
  async function handleImportValidRows() {
    if (!objReview) return;
    const objPreview = objReview.objPreview;
    const objSource = { name: objReview.strFileName };
    try {
      setBlnBusy(true);
      const lstSkipped: SkippedRow[] = objPreview.lstRows
        .filter((objRow) => !objRow.blnValid)
        .map((objRow) => ({
          intRow: objRow.intExcelRowNumber,
          strCode: objRow.strEmployeeCode,
          strDate: objRow.dtWorkDate ?? objRow.strRawDate,
          strMessage: objRow.strErrorMessage ?? "-",
        }));
      const lstValid = objPreview.lstRows.filter((objRow) => objRow.blnValid && objRow.intEmployeeID && objRow.dtWorkDate);
      const lstCommitRows: AttendanceImportCommitRow[] = lstValid.map((objRow) => ({
        intExcelRowNumber: objRow.intExcelRowNumber,
        intEmployeeID: objRow.intEmployeeID as number,
        dtWorkDate: objRow.dtWorkDate as string,
        strStatus: objRow.strStatus,
        tmFirstIn: objRow.strFirstIn,
        tmLastOut: objRow.strLastOut,
        intShiftID: objRow.intShiftID,
      }));

      // Rejected rows are filed as Attendance Exceptions by the server instead of being dropped.
      const lstInvalidRows: AttendanceImportInvalidRow[] = objPreview.lstRows
        .filter((objRow) => !objRow.blnValid)
        .map((objRow) => ({
          intExcelRowNumber: objRow.intExcelRowNumber,
          strEmployeeCode: objRow.strEmployeeCode || null,
          strRawDate: objRow.strRawDate || null,
          dtWorkDate: objRow.dtWorkDate,
          intEmployeeID: objRow.intEmployeeID,
          strStatus: objRow.strStatus || null,
          strMessage: objRow.strErrorMessage ?? "Row is invalid.",
          strFirstIn: objRow.strFirstIn || null,
          strLastOut: objRow.strLastOut || null,
          intShiftID: objRow.intShiftID || null,
        }));

      let intCreated = 0;
      let intUpdated = 0;
      let intExceptionsRecorded = 0;
      if (lstCommitRows.length > 0 || lstInvalidRows.length > 0) {
        const objCommit = await attendanceService.commitImport(lstCommitRows, lstInvalidRows, objSource.name);
        intCreated = objCommit.intCreated;
        intUpdated = objCommit.intUpdated;
        intExceptionsRecorded = objCommit.intExceptionsRecorded;
        const dicRowByNumber = new Map(lstValid.map((objRow) => [objRow.intExcelRowNumber, objRow]));
        for (const objFailure of objCommit.lstFailures) {
          const objRow = dicRowByNumber.get(objFailure.intExcelRowNumber);
          lstSkipped.push({
            intRow: objFailure.intExcelRowNumber,
            strCode: objRow?.strEmployeeCode ?? "-",
            strDate: objRow?.dtWorkDate ?? "-",
            strMessage: objFailure.strMessage,
          });
        }
      }
      lstSkipped.sort((objA, objB) => objA.intRow - objB.intRow);
      setObjSummary({ strFileName: objSource.name, intTotal: objPreview.intTotal, intCreated, intUpdated, intExceptionsRecorded, lstSkipped });
      setObjReview(null);
      setObjFile(null);
      if (intCreated + intUpdated > 0) {
        const lstDates = lstValid.map((objRow) => objRow.dtWorkDate as string).sort();
        onImported?.(lstDates[lstDates.length - 1] ?? null);
      }
    } catch (objErr) {
      setStrError((objErr as Error)?.message || t("import_commit_failed", "Failed to import attendance data."));
    } finally {
      setBlnBusy(false);
    }
  }

  function handleMappingChange(strFieldKey: string, strValue: string) {
    setDicMappingDraft((objPrev) => ({ ...objPrev, [strFieldKey]: strValue === "" ? null : Number(strValue) }));
  }

  return (
    <Box sx={{ position: "relative", display: "flex", flexDirection: "column", gap: 1 }}>
      {/* With no host grid to skeleton (standalone import page) keep the blocking overlay. */}
      {!onBusyChange ? <BlockingLoader blnOpen={blnBusy} strLabel={t("working", "Please wait...")} /> : null}
      <ImportHistoryDialog blnOpen={blnHistoryOpen} onClose={() => setBlnHistoryOpen(false)} />

      <Box sx={{ display: "flex", gap: 1.25, flexWrap: "wrap", alignItems: "center" }}>
        {nodeRowStart ? <Box sx={{ flex: "1 1 360px", minWidth: 0 }}>{nodeRowStart}</Box> : null}
        {/* One "Import" menu replaces the four separate import buttons. */}
        <Button
          id="attendance-daily-import-menu-button"
          data-control-id="attendance.daily.import.menu.button"
          className={styles.secondaryButton}
          startIcon={<UploadFileIcon />}
          endIcon={<KeyboardArrowDownRoundedIcon />}
          aria-haspopup="menu"
          aria-expanded={Boolean(objImportMenuAnchor)}
          onClick={(objEvent) => setObjImportMenuAnchor(objEvent.currentTarget)}
        >
          {t("import_menu", "Import")}
        </Button>
        <Menu
          anchorEl={objImportMenuAnchor}
          open={Boolean(objImportMenuAnchor)}
          onClose={() => setObjImportMenuAnchor(null)}
          MenuListProps={{ "aria-labelledby": "attendance-daily-import-menu-button" }}
        >
          {blnCanManage ? (
            <MenuItem
              data-control-id="attendance.daily.import.import-data.button"
              onClick={() => { setObjImportMenuAnchor(null); objFileInputRef.current?.click(); }}
            >
              <ListItemIcon><UploadFileIcon fontSize="small" /></ListItemIcon>
              {t("import_data", "Import Data")}
            </MenuItem>
          ) : null}
          {blnCanManage ? (
            <Tooltip placement="left" title={t("run_folder_import_hint", "Imports the files waiting in the configured inbox folder now - the same job that runs automatically every day at 11:00 AM.")}>
              <span>
                <MenuItem
                  data-control-id="attendance.daily.import.run-folder-import.button"
                  disabled={blnBusy}
                  onClick={() => { setObjImportMenuAnchor(null); void handleRunScheduledImport(); }}
                >
                  <ListItemIcon><FolderOpenIcon fontSize="small" /></ListItemIcon>
                  {t("run_scheduler", "Run scheduler")}
                </MenuItem>
              </span>
            </Tooltip>
          ) : null}
        </Menu>
        {blnCanManage ? (
          <input
            ref={objFileInputRef}
            type="file"
            accept=".xlsx,.xlsm,.xls,.csv"
            hidden
            onChange={handleFileSelected}
            data-control-id="attendance.daily.import.file-input"
          />
        ) : null}
        {nodeRowEnd}
        {/* Right-aligned group: optional extra actions, then Import History. */}
        <Box sx={{ ml: "auto", display: "flex", gap: 1.25, flexWrap: "wrap", alignItems: "center" }}>
          {nodeRowRight}
          {blnCanManage ? (
            <Button
              data-control-id="attendance.daily.import.history.button"
              className={styles.secondaryButton}
              startIcon={<InfoOutlinedIcon />}
              onClick={() => setBlnHistoryOpen(true)}
            >
              {t("import_history", "Import History")}
            </Button>
          ) : null}
        </Box>
      </Box>

      {strError && (
        <Alert severity="error" onClose={() => setStrError(null)}>
          {strError}
        </Alert>
      )}

      {objReview && (
        <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }} data-control-id="attendance.daily.import.review">
          <Typography sx={{ fontSize: "12px", color: "#475569", mb: 1 }}>
            {objReview.strFileName}: {t("import_review_hint", "File checked. Click Valid or Invalid to see those rows, then import the valid rows.")}
          </Typography>
          <Box sx={{ display: "flex", gap: 1.25, flexWrap: "wrap", alignItems: "center" }}>
            <Chip size="small" label={`${t("total", "Total")}: ${objReview.objPreview.intTotal}`} />
            <Chip
              size="small"
              color="success"
              clickable={objReview.objPreview.intValid > 0}
              onClick={objReview.objPreview.intValid > 0 ? () => setStrReviewRows("valid") : undefined}
              data-control-id="attendance.daily.import.valid.chip"
              label={`${t("valid_rows", "Valid rows")}: ${objReview.objPreview.intValid}`}
            />
            <Chip
              size="small"
              color="error"
              clickable={objReview.objPreview.intErrors > 0}
              onClick={objReview.objPreview.intErrors > 0 ? () => setStrReviewRows("invalid") : undefined}
              data-control-id="attendance.daily.import.invalid.chip"
              label={`${t("invalid_rows", "Invalid rows")}: ${objReview.objPreview.intErrors}`}
            />
            {objReview.objPreview.intWillOverwrite > 0 && (
              <Chip size="small" color="warning" label={`${t("will_overwrite", "Will overwrite")}: ${objReview.objPreview.intWillOverwrite}`} />
            )}
            <Button
              data-control-id="attendance.daily.import.import-valid.button"
              className={styles.primaryButton}
              disabled={objReview.objPreview.intValid === 0 && objReview.objPreview.intErrors === 0}
              onClick={handleImportValidRows}
            >
              {objReview.objPreview.intValid === 0 && objReview.objPreview.intErrors > 0
                ? t("send_to_exceptions", "Send to Exceptions")
                : t("import_valid_rows", "Import Valid Rows")}
            </Button>
            <Button className={styles.secondaryButton} onClick={handleCancelReview} data-control-id="attendance.daily.import.cancel-review.button">
              {t("cancel", "Cancel")}
            </Button>
          </Box>
        </Box>
      )}

      {objSummary && (
        <Alert
          severity={objSummary.lstSkipped.length > 0 ? "warning" : "success"}
          onClose={() => setObjSummary(null)}
          data-control-id="attendance.daily.import.result"
          action={
            objSummary.lstSkipped.length > 0 ? (
              <Button color="inherit" size="small" onClick={() => setBlnSkippedOpen(true)} data-control-id="attendance.daily.import.skipped.button">
                {t("view_skipped_rows", "View skipped rows")}
              </Button>
            ) : undefined
          }
        >
          {objSummary.strFileName}: {t("import_commit_summary", "Import complete")} - {objSummary.intCreated} {t("created", "created")}, {objSummary.intUpdated} {t("updated", "updated")}, {objSummary.lstSkipped.length} {t("skipped", "skipped")} ({t("total", "Total")}: {objSummary.intTotal}).
          {objSummary.intExceptionsRecorded > 0 && ` ${objSummary.intExceptionsRecorded} ${t("sent_to_import_review", "skipped row(s) were saved to Import Review.")}`}
        </Alert>
      )}

      {objScheduledResult && (
        <Alert
          severity={objScheduledResult.intFilesFailed > 0 ? "warning" : objScheduledResult.intFilesFound === 0 ? "info" : "success"}
          onClose={() => setObjScheduledResult(null)}
          data-control-id="attendance.daily.import.scheduled-result"
        >
          {objScheduledResult.strNote
            ? objScheduledResult.strNote
            : objScheduledResult.intFilesFound === 0
              ? t("scheduled_no_files", "No files were waiting in the inbox folder.")
              : `${t("folder_import_complete", "Folder import complete")}: ${objScheduledResult.intFilesProcessed} ${t("files_processed", "file(s) processed")}, ${objScheduledResult.intFilesFailed} ${t("files_failed", "failed")}, ${objScheduledResult.intFilesDeferred} ${t("files_deferred", "deferred")}; ${objScheduledResult.intCreated} ${t("created", "created")}, ${objScheduledResult.intUpdated} ${t("updated", "updated")}, ${objScheduledResult.intSkipped} ${t("skipped", "skipped")}.`}
          {objScheduledResult.lstFiles.length > 0 && (
            <Box component="ul" sx={{ mt: 1, mb: 0, pl: 2 }}>
              {objScheduledResult.lstFiles.map((objScheduledFile) => (
                <li key={objScheduledFile.strFile}>
                  {objScheduledFile.strFile}: {objScheduledFile.strOutcome}
                  {objScheduledFile.strOutcome === "processed"
                    ? ` (${objScheduledFile.intCreated ?? 0} ${t("created", "created")}, ${objScheduledFile.intUpdated ?? 0} ${t("updated", "updated")}, ${objScheduledFile.intSkipped ?? 0} ${t("skipped", "skipped")}) - ${t("see_report", "row-level report saved in the processed folder")}`
                    : objScheduledFile.strMessage
                      ? ` - ${objScheduledFile.strMessage}`
                      : ""}
                </li>
              ))}
            </Box>
          )}
        </Alert>
      )}

      {objMappingPreview && (
        <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
          <Alert severity="error" sx={{ mb: 1.5 }}>
            {t("import_columns_mismatch", "The columns in this file do not match the expected fields. Align them below and apply.")}
            <Box component="ul" sx={{ mt: 0.5, mb: 0, pl: 2 }}>
              {objMappingPreview.lstMappingIssues.map((objIssue) => (
                <li key={`${objIssue.strFieldKey}-${objIssue.strMessage}`}>{objIssue.strMessage}</li>
              ))}
            </Box>
          </Alert>
          <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center" }}>
            {objMappingPreview.lstFields.map((objField) => (
              <TextField
                key={objField.strKey}
                select
                size="small"
                sx={{ minWidth: 190 }}
                label={`${objField.strLabel}${objField.blnRequired ? " *" : ""}`}
                error={objMappingPreview.lstMappingIssues.some((objIssue) => objIssue.strFieldKey === objField.strKey)}
                value={dicMappingDraft[objField.strKey] ?? ""}
                onChange={(objEvent) => handleMappingChange(objField.strKey, objEvent.target.value)}
                inputProps={{ "data-control-id": `attendance.daily.import.mapping.${objField.strKey}` }}
              >
                <MenuItem value="">{t("not_mapped", "— Not mapped —")}</MenuItem>
                {objMappingPreview.lstSourceColumns.map((objColumn) => (
                  <MenuItem key={objColumn.intIndex} value={objColumn.intIndex}>
                    {objColumn.strName}
                  </MenuItem>
                ))}
              </TextField>
            ))}
            <Button
              data-control-id="attendance.daily.import.apply-mapping.button"
              className={styles.primaryButton}
              disabled={!objFile}
              onClick={() => objFile && runImport(objFile, dicMappingDraft)}
            >
              {t("apply_mapping", "Apply Mapping & Import")}
            </Button>
            <Button className={styles.secondaryButton} onClick={() => { setObjMappingPreview(null); setObjFile(null); }}>
              {t("cancel", "Cancel")}
            </Button>
          </Box>
        </Box>
      )}

      <Dialog open={strReviewRows !== null} onClose={() => setStrReviewRows(null)} maxWidth="lg" fullWidth>
        <DialogTitle>
          {strReviewRows === "valid"
            ? `${t("valid_rows", "Valid rows")}: ${objReview?.objPreview.intValid ?? 0}`
            : `${t("invalid_rows", "Invalid rows")}: ${objReview?.objPreview.intErrors ?? 0}`}
        </DialogTitle>
        <DialogContent dividers>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>{t("row", "Row")}</TableCell>
                <TableCell>{t("employee_code", "Employee Code")}</TableCell>
                <TableCell>{t("employee_name", "Employee Name")}</TableCell>
                <TableCell>{t("date", "Date")}</TableCell>
                {strReviewRows === "valid" ? (
                  <>
                    <TableCell>{t("status", "Status")}</TableCell>
                    <TableCell>{t("in_time", "In Time")}</TableCell>
                    <TableCell>{t("out_time", "Out Time")}</TableCell>
                    <TableCell>{t("worked_hours", "Worked Hours")}</TableCell>
                    <TableCell>{t("late_minutes", "Late Minutes")}</TableCell>
                    <TableCell>{t("result", "Result")}</TableCell>
                  </>
                ) : (
                  <TableCell>{t("error", "Error")}</TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {(objReview?.objPreview.lstRows ?? [])
                .filter((objRow) => (strReviewRows === "valid" ? objRow.blnValid : !objRow.blnValid))
                .map((objRow) => (
                  <TableRow key={objRow.intExcelRowNumber}>
                    <TableCell>{objRow.intExcelRowNumber}</TableCell>
                    <TableCell>{objRow.strEmployeeCode}</TableCell>
                    <TableCell>{objRow.strEmployeeName ?? "-"}</TableCell>
                    <TableCell>{objRow.dtWorkDate ?? objRow.strRawDate}</TableCell>
                    {strReviewRows === "valid" ? (
                      <>
                        <TableCell>{objRow.strStatus}</TableCell>
                        <TableCell>{objRow.strFirstIn?.slice(0, 5) ?? "-"}</TableCell>
                        <TableCell>{objRow.strLastOut?.slice(0, 5) ?? "-"}</TableCell>
                        <TableCell>{objRow.decWorkedHours ? `${Math.floor(objRow.decWorkedHours)}h ${String(Math.round((objRow.decWorkedHours % 1) * 60)).padStart(2, "0")}m` : "-"}</TableCell>
                        <TableCell>{objRow.intLateMinutes ? `${objRow.intLateMinutes} min` : "-"}</TableCell>
                        <TableCell>{objRow.blnWillOverwrite ? t("overwrite", "Overwrite") : t("new", "New")}{objRow.strWarning ? ` - ${objRow.strWarning}` : ""}</TableCell>
                      </>
                    ) : (
                      <TableCell>{objRow.strErrorMessage ?? "-"}</TableCell>
                    )}
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStrReviewRows(null)}>{t("close", "Close")}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={blnSkippedOpen} onClose={() => setBlnSkippedOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>{`${t("skipped_rows", "Skipped rows")}: ${objSummary?.lstSkipped.length ?? 0}`}</DialogTitle>
        <DialogContent dividers>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
            {t("skipped_rows_hint", "These rows were not imported and are listed on the Attendance Exceptions screen. Everything else in the file was imported.")}
          </Typography>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>{t("row", "Row")}</TableCell>
                <TableCell>{t("employee_code", "Employee Code")}</TableCell>
                <TableCell>{t("date", "Date")}</TableCell>
                <TableCell>{t("error", "Error")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(objSummary?.lstSkipped ?? []).map((objRow) => (
                <TableRow key={`${objRow.intRow}-${objRow.strMessage}`}>
                  <TableCell>{objRow.intRow}</TableCell>
                  <TableCell>{objRow.strCode}</TableCell>
                  <TableCell>{objRow.strDate}</TableCell>
                  <TableCell>{objRow.strMessage}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBlnSkippedOpen(false)}>{t("close", "Close")}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
