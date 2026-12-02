"use client";

import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  MenuItem,
  Popover,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useMemo, useState } from "react";

import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import styles from "@/components/master/MasterScreen.module.css";
import { onSearchEnter, MasterBreadcrumbs, MasterGridSkeleton } from "@/components/master/MasterListUi";
import ShiftAssignmentTabs from "@/features/attendance/components/ShiftAssignmentTabs";
import { attendanceService } from "@/features/attendance/services/attendanceService";
import type {
  AttendancePolicy,
  AttendancePolicyAssignmentHistory,
  PolicyRosterCell,
  PolicyRosterConfig,
  PolicyRosterEmployee,
  PolicyRosterSaveResult,
} from "@/features/attendance/types";

const lstWeekdayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const lstWeekdayShort = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const lstMonthShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const STR_CLEAR = "";
const STR_CHOOSE = "__choose__";
const intRosterPageSize = 25;
type BulkDays = "all" | "mon_fri" | "mon_sat" | "sat_sun";
const dicPickerRowSx = {
  display: "flex", alignItems: "center", gap: 1.25, width: "100%", p: "8px 10px", border: 0, borderRadius: "8px", bgcolor: "transparent",
  font: "inherit", fontSize: 14, fontWeight: 700, color: "#102a43", cursor: "pointer",
  "&:hover": { bgcolor: "#f1f6fc" }, "&:focus-visible": { outline: "2px solid #0066df", outlineOffset: -2 },
} as const;
const objDefaultConfig: PolicyRosterConfig = { strPeriodType: "WEEKLY", intWeekStartDay: 0 };

// ---- Date helpers (local calendar dates only, never UTC, so a day never shifts) ----
function pad(intValue: number) { return String(intValue).padStart(2, "0"); }
function toIso(dtValue: Date) { return `${dtValue.getFullYear()}-${pad(dtValue.getMonth() + 1)}-${pad(dtValue.getDate())}`; }
function fromIso(strValue: string) { const [intY, intM, intD] = strValue.split("-").map(Number); return new Date(intY, intM - 1, intD); }
function addDays(dtValue: Date, intDays: number) { return new Date(dtValue.getFullYear(), dtValue.getMonth(), dtValue.getDate() + intDays); }
/** 0 = Monday ... 6 = Sunday. */
function weekdayIndex(dtValue: Date) { return (dtValue.getDay() + 6) % 7; }

export function resolvePeriod(strAnchor: string, objConfig: PolicyRosterConfig): { strFrom: string; strTo: string } {
  const dtAnchor = fromIso(strAnchor);
  if (objConfig.strPeriodType === "MONTHLY") {
    return { strFrom: toIso(new Date(dtAnchor.getFullYear(), dtAnchor.getMonth(), 1)), strTo: toIso(new Date(dtAnchor.getFullYear(), dtAnchor.getMonth() + 1, 0)) };
  }
  const dtStart = addDays(dtAnchor, -((weekdayIndex(dtAnchor) - objConfig.intWeekStartDay + 7) % 7));
  return { strFrom: toIso(dtStart), strTo: toIso(addDays(dtStart, 6)) };
}

function shiftAnchor(strAnchor: string, objConfig: PolicyRosterConfig, intDirection: 1 | -1) {
  const dtAnchor = fromIso(strAnchor);
  return toIso(objConfig.strPeriodType === "MONTHLY" ? new Date(dtAnchor.getFullYear(), dtAnchor.getMonth() + intDirection, 1) : addDays(dtAnchor, 7 * intDirection));
}

function formatTime(strTime: string | null | undefined) { return strTime ? strTime.slice(0, 5) : ""; }

// Colour family per shift so the roster reads at a glance: blue = morning, green = general/office,
// amber = afternoon, purple = night / overnight. Unassigned (company default) stays neutral.
const dicShiftTones = {
  morning: { bg: "#eaf3fe", border: "#b9d6fb", fg: "#1d4f91" },
  office: { bg: "#e6f6ee", border: "#b5e3cb", fg: "#16643f" },
  afternoon: { bg: "#fff4e0", border: "#f6d9a0", fg: "#8a5300" },
  night: { bg: "#efeafd", border: "#d2c7f5", fg: "#4a2fa3" },
  none: { bg: "#fff", border: "#cbd5e1", fg: "#0f172a" },
} as const;
function shiftTone(objPolicy: AttendancePolicy | undefined) {
  if (!objPolicy?.strInTime || !objPolicy.strOutTime) return dicShiftTones.none;
  const strIn = formatTime(objPolicy.strInTime);
  if (formatTime(objPolicy.strOutTime) <= strIn || strIn >= "20:00") return dicShiftTones.night;
  if (strIn < "09:00") return dicShiftTones.morning;
  if (strIn < "11:00") return dicShiftTones.office;
  return dicShiftTones.afternoon;
}
function formatDate(strIso: string | null | undefined) { if (!strIso) return ""; const dtValue = fromIso(strIso.slice(0, 10)); return `${pad(dtValue.getDate())} ${lstMonthShort[dtValue.getMonth()]} ${dtValue.getFullYear()}`; }

