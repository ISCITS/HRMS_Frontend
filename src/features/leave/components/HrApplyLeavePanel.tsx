"use client";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import { Alert, Box, Button, Chip, Paper, Skeleton, Stack, Tooltip, Typography } from "@mui/material";
import { useCallback, useEffect, useMemo, useState } from "react";

import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import { createApiRequestError } from "@/Common/utils/apiErrorHandler";
import { usePersistedListState } from "@/Common/utils/listState";
import { MasterBreadcrumbs } from "@/components/master/MasterListUi";
import { AppToast } from "@/components/shared/AppToast";
import { DottedLoader } from "@/components/shared/BlockingLoader";
import HrApplyLeaveOnBehalfDialog from "@/features/leave/components/HrApplyLeaveOnBehalfDialog";
import {
  CANNOT_AVAIL_LEAVE_MESSAGE,
  leaveService,
  type LeaveOnBehalfEmployeeDto,
} from "@/features/leave/services/leaveService";
import { formatLeaveDate, type LeaveBalanceDto, type LeaveQueueItemDto } from "@/features/leave/types";

type ToastState = { strMessage: string; strSeverity: "success" | "error" } | null;

function todayISO() {
  const objNow = new Date();
  return `${objNow.getFullYear()}-${String(objNow.getMonth() + 1).padStart(2, "0")}-${String(objNow.getDate()).padStart(2, "0")}`;
}

function fnQuantity(objApplication: LeaveQueueItemDto) {
  const decValue = Number(objApplication.decDays ?? 0);
  return objApplication.strUnit === "hour" ? `${decValue} h` : `${decValue} ${decValue === 1 ? "day" : "days"}`;
}

const dicStatusColor: Record<string, "default" | "success" | "warning" | "error" | "info"> = {
  approved: "success",
  pending: "warning",
  rejected: "error",
  cancelled: "default",
  withdrawn: "default",
  draft: "info",
};

