"use client";

import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Link, MenuItem, TextField, Typography } from "@mui/material";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import FNFReportHeader, { FNFEmployeeFilter } from "@/features/payroll/components/FNFReportHeader";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { formatCurrency } from "@/features/payroll/components/FNFSettlementPanels";
import { useFNFReportRights } from "@/features/payroll/hooks/useFNFRights";
import { fnfSettlementService } from "@/features/payroll/services/fnfSettlementService";
import RegisterViewer, { type RegisterViewerColumn } from "@/features/reports/components/RegisterViewer";
import { exportRegisterViewExcel, exportRegisterViewPdf } from "@/features/reports/utils/registerViewExport";
import type { FNFPayslipEmployeeOption, FNFReportRow, FNFSettlementRecord } from "@/features/payroll/types";
import { useDropUnfilteredListState, usePersistedListState } from "@/Common/utils/listState";

const dicEmptySearch = { strLwdFrom: "", strLwdTo: "", strStatus: "All", intEmployeeID: 0, strDepartment: "" };
const lstStatuses = ["draft", "calculated", "under_review", "released", "approved", "locked", "paid", "recovered", "cancelled"];

function formatDate(strValue?: string | null) {
  if (!strValue) return "-";
  const objDate = new Date(strValue.length <= 10 ? `${strValue}T00:00:00` : strValue);
  return Number.isNaN(objDate.getTime()) ? strValue : objDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatStatus(strStatus?: string | null) {
  return (strStatus || "-").replace(/_/g, " ").replace(/\b\w/g, (strChar) => strChar.toUpperCase());
}

function statusPill(strStatus: string) {
  const blnClosed = ["cancelled"].includes(strStatus);
  return <span className={`app-master-status-pill ${blnClosed ? "app-master-status-inactive" : "app-master-status-active"}`}>{formatStatus(strStatus)}</span>;
}

type AmountKey = { [K in keyof FNFReportRow]: FNFReportRow[K] extends number ? K : never }[keyof FNFReportRow];

const strReportTitle = "F&F Register Report";
const strControlPrefix = "payroll.fnf-report.list";
const [strEmployeeGroup, strSettlementGroup, strSummaryGroup, strBreakdownGroup] = [
  "Employee Information", "Settlement Details", "Settlement Totals", "Amount Breakdown",
];
const lstColumnGroups = [strEmployeeGroup, strSettlementGroup, strSummaryGroup, strBreakdownGroup];
const lstPageSizes = [25, 50, 100];

const lstAmountColumns: { strKey: AmountKey; strLabel: string }[] = [
  { strKey: "decSalaryEarned", strLabel: "Salary Earned" },
  { strKey: "decArrears", strLabel: "Arrears" },
  { strKey: "decLeaveEncashment", strLabel: "Leave Encashment" },
  { strKey: "decNoticePay", strLabel: "Notice Pay" },
  { strKey: "decGratuity", strLabel: "Gratuity" },
  { strKey: "decBonus", strLabel: "Bonus" },
  { strKey: "decReimbursement", strLabel: "Reimbursement" },
  { strKey: "decOtherEarnings", strLabel: "Other Earnings" },
  { strKey: "decNoticeRecovery", strLabel: "Notice Recovery" },
  { strKey: "decLoanRecovery", strLabel: "Loan Recovery" },
  { strKey: "decExcessSalaryRecovery", strLabel: "Excess Salary Recovery" },
  { strKey: "decExcessLeaveRecovery", strLabel: "Excess Leave Recovery" },
  { strKey: "decOtherRecoveries", strLabel: "Other Recoveries" },
  { strKey: "decOtherDeductions", strLabel: "Other Deductions" },
  { strKey: "decAdjustmentEarnings", strLabel: "Adjustments (Additions)" },
  { strKey: "decAdjustmentDeductions", strLabel: "Adjustments (Deductions)" },
  { strKey: "decPf", strLabel: "PF" },
  { strKey: "decEsi", strLabel: "ESI" },
  { strKey: "decPt", strLabel: "PT" },
  { strKey: "decLwf", strLabel: "LWF" },
  { strKey: "decOtherStatutory", strLabel: "Other Statutory" },
  { strKey: "decTaxableIncome", strLabel: "Taxable Income" },
];

function valueColumn(
  strGroup: string,
  strKey: string,
  strLabel: string,
  intScreenWidth: number,
  fnCell: RegisterViewerColumn<FNFReportRow>["fnCell"],
  fnSort: RegisterViewerColumn<FNFReportRow>["fnSort"] = (objRow) => fnCell(objRow, 0),
): RegisterViewerColumn<FNFReportRow> {
  return { strGroup, strKey, strLabel, intScreenWidth, fnCell, fnSort };
}

function amountColumn(strGroup: string, strKey: AmountKey, strLabel: string, decTotal?: number): RegisterViewerColumn<FNFReportRow> {
  return {
    ...valueColumn(strGroup, strKey, strLabel, 150, (objRow) => formatCurrency(objRow[strKey]), (objRow) => objRow[strKey]),
    strAlign: "right",
    objTotal: decTotal === undefined ? undefined : formatCurrency(decTotal),
  };
}

// ---------------------------------------------------------------- detail dialog helpers
function humanize(strKey: string) {
  return strKey.replace(/^(str|dec|dt|int|bln|dic|lst|obj)(?=[A-Z])/, "").replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^\w/, (strChar) => strChar.toUpperCase());
}

