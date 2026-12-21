"use client";

import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import {
  Alert,
  Box,
  Button,
  Chip,
  FormControlLabel,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useMemo, useState } from "react";

import CommonConfirmDialog from "@/Common/components/CommonConfirmDialog";
import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import { AutoSelectSingleOption, selectClearAdornment } from "@/Common/components/SelectSingleOptionHelpers";
import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import { createApiRequestError } from "@/Common/utils/apiErrorHandler";
import { MasterBreadcrumbs } from "@/components/master/MasterListUi";
import { AppToast } from "@/components/shared/AppToast";
import { DottedLoader } from "@/components/shared/BlockingLoader";
import { leaveAccrualService } from "@/features/leave-accrual/services/leaveAccrualService";
import type { AccrualLine, AccrualPreview, AccrualRun, AccrualRunOptions, AccrualRunRequest } from "@/features/leave-accrual/types";

type ToastState = { strMessage: string; strSeverity: "success" | "error" } | null;
type ScopeCode = "ALL" | "EMPLOYEE";
type LeaveScopeCode = "ALL" | "SELECTED";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function todayISO() {
  const objNow = new Date();
  return `${objNow.getFullYear()}-${String(objNow.getMonth() + 1).padStart(2, "0")}-${String(objNow.getDate()).padStart(2, "0")}`;
}

// dd-Mon-yyyy, "-" when empty (no em dash in UI text).
function fmtDate(strValue?: string | null) {
  if (!strValue) return "-";
  const [strYear, strMonth, strDay] = strValue.slice(0, 10).split("-");
  const intMonth = Number(strMonth);
  if (!strYear || !intMonth || !strDay) return strValue;
  return `${strDay}-${MONTHS[intMonth - 1]}-${strYear}`;
}

function fmtDateTime(strValue?: string | null) {
  if (!strValue) return "-";
  const objDate = new Date(strValue);
  if (Number.isNaN(objDate.getTime())) return strValue;
  const strTime = objDate.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
  return `${fmtDate(`${objDate.getFullYear()}-${String(objDate.getMonth() + 1).padStart(2, "0")}-${String(objDate.getDate()).padStart(2, "0")}`)} ${strTime}`;
}

function fmtNum(decValue?: number | null) {
  if (decValue === null || decValue === undefined) return "-";
  return String(Number(decValue));
}

function fmtDays(decValue?: number | null) {
  const decNumber = Number(decValue ?? 0);
  return `${decNumber} ${Math.abs(decNumber) === 1 ? "day" : "days"}`;
}

type LineRow = {
  id: string;
  employee: string;
  leave: string;
  period: string;
  worked: string;
  perCredit: string;
  earned: string;
  accounted: string;
  credit: string;
  reversal: string;
  forfeited: string;
  balanceAfter: string;
  creditYear: string;
  note: string;
};

function toLineRow(objLine: AccrualLine, intIndex: number): LineRow {
  return {
    id: String(objLine.intID ?? `${objLine.intEmployeeID}-${objLine.intLeaveTypeID}-${intIndex}`),
    employee: `${objLine.strEmployeeName} (${objLine.strEmployeeCode})`,
    leave: objLine.strLeaveTypeLabel ?? `${objLine.strLeaveTypeCode ?? ""} - ${objLine.strLeaveTypeName ?? ""}`,
    period: objLine.dtPeriodFrom ? `${fmtDate(objLine.dtPeriodFrom)} to ${fmtDate(objLine.dtPeriodTo)}` : "-",
    worked: fmtNum(objLine.decDaysWorked),
    perCredit: fmtNum(objLine.decDaysPerCredit),
    earned: fmtNum(objLine.decEarnedToDate),
    accounted: fmtNum(objLine.decPreviouslyAccounted),
    credit: Number(objLine.decCreditDays ?? 0) ? fmtNum(objLine.decCreditDays) : "-",
    reversal: Number(objLine.decReversalDays ?? 0) ? fmtNum(objLine.decReversalDays) : "-",
    forfeited: Number(objLine.decForfeitedDays ?? 0) ? fmtNum(objLine.decForfeitedDays) : "-",
    balanceAfter: fmtNum(objLine.decBalanceAfter),
    creditYear: String(objLine.intCreditLeaveYear ?? "-"),
    note: objLine.strNote ?? "",
  };
}

