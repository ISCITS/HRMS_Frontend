import type {
  AccountMappingRecord, AccountMappingSaveRow, MissingAccountCode, PayCodeRecord,
} from "@/features/account-code-mapping/services/accountCodeMappingService";

/** One row of the Account Mapping grid: a saved row, a row being added, or a payroll amount that has no accounts yet. */
export type AccountMappingDraft = {
  strKey: string;
  intID: number | null;
  intPayCodeID: number | null;
  strPayCode: string;
  strDescription: string;
  strPaymentMode: string;
  strEmployeeCategory: string;
  intDrAccountID: number | null;
  intCrAccountID: number | null;
  blnIsActive: boolean;
  /** Why payroll has no account code for this row in the checked month; empty = nothing is missing. */
  strIssue: string;
  decAmount: number | null;
};

const lstPaymentModeOrder = ["Current Payment", "Arrear Payment", "Current Recovery", "Arrear Recovery"];

export const transactionModeOf = (strPaymentMode: string) => (strPaymentMode ? (strPaymentMode.endsWith("Recovery") ? "Recoveries" : "Payments") : "");

const comboKey = (objRow: Pick<AccountMappingDraft, "intPayCodeID" | "strPaymentMode" | "strEmployeeCategory">) =>
  `${objRow.intPayCodeID}|${objRow.strPaymentMode}|${objRow.strEmployeeCategory.toUpperCase().replace(/[^A-Z0-9]/g, "")}`;

export function sortDrafts(lstDrafts: AccountMappingDraft[]) {
  // Rows without a pay code come last, as in the report.
  return [...lstDrafts].sort((objA, objB) =>
    Number(!objA.strPayCode) - Number(!objB.strPayCode)
    || objA.strPayCode.localeCompare(objB.strPayCode, undefined, { numeric: true })
    || lstPaymentModeOrder.indexOf(objA.strPaymentMode) - lstPaymentModeOrder.indexOf(objB.strPaymentMode)
    || objA.strEmployeeCategory.localeCompare(objB.strEmployeeCategory));
}

/** The saved rows of a site, plus the month's amounts without accounts as rows to fill in. */
export function buildDrafts(lstSaved: AccountMappingRecord[], lstMissing: MissingAccountCode[]) {
  const lstDrafts: AccountMappingDraft[] = lstSaved.map((objRow) => ({
    strKey: `saved-${objRow.intID}`, intID: objRow.intID, intPayCodeID: objRow.intPayCodeID, strPayCode: objRow.strPayCode, strDescription: objRow.strDescription,
    strPaymentMode: objRow.strPaymentMode, strEmployeeCategory: objRow.strEmployeeCategory, intDrAccountID: objRow.intDrAccountID,
    intCrAccountID: objRow.intCrAccountID, blnIsActive: objRow.blnIsActive, strIssue: "", decAmount: null,
  }));
  const dicByCombo = new Map(lstDrafts.map((objRow) => [comboKey(objRow), objRow]));
  lstMissing.forEach((objMissing) => {
    const objExisting = objMissing.intPayCodeID === null ? undefined : dicByCombo.get(comboKey(objMissing));
    if (objExisting) {
      // Saved but switched off, or listed already for another component with the same accounts.
      if (objExisting.intID !== null) objExisting.strIssue = "This row is inactive.";
      objExisting.decAmount = objMissing.decAmount === null ? null : (objExisting.decAmount ?? 0) + objMissing.decAmount;
      return;
    }
    const objDraft: AccountMappingDraft = {
      strKey: `missing-${objMissing.intID}`, intID: null, intPayCodeID: objMissing.intPayCodeID, strPayCode: objMissing.strPayCode, strDescription: objMissing.strDescription,
      strPaymentMode: objMissing.strPaymentMode, strEmployeeCategory: objMissing.strEmployeeCategory, intDrAccountID: null, intCrAccountID: null,
      blnIsActive: true, strIssue: objMissing.strIssue, decAmount: objMissing.decAmount,
    };
    lstDrafts.push(objDraft);
    if (objMissing.intPayCodeID !== null) dicByCombo.set(comboKey(objDraft), objDraft);
  });
  return sortDrafts(lstDrafts);
}

/** New rows for every chosen payment mode and category; combinations already in the grid are skipped. */
export function addDrafts(
  lstDrafts: AccountMappingDraft[], objPayCode: PayCodeRecord, lstModes: string[], lstCategories: string[], intDrAccountID: number, intCrAccountID: number,
) {
  const dicByCombo = new Map(lstDrafts.map((objRow) => [comboKey(objRow), objRow]));
  const lstNext = [...lstDrafts];
  let intAdded = 0;
  let intSkipped = 0;
  lstModes.forEach((strPaymentMode) => lstCategories.forEach((strEmployeeCategory) => {
    const objNew: AccountMappingDraft = {
      strKey: "", intID: null, intPayCodeID: objPayCode.intID, strPayCode: objPayCode.strPayCode, strDescription: objPayCode.strDescription,
      strPaymentMode, strEmployeeCategory, intDrAccountID, intCrAccountID, blnIsActive: true, strIssue: "", decAmount: null,
    };
    const strCombo = comboKey(objNew);
    objNew.strKey = `new-${strCombo}`;
    const objExisting = dicByCombo.get(strCombo);
    if (objExisting && (objExisting.intID !== null || objExisting.intDrAccountID || objExisting.intCrAccountID)) {
      intSkipped += 1;
      return;
    }
    // An amount waiting for its accounts is filled in place.
    if (objExisting) lstNext[lstNext.indexOf(objExisting)] = { ...objExisting, intDrAccountID, intCrAccountID };
    else lstNext.push(objNew);
    intAdded += 1;
  }));
  return { lstDrafts: sortDrafts(lstNext), intAdded, intSkipped };
}

/** The changed rows to save. Missing amounts nobody filled in are not changes; half filled rows and equal accounts are errors. */
export function collectChanges(lstDrafts: AccountMappingDraft[], lstSaved: AccountMappingRecord[]) {
  const dicSaved = new Map(lstSaved.map((objRow) => [objRow.intID, objRow]));
  const lstRows: AccountMappingSaveRow[] = [];
  const setInvalid = new Set<string>();
  lstDrafts.forEach((objRow) => {
    const objOld = objRow.intID === null ? undefined : dicSaved.get(objRow.intID);
    if (objOld
      ? objOld.intDrAccountID === objRow.intDrAccountID && objOld.intCrAccountID === objRow.intCrAccountID && objOld.blnIsActive === objRow.blnIsActive
      : !objRow.intDrAccountID && !objRow.intCrAccountID) return;
    if (!objRow.intDrAccountID || !objRow.intCrAccountID || objRow.intDrAccountID === objRow.intCrAccountID) setInvalid.add(objRow.strKey);
    lstRows.push({
      intID: objRow.intID, intPayCodeID: objRow.intPayCodeID, strPaymentMode: objRow.strPaymentMode, strEmployeeCategory: objRow.strEmployeeCategory,
      intDrAccountID: objRow.intDrAccountID ?? 0, intCrAccountID: objRow.intCrAccountID ?? 0, blnIsActive: objRow.blnIsActive,
    });
  });
  const setKept = new Set(lstDrafts.map((objRow) => objRow.intID));
  const lstDeletedIDs = lstSaved.filter((objRow) => !setKept.has(objRow.intID)).map((objRow) => objRow.intID);
  return { lstRows, lstDeletedIDs, setInvalid, intCount: lstRows.length + lstDeletedIDs.length };
}
