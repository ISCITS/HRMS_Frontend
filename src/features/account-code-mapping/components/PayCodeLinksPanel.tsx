"use client";

import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button, Chip, FormControlLabel, InputAdornment, Paper, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { useEffect, useMemo, useState } from "react";

import BlockingLoader from "@/components/shared/BlockingLoader";
import PickCell from "@/features/account-code-mapping/components/PickCell";
import { accountCodeMappingService, type AccountCodeMasters, type AccountCodeOptions } from "@/features/account-code-mapping/services/accountCodeMappingService";
import SettingsHeaderActions from "@/features/settings/components/SettingsHeaderActions";

/** Account Entries Settings > Pay Codes: which pay code each payroll amount is posted under. */
export default function PayCodeLinksPanel({ dicOptions, dicMasters, blnCanEdit, onDirtyChange, reload, onMessage, objHeaderActionsContainer }: {
  dicOptions: AccountCodeOptions;
  dicMasters: AccountCodeMasters;
  blnCanEdit: boolean;
  onDirtyChange: (blnDirty: boolean) => void;
  reload: () => Promise<void>;
  onMessage: (strMessage: string, strSeverity: "success" | "error") => void;
  objHeaderActionsContainer: HTMLElement | null;
}) {
  const [dicChanged, setDicChanged] = useState<Record<string, number | null>>({});
  const [strText, setStrText] = useState("");
  const [blnUnlinkedOnly, setBlnUnlinkedOnly] = useState(false);
  const [blnSaving, setBlnSaving] = useState(false);

  const mapSaved = useMemo(() => new Map(dicMasters.lstPayCodes.flatMap((objItem) => objItem.lstComponentKeys.map((strKey) => [strKey, objItem.intID] as const))), [dicMasters.lstPayCodes]);
  const mapPayCodes = useMemo(() => new Map(dicMasters.lstPayCodes.map((objItem) => [objItem.intID, `${objItem.strPayCode} - ${objItem.strDescription}`])), [dicMasters.lstPayCodes]);
  const lstOptions = useMemo(() => dicMasters.lstPayCodes.map((objItem) => ({ intID: objItem.intID, strLabel: mapPayCodes.get(objItem.intID) ?? "", blnIsActive: objItem.blnIsActive })), [dicMasters.lstPayCodes, mapPayCodes]);
  const payCodeOf = (strKey: string) => (strKey in dicChanged ? dicChanged[strKey] : mapSaved.get(strKey) ?? null);
  const lstLinks = Object.entries(dicChanged).filter(([strKey, intID]) => (mapSaved.get(strKey) ?? null) !== intID).map(([strComponentKey, intPayCodeID]) => ({ strComponentKey, intPayCodeID }));
  const blnDirty = lstLinks.length > 0;

  useEffect(() => { onDirtyChange(blnDirty); return () => onDirtyChange(false); }, [blnDirty, onDirtyChange]);

  const lstUnlinked = dicOptions.lstComponentKeys.filter((objKey) => objKey.blnPosted && !payCodeOf(objKey.strKey));
  const strNeedle = strText.trim().toLowerCase();
  const lstVisible = (blnUnlinkedOnly ? lstUnlinked : dicOptions.lstComponentKeys)
    .filter((objKey) => !strNeedle || [objKey.strLabel, objKey.strType, mapPayCodes.get(payCodeOf(objKey.strKey) ?? 0) ?? ""].some((strValue) => strValue.toLowerCase().includes(strNeedle)));

  async function save() {
    setBlnSaving(true);
    try {
      await accountCodeMappingService.savePayCodeLinks(lstLinks);
      await reload();
      setDicChanged({});
      onMessage("Pay codes saved successfully.", "success");
    } catch (objError) {
      onMessage(objError instanceof Error ? objError.message : "Request failed.", "error");
    } finally {
      setBlnSaving(false);
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: "8px", borderColor: "#dfe9f5" }}>
      {blnCanEdit ? (
        <SettingsHeaderActions objContainer={objHeaderActionsContainer}>
          <Button className="app-btn app-btn-outline" onClick={() => setDicChanged({})} disabled={blnSaving || !blnDirty} controlId="settings.pay-code-links.cancel.button">Cancel</Button>
          <Button className="app-btn app-btn-primary" onClick={() => void save()} disabled={blnSaving || !blnDirty} controlId="settings.pay-code-links.save.button">Save{blnDirty ? ` (${lstLinks.length})` : ""}</Button>
        </SettingsHeaderActions>
      ) : null}
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, alignItems: "center", mb: 1.5 }}>
        <TextField
          className="app-mui-text-field" size="small" label="Component / Pay Code" value={strText} onChange={(objEvent) => setStrText(objEvent.target.value)} sx={{ width: 300 }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon className="app-search-adornment-icon" /></InputAdornment> }}
          inputProps={{ "data-controlid": "account-entries.pay-code-links.search.input" }}
        />
        <FormControlLabel
          sx={{ ml: 0 }}
          control={<Switch size="small" checked={blnUnlinkedOnly} onChange={(objEvent) => setBlnUnlinkedOnly(objEvent.target.checked)} />}
          label={<Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>Without pay code <Chip size="small" color={lstUnlinked.length ? "warning" : "success"} label={lstUnlinked.length} /></Box>}
        />
      </Box>
      <TableContainer sx={{ maxHeight: 420 }}>
        <Table size="small" stickyHeader>
          <TableHead><TableRow>{["Payroll Component", "Type", "Pay Code"].map((strHeader) => <TableCell key={strHeader}>{strHeader}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {lstVisible.map((objKey) => {
              const intPayCodeID = payCodeOf(objKey.strKey);
              return (
                <TableRow key={objKey.strKey} hover>
                  <TableCell>{objKey.strLabel}</TableCell>
                  <TableCell>{objKey.strType}</TableCell>
                  <TableCell sx={{ width: "45%" }}>
                    {!objKey.blnPosted && !intPayCodeID ? <Typography component="span" sx={{ font: "inherit", color: "text.secondary" }}>Not needed</Typography> : (
                      <PickCell strLabel="Pay Code" strText={mapPayCodes.get(intPayCodeID ?? 0) ?? ""} intValue={intPayCodeID} lstOptions={lstOptions} blnReadOnly={!blnCanEdit} onChange={(intID) => setDicChanged((dicPrevious) => ({ ...dicPrevious, [objKey.strKey]: intID }))} strControlId="account-entries.pay-code-links.row.select" />
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
            {!lstVisible.length ? <TableRow><TableCell colSpan={3} sx={{ textAlign: "center", py: 3 }}>No records found.</TableCell></TableRow> : null}
          </TableBody>
        </Table>
      </TableContainer>
      <BlockingLoader blnOpen={blnSaving} strLabel="Processing..." intZIndex={1400} />
    </Paper>
  );
}
