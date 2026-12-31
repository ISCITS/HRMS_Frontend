"use client";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { Box, Button, Link, Paper } from "@mui/material";
import { useMemo, useState, type ReactNode } from "react";

import CommonConfirmDialog from "@/Common/components/CommonConfirmDialog";
import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import BlockingLoader from "@/components/shared/BlockingLoader";
import AccountCodeEditDialog from "@/features/account-code-mapping/components/AccountCodeEditDialog";
import {
  accountCodeMappingService, type AccountCodeMasters, type AccountCodeOptions, type GlAccountForm, type GlAccountRecord,
} from "@/features/account-code-mapping/services/accountCodeMappingService";

type GridRow = Record<string, ReactNode> & { id: string };

const statusPill = (blnIsActive: boolean) => (
  <span className={`app-master-status-pill ${blnIsActive ? "app-master-status-active" : "app-master-status-inactive"}`}>{blnIsActive ? "Active" : "Inactive"}</span>
);

/** Account Configuration > GL Accounts. */
export default function AccountMastersPanel({ dicOptions, dicMasters, blnCanEdit, blnCanExport, reload, onMessage }: {
  dicOptions: AccountCodeOptions;
  dicMasters: AccountCodeMasters;
  blnCanEdit: boolean;
  blnCanExport: boolean;
  reload: () => Promise<void>;
  onMessage: (strMessage: string, strSeverity: "success" | "error") => void;
}) {
  const [objEdit, setObjEdit] = useState<{ objRecord: GlAccountRecord | null } | null>(null);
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
    setObjEdit({ objRecord: dicMasters.lstGlAccounts.find((objItem) => String(objItem.intID) === strID) ?? null });
  }

  const { lstRows, lstColumns } = useMemo(() => {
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
      { field: "objLink", headerName: "Account Code", width: 150, sortAccessor: (objRow) => String(objRow.strCode), exportAccessor: (objRow) => String(objRow.strCode) },
      { field: "strDescription", headerName: "Description" },
      { field: "strExtra", headerName: "Account Type" },
      { field: "objStatus", headerName: "Status", width: 110, filterable: false, sortAccessor: (objRow) => String(objRow.strStatus), exportAccessor: (objRow) => String(objRow.strStatus) },
    ];
    const lstRows: GridRow[] = dicMasters.lstGlAccounts.map((objItem) => ({
      ...base(objItem.intID, objItem.strAccountCode, objItem.blnIsActive), strDescription: objItem.strAccountDescription, strExtra: objItem.strAccountType,
    }));
    return { lstRows, lstColumns };
    // openRecord only reads the lists below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dicMasters]);

  return (
    <Paper variant="outlined" sx={{ p: 1, borderRadius: "8px", borderColor: "#dfe9f5" }}>
      <CommonTable<GridRow>
        columns={lstColumns}
        rows={lstRows}
        rowIdField="id"
        exportFileName="GL_Accounts"
        exportFormats={["excel"]}
        exportButtonClassName="app-btn app-btn-outline"
        showExportOptions={blnCanExport}
        testIdPrefix="account-entries.gl-accounts.list"
        showPaginationSummary
        hideRowClickHint
        persistState={false}
        onRowClick={(objRow) => openRecord(objRow.id)}
        emptyMessage="No records found."
        toolbarLeft={blnCanEdit ? (
          <Box>
            <Button className="app-btn app-btn-primary" startIcon={<AddRoundedIcon />} onClick={() => setObjEdit({ objRecord: null })} data-controlid="account-entries.gl-accounts.add.button">
              Add GL Account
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
        onSave={(objForm: GlAccountForm) => void run(() => accountCodeMappingService.saveGlAccount(objForm, objEdit?.objRecord?.intID ?? null), "Saved successfully.")}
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
        onConfirm={() => { const intID = objEdit?.objRecord?.intID; if (intID) void run(() => accountCodeMappingService.removeGlAccount(intID), "Deleted successfully."); }}
      />
      <BlockingLoader blnOpen={blnSaving} strLabel="Processing..." intZIndex={1400} />
    </Paper>
  );
}
