/** "01 Dec 2026, 03:45 pm" in the user's time zone; "-" when empty. */
export function formatLogDateTime(strValue: string | null | undefined) {
  if (!strValue) return "-";
  const objDate = new Date(strValue);
  if (Number.isNaN(objDate.getTime())) return strValue;
  return objDate.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** "1m 56s" between two times; "" for an action that took under a second. */
export function formatLogDuration(strStart: string, strEnd: string) {
  const intSeconds = Math.round((new Date(strEnd).getTime() - new Date(strStart).getTime()) / 1000);
  if (!Number.isFinite(intSeconds) || intSeconds < 1) return "";
  const intMinutes = Math.floor(intSeconds / 60);
  return intMinutes ? `${intMinutes}m ${intSeconds % 60}s` : `${intSeconds}s`;
}
