"use client";

import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  Box,
  Button,
  Menu,
  MenuItem,
  Pagination,
  Paper,
  Skeleton,
  SxProps,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
  Theme
} from "@mui/material";
import { ReactNode, isValidElement, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { usePathname } from "next/navigation";
import { usePersistedListState } from "@/Common/utils/listState";
import dicConstant from "@/constants/Constant.json";
import styles from "@/components/master/MasterScreen.module.css";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";

type CellAlign = "left" | "right" | "center";

const strBulkActionSelector = ["bulk-activate", "bulk-deactivate", "bulk-delete"]
  .flatMap((strAction) => [
    `& [data-controlid*=".${strAction}.button"]`,
    `& [data-control-id*=".${strAction}.button"]`,
    `& [controlid*=".${strAction}.button"]`,
    `& [data-testid*=".${strAction}.button"]`
  ])
  .join(", ");

export type DataGridColumn<T extends Record<string, ReactNode>> = {
  field: keyof T;
  headerName: ReactNode;
  align?: CellAlign;
  width?: number;
  sortable?: boolean;
  sortAccessor?: (row: T) => string | number;
  filterable?: boolean;
  exportable?: boolean;
  /** Plain text exported for this column when the cell is rich content (buttons, chips). */
  exportAccessor?: (row: T) => string;
  /** @deprecated Text wrapping is now the default behavior for all columns. */
  blnWrapText?: boolean;
};

export type CommonDataGridProps<T extends Record<string, ReactNode>> = {
  columns: DataGridColumn<T>[];
  rows: T[];
  toolbarLeft?: ReactNode;
  toolbarAfterExport?: ReactNode;
  /** Status notice shown at the end of the toolbar's left group, e.g. "Filters changed. Click Search to refresh." */
  toolbarNotice?: ReactNode;
  /** Optional content rendered immediately before the rows-per-page/pagination controls. */
  paginationLeftSlot?: ReactNode;
  footerContent?: ReactNode;
  hideToolbar?: boolean;
  minTableWidth?: number;
  fitColumnsToContent?: boolean;
  getRowSx?: (row: T) => SxProps<Theme> | undefined;
  onRowClick?: (row: T, event: MouseEvent<HTMLTableRowElement>) => void;
  onRowDoubleClick?: (row: T, event: MouseEvent<HTMLTableRowElement>) => void;
  rowIdField?: keyof T;
  defaultPageSize?: number;
  /** Column the grid opens sorted on (ascending). */
  defaultSortBy?: keyof T;
  pageSizeOptions?: number[];
  exportFileName?: string;
  exportButtonClassName?: string;
  showExportOptions?: boolean;
  /** Which entries the Export menu offers (default: both). */
  exportFormats?: Array<"excel" | "pdf">;
  showPaginationSummary?: boolean;
  emptyMessage?: string;
  /** Search-first screens: shown (with a search icon) instead of emptyMessage until the user has searched. */
  searchPromptMessage?: string;
  withPaper?: boolean;
  className?: string;
  sx?: SxProps<Theme>;
  testIdPrefix?: string;
  hideRowClickHint?: boolean;
  wrapColumnHeaders?: boolean;
  loading?: boolean;
  loadingHeaderSkeleton?: boolean;
  skeletonRowCount?: number;
  /**
   * Keep page, rows per page and sort when the user opens a row's edit page and comes back
   * (default true). Reset by any side-menu click. Turn off for grids inside dialogs.
   */
  persistState?: boolean;
};

// Renders a generic client-side data grid with filter, sort, pagination, and optional export.
export default function CommonDataGrid<T extends Record<string, ReactNode>>({
  columns,
  rows,
  toolbarLeft,
  toolbarAfterExport,
  toolbarNotice,
  paginationLeftSlot,
  footerContent,
  hideToolbar = false,
  minTableWidth = 980,
  fitColumnsToContent = false,
  getRowSx,
  onRowClick,
  onRowDoubleClick,
  rowIdField,
  // Every list and report opens on 50 rows per page.
  defaultPageSize = 50,
  defaultSortBy,
  pageSizeOptions = [10, 20, 50, 100],
  exportFileName = dicConstant.commonDataGrid.defaultExportFileName,
  exportButtonClassName,
  showExportOptions = false,
  exportFormats = ["excel", "pdf"],
  showPaginationSummary = false,
  emptyMessage = dicConstant.commonDataGrid.emptyMessage,
  searchPromptMessage,
  withPaper = true,
  className,
  sx,
  testIdPrefix = "common-data-grid",
  hideRowClickHint = false,
  wrapColumnHeaders = true,
  loading = false,
  loadingHeaderSkeleton = false,
  skeletonRowCount,
  persistState = true
}: CommonDataGridProps<T>) {
  const { t } = useModuleLabels("common_data_grid");
  /*
  Functional responsibility:
  - Render a reusable table with client-side filter, sort, pagination, and optional exports.
  
  Inputs:
  - columns/rows define table shape + data.
  - rowIdField controls stable row keys.
  - showExportOptions/exportFileName control export UI and file naming.
  
  Output:
  - Renders tabular UI (optionally wrapped in Paper) and export actions.
  
  Failure behavior:
  - If data is empty after filtering, renders emptyMessage row (no exception thrown).
  - If PDF popup is blocked, export handler safely returns without crashing.
  */
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);
  // Page / rows per page / sort survive an edit-page round trip (see src/Common/utils/listState.ts).
  // Keyed by route + testIdPrefix so each grid on each screen keeps its own state.
  const strPathname = usePathname() ?? "";
  const strGridStateKey = persistState ? `grid:${strPathname}:${testIdPrefix}` : null;
  const [sortByState, setSortBy] = usePersistedListState<string | null>(strGridStateKey && `${strGridStateKey}.sortBy`, defaultSortBy !== undefined ? String(defaultSortBy) : null);
  const sortBy = sortByState as keyof T | null;
  const [sortDirection, setSortDirection] = usePersistedListState<"asc" | "desc">(strGridStateKey && `${strGridStateKey}.sortDirection`, "asc");
  const [page, setPage] = usePersistedListState<number>(strGridStateKey && `${strGridStateKey}.page`, 0);
  const [rowsPerPage, setRowsPerPage] = usePersistedListState<number>(strGridStateKey && `${strGridStateKey}.rowsPerPage`, defaultPageSize);
  const strExportExcelLabel = t("export_excel", dicConstant.common.exportExcel);
  const strExportPdfLabel = t("export_pdf", dicConstant.common.exportPdf);
  const strRowsPerPageLabel = t("rows_per_page", dicConstant.common.rowsPerPage);
  const strPerPageLabel = t("per_page", "per Page");
  const strPaginationSeparator = t("pagination_separator", dicConstant.common.paginationSeparator);
  const strRowDoubleClickHint = t("row_double_click_tooltip", "Double-click on a row to open details");
  const strResolvedEmptyMessage = emptyMessage || t("empty_message", dicConstant.commonDataGrid.emptyMessage);
  const intSkeletonRowCount = skeletonRowCount ?? Math.min(Math.max(rowsPerPage, 1), 10);
  const orderedColumns = useMemo(() => {
    const getColumnPriority = (column: DataGridColumn<T>) => {
      const strField = String(column.field);
      if (strField === "select") {
        return 0;
      }
      if (strField === "action" || strField === "rowActions") {
        return 1;
      }
      return 2;
    };

    return columns
      .filter((column) => String(column.field) !== "select")
      .sort((objLeft, objRight) => getColumnPriority(objLeft) - getColumnPriority(objRight));
  }, [columns]);
  const intMinimumTableWidth = useMemo(
    () => orderedColumns.reduce((intTotal, column) => intTotal + (column.width ?? 160), 0),
    [orderedColumns]
  );

  const filteredAndSortedRows = useMemo(() => {
    /*
    Logical flow:
    Apply sorting on the selected sortable column.
    */
    if (!sortBy) {
      return rows;
    }

    const sorted = [...rows].sort((a, b) => {
      const sortColumn = orderedColumns.find((column) => column.field === sortBy);
      const aValue = sortColumn?.sortAccessor ? sortColumn.sortAccessor(a) : a[sortBy];
      const bValue = sortColumn?.sortAccessor ? sortColumn.sortAccessor(b) : b[sortBy];

      if (
        (typeof aValue !== "string" && typeof aValue !== "number") ||
        (typeof bValue !== "string" && typeof bValue !== "number")
      ) {
        return 0;
      }

      if (aValue < bValue) {
        return sortDirection === "asc" ? -1 : 1;
      }
      if (aValue > bValue) {
        return sortDirection === "asc" ? 1 : -1;
      }
      return 0;
    });

    return sorted;
  }, [orderedColumns, rows, sortBy, sortDirection]);

  const handleSort = (field: keyof T, sortable: boolean | undefined) => {
    if (sortable === false) {
      return;
    }
    if (sortBy === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortBy(String(field));
    setSortDirection("asc");
  };

  const findAvailableRowAction = (objRow: HTMLTableRowElement, strAction: "edit" | "view") => {
    const strSelector = [
      `[data-controlid$=".${strAction}.button"]`,
      `[data-control-id$=".${strAction}.button"]`,
      `[controlid$=".${strAction}.button"]`
    ].join(", ");

    return Array.from(objRow.querySelectorAll<HTMLElement>(strSelector)).find((objAction) => {
      const blnDisabled = objAction instanceof HTMLButtonElement && objAction.disabled;
      return !blnDisabled && objAction.getAttribute("aria-disabled") !== "true";
    });
  };

  const isInteractiveTarget = (objEvent: MouseEvent<HTMLTableRowElement>) => {
    const objTarget = objEvent.target as HTMLElement;
    return Boolean(objTarget.closest("button, input, a, label, select, textarea, [role='button'], [role='checkbox'], .MuiCheckbox-root, .MuiSwitch-root"));
  };

  const hasActiveTextSelection = () => {
    if (typeof window === "undefined") {
      return false;
    }

    const objSelection = window.getSelection();
    return Boolean(objSelection && !objSelection.isCollapsed && objSelection.toString().trim().length > 0);
  };

  const handleRowClick = (row: T, objEvent: MouseEvent<HTMLTableRowElement>) => {
    if (!isInteractiveTarget(objEvent) && !hasActiveTextSelection()) {
      onRowClick?.(row, objEvent);
    }
  };

  const handleRowDoubleClick = (row: T, objEvent: MouseEvent<HTMLTableRowElement>) => {
    if (isInteractiveTarget(objEvent) || hasActiveTextSelection()) {
      return;
    }

    const objRow = objEvent.currentTarget;
    const objPreferredAction = findAvailableRowAction(objRow, "edit") ?? findAvailableRowAction(objRow, "view");
    if (objPreferredAction) {
      objPreferredAction.click();
      return;
    }

    onRowDoubleClick?.(row, objEvent);
  };

  // Back to page 1 when the user changes sort or rows per page, but not on mount: a restored page
  // must survive the first render.
  const objPreviousPagingRef = useRef({ sortBy, sortDirection, rowsPerPage });
  useEffect(() => {
    const objPrevious = objPreviousPagingRef.current;
    if (objPrevious.sortBy === sortBy && objPrevious.sortDirection === sortDirection && objPrevious.rowsPerPage === rowsPerPage) {
      return;
    }
    objPreviousPagingRef.current = { sortBy, sortDirection, rowsPerPage };
    setPage(0);
  }, [sortBy, sortDirection, rowsPerPage, setPage]);

  const paginatedRows = useMemo(() => {
    /*
    Logical flow:
    Slice filtered/sorted rows for current page window.
    */
    const intStart = page * rowsPerPage;
    return filteredAndSortedRows.slice(intStart, intStart + rowsPerPage);
  }, [filteredAndSortedRows, page, rowsPerPage]);

  // A restored page can be past the end once the rows come back shorter (e.g. a row was deleted):
  // move to the last page instead of showing an empty one. Empty results are left alone so a page
  // restored before the data has loaded is not lost.
  useEffect(() => {
    if (filteredAndSortedRows.length === 0) {
      return;
    }
    const intLastPage = Math.max(0, Math.ceil(filteredAndSortedRows.length / rowsPerPage) - 1);
    if (page > intLastPage) {
      setPage(intLastPage);
    }
  }, [filteredAndSortedRows.length, page, rowsPerPage, setPage]);

  const exportColumns = orderedColumns.filter((column) => column.exportable !== false);

  const toText = (value: ReactNode): string => {
    if (value === null || value === undefined) {
      return "";
    }
    if (typeof value === "string" || typeof value === "number") {
      return String(value);
    }
    if (Array.isArray(value)) {
      return value.map((item) => toText(item)).join(" ");
    }
    if (isValidElement(value)) {
      const dicProps = value.props as { children?: ReactNode };
      return toText(dicProps.children);
    }
    return "";
  };

  const toCsvCell = (value: string) => `"${value.replace(/"/g, '""')}"`;

  const handleExportExcel = () => {
    /*
    Output:
    - Downloads a UTF-8 CSV file (Excel-friendly) containing exported columns + filtered/sorted rows.
    
    Failure behavior:
    - If browser blocks download, no throw from this module.
    */
    const strHeaders = exportColumns.map((column) => toCsvCell(toText(column.headerName))).join(",");
    const strBody = filteredAndSortedRows
      .map((row) => exportColumns.map((column) => toCsvCell(column.exportAccessor ? column.exportAccessor(row) : toText(row[column.field]))).join(","))
      .join("\n");
    const strCsvContent = `${strHeaders}\n${strBody}`;
    const blob = new Blob([`\uFEFF${strCsvContent}`], { type: "text/csv;charset=utf-8;" });
    const strUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = strUrl;
    link.download = `${exportFileName}.csv`;
    link.click();
    URL.revokeObjectURL(strUrl);
  };

  const handleExportPdf = () => {
    /*
    Output:
    - Opens print-friendly page for PDF save/print.
    
    Failure behavior:
    - If popup blocked (window.open returns null), exits gracefully.
    */
    const strHeaderHtml = exportColumns.map((column) => `<th>${toText(column.headerName)}</th>`).join("");
    const strRowHtml = filteredAndSortedRows
      .map((row) => `<tr>${exportColumns.map((column) => `<td>${column.exportAccessor ? column.exportAccessor(row) : toText(row[column.field])}</td>`).join("")}</tr>`)
      .join("");

    const dicPrintWindow = window.open("", "_blank", "width=1000,height=700");
    if (!dicPrintWindow) {
      return;
    }

    dicPrintWindow.document.write(`
      <html>
        <head>
          <title>${exportFileName}</title>
          <style>
            body { font-family: Inter, Arial, sans-serif; padding: 24px; color: #0f172a; }
            h2 { margin: 0 0 16px 0; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #e2e8f0; padding: 8px; text-align: left; font-size: 12px; }
            th { background: #f8fafc; }
          </style>
        </head>
        <body>
          <h2>${exportFileName}</h2>
          <table>
            <thead><tr>${strHeaderHtml}</tr></thead>
            <tbody>${strRowHtml}</tbody>
          </table>
        </body>
      </html>
    `);
    dicPrintWindow.document.close();
    dicPrintWindow.focus();
    dicPrintWindow.print();
  };

  const table = (
    <Stack
      spacing={0}
      sx={{
        minHeight: 0,
        height: "100%",
        [strBulkActionSelector]: { display: "none" }
      }}
    >
      {(!hideToolbar || showPaginationSummary) ? (
        <Stack
          direction={{ xs: "column", lg: "row" }}
          spacing={1.5}
          alignItems={{ lg: "center" }}
          justifyContent="space-between"
          sx={{ px: 1.75, py: 1.25 }}
        >
          <Stack direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ md: "center" }} sx={{ width: { xs: "100%", lg: "auto" } }}>
            {toolbarLeft ? <Box sx={{ display: "flex", alignItems: "center", minHeight: 40 }}>{toolbarLeft}</Box> : null}
            {!hideToolbar && showExportOptions ? (
              <>
                <Button data-controlid={`${testIdPrefix}.export.button`} className={exportButtonClassName ?? styles.secondaryButton}
                  startIcon={<DownloadRoundedIcon />} endIcon={<ExpandMoreRoundedIcon />}
                  aria-haspopup="menu" aria-expanded={Boolean(exportAnchor)}
                  aria-controls={exportAnchor ? `${testIdPrefix}-export-menu` : undefined}
                  onClick={(event) => setExportAnchor(event.currentTarget)}>
                  {t("export", "Export")}
                </Button>
                <Menu id={`${testIdPrefix}-export-menu`} anchorEl={exportAnchor} open={Boolean(exportAnchor)} onClose={() => setExportAnchor(null)}>
                  {exportFormats.includes("excel") ? <MenuItem data-controlid={`${testIdPrefix}.export-excel.button`} onClick={() => { setExportAnchor(null); handleExportExcel(); }}>{strExportExcelLabel}</MenuItem> : null}
                  {exportFormats.includes("pdf") ? <MenuItem data-controlid={`${testIdPrefix}.export-pdf.button`} onClick={() => { setExportAnchor(null); handleExportPdf(); }}>{strExportPdfLabel}</MenuItem> : null}
                </Menu>
              </>
            ) : null}
            {toolbarAfterExport ? <Box sx={{ display: "flex", alignItems: "center", minHeight: 40 }}>{toolbarAfterExport}</Box> : null}
            {!hideToolbar && !hideRowClickHint ? (
              <Stack
                direction="row"
                spacing={0.75}
                alignItems="center"
                sx={{ color: "text.secondary", minHeight: 40 }}
              >
                <InfoOutlinedIcon sx={{ fontSize: 18, flexShrink: 0 }} aria-hidden="true" />
                <Typography
                  variant="body2"
                  sx={{ fontSize: "13px", fontWeight: 400, color: "#64748b" }}
                >
                  {strRowDoubleClickHint}
                </Typography>
              </Stack>
            ) : null}
            {toolbarNotice ? <Box sx={{ display: "flex", alignItems: "center", minHeight: 40 }}>{toolbarNotice}</Box> : null}
          </Stack>
          {showPaginationSummary ? (
            <Stack
              direction="row"
              spacing={1.25}
              alignItems="center"
              justifyContent={{ xs: "flex-start", lg: "flex-end" }}
              sx={{ width: { xs: "100%", lg: "auto" }, flexWrap: "wrap" }}
            >
              {paginationLeftSlot ? (
                <Box sx={{ display: "flex", alignItems: "center", minHeight: 40 }}>{paginationLeftSlot}</Box>
              ) : null}
              <Box className={styles.paginationInfo} sx={{ flexWrap: "nowrap" }}>
                <TextField
                  data-controlid={`${testIdPrefix}.rows-per-page.select`}
                  className={styles.rowsPerPageSelect}
                  select
                  size="small"
                  label={strPerPageLabel}
                  InputLabelProps={{ shrink: true }}
                  inputProps={{ "aria-label": strRowsPerPageLabel }}
                  value={String(rowsPerPage)}
                  onChange={(event) => {
                    setRowsPerPage(parseInt(event.target.value, 10));
                    setPage(0);
                  }}
                  sx={{ width: 80, flexShrink: 0 }}
                >
                  {pageSizeOptions.map((intOption) => (
                    <MenuItem key={intOption} value={String(intOption)} data-controlid={`${testIdPrefix}.rows-per-page.${intOption}.option`}>
                      {intOption}
                    </MenuItem>
                  ))}
                </TextField>
                <Typography className={styles.paginationRange} sx={{ whiteSpace: "nowrap", flexShrink: 0 }}>
                  {filteredAndSortedRows.length === 0
                    ? `0 ${strPaginationSeparator} 0`
                    : `${page * rowsPerPage + 1}-${Math.min((page + 1) * rowsPerPage, filteredAndSortedRows.length)} ${strPaginationSeparator} ${filteredAndSortedRows.length}`}
                </Typography>
              </Box>
              <Pagination
                data-controlid={`${testIdPrefix}.pagination`}
                className={styles.paginationBar}
                count={Math.max(1, Math.ceil(filteredAndSortedRows.length / rowsPerPage))}
                page={filteredAndSortedRows.length === 0 ? 1 : page + 1}
                onChange={(_, intNextPage) => setPage(intNextPage - 1)}
                size="small"
                color="primary"
                shape="rounded"
                sx={{ "& .MuiPaginationItem-root": { border: "1px solid #e2e8f0", borderRadius: "5px" }, "& .Mui-selected": {  color: "#fff" } }}
              />
            </Stack>
          ) : null}
        </Stack>
      ) : null}

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowX: "auto",
          overflowY: "auto",

        }}
      >
        <Table
          data-controlid={`${testIdPrefix}.table`}
          size="small"
          stickyHeader
          sx={{
            borderCollapse: "separate",
            borderSpacing: 0,
            ...(fitColumnsToContent
              ? { width: "max-content", tableLayout: "auto" }
              : { minWidth: Math.max(intMinimumTableWidth, minTableWidth), width: "100%", tableLayout: "fixed" })
          }}
        >
          {!fitColumnsToContent && <colgroup>
            {orderedColumns.map((column) => (
              <col key={`col-${String(column.field)}`} style={column.width ? { width: `${column.width}px` } : undefined} />
            ))}
          </colgroup>}
          <TableHead data-controlid={`${testIdPrefix}.table.head`}>
            <TableRow data-controlid={`${testIdPrefix}.table.header-row`}>
              {orderedColumns.map((column) => {
                const strField = String(column.field);
                const strAlign = column.align ?? "left";
                const blnShowHeaderSkeleton = loading && loadingHeaderSkeleton;
                const strHeaderSkeletonWidth = column.width ? `${Math.min(Math.max(column.width * 0.58, 64), column.width - 24)}px` : "64%";
                return (
                  <TableCell
                    key={String(column.field)}
                    align={strAlign}
                    data-controlid={`${testIdPrefix}.header.${strField}.cell`}
                    sx={{
                      width: fitColumnsToContent ? undefined : column.width,
                      minWidth: fitColumnsToContent ? 56 : undefined,
                      bgcolor: "#edf3f9",
                      color: "#334155",
                      fontSize: 12,
                      fontWeight: 700,
                      borderBottom: "1px solid",
                      borderColor: "divider",
                      whiteSpace: wrapColumnHeaders ? "normal" : "nowrap",
                      overflowWrap: wrapColumnHeaders ? "anywhere" : "normal",
                      verticalAlign: "middle",
                      px: fitColumnsToContent ? 1 : 2,
                      py: 1,
                      "& .MuiTableSortLabel-root": {
                        fontWeight: 700,
                        maxWidth: "100%",
                        whiteSpace: wrapColumnHeaders ? "normal" : "nowrap"
                      },
                      "& .MuiTableSortLabel-icon": {
                        flexShrink: 0
                      }
                    }}
                  >
                    {blnShowHeaderSkeleton ? (
                      <Box sx={{ display: "flex", justifyContent: strAlign === "right" ? "flex-end" : strAlign === "center" ? "center" : "flex-start", width: "100%" }}>
                        <Skeleton
                          variant="text"
                          width={strHeaderSkeletonWidth}
                          height={18}
                          data-controlid={`${testIdPrefix}.header.${strField}.skeleton`}
                        />
                      </Box>
                    ) : column.sortable === false ? (
                      <Box sx={{ display: "inline-flex", alignItems: "center", justifyContent: strAlign === "center" ? "center" : "flex-start", width: "100%" }}>
                        {column.headerName}
                      </Box>
                    ) : (
                      <TableSortLabel
                        data-controlid={`${testIdPrefix}.header.${strField}.sort.button`}
                        active={sortBy === column.field}
                        direction={sortBy === column.field ? sortDirection : "asc"}
                        onClick={() => handleSort(column.field, column.sortable)}
                        hideSortIcon
                      >
                        {column.headerName}
                      </TableSortLabel>
                    )}
                  </TableCell>
                );
              })}
            </TableRow>
          </TableHead>
          <TableBody data-controlid={`${testIdPrefix}.table.body`} aria-busy={loading || undefined}>
            {loading ? (
              Array.from({ length: intSkeletonRowCount }).map((_, intRow) => (
                <TableRow
                  key={`skeleton-${intRow}`}
                  data-controlid={`${testIdPrefix}.table.skeleton-row`}
                  sx={{
                    height: 40,
                    "& td": {
                      borderBottom: "1px solid",
                      borderColor: "#edf1f6",
                      verticalAlign: "middle"
                    }
                  }}
                >
                  {orderedColumns.map((column, intColumn) => {
                    const strField = String(column.field);
                    const blnIsActionColumn = strField === "action" || strField === "rowActions";
                    const strAlign = column.align ?? "left";
                    const strSkeletonWidth = blnIsActionColumn ? "68px" : `${46 + ((intRow + intColumn) % 3) * 14}%`;
                    return (
                      <TableCell
                        key={`skeleton-${intRow}-${strField}`}
                        align={strAlign}
                        data-controlid={`${testIdPrefix}.table.skeleton.${strField}.cell`}
                        sx={{ px: 2, py: 0.75 }}
                      >
                        <Box sx={{ display: "flex", justifyContent: strAlign === "right" ? "flex-end" : strAlign === "center" ? "center" : "flex-start" }}>
                          <Skeleton variant={blnIsActionColumn ? "rounded" : "text"} width={strSkeletonWidth} height={blnIsActionColumn ? 24 : 20} />
                        </Box>
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))
            ) : filteredAndSortedRows.length === 0 ? (
              <TableRow data-controlid={`${testIdPrefix}.table.empty-row`}>
                <TableCell
                  data-controlid={`${testIdPrefix}.table.empty-state`}
                  colSpan={orderedColumns.length}
                  align="center"
                  sx={{ py: searchPromptMessage ? 7 : 4, color: "#697586", textDecoration: "none !important" }}
                >
                  {searchPromptMessage ? (
                    <Box data-controlid={`${testIdPrefix}.table.search-prompt`} sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                      <SearchRoundedIcon sx={{ fontSize: 40, color: "#94a3b8" }} />
                      <Typography sx={{ fontWeight: 600, color: "#334155", fontSize: "0.95rem" }}>{searchPromptMessage}</Typography>
                    </Box>
                  ) : strResolvedEmptyMessage}
                </TableCell>
              </TableRow>
            ) : (
              paginatedRows.map((row, index) => {
                const strRowKey = rowIdField ? String(row[rowIdField]) : `${page}-${index}`;
                return (
                  <TableRow
                    key={strRowKey}
                    data-controlid={`${testIdPrefix}.row`}
                    data-row-key={strRowKey}
                    hover
                    onClick={onRowClick ? (objEvent) => handleRowClick(row, objEvent) : undefined}
                    onDoubleClick={onRowClick ? undefined : (objEvent) => handleRowDoubleClick(row, objEvent)}
                    sx={[
                      {
                        height: 40,
                        "&:hover": {
                          cursor: "pointer"
                        },
                        "& td": {
                          borderBottom: "1px solid",
                          borderColor: "#edf1f6",
                          verticalAlign: "middle"
                        },
                        "& td:first-of-type .MuiLink-root": {
                          color: "inherit",
                          textDecoration: "none"
                        },
                        "&:hover td:first-of-type .MuiLink-root": {
                          color: "#0066df",
                          textDecoration: "none"
                        }
                      },
                      getRowSx?.(row) ?? {}
                    ] as SxProps<Theme>}
                  >
                    {orderedColumns.map((column) => {
                      const strField = String(column.field);
                      const blnIsActionColumn = strField === "action" || strField === "rowActions";
                      const strAlign = column.align ?? "left";
                      return (
                        <TableCell
                          key={`${String(column.field)}-${index}`}
                          align={strAlign}
                          data-controlid={`${testIdPrefix}.row.${strField}.cell`}
                          data-row-key={strRowKey}
                          sx={{
                            whiteSpace: "normal",
                            overflowWrap: "anywhere",
                            px: fitColumnsToContent ? 1 : 2,
                            py: 0.75,
                            fontSize: 13,
                            color: "#334155",
                            ...(blnIsActionColumn ? {
                              overflowWrap: "normal",
                              whiteSpace: "nowrap",
                              "& .MuiIconButton-root": {
                                flexShrink: 0
                              },
                              "& .MuiSvgIcon-root": {
                                display: "block"
                              }
                            } : {})
                          }}
                        >
                          {blnIsActionColumn ? (
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: strAlign === "right" ? "flex-end" : strAlign === "center" ? "center" : "flex-start", width: "100%" }}>
                              {row[column.field]}
                            </Box>
                          ) : fitColumnsToContent ? (
                            <Box sx={{ maxWidth: 240 }}>{row[column.field]}</Box>
                          ) : row[column.field]}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        {footerContent ? (
          <Box sx={{ position: "sticky", bottom: 0, bgcolor: "background.paper", zIndex: 2 }}>
            {footerContent}
          </Box>
        ) : null}
      </Box>

    </Stack>
  );

  if (!withPaper) {
    return table;
  }

  return (
    <Paper className={className} sx={{ p: 0, border: "1px solid #e8eef5", borderRadius: "8px", boxShadow: "none", display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden", ...sx }}>
      {table}
    </Paper>
  );
}
