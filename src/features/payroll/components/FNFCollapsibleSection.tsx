"use client";

import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { Box, Collapse, IconButton, Stack, Typography } from "@mui/material";
import { useId, useState } from "react";

type FNFCollapsibleSectionProps = {
  strTitle: string;
  /** Short text next to the title, visible while collapsed (e.g. the amount paid). */
  strSummary?: string | null;
  /** Buttons on the right of the header; always visible. */
  action?: React.ReactNode;
  /** Open on first render (default closed). */
  blnDefaultOpen?: boolean;
  controlId?: string;
  children: React.ReactNode;
};

/** A settlement detail section whose body opens and closes from the arrow in its header. */
export default function FNFCollapsibleSection({ strTitle, strSummary, action, blnDefaultOpen = false, controlId, children }: FNFCollapsibleSectionProps) {
  const [blnOpen, setBlnOpen] = useState(blnDefaultOpen);
  const strBodyID = useId();
  return (
    <Box sx={{ borderTop: "1px solid #d9e6ef", pt: 1.25 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: blnOpen ? 0.75 : 0, minHeight: 32, gap: 1, flexWrap: "wrap" }}>
        <Stack
          direction="row"
          alignItems="center"
          spacing={0.5}
          onClick={() => setBlnOpen((blnValue) => !blnValue)}
          sx={{ cursor: "pointer", userSelect: "none", minWidth: 0 }}
        >
          <IconButton
            size="small"
            aria-expanded={blnOpen}
            aria-controls={strBodyID}
            aria-label={blnOpen ? `Hide ${strTitle}` : `Show ${strTitle}`}
            data-controlid={controlId}
            sx={{ p: 0.25, transition: "transform 150ms", transform: blnOpen ? "rotate(180deg)" : "none" }}
          >
            <ExpandMoreRoundedIcon fontSize="small" />
          </IconButton>
          <Typography sx={{ color: "#0f172a", fontWeight: 800, fontSize: "0.92rem" }}>{strTitle}</Typography>
          {strSummary ? <Typography sx={{ color: "#64748b", fontSize: "0.8rem", pl: 0.5 }} noWrap>{strSummary}</Typography> : null}
        </Stack>
        {action}
      </Stack>
      <Collapse in={blnOpen} unmountOnExit={false} id={strBodyID}>
        {children}
      </Collapse>
    </Box>
  );
}
