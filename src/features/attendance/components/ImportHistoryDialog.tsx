"use client";

import { useCallback, useEffect, useState } from "react";

import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";

import CommonTable from "@/Common/components/CommonTable";
import styles from "@/components/master/MasterScreen.module.css";
import { dicMasterRowSx } from "@/components/master/MasterListUi";
import { attendanceService } from "@/features/attendance/services/attendanceService";
import type { ImportFileLogItem } from "@/features/attendance/types";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";

const strAttendanceModule = "ATTENDANCE";
const intFetchSize = 100; // backend caps a page at 100 rows

function formatSize(intBytes: number | null) {
  if (intBytes === null || intBytes === undefined) return "-";
  return intBytes < 1024 * 1024 ? `${(intBytes / 1024).toFixed(1)} KB` : `${(intBytes / (1024 * 1024)).toFixed(1)} MB`;
}

const show = (intValue: number | null) => (intValue === null || intValue === undefined ? "-" : intValue);

function formatDateTime(strValue: string) {
  const dtValue = new Date(strValue);
  return Number.isNaN(dtValue.getTime()) ? strValue : dtValue.toLocaleString();
}

type ImportHistoryDialogProps = { blnOpen: boolean; onClose: () => void };

/** Every attendance file uploaded: who, when and what came of it. */
export default function ImportHistoryDialog({ blnOpen, onClose }: ImportHistoryDialogProps) {
  const { t } = useModuleLabels("attendance", "Unable to load attendance labels.");
  const [lstItems, setLstItems] = useState<ImportFileLogItem[]>([]);
  const [strError, setStrError] = useState("");
  const [blnLoading, setBlnLoading] = useState(false);

  const load = useCallback(async () => {
    setBlnLoading(true);
    setStrError("");
    try {
      const objFirst = await attendanceService.listImportLog(strAttendanceModule, 1, intFetchSize);
      const lstAll = [...objFirst.lstItems];
      for (let intNext = 2; lstAll.length < objFirst.intTotal && intNext <= 50; intNext += 1) {
        const objNext = await attendanceService.listImportLog(strAttendanceModule, intNext, intFetchSize);
        if (objNext.lstItems.length === 0) break;
        lstAll.push(...objNext.lstItems);
      }
      setLstItems(lstAll);
    } catch (objError) {
      setStrError((objError as Error)?.message || t("import_history_failed", "Unable to load import history."));
    } finally {
      setBlnLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (blnOpen) void load();
  }, [blnOpen, load]);

  const noWrap = { whiteSpace: "nowrap" } as const;

  return (
    <Dialog open={blnOpen} onClose={onClose} maxWidth="xl" fullWidth>
      <DialogTitle>{t("import_history", "Import History")}</DialogTitle>
      <DialogContent dividers>
        {strError && <Alert severity="error" sx={{ mb: 1 }}>{strError}</Alert>}
        <CommonTable
          columns={[
            { field: "uploadedOn", headerName: t("uploaded_on", "Uploaded On"), width: 180, sortAccessor: (objRow) => objRow.uploadedSort },
            { field: "fileName", headerName: t("file_name", "File Name"), width: 280, sortAccessor: (objRow) => objRow.fileSort },
            { field: "size", headerName: t("size", "Size"), width: 90 },
            { field: "uploadedBy", headerName: t("uploaded_by", "Uploaded By"), width: 140 },
            { field: "source", headerName: t("source", "Source"), width: 110 },
            { field: "status", headerName: t("status", "Status"), width: 130, sortAccessor: (objRow) => objRow.statusSort },
            { field: "total", headerName: t("total", "Total"), width: 80, align: "right", sortAccessor: (objRow) => objRow.totalSort },
            { field: "invalid", headerName: t("invalid_rows", "Invalid"), width: 80, align: "right" },
            { field: "created", headerName: t("created", "Created"), width: 90, align: "right" },
            { field: "updated", headerName: t("updated", "Updated"), width: 90, align: "right" },
            { field: "skipped", headerName: t("skipped", "Skipped"), width: 90, align: "right" },
            { field: "message", headerName: t("message", "Message"), width: 240 },
          ]}
          toolbarLeft={
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
              <Button className={styles.secondaryButton} onClick={() => void load()} disabled={blnLoading}>{t("refresh", "Refresh")}</Button>
              <Typography variant="caption" color="text.secondary">{t("total", "Total")}: {lstItems.length}</Typography>
            </Box>
          }
          rows={lstItems.map((objItem) => ({
            intID: objItem.intID,
            uploadedOn: <Box component="span" sx={noWrap}>{formatDateTime(objItem.dtUploadedOn)}</Box>,
            uploadedSort: objItem.dtUploadedOn,
            fileName: objItem.strFileName,
            fileSort: objItem.strFileName,
            size: <Box component="span" sx={noWrap}>{formatSize(objItem.intFileSizeBytes)}</Box>,
            uploadedBy: objItem.strUploadedByName ?? "-",
            source: objItem.strSourceCode,
            status: (
              <Chip
                size="small"
                color={objItem.strStatusCode === "COMMITTED" ? "success" : objItem.strStatusCode === "FAILED" ? "error" : "default"}
                label={objItem.strStatusCode}
              />
            ),
            statusSort: objItem.strStatusCode,
            total: show(objItem.intTotalRows),
            totalSort: objItem.intTotalRows ?? -1,
            invalid: show(objItem.intInvalidRows),
            created: show(objItem.intCreatedCount),
            updated: show(objItem.intUpdatedCount),
            skipped: show(objItem.intSkippedCount),
            message: objItem.strMessage ?? "",
          }))}
          rowIdField="intID"
          defaultPageSize={10}
          pageSizeOptions={[10, 25, 50, 100]}
          showPaginationSummary
          minTableWidth={1500}
          persistState={false}
          emptyMessage={t("no_import_history", "No attendance files have been uploaded yet.")}
          testIdPrefix="attendance.import-history.list"
          hideRowClickHint
          getRowSx={() => dicMasterRowSx}
          sx={{ p: 0, boxShadow: "none", background: "transparent" }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t("close", "Close")}</Button>
      </DialogActions>
    </Dialog>
  );
}
