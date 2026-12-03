"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Breadcrumbs, Button, Chip,
  IconButton, InputAdornment, Menu, MenuItem,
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

const categories = [
  { name: "Employee Information", icon: "people_outline" },
  { name: "Leave", icon: "event_available" },
  { name: "Attendance", icon: "schedule" },
  { name: "Payroll", icon: "payments" },
  { name: "Statutory", icon: "account_balance" },
  { name: "Compensation", icon: "currency_rupee" },
  { name: "MIS & Analytics", icon: "bar_chart" },
  { name: "Audit & Administration", icon: "verified_user" },
];

type Report = { href: string; title: string; description: string; category: string };
const catalog: Report[] = [
  { href: "/reports/salary-register", title: "Salary Register", description: "Employee-wise earnings, deductions and net pay for a selected period.", category: "Payroll" },
  { href: "/reports/payslips", title: "Payslips", description: "Individual employee salary statements for a selected month.", category: "Payroll" },
  { href: "/reports/payroll-register", title: "Payroll Register", description: "Payroll processing details, including employee earnings, deductions and net pay.", category: "Payroll" },
  { href: "/reports/salary-statement", title: "Salary Statement", description: "Employee yearly salary components with April–March month totals.", category: "Payroll" },
  { href: "/reports/variable-pay-register", title: "Variable Pay Register", description: "Employee-wise variable pay, tax and net pay for a selected period.", category: "Payroll" },
  { href: "/reports/bank-file", title: "Bank Transfer File", description: "Salary payment file for upload to the bank.", category: "Payroll" },
  { href: "/reports/statutory", title: "Statutory Reports", description: "PF, ESI, professional tax and labour welfare fund summaries and returns.", category: "Statutory" },
  { href: "/reports/pf-ecr", title: "PF ECR Report", description: "Employee-wise EPFO ECR values, validation and Excel export.", category: "Statutory" },
  { href: "/reports/form14", title: "Form 14 – Leave with Wages Register", description: "Statutory leave with wages register per worker under the Factories Act.", category: "Statutory" },
  { href: "/reports/form12", title: "Form 12 – Register of Adult Workers", description: "Daily attendance and payable days per worker under the Factories Act.", category: "Statutory" },
  { href: "/reports/tds-register", title: "TDS Register", description: "Monthly TDS deductions, year-to-date TDS and total tax liability.", category: "Statutory" },
  { href: "/reports/form16", title: "Form 16", description: "Employee-wise Form 16 for a selected financial year.", category: "Statutory" },
  { href: "/reports/ctc-format", title: "CTC Report", description: "Employee compensation and salary structure details.", category: "Compensation" },
  { href: "/reports/leave/balance", title: "Leave Balance", description: "Current leave balances of employees.", category: "Leave" },
  { href: "/reports/leave/applications", title: "Leave Application Register", description: "Employee leave applications, dates and approval status.", category: "Leave" },
  { href: "/reports/attendance/monthly-summary", title: "Monthly Attendance Summary", description: "Employee-wise attendance, absences and payable days for a month.", category: "Attendance" },
  { href: "/reports/attendance/exceptions", title: "Attendance Exceptions", description: "Review missing punches and attendance exceptions.", category: "Attendance" },
];

function authorizedReports(items: AuthMenuItem[]): Report[] {
  const found = new Map<string, Report>();
  function visit(nodes: AuthMenuItem[], parentCategory = "MIS & Analytics") {
    for (const item of nodes) {
      const category = categories.find((entry) => entry.name.toLowerCase() === item.strModuleName.trim().toLowerCase())?.name ?? parentCategory;
      const href = item.strRoute?.split("?")[0].replace(/\/$/, "");
      if (href?.startsWith("/reports/") && !href.includes("[")) {
        const known = catalog.find((report) => report.href === href);
        found.set(href, known ?? { href, title: item.strModuleName, description: `View ${item.strModuleName.toLowerCase()} details.`, category });
      }
      visit(item.lstChildren ?? [], category);
    }
  }
  visit(items);
  return [...found.values()].sort((a, b) => {
    const ai = catalog.findIndex((r) => r.href === a.href);
    const bi = catalog.findIndex((r) => r.href === b.href);
    return (ai < 0 ? catalog.length : ai) - (bi < 0 ? catalog.length : bi);
  });
}

