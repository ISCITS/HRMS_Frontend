"use client";

import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button, InputAdornment, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from "@mui/material";
import { useEffect, useMemo, useState } from "react";

import BlockingLoader from "@/components/shared/BlockingLoader";
import PickCell from "@/features/account-code-mapping/components/PickCell";
import { accountCodeMappingService, type AccountCodeMasters, type AccountCodeOptions } from "@/features/account-code-mapping/services/accountCodeMappingService";
import SettingsHeaderActions from "@/features/settings/components/SettingsHeaderActions";

/**
 * Account Configuration > Pay Codes: the salary components, whose Component Code is the pay code, with the
 * client's own number for each. The number only matters when their Pay Code vs Account Code sheet is imported.
 */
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
  const [blnSaving, setBlnSaving] = useState(false);

  const lstClientCodes = useMemo(() => dicMasters.lstPayCodes.filter((objItem) => objItem.strClientPayCode), [dicMasters.lstPayCodes]);
  const mapSaved = useMemo(() => new Map(lstClientCodes.flatMap((objItem) => objItem.lstComponentKeys.map((strKey) => [strKey, objItem.intID] as const))), [lstClientCodes]);
  const mapPayCodes = useMemo(() => new Map(lstClientCodes.map((objItem) => [objItem.intID, `${objItem.strClientPayCode} - ${objItem.strClientDescription}`])), [lstClientCodes]);
  const lstOptions = useMemo(() => lstClientCodes.map((objItem) => ({ intID: objItem.intID, strLabel: mapPayCodes.get(objItem.intID) ?? "", blnIsActive: true })), [lstClientCodes, mapPayCodes]);
  const payCodeOf = (strKey: string) => (strKey in dicChanged ? dicChanged[strKey] : mapSaved.get(strKey) ?? null);
  const lstLinks = Object.entries(dicChanged).filter(([strKey, intID]) => (mapSaved.get(strKey) ?? null) !== intID).map(([strComponentKey, intPayCodeID]) => ({ strComponentKey, intPayCodeID }));
  const blnDirty = lstLinks.length > 0;

  useEffect(() => { onDirtyChange(blnDirty); return () => onDirtyChange(false); }, [blnDirty, onDirtyChange]);

  const strNeedle = strText.trim().toLowerCase();
  // CTC provisions are never posted: listed only when they carry a client number.
  const lstVisible = dicOptions.lstComponentKeys
    .filter((objKey) => (objKey.blnPosted || mapSaved.has(objKey.strKey))
      && (!strNeedle || [objKey.strPayCode, objKey.strLabel, objKey.strType, mapPayCodes.get(payCodeOf(objKey.strKey) ?? 0) ?? ""].some((strValue) => strValue.toLowerCase().includes(strNeedle))));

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
          className="app-mui-text-field" size="small" label="Pay Code / Component" value={strText} onChange={(objEvent) => setStrText(objEvent.target.value)} sx={{ width: 300 }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon className="app-search-adornment-icon" /></InputAdornment> }}
          inputProps={{ "data-controlid": "account-entries.pay-code-links.search.input" }}
        />
      </Box>
      <TableContainer sx={{ maxHeight: "calc(100vh - 270px)", minHeight: 220 }}>
        <Table size="small" stickyHeader>
          <TableHead><TableRow>{["Pay Code", "Salary Component", "Type", "Client Pay Code"].map((strHeader) => <TableCell key={strHeader}>{strHeader}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {lstVisible.map((objKey) => {
              const intPayCodeID = payCodeOf(objKey.strKey);
              return (
                <TableRow key={objKey.strKey} hover>
                  <TableCell>{objKey.strPayCode}</TableCell>
                  <TableCell>{objKey.strLabel}</TableCell>
                  <TableCell>{objKey.strType}</TableCell>
                  <TableCell sx={{ width: "35%" }}>
                    <PickCell strLabel="Client Pay Code" strText={mapPayCodes.get(intPayCodeID ?? 0) ?? ""} intValue={intPayCodeID} lstOptions={lstOptions} blnReadOnly={!blnCanEdit} onChange={(intID) => setDicChanged((dicPrevious) => ({ ...dicPrevious, [objKey.strKey]: intID }))} strControlId="account-entries.pay-code-links.row.select" />
                  </TableCell>
                </TableRow>
              );
            })}
            {!lstVisible.length ? <TableRow><TableCell colSpan={4} sx={{ textAlign: "center", py: 3 }}>No records found.</TableCell></TableRow> : null}
          </TableBody>
        </Table>
      </TableContainer>
      <BlockingLoader blnOpen={blnSaving} strLabel="Processing..." intZIndex={1400} />
    </Paper>
  );
}
