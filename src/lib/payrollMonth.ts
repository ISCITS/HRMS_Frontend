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
