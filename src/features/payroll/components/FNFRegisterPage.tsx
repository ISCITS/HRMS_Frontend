"use client";

import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import { Alert, Box, Button, MenuItem, TextField, Typography } from "@mui/material";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import FNFReportHeader from "@/features/payroll/components/FNFReportHeader";
import reportStyles from "@/features/payroll/components/PayrollScreen.module.css";
import styles from "@/components/master/MasterScreen.module.css";
import { formatCurrency } from "@/features/payroll/components/FNFSettlementPanels";
import CheckboxMultiSelectFilter from "@/features/reports/components/CheckboxMultiSelectFilter";
import { fnfSettlementService } from "@/features/payroll/services/fnfSettlementService";
import type { FNFPaymentAdviceRow, FNFRegisterResponse, FNFRegisterRow } from "@/features/payroll/types";
import { useFNFReportRights, useFNFRights } from "@/features/payroll/hooks/useFNFRights";
import { buildFNFRegisterColumns, buildFNFRegisterRows, type FNFRegisterGridRow } from "@/features/payroll/utils/fnfRegisterGrid";
import { useDropUnfilteredListState, usePersistedListState } from "@/Common/utils/listState";

const lstStatuses = ["All", "calculated", "under_review", "approved", "locked", "paid", "recovered"];
// Summary figures above the grid.
const lstSummaryColumns: { field: keyof FNFRegisterRow; headerName: string }[] = [
  { field: "decTotalEarnings", headerName: "Earnings" },
  { field: "decTds", headerName: "TDS" },
  { field: "decNetPayable", headerName: "Net Payable" },
  { field: "decNetRecoverable", headerName: "Net Recoverable" },
];

function formatStatus(strStatus: string) {
  return strStatus.replace(/_/g, " ").replace(/\b\w/g, (strChar) => strChar.toUpperCase());
}

function getMonthBounds() {
  const objToday = new Date();
  const strFrom = new Date(objToday.getFullYear(), objToday.getMonth(), 1).toISOString().slice(0, 10);
  const strTo = new Date(objToday.getFullYear(), objToday.getMonth() + 1, 0).toISOString().slice(0, 10);
  return { strFrom, strTo };
}

