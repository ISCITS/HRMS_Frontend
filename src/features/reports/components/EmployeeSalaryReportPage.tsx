"use client";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Alert, Box, Button, MenuItem, Popover, TextField, Typography } from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";

import { employeeService } from "@/features/employee/services/employeeService";
import type { EmployeeLookupOption } from "@/features/employee/types";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { useReportFiltersChanged } from "../hooks/useReportFiltersChanged";
import {
  EMPLOYEE_SALARY_REPORT_MENU,
  employeeSalaryReportService,
  type EmployeeSalaryReportEnvelope,
} from "../services/employeeSalaryReportService";
import { exportEmployeeReport } from "../utils/employeeReportExcel";
import { formatDateOfJoining } from "../utils/salaryRegisterExcel";
import {
  buildEmployeeSalaryColumns,
  currentEffectiveMonth,
  employeeSalaryDefaultHiddenKeys,
  employeeSalaryFrozenKeys,
  employeeSalaryGroups,
} from "../utils/employeeSalaryReportGrid";
import CheckboxMultiSelectFilter, { type CheckboxMultiSelectOption } from "./CheckboxMultiSelectFilter";
import { ReportMonthField } from "./ReportFilterUi";
import RegisterViewer from "./RegisterViewer";
import { ReportBreadcrumbs } from "./ReportsHubBreadcrumb";

const controlPrefix = "reports.employee-salary";
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const statusOptions = ["All", "Active", "Inactive"];
const emptyMoreFilters = { designation: "", allocationEntity: "", employeeCategory: "", status: "All" };
const emptyFilters = { month: "", employee: "", department: "", location: "", from: "", to: "", ...emptyMoreFilters };
type Filters = typeof emptyFilters;
type FilterOptions = Record<"employee" | "department" | "location" | "designation" | "allocationEntity" | "employeeCategory", CheckboxMultiSelectOption[]>;

/** "Joining: 01-Apr-2024 to 31-Mar-2025" (or "from ..." / "up to ...") for the applied range, else "". */
function joiningRangeLabel(from: string, to: string): string {
  if (from && to) return `Joining: ${formatDateOfJoining(from)} to ${formatDateOfJoining(to)}`;
  if (from) return `Joining: from ${formatDateOfJoining(from)}`;
  if (to) return `Joining: up to ${formatDateOfJoining(to)}`;
  return "";
}

const toOptions = (records: EmployeeLookupOption[] = []) =>
  records.map(({ intID, strLabel }) => ({ strValue: String(intID), strLabel }));

