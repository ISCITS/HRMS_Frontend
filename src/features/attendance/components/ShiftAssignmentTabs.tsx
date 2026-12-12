"use client";

import { Box, Tab, Tabs } from "@mui/material";

export type ShiftAssignmentTab = "assignment" | "roster";

type ShiftAssignmentTabsProps = {
  strActive: ShiftAssignmentTab;
  onChange: (strTab: ShiftAssignmentTab) => void;
  t: (strKey: string, strDefault: string) => string;
};

// Assign / Roster tabs of the Shift Assignment screen.
// Both tabs render below the same breadcrumb so they read as one screen instead of two pages.
export default function ShiftAssignmentTabs({ strActive, onChange, t }: ShiftAssignmentTabsProps) {
  return (
    <Box
      data-control-id="attendance.shift-assignment.tabs"
      sx={{ borderBottom: "1px solid #d9e3ee" }}
    >
      <Tabs
        className="app-employee-tabs"
        value={strActive}
        onChange={(_, strValue: ShiftAssignmentTab) => onChange(strValue)}
        aria-label={t("shift_assignment", "Shift assignment")}
      >
        <Tab
          value="assignment"
          label={<span className="app-employee-tab-label">{t("tab_assign", "Assign")}</span>}
          data-control-id="attendance.shift-assignment.tab.assign"
        />
        <Tab
          value="roster"
          label={<span className="app-employee-tab-label">{t("tab_roster", "Roster")}</span>}
          data-control-id="attendance.shift-assignment.tab.roster"
        />
      </Tabs>
    </Box>
  );
}
