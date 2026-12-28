"use client";

import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import EditCalendarRoundedIcon from "@mui/icons-material/EditCalendarRounded";
import EditNoteRoundedIcon from "@mui/icons-material/EditNoteRounded";
import EventAvailableRoundedIcon from "@mui/icons-material/EventAvailableRounded";
import EventBusyRoundedIcon from "@mui/icons-material/EventBusyRounded";
import HrApplyLeaveOnBehalfDialog from "@/features/leave/components/HrApplyLeaveOnBehalfDialog";
import { useActionRights } from "@/features/security/hooks/useActionRights";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import ReportProblemRoundedIcon from "@mui/icons-material/ReportProblemRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";

import GroupAddRoundedIcon from "@mui/icons-material/GroupAddRounded";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";

import {
  yupResolver } from "@hookform/resolvers/yup";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Divider,
  FormControlLabel,
  Grid,
  InputAdornment,
  Link,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TablePagination,
  TextField,
  Typography
} from "@mui/material";
import Snackbar from "@/components/shared/AppSnackbar";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import * as yup from "yup";

import CommonMasterDialog from "@/Common/components/CommonMasterDialog";
import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import { toNameCase } from "@/Common/utils/textCase";
import { formatShiftLabel, formatShiftTimings } from "@/features/attendance/utils/shiftLabel";
import BlockingLoader, { DottedLoader } from "@/components/shared/BlockingLoader";
import styles from "@/components/master/MasterScreen.module.css";
import { onSearchEnter, dicMasterNameLinkSx, dicMasterRowSx, MasterAddColumnsControl, MasterBreadcrumbs, MasterGridSkeleton, MasterStatusPill, type MasterOptionalColumn } from "@/components/master/MasterListUi";
import AttendanceImportPanel from "@/features/attendance/components/AttendanceImportPanel";
import AttendancePolicyRosterWorkspace from "@/features/attendance/components/AttendancePolicyRosterWorkspace";
import ShiftAssignmentImportDialog from "@/features/attendance/components/ShiftAssignmentImportDialog";
import ShiftAssignmentSearch, { formatShiftAssignmentDate, objDefaultShiftAssignmentFilters, type ShiftAssignmentFilters } from "@/features/attendance/components/ShiftAssignmentSearch";
import ShiftAssignmentTabs from "@/features/attendance/components/ShiftAssignmentTabs";
import { friendlyImportReason } from "@/features/attendance/importReviewReason";
import UnmatchedImportEmployeesPanel from "@/features/attendance/components/UnmatchedImportEmployeesPanel";
import { LATE_ARRIVAL_BADGE_COLOR } from "@/features/attendance/dto";
import { useAttendancePoc } from "@/features/attendance/hooks/useAttendancePoc";
import { attendanceService } from "@/features/attendance/services/attendanceService";
import type { AttendancePolicy, AttendancePolicyAssignmentEmployee, AttendancePolicyAssignmentHistory, AttendancePolicyFormValues, DailyAttendanceFinalizeResult, DailyAttendanceRow, DailyAttendanceSaveRow, ImportIssue } from "@/features/attendance/types";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import { leaveService } from "@/features/leave/services/leaveService";
import type { LeaveTypeDto } from "@/features/leave/types";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { authHelpers } from "@/lib/auth";
import { masterApiService } from "@/services/master/MasterApiService";

const lstWeekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// Recommended visible order per the stabilization guide. "Exception" is intentionally not a
// selectable status here - clsAttendanceStatus (backend) has no EXCEPTION value; exceptions are
// a separate tblattendance_exception record, not a tblattendance_day status - see completion report.
// Filter-only pseudo status: rows with exactly one punch (same rule as the Missing Punch card).
const strMissingPunchFilter = "missing_punch";
const lstStatuses = ["present", "half_day", "on_leave", "on_duty", "weekly_off", "holiday", "absent", "lwp"];
// Status filter only offers groups the daily grid/summary cards actually show (On Duty / LWP are folded into On Leave).
const lstStatusFilterKeys = ["present", "half_day", "on_leave", "weekly_off", "holiday", "absent", strMissingPunchFilter];
const setPunchlessStatuses = new Set(["on_leave", "lwp", "holiday", "weekly_off"]);
const strToday = new Date().toISOString().slice(0, 10);

const objPolicySchema: yup.ObjectSchema<AttendancePolicyFormValues> = yup.object({
  intCompanyID: yup.number().nullable().defined(), strPolicyCode: yup.string().trim().required().max(50),
  strPolicyName: yup.string().trim().required().max(150), strDescription: yup.string().nullable().defined().max(500),
  intLocationID: yup.number().nullable().defined(), intGradeID: yup.number().nullable().defined(), intEmploymentTypeID: yup.number().nullable().defined(),
  intLateGraceMinutes: yup.number().min(0).required(), intEarlyDepartureGraceMinutes: yup.number().min(0).required(),
  strInTime: yup.string().nullable().defined(), strOutTime: yup.string().nullable().defined(),
  decFullDayThresholdHours: yup.number().moreThan(0).max(24).required(), decHalfDayThresholdHours: yup.number().min(0).max(24).required(),
  decAbsentThresholdHours: yup.number().min(0).max(24).required(), blnInPunchRequired: yup.boolean().required(), blnOutPunchRequired: yup.boolean().required(),
  strMissingPunchTreatmentCode: yup.mixed<AttendancePolicyFormValues["strMissingPunchTreatmentCode"]>().oneOf(["EXCEPTION", "ABSENT", "HALF_DAY", "IGNORE"]).required(),
  intWorkHoursRoundingMinutes: yup.number().min(0).max(60).required(), blnOtEnabled: yup.boolean().required(), decOtMinHours: yup.number().min(0).max(24).required(),
  blnOtCompOffConversionEnabled: yup.boolean().required(), intCompOffLeaveTypeID: yup.number().nullable().defined(),
  blnLateDeductionEnabled: yup.boolean().required(), intLateArrivalDays: yup.number().nullable().defined().min(1),
  strLateArrivalDeductionType: yup.mixed<"HALF_DAY" | "FULL_DAY">().oneOf(["HALF_DAY", "FULL_DAY"]).nullable().defined(),
  strWeeklyOffPattern: yup.string().matches(/^[01]{7}$/).required(),
  blnIsDefault: yup.boolean().required(), dtEffectiveFrom: yup.string().required(), dtEffectiveTo: yup.string().nullable().defined(),
  blnIsActive: yup.boolean().required(), strRemarks: yup.string().nullable().defined().max(500),
  lstTexts: yup.array().of(yup.object({ intLanguageID: yup.number().required(), strPolicyName: yup.string().required(), strDescription: yup.string().nullable().defined() })).defined(),
}).test("thresholds", "Threshold order must be Full Day ≥ Half Day ≥ Absent.", function (objValue) {
    if (!objValue || (objValue.decFullDayThresholdHours >= objValue.decHalfDayThresholdHours && objValue.decHalfDayThresholdHours >= objValue.decAbsentThresholdHours)) return true;
    return this.createError({ path: "decHalfDayThresholdHours" });
  })
  .test("dates", "Effective To cannot be before Effective From.", function (objValue) {
    if (!objValue?.dtEffectiveTo || objValue.dtEffectiveTo >= objValue.dtEffectiveFrom) return true;
    return this.createError({ path: "dtEffectiveTo" });
  })
  // Out earlier than In is a valid overnight shift; only identical times are rejected.
  .test("in-out-time", "Out Time must be different from In Time.", function (objValue) {
    if (!objValue?.strInTime || !objValue?.strOutTime || objValue.strOutTime !== objValue.strInTime) return true;
    return this.createError({ path: "strOutTime" });
  })
  .test("late-deduction", "Number of late arrival days and deduction type are required when late deduction is enabled.", function (objValue) {
    if (!objValue?.blnLateDeductionEnabled || (!!objValue.intLateArrivalDays && !!objValue.strLateArrivalDeductionType)) return true;
    return this.createError({ path: "intLateArrivalDays" });
  })
  .test("ot-compoff-conversion", "Minimum OT Hours and a Comp-Off Leave Type are required when OT-to-Comp-Off conversion is enabled.", function (objValue) {
    if (!objValue?.blnOtCompOffConversionEnabled || (!!objValue.decOtMinHours && !!objValue.intCompOffLeaveTypeID)) return true;
    return this.createError({ path: "intCompOffLeaveTypeID" });
  });

function getEmptyPolicy(): AttendancePolicyFormValues {
  return { intCompanyID: authHelpers.getCompanyID(), strPolicyCode: "", strPolicyName: "", strDescription: null, intLocationID: null, intGradeID: null, intEmploymentTypeID: null,
    intLateGraceMinutes: 0, intEarlyDepartureGraceMinutes: 0, strInTime: null, strOutTime: null, decFullDayThresholdHours: 8, decHalfDayThresholdHours: 4, decAbsentThresholdHours: 0,
    blnInPunchRequired: true, blnOutPunchRequired: true, strMissingPunchTreatmentCode: "EXCEPTION", intWorkHoursRoundingMinutes: 0,
    blnOtEnabled: false, decOtMinHours: 0, blnOtCompOffConversionEnabled: false, intCompOffLeaveTypeID: null, blnLateDeductionEnabled: false, intLateArrivalDays: 3, strLateArrivalDeductionType: "HALF_DAY", strWeeklyOffPattern: "0000011", blnIsDefault: false,
    dtEffectiveFrom: strToday, dtEffectiveTo: null, blnIsActive: true, strRemarks: null, lstTexts: [] };
}

const lstMonthShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// "2026-04-01" -> "01 Apr 2026" (string split, no Date, so the day never shifts with timezone).
function formatShiftDate(strIso?: string | null) {
  if (!strIso) return "";
  const [strYear, strMonth, strDay] = strIso.slice(0, 10).split("-");
  const strMonthName = lstMonthShort[Number(strMonth) - 1];
  return strMonthName ? `${strDay} ${strMonthName} ${strYear}` : strIso;
}

// Shown in any grid cell that has no value, instead of "0h 00m" / "0 min".
const strEmptyCell = "—";

function formatWorkedDuration(decHours?: number | null) {
  if (!decHours || Number(decHours) <= 0) return strEmptyCell;
  const intTotalMinutes = Math.max(0, Math.round(Number(decHours ?? 0) * 60));
  const intHours = Math.floor(intTotalMinutes / 60);
  const intMinutes = intTotalMinutes % 60;
  return `${intHours}h ${String(intMinutes).padStart(2, "0")}m`;
}

function formatTimeWithoutSeconds(strTime?: string | null) {
  return strTime ? strTime.slice(0, 5) : "";
}

function toSaveRow(objRow: DailyAttendanceRow): DailyAttendanceSaveRow {
  return { intEmployeeID: objRow.intEmployeeID, strStatus: objRow.strStatus ?? "absent", tmFirstIn: formatTimeWithoutSeconds(objRow.strFirstIn) || null, tmLastOut: formatTimeWithoutSeconds(objRow.strLastOut) || null,
    decWorkedHours: objRow.decWorkedHours, intLateMinutes: objRow.intLateMinutes, intEarlyMinutes: objRow.intEarlyMinutes, decOtHours: objRow.decOtHours, blnIsPaid: objRow.blnIsPaid, strRemark: objRow.strRemark };
}

const lstStatusLabels: Record<string, string> = { present: "Present", half_day: "Half Day", on_leave: "On Leave", on_duty: "On Duty", weekly_off: "Weekly Off", holiday: "Holiday", absent: "Absent", lwp: "LWP" };

type DailyKpiKey = "all" | "present" | "half_day" | "on_leave" | "absent" | "off" | "attention" | "late" | "early" | "ot";
type DailyOptionalColumnKey = "entity" | "department" | "shiftTiming" | "location" | "lateMinutes" | "arrivalStatus" | "otHours" | "paidDay" | "remarks";
// Days with these statuses never need review for punches: nothing is expected from the employee.
const setNoReviewStatuses = new Set(["weekly_off", "holiday", "on_leave", "lwp", "on_duty"]);

// Why a row needs a reviewer's attention before the day is finalized (null = nothing to review).
function getAttentionReason(objRow: DailyAttendanceRow): { strKey: string; strDefault: string; strSuffix?: string } | null {
  if (setNoReviewStatuses.has(objRow.strStatus ?? "")) return null;
  const blnHasIn = Boolean(objRow.strFirstIn);
  const blnHasOut = Boolean(objRow.strLastOut);
  // Needs Attention is strictly a missing-punch flag; lateness is visible in Late Minutes / Arrival Status.
  if (blnHasIn !== blnHasOut) return blnHasIn ? { strKey: "attention_missing_out", strDefault: "Missing out punch" } : { strKey: "attention_missing_in", strDefault: "Missing in punch" };
  return null;
}

type AttendancePocPanelProps = {
  strView: "policy" | "daily";
  /** Shift Assignment page: open straight on the Assign / Roster workspace instead of the Shifts list. */
  strInitialWorkspace?: "assignment";
};

