"use client";

import PayrollDataChangedNotice from "@/features/payroll/components/PayrollDataChangedNotice";
import { usePayrollDataFreshness } from "@/features/payroll/hooks/usePayrollDataFreshness";

import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";

import { DottedLoader } from "@/components/shared/BlockingLoader";
import RegisterViewer, { registerViewerZIndex, type RegisterViewerColumn } from "./RegisterViewer";
import PageNotices from "@/Common/components/PageNotices";
import { PayrollReportActions, PayrollReportFilters, PayrollReportLayout } from "./PayrollReportLayout";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import {
  pfEcrReportService,
  type PfEcrEntityOption,
  type PfEcrExportFormat,
  type PfEcrFilters,
  type PfEcrReport,
  type PfEcrRow,
  type PfEcrReturnType,
  type PfEcrRunOption,
} from "@/features/reports/services/pfEcrReportService";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";

const lstRowsPerPageOptions = [20, 50, 100];

type ReturnColumn = { strKey: string; strLabel: string; intWidth: number; blnNumber: boolean };

// Columns in the order of each return's upload file; the grid uses the same sequence.
const dicReturnColumns: Record<PfEcrReturnType, ReturnColumn[]> = {
  PF: [
    { strKey: "strUan", strLabel: "UAN", intWidth: 140, blnNumber: false },
    { strKey: "strMemberName", strLabel: "Member Name", intWidth: 220, blnNumber: false },
    { strKey: "intGrossWages", strLabel: "Gross Wages", intWidth: 120, blnNumber: true },
    { strKey: "intEpfWages", strLabel: "EPF Wages", intWidth: 110, blnNumber: true },
    { strKey: "intEpsWages", strLabel: "EPS Wages", intWidth: 110, blnNumber: true },
    { strKey: "intEdliWages", strLabel: "EDLI Wages", intWidth: 110, blnNumber: true },
    { strKey: "intEeShare", strLabel: "EE Share Remitted", intWidth: 140, blnNumber: true },
    { strKey: "intEpsContribution", strLabel: "EPS Contribution Remitted", intWidth: 170, blnNumber: true },
    { strKey: "intErShare", strLabel: "ER Share Remitted", intWidth: 140, blnNumber: true },
    { strKey: "intNcpDays", strLabel: "NCP Days", intWidth: 100, blnNumber: true },
    { strKey: "intRefundOfAdvances", strLabel: "Refund of Advances", intWidth: 150, blnNumber: true },
  ],
  ESIC: [
    { strKey: "strIpNumber", strLabel: "IP Number", intWidth: 130, blnNumber: false },
    { strKey: "strIpName", strLabel: "IP Name", intWidth: 240, blnNumber: false },
    { strKey: "intDays", strLabel: "Days Paid", intWidth: 110, blnNumber: true },
    { strKey: "intWages", strLabel: "Total Monthly Wages", intWidth: 170, blnNumber: true },
    { strKey: "strReasonCode", strLabel: "Reason Code", intWidth: 120, blnNumber: false },
    { strKey: "strLastWorkingDay", strLabel: "Last Working Day", intWidth: 150, blnNumber: false },
  ],
};

const lstColumnGroups = ["Employee Information", "Wages and Contributions", "Return Details"];
const lstEmptyRows: PfEcrRow[] = [];

// Upload files each return can be exported as, in the client's template layouts.
const dicReturnExports: Record<PfEcrReturnType, Array<{ strFormat: PfEcrExportFormat; strLabel: string }>> = {
  PF: [
    { strFormat: "xlsx", strLabel: "Export Excel" },
    { strFormat: "txt", strLabel: "Export TXT" },
  ],
  ESIC: [
    { strFormat: "xlsx", strLabel: "Export ESIC ECR" },
    { strFormat: "mc", strLabel: "Export MC Template" },
  ],
};

function formatNumber(intValue: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(intValue || 0);
}

function getPreviousMonth() {
  const dtNow = new Date();
  const dtPrevious = new Date(dtNow.getFullYear(), dtNow.getMonth() - 1, 1);
  return `${dtPrevious.getFullYear()}-${String(dtPrevious.getMonth() + 1).padStart(2, "0")}`;
}

