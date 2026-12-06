import type { PaymentHoldFields, PaymentHoldFilter } from "@/features/payroll/types";

/** Salary payment hold - screen logic for the run's Review Results tab (kept here so it is unit tested). */

export const INT_PAYMENT_HOLD_REASON_MAX_LENGTH = 500;

type HoldRow = PaymentHoldFields & { intEmployeeID: number; decNetPayAmount?: number | null };

export function isPaymentHeld(dicRow: PaymentHoldFields | null | undefined): boolean {
  return Boolean(dicRow?.blnPaymentHeld);
}

export function filterRowsByPaymentHold<TRow extends PaymentHoldFields>(lstRows: TRow[], strFilter: PaymentHoldFilter): TRow[] {
  if (strFilter === "held") return lstRows.filter((dicRow) => isPaymentHeld(dicRow));
  if (strFilter === "not_held") return lstRows.filter((dicRow) => !isPaymentHeld(dicRow));
  return lstRows;
}

/** Held count and net pay on hold; the rest is what payslips, registers and the bank file carry. */
export function summarizePaymentHolds(lstRows: HoldRow[]) {
  let intHeldCount = 0;
  let decHeldNetPay = 0;
  let decPayableNetPay = 0;
  for (const dicRow of lstRows) {
    const decNet = Number(dicRow.decNetPayAmount ?? 0) || 0;
    if (isPaymentHeld(dicRow)) {
      intHeldCount += 1;
      decHeldNetPay += decNet;
    } else {
      decPayableNetPay += decNet;
    }
  }
  return {
    intHeldCount,
    intPayableCount: lstRows.length - intHeldCount,
    decHeldNetPay: Math.round(decHeldNetPay * 100) / 100,
    decPayableNetPay: Math.round(decPayableNetPay * 100) / 100,
  };
}

/** The selected employees split by the action that applies to them: hold the unheld, release the held. */
export function splitSelectionForHoldActions(lstRows: HoldRow[], setSelectedEmployeeIDs: Set<number>) {
  const lstToHold: number[] = [];
  const lstToRelease: number[] = [];
  for (const dicRow of lstRows) {
    if (!setSelectedEmployeeIDs.has(dicRow.intEmployeeID)) continue;
    if (isPaymentHeld(dicRow)) {
      lstToRelease.push(dicRow.intEmployeeID);
    } else {
      lstToHold.push(dicRow.intEmployeeID);
    }
  }
  return { lstToHold, lstToRelease };
}

/** Keeps only selections still visible (after a search / filter change or a reload). */
export function pruneSelection(setSelectedEmployeeIDs: Set<number>, lstVisibleRows: Array<{ intEmployeeID: number }>): Set<number> {
  const setVisible = new Set(lstVisibleRows.map((dicRow) => dicRow.intEmployeeID));
  const setNext = new Set<number>();
  setSelectedEmployeeIDs.forEach((intID) => {
    if (setVisible.has(intID)) setNext.add(intID);
  });
  return setNext.size === setSelectedEmployeeIDs.size ? setSelectedEmployeeIDs : setNext;
}

/** Empty when the reason is acceptable; otherwise the message to show. */
export function validateHoldReason(strReason: string): string {
  const strClean = strReason.trim();
  if (!strClean) return "Enter the reason for holding the salary payment.";
  if (strClean.length > INT_PAYMENT_HOLD_REASON_MAX_LENGTH) {
    return `Reason must be at most ${INT_PAYMENT_HOLD_REASON_MAX_LENGTH} characters.`;
  }
  return "";
}

/** Tooltip text for a row's hold chip. */
export function describePaymentHold(dicRow: PaymentHoldFields, fnFormatDateTime: (strValue: string | null | undefined) => string): string {
  if (isPaymentHeld(dicRow)) {
    const lstParts = [`On hold: ${dicRow.strPaymentHoldReason || "-"}`];
    if (dicRow.dtPaymentHeldOn || dicRow.strPaymentHeldByName) {
      lstParts.push(`Held ${dicRow.strPaymentHeldByName ? `by ${dicRow.strPaymentHeldByName} ` : ""}on ${fnFormatDateTime(dicRow.dtPaymentHeldOn)}`);
    }
    return lstParts.join(" · ");
  }
  if (dicRow.strPaymentHoldStatus === "RELEASED") {
    const lstParts = [`Released ${dicRow.strPaymentReleasedByName ? `by ${dicRow.strPaymentReleasedByName} ` : ""}on ${fnFormatDateTime(dicRow.dtPaymentReleasedOn)}`];
    if (dicRow.strPaymentReleaseRemarks) lstParts.push(dicRow.strPaymentReleaseRemarks);
    if (dicRow.strPaymentHoldReason) lstParts.push(`Earlier hold: ${dicRow.strPaymentHoldReason}`);
    return lstParts.join(" · ");
  }
  return "";
}
