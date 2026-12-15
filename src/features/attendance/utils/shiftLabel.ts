import type { AttendancePolicy } from "@/features/attendance/types";

function toHourMinute(strTime?: string | null): string {
  return strTime ? strTime.slice(0, 5) : "";
}

/** Shift timing as "09:00 - 18:00"; empty when either time is missing. */
export function formatShiftTimings(objPolicy?: Pick<AttendancePolicy, "strInTime" | "strOutTime"> | null): string {
  const strIn = toHourMinute(objPolicy?.strInTime);
  const strOut = toHourMinute(objPolicy?.strOutTime);
  return strIn && strOut ? `${strIn} - ${strOut}` : "";
}

/** Shift name with its timing, e.g. "General Shift (09:00 - 18:00)". */
export function formatShiftLabel(objPolicy?: Pick<AttendancePolicy, "strPolicyName" | "strPolicyCode" | "strInTime" | "strOutTime"> | null): string {
  if (!objPolicy) return "";
  const strName = objPolicy.strPolicyName || objPolicy.strPolicyCode || "";
  const strTimings = formatShiftTimings(objPolicy);
  return strTimings ? `${strName} (${strTimings})` : strName;
}
