"use client";

import { useEffect, useRef } from "react";

/**
 * System-wide dropdown rule: when a dropdown has exactly one real option and nothing is
 * selected, pick that option automatically. The field keeps its clear (X) button, and once
 * the user clears it the same option is NOT re-selected (it only re-arms when the single
 * option changes, e.g. after a parent dropdown reloads the list).
 *
 * - strSingleOptionKey: the only option's value, or null when there are 0 or 2+ options.
 *   Blank values ("") are treated as placeholders and never auto-selected.
 * - blnIsEmpty: true when the field currently has no selection.
 * - blnEnabled: false for disabled / read-only fields, or when a screen opts out.
 * - fnSelect: selects the single option.
 */
export function useAutoSelectSingleOption(
  strSingleOptionKey: string | null,
  blnIsEmpty: boolean,
  blnEnabled: boolean,
  fnSelect: () => void,
) {
  const refHandledKey = useRef<string | null>(null);
  const refSelect = useRef(fnSelect);
  // Keep the latest callback without re-running the selection effect (runs before it).
  useEffect(() => {
    refSelect.current = fnSelect;
  });

  useEffect(() => {
    if (strSingleOptionKey === null || strSingleOptionKey === "") {
      refHandledKey.current = null;
      return;
    }
    if (!blnEnabled || refHandledKey.current === strSingleOptionKey) return;
    refHandledKey.current = strSingleOptionKey;
    if (blnIsEmpty) refSelect.current();
  }, [strSingleOptionKey, blnIsEmpty, blnEnabled]);
}

/** Helper: the only option's key, or null when the list does not have exactly one option. */
export function getSingleOptionKey<T>(lstOptions: readonly T[] | null | undefined, fnKey: (objOption: T) => unknown): string | null {
  if (!lstOptions || lstOptions.length !== 1) return null;
  const objKey = fnKey(lstOptions[0]);
  return objKey === null || objKey === undefined ? null : String(objKey);
}
