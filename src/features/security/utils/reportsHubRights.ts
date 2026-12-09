import { catalog, reportCategoryOrder } from "@/features/reports/reportCatalog";
import type { SecurityMenuNode } from "@/models/SecurityModels";

// User Rights shows Reports Hub with the same categories as the Reports Hub screen:
// Reports Hub > Payroll > Salary Register, Reports Hub > Statutory > PF ECR Report, ...
// Only the tree's shape changes. Every report keeps its own menu id and actions, so saved rights are
// unchanged. A category row that already exists in the menu (Leave Reports, Attendance Reports,
// Compensation) is reused as that category, so its own saved rights stay. Any other category is a
// display-only row (negative id, no actions); ticking it ticks every report inside it. Reports that
// are not in the hub catalog stay directly under Reports Hub.

const normalizeRoute = (strRoute: string | null | undefined) => (strRoute ?? "").trim().toLowerCase().split("?")[0].replace(/\/+$/, "");

const dicCategoryByRoute = new Map(catalog.map((objReport) => [normalizeRoute(objReport.href), objReport.category]));
const dicCatalogIndexByRoute = new Map(catalog.map((objReport, intIndex) => [normalizeRoute(objReport.href), intIndex]));

// Existing menu group rows that stand for a hub category.
const dicCategoryByGroupCode: Record<string, string> = {
  reports_payroll: "Payroll",
  reports_statutory: "Statutory",
  reports_compensation: "Compensation",
  reports_fnf: "FNF",
  reports_leave: "Leave",
  reports_attendance: "Attendance",
};

function isReportsHubNode(objNode: SecurityMenuNode) {
  return normalizeRoute(objNode.strRoutePath) === "/reports";
}

function groupCategory(objNode: SecurityMenuNode): string | null {
  return dicCategoryByGroupCode[objNode.strMenuCode.trim().toLowerCase()] ?? null;
}

function regroupReportsHub(objHub: SecurityMenuNode): SecurityMenuNode {
  const dicReportsByCategory = new Map<string, SecurityMenuNode[]>();
  const dicGroupNodeByCategory = new Map<string, SecurityMenuNode>();
  const lstOther: SecurityMenuNode[] = [];

  const fnVisit = (lstNodes: SecurityMenuNode[]) => {
    lstNodes.forEach((objNode) => {
      const strCategory = dicCategoryByRoute.get(normalizeRoute(objNode.strRoutePath));
      if (strCategory) {
        dicReportsByCategory.set(strCategory, [...(dicReportsByCategory.get(strCategory) ?? []), objNode]);
        return;
      }
      const strGroupCategory = groupCategory(objNode);
      if (strGroupCategory && !normalizeRoute(objNode.strRoutePath)) {
        // A category row from the menu: keep the row (and its rights), regroup what is inside it.
        dicGroupNodeByCategory.set(strGroupCategory, objNode);
        fnVisit(objNode.lstChildren);
        return;
      }
      lstOther.push(objNode);
    });
  };
  fnVisit(objHub.lstChildren);

  const lstCategoryNodes = reportCategoryOrder.flatMap((strCategory, intIndex): SecurityMenuNode[] => {
    const lstReports = (dicReportsByCategory.get(strCategory) ?? []).sort((objLeft, objRight) =>
      (dicCatalogIndexByRoute.get(normalizeRoute(objLeft.strRoutePath)) ?? 0) - (dicCatalogIndexByRoute.get(normalizeRoute(objRight.strRoutePath)) ?? 0));
    const objGroupNode = dicGroupNodeByCategory.get(strCategory);
    if (!lstReports.length && !objGroupNode) return [];
    const blnChildAllowed = lstReports.some((objReport) => objReport.blnIsAllowed);
    if (objGroupNode) {
      return [{ ...objGroupNode, strMenuName: strCategory, lstChildren: lstReports, blnIsAllowed: objGroupNode.blnIsAllowed || blnChildAllowed }];
    }
    return [{
      intMenuID: -(Math.abs(objHub.intMenuID) * 100 + intIndex + 1),
      strMenuCode: `reports_hub_category_${strCategory.toLowerCase()}`,
      strMenuName: strCategory,
      strRoutePath: null,
      strIconName: null,
      strModuleType: objHub.strModuleType,
      intMenuLevel: objHub.intMenuLevel + 1,
      blnIsAllowed: blnChildAllowed,
      lstActions: [],
      lstChildren: lstReports,
    }];
  });

  return { ...objHub, lstChildren: [...lstCategoryNodes, ...lstOther] };
}

/** Reshapes the Reports Hub branch of a User Rights tree into the hub's categories. */
export function groupReportsHubRights(lstNodes: SecurityMenuNode[]): SecurityMenuNode[] {
  return lstNodes.map((objNode) =>
    isReportsHubNode(objNode) ? regroupReportsHub(objNode) : { ...objNode, lstChildren: groupReportsHubRights(objNode.lstChildren) });
}
