"use client";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  MenuItem,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";

import { MasterBreadcrumbs, MasterGridSkeleton, onSearchEnter } from "@/components/master/MasterListUi";
import styles from "@/components/master/MasterScreen.module.css";
import ApiEventDialog from "@/features/audit-trail/components/ApiEventDialog";
import {
  AuditHistoryList,
  AuditPager,
  OutcomeChip,
  formatAuditDateTime,
  humanizeField,
  strBrowserTimeZone,
  type AuditTranslate
} from "@/features/audit-trail/components/AuditShared";
import { useAuditTrailLabels } from "@/features/audit-trail/hooks/useAuditTrailLabels";
import { auditTrailService, toLocalInputValue, toUtcIso } from "@/features/audit-trail/services/auditTrailService";
import type {
  AuditCriticalPage,
  AuditHistoryPage,
  AuditTimelineEvent,
  AuditTimelinePage,
  AuditTrailFormOptions
} from "@/features/audit-trail/types";
import { employeeService } from "@/features/employee/services/employeeService";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";

type AuditTab = "activity" | "changes" | "security" | "critical";

type FieldErrors = { strUser?: string; strFrom?: string; strTo?: string };

type Filters = {
  strFrom: string;
  strTo: string;
  intUserID: number | "";
  intMenuID: number | "";
  strActionCode: string;
  intSessionID: number | "";
  strOutcome: string;
  strEmployeeID: string;
  strChangeAction: string;
  strEntityName: string;
  strModule: string;
  strSourceTable: string;
};

const lstModuleCodes = ["AUDIT_TRAIL"];

function createInitialFilters(): Filters {
  const objNow = new Date();
  const objStart = new Date(objNow);
  objStart.setHours(0, 0, 0, 0);
  const objEnd = new Date(objNow.getTime() + 60_000);
  return {
    strFrom: toLocalInputValue(objStart),
    strTo: toLocalInputValue(objEnd),
    intUserID: "",
    intMenuID: "",
    strActionCode: "",
    intSessionID: "",
    strOutcome: "",
    strEmployeeID: "",
    strChangeAction: "",
    strEntityName: "",
    strModule: "",
    strSourceTable: ""
  };
}

function actionLabel(strCode: string | null | undefined, t: AuditTranslate): string {
  if (!strCode) {
    return "-";
  }
  const dicLabels: Record<string, string> = {
    VIEW: t("act_view", "Viewed"),
    ADD: t("act_add", "Added"),
    EDIT: t("act_edit", "Edited"),
    DELETE: t("act_delete", "Deleted"),
    EXPORT: t("act_export", "Exported"),
    LOGIN: t("act_login_request", "Login request"),
    LOGOUT: t("act_logout", "Logged out"),
    LOGIN_SUCCESS: t("act_login_success", "Logged in"),
    LOGIN_FAILED: t("act_login_failed", "Login failed"),
    SESSION_START: t("act_session_start", "Session started"),
    SESSION_REVOKED: t("act_session_revoked", "Session revoked (no logout request recorded)"),
    SESSION_EXPIRED: t("act_session_expired", "Session expired"),
    UPDATE: t("act_update_direct", "Data updated outside an app request")
  };
  return dicLabels[strCode.toUpperCase()] ?? humanizeField(strCode.toLowerCase());
}

function sourceLabel(strSource: AuditTimelineEvent["strSource"], t: AuditTranslate): string {
  const dicLabels: Record<string, string> = {
    API: t("src_api", "Activity"),
    API_LEGACY: t("src_api_legacy", "Activity (earlier log)"),
    LOGIN: t("src_login", "Login"),
    SESSION: t("src_session", "Session"),
    MFA: t("src_mfa", "MFA"),
    CRITICAL: t("src_critical", "Critical event"),
    DATA_CHANGE: t("src_data_change", "Data change")
  };
  return dicLabels[strSource] ?? strSource;
}

