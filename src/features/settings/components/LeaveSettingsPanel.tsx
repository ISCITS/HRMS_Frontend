"use client";

import AccountBalanceRoundedIcon from "@mui/icons-material/AccountBalanceRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import CancelRoundedIcon from "@mui/icons-material/CancelRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import NotificationsRoundedIcon from "@mui/icons-material/NotificationsRounded";
import PaymentsRoundedIcon from "@mui/icons-material/PaymentsRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import SecurityRoundedIcon from "@mui/icons-material/SecurityRounded";
import SpaRoundedIcon from "@mui/icons-material/SpaRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import { Alert, Autocomplete, Box, Breadcrumbs, Button, Chip, Divider, FormControlLabel, InputAdornment, MenuItem, Paper, Radio, RadioGroup, Stack, Switch, TextField, Typography } from "@mui/material";
import Snackbar from "@/components/shared/AppSnackbar";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import { createApiRequestError } from "@/Common/utils/apiErrorHandler";
import BlockingLoader, { DottedLoader } from "@/components/shared/BlockingLoader";
import AccountEntriesSettingsPanel, { LST_ACCOUNT_ENTRIES_TABS, type AccountEntriesTabCode } from "@/features/account-code-mapping/components/AccountEntriesSettingsPanel";
import { useActionRights } from "@/features/security/hooks/useActionRights";
import ArrearSettingsPanel from "@/features/settings/components/ArrearSettingsPanel";
import FNFRulesSettingsPanel from "@/features/settings/components/FNFRulesSettingsPanel";
import PayrollDocumentFormatSettings from "@/features/settings/components/PayrollDocumentFormatSettings";
import PayrollSettingsTabs, { LST_PAYROLL_SETTINGS_TABS, type PayrollSettingsTabCode } from "@/features/settings/components/PayrollSettingsTabs";
import { getSettingsTabSx, settingsTabBarSx } from "./settingsTabStyles";
import { settingsService } from "@/features/settings/services/settingsService";
import type { ApproverEmployeeDto, ApproverSnapshotDto, DefaultApproverSource, LeaveApprovalSource, LeaveSettingsConfigDto } from "@/features/settings/types";
import GeneralSettingsPanel from "@/features/settings/components/GeneralSettingsPanel";
import EmployeeSettingsPanel from "@/features/settings/components/EmployeeSettingsPanel";

type ToastState = { blnOpen: boolean; strMessage: string; strSeverity: "success" | "error" };
type SettingsCategoryKey = "general" | "leave" | "attendance" | "payroll" | "account-entries" | "employee" | "security" | "notifications";
type SearchOption = { strLabel: string; strCategory: SettingsCategoryKey; strAnchor: string; strPayrollTab?: PayrollSettingsTabCode; strAccountTab?: AccountEntriesTabCode };