const lstLineColumns: CommonTableColumn<LineRow>[] = [
  { field: "employee", headerName: "Employee" },
  { field: "leave", headerName: "Leave Type" },
  { field: "period", headerName: "Period" },
  { field: "worked", headerName: "Days Worked", align: "right" },
  { field: "perCredit", headerName: "Days per 1 Leave", align: "right" },
  { field: "earned", headerName: "Earned to Date", align: "right" },
  { field: "accounted", headerName: "Already Counted", align: "right" },
  { field: "credit", headerName: "Credit", align: "right" },
  { field: "reversal", headerName: "Reversal", align: "right" },
  { field: "forfeited", headerName: "Not Credited (Cap)", align: "right" },
  { field: "balanceAfter", headerName: "Balance After", align: "right" },
  { field: "creditYear", headerName: "Leave Year", align: "right" },
  { field: "note", headerName: "Note", blnWrapText: true },
];

// Input row sizing: every field grows to share the free width; Employee / Remarks get a larger share.
const objFieldSx = { flex: "1 1 190px", minWidth: 170 };
const objWideFieldSx = { flex: "2 1 260px", minWidth: 220 };

// Small bold "Label: value" shown on the leave-year line after a preview (replaced the big summary tiles).
function SummaryText({ strLabel, strValue, strColor }: { strLabel: string; strValue: string; strColor?: string }) {
  return (
    <Typography component="span" sx={{ fontSize: ".78rem", fontWeight: 700, color: "#334155", whiteSpace: "nowrap" }}>
      {strLabel}: <Box component="span" sx={{ fontWeight: 800, color: strColor ?? "#0f172a" }}>{strValue}</Box>
    </Typography>
  );
}

