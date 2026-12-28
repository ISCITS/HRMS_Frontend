"use client";

import { Alert, Box, Button, Paper, Stack, Tab, Tabs } from "@mui/material";
import { useCallback, useEffect, useRef, useState } from "react";

import CommonConfirmDialog from "@/Common/components/CommonConfirmDialog";
import { MasterBreadcrumbs } from "@/components/master/MasterListUi";
import Snackbar from "@/components/shared/AppSnackbar";
import { DottedLoader } from "@/components/shared/BlockingLoader";
import AccountMappingGrid from "@/features/account-code-mapping/components/AccountMappingGrid";
import AccountMastersPanel from "@/features/account-code-mapping/components/AccountMastersPanel";
import PayCodeLinksPanel from "@/features/account-code-mapping/components/PayCodeLinksPanel";
import VoucherSettingsPanel from "@/features/account-code-mapping/components/VoucherSettingsPanel";
import { accountCodeMappingService, type AccountCodeMasters, type AccountCodeOptions } from "@/features/account-code-mapping/services/accountCodeMappingService";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { compactTabBarSx, compactTabsSx, getCompactTabSx } from "@/features/settings/components/settingsTabStyles";

const lstModuleCodes = ["ACCOUNT_CONFIGURATION"];
const LST_TABS = [
  { strCode: "mapping", strLabel: "Account Mapping" },
  { strCode: "pay-codes", strLabel: "Pay Codes" },
  { strCode: "gl-accounts", strLabel: "GL Accounts" },
  { strCode: "voucher", strLabel: "Voucher Settings" },
] as const;
type AccountTabCode = (typeof LST_TABS)[number]["strCode"];

/** Administration > Account Configuration: everything behind Reports > Account Entries. */
export default function AccountConfigurationPage() {
  const { blnLoading: blnRightsLoading, strError: strRightsError, canViewAny, canDoAny } = useModuleActionAccess(lstModuleCodes);
  const blnCanView = canViewAny();
  const blnCanEdit = canDoAny("edit");
  const blnCanImport = canDoAny("import");
  const blnCanExport = canDoAny("export");
  const [objToast, setObjToast] = useState<{ blnOpen: boolean; strMessage: string; strSeverity: "success" | "error" }>({ blnOpen: false, strMessage: "", strSeverity: "success" });
  // Each tab portals its Cancel / Save into this slot, so the buttons are always top right.
  const [objHeaderActionsContainer, setObjHeaderActionsContainer] = useState<HTMLElement | null>(null);
  const [strTab, setStrTab] = useState<AccountTabCode>("mapping");
  const [strEntityID, setStrEntityID] = useState("");
  const [dicData, setDicData] = useState<{ dicOptions: AccountCodeOptions; dicMasters: AccountCodeMasters } | null>(null);
  const [blnFailed, setBlnFailed] = useState(false);
  const refDirty = useRef(false);
  const [fnWaiting, setFnWaiting] = useState<(() => void) | null>(null);

  const onMessage = useCallback((strMessage: string, strSeverity: "success" | "error") => setObjToast({ blnOpen: true, strMessage, strSeverity }), []);
  const closeToast = () => setObjToast((objPrevious) => ({ ...objPrevious, blnOpen: false }));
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
  // Loaded once, when the screen opens; every save loads again.
  useEffect(() => {
    if (blnCanView) start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnCanView]);

  const intActive = LST_TABS.findIndex((objTab) => objTab.strCode === strTab);
  const dicShared = dicData ? { ...dicData, blnCanEdit, reload: load, onMessage } : null;
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25, pb: 2 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, flexWrap: "wrap", minHeight: 36 }}>
        <MasterBreadcrumbs strSection="Administration" strTitle="Account Configuration" />
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap ref={setObjHeaderActionsContainer} />
      </Box>
      {!blnRightsLoading && !blnCanView ? <Alert severity="warning">{strRightsError ?? "You do not have access to Account Configuration."}</Alert> : <>
      <Paper variant="outlined" sx={compactTabBarSx}>
        <Tabs value={intActive} onChange={(_, intIndex: number) => guard(() => setStrTab(LST_TABS[intIndex].strCode))} variant="scrollable" scrollButtons="auto" textColor="inherit" aria-label="Account configuration" sx={compactTabsSx}>
          {LST_TABS.map((objTab, intIndex) => (
            <Tab key={objTab.strCode} label={objTab.strLabel} data-control-id={`account-configuration.tabs.${objTab.strCode}.tab`} sx={getCompactTabSx(intIndex === intActive)} />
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
      </>}
      <Snackbar open={objToast.blnOpen} autoHideDuration={4000} onClose={closeToast} anchorOrigin={{ vertical: "top", horizontal: "right" }}>
        <Alert severity={objToast.strSeverity} variant="filled" sx={{ width: "100%" }} onClose={closeToast}>{objToast.strMessage}</Alert>
      </Snackbar>
    </Box>
  );
}
