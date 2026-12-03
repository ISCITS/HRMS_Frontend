import { Typography } from "@mui/material";
import Link from "next/link";

export function ReportsHubBreadcrumb() {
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
