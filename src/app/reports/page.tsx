"use client";

import Link from "next/link";
import { CTC_REPORT_ROUTE, hasCtcAction } from "@/features/reports/utils/ctcAccess";
import { useActionRights } from "@/features/security/hooks/useActionRights";
import { catalog, type Report } from "@/features/reports/reportCatalog";
import { groupReportMenu, normalizeReportMenuRoute, reportCategoryName } from "@/features/reports/reportMenuGrouping";
import { useEffect, useState } from "react";
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Breadcrumbs, Button, Chip,
  IconButton, InputAdornment,
  Tab, Tabs, TextField, Tooltip, Typography,
} from "@mui/material";
import Icon from "@mui/material/Icon";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import StarBorderRoundedIcon from "@mui/icons-material/StarBorderRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { authApiService } from "@/services/auth/AuthApiService";
import { authHelpers } from "@/lib/auth";
import type { MenuItem as AuthMenuItem } from "@/models/AuthModels";
import styles from "@/components/master/MasterScreen.module.css";
import { DottedLoader } from "@/components/shared/BlockingLoader";

const categoryIcons = new Map([
  ["Employee", "people"],
  ["Payroll", "payments"],
  ["Statutory", "account_balance"],
  ["Compensation", "currency_rupee"],
  ["FNF", "how_to_reg"],
  ["Leave", "event_available"],
  ["Attendance", "schedule"],
]);

type ReportGroup = { id: string; name: string; icon: string; reports: Report[] };

function authorizedReportGroups(items: AuthMenuItem[]): ReportGroup[] {
  const { categories, other } = groupReportMenu(items.flatMap((root) => root.lstChildren), (node) => ({
    code: node.strModuleCode,
    name: node.strModuleName,
    route: node.strRoute,
    children: node.lstChildren,
  }));
  const seen = new Set<string>();

  function collectReports(nodes: AuthMenuItem[], category: string): Report[] {
    return nodes.flatMap((item) => {
      const href = item.strRoute?.split("?")[0].trim().replace(/\/+$/, "");
      const path = normalizeReportMenuRoute(href);
      const reports: Report[] = [];
      if (item.lstPermissionCodes.length && href?.startsWith("/") && !href.startsWith("//")
        && path !== "/reports" && !href.includes("[") && !seen.has(path)) {
        seen.add(path);
        const known = catalog.find((report) => report.href === path);
        reports.push({
          href: known?.href ?? href,
          title: known?.title ?? item.strModuleName,
          description: known?.description ?? `View ${item.strModuleName.toLowerCase()} details.`,
          category,
        });
      }
      return [...reports, ...collectReports(item.lstChildren, category)];
    });
  }

  const groups = categories.map(({ name, reports }) => ({
    id: `category-${name}`,
    name: reportCategoryName(name),
    icon: categoryIcons.get(name) ?? "folder",
    reports: collectReports(reports, reportCategoryName(name)),
  }));
  const ungrouped: ReportGroup = { id: "ungrouped", name: "", icon: "", reports: [] };
  for (const node of other) {
    if (node.lstChildren.length) {
      groups.push({
        id: `menu-${node.strModuleCode}-${node.strModuleName}`,
        name: node.strModuleName,
        icon: "folder",
        reports: collectReports([node], node.strModuleName),
      });
    } else {
      ungrouped.reports.push(...collectReports([node], ""));
    }
  }
  return [...groups, ungrouped];
}

