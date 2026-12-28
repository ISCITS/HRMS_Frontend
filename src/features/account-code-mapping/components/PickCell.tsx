"use client";

import { Autocomplete, Box, TextField, Typography } from "@mui/material";
import { useState } from "react";

export type PickOption = { intID: number; strLabel: string; blnIsActive: boolean };

/** Search field for a GL account or a pay code. An inactive record is offered only where it is already used. */
export function PickField({ strLabel, intValue, lstOptions, onChange, onClose, blnRequired, blnOpenNow, strControlId }: {
  strLabel: string;
  intValue: number | null;
  lstOptions: PickOption[];
  onChange: (intID: number | null) => void;
  onClose?: () => void;
  blnRequired?: boolean;
  blnOpenNow?: boolean;
  strControlId: string;
}) {
  return (
    <Autocomplete
      size="small"
      fullWidth
      openOnFocus={blnOpenNow}
      options={lstOptions.filter((objOption) => objOption.blnIsActive || objOption.intID === intValue)}
      value={lstOptions.find((objOption) => objOption.intID === intValue) ?? null}
      getOptionLabel={(objOption) => objOption.strLabel}
      isOptionEqualToValue={(objOption, objValue) => objOption.intID === objValue.intID}
      renderOption={(objOptionProps, objOption) => <li {...objOptionProps} key={objOption.intID}>{objOption.strLabel}</li>}
      onChange={(_, objOption) => { onChange(objOption?.intID ?? null); onClose?.(); }}
      onBlur={onClose}
      slotProps={{ popper: { style: { minWidth: 340 } } }}
      renderInput={(objParams) => (
        <TextField
          {...objParams}
          className="app-mui-text-field"
          label={blnOpenNow ? undefined : strLabel}
          required={blnRequired}
          autoFocus={blnOpenNow}
          inputProps={{ ...objParams.inputProps, "aria-label": strLabel, "data-controlid": strControlId }}
        />
      )}
    />
  );
}

/** Grid cell that shows the picked value and turns into a search field when clicked. */
export default function PickCell({ strLabel, strText, intValue, lstOptions, blnReadOnly, blnError, onChange, strControlId }: {
  strLabel: string;
  strText: string;
  intValue: number | null;
  lstOptions: PickOption[];
  blnReadOnly: boolean;
  blnError?: boolean;
  onChange: (intID: number | null) => void;
  strControlId: string;
}) {
  const [blnEditing, setBlnEditing] = useState(false);
  if (blnReadOnly) return <>{strText || "-"}</>;
  if (blnEditing) {
    return (
      <Box sx={{ minWidth: 220 }}>
        <PickField strLabel={strLabel} intValue={intValue} lstOptions={lstOptions} onChange={onChange} onClose={() => setBlnEditing(false)} blnOpenNow strControlId={strControlId} />
      </Box>
    );
  }
  return (
    <Box
      component="button"
      type="button"
      aria-label={`${strLabel}: ${strText || "not set"}`}
      onClick={() => setBlnEditing(true)}
      data-controlid={strControlId}
      sx={{
        font: "inherit", textAlign: "left", width: "100%", minWidth: 84, minHeight: 28, px: 1, py: 0.25, cursor: "pointer", borderRadius: "6px", backgroundColor: "#fff",
        border: "1px solid", borderColor: blnError ? "error.main" : "#dce8f6", color: strText ? "inherit" : "text.secondary",
        "&:hover, &:focus-visible": { borderColor: "var(--app-primary-color, #1d5d96)" },
      }}
    >
      {strText || <Typography component="span" sx={{ font: "inherit" }}>Select</Typography>}
    </Box>
  );
}