// ACCRUAL01 - Leave Management > Leave Accrual (menu renamed from "Accrual Run" 2026-12-21): HR picks an "accrue up to" date and all employees or
// one, previews what each employee earned from days worked, then submits to credit the balances.
export default function LeaveAccrualRunPanel() {
  const [intTab, setIntTab] = useState(0);
  const [objOptions, setObjOptions] = useState<AccrualRunOptions | null>(null);
  const [blnOptionsLoading, setBlnOptionsLoading] = useState(true);
  const [strAccessError, setStrAccessError] = useState("");

  const [dtAccrueUpTo, setDtAccrueUpTo] = useState(todayISO());
  const [strScope, setStrScope] = useState<ScopeCode>("ALL");
  const [intEmployeeID, setIntEmployeeID] = useState<number | "">("");
  const [strLeaveScope, setStrLeaveScope] = useState<LeaveScopeCode>("ALL");
  const [intLeaveTypeID, setIntLeaveTypeID] = useState<number | "">("");
  const [strRemarks, setStrRemarks] = useState("");
  const [strFormError, setStrFormError] = useState("");

  const [objPreview, setObjPreview] = useState<AccrualPreview | null>(null);
  const [objPreviewRequest, setObjPreviewRequest] = useState<AccrualRunRequest | null>(null);
  const [blnPreviewing, setBlnPreviewing] = useState(false);
  const [blnOnlyChanges, setBlnOnlyChanges] = useState(true);
  const [blnConfirmOpen, setBlnConfirmOpen] = useState(false);
  const [blnSubmitting, setBlnSubmitting] = useState(false);

  const [lstRuns, setLstRuns] = useState<AccrualRun[]>([]);
  const [blnRunsLoading, setBlnRunsLoading] = useState(false);
  const [objRunDetail, setObjRunDetail] = useState<AccrualRun | null>(null);
  const [blnRunDetailLoading, setBlnRunDetailLoading] = useState(false);
  const [objToast, setObjToast] = useState<ToastState>(null);

  const strToday = todayISO();

  useEffect(() => {
    let blnActive = true;
    setBlnOptionsLoading(true);
    leaveAccrualService
      .getOptions()
      .then((objResult) => { if (blnActive) setObjOptions(objResult); })
      .catch(async (objError) => {
        const objHandled = await createApiRequestError(objError);
        if (blnActive) setStrAccessError(objHandled.message);
      })
      .finally(() => { if (blnActive) setBlnOptionsLoading(false); });
    return () => { blnActive = false; };
  }, []);

  const fnLoadRuns = useCallback(async () => {
    setBlnRunsLoading(true);
    try {
      setLstRuns(await leaveAccrualService.listRuns());
    } catch (objError) {
      const objHandled = await createApiRequestError(objError);
      setObjToast({ strMessage: objHandled.message, strSeverity: "error" });
    } finally {
      setBlnRunsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (intTab === 1) void fnLoadRuns();
  }, [intTab, fnLoadRuns]);

  const lstEmployeeOptions = useMemo(
    () => (objOptions?.lstEmployees ?? []).map((objItem) => ({ intID: objItem.intEmployeeID, strLabel: `${objItem.strEmployeeName} (${objItem.strEmployeeCode})`, strCode: objItem.strEmployeeCode })),
    [objOptions],
  );
  const lstLeaveTypes = objOptions?.lstLeaveTypes ?? [];

  // Any change to the inputs makes the shown preview stale: it must be run again before Submit.
  function fnInputChanged() {
    setObjPreview(null);
    setObjPreviewRequest(null);
    setStrFormError("");
  }

  function fnBuildRequest(): AccrualRunRequest | null {
    if (!dtAccrueUpTo) {
      setStrFormError("Select the Accrue Up To date.");
      return null;
    }
    if (dtAccrueUpTo > strToday) {
      setStrFormError("Accrue Up To cannot be a future date.");
      return null;
    }
    if (strScope === "EMPLOYEE" && !intEmployeeID) {
      setStrFormError("Select the employee.");
      return null;
    }
    if (strLeaveScope === "SELECTED" && !intLeaveTypeID) {
      setStrFormError("Select the leave type.");
      return null;
    }
    return {
      dtAccrueUpTo,
      intEmployeeID: strScope === "EMPLOYEE" && intEmployeeID ? Number(intEmployeeID) : null,
      intLeaveTypeID: strLeaveScope === "SELECTED" && intLeaveTypeID ? Number(intLeaveTypeID) : null,
      strRemarks: strRemarks.trim() || null,
    };
  }

  async function fnPreview() {
    const objRequest = fnBuildRequest();
    if (!objRequest) return;
    setBlnPreviewing(true);
    setStrFormError("");
    try {
      const objResult = await leaveAccrualService.preview(objRequest);
      setObjPreview(objResult);
      setObjPreviewRequest(objRequest);
    } catch (objError) {
      const objHandled = await createApiRequestError(objError);
      setObjPreview(null);
      setObjPreviewRequest(null);
      setStrFormError(objHandled.message);
    } finally {
      setBlnPreviewing(false);
    }
  }

  async function fnSubmit() {
    if (!objPreviewRequest) return;
    setBlnSubmitting(true);
    try {
      const objRun = await leaveAccrualService.submit({ ...objPreviewRequest, strRemarks: strRemarks.trim() || null });
      setBlnConfirmOpen(false);
      setObjPreview(null);
      setObjPreviewRequest(null);
      setStrRemarks("");
      setObjToast({ strMessage: `Accrual Run #${objRun.intID} posted: ${fmtDays(objRun.decCreditDays)} credited for ${objRun.intEmployeeCount} employee(s).`, strSeverity: "success" });
      setObjRunDetail(objRun);
      setIntTab(1);
    } catch (objError) {
      const objHandled = await createApiRequestError(objError);
      setBlnConfirmOpen(false);
      setObjToast({ strMessage: objHandled.message, strSeverity: "error" });
    } finally {
      setBlnSubmitting(false);
    }
  }

  async function fnOpenRun(intRunID: number) {
    setBlnRunDetailLoading(true);
    try {
      setObjRunDetail(await leaveAccrualService.getRun(intRunID));
    } catch (objError) {
      const objHandled = await createApiRequestError(objError);
      setObjToast({ strMessage: objHandled.message, strSeverity: "error" });
    } finally {
      setBlnRunDetailLoading(false);
    }
  }

  const lstPreviewRows = useMemo(
    () => (objPreview?.lstLines ?? []).filter((objLine) => !blnOnlyChanges || objLine.blnMoves).map(toLineRow),
    [objPreview, blnOnlyChanges],
  );
  const blnCanSubmit = Boolean(objPreview && objPreview.intMovingLineCount > 0 && objPreviewRequest);

  type RunRow = {
    id: number;
    run: string;
    upTo: string;
    scope: string;
    leave: string;
    employees: string;
    credit: string;
    reversal: string;
    forfeited: string;
    remarks: string;
    postedBy: string;
    postedOn: string;
  };
  const lstRunRows: RunRow[] = lstRuns.map((objRun) => ({
    id: objRun.intID,
    run: `#${objRun.intID}`,
    upTo: fmtDate(objRun.dtAccrueUpTo),
    scope: objRun.strScopeCode === "EMPLOYEE" ? `${objRun.strEmployeeName ?? ""} (${objRun.strEmployeeCode ?? ""})` : "All Employees",
    leave: objRun.strLeaveTypeLabel ?? "All",
    employees: String(objRun.intEmployeeCount),
    credit: fmtNum(objRun.decCreditDays),
    reversal: fmtNum(objRun.decReversalDays),
    forfeited: fmtNum(objRun.decForfeitedDays),
    remarks: objRun.strRemarks ?? "",
    postedBy: objRun.strAddedByName ?? "-",
    postedOn: fmtDateTime(objRun.dtAddedOn),
  }));
  const lstRunColumns: CommonTableColumn<RunRow>[] = [
    { field: "run", headerName: "Run", sortAccessor: (objRow) => objRow.id },
    { field: "upTo", headerName: "Accrue Up To" },
    { field: "scope", headerName: "Employees Covered" },
    { field: "leave", headerName: "Leave Type" },
    { field: "employees", headerName: "Employees Credited", align: "right" },
    { field: "credit", headerName: "Credited", align: "right" },
    { field: "reversal", headerName: "Reversed", align: "right" },
    { field: "forfeited", headerName: "Not Credited (Cap)", align: "right" },
    { field: "remarks", headerName: "Remarks", blnWrapText: true },
    { field: "postedBy", headerName: "Posted By" },
    { field: "postedOn", headerName: "Posted On" },
  ];

  const strYearLabel = objOptions ? `${fmtDate(objOptions.dtLeaveYearStart)} to ${fmtDate(objOptions.dtLeaveYearEnd)}` : "";

  return (
    <Stack spacing={2}>
      <MasterBreadcrumbs strSection="Leave" strTitle="Leave Accrual" />

      {strAccessError ? (
        <Alert severity="error" sx={{ borderRadius: "12px" }}>{strAccessError}</Alert>
      ) : (
        <>
          <Tabs value={intTab} onChange={(_, intValue: number) => setIntTab(intValue)} sx={{ borderBottom: "1px solid #e2e8f0" }}>
            <Tab data-controlid="leave.accrual-run.tab.new" label="New Run" />
            <Tab data-controlid="leave.accrual-run.tab.history" label="Past Runs" />
          </Tabs>

          {intTab === 0 ? (
            <>
              <Paper sx={{ p: 2, borderRadius: "18px", border: "1px solid #e2e8f0" }} elevation={0}>
                {blnOptionsLoading ? (
                  <Skeleton variant="rounded" height={96} />
                ) : (
                  <>
                    {/* Row 1: selections. Fields stretch to fill the row: the Employee / Leave Type pickers appear
                        only when "Selected" is chosen, and the others widen so no blank gap is left.
                        Row 2: Remarks (full width) + Accrual Run button on the right. */}
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, alignItems: "center" }}>
                      <TextField
                        label="Accrue Up To"
                        type="date"
                        size="small"
                        required
                        value={dtAccrueUpTo}
                        onChange={(objEvent) => { setDtAccrueUpTo(objEvent.target.value); fnInputChanged(); }}
                        InputLabelProps={{ shrink: true }}
                        inputProps={{ max: strToday, "data-controlid": "leave.accrual-run.date.input" }}
                        sx={objFieldSx}
                      />
                      <TextField
                        select
                        label="Run For"
                        size="small"
                        value={strScope}
                        onChange={(objEvent) => { setStrScope(objEvent.target.value as ScopeCode); setIntEmployeeID(""); fnInputChanged(); }}
                        inputProps={{ "data-controlid": "leave.accrual-run.scope.select" }}
                        sx={objFieldSx}
                      >
                        <MenuItem value="ALL">All Employees</MenuItem>
                        <MenuItem value="EMPLOYEE">Selected Employee</MenuItem>
                      </TextField>
                      {strScope === "EMPLOYEE" ? (
                        <Box sx={objWideFieldSx}>
                          <CommonSearchableSelect
                            controlId="leave.accrual-run.employee.select"
                            label="Employee"
                            required
                            value={intEmployeeID}
                            options={lstEmployeeOptions}
                            onChange={(objValue) => { setIntEmployeeID(objValue === "" ? "" : Number(objValue)); fnInputChanged(); }}
                            placeholder="- Select Employee -"
                            searchPlaceholder="Search by name or code"
                            size="small"
                            fullWidth
                          />
                        </Box>
                      ) : null}
                      <TextField
                        select
                        label="Leave Type"
                        size="small"
                        value={strLeaveScope}
                        onChange={(objEvent) => { setStrLeaveScope(objEvent.target.value as LeaveScopeCode); setIntLeaveTypeID(""); fnInputChanged(); }}
                        inputProps={{ "data-controlid": "leave.accrual-run.leave-scope.select" }}
                        sx={objFieldSx}
                      >
                        <MenuItem value="ALL">All Leave Types</MenuItem>
                        <MenuItem value="SELECTED">Selected Leave Type</MenuItem>
                      </TextField>
                      {strLeaveScope === "SELECTED" ? (
                        <>
                        <AutoSelectSingleOption lstValues={lstLeaveTypes.map((objType) => objType.intLeaveTypeID)} value={intLeaveTypeID} onSelect={(v) => { setIntLeaveTypeID(Number(v)); fnInputChanged(); }} />
                        <TextField
                          select
                          label="Select Leave Type"
                          size="small"
                          required
                          value={intLeaveTypeID === "" ? "" : String(intLeaveTypeID)}
                          onChange={(objEvent) => { setIntLeaveTypeID(objEvent.target.value === "" ? "" : Number(objEvent.target.value)); fnInputChanged(); }}
                          inputProps={{ "data-controlid": "leave.accrual-run.leave-type.select" }}
                          InputProps={{ endAdornment: selectClearAdornment(intLeaveTypeID, () => { setIntLeaveTypeID(""); fnInputChanged(); }, false, "Leave Type") }}
                          SelectProps={{ displayEmpty: true }}
                          InputLabelProps={{ shrink: true }}
                          sx={objFieldSx}
                        >
                          <MenuItem value="">- Select Leave Type -</MenuItem>
                          {lstLeaveTypes.map((objType) => (
                            <MenuItem key={objType.intLeaveTypeID} value={String(objType.intLeaveTypeID)}>{`${objType.strLeaveTypeCode} - ${objType.strLeaveTypeName}`}</MenuItem>
                          ))}
                        </TextField>
                        </>
                      ) : null}
                    </Box>
                    <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", mt: 1.5 }}>
                      <TextField
                        label="Remarks"
                        size="small"
                        value={strRemarks}
                        onChange={(objEvent) => setStrRemarks(objEvent.target.value.slice(0, 500))}
                        inputProps={{ "data-controlid": "leave.accrual-run.remarks.input" }}
                        sx={{ flex: "1 1 auto" }}
                      />
                      <Button
                        data-controlid="leave.accrual-run.preview.button"
                        className="app-btn app-btn-primary"
                        variant="contained"
                        startIcon={<PlayArrowRoundedIcon />}
                        disabled={blnPreviewing || !lstLeaveTypes.length}
                        onClick={() => void fnPreview()}
                        sx={{ flex: "0 0 auto", whiteSpace: "nowrap" }}
                      >
                        Accrual Run
                      </Button>
                    </Box>

                    <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 1.5, pt: 1.5, borderTop: "1px solid #eef2f7" }} alignItems="center">
                      <Typography sx={{ fontSize: ".78rem", color: "#64748b", mr: 1 }}>Leave year {strYearLabel}</Typography>
                      {lstLeaveTypes.map((objType) => (
                        <Chip
                          key={objType.intLeaveTypeID}
                          size="small"
                          variant="outlined"
                          label={
                            `${objType.strLeaveTypeCode}: 1 per ${fmtNum(objType.decDaysPerCredit)} days worked, max ${fmtNum(objType.decYearlyMaximum)} a year`
                            + (objType.decMaxBalance !== null ? `, cap ${fmtNum(objType.decMaxBalance)}` : "")
                            + (objType.strCreditYearCode === "NEXT" ? ", credited next year" : "")
                            + (objType.blnFromConfirmation ? ", from confirmation" : ", from joining")
                            + (objType.dtAccrualStartDate ? `, from ${fmtDate(objType.dtAccrualStartDate)}` : "")
                          }
                        />
                      ))}
                      {/* Preview totals sit on the same line as the leave-year rules (small, bold) instead of separate tiles. */}
                      {objPreview && !blnPreviewing ? (
                        <Stack direction="row" spacing={1.75} useFlexGap flexWrap="wrap" alignItems="center" sx={{ ml: { md: "auto" } }} data-controlid="leave.accrual-run.summary.text">
                          <SummaryText strLabel="Employees Checked" strValue={String(objPreview.intEmployeeCount)} />
                          <SummaryText strLabel="With a Change" strValue={String(objPreview.intMovingEmployeeCount)} />
                          <SummaryText strLabel="Days to Credit" strValue={fmtNum(objPreview.decCreditDays)} strColor="#15803d" />
                          <SummaryText strLabel="Days to Reverse" strValue={fmtNum(objPreview.decReversalDays)} strColor={objPreview.decReversalDays ? "#b91c1c" : undefined} />
                          <SummaryText strLabel="Not Credited (Cap)" strValue={fmtNum(objPreview.decForfeitedDays)} strColor={objPreview.decForfeitedDays ? "#b45309" : undefined} />
                        </Stack>
                      ) : null}
                    </Stack>
                  </>
                )}
              </Paper>

              {!blnOptionsLoading && !lstLeaveTypes.length ? (
                <Alert severity="warning" sx={{ borderRadius: "12px" }}>
                  No leave type accrues Per Days Worked. Open Leave Types, set Accrual Frequency to &quot;Per Days Worked&quot; and enter the days worked for 1 day of leave.
                </Alert>
              ) : null}
              {strFormError ? <Alert data-controlid="leave.accrual-run.error.message" severity="error" sx={{ borderRadius: "12px" }}>{strFormError}</Alert> : null}

              {blnPreviewing ? (
                <Box sx={{ display: "grid", placeItems: "center", minHeight: 200 }}>
                  <DottedLoader intSize={34} sx={{ color: "#2563eb" }} />
                </Box>
              ) : objPreview ? (
                <>
                  <Paper elevation={0} sx={{ borderRadius: "18px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
                    <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" alignItems={{ md: "center" }} sx={{ px: 2, pt: 2 }} spacing={1}>
                      <Typography component="h2" sx={{ fontWeight: 800 }}>
                        Preview up to {fmtDate(objPreview.dtAccrueUpTo)}
                        <Box component="span" sx={{ fontWeight: 500, fontSize: ".8rem", color: "#64748b", ml: 1 }}>Nothing is saved until you Submit.</Box>
                      </Typography>
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <FormControlLabel
                          control={<Switch size="small" checked={blnOnlyChanges} onChange={(objEvent) => setBlnOnlyChanges(objEvent.target.checked)} data-controlid="leave.accrual-run.only-changes.switch" />}
                          label={<Typography sx={{ fontSize: ".82rem" }}>Show only lines with a change</Typography>}
                        />
                        <Button
                          data-controlid="leave.accrual-run.submit.button"
                          className="app-btn app-btn-primary"
                          variant="contained"
                          startIcon={<TaskAltRoundedIcon />}
                          disabled={!blnCanSubmit || blnSubmitting}
                          onClick={() => setBlnConfirmOpen(true)}
                        >
                          Submit
                        </Button>
                      </Stack>
                    </Stack>
                    {!blnCanSubmit ? (
                      <Alert severity="info" sx={{ borderRadius: "12px", mx: 2, mt: 1.5 }}>
                        Nothing to credit: every employee is already up to date for this date. Untick &quot;Show only lines with a change&quot; to see why for each employee.
                      </Alert>
                    ) : null}
                    <CommonTable
                      columns={lstLineColumns}
                      rows={lstPreviewRows}
                      rowIdField="id"
                      persistState={false}
                      hideRowClickHint
                      showPaginationSummary
                      minTableWidth={1500}
                      exportFileName={`Accrual_Run_Preview_${objPreview.dtAccrueUpTo}`}
                      emptyMessage={blnOnlyChanges ? "No line with a change." : "No employee found."}
                      testIdPrefix="leave.accrual-run.preview"
                    />
                  </Paper>
                </>
              ) : null}
            </>
          ) : (
            <>
              <Paper elevation={0} sx={{ borderRadius: "18px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
                <Typography component="h2" sx={{ fontWeight: 800, px: 2, pt: 2 }}>Past Accrual Runs</Typography>
                <CommonTable
                  columns={lstRunColumns}
                  rows={lstRunRows}
                  rowIdField="id"
                  persistState={false}
                  showPaginationSummary
                  loading={blnRunsLoading}
                  minTableWidth={1200}
                  onRowClick={(objRow) => void fnOpenRun(objRow.id)}
                  exportFileName="Accrual_Runs"
                  emptyMessage="No Accrual Run has been posted yet."
                  testIdPrefix="leave.accrual-run.history"
                />
              </Paper>

              {blnRunDetailLoading ? (
                <Box sx={{ display: "grid", placeItems: "center", minHeight: 160 }}>
                  <DottedLoader intSize={30} sx={{ color: "#2563eb" }} />
                </Box>
              ) : objRunDetail ? (
                <Paper elevation={0} sx={{ borderRadius: "18px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
                  <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" sx={{ px: 2, pt: 2 }} spacing={1}>
                    <Typography component="h2" sx={{ fontWeight: 800 }}>
                      Accrual Run #{objRunDetail.intID} up to {fmtDate(objRunDetail.dtAccrueUpTo)}
                    </Typography>
                    <Typography sx={{ fontSize: ".82rem", color: "#64748b" }}>
                      Credited {fmtNum(objRunDetail.decCreditDays)} · Reversed {fmtNum(objRunDetail.decReversalDays)} · Not credited {fmtNum(objRunDetail.decForfeitedDays)} · Posted by {objRunDetail.strAddedByName ?? "-"} on {fmtDateTime(objRunDetail.dtAddedOn)}
                    </Typography>
                  </Stack>
                  <CommonTable
                    columns={lstLineColumns}
                    rows={(objRunDetail.lstLines ?? []).map(toLineRow)}
                    rowIdField="id"
                    persistState={false}
                    hideRowClickHint
                    showPaginationSummary
                    minTableWidth={1500}
                    exportFileName={`Accrual_Run_${objRunDetail.intID}`}
                    emptyMessage="No lines."
                    testIdPrefix="leave.accrual-run.detail"
                  />
                </Paper>
              ) : null}
            </>
          )}
        </>
      )}

      <CommonConfirmDialog
        blnOpen={blnConfirmOpen}
        strTitle="Submit Leave Accrual"
        nodeMessage={
          objPreview ? (
            <Typography component="span">
              Credit {fmtDays(objPreview.decCreditDays)}
              {objPreview.decReversalDays ? ` and reverse ${fmtDays(objPreview.decReversalDays)}` : ""} for {objPreview.intMovingEmployeeCount} employee(s), up to {fmtDate(objPreview.dtAccrueUpTo)}?
              {" "}Leave balances are updated straight away. The figures are worked out again on Submit, so they match the latest attendance.
            </Typography>
          ) : undefined
        }
        strCancelLabel="Cancel"
        strConfirmLabel={blnSubmitting ? "Submitting..." : "Submit"}
        blnConfirmDisabled={blnSubmitting}
        blnCancelDisabled={blnSubmitting}
        onClose={() => setBlnConfirmOpen(false)}
        onConfirm={() => void fnSubmit()}
        confirmButtonControlId="leave.accrual-run.confirm.button"
      />

      <AppToast
        blnOpen={Boolean(objToast)}
        strMessage={objToast?.strMessage}
        strSeverity={objToast?.strSeverity}
        onClose={() => setObjToast(null)}
        strControlId="leave.accrual-run.toast"
      />
    </Stack>
  );
}