function toCsvValue(objValue: unknown) {
  const strValue = objValue === null || objValue === undefined ? "" : String(objValue);
  return /[",\n]/.test(strValue) ? `"${strValue.replace(/"/g, '""')}"` : strValue;
}

function downloadPaymentAdvice(lstRows: FNFPaymentAdviceRow[]) {
  const lstHeader = ["Settlement", "Employee Code", "Employee Name", "Account Holder", "Account Number", "IFSC", "Branch", "Amount", "Narration", "Issue"];
  const lstLines = lstRows.map((objRow) => [objRow.strSettlementNumber, objRow.strEmployeeCode, objRow.strEmployeeName, objRow.strAccountHolderName, objRow.strAccountNumber, objRow.strIfscCode, objRow.strBranchName, objRow.decAmount.toFixed(2), objRow.strNarration, objRow.strIssue].map(toCsvValue).join(","));
  const objBlob = new Blob([[lstHeader.join(","), ...lstLines].join("\n")], { type: "text/csv;charset=utf-8" });
  const objLink = document.createElement("a");
  objLink.href = URL.createObjectURL(objBlob);
  objLink.download = `fnf_payment_advice_${new Date().toISOString().slice(0, 10)}.csv`;
  objLink.click();
  URL.revokeObjectURL(objLink.href);
}

export default function FNFRegisterPage() {
  const objRouter = useRouter();
  // Own rights: Reports Hub > FNF > F&F Register (View / Export). Payment Advice holds account numbers,
  // so it still needs Mark Paid on the Full & Final Settlement menu.
  const { blnLoading: blnReportRightsLoading, can, canView } = useFNFReportRights("register");
  const objSettlementRights = useFNFRights();
  const blnRightsLoading = blnReportRightsLoading || objSettlementRights.blnLoading;
  const [dicDefaultFilters] = useState(() => {
    const { strFrom, strTo } = getMonthBounds();
    return { lwd_from: strFrom, lwd_to: strTo, status: "All", employee_codes: "" };
  });
  // A search with no filter selected is not kept: the register opens blank again (see listState.ts).
  useDropUnfilteredListState("fnf-register.filters", dicDefaultFilters, ["fnf-register.hasSearched"]);
  const [dicFilters, setDicFilters] = usePersistedListState("fnf-register.filters", dicDefaultFilters);
  // Coming back from a settlement page: regenerate the register with the restored filters.
  const [blnHasSearched, setBlnHasSearched] = usePersistedListState("fnf-register.hasSearched", false);
  const blnRestoreLoadDoneRef = useRef(false);
  const [objRegister, setObjRegister] = useState<FNFRegisterResponse | null>(null);
  const [strError, setStrError] = useState("");
  const [strInfo, setStrInfo] = useState("");
  const [blnLoading, setBlnLoading] = useState(false);
  const blnCanView = canView();
  const blnCanDownloadAdvice = objSettlementRights.can("mark_paid");
  const blnCanExport = can("export");
  // Employee filter: one entry per employee code, the same multi-select as the other reports.
  const [lstEmployeeOptions, setLstEmployeeOptions] = useState<{ strValue: string; strLabel: string }[]>([]);
  const [strLookupError, setStrLookupError] = useState("");
  useEffect(() => {
    if (blnRightsLoading || !blnCanView) return;
    let blnActive = true;
    fnfSettlementService.getRegisterFilterOptions()
      .then((dicOptions) => {
        if (!blnActive) return;
        setLstEmployeeOptions(dicOptions.lstEmployees.map((dicEmployee) => ({ strValue: dicEmployee.strEmployeeCode, strLabel: `${dicEmployee.strEmployeeCode} - ${dicEmployee.strEmployeeName}` })));
      })
      .catch((objError) => { if (blnActive) setStrLookupError(objError instanceof Error ? objError.message : "Unable to load the employee list."); });
    return () => { blnActive = false; };
  }, [blnRightsLoading, blnCanView]);

  async function loadRegister() {
    setBlnLoading(true);
    setStrError("");
    setBlnHasSearched(true);
    try {
      setObjRegister(await fnfSettlementService.getRegister({ ...dicFilters, employee_codes: dicFilters.employee_codes ?? "" }));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load the F&F register.");
    } finally {
      setBlnLoading(false);
    }
  }

  async function handlePaymentAdvice() {
    setStrError("");
    setStrInfo("");
    try {
      const objAdvice = await fnfSettlementService.getPaymentAdvice();
      if (!objAdvice.lstRows.length) {
        setStrInfo("No locked settlements are waiting for payment.");
        return;
      }
      downloadPaymentAdvice(objAdvice.lstRows);
      setStrInfo(`Payment advice downloaded: ${objAdvice.lstRows.length} settlement(s), total ${formatCurrency(objAdvice.decTotal)}.${objAdvice.intIssueCount ? ` ${objAdvice.intIssueCount} row(s) have bank detail issues - see the Issue column.` : ""}`);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to prepare the payment advice.");
    }
  }

  // Generate-first: the register loads only when the user clicks Generate. The remembered filters
  // stay filled in when the screen is reopened, but the old register is not reloaded by itself.
  useEffect(() => {
    if (blnRestoreLoadDoneRef.current) return;
    blnRestoreLoadDoneRef.current = true;
    if (blnHasSearched) setBlnHasSearched(false);
    // Runs once on open; every load comes from the Generate button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Component columns (Basic, HRA, Leave Encashment, ...) come from the settlements' lines, so the
  // grid - and the Excel export, which writes the same columns - shows every component paid.
  const lstColumns = useMemo<CommonTableColumn<FNFRegisterGridRow>[]>(
    () => buildFNFRegisterColumns(objRegister?.lstComponentColumns).map((objColumn) => ({
      field: objColumn.field, headerName: objColumn.headerName, width: objColumn.width, ...(objColumn.blnAmount ? { align: "right" as const } : {}),
    })),
    [objRegister],
  );
  const lstRows = useMemo(() => buildFNFRegisterRows(objRegister), [objRegister]);

  if (!blnRightsLoading && !blnCanView) return <Alert severity="error">You do not have access to the F&amp;F register.</Alert>;

  return (
    <Box className={styles.page} data-controlid="payroll.fnf-register.page">
      <FNFReportHeader
        strControlPrefix="payroll.fnf-register"
        blnDisabled={blnLoading || blnRightsLoading}
        lstFilters={[
          <TextField key="from" className="app-mui-text-field" size="small" fullWidth type="date" label="LWD From" InputLabelProps={{ shrink: true }} value={dicFilters.lwd_from} onChange={(e) => setDicFilters((d) => ({ ...d, lwd_from: e.target.value }))} controlId="payroll.fnf-register.lwd-from.input" />,
          <TextField key="to" className="app-mui-text-field" size="small" fullWidth type="date" label="LWD To" InputLabelProps={{ shrink: true }} value={dicFilters.lwd_to} onChange={(e) => setDicFilters((d) => ({ ...d, lwd_to: e.target.value }))} controlId="payroll.fnf-register.lwd-to.input" />,
          <CheckboxMultiSelectFilter key="employee" strLabel="Employee" strValue={dicFilters.employee_codes ?? ""} fnOnChange={(strValue) => setDicFilters((d) => ({ ...d, employee_codes: strValue }))} lstOptions={lstEmployeeOptions} strPlaceholder="All employees" strControlId="payroll.fnf-register.employee.select" blnDisabled={blnLoading || blnRightsLoading} />,
          <TextField key="status" className="app-mui-text-field" size="small" fullWidth select label="Status" value={dicFilters.status} onChange={(e) => setDicFilters((d) => ({ ...d, status: e.target.value }))} controlId="payroll.fnf-register.status.select">
            {lstStatuses.map((strStatus) => <MenuItem key={strStatus} value={strStatus}>{formatStatus(strStatus)}</MenuItem>)}
          </TextField>,
        ]}
        fnSearch={() => loadRegister().catch(() => undefined)}
        fnClear={() => { setDicFilters(dicDefaultFilters); setObjRegister(null); setBlnHasSearched(false); setStrError(""); setStrInfo(""); }}
        objExtraActions={blnCanDownloadAdvice ? <Button className={reportStyles.secondaryButton} startIcon={<DownloadRoundedIcon />} onClick={() => handlePaymentAdvice().catch(() => undefined)} controlId="payroll.fnf-register.payment-advice.button">Payment Advice</Button> : null}
        lstNotices={[
          { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
          { strKey: "info", strSeverity: "info", objMessage: strInfo },
          { strKey: "lookup-error", strSeverity: "error", objMessage: strLookupError, fnDismiss: () => setStrLookupError("") },
        ]}
      >
        {objRegister && lstRows.length ? (
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3, mt: 1.5 }}>
            {lstSummaryColumns.map((objColumn) => (
              <Box key={objColumn.field}><Typography sx={{ color: "#64748b", fontSize: "0.75rem" }}>Total {objColumn.headerName}</Typography><Typography sx={{ fontWeight: 800 }}>{formatCurrency(objRegister.dicTotals[objColumn.field] || 0)}</Typography></Box>
            ))}
          </Box>
        ) : null}
      </FNFReportHeader>
      <CommonTable
        fitColumnsToContent
        columns={lstColumns}
        rows={lstRows}
        rowIdField="id"
        exportFileName="fnf_register"
        showExportOptions={blnCanExport}
        emptyMessage={blnLoading ? "Loading..." : "No settlements for the selected period."}
        searchPromptMessage={blnLoading || objRegister ? undefined : "Select the period and click Generate to view the register."}
        testIdPrefix="payroll.fnf-register"
        showPaginationSummary
        onRowClick={(objRow) => { if (objRow.strRecordUUID) objRouter.push(`/payroll/fnf-settlements/${objRow.strRecordUUID}`); }}
        minTableWidth={Math.max(1900, lstColumns.length * 125)}
      />
    </Box>
  );
}
