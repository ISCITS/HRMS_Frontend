"use client";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Autocomplete, Box, Button, Chip, MenuItem, TextField, Typography } from "@mui/material";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import { MasterBreadcrumbs, MasterGridSkeleton, onSearchEnter } from "@/components/master/MasterListUi";
import styles from "@/components/master/MasterScreen.module.css";
import DataChangesDialog from "@/features/audit-trail/components/DataChangesDialog";
import { formatAuditDateTime, humanizeField, type AuditTranslate } from "@/features/audit-trail/components/AuditShared";
import { useAuditTrailLabels } from "@/features/audit-trail/hooks/useAuditTrailLabels";
import { auditTrailService, toLocalInputValue, toUtcIso } from "@/features/audit-trail/services/auditTrailService";
import type { AuditTimelineEvent, AuditTimelinePage, AuditTrailFormOptions } from "@/features/audit-trail/types";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";

type FieldErrors = { strUser?: string; strActivity?: string; strFrom?: string; strTo?: string };

type Filters = {
  strFrom: string;
  strTo: string;
  intUserID: number | "";
  /** Menu id, INT_LOGIN_ACTIVITY for login & security events, or "" for every activity. */
  intActivityID: number | "";
  /** VIEW / ADD / EDIT / DELETE / EXPORT, or "" for every action. */
  strActionCode: string;
};

type ActivityOption = { intID: number; strLabel: string };

type GridRow = {
  strKey: string;
  strUser: string;
  nodeActivity: ReactNode;
  strSource: string;
  strUpdatedOn: string;
  strSortActivity: string;
  strSortTime: string;
};

const lstModuleCodes = ["AUDIT_TRAIL"];
const INT_LOGIN_ACTIVITY = -1;
const INT_FETCH_PAGE_SIZE = 1000;
const INT_MAX_FETCH_PAGES = 5;
/** "-- Select --" entry of the User / Activity pickers (maps to no filter). */
const INT_SELECT_NONE = 0;
const lstActionFilterCodes = ["VIEW", "ADD", "EDIT", "DELETE", "EXPORT"];
const dicMethodActions: Record<string, string> = { GET: "VIEW", POST: "ADD", PUT: "EDIT", PATCH: "EDIT", DELETE: "DELETE" };

/** Action of an application request: its recorded action code, else derived from the HTTP method. */
function effectiveAction(objEvent: AuditTimelineEvent): string {
  if (objEvent.strSource !== "API" && objEvent.strSource !== "API_LEGACY") {
    return "";
  }
  return (objEvent.strActionCode ?? "").toUpperCase() || dicMethodActions[(objEvent.strMethod ?? "").toUpperCase()] || "";
}

function createInitialFilters(): Filters {
  const objNow = new Date();
  const objStart = new Date(objNow);
  objStart.setHours(0, 0, 0, 0);
  const objEnd = new Date(objNow.getTime() + 60_000);
  return { strFrom: toLocalInputValue(objStart), strTo: toLocalInputValue(objEnd), intUserID: "", intActivityID: "", strActionCode: "" };
}

function actionLabel(strCode: string | null | undefined, t: AuditTranslate): string {
  if (!strCode) {
    return "";
  }
  const dicLabels: Record<string, string> = {
    VIEW: t("act_view", "Viewed"),
    ADD: t("act_add", "Added"),
    EDIT: t("act_edit", "Saved"),
    DELETE: t("act_delete", "Deleted"),
    EXPORT: t("act_export", "Exported"),
    LOGIN: t("act_login_request", "Login request"),
    LOGOUT: t("act_logout", "Logged out"),
    LOGIN_SUCCESS: t("act_login_success", "Logged in"),
    LOGIN_FAILED: t("act_login_failed", "Login failed"),
    SESSION_START: t("act_session_start", "Session started"),
    SESSION_REVOKED: t("act_session_revoked", "Session ended (no logout recorded)"),
    SESSION_EXPIRED: t("act_session_expired", "Session expired"),
    UPDATE: t("act_update_direct", "Data updated outside the application")
  };
  return dicLabels[strCode.toUpperCase()] ?? humanizeField(strCode.toLowerCase());
}

