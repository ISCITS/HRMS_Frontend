"use client";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import { IconButton, InputAdornment } from "@mui/material";
import { useAutoSelectSingleOption } from "@/Common/hooks/useAutoSelectSingleOption";

/**
 * Drop-in helpers so a plain MUI `<TextField select>` / `<Select>` follows the system dropdown rule:
 * one real option => auto-select it, and a clear (X) button is always there to unselect.
 *
 * Usage next to an existing select (no restructuring needed):
 *   <AutoSelectSingleOption lstValues={lstEntities.map((o) => o.intID)} value={strEntity} onSelect={(v) => setStrEntity(String(v))} blnDisabled={blnBusy} />
 *   <TextField select ... InputProps={{ endAdornment: selectClearAdornment(strEntity, () => setStrEntity(""), blnBusy) }}>
 */
export function AutoSelectSingleOption<V extends string | number>({
  lstValues,
  value,
  onSelect,
  blnDisabled = false,
}: {
  /** Values of the real options only (exclude "- Select -" / "All" placeholders). */
  lstValues: readonly V[];
  value: unknown;
  onSelect: (value: V) => void;
  blnDisabled?: boolean;
}) {
  const strKey = lstValues.length === 1 && lstValues[0] !== "" && lstValues[0] !== null && lstValues[0] !== undefined ? String(lstValues[0]) : null;
  const blnEmpty = value === "" || value === null || value === undefined || (Array.isArray(value) && value.length === 0);
  useAutoSelectSingleOption(strKey, blnEmpty, !blnDisabled, () => onSelect(lstValues[0]));
  return null;
}

/** Clear (X) button for a select's InputProps.endAdornment; renders nothing when the field is empty or disabled. */
export function selectClearAdornment(value: unknown, onClear: () => void, blnDisabled = false, strLabel = "selection") {
  const blnEmpty = value === "" || value === null || value === undefined || (Array.isArray(value) && value.length === 0);
  if (blnEmpty || blnDisabled) return undefined;
  return (
    <InputAdornment position="end" sx={{ mr: 2.5 }}>
      <IconButton
        size="small"
        aria-label={`Clear ${strLabel}`}
        onMouseDown={(objEvent) => objEvent.stopPropagation()}
        onClick={(objEvent) => {
          objEvent.stopPropagation();
          onClear();
        }}
        sx={{ p: 0.25 }}
      >
        <ClearRoundedIcon sx={{ fontSize: 18 }} />
      </IconButton>
    </InputAdornment>
  );
}
