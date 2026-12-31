"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import AddCircleOutlineRoundedIcon from "@mui/icons-material/AddCircleOutlineRounded";
import AssignmentRoundedIcon from "@mui/icons-material/AssignmentRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import EventAvailableRoundedIcon from "@mui/icons-material/EventAvailableRounded";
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

// Application design tokens (app/common/common.css) so the dashboard matches every other screen.
// Attendance status colours are the Daily Attendance screen's summary-card colours.
const HR_COLORS = {
  text: "var(--app-header-color)",
  muted: "var(--app-muted-color)",
  border: "var(--app-divider-color)",
  page: "transparent",
  link: "var(--app-primary-color)",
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

function CardShell({ children, sx }: { children: ReactNode; sx?: object }) {
  return (
    <Paper sx={{ borderRadius: "var(--app-card-radius)", p: { xs: 1.75, md: 2 }, minWidth: 0, ...sx }}>
      {children}
    </Paper>
  );
}

function ViewLink({ strHref, strLabel }: { strHref: string; strLabel: string }) {
  return (
    <Box
      component={Link}
      href={strHref}
      sx={{ display: "inline-flex", alignItems: "center", gap: 0.25, color: HR_COLORS.link, fontWeight: "var(--app-button-font-weight)", fontSize: "var(--app-button-font-size)", textDecoration: "none", whiteSpace: "nowrap", "&:hover": { textDecoration: "underline" } }}
    >
      {strLabel}
      <ChevronRightRoundedIcon sx={{ fontSize: 18 }} />
    </Box>
  );
}

function IconTile({ objIcon, strColor, strBg, intSize = 40 }: { objIcon: ReactNode; strColor: string; strBg: string; intSize?: number }) {
  return (
    <Box sx={{ width: intSize, height: intSize, borderRadius: "var(--app-button-radius)", display: "grid", placeItems: "center", color: strColor, backgroundColor: strBg, flexShrink: 0 }}>
      {objIcon}
    </Box>
  );
}

function KpiCard({ strTitle, intValue, strNote, strFooter, strLinkHref, strLinkLabel, objIcon, strIconColor, strIconBg, blnLoading, strLoadingText }: {
  strTitle: string;
  intValue: number | null;
  strNote?: string;
  strFooter: string;
  strLinkHref?: string;
  strLinkLabel: string;
  objIcon: ReactNode;
  strIconColor: string;
  strIconBg: string;
  blnLoading: boolean;
  strLoadingText: string;
}) {
  return (
    <CardShell sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
        <Typography sx={{ fontWeight: 700, fontSize: "0.98rem", color: HR_COLORS.text }}>{strTitle}</Typography>
        <IconTile objIcon={objIcon} strColor={strIconColor} strBg={strIconBg} />
      </Stack>
      <Stack direction="row" alignItems="baseline" spacing={2} sx={{ mt: -1 }}>
        {blnLoading ? <Typography sx={{ color: HR_COLORS.muted, py: 1 }}>{strLoadingText}</Typography> : <Typography sx={{ fontWeight: 700, fontSize: "1.75rem", lineHeight: 1.1, color: HR_COLORS.text }}>{intValue === null ? "-" : formatNumber(intValue)}</Typography>}
        {strNote && !blnLoading ? <Typography sx={{ fontSize: "0.8rem", color: HR_COLORS.muted }}>{strNote}</Typography> : null}
      </Stack>
      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1} sx={{ mt: 0.5 }}>
        <Typography sx={{ fontSize: "0.8rem", color: HR_COLORS.muted, minWidth: 0 }} noWrap>{strFooter}</Typography>
        {strLinkHref ? <ViewLink strHref={strLinkHref} strLabel={strLinkLabel} /> : null}
      </Stack>
    </CardShell>
  );
}

