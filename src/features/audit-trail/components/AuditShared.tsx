"use client";

import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { Box, Button, Chip, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";

import type { AuditFieldChange, AuditHistoryRecord, AuditOutcome } from "@/features/audit-trail/types";

export type AuditTranslate = (strKey: string, strFallback?: string) => string;

export const strBrowserTimeZone =
  typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC";

export function formatAuditDateTime(strValue: string | null | undefined): string {
  if (!strValue) {
    return "-";
  }
  const objDate = new Date(strValue);
  if (Number.isNaN(objDate.getTime())) {
    return strValue;
  }
  return objDate.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

export function humanizeField(strField: string): string {
  return strField
    .replace(/_id$/, "")
    .split("_")
    .filter(Boolean)
    .map((strPart) => strPart.charAt(0).toUpperCase() + strPart.slice(1))
    .join(" ");
}

export function OutcomeChip({ strOutcome, t }: { strOutcome: AuditOutcome; t: AuditTranslate }) {
  const dicColors: Record<AuditOutcome, "success" | "error" | "warning"> = {
    SUCCESS: "success",
    FAILURE: "error",
    PENDING: "warning"
  };
  const dicLabels: Record<AuditOutcome, string> = {
    SUCCESS: t("outcome_success", "Success"),
    FAILURE: t("outcome_failure", "Failed"),
    PENDING: t("outcome_pending", "Outcome not recorded")
  };
  return <Chip size="small" color={dicColors[strOutcome]} variant="outlined" label={dicLabels[strOutcome]} />;
}

function ChangeValue({ objChange, blnNew, t }: { objChange: AuditFieldChange; blnNew: boolean; t: AuditTranslate }) {
  if (objChange.strState === "REDACTED") {
    return <Typography component="span" sx={{ fontSize: 13, color: "#64748b", fontStyle: "italic" }}>{t("value_withheld", "Changed — value withheld")}</Typography>;
  }
  if (blnNew && objChange.strState === "DELETED") {
    return <Typography component="span" sx={{ fontSize: 13, color: "#64748b", fontStyle: "italic" }}>{t("record_deleted", "Record deleted")}</Typography>;
  }
  if (blnNew && objChange.strState === "UNAVAILABLE") {
    return <Typography component="span" sx={{ fontSize: 13, color: "#64748b", fontStyle: "italic" }}>{t("value_unavailable", "Unavailable")}</Typography>;
  }
  const strValue = blnNew ? objChange.strNewValue : objChange.strOldValue;
  return <Typography component="span" sx={{ fontSize: 13 }}>{strValue ?? t("empty_value", "(blank)")}</Typography>;
}

export function AuditChangeList({ lstChanges, t, strControlId }: { lstChanges: AuditFieldChange[]; t: AuditTranslate; strControlId: string }) {
  if (!lstChanges.length) {
    return <Typography sx={{ fontSize: 13, color: "#64748b" }}>{t("no_field_changes", "No field changes recorded.")}</Typography>;
  }
  return (
    <Table size="small" data-controlid={strControlId}>
      <TableHead>
        <TableRow>
          <TableCell sx={{ fontWeight: 700, width: "28%" }}>{t("field", "Field")}</TableCell>
          <TableCell sx={{ fontWeight: 700 }}>{t("previous_value", "Previous value")}</TableCell>
          <TableCell sx={{ fontWeight: 700 }}>{t("new_value", "New value")}</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {lstChanges.map((objChange) => (
          <TableRow key={objChange.strField}>
            <TableCell sx={{ fontSize: 13 }}>{t(`field_${objChange.strField}`, humanizeField(objChange.strField))}</TableCell>
            <TableCell><ChangeValue objChange={objChange} blnNew={false} t={t} /></TableCell>
            <TableCell><ChangeValue objChange={objChange} blnNew t={t} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function AuditHistoryList({
  lstRecords,
  t,
  blnShowEmployee,
  strControlId
}: {
  lstRecords: AuditHistoryRecord[];
  t: AuditTranslate;
  blnShowEmployee: boolean;
  strControlId: string;
}) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }} data-controlid={strControlId}>
      {lstRecords.map((objRecord) => (
        <Box key={objRecord.intHistoryID} sx={{ border: "1px solid #e2e8f0", borderRadius: "10px", p: 1.5 }}>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center", mb: 1 }}>
            <Chip size="small" color={objRecord.strAction === "DELETE" ? "error" : "primary"} variant="outlined"
              label={objRecord.strAction === "DELETE" ? t("action_delete", "Deleted") : t("action_update", "Updated")} />
            <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{formatAuditDateTime(objRecord.dtChangedOn)}</Typography>
            <Typography sx={{ fontSize: 13, color: "#475569" }}>
              {objRecord.blnUnattributed
                ? t("changed_outside_app", "Changed outside the application (no user recorded)")
                : `${t("changed_by", "by")} ${objRecord.strChangedBy ?? `#${objRecord.intChangedByUserID}`}`}
            </Typography>
            {blnShowEmployee ? (
              <Typography sx={{ fontSize: 13, color: "#0f172a", ml: { md: "auto" } }}>
                {[objRecord.strEmployeeCode, objRecord.strEmployeeName].filter(Boolean).join(" - ")}
                {objRecord.blnEmployeeDeleted ? ` (${t("employee_deleted", "deleted")})` : ""}
              </Typography>
            ) : null}
          </Box>
          <AuditChangeList lstChanges={objRecord.lstChanges} t={t} strControlId={`${strControlId}.changes.${objRecord.intHistoryID}`} />
        </Box>
      ))}
    </Box>
  );
}

export function AuditPager({
  intPage,
  blnHasMore,
  blnBusy,
  onChange,
  t,
  strControlId
}: {
  intPage: number;
  blnHasMore: boolean;
  blnBusy: boolean;
  onChange: (intPage: number) => void;
  t: AuditTranslate;
  strControlId: string;
}) {
  return (
    <Box sx={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 1, p: 1 }}>
      <Button size="small" data-controlid={`${strControlId}.previous`} startIcon={<ChevronLeftRoundedIcon />} disabled={blnBusy || intPage <= 1} onClick={() => onChange(intPage - 1)}>
        {t("previous", "Previous")}
      </Button>
      <Typography sx={{ fontSize: 13 }}>{t("page", "Page")} {intPage}</Typography>
      <Button size="small" data-controlid={`${strControlId}.next`} endIcon={<ChevronRightRoundedIcon />} disabled={blnBusy || !blnHasMore} onClick={() => onChange(intPage + 1)}>
        {t("next", "Next")}
      </Button>
    </Box>
  );
}
