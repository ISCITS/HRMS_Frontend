"use client";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { Alert, Box, Breadcrumbs, Button, InputAdornment, Link, MenuItem, Tab, Tabs, TextField, Typography } from "@mui/material";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import CommonConfirmDialog from "@/Common/components/CommonConfirmDialog";
import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import { AutoSelectSingleOption, selectClearAdornment } from "@/Common/components/SelectSingleOptionHelpers";
import ListFiltersChangedNotice from "@/Common/components/ListFiltersChangedNotice";
import { onSearchEnter } from "@/components/master/MasterListUi";
import styles from "@/components/master/MasterScreen.module.css";
import Snackbar from "@/components/shared/AppSnackbar";
import BlockingLoader from "@/components/shared/BlockingLoader";
import AccountCodeEditDialog, { type AccountCodeEdit } from "@/features/account-code-mapping/components/AccountCodeEditDialog";
import AccountMappingImportDialog from "@/features/account-code-mapping/components/AccountMappingImportDialog";
import {
  accountCodeMappingService,
  type AccountCodeMasters,
  type AccountCodeOptions,
  type AccountMappingForm,
  type GlAccountForm,
  type PayCodeForm,
} from "@/features/account-code-mapping/services/accountCodeMappingService";
import { AllocationGridSkeleton } from "@/features/allocation-masters/components/allocationMasterUi";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";

type TabCode = AccountCodeEdit["strTab"];
type SearchForm = { strText: string; strEntityID: string; strPaymentMode: string; strStatus: "All" | "Active" | "Inactive" };
type GridRow = Record<string, ReactNode> & { id: string };

const lstModuleCodes = ["ACCOUNT_CODE_MAPPING"];
const dicEmptySearch: SearchForm = { strText: "", strEntityID: "", strPaymentMode: "", strStatus: "All" };
const dicEmptyOptions: AccountCodeOptions = { lstEntities: [], lstCategories: [], lstPaymentModes: [], lstTransactionModes: [], lstComponentKeys: [] };
const dicEmptyMasters: AccountCodeMasters = { lstMappings: [], lstGlAccounts: [], lstPayCodes: [] };
const lstTabs: Array<{ strCode: TabCode; strLabel: string; strAddLabel: string; strSearchLabel: string }> = [
  { strCode: "mappings", strLabel: "Pay Code vs Account Code", strAddLabel: "Add Mapping", strSearchLabel: "Pay Code / Account / Category" },
  { strCode: "gl-accounts", strLabel: "GL Accounts", strAddLabel: "Add GL Account", strSearchLabel: "Account Code / Description" },
  { strCode: "pay-codes", strLabel: "Pay Codes", strAddLabel: "Add Pay Code", strSearchLabel: "Pay Code / Description" },
];

const statusPill = (blnIsActive: boolean) => (
  <span className={`app-master-status-pill ${blnIsActive ? "app-master-status-active" : "app-master-status-inactive"}`}>{blnIsActive ? "Active" : "Inactive"}</span>
);