export default function ReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [storageKey, setStorageKey] = useState("");
  const [storageWarning, setStorageWarning] = useState(false);
  const [tab, setTab] = useState("all");
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [addedCategories, setAddedCategories] = useState<string[]>([]);
  const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [menu, user] = await Promise.all([
          authApiService.getMenu(authHelpers.getLanguageID()),
          authApiService.getCurrentUser(authHelpers.getLanguageID()),
        ]);
        if (!active) return;
        setReports(authorizedReports(menu.Data.lstMenuItems));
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
  const visible = scoped.filter((report) => (category === "All" || report.category === category)
    && `${report.title} ${report.description} ${report.category}`.toLowerCase().includes(query));
  const count = (name: string) => scoped.filter((report) => report.category === name).length;
  const availableCategories = tab === "favorites" ? categories.filter((entry) => count(entry.name) > 0) : categories;
  const isChipCategory = (entry: (typeof categories)[number]) => categories.indexOf(entry) < 6 || addedCategories.includes(entry.name);
  const chipCategories = availableCategories.filter(isChipCategory);
  const moreCategories = availableCategories.filter((entry) => !isChipCategory(entry));

  function toggleFavorite(href: string) {
    const next = favorites.includes(href) ? favorites.filter((value) => value !== href) : [...favorites, href];
    setFavorites(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch { setStorageWarning(true); }
    if (tab === "favorites" && category !== "All" && !scoped.some((report) => report.category === category && report.href !== href)) setCategory("All");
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
                  {showCategory && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{report.category}</Typography>}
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
        <Typography className="app-breadcrumb-label">Reports</Typography>
        <Typography component="h1" className="app-breadcrumb-heading" aria-current="page">Reports Hub</Typography>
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
          {chipCategories.map((entry) => <Button key={entry.name} size="small" variant={category === entry.name ? "contained" : "outlined"} onClick={() => setCategory(entry.name)} aria-pressed={category === entry.name} sx={{ borderRadius: 8, px: 2 }}>{entry.name} ({count(entry.name)})</Button>)}
          {moreCategories.length > 0 && <Button size="small" variant="outlined" endIcon={<ExpandMoreRoundedIcon />} onClick={(event) => setMoreAnchor(event.currentTarget)} aria-haspopup="menu" aria-expanded={Boolean(moreAnchor)} aria-controls={moreAnchor ? "reports-more-menu" : undefined} sx={{ borderRadius: 8, px: 2 }}>More</Button>}
          <Menu id="reports-more-menu" anchorEl={moreAnchor} open={Boolean(moreAnchor)} onClose={() => setMoreAnchor(null)}>
            {moreCategories.map((entry) => (
              <MenuItem key={entry.name} onClick={() => {
                setAddedCategories((current) => [...current, entry.name]);
                setCategory(entry.name);
                setMoreAnchor(null);
              }}>
                {entry.name} ({count(entry.name)})
              </MenuItem>
            ))}
          </Menu>
        </Box>
        <Box role="region" aria-label="Report list" tabIndex={0} sx={{ flex: "1 1 0", minHeight: 0, bgcolor: "#ffffff", overflowY: "scroll", overflowX: "hidden", overscrollBehaviorY: "contain", scrollbarGutter: "stable" }}>
        {storageWarning && <Alert severity="info" sx={{ mb: 2 }}>Favorites are available for this visit, but browser storage is unavailable.</Alert>}
        {loading ? <Box role="progressbar" aria-label="Loading reports" sx={{ py: 6, display: "flex", justifyContent: "center" }}><DottedLoader /></Box> : error ? <Alert severity="error">{error}</Alert> : (
          <>
            {category === "All" && tab === "all" && !query ? categories.map((entry) => {
              const rows = reports.filter((report) => report.category === entry.name);
              return <Accordion key={entry.name} disableGutters elevation={0} sx={{ mb: 1, border: 1, borderColor: "divider", borderRadius: "8px !important", overflow: "hidden", "&:before": { display: "none" } }}>
                <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />} id={`category-${categories.indexOf(entry)}`} aria-controls={`category-content-${categories.indexOf(entry)}`} sx={{ bgcolor: "var(--app-grid-header-background)", "&&": { minHeight: 44 }, "& .MuiAccordionSummary-content, & .MuiAccordionSummary-content.Mui-expanded": { my: 0.75 } }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}><Icon sx={{ color: "primary.main", fontSize: 26 }}>{entry.icon}</Icon><Typography fontWeight={600}>{entry.name}</Typography><Typography color="text.secondary">({rows.length})</Typography></Box>
                </AccordionSummary>
                <AccordionDetails id={`category-content-${categories.indexOf(entry)}`} sx={{ px: { xs: 0.5, sm: 1 }, py: 0 }}>{rows.length ? reportList(rows) : <Typography color="text.secondary" sx={{ p: 2 }}>No reports available in this category.</Typography>}</AccordionDetails>
              </Accordion>;
            }) : <Box sx={{ border: 1, borderColor: "divider", borderRadius: "10px", overflow: "hidden" }}>
              {tab === "favorites" && visible.length > 0 && <Box sx={{ px: 2, py: 1.5, bgcolor: "action.hover", borderBottom: 1, borderColor: "divider" }}><Typography fontWeight={600}>Favorite reports <Chip size="small" label={visible.length} sx={{ ml: 1 }} /></Typography></Box>}
              {visible.length ? reportList(visible, tab === "favorites" || category === "All") : <Box sx={{ py: 6, px: 2, textAlign: "center" }}>
                <Typography fontWeight={600}>{query ? "No matching reports" : tab === "favorites" ? "No favorite reports yet" : "No reports available in this category"}</Typography>
                <Typography color="text.secondary" sx={{ mt: 1 }}>{query ? "Try another name or keyword, or select All categories." : tab === "favorites" ? "Select the star beside a report in All Reports to add it here." : "Choose another category to browse your reports."}</Typography>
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
