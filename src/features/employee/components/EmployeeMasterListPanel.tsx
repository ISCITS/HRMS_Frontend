"use client";

import ListFiltersChangedNotice from "@/Common/components/ListFiltersChangedNotice";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import MoreHorizRoundedIcon from "@mui/icons-material/MoreHorizRounded";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import ViewColumnRoundedIcon from "@mui/icons-material/ViewColumnRounded";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import EmployeeImportDialog from "@/features/employee/components/EmployeeImportDialog";
import { Alert, Box, Breadcrumbs, Button, Checkbox, Drawer, IconButton, InputAdornment, Link, Menu, MenuItem, Popover, Skeleton, TextField, Typography } from "@mui/material";
import Snackbar from "@/components/shared/AppSnackbar";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";

import AlertDialog from "@/Common/components/AlertDialog";
import { useDropUnfilteredListState, usePersistedListState } from "@/Common/utils/listState";
import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import styles from "@/components/master/MasterScreen.module.css";
import dicConstant from "@/constants/Constant.json";
import { takeSavedEmployee } from "@/features/employee/employeeSaveReturn";
import { useEmployeeLabels } from "@/features/employee/hooks/useEmployeeLabels";
import { useActionRights } from "@/features/security/hooks/useActionRights";
import { employeeService } from "@/features/employee/services/employeeService";
import type { EmployeeListRecord, EmployeeStatus } from "@/features/employee/types";
import { authHelpers } from "@/lib/auth";
import { masterApiService } from "@/services/master/MasterApiService";

type SearchForm = {
  name: string;
  department: string;
  /** Entity id as text, "All", or strNoEntityValue for employees with no entity. */
  entity: string;
  designation: string;
  status: "All" | EmployeeStatus;
};

const strNoEntityValue = "__NONE__";

const dicEmptySearch: SearchForm = {
  name: "",
  department: "All",
  entity: "All",
  designation: "All",
  status: "All",
};
const intEmployeeSkeletonRows = 8;

// Keep the loaded rows in memory when opening an employee form. The filters themselves are kept in
// the shared list state (sessionStorage), so a side-menu click resets them.
let objEmployeeSearchOnReturn: {
  strSessionToken: string;
  intCompanyID: ReturnType<typeof authHelpers.getCompanyID>;
  lstEmployees: EmployeeListRecord[];
  intPinnedEmployeeID: number | null;
} | null = null;

type EmployeeTableRow = {
  id: string;
  details: ReactNode;
  employeeCode: string;
  fullName: ReactNode;
  fullNameSortValue: string;
  workEmail: string;
  mobileNumber: string;
  department: string;
  entity: string;
  designation: string;
  joiningDate: string;
  joiningDateSortValue: number;
  workerType: string;
  partialSave: ReactNode;
  partialSaveSortValue: number;
  status: ReactNode;
  statusSortValue: string;
};

function formatDisplayDate(strDate: string | null): string {
  if (!strDate) {
    return "-";
  }
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(strDate));
}

function getWorkerTypeLabel(blnIsWorker: boolean, t: (strKey: string, strFallback?: string) => string) {
  return blnIsWorker
    ? t("field_worker", "Worker")
    : t("field_non_worker", "Non Worker");
}

function getPartialSaveLabel(blnIsPartialSave: boolean, t: (strKey: string, strFallback?: string) => string) {
  return blnIsPartialSave ? t("profile_status_pending", "Pending") : t("profile_status_verified", "Verified");
}

