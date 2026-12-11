import type { SalaryRegisterRow } from "@/features/reports/services/salaryRegisterReportService";

/**
 * Column layout + gross figures for the Salary Register "Show arrear columns separately" toggle.
 *
 * ON  - each arrear column is shown right beside its main component:
 *       Basic | Basic Arrear | HRA | HRA Arrear ... Gross Earning | PF | PF on Arrears ... Gross Deduction | Net
 * OFF - arrear columns are hidden.
 * In both modes Gross Earning / Gross Deduction include the arrear amounts.
 *
 * Net Earning is the actual pay in both modes (backend value, already includes arrears).
 */
export type SalaryRegisterArrearLayout = {
  blnShowArrearColumns: boolean;
  lstPaymentColumns: string[];
  lstArrearPaymentColumns: string[];
  lstRecoveryColumns: string[];
  lstArrearRecoveryColumns: string[];
  fnGrossEarning: (dicRow: SalaryRegisterRow) => number;
  fnGrossDeduction: (dicRow: SalaryRegisterRow) => number;
};

function round2(decValue: number) {
  return Math.round(decValue * 100) / 100;
}

/** "Basic Arrear" / "Basic Arrears" / "Basic Recovery" / "PF on Arrears" -> the main column it belongs to. */
export function arrearBaseName(strArrear: string): string {
  return strArrear.replace(/\s+on\s+arrears?$/i, "").replace(/\s+(arrears?|recovery)$/i, "").trim();
}

/**
 * Regular columns in their order, each followed by its arrear column(s). An arrear whose main
 * column is not in the list keeps its place relative to the backend order (the backend already
 * orders arrears right after their component).
 */
export function placeArrearsBesideMain(lstAll: string[], setArrear: Set<string>): string[] {
  const lstRegular = lstAll.filter((strColumn) => !setArrear.has(strColumn));
  const setRegular = new Set(lstRegular.map((strColumn) => strColumn.toLowerCase()));
  const dicPaired = new Map<string, string[]>();
  const lstUnpaired: string[] = [];
  lstAll.filter((strColumn) => setArrear.has(strColumn)).forEach((strArrear) => {
    const strBase = arrearBaseName(strArrear).toLowerCase();
    if (strBase && setRegular.has(strBase)) dicPaired.set(strBase, [...(dicPaired.get(strBase) ?? []), strArrear]);
    else lstUnpaired.push(strArrear);
  });
  const lstResult: string[] = [];
  lstAll.forEach((strColumn) => {
    if (setArrear.has(strColumn)) {
      if (lstUnpaired.includes(strColumn)) lstResult.push(strColumn);
      return;
    }
    lstResult.push(strColumn, ...(dicPaired.get(strColumn.toLowerCase()) ?? []));
  });
  return lstResult;
}

export function buildSalaryRegisterArrearLayout(
  lstAllPaymentColumns: string[],
  lstAllRecoveryColumns: string[],
  lstArrearColumns: string[],
  blnShowArrearColumns: boolean,
): SalaryRegisterArrearLayout {
  const setArrear = new Set(lstArrearColumns);
  const lstRegularPayments = lstAllPaymentColumns.filter((strColumn) => !setArrear.has(strColumn));
  const lstRegularRecoveries = lstAllRecoveryColumns.filter((strColumn) => !setArrear.has(strColumn));

  return {
    blnShowArrearColumns,
    // ON: arrears interleaved beside their main column (so the separate arrear lists stay empty).
    lstPaymentColumns: blnShowArrearColumns ? placeArrearsBesideMain(lstAllPaymentColumns, setArrear) : lstRegularPayments,
    lstArrearPaymentColumns: [],
    lstRecoveryColumns: blnShowArrearColumns ? placeArrearsBesideMain(lstAllRecoveryColumns, setArrear) : lstRegularRecoveries,
    lstArrearRecoveryColumns: [],
    // Gross always includes arrears (the backend gross already does): ON only adds the arrear
    // columns so they can be seen separately, so Net = Gross Earning - Gross Deduction in both modes.
    fnGrossEarning: (dicRow) => round2(Number(dicRow.decGrossEarning || 0)),
    fnGrossDeduction: (dicRow) => round2(Number(dicRow.decGrossDeduction || 0)),
  };
}
