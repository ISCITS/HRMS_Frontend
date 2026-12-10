import { catalog, reportCategoryOrder } from "./reportCatalog";

export const normalizeReportMenuRoute = (route: string | null | undefined) =>
  (route ?? "").split("?")[0].trim().replace(/\/+$/, "").toLowerCase();

const catalogByRoute = new Map(catalog.map((report, index) => [report.href, { category: report.category, index }]));
const categoryByMenuCode = new Map(reportCategoryOrder.map((name) => [`reports_${name.toLowerCase()}`, name]));

type MenuBranch<T> = { code: string; route: string | null; children: T[] };

export function groupReportMenu<T>(nodes: T[], read: (node: T) => MenuBranch<T>) {
  const categories = new Map(reportCategoryOrder.map((name, index) => [name, { name, index, parent: undefined as T | undefined, reports: [] as T[] }]));
  const other: T[] = [];

  for (const node of nodes) {
    const { code, route, children } = read(node);
    const path = normalizeReportMenuRoute(route);
    const parentCategory = !path ? categories.get(categoryByMenuCode.get(code.trim().toLowerCase()) ?? "") : undefined;
    const catalogCategory = categories.get(catalogByRoute.get(path)?.category ?? "");
    if (parentCategory) {
      parentCategory.parent = node;
      parentCategory.reports.push(...children);
    } else if (catalogCategory) {
      catalogCategory.reports.push(node);
    } else {
      other.push(node);
    }
  }

  const order = (node: T) => catalogByRoute.get(normalizeReportMenuRoute(read(node).route))?.index ?? catalog.length;
  return {
    categories: [...categories.values()]
      .filter(({ parent, reports }) => parent !== undefined || reports.length > 0)
      .map((entry) => ({ ...entry, reports: entry.reports.sort((left, right) => order(left) - order(right)) })),
    other,
  };
}