function EmployeeGridSkeleton() {
  return (
    <Box
      data-control-id="employee.master-list.skeleton"
      sx={{
        border: "1px solid #e8eef5",
        borderRadius: "8px",
        overflow: "hidden",
        backgroundColor: "#fff",
      }}
    >
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2, px: 1.75, py: 1.25, flexWrap: "wrap" }}>
        <Skeleton variant="rounded" width={142} height={36} />
        <Box sx={{ display: "flex", gap: 1.25, alignItems: "center", flexWrap: "wrap" }}>
          <Skeleton variant="rounded" width={64} height={36} />
          <Skeleton variant="text" width={72} height={24} />
          <Skeleton variant="rounded" width={116} height={32} />
        </Box>
      </Box>
      <Box sx={{ minWidth: 980 }}>
        <Box sx={{ display: "grid", gridTemplateColumns: "1.25fr .8fr .9fr .9fr .8fr .8fr .8fr .7fr .45fr", bgcolor: "#edf3f9", borderTop: "1px solid #e8eef5", borderBottom: "1px solid #d9e3ee" }}>
          {Array.from({ length: 9 }).map((_, intColumn) => (
            <Box key={intColumn} sx={{ px: 2, py: 1 }}>
              <Skeleton variant="text" width={intColumn === 8 ? 34 : 104} height={22} />
            </Box>
          ))}
        </Box>
        {Array.from({ length: intEmployeeSkeletonRows }).map((_, intIndex) => (
          <Box
            key={intIndex}
            sx={{
              display: "grid",
              gridTemplateColumns: "1.25fr .8fr .9fr .9fr .8fr .8fr .8fr .7fr .45fr",
              borderBottom: "1px solid #edf1f6",
              minHeight: 40,
              alignItems: "center",
            }}
          >
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="text" width={`${60 + (intIndex % 3) * 8}%`} height={20} /></Box>
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="text" width="58%" height={20} /></Box>
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="text" width={`${50 + (intIndex % 2) * 12}%`} height={20} /></Box>
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="text" width={`${46 + (intIndex % 3) * 9}%`} height={20} /></Box>
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="text" width="66%" height={20} /></Box>
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="text" width="54%" height={20} /></Box>
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="rounded" width={72} height={22} /></Box>
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="rounded" width={68} height={22} /></Box>
            <Box sx={{ px: 2, py: 0.75 }}><Skeleton variant="circular" width={24} height={24} /></Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function formatEmployeeName(dicEmployee: EmployeeListRecord): string {
  const strTitle = dicEmployee.strTitle?.trim();
  const strFullName = dicEmployee.strFullName.trim();
  // Older records can include a title in the name even when the title field is blank.
  const lstTitlePatterns = ["Mr", "Ms", "Mrs", "Miss", "Dr"];
  const strTitleWithoutPeriod = strTitle?.replace(/\.+$/, "");
  if (strTitleWithoutPeriod) {
    lstTitlePatterns.push(strTitleWithoutPeriod.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  }

  const objTitlePrefix = new RegExp(`^(?:(?:${lstTitlePatterns.join("|")})(?:\\.+\\s*|\\s+|$))+`, "i");
  const strName = strFullName.replace(objTitlePrefix, "");
  return [strTitle, strName].filter(Boolean).join(" ");
}

export default function EmployeeMasterListPanel() {
  const [blnImportOpen, setBlnImportOpen] = useState(false);
  const objRouter = useRouter();
  const { strLabelError, t } = useEmployeeLabels();
  const { blnLoading: blnRightsLoading, strError: strRightsError, canDo, canViewModule, isReadOnlyModule } = useActionRights();
  const [lstEmployees, setLstEmployees] = useState<EmployeeListRecord[]>([]);
  const [lstDepartmentNames, setLstDepartmentNames] = useState<string[]>([]);
  const [lstEntityOptions, setLstEntityOptions] = useState<Array<{ intID: string; strLabel: string }>>([]);
  // A search with no filter selected is not kept: the grid opens blank again (see listState.ts).
  useDropUnfilteredListState("employee-master.searchApplied", dicEmptySearch, ["employee-master.searchDraft", "employee-master.hasSearched"]);
  const [dicSearchDraft, setDicSearchDraft] = usePersistedListState<SearchForm>("employee-master.searchDraft", dicEmptySearch);
  const [dicSearchApplied, setDicSearchApplied] = usePersistedListState<SearchForm>("employee-master.searchApplied", dicEmptySearch);
  const [blnHasSearched, setBlnHasSearched] = usePersistedListState("employee-master.hasSearched", false);
  // Search state as it was restored on mount; rows must be reloaded when it was a searched grid.
  const blnInitialHasSearchedRef = useRef(blnHasSearched);
  const blnMountHandledRef = useRef(false);
  const blnReloadOnReturnRef = useRef(false);
  const [blnReloadOnReturn, setBlnReloadOnReturn] = useState(false);
  const [intPinnedEmployeeID, setIntPinnedEmployeeID] = useState<number | null>(null);
  const [objSavedEmployee, setObjSavedEmployee] = useState<ReturnType<typeof takeSavedEmployee>>(null);
  const [strSaveSuccess, setStrSaveSuccess] = useState("");
  const [objMoreFiltersAnchor, setObjMoreFiltersAnchor] = useState<HTMLElement | null>(null);
  const [objColumnsAnchor, setObjColumnsAnchor] = useState<HTMLElement | null>(null);
  const [lstExtraColumns, setLstExtraColumns] = useState<string[]>([]);
  const [dicDrawerEmployee, setDicDrawerEmployee] = useState<EmployeeListRecord | null>(null);
  const [blnLoading, setBlnLoading] = useState(false);
  const [objAlertDialog, setObjAlertDialog] = useState({
    blnOpen: false,
    strMessage: "",
    strSeverity: "success" as "success" | "error",
  });
  const blnSearchPanelFrozen = blnLoading || blnRightsLoading || Boolean(objSavedEmployee);

  useEffect(() => {
    if (blnMountHandledRef.current) return;
    blnMountHandledRef.current = true;

    const objSaved = takeSavedEmployee();
    if (objSaved) {
      setObjSavedEmployee(objSaved);
      setStrSaveSuccess(objSaved.strMessage);
    }

    const objSavedSearch = objEmployeeSearchOnReturn;
    objEmployeeSearchOnReturn = null;
    // Filters were reset (side menu) or never searched: nothing to bring back.
    if (!blnInitialHasSearchedRef.current) return;

    if (objSavedSearch &&
        objSavedSearch.strSessionToken === authHelpers.getAccessToken() &&
        objSavedSearch.intCompanyID === authHelpers.getCompanyID()) {
      setLstEmployees(objSavedSearch.lstEmployees);
      setIntPinnedEmployeeID(objSavedSearch.intPinnedEmployeeID);
      return;
    }

    // Rows are not in memory (for example after a page reload): load them again for the restored search.
    blnReloadOnReturnRef.current = true;
    if (!objSaved) setBlnReloadOnReturn(true);
  }, []);

  const saveSearchForReturn = useCallback(() => {
    objEmployeeSearchOnReturn = {
      strSessionToken: authHelpers.getAccessToken(),
      intCompanyID: authHelpers.getCompanyID(),
      lstEmployees,
      intPinnedEmployeeID,
    };
  }, [lstEmployees, intPinnedEmployeeID]);

  function closeMoreFilters() {
    setDicSearchDraft((dicPrevious) => ({
      ...dicPrevious,
      designation: dicSearchApplied.designation,
    }));
    setObjMoreFiltersAnchor(null);
  }

  function openAlertDialog(strSeverity: "success" | "error", strMessage: string) {
    setObjAlertDialog({
      blnOpen: true,
      strMessage,
      strSeverity,
    });
  }

  async function searchEmployees() {
    if (blnSearchPanelFrozen || !blnCanView) return;

    setBlnLoading(true);
    try {
      const lstEmployeeData = await employeeService.getEmployees();
      setLstEmployees(lstEmployeeData);
      setDicSearchApplied(dicSearchDraft);
      setBlnHasSearched(true);
      setIntPinnedEmployeeID(null);
    } catch (objError) {
      openAlertDialog("error", objError instanceof Error ? objError.message : t("error_load_list", "Unable to load employee data."));
    } finally {
      setBlnLoading(false);
    }
  }

  const blnCanView = canViewModule("EMPLOYEE");
  useEffect(() => {
    if (!objSavedEmployee || blnRightsLoading) return;
    if (!blnCanView) {
      setObjSavedEmployee(null);
      return;
    }

    let blnActive = true;
    const { intEmployeeID } = objSavedEmployee;
    const strLoadError = t("error_load_list", "Unable to load employee data.");
    employeeService.getEmployees()
      .then((lstEmployeeData) => {
        if (!blnActive) return;
        const dicSaved = lstEmployeeData.find((dicEmployee) => dicEmployee.intID === intEmployeeID);
        if (!dicSaved) throw new Error(strLoadError);
        const blnUseFreshRows = blnReloadOnReturnRef.current;
        blnReloadOnReturnRef.current = false;
        setLstEmployees((lstPrevious) => [
          dicSaved,
          ...(blnUseFreshRows ? lstEmployeeData : lstPrevious).filter((dicEmployee) => dicEmployee.intID !== intEmployeeID),
        ]);
        setIntPinnedEmployeeID(intEmployeeID);
        setBlnHasSearched(true);
      })
      .catch((objError) => {
        if (blnActive) {
          setObjAlertDialog({
            blnOpen: true,
            strMessage: objError instanceof Error ? objError.message : strLoadError,
            strSeverity: "error",
          });
        }
      })
      .finally(() => {
        if (blnActive) setObjSavedEmployee(null);
      });

    return () => { blnActive = false; };
  }, [blnCanView, blnRightsLoading, objSavedEmployee, setBlnHasSearched, t]);

  useEffect(() => {
    if (!blnReloadOnReturn || blnRightsLoading) return;
    setBlnReloadOnReturn(false);
    blnReloadOnReturnRef.current = false;
    if (!blnCanView) return;

    const strLoadError = t("error_load_list", "Unable to load employee data.");
    setBlnLoading(true);
    employeeService.getEmployees()
      .then((lstEmployeeData) => setLstEmployees(lstEmployeeData))
      .catch((objError) => {
        setObjAlertDialog({
          blnOpen: true,
          strMessage: objError instanceof Error ? objError.message : strLoadError,
          strSeverity: "error",
        });
      })
      .finally(() => setBlnLoading(false));
  }, [blnCanView, blnReloadOnReturn, blnRightsLoading, t]);

  useEffect(() => {
    if (blnRightsLoading || !blnCanView) return;

    let blnActive = true;
    masterApiService.getDepartments()
      .then(({ Data }) => {
        if (blnActive) setLstDepartmentNames(Data.map((dicDepartment) => dicDepartment.strDepartmentName.trim()));
      })
      .catch(() => {
        if (blnActive) setLstDepartmentNames([]);
      });

    return () => { blnActive = false; };
  }, [blnCanView, blnRightsLoading]);

  useEffect(() => {
    if (blnRightsLoading || !blnCanView) return;

    let blnActive = true;
    masterApiService.getEmployeeAllocationEntityOptions()
      .then(({ Data }) => {
        if (!blnActive) return;
        setLstEntityOptions([
          ...(Data ?? []).map((dicEntity) => ({ intID: String(dicEntity.intID), strLabel: dicEntity.strLabel })),
          { intID: strNoEntityValue, strLabel: t("entity_not_assigned", "Not Assigned") },
        ]);
      })
      .catch(() => {
        if (blnActive) setLstEntityOptions([]);
      });

    return () => { blnActive = false; };
  }, [blnCanView, blnRightsLoading, t]);

  const blnCanAdd = canDo("EMPLOYEE", "add");
  const blnCanEdit = canDo("EMPLOYEE", "edit");
  const blnCanExport = canDo("EMPLOYEE", "export");
  const blnReadOnly = isReadOnlyModule("EMPLOYEE");
  const blnCanImport = !blnRightsLoading && !strRightsError && !blnReadOnly &&
    (blnCanAdd || blnCanEdit) &&
    ["EMPLOYEE", "EMPLOYEES", "MASTER_EMPLOYEE"].some((strModuleCode) => canDo(strModuleCode, "import"));

  const lstDesignationOptions = useMemo(() => Array.from(new Set(
    lstEmployees
      .map((dicEmployee) => dicEmployee.strDesignationName?.trim())
      .filter((strDesignation): strDesignation is string => Boolean(strDesignation))
  )).sort((strFirst, strSecond) => strFirst.localeCompare(strSecond)), [lstEmployees]);

  const lstDesignationSelectOptions = useMemo(
    () => lstDesignationOptions.map((strDesignation) => ({ intID: strDesignation, strLabel: strDesignation })),
    [lstDesignationOptions]
  );

  const lstDepartmentSelectOptions = useMemo(() => Array.from(new Set([
    ...lstDepartmentNames,
    ...lstEmployees.map((dicEmployee) => dicEmployee.strDepartmentName?.trim()),
  ].filter((strDepartment): strDepartment is string => Boolean(strDepartment))))
    .sort((strFirst, strSecond) => strFirst.localeCompare(strSecond))
    .map((strDepartment) => ({ intID: strDepartment, strLabel: strDepartment })), [lstDepartmentNames, lstEmployees]);

  const lstFilteredEmployees = useMemo(() => lstEmployees.filter((dicEmployee) => {
    // Keep the saved employee visible when the restored search excludes it.
    if (dicEmployee.intID === intPinnedEmployeeID) return true;
    if (!blnHasSearched) return false;
    const strSearch = dicSearchApplied.name.trim().toLowerCase();
    const blnNameMatch = !strSearch || dicEmployee.strFullName.toLowerCase().includes(strSearch) || dicEmployee.strEmployeeCode.toLowerCase().includes(strSearch);
    const blnDepartmentMatch = dicSearchApplied.department === "All" || dicEmployee.strDepartmentName?.trim() === dicSearchApplied.department;
    // Filters saved before the Entity filter existed have no entity key: treat as All.
    const strEntityFilter = dicSearchApplied.entity ?? "All";
    const blnEntityMatch = strEntityFilter === "All"
      || (strEntityFilter === strNoEntityValue ? !dicEmployee.intAllocationEntityID : String(dicEmployee.intAllocationEntityID ?? "") === strEntityFilter);
    const blnDesignationMatch = dicSearchApplied.designation === "All" || dicEmployee.strDesignationName?.trim() === dicSearchApplied.designation;
    const blnStatusMatch = dicSearchApplied.status === "All" || dicEmployee.strEmploymentStatus === dicSearchApplied.status;
    return blnNameMatch && blnDepartmentMatch && blnEntityMatch && blnDesignationMatch && blnStatusMatch;
  }), [blnHasSearched, dicSearchApplied, intPinnedEmployeeID, lstEmployees]);
  const lstTableRows = useMemo<EmployeeTableRow[]>(() => lstFilteredEmployees.map((dicEmployee) => {
    const strDisplayName = formatEmployeeName(dicEmployee);
    return {
      id: String(dicEmployee.intID),
      details: <IconButton data-control-id={`employee.master-list.row.${dicEmployee.intID}.details.button`} aria-label={`${t("more_details", "More details")} ${dicEmployee.strFullName}`} size="small" onClick={() => setDicDrawerEmployee(dicEmployee)}><MoreHorizRoundedIcon fontSize="small" /></IconButton>,
      employeeCode: dicEmployee.strEmployeeCode,
      fullName: <Link component={NextLink} onNavigate={saveSearchForReturn} href={`/employees/${blnCanEdit ? "edit" : "view"}/${dicEmployee.strRecordUUID}`} data-control-id={`employee.master-list.row.${dicEmployee.intID}.name.link`} underline="none" sx={{ color: "inherit", cursor: "pointer", font: "inherit", fontWeight: 500, textAlign: "left", "&:hover": { color: "#0066df", textDecoration: "underline" }, "&:focus-visible": { outline: "2px solid #0066df", outlineOffset: 3 } }}>{strDisplayName}</Link>,
      fullNameSortValue: dicEmployee.strFullName,
      workEmail: dicEmployee.strWorkEmail || "-",
      mobileNumber: dicEmployee.strMobileNumber || "-",
      department: dicEmployee.strDepartmentName || "-",
      entity: dicEmployee.strAllocationEntityName || "-",
      designation: dicEmployee.strDesignationName || "-",
      joiningDate: formatDisplayDate(dicEmployee.dtDateOfJoining),
      joiningDateSortValue: dicEmployee.dtDateOfJoining ? new Date(dicEmployee.dtDateOfJoining).getTime() : 0,
      workerType: getWorkerTypeLabel(dicEmployee.blnIsWorker, t),
      partialSaveSortValue: dicEmployee.blnIsPartialSave ? 1 : 0,
      partialSave: <span className={`${styles.statusPill} ${dicEmployee.blnIsPartialSave ? styles.employeeStatusPending : styles.employeeStatusVerified}`}>{getPartialSaveLabel(dicEmployee.blnIsPartialSave, t)}</span>,
      status: <span className={`${styles.statusPill} ${dicEmployee.strEmploymentStatus === "Active" ? styles.employeeStatusActive : styles.employeeStatusInactive}`}>{dicEmployee.strEmploymentStatus === "Active" ? dicConstant.common.statusActive : dicConstant.common.statusInactive}</span>,
      statusSortValue: dicEmployee.strEmploymentStatus
    };
  }), [blnCanEdit, lstFilteredEmployees, saveSearchForReturn, t]);

  const lstTableColumns = useMemo<CommonTableColumn<EmployeeTableRow>[]>(() => [
    { field: "fullName", headerName: t("grid_employee_name", "Employee Name"), width: 200, sortAccessor: (dicRow) => dicRow.fullNameSortValue },
    { field: "employeeCode", headerName: t("grid_employee_code", dicConstant.employeeMaster.grid.employeeCode), width: 130 },
    { field: "entity", headerName: t("grid_entity", "Entity"), width: 130 },
    { field: "department", headerName: t("grid_department", dicConstant.employeeMaster.grid.department), width: 130 },
    { field: "designation", headerName: t("grid_designation", dicConstant.employeeMaster.grid.designation), width: 130 },
    {
      field: "joiningDate",
      headerName: t("grid_joining_date", dicConstant.employeeMaster.grid.joiningDate),
      width: 130,
      sortAccessor: (dicRow) => dicRow.joiningDateSortValue
    },
    { field: "workerType", headerName: t("grid_worker", "Worker Category"), width: 130 },
    {
      field: "partialSave",
      headerName: t("grid_partial_save", "Profile Status"),
      sortable: true,
      sortAccessor: (dicRow) => dicRow.partialSaveSortValue,
      filterable: false,
      width: 130
    },
    { field: "status", headerName: t("grid_status", dicConstant.employeeMaster.grid.status), sortAccessor: (dicRow) => dicRow.statusSortValue, filterable: false, width: 130 },
    { field: "details", headerName: "", sortable: false, filterable: false, exportable: false, width: 130 }
  ], [t]);

  return (
    <Box className={styles.page} sx={{ position: "relative" }}>
      <Breadcrumbs aria-label="breadcrumb" separator={<NavigateNextRoundedIcon sx={{ fontSize: 16 }} />} sx={{ fontSize: 13, py: 0.5, ml: "3px" }}>
        <Typography sx={{ fontSize: "inherit", color: "text.secondary" }}>{t("breadcrumb_masters", "Masters")}</Typography>
        <Typography component="h1" aria-current="page" sx={{ fontSize: "inherit", fontWeight: 700, color: "#243b53" }}>{t("breadcrumb_employees", "Employees")}</Typography>
      </Breadcrumbs>
      <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
        {strLabelError ? (
          <Typography sx={{ mt: 1, color: "#b45309", fontSize: "0.85rem" }}>{strLabelError}</Typography>
        ) : null}
        {strRightsError ? (
          <Typography sx={{ mt: 1, color: "#b45309", fontSize: "0.85rem" }}>{strRightsError}</Typography>
        ) : null}
        {!blnRightsLoading && blnCanView && blnReadOnly ? (
          <Typography sx={{ mt: 1, color: "#1d4ed8", fontSize: "0.85rem", fontWeight: 700 }}>
            {t("read_only_mode", "You have view-only access for Employee.")}
          </Typography>
        ) : null}
        <Box className={styles.employeeSearchRow} aria-busy={blnSearchPanelFrozen} sx={{ alignItems: "end", "& .MuiOutlinedInput-root": { borderRadius: "6px", backgroundColor: "#fff" }, "& .MuiOutlinedInput-notchedOutline": { borderColor: "#cbd5e1" }, "& .MuiButton-root": { height: "36px !important", minHeight: "36px !important", alignSelf: "flex-end" } }}>
          <Box className={styles.employeeSearchField}>
            <TextField className="app-mui-text-field" aria-label={t("search_name_code", "Search by name or code...")} data-control-id="employee.master-list.search.name.input" inputProps={{ "data-control-id": "employee.master-list.search.name.input" }} value={dicSearchDraft.name} onChange={(objEvent) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, name: objEvent.target.value }))} placeholder={t("search_name_code", "Search by name or code...")} InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon sx={{ fontSize: 18, color: "#94a3b8" }} /></InputAdornment> }} disabled={blnSearchPanelFrozen} fullWidth size="small" />
          </Box>
          <Box className={styles.employeeSearchField}>
            <CommonSearchableSelect className="app-mui-text-field" controlId="employee.master-list.search.entity.select" label={t("grid_entity", "Entity")} value={(dicSearchDraft.entity ?? "All") === "All" ? "" : dicSearchDraft.entity} options={lstEntityOptions} onChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, entity: strValue === "" ? "All" : strValue }))} placeholder={t("all", "All")} size="small" disabled={blnSearchPanelFrozen} fullWidth />
          </Box>
          <Box className={styles.employeeSearchField}>
            <CommonSearchableSelect className="app-mui-text-field" controlId="employee.master-list.search.department.select" label={t("grid_department", dicConstant.employeeMaster.grid.department)} value={dicSearchDraft.department === "All" ? "" : dicSearchDraft.department} options={lstDepartmentSelectOptions} onChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, department: strValue === "" ? "All" : strValue }))} placeholder={t("all", "All")} size="small" disabled={blnSearchPanelFrozen} fullWidth />
          </Box>
          <Box className={styles.employeeSearchField}>
            <TextField className="app-mui-text-field" id="employee-search-status" data-control-id="employee.master-list.search.status.select" inputProps={{ "data-control-id": "employee.master-list.search.status.select" }} select label={t("grid_status", "Status")} value={dicSearchDraft.status} onChange={(objEvent) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, status: objEvent.target.value as SearchForm["status"] }))} disabled={blnSearchPanelFrozen} fullWidth size="small" SelectProps={{ displayEmpty: true }}>
              <MenuItem data-control-id="employee.master-list.search.status.all.option" value="All">{t("select_status", "Select status")}</MenuItem>
              <MenuItem data-control-id="employee.master-list.search.status.active.option" value="Active">{dicConstant.common.statusActive}</MenuItem>
              <MenuItem data-control-id="employee.master-list.search.status.inactive.option" value="Inactive">{dicConstant.common.statusInactive}</MenuItem>
            </TextField>
          </Box>
          <Button data-control-id="employee.master-list.more-filters.button" className={styles.secondaryButton} startIcon={<FilterListRoundedIcon />} onClick={(objEvent) => setObjMoreFiltersAnchor(objEvent.currentTarget)} aria-expanded={Boolean(objMoreFiltersAnchor)} disabled={blnSearchPanelFrozen}>{t("more_filters", "More filters")}{dicSearchDraft.designation !== "All" ? " •" : ""}</Button>
          <Box className={styles.searchActions}>
            <Button controlId="employee.master-list.search.button" data-control-id="employee.master-list.search.button" className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={searchEmployees} disabled={blnSearchPanelFrozen || !blnCanView}>
              {t("search_button", dicConstant.common.search)}
            </Button>
          </Box>
          <Box className={styles.searchActions}>
            <Button controlId="employee.master-list.clear.button" data-control-id="employee.master-list.clear.button" className={styles.secondaryButton} onClick={() => {
              setDicSearchDraft(dicEmptySearch);
              setDicSearchApplied(dicEmptySearch);
              setBlnHasSearched(false);
              setIntPinnedEmployeeID(null);
            }} disabled={blnSearchPanelFrozen}>
              {t("clear_button", dicConstant.common.clear)}
            </Button>
          </Box>
        </Box>
        <Popover open={Boolean(objMoreFiltersAnchor)} anchorEl={objMoreFiltersAnchor} onClose={closeMoreFilters} anchorOrigin={{ vertical: "bottom", horizontal: "left" }} PaperProps={{ className: styles.employeeMoreFilters, "data-control-id": "employee.master-list.more-filters.popover" }}>
          <Box className={styles.employeeMoreFiltersHeader}>
            <Typography fontWeight={700}>{t("more_filters", "More filters")}</Typography>
            <IconButton data-control-id="employee.master-list.more-filters.close.button" aria-label={t("close", "Close")} size="small" onClick={closeMoreFilters}><ClearRoundedIcon fontSize="small" /></IconButton>
          </Box>
          <CommonSearchableSelect className="app-mui-text-field" controlId="employee.master-list.search.designation.select" label={t("field_designation", dicConstant.employeeMaster.fields.designation)} value={dicSearchDraft.designation === "All" ? "" : dicSearchDraft.designation} options={lstDesignationSelectOptions} onChange={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, designation: strValue === "" ? "All" : strValue }))} placeholder={t("all", "All")} size="small" fullWidth />
          <Box className={styles.employeeMoreFiltersActions}>
            <Button data-control-id="employee.master-list.more-filters.clear-all.button" className={styles.employeeMoreFiltersClear} onClick={() => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, designation: "All" }))}>{t("clear_all", "Clear all")}</Button>
            <Box className={styles.employeeMoreFiltersActionButtons}>
              <Button data-control-id="employee.master-list.more-filters.cancel.button" className={styles.secondaryButton} onClick={closeMoreFilters}>{t("cancel", "Cancel")}</Button>
              <Button data-control-id="employee.master-list.more-filters.apply.button" className={styles.primaryButton} onClick={() => { setDicSearchApplied(dicSearchDraft); setObjMoreFiltersAnchor(null); }}>{t("apply", "Apply")}</Button>
            </Box>
          </Box>
        </Popover>

      </Box>

      <Box className={styles.tableCard} sx={{ p: "0 !important", borderRadius: "10px !important", boxShadow: "none" }}>
        {(blnLoading || blnRightsLoading) ? (
          <EmployeeGridSkeleton />
        ) : !blnCanView ? (
          <Box className={styles.emptyState}>
            <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>{t("access_denied", "Employee access is not available for your user group.")}</Typography>
            <Typography sx={{ mt: 1, color: "#64748b" }}>
              {t("access_denied_help", "Contact your administrator if you need employee visibility.")}
            </Typography>
          </Box>
        ) : (
          <CommonTable toolbarNotice={<ListFiltersChangedNotice blnInline objDraft={dicSearchDraft} objApplied={dicSearchApplied} blnHasResult={blnHasSearched} strControlId="employee.master-list.filters-changed.notice" />}
            columns={lstTableColumns}
            rows={lstTableRows}
            minTableWidth={0}
            wrapColumnHeaders={false}
            rowIdField="id"
            defaultPageSize={50}
            pageSizeOptions={[10, 20, 50]}
            exportFileName="employee-master"
            showExportOptions={blnCanExport}
            testIdPrefix="employee.master-list"
            showPaginationSummary
            hideRowClickHint
            emptyMessage={blnHasSearched ? t("empty_message", dicConstant.employeeMaster.emptyMessage) : t("employee_search_prompt", "Select Search to show employees.")}
            toolbarLeft={(
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
                {blnCanAdd ? (
                  <Button controlId="employee.master-list.add.button" data-control-id="employee.master-list.add.button" className={styles.primaryButton} startIcon={<AddRoundedIcon />} onClick={() => {
                    saveSearchForReturn();
                    objRouter.push("/employees/add");
                  }} disabled={blnSearchPanelFrozen}>
                    {t("emp_add_button", dicConstant.employeeMaster.addButton)}
                  </Button>
                ) : null}
              </Box>
            )}
            toolbarAfterExport={<>
              {blnCanImport && <Button data-control-id="employee.master-list.import.button" className={styles.secondaryButton} sx={{ mr: 1 }} startIcon={<UploadFileRoundedIcon />} onClick={() => setBlnImportOpen(true)}>Import Employees</Button>}
              <Button data-control-id="employee.master-list.columns.button" className={styles.secondaryButton} startIcon={<ViewColumnRoundedIcon />} onClick={(objEvent) => setObjColumnsAnchor(objEvent.currentTarget)}>{t("add_columns", "Add columns")}</Button>
            </>}
            onRowClick={(dicRow) => {
              const dicEmployee = lstFilteredEmployees.find((objEmployee) => objEmployee.intID === Number(dicRow.id));
              if (!dicEmployee) return;
              saveSearchForReturn();
              objRouter.push(`/employees/${blnCanEdit ? "edit" : "view"}/${dicEmployee.strRecordUUID}`);
            }}
            getRowSx={() => ({
              backgroundColor: "#fff",
              transition: "background-color 150ms ease",
              "&.MuiTableRow-hover:hover": { backgroundColor: "#f3f8ff" },
              "& td:first-of-type .MuiLink-root:hover": { textDecoration: "underline" }
            })}
            sx={{ p: 0, boxShadow: "none", background: "transparent" }}
          />
        )}
      </Box>
      <Menu anchorEl={objColumnsAnchor} open={Boolean(objColumnsAnchor)} onClose={() => setObjColumnsAnchor(null)}>
        {(["workEmail", "mobileNumber"] as const).map((strField) => <MenuItem key={strField} data-control-id={`employee.master-list.columns.${strField}.option`} onClick={() => setLstExtraColumns((lstPrevious) => lstPrevious.includes(strField) ? lstPrevious.filter((strValue) => strValue !== strField) : [...lstPrevious, strField])}><Checkbox data-control-id={`employee.master-list.columns.${strField}.checkbox`} checked={lstExtraColumns.includes(strField)} size="small" />{strField === "workEmail" ? t("grid_work_email", dicConstant.employeeMaster.grid.workEmail) : t("grid_mobile_number", dicConstant.employeeMaster.grid.mobileNumber)}</MenuItem>)}
      </Menu>
      <Drawer anchor="right" open={Boolean(dicDrawerEmployee)} onClose={() => setDicDrawerEmployee(null)} PaperProps={{ className: styles.employeeDetailsDrawer, "data-control-id": "employee.master-list.details.drawer" }}>
        {dicDrawerEmployee ? <>
          <Box className={styles.employeeDetailsHeader}>
            <Box><Typography variant="h6" fontWeight={700}>{dicDrawerEmployee.strFullName}</Typography><Typography color="text.secondary">{dicDrawerEmployee.strEmployeeCode}</Typography></Box>
            <IconButton data-control-id="employee.master-list.details.close.button" aria-label={t("close", "Close")} onClick={() => setDicDrawerEmployee(null)}><ClearRoundedIcon /></IconButton>
          </Box>
          <Box className={styles.employeeDetailsContent}>
            {[
              ...(lstExtraColumns.includes("workEmail") ? [[t("grid_work_email", dicConstant.employeeMaster.grid.workEmail), dicDrawerEmployee.strWorkEmail]] : []),
              ...(lstExtraColumns.includes("mobileNumber") ? [[t("grid_mobile_number", dicConstant.employeeMaster.grid.mobileNumber), dicDrawerEmployee.strMobileNumber]] : []),
              [t("field_employment_type", "Employment Type"), dicDrawerEmployee.strEmploymentTypeName],
              [t("field_location", "Location"), dicDrawerEmployee.strLocationName],
              [t("field_manager", "Manager"), dicDrawerEmployee.strManagerName]
            ].map(([strLabel, strValue]) => <Box key={strLabel} className={styles.employeeDetailsField}><Typography color="text.secondary" variant="body2">{strLabel}</Typography><Typography>{strValue || "-"}</Typography></Box>)}
          </Box>
        </> : null}
      </Drawer>

      {blnCanImport && blnImportOpen && <EmployeeImportDialog open={blnImportOpen} onClose={() => setBlnImportOpen(false)} onImported={async () => {
        setBlnHasSearched(false);
        setIntPinnedEmployeeID(null);
      }} canAdd={blnCanAdd} canEdit={blnCanEdit} />}
      <Snackbar open={Boolean(strSaveSuccess)} autoHideDuration={3500} onClose={() => setStrSaveSuccess("")} anchorOrigin={{ vertical: "top", horizontal: "right" }}>
        <Alert onClose={() => setStrSaveSuccess("")} severity="success" variant="filled">{strSaveSuccess}</Alert>
      </Snackbar>
      <AlertDialog
        blnOpen={objAlertDialog.blnOpen}
        strMessage={objAlertDialog.strMessage}
        strSeverity={objAlertDialog.strSeverity}
        fnOnClose={() => setObjAlertDialog((objPrevious) => ({ ...objPrevious, blnOpen: false }))}
        rootTestId="employee.master-list.alert.dialog"
        closeButtonTestId="employee.master-list.alert.close.button"
      />
    </Box>
  );
}
