"use client";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, Grid, Link, MenuItem, Paper,
  TextField, Typography,
} from "@mui/material";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

import LookupChip, { actionLabel, lookupLabel } from "@/features/attendance-regularization/components/LookupChip";
import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import ListFiltersChangedNotice from "@/Common/components/ListFiltersChangedNotice";
import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import { onSearchEnter, dicMasterNameLinkSx, dicMasterRowSx, MasterBreadcrumbs, MasterGridSkeleton } from "@/components/master/MasterListUi";
import BlockingLoader from "@/components/shared/BlockingLoader";
import styles from "@/components/master/MasterScreen.module.css";
import { attendanceRegularizationService } from "@/features/attendance-regularization/services/attendanceRegularizationService";
import type {
  DateContext, RegularizationDetail, RegularizationFormValues, RegularizationLookups, RegularizationRequest,
} from "@/features/attendance-regularization/types/AttendanceRegularizationTypes";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { authHelpers } from "@/lib/auth";

const strStatusDomain = "ATTENDANCE_REGULARIZATION_STATUS";
const strTypeDomain = "ATTENDANCE_REGULARIZATION_REQUEST_TYPE";
const strActionDomain = "ATTENDANCE_REGULARIZATION_ACTION";
const strAttendanceStatusDomain = "ATTENDANCE_STATUS";
const strDefaultStatus = "PENDING_APPROVAL";
const setHiddenRequestTypeCodes = new Set(["MISSING_IN", "OTHER"]);
const setAutoCalculatedRequestTypeCodes = new Set(["MISSING_OUT", "MISSING_BOTH"]);

function formatInputTime(strValue?: string | null) {
  if (!strValue) return "";
  const objDate = new Date(strValue);
  if (!Number.isNaN(objDate.getTime())) {
    return `${String(objDate.getHours()).padStart(2, "0")}:${String(objDate.getMinutes()).padStart(2, "0")}`;
  }
  return strValue.slice(0, 5);
}

