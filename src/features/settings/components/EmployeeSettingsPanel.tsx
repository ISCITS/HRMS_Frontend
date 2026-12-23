"use client";

import CancelRoundedIcon from "@mui/icons-material/CancelRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import { Box, Button, Checkbox, FormControlLabel, MenuItem, Paper, Stack, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { useEffect, useMemo, useState } from "react";

import { createApiRequestError } from "@/Common/utils/apiErrorHandler";
import { DottedLoader } from "@/components/shared/BlockingLoader";
import { useActionRights } from "@/features/security/hooks/useActionRights";
import type { EmployeeMasterSettings } from "@/features/employee/types";
import SettingsHeaderActions from "@/features/settings/components/SettingsHeaderActions";
import { settingsService, type EmployeeSettingsFieldDto } from "@/features/settings/services/settingsService";

type Props = {
  onMessage: (strMessage: string, strSeverity: "success" | "error") => void;
  objHeaderActionsContainer?: HTMLElement | null;
};

const sxCard = { p: { xs: 2, md: 2.25 }, borderRadius: "8px", border: "1px solid #dfe9f5", boxShadow: "0 8px 24px rgba(15, 23, 42, 0.04)", backgroundColor: "#fff" } as const;
const sxSubHeading = { fontWeight: 800, color: "#172033", fontSize: "0.98rem", lineHeight: 1.2 } as const;
const sxSubCaption = { color: "#48638d", fontSize: "0.78rem", mb: 1.25, lineHeight: 1.25 } as const;

/**
 * EMPSET01: Settings > Employee. Which Employee Master fields are mandatory or hidden, the employee
 * code format, the probation period used to fill probation / confirmation dates, and the placeholder
 * accepted in a mandatory statutory number that is not yet available.
 */
