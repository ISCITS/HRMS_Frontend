// Payslips screen filters. The dropdowns come from a light server lookup (every employee, run and
// month with payslips); the list itself loads only after the user picks an employee, month, run,
// department or location and searches. The server narrows by all of them (contains-match); this
// file then applies the exact selection, plus the payslip status, which only the screen knows.
// A value picked from a dropdown matches only that value ("1000003" is not "10000037", "Production"
// is not "Production Support"); text typed that is no exact value still matches as "contains".
// Run names repeat across months ("Sept 2026 Payroll" is used by several runs), so a run option
// carries its code and a selected option matches only that run.

export type PayslipFilterRow = {
  strEmployeeCode: string;
  strEmployeeName: string;
  strRunCode: string;
  strRunName: string;
  dtPayrollMonth: string | null;
  strDepartmentName?: string | null;
  strLocationName?: string | null;
  strPayslipStatus?: string | null;
};

export type PayslipFilterValues = {
  strSearchEmployee: string;
  strSearchRun: string;
  strPayrollMonth: string;
  strStatus: string;
  strDepartment: string;
  strLocation: string;
};

const lstMonthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function splitPayslipFilterValue(strValue: string) {
  return strValue
    .split(",")
    .map((strItem) => strItem.trim().toLowerCase())
    .filter(Boolean);
}

/** "2026-09" for any payroll month date ("2026-09-11", "2026-09-01T00:00:00"). */
export function getPayslipMonthKey(strDate: string | null | undefined) {
  const objMatch = /^(\d{4})-(\d{2})/.exec(String(strDate ?? "").trim());
  return objMatch ? `${objMatch[1]}-${objMatch[2]}` : "";
}

/** "Sep 2026" for "2026-09". */
export function formatPayslipMonthOption(strMonthKey: string) {
  const objMatch = /^(\d{4})-(\d{2})$/.exec(strMonthKey);
  const strMonthName = objMatch ? lstMonthNames[Number(objMatch[2]) - 1] : undefined;
  return objMatch && strMonthName ? `${strMonthName} ${objMatch[1]}` : strMonthKey;
}

export function formatPayslipRunOption(dicRow: Pick<PayslipFilterRow, "strRunCode" | "strRunName">) {
  const strName = String(dicRow.strRunName ?? "").trim();
  const strCode = String(dicRow.strRunCode ?? "").trim();
  if (!strName) return strCode;
  return strCode ? `${strName} (${strCode})` : strName;
}

/**
 * Run dropdown entries: the value stays "Name (CODE)" so a pick matches exactly one run; the label
 * is the run name alone, with the code added only when two listed runs share the same name.
 */
export function buildPayslipRunFilterOptions(lstRunOptions: string[]) {
  const getName = (strOption: string) => strOption.replace(/\s*\([^()]+\)$/, "").trim() || strOption;
  const dicNameCounts = new Map<string, number>();
  lstRunOptions.forEach((strOption) => {
    const strName = getName(strOption).toLowerCase();
    dicNameCounts.set(strName, (dicNameCounts.get(strName) ?? 0) + 1);
  });
  return lstRunOptions.map((strOption) => {
    const strName = getName(strOption);
    return { strValue: strOption, strLabel: (dicNameCounts.get(strName.toLowerCase()) ?? 0) > 1 ? strOption : strName };
  });
}

/** Selected month options ("Sep 2026") or typed months ("2026-09") as month keys. */
export function getPayslipMonthKeys(strValue: string) {
  return splitPayslipFilterValue(strValue)
    .map((strNeedle) => {
      const strKey = getPayslipMonthKey(strNeedle);
      if (strKey) return strKey;
      const objMatch = /^([a-z]{3})[a-z]*\s+(\d{4})$/.exec(strNeedle);
      const intMonth = objMatch ? lstMonthNames.findIndex((strName) => strName.toLowerCase() === objMatch[1]) : -1;
      return objMatch && intMonth >= 0 ? `${objMatch[2]}-${String(intMonth + 1).padStart(2, "0")}` : "";
    })
    .filter(Boolean);
}

function lowerValues(lstValues: Array<string | null | undefined>) {
  return lstValues.map((strValue) => String(strValue ?? "").trim().toLowerCase()).filter(Boolean);
}

/**
 * A needle equal to a value some row has (a dropdown pick) must equal one of this row's values; any
 * other needle (typed text) matches when one of this row's values contains it.
 */
function matchesSelection(lstNeedles: string[], setKnownValues: Set<string>, lstRowValues: Array<string | null | undefined>) {
  if (lstNeedles.length === 0) return true;
  const lstValues = lowerValues(lstRowValues);
  return lstNeedles.some((strNeedle) =>
    setKnownValues.has(strNeedle)
      ? lstValues.includes(strNeedle)
      : lstValues.some((strValue) => strValue.includes(strNeedle))
  );
}

