/**
 * Name of a run after its month, entity or schedule changed on the form: an empty or still suggested
 * name becomes the new suggestion; in a name the user typed only the month is updated.
 */
export function getNextRunName(strName: string, strSuggested: string, strLastSuggested: string, strMonth: string, strLastMonth: string) {
  const strCurrent = strName.trim().toLowerCase();
  if (!strCurrent || (strLastSuggested && strCurrent === strLastSuggested.toLowerCase())) return strSuggested;
  const intAt = strLastMonth && strLastMonth !== strMonth ? strName.toLowerCase().indexOf(strLastMonth.toLowerCase()) : -1;
  return intAt < 0 ? strName : `${strName.slice(0, intAt)}${strMonth}${strName.slice(intAt + strLastMonth.length)}`;
}

/** "Nov-2026 Payroll" from "Nov-2026 Payroll (PR-202611-001) · Finalized" or "PR-202611-001 - Nov-2026 Payroll". */
export function getRunNameOnly(strLabel: string) {
  const strWithoutStatus = strLabel.replace(/\s+·\s+[^·]+$/, "").trim();
  const strName = strWithoutStatus
    .replace(/\s*\(PR-[^()]+\)$/i, "")
    .replace(/^PR-[\w-]*\d\s+-\s+/i, "")
    .trim();
  return strName || strWithoutStatus;
}

/** Run names for a dropdown; runs that share a name keep their code so they can be told apart. */
export function buildRunNameLabels(lstLabels: string[]) {
  const lstNames = lstLabels.map(getRunNameOnly);
  const dicCounts = new Map<string, number>();
  lstNames.forEach((strName) => dicCounts.set(strName.toLowerCase(), (dicCounts.get(strName.toLowerCase()) ?? 0) + 1));
  return lstNames.map((strName, intIndex) =>
    (dicCounts.get(strName.toLowerCase()) ?? 0) > 1 ? lstLabels[intIndex].replace(/\s+·\s+[^·]+$/, "").trim() : strName
  );
}