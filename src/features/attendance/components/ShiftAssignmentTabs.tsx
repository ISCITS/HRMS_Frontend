"use client";

import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import { Box, Button, Tab, Tabs } from "@mui/material";

import styles from "@/components/master/MasterScreen.module.css";

export type ShiftAssignmentTab = "assignment" | "roster";

type ShiftAssignmentTabsProps = {
  strActive: ShiftAssignmentTab;
  onChange: (strTab: ShiftAssignmentTab) => void;
  /** Returns to the Shifts list. */
  onManageShifts: () => void;
  t: (strKey: string, strDefault: string) => string;
};

// Shared header for the Shift Assignment screen: the Assign / Roster tabs plus a link back to Shifts.
// Both tabs render below the same breadcrumb so they read as one screen instead of two pages.
export default function ShiftAssignmentTabs({ strActive, onChange, onManageShifts, t }: ShiftAssignmentTabsProps) {
  return (
    <Box
      data-control-id="attendance.shift-assignment.tabs"
      sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1.5, flexWrap: "wrap", borderBottom: "1px solid #d9e3ee" }}
    >
      <Tabs
        value={strActive}
        onChange={(_, strValue: ShiftAssignmentTab) => onChange(strValue)}
        aria-label={t("shift_assignment", "Shift assignment")}
        sx={{ minHeight: 42, "& .MuiTab-root": { minHeight: 42, textTransform: "none", fontWeight: 700, fontSize: 14 } }}
      >
        <Tab value="assignment" label={t("tab_assign", "Assign")} data-control-id="attendance.shift-assignment.tab.assign" />
        <Tab value="roster" label={t("tab_roster", "Roster")} data-control-id="attendance.shift-assignment.tab.roster" />
      </Tabs>
      <Button
        data-control-id="attendance.shift-assignment.manage-shifts.button"
        className={styles.secondaryButton}
        size="small"
        startIcon={<ArrowBackRoundedIcon />}
        onClick={onManageShifts}
        sx={{ mb: 0.5 }}
      >
        {t("manage_shifts", "Manage shifts")}
      </Button>
    </Box>
  );
}
