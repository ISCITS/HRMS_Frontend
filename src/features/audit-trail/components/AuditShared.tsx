"use client";

import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  Box,
  Button,
  Chip,
  IconButton,
  InputAdornment,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography
} from "@mui/material";
import { useMemo, useState, type ReactNode } from "react";

import type { AuditFieldChange, AuditHistoryRecord, AuditOutcome } from "@/features/audit-trail/types";

export type AuditTranslate = (strKey: string, strFallback?: string) => string;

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
    hour12: false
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

/** Yes/No flags shown as a status a reviewer understands: label plus the words for Yes and No. */
const dicFlagFields: Record<string, { strLabel: string; strYes: string; strNo: string }> = {
  is_locked: { strLabel: "Lock Status", strYes: "Locked", strNo: "Unlocked" },
  is_active: { strLabel: "Status", strYes: "Active", strNo: "Inactive" },
  is_deleted: { strLabel: "Record Status", strYes: "Deleted", strNo: "Active" },
  is_approved: { strLabel: "Approval Status", strYes: "Approved", strNo: "Not Approved" },
  is_finalized: { strLabel: "Finalization Status", strYes: "Finalized", strNo: "Not Finalized" },
  is_finalised: { strLabel: "Finalization Status", strYes: "Finalized", strNo: "Not Finalized" },
  is_closed: { strLabel: "Closure Status", strYes: "Closed", strNo: "Open" },
  is_published: { strLabel: "Publish Status", strYes: "Published", strNo: "Not Published" },
  is_default: { strLabel: "Default", strYes: "Default", strNo: "Not Default" },
  is_mandatory: { strLabel: "Mandatory", strYes: "Mandatory", strNo: "Optional" },
  is_paid: { strLabel: "Payment Status", strYes: "Paid", strNo: "Unpaid" },
  is_processed: { strLabel: "Processing Status", strYes: "Processed", strNo: "Not Processed" },
  is_enabled: { strLabel: "Status", strYes: "Enabled", strNo: "Disabled" },
  is_blocked: { strLabel: "Block Status", strYes: "Blocked", strNo: "Not Blocked" }
};

/** Flag columns (is_x / has_x / bln_x) not listed above: "is_hold" -> "Hold" with "Hold" / "Not Hold". */
function flagField(strField: string): { strLabel: string; strYes: string; strNo: string } | null {
  const strKey = strField.toLowerCase();
  if (dicFlagFields[strKey]) {
    return dicFlagFields[strKey];
  }
  const objMatch = /^(is|bln|has)_(.+)$/.exec(strKey);
  if (!objMatch) {
    return null;
  }
  const strName = humanizeField(objMatch[2]);
  return objMatch[1] === "has"
    ? { strLabel: `Has ${strName}`, strYes: "Yes", strNo: "No" }
    : { strLabel: strName, strYes: strName, strNo: `Not ${strName}` };
}

/** Field caption of a changed column: label override, then flag wording, then the column name in words. */
export function fieldLabel(strField: string, t: AuditTranslate): string {
  return t(`field_${strField}`, flagField(strField)?.strLabel ?? humanizeField(strField));
}

/** Value text of a change: Yes/No of a flag column become its status words. */
export function fieldValue(strField: string, strValue: string | null | undefined, t: AuditTranslate): string | null {
  if (strValue === null || strValue === undefined) {
    return null;
  }
  const objFlag = flagField(strField);
  if (objFlag && (strValue === "Yes" || strValue === "No")) {
    const strKey = `value_${strField}_${strValue === "Yes" ? "yes" : "no"}`;
    return t(strKey, strValue === "Yes" ? objFlag.strYes : objFlag.strNo);
  }
  return readableValue(strValue);
}

