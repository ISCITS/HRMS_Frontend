"use client";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useState } from "react";

import styles from "@/components/master/MasterScreen.module.css";
import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import { friendlyImportReason } from "@/features/attendance/importReviewReason";
import CommonTable from "@/Common/components/CommonTable";
import { dicMasterRowSx } from "@/components/master/MasterListUi";
import { attendanceService } from "@/features/attendance/services/attendanceService";
import type { AttendancePolicyAssignmentEmployee, UnmatchedImportEmployee, UnmatchedImportEmployeeList } from "@/features/attendance/types";

const PAGE_SIZE = 50;
const DEFAULT_STATUS = "PENDING";

const arrStatusColor = { PENDING: "warning", LINKED: "success", IGNORED: "default" } as const;

function formatRange(strFrom: string | null, strTo: string | null) {
  if (!strFrom) return "-";
  return strFrom === strTo || !strTo ? strFrom : `${strFrom} to ${strTo}`;
}

/** Employee codes from attendance and shift import files that are not in the HRMS. HR adds the employee
 *  and links the code (held rows are then applied), or ignores the code. */
export default function UnmatchedImportEmployeesPanel(props: {
  blnCanManage: boolean;
  onChanged?: () => void;
  /** Reports the number of pending codes, for the tab label. */
  onPendingCount?: (intCount: number) => void;
}) {
  const { onPendingCount } = props;
  const [strStatus, setStrStatus] = useState(DEFAULT_STATUS);
  const [objList, setObjList] = useState<UnmatchedImportEmployeeList | null>(null);
  const [strError, setStrError] = useState("");
  const [objNotice, setObjNotice] = useState<{ strSeverity: "success" | "warning" | "info"; strMessage: string; objChooseTarget?: UnmatchedImportEmployee } | null>(null);
  const [blnWorking, setBlnWorking] = useState(false);
  const [objIgnoreTarget, setObjIgnoreTarget] = useState<UnmatchedImportEmployee | null>(null);
  const [strReason, setStrReason] = useState("");
  // Link dialog: by default the employee already carrying this code; HR can pick a different one
  // (the usual case when the machine code differs from the HRMS employee code).
  const [objLinkTarget, setObjLinkTarget] = useState<UnmatchedImportEmployee | null>(null);
  const [intLinkEmployeeID, setIntLinkEmployeeID] = useState<number | "">("");
  const [strLinkError, setStrLinkError] = useState("");
  const [lstEmployees, setLstEmployees] = useState<AttendancePolicyAssignmentEmployee[]>([]);

  // The backend caps a page at 100 rows: pull every page and let the grid paginate, sort and filter.
  const load = useCallback(async () => {
    try {
      setStrError("");
      const objFirst = await attendanceService.listUnmatchedImportEmployees(strStatus || undefined, undefined, 1, 100);
      const lstAll = [...objFirst.lstItems];
      for (let intNext = 2; lstAll.length < objFirst.intTotal && intNext <= 50; intNext += 1) {
        const objNext = await attendanceService.listUnmatchedImportEmployees(strStatus || undefined, undefined, intNext, 100);
        if (objNext.lstItems.length === 0) break;
        lstAll.push(...objNext.lstItems);
      }
      setObjList({ ...objFirst, lstItems: lstAll });
      if (strStatus === "PENDING") onPendingCount?.(objFirst.intTotal);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load unmatched employees.");
    }
  }, [strStatus, onPendingCount]);

  useEffect(() => {
    void load();
  }, [load]);

  const openLinkDialog = (objItem: UnmatchedImportEmployee) => {
    setObjLinkTarget(objItem);
    setIntLinkEmployeeID("");
    setStrLinkError("");
    if (lstEmployees.length === 0) {
      attendanceService.listPolicyAssignmentEmployees({}).then(setLstEmployees).catch(() => setStrLinkError("Unable to load the employee list. You can still link by matching employee code."));
    }
  };

  const strNotFoundPattern = /No employee with code|not in HRMS yet/i;

  // Links the code (to the picked employee, or the one carrying the same code) and reports in plain words.
  const runLink = async (objItem: UnmatchedImportEmployee, intEmployeeID?: number): Promise<{ blnNotFound: boolean; strError: string }> => {
    setBlnWorking(true);
    setObjNotice(null);
    try {
      const objResult = await attendanceService.linkUnmatchedImportEmployee(objItem.intID, intEmployeeID);
      const strCode = objItem.strEmployeeCode;
      if (objResult.intRowsFound === 0) {
        setObjNotice({ strSeverity: "success", strMessage: `Employee ${strCode} is linked. There was no held attendance to map. If this code came from a shift import, please import that file again.` });
      } else if (objResult.intRowsNotApplied === 0) {
        setObjNotice({ strSeverity: "success", strMessage: `Employee ${strCode} found in HRMS. Attendance mapped successfully for ${objResult.intRowsApplied} day(s).` });
      } else {
        const lstReasons = Array.from(new Set(objResult.lstNotApplied.map((objRow) => friendlyImportReason(objRow.strMessage)))).slice(0, 3).join(" ");
        setObjNotice({ strSeverity: "warning", strMessage: `Employee ${strCode} is linked. Attendance mapped for ${objResult.intRowsApplied} of ${objResult.intRowsFound} day(s). ${objResult.intRowsNotApplied} day(s) could not be mapped and are in Skipped rows. ${lstReasons}` });
      }
      setObjLinkTarget(null);
      await load();
      props.onChanged?.();
      return { blnNotFound: false, strError: "" };
    } catch (objError) {
      const strMessage = objError instanceof Error ? objError.message : "Unable to link this employee code.";
      return { blnNotFound: strNotFoundPattern.test(strMessage), strError: strMessage };
    } finally {
      setBlnWorking(false);
    }
  };

  // "Link & apply" on a row: try the employee with the same code right away.
  const quickLink = async (objItem: UnmatchedImportEmployee) => {
    const objOutcome = await runLink(objItem);
    if (objOutcome.blnNotFound) {
      setObjNotice({ strSeverity: "warning", strMessage: `Employee ${objItem.strEmployeeCode} is not in HRMS yet. Please add the employee in HRMS first, then click Link & apply again.`, objChooseTarget: objItem });
    } else if (objOutcome.strError) {
      setObjNotice({ strSeverity: "warning", strMessage: objOutcome.strError });
    }
  };

  // Dialog: link to a different employee (machine code differs from the HRMS employee code).
  const link = async () => {
    if (!objLinkTarget) return;
    setStrLinkError("");
    const objOutcome = await runLink(objLinkTarget, intLinkEmployeeID === "" ? undefined : intLinkEmployeeID);
    if (objOutcome.blnNotFound) setStrLinkError(`Employee ${objLinkTarget.strEmployeeCode} is not in HRMS yet. Please add the employee first, or choose an existing employee below.`);
    else if (objOutcome.strError) setStrLinkError(objOutcome.strError);
  };

  const ignore = async () => {
    if (!objIgnoreTarget) return;
    setBlnWorking(true);
    setStrError("");
    try {
      await attendanceService.ignoreUnmatchedImportEmployee(objIgnoreTarget.intID, strReason.trim());
      setObjIgnoreTarget(null);
      setStrReason("");
      await load();
      props.onChanged?.();
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to ignore this employee code.");
    } finally {
      setBlnWorking(false);
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: "10px", display: "flex", flexDirection: "column", flex: "1 1 auto", minHeight: 0 }} data-control-id="attendance-unmatched.panel">
      <Stack direction={{ xs: "column", md: "row" }} spacing={2} alignItems={{ md: "center" }} justifyContent="space-between" mb={1.5}>
        <Box>
          <Typography variant="subtitle1" fontWeight={700}>Employees in import files not found in HRMS</Typography>
          <Typography variant="body2" color="text.secondary">
            Attendance for these codes is held safely from every file imported. Linking a code applies all held days across all files at once.
          </Typography>
        </Box>
      </Stack>
      <Alert severity="info" sx={{ mb: 1.5 }}>
        <b>How to resolve:</b> (1) Employee is new? Add them in HRMS first. (2) Click <b>Link &amp; apply</b>. It uses the employee with the same code; if the machine code differs, you can choose a different employee. (3) Not a staff member (visitor, old badge)? Click <b>Ignore</b>.
      </Alert>
      {strError ? <Alert severity="error" sx={{ mb: 1 }}>{strError}</Alert> : null}
      {objNotice ? (
        <Alert
          severity={objNotice.strSeverity} sx={{ mb: 1 }} onClose={() => setObjNotice(null)}
          action={objNotice.objChooseTarget ? <Button size="small" color="inherit" onClick={() => { const objTarget = objNotice.objChooseTarget; setObjNotice(null); if (objTarget) openLinkDialog(objTarget); }}>Link to a different employee</Button> : undefined}
          data-control-id="attendance-unmatched.notice"
        >{objNotice.strMessage}</Alert>
      ) : null}
      <CommonTable
        columns={[
          { field: "code", headerName: "Employee code", width: 150, sortAccessor: (objRow) => objRow.codeSort },
          { field: "status", headerName: "Status", width: 120, sortAccessor: (objRow) => objRow.statusSort },
          { field: "rows", headerName: "Held rows", width: 110, align: "right", sortAccessor: (objRow) => objRow.rowsSort },
          { field: "dates", headerName: "Dates", width: 200, sortAccessor: (objRow) => objRow.datesSort },
          { field: "file", headerName: "Last file", width: 220 },
          { field: "action", headerName: "Action", width: 240, sortable: false, filterable: false },
        ]}
        toolbarLeft={
          <TextField
            select size="small" label="Status" value={strStatus}
            onChange={(objEvent) => setStrStatus(objEvent.target.value)}
            SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }} sx={{ minWidth: 140 }}
            data-control-id="attendance-unmatched.status.select"
          >
            <MenuItem value="PENDING">Pending</MenuItem>
            <MenuItem value="LINKED">Linked</MenuItem>
            <MenuItem value="IGNORED">Ignored</MenuItem>
            <MenuItem value="">All</MenuItem>
          </TextField>
        }
        rows={(objList?.lstItems ?? []).map((objItem) => ({
          intID: objItem.intID,
          code: <Box component="span" sx={{ fontWeight: 700 }}>{objItem.strEmployeeCode}</Box>,
          codeSort: objItem.strEmployeeCode,
          status: <Chip size="small" label={objItem.strStatus} color={arrStatusColor[objItem.strStatus]} />,
          statusSort: objItem.strStatus,
          rows: objItem.intOpenRowCount,
          rowsSort: objItem.intOpenRowCount,
          dates: formatRange(objItem.dtFirstWorkDate, objItem.dtLastWorkDate),
          datesSort: objItem.dtFirstWorkDate ?? "",
          file: objItem.strLastFileName ?? "-",
          action: props.blnCanManage && objItem.strStatus === "PENDING" ? (
            <Stack direction="row" spacing={1}>
              <Button size="small" className={styles.primaryButton} disabled={blnWorking} onClick={() => void quickLink(objItem)} data-control-id={`attendance-unmatched.${objItem.intID}.link.button`}>Link &amp; apply</Button>
              <Button size="small" className={styles.secondaryButton} disabled={blnWorking} onClick={() => setObjIgnoreTarget(objItem)} data-control-id={`attendance-unmatched.${objItem.intID}.ignore.button`}>Ignore</Button>
            </Stack>
          ) : (objItem.strResolutionRemarks ?? ""),
        }))}
        rowIdField="intID"
        defaultPageSize={25}
        pageSizeOptions={[10, 25, 50, 100]}
        showPaginationSummary
        minTableWidth={1000}
        persistState={false}
        emptyMessage="No employee codes in this list. Everything imported is matched."
        testIdPrefix="attendance-unmatched.list"
        hideRowClickHint
        getRowSx={() => dicMasterRowSx}
        sx={{ p: 0, boxShadow: "none", background: "transparent" }}
      />

      <Dialog open={objLinkTarget !== null} onClose={() => !blnWorking && setObjLinkTarget(null)} fullWidth maxWidth="sm">
        <DialogTitle>Link {objLinkTarget?.strEmployeeCode}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            {objLinkTarget?.intOpenRowCount ?? 0} held attendance row(s)
            {objLinkTarget?.dtFirstWorkDate ? ` (${formatRange(objLinkTarget.dtFirstWorkDate, objLinkTarget.dtLastWorkDate)})` : ""} will be applied to the employee you choose.
          </Typography>
          {strLinkError ? <Alert severity="error" sx={{ mb: 1.5 }}>{strLinkError}</Alert> : null}
          <CommonSearchableSelect
            className="app-mui-text-field" controlId="attendance-unmatched.link.employee.select"
            label="Employee" value={intLinkEmployeeID} onChange={(intValue) => setIntLinkEmployeeID(intValue === "" ? "" : Number(intValue))}
            placeholder={`Same code (${objLinkTarget?.strEmployeeCode ?? ""}). Or search to choose another`} showSearchIcon={false} fullWidth
            options={lstEmployees.map((objEmployee) => ({ intID: objEmployee.intEmployeeID, strLabel: `${objEmployee.strEmployeeCode} - ${objEmployee.strEmployeeName}` }))}
          />
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
            Leave empty to use the employee whose HRMS code is exactly {objLinkTarget?.strEmployeeCode}.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setObjLinkTarget(null)} disabled={blnWorking}>Cancel</Button>
          <Button variant="contained" disabled={blnWorking} onClick={() => void link()} data-control-id="attendance-unmatched.link.confirm.button">{blnWorking ? "Applying..." : "Link & apply"}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={objIgnoreTarget !== null} onClose={() => setObjIgnoreTarget(null)} fullWidth maxWidth="xs">
        <DialogTitle>Ignore {objIgnoreTarget?.strEmployeeCode}</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus fullWidth multiline minRows={2} margin="dense" label="Reason" value={strReason}
            onChange={(objEvent) => setStrReason(objEvent.target.value)}
            helperText="Held rows are ignored and future imports will not raise exceptions for this code."
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setObjIgnoreTarget(null)}>Cancel</Button>
          <Button variant="contained" disabled={blnWorking || strReason.trim().length < 3} onClick={() => void ignore()}>Ignore code</Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
