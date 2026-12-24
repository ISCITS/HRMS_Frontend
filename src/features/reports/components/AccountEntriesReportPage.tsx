"use client";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button, IconButton, InputAdornment, TextField, Typography } from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";

import PageNotices from "@/Common/components/PageNotices";
import PayrollDataChangedNotice from "@/features/payroll/components/PayrollDataChangedNotice";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { usePayrollDataFreshness } from "@/features/payroll/hooks/usePayrollDataFreshness";
import CheckboxMultiSelectFilter from "@/features/reports/components/CheckboxMultiSelectFilter";
import { PayrollReportActions, PayrollReportFilters, PayrollReportLayout } from "@/features/reports/components/PayrollReportLayout";
import PayrollRunFilter from "@/features/reports/components/PayrollRunFilter";
import RegisterViewer, { type RegisterExportView, type RegisterViewerColumn } from "@/features/reports/components/RegisterViewer";
import { ReportMonthField, ReportMoreFilters, SingleSelectFilter } from "@/features/reports/components/ReportFilterUi";
import { useReportFiltersChanged } from "@/features/reports/hooks/useReportFiltersChanged";
import {
  accountEntriesReportService,
  type AccountEntriesFilters,
  type AccountEntriesOptions,
  type AccountEntriesReport,
  type AccountEntryRow,
} from "@/features/reports/services/accountEntriesReportService";
import { exportAccountEntriesExcel, sumAccountEntries } from "@/features/reports/utils/accountEntriesExcel";
import { exportRegisterViewPdf } from "@/features/reports/utils/registerViewExport";
import { readReportRunDeepLink } from "@/features/reports/utils/reportRunDeepLink";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { formatPayrollMonth } from "@/lib/payrollMonth";

const lstModuleCodes = ["REPORT_ACCOUNT_ENTRIES"];
const dicEmptyFilters: AccountEntriesFilters = {
  strPayrollMonth: "", strPayrollRun: "", strSites: "", strCategories: "", strEmployees: "", strDepartment: "", strLocation: "",
};
const dicEmptyOptions: AccountEntriesOptions = {
  lstRuns: [], strLatestMonth: "", lstSites: [], lstCategories: [], lstEmployees: [], lstDepartments: [], lstLocations: [],
};
type MoreFiltersForm = Pick<AccountEntriesFilters, "strDepartment" | "strLocation">;
const dicEmptyMoreFilters: MoreFiltersForm = { strDepartment: "", strLocation: "" };
const lstRowsPerPageOptions = [10, 20, 50, 100];
const lstNoFrozenColumns: string[] = [];
const lstColumnGroups = ["Pay Code", "Debit", "Credit", "Entry"];
const strMonthRequiredMessage = "Select a payroll month, then click Generate.";