function AttendanceMiniStat({ strLabel, intValue, objIcon, strColor, strBg, blnLast }: { strLabel: string; intValue: number | string; objIcon: ReactNode; strColor: string; strBg: string; blnLast?: boolean }) {
  return (
    <Stack direction="row" spacing={1.25} alignItems="flex-start" sx={{ px: { xs: 0, md: 1.5 }, py: 0.5, borderRight: { md: blnLast ? "none" : `1px solid ${HR_COLORS.border}` } }}>
      <IconTile objIcon={objIcon} strColor={strColor} strBg={strBg} intSize={34} />
      <Box>
        <Typography sx={{ fontWeight: 700, fontSize: "1.4rem", lineHeight: 1.1, color: strColor }}>{intValue}</Typography>
        <Typography sx={{ fontSize: "0.8rem", color: HR_COLORS.muted }}>{strLabel}</Typography>
      </Box>
    </Stack>
  );
}

function AttentionRow({ strTitle, strSubtitle, intCount, strHref, objIcon, strColor, strBg }: { strTitle: string; strSubtitle: string; intCount: number | null; strHref?: string; objIcon: ReactNode; strColor: string; strBg: string }) {
  return (
    <Box
      {...(strHref ? { component: Link, href: strHref } : {})}
      sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 1.4, textDecoration: "none", color: "inherit", borderTop: `1px solid ${HR_COLORS.border}`, "&:first-of-type": { borderTop: "none" }, "&:hover .hr-attention-title": { color: HR_COLORS.link } }}
    >
      <IconTile objIcon={objIcon} strColor={strColor} strBg={strBg} intSize={36} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography className="hr-attention-title" sx={{ fontWeight: 700, fontSize: "0.9rem", color: HR_COLORS.text }} noWrap>{strTitle}</Typography>
        <Typography sx={{ fontSize: "0.76rem", color: HR_COLORS.muted }} noWrap>{strSubtitle}</Typography>
      </Box>
      <Typography sx={{ fontWeight: 700, fontSize: "1.2rem", color: HR_COLORS.text }}>{intCount === null ? "-" : formatNumber(intCount)}</Typography>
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
        py: 1.2,
        borderRadius: "var(--app-button-radius)",
        textDecoration: "none",
        color: "inherit",
        border: `1px solid ${blnPrimary ? "var(--app-primary-border)" : HR_COLORS.border}`,
        backgroundColor: blnPrimary ? "var(--app-primary-soft)" : "#FFFFFF",
        transition: "border-color 150ms ease, box-shadow 150ms ease",
        "&:hover": { borderColor: "var(--app-secondary-border)", boxShadow: "0 4px 12px rgba(15,23,42,0.06)" },
      }}
    >
      <IconTile objIcon={objIcon} strColor="var(--app-primary-color)" strBg={blnPrimary ? "var(--app-primary-soft)" : "var(--app-surface-muted)"} intSize={34} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontWeight: 700, fontSize: "0.9rem", color: HR_COLORS.text }} noWrap>{strTitle}</Typography>
        <Typography sx={{ fontSize: "0.76rem", color: HR_COLORS.muted }} noWrap>{strSubtitle}</Typography>
      </Box>
      <ChevronRightRoundedIcon sx={{ color: HR_COLORS.muted }} />
    </Box>
  );
}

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
    { strCode: "weekly_off", strLabel: t("weekly_off_holiday", "Weekly Off / Holiday"), intValue: objAttendance?.intWeeklyOffCount ?? 0, strColor: HR_COLORS.weeklyOff },
  ];
  const intSegmentTotal = lstAttendanceSegments.reduce((intSum, objSegment) => intSum + objSegment.intValue, 0);
  const strShownAttendanceDate = strAttendanceDate || strResolvedAttendanceDate;
  const strAttendanceDateLabel = formatShortDate(parseIsoDate(strShownAttendanceDate));
  const objFinalizationChip = !blnAttendanceHasData ? null : objAttendance?.strFinalization === "FINALIZED"
    ? { strLabel: t("finalized", "Finalized"), strChipColor: "success" as const }
    : objAttendance?.strFinalization === "PARTIAL"
      ? { strLabel: t("partly_finalized", "Partly finalized"), strChipColor: "warning" as const }
      : { strLabel: t("provisional", "Provisional"), strChipColor: "warning" as const };
  const lstQuickActionRows = [
    objRights?.blnCreatePayrollRun ? { strCode: "create_run", strTitle: t("create_payroll_run", "Create Payroll Run"), strSubtitle: t("start_monthly_payroll", "Start monthly payroll"), strHref: "/payroll/runs/new", objIcon: <AddCircleOutlineRoundedIcon sx={{ fontSize: 20 }} />, blnPrimary: true } : null,
    objRights?.blnPayrollInputs ? { strCode: "payroll_inputs", strTitle: t("payroll_inputs", "Payroll Inputs"), strSubtitle: t("payable_days_adjustments", "Payable days and adjustments"), strHref: "/payroll/inputs", objIcon: <AssignmentRoundedIcon sx={{ fontSize: 20 }} />, blnPrimary: !objRights?.blnCreatePayrollRun } : null,
    objRights?.blnReports ? { strCode: "reporting_hub", strTitle: t("reporting_hub", "Reporting Hub"), strSubtitle: t("access_authorized_reports", "Access authorized reports"), strHref: "/reports", objIcon: <InsertChartOutlinedRoundedIcon sx={{ fontSize: 20 }} />, blnPrimary: false } : null,
  ].filter(Boolean) as Array<{ strCode: string; strTitle: string; strSubtitle: string; strHref: string; objIcon: ReactNode; blnPrimary: boolean }>;
  const intFinalizedCount = lstRuns.filter((objRun) => getRunStatusStyle(objRun.strRunStatus).strLabel === "Finalized").length;
  const objSelectSx = { minWidth: { xs: 150, sm: 180 } };
  const getRunUnitLabel = (objRun: HrDashboardRun) => objRun.strScopeCode === "EMPLOYEES"
    ? t("selected_employees", "Selected employees")
    : (objRun.strUnitName || t("all_units", "All Units"));

  return (
    <Stack spacing={1.5} sx={{ width: "100%", p: { xs: 0.5, md: 1 }, boxSizing: "border-box", fontFamily: "var(--app-font-family)", color: "var(--app-text-color)" }}>
      <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" alignItems={{ xs: "flex-start", md: "center" }} spacing={1.5}>
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h1" sx={{ fontWeight: "var(--app-page-heading-weight)", fontSize: "var(--app-page-heading-size)", color: "var(--app-page-heading-color)", lineHeight: 1.2 }}>
            {t("hr_payroll_dashboard", "HR & Payroll Dashboard")}
          </Typography>
          <Typography sx={{ fontSize: "0.9rem", color: HR_COLORS.muted }}>
            {t("hr_payroll_dashboard_subtitle", "Workforce overview, daily attendance and payroll activity")}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: "wrap", rowGap: 1 }}>
          <TextField
            select
            size="small"
            label={t("entity", "Entity")}
            value={strEntity}
            onChange={(objEvent) => {
              const strValue = String(objEvent.target.value);
              setStrEntity(strValue);
              loadData(strValue, strPayrollMonth, strAttendanceDate);
            }}
            sx={objSelectSx}
          >
            <MenuItem value={strAllEntities}>{t("all_units", "All Units")}</MenuItem>
            {(objData?.lstEntities ?? []).map((objEntity) => (
              <MenuItem key={objEntity.intID} value={String(objEntity.intID)}>{objEntity.strName}</MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label={t("payroll_period", "Payroll period")}
            value={(objData?.lstPayrollMonths ?? []).includes(strPayrollMonth) ? strPayrollMonth : ""}
            onChange={(objEvent) => {
              const strValue = String(objEvent.target.value);
              setStrPayrollMonth(strValue);
              // The attendance date is independent of the payroll month.
              loadData(strEntity, strValue, strAttendanceDate);
            }}
            disabled={!(objData?.lstPayrollMonths ?? []).length}
            sx={objSelectSx}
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
                sx={{ width: 40, height: 40, borderRadius: "var(--app-button-radius)", border: "1px solid var(--app-secondary-border)", backgroundColor: "var(--app-button-secondary-background)", color: "var(--app-primary-color)" }}
              >
                {blnLoading ? <CircularProgress size={18} /> : <RefreshRoundedIcon />}
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
      </Stack>

      {strError ? (
        <Alert
          severity="error"
          action={<Box component="button" type="button" onClick={() => loadData(strEntity, strPayrollMonth, strAttendanceDate)} sx={{ border: "none", background: "none", color: "inherit", fontWeight: 700, cursor: "pointer" }}>{t("retry", "Retry")}</Box>}
        >
          {t("dashboard_data_unavailable", "Dashboard data is unavailable right now.")} {strError}
        </Alert>
      ) : null}

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" }, gap: 2 }}>
        <KpiCard
          strTitle={t("active_employees", "Active Employees")}
          intValue={getCount(objHeadcount?.intActiveCount)}
          strNote={objData ? `${formatNumber(objHeadcount?.intMasterCount ?? 0)} ${t("employee_master_records", "employee master records")}` : undefined}
          strFooter={`${t("current_snapshot", "Current snapshot")} · ${formatShortDate(objSnapshotDate, false)}`}
          strLinkHref={objRights?.blnEmployees ? "/employees" : undefined}
          strLinkLabel={t("view_employees", "View employees")}
          objIcon={<GroupsRoundedIcon />}
          strIconColor="var(--app-primary-color)"
          strIconBg="var(--app-primary-soft)"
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
          blnLoading={blnInitialLoading}
          strLoadingText={strLoadingText}
        />
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 2fr) minmax(0, 1fr)" }, gap: 2 }}>
        <CardShell>
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ xs: "flex-start", sm: "center" }} spacing={1}>
            <Box>
              <Stack direction="row" spacing={1} alignItems="center">
                <Typography sx={{ fontWeight: 700, fontSize: "1rem", color: HR_COLORS.text }}>{t("daily_attendance", "Daily Attendance")}</Typography>
                {objFinalizationChip ? <Chip size="small" label={objFinalizationChip.strLabel} color={objFinalizationChip.strChipColor} /> : null}
              </Stack>
              <Typography sx={{ fontSize: "0.78rem", color: HR_COLORS.muted }}>
                {strEntityLabel}
                {objData && strShownAttendanceDate ? ` · ${strAttendanceDateLabel}` : ""}
                {objAttendance?.blnFallbackToLatest ? ` · ${t("latest_available_date", "latest available date")}` : ""}
              </Typography>
            </Box>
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
                sx={{ width: 170 }}
              />
              {objRights?.blnDailyAttendance ? <ViewLink strHref="/attendance/daily" strLabel={t("view_daily_attendance", "View daily attendance")} /> : null}
            </Stack>
          </Stack>

          {blnInitialLoading ? (
            <Box sx={{ mt: 2 }}>{objLoadingText}</Box>
          ) : objData && !blnAttendanceHasData ? (
            <Box sx={{ mt: 3, mb: 2, py: 4, textAlign: "center", borderRadius: "10px", border: `1px dashed ${HR_COLORS.border}`, color: HR_COLORS.muted }}>
              <Typography sx={{ fontWeight: 700, color: HR_COLORS.text }}>{t("no_attendance_data", "No attendance data")}</Typography>
              <Typography sx={{ fontSize: "0.82rem" }}>
                {t("no_attendance_data_for_date", "Attendance has not been imported or generated for")} {strAttendanceDateLabel}.
              </Typography>
            </Box>
          ) : (
            <>
              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "150px minmax(0, 1fr)" }, gap: 2.5, mt: 2.5, alignItems: "center" }}>
                <Box sx={{ borderRight: { md: `1px solid ${HR_COLORS.border}` }, py: 1 }}>
                  {<Typography sx={{ fontWeight: 700, fontSize: "1.75rem", lineHeight: 1.1, color: HR_COLORS.text }}>{objData ? formatNumber(intAttendanceTotal) : "-"}</Typography>}
                  <Typography sx={{ fontSize: "0.85rem", color: HR_COLORS.muted }}>{t("total_employees", "Total Employees")}</Typography>
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  {objAttendance?.blnDistributionComplete && intSegmentTotal > 0 ? (
                    <Box sx={{ display: "flex", height: 10, borderRadius: 999, overflow: "hidden", backgroundColor: "#EEF2F7" }}>
                      {lstAttendanceSegments.filter((objSegment) => objSegment.intValue > 0).map((objSegment) => (
                        <Tooltip key={objSegment.strCode} title={`${objSegment.strLabel}: ${formatNumber(objSegment.intValue)}`}>
                          <Box sx={{ width: `${(objSegment.intValue / intSegmentTotal) * 100}%`, backgroundColor: objSegment.strColor }} />
                        </Tooltip>
                      ))}
                    </Box>
                  ) : null}
                  <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(5, minmax(0, 1fr))" }, gap: 1.5, mt: 2 }}>
                    {lstAttendanceSegments.map((objSegment) => (
                      <Box key={objSegment.strCode} sx={{ minWidth: 0 }}>
                        <Stack direction="row" spacing={0.75} alignItems="center">
                          <Box sx={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: objSegment.strColor, flexShrink: 0 }} />
                          <Typography sx={{ fontSize: "0.76rem", color: HR_COLORS.muted }} noWrap>{objSegment.strLabel}</Typography>
                        </Stack>
                        <Typography sx={{ fontWeight: 700, fontSize: "1.25rem", color: HR_COLORS.text, mt: 0.5 }}>{objData ? formatNumber(objSegment.intValue) : "-"}</Typography>
                      </Box>
                    ))}
                  </Box>
                  {objAttendance && objAttendance.intOtherCount > 0 ? (
                    <Typography sx={{ fontSize: "0.74rem", color: HR_COLORS.muted, mt: 1 }}>
                      {formatNumber(objAttendance.intOtherCount)} {t("other_attendance_statuses", "with other statuses (for example On Duty)")}
                    </Typography>
                  ) : null}
                </Box>
              </Box>

              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" }, gap: { xs: 1.5, md: 0 }, mt: 2.5, pt: 2, borderTop: `1px solid ${HR_COLORS.border}` }}>
                <AttendanceMiniStat strLabel={t("missing_punch", "Missing Punch")} intValue={objData ? formatNumber(objAttendance?.intMissingPunchCount ?? 0) : "-"} objIcon={<WarningAmberRoundedIcon sx={{ fontSize: 18 }} />} strColor="#B91C1C" strBg="#FDE2E2" />
                <AttendanceMiniStat strLabel={t("late_coming", "Late Coming")} intValue={objData ? formatNumber(objAttendance?.intLateCount ?? 0) : "-"} objIcon={<ScheduleRoundedIcon sx={{ fontSize: 18 }} />} strColor="#B45309" strBg="#FDEFD6" />
                <AttendanceMiniStat strLabel={t("early_going", "Early Going")} intValue={objData ? formatNumber(objAttendance?.intEarlyCount ?? 0) : "-"} objIcon={<ScheduleRoundedIcon sx={{ fontSize: 18 }} />} strColor="#0F766E" strBg="#D5F1EE" />
                <AttendanceMiniStat strLabel={t("ot_hours", "OT Hours")} intValue={objData ? formatNumber(objAttendance?.decOtHours ?? 0) : "-"} objIcon={<ScheduleRoundedIcon sx={{ fontSize: 18 }} />} strColor="#0F766E" strBg="#D5F1EE" blnLast />
              </Box>
            </>
          )}
        </CardShell>

        <CardShell>
          <Typography sx={{ fontWeight: 700, fontSize: "1rem", color: HR_COLORS.text }}>{t("requires_attention", "Requires Attention")}</Typography>
          <Typography sx={{ fontSize: "0.78rem", color: HR_COLORS.muted, mb: 1 }}>{t("items_to_review_before_payroll", "Items to review before payroll")}</Typography>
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
              strColor="var(--app-primary-color)"
              strBg="var(--app-primary-soft)"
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

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: lstQuickActionRows.length ? "minmax(0, 2fr) minmax(0, 1fr)" : "1fr" }, gap: 2 }}>
        <CardShell>
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: "1rem", color: HR_COLORS.text }}>{t("recent_payroll_runs", "Recent Payroll Runs")}</Typography>
              <Typography sx={{ fontSize: "0.78rem", color: HR_COLORS.muted }}>{strMonthLabel || "-"} · {strEntityLabel}</Typography>
            </Box>
            {objRights?.blnPayrollRuns ? <ViewLink strHref="/payroll/runs" strLabel={t("view_all_payroll_runs", "View all payroll runs")} /> : null}
          </Stack>
          <Box sx={{ mt: 1.5, overflowX: "auto" }}>
            <Box component="table" sx={{ width: "100%", borderCollapse: "collapse", minWidth: 560, "& th": { textAlign: "left", fontSize: "var(--app-grid-header-font-size)", fontWeight: 700, color: "var(--app-grid-header-color)", backgroundColor: "var(--app-grid-header-background)", borderBottom: "1px solid var(--app-grid-border-color)", px: "var(--app-grid-cell-padding-inline)", py: 1 }, "& td": { px: "var(--app-grid-cell-padding-inline)", py: "var(--app-grid-cell-padding-block)", height: "var(--app-grid-row-height)", borderBottom: "1px solid var(--app-grid-border-color)", fontSize: "var(--app-grid-row-font-size)", color: "var(--app-grid-row-color)", verticalAlign: "middle" } }}>
              <thead>
                <tr>
                  <th>{t("payroll_run", "Payroll Run")}</th>
                  <th>{t("status", "Status")}</th>
                  <th style={{ textAlign: "right" }}>{t("employees", "Employees")}</th>
                  <th style={{ paddingLeft: 40 }}>{t("last_processed", "Last processed")}</th>
                  <th style={{ textAlign: "right" }}>{objRights?.blnPayrollRuns ? t("action", "Action") : ""}</th>
                </tr>
              </thead>
              <tbody>
                {lstRuns.length ? lstRuns.map((objRun) => {
                  const objStatus = getRunStatusStyle(objRun.strRunStatus);
                  return (
                    <tr key={objRun.intID}>
                      <td>
                        <Typography sx={{ fontWeight: 700, fontSize: "0.86rem" }}>{objRun.strRunName || "-"}</Typography>
                        <Typography sx={{ fontSize: "0.74rem", color: HR_COLORS.muted }}>{t("unit", "Unit")}: {getRunUnitLabel(objRun)}</Typography>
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
            <Typography sx={{ fontSize: "0.74rem", color: HR_COLORS.muted }}>
              {lstRuns.length} {t("payroll_runs_lower", "payroll runs")} · {intFinalizedCount} {t("finalized_lower", "finalized")}
            </Typography>
            <Typography sx={{ fontSize: "0.74rem", color: HR_COLORS.muted }}>{t("run_status_not_payment_status", "Run status, not payment status")}</Typography>
          </Stack>
        </CardShell>

        {lstQuickActionRows.length ? (
          <CardShell>
            <Typography sx={{ fontWeight: 700, fontSize: "1rem", color: HR_COLORS.text, mb: 1.5 }}>{t("quick_actions", "Quick Actions")}</Typography>
            <Stack spacing={1.25}>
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
