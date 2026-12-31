"use client";

import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { Box, Typography } from "@mui/material";

import { strFiltersChangedMessage } from "@/features/reports/hooks/useReportFiltersChanged";

/** Shown in a report viewer's toolbar when the filters changed after the report was generated. */
export default function FiltersChangedIndicator({ strControlId, strMessage = strFiltersChangedMessage }: { strControlId?: string; strMessage?: string }) {
  return (
    <Box
      role="status"
      aria-live="polite"
      data-controlid={strControlId}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.75,
        px: 1.25,
        py: 0.5,
        borderRadius: "999px",
        border: "1px solid #f5c37a",
        background: "#fff7e8",
        color: "#9a5b00",
        maxWidth: "100%",
      }}
    >
      <WarningAmberRoundedIcon sx={{ fontSize: 18, color: "#ed6c02", flexShrink: 0 }} />
      <Typography variant="body2" fontWeight={600} sx={{ lineHeight: 1.3 }}>
        {strMessage}
      </Typography>
    </Box>
  );
}
