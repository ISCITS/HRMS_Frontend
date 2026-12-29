"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import AddCircleOutlineRoundedIcon from "@mui/icons-material/AddCircleOutlineRounded";
import AssignmentRoundedIcon from "@mui/icons-material/AssignmentRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import EventAvailableRoundedIcon from "@mui/icons-material/EventAvailableRounded";
import GridViewRoundedIcon from "@mui/icons-material/GridViewRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import InsertChartOutlinedRoundedIcon from "@mui/icons-material/InsertChartOutlinedRounded";
import PersonAddAlt1RoundedIcon from "@mui/icons-material/PersonAddAlt1Rounded";
import PersonRemoveRoundedIcon from "@mui/icons-material/PersonRemoveRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import ReportProblemRoundedIcon from "@mui/icons-material/ReportProblemRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { Alert, Box, Chip, CircularProgress, IconButton, MenuItem, Paper, Stack, TextField, Tooltip, Typography } from "@mui/material";

import type { HrDashboardResponse, HrDashboardRun } from "@/models/AuthModels";
import { authApiService } from "@/services";

type HrPayrollDashboardProps = {
  t: (strKey: string, strFallback?: string) => string;
  strReloadToken?: string;
};

// "Signature Blue" palette (client-approved, Dec 2026), shared with the ESS dashboard. Scoped to this dashboard only.
// Attendance status colours are the Daily Attendance screen's summary-card colours.
const HR_COLORS = {
  text: "#142D4D",
  heading: "#153F71",
  muted: "#5B6F86",
  border: "#D7E3F0",
  canvas: "#EDF4F9",
  headerBg: "#EAF4FF",
  innerPanel: "#F4F9FF",
  tileBg: "#F7FBFF",
  tableHeader: "#F2F8FF",
  link: "#1265B1",
  primary: "#1265B1",
  gradient: "linear-gradient(110deg, #103F88 0%, #0878C8 100%)",
  onBlue: "#FFFFFF",
  onBlueSoft: "#E1F0FF",
  present: "#1b8a4b",
  halfDay: "#c77d0a",
  leave: "#2b6fd6",
  absent: "#7b8794",
  weeklyOff: "#6a4fc9",
};

const strAllEntities = "all";
const lstMonthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const lstLongMonthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function parseIsoDate(strValue: string | null | undefined): Date | null {
  const objMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(strValue || ""));
  if (!objMatch) {
    return null;
  }
  return new Date(Number(objMatch[1]), Number(objMatch[2]) - 1, Number(objMatch[3]));
}

function formatLongMonth(strValue: string | null | undefined) {
  const objDate = parseIsoDate(strValue);
  return objDate ? `${lstLongMonthNames[objDate.getMonth()]} ${objDate.getFullYear()}` : "";
}

function formatShortDate(objDate: Date | null, blnWithYear = true) {
  if (!objDate || Number.isNaN(objDate.getTime())) {
    return "-";
  }
  const strDay = String(objDate.getDate()).padStart(2, "0");
  return blnWithYear ? `${strDay} ${lstMonthNames[objDate.getMonth()]} ${objDate.getFullYear()}` : `${strDay} ${lstMonthNames[objDate.getMonth()]}`;
}

function formatNumber(decValue: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(decValue || 0);
}

function getRunStatusStyle(strStatus: string) {
  const strKey = strStatus.trim().toUpperCase();
  if (strKey === "FINALIZED" || strKey === "CLOSED" || strKey === "PAID") {
    return { strLabel: "Finalized", strChipColor: "success" as const };
  }
  if (strKey === "PROCESSED" || strKey === "APPROVED") {
    return { strLabel: strKey === "APPROVED" ? "Approved" : "Processed", strChipColor: "info" as const };
  }
  if (strKey === "DRAFT") {
    return { strLabel: "Draft", strChipColor: "default" as const };
  }
  const strLabel = strKey ? strKey.charAt(0) + strKey.slice(1).toLowerCase().replace(/_/g, " ") : "-";
  return { strLabel, strChipColor: "warning" as const };
}

// White card with an optional pale-blue header strip (title, subtitle, chip, right-side actions) and a padded body.
function CardShell({ children, strTitle, strSubtitle, objTitleExtra, objHeaderAction, sx, sxBody }: {
  children: ReactNode;
  strTitle?: string;
  strSubtitle?: string;
  objTitleExtra?: ReactNode;
  objHeaderAction?: ReactNode;
  sx?: object;
  sxBody?: object;
}) {
  return (
    <Paper
      elevation={0}
      sx={{ borderRadius: "12px", border: `1px solid ${HR_COLORS.border}`, boxShadow: "0 1px 3px rgba(16, 63, 136, 0.06)", backgroundColor: "#FFFFFF", minWidth: 0, display: "flex", flexDirection: "column", overflow: "hidden", ...sx }}
    >
      {strTitle ? (
        <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ xs: "flex-start", sm: "center" }} spacing={1} sx={{ px: 1.75, py: 0.75, backgroundColor: HR_COLORS.headerBg, borderBottom: `1px solid ${HR_COLORS.border}` }}>
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} alignItems="center">
              <Typography component="h2" sx={{ fontWeight: 700, fontSize: "1.02rem", color: HR_COLORS.heading }} noWrap>{strTitle}</Typography>
              {objTitleExtra}
            </Stack>
            {strSubtitle ? <Typography sx={{ fontSize: "0.82rem", color: HR_COLORS.muted }} noWrap>{strSubtitle}</Typography> : null}
          </Box>
          {objHeaderAction}
        </Stack>
      ) : null}
      <Box sx={{ px: 1.75, py: 1.25, flex: 1, display: "flex", flexDirection: "column", minWidth: 0, ...sxBody }}>{children}</Box>
    </Paper>
  );
}

