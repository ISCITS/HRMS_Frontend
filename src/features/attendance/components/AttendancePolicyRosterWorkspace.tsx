"use client";

import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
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
import { DottedLoader } from "@/components/shared/BlockingLoader";
import { onSearchEnter, MasterBreadcrumbs } from "@/components/master/MasterListUi";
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
  const [strSearch, setStrSearch] = useState("");
  const [intDepartmentID, setIntDepartmentID] = useState<number | "">("");
  const [blnLoading, setBlnLoading] = useState(false);
  const [blnSaving, setBlnSaving] = useState(false);
  const [strError, setStrError] = useState("");
  // key `${employeeId}|${isoDate}` -> policy id (null = cleared). Only cells that differ from the saved value are kept.
  const [dicEdits, setDicEdits] = useState<Record<string, number | null>>({});
  const [strReason, setStrReason] = useState("");
  const [strBulkPolicy, setStrBulkPolicy] = useState<string>(STR_CLEAR);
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
    return () => { blnCancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadGrid = useCallback(async () => {
    setBlnLoading(true); setStrError("");
    try {
      const objGrid = await attendanceService.getPolicyRoster({ strFrom: objPeriod.strFrom, strTo: objPeriod.strTo, strSearch: strSearch || undefined, intDepartmentID: intDepartmentID === "" ? undefined : intDepartmentID, strEmployeeStatus: "Active" });
      setLstEmployees(objGrid.lstEmployees);
    } catch (objLoadError) {
      setStrError(objLoadError instanceof Error ? objLoadError.message : t("roster_load_failed", "Unable to load the roster."));
    } finally { setBlnLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [objPeriod.strFrom, objPeriod.strTo, intDepartmentID]);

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
  function setRow(objEmployee: PolicyRosterEmployee, strValue: string) {
    if (strValue === "__keep__") return;
    const intPolicyID = strValue === STR_CLEAR ? null : Number(strValue);
    setDicEdits((dicCurrent) => {
      const dicNext = { ...dicCurrent };
      for (const strDate of lstDates) {
        const strKey = `${objEmployee.intEmployeeID}|${strDate}`;
        if (savedValue(objEmployee, strDate) === intPolicyID) delete dicNext[strKey]; else dicNext[strKey] = intPolicyID;
      }
      return dicNext;
    });
  }
  function applyToAllShown() {
    const intPolicyID = strBulkPolicy === STR_CLEAR ? null : Number(strBulkPolicy);
    setDicEdits((dicCurrent) => {
      const dicNext = { ...dicCurrent };
      for (const objEmployee of lstEmployees) for (const strDate of lstDates) {
        const strKey = `${objEmployee.intEmployeeID}|${strDate}`;
        if (savedValue(objEmployee, strDate) === intPolicyID) delete dicNext[strKey]; else dicNext[strKey] = intPolicyID;
      }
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

  const nodePolicyOptions = [
    <option key="clear" value={STR_CLEAR}>{t("roster_company_default", "— (Company default)")}</option>,
    ...lstPolicies.filter((objPolicy) => objPolicy.blnIsActive).map((objPolicy) => <option key={objPolicy.intID} value={String(objPolicy.intID)}>{objPolicy.strPolicyName || objPolicy.strPolicyCode}</option>),
  ];
  const sxSelect = (blnEdited: boolean, objPolicy?: AttendancePolicy) => {
    const objTone = shiftTone(objPolicy);
    return {
      width: "100%", minWidth: 112, padding: "6px 4px", borderRadius: "8px", fontSize: 12.5, fontWeight: objPolicy ? 700 : 500,
      border: `1px solid ${blnEdited ? "#f59e0b" : objTone.border}`, background: blnEdited ? "#fffbeb" : objTone.bg, color: objTone.fg,
      boxShadow: blnEdited ? "0 0 0 2px rgba(245,158,11,.25)" : "none",
    };
  };

  return (
    <Box className={styles.page} sx={{ "& .MuiOutlinedInput-root": { borderRadius: "9px !important" }, "& .MuiAlert-root": { borderRadius: "9px !important" } }}>
      <MasterBreadcrumbs strSection={t("breadcrumb_attendance", "Attendance")} strTitle={t("breadcrumb_shift_assignment", "Shift Assignment")} />
      <ShiftAssignmentTabs strActive="roster" onChange={(strTab) => { if (strTab === "assignment") onOpenAssignment(); }} onManageShifts={onBack} t={t} />
      {strError ? <Alert severity="error">{strError}</Alert> : null}
      <Box className={styles.controlsCard}>
        <Box className={styles.searchRow} onKeyDown={onSearchEnter(() => void loadGrid())} sx={{ gridTemplateColumns: "minmax(220px,1fr) minmax(190px,.6fr) auto auto !important" }}>
          <TextField data-control-id="attendance.roster.search.input" value={strSearch} onChange={(objEvent) => setStrSearch(objEvent.target.value)} placeholder={t("search_employee", "Search Employee")} size="small" />
          <CommonSearchableSelect controlId="attendance.roster.department.select" label={t("department", "Department")} value={intDepartmentID} onChange={(intValue) => setIntDepartmentID(intValue)} placeholder={t("all", "All")} options={lstDepartments.map(([intID, strName]) => ({ intID, strLabel: strName }))} />
          <Button data-control-id="attendance.roster.search.button" className={styles.primaryButton} size="small" startIcon={<SearchRoundedIcon />} onClick={() => void loadGrid()}>{t("search", "Search")}</Button>
          <Button data-control-id="attendance.roster.settings.button" className={styles.secondaryButton} startIcon={<SettingsRoundedIcon />} disabled={blnReadOnly} onClick={() => { setObjConfigDraft(objConfig); setBlnConfigOpen(true); }}>{t("roster_settings", "Roster Settings")}</Button>
        </Box>
      </Box>
      <Box className={styles.tableCard}>
        <Box className={styles.tableHeaderActions} sx={{ flexWrap: "wrap", gap: 1 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
            <IconButton data-control-id="attendance.roster.prev.button" size="small" onClick={() => setStrAnchor((strCurrent) => shiftAnchor(strCurrent, objConfig, -1))} aria-label={t("previous_period", "Previous period")}><ChevronLeftRoundedIcon /></IconButton>
            <Typography sx={{ fontWeight: 800, minWidth: 210, textAlign: "center" }}>{strPeriodLabel}</Typography>
            <IconButton data-control-id="attendance.roster.next.button" size="small" onClick={() => setStrAnchor((strCurrent) => shiftAnchor(strCurrent, objConfig, 1))} aria-label={t("next_period", "Next period")}><ChevronRightRoundedIcon /></IconButton>
            <Button data-control-id="attendance.roster.today.button" size="small" onClick={() => setStrAnchor(toIso(new Date()))}>{t("today", "Today")}</Button>
            <Chip size="small" label={objConfig.strPeriodType === "MONTHLY" ? t("roster_monthly", "Monthly") : t("roster_weekly", "Weekly")} />
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
            <Box component="select" data-control-id="attendance.roster.bulk.select" value={strBulkPolicy} onChange={(objEvent: React.ChangeEvent<HTMLSelectElement>) => setStrBulkPolicy(objEvent.target.value)} sx={{ ...sxSelect(false), minWidth: 180 }} aria-label={t("roster_bulk_policy", "Policy for all shown")}>{nodePolicyOptions}</Box>
            <Button data-control-id="attendance.roster.bulk.apply.button" className={styles.secondaryButton} size="small" disabled={blnReadOnly || lstEmployees.length === 0} onClick={applyToAllShown}>{t("roster_apply_all", "Apply to all shown")}</Button>
            <TextField data-control-id="attendance.roster.reason.input" label={t("assignment_reason", "Assignment Reason")} value={strReason} onChange={(objEvent) => setStrReason(objEvent.target.value)} size="small" sx={{ minWidth: 220 }} />
            {intEditCount > 0 ? <Chip size="small" color="warning" label={t("roster_unsaved", `${intEditCount} unsaved change(s)`)} onDelete={() => setDicEdits({})} /> : null}
            <Button data-control-id="attendance.roster.save.button" className={styles.primaryButton} startIcon={<SaveRoundedIcon />} disabled={blnReadOnly || blnSaving || intEditCount === 0} onClick={() => void saveRoster()}>{blnSaving ? t("saving", "Saving...") : t("save", "Save")}</Button>
          </Box>
        </Box>
        <Box className={styles.tableWrap} sx={{ overflowX: "auto" }}>
          <Table size="small" className={styles.table} sx={{ minWidth: 260 + lstDates.length * 124 + 190 }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ position: "sticky", left: 0, zIndex: 2, background: "#fff", minWidth: 240 }}>{t("table_employee", "Employee")}</TableCell>
                {lstDates.map((strDate) => <TableCell key={strDate} align="center" sx={{ minWidth: 124, whiteSpace: "nowrap" }}>{dayHeader(strDate)}</TableCell>)}
                <TableCell sx={{ minWidth: 190 }}>{t("roster_set_whole_period", objConfig.strPeriodType === "MONTHLY" ? "Set whole month" : "Set whole week")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {lstEmployees.map((objEmployee) => (
                <TableRow key={objEmployee.intEmployeeID} hover>
                  <TableCell sx={{ position: "sticky", left: 0, zIndex: 1, background: "#fff" }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 800, fontSize: 14 }}>{objEmployee.strEmployeeCode}</Typography>
                        <Typography sx={{ fontSize: 12.5, color: "text.secondary" }} noWrap>{objEmployee.strEmployeeName}</Typography>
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
                    return (
                      <TableCell key={strDate} align="center" sx={{ p: "4px" }}>
                        <Tooltip title={objPolicy ? `${formatTime(objPolicy.strInTime)} - ${formatTime(objPolicy.strOutTime)}` : t("roster_company_default_hint", "Company default policy applies")} placement="top">
                          <Box component="select" data-control-id={`attendance.roster.cell.${objEmployee.intEmployeeID}.${strDate}`} value={intValue === null ? STR_CLEAR : String(intValue)} disabled={blnReadOnly} onChange={(objEvent: React.ChangeEvent<HTMLSelectElement>) => setCell(objEmployee, strDate, objEvent.target.value === STR_CLEAR ? null : Number(objEvent.target.value))} sx={sxSelect(blnEdited, objPolicy)}>
                            {intValue !== null && (!objPolicy || !objPolicy.blnIsActive) ? <option value={String(intValue)}>{objPolicy ? `${objPolicy.strPolicyName || objPolicy.strPolicyCode} (${t("inactive", "Inactive")})` : `#${intValue}`}</option> : null}
                            {nodePolicyOptions}
                          </Box>
                        </Tooltip>
                      </TableCell>
                    );
                  })}
                  <TableCell>
                    <Box component="select" data-control-id={`attendance.roster.row.${objEmployee.intEmployeeID}.select`} value="__keep__" disabled={blnReadOnly} onChange={(objEvent: React.ChangeEvent<HTMLSelectElement>) => setRow(objEmployee, objEvent.target.value)} sx={sxSelect(false)}>
                      <option value="__keep__">{t("roster_choose", "Choose…")}</option>
                      {nodePolicyOptions}
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
              {!blnLoading && lstEmployees.length === 0 ? <TableRow><TableCell colSpan={lstDates.length + 2} align="center">{t("no_assignment_employees", "No employees found.")}</TableCell></TableRow> : null}
            </TableBody>
          </Table>
        </Box>
        {blnLoading ? <Box sx={{ p: 3, textAlign: "center" }}><DottedLoader /></Box> : null}
      </Box>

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
                {["Policy", "From", "To", "Status", "Source", "Reason", "Changed on"].map((strLabel) => <TableCell key={strLabel}>{t(`roster_history_${strLabel.toLowerCase().replaceAll(" ", "_")}`, strLabel)}</TableCell>)}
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
              {!blnHistoryLoading && lstHistory.length === 0 ? <TableRow><TableCell colSpan={7} align="center">{t("roster_no_history", "No assignments yet. The company default policy applies.")}</TableCell></TableRow> : null}
            </TableBody>
          </Table>
          {blnHistoryLoading ? <Box sx={{ p: 2, textAlign: "center", color: "text.secondary" }}>{t("loading", "Loading...")}</Box> : null}
        </DialogContent>
        <DialogActions><Button data-control-id="attendance.roster.history.close.button" onClick={() => setObjHistoryEmployee(null)}>{t("close", "Close")}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
