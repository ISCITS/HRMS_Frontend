"use client";

import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { Box, Button, Chip, Dialog, DialogContent, DialogTitle, IconButton, Typography } from "@mui/material";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import { MasterGridSkeleton } from "@/components/master/MasterListUi";
import DataChangesDialog from "@/features/audit-trail/components/DataChangesDialog";
import { fieldLabel, formatAuditDateTime } from "@/features/audit-trail/components/AuditShared";
import { useAuditTrailLabels } from "@/features/audit-trail/hooks/useAuditTrailLabels";
import { auditTrailService } from "@/features/audit-trail/services/auditTrailService";
import type { AuditEmployeeHistoryPage, AuditHistoryRecord } from "@/features/audit-trail/types";

type EmployeeHistoryDialogProps = {
  blnOpen: boolean;
  strEmployeeID: string;
  onClose: () => void;
};

type HistoryRow = {
  strKey: string;
  strChangedOn: string;
  strChangedBy: string;
  nodeActivity: ReactNode;
  strSections: string;
  strExportActivity: string;
  strSortTime: string;
};

const INT_FETCH_PAGE_SIZE = 100;
const INT_MAX_FETCH_PAGES = 10;
/** Records of one save without a request id (changes made outside the application) are joined when this close. */
const INT_SAVE_GAP_MS = 5_000;

/** One entry per save: records of the same request, or of the same person a few seconds apart. Input and output newest first. */
function groupSaves(lstRecords: AuditHistoryRecord[]): AuditHistoryRecord[][] {
  const lstGroups: AuditHistoryRecord[][] = [];
  const dicByRequest: Record<string, AuditHistoryRecord[]> = {};
  lstRecords.forEach((objRecord) => {
    if (objRecord.strApiUUID) {
      if (dicByRequest[objRecord.strApiUUID]) {
        dicByRequest[objRecord.strApiUUID].push(objRecord);
        return;
      }
      dicByRequest[objRecord.strApiUUID] = [objRecord];
      lstGroups.push(dicByRequest[objRecord.strApiUUID]);
      return;
    }
    const lstLast = lstGroups[lstGroups.length - 1];
    const objOldest = lstLast?.[lstLast.length - 1];
    if (
      objOldest && !objOldest.strApiUUID
      && objOldest.intChangedByUserID === objRecord.intChangedByUserID
      && objOldest.blnUnattributed === objRecord.blnUnattributed
      && Math.abs(new Date(objOldest.dtChangedOn).getTime() - new Date(objRecord.dtChangedOn).getTime()) <= INT_SAVE_GAP_MS
    ) {
      lstLast.push(objRecord);
      return;
    }
    lstGroups.push([objRecord]);
  });
  return lstGroups;
}

