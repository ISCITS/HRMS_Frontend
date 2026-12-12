"use client";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import WorkHistoryRoundedIcon from "@mui/icons-material/WorkHistoryRounded";
import { Box, Button, Stack, Typography } from "@mui/material";
import type { FNFAuditRecord, FNFSettlementLineRecord, FNFSettlementRecord, FNFStatementRecord } from "@/features/payroll/types";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import FNFCollapsibleSection from "@/features/payroll/components/FNFCollapsibleSection";
import { isFNFAdjustmentLine } from "@/features/payroll/utils/fnfAdjustments";
import { findFNFBonusOverrideLine } from "@/features/payroll/utils/fnfBonus";

export function formatCurrency(decValue?: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(decValue || 0);
}

function formatAuditDateTime(strDate?: string | null) {
  if (!strDate) return "";
  const strUtcDate = strDate.trim().replace(/([zZ]|[+-]\d{2}:?\d{2})$/, "");
  const objDate = new Date(`${strUtcDate}Z`);
  if (Number.isNaN(objDate.getTime())) return strDate;
  return objDate.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function Section({ strTitle, children, action }: { strTitle: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Box sx={{ borderTop: "1px solid #d9e6ef", pt: 1.25 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75, minHeight: 32 }}>
        <Typography sx={{ color: "#0f172a", fontWeight: 800, fontSize: "0.92rem" }}>{strTitle}</Typography>
        {action}
      </Stack>
      {children}
    </Box>
  );
}

function formatStatementHTML(strHTML: string) {
  const addRupeeSymbol = (strLabel: string, strValue: string, strClassName: string) => {
    const strTrimmedValue = strValue.trim();
    const strFormattedValue = strTrimmedValue.startsWith("₹") ? strTrimmedValue : `₹${strTrimmedValue}`;
    return `${strLabel}<span class="${strClassName}">${strFormattedValue}</span>`;
  };
  return strHTML
    .replace(/(<strong>\s*Net payable:\s*<\/strong>\s*)([^<]+)/i, (_strMatch, strLabel, strValue) => addRupeeSymbol(strLabel, strValue, styles.fnfStatementNetPayable))
    .replace(/(<strong>\s*Net recoverable:\s*<\/strong>\s*)([^<]+)/i, (_strMatch, strLabel, strValue) => addRupeeSymbol(strLabel, strValue, styles.fnfStatementNetRecoverable));
}

function LineTable({ lstLines, blnReadOnly, onEdit, onDelete }: { lstLines: FNFSettlementLineRecord[]; blnReadOnly: boolean; onEdit?: (line: FNFSettlementLineRecord) => void; onDelete?: (line: FNFSettlementLineRecord) => void }) {
  return (
    <Box className={styles.tableWrap}>
      <table className={`${styles.table} ${styles.fnfDenseTable}`}>
        <thead><tr><th>Type</th><th>Code</th><th>Name</th><th>Basis</th><th>Actual</th><th>Final</th><th>Source</th><th className={styles.actionsColumn}>Actions</th></tr></thead>
        <tbody>
          {lstLines.length ? lstLines.map((line) => (
            <tr key={line.intID}>
              <td>{line.strLineType}{line.strRecoveryType ? ` / ${line.strRecoveryType}` : ""}</td><td>{line.strLineCode}</td><td>{line.strLineName}</td><td>{line.strCalculationBasis || "-"}</td><td>{formatCurrency(line.decActualAmount ?? line.decAmount)}</td><td>{formatCurrency(line.decAmount)}</td><td>{line.strSourceType || (line.blnIsSystemCalculated ? "system" : "manual")}</td>
              <td className={styles.actionsColumn}>
                {isFNFAdjustmentLine(line) ? <Box component="span" sx={{ color: "#64748b", fontSize: "0.78rem" }}>In Adjustments</Box> : findFNFBonusOverrideLine([line]) ? <Box component="span" sx={{ color: "#64748b", fontSize: "0.78rem" }}>In Bonus</Box> : !blnReadOnly && !line.blnIsSystemCalculated ? <Box className={styles.actionCell}><Button size="small" startIcon={<EditRoundedIcon />} onClick={() => onEdit?.(line)} controlId="payroll.fnf-settlement.line.edit.button" data-row-key={line.intID}>Edit</Button><Button color="error" size="small" startIcon={<DeleteRoundedIcon />} onClick={() => onDelete?.(line)} controlId="payroll.fnf-settlement.line.delete.button" data-row-key={line.intID}>Delete</Button></Box> : "-"}
              </td>
            </tr>
          )) : <tr><td colSpan={8} className={styles.emptyState}>No settlement lines yet.</td></tr>}
        </tbody>
      </table>
    </Box>
  );
}

export function FNFSettlementCalculationPanel({ objSettlement, blnReadOnly, onAdd, onEdit, onDelete }: { objSettlement: FNFSettlementRecord; blnReadOnly: boolean; onAdd: () => void; onEdit: (line: FNFSettlementLineRecord) => void; onDelete: (line: FNFSettlementLineRecord) => void }) {
  const lstLines = objSettlement.lstLines || [];
  return <Section strTitle="Earnings, Deductions & Recoveries" action={!blnReadOnly ? <Button className={styles.secondaryButton} startIcon={<AddRoundedIcon />} onClick={onAdd} controlId="payroll.fnf-settlement.add-line.button">Add Line</Button> : null}><LineTable lstLines={lstLines} blnReadOnly={blnReadOnly} onEdit={onEdit} onDelete={onDelete} /></Section>;
}

export function FNFLeaveEncashmentPanel({ objSettlement, blnReadOnly = true, onAdd, onEdit, onDelete }: { objSettlement: FNFSettlementRecord; blnReadOnly?: boolean; onAdd?: () => void; onEdit?: (line: FNFSettlementLineRecord) => void; onDelete?: (line: FNFSettlementLineRecord) => void }) {
  const lstLines = (objSettlement.lstLines || []).filter((line) => line.strCalculationBasis?.includes("leave") || line.strLineCode.includes("LEAVE"));
  // Breakdown sections are shown only when they have lines; new lines are added from the main table.
  if (!lstLines.length) return null;
  return <Section strTitle="Leave Encashment" action={!blnReadOnly ? <Button className={styles.secondaryButton} startIcon={<AddRoundedIcon />} onClick={onAdd} controlId="payroll.fnf-settlement.leave-add-line.button">Add Leave Line</Button> : null}><LineTable lstLines={lstLines} blnReadOnly={blnReadOnly} onEdit={onEdit} onDelete={onDelete} /></Section>;
}

export function FNFNoticePayPanel({ objSettlement }: { objSettlement: FNFSettlementRecord }) {
  const lstLines = (objSettlement.lstLines || []).filter((line) => line.strLineCode.startsWith("NOTICE_"));
  if (!lstLines.length) return null;
  return <Section strTitle={`Notice Pay / Recovery (notice ${objSettlement.decNoticePeriodDays || 0}, served ${objSettlement.decNoticeServedDays || 0}, shortfall ${objSettlement.decNoticeShortfallDays || 0} days)`}><LineTable lstLines={lstLines} blnReadOnly /></Section>;
}

export function FNFGratuityPanel({ objSettlement }: { objSettlement: FNFSettlementRecord }) {
  const lstLines = (objSettlement.lstLines || []).filter((line) => line.strLineCode.includes("GRATUITY"));
  if (!lstLines.length) return null;
  return <Section strTitle="Gratuity"><LineTable lstLines={lstLines} blnReadOnly /></Section>;
}

export function FNFRecoveryPanel({ objSettlement }: { objSettlement: FNFSettlementRecord }) {
  const lstLines = (objSettlement.lstLines || []).filter((line) => line.strLineType === "RECOVERY");
  if (!lstLines.length) return null;
  return <Section strTitle="Recoveries"><LineTable lstLines={lstLines} blnReadOnly /></Section>;
}

export function FNFReimbursementPanel({ objSettlement }: { objSettlement: FNFSettlementRecord }) {
  const lstLines = (objSettlement.lstLines || []).filter((line) => line.strSourceType === "reimbursement_claim");
  if (!lstLines.length) return null;
  return <Section strTitle="Pending Reimbursements"><LineTable lstLines={lstLines} blnReadOnly /></Section>;
}

export function FNFStatementPreview({ objStatement }: { objStatement: FNFStatementRecord | null }) {
  return <Section strTitle="Statement & Documents"><Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mb: 1 }}><Button size="small" startIcon={<DownloadRoundedIcon />} disabled>Download Statement</Button><Button size="small" startIcon={<WorkHistoryRoundedIcon />} disabled>Relieving Letter</Button><Button size="small" startIcon={<WorkHistoryRoundedIcon />} disabled>Experience Letter</Button></Stack>{objStatement?.strStatementHTML ? <Box className={styles.fnfStatementPreview} sx={{ border: "1px solid #d9e6ef", p: 2 }} dangerouslySetInnerHTML={{ __html: formatStatementHTML(objStatement.strStatementHTML) }} /> : <Typography sx={{ color: "#64748b" }}>No statement generated yet.</Typography>}</Section>;
}

