"use client";

import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import {
  Alert,
  Box,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography
} from "@mui/material";
import { useEffect, useState } from "react";

import { AuditHistoryList, OutcomeChip, formatAuditDateTime, type AuditTranslate } from "@/features/audit-trail/components/AuditShared";
import { auditTrailService } from "@/features/audit-trail/services/auditTrailService";
import type { AuditApiEventDetail } from "@/features/audit-trail/types";

type ApiEventDialogProps = {
  strApiUUID: string | null;
  onClose: () => void;
  t: AuditTranslate;
};

/** Drill-down of one API request: outcome, related calls (same correlation id) and committed data changes. */
export default function ApiEventDialog({ strApiUUID, onClose, t }: ApiEventDialogProps) {
  const [objData, setObjData] = useState<AuditApiEventDetail | null>(null);
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");

  useEffect(() => {
    if (!strApiUUID) {
      setObjData(null);
      return;
    }
    let blnActive = true;
    setBlnLoading(true);
    setStrError("");
    auditTrailService
      .getApiEvent(strApiUUID)
      .then((objResult) => { if (blnActive) setObjData(objResult); })
      .catch((objError) => { if (blnActive) setStrError(objError instanceof Error ? objError.message : t("load_failed", "Unable to load the event.")); })
      .finally(() => { if (blnActive) setBlnLoading(false); });
    return () => { blnActive = false; };
  }, [strApiUUID]);

  const objEvent = objData?.dicEvent;
  const lstDetails: [string, string | null | undefined][] = objEvent
    ? [
        [t("time", "Time"), formatAuditDateTime(objEvent.dtEventOn)],
        [t("user", "User"), objEvent.strUser],
        [t("session", "Session"), objEvent.intSessionID ? `#${objEvent.intSessionID}` : null],
        [t("action", "Action"), objEvent.strActionCode],
        [t("request", "Request"), [objEvent.strMethod, objEvent.strEndpoint].filter(Boolean).join(" ")],
        [t("http_status", "HTTP status"), objEvent.intStatus ? String(objEvent.intStatus) : null],
        [t("message", "Message"), objEvent.strMessage],
        [t("duration", "Duration"), objEvent.decExecutionTimeMs !== null ? `${Math.round(objEvent.decExecutionTimeMs)} ms` : null],
        [t("channel", "Channel"), objEvent.strSourceCode],
        [t("ip_address", "IP address"), objEvent.strIPAddress]
      ]
    : [];

  return (
    <Dialog open={Boolean(strApiUUID)} onClose={onClose} maxWidth="md" fullWidth data-controlid="audit-trail.event.dialog">
      <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Typography sx={{ fontWeight: 800, fontSize: 18, flex: 1 }}>{t("event_details", "Event Details")}</Typography>
        {objEvent ? <OutcomeChip strOutcome={objEvent.strOutcome} t={t} /> : null}
        <IconButton data-controlid="audit-trail.event.close.button" onClick={onClose} aria-label={t("close", "Close")}>
          <CloseRoundedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {strError ? <Alert severity="error">{strError}</Alert> : null}
        {blnLoading ? <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}><CircularProgress size={28} /></Box> : null}
        {objEvent && !blnLoading ? (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "160px 1fr" }, rowGap: 0.5, columnGap: 2 }}>
              {lstDetails.filter(([, strValue]) => strValue).map(([strLabel, strValue]) => (
                <Box key={strLabel} sx={{ display: "contents" }}>
                  <Typography sx={{ fontSize: 13, color: "#64748b" }}>{strLabel}</Typography>
                  <Typography sx={{ fontSize: 13, wordBreak: "break-word" }}>{strValue}</Typography>
                </Box>
              ))}
            </Box>
            {objEvent.strOutcome !== "SUCCESS" && objData && objData.lstDataChanges.length ? (
              <Alert severity="warning">
                {t("committed_despite_outcome", "Data was committed by this request although its outcome is not recorded as successful. Review the changes below.")}
              </Alert>
            ) : null}
            {objData && objData.lstGroupedCalls.length > 1 ? (
              <Box>
                <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{t("related_calls", "Requests in the same user action")}</Typography>
                <Table size="small" data-controlid="audit-trail.event.related-calls">
                  <TableHead>
                    <TableRow>
                      <TableCell>{t("time", "Time")}</TableCell>
                      <TableCell>{t("action", "Action")}</TableCell>
                      <TableCell>{t("request", "Request")}</TableCell>
                      <TableCell>{t("outcome", "Outcome")}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {objData.lstGroupedCalls.map((objCall) => (
                      <TableRow key={objCall.strApiUUID} selected={objCall.strApiUUID === objEvent.strApiUUID}>
                        <TableCell sx={{ fontSize: 13 }}>{formatAuditDateTime(objCall.dtEventOn)}</TableCell>
                        <TableCell sx={{ fontSize: 13 }}>{objCall.strActionCode ?? "-"}</TableCell>
                        <TableCell sx={{ fontSize: 13 }}>{[objCall.strMethod, objCall.strEndpoint].filter(Boolean).join(" ")}</TableCell>
                        <TableCell><OutcomeChip strOutcome={objCall.strOutcome} t={t} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            ) : null}
            <Box>
              <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{t("data_changes", "Data Changes")}</Typography>
              {objData && objData.lstDataChanges.length ? (
                <AuditHistoryList lstRecords={objData.lstDataChanges} t={t} blnShowEmployee strControlId="audit-trail.event.changes" />
              ) : (
                <Typography sx={{ fontSize: 13, color: "#64748b" }}>
                  {t("no_data_changes_for_event", "No employee master changes were committed by this request.")}
                </Typography>
              )}
            </Box>
          </Box>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
