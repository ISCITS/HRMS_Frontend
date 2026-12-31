"use client";

import ListFiltersChangedNotice from "@/Common/components/ListFiltersChangedNotice";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import GroupAddRoundedIcon from "@mui/icons-material/GroupAddRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Autocomplete, Box, Button, InputAdornment, Link, MenuItem, TextField, Typography } from "@mui/material";
import { useRouter } from "next/navigation";
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";

import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import CommonTable, { type CommonTableColumn } from "@/Common/components/CommonTable";
import { MasterAddColumnsControl, MasterBreadcrumbs, MasterGridSkeleton, MasterMoreFilters, dicMasterRowSx, onSearchEnter, type MasterOptionalColumn } from "@/components/master/MasterListUi";
import styles from "@/components/master/MasterScreen.module.css";
import FNFBulkCreateDialog from "@/features/payroll/components/FNFBulkCreateDialog";
import FNFModuleTabs from "@/features/payroll/components/FNFModuleTabs";
import FNFStatusBadge from "@/features/payroll/components/FNFStatusBadge";
import { fnfSettlementService } from "@/features/payroll/services/fnfSettlementService";
import type { FNFEmployeeOption, FNFSettlementRecord, FNFSettlementStatus } from "@/features/payroll/types";
import { useFNFRights } from "@/features/payroll/hooks/useFNFRights";
import { formatCurrency } from "@/features/payroll/components/FNFSettlementPanels";
import { useDropUnfilteredListState, usePersistedListState } from "@/Common/utils/listState";

const lstStatuses: Array<"All" | FNFSettlementStatus> = ["All", "draft", "calculated", "under_review", "released", "approved", "locked", "paid", "recovered", "cancelled"];
const dicEmptyFilters = { employee_code: "", department: "", settlement_month: "", status: "All", exit_type: "", lwd_from: "", lwd_to: "", payable_type: "All" };
type FNFFilters = typeof dicEmptyFilters;
// Filters that live in the "More filters" popover; Cancel/Clear all only touch these.
const lstMoreFilterKeys = ["department", "payable_type", "exit_type", "lwd_from", "lwd_to"] as const;

function restoreMoreFilters(dicCurrent: FNFFilters, dicSource: FNFFilters): FNFFilters {
  const dicNext = { ...dicCurrent };
  lstMoreFilterKeys.forEach((strKey) => {
    dicNext[strKey] = dicSource[strKey];
  });
  return dicNext;
}

type OptionalColumnKey = "exitType" | "addedOn" | "lastModifiedOn";
const lstOptionalColumns: MasterOptionalColumn<OptionalColumnKey>[] = [
  { strKey: "exitType", strLabel: "Exit Type" },
  { strKey: "addedOn", strLabel: "Created" },
  { strKey: "lastModifiedOn", strLabel: "Updated" },
];

type FNFSettlementGridRow = {
  id: number;
  strRecordUUID: string;
  strSettlementNumber: ReactNode;
  strSettlementNumberSort: string;
  strEmployee: ReactNode;
  strEmployeeName: string;
  strDepartment: ReactNode;
  dtLastWorkingDate: ReactNode;
  dtSettlementMonth: ReactNode;
  decNetAmount: ReactNode;
  decNetAmountSort: number;
  strSettlementStatus: ReactNode;
  strSettlementStatusSort: string;
  strExitType: ReactNode;
  dtAddedOn: ReactNode;
  dtLastModifiedOn: ReactNode;
};

