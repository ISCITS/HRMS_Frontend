"use client";

import PayrollDataChangedNotice from "@/features/payroll/components/PayrollDataChangedNotice";
import { usePayrollDataFreshness } from "@/features/payroll/hooks/usePayrollDataFreshness";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { ReportBreadcrumbs } from "./ReportsHubBreadcrumb";
import SalaryRegisterViewer from "./SalaryRegisterViewer";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button, Divider, IconButton, MenuItem, Popover, Tab, Tabs, TextField, Typography } from "@mui/material";
import { ReportMonthField } from "@/features/reports/components/ReportFilterUi";
import CheckboxMultiSelectFilter, { type CheckboxMultiSelectOption as SelectOption } from "./CheckboxMultiSelectFilter";
import { getRunNameOnly } from "@/features/payroll/utils/payrollRunName";
import PayrollRunFilter, { type PayrollRunFilterOption } from "./PayrollRunFilter";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import PageNotices from "@/Common/components/PageNotices";
import { employeeService } from "@/features/employee/services/employeeService";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { salaryRegisterReportService, type SalaryRegisterRow } from "@/features/reports/services/salaryRegisterReportService";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { useReportFiltersChanged } from "@/features/reports/hooks/useReportFiltersChanged";
import { readReportRunDeepLink } from "@/features/reports/utils/reportRunDeepLink";
import { useActionRights } from "@/features/security/hooks/useActionRights";
import ArrearRegisterReport from "@/features/reports/components/ArrearRegisterReport";
import { buildSalaryRegisterArrearLayout, type SalaryRegisterArrearLayout } from "@/features/reports/utils/salaryRegisterArrearLayout";
import { buildSalaryRegisterClientWorkbook } from "@/features/reports/utils/salaryRegisterClientExcel";
import { buildSalaryRegisterCompanyWorkbook, companyRegisterFileName } from "@/features/reports/utils/salaryRegisterCompanyExcel";
import { buildSalaryRegisterColumns, buildSalaryRegisterWorkbook, type SalaryRegisterExportFilter, type SalaryRegisterExportView } from "@/features/reports/utils/salaryRegisterExcel";

const ARREAR_REGISTER_RIGHT = "report_arrear_register";
// Per-user browser preference for the "Arrear columns separately" toggle.
const SHOW_ARREAR_COLUMNS_STORAGE_KEY = "hrms.salaryRegister.showArrearColumns";