const lstMonths = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const lstApproverSourceOptions: { strValue: DefaultApproverSource; strLabel: string }[] = [
  { strValue: "LINE_MANAGER", strLabel: "Line Manager" },
  { strValue: "REPORTING_MANAGER", strLabel: "Reporting Manager" },
  { strValue: "HR", strLabel: "HR Approver" },
];
const lstDaysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** The Settings tabs in order; each shows only to user groups holding its right on the Settings menu. */
const lstCategories: { strKey: SettingsCategoryKey; strRight: string; strLabel: string; objIcon: ReactNode; strSubtitle: string }[] = [
  // Personal preferences of the signed-in user (saved in this browser): no tab right, open to everyone who can open Settings.
  { strKey: "general", strRight: "", strLabel: "General", objIcon: <TuneRoundedIcon />, strSubtitle: "Your personal preferences for this browser, such as how long list filters are kept." },
  { strKey: "payroll", strRight: "settings_tab_payroll", strLabel: "Payroll", objIcon: <PaymentsRoundedIcon />, strSubtitle: "Payslip, F&F report and CTC formats, payslip header, arrears and F&F rules." },
  { strKey: "account-entries", strRight: "settings_tab_account_entries", strLabel: "Account Entries Settings", objIcon: <AccountBalanceRoundedIcon />, strSubtitle: "Pay codes, account codes and voucher details behind the Account Entries report." },
  { strKey: "attendance", strRight: "settings_tab_attendance", strLabel: "Attendance", objIcon: <CalendarMonthRoundedIcon />, strSubtitle: "Configure default approval behaviour for attendance related requests." },
  { strKey: "leave", strRight: "settings_tab_leave", strLabel: "Leave", objIcon: <SpaRoundedIcon />, strSubtitle: "Configure leave calendar and default approval behaviour." },
  { strKey: "employee", strRight: "settings_tab_employee", strLabel: "Employee", objIcon: <GroupsRoundedIcon />, strSubtitle: "Employee Master rules: mandatory and hidden fields, employee code format, probation period." },
  { strKey: "security", strRight: "settings_tab_security", strLabel: "Security", objIcon: <SecurityRoundedIcon />, strSubtitle: "Security settings will appear here when enabled." },
  { strKey: "notifications", strRight: "settings_tab_notifications", strLabel: "Notifications", objIcon: <NotificationsRoundedIcon />, strSubtitle: "Notification settings will appear here when enabled." },
];
const lstSearchOptions: SearchOption[] = [
  { strLabel: "Filter Retention", strCategory: "general", strAnchor: "settings-section-general-list-screens" },
  { strLabel: "Leave Year", strCategory: "leave", strAnchor: "settings-section-leave-calendar" },
  { strLabel: "Leave Calendar", strCategory: "leave", strAnchor: "settings-section-leave-calendar" },
  { strLabel: "Leave Approver", strCategory: "leave", strAnchor: "settings-section-leave-approval" },
  { strLabel: "Leave Approval Runs From", strCategory: "leave", strAnchor: "settings-section-leave-approval-source" },
  { strLabel: "Punch In / Punch Out", strCategory: "attendance", strAnchor: "settings-section-punch" },
  { strLabel: "Regularization", strCategory: "attendance", strAnchor: "settings-section-regularization" },
  { strLabel: "Attendance Approver", strCategory: "attendance", strAnchor: "settings-section-regularization" },
  { strLabel: "Work on Holiday Approver", strCategory: "attendance", strAnchor: "settings-section-work-holiday" },
  { strLabel: "Employee Code Format", strCategory: "employee", strAnchor: "settings-section-employee-code" },
  { strLabel: "Probation Period", strCategory: "employee", strAnchor: "settings-section-employee-code" },
  { strLabel: "Mandatory Employee Fields", strCategory: "employee", strAnchor: "settings-section-employee-fields" },
  { strLabel: "Statutory Placeholder (A_F)", strCategory: "employee", strAnchor: "settings-section-employee-statutory" },
  ...LST_PAYROLL_SETTINGS_TABS.map((objTab) => ({ strLabel: objTab.strLabel, strCategory: "payroll" as const, strAnchor: `settings-payroll-panel-${objTab.strCode}`, strPayrollTab: objTab.strCode })),
  ...LST_ACCOUNT_ENTRIES_TABS.map((objTab) => ({ strLabel: objTab.strLabel, strCategory: "account-entries" as const, strAnchor: "settings-account-entries", strAccountTab: objTab.strCode })),
];

function snapshotToOption(objSnapshot: ApproverSnapshotDto | null): ApproverEmployeeDto | null {
  if (!objSnapshot) return null;
  return {
    intEmployeeID: objSnapshot.intEmployeeID,
    strFullName: objSnapshot.strFullName ?? `Employee #${objSnapshot.intEmployeeID}`,
    strEmployeeCode: objSnapshot.strEmployeeCode ?? "",
    intUserID: objSnapshot.blnHasActiveUser ? 1 : null,
  };
}

function optionLabel(objOption: ApproverEmployeeDto): string {
  return objOption.strEmployeeCode ? `${objOption.strFullName} (${objOption.strEmployeeCode})` : objOption.strFullName;
}

