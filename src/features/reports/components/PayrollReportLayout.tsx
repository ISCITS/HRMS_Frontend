"use client";

import { Box } from "@mui/material";
import { Children, isValidElement } from "react";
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
  // A screen with five fields got the fifth in the buttons' column, which pushed More filters /
  // Generate / Clear onto a second line. On wide screens give every field (up to five) its own column.
  const intFieldCount = Children.toArray(children).filter(
    (objChild) => !(isValidElement(objChild) && objChild.type === PayrollReportActions),
  ).length;
  const intWideColumns = Math.min(Math.max(intFieldCount, 4), 5);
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
              xl: `repeat(${intWideColumns}, minmax(0, 1fr)) auto`,
            },
            gap: 1,
          },
          "&& > div, & .MuiFormControl-root": { minWidth: 0 },
          // Every field the same 40px height: the month picker's native input is taller than the
          // other small fields, which left the row's fields and buttons out of line.
          "& .MuiInputBase-root": { minHeight: 40 },
          "& input[type='month']": { boxSizing: "content-box", height: "23px", py: "8.5px" },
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
    // Always the last grid column, so More filters / Search / Clear sit at the right edge whatever
    // the number of fields (with fewer than four they used to float mid-row).
    <Box className={styles.searchActions} sx={{ gridColumn: { xs: "1 / -1", lg: "-2 / -1" }, justifySelf: "end", maxWidth: "100%", flexWrap: { xs: "wrap", xl: "nowrap" }, "&&": { alignSelf: "center" } }}>
      {children}
    </Box>
  );
}