function readShowArrearColumnsPreference() {
  try {
    return window.localStorage.getItem(SHOW_ARREAR_COLUMNS_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

function writeShowArrearColumnsPreference(blnValue: boolean) {
  try {
    window.localStorage.setItem(SHOW_ARREAR_COLUMNS_STORAGE_KEY, String(blnValue));
  } catch {
    // Storage unavailable: the toggle still works for this visit.
  }
}

type SearchForm = {
  strPeriod: string;
  // One of the month's salary runs ("" = all of them).
  strPayrollRunID: string;
  strEmployeeIDs: string;
  strDepartmentIDs: string;
  strDesignationIDs: string;
  strLocationIDs: string;
  strAllocationEntityIDs: string;
  strEmployeeCategoryIDs: string;
  strEmploymentStatus: string;
};

const lstEmploymentStatusOptions = ["Active", "Inactive", "All"];
type MoreFiltersForm = Pick<SearchForm, "strDesignationIDs" | "strLocationIDs">;

function getCurrentPeriod() {
  const objDate = new Date();
  return `${objDate.getFullYear()}-${String(objDate.getMonth() + 1).padStart(2, "0")}`;
}

function toPeriod(intYear: number, intMonth: number) {
  return `${intYear}-${String(intMonth).padStart(2, "0")}`;
}

/** April..March of the current Indian financial year, as "YYYY-MM". */
function getFinancialYearPeriods(objToday = new Date()): string[] {
  const intStartYear = objToday.getMonth() >= 3 ? objToday.getFullYear() : objToday.getFullYear() - 1;
  return Array.from({ length: 12 }, (_, intIndex) => {
    const intMonthIndex = 3 + intIndex; // 3 = April
    return toPeriod(intStartYear + Math.floor(intMonthIndex / 12), (intMonthIndex % 12) + 1);
  });
}

function getDefaultSearch(strPeriod: string = getCurrentPeriod()): SearchForm {
  return {
    strPeriod,
    strPayrollRunID: "",
    strEmployeeIDs: "",
    strDepartmentIDs: "",
    strDesignationIDs: "",
    strLocationIDs: "",
    strAllocationEntityIDs: "",
    strEmployeeCategoryIDs: "",
    strEmploymentStatus: "Active",
  };
}

async function downloadSalaryRegisterExcel(
  strFileName: string,
  lstRows: SalaryRegisterRow[],
  objLayout: SalaryRegisterArrearLayout,
  strCompanyName: string,
  strMonthLabel: string,
  objView: SalaryRegisterExportView,
  lstFilters: SalaryRegisterExportFilter[],
) {
  await downloadWorkbook(strFileName, await buildSalaryRegisterWorkbook(lstRows, objLayout, strCompanyName, strMonthLabel, objView, lstFilters));
}

async function downloadWorkbook(strFileName: string, objWorkbook: Awaited<ReturnType<typeof buildSalaryRegisterWorkbook>>) {
  const objBuffer = await objWorkbook.xlsx.writeBuffer();
  const objBlob = new Blob([objBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const strUrl = URL.createObjectURL(objBlob);
  const objLink = document.createElement("a");
  objLink.href = strUrl;
  objLink.download = strFileName;
  objLink.click();
  URL.revokeObjectURL(strUrl);
}

export default function SalaryRegisterReportPage() {
  const { blnLoading: blnRightsLoading, canDoAny, canViewAny } = useModuleActionAccess([
    "REPORTS", "SALARY_REGISTER", "REPORT_SALARY_REGISTER", "PAYROLL_RESULTS", "PAYROLL_RESULT",
  ]);
  const blnCanView = canViewAny() || canDoAny("view") || canDoAny("list");
  // Arrear Register lives here as a second tab (no menu row of its own): right
  // "report_arrear_register" on the Salary Register menu.
  const { canDo: canDoAction, blnLoading: blnActionRightsLoading } = useActionRights();
  const blnCanArrearRegister = canDoAction("salary_register", ARREAR_REGISTER_RIGHT);
  const [strView, setStrView] = useState<"salary" | "arrear">("salary");
  const strEffectiveView: "salary" | "arrear" = !blnCanArrearRegister
    ? "salary"
    : !blnRightsLoading && !blnActionRightsLoading && !blnCanView
      ? "arrear"
      : strView;

  const [dicSearch, setDicSearch] = useState<SearchForm>(getDefaultSearch());
  // The month the screen opens on (and Clear returns to): the latest processed salary run,
  // or the current month when nothing has been processed yet.
  const [strDefaultPeriod, setStrDefaultPeriod] = useState(getCurrentPeriod);
  const [lstEmployeeOptions, setLstEmployeeOptions] = useState<SelectOption[]>([]);
  const [lstDepartmentOptions, setLstDepartmentOptions] = useState<SelectOption[]>([]);
  const [lstDesignationOptions, setLstDesignationOptions] = useState<SelectOption[]>([]);
  const [lstLocationOptions, setLstLocationOptions] = useState<SelectOption[]>([]);
  const [lstAllocationEntityOptions, setLstAllocationEntityOptions] = useState<SelectOption[]>([]);
  const [lstEmployeeCategoryOptions, setLstEmployeeCategoryOptions] = useState<SelectOption[]>([]);
  const [blnLoadingMasters, setBlnLoadingMasters] = useState(true);
  // Payroll Run filter: the processed salary runs of the picked month.
  const [lstRunOptions, setLstRunOptions] = useState<PayrollRunFilterOption[]>([]);
  const [strRunsPeriod, setStrRunsPeriod] = useState("");
  const [blnLoadingReport, setBlnLoadingReport] = useState(false);
  const objPayrollFreshness = usePayrollDataFreshness(blnCanView);
  const [blnHasSearched, setBlnHasSearched] = useState(false);
  const [appliedSearch, setAppliedSearch] = useState<SearchForm | null>(null);
  const [reportError, setReportError] = useState("");
  const [objMoreFiltersAnchor, setObjMoreFiltersAnchor] = useState<HTMLElement | null>(null);
  const [dicMoreFiltersDraft, setDicMoreFiltersDraft] = useState<MoreFiltersForm>({ strDesignationIDs: "", strLocationIDs: "" });
  const [strError, setStrError] = useState("");

  const [lstRows, setLstRows] = useState<SalaryRegisterRow[]>([]);
  const [lstAllPaymentColumns, setLstPaymentColumns] = useState<string[]>([]);
  const [lstAllRecoveryColumns, setLstRecoveryColumns] = useState<string[]>([]);
  const [lstArrearColumns, setLstArrearColumns] = useState<string[]>([]);
  // On: each arrear gets its own column beside its component. Off: those columns are hidden.
  // Gross Earning / Gross Deduction include the arrear amounts either way.
  const [blnShowArrearColumns, setBlnShowArrearColumns] = useState(true);
  useEffect(() => { setBlnShowArrearColumns(readShowArrearColumnsPreference()); }, []);
  const objArrearLayout = useMemo(
    () => buildSalaryRegisterArrearLayout(lstAllPaymentColumns, lstAllRecoveryColumns, lstArrearColumns, blnShowArrearColumns),
    [blnShowArrearColumns, lstAllPaymentColumns, lstAllRecoveryColumns, lstArrearColumns],
  );
  const [strCompanyName, setStrCompanyName] = useState("");
  const [strMonthLabel, setStrMonthLabel] = useState("");
  const blnPageLoading = blnRightsLoading || blnLoadingMasters || blnLoadingReport;
  // No salary run processed for the month: the backend projects each employee's salary structure
  // instead (rows marked "Configured"), which must not be mistaken for payroll results.
  const blnProjectedFigures = lstRows.some((dicRow) => dicRow.strDataSource === "Configured");
  const blnMoreFiltersOpen = Boolean(objMoreFiltersAnchor);
  // Filters edited after the register was generated: marked out of date until Search.
  const blnFiltersChanged = useReportFiltersChanged(dicSearch, appliedSearch, blnHasSearched && !blnLoadingReport && appliedSearch !== null);

  useEffect(() => {
    if (blnRightsLoading) return;
    if (!blnCanView) {
      setBlnLoadingMasters(false);
      return;
    }
    let blnActive = true;
    setBlnLoadingMasters(true);
    Promise.all([
      employeeService.getEmployees(),
      employeeService.getFormOptions(),
      // A failure here only means the screen opens on the current month.
      salaryRegisterReportService.getLatestProcessedPeriod().catch(() => null),
    ])
      .then(([lstEmployees, dicOptions, strLatestPeriod]) => {
        if (!blnActive) return;
        // Opened from a payroll run (?month=&run=): that month and run, generated at once.
        const objDeepLink = readReportRunDeepLink();
        if (strLatestPeriod && /^\d{4}-(0[1-9]|1[0-2])$/.test(strLatestPeriod)) {
          setStrDefaultPeriod(strLatestPeriod);
          if (!objDeepLink) setDicSearch((dicPrevious) => ({ ...dicPrevious, strPeriod: strLatestPeriod }));
        }
        if (objDeepLink) {
          const dicLinked = { ...getDefaultSearch(objDeepLink.strMonth), strPayrollRunID: objDeepLink.strRunID };
          setDicSearch(dicLinked);
          loadReport(dicLinked).catch(() => undefined);
        }
        setLstEmployeeOptions(lstEmployees.filter((dicEmployee) => !dicEmployee.blnIsPartialSave).map((dicEmployee) => ({
          strValue: String(dicEmployee.intID), strLabel: `${dicEmployee.strEmployeeCode} - ${dicEmployee.strFullName}`,
        })));
        setLstDepartmentOptions(dicOptions.lstDepartments.map((objDept) => ({ strValue: String(objDept.intID), strLabel: objDept.strLabel })));
        setLstDesignationOptions(dicOptions.lstDesignations.map((objDesignation) => ({ strValue: String(objDesignation.intID), strLabel: objDesignation.strLabel })));
        setLstLocationOptions(dicOptions.lstLocations.map((objLocation) => ({ strValue: String(objLocation.intID), strLabel: objLocation.strLabel })));
        setLstAllocationEntityOptions((dicOptions.lstAllocationEntities ?? []).map((objEntity) => ({ strValue: String(objEntity.intID), strLabel: objEntity.strLabel })));
        setLstEmployeeCategoryOptions((dicOptions.lstEmployeeCategories ?? []).map((objCategory) => ({ strValue: String(objCategory.intID), strLabel: objCategory.strLabel })));
      })
      .catch((objError) => setStrError(objError instanceof Error ? objError.message : "Unable to load salary register filters."))
      .finally(() => { if (blnActive) setBlnLoadingMasters(false); });
    return () => { blnActive = false; };
  }, [blnCanView, blnRightsLoading]);

  // The month's runs follow the picked month (a slower answer for an earlier month is dropped).
  const strPickedPeriod = dicSearch.strPeriod;
  useEffect(() => {
    if (blnRightsLoading || !blnCanView || !/^\d{4}-(0[1-9]|1[0-2])$/.test(strPickedPeriod)) {
      setLstRunOptions([]);
      setStrRunsPeriod(strPickedPeriod);
      return;
    }
    let blnActive = true;
    setStrRunsPeriod("");
    salaryRegisterReportService.getRuns(strPickedPeriod)
      .then((lstRuns) => {
        if (!blnActive) return;
        setLstRunOptions(lstRuns.map((dicRun) => {
          const strName = `${dicRun.strRunName} (${dicRun.strRunCode})`;
          return { strValue: String(dicRun.intPayrollRunID), strLabel: dicRun.strRunStatus ? `${strName} · ${dicRun.strRunStatus}` : strName };
        }));
      })
      .catch(() => { if (blnActive) setLstRunOptions([]); })
      .finally(() => { if (blnActive) setStrRunsPeriod(strPickedPeriod); });
    return () => { blnActive = false; };
  }, [blnCanView, blnRightsLoading, strPickedPeriod]);

  async function loadReport(dicFilters: typeof dicSearch = dicSearch) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(dicFilters.strPeriod)) {
      setStrError("Select a valid report month.");
      return;
    }
    setReportError("");
    setStrError("");
    setBlnLoadingReport(true);
    try {
      const [strYear, strMonth] = dicFilters.strPeriod.split("-");
      // Remembers the figures' version so a later reprocess shows the Refresh notice.
      const objEnvelope = await objPayrollFreshness.trackLoad(() => salaryRegisterReportService.getSalaryRegister({
        year: strYear,
        month: strMonth,
        payroll_run_id: dicFilters.strPayrollRunID,
        employee_id: dicFilters.strEmployeeIDs,
        department_id: dicFilters.strDepartmentIDs,
        designation_id: dicFilters.strDesignationIDs,
        location_id: dicFilters.strLocationIDs,
        allocation_entity_id: dicFilters.strAllocationEntityIDs,
        employee_category_id: dicFilters.strEmployeeCategoryIDs,
        employment_status: dicFilters.strEmploymentStatus,
      }), dicFilters.strPeriod, () => loadReport(dicFilters));
      setLstRows(objEnvelope.lstItems);
      setLstPaymentColumns(objEnvelope.lstPaymentColumns);
      setLstRecoveryColumns(objEnvelope.lstRecoveryColumns);
      setLstArrearColumns(objEnvelope.lstArrearColumns ?? []);
      setStrCompanyName(objEnvelope.strCompanyName);
      setStrMonthLabel(objEnvelope.strMonthLabel);
      setBlnHasSearched(true);
      setAppliedSearch({ ...dicFilters });
    } catch (objError) {
      setReportError(objError instanceof Error ? objError.message : "Unable to load the salary register.");
      setLstRows([]);
    } finally {
      setBlnLoadingReport(false);
    }
  }

  function clearFilters() {
    setDicSearch(getDefaultSearch(strDefaultPeriod));
    setDicMoreFiltersDraft({ strDesignationIDs: "", strLocationIDs: "" });
    setObjMoreFiltersAnchor(null);
    setLstRows([]);
    setBlnHasSearched(false);
    setAppliedSearch(null);
    setReportError("");
    setStrError("");
  }

  function clearMoreFilters() {
    setDicMoreFiltersDraft({ strDesignationIDs: "", strLocationIDs: "" });
  }

  function applyMoreFilters() {
    const dicNext = { ...dicSearch, ...dicMoreFiltersDraft };
    setDicSearch(dicNext);
    setObjMoreFiltersAnchor(null);
    loadReport(dicNext).catch(() => undefined);
  }

  // Same columns, order and row order as the Excel export (shared definition).
  const lstRegisterColumns = useMemo(() => buildSalaryRegisterColumns(objArrearLayout), [objArrearLayout]);

  // The Excel is what the screen shows right now: its visible columns, order, grouping and row sort.
  async function exportExcel(objView: SalaryRegisterExportView) {
    await downloadSalaryRegisterExcel(`salary-register-${appliedSearch?.strPeriod ?? dicSearch.strPeriod}.xlsx`, lstRows, objArrearLayout, strCompanyName, strMonthLabel, objView, exportFilters(appliedSearch ?? dicSearch));
  }

  // The client's own sheet: their columns and order, whatever the screen shows.
  async function exportClientExcel() {
    const [intYear, intMonth] = (appliedSearch?.strPeriod ?? dicSearch.strPeriod).split("-").map(Number);
    const strMonthName = new Date(intYear, intMonth - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
    await downloadWorkbook(`Salary Register Month Of ${strMonthName}.xlsx`, await buildSalaryRegisterClientWorkbook(lstRows, lstAllPaymentColumns, lstAllRecoveryColumns));
  }

  // The client's per-company register: one sheet for each company in the result.
  async function exportCompanyExcel() {
    const objSearch = appliedSearch ?? dicSearch;
    const strCategories = exportFilters(objSearch).find((objFilter) => objFilter.strLabel === "Employee Category")?.strValue ?? "";
    await downloadWorkbook(
      companyRegisterFileName(lstRows, objSearch.strPeriod),
      await buildSalaryRegisterCompanyWorkbook(lstRows, lstAllPaymentColumns, lstAllRecoveryColumns, { strPeriod: objSearch.strPeriod, strCompanyName, strCategories }),
    );
  }

  // Only the filters the user actually picked for the search that loaded the rows, as printed in the
  // Excel header (picked names, comma-separated). Untouched filters ("All" / the default Active status)
  // are left out.
  function exportFilters(objSearch: SearchForm): SalaryRegisterExportFilter[] {
    const fnPicked = (strIDs: string, lstOptions: Array<{ strValue: string; strLabel: string }>) => {
      const lstIDs = strIDs.split(",").map((strID) => strID.trim()).filter(Boolean);
      if (!lstIDs.length) return "";
      const dicLabelByID = new Map(lstOptions.map((objOption) => [objOption.strValue, objOption.strLabel]));
      return lstIDs.map((strID) => dicLabelByID.get(strID) ?? strID).join(", ");
    };
    const strDefaultStatus = getDefaultSearch().strEmploymentStatus;
    return [
      { strLabel: "Payroll Run", strValue: getRunNameOnly(fnPicked(objSearch.strPayrollRunID, lstRunOptions)) },
      { strLabel: "Employee", strValue: fnPicked(objSearch.strEmployeeIDs, lstEmployeeOptions) },
      { strLabel: "Department", strValue: fnPicked(objSearch.strDepartmentIDs, lstDepartmentOptions) },
      { strLabel: "Allocation Entity", strValue: fnPicked(objSearch.strAllocationEntityIDs, lstAllocationEntityOptions) },
      { strLabel: "Employee Category", strValue: fnPicked(objSearch.strEmployeeCategoryIDs, lstEmployeeCategoryOptions) },
      { strLabel: "Employment Status", strValue: objSearch.strEmploymentStatus === strDefaultStatus ? "" : (objSearch.strEmploymentStatus || "All") },
      { strLabel: "Designation", strValue: fnPicked(objSearch.strDesignationIDs, lstDesignationOptions) },
      { strLabel: "Location", strValue: fnPicked(objSearch.strLocationIDs, lstLocationOptions) },
    ].filter((objFilter) => objFilter.strValue);
  }

  // Current financial year (April..March), plus the last processed month when it falls in the
  // previous year (e.g. in April, March is still the latest payroll).
  // The month picker offers this range only.
  const lstAllowedMonths = Array.from(new Set([
    ...getFinancialYearPeriods(),
    strDefaultPeriod,
  ])).filter(Boolean).sort();
  function monthLabel(period: string) {
    const [year, month] = period.split("-").map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
  }

  const objViewTabs = blnCanArrearRegister ? (
    <Tabs
      value={strEffectiveView}
      onChange={(_objEvent, strNext: "salary" | "arrear") => setStrView(strNext)}
      sx={{ minHeight: 36, "& .MuiTab-root": { minHeight: 36, textTransform: "none", fontWeight: 700 } }}
    >
      {blnCanView ? <Tab value="salary" label="Salary Register" data-controlid="reports.salary-register.tab.salary" /> : null}
      <Tab value="arrear" label="Arrear Register" data-controlid="reports.salary-register.tab.arrear" />
    </Tabs>
  ) : null;

  if (strEffectiveView === "arrear") {
    return (
      <Box className={styles.page}>
        <Typography className={`${styles.breadcrumbs} ${styles.hiddenHeader}`}>Arrear Register</Typography>
        {objViewTabs}
        <ArrearRegisterReport />
      </Box>
    );
  }

  return (
    <Box className={styles.page} sx={{ "&&": { position: "absolute", inset: 0, height: "auto", width: "auto", minHeight: 0, overflow: "hidden" } }}>
      <ReportBreadcrumbs sx={{ flexShrink: 0 }} />
      {objViewTabs}

      <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
        <Box className={styles.reportSearchPanelRow} sx={{ "&&": { display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(7, minmax(0, 1fr)) auto" }, gap: 1 }, "&& > div": { minWidth: 0 }, "& .MuiFormControl-root": { minWidth: 0 }, "& .MuiFormLabel-asterisk": { color: "error.main" } }}>
          <Box className={styles.reportSearchField} sx={{ flex: "0 1 190px", minWidth: 170 }}>
            <ReportMonthField
              strLabel="Month"
              strValue={dicSearch.strPeriod}
              fnOnChange={(strValue) => setDicSearch((dicPrevious) => ({ ...dicPrevious, strPeriod: strValue }))}
              strControlId="reports.salary-register.month.input"
              blnDisabled={blnPageLoading}
              blnRequired
              strMin={lstAllowedMonths[0]}
              strMax={lstAllowedMonths[lstAllowedMonths.length - 1]}
            />
          </Box>
          <Box className={styles.reportSearchField} sx={{ flex: "1 1 200px", minWidth: 180 }}>
            <PayrollRunFilter
              strMonth={dicSearch.strPeriod}
              strValue={dicSearch.strPayrollRunID}
              fnOnChange={(strValue) => setDicSearch((dicPrevious) => ({ ...dicPrevious, strPayrollRunID: strValue }))}
              lstOptions={lstRunOptions}
              blnOptionsReady={strRunsPeriod === dicSearch.strPeriod}
              strControlId="reports.salary-register.payroll-run.select"
              blnDisabled={blnPageLoading}
            />
          </Box>
          <Box className={styles.reportSearchField} sx={{ flex: "1 1 220px", minWidth: 200 }}>
            <CheckboxMultiSelectFilter strLabel="Employee" strValue={dicSearch.strEmployeeIDs} lstOptions={lstEmployeeOptions} fnOnChange={(strValue) => setDicSearch((dicPrevious) => ({ ...dicPrevious, strEmployeeIDs: strValue }))} blnDisabled={blnPageLoading} />
          </Box>
          <Box className={styles.reportSearchField} sx={{ flex: "1 1 200px", minWidth: 180 }}>
            <CheckboxMultiSelectFilter strLabel="Department" strValue={dicSearch.strDepartmentIDs} lstOptions={lstDepartmentOptions} fnOnChange={(strValue) => setDicSearch((dicPrevious) => ({ ...dicPrevious, strDepartmentIDs: strValue }))} blnDisabled={blnPageLoading} />
          </Box>
          <Box className={styles.reportSearchField} sx={{ flex: "1 1 200px", minWidth: 180 }}>
            <CheckboxMultiSelectFilter strLabel="Allocation Entity" strValue={dicSearch.strAllocationEntityIDs} lstOptions={lstAllocationEntityOptions} fnOnChange={(strValue) => setDicSearch((dicPrevious) => ({ ...dicPrevious, strAllocationEntityIDs: strValue }))} blnDisabled={blnPageLoading} />
          </Box>
          <Box className={styles.reportSearchField} sx={{ flex: "1 1 200px", minWidth: 180 }}>
            <CheckboxMultiSelectFilter strLabel="Employee Category" strValue={dicSearch.strEmployeeCategoryIDs} lstOptions={lstEmployeeCategoryOptions} fnOnChange={(strValue) => setDicSearch((dicPrevious) => ({ ...dicPrevious, strEmployeeCategoryIDs: strValue }))} blnDisabled={blnPageLoading} />
          </Box>
          <Box className={styles.reportSearchField} sx={{ flex: "0 1 160px", minWidth: 150 }}>
            <TextField className="app-mui-text-field" select label="Employment Status" value={dicSearch.strEmploymentStatus} onChange={(objEvent) => setDicSearch((dicPrevious) => ({ ...dicPrevious, strEmploymentStatus: objEvent.target.value }))} disabled={blnPageLoading} fullWidth>
              {lstEmploymentStatusOptions.map((strStatus) => <MenuItem key={strStatus} value={strStatus}>{strStatus}</MenuItem>)}
            </TextField>
          </Box>
          <Box className={styles.searchActions} sx={{ flex: "0 0 auto", ml: "auto", "&&": { alignSelf: "center", alignItems: "center" } }}>
            <Button
              className={styles.secondaryButton}
              startIcon={<FilterListRoundedIcon />}
              onClick={(objEvent) => {
                setDicMoreFiltersDraft({
                  strDesignationIDs: dicSearch.strDesignationIDs,
                  strLocationIDs: dicSearch.strLocationIDs,
                });
                setObjMoreFiltersAnchor(objEvent.currentTarget);
              }}
              aria-expanded={blnMoreFiltersOpen}
              aria-haspopup="dialog"
              disabled={blnPageLoading}
              sx={{ whiteSpace: "nowrap" }}
            >
              More filters
            </Button>
            <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => { loadReport(dicSearch).catch(() => undefined); }} disabled={blnPageLoading || !blnCanView || !dicSearch.strPeriod} sx={{ whiteSpace: "nowrap" }}>Generate</Button>
            <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnPageLoading} sx={{ whiteSpace: "nowrap" }}>Clear</Button>
            {/* Page title is hidden on this screen, so the notices icon sits with the search actions. */}
            <PageNotices
              strControlId="reports.salary-register.notices"
              lstNotices={[
                !blnCanView && !strError ? { strKey: "rights", strSeverity: "warning", objMessage: "Salary register view access is not available for your user group." } : null,
                blnProjectedFigures
                  ? {
                      strKey: "projected",
                      strSeverity: "warning",
                      objMessage: `No payroll has been processed for ${strMonthLabel || "this month"}. These figures are projected from the employees' salary structures, not payroll results.`,
                    }
                  : null,
                { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
              ]}
            />
          </Box>
        </Box>
        <Popover
          open={blnMoreFiltersOpen}
          anchorEl={objMoreFiltersAnchor}
          onClose={() => setObjMoreFiltersAnchor(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
          slotProps={{
            paper: {
              sx: {
                mt: 1,
                width: 374,
                maxWidth: "calc(100vw - 24px)",
                border: "1px solid #d8e2ef",
                borderRadius: "22px",
                boxShadow: "0 18px 42px rgba(15, 23, 42, 0.18)",
                overflow: "hidden",
              },
            },
          }}
        >
          <Box data-controlid="reports.salary-register.more-filters.panel">
            <Box sx={{ px: 2.5, pt: 2.25, pb: 1.5, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <Typography sx={{ fontSize: 15, fontWeight: 700, color: "#0f172a", lineHeight: 1.2 }}>More filters</Typography>
              <IconButton size="small" onClick={() => setObjMoreFiltersAnchor(null)} aria-label="Close more filters" data-controlid="reports.salary-register.more-filters.close.button" sx={{ color: "#64748b" }}>
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            </Box>
            <Box sx={{ px: 2.5, pb: 2, display: "grid", gap: 1.5 }}>
              <CheckboxMultiSelectFilter strLabel="Designation" strValue={dicMoreFiltersDraft.strDesignationIDs} lstOptions={lstDesignationOptions} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strDesignationIDs: strValue }))} blnDisabled={blnPageLoading} />
              <CheckboxMultiSelectFilter strLabel="Location" strValue={dicMoreFiltersDraft.strLocationIDs} lstOptions={lstLocationOptions} fnOnChange={(strValue) => setDicMoreFiltersDraft((dicPrevious) => ({ ...dicPrevious, strLocationIDs: strValue }))} blnDisabled={blnPageLoading} />
            </Box>
            <Divider />
            <Box sx={{ px: 2.5, py: 1.75, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1.25 }}>
              <Button onClick={clearMoreFilters} disabled={blnPageLoading} data-controlid="reports.salary-register.more-filters.clear-all.button" sx={{ px: 0, minWidth: 0, fontWeight: 700, textTransform: "none", color: "var(--app-primary-color)", "&:hover": { backgroundColor: "var(--app-primary-soft)" } }}>
                Clear all
              </Button>
              <Box sx={{ display: "flex", gap: 1.25 }}>
                <Button className={styles.secondaryButton} onClick={() => setObjMoreFiltersAnchor(null)} disabled={blnPageLoading} data-controlid="reports.salary-register.more-filters.cancel.button">Cancel</Button>
                <Button className={styles.primaryButton} onClick={applyMoreFilters} disabled={blnPageLoading} data-controlid="reports.salary-register.more-filters.apply.button">Apply</Button>
              </Box>
            </Box>
          </Box>
        </Popover>
      </Box>

      <PayrollDataChangedNotice objFreshness={objPayrollFreshness} blnRefreshing={blnLoadingReport} />

      <SalaryRegisterViewer
        columns={lstRegisterColumns}
        rows={lstRows}
        loading={blnLoadingReport}
        hasSearched={blnHasSearched}
        error={reportError}
        canExport={canDoAny("export")}
        periodLabel={`${monthLabel(appliedSearch?.strPeriod ?? dicSearch.strPeriod)} · ${appliedSearch?.strEmploymentStatus ?? dicSearch.strEmploymentStatus} employees`}
        showArrears={blnShowArrearColumns}
        onArrearsChange={(value) => { setBlnShowArrearColumns(value); writeShowArrearColumnsPreference(value); }}
        onExport={exportExcel}
        onExportClientFormat={exportClientExcel}
        onExportCompanyFormat={exportCompanyExcel}
        onRetry={() => { loadReport(appliedSearch ?? dicSearch).catch(() => undefined); }}
        filtersChanged={blnFiltersChanged}
      />
    </Box>
  );
}
