import { groupReportMenu, normalizeReportMenuRoute, reportCategoryName } from "@/features/reports/reportMenuGrouping";
import type { SecurityMenuNode } from "@/models/SecurityModels";

function regroupReportsHub(hub: SecurityMenuNode): SecurityMenuNode {
  const { categories, other } = groupReportMenu(hub.lstChildren, (node) => ({
    code: node.strMenuCode,
    name: node.strMenuName,
    route: node.strRoutePath,
    children: node.lstChildren,
  }));

  const groups = categories.map(({ name, parent, reports, index }): SecurityMenuNode => {
    const displayName = reportCategoryName(name);
    const childAllowed = reports.some((report) => report.blnIsAllowed);
    if (parent) {
      return { ...parent, strMenuName: displayName, lstChildren: reports, blnIsAllowed: parent.blnIsAllowed || childAllowed };
    }
    return {
      intMenuID: -(Math.abs(hub.intMenuID) * 100 + index + 1),
      strMenuCode: `reports_hub_category_${name.toLowerCase()}`,
      strMenuName: displayName,
      strRoutePath: null,
      strIconName: null,
      strModuleType: hub.strModuleType,
      intMenuLevel: hub.intMenuLevel + 1,
      blnIsAllowed: childAllowed,
      lstActions: [],
      lstChildren: reports,
    };
  });

  return { ...hub, lstChildren: [...groups, ...other] };
}

/** Reshapes the Reports Hub branch for display while retaining each menu's saved rights. */
export function groupReportsHubRights(nodes: SecurityMenuNode[]): SecurityMenuNode[] {
  return nodes.map((node) => normalizeReportMenuRoute(node.strRoutePath) === "/reports"
    ? regroupReportsHub(node)
    : { ...node, lstChildren: groupReportsHubRights(node.lstChildren) });
}
