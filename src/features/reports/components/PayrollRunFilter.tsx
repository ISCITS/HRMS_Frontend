"use client";

import { MenuItem, TextField } from "@mui/material";
import { useEffect, useMemo } from "react";

import { AutoSelectSingleOption, selectClearAdornment } from "@/Common/components/SelectSingleOptionHelpers";
import { buildRunNameLabels } from "@/features/payroll/utils/payrollRunName";

export type PayrollRunFilterOption = { strValue: string; strLabel: string };

/**
 * "Payroll Run" dropdown for the payroll report screens. It lists the runs of the picked payroll
 * month (the caller passes them already narrowed). When the month has exactly one run it is
 * selected on its own (once: the clear (X) button can unselect it and it is not re-selected);
 * a selected run that is not in the month's list any more is cleared.
 * Only the run name is shown; the code is added only when two listed runs share a name.
 * blnAllowAll adds an "All runs" choice (value ""), which means every run of the month.
 */
export default function PayrollRunFilter({
  strValue,
  lstOptions,
  fnOnChange,
  strControlId,
  strMonth,
  blnOptionsReady = true,
  blnDisabled = false,
  blnAllowAll = true,
  blnRequired = false,
  strLabel = "Payroll Run",
  blnAutoSelectSingle = true,
}: {
  strValue: string;
  lstOptions: PayrollRunFilterOption[];
  fnOnChange: (strValue: string) => void;
  strControlId: string;
  /** The picked payroll month ("YYYY-MM"); auto-select of a single run happens only once a month is picked. */
  strMonth: string;
  /** False while the runs are still loading: nothing is cleared or auto-selected meanwhile. */
  blnOptionsReady?: boolean;
  blnDisabled?: boolean;
  blnAllowAll?: boolean;
  blnRequired?: boolean;
  strLabel?: string;
  /** False where "All runs" means more than the one run, e.g. the month's F&F as well. */
  blnAutoSelectSingle?: boolean;
}) {
  const strOptionsKey = lstOptions.map((objOption) => objOption.strValue).join("\u0001");

  useEffect(() => {
    if (!blnOptionsReady) return;
    if (strValue && !lstOptions.some((objOption) => objOption.strValue === strValue)) {
      fnOnChange("");
    }
    // fnOnChange is a fresh closure on every render; the options key and value are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnOptionsReady, strMonth, strOptionsKey, strValue]);

  const dicNameByValue = useMemo(() => {
    const lstNames = buildRunNameLabels(lstOptions.map((objOption) => objOption.strLabel));
    return new Map(lstOptions.map((objOption, intIndex) => [objOption.strValue, lstNames[intIndex]]));
  }, [lstOptions]);
  const blnNoRuns = blnOptionsReady && Boolean(strMonth) && lstOptions.length === 0;
  // Keeps MUI quiet while the value waits to be cleared by the effect above.
  const strShownValue = lstOptions.some((objOption) => objOption.strValue === strValue) ? strValue : "";

  return (
    <>
    <AutoSelectSingleOption
      lstValues={lstOptions.map((objOption) => objOption.strValue)}
      value={strShownValue}
      onSelect={(strRunValue) => fnOnChange(strRunValue)}
      blnDisabled={!blnAutoSelectSingle || !blnOptionsReady || !strMonth || blnDisabled}
    />
    <TextField
      className="app-mui-text-field"
      size="small"
      select
      label={strLabel}
      value={strShownValue}
      onChange={(objEvent) => fnOnChange(objEvent.target.value)}
      disabled={blnDisabled || blnNoRuns}
      required={blnRequired}
      fullWidth
      InputLabelProps={{ shrink: true }}
      SelectProps={{
        displayEmpty: true,
        renderValue: (objSelected) => {
          const strSelected = String(objSelected ?? "");
          if (!strSelected) return blnNoRuns ? "No payroll run" : blnAllowAll ? "All runs" : "Select payroll run";
          return dicNameByValue.get(strSelected) ?? strSelected;
        },
      }}
      inputProps={{ "data-controlid": strControlId }}
      InputProps={{ endAdornment: selectClearAdornment(strShownValue, () => fnOnChange(""), blnDisabled || blnNoRuns, strLabel) }}
    >
      {blnAllowAll ? <MenuItem value="">All runs</MenuItem> : null}
      {lstOptions.map((objOption) => (
        <MenuItem key={objOption.strValue} value={objOption.strValue}>{dicNameByValue.get(objOption.strValue)}</MenuItem>
      ))}
    </TextField>
    </>
  );
}