export default function ReportsPage() {
  const [menuGroups, setMenuGroups] = useState<ReportGroup[]>([]);
  const rights = useActionRights();
  const canViewCtc = !rights.blnLoading && hasCtcAction(rights.objRights, "view");
  const groups = menuGroups.map((group) => ({
    ...group,
    reports: group.reports.filter((report) => report.href.toLowerCase() !== CTC_REPORT_ROUTE || canViewCtc),
  })).filter((group) => group.reports.length > 0);
  const reports = groups.flatMap((group) => group.reports);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [storageKey, setStorageKey] = useState("");
  const [storageWarning, setStorageWarning] = useState(false);
  const [tab, setTab] = useState("all");
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [menu, user] = await Promise.all([
          authApiService.getMenu(authHelpers.getLanguageID(), true),
          authApiService.getCurrentUser(authHelpers.getLanguageID()),
        ]);
        if (!active) return;
        setMenuGroups(authorizedReportGroups(menu.Data.lstMenuItems));
        const key = `hrms:report-favorites:${authHelpers.getTenantID()}:${authHelpers.getCompanyID()}:${user.Data.objUser.intUserID}`;
        setStorageKey(key);
        try {
          const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
          if (Array.isArray(saved)) setFavorites(saved.filter((value): value is string => typeof value === "string"));
        } catch { setStorageWarning(true); }
      } catch { if (active) setError("Unable to load your authorized reports. Please try again by refreshing the page."); }
      finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, []);

  const favoriteReports = reports.filter((report) => favorites.includes(report.href));
  const scoped = tab === "favorites" ? favoriteReports : reports;
  const query = search.trim().toLowerCase();
  const scopedGroups = tab === "favorites" ? groups.map((group) => ({
    ...group,
    reports: group.reports.filter((report) => favorites.includes(report.href)),
  })) : groups;
  const availableCategories = scopedGroups.filter((group) => group.name && group.reports.length);
  const visible = scopedGroups
    .filter((group) => category === "All" || group.id === category)
    .flatMap((group) => group.reports)
    .filter((report) => `${report.title} ${report.description} ${report.category}`.toLowerCase().includes(query));
  const ungroupedReports = groups.find((group) => !group.name)?.reports ?? [];

  function toggleFavorite(href: string) {
    const next = favorites.includes(href) ? favorites.filter((value) => value !== href) : [...favorites, href];
    setFavorites(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch { setStorageWarning(true); }
    if (tab === "favorites" && category !== "All" && !scopedGroups.find((group) => group.id === category)?.reports.some((report) => report.href !== href)) setCategory("All");
  }

  function reportList(rows: Report[], showCategory = false) {
    return (
      <Box>
        {rows.map((report) => {
          const favorite = favorites.includes(report.href);
          return (
            <Box key={report.href} sx={{ display: "flex", alignItems: "center", gap: { xs: 0.5, sm: 1.5 }, borderBottom: 1, borderColor: "divider", "&:last-child": { borderBottom: 0 }, "&:hover": { bgcolor: "action.hover" } }}>
              <Box component={Link} href={report.href} sx={{ flex: 1, minWidth: 0, display: "grid", gridTemplateColumns: { xs: "24px minmax(0, 1fr)", md: "28px minmax(210px, 0.7fr) minmax(0, 1.6fr)" }, alignItems: "center", gap: { xs: 1.5, md: 2.5 }, py: 1.5, pl: { xs: 1, sm: 2 }, color: "text.primary", textDecoration: "none", borderRadius: 1, "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main" } }}>
                <DescriptionOutlinedIcon sx={{ color: "text.secondary" }} />
                <Box>
                  <Typography fontWeight={600}>{report.title}</Typography>
                  {showCategory && report.category && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{report.category}</Typography>}
                </Box>
                <Typography color="text.secondary" sx={{ gridColumn: { xs: "2", md: "auto" }, fontSize: "0.9375rem", borderLeft: { md: 1 }, borderColor: { md: "divider" }, pl: { md: 2.5 } }}>{report.description}</Typography>
              </Box>
              <Tooltip title={favorite ? "Remove from Favorites" : "Add to Favorites"}>
                <IconButton onClick={() => toggleFavorite(report.href)} aria-label={`${favorite ? "Remove" : "Add"} ${report.title} ${favorite ? "from" : "to"} Favorites`} aria-pressed={favorite} sx={{ color: favorite ? "warning.main" : "text.secondary" }}>
                  {favorite ? <StarRoundedIcon /> : <StarBorderRoundedIcon />}
                </IconButton>
              </Tooltip>
              <IconButton component={Link} href={report.href} aria-label={`Open ${report.title}`} sx={{ mr: { xs: 0.5, sm: 1 }, color: "text.primary" }}><ChevronRightRoundedIcon /></IconButton>
            </Box>
          );
        })}
      </Box>
    );
  }

  return (
    <Box className={`${styles.page} app-master-page-relative`} sx={{ "&&": { position: "absolute", inset: 0, height: "auto", width: "auto", minHeight: 0, overflow: "hidden" } }}>
      <Breadcrumbs className="app-breadcrumbs app-breadcrumbs-master" separator="/" aria-label="breadcrumb" sx={{ flexShrink: 0, mb: 1 }}>
        {/* The hub is a top-level menu: only its own name, no parent crumb. */}
        <Typography component="h1" className="app-breadcrumb-heading" aria-current="page">Reporting Hub</Typography>
      </Breadcrumbs>
      <Box className="app-master-table-panel" sx={{ "&&": { p: { xs: 1.5, sm: 2 } } }}>
      <TextField className="app-mui-text-field app-mui-text-field--rounded" fullWidth size="small" sx={{ flexShrink: 0 }} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search reports by name or keyword..." inputProps={{ "aria-label": tab === "favorites" ? "Search favorite reports" : "Search all authorized reports" }}
        InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon color="action" /></InputAdornment>, endAdornment: search ? <InputAdornment position="end"><IconButton size="small" aria-label="Clear report search" onClick={() => setSearch("")}><CloseRoundedIcon fontSize="small" /></IconButton></InputAdornment> : undefined }} />
      <Tabs className="app-employee-tabs" value={tab} onChange={(_, value: string) => { setTab(value); setCategory("All"); }} aria-label="Report views" sx={{ mt: 1, borderBottom: 1, borderColor: "divider", flexShrink: 0 }}>
        <Tab id="reports-tab-all" aria-controls="reports-panel" value="all" label={<Box component="span" className="app-employee-tab-label">All Reports</Box>} />
        <Tab id="reports-tab-favorites" aria-controls="reports-panel" value="favorites" label={<Box component="span" className="app-employee-tab-label">Favorites ({favoriteReports.length})</Box>} />
      </Tabs>
      <Box role="tabpanel" id="reports-panel" aria-labelledby={`reports-tab-${tab}`} sx={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, overflow: "hidden" }}>
        <Box sx={{ display: "flex", flexWrap: "wrap", flexShrink: 0, gap: 1, my: 1.5 }} aria-label="Report categories">
          <Button size="small" variant={category === "All" ? "contained" : "outlined"} onClick={() => setCategory("All")} aria-pressed={category === "All"} sx={{ borderRadius: 8, px: 3 }}>All{tab === "favorites" ? ` (${scoped.length})` : ""}</Button>
          {availableCategories.map((entry) => <Button key={entry.id} size="small" variant={category === entry.id ? "contained" : "outlined"} onClick={() => setCategory(entry.id)} aria-pressed={category === entry.id} sx={{ borderRadius: 8, px: 2 }}>{entry.name} ({entry.reports.length})</Button>)}
        </Box>
        <Box role="region" aria-label="Report list" tabIndex={0} sx={{ flex: "1 1 0", minHeight: 0, bgcolor: "#ffffff", overflowY: "scroll", overflowX: "hidden", overscrollBehaviorY: "contain", scrollbarGutter: "stable" }}>
        {storageWarning && <Alert severity="info" sx={{ mb: 2 }}>Favorites are available for this visit, but browser storage is unavailable.</Alert>}
        {loading ? <Box role="progressbar" aria-label="Loading reports" sx={{ py: 6, display: "flex", justifyContent: "center" }}><DottedLoader /></Box> : error ? <Alert severity="error">{error}</Alert> : (
          <>
            {category === "All" && tab === "all" && !query && reports.length > 0 ? <>
            {availableCategories.map((entry, index) => {
              const rows = entry.reports;
              return <Accordion key={entry.id} disableGutters elevation={0} sx={{ mb: 1, boxShadow: "none", border: 1, borderColor: "divider", borderRadius: "8px !important", overflow: "hidden", "&:before": { display: "none" } }}>
                <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />} id={`category-${index}`} aria-controls={`category-content-${index}`} sx={{ bgcolor: "#edf3f9", "&&": { minHeight: 44 }, "& .MuiAccordionSummary-content, & .MuiAccordionSummary-content.Mui-expanded": { my: 0.75 } }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}><Icon sx={{ color: "primary.main", fontSize: 26 }}>{entry.icon}</Icon><Typography fontWeight={600}>{entry.name}</Typography><Typography color="text.secondary">({rows.length})</Typography></Box>
                </AccordionSummary>
                <AccordionDetails sx={{ px: { xs: 0.5, sm: 1 }, py: 0 }}>{reportList(rows)}</AccordionDetails>
              </Accordion>;
            })}
            {ungroupedReports.length > 0 && <Box sx={{ border: 1, borderColor: "divider", borderRadius: "10px", overflow: "hidden" }}>{reportList(ungroupedReports)}</Box>}
            </> : <Box sx={{ border: 1, borderColor: "divider", borderRadius: "10px", overflow: "hidden" }}>
              {tab === "favorites" && visible.length > 0 && <Box sx={{ px: 2, py: 1.5, bgcolor: "action.hover", borderBottom: 1, borderColor: "divider" }}><Typography fontWeight={600}>Favorite reports <Chip size="small" label={visible.length} sx={{ ml: 1 }} /></Typography></Box>}
              {visible.length ? reportList(visible, tab === "favorites" || category === "All") : <Box sx={{ py: 6, px: 2, textAlign: "center" }}>
                <Typography fontWeight={600}>{query ? "No matching reports" : tab === "favorites" ? "No favorite reports yet" : "No reports available"}</Typography>
                <Typography color="text.secondary" sx={{ mt: 1 }}>{query ? "Try another name or keyword, or select All categories." : tab === "favorites" ? "Select the star beside a report in All Reports to add it here." : ""}</Typography>
              </Box>}
            </Box>}
            <Typography variant="body2" color="text.secondary" aria-live="polite" sx={{ mt: 2 }}>{visible.length} {visible.length === 1 ? "report" : "reports"}{query ? ` matching “${search.trim()}”` : ""}</Typography>
          </>
        )}
        </Box>
      </Box>
      </Box>
    </Box>
  );
}
