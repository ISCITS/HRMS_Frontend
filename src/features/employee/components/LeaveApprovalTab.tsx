"use client";

import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import {
  Alert,
  Autocomplete,
  Box,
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
import { useEffect, useRef, useState, type MutableRefObject } from "react";

import {
  masterApiService,
  type EmployeeLeaveApproverApiRecord,
  type EmployeeLeaveApproverOptionApiRecord
} from "@/services/master/MasterApiService";

// LEAVEAPPR01: Employee Master > Leave Approval tab. Level 1 / Level 2 leave approvers for this
// employee. They are used only when Settings > Leave "Leave Approval Runs From" is Employee.
// The tab has no Save of its own: it keeps its values in refDraft and the Employee Master's main
// Save validates (validateLeaveApprovalDraft) and saves them with the rest of the employee.

type ApproverOption = EmployeeLeaveApproverOptionApiRecord;

export type LeaveApprovalDraft = {
  intEmployeeID: number | null;
  intLevels: 1 | 2;
  objLevel1: ApproverOption | null;
  objLevel2: ApproverOption | null;
  strSource: "LEAVE_TYPE" | "EMPLOYEE";
  blnDirty: boolean;
};

export type LeaveApprovalErrors = { level1?: string; level2?: string };

// Both approvers empty = no employee-wise approval (the saved row is removed).
export function validateLeaveApprovalDraft(objDraft: LeaveApprovalDraft): LeaveApprovalErrors {
  const dicErrors: LeaveApprovalErrors = {};
  const blnAnyPicked = Boolean(objDraft.objLevel1) || (objDraft.intLevels === 2 && Boolean(objDraft.objLevel2));
  if (!blnAnyPicked) return dicErrors;
  if (!objDraft.objLevel1) dicErrors.level1 = "Level 1 Approver is required.";
  if (objDraft.intLevels === 2 && !objDraft.objLevel2) dicErrors.level2 = "Level 2 Approver is required.";
  if (objDraft.intLevels === 2 && objDraft.objLevel1 && objDraft.objLevel2 && objDraft.objLevel1.intEmployeeID === objDraft.objLevel2.intEmployeeID) {
    dicErrors.level2 = "Level 1 and Level 2 Approvers must be different.";
  }
  return dicErrors;
}

type LeaveApprovalTabProps = {
  intEmployeeID: number | null;
  strEmployeeName: string;
  blnViewOnly: boolean;
  blnSaving: boolean;
  refDraft: MutableRefObject<LeaveApprovalDraft | null>;
  dicErrors: LeaveApprovalErrors;
  fnClearErrors: () => void;
};

function formatApprover(objOption: ApproverOption | null) {
  if (!objOption) return "";
  const strName = objOption.strFullName || `Employee ${objOption.intEmployeeID}`;
  return objOption.strEmployeeCode ? `${strName} (${objOption.strEmployeeCode})` : strName;
}

export default function LeaveApprovalTab({
  intEmployeeID,
  strEmployeeName,
  blnViewOnly,
  blnSaving,
  refDraft,
  dicErrors,
  fnClearErrors
}: LeaveApprovalTabProps) {
  const [blnLoading, setBlnLoading] = useState(false);
  const [intLevels, setIntLevels] = useState<1 | 2>(1);
  const [objLevel1, setObjLevel1] = useState<ApproverOption | null>(null);
  const [objLevel2, setObjLevel2] = useState<ApproverOption | null>(null);
  const [strSource, setStrSource] = useState<"LEAVE_TYPE" | "EMPLOYEE">("LEAVE_TYPE");
  const [lstOptions, setLstOptions] = useState<ApproverOption[]>([]);
  const [blnSearching, setBlnSearching] = useState(false);
  const refSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function applyDraft(objDraft: LeaveApprovalDraft) {
    setIntLevels(objDraft.intLevels);
    setObjLevel1(objDraft.objLevel1);
    setObjLevel2(objDraft.objLevel2);
    setStrSource(objDraft.strSource);
  }

  function recordToDraft(objRecord: EmployeeLeaveApproverApiRecord): LeaveApprovalDraft {
    return {
      intEmployeeID,
      intLevels: objRecord.intApprovalLevels === 2 ? 2 : 1,
      objLevel1: objRecord.objLevel1Approver,
      objLevel2: objRecord.objLevel2Approver,
      strSource: objRecord.strLeaveApprovalSource === "EMPLOYEE" ? "EMPLOYEE" : "LEAVE_TYPE",
      blnDirty: false,
    };
  }

  // Coming back to the tab keeps unsaved picks; otherwise load the saved configuration.
  useEffect(() => {
    const objExisting = refDraft.current;
    if (objExisting && objExisting.intEmployeeID === intEmployeeID) {
      applyDraft(objExisting);
      return;
    }
    if (!intEmployeeID) {
      refDraft.current = { intEmployeeID: null, intLevels: 1, objLevel1: null, objLevel2: null, strSource: "LEAVE_TYPE", blnDirty: false };
      return;
    }
    let blnMounted = true;
    setBlnLoading(true);
    masterApiService.getEmployeeLeaveApprover(intEmployeeID)
      .then((objResult) => {
        if (!blnMounted || !objResult.Data) return;
        const objDraft = recordToDraft(objResult.Data);
        refDraft.current = objDraft;
        applyDraft(objDraft);
      })
      .catch(() => undefined)
      .finally(() => { if (blnMounted) setBlnLoading(false); });
    return () => { blnMounted = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intEmployeeID]);

  function updateDraft(dicPatch: Partial<Pick<LeaveApprovalDraft, "intLevels" | "objLevel1" | "objLevel2">>) {
    const objCurrent: LeaveApprovalDraft = refDraft.current ?? { intEmployeeID, intLevels, objLevel1, objLevel2, strSource, blnDirty: false };
    refDraft.current = { ...objCurrent, ...dicPatch, blnDirty: true };
    if (dicPatch.intLevels !== undefined) setIntLevels(dicPatch.intLevels);
    if ("objLevel1" in dicPatch) setObjLevel1(dicPatch.objLevel1 ?? null);
    if ("objLevel2" in dicPatch) setObjLevel2(dicPatch.objLevel2 ?? null);
    fnClearErrors();
  }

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

  function renderApproverField(strLabel: string, objValue: ApproverOption | null, strKey: "objLevel1" | "objLevel2", strError: string | undefined, strControlID: string) {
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
        onChange={(_objEvent, objOption) => updateDraft({ [strKey]: objOption })}
        disabled={blnViewOnly || blnSaving}
        fullWidth
        renderInput={(objParams) => (
          <TextField
            {...objParams}
            className="app-mui-text-field"
            size="small"
            label={strLabel}
            required={intLevels === 2}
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
            <Typography sx={{ fontWeight: 600, color: "#475569", fontSize: "0.9rem" }}>Approval Levels</Typography>
            <RadioGroup row value={String(intLevels)} onChange={(objEvent) => updateDraft({ intLevels: objEvent.target.value === "2" ? 2 : 1 })} data-control-id="employee.editor.leave-approval.levels.radio">
              <FormControlLabel value="1" control={<Radio />} label="Single Level" disabled={blnViewOnly || blnSaving} />
              <FormControlLabel value="2" control={<Radio />} label="Two Levels" disabled={blnViewOnly || blnSaving} />
            </RadioGroup>
          </Box>
          {renderApproverField("Level 1 Approver", objLevel1, "objLevel1", dicErrors.level1, "employee.editor.leave-approval.level1.autocomplete")}
          {intLevels === 2 ? renderApproverField("Level 2 Approver", objLevel2, "objLevel2", dicErrors.level2, "employee.editor.leave-approval.level2.autocomplete") : null}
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
        </Stack>
      )}
    </Box>
  );
}
