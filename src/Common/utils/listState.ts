"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { authHelpers } from "@/lib/auth";

/*
List screen state kept for the browser tab.

Standard: when a user filters / searches / pages / sorts a list, opens a row to edit and comes back,
the list must reopen exactly as they left it. Picking any option from the side menu starts fresh
(DynamicMenu calls clearListStates() before it navigates), and logout clears it too because the key
starts with the "hrms_" storage prefix that clearSession() wipes.

Usage (drop-in for useState):
  const [dicSearchApplied, setDicSearchApplied] = usePersistedListState("departments.searchApplied", EMPTY_SEARCH);
  const [dicSearchDraft, setDicSearchDraft] = usePersistedListState("departments.searchDraft", EMPTY_SEARCH);
  const [intPage, setIntPage] = usePersistedListState("departments.page", 0);

Keep only plain JSON values here (strings, numbers, booleans, arrays, plain objects). Dates, Dayjs
objects, Sets and Maps must be stored as strings / arrays and converted back by the screen.
*/

const strListStatePrefix = "hrms_list_state:";

// Older per-screen keys that predate this helper; cleared together with the shared ones so a menu
// click resets those screens the same way.
const lstLegacyListStateKeys = [
  "hrms.payroll-input-list.search",
  "hrms.hr-it-declaration.list-filters",
  "hrms:work-on-holiday:workbench-filter",
  "hrms:work-on-holiday:workbench-tab",
  "hrms:work-on-holiday:ess-tab"
];
const lstLegacyListStatePrefixes = ["hrms_holiday_filters_"];

function getSessionStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function getScopedKey(strKey: string): string {
  return `${strListStatePrefix}${authHelpers.getTenantID() ?? 0}:${authHelpers.getCompanyID() ?? 0}:${strKey}`;
}

export function readListState<T>(strKey: string): T | undefined {
  const objStorage = getSessionStorage();
  if (!objStorage) {
    return undefined;
  }
  try {
    const strValue = objStorage.getItem(getScopedKey(strKey));
    return strValue === null ? undefined : (JSON.parse(strValue) as T);
  } catch {
    return undefined;
  }
}

export function writeListState<T>(strKey: string, objValue: T): void {
  const objStorage = getSessionStorage();
  if (!objStorage) {
    return;
  }
  try {
    if (objValue === undefined) {
      objStorage.removeItem(getScopedKey(strKey));
    } else {
      objStorage.setItem(getScopedKey(strKey), JSON.stringify(objValue));
    }
  } catch {
    // Storage full or blocked: the list simply reopens with its defaults.
  }
}

/** Forget every saved list state (called on side-menu navigation). */
export function clearListStates(): void {
  const objStorage = getSessionStorage();
  if (!objStorage) {
    return;
  }
  try {
    const lstKeysToRemove: string[] = [];
    for (let intIndex = 0; intIndex < objStorage.length; intIndex += 1) {
      const strStorageKey = objStorage.key(intIndex);
      if (
        strStorageKey &&
        (strStorageKey.startsWith(strListStatePrefix) ||
          lstLegacyListStateKeys.includes(strStorageKey) ||
          lstLegacyListStatePrefixes.some((strPrefix) => strStorageKey.startsWith(strPrefix)))
      ) {
        lstKeysToRemove.push(strStorageKey);
      }
    }
    lstKeysToRemove.forEach((strStorageKey) => objStorage.removeItem(strStorageKey));
  } catch {
    // Nothing to clear.
  }
}

/**
 * useState that survives leaving the list for an editor page and coming back.
 * The saved value is merged over the default for plain objects, so a newly added filter field
 * still gets its default when an older saved state is restored.
 * Pass null as the key to behave exactly like useState (nothing saved).
 */
export function usePersistedListState<T>(
  strKey: string | null,
  initialValue: T | (() => T)
): [T, Dispatch<SetStateAction<T>>] {
  const [objValue, setObjValue] = useState<T>(() => {
    const objDefault = typeof initialValue === "function" ? (initialValue as () => T)() : initialValue;
    const objStored = strKey === null ? undefined : readListState<T>(strKey);
    if (objStored === undefined) {
      return objDefault;
    }
    if (
      objDefault !== null &&
      typeof objDefault === "object" &&
      !Array.isArray(objDefault) &&
      objStored !== null &&
      typeof objStored === "object" &&
      !Array.isArray(objStored)
    ) {
      return { ...objDefault, ...objStored };
    }
    if (objDefault !== null && objStored !== null && typeof objDefault !== typeof objStored) {
      return objDefault;
    }
    return objStored;
  });

  const strKeyRef = useRef(strKey);
  strKeyRef.current = strKey;

  useEffect(() => {
    if (strKeyRef.current !== null) {
      writeListState(strKeyRef.current, objValue);
    }
  }, [objValue]);

  const setPersistedValue = useCallback<Dispatch<SetStateAction<T>>>((objNext) => {
    setObjValue(objNext);
  }, []);

  return [objValue, setPersistedValue];
}