function ViewLink({ strHref, strLabel }: { strHref: string; strLabel: string }) {
  return (
    <Box
      component={Link}
      href={strHref}
      sx={{ display: "inline-flex", alignItems: "center", gap: 0.25, color: HR_COLORS.link, fontWeight: 700, fontSize: "0.88rem", textDecoration: "none", whiteSpace: "nowrap", "&:hover": { textDecoration: "underline" }, "&:focus-visible": { outline: `2px solid ${HR_COLORS.link}`, outlineOffset: 2, borderRadius: "4px" } }}
    >
      {strLabel}
      <ChevronRightRoundedIcon sx={{ fontSize: 18 }} />
    </Box>
  );
}

function IconTile({ objIcon, strColor, strBg, intSize = 40 }: { objIcon: ReactNode; strColor: string; strBg: string; intSize?: number }) {
  return (
    <Box sx={{ width: intSize, height: intSize, borderRadius: "8px", display: "grid", placeItems: "center", color: strColor, backgroundColor: strBg, flexShrink: 0 }}>
      {objIcon}
    </Box>
  );
}

function KpiCard({ strTitle, intValue, strNote, strFooter, strLinkHref, strLinkLabel, objIcon, strIconColor, strIconBg, strAccent, blnLoading, strLoadingText }: {
  strTitle: string;
  intValue: number | null;
  strNote?: string;
  strFooter: string;
  strLinkHref?: string;
  strLinkLabel: string;
  objIcon: ReactNode;
  strIconColor: string;
  strIconBg: string;
  strAccent: string;
  blnLoading: boolean;
  strLoadingText: string;
}) {
  return (
    <CardShell sx={{ borderTop: `4px solid ${strAccent}` }} sxBody={{ gap: 0.25, py: 1 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
        <Typography component="h2" sx={{ fontWeight: 700, fontSize: "1.02rem", color: HR_COLORS.text }}>{strTitle}</Typography>
        <IconTile objIcon={objIcon} strColor={strIconColor} strBg={strIconBg} />
      </Stack>
      <Stack direction="row" alignItems="baseline" spacing={2} sx={{ mt: -1.25 }}>
        {blnLoading ? <Typography sx={{ color: HR_COLORS.muted, py: 1 }}>{strLoadingText}</Typography> : <Typography sx={{ fontWeight: 700, fontSize: "1.75rem", lineHeight: 1.1, color: HR_COLORS.heading }}>{intValue === null ? "-" : formatNumber(intValue)}</Typography>}
        {strNote && !blnLoading ? <Typography sx={{ fontSize: "0.86rem", color: HR_COLORS.muted }}>{strNote}</Typography> : null}
      </Stack>
      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1} sx={{ mt: "auto", pt: 0.25 }}>
        <Typography sx={{ fontSize: "0.84rem", color: HR_COLORS.muted, minWidth: 0 }} noWrap>{strFooter}</Typography>
        {strLinkHref ? <ViewLink strHref={strLinkHref} strLabel={strLinkLabel} /> : null}
      </Stack>
    </CardShell>
  );
}

function AttentionRow({ strTitle, strSubtitle, intCount, strHref, objIcon, strColor, strBg }: { strTitle: string; strSubtitle: string; intCount: number | null; strHref?: string; objIcon: ReactNode; strColor: string; strBg: string }) {
  return (
    <Box
      {...(strHref ? { component: Link, href: strHref } : {})}
      sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 0.9, textDecoration: "none", color: "inherit", borderTop: `1px solid ${HR_COLORS.border}`, "&:first-of-type": { borderTop: "none", pt: 0.5 }, "&:hover .hr-attention-title": { color: HR_COLORS.link }, "&:focus-visible": { outline: `2px solid ${HR_COLORS.link}`, outlineOffset: 2 } }}
    >
      <IconTile objIcon={objIcon} strColor={strColor} strBg={strBg} intSize={36} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography className="hr-attention-title" sx={{ fontWeight: 700, fontSize: "0.95rem", color: HR_COLORS.text }} noWrap>{strTitle}</Typography>
        <Typography sx={{ fontSize: "0.8rem", color: HR_COLORS.muted, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }} title={strSubtitle}>{strSubtitle}</Typography>
      </Box>
      <Typography sx={{ fontWeight: 700, fontSize: "1.4rem", color: HR_COLORS.heading }}>{intCount === null ? "-" : formatNumber(intCount)}</Typography>
      {strHref ? <ChevronRightRoundedIcon sx={{ color: HR_COLORS.muted }} /> : <Box sx={{ width: 24 }} />}
    </Box>
  );
}

