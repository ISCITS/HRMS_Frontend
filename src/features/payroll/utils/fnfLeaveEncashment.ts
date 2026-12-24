import type { FNFLeaveEncashmentRow, FNFLeaveOverrideMode } from "@/features/payroll/types";

export type FNFLeaveOverrideForm = {
  strLeaveTypeCode: string;
  strMode: FNFLeaveOverrideMode;
  strDays: string;
  strAmount: string;
  strReason: string;
};

const RX_NUMBER = /^\d+(\.\d{1,2})?$/;

/** Error message for the leave override form, or "" when it can be saved. */
export function validateFNFLeaveOverride(objForm: FNFLeaveOverrideForm): string {
  if (!objForm.strLeaveTypeCode.trim()) return "Choose the leave type.";
  const strDays = objForm.strDays.trim();
  if (objForm.strMode === "DAYS") {
    if (!RX_NUMBER.test(strDays) || Number(strDays) <= 0) return "Enter the leave days to encash (more than 0, up to 2 decimals). To pay nothing, override the amount to 0.";
    if (Number(strDays) > 366) return "Leave days cannot be more than 366.";
  } else {
    if (!RX_NUMBER.test(objForm.strAmount.trim())) return "Enter the encashment amount (0 or more, up to 2 decimals).";
    if (strDays && !RX_NUMBER.test(strDays)) return "Leave days must be a number (up to 2 decimals), or leave it blank.";
  }
  if (!objForm.strReason.trim()) return "Enter the reason for the override.";
  return "";
}

/** Amount a days override will pay at the F&F rule's per-day rate (preview; Calculate rounds the same way). */
export function previewFNFLeaveDaysAmount(strDays: string, decPerDay: number | null | undefined): number | null {
  if (!RX_NUMBER.test(strDays.trim()) || !decPerDay) return null;
  return Math.round(Number(strDays) * decPerDay);
}

/** Form prefilled from the row's override, else from what the balance pays. */
export function buildFNFLeaveOverrideForm(objRow: FNFLeaveEncashmentRow | null, strDefaultCode = "EL"): FNFLeaveOverrideForm {
  const objOverride = objRow?.objOverride;
  if (objOverride) {
    return {
      strLeaveTypeCode: objRow!.strLeaveTypeCode,
      strMode: objOverride.strMode,
      strDays: objOverride.decDays != null ? String(objOverride.decDays) : "",
      strAmount: objOverride.decAmount != null ? String(objOverride.decAmount) : "",
      strReason: objOverride.strReason || "",
    };
  }
  return {
    strLeaveTypeCode: objRow?.strLeaveTypeCode || strDefaultCode,
    strMode: "DAYS",
    strDays: objRow?.decSystemDays ? String(objRow.decSystemDays) : "",
    strAmount: objRow?.decSystemAmount ? String(objRow.decSystemAmount) : "",
    strReason: "",
  };
}

/** "Balance (12 days)", "HR days", "HR amount": where the paid figure comes from. */
export function describeFNFLeaveSource(objRow: FNFLeaveEncashmentRow): string {
  if (objRow.objOverride?.strMode === "AMOUNT") return "HR amount";
  if (objRow.objOverride?.strMode === "DAYS") return "HR days";
  if (objRow.decBalanceOnLwd == null) return "No leave balance";
  if (objRow.blnEncashable === false) return "Not encashable on exit";
  return "Leave balance";
}