/** Stored values in the form a reviewer reads them: dates, amounts and status codes. */
function readableValue(strValue: string): string {
  const strTrimmed = strValue.trim();
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(strTrimmed)) {
    return formatAuditDateTime(strTrimmed.replace(" ", "T"));
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(strTrimmed)) {
    const objDate = new Date(`${strTrimmed}T00:00:00`);
    return Number.isNaN(objDate.getTime()) ? strValue : objDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  }
  if (/^-?\d+\.\d+$/.test(strTrimmed)) {
    return Number(strTrimmed).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (/^[a-z]+(_[a-z]+)*$/.test(strTrimmed)) {
    return strTrimmed.split("_").map((strPart) => strPart.charAt(0).toUpperCase() + strPart.slice(1)).join(" ");
  }
  return strValue;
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

export function ChangeValue({ objChange, blnNew, t }: { objChange: AuditFieldChange; blnNew: boolean; t: AuditTranslate }) {
  if (objChange.strState === "REDACTED") {
    return <Typography component="span" sx={{ fontSize: 13, color: "#64748b", fontStyle: "italic" }}>{t("value_withheld", "Changed (value withheld)")}</Typography>;
  }
  if (blnNew && objChange.strState === "DELETED") {
    return <Typography component="span" sx={{ fontSize: 13, color: "#64748b", fontStyle: "italic" }}>{t("record_deleted", "Record deleted")}</Typography>;
  }
  if (blnNew && objChange.strState === "UNAVAILABLE") {
    return <Typography component="span" sx={{ fontSize: 13, color: "#64748b", fontStyle: "italic" }}>{t("value_unavailable", "Unavailable")}</Typography>;
  }
  const strValue = fieldValue(objChange.strField, blnNew ? objChange.strNewValue : objChange.strOldValue, t);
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
            <TableCell sx={{ fontSize: 13 }}>{fieldLabel(objChange.strField, t)}</TableCell>
            <TableCell><ChangeValue objChange={objChange} blnNew={false} t={t} /></TableCell>
            <TableCell><ChangeValue objChange={objChange} blnNew t={t} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function changeValueText(objChange: AuditFieldChange, blnNew: boolean): string {
  if (objChange.strState !== "VALUE" && (blnNew || objChange.strState === "REDACTED")) {
    return objChange.strState;
  }
  return fieldValue(objChange.strField, blnNew ? objChange.strNewValue : objChange.strOldValue, (_strKey, strFallback) => strFallback ?? "") ?? "";
}

export function AuditHistoryList({
  lstRecords,
  t,
  blnShowEmployee,
  strControlId,
  nodeEmpty
}: {
  lstRecords: AuditHistoryRecord[];
  t: AuditTranslate;
  blnShowEmployee: boolean;
  strControlId: string;
  /** Shown inside the grid when there are no records at all (search prompt, error, no data). */
  nodeEmpty?: ReactNode;
}) {
  const [strSearch, setStrSearch] = useState("");

  // Flat table, one row per changed field (same idea as a request status history grid).
  // Rows of the same save share a background colour; the colour alternates between saves.
  const lstRows = useMemo(() => {
    const lstFlat: {
      strKey: string;
      objRecord: AuditHistoryRecord;
      objChange: AuditFieldChange | null;
      blnStripe: boolean;
      strChangedBy: string;
      strEmployee: string;
      strSection: string;
    }[] = [];
    lstRecords.forEach((objRecord, intRecordIndex) => {
      const strChangedBy = objRecord.blnUnattributed
        ? t("changed_outside_app", "Outside the application")
        : objRecord.strChangedBy ?? `#${objRecord.intChangedByUserID}`;
      const strEmployee =
        ([objRecord.strEmployeeCode, objRecord.strEmployeeName].filter(Boolean).join(" - ") || "-") +
        (objRecord.blnEmployeeDeleted ? ` (${t("employee_deleted", "deleted")})` : "");
      const strSection = t(`table_${objRecord.strSourceTable}`, objRecord.strSourceLabel || objRecord.strSourceTable);
      const lstChanges: (AuditFieldChange | null)[] = objRecord.lstChanges.length ? objRecord.lstChanges : [null];
      lstChanges.forEach((objChange) =>
        lstFlat.push({
          strKey: `${objRecord.intHistoryID}.${objChange?.strField ?? "none"}`,
          objRecord,
          objChange,
          blnStripe: intRecordIndex % 2 === 1,
          strChangedBy,
          strEmployee,
          strSection
        })
      );
    });
    const strNeedle = strSearch.trim().toLowerCase();
    if (!strNeedle) {
      return lstFlat;
    }
    return lstFlat.filter((objRow) =>
      [
        formatAuditDateTime(objRow.objRecord.dtChangedOn),
        objRow.strChangedBy,
        blnShowEmployee ? objRow.strEmployee : "",
        objRow.strSection,
        objRow.objChange ? fieldLabel(objRow.objChange.strField, t) : "",
        objRow.objChange ? changeValueText(objRow.objChange, false) : "",
        objRow.objChange ? changeValueText(objRow.objChange, true) : ""
      ]
        .join(" ")
        .toLowerCase()
        .includes(strNeedle)
    );
  }, [lstRecords, strSearch, blnShowEmployee, t]);

  const sxHead = { fontWeight: 600, fontSize: 13, color: "#475569", backgroundColor: "#f1f5f9", whiteSpace: "nowrap", py: 1.25 } as const;
  const sxCell = { fontSize: 13, py: 1.25, borderBottom: "1px solid #e2e8f0" } as const;
  const intColumns = blnShowEmployee ? 7 : 6;

  return (
    <Box sx={{ border: "1px solid #e2e8f0", borderRadius: "8px", backgroundColor: "#fff" }} data-controlid={strControlId}>
      <Box sx={{ display: "flex", justifyContent: "flex-end", px: 1.5, py: 1 }}>
        <TextField
          size="small"
          variant="standard"
          value={strSearch}
          onChange={(objEvent) => setStrSearch(objEvent.target.value)}
          placeholder={t("search_here", "Search here")}
          inputProps={{ "data-controlid": `${strControlId}.search` }}
          sx={{ width: 260 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchRoundedIcon fontSize="small" color="primary" />
              </InputAdornment>
            ),
            endAdornment: strSearch ? (
              <InputAdornment position="end">
                <IconButton size="small" aria-label={t("clear_search", "Clear search")} data-controlid={`${strControlId}.search.clear`} onClick={() => setStrSearch("")}>
                  <CloseRoundedIcon fontSize="small" color="primary" />
                </IconButton>
              </InputAdornment>
            ) : null
          }}
        />
      </Box>
      <TableContainer sx={{ maxHeight: "60vh" }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell sx={{ ...sxHead, width: 170 }}>{t("changed_on", "Changed On")}</TableCell>
              <TableCell sx={{ ...sxHead, width: 150 }}>{t("changed_by_column", "Changed By")}</TableCell>
              {blnShowEmployee ? <TableCell sx={{ ...sxHead, width: 200 }}>{t("employee", "Employee")}</TableCell> : null}
              <TableCell sx={{ ...sxHead, width: 170 }}>{t("section", "Section")}</TableCell>
              <TableCell sx={{ ...sxHead, width: 170 }}>{t("field", "Field")}</TableCell>
              <TableCell sx={sxHead}>{t("previous_value", "Previous Value")}</TableCell>
              <TableCell sx={sxHead}>{t("new_value", "New Value")}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {lstRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={intColumns} sx={{ ...sxCell, color: "#64748b", textAlign: "center" }}>
                  {!lstRecords.length && nodeEmpty
                    ? nodeEmpty
                    : lstRecords.length
                      ? t("no_matching_changes", "No matching changes.")
                      : t("no_field_changes_found", "No changes found.")}
                </TableCell>
              </TableRow>
            ) : null}
            {lstRows.map((objRow) => (
              <TableRow
                key={objRow.strKey}
                hover
                data-controlid={`${strControlId}.row.${objRow.strKey}`}
                sx={{ backgroundColor: objRow.blnStripe ? "#e6f4fa" : "#fff" }}
              >
                <TableCell sx={{ ...sxCell, whiteSpace: "nowrap" }}>
                  {formatAuditDateTime(objRow.objRecord.dtChangedOn)}
                  {objRow.objRecord.strAction === "DELETE" ? (
                    <Chip size="small" color="error" variant="outlined" label={t("action_delete", "Deleted")} sx={{ ml: 1 }} />
                  ) : null}
                </TableCell>
                <TableCell sx={sxCell}>{objRow.strChangedBy}</TableCell>
                {blnShowEmployee ? <TableCell sx={sxCell}>{objRow.strEmployee}</TableCell> : null}
                <TableCell sx={{ ...sxCell, color: "#475569" }}>
                  {objRow.strSection}
                  {objRow.objRecord.blnRecordDeleted && objRow.objRecord.strAction !== "DELETE" ? ` (${t("record_removed", "removed")})` : ""}
                </TableCell>
                {objRow.objChange ? (
                  <>
                    <TableCell sx={{ ...sxCell, fontWeight: 500 }}>
                      {fieldLabel(objRow.objChange.strField, t)}
                    </TableCell>
                    <TableCell sx={{ ...sxCell, color: "#64748b" }}><ChangeValue objChange={objRow.objChange} blnNew={false} t={t} /></TableCell>
                    <TableCell sx={sxCell}><ChangeValue objChange={objRow.objChange} blnNew t={t} /></TableCell>
                  </>
                ) : (
                  <TableCell colSpan={3} sx={{ ...sxCell, color: "#64748b" }}>{t("no_field_changes", "No field changes recorded.")}</TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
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
