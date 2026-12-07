"use client";

import PayrollDataChangedNotice from "@/features/payroll/components/PayrollDataChangedNotice";
import { usePayrollDataFreshness } from "@/features/payroll/hooks/usePayrollDataFreshness";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button, FormControlLabel, Switch, Tooltip } from "@mui/material";
import { useMemo, useState, type InputHTMLAttributes } from "react";

import RegisterViewer, { registerColumnsFor, type RegisterViewerColumn } from "./RegisterViewer";
import PageNotices from "@/Common/components/PageNotices";
import { PayrollReportActions, PayrollReportFilters, PayrollReportLayout } from "./PayrollReportLayout";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { ReportMoreFilters, SingleSelectFilter } from "@/features/reports/components/ReportFilterUi";
import {
  hasPayrollReportCriteria,
  strPayrollReportCriteriaMessage,
  usePayrollReportFilterOptions,
} from "@/features/reports/hooks/usePayrollReportFilterOptions";
import { payrollReportService } from "@/features/reports/services/payrollReportService";
import type { PayrollResultListRecord } from "@/features/payroll/types";

type SearchForm = {
  strSearchEmployee: string;
  strSearchRun: string;
  strStatus: string;
  strDepartment: string;
  strLocation: string;
  strAllocationEntity: string;
  strPayrollMonth: string;
};

const dicEmptySearch: SearchForm = {
  strSearchEmployee: "",
  strSearchRun: "",
  strStatus: "All",
  strDepartment: "",
  strLocation: "",
  strAllocationEntity: "",
  strPayrollMonth: "",
};
const lstRowsPerPageOptions = [10, 20, 50];
type MoreFiltersForm = Pick<SearchForm, "strDepartment" | "strLocation" | "strAllocationEntity">;
const dicEmptyMoreFilters: MoreFiltersForm = { strDepartment: "", strLocation: "", strAllocationEntity: "" };

function formatMonth(strDate: string | null) {
  if (!strDate) {
    return "-";
  }
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(new Date(strDate));
}

function formatCurrency(decValue: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(decValue || 0);
}

function toCsvValue(objValue: unknown) {
  return `"${String(objValue ?? "").replace(/"/g, '""')}"`;
}

function displayValue(strValue: string | null | undefined) {
  return strValue?.trim() || "-";
}

/** Full number when the user switched it on (and holds the right), otherwise only the last 4 digits. */
function accountNumberFor(dicRow: PayrollResultListRecord, blnFullAccount: boolean) {
  return blnFullAccount && dicRow.strBankAccountNumber ? dicRow.strBankAccountNumber : dicRow.strBankAccountMasked;
}

