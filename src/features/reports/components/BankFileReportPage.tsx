"use client";

import PayrollDataChangedNotice from "@/features/payroll/components/PayrollDataChangedNotice";
import { usePayrollDataFreshness } from "@/features/payroll/hooks/usePayrollDataFreshness";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button, FormControlLabel, Switch, Tooltip } from "@mui/material";
import { useEffect, useMemo, useRef, useState, type InputHTMLAttributes } from "react";
import { readReportRunDeepLink } from "@/features/reports/utils/reportRunDeepLink";

import RegisterViewer, { registerColumnsFor, type RegisterExportView, type RegisterViewerColumn } from "./RegisterViewer";
import CheckboxMultiSelectFilter from "./CheckboxMultiSelectFilter";
import { getRunNameOnly } from "@/features/payroll/utils/payrollRunName";
import PayrollRunFilter from "./PayrollRunFilter";
import { exportRegisterViewCsv, exportRegisterViewExcel, exportRegisterViewPdf } from "@/features/reports/utils/registerViewExport";
import PageNotices from "@/Common/components/PageNotices";
import { PayrollReportActions, PayrollReportFilters, PayrollReportLayout } from "./PayrollReportLayout";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { ReportMonthField, ReportMoreFilters, SingleSelectFilter } from "@/features/reports/components/ReportFilterUi";
import { usePayrollReportFilterOptions } from "@/features/reports/hooks/usePayrollReportFilterOptions";
import { useReportFiltersChanged } from "@/features/reports/hooks/useReportFiltersChanged";
import { payrollReportService } from "@/features/reports/services/payrollReportService";
import type { PayrollResultListRecord } from "@/features/payroll/types";
import { formatPayrollMonth } from "@/lib/payrollMonth";

// Bank File filters: Payroll Month (mandatory, opens on the latest payroll month), Payroll Run (the
// month's runs; picked on its own when there is only one), Employee (one
// entry per employee, pick one or many) and, under More filters, Department / Location /
// Allocation Entity. Rows are always the statuses a bank file is built from (see payrollReportService).
type SearchForm = {
  strPayrollMonth: string;
  strSearchRun: string;
  strSearchEmployee: string;
  strDepartment: string;
  strLocation: string;
  strAllocationEntity: string;
};

const dicEmptySearch: SearchForm = {
  strPayrollMonth: "",
  strSearchRun: "",
  strSearchEmployee: "",
  strDepartment: "",
  strLocation: "",
  strAllocationEntity: "",
};
const lstRowsPerPageOptions = [10, 20, 50, 100];
type MoreFiltersForm = Pick<SearchForm, "strDepartment" | "strLocation" | "strAllocationEntity">;
const dicEmptyMoreFilters: MoreFiltersForm = { strDepartment: "", strLocation: "", strAllocationEntity: "" };
const strMonthRequiredMessage = "Select a payroll month, then click Generate.";

function formatMonth(strDate: string | null) {
  return formatPayrollMonth(strDate);
}

function formatCurrency(decValue: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(decValue || 0);
}

function displayValue(strValue: string | null | undefined) {
  return strValue?.trim() || "-";
}

/** Full number when the user switched it on (and holds the right), otherwise only the last 4 digits. */
function accountNumberFor(dicRow: PayrollResultListRecord, blnFullAccount: boolean) {
  return blnFullAccount && dicRow.strBankAccountNumber ? dicRow.strBankAccountNumber : dicRow.strBankAccountMasked;
}

