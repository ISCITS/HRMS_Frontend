"use client";

import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { Alert, Box, Chip, CircularProgress, Dialog, DialogContent, DialogTitle, IconButton, Typography } from "@mui/material";
import { useEffect, useState, type ReactNode } from "react";

import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import { ChangeValue, fieldLabel, type AuditTranslate } from "@/features/audit-trail/components/AuditShared";
import { auditTrailService } from "@/features/audit-trail/services/auditTrailService";
import type { AuditHistoryRecord } from "@/features/audit-trail/types";

type DataChangesDialogProps = {
  /** Requests of one user action whose committed data changes are shown together; empty = closed. */
  lstApiUUIDs: string[];
  /** Records already loaded by the caller (employee View History); shown instead of fetching. */
  lstPreloadedRecords?: AuditHistoryRecord[] | null;
  /** Activity line shown under the title, e.g. "Employees - Saved · Administrator · 10 Dec 2026, 14:53". */
  strSubtitle?: string;
  onClose: () => void;
  t: AuditTranslate;
};

type ChangeRow = {
  strKey: string;
  nodeField: ReactNode;
  nodeOld: ReactNode;
  nodeNew: ReactNode;
};

/** "View Changes" popup of one user action: Field | Previous Value | New Value per changed record. */
export default function DataChangesDialog({ lstApiUUIDs, lstPreloadedRecords, strSubtitle, onClose, t }: DataChangesDialogProps) {
  const [lstFetchedRecords, setLstRecords] = useState<AuditHistoryRecord[]>([]);
  const lstRecords = lstPreloadedRecords ?? lstFetchedRecords;
  const blnOpen = lstApiUUIDs.length > 0 || Boolean(lstPreloadedRecords);
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");

  const strUUIDKey = lstApiUUIDs.join(",");

  useEffect(() => {
    if (!strUUIDKey) {
      setLstRecords([]);
      return;
    }
    let blnActive = true;
    setBlnLoading(true);
    setStrError("");
    // One action can be several requests (an employee Save updates the employee, address, bank and
    // statutory details): their changes are listed together, in the order they were saved.
    Promise.all(strUUIDKey.split(",").map((strUUID) => auditTrailService.getApiEvent(strUUID)))
      .then((lstResults) => {
        if (!blnActive) return;
        const lstAll = lstResults.flatMap((objResult) => objResult.lstDataChanges);
        lstAll.sort((objA, objB) => String(objA.dtChangedOn).localeCompare(String(objB.dtChangedOn)) || objA.intHistoryID - objB.intHistoryID);
        setLstRecords(lstAll);
      })
      .catch((objError) => { if (blnActive) setStrError(objError instanceof Error ? objError.message : t("load_failed", "Unable to load the changes.")); })
      .finally(() => { if (blnActive) setBlnLoading(false); });
    return () => { blnActive = false; };
  }, [strUUIDKey]);

  const lstColumns: CommonTableColumn<ChangeRow>[] = [
    { field: "nodeField", headerName: t("field", "Field"), width: 220, sortable: false, filterable: false },
    { field: "nodeOld", headerName: t("previous_value", "Previous Value"), sortable: false, filterable: false },
    { field: "nodeNew", headerName: t("new_value", "New Value"), sortable: false, filterable: false }
  ];

  function recordTitle(objRecord: AuditHistoryRecord): string {
    const strSection = t(`table_${objRecord.strSourceTable}`, objRecord.strSourceLabel || objRecord.strSourceTable);
    const strEmployee = [objRecord.strEmployeeCode, objRecord.strEmployeeName].filter(Boolean).join(" - ");
    return strEmployee ? `${strSection} - ${strEmployee}` : strSection;
  }

  return (
    <Dialog open={blnOpen} onClose={onClose} maxWidth="md" fullWidth data-controlid="audit-trail.changes.dialog">
      <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 800, fontSize: 18 }}>{t("data_changes", "Data Changes")}</Typography>
          {strSubtitle ? <Typography sx={{ fontSize: 13, color: "#64748b" }}>{strSubtitle}</Typography> : null}
        </Box>
        <IconButton data-controlid="audit-trail.changes.close.button" onClick={onClose} aria-label={t("close", "Close")}>
          <CloseRoundedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {strError ? <Alert severity="error">{strError}</Alert> : null}
        {blnLoading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}><CircularProgress size={28} /></Box>
        ) : !strError && !lstRecords.length ? (
          <Typography sx={{ fontSize: 13, color: "#64748b", py: 2, textAlign: "center" }}>
            {t("no_data_changes_for_event", "No data changes were committed by this action.")}
          </Typography>
        ) : (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {lstRecords.map((objRecord) => {
              const lstRows: ChangeRow[] = objRecord.lstChanges.map((objChange) => ({
                strKey: `${objRecord.intHistoryID}.${objChange.strField}`,
                nodeField: <Typography component="span" sx={{ fontSize: 13, fontWeight: 600 }}>{fieldLabel(objChange.strField, t)}</Typography>,
                nodeOld: <ChangeValue objChange={objChange} blnNew={false} t={t} />,
                nodeNew: <ChangeValue objChange={objChange} blnNew t={t} />
              }));
              return (
                <Box key={objRecord.intHistoryID} data-controlid={`audit-trail.changes.record.${objRecord.intHistoryID}`}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.75 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{recordTitle(objRecord)}</Typography>
                    {objRecord.strAction === "DELETE" ? <Chip size="small" color="error" variant="outlined" label={t("action_delete", "Deleted")} /> : null}
                  </Box>
                  <CommonTable
                    columns={lstColumns}
                    rows={lstRows}
                    rowIdField="strKey"
                    hideToolbar
                    hideRowClickHint
                    minTableWidth={0}
                    defaultPageSize={1000}
                    pageSizeOptions={[1000]}
                    testIdPrefix={`audit-trail.changes.record.${objRecord.intHistoryID}`}
                    emptyMessage={t("no_field_changes", "No field changes recorded.")}
                  />
                </Box>
              );
            })}
          </Box>
        )}
      </DialogContent>
    </Dialog>
  );
}
