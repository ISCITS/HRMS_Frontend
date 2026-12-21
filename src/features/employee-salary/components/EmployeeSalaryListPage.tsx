"use client";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import {
  Alert,
  Autocomplete,
  Box,
  Breadcrumbs,
  Button,
  InputAdornment,
  Link,
  MenuItem,
  Skeleton,
  TextField,
  Typography
} from "@mui/material";
import Snackbar from "@/components/shared/AppSnackbar";
import { useCallback, useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";

import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import ListFiltersChangedNotice from "@/Common/components/ListFiltersChangedNotice";
import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import { masterApiService } from "@/services/master/MasterApiService";
import { createListSearchReturnState } from "@/components/master/listSearchReturnState";
import styles from "@/components/master/MasterScreen.module.css";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { useEmployeeSalaryLabels } from "@/features/employee-salary/hooks/useEmployeeSalaryLabels";
import EmployeeSalaryImportDialog from "@/features/employee-salary/components/EmployeeSalaryImportDialog";
import { employeeSalaryService } from "@/features/employee-salary/services/employeeSalaryService";
import { employeeSalaryImportService, type SalaryImportStatus } from "@/features/employee-salary/services/employeeSalaryImportService";
import type { EmployeeSalaryListRecord } from "@/features/employee-salary/types";

type SearchForm = {
  strName: string;
  strCode: string;
  strStatus: "All" | "Assigned" | "Unassigned";
  /** Entity id as text, "" for all, or strNoEntityValue for employees with no entity. */
  strEntity: string;
};

type EmployeeNameOption = { strEmployeeCode: string; strEmployeeName: string };

const strNoEntityValue = "__NONE__";

type ToastState = {
  blnOpen: boolean;
  strMessage: string;
  strSeverity: "success" | "error";
};

function formatCurrency(decValue: number | null) {
  if (decValue === null) {
    return "-";
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(decValue);
}

function formatDate(strDate: string | null) {
  if (!strDate) {
    return "-";
  }
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(strDate));
}

const dicEmptySearch: SearchForm = { strName: "", strCode: "", strStatus: "All", strEntity: "" };
const lstEmployeeSalaryModuleCodes = ["EMPLOYEE_SALARY", "EMPLOYEE-SALARY", "EMPLOYEE_SALARIES"];
const intEmployeeSalarySkeletonRows = 8;

function EmployeeSalaryGridSkeleton() {
  return (
    <Box
      data-controlid="employee-salary.list.skeleton"
      sx={{
        border: "1px solid #e8eef5",
        borderRadius: "8px",
        overflow: "hidden",
        backgroundColor: "#fff",
      }}
    >
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2, px: 1.75, py: 1.25, flexWrap: "wrap" }}>
        <Skeleton variant="rounded" width={156} height={36} />
        <Box sx={{ display: "flex", gap: 1.25, alignItems: "center", flexWrap: "wrap" }}>
          <Skeleton variant="rounded" width={64} height={36} />
          <Skeleton variant="text" width={72} height={24} />
          <Skeleton variant="rounded" width={116} height={32} />
        </Box>
      </Box>
      <Box sx={{ minWidth: 980 }}>
        <Box sx={{ display: "grid", gridTemplateColumns: "1.35fr 0.9fr 1.35fr 0.9fr 0.9fr 0.95fr 0.85fr", bgcolor: "#edf3f9", borderTop: "1px solid #e8eef5", borderBottom: "1px solid #d9e3ee" }}>
          {Array.from({ length: 7 }).map((_, intColumn) => (
            <Box key={intColumn} sx={{ px: 2, py: 1 }}>
              <Skeleton variant="text" width={intColumn === 6 ? 82 : 116} height={22} />
            </Box>
          ))}
        </Box>
        {Array.from({ length: intEmployeeSalarySkeletonRows }).map((_, intIndex) => (
          <Box
            key={intIndex}
            sx={{
              display: "grid",
              gridTemplateColumns: "1.35fr 0.9fr 1.35fr 0.9fr 0.9fr 0.95fr 0.85fr",
              borderBottom: "1px solid #edf1f6",
              minHeight: 40,
              alignItems: "center",
            }}
          >
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="text" width={`${62 + (intIndex % 3) * 8}%`} height={20} /></Box>
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="text" width="58%" height={20} /></Box>
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="text" width={`${56 + (intIndex % 2) * 12}%`} height={20} /></Box>
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="text" width="52%" height={20} /></Box>
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="text" width="48%" height={20} /></Box>
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="text" width="54%" height={20} /></Box>
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="rounded" width={82} height={22} /></Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

const objSearchOnReturn = createListSearchReturnState<{
  lstRows: EmployeeSalaryListRecord[];
  dicSearch: SearchForm;
  dicAppliedSearch: SearchForm;
}>();

export default function EmployeeSalaryListPage() {
  const objRouter = useRouter();
  const { t } = useEmployeeSalaryLabels();
  const { blnLoading: blnRightsLoading, strError: strRightsError, canDoAny, canViewAny, isReadOnly } = useModuleActionAccess(lstEmployeeSalaryModuleCodes);
  const [lstEmployeeSalaries, setLstEmployeeSalaries] = useState<EmployeeSalaryListRecord[]>([]);
  const [blnLoading, setBlnLoading] = useState(false);
  const [dicSearch, setDicSearch] = useState<SearchForm>(dicEmptySearch);
  const [objAppliedSearch, setDicAppliedSearch] = useState<SearchForm | null>(null);
  const dicAppliedSearch = objAppliedSearch ?? dicEmptySearch;
  const [objToast, setObjToast] = useState<ToastState>({ blnOpen: false, strMessage: "", strSeverity: "success" });
  const [objImportStatus, setObjImportStatus] = useState<SalaryImportStatus | null>(null);
  const [blnImportOpen, setBlnImportOpen] = useState(false);

  const blnCanView = canViewAny() || canDoAny("list");
  const blnCanExport = canDoAny("export");
  const blnCanEdit = canDoAny("edit");
  const blnCanAdd = canDoAny("add");
  const blnCanSave = canDoAny("save");
  const blnCanMutate = blnCanAdd || blnCanEdit || blnCanSave;
  const blnReadOnly = isReadOnly() || (blnCanView && !blnCanMutate);

  const showToast = useCallback((strMessage: string, strSeverity: ToastState["strSeverity"] = "success") => {
    setObjToast({ blnOpen: true, strMessage, strSeverity });
  }, []);

  function closeToast() {
    setObjToast((objPrevious) => ({ ...objPrevious, blnOpen: false }));
  }

  function applySearch() {
    if (blnLoading) return;
    void loadEmployeeSalaries(dicSearch);
  }

  function handleSearchInputKeyDown(objEvent: KeyboardEvent<HTMLInputElement>) {
    // In the Employee Name type-ahead, Enter on a highlighted suggestion picks it instead of searching.
    if (objEvent.key === "Enter" && objEvent.currentTarget.getAttribute("aria-activedescendant")) return;
    if (objEvent.key === "Enter") {
      objEvent.preventDefault();
      applySearch();
    }
  }

  const loadEmployeeSalaries = useCallback(async (dicNextSearch?: SearchForm) => {
    if (blnRightsLoading || (!dicNextSearch && !objAppliedSearch)) return;

    if (!blnCanView) {
      setLstEmployeeSalaries([]);
      setBlnLoading(false);
      return;
    }
    setBlnLoading(true);
    try {
      // CTC Annual / Gross Monthly arrive pre-computed by the list API with the same rules as
      // the detail summary card, so no per-row detail request is needed.
      setLstEmployeeSalaries(await employeeSalaryService.getEmployeeSalaries());
      if (dicNextSearch) setDicAppliedSearch(dicNextSearch);
    } catch (objError) {
      showToast(objError instanceof Error ? objError.message : "Unable to load employee salary records.", "error");
    } finally {
      setBlnLoading(false);
    }
  }, [blnCanView, blnRightsLoading, objAppliedSearch, showToast]);

  useEffect(() => {
    if (blnRightsLoading || !blnCanView) return;

    const objSavedSearch = objSearchOnReturn.take();
    if (!objSavedSearch) return;

    setLstEmployeeSalaries(objSavedSearch.lstRows);
    setDicSearch(objSavedSearch.dicSearch);
    setDicAppliedSearch(objSavedSearch.dicAppliedSearch);
    void loadEmployeeSalaries(objSavedSearch.dicAppliedSearch);
  }, [blnCanView, blnRightsLoading, loadEmployeeSalaries]);

  const openEmployee = useCallback((strEmployeeRecordUUID: string) => {
    if (objAppliedSearch) {
      objSearchOnReturn.save({ lstRows: lstEmployeeSalaries, dicSearch, dicAppliedSearch: objAppliedSearch });
    }
    objRouter.push(`/employee-salary/${strEmployeeRecordUUID}`);
  }, [dicSearch, lstEmployeeSalaries, objAppliedSearch, objRouter]);

  async function loadImportStatus() {
    try {
      setObjImportStatus(await employeeSalaryImportService.getStatus());
    } catch {
      // Import is optional per tenant: without a status the button simply stays hidden.
      setObjImportStatus(null);
    }
  }

  useEffect(() => {
    if (blnRightsLoading || !blnCanMutate) {
      return;
    }
    loadImportStatus().catch(() => undefined);
  }, [blnRightsLoading, blnCanMutate]);

  // Entity dropdown + Employee Name suggestions. The list is search-first, so these come from
  // their own endpoint rather than the loaded rows.
  const [lstEntityOptions, setLstEntityOptions] = useState<Array<{ intID: string; strLabel: string }>>([]);
  const [lstEmployeeNameOptions, setLstEmployeeNameOptions] = useState<EmployeeNameOption[]>([]);
  useEffect(() => {
    if (blnRightsLoading || !blnCanView) return;
    let blnActive = true;
    masterApiService.getEmployeeSalaryListFilterOptions()
      .then(({ Data }) => {
        if (!blnActive) return;
        setLstEntityOptions([
          ...(Data?.lstEntities ?? []).map((dicEntity) => ({ intID: String(dicEntity.intID), strLabel: dicEntity.strLabel })),
          { intID: strNoEntityValue, strLabel: t("employee_salary_entity_not_assigned", "Not Assigned") },
        ]);
        setLstEmployeeNameOptions(Data?.lstEmployees ?? []);
      })
      .catch(() => {
        if (!blnActive) return;
        setLstEntityOptions([]);
        setLstEmployeeNameOptions([]);
      });
    return () => { blnActive = false; };
  }, [blnCanView, blnRightsLoading, t]);

  const lstFilteredRows = useMemo(() => {
    return lstEmployeeSalaries.filter((dicRow) => {
      const blnNameMatch = !dicAppliedSearch.strName || dicRow.strEmployeeName.toLowerCase().includes(dicAppliedSearch.strName.toLowerCase());
      const blnCodeMatch = !dicAppliedSearch.strCode || dicRow.strEmployeeCode.toLowerCase().includes(dicAppliedSearch.strCode.toLowerCase());
      const blnStatusMatch = dicAppliedSearch.strStatus === "All" || dicRow.strSalaryStatus === dicAppliedSearch.strStatus;
      const strEntityFilter = dicAppliedSearch.strEntity ?? "";
      const blnEntityMatch = !strEntityFilter
        || (strEntityFilter === strNoEntityValue ? !dicRow.intAllocationEntityID : String(dicRow.intAllocationEntityID ?? "") === strEntityFilter);
      return blnNameMatch && blnCodeMatch && blnStatusMatch && blnEntityMatch;
    });
  }, [dicAppliedSearch, lstEmployeeSalaries]);

  const lstTableRows = useMemo(
    () =>
      lstFilteredRows.map((dicRow) => ({
        id: dicRow.intEmployeeID,
        strEmployeeRecordUUID: dicRow.strEmployeeRecordUUID,
        strEmployeeCode: dicRow.strEmployeeCode,
        strEmployeeNameSort: dicRow.strEmployeeName,
        strEmployeeName: (
          <Link
            className="app-master-first-column-link"
            component="button"
            type="button"
            underline="none"
            data-controlid="employee-salary.list.row.name.link"
            data-row-key={String(dicRow.intEmployeeID)}
            onClick={() => openEmployee(dicRow.strEmployeeRecordUUID)}
          >
            {dicRow.strEmployeeName}
          </Link>
        ),
        strSalaryStatus: (
          <span data-controlid="employee-salary.list.row.status.pill" data-row-key={String(dicRow.intEmployeeID)} className={`app-master-status-pill ${dicRow.strSalaryStatus === "Assigned" ? "app-master-status-active" : "app-master-status-inactive"}`}>
            {dicRow.strSalaryStatus === "Assigned"
              ? t("employee_salary_status_assigned", "Assigned")
              : t("employee_salary_status_unassigned", "Unassigned")}
          </span>
        ),
        strSalaryStatusSort: dicRow.strSalaryStatus === "Assigned"
          ? t("employee_salary_status_assigned", "Assigned")
          : t("employee_salary_status_unassigned", "Unassigned"),
        strEntity: dicRow.strAllocationEntityName || "-",
        strAssignedStructure: dicRow.strStructureName ?? t("employee_salary_not_assigned", "Not assigned"),
        dtEffectiveFrom: formatDate(dicRow.dtEffectiveFrom),
        strEffectiveFromSort: dicRow.dtEffectiveFrom ?? "",
        decCtcAnnual: formatCurrency(dicRow.decCtcAnnual),
        decCtcAnnualSort: dicRow.decCtcAnnual ?? Number.NEGATIVE_INFINITY,
        decGrossMonthly: formatCurrency(dicRow.decGrossMonthly),
        decGrossMonthlySort: dicRow.decGrossMonthly ?? Number.NEGATIVE_INFINITY
      })),
    [lstFilteredRows, openEmployee, t]
  );

  const lstTableColumns = useMemo<CommonTableColumn<(typeof lstTableRows)[number]>[]>(
    () => [
      { field: "strEmployeeName", headerName: t("employee_salary_employee_name", "Employee Name"), width: 210, sortAccessor: (dicRow) => String(dicRow.strEmployeeNameSort) },
      { field: "strEmployeeCode", headerName: t("employee_salary_employee_code", "Employee Code"), width: 150 },
      { field: "strEntity", headerName: t("employee_salary_entity", "Entity"), width: 140 },
      { field: "strAssignedStructure", headerName: t("employee_salary_assigned_structure", "Assigned Structure") },
      { field: "dtEffectiveFrom", headerName: t("employee_salary_effective_from", "Effective From"), sortAccessor: (dicRow) => dicRow.strEffectiveFromSort },
      { field: "decCtcAnnual", headerName: t("employee_salary_ctc_annual", "CTC Annual"), align: "right", sortAccessor: (dicRow) => dicRow.decCtcAnnualSort },
      { field: "decGrossMonthly", headerName: t("employee_salary_gross_monthly", "Gross Monthly"), align: "right", sortAccessor: (dicRow) => dicRow.decGrossMonthlySort },
      { field: "strSalaryStatus", headerName: t("employee_salary_salary_status", "Salary Status"), filterable: false, width: 150, sortAccessor: (dicRow) => dicRow.strSalaryStatusSort }
    ],
    [t]
  );

  return (
    <Box className={styles.page}>
      <Breadcrumbs className="app-breadcrumbs" aria-label="breadcrumb" separator={<NavigateNextRoundedIcon sx={{ fontSize: 16 }} />}>
        <Typography sx={{ fontSize: "inherit", color: "text.secondary" }}>{t("breadcrumb_salary", "Salary")}</Typography>
        <Typography component="h1" className="app-breadcrumb-heading" aria-current="page">{t("breadcrumb_employee_salary", "Employee Salary")}</Typography>
      </Breadcrumbs>

      <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
        {strRightsError ? <Typography sx={{ mt: 1, color: "#b45309", fontSize: "0.85rem" }}>{strRightsError}</Typography> : null}
        {!blnRightsLoading && blnCanView && blnReadOnly ? (
          <Typography sx={{ mt: 1, color: "#1d4ed8", fontSize: "0.85rem", fontWeight: 700 }}>
            {t("employee_salary_read_only_mode", "You have view-only access for Employee Salary.")}
          </Typography>
        ) : null}

        <Box
          className={styles.searchRow}
          aria-busy={blnLoading || blnRightsLoading}
          sx={{
            alignItems: "center",
            "& .MuiButton-root": { alignSelf: "center" },
            "&&": { gridTemplateColumns: { md: "minmax(220px, 1.2fr) minmax(180px, 1fr) minmax(170px, 0.9fr) minmax(150px, 0.7fr) auto auto" } },
          }}
        >
          {/* Type-ahead: type any part of a name, or pick an employee from the suggestions. */}
          <Autocomplete<EmployeeNameOption, false, false, true>
            freeSolo
            options={lstEmployeeNameOptions}
            inputValue={dicSearch.strName}
            onInputChange={(_objEvent, strValue, strReason) => {
              if (strReason === "reset" && !strValue && dicSearch.strName) return;
              setDicSearch((dicPrev) => ({ ...dicPrev, strName: strValue }));
            }}
            getOptionLabel={(objOption) => (typeof objOption === "string" ? objOption : objOption.strEmployeeName)}
            filterOptions={(lstOptions, { inputValue }) => {
              const strNeedle = inputValue.trim().toLowerCase();
              if (!strNeedle) return lstOptions.slice(0, 50);
              return lstOptions
                .filter((objOption) => objOption.strEmployeeName.toLowerCase().includes(strNeedle) || objOption.strEmployeeCode.toLowerCase().includes(strNeedle))
                .slice(0, 50);
            }}
            renderOption={(objProps, objOption) => {
              const { key, ...objRest } = objProps as typeof objProps & { key?: string };
              return (
                <li key={key ?? objOption.strEmployeeCode} {...objRest}>
                  {`${objOption.strEmployeeCode} - ${objOption.strEmployeeName}`}
                </li>
              );
            }}
            disabled={blnLoading || blnRightsLoading}
            fullWidth
            size="small"
            renderInput={(objParams) => (
              <TextField
                {...objParams}
                className="app-mui-text-field"
                data-controlid="employee-salary.list.search-name.input"
                inputProps={{ ...objParams.inputProps, "data-controlid": "employee-salary.list.search-name.input" }}
                label={t("employee_salary_employee_name", "Employee Name")}
                onKeyDown={handleSearchInputKeyDown}
                placeholder={t("employee_salary_search_employee_name", "Search employee name")}
                size="small"
                InputProps={{
                  ...objParams.InputProps,
                  startAdornment: (
                    <>
                      <InputAdornment position="start"><SearchRoundedIcon sx={{ fontSize: 18, color: "#94a3b8" }} /></InputAdornment>
                      {objParams.InputProps.startAdornment}
                    </>
                  ),
                }}
              />
            )}
          />

          <TextField
            className="app-mui-text-field"
            data-controlid="employee-salary.list.search-code.input"
            inputProps={{ "data-controlid": "employee-salary.list.search-code.input" }}
            label={t("employee_salary_employee_code", "Employee Code")}
            value={dicSearch.strCode}
            onChange={(objEvent) => setDicSearch((dicPrev) => ({ ...dicPrev, strCode: objEvent.target.value.toUpperCase() }))}
            onKeyDown={handleSearchInputKeyDown}
            placeholder={t("employee_salary_search_employee_code", "Search employee code")}
            size="small"
            disabled={blnLoading || blnRightsLoading}
            fullWidth
          />

          <CommonSearchableSelect
            className="app-mui-text-field"
            controlId="employee-salary.list.search-entity.select"
            label={t("employee_salary_entity", "Entity")}
            value={dicSearch.strEntity ?? ""}
            options={lstEntityOptions}
            onChange={(strValue) => setDicSearch((dicPrev) => ({ ...dicPrev, strEntity: String(strValue) }))}
            placeholder={t("all", "All")}
            size="small"
            disabled={blnLoading || blnRightsLoading}
            fullWidth
          />

          <TextField
            className="app-mui-text-field"
            data-controlid="employee-salary.list.search-status.select"
            inputProps={{ "data-controlid": "employee-salary.list.search-status.select" }}
            select
            label={t("employee_salary_salary_status", "Salary Status")}
            value={dicSearch.strStatus}
            onChange={(objEvent) => setDicSearch((dicPrev) => ({ ...dicPrev, strStatus: objEvent.target.value as SearchForm["strStatus"] }))}
            size="small"
            disabled={blnLoading || blnRightsLoading}
            fullWidth
          >
            <MenuItem data-controlid="employee-salary.list.search-status.all.option" value="All">{t("employee_salary_status_filter", "Salary Status")}</MenuItem>
            <MenuItem data-controlid="employee-salary.list.search-status.assigned.option" value="Assigned">{t("employee_salary_status_assigned", "Assigned")}</MenuItem>
            <MenuItem data-controlid="employee-salary.list.search-status.unassigned.option" value="Unassigned">{t("employee_salary_status_unassigned", "Unassigned")}</MenuItem>
          </TextField>
          <Box className={styles.searchActions}>
            <Button
              data-controlid="employee-salary.list.search.button"
              className={styles.primaryButton}
              size="small"
              startIcon={<SearchRoundedIcon />}
              onClick={applySearch}
              disabled={blnLoading || blnRightsLoading}
            >
              {t("employee_salary_search_button", "Search")}
            </Button>
          </Box>
          <Box className={styles.searchActions}>
            <Button
              data-controlid="employee-salary.list.clear.button"
              className={styles.secondaryButton}
              size="small"
              startIcon={<ClearRoundedIcon />}
              onClick={() => {
                setDicSearch(dicEmptySearch);
                setDicAppliedSearch(null);
                setLstEmployeeSalaries([]);
              }}
              disabled={blnLoading || blnRightsLoading}
            >
              {t("employee_salary_clear_button", "Clear")}
            </Button>
          </Box>
        </Box>
      </Box>

      <Box className={styles.tableCard} sx={{ position: "relative", p: "0 !important", borderRadius: "10px !important", boxShadow: "none" }}>
        {blnLoading || blnRightsLoading ? (
          <EmployeeSalaryGridSkeleton />
        ) : !blnCanView ? (
          <Box className={styles.emptyState}>
            <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>
              {t("employee_salary_access_denied", "Employee salary access is not available for your user group.")}
            </Typography>
            <Typography sx={{ mt: 1, color: "#64748b" }}>
              {t("employee_salary_access_denied_help", "Contact your administrator if you need employee salary visibility.")}
            </Typography>
          </Box>
        ) : (
          <CommonTable toolbarNotice={<ListFiltersChangedNotice blnInline objDraft={dicSearch} objApplied={dicAppliedSearch} blnHasResult={objAppliedSearch !== null} strControlId="employee-salary.list.filters-changed.notice" />}
            columns={lstTableColumns}
            rows={lstTableRows}
            rowIdField="id"
            exportFileName="employee_salary"
            showExportOptions={blnCanExport}
            showPaginationSummary
            emptyMessage={objAppliedSearch ? t("employee_salary_no_records_found", "No employee salary records found.") : t("list_search_prompt", "Select Search to show records.")}
            toolbarLeft={(
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
                {blnCanMutate ? (
                  <Button
                    data-controlid="employee-salary.list.open-employee.button"
                    className={styles.primaryButton}
                    startIcon={<AddRoundedIcon />}
                    disabled={lstFilteredRows.length === 0}
                    onClick={() => {
                      const dicFirstUnassigned = lstFilteredRows.find((dicRow) => dicRow.strSalaryStatus === "Unassigned") ?? lstFilteredRows[0];
                      if (dicFirstUnassigned) {
                        openEmployee(dicFirstUnassigned.strEmployeeRecordUUID);
                      }
                    }}
                  >
                    {t("employee_salary_open_employee", "Open Employee")}
                  </Button>
                ) : null}
                {blnCanMutate && objImportStatus?.blnEnabled ? (
                  <Button
                    data-controlid="employee-salary.list.import.button"
                    className={styles.secondaryButton}
                    startIcon={<UploadFileRoundedIcon />}
                    onClick={() => setBlnImportOpen(true)}
                  >
                    {t("employee_salary_import_button", "Import Salary")}
                  </Button>
                ) : null}
              </Box>
            )}
            testIdPrefix="employee-salary.list"
            onRowClick={(dicRow) => {
              if (!blnCanView) return;
              openEmployee(dicRow.strEmployeeRecordUUID);
            }}
            minTableWidth={980}
            hideRowClickHint
            getRowSx={() => ({
              "&.MuiTableRow-hover:hover": { backgroundColor: "#f8fbff" },
              "&.MuiTableRow-hover:hover td:nth-of-type(1) .MuiLink-root": { textDecoration: "underline" },
            })}
            sx={{ p: 0, boxShadow: "none", background: "transparent" }}
          />
        )}
      </Box>

      {blnImportOpen ? (
        <EmployeeSalaryImportDialog
          blnOpen={blnImportOpen}
          objStatus={objImportStatus}
          t={t}
          onClose={() => setBlnImportOpen(false)}
          onImported={(strMessage) => {
            setBlnImportOpen(false);
            showToast(strMessage);
            loadEmployeeSalaries().catch(() => undefined);
            loadImportStatus().catch(() => undefined);
          }}
        />
      ) : null}

      <Snackbar open={objToast.blnOpen} autoHideDuration={3500} onClose={closeToast} anchorOrigin={{ vertical: "top", horizontal: "right" }}>
        <Alert onClose={closeToast} severity={objToast.strSeverity} variant="filled" sx={{ width: "100%" }}>
          {objToast.strMessage}
        </Alert>
      </Snackbar>
    </Box>
  );
}
