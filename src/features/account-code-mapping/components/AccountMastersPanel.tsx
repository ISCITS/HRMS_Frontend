"use client";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { Box, Button, Link, Paper } from "@mui/material";
import { useMemo, useState, type ReactNode } from "react";

import CommonConfirmDialog from "@/Common/components/CommonConfirmDialog";
import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import BlockingLoader from "@/components/shared/BlockingLoader";
import AccountCodeEditDialog, { type AccountCodeEdit } from "@/features/account-code-mapping/components/AccountCodeEditDialog";
import {
  accountCodeMappingService, type AccountCodeMasters, type AccountCodeOptions, type GlAccountForm, type MasterPath, type PayCodeForm,
} from "@/features/account-code-mapping/services/accountCodeMappingService";

type GridRow = Record<string, ReactNode> & { id: string };

const statusPill = (blnIsActive: boolean) => (
  <span className={`app-master-status-pill ${blnIsActive ? "app-master-status-active" : "app-master-status-inactive"}`}>{blnIsActive ? "Active" : "Inactive"}</span>
);

/** Account Entries Settings > GL Accounts, and the list of pay codes in the Pay Codes tab. */
export default function AccountMastersPanel({ strPath, dicOptions, dicMasters, blnCanEdit, blnCanExport, reload, onMessage }: {
  strPath: MasterPath;
  dicOptions: AccountCodeOptions;
  dicMasters: AccountCodeMasters;
  blnCanEdit: boolean;
  blnCanExport: boolean;
  reload: () => Promise<void>;
  onMessage: (strMessage: string, strSeverity: "success" | "error") => void;
}) {
  const blnAccounts = strPath === "gl-accounts";
  const [objEdit, setObjEdit] = useState<AccountCodeEdit | null>(null);
  const [blnConfirmDelete, setBlnConfirmDelete] = useState(false);
  const [blnSaving, setBlnSaving] = useState(false);

  async function run(fnChange: () => Promise<void>, strMessage: string) {
    setBlnSaving(true);
    try {
      await fnChange();
      setObjEdit(null);
      await reload();
      onMessage(strMessage, "success");
    } catch (objError) {
      onMessage(objError instanceof Error ? objError.message : "Request failed.", "error");
    } finally {
      setBlnConfirmDelete(false);
      setBlnSaving(false);
    }
  }

  function openRecord(strID: string) {
    if (blnAccounts) setObjEdit({ strTab: "gl-accounts", objRecord: dicMasters.lstGlAccounts.find((objItem) => String(objItem.intID) === strID) ?? null });
    else setObjEdit({ strTab: "pay-codes", objRecord: dicMasters.lstPayCodes.find((objItem) => String(objItem.intID) === strID) ?? null });
  }

  const { lstRows, lstColumns } = useMemo(() => {
    const mapLabels = new Map(dicOptions.lstComponentKeys.map((objKey) => [objKey.strKey, objKey.strLabel]));
    const base = (intID: number, strCode: string, blnIsActive: boolean) => ({
      id: String(intID),
      strCode,
      objLink: (
        <Link component="button" type="button" underline="none" className="app-master-first-column-link" onClick={(objEvent) => { objEvent.stopPropagation(); openRecord(String(intID)); }}>{strCode}</Link>
      ),
      strStatus: blnIsActive ? "Active" : "Inactive",
      objStatus: statusPill(blnIsActive),
    });
    const lstColumns: CommonTableColumn<GridRow>[] = [
      { field: "objLink", headerName: blnAccounts ? "Account Code" : "Pay Code", width: 150, sortAccessor: (objRow) => String(objRow.strCode), exportAccessor: (objRow) => String(objRow.strCode) },
      { field: "strDescription", headerName: "Description" },
      { field: "strExtra", headerName: blnAccounts ? "Account Type" : "Payroll Components" },
      { field: "objStatus", headerName: "Status", width: 110, filterable: false, sortAccessor: (objRow) => String(objRow.strStatus), exportAccessor: (objRow) => String(objRow.strStatus) },
    ];
    const lstRows: GridRow[] = blnAccounts
      ? dicMasters.lstGlAccounts.map((objItem) => ({ ...base(objItem.intID, objItem.strAccountCode, objItem.blnIsActive), strDescription: objItem.strAccountDescription, strExtra: objItem.strAccountType }))
      : dicMasters.lstPayCodes.map((objItem) => ({
        ...base(objItem.intID, objItem.strPayCode, objItem.blnIsActive), strDescription: objItem.strDescription,
        strExtra: objItem.lstComponentKeys.map((strKey) => mapLabels.get(strKey) ?? strKey).join(", ") || "-",
      }));
    return { lstRows, lstColumns };
    // openRecord only reads the lists below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnAccounts, dicMasters, dicOptions.lstComponentKeys]);

  return (
    <Paper variant="outlined" sx={{ p: 1, borderRadius: "8px", borderColor: "#dfe9f5" }}>
      <CommonTable<GridRow>
        key={strPath}
        columns={lstColumns}
        rows={lstRows}
        rowIdField="id"
        exportFileName={blnAccounts ? "GL_Accounts" : "Pay_Codes"}
        exportFormats={["excel"]}
        exportButtonClassName="app-btn app-btn-outline"
        showExportOptions={blnCanExport}
        testIdPrefix={`account-entries.${strPath}.list`}
        showPaginationSummary
        hideRowClickHint
        persistState={false}
        onRowClick={(objRow) => openRecord(objRow.id)}
        emptyMessage="No records found."
        toolbarLeft={blnCanEdit ? (
          <Box>
            <Button className="app-btn app-btn-primary" startIcon={<AddRoundedIcon />} onClick={() => setObjEdit(blnAccounts ? { strTab: "gl-accounts", objRecord: null } : { strTab: "pay-codes", objRecord: null })} data-controlid={`account-entries.${strPath}.add.button`}>
              {blnAccounts ? "Add GL Account" : "Add Pay Code"}
            </Button>
          </Box>
        ) : undefined}
        className="app-master-common-table-reset"
      />
      <AccountCodeEditDialog
        objEdit={objEdit}
        dicOptions={dicOptions}
        blnReadOnly={!blnCanEdit}
        blnCanDelete={blnCanEdit}
        blnSaving={blnSaving}
        onClose={() => setObjEdit(null)}
        onSave={(objForm: GlAccountForm | PayCodeForm) => void run(() => accountCodeMappingService.save(strPath, objForm, objEdit?.objRecord?.intID ?? null), "Saved successfully.")}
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
        onConfirm={() => { const intID = objEdit?.objRecord?.intID; if (intID) void run(() => accountCodeMappingService.remove(strPath, intID), "Deleted successfully."); }}
      />
      <BlockingLoader blnOpen={blnSaving} strLabel="Processing..." intZIndex={1400} />
    </Paper>
  );
}
