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
import { readReportRunDeepLink } from "@/features/reports/utils/reportRunDeepLink";

import { DottedLoader } from "@/components/shared/BlockingLoader";
import RegisterViewer, { registerViewerZIndex, type RegisterExportView, type RegisterViewerColumn } from "./RegisterViewer";
import PageNotices from "@/Common/components/PageNotices";
import { PayrollReportActions, PayrollReportFilters, PayrollReportLayout } from "./PayrollReportLayout";
import { getRunNameOnly } from "@/features/payroll/utils/payrollRunName";
import PayrollRunFilter from "./PayrollRunFilter";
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
  strAllEntitiesValue,
} from "@/features/reports/services/pfEcrReportService";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { exportRegisterViewExcel } from "@/features/reports/utils/registerViewExport";
import { AutoSelectSingleOption, selectClearAdornment } from "@/Common/components/SelectSingleOptionHelpers";

const lstRowsPerPageOptions = [20, 50, 100];

type ReturnColumn = { strKey: string; strLabel: string; intWidth: number; blnNumber: boolean };

// Columns in the order of each return's upload file; the grid uses the same sequence. ESIC starts with
// the client's six columns and headings, followed by our own (not part of the upload files).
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
    { strKey: "intDays", strLabel: "No of Days for which wages paid/payable during the month", intWidth: 220, blnNumber: true },
    { strKey: "intWages", strLabel: "Total Monthly Wages", intWidth: 170, blnNumber: true },
    { strKey: "strReasonCode", strLabel: "Reason Code for Zero workings days", intWidth: 190, blnNumber: false },
    { strKey: "strLastWorkingDay", strLabel: "Last Working Day", intWidth: 150, blnNumber: false },
    { strKey: "strEmployeeCode", strLabel: "Employee Code", intWidth: 130, blnNumber: false },
    { strKey: "strEntityName", strLabel: "Entity", intWidth: 170, blnNumber: false },
    { strKey: "decEsiEmployee", strLabel: "Calculated ESI (Employee)", intWidth: 170, blnNumber: true },
    { strKey: "decEsiEmployer", strLabel: "Calculated ESI (Employer)", intWidth: 170, blnNumber: true },
    { strKey: "decEsiTotal", strLabel: "Total ESI", intWidth: 120, blnNumber: true },
  ],
};

const lstColumnGroups = ["Employee Information", "Wages and Contributions", "Return Details"];
const strEsiCalculationGroup = "ESI Calculation";
const lstEsicColumnGroups = [...lstColumnGroups, strEsiCalculationGroup];
const lstEsiCalculationKeys = ["strEmployeeCode", "strEntityName", "decEsiEmployee", "decEsiEmployer", "decEsiTotal"];
const lstEmptyRows: PfEcrRow[] = [];
const lstEsicFrozenKeys = ["strIpNumber", "strEmployeeName"];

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

// Each return is its own menu (own User Group Rights); the page is told which one it shows.
const dicReturnPages: Record<PfEcrReturnType, { strTitle: string; lstModuleCodes: string[]; strControlPrefix: string }> = {
  PF: { strTitle: "PF ECR Report", lstModuleCodes: ["PF_ECR_REPORT"], strControlPrefix: "reports.pf-ecr" },
  ESIC: { strTitle: "ESI Contribution Report", lstModuleCodes: ["ESI_CONTRIBUTION_REPORT"], strControlPrefix: "reports.esi-contribution" },
};

function formatNumber(intValue: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(intValue || 0);
}

function getPreviousMonth() {
  const dtNow = new Date();
  const dtPrevious = new Date(dtNow.getFullYear(), dtNow.getMonth() - 1, 1);
  return `${dtPrevious.getFullYear()}-${String(dtPrevious.getMonth() + 1).padStart(2, "0")}`;
}

type PfEcrReportPageProps = { strReturnType: PfEcrReturnType };

