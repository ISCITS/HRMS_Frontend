"use client";

import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  FormControlLabel,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography
} from "@mui/material";
import { useEffect, useRef, useState } from "react";

import {
  masterApiService,
  type EmployeeLeaveApproverApiRecord,
  type EmployeeLeaveApproverOptionApiRecord
} from "@/services/master/MasterApiService";

// LEAVEAPPR01: Employee Master > Leave Approval tab. Level 1 / Level 2 leave approvers for this
// employee. They are used only when Settings > Leave "Leave Approval Runs From" is Employee.

type LeaveApprovalTabProps = {
  intEmployeeID: number | null;
  strEmployeeName: string;
  blnViewOnly: boolean;
  fnEnsureEmployeeRecordForTabSave: () => Promise<number>;
  fnShowAlert: (strSeverity: "success" | "error", strMessage: string) => void;
};

type ApproverOption = EmployeeLeaveApproverOptionApiRecord;

function formatApprover(objOption: ApproverOption | null) {
  if (!objOption) return "";
  const strName = objOption.strFullName || `Employee ${objOption.intEmployeeID}`;
  return objOption.strEmployeeCode ? `${strName} (${objOption.strEmployeeCode})` : strName;
}

export default function LeaveApprovalTab({
  intEmployeeID,
  strEmployeeName,
  blnViewOnly,
  fnEnsureEmployeeRecordForTabSave,
  fnShowAlert
}: LeaveApprovalTabProps) {
  const [blnLoading, setBlnLoading] = useState(false);
  const [blnSaving, setBlnSaving] = useState(false);
  const [intLevels, setIntLevels] = useState<1 | 2>(1);
  const [objLevel1, setObjLevel1] = useState<ApproverOption | null>(null);
  const [objLevel2, setObjLevel2] = useState<ApproverOption | null>(null);
  const [strSource, setStrSource] = useState<"LEAVE_TYPE" | "EMPLOYEE">("LEAVE_TYPE");
  const [lstOptions, setLstOptions] = useState<ApproverOption[]>([]);
  const [blnSearching, setBlnSearching] = useState(false);
  const [dicErrors, setDicErrors] = useState<{ level1?: string; level2?: string }>({});
  const refSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function applyRecord(objRecord: EmployeeLeaveApproverApiRecord) {
    setIntLevels(objRecord.intApprovalLevels === 2 ? 2 : 1);
    setObjLevel1(objRecord.objLevel1Approver);
    setObjLevel2(objRecord.objLevel2Approver);
    setStrSource(objRecord.strLeaveApprovalSource === "EMPLOYEE" ? "EMPLOYEE" : "LEAVE_TYPE");
  }

  useEffect(() => {
    if (!intEmployeeID) return;
    let blnMounted = true;
    setBlnLoading(true);
    masterApiService.getEmployeeLeaveApprover(intEmployeeID)
      .then((objResult) => { if (blnMounted && objResult.Data) applyRecord(objResult.Data); })
      .catch(() => undefined)
      .finally(() => { if (blnMounted) setBlnLoading(false); });
    return () => { blnMounted = false; };
  }, [intEmployeeID]);

  function searchOptions(strSearch: string) {
    if (refSearchTimer.current) clearTimeout(refSearchTimer.current);
    refSearchTimer.current = setTimeout(() => {
      setBlnSearching(true);
      masterApiService.searchEmployeeLeaveApproverOptions(strSearch.trim())
        .then((objResult) => setLstOptions((objResult.Data ?? []).filter((objOption) => objOption.intEmployeeID !== intEmployeeID)))
        .catch(() => setLstOptions([]))
        .finally(() => setBlnSearching(false));
    }, 300);
  }

  useEffect(() => {
    searchOptions("");
    return () => { if (refSearchTimer.current) clearTimeout(refSearchTimer.current); };
    // Initial list only; typing re-searches.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSave() {
    const dicNextErrors: { level1?: string; level2?: string } = {};
    if (!objLevel1) dicNextErrors.level1 = "Level 1 Approver is required.";
    if (intLevels === 2 && !objLevel2) dicNextErrors.level2 = "Level 2 Approver is required.";
    if (intLevels === 2 && objLevel1 && objLevel2 && objLevel1.intEmployeeID === objLevel2.intEmployeeID) {
      dicNextErrors.level2 = "Level 1 and Level 2 Approvers must be different.";
    }
    setDicErrors(dicNextErrors);
    if (Object.keys(dicNextErrors).length > 0) return;
    setBlnSaving(true);
    try {
      const intSavedEmployeeID = intEmployeeID ?? await fnEnsureEmployeeRecordForTabSave();
      const objResult = await masterApiService.saveEmployeeLeaveApprover(intSavedEmployeeID, {
        intApprovalLevels: intLevels,
        intLevel1ApproverEmployeeID: objLevel1?.intEmployeeID ?? null,
        intLevel2ApproverEmployeeID: intLevels === 2 ? objLevel2?.intEmployeeID ?? null : null,
      });
      if (objResult.Data) applyRecord(objResult.Data);
      fnShowAlert("success", "Leave approval saved successfully.");
    } catch (objError) {
      fnShowAlert("error", objError instanceof Error && objError.message ? objError.message : "Unable to save leave approval.");
    } finally {
      setBlnSaving(false);
    }
  }

  function renderApproverField(strLabel: string, objValue: ApproverOption | null, fnSet: (objOption: ApproverOption | null) => void, strError: string | undefined, strControlID: string) {
    const lstMerged = objValue && !lstOptions.some((objOption) => objOption.intEmployeeID === objValue.intEmployeeID)
      ? [objValue, ...lstOptions]
      : lstOptions;
    return (
      <Autocomplete
        options={lstMerged}
        value={objValue}
        loading={blnSearching}
        getOptionLabel={formatApprover}
        isOptionEqualToValue={(objA, objB) => objA.intEmployeeID === objB.intEmployeeID}
        filterOptions={(lstItems) => lstItems}
        onInputChange={(_objEvent, strValue, strReason) => { if (strReason === "input") searchOptions(strValue); }}
        onChange={(_objEvent, objOption) => { fnSet(objOption); setDicErrors({}); }}
        disabled={blnViewOnly || blnSaving}
        fullWidth
        renderInput={(objParams) => (
          <TextField
            {...objParams}
            className="app-mui-text-field"
            size="small"
            label={strLabel}
            required
            error={Boolean(strError)}
            helperText={strError ?? (objValue && objValue.blnIsActive === false ? "This approver is no longer active. Please select another." : undefined)}
            inputProps={{ ...objParams.inputProps, "data-control-id": strControlID }}
          />
        )}
      />
    );
  }

  const lstSequence = [
    strEmployeeName.trim() || "Employee",
    ...(objLevel1 ? [objLevel1.strFullName || "Level 1"] : []),
    ...(intLevels === 2 && objLevel2 ? [objLevel2.strFullName || "Level 2"] : []),
  ];

  return (
    <Box sx={{ p: 2, border: "1px solid #e2e8f0", borderRadius: "12px", bgcolor: "#fff", maxWidth: 900 }} data-control-id="employee.editor.leave-approval.panel">
      <Box sx={{ px: 2, py: 1.5, borderRadius: "8px", bgcolor: "var(--app-primary-color, #0f3d87)", color: "#fff", mb: 2 }}>
        <Typography sx={{ fontWeight: 700, fontSize: "1.05rem" }}>Leave Approval Configuration</Typography>
      </Box>
      {strSource === "LEAVE_TYPE" ? (
        <Alert severity="info" sx={{ mb: 2 }}>
          Settings &gt; Leave &quot;Leave Approval Runs From&quot; is set to Leave Type, so these approvers are saved but not used until it is set to Employee.
        </Alert>
      ) : null}
      {blnLoading ? (
        <Stack alignItems="center" sx={{ py: 4 }}><CircularProgress size={28} /></Stack>
      ) : (
        <Stack spacing={2}>
          <Box>
            <Typography sx={{ fontWeight: 600, color: "#475569", fontSize: "0.9rem" }}>Approval Levels *</Typography>
            <RadioGroup row value={String(intLevels)} onChange={(objEvent) => { setIntLevels(objEvent.target.value === "2" ? 2 : 1); setDicErrors({}); }} data-control-id="employee.editor.leave-approval.levels.radio">
              <FormControlLabel value="1" control={<Radio />} label="Single Level" disabled={blnViewOnly || blnSaving} />
              <FormControlLabel value="2" control={<Radio />} label="Two Levels" disabled={blnViewOnly || blnSaving} />
            </RadioGroup>
          </Box>
          {renderApproverField("Level 1 Approver", objLevel1, setObjLevel1, dicErrors.level1, "employee.editor.leave-approval.level1.autocomplete")}
          {intLevels === 2 ? renderApproverField("Level 2 Approver", objLevel2, setObjLevel2, dicErrors.level2, "employee.editor.leave-approval.level2.autocomplete") : null}
          <Divider />
          <Box>
            <Typography sx={{ color: "#64748b", fontSize: "0.9rem", mb: 1 }}>Approval sequence</Typography>
            <Stack direction="row" alignItems="center" justifyContent="center" flexWrap="wrap" useFlexGap spacing={1}>
              {lstSequence.map((strStep, intIndex) => (
                <Stack key={`${strStep}-${intIndex}`} direction="row" alignItems="center" spacing={1}>
                  <Chip label={strStep} sx={{ borderRadius: "8px", bgcolor: "#eaf2ff", color: "#1e3a8a", fontWeight: 500, height: 36 }} />
                  <ArrowForwardRoundedIcon fontSize="small" sx={{ color: "#64748b" }} />
                </Stack>
              ))}
              <Chip label="Approved" size="small" sx={{ bgcolor: "#dcfce7", color: "#15803d", fontWeight: 700 }} />
            </Stack>
          </Box>
          {!blnViewOnly ? (
            <Stack direction="row" justifyContent="flex-end">
              <Button
                variant="contained"
                size="small"
                className="app-btn app-btn-primary"
                startIcon={blnSaving ? <CircularProgress size={16} color="inherit" /> : <SaveRoundedIcon />}
                disabled={blnSaving}
                onClick={() => void handleSave()}
                data-control-id="employee.editor.leave-approval.save.button"
              >
                {blnSaving ? "Saving..." : "Save"}
              </Button>
            </Stack>
          ) : null}
        </Stack>
      )}
    </Box>
  );
}