function QuickActionRow({ strTitle, strSubtitle, strHref, objIcon, blnPrimary }: { strTitle: string; strSubtitle: string; strHref: string; objIcon: ReactNode; blnPrimary?: boolean }) {
  return (
    <Box
      component={Link}
      href={strHref}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        px: 1.5,
        py: 0.6,
        borderRadius: "8px",
        textDecoration: "none",
        color: blnPrimary ? HR_COLORS.onBlue : HR_COLORS.text,
        background: blnPrimary ? HR_COLORS.gradient : HR_COLORS.tileBg,
        border: `1px solid ${blnPrimary ? "transparent" : HR_COLORS.border}`,
        transition: "border-color 150ms ease, filter 150ms ease",
        "&:hover": blnPrimary ? { filter: "brightness(1.06)" } : { borderColor: "#A9C4E2", backgroundColor: "#EEF6FF" },
        "&:focus-visible": { outline: `2px solid ${HR_COLORS.link}`, outlineOffset: 2 },
      }}
    >
      <IconTile objIcon={objIcon} strColor={blnPrimary ? HR_COLORS.onBlue : HR_COLORS.primary} strBg={blnPrimary ? "rgba(255, 255, 255, 0.18)" : "#DCEBFB"} intSize={36} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontWeight: 700, fontSize: "0.98rem", color: "inherit" }} noWrap>{strTitle}</Typography>
        <Typography sx={{ fontSize: "0.82rem", color: blnPrimary ? HR_COLORS.onBlueSoft : HR_COLORS.muted }} noWrap>{strSubtitle}</Typography>
      </Box>
      <ChevronRightRoundedIcon sx={{ color: blnPrimary ? HR_COLORS.onBlue : HR_COLORS.muted }} />
    </Box>
  );
}

// White filter boxes on the blue banner (label inside the box, like the mockup).
const objBannerSelectSx = {
  minWidth: { xs: 150, sm: 200 },
  "& .MuiFilledInput-root": { backgroundColor: "#FFFFFF", borderRadius: "8px", border: `1px solid ${HR_COLORS.border}`, "&:hover, &.Mui-focused": { backgroundColor: "#FFFFFF" }, "&.Mui-disabled": { backgroundColor: "rgba(255, 255, 255, 0.85)" } },
  "& .MuiFilledInput-input": { fontWeight: 700, color: HR_COLORS.text },
  "& .MuiInputLabel-root, & .MuiInputLabel-root.Mui-focused": { color: HR_COLORS.muted },
};

