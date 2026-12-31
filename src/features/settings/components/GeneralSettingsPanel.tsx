"use client";

import CancelRoundedIcon from "@mui/icons-material/CancelRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import { Box, Button, MenuItem, Paper, TextField, Typography } from "@mui/material";
import { useState } from "react";

import {
  getListFilterRetention,
  setListFilterRetention,
  type ListFilterRetention
} from "@/Common/utils/listState";
import SettingsHeaderActions from "@/features/settings/components/SettingsHeaderActions";

type Props = {
  onMessage: (strMessage: string, strSeverity: "success" | "error") => void;
  /** Settings header slot that receives Cancel / Save (top right, same place as the other tabs). */
  objHeaderActionsContainer?: HTMLElement | null;
};

const lstRetentionOptions: { strValue: ListFilterRetention; strLabel: string }[] = [
  { strValue: "MENU_CHANGE", strLabel: "Until menu change" },
  { strValue: "SESSION", strLabel: "Entire session (until logout)" }
];

const sxCard = { p: { xs: 2, md: 2.25 }, borderRadius: "8px", border: "1px solid #dfe9f5", boxShadow: "0 8px 24px rgba(15, 23, 42, 0.04)", backgroundColor: "#fff" } as const;
const sxSubHeading = { fontWeight: 800, color: "#172033", fontSize: "0.98rem", lineHeight: 1.2 } as const;
const sxSubCaption = { color: "#48638d", fontSize: "0.78rem", mb: 1.25, lineHeight: 1.25 } as const;
const sxFieldGrid = { display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(220px, 1fr))" }, gap: 2, alignItems: "start" } as const;

/**
 * Settings > General: personal preferences of the signed-in user, saved only in this browser.
 * Not a company setting, so every user who can open Settings may change it (no edit right needed),
 * and another person signed in with the same login on a different machine keeps their own value.
 */
export default function GeneralSettingsPanel({ onMessage, objHeaderActionsContainer }: Props) {
  const [strSaved, setStrSaved] = useState<ListFilterRetention>(() => getListFilterRetention());
  const [strRetention, setStrRetention] = useState<ListFilterRetention>(strSaved);
  const blnDirty = strRetention !== strSaved;

  function handleSave() {
    setListFilterRetention(strRetention);
    setStrSaved(strRetention);
    onMessage("General settings saved.", "success");
  }

  return (
    <>
      <Paper id="settings-section-general-list-screens" variant="outlined" sx={sxCard}>
        <Typography sx={sxSubHeading}>List Screens</Typography>
        <Typography sx={sxSubCaption}>
          Applies to your login on this browser only. Filters, search, page, sort and tab of a list are always kept when you open a record and come back.
        </Typography>
        <Box sx={sxFieldGrid}>
          <TextField
            className="app-mui-text-field"
            select
            label="Filter Retention in List Screens"
            value={strRetention}
            onChange={(objEvent) => setStrRetention(objEvent.target.value as ListFilterRetention)}
            helperText={strRetention === "SESSION" ? "Filters stay until you log out." : "Filters reset when you pick another menu option."}
            controlId="settings.general.filter-retention.select"
          >
            {lstRetentionOptions.map((objOption) => (
              <MenuItem key={objOption.strValue} value={objOption.strValue}>{objOption.strLabel}</MenuItem>
            ))}
          </TextField>
        </Box>
      </Paper>

      <SettingsHeaderActions objContainer={objHeaderActionsContainer}>
        <Button className="app-btn app-btn-outline" startIcon={<CancelRoundedIcon />} onClick={() => setStrRetention(strSaved)} disabled={!blnDirty} controlId="settings.general.cancel.button">Cancel</Button>
        <Button className="app-btn app-btn-primary" startIcon={<SaveRoundedIcon />} onClick={handleSave} disabled={!blnDirty} controlId="settings.general.save.button">Save</Button>
      </SettingsHeaderActions>
    </>
  );
}
