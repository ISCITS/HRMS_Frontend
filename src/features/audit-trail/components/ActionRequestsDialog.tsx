"use client";

import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { Box, Chip, Dialog, DialogContent, DialogTitle, IconButton, Typography } from "@mui/material";
import type { ReactNode } from "react";

import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import type { AuditTranslate } from "@/features/audit-trail/components/AuditShared";

/** One request of a user action, already described by the Audit Trail page. */
export type ActionRequestLine = {
  strKey: string;
  strTime: string;
  strSortTime: string;
  strActivity: string;
  strDetail: string;
  strOutcome: "SUCCESS" | "FAILURE" | "PENDING" | string;
};

type ActionRequestsDialogProps = {
  /** Requests of one user action (one correlation id), oldest first; empty = closed. */
  lstLines: ActionRequestLine[];
  /** Activity line shown under the title, e.g. "Logged in · Administrator · 15 Dec 2026, 14:47". */
  strSubtitle?: string;
  onClose: () => void;
  t: AuditTranslate;
};

type RequestRow = {
  strKey: string;
  strTime: string;
  strSortTime: string;
  strActivity: string;
  nodeActivity: ReactNode;
  nodeOutcome: ReactNode;
  strOutcomeText: string;
};

/**
 * "View Requests" popup: everything one click / Enter / Sign in sent to the server (one correlation
 * id), e.g. a login and the user, menu, rights, labels and dashboard loads that followed it.
 */
export default function ActionRequestsDialog({ lstLines, strSubtitle, onClose, t }: ActionRequestsDialogProps) {
  const blnOpen = lstLines.length > 0;

  function outcomeText(strOutcome: string): string {
    if (strOutcome === "FAILURE") return t("outcome_failure", "Failed");
    if (strOutcome === "PENDING") return t("outcome_pending", "Outcome not recorded");
    return t("outcome_success", "Success");
  }

  const lstRows: RequestRow[] = lstLines.map((objLine) => ({
    strKey: objLine.strKey,
    strTime: objLine.strTime,
    strSortTime: objLine.strSortTime,
    strActivity: [objLine.strActivity, objLine.strDetail].filter(Boolean).join(" · "),
    nodeActivity: (
      <Box sx={{ display: "flex", flexDirection: "column", gap: 0.25, py: 0.25 }}>
        <Typography component="span" sx={{ fontSize: 13, fontWeight: 700, color: "#1e293b" }}>{objLine.strActivity}</Typography>
        {objLine.strDetail ? <Typography component="span" sx={{ fontSize: 12, color: "#64748b" }}>{objLine.strDetail}</Typography> : null}
      </Box>
    ),
    nodeOutcome: (
      <Chip
        size="small"
        variant="outlined"
        color={objLine.strOutcome === "FAILURE" ? "error" : objLine.strOutcome === "PENDING" ? "warning" : "success"}
        label={outcomeText(objLine.strOutcome)}
      />
    ),
    strOutcomeText: outcomeText(objLine.strOutcome)
  }));

  const lstColumns: CommonTableColumn<RequestRow>[] = [
    { field: "strTime", headerName: t("request_time", "Time"), width: 190, sortAccessor: (objRow) => objRow.strSortTime },
    { field: "nodeActivity", headerName: t("activity_description", "Activity / Description"), filterable: false, sortAccessor: (objRow) => objRow.strActivity, exportAccessor: (objRow) => objRow.strActivity },
    { field: "nodeOutcome", headerName: t("outcome", "Outcome"), width: 170, filterable: false, sortAccessor: (objRow) => objRow.strOutcomeText, exportAccessor: (objRow) => objRow.strOutcomeText }
  ];

  return (
    <Dialog open={blnOpen} onClose={onClose} maxWidth="md" fullWidth data-controlid="audit-trail.requests.dialog">
      <DialogTitle sx={{ display: "flex", alignItems: "flex-start", gap: 1, pr: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 800, fontSize: "1rem" }}>
            {t("requests_title", "Requests")} ({lstLines.length})
          </Typography>
          {strSubtitle ? <Typography sx={{ fontSize: 12, color: "#64748b", mt: 0.25 }}>{strSubtitle}</Typography> : null}
        </Box>
        <IconButton size="small" aria-label={t("close", "Close")} onClick={onClose} data-controlid="audit-trail.requests.close.button">
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <CommonTable
          columns={lstColumns}
          rows={lstRows}
          rowIdField="strKey"
          defaultPageSize={20}
          hideToolbar
          minTableWidth={600}
          testIdPrefix="audit-trail.requests"
          persistState={false}
          emptyMessage={t("no_requests", "No requests recorded.")}
        />
      </DialogContent>
    </Dialog>
  );
}
