"use client";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  InputAdornment,
  Link,
  TextField,
  Typography
} from "@mui/material";
import Snackbar from "@/components/shared/AppSnackbar";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type InputHTMLAttributes } from "react";

import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import ListFiltersChangedNotice from "@/Common/components/ListFiltersChangedNotice";
import { usePersistedListState } from "@/Common/utils/listState";
import { createApiRequestError } from "@/Common/utils/apiErrorHandler";
import { dicMasterNameLinkSx, dicMasterRowSxAnyColumn, MasterBreadcrumbs, MasterGridSkeleton } from "@/components/master/MasterListUi";
import styles from "@/components/master/MasterScreen.module.css";
import { useEmployeeOptions } from "@/features/leave-plan/hooks/useEmployeeLeavePlan";
import { leavePlanService } from "@/features/leave-plan/services/leavePlanService";
import type { EmployeeCurrentPlan, LeavePlan } from "@/features/leave-plan/types/LeavePlanTypes";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import { useActionRights } from "@/features/security/hooks/useActionRights";

type ToastState = { blnOpen: boolean; strMessage: string; strSeverity: "success" | "error" };
type SearchForm = { code: string; name: string; planCode: string; department: string };
type BulkAssignState = { blnOpen: boolean; intLeavePlanID: number; dtEffectiveFrom: string; intLeaveYear: number; strReason: string; blnReplace: boolean };

const strToday = new Date().toISOString().slice(0, 10);
const intCurrentYear = new Date().getFullYear();
const objBulkDefaults: BulkAssignState = { blnOpen: false, intLeavePlanID: 0, dtEffectiveFrom: strToday, intLeaveYear: intCurrentYear, strReason: "", blnReplace: false };
const dicEmptySearch: SearchForm = { code: "", name: "", planCode: "", department: "all" };

// ACCRUAL01 "Last Accrual Till": dd-Mon-yyyy, "-" when the employee was never accrued.
function formatAccrualDate(strValue?: string | null): string {
  if (!strValue) return "-";
  const objDate = new Date(`${strValue.slice(0, 10)}T00:00:00`);
  return Number.isNaN(objDate.getTime()) ? strValue : new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(objDate).replaceAll(" ", "-");
}

function StatusPill({ strStatus }: { strStatus: string }) {
  const blnActive = (strStatus || "").trim().toLowerCase() === "active";
  return <span className={`app-master-status-pill ${blnActive ? "app-master-status-active" : "app-master-status-inactive"}`}>{strStatus || "—"}</span>;
}

