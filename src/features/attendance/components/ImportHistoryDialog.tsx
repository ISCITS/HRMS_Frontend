"use client";

import { useCallback, useEffect, useState } from "react";

import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";

import { attendanceService } from "@/features/attendance/services/attendanceService";
import type { ImportFileLogList } from "@/features/attendance/types";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";

const lstModules: { strCode: string; strLabel: string }[] = [
  { strCode: "ATTENDANCE", strLabel: "Attendance" },
  { strCode: "EMPLOYEE", strLabel: "Employee" },
  { strCode: "MONTHLY_TAX", strLabel: "Monthly Tax" },
  { strCode: "PAYROLL_ARREAR", strLabel: "Payroll Arrear" },
  { strCode: "PAYROLL_TDS", strLabel: "Payroll TDS" },
  { strCode: "PAYROLL_PAYABLE_DAYS", strLabel: "Payroll Payable Days" },
  { strCode: "VARIABLE_PAY", strLabel: "Variable Pay" },
  { strCode: "LEAVE", strLabel: "Leave Taken" },
];

const intPageSize = 50;

function formatSize(intBytes: number | null) {
  if (intBytes === null || intBytes === undefined) return "-";
  return intBytes < 1024 * 1024 ? `${(intBytes / 1024).toFixed(1)} KB` : `${(intBytes / (1024 * 1024)).toFixed(1)} MB`;
}

const show = (intValue: number | null) => (intValue === null || intValue === undefined ? "-" : intValue);

type ImportHistoryDialogProps = { blnOpen: boolean; onClose: () => void };

/** Every file uploaded to a bulk-import screen: who, when, which module and what came of it. */
export default function ImportHistoryDialog({ blnOpen, onClose }: ImportHistoryDialogProps) {
  const { t } = useModuleLabels("attendance", "Unable to load attendance labels.");
  const [strModule, setStrModule] = useState("");
  const [intPage, setIntPage] = useState(1);
  const [objList, setObjList] = useState<ImportFileLogList | null>(null);
  const [strError, setStrError] = useState("");
  const [blnLoading, setBlnLoading] = useState(false);

  const load = useCallback(async () => {
    setBlnLoading(true);
    setStrError("");
    try {
      setObjList(await attendanceService.listImportLog(strModule || undefined, intPage, intPageSize));
    } catch (objError) {
      setStrError((objError as Error)?.message || t("import_history_failed", "Unable to load import history."));
    } finally {
      setBlnLoading(false);
    }
  }, [strModule, intPage, t]);

  useEffect(() => {
    if (blnOpen) void load();
  }, [blnOpen, load]);

  const intTotalPages = Math.max(1, Math.ceil((objList?.intTotal ?? 0) / intPageSize));

  return (
    <Dialog open={blnOpen} onClose={onClose} maxWidth="xl" fullWidth>
      <DialogTitle>{t("import_history", "Import History")}</DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", mb: 1.5 }}>
          <TextField
            select
            size="small"
            sx={{ minWidth: 220 }}
            label={t("module", "Module")}
            value={strModule}
            onChange={(objEvent) => { setStrModule(objEvent.target.value); setIntPage(1); }}
            inputProps={{ "data-control-id": "attendance.import-history.module.select" }}
          >
            <MenuItem value="">{t("all_modules", "All modules")}</MenuItem>
            {lstModules.map((objModule) => (
              <MenuItem key={objModule.strCode} value={objModule.strCode}>{objModule.strLabel}</MenuItem>
            ))}
          </TextField>
          <Button onClick={() => void load()} disabled={blnLoading}>{t("refresh", "Refresh")}</Button>
          <Typography variant="caption" color="text.secondary">
            {t("total", "Total")}: {objList?.intTotal ?? 0}
          </Typography>
        </Box>
        {strError && <Alert severity="error" sx={{ mb: 1 }}>{strError}</Alert>}
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell>{t("uploaded_on", "Uploaded On")}</TableCell>
              <TableCell>{t("module", "Module")}</TableCell>
              <TableCell>{t("file_name", "File Name")}</TableCell>
              <TableCell>{t("size", "Size")}</TableCell>
              <TableCell>{t("uploaded_by", "Uploaded By")}</TableCell>
              <TableCell>{t("source", "Source")}</TableCell>
              <TableCell>{t("status", "Status")}</TableCell>
              <TableCell align="right">{t("total", "Total")}</TableCell>
              <TableCell align="right">{t("invalid_rows", "Invalid")}</TableCell>
              <TableCell align="right">{t("created", "Created")}</TableCell>
              <TableCell align="right">{t("updated", "Updated")}</TableCell>
              <TableCell align="right">{t("skipped", "Skipped")}</TableCell>
              <TableCell>{t("message", "Message")}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {(objList?.lstItems ?? []).map((objItem) => (
              <TableRow key={objItem.intID}>
                <TableCell>{new Date(objItem.dtUploadedOn).toLocaleString()}</TableCell>
                <TableCell>{lstModules.find((objModule) => objModule.strCode === objItem.strModuleCode)?.strLabel ?? objItem.strModuleCode}</TableCell>
                <TableCell>{objItem.strFileName}</TableCell>
                <TableCell>{formatSize(objItem.intFileSizeBytes)}</TableCell>
                <TableCell>{objItem.strUploadedByName ?? "-"}</TableCell>
                <TableCell>{objItem.strSourceCode}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    color={objItem.strStatusCode === "COMMITTED" ? "success" : objItem.strStatusCode === "FAILED" ? "error" : "default"}
                    label={objItem.strStatusCode}
                  />
                </TableCell>
                <TableCell align="right">{show(objItem.intTotalRows)}</TableCell>
                <TableCell align="right">{show(objItem.intInvalidRows)}</TableCell>
                <TableCell align="right">{show(objItem.intCreatedCount)}</TableCell>
                <TableCell align="right">{show(objItem.intUpdatedCount)}</TableCell>
                <TableCell align="right">{show(objItem.intSkippedCount)}</TableCell>
                <TableCell>{objItem.strMessage ?? ""}</TableCell>
              </TableRow>
            ))}
            {!blnLoading && (objList?.lstItems.length ?? 0) === 0 && (
              <TableRow>
                <TableCell colSpan={13}>{t("no_import_history", "No files have been uploaded yet.")}</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </DialogContent>
      <DialogActions>
        <Button disabled={intPage <= 1 || blnLoading} onClick={() => setIntPage((intValue) => intValue - 1)}>{t("previous", "Previous")}</Button>
        <Typography variant="caption">{intPage} / {intTotalPages}</Typography>
        <Button disabled={intPage >= intTotalPages || blnLoading} onClick={() => setIntPage((intValue) => intValue + 1)}>{t("next", "Next")}</Button>
        <Button onClick={onClose}>{t("close", "Close")}</Button>
      </DialogActions>
    </Dialog>
  );
}
