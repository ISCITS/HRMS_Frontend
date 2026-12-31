// Turns the technical reason stored for a skipped import row into a short, user-friendly sentence.
// Rules are matched on the stored text, so rows saved before this mapping existed are covered too.
const lstReasonRules: Array<[RegExp, string]> = [
  [/payroll is locked or finalized/i, "Payroll is already locked for this period, so attendance cannot be changed."],
  [/No active employee-specific or company-default attendance policy/i, "Shift is not assigned to this employee for this date."],
  [/outside the employee'?s? service period|outside the employee service period/i, "Date is before the joining date or after the exit date."],
  [/Employee Code is required/i, "Employee code is missing in the file."],
  [/No employee found with code/i, "Employee code was not found in HRMS."],
  [/is not a valid date/i, "Date in the file is not valid. Use YYYY-MM-DD."],
  [/Status must be one of/i, "Status in the file is not valid."],
  [/is not a valid time/i, "In Time / Out Time in the file is not valid. Use HH:MM."],
  [/identical \(single punch\)/i, "Only one punch found: In Time and Out Time are the same."],
  [/already finalized and cannot be overwritten|for this date is already finalized/i, "Attendance for this day is already finalized."],
  [/active regularization request/i, "A regularization request is pending for this day."],
  [/manually corrected by HR/i, "This day was manually corrected by HR."],
  [/Employee does not belong to the current tenant/i, "Employee does not belong to this company."],
  [/Shift does not belong to the current tenant/i, "Shift is not valid for this company."],
  [/no usable date\/status/i, "Row has no usable date or status. Correct the file and import again."],
  [/Could not save the imported attendance/i, "Row could not be saved. Please import it again."],
  [/IN and OUT time are required/i, "In Time and Out Time are required by the attendance policy."],
  [/Missing punches must be recorded as Absent/i, "Punch is missing: policy requires this day to be Absent."],
  [/Missing punches must be recorded as Half Day/i, "Punch is missing: policy requires this day to be Half Day."],
  [/Half Day worked hours must meet/i, "Worked hours do not fit a Half Day under the attendance policy."],
  [/Present worked hours must meet/i, "Worked hours are less than a full day under the attendance policy."],
  [/Company context is required/i, "Company could not be determined for this row."],
];

export function friendlyImportReason(strMessage: string | null | undefined): string {
  const strClean = (strMessage ?? "").replace(/^Import row \d+:\s*/i, "").trim();
  if (!strClean) return "Row could not be imported.";
  for (const [regRule, strFriendly] of lstReasonRules) {
    if (regRule.test(strClean)) return strFriendly;
  }
  return strClean;
}