export default function FNFSettlementListPage() {
  const objRouter = useRouter();
  const { blnLoading: blnRightsLoading, can, canView } = useFNFRights();
  const [lstRows, setLstRows] = useState<FNFSettlementRecord[]>([]);
  const [lstEmployeeOptions, setLstEmployeeOptions] = useState<FNFEmployeeOption[]>([]);
  const [blnLoading, setBlnLoading] = useState(false);
  // Search-first: the grid stays empty until the user clicks Search.
  // A search with no filter selected is not kept: the grid opens blank again (see listState.ts).
  useDropUnfilteredListState("fnf-settlements.searchApplied", dicEmptyFilters, ["fnf-settlements.searchDraft", "fnf-settlements.hasSearched"]);
  const [blnHasSearched, setBlnHasSearched] = usePersistedListState("fnf-settlements.hasSearched", false);
  const [blnEmployeeOptionsLoading, setBlnEmployeeOptionsLoading] = useState(true);
  const [strError, setStrError] = useState("");
  const [dicFilters, setDicFilters] = usePersistedListState("fnf-settlements.searchDraft", dicEmptyFilters);
  // Filters actually applied to the grid; set only when the user clicks Search.
  const [dicAppliedFilters, setDicAppliedFilters] = usePersistedListState("fnf-settlements.searchApplied", dicEmptyFilters);
  // Coming back from a settlement page: reload the grid with the restored filters once rights are known.
  const blnRestoreLoadDoneRef = useRef(false);
  const [lstVisibleOptionalColumns, setLstVisibleOptionalColumns] = useState<OptionalColumnKey[]>([]);
  const [dicMoreFiltersSnapshot, setDicMoreFiltersSnapshot] = useState<FNFFilters | null>(null);
  const [blnBulkOpen, setBlnBulkOpen] = useState(false);
  const blnCanView = canView() || can("edit");
  const blnCanCreate = can("add");
  const blnCanExport = can("export");
  const blnBusy = blnLoading || blnRightsLoading;
  const objSelectedEmployee = useMemo(() => lstEmployeeOptions.find((objEmployee) => objEmployee.strEmployeeCode === dicFilters.employee_code) || null, [lstEmployeeOptions, dicFilters.employee_code]);

  async function loadRows(dicQuery: FNFFilters = dicAppliedFilters) {
    if (!blnCanView) {
      setBlnLoading(false);
      return;
    }
    setBlnLoading(true);
    setStrError("");
    setBlnHasSearched(true);
    try {
      setLstRows(await fnfSettlementService.listSettlements({ status: dicQuery.status, employee_code: dicQuery.employee_code, department: dicQuery.department, settlement_month: dicQuery.settlement_month, lwd_from: dicQuery.lwd_from, lwd_to: dicQuery.lwd_to, payable_type: dicQuery.payable_type }));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to load FNF settlements.");
    } finally {
      setBlnLoading(false);
    }
  }

  function applySearch() {
    setDicAppliedFilters(dicFilters);
    void loadRows(dicFilters);
  }

  useEffect(() => {
    if (blnRestoreLoadDoneRef.current || blnRightsLoading) return;
    blnRestoreLoadDoneRef.current = true;
    if (blnHasSearched) {
      void loadRows(dicAppliedFilters);
    }
    // Runs once after rights load; later loads come from the Search button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnRightsLoading]);

  useEffect(() => {
    if (blnRightsLoading || !blnCanView) return;
    setBlnEmployeeOptionsLoading(true);
    fnfSettlementService.listEmployeeOptions()
      .then(setLstEmployeeOptions)
      .catch(() => setLstEmployeeOptions([]))
      .finally(() => setBlnEmployeeOptionsLoading(false));
  }, [blnRightsLoading, blnCanView]);

  const lstFiltered = useMemo(() => lstRows.filter((row) => {
    const strLwd = row.dtLastWorkingDate || "";
    return (!dicAppliedFilters.exit_type || row.strExitType.toLowerCase().includes(dicAppliedFilters.exit_type.toLowerCase()))
      && (!dicAppliedFilters.settlement_month || (row.dtSettlementMonth || row.dtSettlementDate || "").startsWith(dicAppliedFilters.settlement_month))
      && (!dicAppliedFilters.lwd_from || strLwd >= dicAppliedFilters.lwd_from)
      && (!dicAppliedFilters.lwd_to || strLwd <= dicAppliedFilters.lwd_to);
  }), [lstRows, dicAppliedFilters]);

  function openSettlement(strRecordUUID: string) {
    objRouter.push(`/payroll/fnf-settlements/${strRecordUUID}`);
  }

  const lstTableColumns = useMemo<CommonTableColumn<FNFSettlementGridRow>[]>(() => {
    const lstColumns: CommonTableColumn<FNFSettlementGridRow>[] = [
      { field: "strEmployee", headerName: "Employee Code", width: 140 },
      { field: "strEmployeeName", headerName: "Employee Name", width: 220 },
      { field: "strSettlementNumber", headerName: "Settlement #", width: 160, sortAccessor: (row) => row.strSettlementNumberSort },
      { field: "strDepartment", headerName: "Department", width: 160 },
      { field: "dtLastWorkingDate", headerName: "LWD", width: 130 },
      { field: "dtSettlementMonth", headerName: "Settlement Month", width: 150 },
      { field: "decNetAmount", headerName: "Net Amount", width: 140, align: "right", sortAccessor: (row) => row.decNetAmountSort },
      { field: "strSettlementStatus", headerName: "Status", width: 140, filterable: false, sortAccessor: (row) => row.strSettlementStatusSort },
    ];
    if (lstVisibleOptionalColumns.includes("exitType")) lstColumns.push({ field: "strExitType", headerName: "Exit Type", width: 140 });
    if (lstVisibleOptionalColumns.includes("addedOn")) lstColumns.push({ field: "dtAddedOn", headerName: "Created", width: 160 });
    if (lstVisibleOptionalColumns.includes("lastModifiedOn")) lstColumns.push({ field: "dtLastModifiedOn", headerName: "Updated", width: 160 });
    return lstColumns;
  }, [lstVisibleOptionalColumns]);

  const lstTableRows = useMemo<FNFSettlementGridRow[]>(() => lstFiltered.map((row) => {
    const strSettlementNumber = String(row.strSettlementNumber || row.intID);
    const decNetAmount = (row.decNetPayableAmount || 0) || -(row.decNetRecoverableAmount || 0);
    return {
      id: row.intID,
      strRecordUUID: row.strRecordUUID,
      strSettlementNumber: (
        <Link
          className="app-master-first-column-link"
          component="button"
          type="button"
          underline="none"
          data-controlid="payroll.fnf-settlements.row.number.link"
          data-row-key={String(row.intID)}
          onClick={(objEvent) => { objEvent.stopPropagation(); openSettlement(row.strRecordUUID); }}
        >
          {strSettlementNumber}
        </Link>
      ),
      strSettlementNumberSort: strSettlementNumber,
      strEmployee: row.strEmployeeCode || row.intEmployeeID,
      strEmployeeName: row.strEmployeeName || "-",
      strDepartment: row.strDepartmentName || "-",
      dtLastWorkingDate: row.dtLastWorkingDate || "-",
      dtSettlementMonth: row.dtSettlementMonth || "-",
      decNetAmount: formatCurrency(decNetAmount),
      decNetAmountSort: decNetAmount,
      strSettlementStatus: <FNFStatusBadge strStatus={row.strSettlementStatus} />,
      strSettlementStatusSort: row.strSettlementStatus,
      strExitType: row.strExitType || "-",
      dtAddedOn: row.dtAddedOn || "-",
      dtLastModifiedOn: row.dtLastModifiedOn || "-",
    };
  }), [lstFiltered, objRouter]);

  return (
    <Box className={styles.page} data-controlid="payroll.fnf-settlements.list.page">
      <MasterBreadcrumbs
        strSection="Employee Services"
        strTitle="Full & Final Settlement"
        lstNotices={[{ strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") }]}
      />
      <FNFModuleTabs strActive="settlements" />

      <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }}>
        <Box className={styles.compactSearchRow} aria-busy={blnBusy} onKeyDown={onSearchEnter(() => { if (!blnBusy) applySearch(); })}>
          <Autocomplete
            size="small"
            options={lstEmployeeOptions}
            value={objSelectedEmployee}
            loading={blnEmployeeOptionsLoading}
            disabled={blnBusy}
            getOptionLabel={(objOption) => objOption?.strLabel || ""}
            isOptionEqualToValue={(objOption, objValue) => objOption.strEmployeeCode === objValue.strEmployeeCode}
            onChange={(_, objValue) => setDicFilters((d) => ({ ...d, employee_code: objValue?.strEmployeeCode || "" }))}
            renderInput={(params) => <TextField {...params} className="app-mui-text-field" label="Employee" placeholder="Search employee name or code" inputProps={{ ...params.inputProps, "controlId": "payroll.fnf-settlements.employee-code.input" }} controlId="payroll.fnf-settlements.employee-code.input"
              InputProps={{ ...params.InputProps, startAdornment: (<><InputAdornment position="start"><SearchRoundedIcon sx={{ fontSize: 18, color: "#94a3b8" }} /></InputAdornment>{params.InputProps.startAdornment}</>) }} />}
          />
          <CommonSearchableSelect
            className="app-mui-text-field"
            size="small"
            fullWidth
            disabled={blnBusy}
            controlId="payroll.fnf-settlements.status.select"
            label="Status"
            value={dicFilters.status}
            options={lstStatuses.map((s) => ({ intID: s as string, strLabel: s }))}
            onChange={(strValue) => setDicFilters((d) => ({ ...d, status: strValue || "All" }))}
          />
          <TextField className="app-mui-text-field" size="small" type="month" label="Settlement Month" disabled={blnBusy} inputProps={{ "controlId": "payroll.fnf-settlements.month.input" }} InputLabelProps={{ shrink: true }} value={dicFilters.settlement_month} onChange={(e) => setDicFilters((d) => ({ ...d, settlement_month: e.target.value }))} controlId="payroll.fnf-settlements.month.input" />
          <MasterMoreFilters
            strControlPrefix="payroll.fnf-settlements"
            blnHasActiveFilters={dicFilters.department !== "" || dicFilters.payable_type !== "All" || dicFilters.exit_type !== "" || dicFilters.lwd_from !== "" || dicFilters.lwd_to !== ""}
            blnDisabled={blnBusy}
            onOpen={() => setDicMoreFiltersSnapshot(dicFilters)}
            onCancel={() => {
              if (dicMoreFiltersSnapshot) setDicFilters((d) => restoreMoreFilters(d, dicMoreFiltersSnapshot));
            }}
            onClearAll={() => setDicFilters((d) => restoreMoreFilters(d, dicEmptyFilters))}
            onApply={applySearch}
          >
            <TextField className="app-mui-text-field" fullWidth size="small" label="Department" disabled={blnBusy} inputProps={{ "controlId": "payroll.fnf-settlements.department.input" }} value={dicFilters.department} onChange={(e) => setDicFilters((d) => ({ ...d, department: e.target.value }))} controlId="payroll.fnf-settlements.department.input" />
            <TextField className="app-mui-text-field" fullWidth size="small" select label="Payable / Recoverable" disabled={blnBusy} value={dicFilters.payable_type} onChange={(e) => setDicFilters((d) => ({ ...d, payable_type: e.target.value }))} controlId="payroll.fnf-settlements.payable-type.select">{["All", "payable", "recoverable"].map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}</TextField>
            <TextField className="app-mui-text-field" fullWidth size="small" label="Exit Type" disabled={blnBusy} inputProps={{ "controlId": "payroll.fnf-settlements.exit-type.input" }} value={dicFilters.exit_type} onChange={(e) => setDicFilters((d) => ({ ...d, exit_type: e.target.value }))} controlId="payroll.fnf-settlements.exit-type.input" />
            <TextField className="app-mui-text-field" fullWidth size="small" type="date" label="LWD From" disabled={blnBusy} inputProps={{ "controlId": "payroll.fnf-settlements.lwd-from.input" }} InputLabelProps={{ shrink: true }} value={dicFilters.lwd_from} onChange={(e) => setDicFilters((d) => ({ ...d, lwd_from: e.target.value }))} controlId="payroll.fnf-settlements.lwd-from.input" />
            <TextField className="app-mui-text-field" fullWidth size="small" type="date" label="LWD To" disabled={blnBusy} inputProps={{ "controlId": "payroll.fnf-settlements.lwd-to.input" }} InputLabelProps={{ shrink: true }} value={dicFilters.lwd_to} onChange={(e) => setDicFilters((d) => ({ ...d, lwd_to: e.target.value }))} controlId="payroll.fnf-settlements.lwd-to.input" />
          </MasterMoreFilters>
          <Box className={styles.searchActions}>
            <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={applySearch} disabled={blnBusy} controlId="payroll.fnf-settlements.search.button">Search</Button>
          </Box>
          <Box className={styles.searchActions}>
            <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={() => { setDicFilters(dicEmptyFilters); setDicAppliedFilters(dicEmptyFilters); setLstRows([]); setBlnHasSearched(false); setStrError(""); }} disabled={blnBusy} controlId="payroll.fnf-settlements.clear.button">Clear</Button>
          </Box>
        </Box>
      </Box>

      <Box className={styles.tableCard} sx={{ position: "relative", p: "0 !important", borderRadius: "10px !important", boxShadow: "none" }}>
        {blnBusy ? (
          <MasterGridSkeleton strControlId="payroll.fnf-settlements.list.skeleton" intColumns={7} />
        ) : !blnCanView ? (
          <Box className={styles.emptyState} data-controlid="payroll.fnf-settlements.list.access-denied.state">
            <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>FNF settlement access is not available for your user group.</Typography>
            <Typography sx={{ mt: 1, color: "#64748b" }}>Contact your administrator if you need FNF settlement visibility.</Typography>
          </Box>
        ) : (
          <CommonTable toolbarNotice={<ListFiltersChangedNotice blnInline objDraft={dicFilters} objApplied={dicAppliedFilters} blnHasResult={blnHasSearched} strControlId="payroll.fnf-settlements.filters-changed.notice" />}
            columns={lstTableColumns}
            rows={lstTableRows}
            toolbarLeft={(
              <Box sx={{ display: "flex", gap: 1 }}>
                {blnCanCreate ? <Button className={styles.primaryButton} startIcon={<AddRoundedIcon />} onClick={() => objRouter.push("/payroll/fnf-settlements/new")} controlId="payroll.fnf-settlements.new.button">New Settlement</Button> : null}
                {blnCanCreate ? <Button variant="outlined" startIcon={<GroupAddRoundedIcon />} onClick={() => setBlnBulkOpen(true)} controlId="payroll.fnf-settlements.bulk-create.button">Bulk Create</Button> : null}
              </Box>
            )}
            toolbarAfterExport={(
              <MasterAddColumnsControl strControlPrefix="payroll.fnf-settlements.list" lstColumns={lstOptionalColumns} lstVisibleKeys={lstVisibleOptionalColumns} onChange={setLstVisibleOptionalColumns} />
            )}
            rowIdField="id"
            exportFileName="fnf_settlements"
            showExportOptions={blnCanExport}
            emptyMessage="No FNF settlements found."
            searchPromptMessage={blnHasSearched ? undefined : "Select filters and click Search to view settlements."}
            testIdPrefix="payroll.fnf-settlements.list"
            showPaginationSummary
            onRowClick={(row) => openSettlement(row.strRecordUUID)}
            minTableWidth={1050}
            hideRowClickHint
            getRowSx={() => dicMasterRowSx}
            sx={{ p: 0, boxShadow: "none", background: "transparent" }}
          />
        )}
      </Box>
      <FNFBulkCreateDialog blnOpen={blnBulkOpen} blnCanCalculate={can("calculate")} onClose={(blnChanged) => { setBlnBulkOpen(false); if (blnChanged && blnHasSearched) loadRows().catch(() => undefined); }} />
    </Box>
  );
}