export default function BankFileReportPage() {
  const { blnLoading: blnRightsLoading, canDoAny, canViewAny } = useModuleActionAccess([
    "REPORTS",
    "BANK_FILE",
    "REPORT_BANK_FILE",
    "PAYROLL_RESULTS",
    "PAYROLL_RESULT",
  ]);
  const [lstRows, setLstRows] = useState<PayrollResultListRecord[]>([]);
  const [blnLoading, setBlnLoading] = useState(false);
  const [dicMoreFiltersDraft, setDicMoreFiltersDraft] = useState<MoreFiltersForm>(dicEmptyMoreFilters);
  const [strError, setStrError] = useState("");
  const [dicSearchDraft, setDicSearchDraft] = useState<SearchForm>(dicEmptySearch);
  const [dicAppliedSearch, setDicAppliedSearch] = useState<SearchForm>(dicEmptySearch);
  const blnCanView = canViewAny() || canDoAny("view") || canDoAny("list");
  // Bank File "View Full Account Number" right: without it the switch is not shown and the server
  // only ever sends the masked number (last 4 digits).
  const blnCanViewFullAccount = canDoAny("view_full_account");
  const [blnShowFullAccount, setBlnShowFullAccount] = useState(false);
  const blnFullAccount = blnCanViewFullAccount && blnShowFullAccount;
  const blnPageLoading = blnRightsLoading || blnLoading;
  const objPayrollFreshness = usePayrollDataFreshness(blnCanView);
  // Search-first: nothing loads on open; dropdowns come from a light lookup.
  const { dicFilterOptions, getMonthRunFilterOptions, blnLookupReady, strLookupError, setStrLookupError, lstEmployeeOptions, strLatestPayrollMonth } = usePayrollReportFilterOptions(blnCanView);
  const [blnHasSearched, setBlnHasSearched] = useState(false);
  const [blnShowCriteriaHint, setBlnShowCriteriaHint] = useState(false);
  // Payroll Month opens on the latest payroll month that has results.
  const dicDefaultSearch = useMemo<SearchForm>(() => ({ ...dicEmptySearch, strPayrollMonth: strLatestPayrollMonth }), [strLatestPayrollMonth]);
  useEffect(() => {
    if (!strLatestPayrollMonth) return;
    setDicSearchDraft((dicPrevious) => (dicPrevious.strPayrollMonth ? dicPrevious : { ...dicPrevious, strPayrollMonth: strLatestPayrollMonth }));
  }, [strLatestPayrollMonth]);
  // Filters edited after the report was generated: the grid is marked out of date until Search.
  const blnFiltersChanged = useReportFiltersChanged(dicSearchDraft, dicAppliedSearch, blnHasSearched && !blnLoading);
  // Opened from a payroll run (?month=&runKey=): that month and run, generated at once.
  const blnDeepLinkLoadedRef = useRef(false);
  useEffect(() => {
    if (blnDeepLinkLoadedRef.current || blnRightsLoading || !blnCanView) return;
    blnDeepLinkLoadedRef.current = true;
    const objDeepLink = readReportRunDeepLink();
    if (!objDeepLink) return;
    const dicLinked = { ...dicEmptySearch, strPayrollMonth: objDeepLink.strMonth, strSearchRun: objDeepLink.strRunKey };
    setDicSearchDraft(dicLinked);
    loadRows(dicLinked).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnRightsLoading, blnCanView]);

  async function loadRows(objFilters: SearchForm, blnWithFullAccount: boolean = blnFullAccount) {
    setDicAppliedSearch(objFilters);
    setBlnShowCriteriaHint(false);
    setBlnLoading(true);
    setStrError("");
    try {
      // Remembers the figures' version so a later reprocess shows the Refresh notice.
      setLstRows(await objPayrollFreshness.trackLoad(() => payrollReportService.getBankFileRows(objFilters, blnWithFullAccount), objFilters.strPayrollMonth, () => loadRows(objFilters, blnWithFullAccount)));
      setBlnHasSearched(true);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load bank file rows.");
    } finally {
      setBlnLoading(false);
    }
  }
  const lstFilteredRows = useMemo(() => lstRows.filter((dicRow) => dicRow.decNetPayAmount > 0), [lstRows]);
  const decNetTotal = lstFilteredRows.reduce((decTotal, dicRow) => decTotal + (dicRow.decNetPayAmount || 0), 0);

  function applyFilters(dicFilters: SearchForm) {
    setDicSearchDraft(dicFilters);
    setStrError("");
    // Payroll Month is mandatory.
    if (!dicFilters.strPayrollMonth.trim()) {
      setBlnShowCriteriaHint(true);
      return;
    }
    loadRows(dicFilters).catch(() => undefined);
  }

  function clearFilters() {
    // Back to the opening state: latest payroll month picked, nothing loaded until Search.
    setDicSearchDraft(dicDefaultSearch);
    setDicAppliedSearch(dicEmptySearch);
    setDicMoreFiltersDraft(dicEmptyMoreFilters);
    setBlnShowCriteriaHint(false);
    setStrError("");
    setLstRows([]);
    setBlnHasSearched(false);
  }

  // ON: reload the shown rows with the full numbers (they are only fetched when asked for).
  // OFF: drop the full numbers from the screen straight away.
  function toggleFullAccount(blnChecked: boolean) {
    setBlnShowFullAccount(blnChecked);
    if (!blnChecked) {
      setLstRows((lstPrevious) => lstPrevious.map((dicRow) => ({ ...dicRow, strBankAccountNumber: null })));
      return;
    }
    if (blnHasSearched) loadRows(dicAppliedSearch, true).catch(() => undefined);
  }

  // More filters > Apply: takes the panel's values together with the filters on screen and runs
  // the search (the same as Search, so the Payroll Month rule applies here too).
  function applyMoreFilters() {
    applyFilters({ ...dicSearchDraft, ...dicMoreFiltersDraft });
  }

  const lstTableRows = useMemo(
    () =>
      lstFilteredRows.map((dicRow) => ({
        intID: dicRow.intID,
        strEmployeeCode: dicRow.strEmployeeCode,
        strEmployeeName: dicRow.strEmployeeName,
        strPayrollMonth: formatMonth(dicRow.dtPayrollMonth),
        strPayrollMonthSortValue: dicRow.dtPayrollMonth ? new Date(dicRow.dtPayrollMonth).getTime() : 0,
        strBankName: displayValue(dicRow.strBankName),
        strBankAccountMasked: displayValue(accountNumberFor(dicRow, blnFullAccount)),
        strIfscCode: displayValue(dicRow.strIfscCode),
        decNetPayAmount: formatCurrency(dicRow.decNetPayAmount),
        decNetPayAmountSortValue: Number(dicRow.decNetPayAmount ?? 0),      })),
    [lstFilteredRows, blnFullAccount]
  );

  const lstColumnGroups = ["Employee Information", "Bank Details", "Payment"];
  type BankFileTableRow = (typeof lstTableRows)[number];
  const column = registerColumnsFor<BankFileTableRow>();
  const lstTableColumns: RegisterViewerColumn<(typeof lstTableRows)[number]>[] = [
    column("Employee Information", "strEmployeeName", "Employee Name", 220),
    column("Employee Information", "strEmployeeCode", "Employee Code", 150),
    column("Employee Information", "strPayrollMonth", "Payroll Month", 140, { fnSort: (row) => row.strPayrollMonthSortValue }),
    column("Bank Details", "strBankName", "Bank Name", 180),
    column("Bank Details", "strBankAccountMasked", "Account Number", 180),
    column("Bank Details", "strIfscCode", "IFSC/Routing Code", 160),
    column("Payment", "decNetPayAmount", "Net Pay", 150, { fnSort: (row) => row.decNetPayAmountSortValue, strAlign: "right", objTotal: formatCurrency(decNetTotal) }),
  ];

  // Every download follows the screen: only the visible columns (a column removed under Columns is
  // left out), in screen order, rows in the current sort.
  const strFileStem = `bank-file-${dicAppliedSearch.strPayrollMonth || "report"}`;
  const strSubtitle = [
    dicAppliedSearch.strPayrollMonth ? `Payroll Month: ${formatMonth(`${dicAppliedSearch.strPayrollMonth}-01`)}` : "",
    dicAppliedSearch.strSearchRun ? `Payroll Run: ${getRunNameOnly(dicAppliedSearch.strSearchRun)}` : "",
  ].filter(Boolean).join(" · ") || undefined;
  const objViewerProps = {
    title: "Bank File",
    // Only a report run shows "Generating report..."; opening the screen shows the Generate prompt.
    loading: blnLoading,
    hasSearched: blnHasSearched,
    error: strError,
    exports: canDoAny("export") ? [
      { label: "Generate Bank File", controlId: "reports.bank-file.generate.button", run: (objView: RegisterExportView<BankFileTableRow>) => exportRegisterViewCsv(`${strFileStem}.csv`, { strTitle: "Bank File", lstColumns: lstTableColumns, objView }) },
      { label: "Excel (.xlsx)", controlId: "reports.bank-file.export-excel.button", run: (objView: RegisterExportView<BankFileTableRow>) => exportRegisterViewExcel(`${strFileStem}.xlsx`, { strTitle: "Bank File", strSubtitle, lstColumns: lstTableColumns, objView }) },
      { label: "Download PDF", controlId: "reports.bank-file.download-pdf.button", run: (objView: RegisterExportView<BankFileTableRow>) => exportRegisterViewPdf({ strTitle: "Bank File", strSubtitle, lstColumns: lstTableColumns, objView }) },
    ] : [],
    pageSizes: lstRowsPerPageOptions,
    pageResetKey: lstFilteredRows,
    searchPrompt: strMonthRequiredMessage,
    emptyMessage: "No eligible bank file rows found for the current filters.",
    onRetry: () => void loadRows(dicAppliedSearch),
    controlPrefix: "reports.bank-file",
    filtersChanged: blnFiltersChanged,
  };

  return (
    <PayrollReportLayout>
      <PayrollReportFilters>
        <Box className={styles.reportSearchField}>
          <ReportMonthField blnRequired strValue={dicSearchDraft.strPayrollMonth} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strPayrollMonth: strValue }))} strControlId="reports.bank-file.payroll-month.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <PayrollRunFilter strMonth={dicSearchDraft.strPayrollMonth} strValue={dicSearchDraft.strSearchRun} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchRun: strValue }))} lstOptions={getMonthRunFilterOptions(dicSearchDraft.strPayrollMonth)} blnOptionsReady={blnLookupReady} strControlId="reports.bank-file.payroll-run.select" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          {/* One entry per employee code (no code / name / "code - name" duplicates); pick one or many. */}
          <CheckboxMultiSelectFilter strLabel="Employee" strValue={dicSearchDraft.strSearchEmployee} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchEmployee: strValue }))} lstOptions={lstEmployeeOptions} strPlaceholder="All employees" strControlId="reports.bank-file.employee-search.input" blnDisabled={blnPageLoading} />
        </Box>
        <PayrollReportActions>
          {blnCanViewFullAccount ? (
            <Tooltip title={blnShowFullAccount ? "Showing full account numbers (screen and exports)" : "Account numbers show only the last 4 digits"} arrow>
              <FormControlLabel
                sx={{ ml: 0.5, mr: 0, whiteSpace: "nowrap", "& .MuiFormControlLabel-label": { fontSize: "0.85rem", fontWeight: 600 } }}
                control={(
                  <Switch
                    size="small"
                    checked={blnShowFullAccount}
                    disabled={blnPageLoading}
                    onChange={(objEvent) => toggleFullAccount(objEvent.target.checked)}
                    inputProps={{ "aria-label": "Show full Account Number", "data-controlid": "reports.bank-file.full-account.switch" } as InputHTMLAttributes<HTMLInputElement>}
                  />
                )}
                label="Show full Account Number"
              />
            </Tooltip>
          ) : null}
          <ReportMoreFilters
            strControlPrefix="reports.bank-file"
            intActiveCount={(dicSearchDraft.strDepartment ? 1 : 0) + (dicSearchDraft.strLocation ? 1 : 0) + (dicSearchDraft.strAllocationEntity ? 1 : 0)}
            blnDisabled={blnPageLoading}
            onOpen={() => setDicMoreFiltersDraft({ strDepartment: dicSearchDraft.strDepartment, strLocation: dicSearchDraft.strLocation, strAllocationEntity: dicSearchDraft.strAllocationEntity })}
            onApply={applyMoreFilters}
            onClearAll={() => setDicMoreFiltersDraft(dicEmptyMoreFilters)}
          >
            <SingleSelectFilter strLabel="Department" strValue={dicMoreFiltersDraft.strDepartment} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strDepartment: strValue }))} lstOptions={dicFilterOptions.lstDepartments} strPlaceholder="All" strControlId="reports.bank-file.department.input" blnDisabled={blnPageLoading} />
            <SingleSelectFilter strLabel="Location" strValue={dicMoreFiltersDraft.strLocation} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strLocation: strValue }))} lstOptions={dicFilterOptions.lstLocations} strPlaceholder="All" strControlId="reports.bank-file.location.input" blnDisabled={blnPageLoading} />
            <SingleSelectFilter strLabel="Allocation Entity" strValue={dicMoreFiltersDraft.strAllocationEntity} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strAllocationEntity: strValue }))} lstOptions={dicFilterOptions.lstAllocationEntities} strPlaceholder="All" strControlId="reports.bank-file.allocation-entity.input" blnDisabled={blnPageLoading} />
          </ReportMoreFilters>
          <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => applyFilters(dicSearchDraft)} disabled={blnPageLoading} data-controlid="reports.bank-file.search.button">Generate</Button>
          <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnPageLoading} data-controlid="reports.bank-file.clear.button">Clear</Button>
          <PageNotices
            strControlId="reports.bank-file.notices"
            lstNotices={[
              !blnRightsLoading && !blnCanView && !strError ? { strKey: "rights", strSeverity: "warning", objMessage: "Bank file view access is not available for your user group." } : null,
              { strKey: "criteria", strSeverity: "warning", objMessage: blnShowCriteriaHint ? strMonthRequiredMessage : "", fnDismiss: () => setBlnShowCriteriaHint(false) },
              { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
              { strKey: "lookup-error", strSeverity: "error", objMessage: strLookupError, fnDismiss: () => setStrLookupError("") },
            ]}
          />
        </PayrollReportActions>
      </PayrollReportFilters>

      <PayrollDataChangedNotice objFreshness={objPayrollFreshness} blnRefreshing={blnPageLoading} />

      <Box sx={{ display: "flex", flexDirection: "column", flex: "1 0 260px" }}>
        <RegisterViewer
          {...objViewerProps}
          columns={lstTableColumns}
          rows={lstTableRows}
          groups={lstColumnGroups}
          rowKey={(row) => row.intID}
        />
      </Box>
    </PayrollReportLayout>
  );
}