function employeeValues(dicRow: Pick<PayslipFilterRow, "strEmployeeCode" | "strEmployeeName">) {
  return [dicRow.strEmployeeCode, dicRow.strEmployeeName, `${dicRow.strEmployeeCode} - ${dicRow.strEmployeeName}`];
}

/** Dropdown choices from the server (employees and runs that have payslips), loaded without any figures. */
export type PayslipFilterLookup = {
  lstEmployees: Array<{
    intEmployeeID: number;
    strEmployeeCode: string;
    strEmployeeName: string;
    strDepartmentName?: string | null;
    strLocationName?: string | null;
  }>;
  lstRuns: Array<{
    strRunCode: string;
    strRunName: string;
    dtPayrollMonth: string | null;
    strPayslipStatus?: string | null;
  }>;
  /** Starting value of the "Show Leave Balance" switch (Settings > Payroll). */
  blnShowLeaveBalance?: boolean;
};

type PayslipRunLike = Pick<PayslipFilterRow, "strRunCode" | "strRunName" | "dtPayrollMonth">;

function matchesRun(lstNeedles: string[], dicRow: PayslipRunLike) {
  if (lstNeedles.length === 0) return true;
  const strOption = formatPayslipRunOption(dicRow).toLowerCase();
  const strCode = String(dicRow.strRunCode ?? "").trim().toLowerCase();
  return lstNeedles.some((strNeedle) =>
    strNeedle === strOption || strNeedle === strCode
      // Typed text: part of the run name or code.
      || (!/\(.+\)$/.test(strNeedle) && strOption.includes(strNeedle))
  );
}

function matchesMonth(strValue: string, dicRow: Pick<PayslipFilterRow, "dtPayrollMonth">) {
  if (splitPayslipFilterValue(strValue).length === 0) return true;
  return getPayslipMonthKeys(strValue).includes(getPayslipMonthKey(dicRow.dtPayrollMonth));
}

export function filterPayslipRows<TRow extends PayslipFilterRow>(lstRows: TRow[], dicFilters: PayslipFilterValues) {
  const lstEmployees = splitPayslipFilterValue(dicFilters.strSearchEmployee);
  const lstRuns = splitPayslipFilterValue(dicFilters.strSearchRun);
  const lstStatuses = dicFilters.strStatus === "All" ? [] : splitPayslipFilterValue(dicFilters.strStatus);
  const lstDepartments = splitPayslipFilterValue(dicFilters.strDepartment);
  const lstLocations = splitPayslipFilterValue(dicFilters.strLocation);
  const setEmployees = new Set(lowerValues(lstRows.flatMap(employeeValues)));
  const setStatuses = new Set(lowerValues(lstRows.map((dicRow) => dicRow.strPayslipStatus || "Processed")));
  const setDepartments = new Set(lowerValues(lstRows.map((dicRow) => dicRow.strDepartmentName)));
  const setLocations = new Set(lowerValues(lstRows.map((dicRow) => dicRow.strLocationName)));
  return lstRows.filter((dicRow) =>
    matchesSelection(lstEmployees, setEmployees, employeeValues(dicRow))
    && matchesRun(lstRuns, dicRow)
    && matchesMonth(dicFilters.strPayrollMonth, dicRow)
    && matchesSelection(lstStatuses, setStatuses, [dicRow.strPayslipStatus || "Processed"])
    && matchesSelection(lstDepartments, setDepartments, [dicRow.strDepartmentName])
    && matchesSelection(lstLocations, setLocations, [dicRow.strLocationName])
  );
}

/**
 * The run filter as the server reads it: a picked run option "Name (CODE)" becomes its code, typed
 * text is sent as typed. The server matches run name or code by "contains"; the exact run is then
 * kept on screen (filterPayslipRows).
 */
export function getPayslipRunServerFilter(strValue: string) {
  return strValue
    .split(",")
    .map((strItem) => strItem.trim())
    .filter(Boolean)
    .map((strItem) => /\(([^()]+)\)$/.exec(strItem)?.[1]?.trim() || strItem)
    .join(",");
}

/** One dropdown option per employee: "code - name" (code alone when there is no name). */
export function formatPayslipEmployeeOption(dicEmployee: Pick<PayslipFilterRow, "strEmployeeCode" | "strEmployeeName">) {
  const strCode = String(dicEmployee.strEmployeeCode ?? "").trim();
  const strName = String(dicEmployee.strEmployeeName ?? "").trim();
  if (!strCode) return strName;
  return strName ? `${strCode} - ${strName}` : strCode;
}

