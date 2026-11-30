"use client";

import { useEffect, useState } from "react";
import { holidayMasterService } from "@/features/holiday-master/services/holidayMasterService";
import type { HolidayFilters, HolidayRecord } from "@/features/holiday-master/types/HolidayTypes";
import type { HolidayFormOptionsApiRecord } from "@/services/master/MasterApiService";
import { authHelpers } from "@/lib/auth";

export const objEmptyHolidayFilters: HolidayFilters = {
  strSearchName: "", strSearchCode: "", strHolidayTypeCode: "", strStatus: "", dtFromDate: "", dtToDate: "",
};

type HolidayPersistedFilters = HolidayFilters & { intYear: number };

function getHolidayFilterStorageKey() {
  return `hrms_holiday_filters_${authHelpers.getTenantID() ?? 0}_${authHelpers.getCompanyID() ?? 0}`;
}

function readHolidayFilters(): HolidayPersistedFilters {
  const objDefaultFilters = { intYear: new Date().getFullYear(), ...objEmptyHolidayFilters };
  if (typeof window === "undefined") return objDefaultFilters;
  try {
    const objStoredFilters = JSON.parse(window.sessionStorage.getItem(getHolidayFilterStorageKey()) ?? "null") as Partial<HolidayPersistedFilters> | null;
    if (!objStoredFilters || !Number.isInteger(objStoredFilters.intYear)) return objDefaultFilters;
    return {
      intYear: objStoredFilters.intYear as number,
      strSearchName: String(objStoredFilters.strSearchName ?? ""),
      strSearchCode: String(objStoredFilters.strSearchCode ?? ""),
      strHolidayTypeCode: String(objStoredFilters.strHolidayTypeCode ?? ""),
      strStatus: String(objStoredFilters.strStatus ?? ""),
      dtFromDate: String(objStoredFilters.dtFromDate ?? ""),
      dtToDate: String(objStoredFilters.dtToDate ?? ""),
    };
  } catch {
    return objDefaultFilters;
  }
}

export function useHolidayMaster(blnCanLoad: boolean) {
  const [objSearchCriteria, setObjSearchCriteria] = useState(readHolidayFilters);
  const { intYear, ...objFilters } = objSearchCriteria;
  const [lstHolidays, setLstHolidays] = useState<HolidayRecord[]>([]);
  const [objOptions, setObjOptions] = useState<HolidayFormOptionsApiRecord>({ lstLanguages: [], lstHolidayTypes: [] });
  const [blnOptionsLoading, setBlnOptionsLoading] = useState(true);
  const [blnLoading, setBlnLoading] = useState(false);
  const [blnHasSearched, setBlnHasSearched] = useState(false);
  const [strError, setStrError] = useState("");

  async function load(objSearch?: HolidayPersistedFilters) {
    if (!blnCanLoad || (!objSearch && !blnHasSearched)) return;

    const objCriteria = objSearch ?? objSearchCriteria;
    setBlnLoading(true);
    setStrError("");
    try {
      setLstHolidays(await holidayMasterService.list(objCriteria.intYear, objCriteria));
      setObjSearchCriteria(objCriteria);
      setBlnHasSearched(true);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load holidays.");
    } finally {
      setBlnLoading(false);
    }
  }

  function clear(objCriteria: HolidayPersistedFilters) {
    setObjSearchCriteria(objCriteria);
    setLstHolidays([]);
    setBlnHasSearched(false);
    setStrError("");
  }

  useEffect(() => {
    if (!blnCanLoad) return;

    let blnActive = true;
    setBlnOptionsLoading(true);
    holidayMasterService.options().then((dicOptions) => {
      if (!blnActive) return;
      const intCurrentLanguageID = authHelpers.getLanguageID();
      const intSecondaryLanguageID = authHelpers.getSecondaryLanguageID();
      const lstAllowedLanguageIDs = new Set(
        [intCurrentLanguageID, intSecondaryLanguageID].filter(
          (intLanguageID): intLanguageID is number => typeof intLanguageID === "number",
        ),
      );
      // Form options may be cached independently; only expose this session's tenant languages.
      setObjOptions({
        ...dicOptions,
        lstLanguages: dicOptions.lstLanguages.filter(
          (objLanguage) => lstAllowedLanguageIDs.size === 0 || lstAllowedLanguageIDs.has(objLanguage.intID),
        ),
      });
    }).catch((objError: unknown) => {
      if (blnActive) setStrError(objError instanceof Error ? objError.message : "Unable to load holiday options.");
    }).finally(() => {
      if (blnActive) setBlnOptionsLoading(false);
    });
    return () => { blnActive = false; };
  }, [blnCanLoad]);

  useEffect(() => {
    window.sessionStorage.setItem(getHolidayFilterStorageKey(), JSON.stringify(objSearchCriteria));
  }, [objSearchCriteria]);
  return { intYear, objFilters, lstHolidays, objOptions, blnLoading, blnOptionsLoading, strError, load, clear };
}