export default function EmployeeSettingsPanel({ onMessage, objHeaderActionsContainer }: Props) {
  const { canDo } = useActionRights();
  const blnReadOnly = !canDo("settings", "EDIT");
  const [blnLoading, setBlnLoading] = useState(true);
  const [blnSaving, setBlnSaving] = useState(false);
  const [objSaved, setObjSaved] = useState<EmployeeMasterSettings | null>(null);
  const [objConfig, setObjConfig] = useState<EmployeeMasterSettings | null>(null);
  const [lstFields, setLstFields] = useState<EmployeeSettingsFieldDto[]>([]);

  useEffect(() => {
    let blnMounted = true;
    settingsService.getEmployeeConfig()
      .then((objResult) => {
        if (!blnMounted) return;
        setObjSaved(objResult.objConfig);
        setObjConfig(objResult.objConfig);
        setLstFields(objResult.lstFields ?? []);
      })
      .catch(async (objError) => {
        if (blnMounted) onMessage((await createApiRequestError(objError)).message, "error");
      })
      .finally(() => {
        if (blnMounted) setBlnLoading(false);
      });
    return () => {
      blnMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const blnDirty = useMemo(() => JSON.stringify(objConfig) !== JSON.stringify(objSaved), [objConfig, objSaved]);
  const lstTabs = useMemo(() => Array.from(new Set(lstFields.map((objField) => objField.strTab))), [lstFields]);

  function update<TKey extends keyof EmployeeMasterSettings>(strKey: TKey, objValue: EmployeeMasterSettings[TKey]) {
    setObjConfig((objPrevious) => (objPrevious ? { ...objPrevious, [strKey]: objValue } : objPrevious));
  }

  function toggleListValue(strList: "lstMandatoryFields" | "lstHiddenFields", strField: string, blnOn: boolean) {
    setObjConfig((objPrevious) => {
      if (!objPrevious) return objPrevious;
      const lstNext = objPrevious[strList].filter((strItem) => strItem !== strField);
      if (blnOn) lstNext.push(strField);
      const objNext = { ...objPrevious, [strList]: lstNext };
      // A hidden field cannot be mandatory and the other way round.
      if (blnOn) {
        const strOther = strList === "lstMandatoryFields" ? "lstHiddenFields" : "lstMandatoryFields";
        objNext[strOther] = objNext[strOther].filter((strItem) => strItem !== strField);
      }
      return objNext;
    });
  }

  async function handleSave() {
    if (!objConfig) return;
    setBlnSaving(true);
    try {
      const objResult = await settingsService.saveEmployeeConfig(objConfig);
      setObjSaved(objResult.objConfig);
      setObjConfig(objResult.objConfig);
      onMessage("Employee settings saved successfully.", "success");
    } catch (objError) {
      onMessage((await createApiRequestError(objError)).message, "error");
    } finally {
      setBlnSaving(false);
    }
  }

  if (blnLoading || !objConfig) {
    return <Paper variant="outlined" sx={{ ...sxCard, py: 4, display: "grid", placeItems: "center" }}><DottedLoader /></Paper>;
  }

  return (
    <Stack spacing={1.25}>
      {!blnReadOnly ? (
        <SettingsHeaderActions objContainer={objHeaderActionsContainer}>
          <Button className="app-btn app-btn-outline" startIcon={<CancelRoundedIcon />} onClick={() => setObjConfig(objSaved)} disabled={blnSaving || !blnDirty} controlId="settings.employee.cancel.button">Cancel</Button>
          <Button className="app-btn app-btn-primary" startIcon={<SaveRoundedIcon />} onClick={() => void handleSave()} disabled={blnSaving || !blnDirty} controlId="settings.employee.save.button">
            {blnSaving ? "Saving..." : "Save"}
          </Button>
        </SettingsHeaderActions>
      ) : null}

      <Paper id="settings-section-employee-code" variant="outlined" sx={sxCard}>
        <Typography sx={sxSubHeading}>Employee Code and Probation</Typography>
        <Typography sx={sxSubCaption}>Employee code format for new codes, and the probation period used to fill probation and confirmation dates from the joining date.</Typography>
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(4, minmax(0, 220px))" }, alignItems: "center" }}>
          <TextField select size="small" label="Employee Code Format" value={objConfig.strEmployeeCodeFormat} onChange={(objEvent) => update("strEmployeeCodeFormat", objEvent.target.value as EmployeeMasterSettings["strEmployeeCodeFormat"])} disabled={blnReadOnly} inputProps={{ "data-control-id": "settings.employee.code-format.select" }}>
            <MenuItem value="NUMERIC">Numbers only</MenuItem>
            <MenuItem value="ALPHANUMERIC">Letters and numbers</MenuItem>
          </TextField>
          <TextField size="small" type="number" label="Maximum Code Length" value={objConfig.intEmployeeCodeMaxLength} onChange={(objEvent) => update("intEmployeeCodeMaxLength", Math.max(2, Math.min(50, Number(objEvent.target.value) || 8)))} disabled={blnReadOnly || objConfig.strEmployeeCodeFormat !== "NUMERIC"} inputProps={{ min: 2, max: 50, "data-control-id": "settings.employee.code-length.input" }} />
          <FormControlLabel control={<Switch checked={objConfig.blnAutoProbationDates} onChange={(_, blnChecked) => update("blnAutoProbationDates", blnChecked)} disabled={blnReadOnly} />} label="Auto-fill Probation Dates" />
          <TextField size="small" type="number" label="Probation Period (Months)" value={objConfig.intProbationMonths} onChange={(objEvent) => update("intProbationMonths", Math.max(0, Math.min(60, Number(objEvent.target.value) || 0)))} disabled={blnReadOnly || !objConfig.blnAutoProbationDates} inputProps={{ min: 0, max: 60, "data-control-id": "settings.employee.probation-months.input" }} />
        </Box>
        <Typography sx={{ ...sxSubCaption, mt: 1.25, mb: 0 }}>
          Existing employee codes are not checked again unless they are changed. Probation End = joining date + period - 1 day; Tentative Confirmation = joining date + period. Dates already entered are kept.
        </Typography>
      </Paper>

      <Paper id="settings-section-employee-statutory" variant="outlined" sx={sxCard}>
        <Typography sx={sxSubHeading}>Statutory Numbers</Typography>
        <Typography sx={sxSubCaption}>The value HR enters in a mandatory number (PAN, UAN, Aadhaar, PF, ESIC) that is not available yet. PF ECR and ESI reports treat it as missing.</Typography>
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "220px auto" }, alignItems: "center" }}>
          <TextField size="small" label="Placeholder Value" value={objConfig.strStatutoryPlaceholder} onChange={(objEvent) => update("strStatutoryPlaceholder", objEvent.target.value.toUpperCase().replace(/\s/g, "").slice(0, 10))} disabled={blnReadOnly} inputProps={{ "data-control-id": "settings.employee.placeholder.input" }} />
          <FormControlLabel control={<Switch checked={objConfig.blnProtectStatutoryNumbers} onChange={(_, blnChecked) => update("blnProtectStatutoryNumbers", blnChecked)} disabled={blnReadOnly} />} label="Mask saved PAN, UAN and Aadhaar on screen" />
        </Box>
      </Paper>

      <Paper id="settings-section-employee-fields" variant="outlined" sx={sxCard}>
        <Typography sx={sxSubHeading}>Employee Master Fields</Typography>
        <Typography sx={sxSubCaption}>Mandatory fields must be filled before an employee is saved (screen and import). Hidden fields are not shown on the Employee Master screen.</Typography>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>Field</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Tab</TableCell>
              <TableCell sx={{ fontWeight: 700 }} align="center">Mandatory</TableCell>
              <TableCell sx={{ fontWeight: 700 }} align="center">Hidden</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {lstTabs.flatMap((strTab) => lstFields.filter((objField) => objField.strTab === strTab).map((objField) => (
              <TableRow key={objField.strKey} hover>
                <TableCell>{objField.strLabel}</TableCell>
                <TableCell sx={{ color: "#60749b" }}>{objField.strTab}</TableCell>
                <TableCell align="center">
                  <Checkbox size="small" checked={objConfig.lstMandatoryFields.includes(objField.strKey)} onChange={(_, blnChecked) => toggleListValue("lstMandatoryFields", objField.strKey, blnChecked)} disabled={blnReadOnly} inputProps={{ "aria-label": `${objField.strLabel} mandatory` }} />
                </TableCell>
                <TableCell align="center">
                  {objField.blnCanHide ? (
                    <Checkbox size="small" checked={objConfig.lstHiddenFields.includes(objField.strKey)} onChange={(_, blnChecked) => toggleListValue("lstHiddenFields", objField.strKey, blnChecked)} disabled={blnReadOnly} inputProps={{ "aria-label": `${objField.strLabel} hidden` }} />
                  ) : <Typography component="span" sx={{ color: "#94a3b8", fontSize: 12 }}>-</Typography>}
                </TableCell>
              </TableRow>
            )))}
          </TableBody>
        </Table>
      </Paper>
    </Stack>
  );
}
