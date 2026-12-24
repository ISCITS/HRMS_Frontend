"use client";

import DownloadIcon from "@mui/icons-material/Download";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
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
  ListItemIcon,
  Menu,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useRef, useState, type ChangeEvent } from "react";
import { createPortal } from "react-dom";

import BlockingLoader from "@/components/shared/BlockingLoader";
import styles from "@/components/master/MasterScreen.module.css";
import { leaveService } from "@/features/leave/services/leaveService";
import type { LeaveImportCommitResult, LeaveImportItem, LeaveImportPreviewResult } from "@/features/leave/types";

const lstMonthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const intCurrentYear = new Date().getFullYear();
const lstYearOptions = Array.from({ length: 8 }, (_, intIndex) => intCurrentYear + 1 - intIndex);

type ItemView = "valid" | "unchanged" | "errors";

type LeaveImportPanelProps = {
  /** Called after leave was posted so the ledger on screen can reload. */
  onImported: () => void;
  /** Optional element (e.g. a filter-row slot) to render the Import button into. Undefined = render in place. */
  objButtonContainer?: HTMLElement | null;
};

function formatDays(decValue: number): string {
  return Number(decValue.toFixed(2)).toString();
}

/**
 * Import menu for the HR Leave Ledger: monthly "leave taken" summary files
 * (Emp No | Employee Name | EL | CL | SL ...). Pick a file -> it is checked and the period is
 * read from the title row -> review -> import. Each cell becomes a ledger debit; re-importing a
 * month posts only the difference.
 */