// Mirrors formatTime in AttendanceRegularizationPage.tsx (HH:MM, no seconds) — duplicated locally
// since the helper isn't exported from that file and this page has no shared hooks layer to host it.
function formatTime(strValue?: string | null) {
  if (!strValue) return "—";
  const objDate = new Date(strValue);
  if (!Number.isNaN(objDate.getTime())) {
    return objDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return strValue.slice(0, 5);
}

// Mirrors formatDateTime in AttendanceRegularizationPage.tsx — strips seconds from the timeline
// timestamp so both approval-detail dialogs render dates/times consistently.
function formatDateTime(strValue?: string | null) {
  if (!strValue) return "—";
  const objDate = new Date(strValue);
  return Number.isNaN(objDate.getTime())
    ? strValue.slice(0, 5)
    : objDate.toLocaleString([], { year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function getContextFirstIn(objContext?: DateContext | null) {
  return objContext?.objAttendanceDay.strFirstIn ?? objContext?.objAttendanceDay.tmFirstIn ?? null;
}

function parseTimeToMinutes(strValue?: string | null) {
  if (!strValue) return null;
  const [strHours, strMinutes] = strValue.slice(0, 5).split(":");
  const intHours = Number(strHours);
  const intMinutes = Number(strMinutes);
  if (!Number.isInteger(intHours) || !Number.isInteger(intMinutes) || intHours < 0 || intHours > 23 || intMinutes < 0 || intMinutes > 59) return null;
  return intHours * 60 + intMinutes;
}

function calculateWorkedHours(strFirstIn?: string | null, strLastOut?: string | null) {
  const intFirstInMinutes = parseTimeToMinutes(strFirstIn);
  const intLastOutMinutes = parseTimeToMinutes(strLastOut);
  if (intFirstInMinutes === null || intLastOutMinutes === null || intLastOutMinutes <= intFirstInMinutes) return null;
  return Math.round(((intLastOutMinutes - intFirstInMinutes) / 60) * 100) / 100;
}

function deriveProposedStatus(decWorkedHours?: number | null) {
  const decHours = Number(decWorkedHours ?? 0);
  if (decHours >= 8) return "present";
  if (decHours >= 4) return "half_day";
  return "absent";
}

function emptyOnBehalfForm(): RegularizationFormValues & { intEmployeeID: number | null; strOnBehalfReason: string } {
  return {
    intEmployeeID: null, strOnBehalfReason: "", dtWorkDate: "", strRequestTypeCode: "",
    strProposedStatus: "", tmProposedFirstIn: "", tmProposedLastOut: "",
    decProposedWorkedHours: null, blnProposedIsPaid: null, strProposedRemark: "", strEmployeeReason: "",
  };
}

export default function RegularizationRequestsPage({ blnEssManagerMode = false }: { blnEssManagerMode?: boolean }) {
  const objSearchParams = useSearchParams();
  const { t, intLanguageID } = useModuleLabels("attendance_regularization_requests");
  const { blnLoading: blnRightsLoading, canViewAny, canDoAny } = useModuleActionAccess([
    blnEssManagerMode ? "ESS_ATTENDANCE_REGULARIZATION_APPROVALS" : "ATTENDANCE_REGULARIZATION_REQUESTS",
  ]);
  const [objLookups, setObjLookups] = useState<RegularizationLookups>({});
  const [lstRequests, setLstRequests] = useState<RegularizationRequest[]>([]);
  const [objDetail, setObjDetail] = useState<RegularizationDetail | null>(null);
  // Default to Pending Approval so HR doesn't land on employee Drafts by default; "All" (including
  // Draft, for authorized HR reviewing on-behalf drafts) is still selectable from the dropdown.
  // The filter controls edit these drafts; the list only reloads from objAppliedFilters (set on Search).
  const [strStatus, setStrStatus] = useState(strDefaultStatus);
  const [strFromDate, setStrFromDate] = useState("");
  const [strToDate, setStrToDate] = useState("");
  const [objAppliedFilters, setObjAppliedFilters] = useState({ strStatus: strDefaultStatus, strFromDate: "", strToDate: "" });
  // The list is only fetched once the user clicks Search; opening the screen just loads lookups.
  const [blnHasSearched, setBlnHasSearched] = useState(false);
  const [blnLoading, setBlnLoading] = useState(true);
  const [blnWorking, setBlnWorking] = useState(false);
  const [strError, setStrError] = useState("");
  const [objAction, setObjAction] = useState<{ strAction: "approve" | "reject" | "send-back"; objRequest: RegularizationDetail } | null>(null);
  const [strRemarks, setStrRemarks] = useState("");
  const [blnOnBehalfOpen, setBlnOnBehalfOpen] = useState(false);
  const [lstOnBehalfEmployees, setLstOnBehalfEmployees] = useState<{ intID: number; strLabel: string }[]>([]);
  const [objOnBehalf, setObjOnBehalf] = useState<RegularizationFormValues & { intEmployeeID: number | null; strOnBehalfReason: string }>(emptyOnBehalfForm);
  const [objOnBehalfContext, setObjOnBehalfContext] = useState<DateContext | null>(null);

  const loadData = useCallback(async () => {
    setBlnLoading(true); setStrError("");
    const objListFilters = {
      intPage: 1,
      intPageSize: 100,
      strStatus: objAppliedFilters.strStatus || undefined,
      strFromDate: objAppliedFilters.strFromDate || undefined,
      strToDate: objAppliedFilters.strToDate || undefined,
    };
    try {
      const [objLookupResult, objListResult] = await Promise.all([
        blnEssManagerMode
          ? attendanceRegularizationService.getManagerLookups(intLanguageID || authHelpers.getLanguageID() || undefined)
          : attendanceRegularizationService.getHrLookups(intLanguageID || authHelpers.getLanguageID() || undefined),
        !blnHasSearched
          ? Promise.resolve(null)
          : blnEssManagerMode
            ? attendanceRegularizationService.listManagerRequests(objListFilters)
            : attendanceRegularizationService.listHrRequests(objListFilters),
      ]);
      setObjLookups(objLookupResult); if (objListResult) setLstRequests(objListResult.lstItems);
    } catch (objError) { setStrError(objError instanceof Error ? objError.message : t("load_failed", "Unable to load requests.")); }
    finally { setBlnLoading(false); }
  }, [blnEssManagerMode, blnHasSearched, intLanguageID, objAppliedFilters, t]);

  useEffect(() => { void loadData(); }, [loadData]);
  useEffect(() => {
    const intRequestID = Number(objSearchParams.get("request") ?? 0);
    if (intRequestID > 0) void openDetail(intRequestID);
    if (objSearchParams.get("onBehalf") === "1") {
      setObjOnBehalf((objValue) => ({
        ...objValue,
        intEmployeeID: Number(objSearchParams.get("employee") ?? 0) || null,
        dtWorkDate: objSearchParams.get("date") ?? "",
      }));
      setBlnOnBehalfOpen(true);
    }
  // Query parameters are consumed once when entering from the exception queue.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const lstStatuses = objLookups[strStatusDomain] ?? [];
  const lstAllTypes = useMemo(() => objLookups[strTypeDomain] ?? [], [objLookups]);
  const lstTypes = useMemo(() => lstAllTypes.filter((objOption) => !setHiddenRequestTypeCodes.has(objOption.strValueCode)), [lstAllTypes]);
  const lstActions = objLookups[strActionDomain] ?? [];
  const lstAttendanceStatuses = objLookups[strAttendanceStatusDomain] ?? objLookups["ATTENDANCE_DAY_STATUS"] ?? [];
  const blnCanApprove = blnEssManagerMode || canDoAny("ATT_REG_REQUEST_APPROVE");
  const blnCanReject = blnEssManagerMode || canDoAny("ATT_REG_REQUEST_REJECT");
  const blnCanSendBack = blnEssManagerMode || canDoAny("ATT_REG_REQUEST_SEND_BACK");
  const blnOnBehalfNeedsTimes = ["MISSING_IN", "MISSING_OUT", "MISSING_BOTH"].includes(objOnBehalf.strRequestTypeCode) || ["present", "half_day", "on_duty"].includes(objOnBehalf.strProposedStatus);
  const blnOnBehalfMissingOutOnly = objOnBehalf.strRequestTypeCode === "MISSING_OUT";
  const blnOnBehalfAutoCalculated = setAutoCalculatedRequestTypeCodes.has(objOnBehalf.strRequestTypeCode);

  // Employee picker for Create on Behalf: loaded once, the first time the dialog opens.
  useEffect(() => {
    if (!blnOnBehalfOpen || blnEssManagerMode || lstOnBehalfEmployees.length > 0) return;
    let blnMounted = true;
    attendanceRegularizationService.listOnBehalfEmployees()
      .then((lstEmployees) => {
        if (!blnMounted) return;
        setLstOnBehalfEmployees((lstEmployees ?? []).map((objEmployee) => ({
          intID: objEmployee.intEmployeeID,
          strLabel: [objEmployee.strEmployeeCode, objEmployee.strEmployeeName].filter(Boolean).join(" - "),
        })));
      })
      .catch(() => { if (blnMounted) setLstOnBehalfEmployees([]); });
    return () => { blnMounted = false; };
  }, [blnEssManagerMode, blnOnBehalfOpen, lstOnBehalfEmployees.length]);

  useEffect(() => {
    if (!blnOnBehalfOpen || blnEssManagerMode || !objOnBehalf.intEmployeeID || !objOnBehalf.dtWorkDate) {
      setObjOnBehalfContext(null);
      return;
    }
    let blnMounted = true;
    attendanceRegularizationService.getHrContext(objOnBehalf.intEmployeeID, objOnBehalf.dtWorkDate)
      .then((objContext) => { if (blnMounted) setObjOnBehalfContext(objContext); })
      .catch(() => { if (blnMounted) setObjOnBehalfContext(null); });
    return () => { blnMounted = false; };
  }, [blnEssManagerMode, blnOnBehalfOpen, objOnBehalf.dtWorkDate, objOnBehalf.intEmployeeID]);

  useEffect(() => {
    if (objOnBehalf.strRequestTypeCode !== "MISSING_OUT") return;
    const strFirstIn =
      formatInputTime(objOnBehalfContext?.lstPunches.find((objPunch) => objPunch.strDirection.toLowerCase() === "in")?.dtPunchAt) ||
      formatInputTime(getContextFirstIn(objOnBehalfContext));
    if (!strFirstIn) return;
    setObjOnBehalf((objValue) => (
      objValue.tmProposedFirstIn === strFirstIn ? objValue : { ...objValue, tmProposedFirstIn: strFirstIn }
    ));
  }, [objOnBehalf.strRequestTypeCode, objOnBehalfContext]);

  useEffect(() => {
    if (!blnOnBehalfAutoCalculated) return;
    const decWorkedHours = calculateWorkedHours(objOnBehalf.tmProposedFirstIn, objOnBehalf.tmProposedLastOut);
    const strProposedStatus = deriveProposedStatus(decWorkedHours);
    setObjOnBehalf((objValue) => (
      objValue.decProposedWorkedHours === decWorkedHours && objValue.strProposedStatus === strProposedStatus
        ? objValue
        : { ...objValue, decProposedWorkedHours: decWorkedHours, strProposedStatus }
    ));
  }, [blnOnBehalfAutoCalculated, objOnBehalf.tmProposedFirstIn, objOnBehalf.tmProposedLastOut]);

  async function openDetail(intRequestID: number) {
    setBlnWorking(true);
    try {
      setObjDetail(
        blnEssManagerMode
          ? await attendanceRegularizationService.getManagerDetail(intRequestID)
          : await attendanceRegularizationService.getHrDetail(intRequestID)
      );
    }
    catch (objError) { setStrError(objError instanceof Error ? objError.message : t("detail_failed", "Unable to load request.")); }
    finally { setBlnWorking(false); }
  }

  async function confirmAction() {
    if (!objAction) return;
    if (objAction.strAction !== "approve" && !strRemarks.trim()) return;
    setBlnWorking(true);
    try {
      if (blnEssManagerMode) {
        await attendanceRegularizationService.actionManagerRequest(objAction.objRequest.intID, objAction.strAction, objAction.objRequest.intRowVersion, strRemarks.trim() || undefined);
      } else {
        await attendanceRegularizationService.actionRequest(objAction.objRequest.intID, objAction.strAction, objAction.objRequest.intRowVersion, strRemarks.trim() || undefined);
      }
      setObjAction(null); setObjDetail(null); setStrRemarks(""); await loadData();
    } catch (objError) { setStrError(objError instanceof Error ? objError.message : t("action_failed", "Unable to complete approval action.")); }
    finally { setBlnWorking(false); }
  }

  async function createOnBehalf() {
    if (!objOnBehalf.intEmployeeID || !objOnBehalf.strOnBehalfReason.trim() || !objOnBehalf.strEmployeeReason.trim()) return;
    setBlnWorking(true);
    try {
      await attendanceRegularizationService.createOnBehalf({ ...objOnBehalf, intEmployeeID: objOnBehalf.intEmployeeID });
      setBlnOnBehalfOpen(false); await loadData();
    } catch (objError) { setStrError(objError instanceof Error ? objError.message : t("create_failed", "Unable to create request.")); }
    finally { setBlnWorking(false); }
  }

  // A new applied object always changes loadData, so Search reloads even with unchanged filters.
  function applySearch(strNextStatus = strStatus, strNextFromDate = strFromDate, strNextToDate = strToDate) {
    setStrStatus(strNextStatus);
    setStrFromDate(strNextFromDate);
    setStrToDate(strNextToDate);
    setBlnHasSearched(true);
    setObjAppliedFilters({ strStatus: strNextStatus, strFromDate: strNextFromDate, strToDate: strNextToDate });
  }

  function clearFilters() {
    applySearch(strDefaultStatus, "", "");
  }

  if (blnRightsLoading) return <Box className={styles.page}><MasterBreadcrumbs strSection={t("breadcrumb_attendance", "Attendance")} strTitle={blnEssManagerMode ? t("breadcrumb_regularization_approvals", "Regularization Approvals") : t("breadcrumb_regularization_requests", "Regularization Requests")} /><MasterGridSkeleton strControlId="regularization-requests.list.skeleton" intColumns={5} /></Box>;
  if (!canViewAny()) return <Alert severity="warning">{t("access_denied", "Regularization Requests access is not available.")}</Alert>;
  const blnCanCreateOnBehalf = !blnEssManagerMode && canDoAny("ATT_REG_REQUEST_CREATE_ON_BEHALF");
  const lstTableRows = lstRequests.map((objRequest) => ({
    id: objRequest.intID,
    requestNumberText: objRequest.strRequestNumber ?? "",
    requestNumber: (
      <Link
        component="button"
        type="button"
        underline="none"
        className="app-master-first-column-link"
        data-control-id={`regularization-requests.${objRequest.intID}.request.button`}
        onClick={(objEvent) => {
          if (window.getSelection()?.toString()) { objEvent.stopPropagation(); return; }
          void openDetail(objRequest.intID);
        }}
        sx={dicMasterNameLinkSx}
      >
        {objRequest.strRequestNumber}
      </Link>
    ),
    employee: objRequest.strEmployeeName ?? objRequest.strEmployeeCode,
    workDate: objRequest.dtWorkDate,
    type: lookupLabel(lstTypes, objRequest.strRequestTypeCode, t("unavailable", "Unavailable")),
    statusText: lookupLabel(lstStatuses, objRequest.strRequestStatus, objRequest.strRequestStatus),
    requestStatus: (
      <LookupChip lstOptions={lstStatuses} strCode={objRequest.strRequestStatus} strFallback={t("unavailable", "Unavailable")} blnHideIcon />
    ),
  }));
  const lstTableColumns: CommonTableColumn<(typeof lstTableRows)[number]>[] = [
    { field: "requestNumber", headerName: t("request_number", "Request"), width: 140, sortAccessor: (row) => row.requestNumberText },
    { field: "employee", headerName: t("employee", "Employee"), width: 180 },
    { field: "workDate", headerName: t("work_date", "Work Date"), width: 130 },
    { field: "type", headerName: t("type", "Type"), width: 170 },
    { field: "requestStatus", headerName: t("status", "Status"), filterable: false, width: 150, sortAccessor: (row) => row.statusText },
  ];
  return (
    <Box className={styles.page} sx={{ position: "relative", "& .MuiAlert-root": { borderRadius: "9px" } }}>
      <BlockingLoader blnOpen={blnWorking} strLabel={t("working", "Please wait...")} />
      <MasterBreadcrumbs strSection={t("breadcrumb_attendance", "Attendance")} strTitle={blnEssManagerMode ? t("breadcrumb_regularization_approvals", "Regularization Approvals") : t("breadcrumb_regularization_requests", "Regularization Requests")} />
      {strError ? <Alert severity="error">{strError}</Alert> : null}
      <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
        <Box className={styles.searchRow} onKeyDown={onSearchEnter(() => applySearch())} sx={{ alignItems: "center", "&&": { gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", md: "minmax(170px,.6fr) minmax(170px,.6fr) minmax(200px,.8fr) auto auto 1fr" } }, "& .MuiButton-root": { alignSelf: "center" } }}>
          <TextField className="app-mui-text-field" data-control-id="regularization-requests.from-date.input" type="date" label={t("from_date", "From Date")} value={strFromDate} onChange={(objEvent) => setStrFromDate(objEvent.target.value)} InputLabelProps={{ shrink: true }} size="small" fullWidth />
          <TextField className="app-mui-text-field" data-control-id="regularization-requests.to-date.input" type="date" label={t("to_date", "To Date")} value={strToDate} onChange={(objEvent) => setStrToDate(objEvent.target.value)} InputLabelProps={{ shrink: true }} size="small" fullWidth />
          <TextField className="app-mui-text-field" data-control-id="regularization-requests.status.select" select label={t("status", "Status")} value={strStatus} onChange={(objEvent) => setStrStatus(objEvent.target.value)} size="small" fullWidth SelectProps={{ displayEmpty: true, renderValue: (objValue) => objValue ? lookupLabel(lstStatuses, String(objValue), String(objValue)) : t("all", "All") }} InputLabelProps={{ shrink: true }}><MenuItem value="">{t("all", "All")}</MenuItem>{lstStatuses.map((objOption) => <MenuItem key={objOption.strValueCode} value={objOption.strValueCode}>{objOption.strDisplayName}</MenuItem>)}</TextField>
          <Box className={styles.searchActions}><Button data-control-id="regularization-requests.search.button" className={styles.primaryButton} size="small" startIcon={<SearchRoundedIcon />} onClick={() => applySearch()}>{t("search", "Search")}</Button></Box>
          <Box className={styles.searchActions}><Button data-control-id="regularization-requests.clear.button" className={styles.secondaryButton} size="small" startIcon={<ClearRoundedIcon />} onClick={clearFilters}>{t("clear", "Clear")}</Button></Box>
        </Box>
      </Box>
      <Box className={styles.tableCard} sx={{ position: "relative", p: "0 !important", borderRadius: "10px !important", boxShadow: "none" }}>
        {blnLoading ? <MasterGridSkeleton strControlId="regularization-requests.list.skeleton" intColumns={5} /> : (
          <CommonTable toolbarNotice={<ListFiltersChangedNotice blnInline objDraft={{ strStatus, strFromDate, strToDate }} objApplied={objAppliedFilters} blnHasResult={blnHasSearched} strControlId="regularization-requests.list.filters-changed.notice" />}
            columns={lstTableColumns}
            rows={lstTableRows}
            rowIdField="id"
            defaultPageSize={50}
            pageSizeOptions={[25, 50, 100]}
            showPaginationSummary
            hideRowClickHint
            minTableWidth={850}
            emptyMessage={t("empty", "No requests found.")}
            searchPromptMessage={blnHasSearched ? undefined : t("search_prompt", "Select filters and click Search to view requests.")}
            toolbarLeft={blnCanCreateOnBehalf ? <Button data-control-id="regularization-requests.on-behalf.button" className={styles.primaryButton} startIcon={<AddRoundedIcon />} onClick={() => setBlnOnBehalfOpen(true)}>{t("create_on_behalf", "Create on Behalf")}</Button> : undefined}
            testIdPrefix="regularization-requests.list"
            onRowClick={(objRow) => void openDetail(Number(objRow.id))}
            getRowSx={() => dicMasterRowSx}
            sx={{ p: 0, boxShadow: "none", background: "transparent" }}
          />
        )}
      </Box>
      <Dialog data-control-id="regularization-requests.detail.dialog" open={Boolean(objDetail)} onClose={() => setObjDetail(null)} fullWidth maxWidth="lg">
        <DialogTitle>{t("approval_detail", "Approval Detail")}</DialogTitle>
        <DialogContent dividers><Grid container spacing={2}><Grid item xs={12} md={6}><Paper variant="outlined" sx={{ p: 2, height: "100%" }}><Typography fontWeight={850}>{t("original", "Original")}</Typography><Typography>{lookupLabel(lstAttendanceStatuses, objDetail?.objOriginalSnapshot.strStatus, t("not_recorded", "No attendance record"))}</Typography><Typography>{t("first_in", "First IN")}: {formatTime(objDetail?.objOriginalSnapshot.tmFirstIn)}</Typography><Typography>{t("last_out", "Last OUT")}: {formatTime(objDetail?.objOriginalSnapshot.tmLastOut)}</Typography><Typography>{t("worked_hours", "Worked Hours")}: {objDetail?.objOriginalSnapshot.decWorkedHours ?? "—"}</Typography></Paper></Grid><Grid item xs={12} md={6}><Paper variant="outlined" sx={{ p: 2, height: "100%" }}><Typography fontWeight={850}>{t("proposed", "Proposed")}</Typography><Typography>{lookupLabel(lstAttendanceStatuses, objDetail?.objProposalSnapshot.strProposedStatus, t("unavailable", "Unavailable"))}</Typography><Typography>{t("first_in", "First IN")}: {formatTime(objDetail?.objProposalSnapshot.tmProposedFirstIn)}</Typography><Typography>{t("last_out", "Last OUT")}: {formatTime(objDetail?.objProposalSnapshot.tmProposedLastOut)}</Typography><Typography>{t("worked_hours", "Worked Hours")}: {objDetail?.objProposalSnapshot.decProposedWorkedHours ?? "—"}</Typography></Paper></Grid><Grid item xs={12}><Typography fontWeight={850}>{t("reason", "Correction Reason")}</Typography><Typography>{objDetail?.strEmployeeReason}</Typography><Divider sx={{ my: 2 }} /><Typography fontWeight={850}>{t("timeline", "Timeline")}</Typography>{objDetail?.lstActions.map((objItem) => <Box key={objItem.intID} sx={{ borderLeft: "3px solid", borderColor: "primary.main", pl: 1.5, my: 1 }}><Typography fontWeight={750}>{actionLabel(lstActions, objItem.strActionCode, t)}</Typography><Typography variant="caption">{formatDateTime(objItem.dtActionOn)}{objItem.strRemarks ? ` · ${objItem.strRemarks}` : ""}</Typography></Box>)}</Grid></Grid></DialogContent>
        <DialogActions><Button data-control-id="regularization-requests.detail.close.button" onClick={() => setObjDetail(null)}>{t("close", "Close")}</Button>{objDetail?.strRequestStatus === "PENDING_APPROVAL" ? <>{blnCanSendBack ? <Button data-control-id="regularization-requests.send-back.button" onClick={() => setObjAction({ strAction: "send-back", objRequest: objDetail })}>{t("send_back", "Send Back")}</Button> : null}{blnCanReject ? <Button data-control-id="regularization-requests.reject.button" color="error" onClick={() => setObjAction({ strAction: "reject", objRequest: objDetail })}>{t("reject", "Reject")}</Button> : null}{blnCanApprove ? <Button data-control-id="regularization-requests.approve.button" variant="contained" color="success" onClick={() => setObjAction({ strAction: "approve", objRequest: objDetail })}>{t("approve", "Approve")}</Button> : null}</> : null}</DialogActions>
      </Dialog>
      <Dialog data-control-id="regularization-requests.action.dialog" open={Boolean(objAction)} onClose={() => setObjAction(null)} fullWidth maxWidth="sm"><DialogTitle>{objAction ? lookupLabel(lstActions, objAction.strAction.toUpperCase().replace("-", "_"), t("confirm_action", "Confirm Action")) : ""}</DialogTitle><DialogContent><TextField data-control-id="regularization-requests.action.remarks.input" fullWidth multiline minRows={3} required={objAction?.strAction !== "approve"} label={t("remarks", "Remarks")} value={strRemarks} onChange={(objEvent) => setStrRemarks(objEvent.target.value)} sx={{ mt: 1 }} /></DialogContent><DialogActions><Button data-control-id="regularization-requests.action.cancel.button" onClick={() => setObjAction(null)}>{t("cancel", "Cancel")}</Button><Button data-control-id="regularization-requests.action.confirm.button" variant="contained" disabled={blnWorking || (objAction?.strAction !== "approve" && !strRemarks.trim())} onClick={() => void confirmAction()}>{t("confirm", "Confirm")}</Button></DialogActions></Dialog>
      <Dialog data-control-id="regularization-requests.on-behalf.dialog" open={blnOnBehalfOpen} onClose={() => setBlnOnBehalfOpen(false)} fullWidth maxWidth="lg">
        <DialogTitle>{t("create_on_behalf", "Create on Behalf")}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 0 }}>
            <Grid item xs={12} sm={6}>
              <CommonSearchableSelect controlId="regularization-requests.on-behalf.employee.select" fullWidth required label={t("employee", "Employee")} value={objOnBehalf.intEmployeeID ?? ""} onChange={(intValue) => setObjOnBehalf((objValue) => ({ ...objValue, intEmployeeID: intValue === "" ? null : Number(intValue) }))} options={lstOnBehalfEmployees} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField data-control-id="regularization-requests.on-behalf.date.input" fullWidth type="date" required label={t("work_date", "Work Date")} InputLabelProps={{ shrink: true }} value={objOnBehalf.dtWorkDate} onChange={(objEvent) => setObjOnBehalf((objValue) => ({ ...objValue, dtWorkDate: objEvent.target.value }))} />
            </Grid>
            <Grid item xs={12} md={4}>
              <CommonSearchableSelect controlId="regularization-requests.on-behalf.type.select" fullWidth required helperText=" " label={t("request_type", "Request Type")} value={objOnBehalf.strRequestTypeCode} onChange={(intValue) => setObjOnBehalf((objValue) => ({ ...objValue, strRequestTypeCode: intValue }))} options={lstTypes.map((objOption) => ({ intID: objOption.strValueCode, strLabel: objOption.strDisplayName }))} />
            </Grid>
            {/* IN/OUT always render (disabled when not applicable) so the row layout never shifts with the request type. */}
            
              <>
                <Grid item xs={12} md={4}>
                  <TextField
                    data-control-id="regularization-requests.on-behalf.proposed-in.input"
                    fullWidth
                    type="time"
                    label={t("proposed_in", "Proposed IN")}
                    InputLabelProps={{ shrink: true }}
                    value={objOnBehalf.tmProposedFirstIn ?? ""}
                    disabled={!blnOnBehalfNeedsTimes || blnOnBehalfMissingOutOnly}
                    helperText={blnOnBehalfMissingOutOnly ? t("fetched_from_punch_log", "Fetched from punch log") : " "}
                    onChange={(objEvent) => setObjOnBehalf((objValue) => ({ ...objValue, tmProposedFirstIn: objEvent.target.value }))}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <TextField
                    data-control-id="regularization-requests.on-behalf.proposed-out.input"
                    fullWidth
                    type="time"
                    label={t("proposed_out", "Proposed OUT")}
                    InputLabelProps={{ shrink: true }}
                    value={objOnBehalf.tmProposedLastOut ?? ""}
                    disabled={!blnOnBehalfNeedsTimes}
                    helperText=" "
                    onChange={(objEvent) => setObjOnBehalf((objValue) => ({ ...objValue, tmProposedLastOut: objEvent.target.value }))}
                  />
                </Grid>
              </>
            
            <Grid item xs={12} sm={6}>
              <CommonSearchableSelect
                controlId="regularization-requests.on-behalf.status.select"
                fullWidth
                required
                disabled={blnOnBehalfAutoCalculated}
                label={t("proposed_status", "Proposed Status")}
                value={objOnBehalf.strProposedStatus}
                helperText={blnOnBehalfAutoCalculated ? t("calculated_from_timings", "Calculated from timings") : " "}
                onChange={(intValue) => setObjOnBehalf((objValue) => ({ ...objValue, strProposedStatus: intValue }))}
                options={lstAttendanceStatuses.map((objOption) => ({ intID: objOption.strValueCode, strLabel: objOption.strDisplayName }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                data-control-id="regularization-requests.on-behalf.worked-hours.input"
                fullWidth
                type="number"
                label={t("proposed_worked_hours", "Proposed Worked Hours")}
                value={objOnBehalf.decProposedWorkedHours ?? ""}
                disabled={blnOnBehalfAutoCalculated}
                helperText={blnOnBehalfAutoCalculated ? t("calculated_from_timings", "Calculated from timings") : " "}
                onChange={(objEvent) => setObjOnBehalf((objValue) => ({ ...objValue, decProposedWorkedHours: objEvent.target.value === "" ? null : Number(objEvent.target.value) }))}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField data-control-id="regularization-requests.on-behalf.employee-reason.input" fullWidth required multiline label={t("employee_reason", "Correction Reason")} value={objOnBehalf.strEmployeeReason} onChange={(objEvent) => setObjOnBehalf((objValue) => ({ ...objValue, strEmployeeReason: objEvent.target.value }))} />
            </Grid>
            <Grid item xs={12}>
              <TextField data-control-id="regularization-requests.on-behalf.reason.input" fullWidth required multiline label={t("on_behalf_reason", "On-behalf Reason")} value={objOnBehalf.strOnBehalfReason} onChange={(objEvent) => setObjOnBehalf((objValue) => ({ ...objValue, strOnBehalfReason: objEvent.target.value }))} />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button data-control-id="regularization-requests.on-behalf.clear.button" className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} disabled={blnWorking} onClick={() => setObjOnBehalf(emptyOnBehalfForm())}>{t("clear", "Clear")}</Button>
          <Button data-control-id="regularization-requests.on-behalf.cancel.button" onClick={() => setBlnOnBehalfOpen(false)}>{t("cancel", "Cancel")}</Button>
          <Button data-control-id="regularization-requests.on-behalf.create.button" variant="contained" disabled={blnWorking} onClick={() => void createOnBehalf()}>{t("submit", "Submit")}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