function getUniqueSorted(lstValues: Array<string | null | undefined>) {
  return Array.from(new Set(lstValues.map((strValue) => String(strValue ?? "").trim()).filter(Boolean)))
    .sort((strLeft, strRight) => strLeft.localeCompare(strRight));
}

/**
 * Dropdown options from every loaded payslip. Runs follow the chosen month(s) and months follow the
 * chosen run(s), so picking September lists only September's runs. Newest month and run first.
 */
export function buildPayslipFilterOptions(lstRows: PayslipFilterRow[], dicDraft: Pick<PayslipFilterValues, "strSearchRun" | "strPayrollMonth">) {
  const lstNewestFirst = [...lstRows].sort((dicLeft, dicRight) =>
    getPayslipMonthKey(dicRight.dtPayrollMonth).localeCompare(getPayslipMonthKey(dicLeft.dtPayrollMonth))
    || String(dicRight.strRunCode ?? "").localeCompare(String(dicLeft.strRunCode ?? ""))
  );
  const lstRunRows = lstNewestFirst.filter((dicRow) => matchesMonth(dicDraft.strPayrollMonth, dicRow));
  const lstMonthRows = lstNewestFirst.filter((dicRow) => matchesRun(splitPayslipFilterValue(dicDraft.strSearchRun), dicRow));
  return {
    lstEmployees: getUniqueSorted(lstRows.map(formatPayslipEmployeeOption)),
    lstRuns: Array.from(new Set(lstRunRows.map(formatPayslipRunOption).filter(Boolean))),
    lstMonths: Array.from(new Set(
      lstMonthRows.map((dicRow) => getPayslipMonthKey(dicRow.dtPayrollMonth)).filter(Boolean).map(formatPayslipMonthOption)
    )),
    lstDepartments: getUniqueSorted(lstRows.map((dicRow) => dicRow.strDepartmentName)),
    lstLocations: getUniqueSorted(lstRows.map((dicRow) => dicRow.strLocationName)),
    lstStatuses: getUniqueSorted(lstRows.map((dicRow) => dicRow.strPayslipStatus || "Processed")),
  };
}

/** Same dropdown options as buildPayslipFilterOptions, from the light server lookup. */
export function buildPayslipFilterOptionsFromLookup(
  objLookup: PayslipFilterLookup | null,
  dicDraft: Pick<PayslipFilterValues, "strSearchRun" | "strPayrollMonth">
) {
  const lstEmployees = objLookup?.lstEmployees ?? [];
  const lstNewestFirst = [...(objLookup?.lstRuns ?? [])].sort((dicLeft, dicRight) =>
    getPayslipMonthKey(dicRight.dtPayrollMonth).localeCompare(getPayslipMonthKey(dicLeft.dtPayrollMonth))
    || String(dicRight.strRunCode ?? "").localeCompare(String(dicLeft.strRunCode ?? ""))
  );
  const lstRunRows = lstNewestFirst.filter((dicRun) => matchesMonth(dicDraft.strPayrollMonth, dicRun));
  const lstMonthRows = lstNewestFirst.filter((dicRun) => matchesRun(splitPayslipFilterValue(dicDraft.strSearchRun), dicRun));
  return {
    lstEmployees: getUniqueSorted(lstEmployees.map(formatPayslipEmployeeOption)),
    lstRuns: Array.from(new Set(lstRunRows.map(formatPayslipRunOption).filter(Boolean))),
    lstMonths: Array.from(new Set(
      lstMonthRows.map((dicRun) => getPayslipMonthKey(dicRun.dtPayrollMonth)).filter(Boolean).map(formatPayslipMonthOption)
    )),
    lstDepartments: getUniqueSorted(lstEmployees.map((dicEmployee) => dicEmployee.strDepartmentName)),
    lstLocations: getUniqueSorted(lstEmployees.map((dicEmployee) => dicEmployee.strLocationName)),
    lstStatuses: getUniqueSorted(lstNewestFirst.map((dicRun) => dicRun.strPayslipStatus || "Processed")),
  };
}

/**
 * The payslip list loads once an employee, month, payroll run, department or location is chosen
 * (status alone would load every payslip of every month).
 */
export function hasPayslipSearchCriteria(
  dicFilters: Pick<PayslipFilterValues, "strSearchEmployee" | "strPayrollMonth"> &
    Partial<Pick<PayslipFilterValues, "strSearchRun" | "strDepartment" | "strLocation">>
) {
  return splitPayslipFilterValue(dicFilters.strSearchEmployee).length > 0
    || getPayslipMonthKeys(dicFilters.strPayrollMonth).length > 0
    || splitPayslipFilterValue(dicFilters.strSearchRun ?? "").length > 0
    || splitPayslipFilterValue(dicFilters.strDepartment ?? "").length > 0
    || splitPayslipFilterValue(dicFilters.strLocation ?? "").length > 0;
}
