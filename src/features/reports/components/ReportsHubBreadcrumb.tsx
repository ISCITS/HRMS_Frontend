"use client";

import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import { Box, Breadcrumbs, Button, Typography, type BreadcrumbsProps } from "@mui/material";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { catalog } from "../reportCatalog";
import { reportCategoryName } from "../reportMenuGrouping";
import { getFromRunHref } from "../utils/reportRunDeepLink";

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

/** Shown only when the report was opened from a payroll run (?fromRun=). */
function BackToPayrollRunButton() {
  const strRunHref = getFromRunHref(useSearchParams().get("fromRun"));
  if (!strRunHref) return null;
  return (
    <Button component={Link} href={strRunHref} variant="outlined" size="small" startIcon={<ArrowBackRoundedIcon />} sx={{ flexShrink: 0 }} data-controlid="reports.back-to-payroll-run.button">
      Back to Payroll Run
    </Button>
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
        <Suspense fallback={null}><BackToPayrollRunButton /></Suspense>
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