function downloadCsv(strFileName: string, lstRows: PayrollResultListRecord[], blnFullAccount: boolean) {
  const lstHeaders = [
    "Employee Code",
    "Employee Name",
    "Payroll Period",
    "Bank Name",
    "Account Number",
    "IFSC/Routing Code",
    "Net Pay",
    "Payment Status",
  ];
  const lstLines = [
    lstHeaders.join(","),
    ...lstRows.map((dicRow) =>
      [
        dicRow.strEmployeeCode,
        dicRow.strEmployeeName,
        dicRow.dtPayrollMonth ?? "",
        dicRow.strBankName ?? "",
        accountNumberFor(dicRow, blnFullAccount) ?? "",
        dicRow.strIfscCode ?? "",
        dicRow.decNetPayAmount,
        dicRow.strStatus === "Paid" ? "Paid" : "Payment Required",
      ].map(toCsvValue).join(",")
    ),
  ];
  const objBlob = new Blob([lstLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const strUrl = URL.createObjectURL(objBlob);
  const objLink = document.createElement("a");
  objLink.href = strUrl;
  objLink.download = strFileName;
  objLink.click();
  URL.revokeObjectURL(strUrl);
}

function exportPdf(strTitle: string, lstRows: PayrollResultListRecord[], blnFullAccount: boolean) {
  const objWindow = window.open("", "_blank", "width=1280,height=800");
  if (!objWindow) {
    return;
  }
  const strRows = lstRows.map((dicRow) => `
    <tr>
      <td>${dicRow.strEmployeeCode}</td>
      <td>${dicRow.strEmployeeName}</td>
      <td>${formatMonth(dicRow.dtPayrollMonth)}</td>
      <td>${displayValue(dicRow.strBankName)}</td>
      <td>${displayValue(accountNumberFor(dicRow, blnFullAccount))}</td>
      <td>${displayValue(dicRow.strIfscCode)}</td>
      <td>${formatCurrency(dicRow.decNetPayAmount)}</td>
      <td>${dicRow.strStatus === "Paid" ? "Paid" : "Payment Required"}</td>
    </tr>
  `).join("");
  objWindow.document.write(`
    <html>
      <head>
        <title>${strTitle}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 24px; color: #0f172a; }
          h1 { margin: 0 0 16px; font-size: 22px; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; }
          th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
          th { background: #e2e8f0; }
        </style>
      </head>
      <body>
        <h1>${strTitle}</h1>
        <table>
          <thead>
            <tr>
              <th>Employee Code</th>
              <th>Employee Name</th>
              <th>Payroll Period</th>
              <th>Bank Name</th>
              <th>Account Number</th>
              <th>IFSC/Routing Code</th>
              <th>Net Pay</th>
              <th>Payment Status</th>
            </tr>
          </thead>
          <tbody>${strRows}</tbody>
        </table>
      </body>
    </html>
  `);
  objWindow.document.close();
  objWindow.focus();
  objWindow.print();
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
  const { dicFilterOptions: dicLookupOptions, getRunOptions, strLookupError, setStrLookupError } = usePayrollReportFilterOptions(blnCanView);
  const [blnHasSearched, setBlnHasSearched] = useState(false);
  const [blnShowCriteriaHint, setBlnShowCriteriaHint] = useState(false);

  async function loadRows(objFilters: SearchForm, blnWithFullAccount: boolean = blnFullAccount) {
    if (!hasPayrollReportCriteria(objFilters)) {
      setLstRows([]);
      setBlnHasSearched(false);
      return;
    }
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
  const dicFilterOptions = useMemo(() => ({
    ...dicLookupOptions,
    // Only statuses a bank file is built from.
    lstStatuses: dicLookupOptions.lstStatuses.filter((strStatus) =>
      ["Approved", "Published", "Paid", "Generated", "Calculated"].includes(strStatus)),
  }), [dicLookupOptions]);
  const decNetTotal = lstFilteredRows.reduce((decTotal, dicRow) => decTotal + (dicRow.decNetPayAmount || 0), 0);

  function applyFilters(dicFilters: SearchForm) {
    setDicSearchDraft(dicFilters);
    setStrError("");
    if (!hasPayrollReportCriteria(dicFilters)) {
      setBlnShowCriteriaHint(true);
      return;
    }
    loadRows(dicFilters).catch(() => undefined);
  }

  function clearFilters() {
    setDicSearchDraft(dicEmptySearch);
    setDicMoreFiltersDraft(dicEmptyMoreFilters);
    setBlnShowCriteriaHint(false);
    setStrError("");
    loadRows(dicEmptySearch).catch(() => undefined);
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

  function applyMoreFilters() {
    applyFilters({ ...dicSearchDraft, ...dicMoreFiltersDraft });
  }

  const lstTableRows = useMemo(
    () =>
      lstFilteredRows.map((dicRow) => ({
        intID: dicRow.intID,
        strEmployeeCode: dicRow.strEmployeeCode,
        strEmployeeName: dicRow.strEmployeeName,
        strPayrollPeriod: formatMonth(dicRow.dtPayrollMonth),
        strPayrollPeriodSortValue: dicRow.dtPayrollMonth ? new Date(dicRow.dtPayrollMonth).getTime() : 0,
        strBankName: displayValue(dicRow.strBankName),
        strBankAccountMasked: displayValue(accountNumberFor(dicRow, blnFullAccount)),
        strIfscCode: displayValue(dicRow.strIfscCode),
        decNetPayAmount: formatCurrency(dicRow.decNetPayAmount),
        decNetPayAmountSortValue: Number(dicRow.decNetPayAmount ?? 0),
        strPaymentStatus: dicRow.strStatus === "Paid" ? "Paid" : "Payment Required",
      })),
    [lstFilteredRows, blnFullAccount]
  );

  const lstColumnGroups = ["Employee Information", "Bank Details", "Payment"];
  const column = registerColumnsFor<(typeof lstTableRows)[number]>();
  const lstTableColumns: RegisterViewerColumn<(typeof lstTableRows)[number]>[] = [
    column("Employee Information", "strEmployeeName", "Employee Name", 220),
    column("Employee Information", "strEmployeeCode", "Employee Code", 150),
    column("Employee Information", "strPayrollPeriod", "Payroll Period", 140, { fnSort: (row) => row.strPayrollPeriodSortValue }),
    column("Bank Details", "strBankName", "Bank Name", 180),
    column("Bank Details", "strBankAccountMasked", "Account Number", 180),
    column("Bank Details", "strIfscCode", "IFSC/Routing Code", 160),
    column("Payment", "decNetPayAmount", "Net Pay", 150, { fnSort: (row) => row.decNetPayAmountSortValue, strAlign: "right", objTotal: formatCurrency(decNetTotal) }),
    column("Payment", "strPaymentStatus", "Payment Status", 160),
  ];

  const objViewerProps = {
    title: "Bank File",
    loading: blnPageLoading,
    hasSearched: blnHasSearched,
    error: strError,
    exports: canDoAny("export") ? [
      { label: "Generate Bank File", controlId: "reports.bank-file.generate.button", run: () => downloadCsv("bank-file.csv", lstFilteredRows, blnFullAccount) },
      { label: "Download PDF", controlId: "reports.bank-file.download-pdf.button", run: () => exportPdf("Bank File", lstFilteredRows, blnFullAccount) },
    ] : [],
    pageSizes: lstRowsPerPageOptions,
    pageResetKey: lstFilteredRows,
    searchPrompt: strPayrollReportCriteriaMessage,
    emptyMessage: "No eligible bank file rows found for the current filters.",
    onRetry: () => void loadRows(dicAppliedSearch),
    controlPrefix: "reports.bank-file",
  };

  return (
    <PayrollReportLayout>
      <PayrollReportFilters>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Payroll Month" strValue={dicSearchDraft.strPayrollMonth} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strPayrollMonth: strValue }))} lstOptions={dicFilterOptions.lstMonths} strPlaceholder="Payroll Month" strControlId="reports.bank-file.payroll-month.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Payroll Period / Run" strValue={dicSearchDraft.strSearchRun} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchRun: strValue }))} lstOptions={getRunOptions(dicSearchDraft.strPayrollMonth)} strPlaceholder="Payroll period or run" strControlId="reports.bank-file.run-search.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Employee" strValue={dicSearchDraft.strSearchEmployee} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strSearchEmployee: strValue }))} lstOptions={dicFilterOptions.lstEmployees} strPlaceholder="Search by employee code or name" strControlId="reports.bank-file.employee-search.input" blnDisabled={blnPageLoading} />
        </Box>
        <Box className={styles.reportSearchField}>
          <SingleSelectFilter strLabel="Status" strValue={dicSearchDraft.strStatus === "All" ? "" : dicSearchDraft.strStatus} fnOnChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strStatus: strValue || "All" }))} lstOptions={dicFilterOptions.lstStatuses.length ? dicFilterOptions.lstStatuses : ["Calculated", "Approved", "Published", "Paid"]} strPlaceholder="All Statuses" strControlId="reports.bank-file.status.select" blnDisabled={blnPageLoading} />
        </Box>
        <PayrollReportActions>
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
          <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => applyFilters(dicSearchDraft)} disabled={blnPageLoading} data-controlid="reports.bank-file.search.button">Search</Button>
          <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnPageLoading} data-controlid="reports.bank-file.clear.button">Clear</Button>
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
                    inputProps={{ "aria-label": "Show full account number", "data-controlid": "reports.bank-file.full-account.switch" } as InputHTMLAttributes<HTMLInputElement>}
                  />
                )}
                label="Full account number"
              />
            </Tooltip>
          ) : null}
          <PageNotices
            strControlId="reports.bank-file.notices"
            lstNotices={[
              !blnRightsLoading && !blnCanView && !strError ? { strKey: "rights", strSeverity: "warning", objMessage: "Bank file view access is not available for your user group." } : null,
              { strKey: "criteria", strSeverity: "warning", objMessage: blnShowCriteriaHint ? strPayrollReportCriteriaMessage : "", fnDismiss: () => setBlnShowCriteriaHint(false) },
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