export default function AttendancePocPanel({ strView, strInitialWorkspace }: AttendancePocPanelProps) {
  const router = useRouter();
  const { t } = useModuleLabels("attendance", "Unable to load attendance labels.");
  const { blnLoading: blnRightsLoading, objRights } = useModuleActionAccess(["ATTENDANCE_POLICY", "DAILY_ATTENDANCE", "ATTENDANCE", "ATTENDANCE_MANAGEMENT"]);
  const { objPolicyList, lstDailyRows, blnLoading, blnSaving, strError, loadPolicies, getPolicy, savePolicy, loadDaily, bulkFillRange, saveOverride, finalizeAttendance, listPolicyAssignmentEmployees, listPolicyAssignmentHistory, assignAttendancePolicy } = useAttendancePoc(false);
  // "Apply leave" on the row menu (absent employees only): opens the HR on-behalf leave dialog. Same rule as the Employee Attendance day menu.
  const [objApplyLeave, setObjApplyLeave] = useState<{ intEmployeeID: number; strEmployeeName: string; strEmployeeCode: string; strDate: string } | null>(null);
  const { objRights: objLeaveRights } = useActionRights();
  const blnCanApplyLeaveOnBehalf = Object.entries(objLeaveRights.dicAllowedActions ?? {}).some(([strModuleCode, lstActions]) => {
    const strModule = strModuleCode.toUpperCase().replaceAll("-", "_").replaceAll(" ", "_");
    return strModule.includes("LEAVE") && !strModule.startsWith("ESS")
      && (lstActions ?? []).some((strAction) => ["MANAGE", "ADD", "EDIT", "APPROVE", "LEAVE_MANAGE", "LEAVE_APPROVE", "LEAVE_OVERRIDE"].includes(String(strAction).toUpperCase()));
  });
  // Shift list and shift assignment/roster only load once the user clicks Search.
  const [blnPolicySearched, setBlnPolicySearched] = useState(false);
  const [blnShiftSearched, setBlnShiftSearched] = useState(false);
  const [strPolicyWorkspace, setStrPolicyWorkspace] = useState<"list" | "editor" | "assignment" | "roster">(strInitialWorkspace ?? "list");
  const [intPolicyID, setIntPolicyID] = useState<number | null>(null);
  const [blnPolicyViewMode, setBlnPolicyViewMode] = useState(false);
  const [strPolicySearch, setStrPolicySearch] = useState(""); const [strPolicyStatus, setStrPolicyStatus] = useState("");
  const [lstAssignmentEmployees, setLstAssignmentEmployees] = useState<AttendancePolicyAssignmentEmployee[]>([]);
  const [lstAssignmentHistory, setLstAssignmentHistory] = useState<AttendancePolicyAssignmentHistory[]>([]);
  const [lstPolicyUsageEmployees, setLstPolicyUsageEmployees] = useState<AttendancePolicyAssignmentEmployee[]>([]);
  const [lstAssignmentPolicies, setLstAssignmentPolicies] = useState<AttendancePolicy[]>([]);
  const dicAssignmentPolicyByID = useMemo(() => new Map(lstAssignmentPolicies.map((objPolicy) => [objPolicy.intID, objPolicy])), [lstAssignmentPolicies]);
  // Current Shift column: shift name with its timings; employees without an assignment follow the company default shift.
  function getCurrentShiftLabel(objEmployee: AttendancePolicyAssignmentEmployee) {
    if (objEmployee.intCurrentPolicyID) {
      const objPolicy = dicAssignmentPolicyByID.get(objEmployee.intCurrentPolicyID);
      return objPolicy ? formatShiftLabel(objPolicy) : (objEmployee.strCurrentPolicyName ?? objEmployee.strCurrentPolicyCode ?? "");
    }
    const strDefault = t("company_default", "Company Default");
    const strTimings = formatShiftTimings(lstAssignmentPolicies.find((objPolicy) => objPolicy.blnIsDefault && objPolicy.blnIsActive));
    return strTimings ? `${strDefault} (${strTimings})` : strDefault;
  }
  const [lstSelectedEmployeeIDs, setLstSelectedEmployeeIDs] = useState<number[]>([]);
  // Shared search card: objShiftFilters is what is typed, objAppliedShiftFilters what the last Search used.
  const [objShiftFilters, setObjShiftFilters] = useState<ShiftAssignmentFilters>(objDefaultShiftAssignmentFilters);
  const [objAppliedShiftFilters, setObjAppliedShiftFilters] = useState<ShiftAssignmentFilters>(objDefaultShiftAssignmentFilters);
  const [lstAssignmentEmployeeOptions, setLstAssignmentEmployeeOptions] = useState<AttendancePolicyAssignmentEmployee[]>([]);
  const [blnAssignmentLoading, setBlnAssignmentLoading] = useState(strInitialWorkspace === "assignment");
  const [intAssignmentPolicyID, setIntAssignmentPolicyID] = useState<number | "">("");
  const [strAssignmentEffectiveFrom, setStrAssignmentEffectiveFrom] = useState(strToday);
  const [strAssignmentEffectiveTo, setStrAssignmentEffectiveTo] = useState("");
  const [strAssignmentReason, setStrAssignmentReason] = useState("");
  const [blnAssignmentHistoryOpen, setBlnAssignmentHistoryOpen] = useState(false);
  const [blnShiftImportOpen, setBlnShiftImportOpen] = useState(false);
  const [lstDepartmentOptions, setLstDepartmentOptions] = useState<Array<[number, string]>>([]);
  const [lstLanguageOptions, setLstLanguageOptions] = useState<Array<{ intID: number; strLabel: string; strCode?: string | null }>>([]);
  const [lstLeaveTypeOptions, setLstLeaveTypeOptions] = useState<LeaveTypeDto[]>([]);
  const [blnPolicyTranslating, setBlnPolicyTranslating] = useState(false);
  const [strDate, setStrDate] = useState(strToday); const [intEmployee, setIntEmployee] = useState<number | "">("");
  const [strAppliedEmployee, setStrAppliedEmployee] = useState("");
  const [lstEmployeeOptions, setLstEmployeeOptions] = useState<Array<{ intID: number; strLabel: string; strCode: string }>>([]);
  const [intDepartment, setIntDepartment] = useState<number | "">(""); const [intLocation, setIntLocation] = useState<number | "">("");
  const [lstEditableRows, setLstEditableRows] = useState<DailyAttendanceRow[]>([]);
  const [objToast, setObjToast] = useState({ blnOpen: false, strMessage: "", strSeverity: "success" as "success" | "error" });
  const [blnFillDialogOpen, setBlnFillDialogOpen] = useState(false); const [intFillEmployeeID, setIntFillEmployeeID] = useState<number | "">("");
  const [strFillFromDate, setStrFillFromDate] = useState(""); const [strFillToDate, setStrFillToDate] = useState("");
  const [strFillStatus, setStrFillStatus] = useState(""); const [blnFillSkipResolved, setBlnFillSkipResolved] = useState(true);
  const [blnFillOverwrite, setBlnFillOverwrite] = useState(false); const [blnFillSubmitting, setBlnFillSubmitting] = useState(false);
  const [objOverrideRow, setObjOverrideRow] = useState<DailyAttendanceRow | null>(null);
  const [strOverrideStatus, setStrOverrideStatus] = useState("present"); const [strOverrideFirstIn, setStrOverrideFirstIn] = useState("");
  const [strOverrideLastOut, setStrOverrideLastOut] = useState(""); const [strOverrideRemark, setStrOverrideRemark] = useState("");
  const [blnOverrideSubmitting, setBlnOverrideSubmitting] = useState(false);
  const [blnFinalizeConfirmOpen, setBlnFinalizeConfirmOpen] = useState(false); const [blnFinalizeSubmitting, setBlnFinalizeSubmitting] = useState(false);
  const [objFinalizeResult, setObjFinalizeResult] = useState<DailyAttendanceFinalizeResult | null>(null);
  const [blnDetailLoading, setBlnDetailLoading] = useState(false);
  const [strKpiFilter, setStrKpiFilter] = useState<DailyKpiKey>("all");
  // Late Minutes, Arrival Status and OT Hours are on by default; the rest stay opt-in via "Add columns".
  const [lstVisibleDailyColumns, setLstVisibleDailyColumns] = useState<DailyOptionalColumnKey[]>(["entity", "department", "shiftTiming", "lateMinutes", "arrivalStatus", "otHours"]);
  const [intEntity, setIntEntity] = useState<number | "">("");
  const [intStatusFilter, setIntStatusFilter] = useState<number | "">("");
  // Status is filtered client-side, but only takes effect on Search like every other filter.
  const [strAppliedStatus, setStrAppliedStatus] = useState("");
  const [blnFiltersApplied, setBlnFiltersApplied] = useState(false);
  // The daily list is fetched once on open (it feeds the filter dropdown options) but is only shown
  // after the user clicks Search. blnDailyRequested drives the loading skeleton; blnDailySearched
  // reveals the rows once that search has returned.
  const [blnDailyRequested, setBlnDailyRequested] = useState(false);
  const [blnDailySearched, setBlnDailySearched] = useState(false);
  const [lstEntityOptions, setLstEntityOptions] = useState<Array<{ intID: number; strLabel: string }>>([]);
  const [objRowMenu, setObjRowMenu] = useState<{ intTop: number; intLeft: number; objRow: DailyAttendanceRow } | null>(null);
  // Import Review: rows an import could not apply + employee codes not in the HRMS. Uses only the
  // Daily Attendance rights, so it does not depend on the Attendance Exceptions screen's rights.
  const [blnImportReviewOpen, setBlnImportReviewOpen] = useState(false);
  const [intImportReviewTab, setIntImportReviewTab] = useState(0);
  const [lstImportIssues, setLstImportIssues] = useState<ImportIssue[]>([]);
  const [intImportIssueCount, setIntImportIssueCount] = useState(0);
  const [intUnmatchedCount, setIntUnmatchedCount] = useState(0);
  // True while an import is validating/committing, so the grid shows its skeleton instead of a blocking overlay.
  const [blnImportBusy, setBlnImportBusy] = useState(false);
  const [intPickFileRequest, setIntPickFileRequest] = useState(0);
  const [objIssueMenu, setObjIssueMenu] = useState<{ intTop: number; intLeft: number; objIssue: ImportIssue } | null>(null);
  const blnActionWorking = blnSaving || blnDetailLoading || blnOverrideSubmitting || blnFinalizeSubmitting || blnFillSubmitting;
  const { control, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm<AttendancePolicyFormValues>({ resolver: yupResolver(objPolicySchema) as Resolver<AttendancePolicyFormValues>, defaultValues: getEmptyPolicy() });
  const strPattern = watch("strWeeklyOffPattern"); const blnOtEnabled = watch("blnOtEnabled"); const blnLateDeductionEnabled = watch("blnLateDeductionEnabled");
  const blnOtCompOffConversionEnabled = watch("blnOtCompOffConversionEnabled");

  const lstDepartmentsFromDailyRows = useMemo(() => Array.from(new Map(lstDailyRows.filter((objRow) => objRow.intDepartmentID).map((objRow): [number, string] => [objRow.intDepartmentID as number, objRow.strDepartmentName ?? ""])).entries()), [lstDailyRows]);
  const lstDepartments = lstDepartmentOptions.length > 0 ? lstDepartmentOptions : lstDepartmentsFromDailyRows;
  const lstLocations = useMemo(() => Array.from(new Map(lstDailyRows.filter((objRow) => objRow.intLocationID).map((objRow): [number, string] => [objRow.intLocationID as number, objRow.strLocationName ?? ""])).entries()), [lstDailyRows]);
  const lstFillEmployeeOptions = useMemo(() => Array.from(new Map(lstDailyRows.map((objRow) => [objRow.intEmployeeID, `${objRow.strEmployeeCode} - ${objRow.strEmployeeName}`])).entries()), [lstDailyRows]);

  useEffect(() => {
    if (strView !== "policy") return;
    let blnMounted = true;
    void Promise.allSettled([masterApiService.getDepartments(), masterApiService.getDepartmentFormOptions(), leaveService.listLeaveTypes()])
      .then(([objDepartmentResult, objOptionResult, objLeaveTypeResult]) => {
        if (!blnMounted) return;
        setLstDepartmentOptions(objDepartmentResult.status === "fulfilled" ? objDepartmentResult.value.Data.filter((objDepartment) => objDepartment.blnIsActive).map((objDepartment) => [objDepartment.intID, objDepartment.strDepartmentName]) : []);
        setLstLanguageOptions(objOptionResult.status === "fulfilled" ? objOptionResult.value.Data.lstLanguages : []);
        setLstLeaveTypeOptions(objLeaveTypeResult.status === "fulfilled" ? objLeaveTypeResult.value.filter((objLeaveType) => objLeaveType.blnIsActive) : []);
      });
    return () => { blnMounted = false; };
  }, [strView]);

  useEffect(() => { setLstEditableRows(blnDailySearched ? lstDailyRows : []); }, [lstDailyRows, blnDailySearched]);
  // Load once when the daily view opens; later filter changes (date, department, ...) only apply on Search.
  // A link with ?date=YYYY-MM-DD (and optional &entity=ID), e.g. from the HR dashboard, opens and searches that date directly.
  useEffect(() => {
    if (strView !== "daily") return;
    const objParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const strLinkDate = objParams?.get("date") ?? "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(strLinkDate)) {
      const intLinkEntity = Number(objParams?.get("entity") || 0);
      const intEntityValue: number | "" = Number.isInteger(intLinkEntity) && intLinkEntity > 0 ? intLinkEntity : "";
      setStrDate(strLinkDate);
      setIntEntity(intEntityValue);
      void searchDaily(strLinkDate, intEntityValue);
      return;
    }
    void loadDaily({ strDate });
  }, [loadDaily, strView]); // eslint-disable-line react-hooks/exhaustive-deps
  // Keep the employee dropdown complete: only refresh its options from rows that were not narrowed by an employee filter.
  useEffect(() => {
    if (strAppliedEmployee !== "") return;
    setLstEmployeeOptions(Array.from(new Map(lstDailyRows.map((objRow) => [objRow.intEmployeeID, { intID: objRow.intEmployeeID, strLabel: objRow.strEmployeeName, strCode: objRow.strEmployeeCode }])).values()));
  }, [lstDailyRows]); // eslint-disable-line react-hooks/exhaustive-deps
  // Entity options come from the full (unfiltered) employee list so the dropdown never shrinks after a search.
  useEffect(() => {
    if (blnFiltersApplied) return;
    setLstEntityOptions(Array.from(new Map(lstDailyRows.filter((objRow) => objRow.intEntityID).map((objRow): [number, string] => [objRow.intEntityID as number, objRow.strEntityName ?? ""])).entries()).map(([intID, strLabel]) => ({ intID, strLabel })));
  }, [lstDailyRows]); // eslint-disable-line react-hooks/exhaustive-deps
  async function loadImportReview() {
    // The backend caps a page at 100 rows, so pull every page and let the grid paginate them.
    const fetchAllIssues = async () => {
      const objFirst = await attendanceService.listImportIssues(1, 100);
      const lstAll = [...objFirst.lstItems];
      for (let intPage = 2; lstAll.length < objFirst.intTotal && intPage <= 50; intPage += 1) {
        const objNext = await attendanceService.listImportIssues(intPage, 100);
        if (objNext.lstItems.length === 0) break;
        lstAll.push(...objNext.lstItems);
      }
      return { lstItems: lstAll, intTotal: objFirst.intTotal };
    };
    const [objIssues, objUnmatched] = await Promise.allSettled([fetchAllIssues(), attendanceService.listUnmatchedImportEmployees("PENDING", undefined, 1, 1)]);
    if (objIssues.status === "fulfilled") { setLstImportIssues(objIssues.value.lstItems); setIntImportIssueCount(objIssues.value.intTotal); }
    if (objUnmatched.status === "fulfilled") setIntUnmatchedCount(objUnmatched.value.intTotal);
  }
  useEffect(() => { if (strView === "daily") void loadImportReview(); }, [strView]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (strInitialWorkspace === "assignment") void openAssignment(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function showToast(strMessage: string, strSeverity: "success" | "error") { setObjToast({ blnOpen: true, strMessage, strSeverity }); }
  async function loadPolicyUsage(intID: number | null) {
    if (!intID) {
      setLstAssignmentHistory([]);
      setLstPolicyUsageEmployees([]);
      return;
    }
    const [objHistoryResult, objEmployeeResult] = await Promise.allSettled([
      listPolicyAssignmentHistory({ intPolicyID: intID }),
      listPolicyAssignmentEmployees({ intCurrentPolicyID: intID, strEmployeeStatus: "All" }),
    ]);
    setLstAssignmentHistory(objHistoryResult.status === "fulfilled" ? objHistoryResult.value : []);
    setLstPolicyUsageEmployees(objEmployeeResult.status === "fulfilled" ? objEmployeeResult.value.filter((objEmployee) => objEmployee.intCurrentPolicyID === intID) : []);
  }
  async function openPolicy(intID: number | null, blnViewMode = false) {
    setBlnDetailLoading(true);
    try {
      setIntPolicyID(intID);
      setBlnPolicyViewMode(blnViewMode);
      const objPolicy = intID ? await getPolicy(intID) : getEmptyPolicy();
      reset(objPolicy);
      await loadPolicyUsage(intID);
      setStrPolicyWorkspace("editor");
    } catch (objError) {
      showToast(objError instanceof Error ? objError.message : t("load_shift_failed", "Unable to load shift."), "error");
    } finally {
      setBlnDetailLoading(false);
    }
  }
  async function submitPolicy(objValues: AttendancePolicyFormValues) { try { await savePolicy(intPolicyID, { ...objValues, decOtMinHours: objValues.blnOtEnabled ? objValues.decOtMinHours : 0 }); setStrPolicyWorkspace("list"); setBlnPolicySearched(true); await loadPolicies({ strSearch: strPolicySearch, blnIsActive: strPolicyStatus === "" ? undefined : strPolicyStatus === "active", intPage: 1, intPageSize: 200 }); showToast(t("shift_saved", "Shift saved."), "success"); } catch (objError) { showToast(objError instanceof Error ? objError.message : t("save_failed", "Save failed."), "error"); } }
  async function openAssignment(intSelectedPolicyID: number | null) {
    // Opening the tab shows the grid skeleton only; the page-wide blocking loader is reserved for saves.
    setBlnAssignmentLoading(true);
    try {
      setIntPolicyID(intSelectedPolicyID);
      setIntAssignmentPolicyID(intSelectedPolicyID ?? "");
      setLstSelectedEmployeeIDs([]);
      setStrPolicyWorkspace("assignment");
      // The policy list screen is paginated (10 per page); the assignment pickers need every policy.
      try { setLstAssignmentPolicies((await attendanceService.listPolicies({ intPage: 1, intPageSize: 200 })).lstItems); }
      catch (objPolicyError) { showToast(objPolicyError instanceof Error ? objPolicyError.message : t("load_shifts_failed", "Unable to load shifts."), "error"); }
      const objFilters: ShiftAssignmentFilters = { ...objAppliedShiftFilters, intEmployeeID: "", intCurrentPolicyID: "" };
      setObjShiftFilters(objFilters);
      setObjAppliedShiftFilters(objFilters);
      // Full employee list (any status) feeds the searchable Employee dropdown.
      void attendanceService.listPolicyAssignmentEmployees({ strEmployeeStatus: "All" }).then(setLstAssignmentEmployeeOptions).catch(() => setLstAssignmentEmployeeOptions([]));
      // Employees are not fetched here; the grid loads when the user clicks Search.
      setBlnShiftSearched(false);
      setLstAssignmentEmployees([]);
    } finally {
      setBlnAssignmentLoading(false);
    }
  }
  function getShiftEmployeeCode(objFilters: ShiftAssignmentFilters) {
    // The employee dropdown selects one person; the list endpoints filter by employee code.
    return lstAssignmentEmployeeOptions.find((objOption) => objOption.intEmployeeID === objFilters.intEmployeeID)?.strEmployeeCode ?? "";
  }
  async function loadAssignments(objFilters: ShiftAssignmentFilters = objAppliedShiftFilters) {
    setBlnAssignmentLoading(true);
    const intPolicyFilter = objFilters.intCurrentPolicyID;
    try {
      const lstEmployees = await listPolicyAssignmentEmployees({ strSearch: getShiftEmployeeCode(objFilters), intEntityID: objFilters.intEntityID || undefined, intDepartmentID: objFilters.intDepartmentID || undefined, intDesignationID: objFilters.intDesignationID || undefined, intCurrentPolicyID: intPolicyFilter || undefined, strEmployeeStatus: objFilters.strEmployeeStatus });
      setLstAssignmentEmployees(lstEmployees);
      try {
        setLstAssignmentHistory(await listPolicyAssignmentHistory({ intPolicyID: intPolicyFilter === "" ? undefined : intPolicyFilter }));
      } catch {
        setLstAssignmentHistory([]);
      }
    } catch (objError) {
      showToast(objError instanceof Error ? objError.message : t("assignment_load_failed", "Unable to load assignments."), "error");
    } finally {
      setBlnAssignmentLoading(false);
    }
  }
  async function submitAssignment() {
    if (!intAssignmentPolicyID || lstSelectedEmployeeIDs.length === 0) { showToast(t("assignment_required_shift", "Select employees and a shift."), "error"); return; }
    try {
      const objResult = await assignAttendancePolicy({ lstEmployeeIDs: lstSelectedEmployeeIDs, intAttendancePolicyID: intAssignmentPolicyID, dtEffectiveFrom: strAssignmentEffectiveFrom, dtEffectiveTo: strAssignmentEffectiveTo || null, strAssignmentReason: strAssignmentReason || null, blnReplaceExisting: true });
      showToast(t("assignment_saved", `${objResult.intAssignedCount} employee assignments saved.`), "success");
      setLstAssignmentHistory(objResult.lstAssignments ?? []);
      await loadAssignments();
      await loadPolicies({ strSearch: strPolicySearch, blnIsActive: strPolicyStatus === "" ? undefined : strPolicyStatus === "active", intPage: 1, intPageSize: 200 });
    } catch (objError) {
      showToast(objError instanceof Error ? objError.message : t("assignment_failed", "Assignment failed."), "error");
    }
  }
  async function searchPolicies() { setBlnPolicySearched(true); await loadPolicies({ strSearch: strPolicySearch, blnIsActive: strPolicyStatus === "" ? undefined : strPolicyStatus === "active", intPage: 1, intPageSize: 200 }); }
  async function searchDaily(strDateOverride?: string, intEntityOverride?: number | "") {
    const intSearchEntity = intEntityOverride !== undefined ? intEntityOverride : intEntity;
    const strEmployeeCode = lstEmployeeOptions.find((objOption) => objOption.intID === intEmployee)?.strCode ?? "";
    setStrAppliedEmployee(strEmployeeCode);
    setStrAppliedStatus(intStatusFilter === "" ? "" : lstStatusFilterKeys[Number(intStatusFilter) - 1] ?? "");
    setBlnFiltersApplied(intSearchEntity !== "" || intDepartment !== "" || intLocation !== "" || strEmployeeCode !== "");
    setStrKpiFilter("all");
    setBlnDailyRequested(true);
    await loadDaily({ strDate: strDateOverride ?? strDate, intDepartmentID: intDepartment === "" ? undefined : intDepartment, intLocationID: intLocation === "" ? undefined : intLocation, intEntityID: intSearchEntity === "" ? undefined : intSearchEntity, strSearch: strEmployeeCode });
    setBlnDailySearched(true);
  }
  async function clearPolicySearch() {
    setBlnPolicySearched(false);
    setStrPolicySearch("");
    setStrPolicyStatus("");
    await loadPolicies({ intPage: 1, intPageSize: 200 });
  }
  async function clearDailySearch() {
    setIntDepartment("");
    setIntLocation("");
    setIntEmployee("");
    setIntEntity("");
    setIntStatusFilter("");
    setStrAppliedStatus("");
    setBlnFiltersApplied(false);
    setStrAppliedEmployee("");
    setStrKpiFilter("all");
    // Back to the "select filters and click Search" state; the reload only refreshes dropdown options.
    setBlnDailyRequested(false);
    setBlnDailySearched(false);
    await loadDaily({ strDate });
  }
  function openOverrideDialog(objRow: DailyAttendanceRow) {
    setObjOverrideRow(objRow);
    setStrOverrideStatus(objRow.strStatus ?? "absent");
    setStrOverrideFirstIn(formatTimeWithoutSeconds(objRow.strFirstIn));
    setStrOverrideLastOut(formatTimeWithoutSeconds(objRow.strLastOut));
    setStrOverrideRemark("");
  }

  async function submitOverride() {
    if (!objOverrideRow) return;
    if (!strOverrideRemark.trim()) { showToast(t("override_reason_required", "An override reason is required."), "error"); return; }
    setBlnOverrideSubmitting(true);
    try {
      const objPayload = { ...toSaveRow(objOverrideRow), strStatus: strOverrideStatus, tmFirstIn: strOverrideFirstIn || null, tmLastOut: strOverrideLastOut || null, strRemark: strOverrideRemark.trim(), dtWorkDate: strDate };
      await saveOverride(objPayload);
      setObjOverrideRow(null);
      showToast(t("override_saved", "Attendance override saved."), "success");
      await searchDaily();
    } catch (objError) {
      showToast(objError instanceof Error ? objError.message : t("save_failed", "Save failed."), "error");
    } finally {
      setBlnOverrideSubmitting(false);
    }
  }

  async function submitFinalize() {
    setBlnFinalizeSubmitting(true);
    try {
      const objResult = await finalizeAttendance({ dtWorkDate: strDate, intDepartmentID: intDepartment === "" ? undefined : intDepartment, intLocationID: intLocation === "" ? undefined : intLocation, intEntityID: intEntity === "" ? undefined : intEntity });
      setBlnFinalizeConfirmOpen(false);
      setObjFinalizeResult(objResult);
      await searchDaily();
    } catch (objError) {
      showToast(objError instanceof Error ? objError.message : t("finalize_failed", "Unable to finalize attendance for the selected date."), "error");
    } finally {
      setBlnFinalizeSubmitting(false);
    }
  }

  function openFillDialog() {
    const objSelectedDate = new Date(`${strDate}T00:00:00`);
    const intYear = objSelectedDate.getFullYear(); const intMonth = objSelectedDate.getMonth();
    const toIso = (objDate: Date) => objDate.toISOString().slice(0, 10);
    setStrFillFromDate(toIso(new Date(intYear, intMonth, 1)));
    setStrFillToDate(toIso(new Date(intYear, intMonth + 1, 0)));
    setIntFillEmployeeID("");
    setStrFillStatus(""); setBlnFillSkipResolved(true); setBlnFillOverwrite(false);
    setBlnFillDialogOpen(true);
  }

  async function submitFillRange() {
    if (!intFillEmployeeID || !strFillFromDate || !strFillToDate || !strFillStatus) return;
    setBlnFillSubmitting(true);
    try {
      const objResult = await bulkFillRange({
        intEmployeeID: Number(intFillEmployeeID),
        dtFromDate: strFillFromDate,
        dtToDate: strFillToDate,
        strDefaultStatus: strFillStatus,
        blnSkipResolvedDays: blnFillSkipResolved,
        blnOverwriteExisting: blnFillOverwrite,
      });
      setBlnFillDialogOpen(false);
      const dicSkipReasonCounts: Record<string, number> = {};
      (objResult.lstSkipped ?? []).forEach((objSkip) => {
        dicSkipReasonCounts[objSkip.strReason] = (dicSkipReasonCounts[objSkip.strReason] ?? 0) + 1;
      });
      const strSkipBreakdown = Object.entries(dicSkipReasonCounts)
        .map(([strReason, intCount]) => `${intCount} ${t(`fill_skip_reason_${strReason}`, strReason.replaceAll("_", " "))}`)
        .join(", ");
      showToast(
        t(
          "generate_attendance_result",
          `${objResult.intCreatedCount} day(s) created${strSkipBreakdown ? `, ${objResult.intSkippedCount} skipped (${strSkipBreakdown})` : ""}.`,
        ),
        "success",
      );
      await searchDaily();
    } catch (objError) {
      showToast(objError instanceof Error ? objError.message : t("generate_attendance_failed", "Unable to generate attendance for the selected range."), "error");
    } finally {
      setBlnFillSubmitting(false);
    }
  }

  const nodeFillDialogContent = <Grid container spacing={1.5} sx={{ minWidth: { sm: 420 }, pt: 0.5 }}>
    <Grid item xs={12}>
      <CommonSearchableSelect
        controlId="attendance.daily.fill-month.employee.select"
        fullWidth
        label={t("employee", "Employee")}
        value={intFillEmployeeID}
        options={lstFillEmployeeOptions.map(([intID, strLabel]) => ({ intID, strLabel }))}
        onChange={(intValue) => setIntFillEmployeeID(intValue)}
        disabled={lstFillEmployeeOptions.length === 0}
        placeholder={lstFillEmployeeOptions.length === 0 ? t("generate_attendance_no_employees", "Search and load employees for a date first.") : undefined}
      />
    </Grid>
    <Grid item xs={6}>
      <TextField data-control-id="attendance.daily.fill-month.from.input" type="date" fullWidth label={t("from_date", "From Date")} InputLabelProps={{ shrink: true }} value={strFillFromDate} onChange={(objEvent) => setStrFillFromDate(objEvent.target.value)} />
    </Grid>
    <Grid item xs={6}>
      <TextField data-control-id="attendance.daily.fill-month.to.input" type="date" fullWidth label={t("to_date", "To Date")} InputLabelProps={{ shrink: true }} value={strFillToDate} onChange={(objEvent) => setStrFillToDate(objEvent.target.value)} />
    </Grid>
    <Grid item xs={12}>
      <TextField data-control-id="attendance.daily.fill-month.status.select" select fullWidth label={t("default_status", "Default Status")} value={strFillStatus} onChange={(objEvent) => setStrFillStatus(objEvent.target.value)}>
        <MenuItem value="" disabled>{t("select_status", "Select status")}</MenuItem>
        {lstStatuses.map((strStatus) => <MenuItem key={strStatus} value={strStatus}>{t(`status_${strStatus}`, strStatus.replaceAll("_", " "))}</MenuItem>)}
      </TextField>
    </Grid>
    <Grid item xs={12}>
      <FormControlLabel control={<Checkbox data-control-id="attendance.daily.fill-month.skip-resolved.checkbox" checked={blnFillSkipResolved} onChange={(objEvent) => setBlnFillSkipResolved(objEvent.target.checked)} />} label={t("generate_attendance_skip_resolved", "Skip days already covered by approved leave, holiday, or weekly-off")} />
    </Grid>
    <Grid item xs={12}>
      <FormControlLabel control={<Checkbox data-control-id="attendance.daily.fill-month.overwrite.checkbox" checked={blnFillOverwrite} onChange={(objEvent) => setBlnFillOverwrite(objEvent.target.checked)} />} label={t("generate_attendance_overwrite", "Overwrite days that already have an attendance record")} />
    </Grid>
    <Grid item xs={12}>
      <Alert severity="info">{t("generate_attendance_notice", "Every remaining day in the range is marked with the default status above. Nothing here changes an approved leave, holiday, or weekly-off record.")}</Alert>
    </Grid>
  </Grid>;

  const lstManagementActions = Array.from(new Set([
    ...(objRights.dicAllowedActions.ATTENDANCE_MANAGEMENT ?? []),
    ...(objRights.dicAllowedActions.ATTENDANCE_POLICY ?? []),
    ...(objRights.dicAllowedActions.DAILY_ATTENDANCE ?? []),
    ...(objRights.dicAllowedActions.ATTENDANCE ?? []),
  ]));
  const setManagementActions = new Set(lstManagementActions.map((strAction) => strAction.trim().toLowerCase()));
  const blnCanView = ["view", "read", "list", "attendance_view"].some((strAction) => setManagementActions.has(strAction));
  const blnCanManage = ["manage", "add", "create", "edit", "update", "delete", "save", "attendance_manage"].some((strAction) => setManagementActions.has(strAction));
  // Generate and Finalize are separate user-group rights, off unless the group is granted them.
  const blnCanGenerate = ["generate", "attendance_generate"].some((strAction) => setManagementActions.has(strAction));
  const blnCanFinalize = ["finalize", "attendance_finalize"].some((strAction) => setManagementActions.has(strAction));
  const blnCanOverride = ["override", "attendance_correction"].some((strAction) => setManagementActions.has(strAction));
  if (blnRightsLoading) return <Box className={styles.page}><MasterBreadcrumbs strSection={t("breadcrumb_attendance", "Attendance")} strTitle={strView === "policy" ? (strInitialWorkspace === "assignment" ? t("breadcrumb_shift_assignment", "Shift Assignment") : t("breadcrumb_shifts", "Shifts")) : t("breadcrumb_daily_attendance", "Daily Attendance")} /><MasterGridSkeleton strControlId={`attendance.${strView}.list.skeleton`} intColumns={strView === "policy" ? 6 : 8} /></Box>;
  if (!blnCanView) return <Alert severity="warning">{t("permission_denied", "Attendance Management access is not available for your user group. Sign in with an HR or Administrator account.")}</Alert>;
  const nodeActionLoader = <BlockingLoader blnOpen={blnActionWorking} strLabel={t("working", "Please wait...")} />;
  const blnReadOnly = !blnCanManage;

  const lstPolicyTexts = watch("lstTexts") ?? [];
  const objCurrentPolicy = objPolicyList.lstItems.find((objPolicy) => objPolicy.intID === intPolicyID);
  const intPolicyHistoryCount = intPolicyID ? lstAssignmentHistory.filter((objHistory) => objHistory.intAttendancePolicyID === intPolicyID).length : 0;
  const intPolicyAssignedEmployeeCount = intPolicyID ? lstPolicyUsageEmployees.length : 0;
  const mapPolicyLanguages = new Map((lstLanguageOptions.length > 0 ? lstLanguageOptions : [{ intID: 1, strLabel: "English", strCode: "en" }, { intID: 2, strLabel: "Hindi", strCode: "hi" }]).map((objLanguage) => [objLanguage.intID, objLanguage]));
  lstPolicyTexts.forEach((objText) => {
    if (!mapPolicyLanguages.has(objText.intLanguageID)) mapPolicyLanguages.set(objText.intLanguageID, { intID: objText.intLanguageID, strLabel: `${t("language", "Language")} ${objText.intLanguageID}` });
  });
  const lstPolicyLanguageOptions = Array.from(mapPolicyLanguages.values());
  const intDefaultLanguageID = authHelpers.getLanguageID() ?? lstPolicyLanguageOptions.find((objLanguage) => objLanguage.strCode?.toLowerCase() === "en")?.intID ?? lstPolicyLanguageOptions[0]?.intID ?? 1;
  const objDefaultLanguage = lstPolicyLanguageOptions.find((objLanguage) => objLanguage.intID === intDefaultLanguageID) ?? lstPolicyLanguageOptions[0];
  const intSecondaryLanguageID = authHelpers.getSecondaryLanguageID();
  const objLatestAssignment = lstAssignmentHistory.find((objHistory) => objHistory.intAttendancePolicyID === intPolicyID);
  const strAssignedEmployeePreview = lstPolicyUsageEmployees.slice(0, 3).map((objEmployee) => `${objEmployee.strEmployeeCode} - ${objEmployee.strEmployeeName}`).join(", ");
  const strHistoryEmployeePreview = lstAssignmentHistory.filter((objHistory) => objHistory.intAttendancePolicyID === intPolicyID).slice(0, 3).map((objHistory) => `${objHistory.strEmployeeCode ?? "-"} - ${objHistory.strEmployeeName ?? "-"}`).join(", ");
  const strUsageSummary = intPolicyAssignedEmployeeCount > 0
    ? t("assigned_employees_count", `${intPolicyAssignedEmployeeCount} assigned employee(s)`)
    : intPolicyHistoryCount > 0
      ? t("assignment_records_count", `${intPolicyHistoryCount} assignment history record(s)`)
      : objCurrentPolicy?.blnHasAssignmentsOrUsage
        ? t("assigned_or_used", "Assigned or Used")
        : t("not_assigned_or_used", "Not Assigned or Used");

  function addPolicyTranslation() {
    const setUsedLanguageIDs = new Set([intDefaultLanguageID, ...lstPolicyTexts.map((objText) => objText.intLanguageID)]);
    const objNextLanguage = lstPolicyLanguageOptions.find((objLanguage) => !setUsedLanguageIDs.has(objLanguage.intID));
    if (!objNextLanguage) return;
    setValue("lstTexts", [...lstPolicyTexts, { intLanguageID: objNextLanguage.intID, strPolicyName: "", strDescription: null }], { shouldDirty: true });
  }

  function updatePolicyTranslation(intIndex: number, strField: "intLanguageID" | "strPolicyName" | "strDescription", objValue: number | string | null) {
    setValue("lstTexts", lstPolicyTexts.map((objText, intRowIndex) => intRowIndex === intIndex ? { ...objText, [strField]: objValue } : objText), { shouldDirty: true });
  }

  async function translatePolicyText() {
    const intTargetLanguageID = lstPolicyTexts[0]?.intLanguageID ?? lstPolicyLanguageOptions.find((objLanguage) => objLanguage.intID !== intDefaultLanguageID)?.intID;
    if (!intTargetLanguageID) return;
    setBlnPolicyTranslating(true);
    try {
      const [objNameResult, objDescriptionResult] = await Promise.all([
        masterApiService.translateMasterText({ strText: watch("strPolicyName") || "", intSourceLanguageID: intDefaultLanguageID, intTargetLanguageID }),
        watch("strDescription") ? masterApiService.translateMasterText({ strText: watch("strDescription") || "", intSourceLanguageID: intDefaultLanguageID, intTargetLanguageID }) : Promise.resolve(null),
      ]);
      const intExistingIndex = lstPolicyTexts.findIndex((objText) => objText.intLanguageID === intTargetLanguageID);
      const objTranslatedRow = { intLanguageID: intTargetLanguageID, strPolicyName: objNameResult.Data.strTranslatedText, strDescription: objDescriptionResult?.Data.strTranslatedText ?? null };
      setValue("lstTexts", intExistingIndex >= 0 ? lstPolicyTexts.map((objText, intRowIndex) => intRowIndex === intExistingIndex ? objTranslatedRow : objText) : [...lstPolicyTexts, objTranslatedRow], { shouldDirty: true });
    } catch (objError) {
      showToast(objError instanceof Error ? objError.message : t("translation_failed_shift", "Unable to translate shift text."), "error");
    } finally {
      setBlnPolicyTranslating(false);
    }
  }

  const nodeAssignmentHistoryContent = <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
    <Box sx={{ px: 2.5, pt: 2, pb: 0.5 }}>
      <Typography variant="body2" color="text.secondary">
        {t("assignment_history_help_shift", "Review employee shift changes with effective dates, source and reason.")}
      </Typography>
    </Box>
    <Box sx={{ mx: 2.5, mb: 2, border: "1px solid #d9e6ef", borderRadius: "10px", overflow: "hidden", backgroundColor: "#fff" }}>
      <Box sx={{ height: "min(68vh, 680px)", minHeight: { xs: 360, md: 460 }, overflow: "auto" }}>
        <Table stickyHeader size="small" className={styles.table} sx={{ minWidth: 860, "& th": { backgroundColor: "#f5f9fc", fontWeight: 800 }, "& td, & th": { whiteSpace: "nowrap" } }}>
          <TableHead><TableRow>{["Employee","Shift","Effective From","Effective To","Source","Reason"].map((strLabel) => <TableCell key={strLabel}>{t(`table_${strLabel.toLowerCase().replaceAll(" ","_")}`, strLabel)}</TableCell>)}</TableRow></TableHead>
          <TableBody>{lstAssignmentHistory.map((objHistory) => <TableRow key={objHistory.intID} hover><TableCell>{objHistory.strEmployeeName}</TableCell><TableCell>{objHistory.strPolicyName}</TableCell><TableCell>{formatShiftAssignmentDate(objHistory.dtEffectiveFrom)}</TableCell><TableCell>{objHistory.dtEffectiveTo ? formatShiftAssignmentDate(objHistory.dtEffectiveTo) : t("open_ended", "Open ended")}</TableCell><TableCell>{objHistory.strSourceType}</TableCell><TableCell sx={{ whiteSpace: "normal", minWidth: 220 }}>{objHistory.strAssignmentReason ?? ""}</TableCell></TableRow>)}{lstAssignmentHistory.length === 0 ? <TableRow><TableCell colSpan={6} align="center" sx={{ py: 5, color: "text.secondary", whiteSpace: "normal" }}>{t("no_assignment_history", "No assignment history found.")}</TableCell></TableRow> : null}</TableBody>
        </Table>
      </Box>
    </Box>
  </Box>;

  const nodePolicyForm = <Grid component="fieldset" disabled={blnPolicyViewMode} container spacing={1.5} sx={{
    m: 0,
    p: 0,
    border: 0,
    "& .MuiOutlinedInput-root": { borderRadius: "8px" },
    "& > .MuiGrid-item > .MuiPaper-root": {
      border: "1px solid #d9e6ef",
      borderRadius: "10px",
      boxShadow: "none",
      background: "rgba(247, 250, 253, 0.72)",
      p: 1.25,
    },
    "& > .MuiGrid-item > .MuiPaper-root > .MuiTypography-root:first-of-type": {
      color: "#173b63",
      borderBottom: "1px solid #d9e6ef",
      pb: 0.75,
      mb: 1,
    },
    "& .MuiFormControlLabel-root": { minHeight: 40, alignItems: "center" },
    "& .MuiTextField-root": { alignSelf: "start" },
  }}>
    <Grid item xs={12} lg={6}><Paper variant="outlined" sx={{ p: 1.5, height: "100%" }}><Typography fontWeight={800} sx={{ mb: 1 }}>{t("general_information", "General Information")}</Typography><Grid container spacing={1}>
      <Grid item xs={12} md={4}><Controller name="strPolicyCode" control={control} render={({ field }) => <TextField {...field} data-control-id="attendance.policy.code.input" label={t("shift_code", "Shift Code")} required fullWidth disabled={intPolicyID !== null || blnPolicyViewMode} error={!!errors.strPolicyCode} helperText={errors.strPolicyCode?.message} />} /></Grid>
      <Grid item xs={12} md={8}><Controller name="strPolicyName" control={control} render={({ field }) => <TextField {...field} value={field.value ?? ""} onChange={(objEvent) => field.onChange(toNameCase(objEvent.target.value))} data-control-id="attendance.policy.name.input" label={t("shift_name", "Shift Name")} required fullWidth error={!!errors.strPolicyName} helperText={errors.strPolicyName?.message} />} /></Grid>
      <Grid item xs={12}><Controller name="strDescription" control={control} render={({ field }) => <TextField {...field} value={field.value ?? ""} data-control-id="attendance.policy.description.input" label={t("description", "Description")} fullWidth />} /></Grid>
    </Grid></Paper></Grid>
    <Grid item xs={12} lg={6}><Paper variant="outlined" sx={{ p: 1.5, height: "100%" }}><Typography fontWeight={800} sx={{ mb: 1 }}>{t("working_hour_rules", "Working Hour Rules")}</Typography><Grid container spacing={1}>
      <Grid item xs={6} sm={4}><Controller name="strInTime" control={control} render={({ field }) => <TextField {...field} value={field.value ?? ""} data-control-id="attendance.policy.in-time.input" label={t("in_time", "Standard IN Time")} type="time" InputLabelProps={{ shrink: true }} fullWidth error={!!errors.strOutTime} />} /></Grid>
      <Grid item xs={6} sm={4}><Controller name="strOutTime" control={control} render={({ field }) => <TextField {...field} value={field.value ?? ""} data-control-id="attendance.policy.out-time.input" label={t("out_time", "Standard OUT Time")} type="time" InputLabelProps={{ shrink: true }} fullWidth error={!!errors.strOutTime} helperText={errors.strOutTime?.message} />} /></Grid>
      {([["decFullDayThresholdHours","full_day_threshold","Full-Day Threshold"],["decHalfDayThresholdHours","half_day_threshold","Half-Day Threshold"]] as const).map(([strName,strKey,strLabel]) => <Grid item xs={6} sm={4} key={strName}><Controller name={strName} control={control} render={({ field }) => <TextField {...field} data-control-id={`attendance.policy.${strName}.input`} label={t(strKey,strLabel)} type="number" fullWidth error={!!errors[strName] || !!errors.decHalfDayThresholdHours} helperText={strName === "decHalfDayThresholdHours" ? errors.decHalfDayThresholdHours?.message : undefined} inputProps={{ min: 0, step: .25 }} />} /></Grid>)}
      <Grid item xs={6} sm={4}><Controller name="intLateGraceMinutes" control={control} render={({ field }) => <TextField {...field} data-control-id="attendance.policy.late-grace.input" label={t("late_grace", "Late Arrival Grace (min)")} type="number" fullWidth />} /></Grid>
      <Grid item xs={6} sm={4}><Controller name="intEarlyDepartureGraceMinutes" control={control} render={({ field }) => <TextField {...field} data-control-id="attendance.policy.early-grace.input" label={t("early_grace", "Early Departure Grace (min)")} type="number" fullWidth />} /></Grid>
      <Grid item xs={6} sm={4}><Controller name="blnLateDeductionEnabled" control={control} render={({ field }) => <Box sx={{ border: "1px solid #d9e6ef", borderRadius: "9px", px: 1.25, height: 48, display: "flex", alignItems: "center" }}><FormControlLabel control={<Switch data-control-id="attendance.policy.late-deduction.switch" checked={field.value} onChange={field.onChange} />} label={t("late_deduction_enabled", "Late Arrival Deduction")} sx={{ m: 0 }} /></Box>} /></Grid>
      <Grid item xs={6} sm={4}><Controller name="intLateArrivalDays" control={control} render={({ field }) => <TextField {...field} value={field.value ?? ""} data-control-id="attendance.policy.late-arrival-days.input" disabled={!blnLateDeductionEnabled} label={t("late_arrival_days", "No. of Late Arrival Days")} type="number" fullWidth error={!!errors.intLateArrivalDays} helperText={errors.intLateArrivalDays?.message} />} /></Grid>
      <Grid item xs={6} sm={4}><Controller name="strLateArrivalDeductionType" control={control} render={({ field }) => <TextField {...field} value={field.value ?? ""} select data-control-id="attendance.policy.late-deduction-type.input" disabled={!blnLateDeductionEnabled} label={t("late_arrival_deduction_type", "Deduction")} fullWidth error={!!errors.strLateArrivalDeductionType || !!errors.intLateArrivalDays}><MenuItem value="HALF_DAY">{t("half_day", "Half Day")}</MenuItem><MenuItem value="FULL_DAY">{t("full_day", "Full Day")}</MenuItem></TextField>} /></Grid>
      {/* intWorkHoursRoundingMinutes and decAbsentThresholdHours stay part of the form (POC
          defaults 0) but are hidden from the UI per the latest layout request. */}
      <Box sx={{ display: "none" }}><Controller name="intWorkHoursRoundingMinutes" control={control} render={({ field }) => <input {...field} value={field.value ?? 0} />} /></Box>
      <Box sx={{ display: "none" }}><Controller name="decAbsentThresholdHours" control={control} render={({ field }) => <input {...field} value={field.value ?? 0} />} /></Box>
    </Grid>{errors.root?.message ? <Alert severity="error" sx={{ mt: 1 }}>{errors.root.message}</Alert> : null}</Paper></Grid>
    <Grid item xs={12} lg={6}><Paper variant="outlined" sx={{ p: 1.5, height: "100%" }}><Typography fontWeight={800} sx={{ mb: 1 }}>{t("punch_exception_rules", "Punch and Exception Rules")}</Typography>
      <Alert severity="info" data-control-id="attendance.policy.punch-rule.note" sx={{ "& .MuiAlert-message": { width: "100%" } }}>
        <Box component="ul" sx={{ m: 0, pl: 2.25, display: "grid", gap: 0.25 }}>
          <li>{t("punch_rule_note_1", "Both IN and OUT punches are required on a normal working day.")}</li>
          <li>{t("punch_rule_note_2", "If both punches are missing after attendance finalization, the day is marked Absent.")}</li>
          <li>{t("punch_rule_note_3", "If exactly one punch is missing, an Attendance Exception is created for regularization.")}</li>
        </Box>
      </Alert>
      {/* blnInPunchRequired/blnOutPunchRequired/strMissingPunchTreatmentCode remain part of the
          form and are submitted with their POC defaults (both required, EXCEPTION) - the
          stabilization guide hides these configurable controls from the POC UI without
          dropping the underlying policy fields. */}
      <Box sx={{ display: "none" }}>
        <Controller name="blnInPunchRequired" control={control} render={({ field }) => <Switch checked={field.value} onChange={field.onChange} />} />
        <Controller name="blnOutPunchRequired" control={control} render={({ field }) => <Switch checked={field.value} onChange={field.onChange} />} />
        <Controller name="strMissingPunchTreatmentCode" control={control} render={({ field }) => <input {...field} value={field.value ?? ""} />} />
      </Box>
    </Paper></Grid>
    <Grid item xs={12} lg={6}><Paper variant="outlined" sx={{ p: 1.5, height: "100%" }}><Typography fontWeight={800} sx={{ mb: 1 }}>{t("weekly_off_overtime", "Weekly Off and Overtime")}</Typography><Grid container spacing={1}>
      <Grid item xs={12} md={4}><Controller name="blnOtEnabled" control={control} render={({ field }) => <Box sx={{ border: "1px solid #d9e6ef", borderRadius: "9px", px: 1.25, height: 48, display: "flex", alignItems: "center" }}><FormControlLabel control={<Switch data-control-id="attendance.policy.ot.switch" checked={field.value} onChange={field.onChange} />} label={t("overtime_enabled", "Overtime")} sx={{ m: 0 }} /></Box>} /></Grid>
      <Grid item xs={12} md={4}><Controller name="decOtMinHours" control={control} render={({ field }) => <TextField {...field} data-control-id="attendance.policy.ot-min.input" disabled={!blnOtEnabled} label={t("minimum_overtime", "OT Hours per Comp-Off Day")} type="number" fullWidth />} /></Grid>
      <Grid item xs={12} md={4}><Box sx={{ border: "1px solid #d9e6ef", borderRadius: "9px", px: 1.25, height: 48, display: "flex", alignItems: "center", overflow: "hidden" }}><Typography variant="caption" color="text.secondary" noWrap>{t("weekly_off_preview", "Weekly off")}: {lstWeekdays.filter((_,intIndex) => strPattern[intIndex] === "1").join(", ") || t("none", "None")}</Typography></Box></Grid>
      <Grid item xs={12} md={4}><Controller name="blnOtCompOffConversionEnabled" control={control} render={({ field }) => <Box sx={{ border: "1px solid #d9e6ef", borderRadius: "9px", px: 1.25, height: 48, display: "flex", alignItems: "center" }}><FormControlLabel control={<Switch data-control-id="attendance.policy.ot-compoff.switch" checked={field.value} disabled={!blnOtEnabled} onChange={(objEvent) => { field.onChange(objEvent); if (!objEvent.target.checked) setValue("intCompOffLeaveTypeID", null, { shouldDirty: true }); }} />} label={t("ot_compoff_conversion_enabled", "Auto Comp-Off from OT")} sx={{ m: 0 }} /></Box>} /></Grid>
      <Grid item xs={12} md={4}>
        <Controller
          name="intCompOffLeaveTypeID"
          control={control}
          render={({ field }) => (
            <CommonSearchableSelect
              controlId="attendance.policy.ot-compoff.leave-type.select"
              value={field.value ?? ""}
              onChange={(intValue) => field.onChange(intValue === "" ? null : intValue)}
              options={lstLeaveTypeOptions.map((objLeaveType) => ({ intID: objLeaveType.intID, strLabel: objLeaveType.strTypeName }))}
              disabled={!blnOtCompOffConversionEnabled}
              label={t("compoff_leave_type", "Comp-Off Leave Type")}
              error={!!errors.intCompOffLeaveTypeID}
              helperText={errors.intCompOffLeaveTypeID?.message}
              fullWidth
            />
          )}
        />
      </Grid>
      <Grid item xs={12}><Box sx={{ border: "1px solid #d9e6ef", borderRadius: "9px", px: 1.25, py: 0.75, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.5 }}>{lstWeekdays.map((strDay,intIndex) => <FormControlLabel sx={{ mr: 1 }} key={strDay} control={<Checkbox size="small" data-control-id={`attendance.policy.weekly-off.${intIndex}.checkbox`} checked={strPattern[intIndex] === "1"} onChange={(objEvent) => { const lstPattern = strPattern.split(""); lstPattern[intIndex] = objEvent.target.checked ? "1" : "0"; setValue("strWeeklyOffPattern", lstPattern.join(""), { shouldDirty: true }); }} />} label={t(`weekday_${strDay.toLowerCase()}`,strDay)} />)}</Box></Grid>
    </Grid></Paper></Grid>
    <Grid item xs={12} lg={6}><Paper variant="outlined" sx={{ p: 1.5, height: "100%" }}><Typography fontWeight={800} sx={{ mb: 1 }}>{t("effective_dates_status", "Effective Dates and Status")}</Typography><Grid container spacing={1} alignItems="center"><Grid item xs={12} md={6}><Controller name="dtEffectiveFrom" control={control} render={({ field }) => <TextField {...field} data-control-id="attendance.policy.effective-from.input" type="date" label={t("effective_from", "Effective From")} InputLabelProps={{ shrink: true }} fullWidth />} /></Grid><Grid item xs={12} md={6}><Controller name="dtEffectiveTo" control={control} render={({ field }) => <TextField {...field} value={field.value ?? ""} data-control-id="attendance.policy.effective-to.input" type="date" label={t("effective_to", "Effective To")} InputLabelProps={{ shrink: true }} fullWidth error={!!errors.dtEffectiveTo} helperText={errors.dtEffectiveTo?.message} />} /></Grid><Grid item xs={12} md={6}><Controller name="blnIsDefault" control={control} render={({ field }) => <Box sx={{ border: "1px solid #d9e6ef", borderRadius: "9px", px: 1.25, height: 48, display: "flex", alignItems: "center" }}><FormControlLabel control={<Switch data-control-id="attendance.policy.default.switch" checked={field.value} onChange={field.onChange} />} label={t("default_policy", "Default")} sx={{ m: 0 }} /></Box>} /></Grid><Grid item xs={12} md={6}><Controller name="blnIsActive" control={control} render={({ field }) => <Box sx={{ border: "1px solid #d9e6ef", borderRadius: "9px", px: 1.25, height: 48, display: "flex", alignItems: "center" }}><FormControlLabel control={<Switch data-control-id="attendance.policy.active.switch" checked={field.value} onChange={field.onChange} />} label={t("active", "Active")} sx={{ m: 0 }} /></Box>} /></Grid><Grid item xs={12}><Controller name="strRemarks" control={control} render={({ field }) => <TextField {...field} value={field.value ?? ""} data-control-id="attendance.policy.remarks.input" label={t("remarks", "Remarks")} fullWidth />} /></Grid></Grid></Paper></Grid>
    {intSecondaryLanguageID ? <Grid item xs={12} lg={6}><Paper variant="outlined" sx={{ p: 1.5, minHeight: 245 }}><Box sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 1.5, mb: 1 }}><Box><Typography fontWeight={800}>{t("multilingual_text", "Multilingual Text")}</Typography><Typography variant="body2" color="text.secondary">{t("shift_translation_help", "Add translated shift names and descriptions for supported languages.")}</Typography></Box><Stack direction="row" spacing={1}><Button data-control-id="attendance.policy.translation.add.button" className={styles.secondaryButton} startIcon={<AddRoundedIcon />} disabled={blnPolicyViewMode || lstPolicyTexts.length + 1 >= lstPolicyLanguageOptions.length} onClick={addPolicyTranslation}>{t("add_language", "Add Language")}</Button><Button data-control-id="attendance.policy.translation.ai.button" className={styles.primaryButton} disabled={blnPolicyViewMode || blnPolicyTranslating || !watch("strPolicyName")} onClick={() => void translatePolicyText()}>{blnPolicyTranslating ? <DottedLoader intSize={18} sx={{ color: "#fff" }} /> : t("ai_translate", "AI Translate")}</Button></Stack></Box><Box sx={{ display: "grid", gap: 1.2 }}><Box sx={{ display: "grid", gap: 1.2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", md: "minmax(0,.8fr) minmax(0,1.1fr) minmax(0,1.2fr)" }, border: "1px solid #d9e6ef", borderRadius: "12px", p: 1.2, backgroundColor: "#f8fafc" }}><TextField data-control-id="attendance.policy.translation.base.language.input" label={t("language", "Language")} value={objDefaultLanguage?.strLabel ?? t("english", "English")} disabled fullWidth /><Controller name="strPolicyName" control={control} render={({ field }) => <TextField {...field} value={field.value ?? ""} onChange={(objEvent) => field.onChange(toNameCase(objEvent.target.value))} data-control-id="attendance.policy.translation.base.name.input" label={t("shift_name", "Shift Name")} disabled={blnPolicyViewMode} fullWidth />} /><Controller name="strDescription" control={control} render={({ field }) => <TextField {...field} value={field.value ?? ""} data-control-id="attendance.policy.translation.base.description.input" label={t("description", "Description")} disabled={blnPolicyViewMode} fullWidth />} /></Box>{lstPolicyTexts.map((objText, intIndex) => <Box key={`${objText.intLanguageID}-${intIndex}`} sx={{ display: "grid", gap: 1.2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", md: "minmax(0,.8fr) minmax(0,1.1fr) minmax(0,1.2fr)" }, border: "1px solid #d9e6ef", borderRadius: "12px", p: 1.2, backgroundColor: "#f8fafc" }}><TextField data-control-id={`attendance.policy.translation.${intIndex}.language.select`} select label={t("language", "Language")} value={objText.intLanguageID} onChange={(objEvent) => updatePolicyTranslation(intIndex, "intLanguageID", Number(objEvent.target.value))} disabled={blnPolicyViewMode} fullWidth>{lstPolicyLanguageOptions.filter((objLanguage) => objLanguage.intID === objText.intLanguageID || (objLanguage.intID !== intDefaultLanguageID && !lstPolicyTexts.some((objExisting, intExistingIndex) => intExistingIndex !== intIndex && objExisting.intLanguageID === objLanguage.intID))).map((objLanguage) => <MenuItem key={objLanguage.intID} value={objLanguage.intID}>{objLanguage.strLabel}</MenuItem>)}</TextField><TextField data-control-id={`attendance.policy.translation.${intIndex}.name.input`} label={t("shift_name", "Shift Name")} value={objText.strPolicyName ?? ""} onChange={(objEvent) => updatePolicyTranslation(intIndex, "strPolicyName", toNameCase(objEvent.target.value))} disabled={blnPolicyViewMode} fullWidth /><TextField data-control-id={`attendance.policy.translation.${intIndex}.description.input`} label={t("description", "Description")} value={objText.strDescription ?? ""} onChange={(objEvent) => updatePolicyTranslation(intIndex, "strDescription", objEvent.target.value || null)} disabled={blnPolicyViewMode} fullWidth /></Box>)}</Box></Paper></Grid> : null}
    <Grid item xs={12} lg={6}><Paper variant="outlined" sx={{ p: 1.5, minHeight: 245 }}><Typography fontWeight={800} sx={{ mb: 1 }}>{t("usage_information", "Usage Information")}</Typography><Box sx={{ border: "1px solid #d9e6ef", borderRadius: "12px", p: 1.5, backgroundColor: "#fff", minHeight: 156 }}><Typography variant="caption" color="text.secondary">{t("assignment_usage", "Assignment / Usage")}</Typography><Stack direction="row" spacing={0.75} flexWrap="wrap" sx={{ mt: 0.75, mb: 1 }}><Chip size="small" label={watch("blnIsActive") ? t("active", "Active") : t("inactive", "Inactive")} color={watch("blnIsActive") ? "success" : "default"} /><Chip size="small" label={watch("blnIsDefault") ? t("company_default_policy", "Company Default") : t("employee_specific_policy", "Employee Specific")} color={watch("blnIsDefault") ? "primary" : "default"} /></Stack><Typography sx={{ fontWeight: 900, fontSize: 20 }}>{strUsageSummary}</Typography>{intPolicyAssignedEmployeeCount > 0 ? <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>{t("current_employees", "Current employees")}: {strAssignedEmployeePreview}{intPolicyAssignedEmployeeCount > 3 ? ` +${intPolicyAssignedEmployeeCount - 3}` : ""}</Typography> : intPolicyHistoryCount > 0 ? <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>{t("assigned_employees", "Assigned employees")}: {strHistoryEmployeePreview}{intPolicyHistoryCount > 3 ? ` +${intPolicyHistoryCount - 3}` : ""}</Typography> : objLatestAssignment ? <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>{t("latest_assignment", "Latest assignment")}: {objLatestAssignment.strEmployeeName ?? objLatestAssignment.strEmployeeCode ?? "-"} | {objLatestAssignment.dtEffectiveFrom} - {objLatestAssignment.dtEffectiveTo ?? t("open_ended", "Open ended")}</Typography> : null}</Box></Paper></Grid>
  </Grid>;

  if (strView === "policy") {
    const blnAllSelected = lstAssignmentEmployees.length > 0 && lstAssignmentEmployees.every((objEmployee) => lstSelectedEmployeeIDs.includes(objEmployee.intEmployeeID));
    const nodeToast = <Snackbar data-control-id="attendance.notification" open={objToast.blnOpen} autoHideDuration={5000} onClose={() => setObjToast((objCurrent) => ({ ...objCurrent, blnOpen: false }))}><Alert variant="filled" severity={objToast.strSeverity}>{objToast.strMessage}</Alert></Snackbar>;
    if (strPolicyWorkspace === "editor") return <Box className={styles.page} sx={{ "& .MuiOutlinedInput-root": { borderRadius: "9px !important" }, "& .MuiInputBase-root": { minHeight: 48 }, "& .MuiAlert-root": { borderRadius: "9px !important" } }}>
      {nodeActionLoader}
      <MasterBreadcrumbs strSection={t("breadcrumb_attendance", "Attendance")} strTitle={intPolicyID ? (blnPolicyViewMode ? t("view_shift_title", "View Shift") : t("edit_shift_title", "Edit Shift")) : t("add_shift_title", "Add Shift")} />
      {strError ? <Alert severity="error">{strError}</Alert> : null}
      <Box className={styles.tableCard} sx={{ minHeight: 0 }}><Box className={styles.tableHeaderActions} style={{ justifyContent: "flex-end" }}><Button data-control-id="attendance.policy.editor.back.button" className={styles.secondaryButton} startIcon={<ArrowBackRoundedIcon />} onClick={() => setStrPolicyWorkspace("list")}>{t("back", "Back")}</Button>{!blnPolicyViewMode ? <Button data-control-id="attendance.policy.editor.save.button" className={styles.primaryButton} startIcon={<SaveRoundedIcon />} disabled={blnSaving || blnReadOnly} onClick={() => void handleSubmit(submitPolicy)()}>{t("save", "Save")}</Button> : null}</Box><Box sx={{ flex: "1 1 auto", minHeight: 0, overflowX: "hidden", overflowY: "auto", pr: 0.5, scrollbarGutter: "stable" }}>{nodePolicyForm}</Box></Box>{nodeToast}</Box>;
    const nodeShiftAssignmentHeader = <>
      <MasterBreadcrumbs strSection={t("breadcrumb_attendance", "Attendance")} strTitle={t("breadcrumb_shift_assignment", "Shift Assignment")} />
      <ShiftAssignmentSearch objFilters={objShiftFilters} onChange={setObjShiftFilters} onSearch={(objFilters) => { setObjAppliedShiftFilters(objFilters); setBlnShiftSearched(true); if (strPolicyWorkspace === "assignment") void loadAssignments(objFilters); }} lstEmployees={lstAssignmentEmployeeOptions} lstDepartments={lstDepartments} lstPolicies={lstAssignmentPolicies} t={t} />
      <ShiftAssignmentTabs strActive={strPolicyWorkspace === "roster" ? "roster" : "assignment"} onChange={(strTab) => { setLstSelectedEmployeeIDs([]); setStrPolicyWorkspace(strTab); if (strTab === "assignment" && blnShiftSearched) void loadAssignments(); }} t={t} />
    </>;
    if (strPolicyWorkspace === "roster") return <>{nodeActionLoader}<AttendancePolicyRosterWorkspace t={t} blnReadOnly={blnReadOnly} nodeHeader={nodeShiftAssignmentHeader} objFilters={objAppliedShiftFilters} blnSearched={blnShiftSearched} strEmployeeCode={getShiftEmployeeCode(objAppliedShiftFilters)} showToast={showToast} />{nodeToast}</>;
    if (strPolicyWorkspace === "assignment") return <Box className={styles.page} sx={{ "& .MuiOutlinedInput-root": { borderRadius: "9px !important" }, "& .MuiAlert-root": { borderRadius: "9px !important" } }}>
      {nodeActionLoader}
      {nodeShiftAssignmentHeader}
      {strError ? <Alert severity="error">{strError}</Alert> : null}
      <Box className={styles.tableCard}><Box className={styles.tableHeaderActions}><CommonSearchableSelect className="app-mui-text-field" controlId="attendance.assignment.policy.select" label={t("shift_label", "Shift")} value={intAssignmentPolicyID} onChange={(intValue) => setIntAssignmentPolicyID(intValue)} options={lstAssignmentPolicies.filter((objPolicy) => objPolicy.blnIsActive).map((objPolicy) => ({ intID: objPolicy.intID, strLabel: formatShiftLabel(objPolicy) }))} sx={{ flex: "0 1 340px", minWidth: 240, maxWidth: 400 }} /><TextField className="app-mui-text-field" data-control-id="attendance.assignment.effective-from.input" type="date" label={t("effective_from", "Effective From")} InputLabelProps={{ shrink: true }} value={strAssignmentEffectiveFrom} onChange={(objEvent) => setStrAssignmentEffectiveFrom(objEvent.target.value)} size="small" sx={{ flex: "0 0 175px", minWidth: 175 }} /><TextField className="app-mui-text-field" data-control-id="attendance.assignment.effective-to.input" type="date" label={t("effective_to_optional", "Effective To")} InputLabelProps={{ shrink: true }} value={strAssignmentEffectiveTo} onChange={(objEvent) => setStrAssignmentEffectiveTo(objEvent.target.value)} size="small" sx={{ flex: "0 0 175px", minWidth: 175 }} /><TextField className="app-mui-text-field" data-control-id="attendance.assignment.reason.input" label={t("assignment_reason", "Assignment Reason")} value={strAssignmentReason} onChange={(objEvent) => setStrAssignmentReason(objEvent.target.value)} size="small" sx={{ flex: "1 1 200px", minWidth: 200 }} /><Button data-control-id="attendance.assignment.save.button" className={styles.primaryButton} startIcon={<GroupAddRoundedIcon />} disabled={blnReadOnly || blnSaving || lstSelectedEmployeeIDs.length === 0 || !intAssignmentPolicyID} onClick={() => void submitAssignment()}>{t("assign_employees", "Assign Employees")}</Button><Button data-control-id="attendance.assignment.history.button" className={styles.secondaryButton} startIcon={<HistoryRoundedIcon />} onClick={() => setBlnAssignmentHistoryOpen(true)}>{t("assignment_history", "Assignment History")}</Button>{!blnReadOnly ? <Button data-control-id="attendance.assignment.import.button" className={styles.secondaryButton} startIcon={<UploadFileRoundedIcon />} onClick={() => setBlnShiftImportOpen(true)}>{t("import_shifts", "Import Shifts")}</Button> : null}</Box><Box className={styles.tableWrap} sx={{ display: blnAssignmentLoading ? "none" : undefined }}><Table size="small" className={styles.table} sx={{ minWidth: 1100 }}><TableHead><TableRow>{["Select","Employee Code","Employee Name","Department","Status","Current Shift","Current From","Current To"].map((strLabel, intIndex) => <TableCell key={strLabel}>{intIndex === 0 ? <Checkbox data-control-id="attendance.assignment.select-all.checkbox" checked={blnAllSelected} indeterminate={lstSelectedEmployeeIDs.length > 0 && !blnAllSelected} onChange={(objEvent) => setLstSelectedEmployeeIDs(objEvent.target.checked ? lstAssignmentEmployees.map((objEmployee) => objEmployee.intEmployeeID) : [])} /> : t(`table_${strLabel.toLowerCase().replaceAll(" ","_")}`, strLabel)}</TableCell>)}</TableRow></TableHead><TableBody>{lstAssignmentEmployees.map((objEmployee) => <TableRow key={objEmployee.intEmployeeID} hover><TableCell><Checkbox data-control-id={`attendance.assignment.employee.${objEmployee.intEmployeeID}.checkbox`} checked={lstSelectedEmployeeIDs.includes(objEmployee.intEmployeeID)} onChange={(objEvent) => setLstSelectedEmployeeIDs((lstCurrent) => objEvent.target.checked ? [...lstCurrent, objEmployee.intEmployeeID] : lstCurrent.filter((intID) => intID !== objEmployee.intEmployeeID))} /></TableCell><TableCell>{objEmployee.strEmployeeCode}</TableCell><TableCell>{objEmployee.strEmployeeName}</TableCell><TableCell>{objEmployee.strDepartmentName ?? ""}</TableCell><TableCell>{objEmployee.strEmployeeStatus}</TableCell><TableCell>{getCurrentShiftLabel(objEmployee)}</TableCell><TableCell>{formatShiftAssignmentDate(objEmployee.dtCurrentEffectiveFrom)}</TableCell><TableCell>{formatShiftAssignmentDate(objEmployee.dtCurrentEffectiveTo)}</TableCell></TableRow>)}{!blnAssignmentLoading && lstAssignmentEmployees.length === 0 ? <TableRow><TableCell colSpan={8} align="center" sx={{ py: blnShiftSearched ? undefined : 7 }}>{blnShiftSearched ? t("no_assignment_employees", "No employees found.") : <Box data-control-id="attendance.assignment.search-prompt" sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}><SearchRoundedIcon sx={{ fontSize: 40, color: "#94a3b8" }} /><Typography sx={{ fontWeight: 600, color: "#334155", fontSize: "0.95rem" }}>{t("assignment_search_prompt", "Select filters and click Search to view employees.")}</Typography></Box>}</TableCell></TableRow> : null}</TableBody></Table></Box>{blnAssignmentLoading ? <MasterGridSkeleton strControlId="attendance.assignment.list.skeleton" intColumns={8} /> : null}</Box><CommonMasterDialog blnOpen={blnAssignmentHistoryOpen} strTitle={t("assignment_history", "Assignment History")} nodeContent={nodeAssignmentHistoryContent} strSecondaryLabel={t("close", "Close")} onClose={() => setBlnAssignmentHistoryOpen(false)} blnHidePrimary maxWidth={false} paperSx={{ width: "calc(100vw - 120px)", maxWidth: "1440px", minWidth: { md: "1120px" }, height: "min(86vh, 860px)", borderRadius: "20px", overflow: "hidden" }} rootControlId="attendance.assignment.history.dialog" cancelButtonControlId="attendance.assignment.history.dialog.close.button" titleSx={{ px: 3, py: 2, fontWeight: 900, borderBottom: "1px solid #d9e6ef", backgroundColor: "#f8fbfe" }} contentSx={{ p: 0, overflow: "hidden", backgroundColor: "#fbfdff" }} />{blnShiftImportOpen ? <ShiftAssignmentImportDialog blnOpen={blnShiftImportOpen} t={t} onClose={() => setBlnShiftImportOpen(false)} onImported={(strMessage) => { setBlnShiftImportOpen(false); showToast(strMessage, "success"); void loadAssignments(); }} /> : null}{nodeToast}</Box>;
    const lstPolicyRows = objPolicyList.lstItems.map((objPolicy) => ({
      id: objPolicy.intID,
      nameText: objPolicy.strPolicyName ?? "",
      name: (
        <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
          <Link
            component="button"
            type="button"
            underline="none"
            className="app-master-first-column-link"
            data-control-id={`attendance.policy.${objPolicy.intID}.name.button`}
            onClick={(objEvent) => {
              if (window.getSelection()?.toString()) { objEvent.stopPropagation(); return; }
              void openPolicy(objPolicy.intID, blnReadOnly);
            }}
            sx={dicMasterNameLinkSx}
          >
            {objPolicy.strPolicyName}
          </Link>
          {objPolicy.blnIsDefault ? <Chip size="small" label={t("default_badge", "Default")} sx={{ height: 20, fontSize: 11, fontWeight: 700, bgcolor: "#e6f0ff", color: "#0b4fb3" }} /> : null}
        </Box>
      ),
      code: objPolicy.strPolicyCode,
      timing: objPolicy.strInTime && objPolicy.strOutTime ? (
        <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
          <span>{`${objPolicy.strInTime.slice(0, 5)} – ${objPolicy.strOutTime.slice(0, 5)}`}</span>
          {objPolicy.strOutTime <= objPolicy.strInTime ? <Chip size="small" label={t("overnight_badge", "Overnight")} sx={{ height: 20, fontSize: 11, fontWeight: 700, bgcolor: "#efeafd", color: "#4a2fa3" }} /> : null}
        </Box>
      ) : (objPolicy.strDescription ?? ""),
      timingText: objPolicy.strInTime ?? "",
      // Full-day / half-day thresholds shown together as one "Hours" column (e.g. 8h / 4h).
      hours: `${objPolicy.decFullDayThresholdHours}h / ${objPolicy.decHalfDayThresholdHours}h`,
      effectiveFrom: formatShiftDate(objPolicy.dtEffectiveFrom),
      effectiveFromText: objPolicy.dtEffectiveFrom ?? "",
      statusText: objPolicy.blnIsActive ? "Active" : "Inactive",
      status: <MasterStatusPill blnActive={objPolicy.blnIsActive} strActiveLabel={t("active", "Active")} strInactiveLabel={t("inactive", "Inactive")} />,
    }));
    // Warn when the only default shift is inactive: new joiners would otherwise get no shift at all.
    const objDefaultInactiveShift = objPolicyList.lstItems.some((objPolicy) => objPolicy.blnIsDefault && objPolicy.blnIsActive)
      ? undefined
      : objPolicyList.lstItems.find((objPolicy) => objPolicy.blnIsDefault && !objPolicy.blnIsActive);
    const lstPolicyColumns: CommonTableColumn<(typeof lstPolicyRows)[number]>[] = [
      { field: "name", headerName: t("table_shift_name", "Shift Name"), width: 240, sortAccessor: (row) => row.nameText },
      { field: "code", headerName: t("table_code", "Code"), width: 130 },
      { field: "timing", headerName: t("table_timing", "Timing"), width: 240, sortAccessor: (row) => row.timingText },
      { field: "hours", headerName: t("table_hours", "Full / Half Day"), width: 140 },
      { field: "effectiveFrom", headerName: t("table_effective_from", "Effective From"), width: 140, sortAccessor: (row) => row.effectiveFromText },
      { field: "status", headerName: t("table_status", "Status"), filterable: false, width: 110, sortAccessor: (row) => row.statusText },
    ];
    return <Box className={styles.page} sx={{ position: "relative" }}>
      {nodeActionLoader}
      <MasterBreadcrumbs strSection={t("breadcrumb_attendance", "Attendance")} strTitle={t("breadcrumb_shifts", "Shifts")} />
      {strError ? <Alert severity="error">{strError}</Alert> : null}
      {objDefaultInactiveShift ? (
        <Alert
          severity="warning"
          data-control-id="attendance.policy.default-inactive.alert"
          action={!blnReadOnly ? <Button color="inherit" size="small" onClick={() => void openPolicy(objDefaultInactiveShift.intID)}>{t("change_default", "Change default")}</Button> : undefined}
        >
          <strong>{objDefaultInactiveShift.strPolicyName}</strong> {t("default_shift_inactive", "is the default shift but it is inactive, so new joiners won't get a shift.")}
        </Alert>
      ) : null}
      <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
        <Box className={styles.searchRow} onKeyDown={onSearchEnter(() => void searchPolicies())} sx={{ alignItems: "center", "&&": { gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", md: "minmax(220px, 1.2fr) minmax(150px, 0.7fr) auto auto 1fr" } }, "& .MuiButton-root": { alignSelf: "center" } }}>
          <TextField className="app-mui-text-field" data-control-id="attendance.policy.search.input" label={t("search_shift_label", "Shift Name / Code")} value={strPolicySearch} onChange={(objEvent) => setStrPolicySearch(objEvent.target.value)} placeholder={t("search_shift", "Search Code or Name")} size="small" InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon sx={{ fontSize: 18, color: "#94a3b8" }} /></InputAdornment> }} fullWidth />
          <TextField className="app-mui-text-field" data-control-id="attendance.policy.status.select" select value={strPolicyStatus} onChange={(objEvent) => setStrPolicyStatus(objEvent.target.value)} label={t("status", "Status")} size="small" SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }} fullWidth><MenuItem value="">{t("all", "All")}</MenuItem><MenuItem value="active">{t("active", "Active")}</MenuItem><MenuItem value="inactive">{t("inactive", "Inactive")}</MenuItem></TextField>
          <Box className={styles.searchActions}><Button data-control-id="attendance.policy.search.button" className={styles.primaryButton} size="small" startIcon={<SearchRoundedIcon />} onClick={() => void searchPolicies()}>{t("search", "Search")}</Button></Box>
          <Box className={styles.searchActions}><Button data-control-id="attendance.policy.clear.button" className={styles.secondaryButton} size="small" startIcon={<ClearRoundedIcon />} onClick={() => void clearPolicySearch()}>{t("clear", "Clear")}</Button></Box>
        </Box>
      </Box>
      <Box className={styles.tableCard} sx={{ position: "relative", p: "0 !important", borderRadius: "10px !important", boxShadow: "none" }}>
        {blnLoading && objPolicyList.lstItems.length === 0 ? <MasterGridSkeleton strControlId="attendance.policy.list.skeleton" intColumns={6} /> : <CommonTable
          columns={lstPolicyColumns}
          rows={blnPolicySearched ? lstPolicyRows : []}
          searchPromptMessage={blnPolicySearched ? undefined : t("shift_search_prompt", "Select filters and click Search to view shifts.")}
          rowIdField="id"
          defaultSortBy="timing"
          showPaginationSummary
          hideRowClickHint
          minTableWidth={900}
          emptyMessage={t("no_shifts", "No shifts found.")}
          testIdPrefix="attendance.policy.list"
          onRowClick={(objRow) => void openPolicy(Number(objRow.id), blnReadOnly)}
          toolbarLeft={<Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
            <Button data-control-id="attendance.policy.add.button" className={styles.primaryButton} startIcon={<AddRoundedIcon />} disabled={blnReadOnly} onClick={() => void openPolicy(null)}>{t("add_shift", "Add Shift")}</Button>
          </Box>}
          getRowSx={() => dicMasterRowSx}
          sx={{ p: 0, boxShadow: "none", background: "transparent" }}
        />}
      </Box>{nodeToast}</Box>;
  }

  const SET_BLANK_REMARK_PLACEHOLDERS = new Set(["NA", "N/A", "N.A.", "-", "NIL", "NONE"]);
  const isBlankRemark = (strRemark: string | null | undefined) =>
    !strRemark || SET_BLANK_REMARK_PLACEHOLDERS.has(strRemark.trim().toUpperCase());

  const formatOrdinal = (intValue: number) => {
    const intMod100 = intValue % 100;
    if (intMod100 >= 11 && intMod100 <= 13) return `${intValue}th`;
    switch (intValue % 10) {
      case 1: return `${intValue}st`;
      case 2: return `${intValue}nd`;
      case 3: return `${intValue}rd`;
      default: return `${intValue}th`;
    }
  };

  // Summary cards double as filters: clicking one narrows the grid to that group.
  const lstAttentionRows = lstEditableRows.filter((objRow) => getAttentionReason(objRow) !== null);
  const dicKpiMatchers: Record<DailyKpiKey, (objRow: DailyAttendanceRow) => boolean> = {
    all: () => true,
    present: (objRow) => objRow.strStatus === "present",
    half_day: (objRow) => objRow.strStatus === "half_day",
    on_leave: (objRow) => objRow.strStatus === "on_leave" || objRow.strStatus === "lwp",
    absent: (objRow) => objRow.strStatus === "absent",
    off: (objRow) => objRow.strStatus === "weekly_off" || objRow.strStatus === "holiday",
    attention: (objRow) => getAttentionReason(objRow) !== null,
    late: (objRow) => objRow.strArrivalStatus === "LATE" || Number(objRow.intLateMinutes ?? 0) > 0,
    early: (objRow) => Number(objRow.intEarlyMinutes ?? 0) > 0,
    ot: (objRow) => Number(objRow.decOtHours ?? 0) > 0,
  };
  const lstKpiCards: Array<{ strKey: DailyKpiKey; strLabel: string; strColor: string }> = [
    { strKey: "all", strLabel: t("daily_summary_total_employees", "Total Employees"), strColor: "#1f4f8f" },
    { strKey: "present", strLabel: t("daily_summary_present", "Present"), strColor: "#1b8a4b" },
    { strKey: "half_day", strLabel: t("daily_summary_half_day", "Half Day"), strColor: "#c77d0a" },
    { strKey: "on_leave", strLabel: t("daily_summary_leave", "Leave"), strColor: "#2b6fd6" },
    { strKey: "absent", strLabel: t("daily_summary_absent", "Absent"), strColor: "#7b8794" },
    { strKey: "off", strLabel: t("daily_summary_weekly_off_holiday", "Weekly Off / Holiday"), strColor: "#6a4fc9" },
    { strKey: "attention", strLabel: t("daily_summary_missing_punch", "Missing Punch"), strColor: "#c62828" },
    { strKey: "late", strLabel: t("daily_summary_late_coming", "Late Coming"), strColor: "#d97706" },
    { strKey: "early", strLabel: t("daily_summary_early_going", "Early Going"), strColor: "#0e7490" },
    { strKey: "ot", strLabel: t("daily_summary_ot_hours", "OT Hours"), strColor: "#0f766e" },
  ];
  const lstStatusFilterOptions = lstStatusFilterKeys.map((strStatus, intIndex) => ({ intID: intIndex + 1, strLabel: strStatus === strMissingPunchFilter ? t("daily_summary_missing_punch", "Missing Punch") : t(`status_${strStatus}`, lstStatusLabels[strStatus] ?? strStatus) }));
  const lstVisibleRows = lstEditableRows
    .filter((objRow) => strKpiFilter === "all" || dicKpiMatchers[strKpiFilter](objRow))
    .filter((objRow) => strAppliedStatus === "" || (strAppliedStatus === strMissingPunchFilter ? getAttentionReason(objRow) !== null : (strAppliedStatus === "on_leave" ? (objRow.strStatus === "on_leave" || objRow.strStatus === "lwp") : (objRow.strStatus ?? "absent") === strAppliedStatus)));
  const strFilterActive = strKpiFilter !== "all" || strAppliedStatus !== "";

  const lstDailyGridRows = lstVisibleRows.map((objRow) => ({
    intEmployeeID: objRow.intEmployeeID,
    // Plain values the grid sorts on (the visible cells below are rich nodes).
    statusSort: t(`status_${objRow.strStatus ?? "absent"}`, lstStatusLabels[objRow.strStatus ?? "absent"] ?? "Absent"),
    firstInSort: formatTimeWithoutSeconds(objRow.strFirstIn),
    lastOutSort: formatTimeWithoutSeconds(objRow.strLastOut),
    workedSort: Number(objRow.decWorkedHours ?? 0),
    lateSort: Number(objRow.intLateMinutes ?? 0),
    otSort: Number(objRow.decOtHours ?? 0),
    attentionSort: getAttentionReason(objRow)?.strDefault ?? "",
    attention: (() => {
      const objReason = getAttentionReason(objRow);
      return objReason
        ? <Typography variant="body2" sx={{ color: "#b45309", fontWeight: 600 }} data-control-id={`attendance.daily.${objRow.intEmployeeID}.attention.value`}>{`${t(objReason.strKey, objReason.strDefault)}${objReason.strSuffix ?? ""}`}</Typography>
        : <Typography variant="body2" color="text.disabled">—</Typography>;
    })(),
    employeeCode: objRow.strEmployeeCode,
    employeeName: <Link component="button" type="button" underline="none" className="app-master-first-column-link" data-control-id={`attendance.daily.${objRow.intEmployeeID}.employee.link`} onClick={(objEvent: React.MouseEvent<HTMLElement>) => { objEvent.stopPropagation(); setObjRowMenu({ intTop: objEvent.clientY, intLeft: objEvent.clientX, objRow }); }} sx={dicMasterNameLinkSx}>{objRow.strEmployeeName || strEmptyCell}</Link>,
    employeeNameSort: objRow.strEmployeeName ?? "",
    entity: objRow.strEntityName || strEmptyCell,
    shiftTiming: objRow.strShiftStart && objRow.strShiftEnd ? <Box component="span" title={objRow.strShiftName ?? undefined}>{`${formatTimeWithoutSeconds(objRow.strShiftStart)} - ${formatTimeWithoutSeconds(objRow.strShiftEnd)}`}</Box> : strEmptyCell,
    shiftSort: objRow.strShiftStart ?? "",
    department: objRow.strDepartmentName || strEmptyCell,
    location: objRow.strLocationName || strEmptyCell,
    status: <Chip size="small" data-control-id={`attendance.daily.${objRow.intEmployeeID}.status.value`} label={t(`status_${objRow.strStatus ?? "absent"}`, lstStatusLabels[objRow.strStatus ?? "absent"] ?? "Absent")} />,
    firstIn: <Typography variant="body2" data-control-id={`attendance.daily.${objRow.intEmployeeID}.first-in.value`}>{formatTimeWithoutSeconds(objRow.strFirstIn) || "—"}</Typography>,
    lastOut: <Typography variant="body2" data-control-id={`attendance.daily.${objRow.intEmployeeID}.last-out.value`}>{formatTimeWithoutSeconds(objRow.strLastOut) || "—"}</Typography>,
    workedHours: <Typography variant="body2" color="text.secondary" data-control-id={`attendance.daily.${objRow.intEmployeeID}.decWorkedHours.value`}>{formatWorkedDuration(objRow.decWorkedHours)}</Typography>,
    lateMinutes: <Typography variant="body2" color="text.secondary" data-control-id={`attendance.daily.${objRow.intEmployeeID}.intLateMinutes.value`}>{objRow.intLateMinutes > 0 ? `${objRow.intLateMinutes} ${t("minutes_short","min")}` : strEmptyCell}</Typography>,
    arrivalStatus: objRow.strArrivalStatus === "LATE" ? (
      <Chip
        size="small"
        data-control-id={`attendance.daily.${objRow.intEmployeeID}.arrivalStatus.value`}
        label={`${t("late_arrival", "Late Arrival")}${objRow.intLateOccurrenceNumber ? ` (${formatOrdinal(objRow.intLateOccurrenceNumber)})` : ""}`}
        sx={{ bgcolor: LATE_ARRIVAL_BADGE_COLOR.bg, color: LATE_ARRIVAL_BADGE_COLOR.fg, fontWeight: 700 }}
      />
    ) : objRow.strArrivalStatus === "ON_TIME" ? (
      <Typography variant="body2" color="text.secondary" data-control-id={`attendance.daily.${objRow.intEmployeeID}.arrivalStatus.value`}>{t("on_time", "On Time")}</Typography>
    ) : (
      <Typography variant="body2" color="text.disabled" data-control-id={`attendance.daily.${objRow.intEmployeeID}.arrivalStatus.value`}>—</Typography>
    ),
    otHours: <Typography variant="body2" color="text.secondary" data-control-id={`attendance.daily.${objRow.intEmployeeID}.decOtHours.value`}>{formatWorkedDuration(objRow.decOtHours)}</Typography>,
    paidDay: <Chip size="small" data-control-id={`attendance.daily.${objRow.intEmployeeID}.paid.value`} label={objRow.blnIsPaid ? t("yes","Yes") : t("no","No")} title={t("paid_day_auto_hint","Derived automatically from status")} />,
    remarks: <Typography variant="body2" color={!isBlankRemark(objRow.strRemark) ? "text.primary" : "text.secondary"} data-control-id={`attendance.daily.${objRow.intEmployeeID}.remarks.value`}>{!isBlankRemark(objRow.strRemark) ? objRow.strRemark : (objRow.strLopReasonLabel || objRow.strRemark || strEmptyCell)}</Typography>,
  }));
  // Core columns always show; the rest are opt-in through "Add columns" so the grid fits without side-scrolling.
  const lstOptionalDailyColumns: MasterOptionalColumn<DailyOptionalColumnKey>[] = [
    { strKey: "entity", strLabel: t("table_entity", "Entity") },
    { strKey: "department", strLabel: t("table_department", "Department") },
    { strKey: "shiftTiming", strLabel: t("table_shift_timing", "Shift Timing") },
    { strKey: "location", strLabel: t("table_location", "Location") },
    { strKey: "lateMinutes", strLabel: t("table_late_minutes", "Late Minutes") },
    { strKey: "arrivalStatus", strLabel: t("table_arrival_status", "Arrival Status") },
    { strKey: "otHours", strLabel: t("table_ot_hours", "OT Hours") },
    { strKey: "paidDay", strLabel: t("table_paid_day", "Paid Day") },
    { strKey: "remarks", strLabel: t("table_remarks", "Remarks") },
  ];
  const lstAllDailyColumns: Array<CommonTableColumn<(typeof lstDailyGridRows)[number]> & { strOptionalKey?: DailyOptionalColumnKey }> = [
    { field: "employeeCode", headerName: t("table_employee_code", "Employee Code"), width: 130 },
    { field: "employeeName", headerName: t("table_employee_name", "Employee Name"), width: 190, sortAccessor: (objGridRow) => objGridRow.employeeNameSort },
    { field: "entity", headerName: t("table_entity", "Entity"), width: 150, strOptionalKey: "entity" },
    { field: "department", headerName: t("table_department", "Department"), width: 150, strOptionalKey: "department" },
    { field: "shiftTiming", headerName: t("table_shift_timing", "Shift Timing"), width: 150, strOptionalKey: "shiftTiming", sortAccessor: (objGridRow) => objGridRow.shiftSort },
    { field: "location", headerName: t("table_location", "Location"), width: 150, strOptionalKey: "location" },
    { field: "status", headerName: t("table_status", "Status"), width: 110, sortAccessor: (objGridRow) => objGridRow.statusSort, exportAccessor: (objGridRow) => objGridRow.statusSort },
    { field: "firstIn", headerName: t("table_first_in", "First In"), width: 100, sortAccessor: (objGridRow) => objGridRow.firstInSort },
    { field: "lastOut", headerName: t("table_last_out", "Last Out"), width: 100, sortAccessor: (objGridRow) => objGridRow.lastOutSort },
    { field: "workedHours", headerName: t("table_worked_hours", "Worked Hours"), width: 120, sortAccessor: (objGridRow) => objGridRow.workedSort },
    { field: "lateMinutes", headerName: t("table_late_minutes", "Late Minutes"), width: 120, strOptionalKey: "lateMinutes", sortAccessor: (objGridRow) => objGridRow.lateSort },
    { field: "arrivalStatus", headerName: t("table_arrival_status", "Arrival Status"), sortable: false, width: 160, strOptionalKey: "arrivalStatus" },
    { field: "otHours", headerName: t("table_ot_hours", "OT Hours"), width: 100, strOptionalKey: "otHours", sortAccessor: (objGridRow) => objGridRow.otSort },
    { field: "paidDay", headerName: t("table_paid_day", "Paid Day"), width: 100, strOptionalKey: "paidDay" },
    { field: "attention", headerName: t("table_needs_attention", "Needs Attention"), filterable: false, width: 170, sortAccessor: (objGridRow) => objGridRow.attentionSort },
    { field: "remarks", headerName: t("table_remarks", "Remarks"), width: 180, strOptionalKey: "remarks" },
  ];
  const lstDailyColumns: CommonTableColumn<(typeof lstDailyGridRows)[number]>[] = lstAllDailyColumns
    .filter((objColumn) => !objColumn.strOptionalKey || lstVisibleDailyColumns.includes(objColumn.strOptionalKey))
    .map(({ strOptionalKey: _strOptionalKey, ...objColumn }) => objColumn);

  // Import menu, Generate and Finalize sit together in one action row above the summary cards.
  const intImportReviewTotal = intImportIssueCount + intUnmatchedCount;
  const nodeDailyRightActions = (
    <>
      {blnCanGenerate ? <Button data-control-id="attendance.daily.fill-month.button" className={styles.secondaryButton} startIcon={<AddRoundedIcon />} disabled={blnSaving} onClick={openFillDialog}>{t("generate_attendance","Generate Attendance")}</Button> : null}
      {blnCanFinalize ? <Button data-control-id="attendance.daily.finalize.button" className={styles.primaryButton} startIcon={<SaveRoundedIcon />} disabled={blnSaving} onClick={() => setBlnFinalizeConfirmOpen(true)}>{t("finalize_attendance","Finalize Attendance")}</Button> : null}
    </>
  );
  const nodeDailyAttendanceActions = (
    <>
      <Button data-control-id="attendance.daily.import-review.button" className={styles.secondaryButton} startIcon={<ReportProblemRoundedIcon />} onClick={() => { setIntImportReviewTab(intUnmatchedCount === 0 && intImportIssueCount > 0 ? 1 : 0); setBlnImportReviewOpen(true); void loadImportReview(); }}>
        {t("import_review", "Import Review")}
        {intImportReviewTotal > 0 ? <Chip size="small" label={intImportReviewTotal} sx={{ ml: 1, height: 20, bgcolor: "#fde8e8", color: "#b91c1c", fontWeight: 800 }} /> : null}
      </Button>
    </>
  );

  // Employee action menu: every attendance-related destination for the clicked employee/day, with the
  // most relevant one for what is wrong with that day flagged as "Suggested".
  const objMenuRow = objRowMenu?.objRow ?? null;
  const strMenuDate = objMenuRow?.dtWorkDate?.slice(0, 10) || strDate;
  const objMenuAttention = objMenuRow ? getAttentionReason(objMenuRow) : null;
  const blnMenuAbsent = objMenuRow ? (objMenuRow.strStatus ?? "absent") === "absent" : false;
  const blnMenuLate = objMenuRow ? objMenuRow.strArrivalStatus === "LATE" : false;
  const strMenuHint = objMenuAttention ? t(objMenuAttention.strKey, objMenuAttention.strDefault)
    : blnMenuAbsent ? t("menu_hint_absent", "Marked absent")
    : blnMenuLate ? `${t("late_arrival", "Late Arrival")} ${objMenuRow?.intLateMinutes ?? 0} ${t("minutes_short", "min")}`
    : "";
  function goTo(strPath: string) { setObjRowMenu(null); router.push(strPath); }
  const nodeRowMenu = (
    <Menu
      open={objRowMenu !== null}
      onClose={() => setObjRowMenu(null)}
      anchorReference="anchorPosition"
      anchorPosition={objRowMenu ? { top: objRowMenu.intTop, left: objRowMenu.intLeft } : undefined}
      slotProps={{ paper: { sx: { minWidth: 280, borderRadius: "10px" } } }}
      data-control-id="attendance.daily.row-menu"
    >
      {objMenuRow ? (
        <Box sx={{ px: 2, py: 1 }}>
          <Typography sx={{ fontWeight: 800, fontSize: 14 }}>{objMenuRow.strEmployeeName}</Typography>
          <Typography variant="caption" color="text.secondary">{objMenuRow.strEmployeeCode} · {formatShiftDate(strMenuDate)}</Typography>
          {strMenuHint ? <Typography variant="caption" sx={{ display: "block", color: "#b45309", fontWeight: 700 }}>{strMenuHint}</Typography> : null}
        </Box>
      ) : null}
      <Divider />
      {objMenuRow ? [
        <MenuItem key="view" data-control-id="attendance.daily.row-menu.view-attendance" onClick={() => goTo(`/attendance/review?employee=${objMenuRow.intEmployeeID}&date=${strMenuDate}`)}>
          <ListItemIcon><VisibilityRoundedIcon fontSize="small" /></ListItemIcon>
          <ListItemText primary={t("menu_view_attendance", "View employee attendance")} secondary={t("menu_view_attendance_hint", "Monthly calendar, punches and shift")} />
        </MenuItem>,
        <MenuItem key="regularize" data-control-id="attendance.daily.row-menu.regularize" onClick={() => goTo(`/attendance/regularization-requests?onBehalf=1&employee=${objMenuRow.intEmployeeID}&date=${strMenuDate}`)}>
          <ListItemIcon><EditCalendarRoundedIcon fontSize="small" /></ListItemIcon>
          <ListItemText primary={t("menu_regularize", "Regularize attendance")} secondary={objMenuAttention || blnMenuAbsent || blnMenuLate ? t("menu_suggested", "Suggested for this day") : t("menu_regularize_hint", "Correct punches or status on behalf of the employee")} secondaryTypographyProps={objMenuAttention || blnMenuAbsent || blnMenuLate ? { sx: { color: "#b45309", fontWeight: 700 } } : undefined} />
        </MenuItem>,
        blnMenuAbsent && blnCanApplyLeaveOnBehalf ? (
          <MenuItem key="apply-leave" data-control-id="attendance.daily.row-menu.apply-leave" onClick={() => { setObjApplyLeave({ intEmployeeID: objMenuRow.intEmployeeID, strEmployeeName: objMenuRow.strEmployeeName, strEmployeeCode: objMenuRow.strEmployeeCode, strDate: strMenuDate }); setObjRowMenu(null); }}>
            <ListItemIcon><EventAvailableRoundedIcon fontSize="small" /></ListItemIcon>
            <ListItemText primary={t("menu_apply_leave", "Apply leave")} secondary={t("menu_apply_leave_hint", "Apply leave on behalf of the employee")} />
          </MenuItem>
        ) : null,
        <MenuItem key="leave" data-control-id="attendance.daily.row-menu.leave" onClick={() => goTo("/hr/leave/requests-approvals")}>
          <ListItemIcon><EventBusyRoundedIcon fontSize="small" /></ListItemIcon>
          <ListItemText primary={t("menu_leave_requests", "Leave requests & approvals")} secondary={blnMenuAbsent ? t("menu_suggested_leave", "Check whether this absence is covered by leave") : t("menu_leave_hint", "Review applied and pending leave")} secondaryTypographyProps={blnMenuAbsent ? { sx: { color: "#b45309", fontWeight: 700 } } : undefined} />
        </MenuItem>,
        <MenuItem key="ledger" data-control-id="attendance.daily.row-menu.leave-ledger" onClick={() => goTo("/leave/leave-ledger")}>
          <ListItemIcon><AccountBalanceWalletRoundedIcon fontSize="small" /></ListItemIcon>
          <ListItemText primary={t("menu_leave_ledger", "Leave ledger")} secondary={t("menu_leave_ledger_hint", "Leave balance and history")} />
        </MenuItem>,
        blnCanOverride ? <Divider key="divider" /> : null,
        blnCanOverride ? (
          <MenuItem key="override" data-control-id="attendance.daily.row-menu.override" onClick={() => { setObjRowMenu(null); openOverrideDialog(objMenuRow); }}>
            <ListItemIcon><EditNoteRoundedIcon fontSize="small" /></ListItemIcon>
            <ListItemText primary={t("menu_override", "Edit / override attendance")} secondary={t("menu_override_hint", "Audited administrative correction")} />
          </MenuItem>
        ) : null,
      ] : null}
    </Menu>
  );

  return <Box className={styles.page} sx={{ position: "relative" }}>
    {nodeActionLoader}
    <MasterBreadcrumbs strSection={t("breadcrumb_attendance", "Attendance")} strTitle={t("breadcrumb_daily_attendance", "Daily Attendance")} />
    {strError ? <Alert severity="error">{strError}</Alert> : null}
    <Box sx={{ display: "flex", flexDirection: "column", gap: "12px", flex: "1 1 auto", minHeight: 0 }}>
    {nodeRowMenu}
      <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}><Box className={styles.searchRow} onKeyDown={onSearchEnter(() => void searchDaily())} sx={{ alignItems: "center", "&&": { gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "150px repeat(4, minmax(120px,1fr)) minmax(170px,1.2fr) auto auto" } }, "& .MuiButton-root": { alignSelf: "center" } }}><TextField className="app-mui-text-field" data-control-id="attendance.daily.date.input" type="date" size="small" InputLabelProps={{ shrink: true }} label={t("date","Date")} value={strDate} onChange={(objEvent) => setStrDate(objEvent.target.value)} fullWidth /><CommonSearchableSelect className="app-mui-text-field" controlId="attendance.daily.entity.select" label={t("entity","Entity")} value={intEntity} onChange={(intValue) => setIntEntity(intValue)} placeholder={t("all","All")} showSearchIcon={false} fullWidth options={lstEntityOptions} /><CommonSearchableSelect className="app-mui-text-field" controlId="attendance.daily.department.select" label={t("department","Department")} value={intDepartment} onChange={(intValue) => setIntDepartment(intValue)} placeholder={t("all","All")} showSearchIcon={false} fullWidth options={lstDepartments.map(([intID,strName]) => ({ intID, strLabel: strName }))} /><CommonSearchableSelect className="app-mui-text-field" controlId="attendance.daily.location.select" label={t("location","Location")} value={intLocation} onChange={(intValue) => setIntLocation(intValue)} placeholder={t("all","All")} showSearchIcon={false} fullWidth options={lstLocations.map(([intID,strName]) => ({ intID, strLabel: strName }))} /><CommonSearchableSelect className="app-mui-text-field" controlId="attendance.daily.status.select" label={t("status","Status")} value={intStatusFilter} onChange={(intValue) => setIntStatusFilter(intValue === "" ? "" : Number(intValue))} placeholder={t("all","All")} showSearchIcon={false} fullWidth options={lstStatusFilterOptions} /><CommonSearchableSelect className="app-mui-text-field" controlId="attendance.daily.employee-search.input" label={t("employee_search_label","Employee")} value={intEmployee} onChange={(intValue) => setIntEmployee(intValue === "" ? "" : Number(intValue))} placeholder={t("employee_search","Employee Code or Name")} showSearchIcon={false} showCode fullWidth options={lstEmployeeOptions} /><Box className={styles.searchActions}><Button data-control-id="attendance.daily.search.button" className={styles.primaryButton} size="small" startIcon={<SearchRoundedIcon />} onClick={() => void searchDaily()}>{t("search","Search")}</Button></Box><Box className={styles.searchActions}><Button data-control-id="attendance.daily.clear.button" className={styles.secondaryButton} size="small" startIcon={<ClearRoundedIcon />} onClick={() => void clearDailySearch()}>{t("clear","Clear")}</Button></Box></Box>
      </Box>
      {/* Process row: Generate -> Review -> Finalize stepper, the Import menu and the step actions. */}
      <Box className={styles.controlsCard} sx={{ p: "12px 16px !important", borderRadius: "10px !important", boxShadow: "none" }} data-control-id="attendance.daily.process">
        <AttendanceImportPanel
          blnCanManage={blnCanManage}
          nodeRowEnd={nodeDailyAttendanceActions}
          nodeRowRight={nodeDailyRightActions}
          onBusyChange={setBlnImportBusy}
          intPickFileRequest={intPickFileRequest}
          onImported={(strLatestDate) => {
            if (strLatestDate && strLatestDate !== strDate) setStrDate(strLatestDate);
            void loadImportReview();
            void searchDaily(strLatestDate || undefined);
          }}
        />
      </Box>
      <Box data-control-id="attendance.daily.summary" sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(5, minmax(0, 1fr))", xl: "repeat(10, minmax(0, 1fr))" } }}>
        {lstKpiCards.map((objCard) => {
          const blnSelected = strKpiFilter === objCard.strKey;
          const intCount = lstEditableRows.filter(dicKpiMatchers[objCard.strKey]).length;
          return (
            <Box
              key={objCard.strKey}
              component="button"
              type="button"
              aria-pressed={blnSelected}
              data-control-id={`attendance.daily.summary.${objCard.strKey}.card`}
              onClick={() => setStrKpiFilter(blnSelected ? "all" : objCard.strKey)}
              sx={{ textAlign: "left", cursor: "pointer", font: "inherit", p: "10px 14px", borderRadius: "10px", border: "1px solid", borderColor: blnSelected ? "#0b4fb3" : "#d9e3ee", boxShadow: blnSelected ? "0 0 0 2px rgba(11,79,179,.15)" : "none", bgcolor: "#fff", transition: "border-color .15s, box-shadow .15s", "&:hover": { borderColor: "#7aa7e0" }, "&:focus-visible": { outline: "2px solid #0066df", outlineOffset: 2 } }}
            >
              <Typography sx={{ fontWeight: 900, fontSize: 22, lineHeight: 1.15, color: "#102a43" }}>{intCount}</Typography>
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mt: 0.25 }}>
                <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: objCard.strColor, flex: "0 0 8px" }} />
                <Typography noWrap sx={{ fontSize: 12.5, color: "text.secondary" }}>{objCard.strLabel}</Typography>
              </Box>
            </Box>
          );
        })}
      </Box>
      <Box className={styles.tableCard} sx={{ position: "relative", p: "0 !important", borderRadius: "10px !important", boxShadow: "none" }}>{(blnLoading && blnDailyRequested) || blnImportBusy ? <MasterGridSkeleton strControlId="attendance.daily.list.skeleton" intColumns={8} /> : <CommonTable columns={lstDailyColumns} rows={lstDailyGridRows} rowIdField="intEmployeeID" hideToolbar toolbarAfterExport={<MasterAddColumnsControl strControlPrefix="attendance.daily.list" lstColumns={lstOptionalDailyColumns} lstVisibleKeys={lstVisibleDailyColumns} onChange={setLstVisibleDailyColumns} strButtonLabel={t("add_columns", "Add columns")} />} showPaginationSummary minTableWidth={1100} searchPromptMessage={blnDailySearched ? undefined : t("load_daily_prompt","Select filters and click Search to view daily attendance.")} emptyMessage={!strFilterActive ? t("daily_no_rows", "No attendance found for the selected filters.") : t("daily_filter_empty", "No employees match the selected status or summary card. Clear the filter to see everyone.")} testIdPrefix="attendance.daily.list" hideRowClickHint getRowSx={() => dicMasterRowSx} sx={{ p: 0, boxShadow: "none", background: "transparent" }} onRowClick={(objRow, objEvent) => { const objSourceRow = lstEditableRows.find((objSource) => objSource.intEmployeeID === objRow.intEmployeeID); if (objSourceRow) setObjRowMenu({ intTop: objEvent.clientY, intLeft: objEvent.clientX, objRow: objSourceRow }); }} />}</Box>
    </Box>
    <CommonMasterDialog blnOpen={blnImportReviewOpen} strTitle={t("import_review_title", "Import Review")} nodeContent={
      <Box sx={{ width: "100%", minWidth: 0 }}>
        <Tabs value={intImportReviewTab} onChange={(_objEvent, intValue: number) => setIntImportReviewTab(intValue)} sx={{ mb: 1.5, minHeight: 40 }}>
          <Tab data-control-id="attendance.daily.import-review.unmatched.tab" label={`${t("import_review_unmatched", "Employees not found")}${intUnmatchedCount ? ` (${intUnmatchedCount})` : ""}`} />
          <Tab data-control-id="attendance.daily.import-review.skipped.tab" label={`${t("import_review_skipped", "Skipped rows")}${intImportIssueCount ? ` (${intImportIssueCount})` : ""}`} />
        </Tabs>
        {intImportReviewTab === 0 ? (
          <UnmatchedImportEmployeesPanel blnCanManage={blnCanManage} onPendingCount={setIntUnmatchedCount} onChanged={() => { void loadImportReview(); void searchDaily(); }} />
        ) : (
          <Box>
            <Alert severity="info" sx={{ mb: 1.5 }}>{t("import_review_skipped_help", "Rows from attendance imports that could not be applied. Fix the file and import it again, or correct the day with Regularize attendance.")}</Alert>
            <CommonTable
              columns={[
                { field: "employeeCode", headerName: t("table_employee_code", "Employee Code"), width: 140 },
                { field: "employeeName", headerName: t("table_employee_name", "Employee Name"), width: 200 },
                { field: "workDate", headerName: t("date", "Date"), width: 130, sortAccessor: (objGridRow) => objGridRow.workDateSort },
                { field: "status", headerName: t("table_status", "Status"), width: 110, sortAccessor: (objGridRow) => objGridRow.statusSort },
                { field: "fileName", headerName: t("import_review_file", "File"), width: 220, sortAccessor: (objGridRow) => objGridRow.fileSort },
                { field: "reason", headerName: t("import_review_reason", "Reason"), width: 480, sortAccessor: (objGridRow) => objGridRow.reasonSort },
              ]}
              rows={lstImportIssues.map((objIssue) => ({
                intID: objIssue.intID,
                employeeCode: objIssue.strEmployeeCode || strEmptyCell,
                employeeName: objIssue.strEmployeeName || strEmptyCell,
                workDate: formatShiftDate(objIssue.dtWorkDate),
                workDateSort: objIssue.dtWorkDate,
                status: objIssue.strStatus ? t(`status_${objIssue.strStatus}`, lstStatusLabels[objIssue.strStatus] ?? objIssue.strStatus) : strEmptyCell,
                statusSort: objIssue.strStatus ?? "",
                fileName: objIssue.strFileName || strEmptyCell,
                fileSort: objIssue.strFileName ?? "",
                reasonSort: friendlyImportReason(objIssue.strMessage),
                reason: <Box component="span" sx={{ color: "#b45309", whiteSpace: "normal" }} title={objIssue.strMessage}>{friendlyImportReason(objIssue.strMessage)}</Box>,
              }))}
              rowIdField="intID"
              defaultPageSize={25}
              pageSizeOptions={[10, 25, 50, 100]}
              showPaginationSummary
              minTableWidth={1000}
              persistState={false}
              emptyMessage={t("import_review_none", "No skipped import rows. Everything imported cleanly.")}
              testIdPrefix="attendance.daily.import-review.skipped"
              hideRowClickHint
              getRowSx={() => dicMasterRowSx}
              onRowClick={(objGridRow, objEvent) => { const objIssue = lstImportIssues.find((objSource) => objSource.intID === objGridRow.intID); if (objIssue) setObjIssueMenu({ intTop: objEvent.clientY, intLeft: objEvent.clientX, objIssue }); }}
              sx={{ p: 0, boxShadow: "none", background: "transparent" }}
            />
            <Menu
              open={objIssueMenu !== null}
              onClose={() => setObjIssueMenu(null)}
              anchorReference="anchorPosition"
              anchorPosition={objIssueMenu ? { top: objIssueMenu.intTop, left: objIssueMenu.intLeft } : undefined}
              slotProps={{ paper: { sx: { minWidth: 300, borderRadius: "10px" } } }}
              data-control-id="attendance.daily.import-review.row-menu"
            >
              {objIssueMenu ? [
                <Box key="head" sx={{ px: 2, py: 1 }}>
                  <Typography sx={{ fontWeight: 800, fontSize: 14 }}>{objIssueMenu.objIssue.strEmployeeName || objIssueMenu.objIssue.strEmployeeCode || strEmptyCell}</Typography>
                  <Typography variant="caption" color="text.secondary">{objIssueMenu.objIssue.strEmployeeCode || strEmptyCell} · {formatShiftDate(objIssueMenu.objIssue.dtWorkDate)}</Typography>
                  <Typography variant="caption" sx={{ display: "block", color: "#b45309", fontWeight: 700 }}>{friendlyImportReason(objIssueMenu.objIssue.strMessage)}</Typography>
                </Box>,
                <Divider key="div" />,
                blnCanManage ? (
                  <MenuItem key="reimport" data-control-id="attendance.daily.import-review.row-menu.import-again" onClick={() => { setObjIssueMenu(null); setBlnImportReviewOpen(false); setIntPickFileRequest((intValue) => intValue + 1); }}>
                    <ListItemIcon><UploadFileIcon fontSize="small" /></ListItemIcon>
                    <ListItemText primary={t("import_file_again", "Import this file again")} secondary={objIssueMenu.objIssue.strFileName ? `${t("import_file_again_hint", "Choose the corrected file")}: ${objIssueMenu.objIssue.strFileName}` : t("import_file_again_hint2", "Choose the corrected file")} />
                  </MenuItem>
                ) : null,
                objIssueMenu.objIssue.intEmployeeID ? (
                  <MenuItem key="regularize" data-control-id="attendance.daily.import-review.row-menu.regularize" onClick={() => { const objIssue = objIssueMenu.objIssue; setObjIssueMenu(null); setBlnImportReviewOpen(false); router.push(`/attendance/regularization-requests?onBehalf=1&employee=${objIssue.intEmployeeID}&date=${objIssue.dtWorkDate.slice(0, 10)}`); }}>
                    <ListItemIcon><EditCalendarRoundedIcon fontSize="small" /></ListItemIcon>
                    <ListItemText primary={t("menu_regularize", "Regularize attendance")} secondary={t("import_review_regularize_hint", "Correct this day without re-importing")} />
                  </MenuItem>
                ) : null,
              ] : null}
            </Menu>
          </Box>
        )}
      </Box>
    } strSecondaryLabel={t("close", "Close")} onClose={() => setBlnImportReviewOpen(false)} blnHidePrimary maxWidth={false} paperSx={{ width: "min(1500px, 96vw) !important", maxWidth: "96vw !important", height: "90vh", maxHeight: "90vh" }} rootControlId="attendance.daily.import-review.dialog" cancelButtonControlId="attendance.daily.import-review.dialog.close.button" titleSx={{ px: 2.5, py: 1.5 }} contentSx={{ px: 2.5, py: 1.25 }} />
    <CommonMasterDialog blnOpen={blnFillDialogOpen} strTitle={t("generate_attendance_title","Generate Attendance for a Date Range")} nodeContent={nodeFillDialogContent} strSecondaryLabel={t("cancel","Cancel")} onClose={() => setBlnFillDialogOpen(false)} strPrimaryLabel={t("generate_attendance_submit","Generate")} onPrimaryAction={() => void submitFillRange()} blnPrimaryDisabled={blnFillSubmitting || !intFillEmployeeID || !strFillStatus} maxWidth="sm" rootControlId="attendance.daily.fill-month.dialog" cancelButtonControlId="attendance.daily.fill-month.dialog.cancel.button" primaryButtonControlId="attendance.daily.fill-month.dialog.submit.button" titleSx={{ px: 2.5, py: 1.5 }} contentSx={{ px: 2.5, py: 1.25 }} />
    {objApplyLeave ? <HrApplyLeaveOnBehalfDialog blnOpen intEmployeeID={objApplyLeave.intEmployeeID} strEmployeeName={objApplyLeave.strEmployeeName} strEmployeeCode={objApplyLeave.strEmployeeCode} strInitialDate={objApplyLeave.strDate} fnOnClose={() => setObjApplyLeave(null)} fnOnSubmitted={() => { setObjApplyLeave(null); showToast(t("leave_applied_on_behalf", "Leave applied on behalf of the employee."), "success"); void searchDaily(); }} /> : null}
    <CommonMasterDialog blnOpen={objOverrideRow !== null} strTitle={t("override_dialog_title", `Edit / Override Attendance${objOverrideRow ? ` — ${objOverrideRow.strEmployeeName}` : ""}`)} nodeContent={
      <Grid container spacing={1.5} sx={{ minWidth: { sm: 420 }, pt: 0.5 }}>
        <Grid item xs={12}><Alert severity="warning">{t("override_help", "This is an exceptional administrative correction, fully audited with old/new values, your identity and timestamp. Normal employee corrections should use Attendance Regularization instead.")}</Alert></Grid>
        <Grid item xs={12} sm={4}><TextField data-control-id="attendance.daily.override.status.select" select fullWidth label={t("status","Status")} value={strOverrideStatus} onChange={(objEvent) => setStrOverrideStatus(objEvent.target.value)}>{lstStatuses.map((strStatus) => <MenuItem key={strStatus} value={strStatus}>{t(`status_${strStatus}`, lstStatusLabels[strStatus] ?? strStatus)}</MenuItem>)}</TextField></Grid>
        <Grid item xs={12} sm={4}><TextField data-control-id="attendance.daily.override.first-in.input" type="time" fullWidth label={t("first_in","First In")} InputLabelProps={{ shrink: true }} disabled={setPunchlessStatuses.has(strOverrideStatus)} value={strOverrideFirstIn} onChange={(objEvent) => setStrOverrideFirstIn(objEvent.target.value)} /></Grid>
        <Grid item xs={12} sm={4}><TextField data-control-id="attendance.daily.override.last-out.input" type="time" fullWidth label={t("last_out","Last Out")} InputLabelProps={{ shrink: true }} disabled={setPunchlessStatuses.has(strOverrideStatus)} value={strOverrideLastOut} onChange={(objEvent) => setStrOverrideLastOut(objEvent.target.value)} /></Grid>
        <Grid item xs={12}><TextField data-control-id="attendance.daily.override.remark.input" required fullWidth multiline minRows={2} label={t("override_reason","Override Reason")} placeholder={t("override_reason_placeholder","Mandatory - explain why this record is being manually corrected")} value={strOverrideRemark} onChange={(objEvent) => setStrOverrideRemark(objEvent.target.value)} /></Grid>
      </Grid>
    } strSecondaryLabel={t("cancel","Cancel")} onClose={() => setObjOverrideRow(null)} strPrimaryLabel={t("save","Save")} onPrimaryAction={() => void submitOverride()} blnPrimaryDisabled={blnOverrideSubmitting || !strOverrideRemark.trim()} maxWidth="sm" rootControlId="attendance.daily.override.dialog" cancelButtonControlId="attendance.daily.override.dialog.cancel.button" primaryButtonControlId="attendance.daily.override.dialog.submit.button" titleSx={{ px: 2.5, py: 1.5 }} contentSx={{ px: 2.5, py: 1.25 }} />
    <CommonMasterDialog blnOpen={blnFinalizeConfirmOpen} strTitle={t("finalize_confirm_title", "Finalize Attendance")} nodeContent={
      <Alert severity="info">{t("finalize_confirm_body", `This finalizes attendance for ${strDate}. Days with both punches present resolve to Present/Half Day/Absent; days missing exactly one punch get an Attendance Exception instead of a guessed status; days with neither punch are marked Absent. Already-overridden or locked days are left untouched.`)}</Alert>
    } strSecondaryLabel={t("cancel","Cancel")} onClose={() => setBlnFinalizeConfirmOpen(false)} strPrimaryLabel={t("finalize_confirm_submit","Finalize")} onPrimaryAction={() => void submitFinalize()} blnPrimaryDisabled={blnFinalizeSubmitting} maxWidth="sm" rootControlId="attendance.daily.finalize.confirm.dialog" cancelButtonControlId="attendance.daily.finalize.confirm.dialog.cancel.button" primaryButtonControlId="attendance.daily.finalize.confirm.dialog.submit.button" titleSx={{ px: 2.5, py: 1.5 }} contentSx={{ px: 2.5, py: 1.25 }} />
    <CommonMasterDialog blnOpen={objFinalizeResult !== null} strTitle={t("finalize_result_title","Finalize Attendance — Result")} nodeContent={
      <Grid container spacing={1.5} sx={{ minWidth: { sm: 420 }, pt: 0.5 }}>
        {objFinalizeResult ? ([
          ["intProcessed","Processed"],["intFinalized","Finalized"],["intExceptionsCreated","Exceptions Created"],
        ] as const).map(([strKey,strLabel]) => <Grid item xs={4} key={strKey}><Box sx={{ textAlign: "center" }}><Typography variant="h6" fontWeight={900}>{objFinalizeResult[strKey]}</Typography><Typography variant="caption" color="text.secondary">{t(`finalize_result_${strKey}`, strLabel)}</Typography></Box></Grid>) : null}
        <Grid item xs={12}><Typography variant="body2" color="text.secondary">{t("finalize_result_skipped", `Skipped/not-yet-eligible: ${objFinalizeResult?.lstSkipped.length ?? 0}. Configuration errors: ${objFinalizeResult?.lstConfigurationErrors.length ?? 0}.`)}</Typography></Grid>
      </Grid>
    } strSecondaryLabel={t("close","Close")} onClose={() => setObjFinalizeResult(null)} blnHidePrimary maxWidth="sm" rootControlId="attendance.daily.finalize.result.dialog" cancelButtonControlId="attendance.daily.finalize.result.dialog.close.button" titleSx={{ px: 2.5, py: 1.5 }} contentSx={{ px: 2.5, py: 1.25 }} />
    <Snackbar data-control-id="attendance.notification" open={objToast.blnOpen} autoHideDuration={5000} onClose={() => setObjToast((objCurrent) => ({ ...objCurrent, blnOpen: false }))}><Alert variant="filled" severity={objToast.strSeverity}>{objToast.strMessage}</Alert></Snackbar>
  </Box>;
}
