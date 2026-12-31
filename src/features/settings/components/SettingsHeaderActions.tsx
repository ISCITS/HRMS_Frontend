"use client";

import { Stack } from "@mui/material";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Renders a settings tab's Cancel / Save in the Settings page header (top right, next to
 * "Required fields are marked"), so every tab - Leave, Attendance and each Payroll sub-tab -
 * keeps its buttons in the same place. Falls back to an inline right-aligned row when the
 * header slot is not available.
 */
export default function SettingsHeaderActions({ objContainer, children }: { objContainer?: HTMLElement | null; children: ReactNode }) {
  const objActions = (
    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap justifyContent="flex-end">
      {children}
    </Stack>
  );
  return objContainer ? createPortal(objActions, objContainer) : objActions;
}
