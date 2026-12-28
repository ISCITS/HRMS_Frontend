// Client point 2.4: dropdown text must read the same way everywhere ("Fruit is Apple"),
// never "APPLE IS FRUIT" or "apple is fruit". Display only: stored values are not changed.
//
// Rule:
//  - Mixed case (e.g. "Fruit is Apple", "Senior Manager") is taken as typed on purpose: unchanged.
//  - All lowercase: first letter capitalised ("apple is fruit" -> "Apple is fruit").
//  - All uppercase: sentence case ("APPLE IS FRUIT" -> "Apple is fruit"), but known short forms
//    (HR, IT, PF, ESIC, ...) stay in capitals, and a single short word (up to 4 letters, e.g.
//    "OBC") is kept as is because it is almost always a short form.

const SHORT_FORMS = new Set([
  "HR", "IT", "PF", "ESI", "ESIC", "TDS", "CEO", "CFO", "COO", "CTO", "CIO", "GM", "AGM", "DGM",
  "VP", "AVP", "SVP", "MD", "QA", "QC", "R&D", "OBC", "SC", "ST", "GST", "PAN", "UAN", "IFSC",
  "NEFT", "RTGS", "IMPS", "UPI", "EMI", "CTC", "LTA", "HRA", "DA", "TA", "OT", "MIS", "SAP",
  "ERP", "AC", "NA", "HOD", "BU", "PSU", "NRI", "USA", "UK", "UAE", "ID", "IN", "II", "III", "IV",
]);

function capitaliseFirstLetter(strText: string): string {
  const intIndex = strText.search(/\p{L}/u);
  if (intIndex < 0) return strText;
  return strText.slice(0, intIndex) + strText.charAt(intIndex).toUpperCase() + strText.slice(intIndex + 1);
}

export function toDropdownLabelCase(strValue: string | null | undefined): string {
  const strText = String(strValue ?? "");
  if (!/\p{L}/u.test(strText)) return strText;
  const blnHasUpper = strText !== strText.toLowerCase();
  const blnHasLower = strText !== strText.toUpperCase();
  if (blnHasUpper && blnHasLower) return strText;
  if (!blnHasUpper) return capitaliseFirstLetter(strText);

  const strTrimmed = strText.trim();
  if (!/\s/.test(strTrimmed) && (strTrimmed.replace(/[^\p{L}]/gu, "").length <= 4 || SHORT_FORMS.has(strTrimmed))) {
    return strText;
  }
  const strSentence = strText
    .split(/(\s+|[-/(),.])/)
    .map((strPart) => (SHORT_FORMS.has(strPart) ? strPart : strPart.toLowerCase()))
    .join("");
  return capitaliseFirstLetter(strSentence);
}