// HR "Apply Leave" (LEAVEAPPLY01): HR picks an employee and applies leave on their behalf.
// Balance, plan and approval route are the employee's own; HR is recorded as the actor.
export default function HrApplyLeavePanel() {
  const [lstEmployees, setLstEmployees] = useState<LeaveOnBehalfEmployeeDto[]>([]);
  const [blnEmployeesLoading, setBlnEmployeesLoading] = useState(true);
  const [strAccessError, setStrAccessError] = useState("");
  // Kept like a list filter: survives edit-and-return, resets per the Filter Retention setting.
  const [objSelection, setObjSelection] = usePersistedListState<{ intEmployeeID: number | "" }>("leave-apply-on-behalf", { intEmployeeID: "" });
  const intEmployeeID = objSelection.intEmployeeID;
  const [lstBalances, setLstBalances] = useState<LeaveBalanceDto[]>([]);
  const [lstApplications, setLstApplications] = useState<LeaveQueueItemDto[]>([]);
  const [blnDetailLoading, setBlnDetailLoading] = useState(false);
  const [strDetailError, setStrDetailError] = useState("");
  const [blnDialogOpen, setBlnDialogOpen] = useState(false);
  const [objToast, setObjToast] = useState<ToastState>(null);

  const objEmployee = useMemo(() => lstEmployees.find((objItem) => objItem.intEmployeeID === intEmployeeID) ?? null, [lstEmployees, intEmployeeID]);
  const blnCannotAvail = objEmployee ? !objEmployee.blnCanAvailLeave : false;
  // LEAVEAPPLY02: this user may approve on submit (Employment Type On Behalf + "Approve on Submit?",
  // the user's approve right, not their own leave - decided by the server).
  const blnCanApproveOnSubmit = Boolean(objEmployee && !blnCannotAvail && objEmployee.blnCanApproveOnSubmit);
  const strApprovalLabel = !objEmployee || blnCannotAvail
    ? "-"
    : blnCanApproveOnSubmit
      ? "You can approve on submit"
      : "Normal approval";
  const lstEmployeeOptions = useMemo(
    () => lstEmployees.map((objItem) => ({ intID: objItem.intEmployeeID, strLabel: `${objItem.strEmployeeName} (${objItem.strEmployeeCode})`, strCode: objItem.strEmployeeCode })),
    [lstEmployees],
  );

  useEffect(() => {
    let blnActive = true;
    setBlnEmployeesLoading(true);
    leaveService
      .listOnBehalfEmployees()
      .then((lstResult) => { if (blnActive) setLstEmployees(lstResult); })
      .catch(async (objError) => {
        const objHandled = await createApiRequestError(objError);
        if (blnActive) setStrAccessError(objHandled.message);
      })
      .finally(() => { if (blnActive) setBlnEmployeesLoading(false); });
    return () => { blnActive = false; };
  }, []);

  const fnLoadEmployeeDetail = useCallback(async (intID: number) => {
    setBlnDetailLoading(true);
    setStrDetailError("");
    try {
      const [lstBalanceResult, lstApplicationResult] = await Promise.all([
        leaveService.getOnBehalfLeaveBalances(intID, new Date().getFullYear()),
        leaveService.listOnBehalfApplications(),
      ]);
      setLstBalances(lstBalanceResult);
      setLstApplications(lstApplicationResult.filter((objItem) => objItem.intEmployeeID === intID));
    } catch (objError) {
      const objHandled = await createApiRequestError(objError);
      setLstBalances([]);
      setLstApplications([]);
      setStrDetailError(objHandled.message);
    } finally {
      setBlnDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!intEmployeeID || blnEmployeesLoading) {
      setLstBalances([]);
      setLstApplications([]);
      return;
    }
    // A remembered employee who is no longer active is dropped rather than loaded.
    if (!lstEmployees.some((objItem) => objItem.intEmployeeID === intEmployeeID)) {
      setObjSelection({ intEmployeeID: "" });
      return;
    }
    void fnLoadEmployeeDetail(intEmployeeID);
  }, [intEmployeeID, blnEmployeesLoading, lstEmployees, fnLoadEmployeeDetail, setObjSelection]);

  const lstRows = lstApplications.map((objItem) => ({
    id: objItem.intID,
    type: objItem.strTypeName ?? objItem.strTypeCode ?? "",
    from: formatLeaveDate(objItem.dtFromDate),
    to: formatLeaveDate(objItem.dtToDate),
    quantity: fnQuantity(objItem),
    reason: objItem.strReason ?? "",
    applied: formatLeaveDate(objItem.dtAppliedOn),
    status: <Chip size="small" label={String(objItem.strStatus ?? "").replaceAll("_", " ")} color={dicStatusColor[String(objItem.strStatus ?? "").toLowerCase()] ?? "default"} sx={{ textTransform: "capitalize", fontWeight: 700 }} />,
    statusText: objItem.strStatus,
  }));
  const lstColumns: CommonTableColumn<(typeof lstRows)[number]>[] = [
    { field: "type", headerName: "Leave Type" },
    { field: "from", headerName: "From" },
    { field: "to", headerName: "To" },
    { field: "quantity", headerName: "Days / Hours", sortable: false },
    { field: "reason", headerName: "Reason", sortable: false },
    { field: "applied", headerName: "Applied On" },
    { field: "status", headerName: "Status", sortable: false, filterable: false },
  ];

  const blnApplyDisabled = !objEmployee || blnCannotAvail || blnDetailLoading;
  const strApplyTooltip = !objEmployee ? "Select an employee first." : blnCannotAvail ? CANNOT_AVAIL_LEAVE_MESSAGE : "";

  return (
    <Stack spacing={2}>
      <MasterBreadcrumbs strSection="Leave" strTitle="Apply Leave" />

      {strAccessError ? (
        <Alert severity="error" sx={{ borderRadius: "12px" }}>{strAccessError}</Alert>
      ) : (
        <>
          <Paper sx={{ p: 2, borderRadius: "18px", border: "1px solid #e2e8f0" }} elevation={0}>
            <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} alignItems={{ md: "center" }} justifyContent="space-between">
              <Box sx={{ flex: 1, maxWidth: { md: 520 } }}>
                {blnEmployeesLoading ? (
                  <Skeleton variant="rounded" height={40} />
                ) : (
                  <CommonSearchableSelect
                    controlId="leave.apply-on-behalf.employee.select"
                    label="Employee"
                    required
                    value={intEmployeeID}
                    options={lstEmployeeOptions}
                    onChange={(objValue) => setObjSelection({ intEmployeeID: objValue === "" ? "" : Number(objValue) })}
                    placeholder="- Select Employee -"
                    searchPlaceholder="Search by name or code"
                    size="small"
                    fullWidth
                  />
                )}
              </Box>
              <Stack direction="row" spacing={1} justifyContent="flex-end">
                <Button
                  data-controlid="leave.apply-on-behalf.refresh.button"
                  className="app-btn app-btn-outline"
                  startIcon={<RefreshRoundedIcon />}
                  disabled={!objEmployee || blnDetailLoading}
                  onClick={() => { if (objEmployee) void fnLoadEmployeeDetail(objEmployee.intEmployeeID); }}
                >
                  Refresh
                </Button>
                <Tooltip title={strApplyTooltip} arrow>
                  <span style={{ display: "inline-flex" }}>
                    <Button
                      data-controlid="leave.apply-on-behalf.apply.button"
                      className="app-btn app-btn-primary"
                      variant="contained"
                      startIcon={<AddRoundedIcon />}
                      disabled={blnApplyDisabled}
                      onClick={() => setBlnDialogOpen(true)}
                    >
                      Apply Leave
                    </Button>
                  </span>
                </Tooltip>
              </Stack>
            </Stack>

            {objEmployee ? (
              <Stack direction="row" spacing={3} useFlexGap flexWrap="wrap" sx={{ mt: 2, pt: 1.5, borderTop: "1px solid #eef2f7" }}>
                {[
                  ["Employee Code", objEmployee.strEmployeeCode],
                  ["Department", objEmployee.strDepartmentName],
                  ["Designation", objEmployee.strDesignationName],
                  ["Employment Type", objEmployee.strEmploymentTypeName],
                  ["Date of Joining", formatLeaveDate(objEmployee.dtDateOfJoining)],
                  ["Leave Approval", strApprovalLabel],
                ].map(([strLabel, strValue]) => (
                  <Box key={strLabel}>
                    <Typography sx={{ fontSize: ".72rem", color: "#64748b" }}>{strLabel}</Typography>
                    <Typography sx={{ fontWeight: 700, fontSize: ".86rem" }}>{strValue || "-"}</Typography>
                  </Box>
                ))}
              </Stack>
            ) : null}
          </Paper>

          {blnCannotAvail ? (
            <Alert data-controlid="leave.apply-on-behalf.cannot-avail.message" severity="warning" sx={{ borderRadius: "12px", fontWeight: 600 }}>
              {CANNOT_AVAIL_LEAVE_MESSAGE}
            </Alert>
          ) : null}
          {blnCanApproveOnSubmit ? (
            <Alert data-controlid="leave.apply-on-behalf.approve-on-submit.message" severity="info" sx={{ borderRadius: "12px", fontWeight: 600 }}>
              On Submit you will be asked whether to approve this leave as well. Balance and policy checks still apply.
            </Alert>
          ) : null}
          {strDetailError ? <Alert severity="error" sx={{ borderRadius: "12px" }}>{strDetailError}</Alert> : null}

          {!objEmployee ? (
            !blnEmployeesLoading ? (
              <Paper elevation={0} sx={{ p: 4, borderRadius: "18px", border: "1px dashed #cbd5e1", textAlign: "center" }}>
                <Typography sx={{ fontWeight: 700 }}>Select an employee to apply leave on their behalf.</Typography>
                <Typography sx={{ fontSize: ".82rem", color: "#64748b", mt: .5 }}>The request follows the employee&apos;s own leave plan, balance and approval route.</Typography>
              </Paper>
            ) : null
          ) : blnDetailLoading ? (
            <Box sx={{ display: "grid", placeItems: "center", minHeight: 220 }}>
              <DottedLoader intSize={34} sx={{ color: "#2563eb" }} />
            </Box>
          ) : (
            <>
              <Box>
                <Typography component="h2" sx={{ fontWeight: 800, mb: 1 }}>Leave Balance ({new Date().getFullYear()})</Typography>
                {lstBalances.length ? (
                  <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))" }}>
                    {lstBalances.map((objBalance) => (
                      <Paper key={objBalance.intLeaveTypeID} elevation={0} sx={{ p: 1.5, borderRadius: "14px", border: "1px solid #e2e8f0" }}>
                        <Typography sx={{ fontWeight: 800, fontSize: ".85rem" }}>{objBalance.strTypeName}</Typography>
                        <Typography sx={{ fontSize: "1.4rem", fontWeight: 800, color: "#0a66a3" }}>
                          {Number(objBalance.decAvailable)}
                          <Box component="span" sx={{ fontSize: ".75rem", color: "#64748b", ml: .5 }}>{objBalance.strUnit === "hour" ? "hours available" : "available"}</Box>
                        </Typography>
                        <Typography sx={{ fontSize: ".72rem", color: "#64748b" }}>
                          Credited {Number(objBalance.decCredited)} · Availed {Number(objBalance.decAvailed)} · Held {Number(objBalance.decHeld)}
                        </Typography>
                      </Paper>
                    ))}
                  </Box>
                ) : (
                  <Typography sx={{ fontSize: ".85rem", color: "#64748b" }}>No leave balance found for this employee.</Typography>
                )}
              </Box>

              <Paper elevation={0} sx={{ borderRadius: "18px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
                <Typography component="h2" sx={{ fontWeight: 800, px: 2, pt: 2 }}>Leave applied on behalf of {objEmployee.strEmployeeName}</Typography>
                <CommonTable
                  columns={lstColumns}
                  rows={lstRows}
                  rowIdField="id"
                  persistState={false}
                  hideRowClickHint
                  showPaginationSummary
                  minTableWidth={800}
                  emptyMessage="No leave applied on behalf of this employee yet."
                  testIdPrefix="leave.apply-on-behalf.list"
                />
              </Paper>
            </>
          )}
        </>
      )}

      {objEmployee ? (
        <HrApplyLeaveOnBehalfDialog
          blnOpen={blnDialogOpen}
          intEmployeeID={objEmployee.intEmployeeID}
          strEmployeeName={objEmployee.strEmployeeName}
          strEmployeeCode={objEmployee.strEmployeeCode}
          strInitialDate={todayISO()}
          blnCanApproveOnSubmit={blnCanApproveOnSubmit}
          fnOnClose={() => setBlnDialogOpen(false)}
          fnOnSubmitted={(strStatus) => {
            setBlnDialogOpen(false);
            setObjToast({
              strMessage: String(strStatus ?? "").toLowerCase() === "approved" ? "Leave applied and approved." : "Leave applied successfully.",
              strSeverity: "success",
            });
            void fnLoadEmployeeDetail(objEmployee.intEmployeeID);
          }}
        />
      ) : null}

      <AppToast
        blnOpen={Boolean(objToast)}
        strMessage={objToast?.strMessage}
        strSeverity={objToast?.strSeverity}
        onClose={() => setObjToast(null)}
        strControlId="leave.apply-on-behalf.toast"
      />
    </Stack>
  );
}
