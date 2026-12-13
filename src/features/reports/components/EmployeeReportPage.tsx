"use client";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Alert, Box, Button, Popover, TextField, Typography } from "@mui/material";
import { useEffect, useMemo, useState } from "react";

import { employeeService } from "@/features/employee/services/employeeService";
import type { EmployeeFormOptions, EmployeeListRecord, EmployeeLookupOption } from "@/features/employee/types";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { authApiService } from "@/services/auth/AuthApiService";
import { useReportFiltersChanged } from "../hooks/useReportFiltersChanged";
import { exportEmployeeReport } from "../utils/employeeReportExcel";
import { employeeGridSections, loadEmployeeGridRows, type EmployeeGridRow, type EmployeeGridSection } from "../utils/employeeReportGrid";
import CheckboxMultiSelectFilter from "./CheckboxMultiSelectFilter";
import RegisterViewer, { registerViewerZIndex, type RegisterViewerColumn } from "./RegisterViewer";
import { ReportBreadcrumbs } from "./ReportsHubBreadcrumb";

const reportModules = ["EMPLOYEE_REPORT", "REPORT_EMPLOYEE_REPORT"];
const employeeModules = ["EMPLOYEE", "EMPLOYEES", "MASTER_EMPLOYEE"];
const emptyMoreFilters = { designation: "", employmentType: "", status: "", worker: "" };
const emptyFilters = { employee: "", department: "", location: "", from: "", to: "", ...emptyMoreFilters };
type Filters = typeof emptyFilters;

const frozenKeys = ["strFullName", "strEmployeeCode"];
const columnFields: [keyof EmployeeListRecord, string, number][] = [
  ["strFullName", "Employee Name", 220],
  ["strEmployeeCode", "Employee Code", 140],
  ["strDepartmentName", "Department", 170],
  ["strLocationName", "Location", 155],
  ["dtDateOfJoining", "Date of Joining", 145],
  ["strDesignationName", "Designation", 170],
  ["strEmploymentTypeName", "Employment Type", 155],
  ["strEmploymentStatus", "Employment Status", 155],
  ["blnIsWorker", "Worker Classification", 175],
  ["strManagerName", "Reporting Manager", 180],
  ["strWorkEmail", "Work Email", 220],
  ["strMobileNumber", "Mobile Number", 150],
];
const identityGroup = "Employee Information";

function groupedColumns(sections: EmployeeGridSection[]): RegisterViewerColumn<EmployeeGridRow>[] {
  return [
    ...columnFields.map(([key, label, width]): RegisterViewerColumn<EmployeeGridRow> => ({
      strKey: key,
      strLabel: label,
      strGroup: frozenKeys.includes(key) ? identityGroup : employeeGridSections.employment.label,
      intScreenWidth: width,
      fnCell: ({ employee }) => key === "blnIsWorker" ? (employee.blnIsWorker ? "Worker" : "Non-worker") : employee[key] ?? "",
      fnSort: ({ employee }) => employee[key],
    })),
    ...sections.flatMap((sectionKey) => employeeGridSections[sectionKey].fields.map(([key, label]): RegisterViewerColumn<EmployeeGridRow> => ({
      strKey: `${sectionKey}.${key}`,
      strLabel: label,
      strGroup: employeeGridSections[sectionKey].label,
      intScreenWidth: 160,
      fnCell: ({ values }) => values[`${sectionKey}.${key}`] ?? "",
      fnSort: ({ values }) => values[`${sectionKey}.${key}`],
    }))),
  ];
}

const statusOptions = ["Active", "Inactive"].map((status) => ({ strLabel: status, strValue: status }));
const workerOptions = [{ strLabel: "Worker", strValue: "true" }, { strLabel: "Non-worker", strValue: "false" }];
const toOptions = (records: EmployeeLookupOption[] = []) =>
  records.map(({ intID, strLabel }) => ({ strValue: String(intID), strLabel }));

function selectedValues(value: string) {
  const selected = new Set(value.split(",").filter(Boolean));
  return (item: string | number | null | undefined, name?: string | null, lookup: EmployeeLookupOption[] = []) =>
    selected.size === 0 || (item === undefined && name
      ? lookup.some(({ intID, strLabel }) => selected.has(String(intID)) && strLabel === name)
      : selected.has(String(item)));
}

function searchEmployees(employees: EmployeeListRecord[], filters: Filters, options: EmployeeFormOptions) {
  const employee = selectedValues(filters.employee);
  const department = selectedValues(filters.department);
  const location = selectedValues(filters.location);
  const designation = selectedValues(filters.designation);
  const employmentType = selectedValues(filters.employmentType);
  const status = selectedValues(filters.status);
  const worker = selectedValues(filters.worker);
  return employees.filter((row) =>
    employee(row.intID) &&
    department(row.intDepartmentID, row.strDepartmentName, options.lstDepartments) &&
    location(row.intLocationID, row.strLocationName, options.lstLocations) &&
    designation(row.intDesignationID, row.strDesignationName, options.lstDesignations) &&
    employmentType(row.intEmploymentTypeID, row.strEmploymentTypeName, options.lstEmploymentTypes) &&
    status(row.strEmploymentStatus) && worker(String(row.blnIsWorker)) &&
    (!filters.from || row.dtDateOfJoining >= filters.from) &&
    (!filters.to || row.dtDateOfJoining <= filters.to)
  );
}