type RosterProps = {
  t: (strKey: string, strDefault: string) => string;
  lstDepartments: [number, string][];
  blnReadOnly: boolean;
  /** Back to the Shifts list. */
  onBack: () => void;
  /** Switch to the Assign tab. */
  onOpenAssignment: () => void;
  showToast: (strMessage: string, strSeverity: "success" | "error") => void;
};

export default function AttendancePolicyRosterWorkspace({ t, lstDepartments, blnReadOnly, onBack, onOpenAssignment, showToast }: RosterProps) {
  const [objConfig, setObjConfig] = useState<PolicyRosterConfig>(objDefaultConfig);
  const [blnConfigLoaded, setBlnConfigLoaded] = useState(false);
  const [strAnchor, setStrAnchor] = useState(() => toIso(new Date()));
  const [lstPolicies, setLstPolicies] = useState<AttendancePolicy[]>([]);
  const [lstEmployees, setLstEmployees] = useState<PolicyRosterEmployee[]>([]);
  const [intEmployeeFilterID, setIntEmployeeFilterID] = useState<number | "">("");
  const [lstEmployeeOptions, setLstEmployeeOptions] = useState<Array<{ intID: number; strLabel: string; strCode: string }>>([]);
  const [intDepartmentID, setIntDepartmentID] = useState<number | "">("");
  const [blnLoading, setBlnLoading] = useState(false);
  const [blnSaving, setBlnSaving] = useState(false);
  const [strError, setStrError] = useState("");
  // key `${employeeId}|${isoDate}` -> policy id (null = cleared). Only cells that differ from the saved value are kept.
  const [dicEdits, setDicEdits] = useState<Record<string, number | null>>({});
  const [strReason, setStrReason] = useState("");
  const [strBulkPolicy, setStrBulkPolicy] = useState<string>(STR_CHOOSE);
  const [strBulkDays, setStrBulkDays] = useState<BulkDays>("all");
  const [lstSelectedEmployeeIDs, setLstSelectedEmployeeIDs] = useState<number[]>([]);
  const [intPage, setIntPage] = useState(0);
  const [objCellMenu, setObjCellMenu] = useState<{ objAnchor: HTMLElement; objEmployee: PolicyRosterEmployee; strDate: string } | null>(null);
  const [blnWholePeriod, setBlnWholePeriod] = useState(false);
  const [blnConfigOpen, setBlnConfigOpen] = useState(false);
  const [objConfigDraft, setObjConfigDraft] = useState<PolicyRosterConfig>(objDefaultConfig);
  const [objHistoryEmployee, setObjHistoryEmployee] = useState<PolicyRosterEmployee | null>(null);
  const [lstHistory, setLstHistory] = useState<AttendancePolicyAssignmentHistory[]>([]);
  const [blnHistoryLoading, setBlnHistoryLoading] = useState(false);

  const objPeriod = useMemo(() => resolvePeriod(strAnchor, objConfig), [strAnchor, objConfig]);
  const lstDates = useMemo(() => {
    const lstResult: string[] = [];
    for (let dtDay = fromIso(objPeriod.strFrom); toIso(dtDay) <= objPeriod.strTo; dtDay = addDays(dtDay, 1)) lstResult.push(toIso(dtDay));
    return lstResult;
  }, [objPeriod]);
  const dicPolicyByID = useMemo(() => new Map(lstPolicies.map((objPolicy) => [objPolicy.intID, objPolicy])), [lstPolicies]);

  // Initial load: roster configuration + every active policy (the policy list screen is paginated).
  useEffect(() => {
    let blnCancelled = false;
    void (async () => {
      try {
        const [objLoadedConfig, objPolicyPage] = await Promise.all([
          attendanceService.getPolicyRosterConfig(),
          // All policies (not just active) so a cell holding a now-inactive policy still shows its name.
          attendanceService.listPolicies({ intPage: 1, intPageSize: 200 }),
        ]);
        if (blnCancelled) return;
        setObjConfig(objLoadedConfig);
        setLstPolicies(objPolicyPage.lstItems);
      } catch (objLoadError) {
        if (!blnCancelled) setStrError(objLoadError instanceof Error ? objLoadError.message : t("roster_load_failed", "Unable to load the roster."));
      } finally {
        if (!blnCancelled) setBlnConfigLoaded(true);
      }
    })();
    // Employee dropdown options (active employees), loaded alongside the roster configuration.
    void attendanceService.listPolicyAssignmentEmployees({ strEmployeeStatus: "Active" })
      .then((lstResult) => { if (!blnCancelled) setLstEmployeeOptions(lstResult.map((objEmployee) => ({ intID: objEmployee.intEmployeeID, strCode: objEmployee.strEmployeeCode, strLabel: `${objEmployee.strEmployeeCode} - ${objEmployee.strEmployeeName}` }))); })
      .catch(() => undefined);
    return () => { blnCancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadGrid = useCallback(async () => {
    setBlnLoading(true); setStrError("");
    try {
      const objGrid = await attendanceService.getPolicyRoster({ strFrom: objPeriod.strFrom, strTo: objPeriod.strTo, strSearch: lstEmployeeOptions.find((objOption) => objOption.intID === intEmployeeFilterID)?.strCode || undefined, intDepartmentID: intDepartmentID === "" ? undefined : intDepartmentID, strEmployeeStatus: "Active" });
      setLstEmployees(objGrid.lstEmployees);
      setIntPage(0);
      setLstSelectedEmployeeIDs([]);
    } catch (objLoadError) {
      setStrError(objLoadError instanceof Error ? objLoadError.message : t("roster_load_failed", "Unable to load the roster."));
    } finally { setBlnLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [objPeriod.strFrom, objPeriod.strTo, intDepartmentID, intEmployeeFilterID]);

  useEffect(() => { if (blnConfigLoaded) void loadGrid(); }, [blnConfigLoaded, loadGrid]);

  function savedValue(objEmployee: PolicyRosterEmployee, strDate: string): number | null {
    return objEmployee.dicDayPolicyIDs[strDate] ?? null;
  }
  function cellValue(objEmployee: PolicyRosterEmployee, strDate: string): number | null {
    const strKey = `${objEmployee.intEmployeeID}|${strDate}`;
    return strKey in dicEdits ? dicEdits[strKey] : savedValue(objEmployee, strDate);
  }
  function setCell(objEmployee: PolicyRosterEmployee, strDate: string, intPolicyID: number | null) {
    const strKey = `${objEmployee.intEmployeeID}|${strDate}`;
    setDicEdits((dicCurrent) => {
      const dicNext = { ...dicCurrent };
      if (savedValue(objEmployee, strDate) === intPolicyID) delete dicNext[strKey]; else dicNext[strKey] = intPolicyID;
      return dicNext;
    });
  }

  const intEditCount = Object.keys(dicEdits).length;

  async function saveRoster() {
    const lstCells: PolicyRosterCell[] = Object.entries(dicEdits).map(([strKey, intPolicyID]) => {
      const [strEmployeeID, strDate] = strKey.split("|");
      return { intEmployeeID: Number(strEmployeeID), dtDate: strDate, intAttendancePolicyID: intPolicyID };
    });
    if (lstCells.length === 0) return;
    setBlnSaving(true);
    try {
      const objResult: PolicyRosterSaveResult = await attendanceService.savePolicyRoster({ lstCells, strAssignmentReason: strReason || null });
      const strBase = t("roster_saved", `Roster saved for ${objResult.intEmployeesAffected} employee(s).`);
      showToast(objResult.intFinalizedDaysInWindow > 0 ? `${strBase} ${objResult.intFinalizedDaysInWindow} finalized day(s) in this window keep the policy they were calculated with.` : strBase, "success");
      setDicEdits({});
      await loadGrid();
    } catch (objSaveError) {
      showToast(objSaveError instanceof Error ? objSaveError.message : t("roster_save_failed", "Unable to save the roster."), "error");
    } finally { setBlnSaving(false); }
  }

  async function saveConfig() {
    setBlnSaving(true);
    try {
      const objSaved = await attendanceService.savePolicyRosterConfig(objConfigDraft);
      setObjConfig(objSaved);
      setBlnConfigOpen(false);
      showToast(t("roster_config_saved", "Roster settings saved."), "success");
    } catch (objConfigError) {
      showToast(objConfigError instanceof Error ? objConfigError.message : t("roster_config_failed", "Unable to save roster settings."), "error");
    } finally { setBlnSaving(false); }
  }

  async function openHistory(objEmployee: PolicyRosterEmployee) {
    setObjHistoryEmployee(objEmployee); setLstHistory([]); setBlnHistoryLoading(true);
    try { setLstHistory(await attendanceService.listPolicyAssignmentHistory({ intEmployeeID: objEmployee.intEmployeeID })); }
    catch (objHistoryError) { showToast(objHistoryError instanceof Error ? objHistoryError.message : t("assignment_load_failed", "Unable to load assignments."), "error"); }
    finally { setBlnHistoryLoading(false); }
  }

  function dayHeader(strDate: string) {
    const dtDay = fromIso(strDate);
    return `${lstWeekdayShort[weekdayIndex(dtDay)]} ${pad(dtDay.getDate())} ${lstMonthShort[dtDay.getMonth()]}`;
  }
  const strPeriodLabel = objConfig.strPeriodType === "MONTHLY"
    ? `${lstMonthShort[fromIso(objPeriod.strFrom).getMonth()]} ${fromIso(objPeriod.strFrom).getFullYear()}`
    : `${formatDate(objPeriod.strFrom)} - ${formatDate(objPeriod.strTo)}`;

  // ---- Derived data for the redesigned grid ----
  const lstActiveShifts = useMemo(
    () => lstPolicies.filter((objPolicy) => objPolicy.blnIsActive).sort((objA, objB) => formatTime(objA.strInTime).localeCompare(formatTime(objB.strInTime))),
    [lstPolicies],
  );
  const intPageCount = Math.max(1, Math.ceil(lstEmployees.length / intRosterPageSize));
  const lstPageEmployees = lstEmployees.slice(intPage * intRosterPageSize, (intPage + 1) * intRosterPageSize);
  const blnPageAllSelected = lstPageEmployees.length > 0 && lstPageEmployees.every((objEmployee) => lstSelectedEmployeeIDs.includes(objEmployee.intEmployeeID));
  // Employees whose visible days use a shift that has since been deactivated.
  const setInactiveShiftIDs = new Set(lstPolicies.filter((objPolicy) => !objPolicy.blnIsActive).map((objPolicy) => objPolicy.intID));
  const lstAffectedEmployees = lstEmployees.filter((objEmployee) => lstDates.some((strDate) => {
    const intValue = cellValue(objEmployee, strDate);
    return intValue !== null && setInactiveShiftIDs.has(intValue);
  }));

  function applyToEmployees(lstTargets: PolicyRosterEmployee[], intPolicyID: number | null, lstTargetDates: string[]) {
    setDicEdits((dicCurrent) => {
      const dicNext = { ...dicCurrent };
      for (const objEmployee of lstTargets) for (const strDate of lstTargetDates) {
        const strKey = `${objEmployee.intEmployeeID}|${strDate}`;
        if (savedValue(objEmployee, strDate) === intPolicyID) delete dicNext[strKey]; else dicNext[strKey] = intPolicyID;
      }
      return dicNext;
    });
  }
  function datesForDayFilter(strFilter: BulkDays) {
    return lstDates.filter((strDate) => {
      const intDay = weekdayIndex(fromIso(strDate)); // 0 = Monday ... 6 = Sunday
      if (strFilter === "mon_fri") return intDay <= 4;
      if (strFilter === "mon_sat") return intDay <= 5;
      if (strFilter === "sat_sun") return intDay >= 5;
      return true;
    });
  }
  function applyBulk() {
    if (strBulkPolicy === STR_CHOOSE) return;
    const intPolicyID = strBulkPolicy === STR_CLEAR ? null : Number(strBulkPolicy);
    // Selection can span pages, so targets come from the full loaded list rather than the visible page.
    applyToEmployees(lstEmployees.filter((objEmployee) => lstSelectedEmployeeIDs.includes(objEmployee.intEmployeeID)), intPolicyID, datesForDayFilter(strBulkDays));
    showToast(t("roster_bulk_applied", "Shift applied. Review the highlighted days, then Save changes."), "success");
  }
  function pickShift(intPolicyID: number | null) {
    if (!objCellMenu) return;
    applyToEmployees([objCellMenu.objEmployee], intPolicyID, blnWholePeriod ? lstDates : [objCellMenu.strDate]);
    setObjCellMenu(null);
  }

  return (
    <Box className={styles.page} sx={{ "& .MuiOutlinedInput-root": { borderRadius: "9px !important" }, "& .MuiAlert-root": { borderRadius: "9px !important" } }}>
      <MasterBreadcrumbs strSection={t("breadcrumb_attendance", "Attendance")} strTitle={t("breadcrumb_shift_assignment", "Shift Assignment")} />
      <ShiftAssignmentTabs strActive="roster" onChange={(strTab) => { if (strTab === "assignment") onOpenAssignment(); }} onManageShifts={onBack} t={t} />
      {strError ? <Alert severity="error">{strError}</Alert> : null}
      <Box className={styles.controlsCard}>
        <Box className={styles.searchRow} onKeyDown={onSearchEnter(() => void loadGrid())} sx={{ gridTemplateColumns: "minmax(220px,1fr) minmax(190px,.6fr) auto auto !important" }}>
          <CommonSearchableSelect controlId="attendance.roster.employee.select" label={t("employee", "Employee")} value={intEmployeeFilterID} onChange={(intValue) => setIntEmployeeFilterID(intValue)} placeholder={t("search_employee", "Search Employee")} options={lstEmployeeOptions.map((objOption) => ({ intID: objOption.intID, strLabel: objOption.strLabel }))} />
          <CommonSearchableSelect controlId="attendance.roster.department.select" label={t("department", "Department")} value={intDepartmentID} onChange={(intValue) => setIntDepartmentID(intValue)} placeholder={t("all", "All")} options={lstDepartments.map(([intID, strName]) => ({ intID, strLabel: strName }))} />
          <Button data-control-id="attendance.roster.search.button" className={styles.primaryButton} size="small" startIcon={<SearchRoundedIcon />} onClick={() => void loadGrid()}>{t("search", "Search")}</Button>
          <Button data-control-id="attendance.roster.settings.button" className={styles.secondaryButton} startIcon={<SettingsRoundedIcon />} disabled={blnReadOnly} onClick={() => { setObjConfigDraft(objConfig); setBlnConfigOpen(true); }}>{t("roster_settings", "Roster Settings")}</Button>
        </Box>
      </Box>
      <Box className={styles.tableCard} sx={{ position: "relative" }}>
        <Box className={styles.tableHeaderActions} sx={{ flexWrap: "wrap", gap: 1, justifyContent: "space-between" }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
            <IconButton data-control-id="attendance.roster.prev.button" size="small" onClick={() => setStrAnchor((strCurrent) => shiftAnchor(strCurrent, objConfig, -1))} aria-label={t("previous_period", "Previous period")}><ChevronLeftRoundedIcon /></IconButton>
            <Typography sx={{ fontWeight: 800, minWidth: 210, textAlign: "center" }}>{strPeriodLabel}</Typography>
            <IconButton data-control-id="attendance.roster.next.button" size="small" onClick={() => setStrAnchor((strCurrent) => shiftAnchor(strCurrent, objConfig, 1))} aria-label={t("next_period", "Next period")}><ChevronRightRoundedIcon /></IconButton>
            <Button data-control-id="attendance.roster.today.button" size="small" onClick={() => setStrAnchor(toIso(new Date()))}>{t("today", "Today")}</Button>
            <Chip size="small" label={objConfig.strPeriodType === "MONTHLY" ? t("roster_monthly", "Monthly") : t("roster_weekly", "Weekly")} />
          </Box>
          <Box data-control-id="attendance.roster.legend" sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
            {([["morning", t("roster_legend_morning", "Morning")], ["office", t("roster_legend_office", "Office")], ["afternoon", t("roster_legend_afternoon", "Afternoon")], ["night", t("roster_legend_night", "Night")]] as const).map(([strToneKey, strLegendLabel]) => (
              <Box key={strToneKey} sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                <Box sx={{ width: 10, height: 10, borderRadius: "3px", bgcolor: dicShiftTones[strToneKey].fg }} />
                <Typography sx={{ fontSize: 12.5, color: "text.secondary" }}>{strLegendLabel}</Typography>
              </Box>
            ))}
          </Box>
        </Box>

        {lstAffectedEmployees.length > 0 ? (
          <Alert severity="warning" data-control-id="attendance.roster.inactive-shift.alert" sx={{ mx: 1.5, mb: 1 }} action={!blnReadOnly ? <Button color="inherit" size="small" onClick={() => setLstSelectedEmployeeIDs(lstAffectedEmployees.map((objEmployee) => objEmployee.intEmployeeID))}>{t("roster_select_affected", "Select affected")}</Button> : undefined}>
            <strong>{lstAffectedEmployees.length} {t("roster_inactive_employees", "employee(s) are on an inactive shift.")}</strong> {t("roster_inactive_hint", "Attendance can't be checked against an inactive shift. Select them and set an active shift.")}
          </Alert>
        ) : null}

        {lstSelectedEmployeeIDs.length > 0 && !blnReadOnly ? (
          <Box data-control-id="attendance.roster.bulk-bar" sx={{ display: "flex", alignItems: "center", gap: 1.25, flexWrap: "wrap", px: 1.5, py: 1, mx: 1.5, mb: 1, borderRadius: "10px", bgcolor: "#edf4fd", border: "1px solid #cfe0f6" }}>
            <Typography sx={{ fontWeight: 800, color: "#0b3f8f" }}>{lstSelectedEmployeeIDs.length} {t("roster_selected", "selected")}</Typography>
            <Typography sx={{ color: "text.secondary" }}>{t("roster_set", "Set")}</Typography>
            <TextField data-control-id="attendance.roster.bulk.shift.select" select size="small" label={t("roster_shift", "Shift")} value={strBulkPolicy} onChange={(objEvent) => setStrBulkPolicy(objEvent.target.value)} sx={{ minWidth: 230, bgcolor: "#fff", borderRadius: "9px" }}>
              <MenuItem value={STR_CHOOSE} disabled>{t("roster_choose_shift", "Choose a shift")}</MenuItem>
              <MenuItem value={STR_CLEAR}>{t("roster_company_default", "— (Company default)")}</MenuItem>
              {lstActiveShifts.map((objPolicy) => <MenuItem key={objPolicy.intID} value={String(objPolicy.intID)}>{`${objPolicy.strPolicyName || objPolicy.strPolicyCode} · ${formatTime(objPolicy.strInTime)}–${formatTime(objPolicy.strOutTime)}`}</MenuItem>)}
            </TextField>
            <Typography sx={{ color: "text.secondary" }}>{t("roster_for", "for")}</Typography>
            <TextField data-control-id="attendance.roster.bulk.days.select" select size="small" label={t("roster_days", "Days")} value={strBulkDays} onChange={(objEvent) => setStrBulkDays(objEvent.target.value as BulkDays)} sx={{ minWidth: 150, bgcolor: "#fff", borderRadius: "9px" }}>
              <MenuItem value="all">{t("roster_days_all", "All days")}</MenuItem>
              <MenuItem value="mon_fri">{t("roster_days_mon_fri", "Mon – Fri")}</MenuItem>
              <MenuItem value="mon_sat">{t("roster_days_mon_sat", "Mon – Sat")}</MenuItem>
              <MenuItem value="sat_sun">{t("roster_days_sat_sun", "Sat – Sun")}</MenuItem>
            </TextField>
            <Button data-control-id="attendance.roster.bulk.apply.button" className={styles.primaryButton} size="small" disabled={strBulkPolicy === STR_CHOOSE} onClick={applyBulk}>{t("roster_apply", "Apply")}</Button>
            <Button data-control-id="attendance.roster.bulk.clear.button" size="small" onClick={() => setLstSelectedEmployeeIDs([])} sx={{ textDecoration: "underline", fontWeight: 700 }}>{t("roster_clear_selection", "Clear selection")}</Button>
          </Box>
        ) : null}

        <Box className={styles.tableWrap} sx={{ overflowX: "auto", display: blnLoading ? "none" : undefined }}>
          <Table size="small" className={styles.table} sx={{ minWidth: 56 + 250 + lstDates.length * 124 }}>
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" sx={{ position: "sticky", left: 0, zIndex: 3, background: "#fff", width: 56 }}>
                  <Checkbox data-control-id="attendance.roster.select-all.checkbox" disabled={blnReadOnly || lstPageEmployees.length === 0} checked={blnPageAllSelected} indeterminate={!blnPageAllSelected && lstPageEmployees.some((objEmployee) => lstSelectedEmployeeIDs.includes(objEmployee.intEmployeeID))} onChange={(objEvent) => setLstSelectedEmployeeIDs((lstCurrent) => objEvent.target.checked ? Array.from(new Set([...lstCurrent, ...lstPageEmployees.map((objEmployee) => objEmployee.intEmployeeID)])) : lstCurrent.filter((intID) => !lstPageEmployees.some((objEmployee) => objEmployee.intEmployeeID === intID)))} />
                </TableCell>
                <TableCell sx={{ position: "sticky", left: 56, zIndex: 3, background: "#fff", minWidth: 250 }}>{t("table_employee", "Employee")}</TableCell>
                {lstDates.map((strDate) => <TableCell key={strDate} align="center" sx={{ minWidth: 124, whiteSpace: "nowrap" }}>{dayHeader(strDate)}</TableCell>)}
              </TableRow>
            </TableHead>
            <TableBody>
              {lstPageEmployees.map((objEmployee) => (
                <TableRow key={objEmployee.intEmployeeID} hover selected={lstSelectedEmployeeIDs.includes(objEmployee.intEmployeeID)}>
                  <TableCell padding="checkbox" sx={{ position: "sticky", left: 0, zIndex: 1, background: "inherit", bgcolor: "#fff" }}>
                    <Checkbox data-control-id={`attendance.roster.employee.${objEmployee.intEmployeeID}.checkbox`} disabled={blnReadOnly} checked={lstSelectedEmployeeIDs.includes(objEmployee.intEmployeeID)} onChange={(objEvent) => setLstSelectedEmployeeIDs((lstCurrent) => objEvent.target.checked ? [...lstCurrent, objEmployee.intEmployeeID] : lstCurrent.filter((intID) => intID !== objEmployee.intEmployeeID))} />
                  </TableCell>
                  <TableCell sx={{ position: "sticky", left: 56, zIndex: 1, bgcolor: "#fff" }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 800, fontSize: 14 }} noWrap>{objEmployee.strEmployeeName}</Typography>
                        <Typography sx={{ fontSize: 12.5, color: "text.secondary" }} noWrap>{objEmployee.strEmployeeCode}</Typography>
                      </Box>
                      <Tooltip title={t("roster_history", "Roster history")}>
                        <IconButton data-control-id={`attendance.roster.employee.${objEmployee.intEmployeeID}.history.button`} size="small" onClick={() => void openHistory(objEmployee)} aria-label={t("roster_history", "Roster history")}><InfoOutlinedIcon fontSize="small" /></IconButton>
                      </Tooltip>
                    </Box>
                  </TableCell>
                  {lstDates.map((strDate) => {
                    const intValue = cellValue(objEmployee, strDate);
                    const blnEdited = `${objEmployee.intEmployeeID}|${strDate}` in dicEdits;
                    const objPolicy = intValue !== null ? dicPolicyByID.get(intValue) : undefined;
                    const blnInactive = intValue !== null && (!objPolicy || !objPolicy.blnIsActive);
                    const objTone = shiftTone(objPolicy);
                    return (
                      <TableCell key={strDate} align="center" sx={{ p: "4px" }}>
                        <Tooltip title={objPolicy ? `${formatTime(objPolicy.strInTime)} – ${formatTime(objPolicy.strOutTime)}` : t("roster_company_default_hint", "Company default shift applies")} placement="top">
                          <Box
                            component="button"
                            type="button"
                            data-control-id={`attendance.roster.cell.${objEmployee.intEmployeeID}.${strDate}`}
                            disabled={blnReadOnly}
                            onClick={(objEvent: React.MouseEvent<HTMLElement>) => { setBlnWholePeriod(false); setObjCellMenu({ objAnchor: objEvent.currentTarget, objEmployee, strDate }); }}
                            sx={{ position: "relative", width: "100%", minWidth: 108, minHeight: 40, p: "4px 8px", borderRadius: "8px", font: "inherit", fontSize: 12.5, fontWeight: 700, lineHeight: 1.15, cursor: blnReadOnly ? "default" : "pointer", border: blnInactive ? "1px dashed #e0a32e" : `1px solid ${blnEdited ? "#f59e0b" : objTone.border}`, bgcolor: blnInactive ? "#fff6e5" : objTone.bg, color: blnInactive ? "#8a5300" : objPolicy ? objTone.fg : "#64748b", "&:hover:not(:disabled)": { filter: "brightness(.96)" }, "&:focus-visible": { outline: "2px solid #0066df", outlineOffset: 1 } }}
                          >
                            {objPolicy ? (objPolicy.strPolicyName || objPolicy.strPolicyCode) : intValue !== null ? `#${intValue}` : t("roster_default_shift", "Default shift")}
                            {blnInactive ? <Box component="span" sx={{ display: "block", fontSize: 10, letterSpacing: 0.4, fontWeight: 700 }}>{t("roster_inactive_tag", "INACTIVE")}</Box> : null}
                            {blnEdited ? <Box component="span" aria-label={t("roster_unsaved_cell", "Unsaved change")} sx={{ position: "absolute", top: 5, right: 5, width: 7, height: 7, borderRadius: "50%", bgcolor: "#f59e0b" }} /> : null}
                          </Box>
                        </Tooltip>
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
              {!blnLoading && lstEmployees.length === 0 ? <TableRow><TableCell colSpan={lstDates.length + 2} align="center">{t("no_assignment_employees", "No employees found.")}</TableCell></TableRow> : null}
            </TableBody>
          </Table>
        </Box>
        {blnLoading ? <MasterGridSkeleton strControlId="attendance.roster.list.skeleton" intColumns={8} /> : null}

        {!blnLoading ? (
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, flexWrap: "wrap", px: 1.5, py: 1 }}>
            <Typography sx={{ fontSize: 12.5, color: "text.secondary" }}>{t("roster_hint", "Click a day to change it. Tick rows to change many people at once.")}</Typography>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
              <Typography sx={{ fontSize: 12.5, color: "text.secondary", mr: 1 }}>{lstEmployees.length === 0 ? "0" : `${intPage * intRosterPageSize + 1}–${Math.min(lstEmployees.length, (intPage + 1) * intRosterPageSize)}`} {t("roster_of", "of")} {lstEmployees.length}</Typography>
              <IconButton data-control-id="attendance.roster.page.prev.button" size="small" disabled={intPage === 0} onClick={() => setIntPage((intCurrent) => Math.max(0, intCurrent - 1))} aria-label={t("previous_page", "Previous page")}><ChevronLeftRoundedIcon fontSize="small" /></IconButton>
              <IconButton data-control-id="attendance.roster.page.next.button" size="small" disabled={intPage >= intPageCount - 1} onClick={() => setIntPage((intCurrent) => Math.min(intPageCount - 1, intCurrent + 1))} aria-label={t("next_page", "Next page")}><ChevronRightRoundedIcon fontSize="small" /></IconButton>
            </Box>
          </Box>
        ) : null}

        {intEditCount > 0 ? (
          <Box data-control-id="attendance.roster.save-bar" sx={{ position: "sticky", bottom: 0, zIndex: 5, display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap", px: 2, py: 1.25, borderRadius: "0 0 10px 10px", bgcolor: "#102a4c", color: "#fff" }}>
            <Box sx={{ width: 9, height: 9, borderRadius: "50%", bgcolor: "#f59e0b" }} />
            <Typography sx={{ fontWeight: 800 }}>{intEditCount} {t("roster_unsaved_changes", "unsaved changes")}</Typography>
            <TextField data-control-id="attendance.roster.reason.input" size="small" label={t("assignment_reason_optional", "Reason (optional)")} placeholder={t("roster_reason_placeholder", "e.g. Weekly rotation")} value={strReason} onChange={(objEvent) => setStrReason(objEvent.target.value)} sx={{ flex: "1 1 260px", maxWidth: 440, bgcolor: "#fff", borderRadius: "9px" }} />
            <Box sx={{ flex: 1 }} />
            <Button data-control-id="attendance.roster.discard.button" onClick={() => { setDicEdits({}); setStrReason(""); }} disabled={blnSaving} sx={{ color: "#fff", border: "1px solid rgba(255,255,255,.5)", textTransform: "none", fontWeight: 700 }}>{t("roster_discard", "Discard")}</Button>
            <Button data-control-id="attendance.roster.save.button" disabled={blnReadOnly || blnSaving} onClick={() => void saveRoster()} sx={{ bgcolor: "#fff", color: "#102a4c", textTransform: "none", fontWeight: 800, "&:hover": { bgcolor: "#e8eef7" } }}>{blnSaving ? t("saving", "Saving...") : t("roster_save_changes", "Save changes")}</Button>
          </Box>
        ) : null}
      </Box>

      <Popover
        open={Boolean(objCellMenu)}
        anchorEl={objCellMenu?.objAnchor ?? null}
        onClose={() => setObjCellMenu(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        PaperProps={{ "data-control-id": "attendance.roster.shift-picker", sx: { width: 300, borderRadius: "12px", p: 1 } } as object}
      >
        {objCellMenu ? (
          <Box>
            <Typography sx={{ px: 1, py: 0.5, fontSize: 12.5, color: "text.secondary" }}><strong style={{ color: "#102a43" }}>{objCellMenu.objEmployee.strEmployeeName}</strong> · {dayHeader(objCellMenu.strDate)}</Typography>
            <Box sx={{ maxHeight: 340, overflowY: "auto" }}>
              <Box component="button" type="button" data-control-id="attendance.roster.shift-picker.default.option" onClick={() => pickShift(null)} sx={dicPickerRowSx}>
                <Box sx={{ width: 10, height: 10, borderRadius: "3px", bgcolor: "#9aa7b6", flex: "0 0 10px" }} />
                <Box sx={{ flex: 1, textAlign: "left" }}>{t("roster_company_default", "— (Company default)")}</Box>
              </Box>
              {lstActiveShifts.map((objShift) => (
                <Box key={objShift.intID} component="button" type="button" data-control-id={`attendance.roster.shift-picker.${objShift.intID}.option`} onClick={() => pickShift(objShift.intID)} sx={{ ...dicPickerRowSx, bgcolor: cellValue(objCellMenu.objEmployee, objCellMenu.strDate) === objShift.intID ? "#edf4fd" : "transparent" }}>
                  <Box sx={{ width: 10, height: 10, borderRadius: "3px", bgcolor: shiftTone(objShift).fg, flex: "0 0 10px" }} />
                  <Box sx={{ flex: 1, textAlign: "left" }}>{objShift.strPolicyName || objShift.strPolicyCode}</Box>
                  <Box sx={{ color: "text.secondary", fontWeight: 400, fontSize: 12.5 }}>{formatTime(objShift.strInTime)}–{formatTime(objShift.strOutTime)}</Box>
                </Box>
              ))}
            </Box>
            <Box sx={{ borderTop: "1px solid #e3eaf2", mt: 0.5, pt: 0.5 }}>
              <FormControlLabel sx={{ m: 0, px: 0.5 }} control={<Checkbox size="small" data-control-id="attendance.roster.shift-picker.whole-period.checkbox" checked={blnWholePeriod} onChange={(objEvent) => setBlnWholePeriod(objEvent.target.checked)} />} label={<Typography sx={{ fontSize: 13.5, fontWeight: 700, color: "#0b3f8f" }}>{objConfig.strPeriodType === "MONTHLY" ? t("roster_use_whole_month", "Use for the whole month") : t("roster_use_whole_week", "Use for the whole week")}</Typography>} />
            </Box>
          </Box>
        ) : null}
      </Popover>

      <Dialog open={blnConfigOpen} onClose={() => setBlnConfigOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>{t("roster_settings", "Roster Settings")}</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 2, pt: "8px !important" }}>
          <TextField data-control-id="attendance.roster.config.period.select" select size="small" label={t("roster_period", "Roster period")} value={objConfigDraft.strPeriodType} onChange={(objEvent) => setObjConfigDraft((objCurrent) => ({ ...objCurrent, strPeriodType: objEvent.target.value as PolicyRosterConfig["strPeriodType"] }))}>
            <MenuItem value="WEEKLY">{t("roster_weekly", "Weekly")}</MenuItem>
            <MenuItem value="MONTHLY">{t("roster_monthly", "Monthly")}</MenuItem>
          </TextField>
          {objConfigDraft.strPeriodType === "WEEKLY" ? (
            <TextField data-control-id="attendance.roster.config.week-start.select" select size="small" label={t("roster_week_starts_on", "Week starts on")} value={objConfigDraft.intWeekStartDay} onChange={(objEvent) => setObjConfigDraft((objCurrent) => ({ ...objCurrent, intWeekStartDay: Number(objEvent.target.value) }))}>
              {lstWeekdayNames.map((strName, intIndex) => <MenuItem key={strName} value={intIndex}>{strName}</MenuItem>)}
            </TextField>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button data-control-id="attendance.roster.config.cancel.button" onClick={() => setBlnConfigOpen(false)} disabled={blnSaving}>{t("cancel", "Cancel")}</Button>
          <Button data-control-id="attendance.roster.config.save.button" variant="contained" onClick={() => void saveConfig()} disabled={blnSaving}>{t("save", "Save")}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={objHistoryEmployee !== null} onClose={() => setObjHistoryEmployee(null)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>
          {t("roster_history", "Roster history")}{objHistoryEmployee ? ` - ${objHistoryEmployee.strEmployeeCode} ${objHistoryEmployee.strEmployeeName}` : ""}
        </DialogTitle>
        <DialogContent>
          <Table size="small">
            <TableHead>
              <TableRow>
                {["Shift", "From", "To", "Status", "Source", "Reason", "Changed on"].map((strLabel) => <TableCell key={strLabel}>{t(`roster_history_${strLabel.toLowerCase().replaceAll(" ", "_")}`, strLabel)}</TableCell>)}
              </TableRow>
            </TableHead>
            <TableBody>
              {lstHistory.map((objRow) => (
                <TableRow key={objRow.intID} sx={objRow.strAssignmentStatus.toUpperCase() === "ACTIVE" ? undefined : { opacity: 0.55 }}>
                  <TableCell>{objRow.strPolicyName || objRow.strPolicyCode}{objRow.blnIsCurrent ? <Chip size="small" color="success" label={t("roster_current", "Current")} sx={{ ml: 1 }} /> : null}</TableCell>
                  <TableCell>{formatDate(objRow.dtEffectiveFrom)}</TableCell>
                  <TableCell>{objRow.dtEffectiveTo ? formatDate(objRow.dtEffectiveTo) : t("roster_open_ended", "Open ended")}</TableCell>
                  <TableCell>{objRow.strAssignmentStatus.toUpperCase() === "ACTIVE" ? t("active", "Active") : t("roster_replaced", "Replaced")}</TableCell>
                  <TableCell>{objRow.strSourceType}</TableCell>
                  <TableCell>{objRow.strAssignmentReason ?? ""}</TableCell>
                  <TableCell>{formatDate(objRow.dtAddedOn)}</TableCell>
                </TableRow>
              ))}
              {!blnHistoryLoading && lstHistory.length === 0 ? <TableRow><TableCell colSpan={7} align="center">{t("roster_no_history_shift", "No shifts assigned yet. The company default shift applies.")}</TableCell></TableRow> : null}
            </TableBody>
          </Table>
          {blnHistoryLoading ? <Box sx={{ p: 2, textAlign: "center", color: "text.secondary" }}>{t("loading", "Loading...")}</Box> : null}
        </DialogContent>
        <DialogActions><Button data-control-id="attendance.roster.history.close.button" onClick={() => setObjHistoryEmployee(null)}>{t("close", "Close")}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
