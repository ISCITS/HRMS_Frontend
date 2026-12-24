"use client";

import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Autocomplete, InputAdornment, TextField } from "@mui/material";
import type { KeyboardEvent } from "react";

export type EmployeeSearchOption = { strEmployeeCode: string; strEmployeeName: string };

/** "CODE - Name", the text shown for an employee in the combined Employee filter. */
export function formatEmployeeSearchLabel(objOption: EmployeeSearchOption) {
  return objOption.strEmployeeCode ? `${objOption.strEmployeeCode} - ${objOption.strEmployeeName}` : objOption.strEmployeeName;
}

/**
 * True when an employee matches the combined Employee filter text: part of the name, part of the
 * code, or the full "CODE - Name" picked from the dropdown. Empty text matches everyone.
 */
export function matchesEmployeeSearch(strSearch: string | null | undefined, strEmployeeCode: string | null | undefined, strEmployeeName: string | null | undefined) {
  const strNeedle = String(strSearch ?? "").trim().toLowerCase();
  if (!strNeedle) return true;
  const strCode = String(strEmployeeCode ?? "").toLowerCase();
  const strName = String(strEmployeeName ?? "").toLowerCase();
  return strName.includes(strNeedle) || strCode.includes(strNeedle) || `${strCode} - ${strName}`.includes(strNeedle);
}

type CommonEmployeeSearchFieldProps = {
  strValue: string;
  fnOnChange: (strValue: string) => void;
  lstOptions: EmployeeSearchOption[];
  strLabel: string;
  strPlaceholder: string;
  strControlId: string;
  blnDisabled?: boolean;
  /** Enter-to-search handler of the screen (same one its other filter boxes use). */
  fnOnKeyDown?(objEvent: KeyboardEvent<HTMLInputElement>): void;
};

/**
 * One Employee filter for list screens (instead of separate Employee Name and Employee Code boxes):
 * type any part of a name or code, or pick "CODE - Name" from the suggestions. The text is only a
 * draft value; screens still apply it on Search like every other filter.
 */
export default function CommonEmployeeSearchField({ strValue, fnOnChange, lstOptions, strLabel, strPlaceholder, strControlId, blnDisabled, fnOnKeyDown }: CommonEmployeeSearchFieldProps) {
  return (
    <Autocomplete<EmployeeSearchOption, false, false, true>
      freeSolo
      options={lstOptions}
      inputValue={strValue}
      onInputChange={(_objEvent, strInput, strReason) => {
        // MUI resets the input when options reload; keep what the user typed.
        if (strReason === "reset" && !strInput && strValue) return;
        fnOnChange(strInput);
      }}
      getOptionLabel={(objOption) => (typeof objOption === "string" ? objOption : formatEmployeeSearchLabel(objOption))}
      filterOptions={(lstAll, { inputValue }) => lstAll.filter((objOption) => matchesEmployeeSearch(inputValue, objOption.strEmployeeCode, objOption.strEmployeeName)).slice(0, 50)}
      renderOption={(objProps, objOption) => {
        const { key, ...objRest } = objProps as typeof objProps & { key?: string };
        return (
          <li key={key ?? objOption.strEmployeeCode} {...objRest}>
            {formatEmployeeSearchLabel(objOption)}
          </li>
        );
      }}
      disabled={blnDisabled}
      fullWidth
      size="small"
      renderInput={(objParams) => (
        <TextField
          {...objParams}
          className="app-mui-text-field"
          data-controlid={strControlId}
          inputProps={{ ...objParams.inputProps, "data-controlid": strControlId, "data-control-id": strControlId }}
          label={strLabel}
          onKeyDown={fnOnKeyDown as ((objEvent: KeyboardEvent<HTMLDivElement>) => void) | undefined}
          placeholder={strPlaceholder}
          size="small"
          InputProps={{
            ...objParams.InputProps,
            startAdornment: (
              <>
                <InputAdornment position="start"><SearchRoundedIcon sx={{ fontSize: 18, color: "#94a3b8" }} /></InputAdornment>
                {objParams.InputProps.startAdornment}
              </>
            ),
          }}
        />
      )}
    />
  );
}