export default function PfEcrReportPage({ strReturnType }: PfEcrReportPageProps) {
  const objPage = dicReturnPages[strReturnType];
  const strControlPrefix = objPage.strControlPrefix;
  const { blnLoading: blnRightsLoading, canDoAny, canViewAny } = useModuleActionAccess(objPage.lstModuleCodes);
  const blnCanView = canViewAny() || canDoAny("view") || canDoAny("list");
  const blnCanExport = canDoAny("export");

  const [strPayrollMonth, setStrPayrollMonth] = useState("");
  const [strEntity, setStrEntity] = useState(strAllEntitiesValue);
  // 8.1: opened from a payroll run that covers one entity - Entity is filled in and locked.
  const [blnEntityLocked, setBlnEntityLocked] = useState(false);
  const [lstEntities, setLstEntities] = useState<PfEcrEntityOption[]>([]);
  const [lstRuns, setLstRuns] = useState<PfEcrRunOption[]>([]);
  // The month's run the return is built from; picked on its own when the month has only one run.
  const [strPayrollRunID, setStrPayrollRunID] = useState("");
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
  // Generate needs one of the month's processed runs picked.
  const blnCanGenerate = Boolean(strPayrollMonth && strEntity && strPayrollRunID && lstRuns.length > 0) && !blnBusy;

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
      setStrEntity((strPrevious) => (objOptions.lstEntities.some((dicEntity) => dicEntity.strValue === strPrevious) ? strPrevious : strAllEntitiesValue));
      return objOptions;
    } catch (objError) {
      if (intRequest === intOptionsSequence.current) {
        setStrError(objError instanceof Error ? objError.message : `Unable to load ${objPage.strTitle} filters.`);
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
      // Opened from a payroll run (?month=&run=): that month and run, generated at once.
      const objDeepLink = readReportRunDeepLink();
      const objInitial = objDeepLink ? null : await pfEcrReportService.getOptions("").catch(() => null);
      const strMonth = objDeepLink?.strMonth || objInitial?.strDefaultPayrollMonth || getPreviousMonth();
      setStrPayrollMonth(strMonth);
      const objOptions = await loadOptions(strMonth);
      const objLinkedRun = objDeepLink?.strRunID
        ? objOptions?.lstRuns.find((dicRun) => String(dicRun.intPayrollRunID) === objDeepLink.strRunID)
        : undefined;
      if (objLinkedRun) {
        const lstRunEntities = objLinkedRun.lstEntityValues ?? [];
        if (lstRunEntities.length === 1 && objOptions?.lstEntities.some((dicEntity) => dicEntity.strValue === lstRunEntities[0])) {
          setStrEntity(lstRunEntities[0]);
          setBlnEntityLocked(true);
        }
        setStrPayrollRunID(objLinkedRun.strValue);
        setBlnAutoGenerate(true);
      }
    })().catch(() => undefined);
  }, [blnCanView]);

  const [blnAutoGenerate, setBlnAutoGenerate] = useState(false);
  useEffect(() => {
    if (!blnAutoGenerate || !strPayrollRunID || blnOptionsLoading) return;
    setBlnAutoGenerate(false);
    generateReport().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnAutoGenerate, strPayrollRunID, blnOptionsLoading]);

  function clearReport() {
    intRequestSequence.current += 1;
    setObjReport(null);
    setStrError("");
  }

  function handleMonthChange(strMonth: string) {
    setStrPayrollMonth(strMonth);
    setBlnEntityLocked(false);
    clearReport();
    if (strMonth) {
      loadOptions(strMonth).catch(() => undefined);
    } else {
      setLstRuns([]);
    }
  }

  function handleEntityChange(strValue: string) {
    // Never carry another entity's rows forward.
    setStrEntity(strValue);
    clearReport();
  }

  function handleRunChange(strValue: string) {
    if (strValue === strPayrollRunID) return;
    setStrPayrollRunID(strValue);
    clearReport();
  }

  function getFilters(): PfEcrFilters {
    return { strPayrollMonth, strEntity, strReturnType, strPayrollRunID };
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
      // Server name wins (Content-Disposition); this is only used if the header is missing.
      const strBaseName = objReport.dicSummary.strFileName.replace(/\.xlsx$/i, "");
      const strUnitPart = strBaseName.replace(/^PF_ECR_/, "");
      const strFallbackFileName = strReturnType === "ESIC"
        ? `${strFormat === "mc" ? "ESIC_MC" : "ESIC_ECR"}_${strUnitPart}.xlsx`
        : `${strBaseName}.${strFormat === "txt" ? "txt" : "xlsx"}`;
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
    // ESIC lists the code after the client's six columns.
    ...(strShownReturnType === "ESIC" ? [] : [{
      strKey: "strEmployeeCode",
      strLabel: "Employee Code",
      strGroup: "Employee Information",
      intScreenWidth: 130,
      fnCell: (row: PfEcrRow) => row.strEmployeeCode,
      fnSort: (row: PfEcrRow) => row.strEmployeeCode,
    }]),
    ...dicReturnColumns[strShownReturnType].map((column): RegisterViewerColumn<PfEcrRow> => {
      const key = column.strKey;
      const isName = key === "strMemberName" || key === "strIpName";
      const isIdentifier = key === "strUan" || key === "strIpNumber";
      const isReturnDetail = ["intNcpDays", "intRefundOfAdvances", "strReasonCode", "strLastWorkingDay"].includes(key);
      const value = (row: PfEcrRow) => column.blnNumber ? Number(row[key] ?? 0) : String(row[key] || "-");
      return {
        strKey: isName ? "strEmployeeName" : key,
        strLabel: column.strLabel,
        strGroup: lstEsiCalculationKeys.includes(key) ? strEsiCalculationGroup : isName || isIdentifier ? "Employee Information" : isReturnDetail ? "Return Details" : "Wages and Contributions",
        intScreenWidth: column.intWidth,
        strAlign: column.blnNumber ? "right" : "left",
        fnSort: value,
        fnCell: (row) => column.blnNumber ? formatNumber(Number(value(row))) : value(row),
        objTotal: objReport && column.blnNumber ? formatNumber(objReport.dicTotals[key] ?? 0) : undefined,
      };
    }),
  ];

  const strPeriodLabel = objReport
    ? `${objReport.dicSummary.strPayrollMonthLabel} · ${objReport.dicSummary.strEntityLabel} · ${getRunNameOnly(objReport.dicSummary.strRunLabel)}`
    : undefined;

  // The report as listed on screen, extra columns included; the upload files keep the client's layout.
  function exportEsicReport(objView: RegisterExportView<PfEcrRow>) {
    if (!objReport) return Promise.resolve();
    const strUnitPart = objReport.dicSummary.strFileName.replace(/^PF_ECR_/, "").replace(/\.xlsx$/i, "");
    return exportRegisterViewExcel(`ESIC_Report_${strUnitPart}.xlsx`, {
      strTitle: objPage.strTitle,
      strSubtitle: strPeriodLabel,
      lstColumns: lstTableColumns,
      objView,
      // Same total as the screen: members left out of the return are not counted.
      fnInTotal: (row) => row.blnIncluded,
      strNumberFormat: "General",
    });
  }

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
            type="month"
            label="Payroll Month"
            value={strPayrollMonth}
            onChange={(objEvent) => handleMonthChange(objEvent.target.value)}
            disabled={blnBusy || !blnCanView}
            fullWidth
            required
            InputLabelProps={{ shrink: true }}
            helperText={strPayrollMonth && !blnOptionsLoading && lstRuns.length === 0 ? "No processed payroll run for this month." : undefined}
            controlId={`${strControlPrefix}.payroll-month.input`}
          />
        </Box>
        <Box className={styles.reportSearchField}>
          <PayrollRunFilter
            strMonth={strPayrollMonth}
            strValue={strPayrollRunID}
            fnOnChange={handleRunChange}
            lstOptions={lstRuns.map((dicRun) => ({ strValue: dicRun.strValue, strLabel: dicRun.strRunStatus ? `${dicRun.strLabel} · ${dicRun.strRunStatus}` : dicRun.strLabel }))}
            blnOptionsReady={!blnOptionsLoading}
            blnAllowAll={false}
            blnRequired
            strControlId={`${strControlPrefix}.payroll-run.select`}
            blnDisabled={blnBusy || !blnCanView}
          />
        </Box>
        <Box className={styles.reportSearchField}>
          <AutoSelectSingleOption lstValues={lstEntities.filter((dicEntity) => dicEntity.strValue !== strAllEntitiesValue).map((dicEntity) => dicEntity.strValue)} value={strEntity === strAllEntitiesValue ? "" : strEntity} onSelect={(v) => handleEntityChange(v)} blnDisabled={blnBusy || !blnCanView || blnEntityLocked} />
          <TextField
            className="app-mui-text-field"
            size="small"
            select
            label="Entity"
            value={strEntity}
            onChange={(objEvent) => handleEntityChange(objEvent.target.value)}
            disabled={blnBusy || !blnCanView || blnEntityLocked}
            fullWidth
            required
            InputLabelProps={{ shrink: true }}
            InputProps={{ endAdornment: selectClearAdornment(strEntity === strAllEntitiesValue ? "" : strEntity, () => handleEntityChange(strAllEntitiesValue), blnBusy || !blnCanView || blnEntityLocked, "Entity") }}
            SelectProps={{ displayEmpty: true }}
            controlId={`${strControlPrefix}.entity.select`}
          >
            {lstEntities.map((dicEntity) => (
              <MenuItem key={dicEntity.strValue} value={dicEntity.strValue}>{dicEntity.strLabel}</MenuItem>
            ))}
          </TextField>
        </Box>
        <PayrollReportActions>
          <Button className={styles.primaryButton} startIcon={<PlayArrowRoundedIcon />} onClick={() => generateReport().catch(() => undefined)} disabled={!blnCanGenerate} controlId={`${strControlPrefix}.generate.button`}>
            Generate
          </Button>
          <PageNotices
            strControlId={`${strControlPrefix}.notices`}
            lstNotices={[
              !blnRightsLoading && !blnCanView ? { strKey: "rights", strSeverity: "warning", objMessage: `${objPage.strTitle} view access is not available for your user group.` } : null,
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
          // 8.3: on the ESI report the IP Number leads, before the employee name (as in the export).
          frozenKeys={strShownReturnType === "ESIC" ? lstEsicFrozenKeys : undefined}
          title={objPage.strTitle}
          periodLabel={strPeriodLabel}
          columns={lstTableColumns}
          rows={lstTableRows}
          groups={strShownReturnType === "ESIC" ? lstEsicColumnGroups : lstColumnGroups}
          rowKey={(row) => row.intEmployeeID}
          loading={blnReportLoading}
          loadingIndicator={<DottedLoader intSize={32} sx={{ mx: "auto" }} />}
          hasSearched={Boolean(objReport)}
          error={!objReport && blnCanGenerate ? strError : ""}
          notice={objReport && strError ? <Alert severity="error">{strError}</Alert> : undefined}
          exports={blnCanExport && objReport ? [
            ...(strShownReturnType === "ESIC" ? [{
              label: "Export Excel",
              controlId: `${strControlPrefix}.export-report.button`,
              run: exportEsicReport,
            }] : []),
            ...dicReturnExports[strShownReturnType].map((format) => ({
              label: format.strLabel,
              controlId: `${strControlPrefix}.export-${format.strFormat}.button`,
              run: () => requestExport(format.strFormat),
            })),
          ] : []}
          exportsDisabled={blnBusy || objReport?.intMemberCount === 0}
          pageSizes={lstRowsPerPageOptions}
          pageResetKey={objReport}
          searchPrompt="Select payroll month and entity, then Generate."
          emptyMessage={`No ${strShownReturnType} members for this entity in the month's payroll run.`}
          totalLabel={objReport ? `Grand Total (${objReport.intMemberCount} members)` : undefined}
          onRetry={blnCanGenerate ? () => void generateReport() : undefined}
          controlPrefix={strControlPrefix}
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
          <Button onClick={() => setStrConfirmFormat("")} controlId={`${strControlPrefix}.export-cancel.button`}>Cancel</Button>
          <Button variant="contained" onClick={() => { if (strConfirmFormat) { exportFile(strConfirmFormat).catch(() => undefined); } }} controlId={`${strControlPrefix}.export-confirm.button`}>Export anyway</Button>
        </DialogActions>
      </Dialog>
    </PayrollReportLayout>
  );
}
