/**
 * Shared casing rules for user-entered text. The backend applies the same rules on save
 * (app/utilities/TextCaseHelper.py) and the NAMECASE03 data script uses the same word list:
 * keep the three lists in step.
 *
 * Names (master "Name" fields, person and place names), NAMECASE03:
 *   every word starts with a capital, the rest is lower case:
 *   "PRODUCTION" -> "Production", "mr. JAI RAM" -> "Mr. Jai Ram", "IN-CHARGE" -> "In-Charge".
 *   Abbreviations in UPPER_CASE_WORDS (HR, IT, PF, RPL...) always stay in capitals, and runs of
 *   spaces collapse to one.
 * Codes keep the older rule (capitalizeFirstLetter): first letter capital, rest as typed.
 */

// Built at runtime: the project targets ES2017, where the "u" flag cannot be written as a literal.
const WORD_PATTERN = new RegExp("[\\p{L}\\p{M}\\p{N}]+", "gu");

const UPPER_CASE_WORDS = new Set<string>([
  // roles / departments
  "HR", "IT", "QA", "QC", "MD", "CEO", "CFO", "COO", "CTO", "GM", "AGM", "DGM", "VP", "AVP", "HOD",
  // payroll / statutory
  "HRA", "PF", "EPF", "VPF", "EPS", "ESI", "ESIC", "TDS", "LWF", "PT", "CTC", "DA", "LTA", "OT",
  "NPS", "EDLI", "CCA", "PLI", "KPI", "GST", "PAN", "UAN", "IFSC", "NEFT", "RTGS", "ECR", "FNF",
  "LOP", "LWP", "CL", "SL", "EL", "ML", "PL", "RH", "OD", "WFH", "ATM",
  // banks
  "SBI", "HDFC", "ICICI", "IDBI", "IDFC", "PNB", "UCO", "RBL", "BOB", "BOI", "IOB", "KVB", "DCB", "AU",
  // client units / standards seen in tenant data
  "RPL", "RDPL", "RDPL58", "RDPLGN", "NFC", "LHB", "NCR", "CSB", "ESAF", "NSDL", "YES", "ESS",
  // tax declarations
  "LIC", "PPF", "NSC", "ELSS", "ULIP", "HUF", "SSY",
  // roman numerals
  "II", "III", "IV", "VI", "VII", "VIII", "IX", "XI", "XII",
]);

// Joining words kept lower case when they stand alone between spaces, not first ("State Bank of India").
const LOWER_CASE_WORDS = new Set<string>(["of", "and", "the", "for", "in", "on", "at", "to", "by", "with", "from", "or"]);
const ORDINAL_PATTERN = /^\d+(st|nd|rd|th)$/i;
const HAS_WORD_PATTERN = new RegExp("[\\p{L}\\p{M}\\p{N}]", "u");

/** Names rule: each word capitalised, rest lower case, abbreviations kept in capitals. */
export function toNameCase(strValue: string): string {
  if (!strValue) return strValue;
  const strCollapsed = strValue.replace(/[ \t]{2,}/g, " ");
  return strCollapsed.replace(WORD_PATTERN, (strWord: string, intStart: number) => {
    const strUpper = strWord.toLocaleUpperCase();
    if (UPPER_CASE_WORDS.has(strUpper)) return strUpper;
    // "3rd" stays an ordinal; anything else starting with a digit is a code ("80C", "1B").
    if (/^\d/.test(strWord)) return ORDINAL_PATTERN.test(strWord) ? strWord.toLocaleLowerCase() : strUpper;
    const strLower = strWord.toLocaleLowerCase();
    const intEnd = intStart + strWord.length;
    if (
      LOWER_CASE_WORDS.has(strLower)
      && intStart > 0 && strCollapsed[intStart - 1] === " "
      && (intEnd === strCollapsed.length || strCollapsed[intEnd] === " ")
      && HAS_WORD_PATTERN.test(strCollapsed.slice(0, intStart))
    ) return strLower;
    return strWord.charAt(0).toLocaleUpperCase() + strLower.slice(1);
  });
}

/** Codes rule: first letter capital, the rest kept exactly as typed. */
export function capitalizeFirstLetter(strValue: string): string {
  if (!strValue) return strValue;
  const intIndex = strValue.search(/\S/);
  if (intIndex < 0) return strValue;
  return strValue.slice(0, intIndex) + strValue.charAt(intIndex).toLocaleUpperCase() + strValue.slice(intIndex + 1);
}