export default function LeaveSettingsPanel() {
  const { canDo, blnLoading: blnRightsLoading } = useActionRights();
  const blnCanEdit = canDo("settings", "EDIT");
  const blnReadOnly = !blnCanEdit;
  const lstAllowedCategories = lstCategories.filter((objCategory) => !objCategory.strRight || canDo("settings", objCategory.strRight));
  const blnLeaveTab = lstAllowedCategories.some((objCategory) => objCategory.strKey === "leave");
  const blnAttendanceTab = lstAllowedCategories.some((objCategory) => objCategory.strKey === "attendance");
  const [strPickedCategory, setStrActiveCategory] = useState<SettingsCategoryKey | null>(null);
  // The picked tab, or the first one this user may see.
  const objActiveCategory = lstAllowedCategories.find((objCategory) => objCategory.strKey === strPickedCategory) ?? lstAllowedCategories[0] ?? null;
  const strActiveCategory = objActiveCategory?.strKey ?? null;
  const [strPayrollTab, setStrPayrollTab] = useState<PayrollSettingsTabCode>("payslip-format");
  // A new object on every request, so asking for the same sub-tab twice works.
  const [objAccountTabRequest, setObjAccountTabRequest] = useState<{ strTab: AccountEntriesTabCode } | null>(null);
  const [blnLoading, setBlnLoading] = useState(true);
  const [blnSaving, setBlnSaving] = useState(false);
  const [objToast, setObjToast] = useState<ToastState>({ blnOpen: false, strMessage: "", strSeverity: "success" });
  const [intDay, setIntDay] = useState(1);
  const [intMonth, setIntMonth] = useState(1);
  const [strSource, setStrSource] = useState<DefaultApproverSource>("REPORTING_MANAGER");
  const [strLeaveApprovalSource, setStrLeaveApprovalSource] = useState<LeaveApprovalSource>("LEAVE_TYPE");
  const [objPrimary, setObjPrimary] = useState<ApproverEmployeeDto | null>(null);
  const [objAlternate, setObjAlternate] = useState<ApproverEmployeeDto | null>(null);
  const [objPrimarySnapshot, setObjPrimarySnapshot] = useState<ApproverSnapshotDto | null>(null);
  const [objAlternateSnapshot, setObjAlternateSnapshot] = useState<ApproverSnapshotDto | null>(null);
  const [blnPunchEnabled, setBlnPunchEnabled] = useState(false);
  const [strAttSource, setStrAttSource] = useState<DefaultApproverSource>("REPORTING_MANAGER");
  const [objAttPrimary, setObjAttPrimary] = useState<ApproverEmployeeDto | null>(null);
  const [objAttAlternate, setObjAttAlternate] = useState<ApproverEmployeeDto | null>(null);
  const [objAttPrimarySnapshot, setObjAttPrimarySnapshot] = useState<ApproverSnapshotDto | null>(null);
  const [objAttAlternateSnapshot, setObjAttAlternateSnapshot] = useState<ApproverSnapshotDto | null>(null);
  const [strWorkHolidaySource, setStrWorkHolidaySource] = useState<DefaultApproverSource>("REPORTING_MANAGER");
  const [objWorkHolidayPrimary, setObjWorkHolidayPrimary] = useState<ApproverEmployeeDto | null>(null);
  const [objWorkHolidayAlternate, setObjWorkHolidayAlternate] = useState<ApproverEmployeeDto | null>(null);
  const [objWorkHolidayPrimarySnapshot, setObjWorkHolidayPrimarySnapshot] = useState<ApproverSnapshotDto | null>(null);
  const [objWorkHolidayAlternateSnapshot, setObjWorkHolidayAlternateSnapshot] = useState<ApproverSnapshotDto | null>(null);
  const [lstEmployeeOptions, setLstEmployeeOptions] = useState<ApproverEmployeeDto[]>([]);
  const [blnSearching, setBlnSearching] = useState(false);
  const refSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [lstAttendanceEmployeeOptions, setLstAttendanceEmployeeOptions] = useState<ApproverEmployeeDto[]>([]);
  const [blnAttendanceSearching, setBlnAttendanceSearching] = useState(false);
  const refAttendanceSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refSavedConfig = useRef<LeaveSettingsConfigDto | null>(null);

  function showToast(strMessage: string, strSeverity: "success" | "error") {
    setObjToast({ blnOpen: true, strMessage, strSeverity });
  }

  function applyConfig(objConfig: LeaveSettingsConfigDto, blnUpdateSavedSnapshot = false) {
    setIntDay(objConfig.intLeaveYearStartDay ?? 1);
    setIntMonth(objConfig.intLeaveYearStartMonth ?? 1);
    setStrSource(objConfig.strDefaultApproverSource ?? "REPORTING_MANAGER");
    setStrLeaveApprovalSource(objConfig.strLeaveApprovalSource ?? "LEAVE_TYPE");
    setObjPrimarySnapshot(objConfig.objPrimaryHrApprover);
    setObjAlternateSnapshot(objConfig.objAlternateHrApprover);
    setObjPrimary(snapshotToOption(objConfig.objPrimaryHrApprover));
    setObjAlternate(snapshotToOption(objConfig.objAlternateHrApprover));
    setBlnPunchEnabled(objConfig.blnPunchEnabled ?? false);
    setStrAttSource(objConfig.strAttendanceDefaultApproverSource ?? "REPORTING_MANAGER");
    setObjAttPrimarySnapshot(objConfig.objAttendancePrimaryHrApprover);
    setObjAttAlternateSnapshot(objConfig.objAttendanceAlternateHrApprover);
    setObjAttPrimary(snapshotToOption(objConfig.objAttendancePrimaryHrApprover));
    setObjAttAlternate(snapshotToOption(objConfig.objAttendanceAlternateHrApprover));
    setStrWorkHolidaySource(objConfig.strWorkHolidayDefaultApproverSource ?? "REPORTING_MANAGER");
    setObjWorkHolidayPrimarySnapshot(objConfig.objWorkHolidayPrimaryHrApprover);
    setObjWorkHolidayAlternateSnapshot(objConfig.objWorkHolidayAlternateHrApprover);
    setObjWorkHolidayPrimary(snapshotToOption(objConfig.objWorkHolidayPrimaryHrApprover));
    setObjWorkHolidayAlternate(snapshotToOption(objConfig.objWorkHolidayAlternateHrApprover));
    if (blnUpdateSavedSnapshot) refSavedConfig.current = objConfig;
  }

  async function loadConfig() {
    setBlnLoading(true);
    try {
      applyConfig(await settingsService.getLeaveConfig(), true);
    } catch (objError) {
      const objHandled = await createApiRequestError(objError);
      showToast(objHandled.message, "error");
    } finally {
      setBlnLoading(false);
    }
  }

  useEffect(() => {
    // Leave and Attendance share one saved config; a user without both tabs has nothing to load.
    if (!blnRightsLoading && (blnLeaveTab || blnAttendanceTab)) void loadConfig();
  }, [blnRightsLoading, blnLeaveTab, blnAttendanceTab]);

  useEffect(() => {
    return () => {
      if (refSearchTimer.current) clearTimeout(refSearchTimer.current);
      if (refAttendanceSearchTimer.current) clearTimeout(refAttendanceSearchTimer.current);
    };
  }, []);

  useEffect(() => {
    // /settings?tab=account-entries opens that tab (the old Account Code Mapping address leads here).
    const strTab = new URLSearchParams(window.location.search).get("tab");
    const objCategory = lstCategories.find((objItem) => objItem.strKey === strTab);
    if (objCategory) setStrActiveCategory(objCategory.strKey);
  }, []);

  function runEmployeeSearch(strText: string) {
    if (refSearchTimer.current) clearTimeout(refSearchTimer.current);
    refSearchTimer.current = setTimeout(async () => {
      setBlnSearching(true);
      try {
        setLstEmployeeOptions(await settingsService.searchApproverEmployees(strText));
      } catch {
        setLstEmployeeOptions([]);
      } finally {
        setBlnSearching(false);
      }
    }, 300);
  }

  function runAttendanceEmployeeSearch(strText: string) {
    if (refAttendanceSearchTimer.current) clearTimeout(refAttendanceSearchTimer.current);
    refAttendanceSearchTimer.current = setTimeout(async () => {
      setBlnAttendanceSearching(true);
      try {
        setLstAttendanceEmployeeOptions(await settingsService.searchAttendanceApproverEmployees(strText));
      } catch {
        setLstAttendanceEmployeeOptions([]);
      } finally {
        setBlnAttendanceSearching(false);
      }
    }, 300);
  }

  const intMaxDay = lstDaysInMonth[intMonth - 1] ?? 31;
  const lstDayOptions = useMemo(() => Array.from({ length: intMaxDay }, (_, i) => i + 1), [intMaxDay]);
  const strYearStartPreview = `${String(Math.min(intDay, intMaxDay)).padStart(2, "0")} ${lstMonths[intMonth - 1]}`;
  const lstVisibleCategories = lstAllowedCategories;
  const lstAllowedSearchOptions = lstSearchOptions.filter((objOption) => lstAllowedCategories.some((objCategory) => objCategory.strKey === objOption.strCategory));
  const blnConfigTab = strActiveCategory === "leave" || strActiveCategory === "attendance";
  const blnBusy = blnRightsLoading || (blnLoading && blnConfigTab);

  // Header slot that the Payroll sub-tabs portal their Cancel / Save into.
  const [objHeaderActionsSlot, setObjHeaderActionsSlot] = useState<HTMLElement | null>(null);

  async function handleSave() {
    setBlnSaving(true);
    try {
      const objConfig = await settingsService.saveLeaveConfig({
        // Only the tabs this user may see are saved.
        ...(blnLeaveTab ? {
          intLeaveYearStartDay: intDay,
          intLeaveYearStartMonth: intMonth,
          strDefaultApproverSource: strSource,
          strLeaveApprovalSource,
          intPrimaryHrApproverEmployeeID: objPrimary?.intEmployeeID ?? null,
          intAlternateHrApproverEmployeeID: objAlternate?.intEmployeeID ?? null,
        } : {}),
        ...(blnAttendanceTab ? {
          blnPunchEnabled,
          strAttendanceDefaultApproverSource: strAttSource,
          intAttendancePrimaryHrApproverEmployeeID: objAttPrimary?.intEmployeeID ?? null,
          intAttendanceAlternateHrApproverEmployeeID: objAttAlternate?.intEmployeeID ?? null,
          strWorkHolidayDefaultApproverSource: strWorkHolidaySource,
          intWorkHolidayPrimaryHrApproverEmployeeID: objWorkHolidayPrimary?.intEmployeeID ?? null,
          intWorkHolidayAlternateHrApproverEmployeeID: objWorkHolidayAlternate?.intEmployeeID ?? null,
        } : {}),
      });
      applyConfig(objConfig, true);
      showToast("Settings saved successfully.", "success");
    } catch (objError) {
      const objHandled = await createApiRequestError(objError);
      showToast(objHandled.message, "error");
    } finally {
      setBlnSaving(false);
    }
  }

  function handleCancel() {
    if (!refSavedConfig.current) return;
    applyConfig(refSavedConfig.current);
    showToast("Unsaved changes restored to the last saved values.", "success");
  }

  function handleSearchSelect(objOption: SearchOption | null) {
    if (!objOption) return;
    setStrActiveCategory(objOption.strCategory);
    if (objOption.strPayrollTab) setStrPayrollTab(objOption.strPayrollTab);
    if (objOption.strAccountTab) setObjAccountTabRequest({ strTab: objOption.strAccountTab });
    window.setTimeout(() => document.getElementById(objOption.strAnchor)?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  }

  function renderApproverField(strLabel: string, strControlId: string, objValue: ApproverEmployeeDto | null, fnSetValue: (objNext: ApproverEmployeeDto | null) => void, objSnapshot: ApproverSnapshotDto | null, blnRequired: boolean, blnAttendanceScope = false) {
    const blnSavedInactive = Boolean(objSnapshot) && (!objSnapshot!.blnIsActive || !objSnapshot!.blnHasActiveUser);
    const lstOptions = blnAttendanceScope ? lstAttendanceEmployeeOptions : lstEmployeeOptions;
    const blnIsSearching = blnAttendanceScope ? blnAttendanceSearching : blnSearching;
    const fnRunSearch = blnAttendanceScope ? runAttendanceEmployeeSearch : runEmployeeSearch;
    return (
      <Box>
        <Autocomplete
          disabled={blnReadOnly}
          value={objValue}
          options={lstOptions}
          loading={blnIsSearching}
          isOptionEqualToValue={(objA, objB) => objA.intEmployeeID === objB.intEmployeeID}
          getOptionLabel={optionLabel}
          filterOptions={(objOptions) => objOptions}
          onChange={(_objEvent, objNext) => fnSetValue(objNext)}
          onInputChange={(_objEvent, strText, strReason) => {
            if (strReason === "input") fnRunSearch(strText);
          }}
          onOpen={() => fnRunSearch("")}
          renderInput={(objParams) => (
            <TextField
              {...objParams}
              className="app-mui-text-field"
              label={blnRequired ? `${strLabel} *` : strLabel}
              placeholder="Search by name or code"
              controlId={strControlId}
              InputProps={{
                ...objParams.InputProps,
                endAdornment: (
                  <>
                    {blnIsSearching ? <DottedLoader color="inherit" intSize={16} /> : null}
                    {objParams.InputProps.endAdornment}
                  </>
                ),
              }}
            />
          )}
        />
        {blnSavedInactive ? <Chip size="small" color="warning" variant="outlined" label="Saved approver is inactive - reselect a valid employee" sx={{ mt: 0.75 }} /> : null}
      </Box>
    );
  }

  const sxCard = { p: { xs: 2, md: 2.25 }, borderRadius: "8px", border: "1px solid #dfe9f5", boxShadow: "0 8px 24px rgba(15, 23, 42, 0.04)", backgroundColor: "#fff" } as const;
  const sxFieldGrid = { display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(220px, 1fr))" }, gap: 2, alignItems: "start" } as const;
  const sxCalendarGrid = { display: "grid", gridTemplateColumns: { xs: "1fr", sm: "250px 305px 160px" }, gap: 2, alignItems: "center" } as const;
  const sxSubHeading = { fontWeight: 800, color: "#172033", fontSize: "0.98rem", lineHeight: 1.2 } as const;
  const sxSubCaption = { color: "#48638d", fontSize: "0.78rem", mb: 1.25, lineHeight: 1.25 } as const;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25, minHeight: "calc(100vh - 96px)", pb: 2 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2, flexWrap: "wrap" }}>
        <Box>
          <Breadcrumbs className="app-breadcrumbs app-breadcrumbs-master" aria-label="breadcrumb" separator={<NavigateNextRoundedIcon className="app-breadcrumb-separator-icon" />}>
            <Typography className="app-breadcrumb-label">Administration</Typography>
            <Typography component="h1" className="app-breadcrumb-heading" aria-current="page">Settings</Typography>
          </Breadcrumbs>
        </Box>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          <Typography className="app-master-dialog-required-fields">
            Required fields are marked <Box component="span" className="app-master-dialog-required-asterisk">*</Box>
          </Typography>
          {/* Leave and Attendance save here; each Payroll sub-tab saves its own data (own rights) and
              portals its Cancel / Save into this slot, so the buttons are always top right. */}
          <Box ref={setObjHeaderActionsSlot} sx={{ display: "contents" }} />
          {!blnReadOnly && blnConfigTab ? (
            <>
              <Button className="app-btn app-btn-outline" startIcon={<CancelRoundedIcon />} onClick={handleCancel} disabled={blnSaving || blnBusy} controlId="settings.cancel.button">Cancel</Button>
              <Button className="app-btn app-btn-primary" startIcon={<SaveRoundedIcon />} onClick={() => void handleSave()} disabled={blnSaving || blnBusy} controlId="settings.save.button">{blnSaving ? "Saving..." : "Save"}</Button>
            </>
          ) : null}
        </Stack>
      </Box>

      {lstVisibleCategories.length ? (
      <Paper variant="outlined" sx={{ display: "flex", flexWrap: { xs: "wrap", lg: "nowrap" }, alignItems: "stretch", ...settingsTabBarSx }}>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(3, minmax(92px, 1fr))", md: `repeat(${lstVisibleCategories.length}, minmax(108px, 138px))` }, flex: "0 1 auto", width: { xs: "100%", lg: "auto" } }}>
          {lstVisibleCategories.map((objCategory) => {
            const blnActive = objCategory.strKey === strActiveCategory;
            return (
              <Button
                key={objCategory.strKey}
                onClick={() => setStrActiveCategory(objCategory.strKey)}
                controlId={`settings.category-${objCategory.strKey}.button`}
                sx={getSettingsTabSx(blnActive)}
              >
                {objCategory.objIcon}
                <Box component="span" sx={{ fontSize: "0.78rem" }}>{objCategory.strLabel}</Box>
              </Button>
            );
          })}
        </Box>
        <Divider orientation="vertical" flexItem sx={{ mx: { xs: 0, lg: 2 }, display: { xs: "none", lg: "block" } }} />
        <Box sx={{ flex: 1, minWidth: { xs: "100%", lg: 280 }, display: "flex", alignItems: "center", px: { xs: 1.25, md: 2 }, py: 1 }}>
          <Autocomplete
            fullWidth
            options={lstAllowedSearchOptions}
            getOptionLabel={(objOption) => objOption.strLabel}
            groupBy={(objOption) => lstCategories.find((objCategory) => objCategory.strKey === objOption.strCategory)?.strLabel ?? "Settings"}
            onChange={(_objEvent, objOption) => handleSearchSelect(objOption)}
            renderInput={(objParams) => (
              <TextField
                {...objParams}
                className="app-mui-text-field"
                placeholder="Search settings..."
                controlId="settings.search.input"
                InputProps={{ ...objParams.InputProps, startAdornment: <InputAdornment position="start"><SearchRoundedIcon sx={{ color: "var(--app-primary-color, #1d5d96)" }} /></InputAdornment> }}
              />
            )}
          />
        </Box>
      </Paper>
      ) : null}


      {objActiveCategory ? (
      <Paper variant="outlined" sx={{ ...sxCard, display: "flex", alignItems: "center", gap: 1.75, py: 1.5 }}>
        <Box sx={{ width: 48, height: 48, borderRadius: "50%", backgroundColor: "var(--app-primary-soft, #eaf2ff)", color: "var(--app-primary-color, #1d5d96)", display: "grid", placeItems: "center", "& svg": { fontSize: 28, color: "var(--app-primary-color, #1d5d96)" } }}>{objActiveCategory.objIcon}</Box>
        <Box>
          <Typography sx={{ color: "#111b31", fontSize: "1.18rem", fontWeight: 800, lineHeight: 1.1 }}>{objActiveCategory.strLabel}</Typography>
          <Typography sx={{ color: "#48638d", fontSize: "0.8rem", mt: 0.5 }}>{objActiveCategory.strSubtitle}</Typography>
        </Box>
      </Paper>
      ) : null}

      {blnBusy ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}><DottedLoader /></Box>
      ) : !objActiveCategory ? (
        <Alert severity="info">No Settings tab is available for your user group.</Alert>
      ) : strActiveCategory === "general" ? (
        <GeneralSettingsPanel onMessage={showToast} objHeaderActionsContainer={objHeaderActionsSlot} />
      ) : strActiveCategory === "leave" ? (
        <>
          <Paper id="settings-section-leave-calendar" variant="outlined" sx={sxCard}>
            <Typography sx={sxSubHeading}>Leave Calendar</Typography>
            <Typography sx={sxSubCaption}>Leave Year Starts On.</Typography>
            <Box sx={sxCalendarGrid}>
              <CommonSearchableSelect className="app-mui-text-field" label="Day" value={Math.min(intDay, intMaxDay)} options={lstDayOptions.map((intOption) => ({ intID: intOption, strLabel: String(intOption).padStart(2, "0") }))} onChange={(intValue) => setIntDay(intValue === "" ? 1 : Number(intValue))} disabled={blnReadOnly} controlId="settings.leave.year-day.select" />
              <CommonSearchableSelect className="app-mui-text-field" label="Month" value={intMonth} options={lstMonths.map((strName, intIndex) => ({ intID: intIndex + 1, strLabel: strName }))} onChange={(intValue) => setIntMonth(intValue === "" ? 1 : Number(intValue))} disabled={blnReadOnly} controlId="settings.leave.year-month.select" />
              <Chip label={`Starts on ${strYearStartPreview}`} color="primary" variant="outlined" sx={{ height: 38, borderRadius: "8px", fontWeight: 800, backgroundColor: "#eef5ff" }} />
            </Box>
          </Paper>
          <Paper id="settings-section-leave-approval-source" variant="outlined" sx={sxCard}>
            <Typography sx={sxSubHeading}>Leave Approval Runs From</Typography>
            <Typography sx={sxSubCaption}>
              {strLeaveApprovalSource === "EMPLOYEE"
                ? "Each employee's Level 1 / Level 2 approvers (Employee Master > Leave Approval). Employees without approvers, and auto-approve leave types, follow the Leave Type flow."
                : "The approval steps set on the Leave Type / Leave Policy."}
            </Typography>
            <RadioGroup row value={strLeaveApprovalSource} onChange={(objEvent) => setStrLeaveApprovalSource(objEvent.target.value as LeaveApprovalSource)} data-control-id="settings.leave.approval-source.radio">
              <FormControlLabel value="EMPLOYEE" control={<Radio />} label="Employee" disabled={blnReadOnly} />
              <FormControlLabel value="LEAVE_TYPE" control={<Radio />} label="Leave Type" disabled={blnReadOnly} />
            </RadioGroup>
          </Paper>
          <Paper id="settings-section-leave-approval" variant="outlined" sx={sxCard}>
            <Typography sx={sxSubHeading}>Approval Defaults</Typography>
            <Typography sx={sxSubCaption}>Used when a Leave Policy has no configured approval steps.</Typography>
            <Box sx={sxFieldGrid}>
              <TextField className="app-mui-text-field" select label="Default Leave Approver" value={strSource} onChange={(objEvent) => setStrSource(objEvent.target.value as DefaultApproverSource)} disabled={blnReadOnly} controlId="settings.leave.default-approver.select">
                {lstApproverSourceOptions.map((objOption) => <MenuItem key={objOption.strValue} value={objOption.strValue}>{objOption.strLabel}</MenuItem>)}
              </TextField>
              {renderApproverField("Primary HR Leave Approver", "settings.leave.primary-hr.autocomplete", objPrimary, setObjPrimary, objPrimarySnapshot, strSource === "HR")}
              {renderApproverField("Alternate HR Leave Approver", "settings.leave.alternate-hr.autocomplete", objAlternate, setObjAlternate, objAlternateSnapshot, false)}
            </Box>
          </Paper>
        </>
      ) : strActiveCategory === "attendance" ? (
        <>
          <Paper id="settings-section-punch" variant="outlined" sx={sxCard}>
            <Typography sx={sxSubHeading}>Punch In / Punch Out</Typography>
            <Typography sx={sxSubCaption}>
              Lets employees record attendance themselves from My Attendance and the dashboard. Keep this off while attendance is loaded through imports. Imports, regularization and existing records are not affected either way.
            </Typography>
            <FormControlLabel
              control={<Switch checked={blnPunchEnabled} onChange={(objEvent) => setBlnPunchEnabled(objEvent.target.checked)} disabled={blnReadOnly} inputProps={{ "data-control-id": "settings.attendance.punch-enabled.switch" } as never} />}
              label={blnPunchEnabled ? "Punch In / Punch Out is ON" : "Punch In / Punch Out is OFF"}
            />
          </Paper>
          <Paper id="settings-section-regularization" variant="outlined" sx={sxCard}>
            <Typography sx={sxSubHeading}>Regularization Approval Flow</Typography>
            <Typography sx={sxSubCaption}>Used when an Attendance Regularization request has no configured approval steps.</Typography>
            <Box sx={sxFieldGrid}>
              <TextField className="app-mui-text-field" select label="Default Attendance Approver" value={strAttSource} onChange={(objEvent) => setStrAttSource(objEvent.target.value as DefaultApproverSource)} disabled={blnReadOnly} controlId="settings.attendance.default-approver.select">
                {lstApproverSourceOptions.map((objOption) => <MenuItem key={objOption.strValue} value={objOption.strValue}>{objOption.strLabel}</MenuItem>)}
              </TextField>
              {renderApproverField("Primary HR Attendance Approver", "settings.attendance.primary-hr.autocomplete", objAttPrimary, setObjAttPrimary, objAttPrimarySnapshot, strAttSource === "HR", true)}
              {renderApproverField("Alternate HR Attendance Approver", "settings.attendance.alternate-hr.autocomplete", objAttAlternate, setObjAttAlternate, objAttAlternateSnapshot, false, true)}
            </Box>
          </Paper>
          <Paper id="settings-section-work-holiday" variant="outlined" sx={sxCard}>
            <Typography sx={sxSubHeading}>Work on Holiday Approval Flow</Typography>
            <Typography sx={sxSubCaption}>Used when a Work on Holiday request has no configured approval steps.</Typography>
            <Box sx={sxFieldGrid}>
              <TextField className="app-mui-text-field" select label="Default Work on Holiday Approver" value={strWorkHolidaySource} onChange={(objEvent) => setStrWorkHolidaySource(objEvent.target.value as DefaultApproverSource)} disabled={blnReadOnly} controlId="settings.work-holiday.default-approver.select">
                {lstApproverSourceOptions.map((objOption) => <MenuItem key={objOption.strValue} value={objOption.strValue}>{objOption.strLabel}</MenuItem>)}
              </TextField>
              {renderApproverField("Primary HR Work on Holiday Approver", "settings.work-holiday.primary-hr.autocomplete", objWorkHolidayPrimary, setObjWorkHolidayPrimary, objWorkHolidayPrimarySnapshot, strWorkHolidaySource === "HR")}
              {renderApproverField("Alternate HR Work on Holiday Approver", "settings.work-holiday.alternate-hr.autocomplete", objWorkHolidayAlternate, setObjWorkHolidayAlternate, objWorkHolidayAlternateSnapshot, false)}
            </Box>
          </Paper>
        </>
      ) : strActiveCategory === "employee" ? (
        <EmployeeSettingsPanel onMessage={showToast} objHeaderActionsContainer={objHeaderActionsSlot} />
      ) : strActiveCategory === "account-entries" ? (
        <AccountEntriesSettingsPanel onMessage={showToast} objHeaderActionsContainer={objHeaderActionsSlot} objTabRequest={objAccountTabRequest} />
      ) : strActiveCategory === "payroll" ? (
        <>
          <PayrollSettingsTabs strActive={strPayrollTab} onChange={setStrPayrollTab} />
          {/* Only the open tab is mounted, so each tab loads the saved values when opened. */}
          <Box
            key={strPayrollTab}
            id={`settings-payroll-panel-${strPayrollTab}`}
            role="tabpanel"
            aria-labelledby={`settings-payroll-tab-${strPayrollTab}`}
            sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}
          >
            {strPayrollTab === "arrears" ? (
              <ArrearSettingsPanel onMessage={showToast} objHeaderActionsContainer={objHeaderActionsSlot} />
            ) : strPayrollTab === "fnf-rules" ? (
              <FNFRulesSettingsPanel onMessage={showToast} objHeaderActionsContainer={objHeaderActionsSlot} />
            ) : (
              <PayrollDocumentFormatSettings strSection={strPayrollTab} onMessage={showToast} objHeaderActionsContainer={objHeaderActionsSlot} />
            )}
          </Box>
        </>
      ) : (
        <Paper id="settings-section-placeholder" variant="outlined" sx={{ ...sxCard, py: 5, textAlign: "center" }}>
          <Typography sx={{ color: "#172033", fontWeight: 800, fontSize: "1rem" }}>{objActiveCategory.strLabel} settings are coming soon.</Typography>
          <Typography sx={{ color: "#60749b", fontSize: "0.82rem", mt: 0.5 }}>This category is reserved for future settings.</Typography>
        </Paper>
      )}

      <BlockingLoader blnOpen={blnSaving} strLabel="Processing..." intZIndex={1400} />
      <Snackbar open={objToast.blnOpen} autoHideDuration={4000} onClose={() => setObjToast((dicPrev) => ({ ...dicPrev, blnOpen: false }))} anchorOrigin={{ vertical: "top", horizontal: "right" }}>
        <Alert severity={objToast.strSeverity} variant="filled" sx={{ width: "100%" }} onClose={() => setObjToast((dicPrev) => ({ ...dicPrev, blnOpen: false }))}>{objToast.strMessage}</Alert>
      </Snackbar>
    </Box>
  );
}
