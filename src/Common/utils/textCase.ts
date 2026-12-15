/**
 * Shared casing rule for master "Name" fields across the application.
 *
 * The first letter is always a capital; the rest is kept exactly as typed:
 *   "hrms" -> "Hrms", "cost Center" -> "Cost Center", "HUMAN RESOURCES" stays.
 * Codes are handled separately (fully upper-cased by each master).
 * The backend applies the same rule on save (app/utilities/TextCaseHelper.py).
 */
export function capitalizeFirstLetter(strValue: string): string {
  if (!strValue) return strValue;
  const intIndex = strValue.search(/\S/);
  if (intIndex < 0) return strValue;
  return strValue.slice(0, intIndex) + strValue.charAt(intIndex).toLocaleUpperCase() + strValue.slice(intIndex + 1);
}
