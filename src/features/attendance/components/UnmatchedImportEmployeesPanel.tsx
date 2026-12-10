"use client";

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
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useState } from "react";

import { attendanceService } from "@/features/attendance/services/attendanceService";
import type { UnmatchedImportEmployee, UnmatchedImportEmployeeList } from "@/features/attendance/types";

const arrStatusColor = { PENDING: "warning", LINKED: "success", IGNORED: "default" } as const;

function formatRange(strFrom: string | null, strTo: string | null) {
  if (!strFrom) return "-";
  return strFrom === strTo || !strTo ? strFrom : `${strFrom} to ${strTo}`;
}

/** Employee codes from attendance and shift import files that are not in the HRMS. HR adds the employee
 *  and links the code (held rows are then applied), or ignores the code. */
export default function UnmatchedImportEmployeesPanel(props: { blnCanManage: boolean; onChanged?: () => void }) {
  const [strStatus, setStrStatus] = useState("PENDING");
  const [objList, setObjList] = useState<UnmatchedImportEmployeeList | null>(null);
  const [strError, setStrError] = useState("");
  const [strInfo, setStrInfo] = useState("");
  const [blnWorking, setBlnWorking] = useState(false);
  const [objIgnoreTarget, setObjIgnoreTarget] = useState<UnmatchedImportEmployee | null>(null);
  const [strReason, setStrReason] = useState("");

  const load = useCallback(async () => {
    try {
      setStrError("");
      setObjList(await attendanceService.listUnmatchedImportEmployees(strStatus || undefined, undefined, 1, 100));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load unmatched employees.");
    }
  }, [strStatus]);

  useEffect(() => {
    void load();
  }, [load]);

  const link = async (objItem: UnmatchedImportEmployee) => {
    setBlnWorking(true);
    setStrError("");
    setStrInfo("");
    try {
      const objResult = await attendanceService.linkUnmatchedImportEmployee(objItem.intID);
      setStrInfo(
        objResult.intRowsFound === 0
          ? `${objItem.strEmployeeCode}: linked. No attendance rows were held; for a shift import, import the file again.`
          : `${objItem.strEmployeeCode}: ${objResult.intRowsApplied} of ${objResult.intRowsFound} held row(s) applied` +
            (objResult.intRowsNotApplied ? `; ${objResult.intRowsNotApplied} remain as exceptions.` : "."),
      );
      await load();
      props.onChanged?.();
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to link this employee code.");
    } finally {
      setBlnWorking(false);
    }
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
    <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: "10px" }} data-control-id="attendance-unmatched.panel">
      <Stack direction="row" spacing={2} alignItems="center" justifyContent="space-between" mb={1}>
        <Box>
          <Typography variant="subtitle1" fontWeight={600}>Employees in import files not found in HRMS</Typography>
          <Typography variant="body2" color="text.secondary">
            Add the employee in HRMS, then use Link &amp; apply to bring their held attendance in. Ignore codes that are not staff.
          </Typography>
        </Box>
        <TextField select size="small" label="Status" value={strStatus} onChange={(objEvent) => setStrStatus(objEvent.target.value)} sx={{ minWidth: 140 }}>
          <MenuItem value="PENDING">Pending</MenuItem>
          <MenuItem value="LINKED">Linked</MenuItem>
          <MenuItem value="IGNORED">Ignored</MenuItem>
          <MenuItem value="">All</MenuItem>
        </TextField>
      </Stack>
      {strError ? <Alert severity="error" sx={{ mb: 1 }}>{strError}</Alert> : null}
      {strInfo ? <Alert severity="info" sx={{ mb: 1 }}>{strInfo}</Alert> : null}
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Employee code</TableCell>
            <TableCell>Status</TableCell>
            <TableCell align="right">Held rows</TableCell>
            <TableCell>Dates</TableCell>
            <TableCell>Last file</TableCell>
            <TableCell align="right">Action</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {(objList?.lstItems ?? []).map((objItem) => (
            <TableRow key={objItem.intID}>
              <TableCell>{objItem.strEmployeeCode}</TableCell>
              <TableCell><Chip size="small" label={objItem.strStatus} color={arrStatusColor[objItem.strStatus]} /></TableCell>
              <TableCell align="right">{objItem.intOpenRowCount}</TableCell>
              <TableCell>{formatRange(objItem.dtFirstWorkDate, objItem.dtLastWorkDate)}</TableCell>
              <TableCell>{objItem.strLastFileName ?? "-"}</TableCell>
              <TableCell align="right">
                {props.blnCanManage && objItem.strStatus === "PENDING" ? (
                  <Stack direction="row" spacing={1} justifyContent="flex-end">
                    <Button size="small" variant="contained" disabled={blnWorking} onClick={() => void link(objItem)}>Link &amp; apply</Button>
                    <Button size="small" variant="outlined" disabled={blnWorking} onClick={() => setObjIgnoreTarget(objItem)}>Ignore</Button>
                  </Stack>
                ) : objItem.strResolutionRemarks ?? ""}
              </TableCell>
            </TableRow>
          ))}
          {objList && objList.lstItems.length === 0 ? (
            <TableRow><TableCell colSpan={6} align="center">No employee codes in this list.</TableCell></TableRow>
          ) : null}
        </TableBody>
      </Table>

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
