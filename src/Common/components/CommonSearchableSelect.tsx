"use client";

import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Autocomplete, createFilterOptions, TextField } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import { getSingleOptionKey, useAutoSelectSingleOption } from "@/Common/hooks/useAutoSelectSingleOption";
import { toDropdownLabelCase } from "@/Common/utils/dropdownLabelCase";

type CommonSearchableSelectOption = {
  intID: number | string;
  strLabel: string;
  strCode?: string | null;
};

type CommonSearchableSelectProps<T extends CommonSearchableSelectOption> = {
  label: string;
  value: T["intID"] | "";
  options: T[];
  onChange: (value: T["intID"] | "") => void;
  controlId?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  required?: boolean;
  error?: boolean;
  helperText?: string;
  fullWidth?: boolean;
  size?: "small" | "medium";
  showSearchIcon?: boolean;
  searchIconSize?: number;
  className?: string;
  sx?: SxProps<Theme>;
  getOptionLabel?: (option: T) => string;
  /** Auto-select the only option when the list has exactly one (default true). Clear (X) still works. */
  autoSelectSingle?: boolean;
  /** Show the code after the name, "Name (Code)". Off by default: dropdowns show the name only
   * (client point 2.3); typing the code still finds the option. Use for employee pickers. */
  showCode?: boolean;
  /** Same-case display of option text (client point 2.4, see dropdownLabelCase.ts). Default: on,
   * except for people pickers (Employee / Manager / Approver / User), whose names are left as is. */
  labelCase?: boolean;
};

// A searchable stand-in for the plain MUI Select/MenuItem pattern, built on
// Autocomplete so every reference dropdown (department, designation, employee, ...)
// gets type-to-filter for free. Matches the {intID, strLabel, strCode?} option shape
// already used across the app's Autocomplete fields (e.g. Payroll Run, Employee scope).
export default function CommonSearchableSelect<T extends CommonSearchableSelectOption>({
  label,
  value,
  options,
  onChange,
  controlId,
  placeholder,
  searchPlaceholder,
  disabled = false,
  required = false,
  error = false,
  helperText,
  fullWidth = true,
  size = "small",
  showSearchIcon = true,
  searchIconSize = 24,
  className,
  sx,
  getOptionLabel,
  autoSelectSingle = true,
  showCode = false,
  labelCase,
}: CommonSearchableSelectProps<T>) {
  const blnLabelCase = labelCase ?? !/employee|manager|approver|user|reporting/i.test(`${label} ${controlId ?? ""}`);
  const resolveLabel = getOptionLabel ?? ((dicOption: T) => {
    const strText = blnLabelCase ? toDropdownLabelCase(dicOption.strLabel) : dicOption.strLabel;
    return showCode && dicOption.strCode ? `${strText} (${dicOption.strCode})` : strText;
  });
  // Search matches the shown label and the code, so a code typed in still finds a name-only option.
  const fnFilterOptions = createFilterOptions<T>({ stringify: (dicOption) => `${resolveLabel(dicOption)} ${dicOption.strCode ?? ""}` });
  const dicSelected = options.find((dicOption) => String(dicOption.intID) === String(value)) ?? null;
  useAutoSelectSingleOption(
    getSingleOptionKey(options, (dicOption) => dicOption.intID),
    value === "" || value === null || value === undefined,
    autoSelectSingle && !disabled,
    () => onChange(options[0].intID),
  );

  return (
    <Autocomplete
      options={options}
      value={dicSelected}
      getOptionLabel={resolveLabel}
      filterOptions={fnFilterOptions}
      isOptionEqualToValue={(dicA, dicB) => String(dicA.intID) === String(dicB.intID)}
      onChange={(_objEvent, dicOption) => onChange(dicOption ? dicOption.intID : "")}
      disabled={disabled}
      fullWidth={fullWidth}
      size={size}
      className={className}
      sx={[
        {
          "& .MuiAutocomplete-popupIndicator svg": {
            fontSize: 28,
            color: "var(--app-primary-color)"
          }
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : [])
      ]}
      renderInput={(objParams) => (
        <TextField
          {...objParams}
          label={label}
          size={size}
          placeholder={placeholder ?? searchPlaceholder}
          data-control-id={controlId}
          inputProps={{ ...objParams.inputProps, ...(controlId ? { "data-control-id": controlId } : {}) }}
          required={required}
          error={error}
          helperText={helperText}
          InputProps={{
            ...objParams.InputProps,
            startAdornment: (
              <>
                {showSearchIcon ? <SearchRoundedIcon sx={{ color: "var(--app-primary-color)", fontSize: searchIconSize, ml: 0.5, mr: -0.5 }} /> : null}
                {objParams.InputProps.startAdornment}
              </>
            ),
          }}
        />
      )}
    />
  );
}

export type { CommonSearchableSelectOption, CommonSearchableSelectProps };