export function FNFAuditTimeline({ lstAudit }: { lstAudit: FNFAuditRecord[] }) {
  return <FNFCollapsibleSection strTitle="Audit Timeline" strSummary={lstAudit.length ? `${lstAudit.length} entr${lstAudit.length === 1 ? "y" : "ies"}` : null} controlId="payroll.fnf-settlement.audit.toggle.button"><Stack spacing={0.75}>{lstAudit.length ? lstAudit.map((audit) => <Box key={audit.intID} sx={{ borderLeft: "3px solid #2563eb", pl: 1.25 }}><Typography sx={{ fontSize: "0.84rem" }}><strong>{audit.strActionCode.replace(/_/g, " ")}</strong> <Box component="span" sx={{ color: "#64748b" }}>{audit.strFromStatus || "-"} → {audit.strToStatus || "-"}{audit.dtActionOn ? ` · ${formatAuditDateTime(audit.dtActionOn)}` : ""}</Box></Typography>{audit.strRemarks ? <Typography sx={{ color: "#334155", fontSize: "0.8rem" }}>{audit.strRemarks}</Typography> : null}</Box>) : <Typography sx={{ color: "#64748b", fontSize: "0.84rem" }}>No audit entries yet.</Typography>}</Stack></FNFCollapsibleSection>;
}
