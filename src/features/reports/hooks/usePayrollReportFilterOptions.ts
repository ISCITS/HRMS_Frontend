"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { PayrollRunFilterOption } from "@/features/reports/components/PayrollRunFilter";
import { getUniqueOptions } from "@/features/reports/components/ReportMultiSelectField";
import {
  payrollResultService,
  type PayrollReportFilterLookup,
} from "@/features/payroll/services/payrollResultService";

export type PayrollReportFilterOptions = {
  lstEmployees: string[];
  lstRuns: string[];
  lstMonths: string[];
  lstDepartments: string[];
  lstLocations: string[];
  lstAllocationEntities: string[];
  lstStatuses: string[];
  lstVariablePayTypes: string[];
};

/**
 * Search-first payroll report screens: nothing loads on open, so the filter dropdowns come from
 * a light lookup (GET /payroll/results/report-filter-options) instead of the loaded rows.
 */
export function usePayrollReportFilterOptions(blnEnabled: boolean, blnVariablePayRunsOnly = false) {
  const [objLookup, setObjLookup] = useState<PayrollReportFilterLookup | null>(null);
  const [strLookupError, setStrLookupError] = useState("");

  useEffect(() => {
    if (!blnEnabled) {
      return;
    }
    let blnCancelled = false;
    payrollResultService
      .getPayrollReportFilterOptions(blnVariablePayRunsOnly)
      .then((objResult) => {
        if (!blnCancelled) {
          setObjLookup(objResult);
        }
      })
      .catch((objError) => {
        if (!blnCancelled) {
          setStrLookupError(objError instanceof Error ? objError.message : "Unable to load report filters.");
        }
      });
    return () => {
      blnCancelled = true;
    };
  }, [blnEnabled, blnVariablePayRunsOnly]);

  const dicFilterOptions = useMemo<PayrollReportFilterOptions>(() => ({
    // One option per employee ("code - name"), not separate code and name entries too.
    lstEmployees: getUniqueOptions((objLookup?.lstEmployees ?? []).map((dicEmployee) => {
      const strCode = (dicEmployee.strEmployeeCode || "").trim();
      const strName = (dicEmployee.strEmployeeName || "").trim();
      return strCode && strName ? `${strCode} - ${strName}` : strCode || strName;
    })),
    lstRuns: getUniqueOptions((objLookup?.lstRuns ?? []).flatMap((dicRun) => [dicRun.strRunCode, dicRun.strRunName])),
    lstMonths: getUniqueOptions((objLookup?.lstRuns ?? []).map((dicRun) => dicRun.dtPayrollMonth?.slice(0, 7))),
    lstDepartments: objLookup?.lstDepartments ?? [],
    lstLocations: objLookup?.lstLocations ?? [],
    lstAllocationEntities: objLookup?.lstAllocationEntities ?? [],
    lstStatuses: objLookup?.lstStatuses ?? [],
    lstVariablePayTypes: objLookup?.lstVariablePayTypes ?? [],
  }), [objLookup]);

  /** Run dropdown narrowed to the picked payroll month (YYYY-MM); every run when no month is picked. */
  const getRunOptions = useCallback((strPayrollMonth?: string) => {
    const strMonth = strPayrollMonth?.trim().slice(0, 7);
    if (!strMonth) {
      return dicFilterOptions.lstRuns;
    }
    return getUniqueOptions((objLookup?.lstRuns ?? [])
      .filter((dicRun) => dicRun.dtPayrollMonth?.slice(0, 7) === strMonth)
      .flatMap((dicRun) => [dicRun.strRunCode, dicRun.strRunName]));
  }, [dicFilterOptions.lstRuns, objLookup]);

  /**
   * Payroll Run dropdown (PayrollRunFilter) for the picked month: one option per run, newest first.
   * The value is "Run Name (RUN_CODE)", which the server matches to exactly that run. With no month
   * picked every run is listed.
   */
  const getMonthRunFilterOptions = useCallback((strPayrollMonth?: string): PayrollRunFilterOption[] => {
    const strMonth = strPayrollMonth?.trim().slice(0, 7);
    const dicSeen = new Set<string>();
    return [...(objLookup?.lstRuns ?? [])]
      .filter((dicRun) => !strMonth || dicRun.dtPayrollMonth?.slice(0, 7) === strMonth)
      .sort((dicLeft, dicRight) =>
        String(dicRight.dtPayrollMonth ?? "").localeCompare(String(dicLeft.dtPayrollMonth ?? ""))
        || String(dicRight.strRunCode ?? "").localeCompare(String(dicLeft.strRunCode ?? ""), undefined, { numeric: true }))
      .flatMap((dicRun) => {
        const strValue = formatRunFilterValue(dicRun.strRunName, dicRun.strRunCode);
        if (!strValue || dicSeen.has(strValue)) return [];
        dicSeen.add(strValue);
        const strStatus = (dicRun.strRunStatus || "").trim();
        return [{ strValue, strLabel: strStatus ? `${strValue} · ${strStatus}` : strValue }];
      });
  }, [objLookup]);

  /** One option per employee (value = employee code, label = "code - name") for multi-select filters. */
  const lstEmployeeOptions = useMemo(() => {
    const dicByCode = new Map<string, { strValue: string; strLabel: string }>();
    (objLookup?.lstEmployees ?? []).forEach((dicEmployee) => {
      const strCode = (dicEmployee.strEmployeeCode || "").trim();
      if (!strCode || dicByCode.has(strCode)) return;
      const strName = (dicEmployee.strEmployeeName || "").trim();
      dicByCode.set(strCode, { strValue: strCode, strLabel: strName ? `${strCode} - ${strName}` : strCode });
    });
    return Array.from(dicByCode.values()).sort((objA, objB) => objA.strLabel.localeCompare(objB.strLabel, undefined, { numeric: true }));
  }, [objLookup]);

  /** Latest payroll month that has results ("YYYY-MM"), or "" before the lookup loads / when none. */
  const strLatestPayrollMonth = useMemo(
    () => dicFilterOptions.lstMonths.filter((strMonth) => /^\d{4}-\d{2}$/.test(strMonth)).sort().pop() ?? "",
    [dicFilterOptions.lstMonths],
  );

  return {
    dicFilterOptions,
    getRunOptions,
    getMonthRunFilterOptions,
    blnLookupReady: objLookup !== null,
    strLookupError,
    setStrLookupError,
    lstEmployeeOptions,
    strLatestPayrollMonth,
  };
}

/** "Run Name (RUN_CODE)": the value a picked run is sent as (the server matches it to that run only). */
export function formatRunFilterValue(strRunName?: string | null, strRunCode?: string | null) {
  const strName = String(strRunName ?? "").trim();
  const strCode = String(strRunCode ?? "").trim();
  if (!strName) return strCode;
  return strCode ? `${strName} (${strCode})` : strName;
}

/** A payroll report search must name an employee, a payroll month or a run before it loads. */
export function hasPayrollReportCriteria(objFilters: {
  strSearchEmployee?: string;
  strSearchRun?: string;
  strPayrollMonth?: string;
}) {
  return Boolean(
    objFilters.strSearchEmployee?.trim() || objFilters.strSearchRun?.trim() || objFilters.strPayrollMonth?.trim(),
  );
}

export const strPayrollReportCriteriaMessage = "Select an employee, payroll month or run, then click Generate.";
