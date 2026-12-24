const lstShortMonthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Payroll month shown everywhere as MMM-YYYY, e.g. "Nov-2026".
 *
 * Accepts "YYYY-MM", "YYYY-MM-DD" or a full ISO date-time. The year and month are read straight
 * from the text, so a time zone can never move the 1st of a month into the previous month.
 */
export function formatPayrollMonth(strValue?: string | null, strEmpty = "-"): string {
  const strText = String(strValue ?? "").trim();
  if (!strText) return strEmpty;
  const objMatch = /^(\d{4})-(\d{1,2})/.exec(strText);
  if (objMatch) {
    const intMonth = Number(objMatch[2]);
    if (intMonth >= 1 && intMonth <= 12) return `${lstShortMonthNames[intMonth - 1]}-${objMatch[1]}`;
  }
  const objDate = new Date(strText);
  if (Number.isNaN(objDate.getTime())) return strText;
  return `${lstShortMonthNames[objDate.getMonth()]}-${objDate.getFullYear()}`;
}

/** Sort key for a payroll month value ("YYYY-MM..." text): 0 when empty or unreadable. */
export function payrollMonthSortValue(strValue?: string | null): number {
  const objMatch = /^(\d{4})-(\d{1,2})/.exec(String(strValue ?? "").trim());
  return objMatch ? Number(objMatch[1]) * 100 + Number(objMatch[2]) : 0;
}

function toMonthValue(intYear: number, intMonthIndex: number): string {
  const objDate = new Date(intYear, intMonthIndex, 1);
  return `${objDate.getFullYear()}-${String(objDate.getMonth() + 1).padStart(2, "0")}`;
}

/** The current month as "YYYY-MM", by the local calendar. */
export function currentPayrollMonth(objToday = new Date()): string {
  return toMonthValue(objToday.getFullYear(), objToday.getMonth());
}

/**
 * Months a new payroll run can be created for, as "YYYY-MM": April to March of the current
 * financial year. In April the previous March is included too, as its payroll is often run then.
 */
export function payrollRunMonthRange(objToday = new Date()): { strMin: string; strMax: string } {
  const intMonthIndex = objToday.getMonth();
  const intStartYear = intMonthIndex >= 3 ? objToday.getFullYear() : objToday.getFullYear() - 1;
  return {
    strMin: toMonthValue(intStartYear, intMonthIndex === 3 ? 2 : 3),
    strMax: toMonthValue(intStartYear + 1, 2),
  };
}