/** Employee master "View History": one row per save, its field changes in the View Changes popup. */
export default function EmployeeHistoryDialog({ blnOpen, strEmployeeID, onClose }: EmployeeHistoryDialogProps) {
  const { t } = useAuditTrailLabels();
  const [objData, setObjData] = useState<AuditEmployeeHistoryPage | null>(null);
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");
  const [objOpenChanges, setObjOpenChanges] = useState<{ lstRecords: AuditHistoryRecord[]; strSubtitle: string } | null>(null);

  useEffect(() => {
    if (!blnOpen || !strEmployeeID) {
      return;
    }
    let blnActive = true;
    async function loadAll() {
      setBlnLoading(true);
      setStrError("");
      setObjData(null);
      try {
        // The whole history is loaded once; the grid pages, sorts and exports it like other list screens.
        let objMerged: AuditEmployeeHistoryPage | null = null;
        for (let intPage = 1; intPage <= INT_MAX_FETCH_PAGES; intPage += 1) {
          const objPage = await auditTrailService.getEmployeeHistory(strEmployeeID, intPage, INT_FETCH_PAGE_SIZE);
          objMerged = objMerged ? { ...objPage, lstRecords: [...objMerged.lstRecords, ...objPage.lstRecords] } : objPage;
          if (!objPage.blnHasMore) {
            break;
          }
        }
        if (blnActive) setObjData(objMerged);
      } catch (objError) {
        if (blnActive) setStrError(objError instanceof Error ? objError.message : t("load_failed", "Unable to load history."));
      } finally {
        if (blnActive) setBlnLoading(false);
      }
    }
    loadAll().catch(() => undefined);
    return () => { blnActive = false; };
  }, [blnOpen, strEmployeeID]);

  const strTitle = [objData?.dicEmployee.strEmployeeCode, objData?.dicEmployee.strEmployeeName].filter(Boolean).join(" - ");

  const lstRows = useMemo<HistoryRow[]>(() => groupSaves(objData?.lstRecords ?? []).map((lstGroup) => {
    const objLatest = lstGroup[0];
    const lstOldestFirst = [...lstGroup].reverse();
    const strChangedOn = formatAuditDateTime(objLatest.dtChangedOn);
    const strChangedBy = objLatest.blnUnattributed
      ? t("changed_outside_app", "Outside the application")
      : objLatest.strChangedBy ?? "-";
    const strSections = Array.from(new Set(lstOldestFirst.map((objRecord) => t(`table_${objRecord.strSourceTable}`, objRecord.strSourceLabel || objRecord.strSourceTable)))).join(", ");
    const lstFields = Array.from(new Set(lstOldestFirst.flatMap((objRecord) => objRecord.lstChanges.map((objChange) => fieldLabel(objChange.strField, t)))));
    const intChangeCount = lstOldestFirst.reduce((intTotal, objRecord) => intTotal + objRecord.lstChanges.length, 0);
    const blnDeleted = lstGroup.some((objRecord) => objRecord.strAction === "DELETE");
    const strFields = lstFields.join(", ");
    return {
      strKey: String(objLatest.intHistoryID),
      strChangedOn,
      strChangedBy,
      strSections,
      strExportActivity: [`${strSections} - ${blnDeleted ? t("act_delete", "Deleted") : t("act_edit", "Saved")}`, strFields ? `${t("changed_fields", "Changed")}: ${strFields}` : ""].filter(Boolean).join(" · "),
      strSortTime: objLatest.dtChangedOn,
      nodeActivity: (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.25, py: 0.25 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
            <Typography component="span" sx={{ fontSize: 13, fontWeight: 700, color: "#1e293b" }}>
              {strSections} - {blnDeleted ? t("act_delete", "Deleted") : t("act_edit", "Saved")}
            </Typography>
            {blnDeleted ? <Chip size="small" color="error" variant="outlined" label={t("action_delete", "Deleted")} /> : null}
          </Box>
          {strFields ? (
            <Typography component="span" sx={{ fontSize: 12, color: "#64748b" }}>
              {t("changed_fields", "Changed")}: {strFields}
            </Typography>
          ) : null}
          {intChangeCount ? (
            <Box>
              <Button
                size="small"
                variant="text"
                startIcon={<VisibilityOutlinedIcon sx={{ fontSize: "16px !important" }} />}
                data-controlid={`employee.history.grid.view-changes.${objLatest.intHistoryID}`}
                onClick={(objClick) => {
                  objClick.stopPropagation();
                  setObjOpenChanges({ lstRecords: lstOldestFirst, strSubtitle: [strSections, strChangedBy, strChangedOn].join(" · ") });
                }}
                sx={{ p: 0, minWidth: 0, fontSize: 12, fontWeight: 600, textTransform: "none" }}
              >
                {t("view_changes", "View Changes")} ({intChangeCount})
              </Button>
            </Box>
          ) : null}
        </Box>
      )
    };
  }), [objData, t]);

  const lstColumns: CommonTableColumn<HistoryRow>[] = [
    { field: "strChangedBy", headerName: t("changed_by_column", "Changed By"), width: 200 },
    { field: "nodeActivity", headerName: t("activity_description", "Activity / Description"), filterable: false, sortAccessor: (objRow) => objRow.strSections, exportAccessor: (objRow) => objRow.strExportActivity },
    { field: "strChangedOn", headerName: t("changed_on", "Changed On"), width: 180, sortAccessor: (objRow) => objRow.strSortTime }
  ];

  return (
    <Dialog open={blnOpen} onClose={onClose} maxWidth="lg" fullWidth data-controlid="employee.history.dialog">
      <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontWeight: 800, fontSize: 18 }}>{t("employee_history_title", "Employee History")}</Typography>
          {strTitle ? <Typography sx={{ fontSize: 13, color: "#64748b" }}>{strTitle}</Typography> : null}
        </Box>
        <IconButton data-controlid="employee.history.close.button" onClick={onClose} aria-label={t("close", "Close")}>
          <CloseRoundedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {blnLoading ? (
          <MasterGridSkeleton strControlId="employee.history.skeleton" intColumns={3} />
        ) : (
          <CommonTable
            columns={lstColumns}
            rows={lstRows}
            rowIdField="strKey"
            minTableWidth={0}
            wrapColumnHeaders={false}
            defaultPageSize={10}
            pageSizeOptions={[10, 20, 50, 100]}
            exportFileName={`employee-history${objData?.dicEmployee.strEmployeeCode ? `-${objData.dicEmployee.strEmployeeCode}` : ""}`}
            showExportOptions
            showPaginationSummary
            hideRowClickHint
            testIdPrefix="employee.history.grid"
            emptyMessage={strError || t("no_history", "No changes have been recorded for this employee yet.")}
            getRowSx={() => ({ backgroundColor: "#fff", "&.MuiTableRow-hover:hover": { backgroundColor: "#f3f8ff" } })}
          />
        )}
      </DialogContent>

      <DataChangesDialog
        lstApiUUIDs={[]}
        lstPreloadedRecords={objOpenChanges?.lstRecords ?? null}
        strSubtitle={objOpenChanges?.strSubtitle}
        onClose={() => setObjOpenChanges(null)}
        t={t}
      />
    </Dialog>
  );
}
