"use client";

import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import { Box, Breadcrumbs, Button, Typography, type BreadcrumbsProps } from "@mui/material";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { catalog } from "../reportCatalog";
import { reportCategoryName } from "../reportMenuGrouping";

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
      Reporting Hub
    </Typography>
  );
}

export function ReportBreadcrumbs({ className = "app-breadcrumbs app-breadcrumbs-master", sx, reportHref, children, beforeBack, onBack }: Pick<BreadcrumbsProps, "className" | "sx"> & {
  reportHref?: string; children?: ReactNode; beforeBack?: ReactNode;
  /** When given, Back runs this (e.g. closes an opened document back to the list) instead of going to the Reports Hub. */
  onBack?: () => void;
}) {
  const pathname = usePathname().replace(/\/$/, "");
  const report = catalog.find((entry) => entry.href === (reportHref ?? pathname));

  if (!report) return <>{children}{beforeBack}</>;

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, width: "100%", minWidth: 0 }}>
      <Breadcrumbs className={className} aria-label="breadcrumb" separator={<NavigateNextRoundedIcon className="app-breadcrumb-separator-icon" />} sx={sx}>
        <ReportsHubBreadcrumb />
        <Typography className="app-breadcrumb-label">{reportCategoryName(report.category)}</Typography>
        <Typography component="h1" className="app-breadcrumb-heading" aria-current="page">{report.title}</Typography>
      </Breadcrumbs>
      {children}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, ml: "auto" }}>
        {beforeBack}
        {onBack ? (
          <Button onClick={onBack} variant="outlined" size="small" startIcon={<ArrowBackRoundedIcon />} sx={{ flexShrink: 0 }}>
            Back
          </Button>
        ) : (
          <Button component={Link} href="/reports" variant="outlined" size="small" startIcon={<ArrowBackRoundedIcon />} sx={{ flexShrink: 0 }}>
            Back
          </Button>
        )}
      </Box>
    </Box>
  );
}
