"use client";

import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Alert, Box, Button, Checkbox, Link, MenuItem, TextField, Typography } from "@mui/material";
import { useEffect, useMemo, useRef, useState, type InputHTMLAttributes } from "react";

import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import { MasterGridSkeleton, onSearchEnter } from "@/components/master/MasterListUi";
import FNFReportHeader, { FNFEmployeeFilter } from "@/features/payroll/components/FNFReportHeader";
import styles from "@/components/master/MasterScreen.module.css";
import BlockingLoader from "@/components/shared/BlockingLoader";
import { formatCurrency } from "@/features/payroll/components/FNFSettlementPanels";
import { useFNFReportRights } from "@/features/payroll/hooks/useFNFRights";
import { fnfSettlementService } from "@/features/payroll/services/fnfSettlementService";
import type { FNFPayslipDocument, FNFPayslipEmployeeOption, FNFPayslipRecord, FNFRegularPayslipRecord } from "@/features/payroll/types";
import { downloadPayslipHtml, getEmbeddedPayslipPdf } from "@/features/payroll/utils/payslipDocument";
import ReportHtmlPage from "@/features/reports/components/ReportHtmlPage";
import { formatPayrollMonth } from "@/lib/payrollMonth";
import { FormattedViewer } from "@/features/reports/components/ReportViewerFramework";
import { useReportFormatChooser, type FNFDocumentFormats } from "@/features/payroll/components/ReportFormatChooser";

type PeriodPreset = "1" | "3" | "6" | "custom";
type OpenDocument = { strID: string; strTitle: string; strContext: string; strHtml: string; strFileName: string; blnLandscape: boolean };

/** Export > PDF of an opened document: Format 1 / Format 3 / client F&F reports carry their own PDF, which
 * is downloaded; a document in our format has none, so the browser print dialog opens to save it as PDF. */
function exportDocumentPdf(objDocument: OpenDocument) {
  const objEmbedded = getEmbeddedPayslipPdf(objDocument.strHtml);
  if (objEmbedded) {
    downloadPayslipHtml(objDocument.strHtml, objDocument.strFileName);
    return;
  }
  const objFrame = document.createElement("iframe");
  objFrame.setAttribute("aria-hidden", "true");
  objFrame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  objFrame.srcdoc = objDocument.strHtml.replace(/<title>[^<]*<\/title>/i, "").replace(/<head([^>]*)>/i, `<head$1><title>${objDocument.strFileName.replace(/\.html$/i, "").replace(/</g, "")}</title>`);
  objFrame.onload = () => {
    objFrame.contentWindow?.focus();
    objFrame.contentWindow?.print();
    window.setTimeout(() => objFrame.remove(), 60000);
  };
  document.body.appendChild(objFrame);
}
const dicEmptySearch = { intEmployeeID: 0, strVersion: "latest", strGeneratedFrom: "", strGeneratedTo: "" };

