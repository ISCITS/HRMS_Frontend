"use client";

import DownloadIcon from "@mui/icons-material/Download";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { useMemo, useRef, useState, type ChangeEvent } from "react";

import BlockingLoader from "@/components/shared/BlockingLoader";
import { employeeSeparationService } from "@/features/employeeSeparation/services/employeeSeparationService";
import type { SeparationImportPreview, SeparationImportRow } from "@/features/employeeSeparation/types";
import { formatDisplayDate } from "@/features/employeeSeparation/utils";

const INT_MAX_FILE_BYTES = 5 * 1024 * 1024;

type Props = {
  blnOpen: boolean;
  onClose: () => void;
  onImported: (intCreated: number) => void;
};

/** Rows needing attention first: errors, then warnings, then the rest in file order. */
function rowRank(objRow: SeparationImportRow): number {
  if (objRow.lstErrors.length) return 0;
  return objRow.lstWarnings.length ? 1 : 2;
}

function RowStatus({ objRow }: { objRow: SeparationImportRow }) {
  if (objRow.lstErrors.length) return <Chip size="small" color="error" label="Error" />;
  if (objRow.lstWarnings.length) return <Chip size="small" color="warning" label="Warning" />;
  return <Chip size="small" color="success" label="Ready" />;
}

export default function SeparationImportDialog({ blnOpen, onClose, onImported }: Props) {
  const objFileInputRef = useRef<HTMLInputElement | null>(null);
  const [strBusy, setStrBusy] = useState("");
  const [strFileName, setStrFileName] = useState("");
  const [objPreview, setObjPreview] = useState<SeparationImportPreview | null>(null);
  const [blnAcknowledged, setBlnAcknowledged] = useState(false);
  const [strError, setStrError] = useState("");

  const lstRows = useMemo(() => [...(objPreview?.lstRows ?? [])].sort((objA, objB) => rowRank(objA) - rowRank(objB)), [objPreview]);
  const objSummary = objPreview?.objSummary;
  const intValid = objSummary?.intValidRows ?? 0;
  const blnNeedsAcknowledge = (objSummary?.intWarningRows ?? 0) > 0;

  function reset() {
    setStrFileName("");
    setObjPreview(null);
    setBlnAcknowledged(false);
    setStrError("");
  }

  function handleClose() {
    if (strBusy) return;
    reset();
    onClose();
  }

  async function run(strLabel: string, strFallback: string, fnWork: () => Promise<void>) {
    setStrError("");
    setStrBusy(strLabel);
    try {
      await fnWork();
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : strFallback);
    } finally {
      setStrBusy("");
    }
  }

  function handleFileSelected(objEvent: ChangeEvent<HTMLInputElement>) {
    const objFile = objEvent.target.files?.[0];
    objEvent.target.value = ""; // the same file can be picked again after fixing it
    if (!objFile) return;
    reset();
    if (!objFile.name.toLowerCase().endsWith(".xlsx")) {
      setStrError("Only .xlsx files can be imported. Use the template downloaded from this screen.");
      return;
    }
    if (objFile.size > INT_MAX_FILE_BYTES) {
      setStrError("The file is larger than 5 MB.");
      return;
    }
    setStrFileName(objFile.name);
    void run("Checking the file...", "Unable to read the uploaded file.", async () => setObjPreview(await employeeSeparationService.previewImport(objFile)));
  }

  function handleImport() {
    if (!objPreview) return;
    void run("Activating separations...", "Import failed.", async () => {
      const objResult = await employeeSeparationService.commitImport(objPreview, blnAcknowledged);
      reset();
      onImported(objResult.intCreated);
    });
  }

  return (
    <Dialog open={blnOpen} onClose={handleClose} maxWidth="lg" fullWidth data-controlid="employee-separations.import.dialog">
      <BlockingLoader blnOpen={Boolean(strBusy)} strLabel={strBusy} />
      <DialogTitle>Import Separations</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ flexWrap: "wrap", rowGap: 1 }}>
            <Button variant="outlined" startIcon={<DownloadIcon />} disabled={Boolean(strBusy)} onClick={() => void run("Preparing the template...", "Unable to download the template.", () => employeeSeparationService.downloadImportTemplate())} controlId="employee-separations.import.template.button">
              Download Template
            </Button>
            <Button variant="contained" startIcon={<UploadFileIcon />} disabled={Boolean(strBusy)} onClick={() => objFileInputRef.current?.click()} controlId="employee-separations.import.upload.button">
              Upload File
            </Button>
            <input ref={objFileInputRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={handleFileSelected} data-controlid="employee-separations.import.file-input" />
            <Typography variant="body2" color="text.secondary">{strFileName || "No file selected (.xlsx, up to 500 rows)"}</Typography>
          </Stack>

          {strError ? <Alert severity="error" sx={{ whiteSpace: "pre-line" }} onClose={() => setStrError("")} data-controlid="employee-separations.import.error.alert">{strError}</Alert> : null}

          {objSummary ? (
            <>
              <Typography sx={{ fontWeight: 700 }} data-controlid="employee-separations.import.summary">
                {objSummary.intTotalRows} row(s) in the file: {intValid} can be imported
                {objSummary.intWarningRows ? ` (${objSummary.intWarningRows} with warnings)` : ""}, {objSummary.intInvalidRows} with errors
                {objSummary.intInvalidRows ? " (will not be imported)" : ""}.
              </Typography>
              <TableContainer sx={{ maxHeight: 420, border: "1px solid #e2e8f0", borderRadius: "8px" }}>
                <Table size="small" stickyHeader data-controlid="employee-separations.import.rows.table">
                  <TableHead>
                    <TableRow>
                      <TableCell>Row</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Employee</TableCell>
                      <TableCell>Separation Type</TableCell>
                      <TableCell>Resignation Date</TableCell>
                      <TableCell>Last Working Date</TableCell>
                      <TableCell>Payroll Exclusion From</TableCell>
                      <TableCell sx={{ minWidth: 280 }}>Errors / Warnings</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {lstRows.map((objRow) => (
                      <TableRow key={objRow.intExcelRowNumber} hover>
                        <TableCell>{objRow.intExcelRowNumber}</TableCell>
                        <TableCell><RowStatus objRow={objRow} /></TableCell>
                        <TableCell>
                          {objRow.strEmployeeCode || "-"}
                          <Typography component="span" sx={{ display: "block", fontSize: "0.75rem", color: "#64748b" }}>{objRow.strEmployeeName}</Typography>
                        </TableCell>
                        <TableCell>{objRow.strSeparationTypeLabel || "-"}</TableCell>
                        <TableCell>{formatDisplayDate(objRow.dtResignationDate)}</TableCell>
                        <TableCell>{formatDisplayDate(objRow.dtLastWorkingDate)}</TableCell>
                        <TableCell>{objRow.lstErrors.length ? "-" : objRow.strExclusionFromMonthLabel || "-"}</TableCell>
                        <TableCell sx={{ fontSize: "0.8rem" }}>
                          {objRow.lstErrors.map((strMessage) => <Box key={strMessage} sx={{ color: "#b91c1c" }}>{strMessage}</Box>)}
                          {objRow.lstWarnings.map((strMessage) => <Box key={strMessage} sx={{ color: "#b45309" }}>{strMessage}</Box>)}
                          {!objRow.lstErrors.length && !objRow.lstWarnings.length ? "-" : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              {blnNeedsAcknowledge ? (
                <FormControlLabel
                  control={<Checkbox size="small" checked={blnAcknowledged} onChange={(objEvent) => setBlnAcknowledged(objEvent.target.checked)} controlId="employee-separations.import.acknowledge.checkbox" />}
                  label="I have reviewed these warnings."
                />
              ) : null}
            </>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose} disabled={Boolean(strBusy)} controlId="employee-separations.import.cancel.button">Cancel</Button>
        <Button variant="contained" onClick={handleImport} disabled={Boolean(strBusy) || intValid === 0 || (blnNeedsAcknowledge && !blnAcknowledged)} controlId="employee-separations.import.confirm.button">
          {intValid ? `Activate ${intValid} Separation${intValid === 1 ? "" : "s"}` : "Activate Separations"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