export default function PfEcrReportPage() {
  const { blnLoading: blnRightsLoading, canDoAny, canViewAny } = useModuleActionAccess([
    "REPORTS",
    "PF_ECR_REPORT",
    "STATUTORY_REPORT",
    "REPORT_STATUTORY",
    "PAYROLL_RESULTS",
    "PAYROLL_RESULT",
  ]);
  const blnCanView = canViewAny() || canDoAny("view") || canDoAny("list");
  const blnCanExport = canDoAny("export");

  const [strReturnType, setStrReturnType] = useState<PfEcrReturnType>("PF");
  const [strPayrollMonth, setStrPayrollMonth] = useState("");
  const [strEntity, setStrEntity] = useState("");
  const [strPayrollRunID, setStrPayrollRunID] = useState("");
  const [lstEntities, setLstEntities] = useState<PfEcrEntityOption[]>([]);
  const [lstRuns, setLstRuns] = useState<PfEcrRunOption[]>([]);
  const [objReport, setObjReport] = useState<PfEcrReport | null>(null);
  const [blnOptionsLoading, setBlnOptionsLoading] = useState(false);
  const [blnReportLoading, setBlnReportLoading] = useState(false);
  const objPayrollFreshness = usePayrollDataFreshness(blnCanView);
  const [blnExporting, setBlnExporting] = useState(false);
  // Format waiting for confirmation because some members cannot be filed.
  const [strConfirmFormat, setStrConfirmFormat] = useState<PfEcrExportFormat | "">("");
  const [strError, setStrError] = useState("");
  // Guards against a slow response for an earlier selection overwriting the current one.
  const intRequestSequence = useRef(0);

  const blnBusy = blnRightsLoading || blnOptionsLoading || blnReportLoading || blnExporting;
  const blnCanGenerate = Boolean(strPayrollMonth && strEntity && strPayrollRunID) && !blnBusy;

  // Separate from intRequestSequence: a month changed quickly must not let the older month's runs win.
  const intOptionsSequence = useRef(0);

  async function loadOptions(strMonth: string) {
    const intRequest = ++intOptionsSequence.current;
    setBlnOptionsLoading(true);
    setStrError("");
    try {
      const objOptions = await pfEcrReportService.getOptions(strMonth);
      if (intRequest !== intOptionsSequence.current) {
        return null;
      }
      setLstEntities(objOptions.lstEntities);
      setLstRuns(objOptions.lstRuns);
      setStrEntity((strPrevious) => (objOptions.lstEntities.some((dicEntity) => dicEntity.strValue === strPrevious) ? strPrevious : ""));
      setStrPayrollRunID(objOptions.lstRuns.length === 1 ? objOptions.lstRuns[0].strValue : "");
      return objOptions;
    } catch (objError) {
      if (intRequest === intOptionsSequence.current) {
        setStrError(objError instanceof Error ? objError.message : "Unable to load PF ECR filters.");
      }
      return null;
    } finally {
      if (intRequest === intOptionsSequence.current) {
        setBlnOptionsLoading(false);
      }
    }
  }

  useEffect(() => {
    if (!blnCanView) {
      return;
    }
    (async () => {
      const objInitial = await pfEcrReportService.getOptions("").catch(() => null);
      const strMonth = objInitial?.strDefaultPayrollMonth || getPreviousMonth();
      setStrPayrollMonth(strMonth);
      await loadOptions(strMonth);
    })().catch(() => undefined);
  }, [blnCanView]);

  function clearReport() {
    intRequestSequence.current += 1;
    setObjReport(null);
    setStrError("");
  }

  function handleMonthChange(strMonth: string) {
    setStrPayrollMonth(strMonth);
    clearReport();
    setStrPayrollRunID("");
    if (strMonth) {
      loadOptions(strMonth).catch(() => undefined);
    } else {
      setLstRuns([]);
    }
  }

  function handleReturnTypeChange(strValue: PfEcrReturnType) {
    setStrReturnType(strValue);
    clearReport();
  }

  function handleEntityChange(strValue: string) {
    // Never carry another entity's rows forward.
    setStrEntity(strValue);
    clearReport();
  }

  function handleRunChange(strValue: string) {
    setStrPayrollRunID(strValue);
    clearReport();
  }

  function getFilters(): PfEcrFilters {
    return { strPayrollMonth, strEntity, strPayrollRunID, strReturnType };
  }

  async function generateReport() {
    const intSequence = intRequestSequence.current + 1;
    intRequestSequence.current = intSequence;
    setBlnReportLoading(true);
    setStrError("");
    setObjReport(null);
    try {
      // Remembers the figures' version so a later reprocess shows the Refresh notice.
      const objResult = await objPayrollFreshness.trackLoad(() => pfEcrReportService.getReport(getFilters()), strPayrollMonth, generateReport);
      if (intRequestSequence.current === intSequence) {
        setObjReport(objResult);
      }
    } catch (objError) {
      if (intRequestSequence.current === intSequence) {
        setStrError(objError instanceof Error ? objError.message : "Unable to generate the report.");
      }
    } finally {
      if (intRequestSequence.current === intSequence) {
        setBlnReportLoading(false);
      }
    }
  }

  async function exportFile(strFormat: PfEcrExportFormat) {
    if (!objReport) {
      return;
    }
    setStrConfirmFormat("");
    setBlnExporting(true);
    setStrError("");
    try {
      const strFallbackFileName = objReport.dicSummary.strFileName.replace(/\.xlsx$/i, strFormat === "txt" ? ".txt" : ".xlsx");
      await pfEcrReportService.downloadFile(getFilters(), strFormat, strFallbackFileName);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to export the file.");
    } finally {
      setBlnExporting(false);
    }
  }

  async function requestExport(strFormat: PfEcrExportFormat) {
    if (objReport && objReport.dicIssueCounts.Blocking > 0) {
      setStrConfirmFormat(strFormat);
      return;
    }
    await exportFile(strFormat);
  }

  const strShownReturnType = objReport?.strReturnType ?? strReturnType;
  const lstTableRows = objReport?.lstRows ?? lstEmptyRows;
  const lstTableColumns: RegisterViewerColumn<PfEcrRow>[] = [
    {
      strKey: "strEmployeeCode",
      strLabel: "Employee Code",
      strGroup: "Employee Information",
      intScreenWidth: 130,
      fnCell: (row) => row.strEmployeeCode,
      fnSort: (row) => row.strEmployeeCode,
    },
    ...dicReturnColumns[strShownReturnType].map((column): RegisterViewerColumn<PfEcrRow> => {
      const key = column.strKey;
      const isName = key === "strMemberName" || key === "strIpName";
      const isIdentifier = key === "strUan" || key === "strIpNumber";
      const isReturnDetail = ["intNcpDays", "intRefundOfAdvances", "strReasonCode", "strLastWorkingDay"].includes(key);
      const value = (row: PfEcrRow) => column.blnNumber ? Number(row[key] ?? 0) : String(row[key] || "-");
      return {
        strKey: isName ? "strEmployeeName" : key,
        strLabel: column.strLabel,
        strGroup: isName || isIdentifier ? "Employee Information" : isReturnDetail ? "Return Details" : "Wages and Contributions",
        intScreenWidth: column.intWidth,
        strAlign: column.blnNumber ? "right" : "left",
        fnSort: value,
        fnCell: (row) => column.blnNumber ? formatNumber(Number(value(row))) : value(row),
        objTotal: objReport && column.blnNumber ? formatNumber(objReport.dicTotals[key] ?? 0) : undefined,
      };
    }),
  ];

  const dicIssueCounts = objReport?.dicIssueCounts;
  // Only what stops a member from being filed is shown; warnings stay off this screen.
  const lstBlockingIssues = (objReport?.lstIssues ?? []).filter((dicIssue) => dicIssue.strSeverity === "Blocking");

  const objBlockingIssueList = (
    <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5, maxHeight: 160, overflowY: "auto" }}>
      {lstBlockingIssues.map((dicIssue, intIndex) => (
        <Typography component="li" variant="body2" key={`${dicIssue.strEmployeeCode}-${intIndex}`}>
          {dicIssue.strEmployeeCode ? `${dicIssue.strEmployeeCode} ${dicIssue.strEmployeeName}: ` : ""}{dicIssue.strIssue}
        </Typography>
      ))}
    </Box>
  );

  return (
    <PayrollReportLayout>
      <PayrollReportFilters>
        <Box className={styles.reportSearchField}>
          <TextField
            className="app-mui-text-field"
            size="small"
            select
            label="Return"
            value={strReturnType}
            onChange={(objEvent) => handleReturnTypeChange(objEvent.target.value as PfEcrReturnType)}
            disabled={blnBusy || !blnCanView}
            fullWidth
            required
            InputLabelProps={{ shrink: true }}
            controlId="reports.pf-ecr.return-type.select"
          >
            <MenuItem value="PF">PF (EPFO)</MenuItem>
            <MenuItem value="ESIC">ESIC</MenuItem>
          </TextField>
        </Box>
        <Box className={styles.reportSearchField}>
          <TextField
            className="app-mui-text-field"
            size="small"
            type="month"
            label="Payroll Month"
            value={strPayrollMonth}
            onChange={(objEvent) => handleMonthChange(objEvent.target.value)}
            disabled={blnBusy || !blnCanView}
            fullWidth
            required
            InputLabelProps={{ shrink: true }}
            controlId="reports.pf-ecr.payroll-month.input"
          />
        </Box>
        <Box className={styles.reportSearchField}>
          <TextField
            className="app-mui-text-field"
            size="small"
            select
            label="Entity"
            value={strEntity}
            onChange={(objEvent) => handleEntityChange(objEvent.target.value)}
            disabled={blnBusy || !blnCanView}
            fullWidth
            required
            InputLabelProps={{ shrink: true }}
            SelectProps={{ displayEmpty: true }}
            controlId="reports.pf-ecr.entity.select"
          >
            <MenuItem value="" disabled>Select entity</MenuItem>
            {lstEntities.map((dicEntity) => (
              <MenuItem key={dicEntity.strValue} value={dicEntity.strValue}>{dicEntity.strLabel}</MenuItem>
            ))}
          </TextField>
        </Box>
        <Box className={styles.reportSearchField}>
          <TextField
            className="app-mui-text-field"
            size="small"
            select
            label="Payroll Run"
            value={strPayrollRunID}
            onChange={(objEvent) => handleRunChange(objEvent.target.value)}
            disabled={blnBusy || !blnCanView || lstRuns.length === 0}
            fullWidth
            required
            InputLabelProps={{ shrink: true }}
            SelectProps={{ displayEmpty: true }}
            helperText={strPayrollMonth && !blnOptionsLoading && lstRuns.length === 0 ? "No processed payroll run for this month." : undefined}
            controlId="reports.pf-ecr.payroll-run.select"
          >
            <MenuItem value="" disabled>Select payroll run</MenuItem>
            {lstRuns.map((dicRun) => (
              <MenuItem key={dicRun.strValue} value={dicRun.strValue}>
                {dicRun.strLabel} ({dicRun.strRunStatus}{dicRun.blnIsLocked ? ", Locked" : ""})
              </MenuItem>
            ))}
          </TextField>
        </Box>
        <PayrollReportActions>
          <Button className={styles.primaryButton} startIcon={<PlayArrowRoundedIcon />} onClick={() => generateReport().catch(() => undefined)} disabled={!blnCanGenerate} controlId="reports.pf-ecr.generate.button">
            Generate
          </Button>
          <PageNotices
            strControlId="reports.pf-ecr.notices"
            lstNotices={[
              !blnRightsLoading && !blnCanView ? { strKey: "rights", strSeverity: "warning", objMessage: "PF ECR report view access is not available for your user group." } : null,
              { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
              lstBlockingIssues.length > 0
                ? {
                    strKey: "blocking-issues",
                    strSeverity: "error",
                    strTitle: objReport?.intExcludedCount ? `${objReport.intExcludedCount} member(s) left out of the upload files` : "Needs attention before filing",
                    objMessage: objBlockingIssueList,
                    blnToast: false,
                  }
                : null,
            ]}
          />
        </PayrollReportActions>
      </PayrollReportFilters>

      <PayrollDataChangedNotice objFreshness={objPayrollFreshness} blnRefreshing={blnReportLoading} />

      <Box sx={{ display: "flex", flexDirection: "column", flex: "1 0 260px" }}>
        <RegisterViewer
          title="PF / ESIC ECR Report"
          periodLabel={objReport ? `${objReport.dicSummary.strPayrollMonthLabel} ? ${objReport.dicSummary.strEntityLabel}` : undefined}
          columns={lstTableColumns}
          rows={lstTableRows}
          groups={lstColumnGroups}
          rowKey={(row) => row.intEmployeeID}
          loading={blnReportLoading}
          loadingIndicator={<DottedLoader intSize={32} sx={{ mx: "auto" }} />}
          hasSearched={Boolean(objReport)}
          error={!objReport && blnCanGenerate ? strError : ""}
          notice={objReport && strError ? <Alert severity="error">{strError}</Alert> : undefined}
          exports={blnCanExport && objReport ? dicReturnExports[strShownReturnType].map((format) => ({
            label: format.strLabel,
            controlId: `reports.pf-ecr.export-${strShownReturnType.toLowerCase()}-${format.strFormat}.button`,
            run: () => requestExport(format.strFormat),
          })) : []}
          exportsDisabled={blnBusy || objReport?.intMemberCount === 0}
          pageSizes={lstRowsPerPageOptions}
          pageResetKey={objReport}
          searchPrompt="Select return, payroll month, entity and payroll run, then Generate."
          emptyMessage={`No ${strShownReturnType} members for this entity in the selected run.`}
          totalLabel={objReport ? `Grand Total (${objReport.intMemberCount} members)` : undefined}
          onRetry={blnCanGenerate ? () => void generateReport() : undefined}
          controlPrefix="reports.pf-ecr"
        />
      </Box>

      <Dialog open={Boolean(strConfirmFormat)} onClose={() => setStrConfirmFormat("")} sx={{ zIndex: registerViewerZIndex + 2 }}>
        <DialogTitle>Export with issues?</DialogTitle>
        <DialogContent>
          <Typography>
            {dicIssueCounts?.Blocking ?? 0} issue(s) need attention (listed above). Members without a valid UAN / IP number are left out of the file.
          </Typography>
          {objBlockingIssueList}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStrConfirmFormat("")} controlId="reports.pf-ecr.export-cancel.button">Cancel</Button>
          <Button variant="contained" onClick={() => { if (strConfirmFormat) { exportFile(strConfirmFormat).catch(() => undefined); } }} controlId="reports.pf-ecr.export-confirm.button">Export anyway</Button>
        </DialogActions>
      </Dialog>
    </PayrollReportLayout>
  );
}