export default function HrPayrollDashboard({ t, strReloadToken }: HrPayrollDashboardProps) {
  const [objData, setObjData] = useState<HrDashboardResponse | null>(null);
  const [blnLoading, setBlnLoading] = useState(true);
  const [strError, setStrError] = useState("");
  const [strEntity, setStrEntity] = useState(strAllEntities);
  const [strPayrollMonth, setStrPayrollMonth] = useState("");
  // strAttendanceDate = date picked by the user ("" = server default: today, else latest available).
  const [strAttendanceDate, setStrAttendanceDate] = useState("");
  const [strResolvedAttendanceDate, setStrResolvedAttendanceDate] = useState("");
  const intRequestRef = useRef(0);

  const loadData = useCallback((strEntityValue: string, strMonthValue: string, strDateValue: string) => {
    const intRequestID = intRequestRef.current + 1;
    intRequestRef.current = intRequestID;
    setBlnLoading(true);
    setStrError("");
    authApiService
      .getHrDashboard({
        intEntityID: strEntityValue === strAllEntities ? null : Number(strEntityValue),
        strPayrollMonth: strMonthValue || null,
        strAttendanceDate: strDateValue || null,
      })
      .then((objResult) => {
        if (intRequestRef.current !== intRequestID) {
          return;
        }
        setObjData(objResult.Data);
        setStrPayrollMonth(objResult.Data?.strPayrollMonth || "");
        // Keep the date the user picked; otherwise show the date the server resolved.
        setStrAttendanceDate(objResult.Data?.objAttendance?.blnUserSelected ? strDateValue : "");
        setStrResolvedAttendanceDate(objResult.Data?.objAttendance?.strDate || "");
      })
      .catch((objError: unknown) => {
        if (intRequestRef.current === intRequestID) {
          setObjData(null);
          setStrError(objError instanceof Error ? objError.message : t("hr_dashboard_load_error", "Unable to load dashboard data."));
        }
      })
      .finally(() => {
        if (intRequestRef.current === intRequestID) {
          setBlnLoading(false);
        }
      });
  }, [t]);

  // Reload when the page shell refreshes the dashboard (focus return, refresh), keeping the current selection.
  const refSelection = useRef({ strEntity, strPayrollMonth, strAttendanceDate });
  useEffect(() => {
    refSelection.current = { strEntity, strPayrollMonth, strAttendanceDate };
  });
  useEffect(() => {
    const objSelection = refSelection.current;
    loadData(objSelection.strEntity, objSelection.strPayrollMonth, objSelection.strAttendanceDate);
  }, [loadData, strReloadToken]);

  const objHeadcount = objData?.objHeadcount;
  const objAttendance = objData?.objAttendance;
  const objAttention = objData?.objAttention;
  const objRights = objData?.objRights;
  const lstRuns: HrDashboardRun[] = objData?.lstRuns ?? [];
  const blnUnavailable = !objData && !blnLoading;
  // First load (nothing to show yet): every card shows the same "Loading..." text as the ESS dashboard.
  const blnInitialLoading = blnLoading && !objData;
  const strLoadingText = t("loading", "Loading...");
  const objLoadingText = <Typography sx={{ color: HR_COLORS.muted, py: 1 }}>{strLoadingText}</Typography>;
  // A value is "-" while unavailable (error / not loaded), never a fake zero.
  const getCount = (intValue: number | undefined | null) => (objData && intValue !== undefined && intValue !== null ? intValue : null);
  const strEntityLabel = strEntity === strAllEntities
    ? t("all_units", "All Units")
    : (objData?.lstEntities.find((objEntity) => String(objEntity.intID) === strEntity)?.strName || t("all_units", "All Units"));
  const strMonthLabel = formatLongMonth(strPayrollMonth);
  const strShortMonthLabel = (() => {
    const objDate = parseIsoDate(strPayrollMonth);
    return objDate ? lstLongMonthNames[objDate.getMonth()] : "";
  })();
  const objSnapshotDate = objData?.dtSnapshotOn ? new Date(objData.dtSnapshotOn) : new Date();
  const blnAttendanceHasData = Boolean(objAttendance?.blnHasData);
  const intAttendanceTotal = objAttendance?.intTotalCount ?? 0;
  const lstAttendanceSegments = [
    { strCode: "present", strLabel: t("present", "Present"), intValue: objAttendance?.intPresentCount ?? 0, strColor: HR_COLORS.present },
    { strCode: "half_day", strLabel: t("half_day", "Half Day"), intValue: objAttendance?.intHalfDayCount ?? 0, strColor: HR_COLORS.halfDay },
    { strCode: "leave", strLabel: t("leave", "Leave"), intValue: objAttendance?.intLeaveCount ?? 0, strColor: HR_COLORS.leave },
    { strCode: "absent", strLabel: t("absent", "Absent"), intValue: objAttendance?.intAbsentCount ?? 0, strColor: HR_COLORS.absent },
  ];
  const intSegmentTotal = lstAttendanceSegments.reduce((intSum, objSegment) => intSum + objSegment.intValue, 0);
  const strShownAttendanceDate = strAttendanceDate || strResolvedAttendanceDate;
  const strAttendanceDateLabel = formatShortDate(parseIsoDate(strShownAttendanceDate));
  // Daily Attendance link opens the same date (and unit) on the Daily Attendance screen.
  const strDailyAttendanceHref = `/attendance/daily${strShownAttendanceDate ? `?date=${strShownAttendanceDate}${strEntity !== strAllEntities ? `&entity=${strEntity}` : ""}` : ""}`;
  // Missing Punch is deliberately not shown here: the punch file is imported during the day and the out punches
  // arrive with the next import, so nearly everyone would show as missing. It stays on the Daily Attendance screen.
  // Attendance % = (present + half of half days) / employees expected to work (total less weekly off and holiday).
  const intExpectedCount = intAttendanceTotal - (objAttendance?.intWeeklyOffCount ?? 0);
  const strAttendancePercent = intExpectedCount > 0
    ? `${formatNumber((((objAttendance?.intPresentCount ?? 0) + (objAttendance?.intHalfDayCount ?? 0) * 0.5) / intExpectedCount) * 100)}%`
    : "-";
  const lstAttendanceStats: Array<{ strCode: string; strLabel: string; intValue: number; strValue?: string; strColor: string; objIcon: ReactNode }> = [
    { strCode: "attendance_percent", strLabel: t("attendance_percent", "Attendance %"), intValue: 0, strValue: strAttendancePercent, strColor: HR_COLORS.primary, objIcon: <InsertChartOutlinedRoundedIcon sx={{ fontSize: 16 }} /> },
    { strCode: "late", strLabel: t("late_coming", "Late Coming"), intValue: objAttendance?.intLateCount ?? 0, strColor: "#B45309", objIcon: <ScheduleRoundedIcon sx={{ fontSize: 16 }} /> },
    { strCode: "early", strLabel: t("early_going", "Early Going"), intValue: objAttendance?.intEarlyCount ?? 0, strColor: "#0F766E", objIcon: <ScheduleRoundedIcon sx={{ fontSize: 16 }} /> },
    { strCode: "ot", strLabel: t("ot_hours", "OT Hours"), intValue: objAttendance?.decOtHours ?? 0, strColor: "#0F766E", objIcon: <ScheduleRoundedIcon sx={{ fontSize: 16 }} /> },
  ];
  const lstQuickActionRows = [
    objRights?.blnCreatePayrollRun ? { strCode: "create_run", strTitle: t("create_payroll_run", "Create Payroll Run"), strSubtitle: t("start_monthly_payroll", "Start monthly payroll"), strHref: "/payroll/runs/new", objIcon: <AddCircleOutlineRoundedIcon sx={{ fontSize: 20 }} />, blnPrimary: true } : null,
    objRights?.blnPayrollInputs ? { strCode: "payroll_inputs", strTitle: t("payroll_inputs", "Payroll Inputs"), strSubtitle: t("payable_days_adjustments", "Payable days and adjustments"), strHref: "/payroll/inputs", objIcon: <AssignmentRoundedIcon sx={{ fontSize: 20 }} />, blnPrimary: !objRights?.blnCreatePayrollRun } : null,
    objRights?.blnReports ? { strCode: "reporting_hub", strTitle: t("reporting_hub", "Reporting Hub"), strSubtitle: t("access_authorized_reports", "Access authorized reports"), strHref: "/reports", objIcon: <InsertChartOutlinedRoundedIcon sx={{ fontSize: 20 }} />, blnPrimary: false } : null,
  ].filter(Boolean) as Array<{ strCode: string; strTitle: string; strSubtitle: string; strHref: string; objIcon: ReactNode; blnPrimary: boolean }>;
  const intFinalizedCount = lstRuns.filter((objRun) => getRunStatusStyle(objRun.strRunStatus).strLabel === "Finalized").length;
  const getRunUnitLabel = (objRun: HrDashboardRun) => objRun.strScopeCode === "EMPLOYEES"
    ? t("selected_employees", "Selected employees")
    : (objRun.strUnitName || t("all_units", "All Units"));

  return (
    <Stack spacing={1.25} sx={{ width: "100%", p: { xs: 0.75, md: 1.25 }, boxSizing: "border-box", backgroundColor: HR_COLORS.canvas, borderRadius: "12px", fontFamily: "var(--app-font-family)", color: HR_COLORS.text }}>
      <Box
        sx={{
          position: "relative", overflow: "hidden", borderRadius: "12px", background: HR_COLORS.gradient, color: HR_COLORS.onBlue,
          px: { xs: 1.75, md: 2 }, py: { xs: 1.5, md: 1.25 }, display: "flex", flexDirection: { xs: "column", md: "row" }, alignItems: { xs: "flex-start", md: "center" }, justifyContent: "space-between", gap: 2,
          // Decorative curved accents (CSS only, non-interactive), echoing the login page.
          "&::before, &::after": { content: '""', position: "absolute", borderRadius: "50%", border: "36px solid rgba(255, 255, 255, 0.06)", pointerEvents: "none" },
          "&::before": { width: 420, height: 420, right: 520, top: -150 },
          "&::after": { width: 360, height: 360, right: 260, top: -40 },
        }}
      >
        <Stack direction="row" spacing={2} alignItems="center" sx={{ minWidth: 0, position: "relative", zIndex: 1 }}>
          <Box sx={{ width: 48, height: 48, borderRadius: "10px", display: { xs: "none", sm: "grid" }, placeItems: "center", backgroundColor: "rgba(255, 255, 255, 0.16)", flexShrink: 0 }}>
            <GridViewRoundedIcon sx={{ fontSize: 30, color: HR_COLORS.onBlue }} />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography component="h1" sx={{ fontWeight: 700, fontSize: { xs: "1.4rem", md: "1.75rem" }, color: HR_COLORS.onBlue, lineHeight: 1.2 }}>
              {t("hr_payroll_dashboard", "HR & Payroll Dashboard")}
            </Typography>
            <Typography sx={{ fontSize: "0.95rem", color: HR_COLORS.onBlueSoft }}>
              {t("hr_payroll_dashboard_subtitle", "Workforce overview, daily attendance and payroll activity")}
            </Typography>
          </Box>
        </Stack>
        <Stack direction="row" spacing={1.25} alignItems="center" sx={{ flexWrap: "wrap", rowGap: 1, position: "relative", zIndex: 1 }}>
          <TextField
            select
            variant="filled"
            size="small"
            label={t("entity", "Entity")}
            value={strEntity}
            onChange={(objEvent) => {
              const strValue = String(objEvent.target.value);
              setStrEntity(strValue);
              loadData(strValue, strPayrollMonth, strAttendanceDate);
            }}
            InputProps={{ disableUnderline: true }}
            sx={objBannerSelectSx}
          >
            <MenuItem value={strAllEntities}>{t("all_units", "All Units")}</MenuItem>
            {(objData?.lstEntities ?? []).map((objEntity) => (
              <MenuItem key={objEntity.intID} value={String(objEntity.intID)}>{objEntity.strName}</MenuItem>
            ))}
          </TextField>
          <TextField
            select
            variant="filled"
            size="small"
            label={t("payroll_period", "Payroll Period")}
            value={(objData?.lstPayrollMonths ?? []).includes(strPayrollMonth) ? strPayrollMonth : ""}
            onChange={(objEvent) => {
              const strValue = String(objEvent.target.value);
              setStrPayrollMonth(strValue);
              // The attendance date is independent of the payroll month.
              loadData(strEntity, strValue, strAttendanceDate);
            }}
            disabled={!(objData?.lstPayrollMonths ?? []).length}
            InputProps={{ disableUnderline: true }}
            sx={objBannerSelectSx}
          >
            {(objData?.lstPayrollMonths ?? []).map((strMonth) => (
              <MenuItem key={strMonth} value={strMonth}>{formatLongMonth(strMonth)}</MenuItem>
            ))}
          </TextField>
          <Tooltip title={t("refresh", "Refresh")}>
            <span>
              <IconButton
                aria-label={t("refresh", "Refresh")}
                onClick={() => loadData(strEntity, strPayrollMonth, strAttendanceDate)}
                disabled={blnLoading}
                sx={{ width: 44, height: 44, borderRadius: "8px", border: `1px solid ${HR_COLORS.border}`, backgroundColor: "#FFFFFF", color: HR_COLORS.primary, "&:hover": { backgroundColor: "#F2F8FF" }, "&.Mui-disabled": { backgroundColor: "rgba(255, 255, 255, 0.85)" } }}
              >
                {blnLoading ? <CircularProgress size={20} /> : <RefreshRoundedIcon />}
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
      </Box>

      {strError ? (
        <Alert
          severity="error"
          action={<Box component="button" type="button" onClick={() => loadData(strEntity, strPayrollMonth, strAttendanceDate)} sx={{ border: "none", background: "none", color: "inherit", fontWeight: 700, cursor: "pointer" }}>{t("retry", "Retry")}</Box>}
        >
          {t("dashboard_data_unavailable", "Dashboard data is unavailable right now.")} {strError}
        </Alert>
      ) : null}

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" }, gap: 1.25 }}>
        <KpiCard
          strTitle={t("active_employees", "Active Employees")}
          intValue={getCount(objHeadcount?.intActiveCount)}
          strNote={objData ? `${formatNumber(objHeadcount?.intMasterCount ?? 0)} ${t("employee_master_records", "employee master records")}` : undefined}
          strFooter={`${t("current_snapshot", "Current snapshot")} · ${formatShortDate(objSnapshotDate, false)}`}
          strLinkHref={objRights?.blnEmployees ? "/employees" : undefined}
          strLinkLabel={t("view_employees", "View employees")}
          objIcon={<GroupsRoundedIcon />}
          strIconColor={HR_COLORS.primary}
          strIconBg="#DCEBFB"
          strAccent="#1265B1"
          blnLoading={blnInitialLoading}
          strLoadingText={strLoadingText}
        />
        <KpiCard
          strTitle={t("new_joiners", "New Joiners")}
          intValue={getCount(objHeadcount?.intJoinerCount)}
          strFooter={`${t("joined_during", "Joined during")} ${strMonthLabel || "-"}`}
          strLinkHref={objRights?.blnEmployees ? "/employees" : undefined}
          strLinkLabel={t("view_employees", "View employees")}
          objIcon={<PersonAddAlt1RoundedIcon />}
          strIconColor="#15803D"
          strIconBg="#DCF5E6"
          strAccent="#1B7F4B"
          blnLoading={blnInitialLoading}
          strLoadingText={strLoadingText}
        />
        <KpiCard
          strTitle={t("separations", "Separations")}
          intValue={getCount(objHeadcount?.intSeparationCount)}
          strFooter={`${t("effective_last_working_date_in", "Effective last working date in")} ${strMonthLabel || "-"}`}
          strLinkHref={objRights?.blnSeparations ? "/employee-separations" : undefined}
          strLinkLabel={t("view_separations", "View separations")}
          objIcon={<PersonRemoveRoundedIcon />}
          strIconColor="#6D28D9"
          strIconBg="#EDE6FB"
          strAccent="#7A4FD0"
          blnLoading={blnInitialLoading}
          strLoadingText={strLoadingText}
        />
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 2fr) minmax(0, 1fr)" }, gap: 1.25 }}>
        <CardShell
          strTitle={t("daily_attendance", "Daily Attendance")}
          strSubtitle={`${strEntityLabel}${objData && strShownAttendanceDate ? ` · ${strAttendanceDateLabel}` : ""}${objAttendance?.blnFallbackToLatest ? ` · ${t("latest_available_date", "latest available date")}` : ""}`}
          objHeaderAction={(
            <Stack direction="row" spacing={2} alignItems="center">
              <TextField
                type="date"
                size="small"
                value={strShownAttendanceDate}
                onChange={(objEvent) => {
                  const strValue = String(objEvent.target.value || "");
                  if (/^\d{4}-\d{2}-\d{2}$/.test(strValue)) {
                    setStrAttendanceDate(strValue);
                    loadData(strEntity, strPayrollMonth, strValue);
                  }
                }}
                inputProps={{ "aria-label": t("attendance_date", "Attendance date") }}
                sx={{ width: 170, "& .MuiOutlinedInput-root": { backgroundColor: "#FFFFFF", borderRadius: "8px" }, "& input": { fontWeight: 700, color: HR_COLORS.text } }}
              />
              {objRights?.blnDailyAttendance ? <ViewLink strHref={strDailyAttendanceHref} strLabel={t("view_daily_attendance", "View daily attendance")} /> : null}
            </Stack>
          )}
        >
          {blnInitialLoading ? (
            objLoadingText
          ) : objData && !blnAttendanceHasData ? (
            <Box sx={{ flex: 1, minHeight: 140, py: 2.5, px: 2, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", borderRadius: "10px", border: `1px solid ${HR_COLORS.border}`, backgroundColor: HR_COLORS.innerPanel }}>
              <IconTile objIcon={<EventAvailableRoundedIcon />} strColor={HR_COLORS.primary} strBg="#DCEBFB" intSize={44} />
              <Typography sx={{ fontWeight: 700, fontSize: "1.1rem", color: HR_COLORS.heading, mt: 1.5 }}>{t("no_attendance_data", "No attendance data")}</Typography>
              <Typography sx={{ fontSize: "0.9rem", color: HR_COLORS.muted, mt: 0.5 }}>
                {t("no_attendance_data_for_date", "Attendance has not been imported or generated for")} {strAttendanceDateLabel}.
              </Typography>
            </Box>
          ) : (
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "160px minmax(0, 1fr)" }, gap: 2, alignItems: "stretch" }}>
              <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", borderRight: { md: `1px solid ${HR_COLORS.border}` }, py: 1 }}>
                <Typography sx={{ fontWeight: 700, fontSize: "2.1rem", lineHeight: 1.1, color: HR_COLORS.heading }}>{objData ? formatNumber(intAttendanceTotal) : "-"}</Typography>
                <Typography sx={{ fontSize: "0.88rem", color: HR_COLORS.muted }}>{t("total_employees", "Total Employees")}</Typography>
              </Box>
              <Box sx={{ minWidth: 0 }}>
                {objAttendance?.blnDistributionComplete && intSegmentTotal > 0 ? (
                  <Box sx={{ display: "flex", height: 12, borderRadius: 999, overflow: "hidden", backgroundColor: "#E5EDF6", mb: 1.25 }}>
                    {lstAttendanceSegments.filter((objSegment) => objSegment.intValue > 0).map((objSegment) => (
                      <Tooltip key={objSegment.strCode} title={`${objSegment.strLabel}: ${formatNumber(objSegment.intValue)}`}>
                        <Box sx={{ width: `${(objSegment.intValue / intSegmentTotal) * 100}%`, backgroundColor: objSegment.strColor }} />
                      </Tooltip>
                    ))}
                  </Box>
                ) : null}
                {/* Both rows share one 4-column grid so the columns line up exactly. */}
                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", columnGap: 2, rowGap: 1.25 }}>
                  {lstAttendanceSegments.map((objSegment) => (
                    <Box key={objSegment.strCode} sx={{ minWidth: 0 }}>
                      <Stack direction="row" spacing={0.75} alignItems="center" sx={{ height: 20 }}>
                        <Box sx={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: objSegment.strColor, flexShrink: 0, mx: "4px" }} />
                        <Typography sx={{ fontSize: "0.82rem", color: HR_COLORS.muted }} noWrap>{objSegment.strLabel}</Typography>
                      </Stack>
                      <Typography sx={{ fontWeight: 700, fontSize: "1.4rem", lineHeight: 1.2, color: HR_COLORS.heading }}>{objData ? formatNumber(objSegment.intValue) : "-"}</Typography>
                    </Box>
                  ))}
                  <Box sx={{ gridColumn: "1 / -1", borderTop: `1px solid ${HR_COLORS.border}` }} />
                  {lstAttendanceStats.map((objStat) => (
                    <Box key={objStat.strCode} sx={{ minWidth: 0 }}>
                      <Stack direction="row" spacing={0.75} alignItems="center" sx={{ height: 20, color: objStat.strColor }}>
                        {objStat.objIcon}
                        <Typography sx={{ fontSize: "0.82rem", color: HR_COLORS.muted }} noWrap>{objStat.strLabel}</Typography>
                      </Stack>
                      <Typography sx={{ fontWeight: 700, fontSize: "1.4rem", lineHeight: 1.2, color: objStat.strColor }}>{objData ? (objStat.strValue ?? formatNumber(objStat.intValue)) : "-"}</Typography>
                    </Box>
                  ))}
                </Box>
                {objAttendance && (objAttendance.intOtherCount > 0 || objAttendance.intWeeklyOffCount > 0) ? (
                  <Typography sx={{ fontSize: "0.78rem", color: HR_COLORS.muted, mt: 1 }}>
                    {[
                      objAttendance.intWeeklyOffCount > 0 ? `${formatNumber(objAttendance.intWeeklyOffCount)} ${t("on_weekly_off_or_holiday", "on weekly off or holiday")}` : "",
                      objAttendance.intOtherCount > 0 ? `${formatNumber(objAttendance.intOtherCount)} ${t("other_attendance_statuses", "with other statuses (for example On Duty)")}` : "",
                    ].filter(Boolean).join(" · ")}
                  </Typography>
                ) : null}
              </Box>
            </Box>
          )}
        </CardShell>

        <CardShell strTitle={t("requires_attention", "Requires Attention")} strSubtitle={t("items_to_review_before_payroll", "Items to review before payroll")}>
          {blnInitialLoading ? objLoadingText : <Box>
            <AttentionRow
              strTitle={t("employee_data_gaps", "Employee Data Gaps")}
              strSubtitle={t("employee_data_gaps_hint", "Current master: bank, PAN, UAN or ESI number where applicable")}
              intCount={getCount(objAttention?.intDataGapCount)}
              strHref={objRights?.blnEmployees ? "/employees" : undefined}
              objIcon={<WarningAmberRoundedIcon sx={{ fontSize: 20 }} />}
              strColor="#B45309"
              strBg="#FDEFD6"
            />
            <AttentionRow
              strTitle={t("pending_leave_requests", "Pending Leave Requests")}
              strSubtitle={`${strMonthLabel || "-"} ${t("payroll_period_lower", "payroll period")}`}
              intCount={getCount(objAttention?.intPendingLeaveCount)}
              strHref={objRights?.blnLeaveApprovals ? "/leave/approvals" : undefined}
              objIcon={<EventAvailableRoundedIcon sx={{ fontSize: 20 }} />}
              strColor={HR_COLORS.primary}
              strBg="#DCEBFB"
            />
            <AttentionRow
              strTitle={t("payroll_validation_issues", "Payroll Validation Issues")}
              strSubtitle={`${t("unresolved_blocking_issues_open_runs", "Unresolved blocking issues in open runs")} · ${strShortMonthLabel || "-"}`}
              intCount={getCount(objAttention?.intValidationIssueCount)}
              strHref={objRights?.blnPayrollRuns ? "/payroll/runs" : undefined}
              objIcon={<ReportProblemRoundedIcon sx={{ fontSize: 20 }} />}
              strColor="#B45309"
              strBg="#FDEFD6"
            />
          </Box>}
        </CardShell>
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: lstQuickActionRows.length ? "minmax(0, 2fr) minmax(0, 1fr)" : "1fr" }, gap: 1.25 }}>
        <CardShell
          strTitle={t("recent_payroll_runs", "Recent Payroll Runs")}
          strSubtitle={`${strMonthLabel || "-"} · ${strEntityLabel}`}
          objHeaderAction={objRights?.blnPayrollRuns ? <ViewLink strHref="/payroll/runs" strLabel={t("view_all_payroll_runs", "View all payroll runs")} /> : null}
        >
          <Box sx={{ overflowX: "auto" }}>
            <Box component="table" sx={{ width: "100%", borderCollapse: "collapse", minWidth: 560, "& th": { textAlign: "left", fontSize: "0.84rem", fontWeight: 700, color: HR_COLORS.heading, backgroundColor: HR_COLORS.tableHeader, borderBottom: `1px solid ${HR_COLORS.border}`, px: 1.5, py: 1 }, "& td": { px: 1.5, py: 0.75, height: 44, borderBottom: `1px solid ${HR_COLORS.border}`, fontSize: "0.92rem", color: HR_COLORS.text, verticalAlign: "middle" } }}>
              <thead>
                <tr>
                  <th>{t("payroll_run", "Payroll Run")}</th>
                  <th>{t("status", "Status")}</th>
                  <th style={{ textAlign: "right" }}>{t("employees", "Employees")}</th>
                  <th style={{ paddingLeft: 40 }}>{t("last_processed", "Last Processed")}</th>
                  <th style={{ textAlign: "right" }}>{objRights?.blnPayrollRuns ? t("action", "Action") : ""}</th>
                </tr>
              </thead>
              <tbody>
                {lstRuns.length ? lstRuns.map((objRun) => {
                  const objStatus = getRunStatusStyle(objRun.strRunStatus);
                  return (
                    <tr key={objRun.intID}>
                      <td>
                        <Typography sx={{ fontWeight: 700, fontSize: "0.95rem", color: HR_COLORS.text }}>{objRun.strRunName || "-"}</Typography>
                        <Typography sx={{ fontSize: "0.8rem", color: HR_COLORS.muted }}>{t("unit", "Unit")}: {getRunUnitLabel(objRun)}</Typography>
                      </td>
                      <td>
                        <Chip label={objStatus.strLabel} size="small" color={objStatus.strChipColor} />
                      </td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>{objRun.intEmployeeCount ? formatNumber(objRun.intEmployeeCount) : "-"}</td>
                      <td style={{ paddingLeft: 40 }}>{objRun.dtProcessedOn ? formatShortDate(new Date(objRun.dtProcessedOn)) : "-"}</td>
                      <td style={{ textAlign: "right" }}>
                        {objRights?.blnPayrollRuns && objRun.strRunUUID ? <ViewLink strHref={`/payroll/runs/${objRun.strRunUUID}`} strLabel={t("open", "Open")} /> : null}
                      </td>
                    </tr>
                  );
                }) : (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", color: HR_COLORS.muted, padding: "24px 8px" }}>
                      {blnLoading ? strLoadingText : blnUnavailable ? t("data_unavailable", "Data unavailable.") : t("no_payroll_runs_for_period", "No payroll runs for this period.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </Box>
          </Box>
          <Stack direction="row" justifyContent="space-between" sx={{ mt: 1 }}>
            <Typography sx={{ fontSize: "0.82rem", color: HR_COLORS.muted }}>
              {lstRuns.length} {t("payroll_runs_lower", "payroll runs")} · {intFinalizedCount} {t("finalized_lower", "finalized")}
            </Typography>
            <Typography sx={{ fontSize: "0.82rem", color: HR_COLORS.muted }}>{t("run_status_not_payment_status", "Run status, not payment status")}</Typography>
          </Stack>
        </CardShell>

        {lstQuickActionRows.length ? (
          <CardShell strTitle={t("quick_actions", "Quick Actions")}>
            <Stack spacing={1}>
              {lstQuickActionRows.map((objAction) => (
                <QuickActionRow key={objAction.strCode} strTitle={objAction.strTitle} strSubtitle={objAction.strSubtitle} strHref={objAction.strHref} objIcon={objAction.objIcon} blnPrimary={objAction.blnPrimary} />
              ))}
            </Stack>
          </CardShell>
        ) : null}
      </Box>
    </Stack>
  );
}
