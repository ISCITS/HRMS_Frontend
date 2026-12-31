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

/*
Personal preference "Filter Retention in List Screens" (Settings > General):
  MENU_CHANGE (default) - saved list state is reset when the user picks a side-menu option.
  SESSION               - saved list state is kept until logout.
It is stored only in this browser (localStorage) for the signed-in user, so two people signed in with
the same login on different machines each keep their own choice. The key does not start with "hrms_",
so the preference survives logout on this browser.
*/
export type ListFilterRetention = "MENU_CHANGE" | "SESSION";
export const STR_DEFAULT_LIST_FILTER_RETENTION: ListFilterRetention = "MENU_CHANGE";

/** Signed-in user id from the access token ("sub"), used only to scope the browser preference. */
export function getCurrentUserKey(): string {
  try {
    const strToken = authHelpers.getAccessToken() || "";
    const strPayload = strToken.split(".")[1];
    if (!strPayload) {
      return "0";
    }
    const strJson = window.atob(strPayload.replace(/-/g, "+").replace(/_/g, "/"));
    const objClaims = JSON.parse(strJson) as { sub?: string | number };
    return objClaims.sub !== undefined && objClaims.sub !== null ? String(objClaims.sub) : "0";
  } catch {
    return "0";
  }
}

function getRetentionKey(): string {
  return `navhr.pref.list-filter-retention:${authHelpers.getTenantID() ?? 0}:${getCurrentUserKey()}`;
}

export function getListFilterRetention(): ListFilterRetention {
  try {
    const strValue = typeof window !== "undefined" ? window.localStorage.getItem(getRetentionKey()) : null;
    return strValue === "SESSION" || strValue === "MENU_CHANGE" ? strValue : STR_DEFAULT_LIST_FILTER_RETENTION;
  } catch {
    return STR_DEFAULT_LIST_FILTER_RETENTION;
  }
}

export function setListFilterRetention(strValue: ListFilterRetention): void {
  try {
    window.localStorage.setItem(getRetentionKey(), strValue);
  } catch {
    // Storage blocked: the default (reset on menu change) applies.
  }
}

/** Side-menu navigation: reset saved list state unless the user chose to keep it for the whole session. */
export function clearListStatesOnMenuChange(): void {
  if (getListFilterRetention() === "MENU_CHANGE") {
    clearListStates();
  }
}

/** Forget every saved list state (menu change in the default mode). Logout clears it via clearSession(). */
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

function isBlankFilterValue(objValue: unknown): boolean {
  if (objValue === null || objValue === undefined) return true;
  if (typeof objValue === "string") return objValue.trim() === "";
  if (Array.isArray(objValue)) return objValue.length === 0;
  return false;
}

function sameFilterValue(objA: unknown, objB: unknown): boolean {
  if (isBlankFilterValue(objA) && isBlankFilterValue(objB)) return true;
  return JSON.stringify(objA) === JSON.stringify(objB);
}

/**
 * True when at least one filter differs from the screen's cleared (default) filters.
 * A null / undefined applied value means "never searched" and counts as no filter.
 */
export function hasAnyFilterSelected(objApplied: unknown, objEmpty: unknown): boolean {
  if (objApplied === null || objApplied === undefined) return false;
  if (typeof objApplied !== "object" || Array.isArray(objApplied)) {
    return !sameFilterValue(objApplied, objEmpty);
  }
  const dicApplied = objApplied as Record<string, unknown>;
  const dicEmpty = (objEmpty && typeof objEmpty === "object" ? objEmpty : {}) as Record<string, unknown>;
  return Object.keys(dicApplied).some((strKey) => !sameFilterValue(dicApplied[strKey], dicEmpty[strKey]));
}

/*
Filter retention rule: a list comes back with its last search only when that search had at least one
filter selected. A search run with no filter (just the Search button) is not kept, so the grid opens
blank again. Call it once, BEFORE the screen's usePersistedListState hooks, through
useDropUnfilteredListState (it must run before those hooks read their saved values).
  strAppliedKey: key of the applied-filter state; objEmpty: the screen's cleared filters;
  lstKeysToReset: every other saved key of the screen to forget (draft, searched flag, page, ...).
*/
export function dropUnfilteredListState(strAppliedKey: string, objEmpty: unknown, lstKeysToReset: string[]): void {
  const objApplied = readListState<unknown>(strAppliedKey);
  if (objApplied === undefined || hasAnyFilterSelected(objApplied, objEmpty)) return;
  [strAppliedKey, ...lstKeysToReset].forEach((strKey) => writeListState(strKey, undefined));
}

export function useDropUnfilteredListState(strAppliedKey: string, objEmpty: unknown, lstKeysToReset: string[]): void {
  // Lazy useState initialiser: runs once on mount, before the hooks declared after it read storage.
  useState(() => {
    dropUnfilteredListState(strAppliedKey, objEmpty, lstKeysToReset);
    return true;
  });
}