export default function AuditTrailPage() {
  const { t } = useAuditTrailLabels();
  const { blnLoading: blnRightsLoading, strError: strRightsError, canViewAny } = useModuleActionAccess(lstModuleCodes);
  const blnCanView = canViewAny();

  const [strTab, setStrTab] = useState<AuditTab>("activity");
  const [dicFilters, setDicFilters] = useState<Filters>(createInitialFilters);
  const [dicOptions, setDicOptions] = useState<AuditTrailFormOptions | null>(null);
  const [lstEmployees, setLstEmployees] = useState<{ strID: string; strLabel: string }[]>([]);
  const [intPage, setIntPage] = useState(1);
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");
  const [dicFieldErrors, setDicFieldErrors] = useState<FieldErrors>({});
  const [objTimeline, setObjTimeline] = useState<AuditTimelinePage | null>(null);
  const [objChanges, setObjChanges] = useState<AuditHistoryPage | null>(null);
  const [objCritical, setObjCritical] = useState<AuditCriticalPage | null>(null);
  const [strOpenApiUUID, setStrOpenApiUUID] = useState<string | null>(null);

  useEffect(() => {
    if (blnRightsLoading || !blnCanView) {
      return;
    }
    auditTrailService.getFormOptions().then(setDicOptions).catch((objError) => setStrError(objError instanceof Error ? objError.message : t("load_options_failed", "Unable to load filter options.")));
    // Employee filter is optional: it needs Employee view rights, so it is hidden if that list is refused.
    employeeService.getEmployees()
      .then((lstRows) => setLstEmployees(lstRows.map((objRow) => ({ strID: objRow.strRecordUUID, strLabel: `${objRow.strEmployeeCode} - ${objRow.strFullName}` }))))
      .catch(() => setLstEmployees([]));
  }, [blnRightsLoading, blnCanView]);

  function buildQuery(intRequestedPage: number) {
    return {
      dtFrom: toUtcIso(dicFilters.strFrom),
      dtTo: toUtcIso(dicFilters.strTo),
      intUserID: dicFilters.intUserID,
      intPage: intRequestedPage,
      intPageSize: 50
    };
  }

  async function search(intRequestedPage = 1) {
    const dicErrors: FieldErrors = {};
    if (strTab === "activity" && !dicFilters.intUserID) {
      dicErrors.strUser = t("select_user", "Select a user.");
    }
    if (!dicFilters.strFrom) {
      dicErrors.strFrom = t("from_required", "Select the From date/time.");
    }
    if (!dicFilters.strTo) {
      dicErrors.strTo = t("to_required", "Select the To date/time.");
    } else if (dicFilters.strFrom && new Date(dicFilters.strTo) <= new Date(dicFilters.strFrom)) {
      dicErrors.strTo = t("to_after_from", "To must be after From.");
    }
    setDicFieldErrors(dicErrors);
    if (Object.keys(dicErrors).length) {
      return;
    }
    setStrError("");
    setBlnLoading(true);
    try {
      const dicBase = buildQuery(intRequestedPage);
      if (strTab === "activity") {
        setObjTimeline(await auditTrailService.getActivity({
          ...dicBase,
          intMenuID: dicFilters.intMenuID,
          strActionCode: dicFilters.strActionCode,
          intSessionID: dicFilters.intSessionID,
          strOutcome: dicFilters.strOutcome
        }));
      } else if (strTab === "security") {
        setObjTimeline(await auditTrailService.getSecurityEvents({ ...dicBase, strOutcome: dicFilters.strOutcome }));
      } else if (strTab === "changes") {
        setObjChanges(await auditTrailService.getDataChanges({
          ...dicBase,
          strEmployeeID: dicFilters.strEmployeeID,
          strAction: dicFilters.strChangeAction,
          strModule: dicFilters.strModule,
          strSourceTable: dicFilters.strSourceTable
        }));
      } else {
        setObjCritical(await auditTrailService.getCriticalEvents({ ...dicBase, strEntityName: dicFilters.strEntityName }));
      }
      setIntPage(intRequestedPage);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : t("load_failed", "Unable to load the audit trail."));
    } finally {
      setBlnLoading(false);
    }
  }

  function changeTab(strNextTab: AuditTab) {
    setStrTab(strNextTab);
    setIntPage(1);
    setObjTimeline(null);
    setObjChanges(null);
    setObjCritical(null);
    setDicFieldErrors({});
    setStrError("");
  }

  function clearFilters() {
    setDicFilters(createInitialFilters());
    setObjTimeline(null);
    setObjChanges(null);
    setObjCritical(null);
    setDicFieldErrors({});
    setStrError("");
  }

  // Requests sharing a validated correlation id collapse into the newest one; the dialog lists them all.
  const lstTimelineRows = useMemo(() => {
    const dicGroupSizes: Record<string, number> = {};
    (objTimeline?.lstEvents ?? []).forEach((objEvent) => {
      if (objEvent.strCorrelationID) {
        dicGroupSizes[objEvent.strCorrelationID] = (dicGroupSizes[objEvent.strCorrelationID] ?? 0) + 1;
      }
    });
    const setShown = new Set<string>();
    return (objTimeline?.lstEvents ?? [])
      .filter((objEvent) => {
        if (!objEvent.strCorrelationID) {
          return true;
        }
        if (setShown.has(objEvent.strCorrelationID)) {
          return false;
        }
        setShown.add(objEvent.strCorrelationID);
        return true;
      })
      .map((objEvent) => ({ objEvent, intGroupSize: objEvent.strCorrelationID ? dicGroupSizes[objEvent.strCorrelationID] : 1 }));
  }, [objTimeline]);

  const blnBusy = blnLoading || blnRightsLoading;
  const objActivePage = strTab === "changes" ? objChanges : strTab === "critical" ? objCritical : objTimeline;
  const lstUsers = dicOptions?.lstUsers ?? [];
  const lstMenus = dicOptions?.lstMenus ?? [];
  const lstHistoryTables = dicOptions?.lstHistoryTables ?? [];
  const lstHistoryModules = Array.from(new Set(lstHistoryTables.map((objTable) => objTable.strModule)));
  const lstModuleTables = lstHistoryTables.filter((objTable) => !dicFilters.strModule || objTable.strModule === dicFilters.strModule);

  function setFilter<TKey extends keyof Filters>(strKey: TKey, objValue: Filters[TKey]) {
    setDicFilters((dicPrevious) => ({ ...dicPrevious, [strKey]: objValue }));
  }

  function clearFieldError(strKey: keyof FieldErrors) {
    setDicFieldErrors((dicPrevious) => (dicPrevious[strKey] ? { ...dicPrevious, [strKey]: undefined } : dicPrevious));
  }

  const objUserPicker = (
    <Autocomplete
      size="small"
      options={lstUsers}
      value={lstUsers.find((objUser) => objUser.intID === dicFilters.intUserID) ?? null}
      getOptionLabel={(objUser) => `${objUser.strLabel}${objUser.blnIsActive ? "" : ` (${t("inactive", "inactive")})`}`}
      isOptionEqualToValue={(objA, objB) => objA.intID === objB.intID}
      onChange={(_objEvent, objUser) => {
        setDicFilters((dicPrevious) => ({ ...dicPrevious, intUserID: objUser ? objUser.intID : "", intSessionID: "" }));
        clearFieldError("strUser");
      }}
      disabled={blnBusy}
      renderInput={(params) => (
        <TextField {...params} className="app-mui-text-field" size="small" label={t("user", "User")} required={strTab === "activity"}
          error={Boolean(dicFieldErrors.strUser)} helperText={dicFieldErrors.strUser} inputProps={{ ...params.inputProps, "data-controlid": "audit-trail.filter.user.input" }} />
      )}
    />
  );

  // Messages (search prompt, load error, no data) are shown inside the grid, not above it.
  function gridMessage(blnHasData: boolean): { strText: string; blnError: boolean } | null {
    if (strError) {
      return { strText: strError, blnError: true };
    }
    if (!objActivePage) {
      return {
        strText: strTab === "activity"
          ? t("activity_prompt", "Select a user and a date/time range, then search.")
          : t("search_prompt", "Select a date/time range, then search."),
        blnError: false
      };
    }
    return blnHasData ? null : { strText: t("no_events", "No events found for the selected filters."), blnError: false };
  }

  function renderMessage(objMessage: { strText: string; blnError: boolean }) {
    return (
      <Typography data-controlid="audit-trail.grid.message" sx={{ fontSize: 13, textAlign: "center", py: 3, color: objMessage.blnError ? "#d32f2f" : "#64748b" }}>
        {objMessage.strText}
      </Typography>
    );
  }

  function renderMessageRow(intColumns: number) {
    const objMessage = gridMessage(false);
    return objMessage ? (
      <TableRow>
        <TableCell colSpan={intColumns}>{renderMessage(objMessage)}</TableCell>
      </TableRow>
    ) : null;
  }

  function renderTimelineTable() {
    const intColumns = strTab === "security" ? 9 : 8;
    return (
      <Box sx={{ overflowX: "auto" }}>
        <Table size="small" data-controlid="audit-trail.timeline.table" sx={{ minWidth: 1100 }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>{t("time", "Time")}</TableCell>
              {strTab === "security" ? <TableCell sx={{ fontWeight: 700 }}>{t("user", "User")}</TableCell> : null}
              <TableCell sx={{ fontWeight: 700 }}>{t("source", "Source")}</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>{t("session", "Session")}</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>{t("menu", "Menu / Module")}</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>{t("action", "Action")}</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>{t("employee", "Employee")}</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>{t("outcome", "Outcome")}</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>{t("description", "Description")}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {!objTimeline || !lstTimelineRows.length ? renderMessageRow(intColumns) : null}
            {lstTimelineRows.map(({ objEvent, intGroupSize }) => {
              const blnClickable = objEvent.strSource === "API" && Boolean(objEvent.strApiUUID);
              return (
                <TableRow
                  key={objEvent.strEventKey}
                  hover={blnClickable}
                  onClick={blnClickable ? () => setStrOpenApiUUID(objEvent.strApiUUID ?? null) : undefined}
                  sx={{ cursor: blnClickable ? "pointer" : "default" }}
                  data-controlid="audit-trail.timeline.row"
                  data-row-key={objEvent.strEventKey}
                >
                  <TableCell sx={{ fontSize: 13, whiteSpace: "nowrap" }}>{formatAuditDateTime(objEvent.dtEventOn)}</TableCell>
                  {strTab === "security" ? (
                    <TableCell sx={{ fontSize: 13 }}>
                      {objEvent.strUser ?? (objEvent.blnIdentityUnresolved ? t("unresolved_identity", "Unresolved login identity") : "-")}
                    </TableCell>
                  ) : null}
                  <TableCell sx={{ fontSize: 13 }}>{sourceLabel(objEvent.strSource, t)}</TableCell>
                  <TableCell sx={{ fontSize: 13 }}>{objEvent.intSessionID ? `#${objEvent.intSessionID}` : "-"}</TableCell>
                  <TableCell sx={{ fontSize: 13 }}>{objEvent.strMenuName ?? (objEvent.strEntityName && objEvent.strSource === "CRITICAL" ? objEvent.strEntityName : "-")}</TableCell>
                  <TableCell sx={{ fontSize: 13 }}>
                    <Box sx={{ display: "flex", gap: 0.5, alignItems: "center", flexWrap: "wrap" }}>
                      {actionLabel(objEvent.strActionCode, t)}
                      {intGroupSize > 1 ? <Chip size="small" variant="outlined" label={`${intGroupSize} ${t("requests", "requests")}`} /> : null}
                      {objEvent.intDataChangeCount ? (
                        <Chip size="small" color="primary" variant="outlined" label={`${objEvent.intDataChangeCount} ${t("data_changes_short", "data change(s)")}`} />
                      ) : null}
                      {objEvent.blnLockTriggered ? <Chip size="small" color="error" variant="outlined" label={t("account_locked", "Account locked")} /> : null}
                    </Box>
                  </TableCell>
                  <TableCell sx={{ fontSize: 13 }}>{[objEvent.strEmployeeCode, objEvent.strEmployeeName].filter(Boolean).join(" - ") || "-"}</TableCell>
                  <TableCell><OutcomeChip strOutcome={objEvent.strOutcome} t={t} /></TableCell>
                  <TableCell sx={{ fontSize: 13, maxWidth: 360, whiteSpace: "normal" }}>
                    {objEvent.strDescription ?? (objEvent.strEndpoint ? `${objEvent.strMethod ?? ""} ${objEvent.strEndpoint}` : "-")}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Box>
    );
  }

  function renderCriticalTable() {
    return (
      <Table size="small" data-controlid="audit-trail.critical.table">
        <TableHead>
          <TableRow>
            <TableCell sx={{ fontWeight: 700 }}>{t("time", "Time")}</TableCell>
            <TableCell sx={{ fontWeight: 700 }}>{t("user", "User")}</TableCell>
            <TableCell sx={{ fontWeight: 700 }}>{t("entity", "Entity")}</TableCell>
            <TableCell sx={{ fontWeight: 700 }}>{t("action", "Action")}</TableCell>
            <TableCell sx={{ fontWeight: 700 }}>{t("changed_fields", "Changed fields")}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {!objCritical || !objCritical.lstRecords.length ? renderMessageRow(5) : null}
          {(objCritical?.lstRecords ?? []).map((objRow) => (
            <TableRow key={objRow.intID}>
              <TableCell sx={{ fontSize: 13, whiteSpace: "nowrap" }}>{formatAuditDateTime(objRow.dtEventOn)}</TableCell>
              <TableCell sx={{ fontSize: 13 }}>{objRow.strUser ?? "-"}</TableCell>
              <TableCell sx={{ fontSize: 13 }}>{objRow.strEntityName ?? "-"}{objRow.intEntityID ? ` #${objRow.intEntityID}` : ""}</TableCell>
              <TableCell sx={{ fontSize: 13 }}>{actionLabel(objRow.strActionCode, t)}</TableCell>
              <TableCell sx={{ fontSize: 13, whiteSpace: "normal" }}>{objRow.lstChangedFields.map((strField) => humanizeField(strField)).join(", ") || "-"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  }

  return (
    <Box className={styles.page}>
      <MasterBreadcrumbs
        strSection={t("breadcrumb_section", "User Management")}
        strTitle={t("breadcrumb_title", "Audit Trail")}
        lstNotices={[
          strRightsError && !blnCanView && !blnBusy ? { strKey: "rights", strSeverity: "warning", objMessage: strRightsError } : null,
          objTimeline?.intStalePendingCount ? {
            strKey: "pending",
            strSeverity: "warning",
            objMessage: `${objTimeline.intStalePendingCount} ${t("stale_pending", "request(s) have no recorded outcome. They are shown as \"Outcome not recorded\" and need review.")}`
          } : null
        ]}
      />

      {!blnBusy && !blnCanView ? (
        <Box className={styles.emptyState}>
          <Typography sx={{ fontWeight: 800 }}>{t("access_denied", "Audit trail access is not available for your user group.")}</Typography>
        </Box>
      ) : (
        <>
          <Tabs value={strTab} onChange={(_objEvent, strValue: AuditTab) => changeTab(strValue)} sx={{ mb: 1 }} data-controlid="audit-trail.tabs">
            <Tab value="activity" label={t("tab_activity", "User Activity")} data-controlid="audit-trail.tab.activity" />
            <Tab value="changes" label={t("tab_changes", "Data Changes")} data-controlid="audit-trail.tab.changes" />
            <Tab value="security" label={t("tab_security", "Login & Security")} data-controlid="audit-trail.tab.security" />
            <Tab value="critical" label={t("tab_critical", "Critical Events")} data-controlid="audit-trail.tab.critical" />
          </Tabs>

          <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
            <Box
              onKeyDown={onSearchEnter(() => { if (!blnBusy) search(1).catch(() => undefined); })}
              sx={{ display: "grid", gap: 1.5, alignItems: "start", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } }}
            >
              {objUserPicker}
              <TextField className="app-mui-text-field" size="small" type="datetime-local" label={t("from", "From")} value={dicFilters.strFrom} required
                error={Boolean(dicFieldErrors.strFrom)} helperText={dicFieldErrors.strFrom}
                onChange={(objEvent) => { setFilter("strFrom", objEvent.target.value); clearFieldError("strFrom"); }} InputLabelProps={{ shrink: true }} disabled={blnBusy}
                inputProps={{ "data-controlid": "audit-trail.filter.from.input" }} />
              <TextField className="app-mui-text-field" size="small" type="datetime-local" label={t("to", "To")} value={dicFilters.strTo} required
                error={Boolean(dicFieldErrors.strTo)} helperText={dicFieldErrors.strTo}
                onChange={(objEvent) => { setFilter("strTo", objEvent.target.value); clearFieldError("strTo"); }} InputLabelProps={{ shrink: true }} disabled={blnBusy}
                inputProps={{ "data-controlid": "audit-trail.filter.to.input" }} />

              {strTab === "activity" ? (
                <>
                  <Autocomplete size="small" options={lstMenus} value={lstMenus.find((objMenu) => objMenu.intID === dicFilters.intMenuID) ?? null}
                    getOptionLabel={(objMenu) => objMenu.strLabel} isOptionEqualToValue={(objA, objB) => objA.intID === objB.intID}
                    onChange={(_objEvent, objMenu) => setFilter("intMenuID", objMenu ? objMenu.intID : "")} disabled={blnBusy}
                    renderInput={(params) => <TextField {...params} className="app-mui-text-field" size="small" label={t("menu", "Menu / Module")} />} />
                  <TextField select className="app-mui-text-field" size="small" label={t("action", "Action")} value={dicFilters.strActionCode}
                    onChange={(objEvent) => setFilter("strActionCode", objEvent.target.value)} disabled={blnBusy}>
                    <MenuItem value="">{t("all", "All")}</MenuItem>
                    {(dicOptions?.lstActionCodes ?? []).map((strCode) => <MenuItem key={strCode} value={strCode}>{actionLabel(strCode, t)}</MenuItem>)}
                  </TextField>
                  <TextField select className="app-mui-text-field" size="small" label={t("session", "Session")} value={dicFilters.intSessionID}
                    onChange={(objEvent) => setFilter("intSessionID", objEvent.target.value === "" ? "" : Number(objEvent.target.value))}
                    disabled={blnBusy || !objTimeline?.lstSessions?.length}>
                    <MenuItem value="">{t("all", "All")}</MenuItem>
                    {(objTimeline?.lstSessions ?? []).map((objSession) => (
                      <MenuItem key={objSession.intSessionID} value={objSession.intSessionID}>
                        #{objSession.intSessionID} · {formatAuditDateTime(objSession.dtStartedOn)}
                        {objSession.blnStartedBeforeRange ? ` (${t("started_before_range", "started before range")})` : ""}
                      </MenuItem>
                    ))}
                  </TextField>
                </>
              ) : null}

              {strTab === "activity" || strTab === "security" ? (
                <TextField select className="app-mui-text-field" size="small" label={t("outcome", "Outcome")} value={dicFilters.strOutcome}
                  onChange={(objEvent) => setFilter("strOutcome", objEvent.target.value)} disabled={blnBusy}>
                  <MenuItem value="">{t("all", "All")}</MenuItem>
                  <MenuItem value="SUCCESS">{t("outcome_success", "Success")}</MenuItem>
                  <MenuItem value="FAILURE">{t("outcome_failure", "Failed")}</MenuItem>
                  {strTab === "activity" ? <MenuItem value="PENDING">{t("outcome_pending", "Outcome not recorded")}</MenuItem> : null}
                </TextField>
              ) : null}

              {strTab === "changes" ? (
                <>
                  <TextField select className="app-mui-text-field" size="small" label={t("module", "Module")} value={dicFilters.strModule}
                    onChange={(objEvent) => setDicFilters((dicPrevious) => ({ ...dicPrevious, strModule: objEvent.target.value, strSourceTable: "" }))}
                    disabled={blnBusy} inputProps={{ "data-controlid": "audit-trail.filter.module.input" }}>
                    <MenuItem value="">{t("all", "All")}</MenuItem>
                    {lstHistoryModules.map((strModule) => <MenuItem key={strModule} value={strModule}>{t(`module_${strModule}`, strModule)}</MenuItem>)}
                  </TextField>
                  <Autocomplete size="small" options={lstModuleTables}
                    value={lstModuleTables.find((objTable) => objTable.strTable === dicFilters.strSourceTable) ?? null}
                    getOptionLabel={(objTable) => t(`table_${objTable.strTable}`, objTable.strLabel)}
                    groupBy={dicFilters.strModule ? undefined : (objTable) => objTable.strModule}
                    isOptionEqualToValue={(objA, objB) => objA.strTable === objB.strTable}
                    onChange={(_objEvent, objTable) => setFilter("strSourceTable", objTable ? objTable.strTable : "")} disabled={blnBusy}
                    renderInput={(params) => (
                      <TextField {...params} className="app-mui-text-field" size="small" label={t("section", "Section")}
                        inputProps={{ ...params.inputProps, "data-controlid": "audit-trail.filter.section.input" }} />
                    )} />
                  {lstEmployees.length ? (
                    <Autocomplete size="small" options={lstEmployees} value={lstEmployees.find((objEmp) => objEmp.strID === dicFilters.strEmployeeID) ?? null}
                      getOptionLabel={(objEmp) => objEmp.strLabel} isOptionEqualToValue={(objA, objB) => objA.strID === objB.strID}
                      onChange={(_objEvent, objEmp) => setFilter("strEmployeeID", objEmp ? objEmp.strID : "")} disabled={blnBusy}
                      renderInput={(params) => <TextField {...params} className="app-mui-text-field" size="small" label={t("employee", "Employee")} />} />
                  ) : null}
                  <TextField select className="app-mui-text-field" size="small" label={t("action", "Action")} value={dicFilters.strChangeAction}
                    onChange={(objEvent) => setFilter("strChangeAction", objEvent.target.value)} disabled={blnBusy}>
                    <MenuItem value="">{t("all", "All")}</MenuItem>
                    <MenuItem value="UPDATE">{t("action_update", "Updated")}</MenuItem>
                    <MenuItem value="DELETE">{t("action_delete", "Deleted")}</MenuItem>
                  </TextField>
                </>
              ) : null}

              {strTab === "critical" ? (
                <TextField select className="app-mui-text-field" size="small" label={t("entity", "Entity")} value={dicFilters.strEntityName}
                  onChange={(objEvent) => setFilter("strEntityName", objEvent.target.value)} disabled={blnBusy}>
                  <MenuItem value="">{t("all", "All")}</MenuItem>
                  {(dicOptions?.lstCriticalEntities ?? []).map((strEntity) => <MenuItem key={strEntity} value={strEntity}>{strEntity}</MenuItem>)}
                </TextField>
              ) : null}

              <Box sx={{ display: "flex", gap: 1 }}>
                <Button data-controlid="audit-trail.search.button" className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => search(1)} disabled={blnBusy}>
                  {t("search", "Search")}
                </Button>
                <Button data-controlid="audit-trail.clear.button" className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnBusy}>
                  {t("clear", "Clear")}
                </Button>
              </Box>
            </Box>
            <Typography sx={{ fontSize: 12, color: "#64748b", mt: 1 }}>
              {t("times_shown_in", "Times shown in")} {strBrowserTimeZone} · {t("range_limit", "Maximum range")} {dicOptions?.intMaxRangeDays ?? 92} {t("days", "days")}
            </Typography>
          </Box>

          {(objTimeline?.lstCoverageNotes ?? []).map((strNote) => <Alert key={strNote} severity="info" sx={{ my: 1 }}>{strNote}</Alert>)}

          <Box className={styles.tableCard} sx={{ p: "0 !important", borderRadius: "10px !important", boxShadow: "none" }}>
            {blnBusy ? (
              <MasterGridSkeleton strControlId="audit-trail.skeleton" intColumns={7} />
            ) : strTab === "changes" ? (
              <Box sx={{ p: 1.5 }}>
                <AuditHistoryList
                  lstRecords={objChanges?.lstRecords ?? []}
                  t={t}
                  blnShowEmployee
                  strControlId="audit-trail.changes.list"
                  nodeEmpty={(() => {
                    const objMessage = gridMessage(false);
                    return objMessage ? renderMessage(objMessage) : null;
                  })()}
                />
              </Box>
            ) : strTab === "critical" ? (
              renderCriticalTable()
            ) : (
              renderTimelineTable()
            )}
            {objActivePage && !strError ? (
              <AuditPager intPage={intPage} blnHasMore={objActivePage.blnHasMore} blnBusy={blnBusy} onChange={(intNext) => search(intNext)} t={t} strControlId="audit-trail.pager" />
            ) : null}
          </Box>
        </>
      )}

      <ApiEventDialog strApiUUID={strOpenApiUUID} onClose={() => setStrOpenApiUUID(null)} t={t} />
    </Box>
  );
}