export default function EmployeeReportPage() {
  const reportRights = useModuleActionAccess(reportModules);
  const employeeRights = useModuleActionAccess(employeeModules);
  const rightsLoading = reportRights.blnLoading || employeeRights.blnLoading;
  const canView = (reportRights.canViewAny() || reportRights.canDoAny("list")) &&
    (employeeRights.canViewAny() || employeeRights.canDoAny("list"));
  const [filters, setFilters] = useState(emptyFilters);
  const [draft, setDraft] = useState(emptyMoreFilters);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [employees, setEmployees] = useState<EmployeeListRecord[]>([]);
  const [options, setOptions] = useState<EmployeeFormOptions | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [applied, setApplied] = useState<Filters | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [generatedAt, setGeneratedAt] = useState<Date | null>(null);
  const [dateError, setDateError] = useState("");
  const [gridAttempt, setGridAttempt] = useState(0);
  const canViewBank = !rightsLoading && employeeRights.canDoAny("view_bank_details");
  const canViewStatutory = !rightsLoading && employeeRights.canDoAny("view_statutory_details");
  const visibleSections = useMemo(() => (Object.keys(employeeGridSections) as EmployeeGridSection[])
    .filter((key) => (key !== "bank" || canViewBank) && (key !== "statutory" || canViewStatutory)), [canViewBank, canViewStatutory]);
  const filtersChanged = useReportFiltersChanged(filters, applied, applied !== null);
  const loading = rightsLoading || (canView && !options && !loadError);
  const moreFilterCount = Object.keys(emptyMoreFilters).filter((key) => filters[key as keyof typeof emptyMoreFilters]).length;

  useEffect(() => {
    if (rightsLoading || !canView) return;
    let active = true;
    authApiService.getCurrentUser()
      .then(({ Data }) => {
        if (active) setCompanyName(Data.objCompany?.strCompanyName.trim() ?? "");
      })
      .catch(() => {
        if (active) setCompanyName("");
      });
    Promise.all([employeeService.getEmployees(), employeeService.getFormOptions()])
      .then(([records, formOptions]) => {
        if (!active) return;
        setEmployees(records.filter((record) => !record.blnIsPartialSave));
        setOptions(formOptions);
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : "Unable to load employee report data.");
      });
    return () => { active = false; };
  }, [canView, rightsLoading, loadAttempt]);

  const matchingEmployees = useMemo(() => applied && options && canView && !rightsLoading
    ? searchEmployees(employees, applied, options) : [], [applied, options, canView, employees, rightsLoading]);
  const columns = useMemo(() => groupedColumns(visibleSections), [visibleSections]);
  const groups = useMemo(() => [identityGroup, ...visibleSections.map((key) => employeeGridSections[key].label)], [visibleSections]);
  const gridRequest = useMemo(() => ({ matchingEmployees, options, visibleSections, gridAttempt }),
    [matchingEmployees, options, visibleSections, gridAttempt]);
  const [gridResult, setGridResult] = useState<{
    request: typeof gridRequest;
    rows: EmployeeGridRow[];
    error: string;
  } | null>(null);
  const currentGrid = gridResult?.request === gridRequest ? gridResult : null;
  const gridLoading = matchingEmployees.length > 0 && !currentGrid;
  const gridError = currentGrid?.error ?? "";

  useEffect(() => {
    const { matchingEmployees, options, visibleSections } = gridRequest;
    if (!matchingEmployees.length || !options) return;
    const controller = new AbortController();
    loadEmployeeGridRows(matchingEmployees, options, visibleSections, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setGridResult({ request: gridRequest, rows, error: "" });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setGridResult({
          request: gridRequest, rows: [],
          error: error instanceof Error ? error.message : "Unable to load employee details.",
        });
      });
    return () => controller.abort();
  }, [gridRequest]);
  const searchDisabled = loading || !canView || !options;
  const mainFields = [
    { key: "employee", label: "Employee", options: employees.map((row) => ({
      strValue: String(row.intID), strLabel: `${row.strEmployeeCode} - ${row.strFullName}`,
    })) },
    { key: "department", label: "Department", options: toOptions(options?.lstDepartments) },
    { key: "location", label: "Location", options: toOptions(options?.lstLocations) },
  ] as const;
  const moreFields = [
    { key: "designation", label: "Designation", options: toOptions(options?.lstDesignations) },
    { key: "employmentType", label: "Employment Type", options: toOptions(options?.lstEmploymentTypes) },
    { key: "status", label: "Employment Status", options: statusOptions },
    { key: "worker", label: "Worker Classification", options: workerOptions },
  ] as const;

  return (
    <Box className={styles.page} sx={{ "&&": { position: "absolute", inset: 0, height: "auto", width: "auto", minHeight: 0, overflow: "hidden" } }}>
      <ReportBreadcrumbs sx={{ flexShrink: 0 }} />
      {!rightsLoading && !canView && <Alert severity="warning">Employee Report and Employee Master view access are required.</Alert>}
      <Box
        component="form"
        className={styles.controlsCard}
        sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}
        onSubmit={(event) => {
          event.preventDefault();
          if (searchDisabled) return;
          if (filters.from && filters.to && filters.from > filters.to) {
            setDateError("To Joining Date must be on or after From Joining Date.");
            return;
          }
          setDateError("");
          setApplied({ ...filters });
          setGeneratedAt(new Date());
        }}
      >
        <Box className={styles.reportSearchPanelRow} sx={{
          "&&": {
            display: "grid",
            gridTemplateColumns: {
              xs: "minmax(0, 1fr)",
              sm: "repeat(2, minmax(0, 1fr))",
              lg: "repeat(5, minmax(0, 1fr)) auto",
            },
            gap: 1,
          },
          "&& > div": { minWidth: 0 },
        }}>
          {mainFields.map(({ key, label, options: choices }) => (
            <CheckboxMultiSelectFilter key={key} strLabel={label} strValue={filters[key]} lstOptions={choices}
              fnOnChange={(value) => setFilters((previous) => ({ ...previous, [key]: value }))}
              strControlId={`reports.employee-report.${key}.input`} blnDisabled={searchDisabled}
              menuZIndex={key === "employee" ? registerViewerZIndex : undefined} />
          ))}
          {(["from", "to"] as const).map((key) => (
            <TextField key={key} className="app-mui-text-field" size="small" type="date" fullWidth
              label={key === "from" ? "From Joining Date" : "To Joining Date"}
              InputLabelProps={{ shrink: true }}
              value={filters[key]} disabled={searchDisabled} error={Boolean(dateError)}
              onChange={(event) => {
                setDateError("");
                setFilters((previous) => ({ ...previous, [key]: event.target.value }));
              }} />
          ))}
          <Box className={styles.searchActions} sx={{ gridColumn: { xs: "1 / -1", lg: "auto" }, flexWrap: "wrap" }}>
            <Button className={styles.secondaryButton} startIcon={<FilterListRoundedIcon />}
              aria-expanded={Boolean(anchor)} aria-haspopup="dialog" disabled={searchDisabled}
              onClick={(event) => {
                setDraft({ designation: filters.designation, employmentType: filters.employmentType, status: filters.status, worker: filters.worker });
                setAnchor(event.currentTarget);
              }}>
              More filters{moreFilterCount ? ` (${moreFilterCount})` : ""}
            </Button>
            <Button type="submit" className={styles.primaryButton} startIcon={<SearchRoundedIcon />} disabled={searchDisabled}>Generate</Button>
            <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} disabled={searchDisabled} onClick={() => {
              setFilters(emptyFilters);
              setApplied(null);
              setGeneratedAt(null);
              setDateError("");
            }}>Clear</Button>
          </Box>
        </Box>
        {dateError && <Typography role="alert" color="error" variant="body2" sx={{ mt: 1 }}>{dateError}</Typography>}
      </Box>

      <Popover open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { role: "dialog", "aria-label": "More filters", sx: { mt: 1, width: 374, maxWidth: "calc(100vw - 24px)", borderRadius: "22px", p: 2.5 } } }}>
        <Typography fontWeight={700} sx={{ mb: 2 }}>More filters</Typography>
        <Box sx={{ display: "grid", gap: 1.5 }}>
          {moreFields.map(({ key, label, options: choices }) => (
            <CheckboxMultiSelectFilter key={key} strLabel={label} strValue={draft[key]} lstOptions={choices}
              fnOnChange={(value) => setDraft((previous) => ({ ...previous, [key]: value }))}
              strControlId={`reports.employee-report.more-filters.${key}.input`} />
          ))}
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
        title="Employee Report" columns={columns} rows={currentGrid?.rows ?? []} rowKey={(row) => row.key}
        groups={groups} frozenKeys={frozenKeys}
        loading={loading || gridLoading} hasSearched={applied !== null} error={loadError || gridError} filtersChanged={filtersChanged}
        onRetry={() => {
          if (gridError) {
            setGridAttempt((previous) => previous + 1);
            return;
          }
          setLoadError("");
          setLoadAttempt((previous) => previous + 1);
        }}
        exports={canView && reportRights.canDoAny("export") && options ? [{
          label: "Excel (.xlsx)",
          run: async (view) => {
            const name = companyName || (await authApiService.getCurrentUser()).Data.objCompany?.strCompanyName?.trim() || "";
            await exportEmployeeReport(columns, view, { companyName: name, generatedAt: generatedAt ?? new Date() });
          },
        }] : []}
        exportsDisabled={filtersChanged}
        pageSizes={[25, 50, 100]} pageResetKey={gridRequest} showTotals={false}
        searchPrompt="Select filters and click Generate to view employees."
        emptyMessage="No employees match the selected filters."
        controlPrefix="reports.employee-report"
      />
    </Box>
  );
}
