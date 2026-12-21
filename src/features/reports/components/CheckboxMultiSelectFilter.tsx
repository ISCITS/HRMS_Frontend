"use client";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import { Box, Checkbox, IconButton, InputAdornment, ListItemText, ListSubheader, MenuItem, TextField, type SelectChangeEvent } from "@mui/material";
import { useMemo, useState, type ChangeEventHandler, type HTMLAttributes } from "react";
import { getSingleOptionKey, useAutoSelectSingleOption } from "@/Common/hooks/useAutoSelectSingleOption";

export type CheckboxMultiSelectOption = { strValue: string; strLabel: string };

const SELECT_ALL_SENTINEL = "__ALL__";
const filterCheckboxSx = {
  color: "var(--app-primary-color)",
  "&.Mui-checked, &.MuiCheckbox-indeterminate": { color: "var(--app-primary-color)" },
};

export default function CheckboxMultiSelectFilter(objProps: {
  strLabel: string;
  strValue: string;
  lstOptions: CheckboxMultiSelectOption[];
  fnOnChange: (strValue: string) => void;
  blnDisabled?: boolean;
  strControlId?: string;
  strPlaceholder?: string;
  strHelperText?: string;
  blnError?: boolean;
  menuZIndex?: number;
  /** Auto-select the only option when the list has exactly one (default true). Clear (X) still works. */
  blnAutoSelectSingle?: boolean;
}) {
  const [strSearch, setStrSearch] = useState("");
  const lstSelectedValues = useMemo(() => (objProps.strValue ? objProps.strValue.split(",").map((value) => value.trim()).filter(Boolean) : []), [objProps.strValue]);
  const mapLabelByValue = useMemo(() => new Map(objProps.lstOptions.map((objOption) => [objOption.strValue, objOption.strLabel])), [objProps.lstOptions]);
  const setSelectedValues = useMemo(() => new Set(lstSelectedValues), [lstSelectedValues]);
  useAutoSelectSingleOption(
    getSingleOptionKey(objProps.lstOptions, (objOption) => objOption.strValue),
    lstSelectedValues.length === 0,
    objProps.blnAutoSelectSingle !== false && !objProps.blnDisabled,
    () => objProps.fnOnChange(objProps.lstOptions[0].strValue),
  );
  const lstUnavailableSelections = lstSelectedValues
    .filter((strValue) => !mapLabelByValue.has(strValue))
    .map((strValue) => ({ strValue, strLabel: strValue }));
  const strNeedle = strSearch.trim().toLowerCase();
  const lstFilteredOptions = [...objProps.lstOptions, ...lstUnavailableSelections]
    .filter((objOption) => objOption.strLabel.toLowerCase().includes(strNeedle));
  const blnAllFilteredSelected = lstFilteredOptions.length > 0 && lstFilteredOptions.every((objOption) => setSelectedValues.has(objOption.strValue));
  const blnSomeFilteredSelected = !blnAllFilteredSelected && lstFilteredOptions.some((objOption) => setSelectedValues.has(objOption.strValue));

  function handleChange(objEvent: SelectChangeEvent<string[]>) {
    const lstNext = (typeof objEvent.target.value === "string" ? objEvent.target.value.split(",") : objEvent.target.value) as string[];
    if (lstNext.includes(SELECT_ALL_SENTINEL)) {
      const setFilteredValues = new Set(lstFilteredOptions.map((objOption) => objOption.strValue));
      if (blnAllFilteredSelected) {
        objProps.fnOnChange(lstSelectedValues.filter((strValue) => !setFilteredValues.has(strValue)).join(","));
      } else {
        objProps.fnOnChange(Array.from(new Set([...lstSelectedValues, ...setFilteredValues])).join(","));
      }
      return;
    }
    objProps.fnOnChange(lstNext.join(","));
  }

  return (
    <TextField
      className="app-mui-text-field"
      select
      size="small"
      label={objProps.strLabel}
      value={lstSelectedValues}
      onChange={handleChange as unknown as ChangeEventHandler<HTMLInputElement>}
      disabled={objProps.blnDisabled}
      error={objProps.blnError}
      helperText={objProps.strHelperText}
      fullWidth
      InputLabelProps={{ shrink: true }}
      InputProps={lstSelectedValues.length && !objProps.blnDisabled ? {
        endAdornment: (
          <InputAdornment position="end" sx={{ mr: 2.5 }}>
            <IconButton
              size="small"
              aria-label={`Clear ${objProps.strLabel}`}
              data-controlid={objProps.strControlId ? `${objProps.strControlId}.clear` : undefined}
              onMouseDown={(objEvent) => objEvent.stopPropagation()}
              onClick={(objEvent) => { objEvent.stopPropagation(); objProps.fnOnChange(""); }}
              sx={{ p: 0.25 }}
            >
              <ClearRoundedIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </InputAdornment>
        ),
      } : undefined}
      SelectProps={{
        multiple: true,
        onClose: () => setStrSearch(""),
        SelectDisplayProps: { "data-controlid": objProps.strControlId } as HTMLAttributes<HTMLDivElement>,
        displayEmpty: true,
        renderValue: (objSelected) => {
          const lstSelected = objSelected as string[];
          if (!lstSelected.length) return <Box component="span">{objProps.strLabel === "Employee" ? "All employees" : "All"}</Box>;
          return lstSelected.map((strValue) => mapLabelByValue.get(strValue) ?? strValue).join(", ");
        },
        MenuProps: {
          autoFocus: false,
          sx: { zIndex: objProps.menuZIndex },
          PaperProps: { style: { maxHeight: 340 }, sx: {
            "& .MuiMenuItem-root.Mui-selected": { bgcolor: "var(--app-primary-soft)" },
            "& .MuiMenuItem-root.Mui-selected:hover": { bgcolor: "var(--app-primary-soft)" },
          } },
        },
      }}
      sx={{ minWidth: 0 }}
    >
      <ListSubheader sx={{ lineHeight: "normal", py: 1 }} onClickCapture={(objEvent) => objEvent.stopPropagation()}>
        <TextField
          className="app-mui-text-field"
          size="small"
          autoFocus
          fullWidth
          placeholder={objProps.strPlaceholder ?? "Search here"}
          inputProps={{ "aria-label": `Search ${objProps.strLabel}` }}
          value={strSearch}
          onChange={(objEvent) => setStrSearch(objEvent.target.value)}
          onKeyDown={(objEvent) => { if (objEvent.key !== "Escape") objEvent.stopPropagation(); }}
        />
      </ListSubheader>
      <MenuItem value={SELECT_ALL_SENTINEL} disabled={!lstFilteredOptions.length}>
        <Checkbox size="small" sx={filterCheckboxSx} checked={blnAllFilteredSelected} indeterminate={blnSomeFilteredSelected} />
        <ListItemText primary="Select All" />
      </MenuItem>
      {lstFilteredOptions.map((objOption) => (
        <MenuItem key={objOption.strValue} value={objOption.strValue}>
          <Checkbox size="small" sx={filterCheckboxSx} checked={setSelectedValues.has(objOption.strValue)} />
          <ListItemText primary={objOption.strLabel} />
        </MenuItem>
      ))}
      {!lstFilteredOptions.length ? <MenuItem disabled>No matches</MenuItem> : null}
    </TextField>
  );
}