export default function EmployeeLeaveAssignmentPanel() {
  const objRouter = useRouter();
  const { t } = useModuleLabels("employee_leave_plan");
  const { canDo, blnLoading: blnRightsLoading } = useActionRights();
  const { lstEmployees, blnLoading, strError } = useEmployeeOptions();
  const [dicSearchDraft, setDicSearchDraft] = usePersistedListState<SearchForm>("leave-plan-assignments.searchDraft", dicEmptySearch);
  const [dicSearchApplied, setDicSearchApplied] = usePersistedListState<SearchForm>("leave-plan-assignments.searchApplied", dicEmptySearch);
  const [lstSelectedIds, setLstSelectedIds] = useState<number[]>([]);
  const [lstPlans, setLstPlans] = useState<LeavePlan[]>([]);
  const [lstCurrentPlans, setLstCurrentPlans] = useState<EmployeeCurrentPlan[]>([]);
  const [strPlanLookupError, setStrPlanLookupError] = useState("");
  const [intPlanLookupToken, setIntPlanLookupToken] = useState(0);
  const [objBulk, setObjBulk] = useState<BulkAssignState>(objBulkDefaults);
  const [blnSubmitting, setBlnSubmitting] = useState(false);
  const [objToast, setObjToast] = useState<ToastState>({ blnOpen: false, strMessage: "", strSeverity: "success" });
  // The Employee Leave Assignment menu grants the generic action set (view/edit/add/...);
  // older ESS-style setups use the compound LEAVE_VIEW/LEAVE_MANAGE codes, so accept either.
  const blnCanView = canDo("EMPLOYEE_LEAVE_ASSIGNMENT", "VIEW") || canDo("EMPLOYEE_LEAVE_ASSIGNMENT", "LEAVE_VIEW");
  const blnCanManage = canDo("EMPLOYEE_LEAVE_ASSIGNMENT", "EDIT") || canDo("EMPLOYEE_LEAVE_ASSIGNMENT", "ADD") || canDo("EMPLOYEE_LEAVE_ASSIGNMENT", "LEAVE_MANAGE");

  useEffect(() => {
    if (!blnCanManage) return;
    let blnMounted = true;
    leavePlanService.listPlans().then((lstResult) => { if (blnMounted) setLstPlans(lstResult); }).catch(() => { if (blnMounted) setLstPlans([]); });
    return () => { blnMounted = false; };
  }, [blnCanManage]);

  // Every employee's currently assigned plan, fetched once, so the list can show a Leave Plan Code
  // column (and filter on it) without a per-employee request. A failure must never be swallowed: an
  // empty lookup would render every row as "no plan", so one transient failure is retried and a
  // persistent one is surfaced with a Retry action instead of quietly blanking the column.
  useEffect(() => {
    if (!blnCanView) return;
    let blnMounted = true;
    (async () => {
      setStrPlanLookupError("");
      for (let intAttempt = 0; intAttempt < 2; intAttempt += 1) {
        try {
          const lstResult = await leavePlanService.listCurrentPlans();
          if (blnMounted) setLstCurrentPlans(lstResult);
          return;
        } catch (objError) {
          if (intAttempt === 0) continue;
          const objHandled = await createApiRequestError(objError);
          if (!blnMounted) return;
          setLstCurrentPlans([]);
          setStrPlanLookupError(objHandled.message);
        }
      }
    })();
    return () => { blnMounted = false; };
  }, [blnCanView, intPlanLookupToken]);

  const dicPlanCodeByEmployee = useMemo(
    () => new Map(lstCurrentPlans.map((objCurrent) => [objCurrent.intEmployeeID, objCurrent.strPlanCode])),
    [lstCurrentPlans],
  );
  const dicLastAccrualByEmployee = useMemo(
    () => new Map(lstCurrentPlans.map((objCurrent) => [objCurrent.intEmployeeID, objCurrent.dtLastAccrualTill ?? null])),
    [lstCurrentPlans],
  );

  // CommonSearchableSelect expects {intID, strLabel, strCode?}; LeavePlan carries strPlanCode/strPlanName instead.
  const lstBulkPlanSelectOptions = useMemo(
    () => lstPlans.filter((objPlan) => objPlan.blnIsActive).map((objPlan) => ({ ...objPlan, strLabel: objPlan.strDisplayName || objPlan.strPlanName, strCode: objPlan.strPlanCode })),
    [lstPlans],
  );

  // Department options come from the loaded employees, so the dropdown only ever offers departments
  // that can actually match a row.
  const lstDepartmentOptions = useMemo(
    () => Array.from(new Set(lstEmployees.map((objEmployee) => objEmployee.strDepartmentName).filter((strName): strName is string => Boolean(strName)))).sort((strA, strB) => strA.localeCompare(strB)),
    [lstEmployees],
  );
  // CommonSearchableSelect options need {intID, strLabel}; "all" is kept as a real selectable option
  // (rather than the component's own "" sentinel) since it is this filter's actual default value.
  const lstDepartmentSelectOptions = useMemo(
    () => [{ intID: "all", strLabel: t("filter_all_departments", "All Departments") }, ...lstDepartmentOptions.map((strDepartment) => ({ intID: strDepartment, strLabel: strDepartment }))],
    [lstDepartmentOptions, t],
  );

  const lstFiltered = useMemo(() => {
    const strCode = dicSearchApplied.code.trim().toLowerCase();
    const strName = dicSearchApplied.name.trim().toLowerCase();
    const strPlanCode = dicSearchApplied.planCode.trim().toLowerCase();
    const strDepartment = dicSearchApplied.department;
    return lstEmployees.filter((objEmployee) => {
      const blnCode = !strCode || objEmployee.strEmployeeCode.toLowerCase().includes(strCode);
      const blnName = !strName || objEmployee.strFullName.toLowerCase().includes(strName);
      const blnPlanCode = !strPlanCode || (dicPlanCodeByEmployee.get(objEmployee.intID) ?? "").toLowerCase().includes(strPlanCode);
      const blnDepartment = strDepartment === "all" || (objEmployee.strDepartmentName ?? "") === strDepartment;
      return blnCode && blnName && blnPlanCode && blnDepartment;
    });
  }, [lstEmployees, dicSearchApplied, dicPlanCodeByEmployee]);

  const blnAllSelected = lstFiltered.length > 0 && lstFiltered.every((objEmployee) => lstSelectedIds.includes(objEmployee.intID));
  const blnSomeSelected = !blnAllSelected && lstFiltered.some((objEmployee) => lstSelectedIds.includes(objEmployee.intID));

  function showToast(strMessage: string, strSeverity: ToastState["strSeverity"] = "success") {
    setObjToast({ blnOpen: true, strMessage, strSeverity });
  }

  function applySearch(dicSearch: SearchForm) {
    const dicNext = { ...dicSearch, code: dicSearch.code.trim(), name: dicSearch.name.trim(), planCode: dicSearch.planCode.trim() };
    setDicSearchDraft(dicNext);
    setDicSearchApplied(dicNext);
  }

  function toggleSelection(intID: number) {
    setLstSelectedIds((lstPrev) => (lstPrev.includes(intID) ? lstPrev.filter((intValue) => intValue !== intID) : [...lstPrev, intID]));
  }

  function toggleSelectAll() {
    if (blnAllSelected) {
      setLstSelectedIds((lstPrev) => lstPrev.filter((intID) => !lstFiltered.some((objEmployee) => objEmployee.intID === intID)));
      return;
    }
    setLstSelectedIds((lstPrev) => [...new Set([...lstPrev, ...lstFiltered.map((objEmployee) => objEmployee.intID)])]);
  }

  async function submitBulkAssign() {
    if (!objBulk.intLeavePlanID) {
      showToast(t("bulk_select_plan", "Select a Leave Plan to assign."), "error");
      return;
    }
    setBlnSubmitting(true);
    let intAssigned = 0;
    const lstFailureReasons: string[] = [];
    await Promise.all(
      lstSelectedIds.map(async (intEmployeeID) => {
        const objPayload = {
          intEmployeeID,
          intLeavePlanID: objBulk.intLeavePlanID,
          intLeaveYear: objBulk.intLeaveYear,
          dtEffectiveFrom: objBulk.dtEffectiveFrom,
          dtEffectiveTo: null,
          blnInitializeBalances: true,
          strAssignmentReason: objBulk.strReason.trim() || t("bulk_assignment_reason", "Bulk Leave Plan assignment"),
          lstOpeningBalances: [],
        };
        try {
          await leavePlanService.assignPlan(intEmployeeID, objPayload, false);
          intAssigned += 1;
        } catch (objAssignError) {
          if (objBulk.blnReplace) {
            try {
              await leavePlanService.assignPlan(intEmployeeID, objPayload, true);
              intAssigned += 1;
              return;
            } catch (objReplaceError) {
              lstFailureReasons.push((await createApiRequestError(objReplaceError)).message);
              return;
            }
          }
          lstFailureReasons.push((await createApiRequestError(objAssignError)).message);
        }
      }),
    );
    setBlnSubmitting(false);
    if (lstFailureReasons.length === 0) {
      setObjBulk(objBulkDefaults);
      setLstSelectedIds([]);
      showToast(t("bulk_assign_success", "Leave Plan assigned to {ok} employee(s).").replace("{ok}", String(intAssigned)), "success");
      return;
    }
    // Surface the real backend reason(s) instead of a generic message, and hint at "Replace"
    // when an employee is skipped only because they already hold an active plan. The dialog and
    // selection are kept intact so the user can enable "Replace" (or use Edit) and retry.
    const lstDistinctReasons = Array.from(new Set(lstFailureReasons));
    const blnAlreadyAssigned = lstFailureReasons.some((strReason) => /already/i.test(strReason));
    const strTip = blnAlreadyAssigned && !objBulk.blnReplace
      ? ` ${t("bulk_assign_replace_tip", "Enable 'Replace' below (or use the Edit action) to change an existing assignment.")}`
      : "";
    showToast(
      `${t("bulk_assign_partial", "Assigned {ok} employee(s); {fail} skipped.").replace("{ok}", String(intAssigned)).replace("{fail}", String(lstFailureReasons.length))} ${lstDistinctReasons.join(" ")}${strTip}`,
      "error",
    );
  }

  const lstRows = useMemo(
    () =>
      lstFiltered.map((objEmployee) => ({
        id: objEmployee.intID,
        select: (
          <Checkbox
            checked={lstSelectedIds.includes(objEmployee.intID)}
            onChange={() => toggleSelection(objEmployee.intID)}
            inputProps={{ "data-control-id": "employee-leave-plan.list.row.select.checkbox", "data-row-key": String(objEmployee.intID) } as InputHTMLAttributes<HTMLInputElement>}
          />
        ),
        strFullNameText: objEmployee.strFullName,
        strFullName: (
          <Link
            component="button"
            type="button"
            underline="none"
            className="app-master-first-column-link"
            data-control-id="employee-leave-plan.list.row.name.button"
            onClick={(objEvent) => {
              if (window.getSelection()?.toString()) { objEvent.stopPropagation(); return; }
              objRouter.push(`/leave/plan-assignments/${objEmployee.strRecordUUID}`);
            }}
            sx={dicMasterNameLinkSx}
          >
            {objEmployee.strFullName}
          </Link>
        ),
        strRecordUUID: objEmployee.strRecordUUID,
        strEmployeeCode: objEmployee.strEmployeeCode,
        strStatusText: objEmployee.strEmploymentStatus || "",
        strDepartmentName: objEmployee.strDepartmentName ?? "—",
        strDesignationName: objEmployee.strDesignationName ?? "—",
        // "?" (not "—") while the lookup is unavailable, so an unassigned employee is never confused
        // with one whose plan could not be loaded.
        strPlanCode: dicPlanCodeByEmployee.get(objEmployee.intID) ?? (strPlanLookupError ? "?" : "—"),
        strLastAccrualTill: formatAccrualDate(dicLastAccrualByEmployee.get(objEmployee.intID)),
        strLastAccrualSort: dicLastAccrualByEmployee.get(objEmployee.intID) ?? "",
        blnStatus: <StatusPill strStatus={objEmployee.strEmploymentStatus} />,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lstFiltered, blnCanManage, lstSelectedIds, dicPlanCodeByEmployee, dicLastAccrualByEmployee, strPlanLookupError],
  );

  const lstColumns = useMemo<CommonTableColumn<(typeof lstRows)[number]>[]>(
    () => [
      {
        field: "select",
        headerName: (
          <Checkbox
            checked={blnAllSelected}
            indeterminate={blnSomeSelected}
            onChange={toggleSelectAll}
            disabled={lstFiltered.length === 0}
            inputProps={{ "data-control-id": "employee-leave-plan.list.select-all.checkbox" } as InputHTMLAttributes<HTMLInputElement>}
          />
        ),
        sortable: false,
        filterable: false,
        exportable: false,
        width: 56,
      },
      { field: "strFullName", headerName: t("table_employee_name", "Employee Name"), width: 200, sortAccessor: (dicRow) => String(dicRow.strFullNameText) },
      { field: "strEmployeeCode", headerName: t("table_employee_code", "Employee Code"), width: 140 },
      { field: "strDepartmentName", headerName: t("table_department", "Department"), width: 180 },
      { field: "strDesignationName", headerName: t("table_designation", "Designation"), width: 170 },
      { field: "strPlanCode", headerName: t("table_leave_plan_code", "Leave Plan Code"), width: 160 },
      { field: "strLastAccrualTill", headerName: t("table_last_accrual_till", "Last Accrual Till"), width: 150, sortAccessor: (dicRow) => String(dicRow.strLastAccrualSort) },
      { field: "blnStatus", headerName: t("table_employee_status", "Employee Status"), filterable: false, width: 140, sortAccessor: (dicRow) => String(dicRow.strStatusText) },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, blnAllSelected, blnSomeSelected, lstFiltered.length],
  );

  const objTransparentTableSx = { p: 0, boxShadow: "none", background: "transparent" } as const;

  return (
    <Box className={styles.page} sx={{ position: "relative" }}>
      <MasterBreadcrumbs strSection={t("breadcrumb_leave", "Leave Management")} strTitle={t("breadcrumb_plan_assignments", "Employee Leave Assignment")} />
      {/* Search / filter card */}
      <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
        {/* Employee Name, Employee Code, Leave Plan Code and Department share one row with the buttons. */}
        <Box
          className={styles.searchRow}
          aria-busy={blnLoading || blnRightsLoading}
          sx={{
            alignItems: "center",
            "&&": { gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "minmax(180px, 1.2fr) minmax(150px, 1fr) minmax(150px, 1fr) minmax(170px, 1fr) auto auto 1fr" } },
            "& .MuiButton-root": { alignSelf: "center" },
          }}
        >
          <TextField
            className="app-mui-text-field"
            size="small"
            label={t("table_employee_name", "Employee Name")}
            value={dicSearchDraft.name}
            onChange={(objEvent) => setDicSearchDraft((dicPrev) => ({ ...dicPrev, name: objEvent.target.value }))}
            placeholder={t("employee_name_search", "Search employee name")}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon sx={{ fontSize: 18, color: "#94a3b8" }} /></InputAdornment> }}
            inputProps={{ "data-control-id": "employee-leave-plan.list.search-name.input" }}
            disabled={blnLoading || blnRightsLoading}
            fullWidth
          />
          <TextField
            className="app-mui-text-field"
            size="small"
            label={t("table_employee_code", "Employee Code")}
            value={dicSearchDraft.code}
            onChange={(objEvent) => setDicSearchDraft((dicPrev) => ({ ...dicPrev, code: objEvent.target.value }))}
            placeholder={t("employee_code_search", "Search employee code")}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon sx={{ fontSize: 18, color: "#94a3b8" }} /></InputAdornment> }}
            inputProps={{ "data-control-id": "employee-leave-plan.list.search-code.input" }}
            disabled={blnLoading || blnRightsLoading}
            fullWidth
          />
          <TextField
            className="app-mui-text-field"
            size="small"
            label={t("table_leave_plan_code", "Leave Plan Code")}
            value={dicSearchDraft.planCode}
            onChange={(objEvent) => setDicSearchDraft((dicPrev) => ({ ...dicPrev, planCode: objEvent.target.value }))}
            placeholder={t("leave_plan_code_search", "Search leave plan code")}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon sx={{ fontSize: 18, color: "#94a3b8" }} /></InputAdornment> }}
            inputProps={{ "data-control-id": "employee-leave-plan.list.search-plan-code.input" }}
            disabled={blnLoading || blnRightsLoading}
            fullWidth
          />
          <CommonSearchableSelect
            className="app-mui-text-field"
            showSearchIcon={false}
            label={t("filter_department", "Department")}
            value={dicSearchDraft.department}
            options={lstDepartmentSelectOptions}
            onChange={(intValue) => setDicSearchDraft((dicPrev) => ({ ...dicPrev, department: intValue === "" ? "all" : String(intValue) }))}
            controlId="employee-leave-plan.list.department.select"
            disabled={blnLoading || blnRightsLoading}
            fullWidth
          />
          <Box className={styles.searchActions}>
            <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => applySearch(dicSearchDraft)} disabled={blnLoading || blnRightsLoading} data-control-id="employee-leave-plan.list.search.button">
              {t("search", "Search")}
            </Button>
          </Box>
          <Box className={styles.searchActions}>
            <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={() => { setDicSearchDraft(dicEmptySearch); setDicSearchApplied(dicEmptySearch); }} disabled={blnLoading || blnRightsLoading} data-control-id="employee-leave-plan.list.clear.button">
              {t("clear", "Clear")}
            </Button>
          </Box>
        </Box>
        {blnCanManage && lstSelectedIds.length > 0 ? (
          <Box className={styles.bulkBar} data-control-id="employee-leave-plan.list.bulk-actions.bar">
            <Typography className={styles.bulkCount}>{`${lstSelectedIds.length} ${t("bulk_rows_selected", "rows selected")}`}</Typography>
            <Button className={styles.bulkActivate} onClick={() => setObjBulk({ ...objBulkDefaults, blnOpen: true })} disabled={blnSubmitting} data-control-id="employee-leave-plan.list.bulk-assign.button">
              {t("bulk_assign", "Assign Leave Plan")}
            </Button>
          </Box>
        ) : null}
      </Box>

      {strError ? <Alert severity="error">{strError}</Alert> : null}

      {strPlanLookupError ? (
        <Alert
          severity="warning"
          action={<Button color="inherit" size="small" onClick={() => setIntPlanLookupToken((intPrev) => intPrev + 1)} data-control-id="employee-leave-plan.list.plan-lookup.retry.button">{t("retry", "Retry")}</Button>}
        >
          {t("plan_lookup_failed", "Leave Plan Codes could not be loaded, so the column shows \"?\".")} {strPlanLookupError}
        </Alert>
      ) : null}

      {blnLoading || blnRightsLoading ? (
        <MasterGridSkeleton strControlId="employee-leave-plan.list.skeleton" intColumns={7} />
      ) : !blnCanView ? (
        <Alert severity="warning">{t("access_denied", "Leave assignment access is not available for your user group.")}</Alert>
      ) : (
        <Box className={styles.tableCard} sx={{ position: "relative", p: "0 !important", borderRadius: "10px !important", boxShadow: "none" }}>
          <CommonTable toolbarNotice={<ListFiltersChangedNotice blnInline objDraft={dicSearchDraft} objApplied={dicSearchApplied} blnHasResult={!blnLoading} strControlId="employee-leave-plan.list.filters-changed.notice" />}
            columns={lstColumns}
            rows={lstRows}
            rowIdField="id"
            exportFileName="employee_leave_plan_assignments"
            showExportOptions
            showPaginationSummary
            minTableWidth={1116}
            hideRowClickHint
            onRowClick={(dicRow) => {
              const strUUID = String(dicRow.strRecordUUID ?? "");
              if (strUUID) objRouter.push(`/leave/plan-assignments/${strUUID}`);
            }}
            getRowSx={(dicRow) => ({ ...dicMasterRowSxAnyColumn, ...(lstSelectedIds.includes(dicRow.id) ? { backgroundColor: "rgba(37, 99, 235, 0.08)" } : {}) })}
            emptyMessage={t("empty_message", "No employees found.")}
            testIdPrefix="employee-leave-plan.list"
            sx={objTransparentTableSx}
          />
        </Box>
      )}

      {/* Bulk assign dialog */}
      <Dialog open={objBulk.blnOpen} onClose={() => !blnSubmitting && setObjBulk(objBulkDefaults)} maxWidth="sm" fullWidth PaperProps={{ "data-control-id": "employee-leave-plan.bulk-assign.dialog" } as Record<string, string>}>
        <DialogTitle>{t("bulk_assign_title", "Assign Leave Plan")}</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 2, pt: "12px !important" }}>
          <Typography sx={{ fontSize: "0.85rem", color: "#475569" }}>
            {t("bulk_assign_help", "Assign the selected Leave Plan to {count} employee(s). Balances are initialized from the plan.").replace("{count}", String(lstSelectedIds.length))}
          </Typography>
          {lstSelectedIds.length === 0 ? (
            <Alert severity="info" data-control-id="employee-leave-plan.bulk-assign.no-selection">{t("bulk_assign_no_selection", "Select one or more employees from the list first, then choose a plan to assign.")}</Alert>
          ) : null}
          <CommonSearchableSelect
            label={t("select_plan", "Leave Plan")}
            placeholder={t("select_plan_placeholder", "Select Plan")}
            value={objBulk.intLeavePlanID || ""}
            options={lstBulkPlanSelectOptions}
            onChange={(intOption) => { const intPlanID = intOption === "" ? 0 : Number(intOption); const objSelectedPlan = lstPlans.find((objPlan) => objPlan.intID === intPlanID); setObjBulk((objPrev) => ({ ...objPrev, intLeavePlanID: intPlanID, dtEffectiveFrom: objSelectedPlan?.dtEffectiveFrom ? String(objSelectedPlan.dtEffectiveFrom).slice(0, 10) : objPrev.dtEffectiveFrom, intLeaveYear: objSelectedPlan?.dtEffectiveFrom ? new Date(objSelectedPlan.dtEffectiveFrom).getFullYear() : objPrev.intLeaveYear })); }}
            controlId="employee-leave-plan.bulk-assign.plan.select"
          />
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
            <TextField type="date" size="small" label={t("effective_from", "Effective From")} value={objBulk.dtEffectiveFrom} onChange={(objEvent) => setObjBulk((objPrev) => ({ ...objPrev, dtEffectiveFrom: objEvent.target.value }))} InputLabelProps={{ shrink: true }} inputProps={{ "data-control-id": "employee-leave-plan.bulk-assign.effective-from.input" }} />
            <TextField type="number" size="small" label={t("leave_year", "Leave Year")} value={objBulk.intLeaveYear} onChange={(objEvent) => setObjBulk((objPrev) => ({ ...objPrev, intLeaveYear: Number(objEvent.target.value) }))} inputProps={{ "data-control-id": "employee-leave-plan.bulk-assign.year.input", min: 2001, max: 2999 }} />
          </Box>
          <TextField size="small" label={t("assignment_reason", "Assignment Reason")} value={objBulk.strReason} onChange={(objEvent) => setObjBulk((objPrev) => ({ ...objPrev, strReason: objEvent.target.value }))} inputProps={{ "data-control-id": "employee-leave-plan.bulk-assign.reason.input", maxLength: 500 }} />
          <FormControlLabel
            control={<Checkbox checked={objBulk.blnReplace} onChange={(_, blnValue) => setObjBulk((objPrev) => ({ ...objPrev, blnReplace: blnValue }))} inputProps={{ "data-control-id": "employee-leave-plan.bulk-assign.replace.checkbox" } as InputHTMLAttributes<HTMLInputElement>} />}
            label={t("bulk_assign_replace", "Replace an employee's existing active plan (if any)")}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setObjBulk(objBulkDefaults)} disabled={blnSubmitting} data-control-id="employee-leave-plan.bulk-assign.cancel.button">{t("cancel", "Cancel")}</Button>
          <Button variant="contained" onClick={() => void submitBulkAssign()} disabled={blnSubmitting || !objBulk.intLeavePlanID || lstSelectedIds.length === 0} data-control-id="employee-leave-plan.bulk-assign.confirm.button">
            {blnSubmitting ? t("assigning", "Assigning...") : t("assign", "Assign")}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={objToast.blnOpen} autoHideDuration={5000} onClose={() => setObjToast((objPrev) => ({ ...objPrev, blnOpen: false }))} anchorOrigin={{ vertical: "top", horizontal: "right" }}>
        <Alert severity={objToast.strSeverity} variant="filled" onClose={() => setObjToast((objPrev) => ({ ...objPrev, blnOpen: false }))}>
          {objToast.strMessage}
        </Alert>
      </Snackbar>
    </Box>
  );
}