function formatValue(objValue: unknown): string {
  if (objValue === null || objValue === undefined || objValue === "") return "-";
  if (typeof objValue === "boolean") return objValue ? "Yes" : "No";
  if (typeof objValue === "number") return Number.isInteger(objValue) ? String(objValue) : objValue.toFixed(2);
  if (typeof objValue === "object") return JSON.stringify(objValue);
  return String(objValue);
}

const cellSx = { borderBottom: "1px solid #e2e8f0", p: 0.75, fontSize: "0.82rem", textAlign: "left", verticalAlign: "top" } as const;

/** Renders any snapshot section: a list of records as a table, a record as label/value pairs. */
function SnapshotSection({ strTitle, objValue }: { strTitle: string; objValue: unknown }) {
  if (objValue === null || objValue === undefined || (Array.isArray(objValue) && !objValue.length)) return null;
  let objBody: ReactNode;
  if (Array.isArray(objValue) && objValue.every((objItem) => objItem && typeof objItem === "object" && !Array.isArray(objItem))) {
    const lstKeys = Array.from(new Set(objValue.flatMap((objItem) => Object.keys(objItem as Record<string, unknown>))));
    objBody = (
      <Box sx={{ overflowX: "auto" }}>
        <Box component="table" sx={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{lstKeys.map((strKey) => <Box component="th" key={strKey} sx={{ ...cellSx, fontWeight: 700 }}>{humanize(strKey)}</Box>)}</tr></thead>
          <tbody>{objValue.map((objItem, intIndex) => <tr key={intIndex}>{lstKeys.map((strKey) => <Box component="td" key={strKey} sx={cellSx}>{formatValue((objItem as Record<string, unknown>)[strKey])}</Box>)}</tr>)}</tbody>
        </Box>
      </Box>
    );
  } else if (objValue && typeof objValue === "object" && !Array.isArray(objValue)) {
    objBody = (
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" }, gap: 1 }}>
        {Object.entries(objValue as Record<string, unknown>).map(([strKey, objItem]) => (
          <Box key={strKey}><Typography sx={{ color: "#64748b", fontSize: "0.75rem" }}>{humanize(strKey)}</Typography><Typography sx={{ fontSize: "0.85rem", wordBreak: "break-word" }}>{formatValue(objItem)}</Typography></Box>
        ))}
      </Box>
    );
  } else {
    objBody = <Typography sx={{ fontSize: "0.85rem" }}>{formatValue(objValue)}</Typography>;
  }
  return (
    <Box sx={{ borderTop: "1px solid #d9e6ef", pt: 1.5, mt: 1.5 }}>
      <Typography sx={{ fontWeight: 800, mb: 1 }}>{strTitle}</Typography>
      {objBody}
    </Box>
  );
}

function FNFReportDetailDialog({ objRow, onClose }: { objRow: FNFReportRow | null; onClose: () => void }) {
  const objRouter = useRouter();
  const [objSettlement, setObjSettlement] = useState<FNFSettlementRecord | null>(null);
  const [strError, setStrError] = useState("");
  const [blnLoading, setBlnLoading] = useState(false);

  useEffect(() => {
    if (!objRow) return;
    setObjSettlement(null);
    setStrError("");
    setBlnLoading(true);
    fnfSettlementService.getSettlement(objRow.strRecordUUID)
      .then(setObjSettlement)
      .catch((objError) => setStrError(objError instanceof Error ? objError.message : "Unable to load the settlement."))
      .finally(() => setBlnLoading(false));
  }, [objRow]);

  const dicSnapshot = (objSettlement?.objCalculationSnapshot || {}) as Record<string, unknown>;
  const lstSummary: [string, string][] = objRow ? [
    ["Employee", `${objRow.strEmployeeCode} - ${objRow.strEmployeeName}`], ["Department", objRow.strDepartmentName || "-"], ["Designation", objRow.strDesignationName || "-"],
    ["Date of Joining", formatDate(objRow.dtDateOfJoining)], ["Resignation Date", formatDate(objRow.dtResignationDate)], ["Last Working Date", formatDate(objRow.dtLastWorkingDate)],
    ["Exit Type", formatStatus(objRow.strExitType)], ["Service Period", objRow.strServicePeriod || "-"], ["Status", formatStatus(objRow.strSettlementStatus)],
    ["Notice (Period / Served / Shortfall)", `${objRow.decNoticePeriodDays} / ${objRow.decNoticeServedDays} / ${objRow.decNoticeShortfallDays}`], ["Leave Days Encashed", String(objRow.decLeaveEncashedDays)], ["Taxable Income", formatCurrency(objRow.decTaxableIncome)],
    ["Total Earnings", formatCurrency(objRow.decTotalEarnings)], ["Total Recoveries", formatCurrency(objRow.decTotalRecoveries)], ["Statutory", formatCurrency(objRow.decTotalStatutory)],
    ["TDS", formatCurrency(objRow.decTds)], ["Net Payable", formatCurrency(objRow.decNetPayable)], ["Net Recoverable", formatCurrency(objRow.decNetRecoverable)],
  ] : [];

  return (
    <Dialog open={Boolean(objRow)} onClose={onClose} fullWidth maxWidth="lg">
      <DialogTitle>{objRow ? `F&F detail - ${objRow.strEmployeeName} (${objRow.strSettlementNumber})` : ""}</DialogTitle>
      <DialogContent dividers>
        {strError ? <Alert severity="error" sx={{ mb: 1.5 }}>{strError}</Alert> : null}
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" }, gap: 1.25 }}>
          {lstSummary.map(([strLabel, strValue]) => (
            <Box key={strLabel}><Typography sx={{ color: "#64748b", fontSize: "0.75rem" }}>{strLabel}</Typography><Typography sx={{ fontSize: "0.9rem", fontWeight: 600 }}>{strValue}</Typography></Box>
          ))}
        </Box>
        {blnLoading ? <Typography sx={{ color: "#64748b", mt: 2 }}>Loading settlement lines...</Typography> : null}
        {objSettlement ? (
          <>
            <SnapshotSection strTitle="Settlement lines (with working)" objValue={(objSettlement.lstLines || []).map((objLine) => ({
              Type: objLine.strRecoveryType ? `${objLine.strLineType} / ${objLine.strRecoveryType}` : objLine.strLineType,
              Code: objLine.strLineCode, Name: objLine.strLineName, Basis: objLine.strCalculationBasis, Days: objLine.decCalculationDays, Rate: objLine.decRateAmount,
              Amount: objLine.decAmount, Taxable: objLine.decTaxableAmount, Override: objLine.blnIsManualOverride, Working: objLine.strRemarks,
            }))} />
            <SnapshotSection strTitle="Salary months" objValue={dicSnapshot.salary_months} />
            <SnapshotSection strTitle="Leave encashment" objValue={dicSnapshot.leave_detail} />
            <SnapshotSection strTitle="Notice pay / recovery" objValue={dicSnapshot.notice_detail} />
            <SnapshotSection strTitle="Gratuity" objValue={dicSnapshot.gratuity_detail} />
            <SnapshotSection strTitle="Bonus" objValue={dicSnapshot.bonus_detail} />
            <SnapshotSection strTitle="Nominees" objValue={dicSnapshot.nominees} />
            <SnapshotSection strTitle="Validations" objValue={dicSnapshot.validations} />
            <SnapshotSection strTitle="Audit trail" objValue={(objSettlement.lstAudit || []).map((objAudit) => ({
              Action: objAudit.strActionCode, From: formatStatus(objAudit.strFromStatus), To: formatStatus(objAudit.strToStatus), On: formatDate(objAudit.dtActionOn), Remarks: objAudit.strRemarks,
            }))} />
          </>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button onClick={onClose} controlId="payroll.fnf-report.detail.close.button">Close</Button>
        {objRow ? <Button className="app-btn app-btn-primary" startIcon={<OpenInNewRoundedIcon />} onClick={() => objRouter.push(`/payroll/fnf-settlements/${objRow.strRecordUUID}`)} controlId="payroll.fnf-report.detail.open.button">Open Settlement</Button> : null}
      </DialogActions>
    </Dialog>
  );
}

// ---------------------------------------------------------------- page
export default function FNFReportPage() {
  // Own rights: Reports Hub > FNF > F&F Register Report (View / Export).
  const { blnLoading: blnRightsLoading, can, canView } = useFNFReportRights("detail");
  const blnCanView = canView();
  const blnCanExport = can("export");
  const [lstEmployees, setLstEmployees] = useState<FNFPayslipEmployeeOption[]>([]);
  // A search with no filter selected is not kept: the report opens blank again (see listState.ts).
  useDropUnfilteredListState("fnf-report.searchApplied", dicEmptySearch, ["fnf-report.searchDraft"]);
  const [dicSearchDraft, setDicSearchDraft] = usePersistedListState("fnf-report.searchDraft", dicEmptySearch);
  const [dicMoreDraft, setDicMoreDraft] = useState({ strStatus: "All", strDepartment: "" });
  // Generate-first: null until the user clicks Generate, so nothing loads on open (not even a
  // remembered earlier search; the filters themselves stay filled in).
  const [dicSearchApplied, setDicSearchApplied] = useState<typeof dicEmptySearch | null>(null);
  const [lstRows, setLstRows] = useState<FNFReportRow[]>([]);
  const [dicTotals, setDicTotals] = useState<Record<string, number>>({});
  const [objDetailRow, setObjDetailRow] = useState<FNFReportRow | null>(null);
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");
  const objDraftEmployee = useMemo(() => lstEmployees.find((objEmployee) => objEmployee.intEmployeeID === dicSearchDraft.intEmployeeID) || null, [lstEmployees, dicSearchDraft.intEmployeeID]);

  useEffect(() => {
    if (blnRightsLoading || !blnCanView) return;
    fnfSettlementService.listPayslipEmployees().then(setLstEmployees).catch(() => setLstEmployees([]));
  }, [blnRightsLoading, blnCanView]);

  useEffect(() => {
    if (blnRightsLoading || !blnCanView) return;
    if (!dicSearchApplied) {
      setLstRows([]);
      setDicTotals({});
      return;
    }
    setBlnLoading(true);
    setStrError("");
    fnfSettlementService.getReport({
      lwd_from: dicSearchApplied.strLwdFrom, lwd_to: dicSearchApplied.strLwdTo, status: dicSearchApplied.strStatus,
      employee_id: dicSearchApplied.intEmployeeID || "", department: dicSearchApplied.strDepartment.trim(),
    })
      .then((objResponse) => { setLstRows(objResponse.lstRows); setDicTotals(objResponse.dicTotals || {}); })
      .catch((objError) => setStrError(objError instanceof Error ? objError.message : "Unable to load the F&F register report."))
      .finally(() => setBlnLoading(false));
  }, [blnRightsLoading, blnCanView, dicSearchApplied]);

  const lstDefaultColumns: RegisterViewerColumn<FNFReportRow>[] = [
    valueColumn(strEmployeeGroup, "strEmployeeName", "Employee Name", 200, (objRow) => (
      <Link component="button" type="button" underline="none" className="app-mui-link-muted app-master-first-column-link"
        data-control-id="payroll.fnf-report.list.row.employee.link"
        onClick={() => {
          if (window.getSelection()?.toString()) return;
          setObjDetailRow(objRow);
        }}>
        {objRow.strEmployeeName}
      </Link>
    ), (objRow) => objRow.strEmployeeName),
    valueColumn(strEmployeeGroup, "strEmployeeCode", "Employee Code", 145, (objRow) => objRow.strEmployeeCode),
    valueColumn(strEmployeeGroup, "strDepartmentName", "Department", 150, (objRow) => objRow.strDepartmentName || "-"),
    valueColumn(strSettlementGroup, "dtLastWorkingDate", "Last Working Date", 155, (objRow) => formatDate(objRow.dtLastWorkingDate), (objRow) => objRow.dtLastWorkingDate),
    valueColumn(strSettlementGroup, "strSettlementStatus", "Status", 130, (objRow) => statusPill(objRow.strSettlementStatus), (objRow) => formatStatus(objRow.strSettlementStatus)),
    amountColumn(strSummaryGroup, "decTotalEarnings", "Total Earnings", dicTotals.decTotalEarnings ?? 0),
    amountColumn(strSummaryGroup, "decTotalRecoveries", "Total Recoveries", dicTotals.decTotalRecoveries ?? 0),
    amountColumn(strSummaryGroup, "decTotalStatutory", "Statutory", dicTotals.decTotalStatutory ?? 0),
    amountColumn(strSummaryGroup, "decTds", "TDS", dicTotals.decTds ?? 0),
    amountColumn(strSummaryGroup, "decNetPayable", "Net Payable", dicTotals.decNetPayable ?? 0),
    amountColumn(strSummaryGroup, "decNetRecoverable", "Net Recoverable", dicTotals.decNetRecoverable ?? 0),
  ];
  const lstOptionalColumns: RegisterViewerColumn<FNFReportRow>[] = [
    valueColumn(strEmployeeGroup, "strDesignationName", "Designation", 160, (objRow) => objRow.strDesignationName || "-"),
    valueColumn(strEmployeeGroup, "dtDateOfJoining", "Date of Joining", 150, (objRow) => formatDate(objRow.dtDateOfJoining), (objRow) => objRow.dtDateOfJoining),
    valueColumn(strSettlementGroup, "strExitType", "Exit Type", 130, (objRow) => formatStatus(objRow.strExitType)),
    valueColumn(strSettlementGroup, "strExitReason", "Exit Reason", 180, (objRow) => objRow.strExitReason || "-"),
    valueColumn(strSettlementGroup, "dtResignationDate", "Resignation Date", 150, (objRow) => formatDate(objRow.dtResignationDate), (objRow) => objRow.dtResignationDate),
    valueColumn(strSettlementGroup, "strSettlementNumber", "Settlement No.", 150, (objRow) => objRow.strSettlementNumber),
    valueColumn(strSettlementGroup, "dtSettlementDate", "Settlement Date", 150, (objRow) => formatDate(objRow.dtSettlementDate), (objRow) => objRow.dtSettlementDate),
    valueColumn(strSettlementGroup, "strServicePeriod", "Service Period", 150, (objRow) => objRow.strServicePeriod || "-"),
    valueColumn(strSettlementGroup, "noticeDays", "Notice Days (Period / Served / Shortfall)", 220, (objRow) =>
      `${objRow.decNoticePeriodDays} / ${objRow.decNoticeServedDays} / ${objRow.decNoticeShortfallDays}`),
    valueColumn(strSettlementGroup, "decLeaveEncashedDays", "Leave Days Encashed", 160, (objRow) => objRow.decLeaveEncashedDays),
    valueColumn(strSettlementGroup, "intBlockingIssues", "Blocking Issues", 145, (objRow) => objRow.intBlockingIssues),
    valueColumn(strSettlementGroup, "dtApprovedOn", "Approved On", 145, (objRow) => formatDate(objRow.dtApprovedOn), (objRow) => objRow.dtApprovedOn),
    valueColumn(strSettlementGroup, "dtPaidOn", "Paid On", 135, (objRow) => formatDate(objRow.dtPaidOn), (objRow) => objRow.dtPaidOn),
    valueColumn(strSettlementGroup, "strPaymentReferenceNo", "Payment Reference", 175, (objRow) => objRow.strPaymentReferenceNo || "-"),
    valueColumn(strSettlementGroup, "strPayslipNumber", "F&F Report No.", 150, (objRow) => objRow.strPayslipNumber || "-"),
    valueColumn(strSettlementGroup, "strPayslipStatus", "F&F Report Status", 155, (objRow) => objRow.strPayslipStatus || "-"),
    valueColumn(strSettlementGroup, "dtAddedOn", "Created On", 145, (objRow) => formatDate(objRow.dtAddedOn), (objRow) => objRow.dtAddedOn),
    ...lstAmountColumns.map(({ strKey, strLabel }) => amountColumn(strBreakdownGroup, strKey, strLabel)),
  ];
  const lstColumns = [...lstDefaultColumns, ...lstOptionalColumns];

  if (!blnRightsLoading && !blnCanView) return <Alert severity="error">You do not have access to the F&amp;F register report.</Alert>;

  return (
    <Box className={styles.page} sx={{ "&&": { position: "absolute", inset: 0, height: "auto", width: "auto", minHeight: 0, overflow: "hidden" } }} data-controlid="payroll.fnf-report.page">
      <FNFReportHeader
        strControlPrefix="payroll.fnf-report"
        blnDisabled={blnLoading || blnRightsLoading}
        lstFilters={[
          <TextField key="from" className="app-mui-text-field" type="date" label="LWD From" InputLabelProps={{ shrink: true }} value={dicSearchDraft.strLwdFrom} onChange={(objEvent) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strLwdFrom: objEvent.target.value }))} size="small" fullWidth controlId="payroll.fnf-report.search-lwd-from.input" />,
          <TextField key="to" className="app-mui-text-field" type="date" label="LWD To" InputLabelProps={{ shrink: true }} value={dicSearchDraft.strLwdTo} onChange={(objEvent) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strLwdTo: objEvent.target.value }))} size="small" fullWidth controlId="payroll.fnf-report.search-lwd-to.input" />,
          <FNFEmployeeFilter key="employee" lstEmployees={lstEmployees} objValue={objDraftEmployee} fnOnChange={(intEmployeeID) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, intEmployeeID }))} strControlId="payroll.fnf-report.search-employee.input" />,
        ]}
        objMoreFilters={{
          intActiveCount: (dicSearchDraft.strStatus !== "All" ? 1 : 0) + (dicSearchDraft.strDepartment.trim() ? 1 : 0),
          onOpen: () => setDicMoreDraft({ strStatus: dicSearchDraft.strStatus, strDepartment: dicSearchDraft.strDepartment }),
          onApply: () => { const dicNext = { ...dicSearchDraft, ...dicMoreDraft }; setDicSearchDraft(dicNext); setDicSearchApplied(dicNext); },
          onClearAll: () => setDicMoreDraft({ strStatus: "All", strDepartment: "" }),
          children: (
            <>
              <TextField className="app-mui-text-field" select label="Status" value={dicMoreDraft.strStatus} onChange={(objEvent) => setDicMoreDraft((dicPrevious) => ({ ...dicPrevious, strStatus: objEvent.target.value }))} size="small" fullWidth controlId="payroll.fnf-report.search-status.select">
                <MenuItem value="All">All</MenuItem>
                {lstStatuses.map((strStatus) => <MenuItem key={strStatus} value={strStatus}>{formatStatus(strStatus)}</MenuItem>)}
              </TextField>
              <TextField className="app-mui-text-field" label="Department" placeholder="All" InputLabelProps={{ shrink: true }} value={dicMoreDraft.strDepartment} onChange={(objEvent) => setDicMoreDraft((dicPrevious) => ({ ...dicPrevious, strDepartment: objEvent.target.value }))} size="small" fullWidth controlId="payroll.fnf-report.search-department.input" />
            </>
          ),
        }}
        fnSearch={() => setDicSearchApplied({ ...dicSearchDraft })}
        fnClear={() => { setDicSearchDraft(dicEmptySearch); setDicSearchApplied(null); setStrError(""); }}
        lstNotices={[]}
      />

      <RegisterViewer
        title={strReportTitle}
        columns={lstColumns}
        rows={lstRows}
        rowKey={(objRow) => objRow.strRecordUUID}
        groups={lstColumnGroups}
        defaultHiddenKeys={lstOptionalColumns.map((objColumn) => objColumn.strKey)}
        loading={blnLoading}
        hasSearched={Boolean(dicSearchApplied)}
        error={strError}
        onRetry={() => setDicSearchApplied((dicPrevious) => dicPrevious && { ...dicPrevious })}
        exports={blnCanExport ? [
          { label: "Excel (.xlsx)", controlId: `${strControlPrefix}.export-excel.button`, run: (objView) => exportRegisterViewExcel("fnf_register_report.xlsx", { strTitle: strReportTitle, lstColumns, objView }) },
          { label: "Download PDF", controlId: `${strControlPrefix}.export-pdf.button`, run: (objView) => exportRegisterViewPdf({ strTitle: strReportTitle, lstColumns, objView }) },
        ] : []}
        pageSizes={lstPageSizes}
        pageResetKey={lstRows}
        searchPrompt="Select filters and click Generate to view settlements."
        emptyMessage="No F&F settlements match the filters."
        controlPrefix={strControlPrefix}
        suspendFullscreen={Boolean(objDetailRow)}
      />
      <FNFReportDetailDialog objRow={objDetailRow} onClose={() => setObjDetailRow(null)} />
    </Box>
  );
}
