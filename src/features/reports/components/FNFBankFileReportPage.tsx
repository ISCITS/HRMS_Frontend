"use client";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button, FormControlLabel, MenuItem, Switch, TextField, Tooltip } from "@mui/material";
import { useEffect, useMemo, useState, type InputHTMLAttributes } from "react";

import RegisterViewer, { registerColumnsFor, type RegisterExportView, type RegisterViewerColumn } from "./RegisterViewer";
import CheckboxMultiSelectFilter from "./CheckboxMultiSelectFilter";
import { exportRegisterViewCsv, exportRegisterViewExcel, exportRegisterViewPdf } from "@/features/reports/utils/registerViewExport";
import PageNotices from "@/Common/components/PageNotices";
import { PayrollReportActions, PayrollReportFilters, PayrollReportLayout } from "./PayrollReportLayout";
import { useFNFReportRights } from "@/features/payroll/hooks/useFNFRights";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { ReportMonthField, ReportMoreFilters, SingleSelectFilter } from "@/features/reports/components/ReportFilterUi";
import { useReportFiltersChanged } from "@/features/reports/hooks/useReportFiltersChanged";
import { fnfSettlementService } from "@/features/payroll/services/fnfSettlementService";
import type { FNFBankFileFilterOptions, FNFBankFileRow } from "@/features/payroll/types";
import { formatPayrollMonth } from "@/lib/payrollMonth";

// The payroll Bank File screen for F&F: settlements of leavers only, never payroll results. Filters:
// Settlement Month (mandatory, opens on the latest one), Employee, Status and, under More filters,
// Department / Location / Allocation Entity.
type SearchForm = {
  strSettlementMonth: string;
  strSearchEmployee: string;
  strStatus: string;
  strDepartment: string;
  strLocation: string;
  strAllocationEntity: string;
};

const dicEmptySearch: SearchForm = {
  strSettlementMonth: "",
  strSearchEmployee: "",
  // Opens on what still has to be paid, so a settlement already marked Paid is not sent to the bank again.
  strStatus: "unpaid",
  strDepartment: "",
  strLocation: "",
  strAllocationEntity: "",
};
const lstRowsPerPageOptions = [10, 20, 50, 100];
const dicStatusLabels: Record<string, string> = { calculated: "Calculated", under_review: "Under Review", approved: "Approved", locked: "Locked", paid: "Paid" };
const lstStatusOptions = [["unpaid", "Not Paid Yet"], ...Object.entries(dicStatusLabels), ["all", "All"]];
const dicEmptyFilterOptions: FNFBankFileFilterOptions = { lstEmployees: [], lstMonths: [], lstDepartments: [], lstLocations: [], lstAllocationEntities: [] };
type MoreFiltersForm = Pick<SearchForm, "strDepartment" | "strLocation" | "strAllocationEntity">;
const dicEmptyMoreFilters: MoreFiltersForm = { strDepartment: "", strLocation: "", strAllocationEntity: "" };
const strMonthRequiredMessage = "Select a settlement month, then click Generate.";