export default function EmployeeSalaryReportPage() {
  const rights = useModuleActionAccess([EMPLOYEE_SALARY_REPORT_MENU]);
  const rightsLoading = rights.blnLoading;
  const canView = rights.canViewAny() || rights.canDoAny("view") || rights.canDoAny("list") || rights.canDoAny("export");
  const canExport = rights.canDoAny("export");

  const [filters, setFilters] = useState<Filters>(() => ({ ...emptyFilters, month: currentEffectiveMonth() }));
  const [draft, setDraft] = useState(emptyMoreFilters);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [options, setOptions] = useState<FilterOptions | null>(null);
  const [optionsError, setOptionsError] = useState("");
  const [applied, setApplied] = useState<Filters | null>(null);
  const [report, setReport] = useState<EmployeeSalaryReportEnvelope | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState("");
  const [monthError, setMonthError] = useState("");
  const [generatedAt, setGeneratedAt] = useState<Date | null>(null);
  const requestRef = useRef(0);
  const autoSearched = useRef(false);

  const filtersChanged = useReportFiltersChanged(filters, applied, applied !== null && !reportLoading);
  const optionsLoading = canView && !options && !optionsError;
  const controlsDisabled = rightsLoading || !canView || optionsLoading || reportLoading;
  const moreFilterCount = (["designation", "allocationEntity", "employeeCategory"] as const).filter((key) => filters[key]).length
    + (filters.status !== "All" ? 1 : 0);

  useEffect(() => {
    if (rightsLoading || !canView) return;
    let active = true;
    Promise.all([employeeService.getEmployees(), employeeService.getFormOptions()])
      .then(([employees, formOptions]) => {
        if (!active) return;
        setOptions({
          employee: employees.filter((row) => !row.blnIsPartialSave).map((row) => ({
            strValue: String(row.intID), strLabel: `${row.strEmployeeCode} - ${row.strFullName}`,
          })),
          department: toOptions(formOptions.lstDepartments),
          location: toOptions(formOptions.lstLocations),
          designation: toOptions(formOptions.lstDesignations),
          allocationEntity: toOptions(formOptions.lstAllocationEntities),
          employeeCategory: toOptions(formOptions.lstEmployeeCategories),
        });
      })
      .catch((error: unknown) => {
        // The filter lists are a convenience: the report itself still runs (current month, no filters).
        if (active) setOptionsError(error instanceof Error ? error.message : "Unable to load report filters.");
      });
    return () => { active = false; };
  }, [canView, rightsLoading]);

  async function runSearch(search: Filters) {
    if (!monthPattern.test(search.month)) {
      setMonthError("Select a valid Effective Month.");
      return;
    }
    if (search.from && search.to && search.from > search.to) {
      setMonthError("To Joining Date must be on or after From Joining Date.");
      return;
    }
    setMonthError("");
    const requestID = ++requestRef.current;
    setApplied({ ...search });
    setReportLoading(true);
    setReportError("");
    try {
      const result = await employeeSalaryReportService.getReport({
        month: search.month,
        employee_id: search.employee,
        department_id: search.department,
        location_id: search.location,
        designation_id: search.designation,
        allocation_entity_id: search.allocationEntity,
        employee_category_id: search.employeeCategory,
        employment_status: search.status,
        joining_from: search.from,
        joining_to: search.to,
      });
      if (requestID !== requestRef.current) return;
      setReport(result);
      setGeneratedAt(new Date());
    } catch (error: unknown) {
      if (requestID !== requestRef.current) return;
      setReport(null);
      setReportError(error instanceof Error ? error.message : "Unable to load the employee salary report.");
    } finally {
      if (requestID === requestRef.current) setReportLoading(false);
    }
  }

  // Opens on the current month's salary: search once as soon as the filters are ready.
  useEffect(() => {
    if (autoSearched.current || rightsLoading || !canView || optionsLoading) return;
    autoSearched.current = true;
    void runSearch(filters);
  }, [rightsLoading, canView, optionsLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => report?.lstItems ?? [], [report]);
  const columns = useMemo(() => buildEmployeeSalaryColumns(report?.lstComponentColumns ?? [], rows), [report, rows]);
  const groups = useMemo(() => employeeSalaryGroups(report?.lstComponentColumns ?? []), [report]);
  const periodLabel = report
    ? [`Effective Month: ${report.strMonthLabel}`, joiningRangeLabel(applied?.from ?? "", applied?.to ?? "")].filter(Boolean).join(" | ")
    : undefined;

  const mainFields = [
    { key: "employee", label: "Employee" },
    { key: "department", label: "Department" },
    { key: "location", label: "Location" },
  ] as const;
  const moreFields = [
    { key: "designation", label: "Designation" },
    { key: "allocationEntity", label: "Allocation Entity" },
    { key: "employeeCategory", label: "Employee Category" },
  ] as const;

  return (
    <Box className={styles.page} sx={{ "&&": { position: "absolute", inset: 0, height: "auto", width: "auto", minHeight: 0, overflow: "hidden" } }}>
      <ReportBreadcrumbs sx={{ flexShrink: 0 }} />
      {!rightsLoading && !canView && <Alert severity="warning">Employee Salary Report access is not available for your user group.</Alert>}
      {optionsError && <Alert severity="info" sx={{ mb: 1 }}>Filter lists could not be loaded ({optionsError}). The report still shows all employees for the selected month.</Alert>}
      <Box
        component="form"
        className={styles.controlsCard}
        sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}
        onSubmit={(event) => {
          event.preventDefault();
          if (!controlsDisabled) void runSearch(filters);
        }}
      >
        <Box className={styles.reportSearchPanelRow} sx={{
          "&&": { display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(3, minmax(0, 1fr))", xl: "minmax(160px, 0.8fr) repeat(3, minmax(0, 1fr)) repeat(2, minmax(150px, 0.8fr)) auto" }, gap: 1 },
          "&& > div": { minWidth: 0 },
          "& .MuiFormLabel-asterisk": { color: "error.main" },
        }}>
          <ReportMonthField
            strLabel="Effective Month"
            strValue={filters.month}
            fnOnChange={(value) => {
              setMonthError("");
              setFilters((previous) => ({ ...previous, month: value }));
            }}
            strControlId={`${controlPrefix}.month.input`}
            blnDisabled={controlsDisabled}
            blnRequired
          />
          {mainFields.map(({ key, label }) => (
            <CheckboxMultiSelectFilter key={key} strLabel={label} strValue={filters[key]} lstOptions={options?.[key] ?? []}
              fnOnChange={(value) => setFilters((previous) => ({ ...previous, [key]: value }))}
              strControlId={`${controlPrefix}.${key}.input`} blnDisabled={controlsDisabled || !options} />
          ))}
          {(["from", "to"] as const).map((key) => (
            <TextField key={key} className="app-mui-text-field" size="small" type="date" fullWidth
              label={key === "from" ? "From Joining Date" : "To Joining Date"}
              InputLabelProps={{ shrink: true }}
              inputProps={{ "data-controlid": `${controlPrefix}.joining-${key}.input` }}
              value={filters[key]} disabled={controlsDisabled}
              error={monthError.includes("Joining")}
              onChange={(event) => {
                setMonthError("");
                setFilters((previous) => ({ ...previous, [key]: event.target.value }));
              }} />
          ))}
          <Box className={styles.searchActions} sx={{ justifyContent: "flex-end", gridColumn: { sm: "1 / -1", xl: "auto" } }}>
            <Button className={styles.secondaryButton} startIcon={<FilterListRoundedIcon />}
              aria-expanded={Boolean(anchor)} aria-haspopup="dialog" disabled={controlsDisabled}
              onClick={(event) => {
                setDraft({ designation: filters.designation, allocationEntity: filters.allocationEntity, employeeCategory: filters.employeeCategory, status: filters.status });
                setAnchor(event.currentTarget);
              }}>
              More filters{moreFilterCount ? ` (${moreFilterCount})` : ""}
            </Button>
            <Button type="submit" className={styles.primaryButton} startIcon={<SearchRoundedIcon />} disabled={controlsDisabled}>Search</Button>
            <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} disabled={controlsDisabled} onClick={() => {
              const reset = { ...emptyFilters, month: currentEffectiveMonth() };
              setFilters(reset);
              void runSearch(reset);
            }}>Clear</Button>
          </Box>
        </Box>
        {monthError && <Typography role="alert" color="error" variant="body2" sx={{ mt: 1 }}>{monthError}</Typography>}
      </Box>

      <Popover open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { role: "dialog", "aria-label": "More filters", sx: { mt: 1, width: 374, maxWidth: "calc(100vw - 24px)", borderRadius: "22px", p: 2.5 } } }}>
        <Typography fontWeight={700} sx={{ mb: 2 }}>More filters</Typography>
        <Box sx={{ display: "grid", gap: 1.5 }}>
          {moreFields.map(({ key, label }) => (
            <CheckboxMultiSelectFilter key={key} strLabel={label} strValue={draft[key]} lstOptions={options?.[key] ?? []}
              fnOnChange={(value) => setDraft((previous) => ({ ...previous, [key]: value }))}
              strControlId={`${controlPrefix}.more-filters.${key}.input`} blnDisabled={!options} />
          ))}
          <TextField className="app-mui-text-field" select size="small" fullWidth label="Employment Status" value={draft.status}
            onChange={(event) => setDraft((previous) => ({ ...previous, status: event.target.value }))}
            inputProps={{ "data-controlid": `${controlPrefix}.more-filters.status.input` }}>
            {statusOptions.map((status) => <MenuItem key={status} value={status}>{status}</MenuItem>)}
          </TextField>
        </Box>
        <Box sx={{ display: "flex", gap: 1, mt: 2 }}>
          <Button onClick={() => setDraft(emptyMoreFilters)} sx={{ mr: "auto" }}>Clear all</Button>
          <Button className={styles.secondaryButton} onClick={() => setAnchor(null)}>Cancel</Button>
          <Button className={styles.primaryButton} onClick={() => {
            setFilters((previous) => ({ ...previous, ...draft }));
            setAnchor(null);
          }}>Apply</Button>
        </Box>
      </Popover>

      <RegisterViewer
        title="Employee Salary Report" columns={columns} rows={rows} rowKey={(row) => row.intEmployeeID}
        groups={groups} frozenKeys={employeeSalaryFrozenKeys} defaultHiddenKeys={employeeSalaryDefaultHiddenKeys}
        periodLabel={periodLabel}
        loading={rightsLoading || optionsLoading || reportLoading} hasSearched={applied !== null} error={reportError}
        filtersChanged={filtersChanged}
        onRetry={() => { if (applied) void runSearch(applied); }}
        exports={canView && canExport && report ? [{
          label: "Excel (.xlsx)",
          run: async (view) => {
            await exportEmployeeReport(columns, view, {
              companyName: report.strCompanyName,
              generatedAt: generatedAt ?? new Date(),
              title: "Employee Salary Report",
              subtitle: periodLabel,
              identityKeys: employeeSalaryFrozenKeys,
              fileName: `employee-salary-report-${report.strMonth}.xlsx`,
            });
          },
        }] : []}
        exportsDisabled={filtersChanged}
        pageSizes={[25, 50, 100]} pageResetKey={report}
        totalLabel="Total"
        searchPrompt="Select an Effective Month and click Search to view employee salaries."
        emptyMessage="No employees have a salary assigned for the selected month and filters."
        controlPrefix={controlPrefix}
      />
    </Box>
  );
}
