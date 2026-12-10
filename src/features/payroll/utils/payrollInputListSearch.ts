// Payroll Input list filters kept for the browser tab (sessionStorage), so the grid reopens on the
// same search after opening an input and saving it, instead of coming back blank.

export type PayrollInputListSearch = {
  strSearchEmployee: string;
  intPayrollRunID: number | null;
  strStatus: "All" | "Draft" | "Submitted" | "Locked";
};

const STORAGE_KEY = "hrms.payroll-input-list.search";
const lstStatuses: PayrollInputListSearch["strStatus"][] = ["All", "Draft", "Submitted", "Locked"];

function getStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function readPayrollInputListSearch(): PayrollInputListSearch | null {
  const objStorage = getStorage();
  if (!objStorage) return null;
  try {
    const objValue = JSON.parse(objStorage.getItem(STORAGE_KEY) ?? "null") as Partial<PayrollInputListSearch> | null;
    if (!objValue || typeof objValue !== "object") return null;
    const intRunID = Number(objValue.intPayrollRunID);
    return {
      strSearchEmployee: typeof objValue.strSearchEmployee === "string" ? objValue.strSearchEmployee : "",
      intPayrollRunID: Number.isSafeInteger(intRunID) && intRunID > 0 ? intRunID : null,
      strStatus: lstStatuses.includes(objValue.strStatus as PayrollInputListSearch["strStatus"])
        ? (objValue.strStatus as PayrollInputListSearch["strStatus"])
        : "All",
    };
  } catch {
    return null;
  }
}

export function savePayrollInputListSearch(objSearch: PayrollInputListSearch | null): void {
  const objStorage = getStorage();
  if (!objStorage) return;
  try {
    if (objSearch) objStorage.setItem(STORAGE_KEY, JSON.stringify(objSearch));
    else objStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage full or blocked: the list simply opens without the earlier search.
  }
}

/**
 * Called after a payroll input is saved: the list reopens on the earlier search, moved to the run
 * the input was saved in when that search was by run, so the saved input is in the grid.
 */
export function rememberPayrollInputListSearch({ intPayrollRunID }: { intPayrollRunID: number | null }): void {
  const objStored = readPayrollInputListSearch();
  if (objStored) {
    savePayrollInputListSearch({
      ...objStored,
      intPayrollRunID: objStored.intPayrollRunID && intPayrollRunID ? intPayrollRunID : objStored.intPayrollRunID,
    });
    return;
  }
  if (intPayrollRunID) {
    savePayrollInputListSearch({ strSearchEmployee: "", intPayrollRunID, strStatus: "All" });
  }
}