function money(decValue: number) {
  return Number(decValue || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const issueText = (strText: string) => <Typography component="span" sx={{ font: "inherit", color: "error.main" }}>{strText}</Typography>;

function matchesSearch(objRow: AccountEntryRow, strNeedle: string) {
  return [
    objRow.strSite, objRow.strPayCode, objRow.strDescription, objRow.strPaymentMode, objRow.strEmployeeCategory, objRow.strDrAccountCode,
    objRow.strDrAccountDescription, objRow.strCrAccountCode, objRow.strCrAccountDescription, objRow.strTransactionMode, objRow.strIssue,
    objRow.decAmount.toFixed(2), money(objRow.decAmount),
  ].some((strValue) => strValue.toLowerCase().includes(strNeedle));
}

/** Reports > Payroll > Account Entries: the month's salary Dr / Cr entries, in the client's sheet layout. */
export default function AccountEntriesReportPage() {
  const { blnLoading: blnRightsLoading, canDoAny } = useModuleActionAccess(lstModuleCodes);
  const blnCanView = canDoAny("view");
  const [dicOptions, setDicOptions] = useState<AccountEntriesOptions>(dicEmptyOptions);
  const [blnOptionsReady, setBlnOptionsReady] = useState(false);
  const [strLookupError, setStrLookupError] = useState("");
  const [dicDraft, setDicDraft] = useState<AccountEntriesFilters>(dicEmptyFilters);
  const [dicApplied, setDicApplied] = useState<AccountEntriesFilters>(dicEmptyFilters);
  const [dicMoreFiltersDraft, setDicMoreFiltersDraft] = useState<MoreFiltersForm>(dicEmptyMoreFilters);
  const [objReport, setObjReport] = useState<AccountEntriesReport | null>(null);
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");
  const [blnShowCriteriaHint, setBlnShowCriteriaHint] = useState(false);
  const [strGridSearch, setStrGridSearch] = useState("");
  const objPayrollFreshness = usePayrollDataFreshness(blnCanView);
  const blnPageLoading = blnRightsLoading || blnLoading;
  const blnFiltersChanged = useReportFiltersChanged(dicDraft, dicApplied, Boolean(objReport) && !blnLoading);

  // Search-first: only the light filter lookup loads on open; the month opens on the latest one.
  useEffect(() => {
    if (blnRightsLoading || !blnCanView) return;
    let blnActive = true;
    accountEntriesReportService
      .getOptions()
      .then((objOptions) => {
        if (!blnActive) return;
        setDicOptions(objOptions);
        setDicDraft((dicPrevious) => (dicPrevious.strPayrollMonth ? dicPrevious : { ...dicPrevious, strPayrollMonth: objOptions.strLatestMonth }));
        setBlnOptionsReady(true);
      })
      .catch((objError) => {
        if (blnActive) setStrLookupError(objError instanceof Error ? objError.message : "Unable to load the filters.");
      });
    return () => { blnActive = false; };
  }, [blnRightsLoading, blnCanView]);

  const lstRunOptions = useMemo(
    () => dicOptions.lstRuns.filter((objRun) => objRun.strMonth === dicDraft.strPayrollMonth),
    [dicOptions.lstRuns, dicDraft.strPayrollMonth],
  );
  const lstCategoryOptions = useMemo(
    () => dicOptions.lstCategories.map((strCategory) => ({ strValue: strCategory, strLabel: strCategory })),
    [dicOptions.lstCategories],
  );

  function setFilter(strKey: keyof AccountEntriesFilters, strValue: string) {
    setDicDraft((dicPrevious) => ({ ...dicPrevious, [strKey]: strValue }));
  }

  async function loadReport(objFilters: AccountEntriesFilters) {
    setDicApplied(objFilters);
    setBlnShowCriteriaHint(false);
    setBlnLoading(true);
    setStrError("");
    try {
      setObjReport(await objPayrollFreshness.trackLoad(
        () => accountEntriesReportService.getReport(objFilters), objFilters.strPayrollMonth, () => loadReport(objFilters),
      ));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load the account entries.");
    } finally {
      setBlnLoading(false);
    }
  }

  function applyFilters(objFilters: AccountEntriesFilters) {
    setDicDraft(objFilters);
    if (!objFilters.strPayrollMonth.trim()) {
      setBlnShowCriteriaHint(true);
      return;
    }
    void loadReport(objFilters);
  }

  // Opened from a payroll run (?month=&run=): that month and run, generated at once.
  const blnDeepLinkLoadedRef = useRef(false);
  useEffect(() => {
    if (blnDeepLinkLoadedRef.current || blnRightsLoading || !blnCanView) return;
    blnDeepLinkLoadedRef.current = true;
    const objDeepLink = readReportRunDeepLink();
    if (!objDeepLink) return;
    applyFilters({ ...dicEmptyFilters, strPayrollMonth: objDeepLink.strMonth, strPayrollRun: objDeepLink.strRunID });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnRightsLoading, blnCanView]);

  function clearFilters() {
    setDicDraft({ ...dicEmptyFilters, strPayrollMonth: dicOptions.strLatestMonth });
    setDicApplied(dicEmptyFilters);
    setDicMoreFiltersDraft(dicEmptyMoreFilters);
    setObjReport(null);
    setStrGridSearch("");
    setStrError("");
    setBlnShowCriteriaHint(false);
  }

  const lstRows = useMemo(() => {
    const strNeedle = strGridSearch.trim().toLowerCase();
    const lstItems = objReport?.lstItems ?? [];
    return strNeedle ? lstItems.filter((objRow) => matchesSearch(objRow, strNeedle)) : lstItems;
  }, [objReport, strGridSearch]);

  // Same columns, names and order as the Excel sheet.
  const column = (
    strGroup: string, strKey: keyof AccountEntryRow, strLabel: string, intScreenWidth: number, objOptions?: Partial<RegisterViewerColumn<AccountEntryRow>>,
  ): RegisterViewerColumn<AccountEntryRow> => ({
    strGroup, strKey, strLabel, intScreenWidth, fnCell: (objRow) => String(objRow[strKey] ?? ""), fnSort: (objRow) => objRow[strKey], ...objOptions,
  });
  const lstColumns: RegisterViewerColumn<AccountEntryRow>[] = [
    column("Pay Code", "strSite", "Site", 240),
    column("Pay Code", "strPayCode", "Pay Code", 100),
    column("Pay Code", "strDescription", "Description", 200),
    column("Pay Code", "strPaymentMode", "Payment Mode:", 150),
    column("Pay Code", "strEmployeeCategory", "Employee Category", 160),
    column("Debit", "strDrAccountCode", "Dr. Account Code", 140, { fnCell: (objRow) => (objRow.blnMapped ? objRow.strDrAccountCode : issueText("Not mapped")) }),
    column("Debit", "strDrAccountDescription", "Account Code Desc", 240, { fnCell: (objRow) => (objRow.blnMapped ? objRow.strDrAccountDescription : issueText(objRow.strIssue)) }),
    column("Credit", "strCrAccountCode", "Cr. Account Code", 140, { fnCell: (objRow) => (objRow.blnMapped ? objRow.strCrAccountCode : issueText("Not mapped")) }),
    column("Credit", "strCrAccountDescription", "Account Code Desc", 240),
    column("Entry", "strTransactionMode", "Transaction Mode", 140),
    column("Entry", "decAmount", "Amount", 140, { strAlign: "right", fnCell: (objRow) => money(objRow.decAmount), objTotal: money(sumAccountEntries(lstRows)) }),
  ];

  const strSubtitle = [
    `Payroll Month: ${formatPayrollMonth(dicApplied.strPayrollMonth)}`,
    dicApplied.strPayrollRun ? `Payroll Run: ${dicOptions.lstRuns.find((objRun) => objRun.strValue === dicApplied.strPayrollRun)?.strLabel ?? dicApplied.strPayrollRun}` : "",
  ].filter(Boolean).join(" · ");
  const objBalance = objReport?.dicBalance;

  return (
    <PayrollReportLayout>
      <PayrollReportFilters>
        <Box className={styles.reportSearchField}>
          <CheckboxMultiSelectFilter strLabel="Site" strValue={dicDraft.strSites} fnOnChange={(strValue) => setFilter("strSites", strValue)} lstOptions={dicOptions.lstSites} strPlaceholder="All sites" strControlId="reports.account-entries.site.select" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <ReportMonthField blnRequired strValue={dicDraft.strPayrollMonth} fnOnChange={(strValue) => setFilter("strPayrollMonth", strValue)} strControlId="reports.account-entries.payroll-month.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <PayrollRunFilter strMonth={dicDraft.strPayrollMonth} strValue={dicDraft.strPayrollRun} fnOnChange={(strValue) => setFilter("strPayrollRun", strValue)} lstOptions={lstRunOptions} blnOptionsReady={blnOptionsReady} strControlId="reports.account-entries.payroll-run.select" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <CheckboxMultiSelectFilter strLabel="Employee Category" strValue={dicDraft.strCategories} fnOnChange={(strValue) => setFilter("strCategories", strValue)} lstOptions={lstCategoryOptions} strPlaceholder="All categories" strControlId="reports.account-entries.category.select" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <CheckboxMultiSelectFilter strLabel="Employee" strValue={dicDraft.strEmployees} fnOnChange={(strValue) => setFilter("strEmployees", strValue)} lstOptions={dicOptions.lstEmployees} strPlaceholder="All employees" strControlId="reports.account-entries.employee.select" blnDisabled={blnPageLoading} />
        </Box>
        <PayrollReportActions>
          <ReportMoreFilters
            strControlPrefix="reports.account-entries"
            intActiveCount={(dicDraft.strDepartment ? 1 : 0) + (dicDraft.strLocation ? 1 : 0)}
            blnDisabled={blnPageLoading}
            onOpen={() => setDicMoreFiltersDraft({ strDepartment: dicDraft.strDepartment, strLocation: dicDraft.strLocation })}
            onApply={() => applyFilters({ ...dicDraft, ...dicMoreFiltersDraft })}
            onClearAll={() => setDicMoreFiltersDraft(dicEmptyMoreFilters)}
          >
            <SingleSelectFilter strLabel="Department" strValue={dicMoreFiltersDraft.strDepartment} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strDepartment: strValue }))} lstOptions={dicOptions.lstDepartments} strPlaceholder="All" strControlId="reports.account-entries.department.input" blnDisabled={blnPageLoading} />
            <SingleSelectFilter strLabel="Location" strValue={dicMoreFiltersDraft.strLocation} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strLocation: strValue }))} lstOptions={dicOptions.lstLocations} strPlaceholder="All" strControlId="reports.account-entries.location.input" blnDisabled={blnPageLoading} />
          </ReportMoreFilters>
          <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => applyFilters(dicDraft)} disabled={blnPageLoading || !blnCanView} data-controlid="reports.account-entries.search.button">Generate</Button>
          <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnPageLoading} data-controlid="reports.account-entries.clear.button">Clear</Button>
          <PageNotices
            strControlId="reports.account-entries.notices"
            lstNotices={[
              !blnRightsLoading && !blnCanView ? { strKey: "rights", strSeverity: "warning", objMessage: "Account Entries view access is not available for your user group." } : null,
              { strKey: "criteria", strSeverity: "warning", objMessage: blnShowCriteriaHint ? strMonthRequiredMessage : "", fnDismiss: () => setBlnShowCriteriaHint(false) },
              { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
              { strKey: "lookup-error", strSeverity: "error", objMessage: strLookupError, fnDismiss: () => setStrLookupError("") },
              objBalance && !objBalance.blnBalanced ? {
                strKey: "balance", strSeverity: "error", strTitle: "Entries do not balance",
                objMessage: `Payments ${money(objBalance.decPayments)} less employer contributions ${money(objBalance.decEmployerContributions)} should equal recoveries ${money(objBalance.decRecoveries)} plus net pay ${money(objBalance.decNetPay)}. Difference: ${money(objBalance.decDifference)}.`,
              } : null,
              objReport?.intUnmappedCount ? {
                strKey: "unmapped", strSeverity: "warning", strTitle: "Rows without account mapping", blnToast: true,
                objMessage: `${objReport.intUnmappedCount} row(s), amount ${money(objReport.decUnmappedTotal)}. They are highlighted; add them in Masters > Account Code Mapping.`,
              } : null,
              objReport?.blnDefaultMapping ? { strKey: "default-mapping", strSeverity: "info", strTitle: "Sample account codes", objMessage: "No account mapping is set up yet, so every site shows the codes of the client's Pay Code vs Account Code sheet. Import each site's own mapping in Masters > Account Code Mapping before posting these entries." } : null,
              objReport?.intHeldEmployees ? { strKey: "held", strSeverity: "info", objMessage: `${objReport.intHeldEmployees} employee(s) on payment hold are not included. Release the hold and click Generate to include them.` } : null,
              objReport?.intFnfNotInRun ? { strKey: "fnf-run", strSeverity: "info", objMessage: `${objReport.intFnfNotInRun} F&F settlement(s) of this month are not included because one payroll run is selected. Choose All runs to include them.` } : null,
              objReport?.intFnfNotApproved ? { strKey: "fnf-pending", strSeverity: "info", objMessage: `${objReport.intFnfNotApproved} F&F settlement(s) of this month are not approved yet, so they are not included.` } : null,
            ]}
          />
        </PayrollReportActions>
      </PayrollReportFilters>

      <PayrollDataChangedNotice objFreshness={objPayrollFreshness} blnRefreshing={blnPageLoading} />

      <Box sx={{ display: "flex", flexDirection: "column", flex: "1 0 260px" }}>
        <RegisterViewer
          title="Account Entries"
          columns={lstColumns}
          rows={lstRows}
          groups={lstColumnGroups}
          rowKey={(objRow) => objRow.intID}
          frozenKeys={lstNoFrozenColumns}
          highlightRow={(objRow) => !objRow.blnMapped}
          loading={blnPageLoading}
          hasSearched={Boolean(objReport)}
          error={strError}
          toolbarContent={(
            <TextField
              className="app-mui-text-field"
              size="small"
              placeholder="Search rows"
              value={strGridSearch}
              onChange={(objEvent) => setStrGridSearch(objEvent.target.value)}
              inputProps={{ "aria-label": "Search rows", "data-controlid": "reports.account-entries.grid-search.input" }}
              InputProps={{
                startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment>,
                endAdornment: strGridSearch ? <InputAdornment position="end"><IconButton size="small" aria-label="Clear search" onClick={() => setStrGridSearch("")}><CloseRoundedIcon fontSize="small" /></IconButton></InputAdornment> : undefined,
              }}
              sx={{ width: 220 }}
            />
          )}
          exports={canDoAny("export") ? [
            // The client's sheet is a fixed layout, so it always has every column; rows and order follow the screen.
            { label: "Excel (.xlsx)", controlId: "reports.account-entries.export-excel.button", run: (objView: RegisterExportView<AccountEntryRow>) => exportAccountEntriesExcel(objView.lstRows, dicApplied.strPayrollMonth) },
            { label: "Download PDF", controlId: "reports.account-entries.download-pdf.button", run: (objView: RegisterExportView<AccountEntryRow>) => exportRegisterViewPdf({ strTitle: "Account Entries", strSubtitle, lstColumns, objView }) },
          ] : []}
          pageSizes={lstRowsPerPageOptions}
          pageResetKey={lstRows}
          searchPrompt={strMonthRequiredMessage}
          emptyMessage="No account entries found for the current filters."
          onRetry={() => void loadReport(dicApplied)}
          controlPrefix="reports.account-entries"
          filtersChanged={blnFiltersChanged}
          totalLabel="Total"
        />
      </Box>
    </PayrollReportLayout>
  );
}
