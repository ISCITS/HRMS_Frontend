"use client";

import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import EditCalendarRoundedIcon from "@mui/icons-material/EditCalendarRounded";
import EventAvailableRoundedIcon from "@mui/icons-material/EventAvailableRounded";
import EventBusyRoundedIcon from "@mui/icons-material/EventBusyRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import FingerprintRoundedIcon from "@mui/icons-material/FingerprintRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import LocationOnRoundedIcon from "@mui/icons-material/LocationOnRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Chip,
  ListItemIcon,
  ListItemText,
  Menu,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme
} from "@mui/material";
import Snackbar from "@/components/shared/AppSnackbar";
import { alpha } from "@mui/material/styles";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import BlockingLoader from "@/components/shared/BlockingLoader";
import { MasterBreadcrumbs, MasterGridSkeleton } from "@/components/master/MasterListUi";
import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import { createApiRequestError } from "@/Common/utils/apiErrorHandler";
import styles from "@/components/master/MasterScreen.module.css";
import { ATTENDANCE_STATUS_COLORS, LATE_ARRIVAL_BADGE_COLOR, type AttendanceDayDto } from "@/features/attendance/dto";
import { useMyAttendance } from "@/features/attendance/hooks/useMyAttendance";
import { attendanceService } from "@/features/attendance/services/attendanceService";
import type { MyAttendanceOverview, MyAttendancePunch } from "@/features/attendance/types/MyAttendanceTypes";
import { type GeoCoords, getCurrentPositionSafe } from "@/features/attendance/utils/geolocation";
import { formatCoords, reverseGeocode } from "@/features/attendance/utils/reverseGeocode";
import { employeeService } from "@/features/employee/services/employeeService";
import HrApplyLeaveOnBehalfDialog from "@/features/leave/components/HrApplyLeaveOnBehalfDialog";
import { useActionRights } from "@/features/security/hooks/useActionRights";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";

// Selectable employee for the Employee dropdown: HR mode's "Employee Attendance" (any employee)
// or ESS manager mode (self + direct reports).
type ReviewEmployeeDto = { intEmployeeID: number; strFullName: string; strEmployeeCode: string | null; blnIsSelf: boolean };

type ToastState = {
  blnOpen: boolean;
  strMessage: string;
  strSeverity: "success" | "error";
};

const lstWeekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toLocalISO(objDate: Date) {
  return `${objDate.getFullYear()}-${String(objDate.getMonth() + 1).padStart(2, "0")}-${String(objDate.getDate()).padStart(2, "0")}`;
}

function getMonthBounds(objDate: Date) {
  return {
    strFromDate: toLocalISO(new Date(objDate.getFullYear(), objDate.getMonth(), 1)),
    strToDate: toLocalISO(new Date(objDate.getFullYear(), objDate.getMonth() + 1, 0)),
  };
}

function formatTime(strValue?: string | null) {
  if (!strValue) return "-";
  const objDate = new Date(strValue);
  if (!Number.isNaN(objDate.getTime())) {
    return objDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return strValue.slice(0, 5);
}

function formatMinutesDuration(intMinutes?: number | null) {
  const intSafeMinutes = Math.max(0, Math.round(Number(intMinutes ?? 0)));
  const intHours = Math.floor(intSafeMinutes / 60);
  const intRemainingMinutes = intSafeMinutes % 60;
  return `${intHours}h ${String(intRemainingMinutes).padStart(2, "0")}m`;
}

function formatDuration(decHours?: number | null) {
  return formatMinutesDuration(Number(decHours ?? 0) * 60);
}

function formatDisplayDate(strValue?: string | null) {
  if (!strValue) return "";
  const objDate = new Date(`${strValue}T00:00:00`);
  if (Number.isNaN(objDate.getTime())) return strValue;
  return objDate.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function parseTimeToMinutes(strValue?: string | null) {
  if (!strValue) return null;
  const [strHours, strMinutes] = strValue.slice(0, 5).split(":");
  const intHours = Number(strHours);
  const intMinutes = Number(strMinutes);
  if (
    !Number.isInteger(intHours) ||
    !Number.isInteger(intMinutes) ||
    intHours < 0 ||
    intHours > 23 ||
    intMinutes < 0 ||
    intMinutes > 59
  ) {
    return null;
  }
  return intHours * 60 + intMinutes;
}

function punchTimeToMinutes(strValue?: string | null) {
  if (!strValue) return null;
  const objDate = new Date(strValue);
  if (!Number.isNaN(objDate.getTime())) {
    return objDate.getHours() * 60 + objDate.getMinutes();
  }
  return parseTimeToMinutes(strValue);
}

function buildPunchTimelineRows(lstPunches: MyAttendancePunch[]) {
  let intOpenInMinutes: number | null = null;
  let intTotalMinutes = 0;
  const lstRows = [...lstPunches]
    .sort((objLeft, objRight) => new Date(objLeft.dtPunchAt).getTime() - new Date(objRight.dtPunchAt).getTime())
    .map((objPunch) => {
      const blnIsInPunch = objPunch.strDirection.toLowerCase() === "in";
      const intPunchMinutes = punchTimeToMinutes(objPunch.dtPunchAt);
      let intPeriodMinutes: number | null = null;

      if (blnIsInPunch) {
        intOpenInMinutes = intPunchMinutes;
      } else if (intOpenInMinutes !== null && intPunchMinutes !== null && intPunchMinutes >= intOpenInMinutes) {
        intPeriodMinutes = intPunchMinutes - intOpenInMinutes;
        intTotalMinutes += intPeriodMinutes;
        intOpenInMinutes = null;
      }

      return { ...objPunch, intPeriodMinutes };
    });

  return { lstRows, intTotalMinutes, blnHasUnmatchedPunch: intOpenInMinutes !== null };
}

// Resolves the captured lat/lng to a short address lazily (only while the timeline dialog
// is open) and shows the raw coordinates on hover, per the "address primary, coordinates as
// a fallback" decision for how punch locations should read to HR/managers.
function PunchLocationLine({
  decGeoLat,
  decGeoLng,
  fnTranslate,
}: {
  decGeoLat: number;
  decGeoLng: number;
  fnTranslate: (strKey: string, strDefault: string) => string;
}) {
  const [strAddress, setStrAddress] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let blnCancelled = false;
    setStrAddress(undefined);
    void reverseGeocode(decGeoLat, decGeoLng).then((strResult) => {
      if (!blnCancelled) setStrAddress(strResult);
    });
    return () => {
      blnCancelled = true;
    };
  }, [decGeoLat, decGeoLng]);

  const strCoords = formatCoords(decGeoLat, decGeoLng);

  return (
    <Tooltip title={strCoords} placement="top" arrow>
      <Stack direction="row" spacing={0.5} alignItems="center" sx={{ gridColumn: "1 / -1", minWidth: 0 }}>
        <LocationOnRoundedIcon fontSize="inherit" sx={{ color: "text.disabled", fontSize: 16 }} />
        <Typography variant="caption" color="text.secondary" noWrap sx={{ minWidth: 0 }}>
          {strAddress === undefined ? fnTranslate("locating", "Locating...") : strAddress ?? strCoords}
        </Typography>
      </Stack>
    </Tooltip>
  );
}

function punchSourceLabel(strSource: string) {
  const strNormalized = strSource.trim().toLowerCase();
  if (["mobile", "app", "phone"].includes(strNormalized)) return "Mobile App";
  if (strNormalized === "web") return "Web";
  if (strNormalized === "biometric") return "Biometric";
  return strSource;
}

function toTitleCase(strValue: string) {
  return strValue
    .replaceAll("_", " ")
    .replace(/\b\w/g, (strMatch) => strMatch.toUpperCase());
}

// A Restricted Holiday the employee applied for and got approved is still status "holiday"
// on the backend (payroll/finalize/regularization all switch on strStatus, so that never
// changes) - this key is purely a frontend display distinction, driven by the additive
// blnIsMyRestrictedHoliday flag, so the employee can tell it apart from a plain holiday.
function attendanceDisplayStatus(objDay?: Pick<AttendanceDayDto, "strStatus" | "blnIsMyRestrictedHoliday"> | null): string {
  if (!objDay) return "";
  return objDay.strStatus === "holiday" && objDay.blnIsMyRestrictedHoliday ? "restricted_holiday" : objDay.strStatus;
}

