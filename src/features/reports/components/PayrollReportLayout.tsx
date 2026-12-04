"use client";

import { Box } from "@mui/material";
import { ReportBreadcrumbs } from "./ReportsHubBreadcrumb";
import type { ReactNode } from "react";

import styles from "@/features/payroll/components/PayrollScreen.module.css";

export function PayrollReportLayout({ children }: { children: ReactNode }) {
  return (
    <Box className={styles.page} sx={{ "&&": { position: "absolute", inset: 0, height: "auto", width: "auto", minHeight: 0, overflowY: "auto" } }}>
      <ReportBreadcrumbs sx={{ flexShrink: 0 }} />
      {children}
    </Box>
  );
}

export function PayrollReportFilters({ children }: { children: ReactNode }) {
  return (
    <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
      <Box
        className={styles.reportSearchPanelRow}
        sx={{
          "&&": {
            display: "grid",
            gridTemplateColumns: {
              xs: "minmax(0, 1fr)",
              sm: "repeat(2, minmax(0, 1fr))",
              lg: "repeat(4, minmax(0, 1fr)) auto",
            },
            gap: 1,
          },
          "&& > div, & .MuiFormControl-root": { minWidth: 0 },
          "& .MuiFormLabel-asterisk": { color: "error.main" },
        }}
      >
        {children}
      </Box>
    </Box>
  );
}

export function PayrollReportActions({ children }: { children: ReactNode }) {
  return (
    <Box className={styles.searchActions} sx={{ gridColumn: { xs: "1 / -1", lg: "auto" }, justifySelf: "end", maxWidth: "100%", flexWrap: "wrap", "&&": { alignSelf: "center" } }}>
      {children}
    </Box>
  );
}
