"use client";

import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Autocomplete, TextField } from "@mui/material";

import CheckboxMultiSelectFilter from "./CheckboxMultiSelectFilter";
import { getSingleOptionKey, useAutoSelectSingleOption } from "@/Common/hooks/useAutoSelectSingleOption";

type ReportMultiSelectFieldProps = {
  label?: string;
  placeholder?: string;
  value: string;
  options: string[];
  onChange: (strValue: string) => void;
  controlId?: string;
  // Compact variant for list-screen search rows: common input style, small height, floating label.
  blnCompact?: boolean;
  disabled?: boolean;
  blnCheckboxDropdown?: boolean;
  /** Auto-select the only option when the list has exactly one (default true). Clear (X) still works. */
  blnAutoSelectSingle?: boolean;
  /** Text shown for a value when it differs from the value itself (e.g. a run name without its code). */
  fnGetLabel?: (strOption: string) => string;
};

function splitValue(strValue: string) {
  return strValue
    .split(",")
    .map((strItem) => strItem.trim())
    .filter(Boolean);
}

function joinValue(lstValues: string[]) {
  return Array.from(new Set(lstValues.map((strItem) => strItem.trim()).filter(Boolean))).join(", ");
}

export function getUniqueOptions(lstValues: Array<string | null | undefined>) {
  return Array.from(
    new Set(lstValues.map((strValue) => String(strValue ?? "").trim()).filter(Boolean)),
  ).sort((strLeft, strRight) => strLeft.localeCompare(strRight));
}

export default function ReportMultiSelectField({
  label,
  placeholder,
  value,
  options,
  onChange,
  controlId,
  blnCompact = false,
  disabled = false,
  blnCheckboxDropdown = false,
  blnAutoSelectSingle = true,
  fnGetLabel,
}: ReportMultiSelectFieldProps) {
  // The checkbox variant applies the rule itself (CheckboxMultiSelectFilter).
  useAutoSelectSingleOption(
    blnCheckboxDropdown ? null : getSingleOptionKey(options, (strOption) => strOption),
    splitValue(value).length === 0,
    blnAutoSelectSingle && !disabled,
    () => onChange(joinValue([options[0]])),
  );
  if (blnCheckboxDropdown) {
    return (
      <CheckboxMultiSelectFilter
        strLabel={label ?? ""}
        strValue={value}
        lstOptions={options.map((option) => ({ strValue: option, strLabel: fnGetLabel?.(option) ?? option }))}
        fnOnChange={onChange}
        blnDisabled={disabled}
        strPlaceholder={placeholder}
        strControlId={controlId}
      />
    );
  }

  return (
    <Autocomplete<string, true, false, true>
      multiple
      freeSolo
      forcePopupIcon
      size={blnCompact ? "small" : undefined}
      disabled={disabled}
      options={options}
      getOptionLabel={(strOption) => fnGetLabel?.(strOption) ?? strOption}
      value={splitValue(value)}
      onChange={(_, lstSelected) => onChange(joinValue(lstSelected))}
      renderInput={(objParams) => (
        <TextField
          {...objParams}
          className={blnCompact ? "app-mui-text-field" : undefined}
          size={blnCompact ? "small" : undefined}
          label={label}
          InputLabelProps={{ shrink: true }}
          placeholder={splitValue(value).length ? "Search..." : placeholder || "Search..."}
          fullWidth
          inputProps={{ ...objParams.inputProps, "data-controlid": controlId }}
          InputProps={{
            ...objParams.InputProps,
            startAdornment: (
              <>
                <SearchRoundedIcon fontSize="small" sx={{ color: "action.active", ml: 0.5, mr: -0.5 }} />
                {objParams.InputProps.startAdornment}
              </>
            ),
          }}
        />
      )}
    />
  );
}
