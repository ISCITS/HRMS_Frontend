import { formatPayslipRunOption, getPayslipMonthKey } from "@/features/payroll/utils/payslipListFilters";

// Payroll Results screen filters. Every run with results is always listed (newest first) whatever
// month is chosen; the run and the month then follow each other so they can never contradict.

export type PayrollResultRun = {
  strRunCode: string;
  strRunName: string;
  dtPayrollMonth: string | null;
  strRunStatus?: string | null;
};

type RunAndMonth = { strSearchRun: string; strPayrollMonth: string };

function splitRuns(strValue: string) {
  return strValue.split(",").map((strItem) => strItem.trim()).filter(Boolean);
}

/** "Run name (CODE)" for every run, newest month first. */
export function getResultRunOptions(lstRuns: PayrollResultRun[]) {
  const lstNewestFirst = [...lstRuns].sort((dicLeft, dicRight) =>
    getPayslipMonthKey(dicRight.dtPayrollMonth).localeCompare(getPayslipMonthKey(dicLeft.dtPayrollMonth))
    || dicRight.strRunCode.localeCompare(dicLeft.strRunCode)
  );
  return Array.from(new Set(lstNewestFirst.map(formatPayslipRunOption).filter(Boolean)));
}

/** Statuses the runs actually have, in workflow order; any other value after them. */
export function getResultRunStatusOptions(lstRuns: PayrollResultRun[]) {
  const lstWorkflowOrder = ["Draft", "Validated", "Processed", "Finalized", "Cancelled"];
  const fnRank = (strStatus: string) => {
    const intIndex = lstWorkflowOrder.indexOf(strStatus);
    return intIndex < 0 ? lstWorkflowOrder.length : intIndex;
  };
  return Array.from(new Set(lstRuns.map((dicRun) => String(dicRun.strRunStatus ?? "").trim()).filter(Boolean)))
    .sort((strLeft, strRight) => fnRank(strLeft) - fnRank(strRight) || strLeft.localeCompare(strRight));
}

/** Latest payroll month ("YYYY-MM") that has results, or "". */
export function getLatestResultMonth(lstRuns: PayrollResultRun[]) {
  return lstRuns.map((dicRun) => getPayslipMonthKey(dicRun.dtPayrollMonth)).filter(Boolean).sort().pop() ?? "";
}

/** Picking runs moves the month to theirs (no month when they are of different months). Typed text leaves it. */
export function selectResultRuns<TFilters extends RunAndMonth>(dicFilters: TFilters, strSearchRun: string, lstRuns: PayrollResultRun[]): TFilters {
  const setPicked = new Set(splitRuns(strSearchRun));
  const setMonths = new Set(
    lstRuns
      .filter((dicRun) => setPicked.has(formatPayslipRunOption(dicRun)))
      .map((dicRun) => getPayslipMonthKey(dicRun.dtPayrollMonth))
  );
  if (setMonths.size === 0) return { ...dicFilters, strSearchRun };
  return { ...dicFilters, strSearchRun, strPayrollMonth: setMonths.size === 1 ? [...setMonths][0] : "" };
}

/** Choosing a month drops the picked runs of other months, which could never match it. */
export function selectResultMonth<TFilters extends RunAndMonth>(dicFilters: TFilters, strPayrollMonth: string, lstRuns: PayrollResultRun[]): TFilters {
  if (!strPayrollMonth) return { ...dicFilters, strPayrollMonth };
  const setOtherMonthRuns = new Set(
    lstRuns.filter((dicRun) => getPayslipMonthKey(dicRun.dtPayrollMonth) !== strPayrollMonth).map(formatPayslipRunOption)
  );
  return {
    ...dicFilters,
    strPayrollMonth,
    strSearchRun: splitRuns(dicFilters.strSearchRun).filter((strRun) => !setOtherMonthRuns.has(strRun)).join(", "),
  };
}