/** Masters > Account Code Mapping: the account codes behind Reports > Account Entries. */
export default function AccountCodeMappingPanel() {
  const objAccess = useModuleActionAccess(lstModuleCodes);
  const blnCanView = objAccess.canDoAny("view");
  const blnCanAdd = objAccess.canDoAny("add");
  const blnCanEdit = objAccess.canDoAny("edit");
  const [strTab, setStrTab] = useState<TabCode>("mappings");
  const [dicOptions, setDicOptions] = useState<AccountCodeOptions>(dicEmptyOptions);
  const [dicMasters, setDicMasters] = useState<AccountCodeMasters>(dicEmptyMasters);
  const [dicSearchDraft, setDicSearchDraft] = useState<SearchForm>(dicEmptySearch);
  // Search-first: null until the user searches.
  const [dicSearch, setDicSearch] = useState<SearchForm | null>(null);
  const [blnLoading, setBlnLoading] = useState(false);
  const [blnSaving, setBlnSaving] = useState(false);
  const [objEdit, setObjEdit] = useState<AccountCodeEdit | null>(null);
  const [blnConfirmDelete, setBlnConfirmDelete] = useState(false);
  const [blnImportOpen, setBlnImportOpen] = useState(false);
  const [objToast, setObjToast] = useState<{ blnOpen: boolean; strMessage: string; strSeverity: "success" | "error" }>({ blnOpen: false, strMessage: "", strSeverity: "success" });

  const objTab = lstTabs.find((objItem) => objItem.strCode === strTab) ?? lstTabs[0];
  const blnFrozen = objAccess.blnLoading || blnLoading || blnSaving;

  const showToast = (strMessage: string, strSeverity: "success" | "error" = "success") => setObjToast({ blnOpen: true, strMessage, strSeverity });
  const showError = (objError: unknown) => showToast(objError instanceof Error ? objError.message : "Request failed.", "error");

  useEffect(() => {
    if (objAccess.blnLoading || !blnCanView) return;
    let blnActive = true;
    accountCodeMappingService.getOptions()
      .then((objOptions) => { if (blnActive) setDicOptions(objOptions); })
      .catch((objError) => { if (blnActive) showError(objError); });
    return () => { blnActive = false; };
  }, [objAccess.blnLoading, blnCanView]);

  /** The three lists load together: a mapping is made of the other two. */
  async function loadMasters() {
    setBlnLoading(true);
    try {
      setDicMasters(await accountCodeMappingService.getMasters());
      return true;
    } catch (objError) {
      showError(objError);
      return false;
    } finally {
      setBlnLoading(false);
    }
  }

  async function search(dicNextSearch: SearchForm) {
    if (await loadMasters()) setDicSearch(dicNextSearch);
  }

  function clearSearch() {
    setDicSearchDraft(dicEmptySearch);
    setDicSearch(null);
    setDicMasters(dicEmptyMasters);
  }

  async function openAdd() {
    // Before the first search the pick lists of the dialog are still empty.
    if (!dicSearch && !(await loadMasters())) return;
    setObjEdit({ strTab, objRecord: null });
  }

  function openRecord(strID: string) {
    const byID = <TRecord extends { intID: number }>(lstRecords: TRecord[]) => lstRecords.find((objRecord) => String(objRecord.intID) === strID) ?? null;
    if (strTab === "mappings") setObjEdit({ strTab, objRecord: byID(dicMasters.lstMappings) });
    else if (strTab === "gl-accounts") setObjEdit({ strTab, objRecord: byID(dicMasters.lstGlAccounts) });
    else setObjEdit({ strTab, objRecord: byID(dicMasters.lstPayCodes) });
  }

  async function runChange(fnChange: () => Promise<void>, strMessage: string) {
    setBlnSaving(true);
    try {
      await fnChange();
      setBlnConfirmDelete(false);
      setObjEdit(null);
      showToast(strMessage);
      if (dicSearch) await loadMasters();
    } catch (objError) {
      setBlnConfirmDelete(false);
      showError(objError);
    } finally {
      setBlnSaving(false);
    }
  }

  function save(objForm: GlAccountForm | PayCodeForm | AccountMappingForm) {
    if (!objEdit) return;
    void runChange(() => accountCodeMappingService.save(objEdit.strTab, objForm, objEdit.objRecord?.intID ?? null), "Saved successfully.");
  }

  function remove() {
    if (!objEdit?.objRecord) return;
    const { strTab: strPath, objRecord: { intID } } = objEdit;
    void runChange(() => accountCodeMappingService.remove(strPath, intID), "Deleted successfully.");
  }

  const mapComponentLabels = useMemo(() => new Map(dicOptions.lstComponentKeys.map((objKey) => [objKey.strKey, objKey.strLabel])), [dicOptions.lstComponentKeys]);

  const { lstRows, lstColumns } = useMemo(() => {
    const strNeedle = (dicSearch?.strText ?? "").trim().toLowerCase();
    const isShown = (blnIsActive: boolean, lstTexts: string[]) =>
      dicSearch !== null
      && (dicSearch.strStatus === "All" || (dicSearch.strStatus === "Active") === blnIsActive)
      && (!strNeedle || lstTexts.some((strText) => strText.toLowerCase().includes(strNeedle)));
    const link = (strID: string, strText: string) => (
      <Link
        component="button"
        type="button"
        underline="none"
        className="app-master-first-column-link"
        data-control-id="account-code-mapping.list.row.button"
        onClick={(objEvent) => { objEvent.stopPropagation(); openRecord(strID); }}
      >
        {strText}
      </Link>
    );
    const linkColumn = (strHeader: string, intWidth: number): CommonTableColumn<GridRow> => ({
      field: "objLink", headerName: strHeader, width: intWidth, sortAccessor: (objRow) => String(objRow.strFirst), exportAccessor: (objRow) => String(objRow.strFirst),
    });
    const statusColumn: CommonTableColumn<GridRow> = {
      field: "objStatus", headerName: "Status", width: 110, filterable: false, sortAccessor: (objRow) => String(objRow.strStatus), exportAccessor: (objRow) => String(objRow.strStatus),
    };
    const base = (intID: number, strFirst: string, blnIsActive: boolean) => ({
      id: String(intID), strFirst, objLink: link(String(intID), strFirst), strStatus: blnIsActive ? "Active" : "Inactive", objStatus: statusPill(blnIsActive),
    });

    if (strTab === "gl-accounts") {
      return {
        lstRows: dicMasters.lstGlAccounts
          .filter((objAccount) => isShown(objAccount.blnIsActive, [objAccount.strAccountCode, objAccount.strAccountDescription]))
          .map((objAccount): GridRow => ({ ...base(objAccount.intID, objAccount.strAccountCode, objAccount.blnIsActive), strDescription: objAccount.strAccountDescription })),
        lstColumns: [linkColumn("Account Code", 180), { field: "strDescription", headerName: "Description" }, statusColumn] as CommonTableColumn<GridRow>[],
      };
    }
    if (strTab === "pay-codes") {
      return {
        lstRows: dicMasters.lstPayCodes
          .filter((objPayCode) => isShown(objPayCode.blnIsActive, [objPayCode.strPayCode, objPayCode.strDescription]))
          .map((objPayCode): GridRow => ({
            ...base(objPayCode.intID, objPayCode.strPayCode, objPayCode.blnIsActive),
            strDescription: objPayCode.strDescription,
            strComponents: objPayCode.lstComponentKeys.map((strKey) => mapComponentLabels.get(strKey) ?? strKey).join(", ") || "-",
          })),
        lstColumns: [
          linkColumn("Pay Code", 140), { field: "strDescription", headerName: "Description" }, { field: "strComponents", headerName: "Payroll Components" }, statusColumn,
        ] as CommonTableColumn<GridRow>[],
      };
    }
    return {
      lstRows: dicMasters.lstMappings
        .filter((objMapping) =>
          (!dicSearch?.strEntityID || String(objMapping.intAllocationEntityID) === dicSearch.strEntityID)
          && (!dicSearch?.strPaymentMode || objMapping.strPaymentMode === dicSearch.strPaymentMode)
          && isShown(objMapping.blnIsActive, [
            objMapping.strPayCode, objMapping.strDescription, objMapping.strEmployeeCategory, objMapping.strDrAccountCode,
            objMapping.strDrAccountDescription, objMapping.strCrAccountCode, objMapping.strCrAccountDescription,
          ]))
        .map((objMapping): GridRow => ({
          ...base(objMapping.intID, objMapping.strPayCode, objMapping.blnIsActive),
          strSiteName: objMapping.strSiteName,
          strDescription: objMapping.strDescription,
          strPaymentMode: objMapping.strPaymentMode,
          strEmployeeCategory: objMapping.strEmployeeCategory,
          strDrAccountCode: objMapping.strDrAccountCode,
          strDrAccountDescription: objMapping.strDrAccountDescription,
          strCrAccountCode: objMapping.strCrAccountCode,
          strCrAccountDescription: objMapping.strCrAccountDescription,
          strTransactionMode: objMapping.strTransactionMode,
        })),
      lstColumns: [
        { field: "strSiteName", headerName: "Site" },
        linkColumn("Pay Code", 100),
        { field: "strDescription", headerName: "Description" },
        { field: "strPaymentMode", headerName: "Payment Mode" },
        { field: "strEmployeeCategory", headerName: "Employee Category" },
        { field: "strDrAccountCode", headerName: "Dr. Account Code" },
        { field: "strDrAccountDescription", headerName: "Dr. Account Desc" },
        { field: "strCrAccountCode", headerName: "Cr. Account Code" },
        { field: "strCrAccountDescription", headerName: "Cr. Account Desc" },
        { field: "strTransactionMode", headerName: "Transaction Mode" },
        statusColumn,
      ] as CommonTableColumn<GridRow>[],
    };
    // openRecord only reads the lists below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strTab, dicMasters, dicSearch, mapComponentLabels]);

  return (
    <Box className={`${styles.page} ${styles.relativePage}`}>
      <Breadcrumbs className="app-breadcrumbs app-breadcrumbs-master" aria-label="breadcrumb" separator={<NavigateNextRoundedIcon className="app-breadcrumb-separator-icon" />}>
        <Typography className="app-breadcrumb-label">Masters</Typography>
        <Typography component="h1" className="app-breadcrumb-heading" aria-current="page">Account Code Mapping</Typography>
      </Breadcrumbs>

      <Box className="app-master-search-panel">
        {objAccess.strError ? <Typography sx={{ mt: 1, color: "#b45309", fontSize: "0.85rem" }}>{objAccess.strError}</Typography> : null}
        <Tabs className="app-employee-tabs" value={strTab} onChange={(_, strNextTab: TabCode) => setStrTab(strNextTab)} aria-label="Account code masters" sx={{ mb: 1.5, borderBottom: 1, borderColor: "divider" }}>
          {lstTabs.map((objItem) => (
            <Tab key={objItem.strCode} value={objItem.strCode} disabled={blnFrozen} label={<Box component="span" className="app-employee-tab-label">{objItem.strLabel}</Box>} />
          ))}
        </Tabs>
        <Box
          onKeyDown={onSearchEnter(() => { if (!blnFrozen && blnCanView) void search(dicSearchDraft); })}
          sx={{ display: "flex", flexWrap: "wrap", gap: 1.25, alignItems: "center" }}
        >
          <TextField
            className="app-mui-text-field"
            size="small"
            label={objTab.strSearchLabel}
            value={dicSearchDraft.strText}
            onChange={(objEvent) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strText: objEvent.target.value }))}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon className="app-search-adornment-icon" /></InputAdornment> }}
            inputProps={{ "data-controlid": "account-code-mapping.search.text.input" }}
            disabled={blnFrozen}
            sx={{ flex: "1.4 1 240px" }}
          />
          {strTab === "mappings" ? <>
            <AutoSelectSingleOption lstValues={dicOptions.lstEntities.map((objEntity) => String(objEntity.intID))} value={dicSearchDraft.strEntityID} onSelect={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strEntityID: strValue }))} blnDisabled={blnFrozen} />
            <TextField className="app-mui-text-field" size="small" select label="Site" value={dicSearchDraft.strEntityID} onChange={(objEvent) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strEntityID: objEvent.target.value }))} InputProps={{ endAdornment: selectClearAdornment(dicSearchDraft.strEntityID, () => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strEntityID: "" })), blnFrozen, "Site") }} InputLabelProps={{ shrink: true }} SelectProps={{ displayEmpty: true }} inputProps={{ "data-controlid": "account-code-mapping.search.site.select" }} disabled={blnFrozen} sx={{ flex: "1 1 200px" }}>
              <MenuItem value="">All</MenuItem>
              {dicOptions.lstEntities.map((objEntity) => <MenuItem key={objEntity.intID} value={String(objEntity.intID)}>{objEntity.strEntityName}</MenuItem>)}
            </TextField>
            <AutoSelectSingleOption lstValues={dicOptions.lstPaymentModes} value={dicSearchDraft.strPaymentMode} onSelect={(strValue) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strPaymentMode: strValue }))} blnDisabled={blnFrozen} />
            <TextField className="app-mui-text-field" size="small" select label="Payment Mode" value={dicSearchDraft.strPaymentMode} onChange={(objEvent) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strPaymentMode: objEvent.target.value }))} InputProps={{ endAdornment: selectClearAdornment(dicSearchDraft.strPaymentMode, () => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strPaymentMode: "" })), blnFrozen, "Payment Mode") }} InputLabelProps={{ shrink: true }} SelectProps={{ displayEmpty: true }} inputProps={{ "data-controlid": "account-code-mapping.search.payment-mode.select" }} disabled={blnFrozen} sx={{ flex: "0.8 1 170px" }}>
              <MenuItem value="">All</MenuItem>
              {dicOptions.lstPaymentModes.map((strMode) => <MenuItem key={strMode} value={strMode}>{strMode}</MenuItem>)}
            </TextField>
          </> : null}
          <TextField className="app-mui-text-field" size="small" select label="Status" value={dicSearchDraft.strStatus} onChange={(objEvent) => setDicSearchDraft((dicPrevious) => ({ ...dicPrevious, strStatus: objEvent.target.value as SearchForm["strStatus"] }))} inputProps={{ "data-controlid": "account-code-mapping.search.status.select" }} disabled={blnFrozen} sx={{ flex: "0.6 1 130px" }}>
            {["All", "Active", "Inactive"].map((strStatus) => <MenuItem key={strStatus} value={strStatus}>{strStatus}</MenuItem>)}
          </TextField>
          <Button className="app-btn app-btn-primary" startIcon={<SearchRoundedIcon />} onClick={() => void search(dicSearchDraft)} disabled={blnFrozen || !blnCanView} data-controlid="account-code-mapping.search.button">Search</Button>
          <Button className="app-btn app-btn-outline" startIcon={<ClearRoundedIcon />} onClick={clearSearch} disabled={blnFrozen} data-controlid="account-code-mapping.clear.button">Clear</Button>
        </Box>
      </Box>

      <Box className="app-master-table-panel app-master-page-relative">
        {(blnLoading || objAccess.blnLoading) && !objEdit ? (
          <AllocationGridSkeleton strControlId="account-code-mapping.list.skeleton" intColumns={5} />
        ) : !blnCanView ? (
          <Box className={styles.emptyState}>
            <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>Account Code Mapping access is not available for your user group.</Typography>
          </Box>
        ) : (
          <CommonTable<GridRow> toolbarNotice={<ListFiltersChangedNotice blnInline objDraft={dicSearchDraft} objApplied={dicSearch} blnHasResult={dicSearch !== null} strControlId="account-code-mapping.list.filters-changed.notice" />}
            key={strTab}
            columns={lstColumns}
            rows={lstRows}
            rowIdField="id"
            exportFileName={`account-code-${strTab}`}
            exportFormats={["excel"]}
            exportButtonClassName="app-btn app-btn-outline"
            showExportOptions={objAccess.canDoAny("export")}
            testIdPrefix="account-code-mapping.list"
            showPaginationSummary
            hideRowClickHint
            persistState={false}
            onRowClick={(objRow) => { if (!blnFrozen) openRecord(objRow.id); }}
            emptyMessage="No records found."
            searchPromptMessage={dicSearch ? undefined : "Click Search to see the records."}
            toolbarLeft={(
              <Box sx={{ display: "flex", gap: 1 }}>
                {blnCanAdd ? <Button className="app-btn app-btn-primary" startIcon={<AddRoundedIcon />} onClick={() => void openAdd()} disabled={blnFrozen} data-controlid="account-code-mapping.list.add.button">{objTab.strAddLabel}</Button> : null}
                {strTab === "mappings" && objAccess.canDoAny("import") ? <Button className="app-btn app-btn-outline" startIcon={<UploadFileIcon />} onClick={() => setBlnImportOpen(true)} disabled={blnFrozen} data-controlid="account-code-mapping.list.import.button">Import Excel</Button> : null}
              </Box>
            )}
            className="app-master-common-table-reset"
          />
        )}
        <BlockingLoader blnOpen={blnSaving} strLabel="Processing..." intZIndex={1400} blnLocal />
      </Box>

      <AccountCodeEditDialog
        objEdit={objEdit}
        dicOptions={dicOptions}
        dicMasters={dicMasters}
        blnReadOnly={objEdit?.objRecord ? !blnCanEdit : !blnCanAdd}
        blnCanDelete={objAccess.canDoAny("delete")}
        blnSaving={blnSaving}
        onClose={() => setObjEdit(null)}
        onSave={save}
        onDelete={() => setBlnConfirmDelete(true)}
      />
      <CommonConfirmDialog
        blnOpen={blnConfirmDelete}
        strTitle="Delete record"
        strMessage="Delete this record? This cannot be undone."
        strCancelLabel="Cancel"
        strConfirmLabel="Delete"
        blnConfirmDisabled={blnSaving}
        onClose={() => setBlnConfirmDelete(false)}
        onConfirm={remove}
      />
      <AccountMappingImportDialog
        blnOpen={blnImportOpen}
        lstEntities={dicOptions.lstEntities.filter((objEntity) => objEntity.blnIsActive)}
        onClose={() => setBlnImportOpen(false)}
        onImported={(strMessage) => {
          setBlnImportOpen(false);
          showToast(strMessage);
          void search(dicSearchDraft);
        }}
      />

      <Snackbar open={objToast.blnOpen} autoHideDuration={4500} onClose={() => setObjToast((objPrevious) => ({ ...objPrevious, blnOpen: false }))} anchorOrigin={{ vertical: "top", horizontal: "right" }}>
        <Alert onClose={() => setObjToast((objPrevious) => ({ ...objPrevious, blnOpen: false }))} severity={objToast.strSeverity} variant="filled" className="app-master-toast-alert">{objToast.strMessage}</Alert>
      </Snackbar>
    </Box>
  );
}