// Shared panel. ESS mode (default): the caller's own attendance, with Punch In/Out. HR mode
// ("Employee Attendance"): an employee is chosen from a dropdown (same pattern as the HR Leave
// Ledger), the table stays empty until one is picked, and punching is not offered since HR is
// viewing someone else's attendance, not recording their own.
export default function EssAttendancePanel({ blnHrMode = false }: { blnHrMode?: boolean } = {}) {
  const objRouter = useRouter();
  const { t } = useModuleLabels("my_attendance", "Unable to load My Attendance labels.");
  const { blnLoading: blnRightsLoading, canViewAny } = useModuleActionAccess(
    blnHrMode
      ? ["ATTENDANCE_REVIEW"]
      : [
        // Tenants may use either the canonical ESS code or the legacy My Attendance aliases.
        "ESS_ATTENDANCE",
        "ESS_MY_ATTENDANCE",
        "MY_ATTENDANCE",
      ],
  );
  const { canViewAny: canViewRegularization } = useModuleActionAccess([
    "ESS_ATTENDANCE_REGULARIZATION",
    "ATTENDANCE_REGULARIZATION",
  ]);
  const { canViewAny: canViewLeave } = useModuleActionAccess([
    "ESS_LEAVE",
    "ESS_MY_LEAVE_APPLICATIONS",
    "LEAVE",
    "LEAVE_MANAGEMENT",
  ]);
  const {
    objOverview,
    objHistory,
    objShift,
    objOtBalance,
    blnLoading,
    blnPunching,
    strError,
    loadAttendance,
    punch,
  } = useMyAttendance();
  const [lstEmployees, setLstEmployees] = useState<ReviewEmployeeDto[]>([]);
  // objSelectedEmployee is the APPLIED employee; the picker edits intDraftEmployeeID until Search.
  const [objSelectedEmployee, setObjSelectedEmployee] = useState<ReviewEmployeeDto | null>(null);
  const [intDraftEmployeeID, setIntDraftEmployeeID] = useState<number | "">("");
  const [blnEmployeesResolved, setBlnEmployeesResolved] = useState(false);
  const intReviewEmployeeID = objSelectedEmployee?.intEmployeeID ?? undefined;
  // ESS mode only shows the Employee dropdown when the caller manages someone (more than just
  // themselves in the viewable list) - an individual contributor's screen is unchanged. HR mode
  // always shows it.
  const blnShowEmployeeSelector = blnHrMode || lstEmployees.length > 1;
  // Punching/regularizing are self-only actions: available when the caller is viewing their own
  // attendance (always true in ESS mode until proven otherwise by picking a report; never true
  // in HR mode, which never resolves to "self").
  const blnViewingSelf = blnHrMode ? false : (objSelectedEmployee?.blnIsSelf ?? true);

  // Load the selectable employees once. ESS: self + direct reports (line/reporting manager),
  // defaulting to self. HR: every employee in the tenant/company, with no default selection (the
  // table stays empty until one is picked) - mirrors the HR Leave Ledger employee source.
  useEffect(() => {
    let blnActive = true;
    const objPromise: Promise<ReviewEmployeeDto[]> = blnHrMode
      ? employeeService.getEmployees().then((lstResult) =>
        lstResult
          .filter((objEmployee) => !objEmployee.blnIsPartialSave)
          .map((objEmployee) => ({
            intEmployeeID: objEmployee.intID,
            strFullName: objEmployee.strFullName,
            strEmployeeCode: objEmployee.strEmployeeCode,
            blnIsSelf: false,
          })),
      )
      : attendanceService.getMyAttendanceEmployees();
    objPromise
      .then((lstResult) => {
        if (!blnActive) return;
        setLstEmployees(lstResult);
        if (!blnHrMode) {
          const objDefault = lstResult.find((objEmployee) => objEmployee.blnIsSelf) ?? lstResult[0] ?? null;
          setObjSelectedEmployee(objDefault);
          setIntDraftEmployeeID(objDefault?.intEmployeeID ?? "");
        } else if (typeof window !== "undefined") {
          // Deep link from Daily Attendance: /attendance/review?employee=<id>&date=<YYYY-MM-DD>
          const objParams = new URLSearchParams(window.location.search);
          const intLinkedEmployeeID = Number(objParams.get("employee") ?? 0);
          const strLinkedDate = objParams.get("date") ?? "";
          const objLinkedEmployee = intLinkedEmployeeID > 0 ? lstResult.find((objEmployee) => objEmployee.intEmployeeID === intLinkedEmployeeID) : undefined;
          if (objLinkedEmployee) {
            setObjSelectedEmployee(objLinkedEmployee);
            setIntDraftEmployeeID(objLinkedEmployee.intEmployeeID);
            if (/^\d{4}-\d{2}-\d{2}$/.test(strLinkedDate)) setStrSelectedDate(strLinkedDate);
          }
        }
      })
      .catch(() => {
        /* ESS: fall back to self-only (endpoint defaults to caller). HR: leave the list empty. */
      })
      .finally(() => {
        if (blnActive) setBlnEmployeesResolved(true);
      });
    return () => {
      blnActive = false;
    };
  }, [blnHrMode]);
  const objTheme = useTheme();
  const blnMobile = useMediaQuery(objTheme.breakpoints.down("sm"));
  const objToday = useMemo(() => new Date(), []);
  const strToday = useMemo(() => toLocalISO(objToday), [objToday]);
  // objMonth is the APPLIED month. The Month/Year dropdowns edit the drafts until Search; the
  // previous/next arrows and Today are navigation and move the applied month directly.
  const [objMonth, setObjMonth] = useState(
    () => new Date(objToday.getFullYear(), objToday.getMonth(), 1),
  );
  const [intDraftMonth, setIntDraftMonth] = useState(() => objToday.getMonth());
  const [intDraftYear, setIntDraftYear] = useState(() => objToday.getFullYear());
  // Bumped by Search so it reloads even when the applied filters did not change.
  const [intReloadToken, setIntReloadToken] = useState(0);
  const [strSelectedDate, setStrSelectedDate] = useState(strToday);
  const [blnPunchDialogOpen, setBlnPunchDialogOpen] = useState(false);
  const [strPunchGeoStatus, setStrPunchGeoStatus] = useState<"idle" | "capturing" | "captured" | "unavailable">("idle");
  const objPunchGeoRef = useRef<GeoCoords | null>(null);
  const [blnPolicyDialogOpen, setBlnPolicyDialogOpen] = useState(false);
  // HR mode: clicking a day opens the same action menu as Daily Attendance's row menu.
  const [strApplyLeaveDate, setStrApplyLeaveDate] = useState<string | null>(null);
  // Mirrors the backend rule: a manage/add/edit/approve/override action on an HR (non-ESS) leave module.
  const { objRights: objLeaveRights } = useActionRights();
  const blnCanApplyLeaveOnBehalf = blnHrMode && Object.entries(objLeaveRights.dicAllowedActions ?? {}).some(
    ([strModuleCode, lstActions]) => {
      const strModule = strModuleCode.toUpperCase().replaceAll("-", "_").replaceAll(" ", "_");
      return strModule.includes("LEAVE")
        && !strModule.startsWith("ESS")
        && (lstActions ?? []).some((strAction) => ["MANAGE", "ADD", "EDIT", "APPROVE", "LEAVE_MANAGE", "LEAVE_APPROVE", "LEAVE_OVERRIDE"].includes(String(strAction).toUpperCase()));
    },
  );
  const [objDayMenu, setObjDayMenu] = useState<{ strDate: string; intTop: number; intLeft: number } | null>(null);
  function handleDayClick(strDate: string, objEvent: { clientX: number; clientY: number }) {
    setStrSelectedDate(strDate);
    if (blnHrMode && intReviewEmployeeID) {
      setObjDayMenu({ strDate, intTop: objEvent.clientY, intLeft: objEvent.clientX });
    }
  }
  function goToFromDayMenu(strPath: string) {
    setObjDayMenu(null);
    objRouter.push(strPath);
  }
  const [blnTimelineDialogOpen, setBlnTimelineDialogOpen] = useState(false);
  const [objSelectedOverview, setObjSelectedOverview] = useState<MyAttendanceOverview | null>(null);
  const [blnTimelineLoading, setBlnTimelineLoading] = useState(false);
  const [strTimelineError, setStrTimelineError] = useState("");
  const [objToast, setObjToast] = useState<ToastState>({
    blnOpen: false,
    strMessage: "",
    strSeverity: "success",
  });
  const blnCanViewMyAttendance = canViewAny();

  const objMonthBounds = useMemo(() => getMonthBounds(objMonth), [objMonth]);
  const lstDisplayDays = useMemo(() => {
    const dicRecorded = new Map(
      (objHistory?.lstDays ?? [])
        .filter((objDay): objDay is AttendanceDayDto & { dtWorkDate: string } => Boolean(objDay.dtWorkDate))
        .map((objDay) => [objDay.dtWorkDate, objDay]),
    );
    const lstDays: AttendanceDayDto[] = [];
    const objCursor = new Date(`${objMonthBounds.strFromDate}T00:00:00`);
    const objEnd = new Date(`${objMonthBounds.strToDate}T00:00:00`);
    while (objCursor <= objEnd) {
      const strDate = toLocalISO(objCursor);
      const objRecorded = dicRecorded.get(strDate);
      if (objRecorded) {
        // The backend already resolves Holiday > Weekly Off > Approved Leave for any
        // date without a persisted attendance-day row (see clsAttendanceService
        // ._unrecordedDay), using the employee's applicable Attendance Policy - not the
        // calendar's Saturday/Sunday guess. Trust it as the single source of truth
        // instead of re-deriving weekly-off/absent here.
        lstDays.push(objRecorded);
      } else if (strDate <= strToday) {
        // Should be rare (backend fills every past/current date); keep a minimal
        // Absent fallback so the calendar never renders a blank cell for a past date.
        lstDays.push({
          intID: 0,
          intEmployeeID: objShift?.intEmployeeID ?? 0,
          dtWorkDate: strDate,
          strStatus: "absent",
          strFirstIn: null,
          strLastOut: null,
          decWorkedHours: 0,
          intLateMinutes: 0,
          intEarlyMinutes: 0,
          decOtHours: 0,
          blnIsPaid: false,
          blnIsFinalized: false,
          strRemark: null,
        });
      }
      // Future dates without a record are intentionally omitted; the calendar/list
      // views render them as "Not Processed" via blnFutureDate, not as Absent.
      objCursor.setDate(objCursor.getDate() + 1);
    }
    return lstDays;
  }, [objHistory, objMonthBounds.strFromDate, objMonthBounds.strToDate, objShift, strToday]);
  const dicDaysByDate = useMemo(
    () => Object.fromEntries(lstDisplayDays.map((objDay) => [objDay.dtWorkDate, objDay])),
    [lstDisplayDays],
  );
  const dicDisplayStatusCounts = useMemo(() => {
    const dicCounts: Record<string, number> = {};
    lstDisplayDays.forEach((objDay) => {
      dicCounts[objDay.strStatus] = (dicCounts[objDay.strStatus] ?? 0) + 1;
    });
    return dicCounts;
  }, [lstDisplayDays]);
  const objSelectedDay = dicDaysByDate[strSelectedDate] ?? (
    objOverview?.dtDate === strSelectedDate ? objOverview.objDay : null
  );
  const lstSelectedPunches = objSelectedOverview?.dtDate === strSelectedDate ? objSelectedOverview.lstPunches : [];
  const objPunchTimeline = useMemo(
    () => buildPunchTimelineRows(lstSelectedPunches),
    [lstSelectedPunches],
  );
  const blnSelectedDayEligibleForRegularization = Boolean(
    objSelectedDay
      && strSelectedDate <= strToday
      && objSelectedDay.blnIsFinalized
      && (
        objSelectedDay.strStatus === "absent"
        || objSelectedDay.strStatus === "half_day"
        || (objSelectedDay.strStatus === "present" && (!objSelectedDay.strFirstIn || !objSelectedDay.strLastOut))
      ),
  );
  const blnSelectedDayHasUnmatchedPunch = strSelectedDate === strToday
    && objOverview?.dtDate === strSelectedDate
    && objPunchTimeline.blnHasUnmatchedPunch;
  const strSelectedWorkedHours = objPunchTimeline.lstRows.length > 0
    ? formatMinutesDuration(objPunchTimeline.intTotalMinutes)
    : formatDuration(objSelectedDay?.decWorkedHours);
  // The Shift dialog describes the SELECTED date, so prefer the selected-date overview; the
  // main overview is always loaded for today and would show the wrong shift for other dates.
  const objShiftPolicy = objSelectedOverview?.dtDate === strSelectedDate
    ? objSelectedOverview.objPolicy
    : objOverview?.dtDate === strSelectedDate ? objOverview.objPolicy : null;
  const blnShowOtHours = Boolean(objOverview?.objPolicy?.blnOtEnabled);
  const strMonthlyWorkedHours = useMemo(() => {
    const intTotalMinutes = (objHistory?.lstDays ?? []).reduce((intTotal, objDay) => {
      const blnUsePunchTimeline = objDay.dtWorkDate === strSelectedDate && objPunchTimeline.lstRows.length > 0;
      const intDayMinutes = blnUsePunchTimeline
        ? objPunchTimeline.intTotalMinutes
        : Math.round(Number(objDay.decWorkedHours ?? 0) * 60);
      return intTotal + intDayMinutes;
    }, 0);

    return formatMinutesDuration(intTotalMinutes);
  }, [objHistory?.lstDays, objPunchTimeline.intTotalMinutes, objPunchTimeline.lstRows.length, strSelectedDate]);

  const loadSelectedMonth = useCallback(() => loadAttendance(
    strToday,
    objMonthBounds.strFromDate,
    objMonthBounds.strToDate,
    intReviewEmployeeID,
    blnHrMode,
  ), [loadAttendance, objMonthBounds.strFromDate, objMonthBounds.strToDate, strToday, intReviewEmployeeID, blnHrMode]);

  useEffect(() => {
    if (blnRightsLoading || !blnCanViewMyAttendance) return;
    if (!blnEmployeesResolved) return; // wait until the initial/self selection (ESS) or list (HR) is known
    if (blnHrMode && !intReviewEmployeeID) return; // HR mode: wait until an employee is chosen
    void loadSelectedMonth();
  }, [blnCanViewMyAttendance, blnRightsLoading, loadSelectedMonth, blnHrMode, blnEmployeesResolved, intReviewEmployeeID, intReloadToken]);

  useEffect(() => {
    if (blnRightsLoading || !blnCanViewMyAttendance) return;
    if (!blnEmployeesResolved) return;
    if (blnHrMode && !intReviewEmployeeID) {
      setObjSelectedOverview(null);
      return;
    }

    let blnCancelled = false;
    setBlnTimelineLoading(true);
    setStrTimelineError("");

    const objOverviewPromise = blnHrMode
      ? attendanceService.getAttendanceReviewOverview(strSelectedDate, intReviewEmployeeID as number)
      : attendanceService.getMyAttendanceOverview(strSelectedDate, intReviewEmployeeID);

    objOverviewPromise
      .then((objResult) => {
        if (!blnCancelled) {
          setObjSelectedOverview(objResult);
        }
      })
      .catch(async (objError) => {
        const objHandledError = await createApiRequestError(objError);
        if (!blnCancelled) {
          setObjSelectedOverview(null);
          setStrTimelineError(objHandledError.message);
        }
      })
      .finally(() => {
        if (!blnCancelled) {
          setBlnTimelineLoading(false);
        }
      });

    return () => {
      blnCancelled = true;
    };
  }, [blnCanViewMyAttendance, blnRightsLoading, strSelectedDate, blnHrMode, intReviewEmployeeID, blnEmployeesResolved, intReloadToken]);

  const lstCalendarCells = useMemo(() => {
    const intYear = objMonth.getFullYear();
    const intMonth = objMonth.getMonth();
    const intLeadingDays = new Date(intYear, intMonth, 1).getDay();
    const intDaysInMonth = new Date(intYear, intMonth + 1, 0).getDate();
    const lstCells: Array<string | null> = Array.from({ length: intLeadingDays }, () => null);
    for (let intDay = 1; intDay <= intDaysInMonth; intDay += 1) {
      lstCells.push(toLocalISO(new Date(intYear, intMonth, intDay)));
    }
    return lstCells;
  }, [objMonth]);

  const lstMonthDays = useMemo(
    () => lstCalendarCells.filter((strDate): strDate is string => Boolean(strDate)),
    [lstCalendarCells],
  );
  // Includes a year ahead of the current one so navigating past December with the "next
  // month" control always lands on a year that's still present in this dropdown.
  const lstYears = useMemo(
    () => Array.from({ length: 5 }, (_, intIndex) => objToday.getFullYear() - 3 + intIndex),
    [objToday],
  );

  // Navigation: moves the applied month and keeps the Month/Year dropdowns in sync with it.
  function moveMonth(intDelta: number) {
    const objNextMonth = new Date(objMonth.getFullYear(), objMonth.getMonth() + intDelta, 1);
    setObjMonth(objNextMonth);
    setIntDraftMonth(objNextMonth.getMonth());
    setIntDraftYear(objNextMonth.getFullYear());
    setStrSelectedDate(toLocalISO(objNextMonth));
  }

  function goToToday() {
    setObjMonth(new Date(objToday.getFullYear(), objToday.getMonth(), 1));
    setIntDraftMonth(objToday.getMonth());
    setIntDraftYear(objToday.getFullYear());
    setStrSelectedDate(strToday);
  }

  // Search applies the draft employee and month/year, and always reloads.
  function applySearch() {
    const objNextEmployee = intDraftEmployeeID === ""
      ? objSelectedEmployee
      : lstEmployees.find((objEmployee) => objEmployee.intEmployeeID === intDraftEmployeeID) ?? objSelectedEmployee;
    setObjSelectedEmployee(objNextEmployee);
    if (intDraftYear !== objMonth.getFullYear() || intDraftMonth !== objMonth.getMonth()) {
      const objNextMonth = new Date(intDraftYear, intDraftMonth, 1);
      setObjMonth(objNextMonth);
      setStrSelectedDate(toLocalISO(objNextMonth));
    }
    setIntReloadToken((intValue) => intValue + 1);
  }

  function openPunchDialog() {
    setBlnPunchDialogOpen(true);
    setStrPunchGeoStatus("capturing");
    objPunchGeoRef.current = null;
    void getCurrentPositionSafe().then((objGeo) => {
      objPunchGeoRef.current = objGeo;
      setStrPunchGeoStatus(objGeo ? "captured" : "unavailable");
    });
  }

  async function confirmPunch() {
    if (!objOverview) return;
    try {
      await punch(objOverview.strNextPunchDirection, objPunchGeoRef.current);
      setBlnPunchDialogOpen(false);
      setObjToast({
        blnOpen: true,
        strMessage: t("punch_recorded", "Punch recorded successfully."),
        strSeverity: "success",
      });
      await loadSelectedMonth();
    } catch {
      setObjToast({
        blnOpen: true,
        strMessage: t("punch_failed", "Unable to record the punch."),
        strSeverity: "error",
      });
    }
  }

  function renderStatusChip(objDay?: AttendanceDayDto | null) {
    if (!objDay) return <Chip size="small" label={t("not_recorded", "No attendance record")} />;
    const strDisplayStatus = attendanceDisplayStatus(objDay);
    const objColor = ATTENDANCE_STATUS_COLORS[strDisplayStatus] ?? {
      bg: "#f1f5f9",
      fg: "#475569",
      short: "",
    };
    const strFallbackLabel = strDisplayStatus === "weekly_off"
      ? "Weekly Off"
      : strDisplayStatus === "restricted_holiday"
        ? "Restricted Holiday"
        : toTitleCase(strDisplayStatus);
    return (
      <Chip
        size="small"
        label={strDisplayStatus === "weekly_off"
          ? t("status_weekly_off", strFallbackLabel)
          : t(`status_${strDisplayStatus}`, strFallbackLabel)}
        sx={{ bgcolor: objColor.bg, color: objColor.fg, fontWeight: 800, textTransform: "capitalize" }}
      />
    );
  }

  if (blnRightsLoading) {
    return (
      <Stack spacing={1.5}>
        <MasterBreadcrumbs strSection={t("breadcrumb_attendance", "Attendance")} strTitle={blnHrMode ? t("breadcrumb_attendance_review", "Employee Attendance") : t("breadcrumb_my_attendance", "My Attendance")} />
        <MasterGridSkeleton strControlId="attendance.review.skeleton" intColumns={7} />
      </Stack>
    );
  }
  if (!blnCanViewMyAttendance) {
    return (
      <Alert severity="warning">
        {blnHrMode
          ? t("attendance_review_permission_denied", "Employee Attendance access is not available for your user group.")
          : t("permission_denied", "My Attendance access is not available for your user group.")}
      </Alert>
    );
  }

  const objEmployeeSelector = blnShowEmployeeSelector ? (
    <CommonSearchableSelect
      className="app-mui-text-field"
      showSearchIcon={false}
      controlId="attendance-review.employee.select"
      label="Employee"
      placeholder="Search employee..."
      options={lstEmployees.map((objEmployee) => ({
        intID: objEmployee.intEmployeeID,
        strLabel: objEmployee.strFullName,
        strCode: objEmployee.strEmployeeCode ?? undefined,
      }))}
      getOptionLabel={(dicOption) => (dicOption.strCode ? `${dicOption.strLabel} (${dicOption.strCode})` : dicOption.strLabel)}
      value={intDraftEmployeeID}
      onChange={(intValue) => {
        if (intValue === "") return;
        const objNext = lstEmployees.find((objEmployee) => objEmployee.intEmployeeID === intValue) ?? null;
        if (objNext) setIntDraftEmployeeID(objNext.intEmployeeID);
      }}
      sx={{ width: { xs: "100%", sm: 300 } }}
    />
  ) : null;

  const objSearchButton = (
    <Button
      data-control-id="ess.my-attendance.search.button"
      className={styles.primaryButton}
      startIcon={<SearchRoundedIcon />}
      disabled={blnHrMode && intDraftEmployeeID === ""}
      onClick={applySearch}
    >
      {t("search", "Search")}
    </Button>
  );

  return (
    <Stack spacing={1.5}>
      <MasterBreadcrumbs strSection={t("breadcrumb_attendance", "Attendance")} strTitle={blnHrMode ? t("breadcrumb_attendance_review", "Employee Attendance") : t("breadcrumb_my_attendance", "My Attendance")} />
      {blnHrMode && objEmployeeSelector && !objSelectedEmployee ? (
        <Box className={styles.controlsCard} data-control-id="attendance-review.filters.card" sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
          <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: { xs: "1fr", sm: "minmax(260px, 420px) auto" }, alignItems: "center", mt: 1 }}>
            {objEmployeeSelector}
            <Box className={styles.searchActions}>{objSearchButton}</Box>
          </Box>
        </Box>
      ) : null}

      {blnHrMode && !objSelectedEmployee ? (
        <Paper variant="outlined" sx={{ borderRadius: "16px", p: 6, textAlign: "center" }}>
          <AccessTimeRoundedIcon sx={{ fontSize: 40, color: "#94a3b8", mb: 1 }} />
          <Typography sx={{ color: "text.secondary", fontWeight: 600 }}>
            Select an employee to view their attendance.
          </Typography>
        </Paper>
      ) : (
      <>
      <Paper
        data-control-id="ess.my-attendance.controls.toolbar"
        sx={{
          px: { xs: 1, md: 1.25 },
          py: 1,
          borderRadius: "10px",
          display: "flex",
          flexWrap: "wrap",
          rowGap: 1,
          alignItems: "center",
          columnGap: 1.5,
          justifyContent: objEmployeeSelector ? "space-between" : "flex-end",
          boxShadow: "none",
          border: "1px solid rgba(31, 91, 142, 0.18)",
        }}
      >
        {objEmployeeSelector}
        {objSelectedEmployee && !objSelectedEmployee.blnIsSelf ? (
          <Alert
            severity="info"
            variant="outlined"
            sx={{ borderRadius: "12px", py: 0, flex: "1 1 240px", minWidth: 0, "& .MuiAlert-message": { py: 0.75 } }}
          >
            Viewing attendance for <strong>{objSelectedEmployee.strFullName}</strong>
            {objSelectedEmployee.strEmployeeCode ? ` (${objSelectedEmployee.strEmployeeCode})` : ""}
          </Alert>
        ) : null}
        <Stack
          direction="row"
          spacing={0.75}
          alignItems="center"
          justifyContent={{ xs: "flex-start", md: "flex-end" }}
          flexWrap="wrap"
          useFlexGap
          sx={{
            ml: { md: "auto" },
            maxWidth: "100%",
            rowGap: 0.75,
            "& .MuiButton-root": {
              height: 40,
              minHeight: 40,
              borderRadius: "8px",
              fontWeight: 800,
              textTransform: "none",
            },
            "& .MuiButton-root.MuiButton-outlined": {
              bgcolor: "#fff",
              borderColor: "var(--app-primary-color)",
              color: "var(--app-primary-color)",
              "&:hover": { bgcolor: "rgba(255,255,255,.92)", borderColor: "var(--app-primary-color)" },
            },
            "& .MuiInputBase-root": {
              bgcolor: "#fff",
              height: 40,
              borderRadius: "8px",
            },
            "& .MuiSelect-select": {
              display: "flex",
              alignItems: "center",
              py: 0,
            },
          }}
        >
          <Button
            data-control-id="ess.my-attendance.policy-info.button"
            variant="outlined"
            startIcon={<InfoOutlinedIcon />}
            onClick={() => setBlnPolicyDialogOpen(true)}
            sx={{ bgcolor: "#fff", borderColor: "var(--app-primary-color)", color: "var(--app-primary-color)", "&:hover": { bgcolor: "rgba(255,255,255,.92)", borderColor: "var(--app-primary-color)" } }}
          >
            {t("my_shift", "My Shift")}
          </Button>
          <Button data-control-id="ess.my-attendance.previous-month.button" variant="outlined" onClick={() => moveMonth(-1)} aria-label={t("previous_month", "Previous month")} sx={{ minWidth: 44, width: 44, px: 0 }}><ChevronLeftRoundedIcon /></Button>
          <TextField
            data-control-id="ess.my-attendance.month.select"
            select
            size="small"
            value={intDraftMonth}
            onChange={(objEvent) => setIntDraftMonth(Number(objEvent.target.value))}
            sx={{ width: 126 }}
          >
            {Array.from({ length: 12 }, (_, intMonth) => (
              <MenuItem key={intMonth} value={intMonth}>
                {new Date(2020, intMonth, 1).toLocaleString([], { month: "long" })}
              </MenuItem>
              ))}
            </TextField>
          <Button data-control-id="ess.my-attendance.next-month.button" variant="outlined" onClick={() => moveMonth(1)} aria-label={t("next_month", "Next month")} sx={{ minWidth: 44, width: 44, px: 0 }}><ChevronRightRoundedIcon /></Button>
          <TextField
            data-control-id="ess.my-attendance.year.select"
            select
            size="small"
            value={intDraftYear}
            onChange={(objEvent) => setIntDraftYear(Number(objEvent.target.value))}
            sx={{ width: 96 }}
          >
            {lstYears.map((intYear) => <MenuItem key={intYear} value={intYear}>{intYear}</MenuItem>)}
          </TextField>
          <Button data-control-id="ess.my-attendance.today.button" variant="outlined" onClick={goToToday} sx={{ minWidth: 72, px: 1.5 }}>{t("today", "Today")}</Button>
          {objSearchButton}
        </Stack>
      </Paper>

      {strError ? (
        <Alert
          severity="error"
          action={(
            <Button
              data-control-id="ess.my-attendance.retry.button"
              color="inherit"
              size="small"
              onClick={() => void loadSelectedMonth()}
            >
              {t("retry", "Retry")}
            </Button>
          )}
        >
          {strError}
        </Alert>
      ) : null}

      <Grid container spacing={1} alignItems="stretch">
        <Grid item xs={12} sm={5} md={3} lg={3} sx={{ display: "flex" }}>
          <Paper sx={{ p: { xs: 1.25, md: 1.5 }, borderRadius: "10px", border: "1px solid", borderColor: "divider", flex: 1, minWidth: 0, minHeight: 120, boxShadow: 0, overflow: "hidden", position: "relative" }}>
            <Box sx={{ position: "absolute", top: 8, right: 12, zIndex: 1 }}>
              {renderStatusChip(objSelectedDay)}
            </Box>
            <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between" flexWrap="wrap" rowGap={1} useFlexGap sx={{ minHeight: "100%" }}>
              <Box sx={{ minWidth: 120, flex: "1 1 120px", pr: 0 }}>
                <Typography fontWeight={900} noWrap>
                  {strSelectedDate === strToday
                    ? t("today", "Today")
                    : t("selected_date", "Selected Date")}
                </Typography>
                <Typography variant="h6" fontWeight={900} sx={{ mt: 0.25, fontSize: { md: "1.08rem", xl: "1.25rem" }, whiteSpace: "nowrap" }}>
                  {new Date(`${strSelectedDate}T00:00:00`).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" })}
                </Typography>
                <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 0.75 }} flexWrap="wrap" useFlexGap>
                  {strSelectedDate === strToday ? (
                    <Typography variant="body2" color="text.secondary" sx={{ textTransform: "capitalize" }}>
                      {t(`state_${objOverview?.strCurrentState ?? "not_punched"}`, toTitleCase(objOverview?.strCurrentState ?? "not_punched"))}
                    </Typography>
                  ) : null}
                </Stack>
              </Box>
              {blnViewingSelf ? (
                <Box sx={{ flex: "0 0 auto", minWidth: 0, display: "flex", justifyContent: "flex-end" }}>
                  {strSelectedDate === strToday && objOverview?.blnPunchEnabled !== false ? (
                    <Button
                      data-control-id={`ess.my-attendance.punch-${objOverview?.strNextPunchDirection ?? "in"}.button`}
                      size="medium"
                      variant="contained"
                      startIcon={<FingerprintRoundedIcon />}
                      disabled={blnLoading || blnPunching || !objOverview?.blnCanPunch}
                      onClick={openPunchDialog}
                      sx={{ minHeight: 44, px: 1.25, borderRadius: "8px", fontWeight: 900, whiteSpace: "nowrap", flexShrink: 0 }}
                    >
                      {blnPunching
                        ? t("recording", "Recording...")
                        : objOverview?.strNextPunchDirection === "out"
                          ? t("punch_out", "Punch Out")
                          : t("punch_in", "Punch In")}
                    </Button>
                  ) : null}
                </Box>
              ) : null}
            </Stack>
            {blnViewingSelf && strSelectedDate === strToday && !objOverview?.blnCanPunch ? (
              <Alert severity="info" sx={{ mt: 1, py: 0, "& .MuiAlert-message": { py: 0.75 } }}>
                {t(
                  `unavailable_${objOverview?.strUnavailableReasonCode ?? "unknown"}`,
                  objOverview?.strUnavailableReasonCode === "PUNCH_DISABLED"
                    ? "Punch In / Punch Out is not enabled. Attendance is recorded through imports."
                    : objOverview?.strUnavailableReasonCode === "ATTENDANCE_POLICY_NOT_FOUND"
                    ? "No shift applies today."
                    : "Attendance punching is unavailable today.",
                )}
              </Alert>
            ) : null}
          </Paper>
        </Grid>

        <Grid item xs={12} sm={7} md={4} lg={4} sx={{ display: "flex" }}>
          <Paper sx={{ p: { xs: 1.25, md: 1.5 }, borderRadius: "10px", border: "1px solid", borderColor: "divider", flex: 1, minWidth: 0, minHeight: 120, boxShadow: 0, overflow: "hidden" }}>
            <Typography fontWeight={900} sx={{ mb: 0.75 }}>{t("selected_day_summary", "Selected Day Summary")}</Typography>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(3, minmax(0, 1fr))", md: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" },
                gap: 0.75,
              }}
            >
              {[
                [t("first_in", "First In"), objSelectedDay?.strFirstIn?.slice(0, 5) ?? "—"],
                [t("last_out", "Last Out"), objSelectedDay?.strLastOut?.slice(0, 5) ?? "—"],
                [
                  t("worked_hours", "Worked Hours"),
                  blnSelectedDayHasUnmatchedPunch
                    ? t("punch_unmatched", "Awaiting Punch Out")
                    : strSelectedWorkedHours,
                ],
                ...(blnShowOtHours ? [[t("overtime_hours", "OT Hours"), formatDuration(objSelectedDay?.decOtHours)]] : []),
                ...((objSelectedDay?.intLateMinutes ?? 0) > 0 ? [[t("late_by", "Late By"), `${objSelectedDay?.intLateMinutes} min`]] : []),
                ...((objSelectedDay?.intEarlyMinutes ?? 0) > 0 ? [[t("early_by", "Early By"), `${objSelectedDay?.intEarlyMinutes} min`]] : []),
                [t("paid_day", "Paid Day"), objSelectedDay ? (objSelectedDay.blnIsPaid ? t("yes", "Yes") : t("no", "No")) : "—"],
              ].map(([strLabel, strValue]) => (
                <Box key={strLabel} sx={{ px: 1, py: 0.6, minHeight: 52, minWidth: 0, bgcolor: "action.hover", borderRadius: "10px", overflow: "hidden" }}>
                  <Typography variant="caption" lineHeight={1.1} color="text.secondary" noWrap>{strLabel}</Typography>
                  <Typography
                    variant="body2"
                    lineHeight={1.25}
                    fontWeight={900}
                    title={String(strValue)}
                    noWrap
                    sx={{ mt: 0.4, fontSize: { xs: "0.78rem", md: "0.76rem", xl: "0.875rem" }, overflow: "hidden", textOverflow: "ellipsis" }}
                  >
                    {strValue}
                  </Typography>
                </Box>
              ))}
              <Button
                data-control-id="ess.my-attendance.punch-timeline.button"
                variant="contained"
                size="small"
                startIcon={<AccessTimeRoundedIcon />}
                onClick={() => setBlnTimelineDialogOpen(true)}
                sx={{
                  minHeight: blnHrMode ? undefined : 52,
                  alignSelf: blnHrMode ? "center" : undefined,
                  justifySelf: blnHrMode ? "start" : undefined,
                  gridColumn: blnHrMode ? "1 / -1" : undefined,
                  minWidth: blnHrMode ? "max-content" : 0,
                  px: blnHrMode ? 1.5 : 1,
                  py: blnHrMode ? 0.5 : undefined,
                  borderRadius: "10px",
                  fontWeight: 700,
                  boxShadow: "none",
                  whiteSpace: "nowrap",
                }}
              >
                {t("punch_timeline", "Punch Timeline")}
              </Button>
            </Box>
            <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ mt: 0.75 }}>
              {blnViewingSelf && strSelectedDate <= strToday && canViewRegularization() ? (
                <Button
                  data-control-id="ess.my-attendance.regularize.button"
                  variant="outlined"
                  size="small"
                  onClick={() => objRouter.push(`/ess/attendance/regularization?date=${encodeURIComponent(strSelectedDate)}`)}
                  sx={{ minHeight: 44, px: 1.25, borderRadius: "10px", fontWeight: 700, whiteSpace: "nowrap", flex: "0 0 auto" }}
                >
                  {t("regularize", "Regularize")}
                </Button>
              ) : null}
              {blnViewingSelf && canViewLeave() ? (
                <Button
                  data-control-id="ess.my-attendance.apply-leave.button"
                  variant="outlined"
                  size="small"
                  onClick={() => objRouter.push(`/ess/leave?view=apply&date=${encodeURIComponent(strSelectedDate)}`)}
                  sx={{ minHeight: 44, px: 1.25, borderRadius: "10px", fontWeight: 700, whiteSpace: "nowrap", flex: "0 0 auto" }}
                >
                  {t("apply_leave", "Apply Leave")}
                </Button>
              ) : null}
            </Stack>
          </Paper>
        </Grid>

        <Grid item xs={12} md={5} lg={5} sx={{ display: "flex" }}>
          <Paper sx={{ p: { xs: 1.25, md: 1.5 }, borderRadius: "10px", border: "1px solid", borderColor: "divider", flex: 1, minWidth: 0, minHeight: 120, boxShadow: 0, overflow: "hidden" }}>
            <Typography fontWeight={900} sx={{ mb: 0.25 }}>{t("monthly_summary", "Monthly Summary")}</Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", columnGap: 1 }}>
              <Typography variant="caption" color="text.secondary">
                {objMonth.toLocaleDateString([], { month: "long", year: "numeric" })}
              </Typography>
              <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                {objOtBalance?.blnOtCompOffConversionEnabled ? (
                  <Typography
                    variant="caption"
                    data-control-id="ess.my-attendance.ot-balance.note"
                    color="text.secondary"
                    sx={{ textAlign: "right" }}
                  >
                    {t("ot_balance_towards_compoff", "OT Balance toward Comp-Off")}: {formatDuration(objOtBalance.decAccumulatedOtHours)} / {formatDuration(objOtBalance.decOtMinHours)}
                  </Typography>
                ) : null}
                {objHistory?.objSummary.objLateArrivalLop ? (
                  <Typography
                    variant="caption"
                    data-control-id="ess.my-attendance.late-arrival-lop-note"
                    sx={{ textAlign: "right" }}
                    color={objHistory.objSummary.objLateArrivalLop.decLopDaysMtd > 0 ? "warning.dark" : "text.secondary"}
                    fontWeight={objHistory.objSummary.objLateArrivalLop.decLopDaysMtd > 0 ? 700 : 400}
                  >
                    {objHistory.objSummary.objLateArrivalLop.decLopDaysMtd > 0
                      ? `${objHistory.objSummary.objLateArrivalLop.decLopDaysMtd} ${t("late_arrival_lop_applied_suffix", "day LOP applied this month from late arrivals")}`
                      : `${objHistory.objSummary.objLateArrivalLop.intOccurrencesUntilNextDeduction} ${t(
                          "late_arrival_lop_progress_suffix",
                          `more late arrival(s) triggers ${objHistory.objSummary.objLateArrivalLop.decUnitDeductionDays} day LOP`,
                        )}`}
                  </Typography>
                ) : null}
              </Box>
            </Box>
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", columnGap: 0.5, mt: 1, alignItems: "start" }}>
              {[
                [t("present", "Present"), dicDisplayStatusCounts.present ?? 0],
                [t("absent", "Absent"), dicDisplayStatusCounts.absent ?? 0],
                [t("half_day", "Half Day"), dicDisplayStatusCounts.half_day ?? 0],
                [t("leave", "Leave"), (dicDisplayStatusCounts.on_leave ?? 0) + (dicDisplayStatusCounts.lwp ?? 0)],
                [t("worked_hours", "Worked Hours"), strMonthlyWorkedHours],
                [t("late_occurrences_short", "Late Occ."), objHistory?.objSummary.intLateOccurrences ?? 0],
                [t("early_occurrences_short", "Early Departure"), objHistory?.objSummary.intEarlyOccurrences ?? 0],
              ].map(([strLabel, objValue]) => (
                <Box key={strLabel} sx={{ minWidth: 0, textAlign: "center", px: 0.25 }}>
                  <Typography variant="body2" lineHeight={1.15} fontWeight={900} noWrap>{objValue}</Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    title={String(strLabel)}
                    sx={{ display: "block", mt: 0.3, fontSize: "0.68rem", lineHeight: 1.2, overflowWrap: "anywhere" }}
                  >
                    {strLabel}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Paper>
        </Grid>
      </Grid>

      <Paper sx={{ p: { xs: 1.25, md: 2 }, borderRadius: "10px", border: "1px solid", borderColor: "divider", boxShadow: 0, overflow: "hidden" }}>
        <Typography variant="h6" fontWeight={900} sx={{ mb: 1 }}>{t("monthly_history", "Monthly Attendance")}</Typography>

        {blnLoading ? (
          <MasterGridSkeleton strControlId="ess.my-attendance.history.skeleton" intColumns={7} intRows={6} />
        ) : blnMobile ? (
          <Stack spacing={0.75}>
            {lstMonthDays.map((strDate) => {
              const objDay = dicDaysByDate[strDate];
              const blnFutureDate = strDate > strToday;
              const blnUnresolvedFutureDate = blnFutureDate && !objDay;
              return (
                <ButtonBase
                  key={strDate}
                  data-control-id={`ess.my-attendance.day.${strDate}.button`}
                  onClick={(objEvent) => handleDayClick(strDate, objEvent)}
                  sx={{ width: "100%", justifyContent: "space-between", p: 1.25, border: "1px solid", borderColor: strSelectedDate === strDate ? "primary.main" : "divider", borderRadius: "6px", opacity: blnUnresolvedFutureDate ? 0.45 : 1, textAlign: "left" }}
                >
                  <Box>
                    <Typography fontWeight={800}>{new Date(`${strDate}T00:00:00`).toLocaleDateString([], { weekday: "short", day: "2-digit", month: "short" })}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {blnUnresolvedFutureDate
                        ? t("not_processed", "Not Processed")
                        : objDay ? formatDuration(objDay.decWorkedHours) : t("not_recorded", "No attendance record")}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    {!blnUnresolvedFutureDate && objDay && objDay.intLateMinutes > 0 ? (
                      <Chip
                        data-control-id={`ess.my-attendance.day.${strDate}.late-badge`}
                        size="small"
                        label={t("attendance_late_arrival_short", "Late")}
                        sx={{
                          height: 18,
                          fontSize: "0.65rem",
                          fontWeight: 700,
                          bgcolor: LATE_ARRIVAL_BADGE_COLOR.bg,
                          color: LATE_ARRIVAL_BADGE_COLOR.fg,
                          "& .MuiChip-label": { px: 0.6 },
                        }}
                      />
                    ) : null}
                    {blnUnresolvedFutureDate
                      ? <Chip size="small" label={t("not_processed", "Not Processed")} />
                      : renderStatusChip(objDay)}
                  </Stack>
                </ButtonBase>
              );
            })}
          </Stack>
        ) : (
          <>
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 0.5, mb: 0.5 }}>
              {lstWeekdays.map((strDay) => (
                <Typography key={strDay} align="center" fontWeight={800} color="text.secondary">
                  {t(`weekday_${strDay.toLowerCase()}`, strDay)}
                </Typography>
              ))}
            </Box>
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 0.5 }}>
              {lstCalendarCells.map((strDate, intIndex) => {
                if (!strDate) return <Box key={`blank-${intIndex}`} />;
                const objDay = dicDaysByDate[strDate];
                const strDayDisplayStatus = attendanceDisplayStatus(objDay);
                const objColor = objDay ? ATTENDANCE_STATUS_COLORS[strDayDisplayStatus] : null;
                const blnFutureDate = strDate > strToday;
                const blnUnresolvedFutureDate = blnFutureDate && !objDay;
                const blnLateArrival = !blnUnresolvedFutureDate && Boolean(objDay && objDay.intLateMinutes > 0);
                return (
                  <ButtonBase
                    key={strDate}
                    data-control-id={`ess.my-attendance.day.${strDate}.button`}
                    onClick={(objEvent) => handleDayClick(strDate, objEvent)}
                    sx={{ position: "relative", minHeight: 66, alignItems: "stretch", justifyContent: "flex-start", p: 0.85, border: "1px solid", borderColor: strSelectedDate === strDate ? "primary.main" : "divider", borderRadius: "6px", bgcolor: objColor?.bg ?? "background.paper", opacity: blnUnresolvedFutureDate ? 0.45 : 1, textAlign: "left" }}
                  >
                    {blnLateArrival ? (
                      <Chip
                        data-control-id={`ess.my-attendance.day.${strDate}.late-badge`}
                        label={t("attendance_late_arrival_short", "Late")}
                        size="small"
                        sx={{
                          position: "absolute",
                          top: 4,
                          right: 4,
                          height: 16,
                          fontSize: "0.6rem",
                          fontWeight: 700,
                          px: 0.3,
                          bgcolor: LATE_ARRIVAL_BADGE_COLOR.bg,
                          color: LATE_ARRIVAL_BADGE_COLOR.fg,
                          "& .MuiChip-label": { px: 0.5 },
                        }}
                      />
                    ) : null}
                    <Stack width="100%" height="100%" spacing={0.25}>
                      <Typography variant="h6" fontWeight={900} lineHeight={1} sx={{ letterSpacing: 0 }}>{Number(strDate.slice(-2))}</Typography>
                      <Stack alignItems="center" justifyContent="center" spacing={0.25} sx={{ flex: 1, minHeight: 0, minWidth: 0, textAlign: "center" }}>
                        <Box
                          component="span"
                          sx={{
                            maxWidth: "100%",
                            px: 0.9,
                            py: 0.25,
                            borderRadius: "999px",
                            bgcolor: objColor ? alpha(objColor.fg, 0.1) : "transparent",
                          }}
                        >
                          <Typography variant="caption" fontWeight={800} color={objColor?.fg ?? "text.secondary"} noWrap sx={{ display: "block", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {blnUnresolvedFutureDate
                              ? t("not_processed", "Not Processed")
                              : objDay ? (
                                strDayDisplayStatus === "weekly_off"
                                  ? t("status_weekly_off", "Weekly Off")
                                  : t(
                                    `status_${strDayDisplayStatus}`,
                                    strDayDisplayStatus === "restricted_holiday" ? "Restricted Holiday" : toTitleCase(strDayDisplayStatus),
                                  )
                              ) : ""}
                          </Typography>
                        </Box>
                        {!blnUnresolvedFutureDate && objDay && objDay.decWorkedHours > 0 ? (
                          <Typography variant="caption" color="text.secondary" lineHeight={1.1}>{formatDuration(objDay.decWorkedHours)}</Typography>
                        ) : null}
                      </Stack>
                    </Stack>
                  </ButtonBase>
                );
              })}
            </Box>
          </>
        )}
      </Paper>

      <Menu
        open={objDayMenu !== null}
        onClose={() => setObjDayMenu(null)}
        anchorReference="anchorPosition"
        anchorPosition={objDayMenu ? { top: objDayMenu.intTop, left: objDayMenu.intLeft } : undefined}
        slotProps={{ paper: { sx: { minWidth: 280, borderRadius: "10px" } } }}
        data-control-id="attendance.review.day-menu"
      >
        {objDayMenu && objSelectedEmployee ? (
          <Box sx={{ px: 2, py: 1 }}>
            <Typography sx={{ fontWeight: 800, fontSize: 14 }}>{objSelectedEmployee.strFullName}</Typography>
            <Typography variant="caption" color="text.secondary">
              {objSelectedEmployee.strEmployeeCode ? `${objSelectedEmployee.strEmployeeCode} · ` : ""}{formatDisplayDate(objDayMenu.strDate)}
            </Typography>
          </Box>
        ) : null}
        {objDayMenu && objSelectedEmployee ? [
          <MenuItem
            key="regularize"
            data-control-id="attendance.review.day-menu.regularize"
            onClick={() => goToFromDayMenu(`/attendance/regularization-requests?onBehalf=1&employee=${objSelectedEmployee.intEmployeeID}&date=${objDayMenu.strDate}`)}
          >
            <ListItemIcon><EditCalendarRoundedIcon fontSize="small" /></ListItemIcon>
            <ListItemText primary={t("menu_regularize", "Regularize attendance")} secondary={t("menu_regularize_hint", "Correct punches or status on behalf of the employee")} />
          </MenuItem>,
          blnCanApplyLeaveOnBehalf ? (
            <MenuItem
              key="apply-leave"
              data-control-id="attendance.review.day-menu.apply-leave"
              onClick={() => { setStrApplyLeaveDate(objDayMenu.strDate); setObjDayMenu(null); }}
            >
              <ListItemIcon><EventAvailableRoundedIcon fontSize="small" /></ListItemIcon>
              <ListItemText primary={t("menu_apply_leave", "Apply leave")} secondary={t("menu_apply_leave_hint", "Apply leave on behalf of the employee")} />
            </MenuItem>
          ) : null,
          <MenuItem key="leave" data-control-id="attendance.review.day-menu.leave" onClick={() => goToFromDayMenu("/hr/leave/requests-approvals")}>
            <ListItemIcon><EventBusyRoundedIcon fontSize="small" /></ListItemIcon>
            <ListItemText primary={t("menu_leave_requests", "Leave requests & approvals")} secondary={t("menu_leave_hint", "Review applied and pending leave")} />
          </MenuItem>,
          <MenuItem key="ledger" data-control-id="attendance.review.day-menu.leave-ledger" onClick={() => goToFromDayMenu("/leave/leave-ledger")}>
            <ListItemIcon><AccountBalanceWalletRoundedIcon fontSize="small" /></ListItemIcon>
            <ListItemText primary={t("menu_leave_ledger", "Leave ledger")} secondary={t("menu_leave_ledger_hint", "Leave balance and history")} />
          </MenuItem>,
        ] : null}
      </Menu>

      {blnHrMode && objSelectedEmployee && strApplyLeaveDate ? (
        <HrApplyLeaveOnBehalfDialog
          blnOpen
          intEmployeeID={objSelectedEmployee.intEmployeeID}
          strEmployeeName={objSelectedEmployee.strFullName}
          strEmployeeCode={objSelectedEmployee.strEmployeeCode}
          strInitialDate={strApplyLeaveDate}
          fnOnClose={() => setStrApplyLeaveDate(null)}
          fnOnSubmitted={() => {
            setStrApplyLeaveDate(null);
            setObjToast({ blnOpen: true, strMessage: t("leave_applied_on_behalf", "Leave applied on behalf of the employee."), strSeverity: "success" });
            setIntReloadToken((intValue) => intValue + 1);
          }}
        />
      ) : null}

      <Dialog
        data-control-id="ess.my-attendance.punch-confirm.dialog"
        open={blnPunchDialogOpen}
        onClose={() => setBlnPunchDialogOpen(false)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>{objOverview?.strNextPunchDirection === "out" ? t("confirm_punch_out", "Confirm Punch Out") : t("confirm_punch_in", "Confirm Punch In")}</DialogTitle>
        <DialogContent>
          <Typography>{t("punch_confirmation_message", "Your attendance punch will be recorded using the server time.")}</Typography>
          <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 1.25 }}>
            {strPunchGeoStatus === "capturing" ? (
              <CircularProgress size={14} />
            ) : (
              <LocationOnRoundedIcon
                fontSize="small"
                color={strPunchGeoStatus === "captured" ? "success" : "disabled"}
              />
            )}
            <Typography variant="body2" color="text.secondary">
              {strPunchGeoStatus === "capturing"
                ? t("location_capturing", "Capturing your location...")
                : strPunchGeoStatus === "captured"
                  ? t("location_captured", "Location captured with this punch.")
                  : t("location_unavailable", "Location unavailable - punch will be recorded without it.")}
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button data-control-id="ess.my-attendance.punch-confirm.cancel.button" onClick={() => setBlnPunchDialogOpen(false)}>{t("cancel", "Cancel")}</Button>
          <Button data-control-id="ess.my-attendance.punch-confirm.submit.button" variant="contained" disabled={blnPunching} onClick={() => void confirmPunch()}>{t("confirm", "Confirm")}</Button>
        </DialogActions>
      </Dialog>

      <Dialog
        data-control-id="ess.my-attendance.policy-info.dialog"
        open={blnPolicyDialogOpen}
        onClose={() => setBlnPolicyDialogOpen(false)}
        fullWidth
        maxWidth="sm"
        PaperProps={{ sx: { borderRadius: "20px", px: 1, pt: 0.5 } }}
      >
        <DialogTitle sx={{ pb: 1.5, fontWeight: 800, fontSize: "1.25rem", color: "#0f2f55" }}>{t("my_shift", "My Shift")}</DialogTitle>
        <DialogContent sx={{ pt: "0 !important" }}>
          {objShiftPolicy ? (
            <Stack spacing={2.25}>
              <Box sx={{ p: 1.75, borderRadius: "14px", bgcolor: (objThemeArg) => alpha(objThemeArg.palette.primary.main, 0.07), border: "1px solid", borderColor: (objThemeArg) => alpha(objThemeArg.palette.primary.main, 0.2) }}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 0.5 }}>
                  <Typography fontWeight={900} fontSize="1.05rem">{objShiftPolicy.strPolicyName}</Typography>
                  <Chip
                    size="small"
                    color="primary"
                    label={objShiftPolicy.strPolicySource === "EMPLOYEE_ASSIGNMENT"
                      ? t("policy_source_employee_assignment", "Employee Assignment")
                      : t("policy_source_company_default", "Company Default")}
                    sx={{ fontWeight: 700, borderRadius: "999px" }}
                  />
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  {t("policy_effective_for_date", "Effective for")} {formatDisplayDate(strSelectedDate)} · {t("policy_effective_from", "Effective From")} {formatDisplayDate(objShiftPolicy.dtEffectiveFrom)}
                </Typography>
              </Box>

              <Box>
                <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.6, fontWeight: 700, fontSize: "0.7rem" }}>{t("working_hour_rules", "Working Hour Rules")}</Typography>
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(3, 1fr)" }, gap: 1.25, mt: 0.75 }}>
                  {[
                    [t("full_day_threshold_short", "Full Day"), `${objShiftPolicy.decFullDayThresholdHours} h`],
                    [t("half_day_threshold_short", "Half Day"), `${objShiftPolicy.decHalfDayThresholdHours} h`],
                    ...(objShiftPolicy.strInTime || objShiftPolicy.strOutTime
                      ? [[t("shift_timing", "Shift Timing"), `${objShiftPolicy.strInTime?.slice(0, 5) ?? "—"} - ${objShiftPolicy.strOutTime?.slice(0, 5) ?? "—"}`]]
                      : []),
                    [t("late_grace", "Late Arrival Grace"), `${objShiftPolicy.intLateGraceMinutes} min`],
                    [t("early_grace", "Early Departure Grace"), `${objShiftPolicy.intEarlyDepartureGraceMinutes} min`],
                    [t("overtime_enabled", "Overtime"), objShiftPolicy.blnOtEnabled ? t("yes", "Yes") : t("no", "No")],
                  ].map(([strLabel, strValue]) => (
                    <Box key={strLabel} sx={{ px: 1.5, py: 1.1, borderRadius: "12px", bgcolor: "#f5f6f8", border: "1px solid #ebedf1" }}>
                      <Typography variant="caption" color="text.secondary" noWrap display="block">{strLabel}</Typography>
                      <Typography variant="body2" fontWeight={800} sx={{ mt: 0.25 }}>{strValue}</Typography>
                    </Box>
                  ))}
                </Box>
              </Box>

              <Box>
                <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.6, fontWeight: 700, fontSize: "0.7rem" }}>{t("standard_weekly_off_days", "Standard Weekly Off Days")}</Typography>
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
                  {(() => {
                    const lstOffDays = lstWeekdays.filter((_strDay, intJsIndex) => {
                      const intPatternIndex = (intJsIndex + 6) % 7;
                      return objShiftPolicy?.strWeeklyOffPattern?.[intPatternIndex] === "1";
                    });
                    return lstOffDays.length > 0
                      ? lstOffDays.map((strDay) => (
                        <Chip key={strDay} size="small" color="primary" label={t(`weekday_${strDay.toLowerCase()}`, strDay)} sx={{ fontWeight: 700, borderRadius: "999px", px: 0.5 }} />
                      ))
                      : <Typography variant="body2" color="text.secondary">{t("none", "None")}</Typography>;
                  })()}
                </Stack>
              </Box>

              <Alert severity="info" icon={<InfoOutlinedIcon fontSize="small" />} sx={{ borderRadius: "12px", bgcolor: "#e8f4fb", color: "#0f2f55", "& .MuiAlert-icon": { color: "#2563eb" }, "& .MuiAlert-message": { py: 0.25 } }}>
                {t("missing_punch_treatment", "Missing Punch")}: {
                  objShiftPolicy.strMissingPunchTreatmentCode === "EXCEPTION"
                    ? t("missing_punch_treatment_exception", "Missing punch creates an attendance exception")
                    : t(
                      `missing_punch_treatment_${objShiftPolicy.strMissingPunchTreatmentCode?.toLowerCase()}`,
                      objShiftPolicy.strMissingPunchTreatmentCode,
                    )
                }
              </Alert>
            </Stack>
          ) : <Alert severity="info">{t("no_shift", "No shift applies to the selected date. Punching is disabled until a shift is assigned.")}</Alert>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button data-control-id="ess.my-attendance.policy-info.close.button" onClick={() => setBlnPolicyDialogOpen(false)}>{t("close", "Close")}</Button>
        </DialogActions>
      </Dialog>

      <Dialog
        data-control-id="ess.my-attendance.punch-timeline.dialog"
        open={blnTimelineDialogOpen}
        onClose={() => setBlnTimelineDialogOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>
          {t("punch_timeline", "Punch Timeline")} - {formatDisplayDate(strSelectedDate)}
        </DialogTitle>
        <DialogContent
          dividers
          sx={{
            maxHeight: "55vh",
            overflowY: "auto",
            scrollbarWidth: "thin",
            "&::-webkit-scrollbar": { width: 8 },
            "&::-webkit-scrollbar-thumb": { backgroundColor: "#9aabb9", borderRadius: 8 },
          }}
        >
          {blnTimelineLoading ? (
            <MasterGridSkeleton strControlId="ess.my-attendance.punch-timeline.skeleton" intColumns={4} intRows={4} />
          ) : strTimelineError ? (
            <Alert severity="error">{strTimelineError}</Alert>
          ) : objPunchTimeline.lstRows.length > 0 ? (
            <Stack spacing={0.75}>
              {objPunchTimeline.lstRows.map((objPunch) => (
                <Box
                  key={objPunch.intID}
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr auto", sm: "128px 1fr 92px 88px" },
                    alignItems: "center",
                    gap: 1,
                    px: 1.25,
                    py: 0.75,
                    border: "1px solid",
                    borderColor: "divider",
                    borderRadius: "6px",
                    bgcolor: "background.paper",
                  }}
                >
                  <Chip
                    size="small"
                    label={objPunch.strDirection === "in" ? t("punch_in", "Punch In") : t("punch_out", "Punch Out")}
                    color={objPunch.strDirection === "in" ? "success" : "warning"}
                    sx={{ justifySelf: "start", fontWeight: 800 }}
                  />
                  <Typography fontWeight={800}>{formatTime(objPunch.dtPunchAt)}</Typography>
                  <Typography color="text.secondary" sx={{ textAlign: { xs: "left", sm: "right" } }}>
                    {t(`source_${objPunch.strSource}`, punchSourceLabel(objPunch.strSource))}
                  </Typography>
                  <Typography
                    fontWeight={850}
                    color={objPunch.intPeriodMinutes !== null ? "primary.main" : "text.disabled"}
                    sx={{ textAlign: "right" }}
                  >
                    {objPunch.intPeriodMinutes !== null ? formatMinutesDuration(objPunch.intPeriodMinutes) : "—"}
                  </Typography>
                  {objPunch.decGeoLat != null && objPunch.decGeoLng != null ? (
                    <PunchLocationLine decGeoLat={objPunch.decGeoLat} decGeoLng={objPunch.decGeoLng} fnTranslate={t} />
                  ) : null}
                </Box>
              ))}
              <Divider sx={{ pt: 0.5 }} />
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 1.25, pt: 0.5 }}>
                <Typography fontWeight={900}>{t("total_time", "Total Time")}</Typography>
                <Typography fontWeight={900} color="primary.main">
                  {objPunchTimeline.blnHasUnmatchedPunch
                    ? t("punch_out_pending", "Punch Out pending")
                    : formatMinutesDuration(objPunchTimeline.intTotalMinutes)}
                </Typography>
              </Stack>
            </Stack>
          ) : (
            <Typography color="text.secondary">{t("no_punches", "No punches recorded")}</Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button data-control-id="ess.my-attendance.punch-timeline.close.button" onClick={() => setBlnTimelineDialogOpen(false)}>{t("close", "Close")}</Button>
        </DialogActions>
      </Dialog>
      </>
      )}

      <Snackbar
        data-control-id="ess.my-attendance.notification"
        open={objToast.blnOpen}
        autoHideDuration={5000}
        onClose={() => setObjToast((objCurrent) => ({ ...objCurrent, blnOpen: false }))}
      >
        <Alert
          severity={objToast.strSeverity}
          action={<Button data-control-id="ess.my-attendance.notification.close.button" color="inherit" size="small" onClick={() => setObjToast((objCurrent) => ({ ...objCurrent, blnOpen: false }))}>{t("close", "Close")}</Button>}
        >
          {objToast.strMessage}
        </Alert>
      </Snackbar>
    </Stack>
  );
}
