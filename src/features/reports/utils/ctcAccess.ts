import type { ActionRightsResponse } from "@/models/AuthModels";

export const CTC_REPORT_ROUTE = "/reports/ctc-format";

export function hasCtcAction(rights: ActionRightsResponse | null | undefined, action: string): boolean {
  return Object.entries(rights?.dicAllowedActions ?? {}).some(([module, actions]) =>
    module === "REPORT_CTC_FORMAT"
    && actions.includes(action)
    && ["all", "self", "team"].includes(rights?.dicAccessScopeByAction?.[`${module}:${action}`] ?? "none"));
}