function sourceLabel(strSource: AuditTimelineEvent["strSource"], t: AuditTranslate): string {
  const dicLabels: Record<string, string> = {
    API: t("src_api", "Application"),
    API_LEGACY: t("src_api_legacy", "Application (earlier log)"),
    LOGIN: t("src_login", "Login"),
    SESSION: t("src_session", "Session"),
    MFA: t("src_mfa", "MFA"),
    CRITICAL: t("src_critical", "Critical event"),
    DATA_CHANGE: t("src_data_change", "Data change")
  };
  return dicLabels[strSource] ?? strSource;
}

/** A successful read that changed nothing (list/detail fetches, option loads). */
function isQuietView(objEvent: AuditTimelineEvent): boolean {
  if (objEvent.strSource !== "API" && objEvent.strSource !== "API_LEGACY") {
    return false;
  }
  if (objEvent.strOutcome !== "SUCCESS" || objEvent.intDataChangeCount) {
    return false;
  }
  const strAction = (objEvent.strActionCode ?? "").toUpperCase();
  return strAction === "VIEW" || (!strAction && (objEvent.strMethod ?? "").toUpperCase() === "GET");
}

/** "Payroll Run" from tblpayroll_run; "File Name" from strFileName; "Document Format" from document-format. */
function readableName(strRaw: string): string {
  return strRaw
    .replace(/^tbl/i, "")
    .replace(/^(int|str|bln|dec|dt|lst|dic|obj)(?=[A-Z])/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((strPart) => strPart.charAt(0).toUpperCase() + strPart.slice(1))
    .join(" ");
}

/** Readable name of a request path without method, version, ids or placeholders. */
function pathName(strEndpoint: string | null | undefined): string {
  return (strEndpoint ?? "")
    .split("?")[0]
    .split("/")
    .filter((strPart) => strPart && !/^(api|v\d+)$/i.test(strPart) && !/[{}]/.test(strPart) && !/^[0-9a-f-]{6,}$/i.test(strPart))
    .map(readableName)
    .join(" ");
}

/** Server message as a title: "Payroll document formats saved successfully." -> "Payroll document formats saved". */
function messageTitle(strMessage: string | null | undefined): string {
  return (strMessage ?? "").trim().replace(/\s+successfully\.?$/i, "").replace(/\.$/, "");
}

/**
 * Row title and description in user terms only (never HTTP methods or URLs):
 * menu + action when the request has a menu, else the server's own message, else a readable path name.
 */
function activityText(objEvent: AuditTimelineEvent, t: AuditTranslate): { strTitle: string; strDescription: string } {
  // A derived (method-based) Added/Saved/Deleted is shown only when data really changed; a POST that only
  // reads data must not look like an add.
  const strDerived = effectiveAction(objEvent);
  const blnTrustDerived = Boolean(objEvent.strActionCode) || strDerived === "VIEW" || Boolean(objEvent.intDataChangeCount);
  const strAction = actionLabel(objEvent.strActionCode || (blnTrustDerived ? strDerived : ""), t);
  if (objEvent.strSource === "CRITICAL") {
    const strEntity = objEvent.strEntityName ? readableName(objEvent.strEntityName) : "";
    const strFields = (objEvent.strDescription ?? "").split(",").map((strKey) => readableName(strKey.trim())).filter(Boolean).join(", ");
    return { strTitle: [strEntity, strAction].filter(Boolean).join(" - ") || "-", strDescription: strFields };
  }
  if (objEvent.strMenuName) {
    return { strTitle: strAction ? `${objEvent.strMenuName} - ${strAction}` : objEvent.strMenuName, strDescription: objEvent.strDescription ?? "" };
  }
  if (objEvent.strSource === "API" || objEvent.strSource === "API_LEGACY") {
    const strFromMessage = messageTitle(objEvent.strDescription);
    if (strFromMessage) {
      return { strTitle: strFromMessage, strDescription: "" };
    }
    const strPath = pathName(objEvent.strEndpoint);
    return { strTitle: [strPath, strAction].filter(Boolean).join(" - ") || "-", strDescription: "" };
  }
  return { strTitle: strAction || "-", strDescription: objEvent.strDescription ?? "" };
}

export default function AuditTrailPage() {
  const { t } = useAuditTrailLabels();
  const { blnLoading: blnRightsLoading, strError: strRightsError, canViewAny } = useModuleActionAccess(lstModuleCodes);
  const blnCanView = canViewAny();

  const [dicFilters, setDicFilters] = useState<Filters>(createInitialFilters);
  const [dicOptions, setDicOptions] = useState<AuditTrailFormOptions | null>(null);
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");
  const [dicFieldErrors, setDicFieldErrors] = useState<FieldErrors>({});
  const [objTimeline, setObjTimeline] = useState<AuditTimelinePage | null>(null);
  /** Action filter as of the last Search (applied to the loaded rows). */
  const [strAppliedAction, setStrAppliedAction] = useState("");
  const [objOpenChanges, setObjOpenChanges] = useState<{ strApiUUID: string; strSubtitle: string } | null>(null);

  useEffect(() => {
    if (blnRightsLoading || !blnCanView) {
      return;
    }
    auditTrailService.getFormOptions().then(setDicOptions).catch((objError) => setStrError(objError instanceof Error ? objError.message : t("load_options_failed", "Unable to load filter options.")));
  }, [blnRightsLoading, blnCanView]);

  const strSelectLabel = t("select_option", "-- Select --");
  const lstUsers = useMemo(
    () => [{ intID: INT_SELECT_NONE, strLabel: strSelectLabel, blnIsActive: true }, ...(dicOptions?.lstUsers ?? [])],
    [dicOptions, strSelectLabel]
  );
  const lstActivities = useMemo<ActivityOption[]>(
    () => [
      { intID: INT_SELECT_NONE, strLabel: strSelectLabel },
      { intID: INT_LOGIN_ACTIVITY, strLabel: t("activity_login", "Login & Logout") },
      ...(dicOptions?.lstMenus ?? []).map((objMenu) => ({ intID: objMenu.intID, strLabel: objMenu.strLabel }))
    ],
    [dicOptions, t, strSelectLabel]
  );

  async function search() {
    const dicErrors: FieldErrors = {};
    if (!dicFilters.intUserID && dicFilters.intActivityID === "") {
      const strMessage = t("user_or_activity_required", "Select a User or an Activity.");
      dicErrors.strUser = strMessage;
      dicErrors.strActivity = strMessage;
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
      // The whole result (up to INT_MAX_FETCH_PAGES server pages) is loaded; the grid pages it like other list screens.
      let objMerged: AuditTimelinePage | null = null;
      for (let intRequestPage = 1; intRequestPage <= INT_MAX_FETCH_PAGES; intRequestPage += 1) {
        const dicQuery = {
          dtFrom: toUtcIso(dicFilters.strFrom),
          dtTo: toUtcIso(dicFilters.strTo),
          intUserID: dicFilters.intUserID,
          intPage: intRequestPage,
          intPageSize: INT_FETCH_PAGE_SIZE
        };
        const objPage: AuditTimelinePage = dicFilters.intActivityID === INT_LOGIN_ACTIVITY
          ? await auditTrailService.getSecurityEvents(dicQuery)
          : await auditTrailService.getActivity({ ...dicQuery, intMenuID: dicFilters.intActivityID });
        objMerged = objMerged ? { ...objPage, lstEvents: [...objMerged.lstEvents, ...objPage.lstEvents] } : objPage;
        if (!objPage.blnHasMore) {
          break;
        }
      }
      setObjTimeline(objMerged);
      setStrAppliedAction(dicFilters.intActivityID === INT_LOGIN_ACTIVITY ? "" : dicFilters.strActionCode);
    } catch (objError) {
      setObjTimeline(null);
      setStrError(objError instanceof Error ? objError.message : t("load_failed", "Unable to load the audit trail."));
    } finally {
      setBlnLoading(false);
    }
  }

  function clearFilters() {
    setDicFilters(createInitialFilters());
    setObjTimeline(null);
    setDicFieldErrors({});
    setStrError("");
  }

  function clearSelectionErrors() {
    setDicFieldErrors((dicPrevious) => ({ ...dicPrevious, strUser: undefined, strActivity: undefined }));
  }

  // Requests sharing a correlation id are one user action: show one row per group - the request that
  // changed data (so its View Changes button is not hidden behind a later reload), else the newest.
  const lstRows = useMemo<GridRow[]>(() => {
    const dicGroupSizes: Record<string, number> = {};
    const dicRepresentative: Record<string, AuditTimelineEvent> = {};
    const lstEvents = objTimeline?.lstEvents ?? [];
    lstEvents.forEach((objEvent) => {
      const strGroup = objEvent.strCorrelationID;
      if (!strGroup) {
        return;
      }
      dicGroupSizes[strGroup] = (dicGroupSizes[strGroup] ?? 0) + 1;
      const objCurrent = dicRepresentative[strGroup];
      if (!objCurrent || (!objCurrent.intDataChangeCount && objEvent.intDataChangeCount)) {
        dicRepresentative[strGroup] = objEvent;
      }
    });
    // Readable story (newest first): background reads outside any menu are hidden, and back-to-back
    // views of the same menu by the same user become one row. Saves, logins and failures stay separate.
    const lstGroups: { objEvent: AuditTimelineEvent; intGroupSize: number; blnViewGroup: boolean }[] = [];
    lstEvents
      .filter((objEvent) => !objEvent.strCorrelationID || dicRepresentative[objEvent.strCorrelationID] === objEvent)
      .filter((objEvent) => !strAppliedAction || effectiveAction(objEvent) === strAppliedAction)
      .forEach((objEvent) => {
        const intRequests = objEvent.strCorrelationID ? dicGroupSizes[objEvent.strCorrelationID] : 1;
        if (!isQuietView(objEvent)) {
          lstGroups.push({ objEvent, intGroupSize: intRequests, blnViewGroup: false });
          return;
        }
        if (!objEvent.intMenuID) {
          return;
        }
        const objLast = lstGroups[lstGroups.length - 1];
        if (objLast && objLast.blnViewGroup && objLast.objEvent.intMenuID === objEvent.intMenuID && objLast.objEvent.intUserID === objEvent.intUserID) {
          objLast.intGroupSize += intRequests;
          return;
        }
        lstGroups.push({ objEvent, intGroupSize: intRequests, blnViewGroup: true });
      });
    return lstGroups
      .map(({ objEvent, intGroupSize }) => {
        const { strTitle, strDescription: strEventText } = activityText(objEvent, t);
        const strUser = objEvent.strUser ?? (objEvent.blnIdentityUnresolved ? t("unresolved_identity", "Unknown login") : "-");
        const strUpdatedOn = formatAuditDateTime(objEvent.dtEventOn);
        const strEmployee = [objEvent.strEmployeeCode, objEvent.strEmployeeName].filter(Boolean).join(" - ");
        const strDescription = [strEmployee, strEventText].filter(Boolean).join(" · ");
        const blnHasChanges = Boolean(objEvent.strApiUUID && objEvent.intDataChangeCount);
        return {
          strKey: objEvent.strEventKey,
          strUser,
          strSource: sourceLabel(objEvent.strSource, t),
          strUpdatedOn,
          strSortActivity: strTitle,
          strSortTime: objEvent.dtEventOn,
          nodeActivity: (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 0.25, py: 0.25 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                <Typography component="span" sx={{ fontSize: 13, fontWeight: 700, color: "#1e293b" }}>{strTitle}</Typography>
                {objEvent.strOutcome === "FAILURE" ? <Chip size="small" color="error" variant="outlined" label={t("outcome_failure", "Failed")} /> : null}
                {objEvent.strOutcome === "PENDING" ? <Chip size="small" color="warning" variant="outlined" label={t("outcome_pending", "Outcome not recorded")} /> : null}
                {objEvent.blnLockTriggered ? <Chip size="small" color="error" variant="outlined" label={t("account_locked", "Account locked")} /> : null}
                {intGroupSize > 1 ? <Chip size="small" variant="outlined" label={`${intGroupSize} ${t("requests", "requests")}`} /> : null}
              </Box>
              {strDescription ? <Typography component="span" sx={{ fontSize: 12, color: "#64748b" }}>{strDescription}</Typography> : null}
              {blnHasChanges ? (
                <Box>
                  <Button
                    size="small"
                    variant="text"
                    startIcon={<VisibilityOutlinedIcon sx={{ fontSize: "16px !important" }} />}
                    data-controlid={`audit-trail.grid.view-changes.${objEvent.strEventKey}`}
                    onClick={(objClick) => {
                      objClick.stopPropagation();
                      setObjOpenChanges({ strApiUUID: objEvent.strApiUUID as string, strSubtitle: [strTitle, strUser, strUpdatedOn].join(" · ") });
                    }}
                    sx={{ p: 0, minWidth: 0, fontSize: 12, fontWeight: 600, textTransform: "none" }}
                  >
                    {t("view_changes", "View Changes")} ({objEvent.intDataChangeCount})
                  </Button>
                </Box>
              ) : null}
            </Box>
          )
        };
      });
  }, [objTimeline, strAppliedAction, t]);

  const lstColumns: CommonTableColumn<GridRow>[] = [
    { field: "strUser", headerName: t("user", "User"), width: 200 },
    { field: "nodeActivity", headerName: t("activity_description", "Activity / Description"), filterable: false, exportable: false, sortAccessor: (objRow) => objRow.strSortActivity },
    { field: "strSource", headerName: t("source", "Source"), width: 160 },
    { field: "strUpdatedOn", headerName: t("last_updated_on", "Last Updated On"), width: 180, sortAccessor: (objRow) => objRow.strSortTime }
  ];

  const blnBusy = blnLoading || blnRightsLoading;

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
            objMessage: `${objTimeline.intStalePendingCount} ${t("stale_pending", "request(s) have no recorded outcome and need review.")}`
          } : null
        ]}
      />

      {!blnBusy && !blnCanView ? (
        <Box className={styles.emptyState}>
          <Typography sx={{ fontWeight: 800 }}>{t("access_denied", "Audit trail access is not available for your user group.")}</Typography>
        </Box>
      ) : (
        <>
          <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
            <Box
              onKeyDown={onSearchEnter(() => { if (!blnBusy) search().catch(() => undefined); })}
              sx={{
                display: "grid",
                gap: 1.5,
                alignItems: "start",
                gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1.2fr) minmax(0, 0.8fr) auto" }
              }}
            >
              <TextField className="app-mui-text-field" size="small" type="datetime-local" label={t("from", "From")} value={dicFilters.strFrom} required
                error={Boolean(dicFieldErrors.strFrom)} helperText={dicFieldErrors.strFrom}
                onChange={(objEvent) => { setDicFilters((dicPrevious) => ({ ...dicPrevious, strFrom: objEvent.target.value })); setDicFieldErrors((dicPrevious) => ({ ...dicPrevious, strFrom: undefined })); }}
                InputLabelProps={{ shrink: true }} disabled={blnBusy} inputProps={{ "data-controlid": "audit-trail.filter.from.input" }} />
              <TextField className="app-mui-text-field" size="small" type="datetime-local" label={t("to", "To")} value={dicFilters.strTo} required
                error={Boolean(dicFieldErrors.strTo)} helperText={dicFieldErrors.strTo}
                onChange={(objEvent) => { setDicFilters((dicPrevious) => ({ ...dicPrevious, strTo: objEvent.target.value })); setDicFieldErrors((dicPrevious) => ({ ...dicPrevious, strTo: undefined })); }}
                InputLabelProps={{ shrink: true }} disabled={blnBusy} inputProps={{ "data-controlid": "audit-trail.filter.to.input" }} />
              <Autocomplete
                size="small"
                options={lstUsers}
                value={lstUsers.find((objUser) => objUser.intID === (dicFilters.intUserID || INT_SELECT_NONE)) ?? lstUsers[0]}
                getOptionLabel={(objUser) => `${objUser.strLabel}${objUser.blnIsActive ? "" : ` (${t("inactive", "inactive")})`}`}
                disableClearable
                isOptionEqualToValue={(objA, objB) => objA.intID === objB.intID}
                onChange={(_objEvent, objUser) => { setDicFilters((dicPrevious) => ({ ...dicPrevious, intUserID: objUser && objUser.intID !== INT_SELECT_NONE ? objUser.intID : "" })); clearSelectionErrors(); }}
                disabled={blnBusy}
                renderInput={(params) => (
                  <TextField {...params} className="app-mui-text-field" size="small" label={t("user", "User")}
                    error={Boolean(dicFieldErrors.strUser)} helperText={dicFieldErrors.strUser}
                    inputProps={{ ...params.inputProps, "data-controlid": "audit-trail.filter.user.input" }} />
                )}
              />
              <Autocomplete
                size="small"
                options={lstActivities}
                value={lstActivities.find((objActivity) => objActivity.intID === (dicFilters.intActivityID === "" ? INT_SELECT_NONE : dicFilters.intActivityID)) ?? lstActivities[0]}
                getOptionLabel={(objActivity) => objActivity.strLabel}
                disableClearable
                isOptionEqualToValue={(objA, objB) => objA.intID === objB.intID}
                onChange={(_objEvent, objActivity) => { setDicFilters((dicPrevious) => ({ ...dicPrevious, intActivityID: objActivity && objActivity.intID !== INT_SELECT_NONE ? objActivity.intID : "" })); clearSelectionErrors(); }}
                disabled={blnBusy}
                renderInput={(params) => (
                  <TextField {...params} className="app-mui-text-field" size="small" label={t("activity_menu", "Activity (Menu / Module)")}
                    error={Boolean(dicFieldErrors.strActivity)} helperText={dicFieldErrors.strActivity}
                    inputProps={{ ...params.inputProps, "data-controlid": "audit-trail.filter.activity.input" }} />
                )}
              />
              <TextField select className="app-mui-text-field" size="small" label={t("action", "Action")} value={dicFilters.strActionCode}
                onChange={(objEvent) => setDicFilters((dicPrevious) => ({ ...dicPrevious, strActionCode: objEvent.target.value }))}
                disabled={blnBusy || dicFilters.intActivityID === INT_LOGIN_ACTIVITY} InputLabelProps={{ shrink: true }}
                SelectProps={{ displayEmpty: true }} inputProps={{ "data-controlid": "audit-trail.filter.action.input" }}>
                <MenuItem value="">{strSelectLabel}</MenuItem>
                {lstActionFilterCodes.map((strCode) => <MenuItem key={strCode} value={strCode}>{actionLabel(strCode, t)}</MenuItem>)}
              </TextField>
              <Box sx={{ display: "flex", gap: 1 }}>
                <Button data-controlid="audit-trail.search.button" className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => search()} disabled={blnBusy}>
                  {t("search", "Search")}
                </Button>
                <Button data-controlid="audit-trail.clear.button" className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnBusy}>
                  {t("clear", "Clear")}
                </Button>
              </Box>
            </Box>
          </Box>

          <Box className={styles.tableCard} sx={{ p: "0 !important", borderRadius: "10px !important", boxShadow: "none" }}>
            {blnBusy ? (
              <MasterGridSkeleton strControlId="audit-trail.skeleton" intColumns={4} />
            ) : (
              <CommonTable
                columns={lstColumns}
                rows={lstRows}
                rowIdField="strKey"
                minTableWidth={0}
                wrapColumnHeaders={false}
                defaultPageSize={50}
                pageSizeOptions={[10, 20, 50, 100]}
                exportFileName="audit-trail"
                showExportOptions
                testIdPrefix="audit-trail.grid"
                showPaginationSummary
                hideRowClickHint
                emptyMessage={strError || (objTimeline ? t("no_events", "No activity found for the selected filters.") : t("search_prompt", "Select a User or an Activity, then Search."))}
                toolbarLeft={objTimeline?.blnHasMore ? (
                  <Typography data-controlid="audit-trail.grid.truncated" sx={{ fontSize: 13, color: "#b45309" }}>
                    {t("result_truncated", "Showing the latest 5,000 entries. Narrow the date range to see older activity.")}
                  </Typography>
                ) : undefined}
                getRowSx={() => ({ backgroundColor: "#fff", "&.MuiTableRow-hover:hover": { backgroundColor: "#f3f8ff" } })}
              />
            )}
          </Box>
        </>
      )}

      <DataChangesDialog
        strApiUUID={objOpenChanges?.strApiUUID ?? null}
        strSubtitle={objOpenChanges?.strSubtitle}
        onClose={() => setObjOpenChanges(null)}
        t={t}
      />
    </Box>
  );
}
