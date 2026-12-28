"use client";

import { Box, Button, Paper, Tab, Tabs } from "@mui/material";
import { useCallback, useEffect, useRef, useState } from "react";

import CommonConfirmDialog from "@/Common/components/CommonConfirmDialog";
import { DottedLoader } from "@/components/shared/BlockingLoader";
import AccountMappingGrid from "@/features/account-code-mapping/components/AccountMappingGrid";
import AccountMastersPanel from "@/features/account-code-mapping/components/AccountMastersPanel";
import PayCodeLinksPanel from "@/features/account-code-mapping/components/PayCodeLinksPanel";
import VoucherSettingsPanel from "@/features/account-code-mapping/components/VoucherSettingsPanel";
import { accountCodeMappingService, type AccountCodeMasters, type AccountCodeOptions } from "@/features/account-code-mapping/services/accountCodeMappingService";
import { useActionRights } from "@/features/security/hooks/useActionRights";
import { compactTabBarSx, compactTabsSx, getCompactTabSx } from "@/features/settings/components/settingsTabStyles";

export const LST_ACCOUNT_ENTRIES_TABS = [
  { strCode: "mapping", strLabel: "Account Mapping" },
  { strCode: "pay-codes", strLabel: "Pay Codes" },
  { strCode: "gl-accounts", strLabel: "GL Accounts" },
  { strCode: "voucher", strLabel: "Voucher Settings" },
] as const;
export type AccountEntriesTabCode = (typeof LST_ACCOUNT_ENTRIES_TABS)[number]["strCode"];

/** Settings > Account Entries Settings: everything behind Reports > Account Entries. */
export default function AccountEntriesSettingsPanel({ onMessage, objHeaderActionsContainer, objTabRequest }: {
  onMessage: (strMessage: string, strSeverity: "success" | "error") => void;
  objHeaderActionsContainer: HTMLElement | null;
  /** A sub-tab asked for from the Settings search. */
  objTabRequest: { strTab: AccountEntriesTabCode } | null;
}) {
  const { canDo } = useActionRights();
  const blnCanEdit = canDo("settings", "account_entries_edit");
  const blnCanImport = canDo("settings", "account_entries_import");
  const blnCanExport = canDo("settings", "account_entries_export");
  const [strTab, setStrTab] = useState<AccountEntriesTabCode>("mapping");
  const [strEntityID, setStrEntityID] = useState("");
  const [dicData, setDicData] = useState<{ dicOptions: AccountCodeOptions; dicMasters: AccountCodeMasters } | null>(null);
  const [blnFailed, setBlnFailed] = useState(false);
  const refDirty = useRef(false);
  const [fnWaiting, setFnWaiting] = useState<(() => void) | null>(null);

  const onDirtyChange = useCallback((blnDirty: boolean) => { refDirty.current = blnDirty; }, []);
  /** Asks before unsaved changes are lost. */
  const guard = (fnAction: () => void) => (refDirty.current ? setFnWaiting(() => fnAction) : fnAction());

  const load = async () => {
    const [dicOptions, dicMasters] = await Promise.all([accountCodeMappingService.getOptions(), accountCodeMappingService.getMasters()]);
    setDicData({ dicOptions, dicMasters });
  };
  function start() {
    setBlnFailed(false);
    load().catch((objError) => { setBlnFailed(true); onMessage(objError instanceof Error ? objError.message : "Request failed.", "error"); });
  }
  // Loaded once, when the Settings tab opens; every save loads again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(start, []);
  useEffect(() => {
    if (objTabRequest) guard(() => setStrTab(objTabRequest.strTab));
    // guard reads refs and setters only.
  }, [objTabRequest]);

  const intActive = LST_ACCOUNT_ENTRIES_TABS.findIndex((objTab) => objTab.strCode === strTab);
  const dicShared = dicData ? { ...dicData, blnCanEdit, reload: load, onMessage } : null;
  return (
    <Box id="settings-account-entries" sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
      <Paper variant="outlined" sx={compactTabBarSx}>
        <Tabs value={intActive} onChange={(_, intIndex: number) => guard(() => setStrTab(LST_ACCOUNT_ENTRIES_TABS[intIndex].strCode))} variant="scrollable" scrollButtons="auto" textColor="inherit" aria-label="Account entries settings" sx={compactTabsSx}>
          {LST_ACCOUNT_ENTRIES_TABS.map((objTab, intIndex) => (
            <Tab key={objTab.strCode} label={objTab.strLabel} data-control-id={`settings.account-entries.tabs.${objTab.strCode}.tab`} sx={getCompactTabSx(intIndex === intActive)} />
          ))}
        </Tabs>
      </Paper>
      {!dicShared ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 5 }}>{blnFailed ? <Button className="app-btn app-btn-outline" onClick={start}>Try again</Button> : <DottedLoader />}</Box>
      ) : strTab === "mapping" ? (
        <AccountMappingGrid
          {...dicShared} strEntityID={strEntityID} onEntityChange={setStrEntityID} blnCanImport={blnCanImport} blnCanExport={blnCanExport} guard={guard} onDirtyChange={onDirtyChange}
          openPayCodes={() => guard(() => setStrTab("pay-codes"))} objHeaderActionsContainer={objHeaderActionsContainer}
        />
      ) : strTab === "pay-codes" ? (
        <>
          <PayCodeLinksPanel {...dicShared} onDirtyChange={onDirtyChange} objHeaderActionsContainer={objHeaderActionsContainer} />
          <AccountMastersPanel {...dicShared} strPath="pay-codes" blnCanExport={blnCanExport} />
        </>
      ) : strTab === "gl-accounts" ? (
        <AccountMastersPanel {...dicShared} strPath="gl-accounts" blnCanExport={blnCanExport} />
      ) : (
        <VoucherSettingsPanel blnCanEdit={blnCanEdit} reload={load} onMessage={onMessage} onDirtyChange={onDirtyChange} objHeaderActionsContainer={objHeaderActionsContainer} />
      )}
      <CommonConfirmDialog
        blnOpen={fnWaiting !== null}
        strTitle="Unsaved changes"
        strMessage="Your changes are not saved. Leave without saving?"
        strCancelLabel="Stay"
        strConfirmLabel="Leave"
        onClose={() => setFnWaiting(null)}
        onConfirm={() => { refDirty.current = false; fnWaiting?.(); setFnWaiting(null); }}
      />
    </Box>
  );
}