export default function LeaveImportPanel({ onImported, objButtonContainer }: LeaveImportPanelProps) {
  const objFileInputRef = useRef<HTMLInputElement | null>(null);
  const [objMenuAnchor, setObjMenuAnchor] = useState<HTMLElement | null>(null);
  const [blnBusy, setBlnBusy] = useState(false);
  const [strError, setStrError] = useState<string | null>(null);
  const [objFile, setObjFile] = useState<File | null>(null);
  const [objPreview, setObjPreview] = useState<LeaveImportPreviewResult | null>(null);
  const [intMonth, setIntMonth] = useState<number>(new Date().getMonth() + 1);
  const [intYear, setIntYear] = useState<number>(intCurrentYear);
  const [intLeaveYear, setIntLeaveYear] = useState<number>(intCurrentYear);
  const [strItemView, setStrItemView] = useState<ItemView | null>(null);
  const [objResult, setObjResult] = useState<LeaveImportCommitResult | null>(null);

  function applyPreview(objNext: LeaveImportPreviewResult) {
    setObjPreview(objNext);
    if (objNext.intMonth) setIntMonth(objNext.intMonth);
    if (objNext.intYear) setIntYear(objNext.intYear);
    setIntLeaveYear(objNext.intLeaveYear ?? objNext.intYear ?? intCurrentYear);
  }

  async function runPreview(objSource: File, objPeriod?: { intMonth: number; intYear: number; intLeaveYear?: number }) {
    try {
      setBlnBusy(true);
      setStrError(null);
      applyPreview(await leaveService.previewLeaveImport(objSource, objPeriod));
    } catch (objErr) {
      setObjPreview(null);
      setStrError((objErr as Error)?.message || "Failed to read the uploaded file.");
    } finally {
      setBlnBusy(false);
    }
  }

  async function handleFileSelected(objEvent: ChangeEvent<HTMLInputElement>) {
    const objPicked = objEvent.target.files?.[0];
    objEvent.target.value = "";
    if (!objPicked) return;
    setObjFile(objPicked);
    setObjResult(null);
    setObjPreview(null);
    await runPreview(objPicked);
  }

  async function handleDownloadTemplate() {
    try {
      setBlnBusy(true);
      await leaveService.downloadLeaveImportTemplate();
    } catch (objErr) {
      setStrError((objErr as Error)?.message || "Failed to download the import template.");
    } finally {
      setBlnBusy(false);
    }
  }

  function handleCancel() {
    setObjPreview(null);
    setObjFile(null);
    setStrError(null);
  }

  async function handleImport() {
    if (!objPreview || !objFile || !objPreview.intMonth || !objPreview.intYear) return;
    const lstCommit = objPreview.lstItems
      .filter((objItem) => objItem.blnValid && !objItem.blnUnchanged && objItem.intEmployeeID && objItem.intLeaveTypeID)
      .map((objItem) => ({
        intExcelRowNumber: objItem.intExcelRowNumber,
        intEmployeeID: objItem.intEmployeeID as number,
        intLeaveTypeID: objItem.intLeaveTypeID as number,
        decDays: objItem.decDays,
      }));
    if (lstCommit.length === 0) return;
    try {
      setBlnBusy(true);
      setStrError(null);
      const objCommit = await leaveService.commitLeaveImport({
        lstItems: lstCommit,
        intMonth: objPreview.intMonth,
        intYear: objPreview.intYear,
        intLeaveYear: objPreview.intLeaveYear ?? objPreview.intYear,
        strFileName: objFile.name,
      });
      setObjResult(objCommit);
      setObjPreview(null);
      setObjFile(null);
      if (objCommit.intCreated + objCommit.intUpdated > 0) onImported();
    } catch (objErr) {
      setStrError((objErr as Error)?.message || "Failed to import leave data.");
    } finally {
      setBlnBusy(false);
    }
  }

  const lstDialogItems: LeaveImportItem[] = (objPreview?.lstItems ?? []).filter((objItem) =>
    strItemView === "valid" ? objItem.blnValid && !objItem.blnUnchanged : strItemView === "unchanged" ? objItem.blnUnchanged : !objItem.blnValid,
  );
  const blnPeriodChanged = Boolean(
    objPreview && (objPreview.intMonth !== intMonth || objPreview.intYear !== intYear || (objPreview.intLeaveYear ?? objPreview.intYear) !== intLeaveYear),
  );
  const strPeriodLabel = objPreview?.intMonth && objPreview?.intYear ? `${lstMonthNames[objPreview.intMonth - 1]} ${objPreview.intYear}` : "";

  // Import button + menu (+ busy overlay). Rendered in place, or into objButtonContainer (e.g. a slot
  // in the screen's filter row) when the host passes one; preview/results stay below.
  const objImportControls = (
    <Box sx={{ display: "flex", justifyContent: "flex-end", alignItems: "center" }}>
      <BlockingLoader blnOpen={blnBusy} strLabel="Please wait..." />
      <Button
        id="leave-ledger-import-menu-button"
        data-control-id="leave-ledger.import.menu.button"
        className={styles.secondaryButton}
        startIcon={<UploadFileIcon />}
        endIcon={<KeyboardArrowDownRoundedIcon />}
        aria-haspopup="menu"
        aria-expanded={Boolean(objMenuAnchor)}
        onClick={(objEvent) => setObjMenuAnchor(objEvent.currentTarget)}
      >
        Import
      </Button>
      <Menu
        anchorEl={objMenuAnchor}
        open={Boolean(objMenuAnchor)}
        onClose={() => setObjMenuAnchor(null)}
        MenuListProps={{ "aria-labelledby": "leave-ledger-import-menu-button" }}
      >
        <MenuItem
          data-control-id="leave-ledger.import.download-template.button"
          onClick={() => {
            setObjMenuAnchor(null);
            void handleDownloadTemplate();
          }}
        >
          <ListItemIcon>
            <DownloadIcon fontSize="small" />
          </ListItemIcon>
          Download Template
        </MenuItem>
        <MenuItem
          data-control-id="leave-ledger.import.import-data.button"
          onClick={() => {
            setObjMenuAnchor(null);
            objFileInputRef.current?.click();
          }}
        >
          <ListItemIcon>
            <UploadFileIcon fontSize="small" />
          </ListItemIcon>
          Import Leave Taken
        </MenuItem>
      </Menu>
      <input
        ref={objFileInputRef}
        type="file"
        accept=".xlsx,.xlsm,.xls,.csv"
        hidden
        onChange={handleFileSelected}
        data-control-id="leave-ledger.import.file-input"
      />
    </Box>
  );
  const blnPortalMode = objButtonContainer !== undefined;
  const blnHasInlineContent = Boolean(strError || objPreview || objResult);

  return (
    <Box sx={{ position: "relative", display: blnPortalMode && !blnHasInlineContent ? "none" : "flex", flexDirection: "column", gap: 1 }}>
      {blnPortalMode ? (objButtonContainer ? createPortal(objImportControls, objButtonContainer) : null) : objImportControls}


      {strError ? (
        <Alert severity="error" onClose={() => setStrError(null)}>
          {strError}
        </Alert>
      ) : null}

      {objPreview ? (
        <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }} data-control-id="leave-ledger.import.review">
          <Typography sx={{ fontSize: "12px", color: "#475569", mb: 1 }}>
            {objFile?.name}:{" "}
            {objPreview.blnNeedsPeriod
              ? "The month could not be read from the file title. Choose it below."
              : `Leave taken in ${strPeriodLabel}. Check the period, then import the valid rows.`}
          </Typography>

          <Box sx={{ display: "flex", gap: 1.25, flexWrap: "wrap", alignItems: "center", mb: objPreview.blnNeedsPeriod ? 0 : 1 }}>
            <TextField className="app-mui-text-field" select size="small" label="Month" value={String(intMonth)} sx={{ minWidth: 140 }} onChange={(objEvent) => setIntMonth(Number(objEvent.target.value))}>
              {lstMonthNames.map((strName, intIndex) => (
                <MenuItem key={strName} value={String(intIndex + 1)}>
                  {strName}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              className="app-mui-text-field"
              select
              size="small"
              label="Year"
              value={String(intYear)}
              sx={{ minWidth: 100 }}
              onChange={(objEvent) => {
                setIntYear(Number(objEvent.target.value));
                setIntLeaveYear(Number(objEvent.target.value));
              }}
            >
              {lstYearOptions.map((intOption) => (
                <MenuItem key={intOption} value={String(intOption)}>
                  {intOption}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              className="app-mui-text-field"
              select
              size="small"
              label="Balance (Leave Year)"
              value={String(intLeaveYear)}
              sx={{ minWidth: 150 }}
              onChange={(objEvent) => setIntLeaveYear(Number(objEvent.target.value))}
            >
              {lstYearOptions.map((intOption) => (
                <MenuItem key={intOption} value={String(intOption)}>
                  {intOption}
                </MenuItem>
              ))}
            </TextField>
            {objPreview.blnNeedsPeriod || blnPeriodChanged ? (
              <Button
                className={styles.primaryButton}
                disabled={!objFile}
                onClick={() => objFile && runPreview(objFile, { intMonth, intYear, intLeaveYear })}
                data-control-id="leave-ledger.import.apply-period.button"
              >
                {objPreview.blnNeedsPeriod ? "Check File" : "Re-check for this period"}
              </Button>
            ) : null}
          </Box>

          {!objPreview.blnNeedsPeriod ? (
            <>
              {objPreview.lstIgnoredColumns.length > 0 ? (
                <Alert severity="info" sx={{ mb: 1 }}>
                  Ignored columns (no matching Leave Type): {objPreview.lstIgnoredColumns.join(", ")}
                </Alert>
              ) : null}
              <Box sx={{ display: "flex", gap: 1.25, flexWrap: "wrap", alignItems: "center" }}>
                <Chip size="small" label={`Total: ${objPreview.intTotal}`} />
                <Chip
                  size="small"
                  color="success"
                  clickable={objPreview.intValid > 0}
                  onClick={objPreview.intValid > 0 ? () => setStrItemView("valid") : undefined}
                  data-control-id="leave-ledger.import.valid.chip"
                  label={`To post: ${objPreview.intValid}`}
                />
                {objPreview.intUnchanged > 0 ? (
                  <Chip
                    size="small"
                    clickable
                    onClick={() => setStrItemView("unchanged")}
                    data-control-id="leave-ledger.import.unchanged.chip"
                    label={`Already imported: ${objPreview.intUnchanged}`}
                  />
                ) : null}
                <Chip
                  size="small"
                  color="error"
                  clickable={objPreview.intErrors > 0}
                  onClick={objPreview.intErrors > 0 ? () => setStrItemView("errors") : undefined}
                  data-control-id="leave-ledger.import.invalid.chip"
                  label={`Invalid: ${objPreview.intErrors}`}
                />
                <Button className={styles.primaryButton} disabled={objPreview.intValid === 0 || blnPeriodChanged} onClick={handleImport} data-control-id="leave-ledger.import.import-valid.button">
                  Import Valid Rows
                </Button>
                <Button className={styles.secondaryButton} onClick={handleCancel} data-control-id="leave-ledger.import.cancel.button">
                  Cancel
                </Button>
              </Box>
            </>
          ) : null}
        </Box>
      ) : null}

      {objResult ? (
        <Alert severity={objResult.intSkipped > 0 ? "warning" : "success"} onClose={() => setObjResult(null)} data-control-id="leave-ledger.import.result">
          {objResult.strFileName}: Import complete - {objResult.intCreated} posted, {objResult.intUpdated} corrected, {objResult.intUnchanged} unchanged,{" "}
          {objResult.intSkipped} skipped.
          {objResult.lstFailures.length > 0 ? (
            <Box component="ul" sx={{ mt: 0.5, mb: 0, pl: 2 }}>
              {objResult.lstFailures.map((objFailure) => (
                <li key={`${objFailure.intExcelRowNumber}-${objFailure.strMessage}`}>
                  Row {objFailure.intExcelRowNumber}: {objFailure.strMessage}
                </li>
              ))}
            </Box>
          ) : null}
        </Alert>
      ) : null}

      <Dialog open={strItemView !== null} onClose={() => setStrItemView(null)} maxWidth="lg" fullWidth>
        <DialogTitle>
          {strItemView === "valid" ? "Leave to post" : strItemView === "unchanged" ? "Already imported (no change)" : "Invalid rows"}: {lstDialogItems.length}
        </DialogTitle>
        <DialogContent dividers>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>Row</TableCell>
                <TableCell>Employee Code</TableCell>
                <TableCell>Employee Name</TableCell>
                {strItemView === "errors" ? (
                  <>
                    <TableCell>Leave Type</TableCell>
                    <TableCell>Error</TableCell>
                  </>
                ) : (
                  <>
                    <TableCell>Leave Type</TableCell>
                    <TableCell align="right">Days in file</TableCell>
                    <TableCell align="right">Already imported</TableCell>
                    <TableCell align="right">To post</TableCell>
                    <TableCell align="right">Balance after</TableCell>
                    <TableCell>Note</TableCell>
                  </>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {lstDialogItems.map((objItem) => (
                <TableRow key={`${objItem.intExcelRowNumber}-${objItem.strLeaveTypeCode ?? "x"}`}>
                  <TableCell>{objItem.intExcelRowNumber}</TableCell>
                  <TableCell>{objItem.strEmployeeCode}</TableCell>
                  <TableCell>{objItem.strEmployeeName ?? "-"}</TableCell>
                  <TableCell>{objItem.strLeaveTypeCode ?? "-"}</TableCell>
                  {strItemView === "errors" ? (
                    <TableCell>{objItem.strErrorMessage ?? "-"}</TableCell>
                  ) : (
                    <>
                      <TableCell align="right">{formatDays(objItem.decDays)}</TableCell>
                      <TableCell align="right">{formatDays(objItem.decAlreadyImported)}</TableCell>
                      <TableCell align="right">{objItem.decChange > 0 ? `-${formatDays(objItem.decChange)}` : objItem.decChange < 0 ? `+${formatDays(-objItem.decChange)}` : "0"}</TableCell>
                      <TableCell align="right">{objItem.decBalanceAfter === null ? "-" : formatDays(objItem.decBalanceAfter)}</TableCell>
                      <TableCell>{objItem.strWarning ?? (objItem.decAlreadyImported > 0 && objItem.decChange !== 0 ? "Correction of earlier import" : "")}</TableCell>
                    </>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStrItemView(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