function formatDate(strValue?: string | null) {
  if (!strValue) return "-";
  const objDate = new Date(strValue.length <= 10 ? `${strValue}T00:00:00` : strValue);
  return Number.isNaN(objDate.getTime()) ? strValue : objDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatMonth(strValue?: string | null) {
  return formatPayrollMonth(strValue);
}

/** "YYYY-MM" of the month nBack months before the month of strDate. */
function monthBefore(strDate: string, intBack: number) {
  const objDate = new Date(`${strDate.slice(0, 10)}T00:00:00`);
  const objMonth = new Date(objDate.getFullYear(), objDate.getMonth() - intBack, 1);
  return `${objMonth.getFullYear()}-${String(objMonth.getMonth() + 1).padStart(2, "0")}`;
}

function statusPill(strStatus: string) {
  const blnCurrent = strStatus === "Generated";
  return <span className={`app-master-status-pill ${blnCurrent ? "app-master-status-active" : "app-master-status-inactive"}`}>{strStatus === "Generated" ? "Current" : strStatus}</span>;
}

export default function FNFPayslipsPage() {
  // Own rights: Reports Hub > FNF > F&F Reports (View / Export).
  const { blnLoading: blnRightsLoading, can, canView } = useFNFReportRights("documents");
  const { chooseFormats, objFormatChooser } = useReportFormatChooser();
  const blnCanView = canView();
  const blnCanExport = can("export");
  const [lstEmployees, setLstEmployees] = useState<FNFPayslipEmployeeOption[]>([]);
  const [dicSearchDraft, setDicSearchDraft] = useState(dicEmptySearch);
  // Generate-first: null until the user clicks Generate, so nothing loads on open.
  const [objSearchApplied, setDicSearchApplied] = useState<typeof dicEmptySearch | null>(null);
  const dicSearchApplied = objSearchApplied ?? dicEmptySearch;
  const [strVersionDraft, setStrVersionDraft] = useState(dicEmptySearch.strVersion);
  const [lstPayslips, setLstPayslips] = useState<FNFPayslipRecord[]>([]);
  const [lstSelectedFNF, setLstSelectedFNF] = useState<string[]>([]);
  const [lstRegular, setLstRegular] = useState<FNFRegularPayslipRecord[]>([]);
  const [lstSelectedRegular, setLstSelectedRegular] = useState<string[]>([]);
  const [strPeriod, setStrPeriod] = useState<PeriodPreset>("3");
  const [strFromMonth, setStrFromMonth] = useState("");
  const [strToMonth, setStrToMonth] = useState("");
  const [blnLoading, setBlnLoading] = useState(false);
  const [blnRegularLoading, setBlnRegularLoading] = useState(false);
  const [blnBusy, setBlnBusy] = useState(false);
  const [strError, setStrError] = useState("");
  const [strInfo, setStrInfo] = useState("");
  const [objOpening, setObjOpening] = useState<{ strTitle: string; strContext: string } | null>(null);
  const [objViewer, setObjViewer] = useState<OpenDocument | null>(null);
  const objOpenRequest = useRef(0);
  const objSelectedEmployee = useMemo(() => lstEmployees.find((objEmployee) => objEmployee.intEmployeeID === dicSearchApplied.intEmployeeID) || null, [lstEmployees, dicSearchApplied.intEmployeeID]);
  const objDraftEmployee = useMemo(() => lstEmployees.find((objEmployee) => objEmployee.intEmployeeID === dicSearchDraft.intEmployeeID) || null, [lstEmployees, dicSearchDraft.intEmployeeID]);
  const strExitAnchor = objSelectedEmployee ? (objSelectedEmployee.dtResignationDate || objSelectedEmployee.dtLastWorkingDate) : "";

  useEffect(() => {
    if (blnRightsLoading || !blnCanView) return;
    fnfSettlementService.listPayslipEmployees().then(setLstEmployees).catch(() => setLstEmployees([]));
  }, [blnRightsLoading, blnCanView]);

  useEffect(() => {
    if (blnRightsLoading || !blnCanView) return;
    if (!objSearchApplied) {
      setLstPayslips([]);
      setLstSelectedFNF([]);
      return;
    }
    setBlnLoading(true);
    setStrError("");
    setLstSelectedFNF([]);
    fnfSettlementService.listPayslips({
      employee_id: objSearchApplied.intEmployeeID || "", latest_only: objSearchApplied.strVersion === "latest",
      generated_from: objSearchApplied.strGeneratedFrom, generated_to: objSearchApplied.strGeneratedTo,
    })
      .then(setLstPayslips)
      .catch((objError) => setStrError(objError instanceof Error ? objError.message : "Unable to load F&F reports."))
      .finally(() => setBlnLoading(false));
  }, [blnRightsLoading, blnCanView, objSearchApplied]);

  // Period preset -> month range before resignation (or last working date).
  function getPresetRange(strPreset: PeriodPreset) {
    if (!strExitAnchor || strPreset === "custom") return null;
    return { strFrom: monthBefore(strExitAnchor, Number(strPreset)), strTo: monthBefore(strExitAnchor, 1) };
  }

  // The Period preset only fills the draft From / To months; Show loads the payslips.
  function changePeriod(strPreset: PeriodPreset) {
    setStrPeriod(strPreset);
    const objRange = getPresetRange(strPreset);
    if (!objRange) return;
    setStrFromMonth(objRange.strFrom);
    setStrToMonth(objRange.strTo);
  }

  async function loadRegular(strFrom = strFromMonth, strTo = strToMonth) {
    if (!objSelectedEmployee || !strFrom || !strTo) return;
    setBlnRegularLoading(true);
    setStrError("");
    setLstSelectedRegular([]);
    try {
      setLstRegular(await fnfSettlementService.listRegularPayslips(objSelectedEmployee.intEmployeeID, `${strFrom}-01`, `${strTo}-01`));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load regular payslips.");
    } finally {
      setBlnRegularLoading(false);
    }
  }

  // Applying an employee with Search loads their regular payslips for the current preset period.
  useEffect(() => {
    setLstRegular([]);
    setLstSelectedRegular([]);
    if (!objSelectedEmployee) return;
    const objRange = getPresetRange(strPeriod);
    if (!objRange) return;
    setStrFromMonth(objRange.strFrom);
    setStrToMonth(objRange.strTo);
    loadRegular(objRange.strFrom, objRange.strTo).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [objSelectedEmployee]);

  // Every open / download uses the formats set in Settings > Payroll: F&F reports in the F&F Report
  // Format, regular payslips in the Payslip Format (Format 1 / Format 3 download as a PDF).
  async function runDocument(fnLoad: (objFormats: FNFDocumentFormats) => Promise<FNFPayslipDocument>) {
    const objFormats = await chooseFormats();
    setBlnBusy(true);
    setStrError("");
    setStrInfo("");
    try {
      const objDocument = await fnLoad(objFormats);
      downloadPayslipHtml(objDocument.strHtml, objDocument.strFileName);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to open the document.");
    } finally {
      setBlnBusy(false);
    }
  }

  // An opened F&F report / payslip shows like the CTC Statement and Reports > Payslips: the filters stay
  // on top and the framed viewer opens below them in place of the list (Back to list returns to it).
  async function openDocument(
    strTitle: string,
    strContext: string,
    fnLoad: (objFormats: FNFDocumentFormats) => Promise<FNFPayslipDocument>,
    fnLandscape: (objFormats: FNFDocumentFormats) => boolean = () => false,
  ) {
    setStrError("");
    setStrInfo("");
    setObjViewer(null);
    setObjOpening({ strTitle, strContext });
    const intRequest = ++objOpenRequest.current;
    try {
      const objFormats = await chooseFormats();
      const objDocument = await fnLoad(objFormats);
      if (intRequest !== objOpenRequest.current) return;
      setObjViewer({ strID: `${intRequest}`, strTitle, strContext, strHtml: objDocument.strHtml, strFileName: objDocument.strFileName, blnLandscape: fnLandscape(objFormats) });
    } catch (objError) {
      if (intRequest === objOpenRequest.current) setStrError(objError instanceof Error ? objError.message : "Unable to open the document.");
    } finally {
      if (intRequest === objOpenRequest.current) setObjOpening(null);
    }
  }

  function closeViewer() {
    objOpenRequest.current += 1;
    setObjOpening(null);
    setObjViewer(null);
  }

  function downloadSelection(lstFNF: string[], lstRegularIDs: string[]) {
    runDocument((objFormats) => fnfSettlementService.getPayslipBundle(lstFNF, lstRegularIDs, objFormats.strFNFReportFormat, objFormats.strPayslipFormat)).catch(() => undefined);
  }

  function toggle(lstCurrent: string[], strID: string) {
    return lstCurrent.includes(strID) ? lstCurrent.filter((strItem) => strItem !== strID) : [...lstCurrent, strID];
  }

  const strLatestFNFForEmployee = useMemo(() => lstPayslips.find((objRow) => objRow.intEmployeeID === objSelectedEmployee?.intEmployeeID && objRow.strPayslipStatus !== "Superseded")?.strRecordUUID, [lstPayslips, objSelectedEmployee]);

  // ------------------------------------------------------------------ F&F reports grid
  const lstFNFRows = useMemo(() => lstPayslips.map((objRow) => ({
    id: objRow.strRecordUUID,
    select: <Checkbox inputProps={{ "controlId": "payroll.fnf-payslips.list.row.select.checkbox", "data-row-key": objRow.strRecordUUID } as InputHTMLAttributes<HTMLInputElement>} checked={lstSelectedFNF.includes(objRow.strRecordUUID)} onChange={() => setLstSelectedFNF((lstCurrent) => toggle(lstCurrent, objRow.strRecordUUID))} />,
    payslipNumberText: objRow.strPayslipNumber,
    payslipNumber: (
      <Link component="button" type="button" underline="none" className="app-mui-link-muted app-master-first-column-link"
        data-control-id="payroll.fnf-payslips.list.row.number.link"
        onClick={(objEvent) => {
          objEvent.stopPropagation();
          if (window.getSelection()?.toString()) return;
          openDocument("F&F Report", `${objRow.strEmployeeCode} - ${objRow.strEmployeeName} · ${objRow.strPayslipNumber}`,
            (objFormats) => fnfSettlementService.getPayslipDocument(objRow.strRecordUUID, objFormats.strFNFReportFormat)).catch(() => undefined);
        }}>
        {objRow.strPayslipNumber}
      </Link>
    ),
    employeeName: objRow.strEmployeeName,
    employeeCode: objRow.strEmployeeCode,
    department: objRow.strDepartmentName || "-",
    settlementNumber: objRow.strSettlementNumber,
    lastWorkingDate: formatDate(objRow.dtLastWorkingDate),
    netPay: objRow.decNetRecoverableAmount > 0 ? `- ${formatCurrency(objRow.decNetRecoverableAmount)}` : formatCurrency(objRow.decNetPayAmount),
    netPaySort: objRow.decNetPayAmount - objRow.decNetRecoverableAmount,
    generatedOn: formatDate(objRow.dtGeneratedOn),
    generatedOnSort: objRow.dtGeneratedOn,
    status: statusPill(objRow.strPayslipStatus),
    statusText: objRow.strPayslipStatus,
  })), [lstPayslips, lstSelectedFNF]);

  const blnAllFNFSelected = lstFNFRows.length > 0 && lstSelectedFNF.length === lstFNFRows.length;
  const lstFNFColumns = useMemo<CommonTableColumn<(typeof lstFNFRows)[number]>[]>(() => [
    {
      field: "select",
      headerName: <Checkbox inputProps={{ "controlId": "payroll.fnf-payslips.list.select-all.checkbox" } as InputHTMLAttributes<HTMLInputElement>} checked={blnAllFNFSelected} indeterminate={lstSelectedFNF.length > 0 && !blnAllFNFSelected} onChange={() => setLstSelectedFNF(blnAllFNFSelected ? [] : lstFNFRows.map((objRow) => objRow.id))} disabled={!lstFNFRows.length} />,
      sortable: false, filterable: false, exportable: false, width: 56,
    },
    { field: "payslipNumber", headerName: "Report No.", sortAccessor: (row) => row.payslipNumberText },
    { field: "employeeName", headerName: "Employee Name" },
    { field: "employeeCode", headerName: "Employee Code" },
    { field: "department", headerName: "Department" },
    { field: "settlementNumber", headerName: "Settlement No." },
    { field: "lastWorkingDate", headerName: "Last Working Date" },
    { field: "netPay", headerName: "Net Pay", sortAccessor: (row) => row.netPaySort },
    { field: "generatedOn", headerName: "Generated On", sortAccessor: (row) => row.generatedOnSort },
    { field: "status", headerName: "Status", sortable: false, filterable: false },
  ], [blnAllFNFSelected, lstFNFRows, lstSelectedFNF.length]);

  // ------------------------------------------------------------------ regular payslips grid
  const lstRegularRows = useMemo(() => lstRegular.map((objRow) => ({
    id: objRow.strRecordUUID,
    select: <Checkbox inputProps={{ "controlId": "payroll.fnf-payslips.regular.row.select.checkbox", "data-row-key": objRow.strRecordUUID } as InputHTMLAttributes<HTMLInputElement>} checked={lstSelectedRegular.includes(objRow.strRecordUUID)} onChange={() => setLstSelectedRegular((lstCurrent) => toggle(lstCurrent, objRow.strRecordUUID))} />,
    payslipNumberText: objRow.strPayslipNumber,
    payslipNumber: (
      <Link component="button" type="button" underline="none" className="app-mui-link-muted app-master-first-column-link"
        data-control-id="payroll.fnf-payslips.regular.row.number.link"
        onClick={(objEvent) => {
          objEvent.stopPropagation();
          if (window.getSelection()?.toString()) return;
          openDocument("Payslip", `${objSelectedEmployee?.strLabel ?? ""} · ${formatMonth(objRow.dtPayrollMonth)}`,
            (objFormats) => fnfSettlementService.getRegularPayslipDocument(objRow.strRecordUUID, objFormats.strPayslipFormat),
            (objFormats) => objFormats.strPayslipFormat === "format3").catch(() => undefined);
        }}>
        {objRow.strPayslipNumber}
      </Link>
    ),
    payrollMonth: formatMonth(objRow.dtPayrollMonth),
    payrollMonthSort: objRow.dtPayrollMonth,
    runName: objRow.strRunName || objRow.strRunCode,
    grossEarnings: formatCurrency(objRow.decGrossAmount),
    grossSort: objRow.decGrossAmount,
    netPay: formatCurrency(objRow.decNetPayAmount),
    netPaySort: objRow.decNetPayAmount,
    generatedOn: formatDate(objRow.dtGeneratedOn),
    status: statusPill(objRow.strPayslipStatus === "Generated" ? "Generated" : objRow.strPayslipStatus),
  })), [lstRegular, lstSelectedRegular, objSelectedEmployee]);

  const blnAllRegularSelected = lstRegularRows.length > 0 && lstSelectedRegular.length === lstRegularRows.length;
  const lstRegularColumns = useMemo<CommonTableColumn<(typeof lstRegularRows)[number]>[]>(() => [
    {
      field: "select",
      headerName: <Checkbox inputProps={{ "controlId": "payroll.fnf-payslips.regular.select-all.checkbox" } as InputHTMLAttributes<HTMLInputElement>} checked={blnAllRegularSelected} indeterminate={lstSelectedRegular.length > 0 && !blnAllRegularSelected} onChange={() => setLstSelectedRegular(blnAllRegularSelected ? [] : lstRegularRows.map((objRow) => objRow.id))} disabled={!lstRegularRows.length} />,
      sortable: false, filterable: false, exportable: false, width: 56,
    },
    { field: "payslipNumber", headerName: "Payslip No.", sortAccessor: (row) => row.payslipNumberText },
    { field: "payrollMonth", headerName: "Payroll Month", sortAccessor: (row) => row.payrollMonthSort },
    { field: "runName", headerName: "Payroll Run" },
    { field: "grossEarnings", headerName: "Gross Earnings", sortAccessor: (row) => row.grossSort },
    { field: "netPay", headerName: "Net Pay", sortAccessor: (row) => row.netPaySort },
    { field: "generatedOn", headerName: "Generated On" },
    { field: "status", headerName: "Status", sortable: false, filterable: false },
  ], [blnAllRegularSelected, lstRegularRows, lstSelectedRegular.length]);

  const objBackToList = (
    <Button className="app-btn app-btn-outline" size="small" startIcon={<ArrowBackRoundedIcon />} onClick={closeViewer} data-controlid="payroll.fnf-payslips.viewer.back.button">Back to list</Button>
  );
  // Export offers PDF only (needs the F&F export right); no Excel / HTML.
  const objDocumentViewer = objOpening ? (
    <FormattedViewer
      title={objOpening.strTitle}
      busy
      status={{ state: "loading", heading: `Generating ${objOpening.strTitle.toLowerCase()}…`, detail: `Preparing the ${objOpening.strTitle.toLowerCase()} for ${objOpening.strContext}.` }}
      toolbar={objBackToList}
    />
  ) : objViewer ? (
    <FormattedViewer
      title={objViewer.strTitle}
      document={{
        id: objViewer.strID,
        width: objViewer.blnLandscape ? 1280 : 1000,
        height: objViewer.blnLandscape ? 794 : 1123,
        context: objViewer.strContext,
        pages: [<ReportHtmlPage key={objViewer.strID} html={objViewer.strHtml} title={objViewer.strTitle} />],
      }}
      toolbar={objBackToList}
      exports={blnCanExport ? [{ label: "PDF (.pdf)", description: "Formatted document", format: "pdf", run: () => exportDocumentPdf(objViewer) }] : undefined}
    />
  ) : null;

  if (!blnRightsLoading && !blnCanView) return <Alert severity="error">You do not have access to F&amp;F reports.</Alert>;

  return (
    <Box className={`${styles.page} app-master-page-relative`} data-controlid="payroll.fnf-payslips.page">
      <FNFReportHeader
        strControlPrefix="payroll.fnf-payslips.list"
        blnDisabled={blnLoading || blnRightsLoading}
        lstFilters={[
          <FNFEmployeeFilter key="employee" lstEmployees={lstEmployees} objValue={objDraftEmployee} fnOnChange={(intEmployeeID) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, intEmployeeID }))} strControlId="payroll.fnf-payslips.list.search-employee.input" />,
          <TextField key="from" className="app-mui-text-field" type="date" label="Generated From" InputLabelProps={{ shrink: true }} value={dicSearchDraft.strGeneratedFrom} onChange={(objEvent) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strGeneratedFrom: objEvent.target.value }))} size="small" fullWidth controlId="payroll.fnf-payslips.list.search-from.input" />,
          <TextField key="to" className="app-mui-text-field" type="date" label="Generated To" InputLabelProps={{ shrink: true }} value={dicSearchDraft.strGeneratedTo} onChange={(objEvent) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strGeneratedTo: objEvent.target.value }))} size="small" fullWidth controlId="payroll.fnf-payslips.list.search-to.input" />,
        ]}
        objMoreFilters={{
          intActiveCount: dicSearchDraft.strVersion !== "latest" ? 1 : 0,
          onOpen: () => setStrVersionDraft(dicSearchDraft.strVersion),
          onApply: () => { const dicNext = { ...dicSearchDraft, strVersion: strVersionDraft }; setDicSearchDraft(dicNext); setDicSearchApplied(dicNext); },
          onClearAll: () => setStrVersionDraft("latest"),
          children: (
            <TextField className="app-mui-text-field" select label="Version" value={strVersionDraft} onChange={(objEvent) => setStrVersionDraft(objEvent.target.value)} size="small" fullWidth controlId="payroll.fnf-payslips.list.search-version.select">
              <MenuItem value="latest">Latest only</MenuItem>
              <MenuItem value="all">All versions</MenuItem>
            </TextField>
          ),
        }}
        fnSearch={() => setDicSearchApplied(dicSearchDraft)}
        fnClear={() => { setDicSearchDraft(dicEmptySearch); setStrVersionDraft(dicEmptySearch.strVersion); setDicSearchApplied(null); }}
        lstNotices={[
          { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
          { strKey: "info", strSeverity: "info", objMessage: strInfo },
        ]}
      >
        {lstSelectedFNF.length > 0 && blnCanExport && !objDocumentViewer ? (
          <Box className={styles.bulkBar}>
            <Typography className={styles.bulkCount}>{`${lstSelectedFNF.length} row(s) selected`}</Typography>
            <Button data-control-id="payroll.fnf-payslips.list.bulk-download.button" className="app-btn app-btn-outline" startIcon={<DownloadRoundedIcon />} onClick={() => downloadSelection(lstSelectedFNF, [])} disabled={blnBusy}>Download Selected</Button>
          </Box>
        ) : null}
      </FNFReportHeader>

      {objDocumentViewer}

      {/* The list stays mounted, only hidden, so Back to list returns to the same search and selection. */}
      <Box sx={objDocumentViewer ? { display: "none" } : { display: "contents" }}>
      <Box className="app-master-table-panel app-master-page-relative">
        {blnLoading ? <MasterGridSkeleton strControlId="payroll.fnf-payslips.list.skeleton" intColumns={9} /> : !objSearchApplied ? (
          <Box data-controlid="payroll.fnf-payslips.list.select-criteria" sx={{ py: 8, px: 2, textAlign: "center" }}>
            <SearchRoundedIcon sx={{ fontSize: 40, color: "#94a3b8", mb: 1 }} />
            <Typography sx={{ fontWeight: 600, color: "#334155" }}>Select filters and click Generate to view F&amp;F reports.</Typography>
          </Box>
        ) : (
          <CommonTable
            fitColumnsToContent
            columns={lstFNFColumns}
            rows={lstFNFRows}
            rowIdField="id"
            exportFileName="fnf_reports"
            exportButtonClassName="app-btn app-btn-outline"
            showExportOptions={blnCanExport}
            testIdPrefix="payroll.fnf-payslips.list"
            showPaginationSummary
            hideRowClickHint
            minTableWidth={1100}
            emptyMessage="No F&F reports yet. Open a calculated settlement and click Generate FNF Report."
            className="app-master-common-table-reset"
          />
        )}
      </Box>

      {objSelectedEmployee ? (
        <Box className="app-master-search-panel" sx={{ mt: 2 }}>
          <Typography sx={{ fontWeight: 800, mb: 1 }}>
            Regular payslips before exit - {objSelectedEmployee.strLabel}
            <Typography component="span" sx={{ color: "#64748b", fontWeight: 400, ml: 1, fontSize: "0.85rem" }}>
              (resigned {formatDate(objSelectedEmployee.dtResignationDate)}, last working date {formatDate(objSelectedEmployee.dtLastWorkingDate)})
            </Typography>
          </Typography>
          <Box className={`${styles.searchRow} app-master-search-row-centered`} onKeyDown={onSearchEnter(() => { if (!blnRegularLoading) loadRegular().catch(() => undefined); })}>
            <TextField className="app-mui-text-field" select label="Period" value={strPeriod} onChange={(objEvent) => changePeriod(objEvent.target.value as PeriodPreset)} size="small" fullWidth controlId="payroll.fnf-payslips.regular.period.select">
              <MenuItem value="1">Last 1 month before resignation</MenuItem>
              <MenuItem value="3">Last 3 months before resignation</MenuItem>
              <MenuItem value="6">Last 6 months before resignation</MenuItem>
              <MenuItem value="custom">Custom range</MenuItem>
            </TextField>
            <TextField className="app-mui-text-field" type="month" label="From Month" InputLabelProps={{ shrink: true }} value={strFromMonth} onChange={(objEvent) => { setStrPeriod("custom"); setStrFromMonth(objEvent.target.value); }} size="small" fullWidth controlId="payroll.fnf-payslips.regular.from-month.input" />
            <TextField className="app-mui-text-field" type="month" label="To Month" InputLabelProps={{ shrink: true }} value={strToMonth} onChange={(objEvent) => { setStrPeriod("custom"); setStrToMonth(objEvent.target.value); }} size="small" fullWidth controlId="payroll.fnf-payslips.regular.to-month.input" />
            <Box className={styles.searchActions}><Button data-control-id="payroll.fnf-payslips.regular.show.button" className="app-btn app-btn-primary" size="small" startIcon={<SearchRoundedIcon />} onClick={() => loadRegular().catch(() => undefined)} disabled={blnRegularLoading || !strFromMonth || !strToMonth}>Show</Button></Box>
          </Box>
          {blnCanExport && lstRegularRows.length ? (
            <Box className={styles.bulkBar}>
              <Typography className={styles.bulkCount}>{lstSelectedRegular.length ? `${lstSelectedRegular.length} row(s) selected` : `${lstRegularRows.length} payslip(s) in this period`}</Typography>
              <Button data-control-id="payroll.fnf-payslips.regular.download-selected.button" className="app-btn app-btn-outline" startIcon={<DownloadRoundedIcon />} onClick={() => downloadSelection([], lstSelectedRegular)} disabled={blnBusy || !lstSelectedRegular.length}>Download Selected</Button>
              <Button data-control-id="payroll.fnf-payslips.regular.download-all.button" className="app-btn app-btn-outline" startIcon={<DownloadRoundedIcon />} onClick={() => downloadSelection([], lstRegularRows.map((objRow) => objRow.id))} disabled={blnBusy}>Download All</Button>
              {strLatestFNFForEmployee ? (
                <Button data-control-id="payroll.fnf-payslips.regular.download-with-fnf.button" className="app-btn app-btn-primary" startIcon={<DownloadRoundedIcon />} onClick={() => downloadSelection([strLatestFNFForEmployee], lstSelectedRegular.length ? lstSelectedRegular : lstRegularRows.map((objRow) => objRow.id))} disabled={blnBusy}>Download with F&amp;F Report</Button>
              ) : null}
            </Box>
          ) : null}
          <Box className="app-master-table-panel app-master-page-relative" sx={{ mt: 1 }}>
            {blnRegularLoading ? <MasterGridSkeleton strControlId="payroll.fnf-payslips.regular.skeleton" intColumns={7} /> : (
              <CommonTable
                fitColumnsToContent
                columns={lstRegularColumns}
                rows={lstRegularRows}
                rowIdField="id"
                exportFileName="regular_payslips_before_exit"
                exportButtonClassName="app-btn app-btn-outline"
                showExportOptions={blnCanExport}
                testIdPrefix="payroll.fnf-payslips.regular"
                showPaginationSummary
                hideRowClickHint
                minTableWidth={900}
                emptyMessage="No generated payslips for this employee in the selected months."
                className="app-master-common-table-reset"
              />
            )}
          </Box>
        </Box>
      ) : (
        <Typography sx={{ color: "#64748b", mt: 2 }}>Select an employee and click Generate to also see their regular payslips before resignation.</Typography>
      )}
      </Box>
      {objFormatChooser}
      <BlockingLoader blnOpen={blnBusy} strLabel="Preparing report..." />
    </Box>
  );
}