/** "YYYY-MM" -> "Nov-2026" style, as on the other reports. */
function formatMonth(strMonth: string) {
  return formatPayrollMonth(strMonth ? `${strMonth}-01` : null);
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
function accountNumberFor(dicRow: FNFBankFileRow, blnFullAccount: boolean) {
  return blnFullAccount && dicRow.strBankAccountNumber ? dicRow.strBankAccountNumber : dicRow.strBankAccountMasked;
}

export default function FNFBankFileReportPage() {
  const { blnLoading: blnRightsLoading, can, canView } = useFNFReportRights("bank");
  const [lstRows, setLstRows] = useState<FNFBankFileRow[]>([]);
  const [blnLoading, setBlnLoading] = useState(false);
  const [dicMoreFiltersDraft, setDicMoreFiltersDraft] = useState<MoreFiltersForm>(dicEmptyMoreFilters);
  const [strError, setStrError] = useState("");
  const [dicSearchDraft, setDicSearchDraft] = useState<SearchForm>(dicEmptySearch);
  const [dicAppliedSearch, setDicAppliedSearch] = useState<SearchForm>(dicEmptySearch);
  const blnCanView = canView();
  // This report's own "View Full Account Number" right: without it the switch is not shown and the server
  // only ever sends the masked number (last 4 digits).
  const blnCanViewFullAccount = can("view_full_account");
  const [blnShowFullAccount, setBlnShowFullAccount] = useState(false);
  const blnFullAccount = blnCanViewFullAccount && blnShowFullAccount;
  const blnPageLoading = blnRightsLoading || blnLoading;
  // Search-first: nothing loads on open; dropdowns come from a light lookup.
  const [dicFilterOptions, setDicFilterOptions] = useState<FNFBankFileFilterOptions>(dicEmptyFilterOptions);
  const [strLookupError, setStrLookupError] = useState("");
  useEffect(() => {
    if (!blnCanView) return;
    let blnActive = true;
    fnfSettlementService.getBankFileFilterOptions()
      .then((dicOptions) => { if (blnActive) setDicFilterOptions(dicOptions); })
      .catch((objError) => { if (blnActive) setStrLookupError(objError instanceof Error ? objError.message : "Unable to load the filter options."); });
    return () => { blnActive = false; };
  }, [blnCanView]);
  const lstEmployeeOptions = useMemo(
    () => dicFilterOptions.lstEmployees.map((dicEmployee) => ({ strValue: dicEmployee.strEmployeeCode, strLabel: `${dicEmployee.strEmployeeCode} - ${dicEmployee.strEmployeeName}` })),
    [dicFilterOptions.lstEmployees]
  );
  const strLatestSettlementMonth = dicFilterOptions.lstMonths[dicFilterOptions.lstMonths.length - 1] ?? "";
  const [blnHasSearched, setBlnHasSearched] = useState(false);
  const [blnShowCriteriaHint, setBlnShowCriteriaHint] = useState(false);
  // Settlement Month opens on the latest month that has settlements to pay.
  const dicDefaultSearch = useMemo<SearchForm>(() => ({ ...dicEmptySearch, strSettlementMonth: strLatestSettlementMonth }), [strLatestSettlementMonth]);
  useEffect(() => {
    if (!strLatestSettlementMonth) return;
    setDicSearchDraft((dicPrevious) => (dicPrevious.strSettlementMonth ? dicPrevious : { ...dicPrevious, strSettlementMonth: strLatestSettlementMonth }));
  }, [strLatestSettlementMonth]);
  // Filters edited after the report was generated: the grid is marked out of date until Search.
  const blnFiltersChanged = useReportFiltersChanged(dicSearchDraft, dicAppliedSearch, blnHasSearched && !blnLoading);

  async function loadRows(objFilters: SearchForm, blnWithFullAccount: boolean = blnFullAccount) {
    setDicAppliedSearch(objFilters);
    setBlnShowCriteriaHint(false);
    setBlnLoading(true);
    setStrError("");
    try {
      setLstRows(await fnfSettlementService.getBankFileRows({
        month: objFilters.strSettlementMonth,
        employee_codes: objFilters.strSearchEmployee,
        status: objFilters.strStatus,
        department: objFilters.strDepartment,
        location: objFilters.strLocation,
        allocation_entity: objFilters.strAllocationEntity,
      }, blnWithFullAccount));
      setBlnHasSearched(true);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load bank file rows.");
    } finally {
      setBlnLoading(false);
    }
  }
  const decNetTotal = lstRows.reduce((decTotal, dicRow) => decTotal + (dicRow.decNetPayAmount || 0), 0);

  function applyFilters(dicFilters: SearchForm) {
    setDicSearchDraft(dicFilters);
    setStrError("");
    // Settlement Month is mandatory.
    if (!dicFilters.strSettlementMonth.trim()) {
      setBlnShowCriteriaHint(true);
      return;
    }
    loadRows(dicFilters).catch(() => undefined);
  }

  function clearFilters() {
    // Back to the opening state: latest settlement month picked, nothing loaded until Search.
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
  // the search (the same as Search, so the Settlement Month rule applies here too).
  function applyMoreFilters() {
    applyFilters({ ...dicSearchDraft, ...dicMoreFiltersDraft });
  }

  const lstTableRows = useMemo(
    () =>
      lstRows.map((dicRow) => ({
        intID: dicRow.intID,
        strEmployeeCode: dicRow.strEmployeeCode,
        strEmployeeName: dicRow.strEmployeeName,
        strSettlementMonth: formatMonth(dicRow.strSettlementMonth),
        strSettlementMonthSortValue: dicRow.strSettlementMonth,
        strBankName: displayValue(dicRow.strBankName),
        strBankAccountMasked: displayValue(accountNumberFor(dicRow, blnFullAccount)),
        strIfscCode: displayValue(dicRow.strIfscCode),
        decNetPayAmount: formatCurrency(dicRow.decNetPayAmount),
        decNetPayAmountSortValue: Number(dicRow.decNetPayAmount ?? 0),
        strStatus: dicStatusLabels[dicRow.strSettlementStatus] ?? dicRow.strSettlementStatus,
      })),
    [lstRows, blnFullAccount]
  );

  const lstColumnGroups = ["Employee Information", "Bank Details", "Payment"];
  type BankFileTableRow = (typeof lstTableRows)[number];
  const column = registerColumnsFor<BankFileTableRow>();
  const lstTableColumns: RegisterViewerColumn<(typeof lstTableRows)[number]>[] = [
    column("Employee Information", "strEmployeeName", "Employee Name", 220),
    column("Employee Information", "strEmployeeCode", "Employee Code", 150),
    column("Employee Information", "strSettlementMonth", "Settlement Month", 140, { fnSort: (row) => row.strSettlementMonthSortValue }),
    column("Bank Details", "strBankName", "Bank Name", 180),
    column("Bank Details", "strBankAccountMasked", "Account Number", 180),
    column("Bank Details", "strIfscCode", "IFSC/Routing Code", 160),
    column("Payment", "decNetPayAmount", "Net Pay", 150, { fnSort: (row) => row.decNetPayAmountSortValue, strAlign: "right", objTotal: formatCurrency(decNetTotal) }),
    column("Payment", "strStatus", "Settlement Status", 160),
  ];

  // Every download follows the screen: only the visible columns (a column removed under Columns is
  // left out), in screen order, rows in the current sort.
  const strFileStem = `fnf-bank-file-${dicAppliedSearch.strSettlementMonth || "report"}`;
  const strSubtitle = dicAppliedSearch.strSettlementMonth ? `Settlement Month: ${formatMonth(dicAppliedSearch.strSettlementMonth)}` : undefined;
  const objViewerProps = {
    title: "F&F Bank Transfer File",
    // Only a report run shows "Generating report..."; opening the screen shows the Generate prompt.
    loading: blnLoading,
    hasSearched: blnHasSearched,
    error: strError,
    exports: can("export") ? [
      { label: "Generate Bank File", controlId: "reports.fnf-bank-file.generate.button", run: (objView: RegisterExportView<BankFileTableRow>) => exportRegisterViewCsv(`${strFileStem}.csv`, { strTitle: "F&F Bank Transfer File", lstColumns: lstTableColumns, objView }) },
      { label: "Excel (.xlsx)", controlId: "reports.fnf-bank-file.export-excel.button", run: (objView: RegisterExportView<BankFileTableRow>) => exportRegisterViewExcel(`${strFileStem}.xlsx`, { strTitle: "F&F Bank Transfer File", strSubtitle, lstColumns: lstTableColumns, objView }) },
      { label: "Download PDF", controlId: "reports.fnf-bank-file.download-pdf.button", run: (objView: RegisterExportView<BankFileTableRow>) => exportRegisterViewPdf({ strTitle: "F&F Bank Transfer File", strSubtitle, lstColumns: lstTableColumns, objView }) },
    ] : [],
    pageSizes: lstRowsPerPageOptions,
    pageResetKey: lstRows,
    searchPrompt: strMonthRequiredMessage,
    emptyMessage: "No F&F settlements with a net payable amount found for the current filters.",
    onRetry: () => void loadRows(dicAppliedSearch),
    controlPrefix: "reports.fnf-bank-file",
    filtersChanged: blnFiltersChanged,
  };

  return (
    <PayrollReportLayout>
      <PayrollReportFilters>
        <Box className={styles.reportSearchField}>
          <ReportMonthField strLabel="Settlement Month" blnRequired strValue={dicSearchDraft.strSettlementMonth} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSettlementMonth: strValue }))} strControlId="reports.fnf-bank-file.payroll-month.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          {/* One entry per employee code (no code / name / "code - name" duplicates); pick one or many. */}
          <CheckboxMultiSelectFilter strLabel="Employee" strValue={dicSearchDraft.strSearchEmployee} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchEmployee: strValue }))} lstOptions={lstEmployeeOptions} strPlaceholder="All employees" strControlId="reports.fnf-bank-file.employee-search.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <TextField select fullWidth size="small" className="app-mui-text-field" label="Status" value={dicSearchDraft.strStatus} onChange={(objEvent) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strStatus: objEvent.target.value }))} disabled={blnPageLoading} InputLabelProps={{ shrink: true }} inputProps={{ "data-controlid": "reports.fnf-bank-file.status.input" }}>
            {lstStatusOptions.map(([strValue, strLabel]) => <MenuItem key={strValue} value={strValue}>{strLabel}</MenuItem>)}
          </TextField>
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
                    inputProps={{ "aria-label": "Show full Account Number", "data-controlid": "reports.fnf-bank-file.full-account.switch" } as InputHTMLAttributes<HTMLInputElement>}
                  />
                )}
                label="Show full Account Number"
              />
            </Tooltip>
          ) : null}
          <ReportMoreFilters
            strControlPrefix="reports.fnf-bank-file"
            intActiveCount={(dicSearchDraft.strDepartment ? 1 : 0) + (dicSearchDraft.strLocation ? 1 : 0) + (dicSearchDraft.strAllocationEntity ? 1 : 0)}
            blnDisabled={blnPageLoading}
            onOpen={() => setDicMoreFiltersDraft({ strDepartment: dicSearchDraft.strDepartment, strLocation: dicSearchDraft.strLocation, strAllocationEntity: dicSearchDraft.strAllocationEntity })}
            onApply={applyMoreFilters}
            onClearAll={() => setDicMoreFiltersDraft(dicEmptyMoreFilters)}
          >
            <SingleSelectFilter strLabel="Department" strValue={dicMoreFiltersDraft.strDepartment} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strDepartment: strValue }))} lstOptions={dicFilterOptions.lstDepartments} strPlaceholder="All" strControlId="reports.fnf-bank-file.department.input" blnDisabled={blnPageLoading} />
            <SingleSelectFilter strLabel="Location" strValue={dicMoreFiltersDraft.strLocation} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strLocation: strValue }))} lstOptions={dicFilterOptions.lstLocations} strPlaceholder="All" strControlId="reports.fnf-bank-file.location.input" blnDisabled={blnPageLoading} />
            <SingleSelectFilter strLabel="Allocation Entity" strValue={dicMoreFiltersDraft.strAllocationEntity} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strAllocationEntity: strValue }))} lstOptions={dicFilterOptions.lstAllocationEntities} strPlaceholder="All" strControlId="reports.fnf-bank-file.allocation-entity.input" blnDisabled={blnPageLoading} />
          </ReportMoreFilters>
          <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => applyFilters(dicSearchDraft)} disabled={blnPageLoading} data-controlid="reports.fnf-bank-file.search.button">Generate</Button>
          <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnPageLoading} data-controlid="reports.fnf-bank-file.clear.button">Clear</Button>
          <PageNotices
            strControlId="reports.fnf-bank-file.notices"
            lstNotices={[
              !blnRightsLoading && !blnCanView && !strError ? { strKey: "rights", strSeverity: "warning", objMessage: "F&F bank file view access is not available for your user group." } : null,
              { strKey: "criteria", strSeverity: "warning", objMessage: blnShowCriteriaHint ? strMonthRequiredMessage : "", fnDismiss: () => setBlnShowCriteriaHint(false) },
              { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
              { strKey: "lookup-error", strSeverity: "error", objMessage: strLookupError, fnDismiss: () => setStrLookupError("") },
            ]}
          />
        </PayrollReportActions>
      </PayrollReportFilters>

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
