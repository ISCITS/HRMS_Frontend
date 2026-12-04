"use client";

import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import { Breadcrumbs, Typography, type BreadcrumbsProps } from "@mui/material";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { catalog } from "../reportCatalog";

function ReportsHubBreadcrumb() {
  return (
    <Typography
      component={Link}
      href="/reports"
      sx={{
        color: "text.secondary",
        fontSize: "inherit",
        textDecoration: "none",
        "&:hover": { textDecoration: "underline" },
      }}
    >
      Reports Hub
    </Typography>
  );
}

export function ReportBreadcrumbs({ className = "app-breadcrumbs app-breadcrumbs-master", sx, reportHref }: Pick<BreadcrumbsProps, "className" | "sx"> & { reportHref?: string }) {
  const pathname = usePathname().replace(/\/$/, "");
  const report = catalog.find((entry) => entry.href === (reportHref ?? pathname));

  if (!report) return null;

  return (
    <Breadcrumbs className={className} aria-label="breadcrumb" separator={<NavigateNextRoundedIcon className="app-breadcrumb-separator-icon" />} sx={sx}>
      <ReportsHubBreadcrumb />
      <Typography className="app-breadcrumb-label">{report.category}</Typography>
      <Typography component="h1" className="app-breadcrumb-heading" aria-current="page">{report.title}</Typography>
    </Breadcrumbs>
  );
}
