"use client";

import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { Alert, Box, CircularProgress, Dialog, DialogContent, DialogTitle, IconButton, Typography } from "@mui/material";
import { useEffect, useState } from "react";

import { AuditHistoryList, AuditPager, strBrowserTimeZone } from "@/features/audit-trail/components/AuditShared";
import { useAuditTrailLabels } from "@/features/audit-trail/hooks/useAuditTrailLabels";
import { auditTrailService } from "@/features/audit-trail/services/auditTrailService";
import type { AuditEmployeeHistoryPage } from "@/features/audit-trail/types";

type EmployeeHistoryDialogProps = {
  blnOpen: boolean;
  strEmployeeID: string;
  onClose: () => void;
};

/** Employee master "View History": paginated old/new values of employee master fields. */
export default function EmployeeHistoryDialog({ blnOpen, strEmployeeID, onClose }: EmployeeHistoryDialogProps) {
  const { t } = useAuditTrailLabels();
  const [intPage, setIntPage] = useState(1);
  const [objData, setObjData] = useState<AuditEmployeeHistoryPage | null>(null);
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");

  useEffect(() => {
    if (!blnOpen || !strEmployeeID) {
      return;
    }
    let blnActive = true;
    setBlnLoading(true);
    setStrError("");
    auditTrailService
      .getEmployeeHistory(strEmployeeID, intPage)
      .then((objResult) => { if (blnActive) setObjData(objResult); })
      .catch((objError) => { if (blnActive) setStrError(objError instanceof Error ? objError.message : t("load_failed", "Unable to load history.")); })
      .finally(() => { if (blnActive) setBlnLoading(false); });
    return () => { blnActive = false; };
  }, [blnOpen, strEmployeeID, intPage]);

  useEffect(() => {
    if (!blnOpen) {
      setIntPage(1);
      setObjData(null);
    }
  }, [blnOpen]);

  const strTitle = [objData?.dicEmployee.strEmployeeCode, objData?.dicEmployee.strEmployeeName].filter(Boolean).join(" - ");

  return (
    <Dialog open={blnOpen} onClose={onClose} maxWidth="md" fullWidth data-controlid="employee.history.dialog">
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
        {objData?.strCoverageNote ? (
          <Alert severity="info" sx={{ mb: 1.5 }}>{t("employee_history_coverage", objData.strCoverageNote)}</Alert>
        ) : null}
        <Typography sx={{ fontSize: 12, color: "#64748b", mb: 1 }}>
          {t("times_shown_in", "Times shown in")} {strBrowserTimeZone}
        </Typography>
        {strError ? <Alert severity="error">{strError}</Alert> : null}
        {blnLoading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}><CircularProgress size={28} /></Box>
        ) : objData && objData.lstRecords.length ? (
          <AuditHistoryList lstRecords={objData.lstRecords} t={t} blnShowEmployee={false} strControlId="employee.history.list" />
        ) : !strError ? (
          <Typography sx={{ color: "#64748b", py: 2 }}>{t("no_history", "No changes have been recorded for this employee yet.")}</Typography>
        ) : null}
        {objData ? (
          <AuditPager intPage={objData.intPage} blnHasMore={objData.blnHasMore} blnBusy={blnLoading} onChange={setIntPage} t={t} strControlId="employee.history.pager" />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
