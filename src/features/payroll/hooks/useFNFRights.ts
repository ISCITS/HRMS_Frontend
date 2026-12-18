"use client";

import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";

const lstFNFModuleCodes = ["PAYROLL_FNF_SETTLEMENTS", "PAYROLL_FNF", "FNF_SETTLEMENTS"];

/** F&F actions granted in User Group Rights on the Full and Final Settlement menu. They match the
 * backend checks in FNFSettlementRoutes.ensureFNFActionAllowed. */
export type FNFAction = "view" | "add" | "edit" | "calculate" | "approve" | "release" | "lock" | "mark_paid" | "cancel" | "export" | "set_inactive";

const dicActionAliases: Partial<Record<FNFAction, string[]>> = {
  add: ["add", "create"],
};

export function useFNFRights() {
  const objAccess = useModuleActionAccess(lstFNFModuleCodes);

  function can(strAction: FNFAction) {
    const lstCodes = dicActionAliases[strAction] ?? [strAction];
    // Older setups granted payroll_fnf_<action> codes; they still count.
    return lstCodes.some((strCode) => objAccess.canDoAny(strCode) || objAccess.canDoAny(`payroll_fnf_${strCode}`));
  }

  function canView() {
    return objAccess.canViewAny() || can("view");
  }

  return { ...objAccess, can, canView };
}

/** The F&F reports have their own rights under Reports Hub > FNF (View / Export each; the Bank
 * Transfer File also has View Full Account Number). The codes
 * match FNFSettlementRoutes FNF_REPORT_*; they contain no "FNF" on purpose (see the backend note). */
export const FNF_REPORT_RIGHTS = {
  register: "REPORT_FF_SETTLEMENT_REGISTER",
  documents: "REPORT_FF_DOCUMENTS",
  detail: "REPORT_FF_DETAIL",
  bank: "REPORT_FF_BANK_TRANSFER",
} as const;
export type FNFReportKey = keyof typeof FNF_REPORT_RIGHTS;

export function useFNFReportRights(strReport: FNFReportKey) {
  const objAccess = useModuleActionAccess([FNF_REPORT_RIGHTS[strReport]]);

  function can(strAction: "view" | "export" | "view_full_account") {
    return objAccess.canDoAny(strAction);
  }

  function canView() {
    return objAccess.canViewAny() || can("view");
  }

  return { ...objAccess, can, canView };
}
