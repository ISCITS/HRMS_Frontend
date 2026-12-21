"use client";

import { Box } from "@mui/material";

import FiltersChangedIndicator from "@/features/reports/components/FiltersChangedIndicator";
import { useReportFiltersChanged } from "@/features/reports/hooks/useReportFiltersChanged";

export const strListFiltersChangedMessage = "Filters changed. Click Search to refresh.";

type ListFiltersChangedNoticeProps = {
  /** Filters as currently shown on screen. */
  objDraft: unknown;
  /** Filters the grid was last searched with. */
  objApplied: unknown;
  /** True once the grid shows search results. */
  blnHasResult: boolean;
  strControlId?: string;
  /** Inline in a grid toolbar (CommonTable toolbarNotice): no top margin. */
  blnInline?: boolean;
};

/**
 * List screens: shown after a search when the user changes a filter but has not clicked Search yet,
 * the same way reports show "Filters changed" (see useReportFiltersChanged).
 */
export default function ListFiltersChangedNotice({ objDraft, objApplied, blnHasResult, strControlId, blnInline = false }: ListFiltersChangedNoticeProps) {
  const blnChanged = useReportFiltersChanged(objDraft, objApplied, blnHasResult);
  if (!blnChanged) return null;
  if (blnInline) return <FiltersChangedIndicator strControlId={strControlId} strMessage={strListFiltersChangedMessage} />;
  return (
    <Box sx={{ mt: 1 }}>
      <FiltersChangedIndicator strControlId={strControlId} strMessage={strListFiltersChangedMessage} />
    </Box>
  );
}
