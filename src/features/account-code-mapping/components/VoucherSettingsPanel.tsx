"use client";

import { Box, Button, MenuItem, Paper, Table, TableBody, TableCell, TableHead, TableRow, TextField } from "@mui/material";
import { useEffect, useState } from "react";

import BlockingLoader, { DottedLoader } from "@/components/shared/BlockingLoader";
import { accountCodeMappingService, type FnfMonthBasis, type VoucherSettings } from "@/features/account-code-mapping/services/accountCodeMappingService";
import SettingsHeaderActions from "@/features/settings/components/SettingsHeaderActions";

/** Account Entries Settings > Voucher Settings: title, F&F month and each site's printed names. */
export default function VoucherSettingsPanel({ blnCanEdit, onDirtyChange, reload, onMessage, objHeaderActionsContainer }: {
  blnCanEdit: boolean;
  onDirtyChange: (blnDirty: boolean) => void;
  reload: () => Promise<void>;
  onMessage: (strMessage: string, strSeverity: "success" | "error") => void;
  objHeaderActionsContainer: HTMLElement | null;
}) {
  const [objSaved, setObjSaved] = useState<VoucherSettings | null>(null);
  const [objForm, setObjForm] = useState<VoucherSettings | null>(null);
  const [blnSaving, setBlnSaving] = useState(false);
  const blnDirty = JSON.stringify(objSaved) !== JSON.stringify(objForm);
  const showError = (objError: unknown) => onMessage(objError instanceof Error ? objError.message : "Request failed.", "error");

  useEffect(() => {
    accountCodeMappingService.getVoucherSettings().then((objLoaded) => { setObjSaved(objLoaded); setObjForm(objLoaded); }).catch(showError);
    // Loaded once, when the tab opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { onDirtyChange(blnDirty); return () => onDirtyChange(false); }, [blnDirty, onDirtyChange]);

  if (!objForm) return <Box sx={{ display: "flex", justifyContent: "center", py: 5 }}><DottedLoader /></Box>;

  const blnIncomplete = !objForm.strReportTitle.trim() || objForm.lstSites.some((objSite) => !objSite.strSiteCode.trim() || !objSite.strCompanyName.trim());
  const setSite = (intID: number, dicChange: { strSiteCode?: string; strCompanyName?: string }) =>
    setObjForm({ ...objForm, lstSites: objForm.lstSites.map((objSite) => (objSite.intAllocationEntityID === intID ? { ...objSite, ...dicChange } : objSite)) });

  async function save() {
    if (!objForm) return;
    setBlnSaving(true);
    try {
      const objResult = await accountCodeMappingService.saveVoucherSettings(objForm);
      setObjSaved(objResult);
      setObjForm(objResult);
      await reload();
      onMessage("Voucher settings saved successfully.", "success");
    } catch (objError) {
      showError(objError);
    } finally {
      setBlnSaving(false);
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: "8px", borderColor: "#dfe9f5" }}>
      {blnCanEdit ? (
        <SettingsHeaderActions objContainer={objHeaderActionsContainer}>
          <Button className="app-btn app-btn-outline" onClick={() => setObjForm(objSaved)} disabled={blnSaving || !blnDirty} controlId="settings.voucher.cancel.button">Cancel</Button>
          <Button className="app-btn app-btn-primary" onClick={() => void save()} disabled={blnSaving || !blnDirty || blnIncomplete} controlId="settings.voucher.save.button">Save</Button>
        </SettingsHeaderActions>
      ) : null}
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mb: 2 }}>
        <TextField
          className="app-mui-text-field" size="small" required label="Voucher Title" value={objForm.strReportTitle} disabled={!blnCanEdit} error={!objForm.strReportTitle.trim()} sx={{ width: 340 }}
          onChange={(objEvent) => setObjForm({ ...objForm, strReportTitle: objEvent.target.value })} inputProps={{ maxLength: 150, "data-controlid": "account-entries.voucher.title.input" }}
        />
        <TextField
          className="app-mui-text-field" size="small" select required label="F&F is booked in the month of" value={objForm.strFnfMonthBasis} disabled={!blnCanEdit} sx={{ width: 280 }}
          onChange={(objEvent) => setObjForm({ ...objForm, strFnfMonthBasis: objEvent.target.value as FnfMonthBasis })} inputProps={{ "data-controlid": "account-entries.voucher.fnf-month.select" }}
        >
          <MenuItem value="LAST_WORKING_DAY">Last working day</MenuItem>
          <MenuItem value="SETTLEMENT_MONTH">Settlement</MenuItem>
        </TextField>
      </Box>
      <Table size="small">
        <TableHead><TableRow>{["Site", "Site Code", "Company Name"].map((strHeader) => <TableCell key={strHeader}>{strHeader}</TableCell>)}</TableRow></TableHead>
        <TableBody>
          {objForm.lstSites.map((objSite) => (
            <TableRow key={objSite.intAllocationEntityID}>
              <TableCell>{objSite.strEntityName}</TableCell>
              <TableCell sx={{ width: 220 }}>
                <TextField className="app-mui-text-field" size="small" fullWidth value={objSite.strSiteCode} disabled={!blnCanEdit} error={!objSite.strSiteCode.trim()} onChange={(objEvent) => setSite(objSite.intAllocationEntityID, { strSiteCode: objEvent.target.value })} inputProps={{ maxLength: 50, "aria-label": `Site code of ${objSite.strEntityName}` }} />
              </TableCell>
              <TableCell>
                <TextField className="app-mui-text-field" size="small" fullWidth value={objSite.strCompanyName} disabled={!blnCanEdit} error={!objSite.strCompanyName.trim()} onChange={(objEvent) => setSite(objSite.intAllocationEntityID, { strCompanyName: objEvent.target.value })} inputProps={{ maxLength: 250, "aria-label": `Company name of ${objSite.strEntityName}` }} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <BlockingLoader blnOpen={blnSaving} strLabel="Processing..." intZIndex={1400} />
    </Paper>
  );
}
