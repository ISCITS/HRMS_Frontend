/**
 * Days that can be paid to an employee who joins during the payroll month. Payroll pays whatever
 * payable days are entered, so the Payroll Input form warns when they are too many. Same rule as
 * JoinerPayableDays.py on the server.
 */
export type JoinerDaysInput = {
  /** YYYY-MM-DD */
  dtDateOfJoining?: string | null;
  /** Any date of the payroll month, YYYY-MM-DD. */
  dtPayrollMonth?: string | null;
  decPayableDays: number | null;
  decPaidDays: number | null;
  decLwpDays: number | null;
  decLopDays: number | null;
  strSource?: string | null;
};

/** Returns the most days possible and the days that would be paid, or null when nothing is wrong. */
export function getJoinerExcessDays(dicInput: JoinerDaysInput): { intMaxDays: number; decPaidDays: number } | null {
  const strJoining = dicInput.dtDateOfJoining?.slice(0, 10) ?? "";
  const strMonth = dicInput.dtPayrollMonth?.slice(0, 7) ?? "";
  const decPayable = dicInput.decPayableDays;
  if (!strMonth || !strJoining.startsWith(`${strMonth}-`) || decPayable === null || !Number.isFinite(decPayable)) {
    return null;
  }
  const intJoiningDay = Number(strJoining.slice(8, 10));
  if (intJoiningDay <= 1) {
    return null;
  }
  const [intYear, intMonth] = strMonth.split("-").map(Number);
  const intMonthDays = new Date(intYear, intMonth, 0).getDate();
  const intMaxDays = intMonthDays - intJoiningDay + 1;
  // LWP/LOP come off the payable days, except for the client import, whose days are already net.
  const blnNetDays = dicInput.strSource === "CLIENT_PAYABLE_DAYS_IMPORT" && dicInput.decPaidDays === decPayable;
  const decUnpaid = blnNetDays ? 0 : (dicInput.decLwpDays || 0) + (dicInput.decLopDays || 0);
  const decPaidDays = Math.max(0, Math.min(decPayable, intMonthDays) - decUnpaid);
  return decPaidDays > intMaxDays ? { intMaxDays, decPaidDays } : null;
}
