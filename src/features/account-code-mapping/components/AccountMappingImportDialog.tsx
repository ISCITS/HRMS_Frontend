"use client";

import UploadFileIcon from "@mui/icons-material/UploadFile";
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { type ChangeEvent, useEffect, useRef, useState } from "react";

import { AutoSelectSingleOption, selectClearAdornment } from "@/Common/components/SelectSingleOptionHelpers";
import { DottedLoader } from "@/components/shared/BlockingLoader";
import {
  accountCodeMappingService,
  type AccountCodeOptions,
  type AccountMappingImportPreview,
} from "@/features/account-code-mapping/services/accountCodeMappingService";

type Props = {
  blnOpen: boolean;
  lstEntities: AccountCodeOptions["lstEntities"];
  /** The site open on the screen. */
  strDefaultEntityID: string;
  onClose: () => void;
  onImported: (strMessage: string, strEntityID: string) => void;
};

const dicStatusColor = { New: "success", Update: "warning", "No Change": "default", Error: "error" } as const;

/** Account Configuration > Import: pick the site and the client's Excel, check it, then import. */
export default function AccountMappingImportDialog({ blnOpen, lstEntities, strDefaultEntityID, onClose, onImported }: Props) {
  const objFileInputRef = useRef<HTMLInputElement | null>(null);
  const [strEntityID, setStrEntityID] = useState("");
  const [objFile, setObjFile] = useState<File | null>(null);
  const [objPreview, setObjPreview] = useState<AccountMappingImportPreview | null>(null);
  const [strError, setStrError] = useState("");
  const [blnBusy, setBlnBusy] = useState(false);

  useEffect(() => {
    if (!blnOpen) return;
    // Rule: a single site is pre-selected (done here because this reset runs after the select mounts).
    setStrEntityID(strDefaultEntityID || (lstEntities.length === 1 ? String(lstEntities[0].intID) : ""));
    setObjFile(null);
    setObjPreview(null);
    setStrError("");
    // Reset only when the dialog opens; lstEntities is a fresh array on every parent render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnOpen]);

  async function run(fnWork: () => Promise<void>) {
    setBlnBusy(true);
    setStrError("");
    try {
      await fnWork();
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Request failed.");
    } finally {
      setBlnBusy(false);
    }
  }

  function check(strNextEntityID: string, objNextFile: File) {
    setObjPreview(null);
    void run(async () => setObjPreview(await accountCodeMappingService.previewImport(Number(strNextEntityID), objNextFile)));
  }

  function handleSiteChanged(strNextEntityID: string) {
    setStrEntityID(strNextEntityID);
    if (objFile) check(strNextEntityID, objFile);
  }

  function handleFileSelected(objEvent: ChangeEvent<HTMLInputElement>) {
    const objSelected = objEvent.target.files?.[0] ?? null;
    objEvent.target.value = "";
    if (!objSelected) return;
    setObjFile(objSelected);
    check(strEntityID, objSelected);
  }

  function handleImport() {
    if (!objFile) return;
    void run(async () => {
      const objResult = await accountCodeMappingService.commitImport(Number(strEntityID), objFile);
      onImported(
        `Import complete: ${objResult.intCreatedCount} added, ${objResult.intUpdatedCount} updated, ${objResult.intUnchangedCount} unchanged` +
        `${objResult.intSkippedCount ? `, ${objResult.intSkippedCount} skipped with errors` : ""}.`,
        strEntityID,
      );
    });
  }

  const intImportCount = objPreview ? objPreview.intNewCount + objPreview.intUpdateCount : 0;
  const lstUnlinked = objPreview?.lstPayCodes.filter((objPayCode) => !objPayCode.lstComponentKeys.length) ?? [];

  return (
    <Dialog open={blnOpen} onClose={() => !blnBusy && onClose()} maxWidth="lg" fullWidth data-controlid="account-code-mapping.import.dialog">
      <DialogTitle>Import Account Code Mapping</DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: "flex", gap: 2, mb: 2, flexWrap: "wrap", alignItems: "center" }}>
          <AutoSelectSingleOption lstValues={lstEntities.map((objEntity) => String(objEntity.intID))} value={strEntityID} onSelect={setStrEntityID} blnDisabled={blnBusy} />
          <TextField
            className="app-mui-text-field"
            select
            size="small"
            required
            label="Site"
            value={strEntityID}
            onChange={(objEvent) => handleSiteChanged(objEvent.target.value)}
            InputProps={{ endAdornment: selectClearAdornment(strEntityID, () => { setStrEntityID(""); setObjPreview(null); }, blnBusy, "Site") }}
            disabled={blnBusy}
            inputProps={{ "data-controlid": "account-code-mapping.import.site.select" }}
            sx={{ minWidth: 280 }}
          >
            {lstEntities.map((objEntity) => <MenuItem key={objEntity.intID} value={String(objEntity.intID)}>{objEntity.strEntityName}</MenuItem>)}
          </TextField>
          <Button className="app-btn app-btn-outline" startIcon={<UploadFileIcon />} disabled={blnBusy || !strEntityID} onClick={() => objFileInputRef.current?.click()} data-controlid="account-code-mapping.import.upload.button">
            Choose Excel File
          </Button>
          <input ref={objFileInputRef} type="file" accept=".xls,.xlsx" hidden onChange={handleFileSelected} />
          {objFile ? <Typography variant="body2" color="text.secondary">{objFile.name}</Typography> : null}
          {blnBusy ? <DottedLoader /> : null}
        </Box>
        {strError ? <Alert severity="error" sx={{ mb: 2 }} onClose={() => setStrError("")}>{strError}</Alert> : null}

        {objPreview ? (
          <>
            <Box sx={{ display: "flex", gap: 1, mb: 1.5, flexWrap: "wrap" }}>
              <Chip label={`Site in file: ${objPreview.strFileSite || "-"}`} />
              <Chip label={`Rows: ${objPreview.intRowCount}`} />
              <Chip color="success" label={`New: ${objPreview.intNewCount}`} />
              <Chip color="warning" label={`Updates: ${objPreview.intUpdateCount}`} />
              <Chip label={`No change: ${objPreview.intNoChangeCount}`} />
              {objPreview.intErrorCount ? <Chip color="error" label={`Errors: ${objPreview.intErrorCount}`} /> : null}
            </Box>
            {lstUnlinked.length ? (
              <Alert severity="warning" sx={{ mb: 1.5 }}>
                No salary component uses {lstUnlinked.map((objPayCode) => `${objPayCode.strPayCode} ${objPayCode.strDescription}`).join(", ")}. If payroll has one, choose this client pay code for it in the Pay Codes tab.
              </Alert>
            ) : null}
            <Box sx={{ maxHeight: 420, overflow: "auto" }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    {["Row", "Pay Code", "Description", "Payment Mode", "Employee Category", "Dr. Account Code", "Cr. Account Code", "Status", "Notes"].map((strHeader) => <TableCell key={strHeader}>{strHeader}</TableCell>)}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {objPreview.lstRows.map((objRow) => (
                    <TableRow key={objRow.intExcelRowNumber}>
                      <TableCell>{objRow.intExcelRowNumber}</TableCell>
                      <TableCell>{objRow.strPayCode}</TableCell>
                      <TableCell>{objRow.strDescription}</TableCell>
                      <TableCell>{objRow.strPaymentMode}</TableCell>
                      <TableCell>{objRow.strEmployeeCategory}</TableCell>
                      <TableCell>{objRow.strDrAccountCode}</TableCell>
                      <TableCell>{objRow.strCrAccountCode}</TableCell>
                      <TableCell><Chip size="small" color={dicStatusColor[objRow.strStatus]} label={objRow.strStatus} /></TableCell>
                      <TableCell>{objRow.lstMessages.join(" ")}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          </>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button className="app-btn app-btn-outline" onClick={onClose} disabled={blnBusy}>Close</Button>
        <Button className="app-btn app-btn-primary" onClick={handleImport} disabled={blnBusy || !intImportCount} data-controlid="account-code-mapping.import.confirm.button">
          Import{intImportCount ? ` (${intImportCount})` : ""}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
