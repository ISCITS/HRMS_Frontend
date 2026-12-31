"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Accordion, AccordionDetails, AccordionSummary, Box, Button, Checkbox,
  Divider, FormControlLabel, IconButton, InputAdornment, Menu, MenuItem, Pagination,
  Popover, Portal, Table, TableBody, TableCell, TableFooter, TableHead, TableRow,
  TableSortLabel, TextField, Tooltip, Typography,
} from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import ViewColumnOutlinedIcon from "@mui/icons-material/ViewColumnOutlined";
import FullscreenRoundedIcon from "@mui/icons-material/FullscreenRounded";
import FullscreenExitRoundedIcon from "@mui/icons-material/FullscreenExitRounded";
import RadioButtonUncheckedRoundedIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import RemoveCircleRoundedIcon from "@mui/icons-material/RemoveCircleRounded";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import FiltersChangedIndicator from "./FiltersChangedIndicator";
import { usePathname } from "next/navigation";
import { loadReportHiddenColumns, saveReportHiddenColumns } from "../utils/reportColumnPrefs";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import { DottedLoader } from "@/components/shared/BlockingLoader";
import tableStyles from "./ReportTable.module.css";

const identityKeys = ["strEmployeeName", "strEmployeeCode"];
const buttonClass = "app-btn app-btn-outline";
export const registerViewerZIndex = 1800; // App Shell navigation is layered up to 1702.
const optionPanelSx = {
  border: "1px solid var(--app-button-secondary-border)",
  borderRadius: "var(--app-button-radius)",
  boxShadow: "var(--app-shadow-soft)",
  background: "var(--app-surface-color)",
};
const columnCheckboxProps = {
  icon: <RadioButtonUncheckedRoundedIcon />,
  checkedIcon: <CheckCircleRoundedIcon />,
  indeterminateIcon: <RemoveCircleRoundedIcon />,
  sx: { p: 0.75, color: "var(--app-button-secondary-border)", "&.Mui-checked, &.MuiCheckbox-indeterminate": { color: "var(--app-primary-color)" } },
};

export type RegisterViewerColumn<Row> = {
  strKey: string;
  strLabel: string;
  headerContent?: ReactNode;
  strGroup: string;
  intScreenWidth: number;
  strAlign?: "left" | "right" | "center";
  fnCell: (row: Row, index: number) => ReactNode;
  fnSort?: (row: Row) => unknown;
  objTotal?: ReactNode;
};

export function registerColumnsFor<Row extends Record<string, ReactNode>>() {
  return (
    strGroup: string,
    strKey: Extract<keyof Row, string>,
    strLabel: string,
    intScreenWidth: number,
    options?: Pick<RegisterViewerColumn<Row>, "strAlign" | "fnSort" | "objTotal">,
  ): RegisterViewerColumn<Row> => ({
    strGroup,
    strKey,
    strLabel,
    intScreenWidth,
    fnCell: (row) => row[strKey],
    fnSort: (row) => row[strKey],
    ...options,
  });
}

/** What the screen shows at export time: visible columns in screen order (grouped) and rows in screen sort order. */
export type RegisterExportView<Row> = { lstColumnKeys: string[]; lstRows: Row[] };
type RegisterExport<Row> = { label: string; run: (objView: RegisterExportView<Row>) => void | Promise<void>; controlId?: string };

type Props<Row> = {
  title: string;
  columns: RegisterViewerColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string | number;
  onRowClick?: (row: Row) => void;
  groups: string[];
  loading: boolean;
  loadingIndicator?: ReactNode;
  hasSearched: boolean;
  error: string;
  periodLabel?: string;
  renderBeforeColumns?: (exitFullscreen: () => void) => ReactNode;
  toolbarContent?: ReactNode;
  notice?: ReactNode;
  exports: RegisterExport<Row>[];
  exportsDisabled?: boolean;
  pageSizes: number[];
  pageResetKey: unknown;
  searchPrompt: string;
  emptyMessage?: string;
  totalLabel?: string;
  showTotals?: boolean;
  onRetry?: () => void;
  controlPrefix?: string;
  /** The filters on screen differ from the ones this report was generated with: rows are marked out of date. */
  filtersChanged?: boolean;
  /** Leading columns pinned on the left (in this order) and always shown; default Employee Name, Employee Code. */
  frozenKeys?: string[];
  /** Columns that start hidden; the user can turn them on from the Columns picker. */
  defaultHiddenKeys?: string[];
  /** Temporarily close the full-screen presentation while a parent view covers the register. */
  suspendFullscreen?: boolean;
  /** Rows that need attention are shown on a warning background. */
  highlightRow?: (row: Row) => boolean;
};

export default function RegisterViewer<Row>(props: Props<Row>) {
  const { groups } = props;
  const frozenKeys = props.frozenKeys ?? identityKeys;
  const [fullscreenRequested, setFullscreen] = useState(false);
  const fullscreen = fullscreenRequested && !props.suspendFullscreen;
  const tableViewport = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const [measuredWidths, setMeasuredWidths] = useState<Record<string, number>>({});
  const horizontalScrollbar = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const restoreFullscreenFocus = useRef(false);
  const fullscreenButton = useCallback((button: HTMLButtonElement | null) => {
    if (button && restoreFullscreenFocus.current) {
      button.focus({ preventScroll: true });
      restoreFullscreenFocus.current = false;
    }
  }, []);
  const [pagination, setPagination] = useState({ key: props.pageResetKey, page: 1 });
  // Every list and report opens on 50 rows per page (when the screen offers it).
  const [pageSize, setPageSize] = useState(props.pageSizes.includes(50) ? 50 : props.pageSizes[0]);
  const [hidden, setHidden] = useState<string[]>(props.defaultHiddenKeys ?? []);
  // 8.4: remember this user's column choice for this report (page + register) across visits/logins.
  const strPathname = usePathname();
  const strColumnPrefKey = `${strPathname}|${props.controlPrefix ?? props.title}`;
  useEffect(() => {
    const lstSaved = loadReportHiddenColumns(strColumnPrefKey);
    if (lstSaved) setHidden(lstSaved);
  }, [strColumnPrefKey]);
  const [draftHidden, setDraftHidden] = useState<string[]>([]);
  const [columnSearch, setColumnSearch] = useState("");
  const [columnAnchor, setColumnAnchor] = useState<HTMLElement | null>(null);
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [sort, setSort] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);

  function setPage(page: number) {
    setPagination({ key: props.pageResetKey, page });
  }

  function changeFullscreen(next: boolean) {
    restoreFullscreenFocus.current = true;
    setFullscreen(next);
  }

  useEffect(() => {
    if (!fullscreen || columnAnchor || exportAnchor) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) changeFullscreen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [fullscreen, columnAnchor, exportAnchor]);

  const columns = useMemo(() => {
    const available = props.columns.filter((column) => !hidden.includes(column.strKey) || frozenKeys.includes(column.strKey));
    return groups.flatMap((group) => {
      const members = available.filter((column) => column.strGroup === group);
      return group === "Employee Information" ? [
        ...frozenKeys.flatMap((key) => members.filter((column) => column.strKey === key)),
        ...members.filter((column) => !frozenKeys.includes(column.strKey)),
      ] : members;
    });
  }, [props.columns, hidden, groups, frozenKeys]);
  const sortedRows = useMemo(() => {
    const rows = [...props.rows];
    const column = props.columns.find((item) => item.strKey === sort?.key);
    if (!column?.fnSort || !sort) return rows;
    const sortValue = column.fnSort;
    return rows.sort((left, right) => {
      const a = sortValue(left);
      const b = sortValue(right);
      const order = typeof a === "number" && typeof b === "number" ? a - b
        : String(a ?? "").localeCompare(String(b ?? ""), "en", { numeric: true });
      return sort.direction === "asc" ? order : -order;
    });
  }, [props.rows, props.columns, sort]);
  const pageCount = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = pagination.key === props.pageResetKey ? Math.min(pagination.page, pageCount) : 1;
  const start = (safePage - 1) * pageSize;
  const ready = props.hasSearched && !props.loading && !props.error && sortedRows.length > 0;
  // Pinned columns sit side by side from the left edge; the last one carries the boundary line.
  const frozenColumns = columns.filter((column) => frozenKeys.includes(column.strKey));
  const columnWidth = (column: RegisterViewerColumn<Row>) => measuredWidths[column.strKey] ?? 0;
  const groupBoundaries = new Set(columns.filter((column, index) => {
    const nextColumn = columns[index + 1];
    return nextColumn && nextColumn.strGroup !== column.strGroup;
  }).map((column) => column.strKey));
  const frozenStyle = (column: RegisterViewerColumn<Row>) => {
    const index = frozenColumns.findIndex((item) => item.strKey === column.strKey);
    return index < 0 ? {} : { left: frozenColumns.slice(0, index).reduce((sum, item) => sum + columnWidth(item), 0) };
  };
  const cellClass = (column: RegisterViewerColumn<Row>) => [
    frozenKeys.includes(column.strKey) ? tableStyles.frozenCell : "",
    column.strKey === frozenColumns[frozenColumns.length - 1]?.strKey ? tableStyles.frozenBoundary : "",
    groupBoundaries.has(column.strKey) ? tableStyles.groupBoundary : "",
  ].filter(Boolean).join(" ");
  const tableWidth = Math.ceil(columns.reduce((sum, column) => sum + columnWidth(column), 0));
  const frozenWidth = frozenColumns.reduce((sum, column) => sum + columnWidth(column), 0);
  const scrollbarOffset = Math.min(frozenWidth, viewportWidth);
  const showHorizontalScrollbar = tableWidth > viewportWidth && scrollbarOffset < viewportWidth;

  useEffect(() => {
    const headingRow = tableRef.current?.tHead?.rows[1];
    if (!headingRow) return;
    const cells = Array.from(headingRow.cells);
    // Use the browser's column widths for the pinned cells and synchronized scrollbar.
    const measure = () => setMeasuredWidths(Object.fromEntries(columns.map((column, index) =>
      [column.strKey, cells[index].getBoundingClientRect().width],
    )));
    const observer = new ResizeObserver(measure);
    cells.forEach((cell) => observer.observe(cell));
    measure();
    return () => observer.disconnect();
  }, [columns, fullscreen]);

  useEffect(() => {
    const viewport = tableViewport.current;
    if (!viewport) return;
    const measure = () => setViewportWidth(viewport.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    measure();
    return () => observer.disconnect();
  }, [fullscreen]);

  useEffect(() => {
    if (horizontalScrollbar.current && tableViewport.current) {
      horizontalScrollbar.current.scrollLeft = tableViewport.current.scrollLeft;
    }
  }, [fullscreen, tableWidth, viewportWidth]);
  const isLocked = (key: string) => frozenKeys.includes(key);
  function toggleColumns(keys: string[], hide: boolean) {
    const editable = keys.filter((key) => !isLocked(key));
    setDraftHidden((previous) => hide ? [...new Set([...previous, ...editable])] : previous.filter((key) => !editable.includes(key)));
  }

  const content = (
    <Box className="app-master-table-panel" sx={{ "&&": { flex: "1 1 0", minHeight: 0, display: "flex", flexDirection: "column", ...(fullscreen ? { position: "fixed", inset: 0, zIndex: registerViewerZIndex, borderRadius: 0, bgcolor: "background.paper" } : {}) } }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, p: 1.5, ...(fullscreen ? { px: 2 } : {}), flexShrink: 0, borderBottom: 1, borderColor: "divider" }}>
        {/* Full screen only: the heading sits on the same line as the toolbar. */}
        {fullscreen && <>
          <Box sx={{ minWidth: 0, maxWidth: 360, mr: 0.5 }}>
            <Typography component="h1" fontWeight={700} noWrap>{props.title}</Typography>
            {props.periodLabel && <Typography variant="body2" color="text.secondary" noWrap>{props.periodLabel}</Typography>}
          </Box>
          <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
        </>}
        {props.exports.length > 0 && <Button className={buttonClass} startIcon={<DownloadRoundedIcon />} endIcon={<ExpandMoreRoundedIcon />} disabled={!ready || exporting || props.exportsDisabled} onClick={(event) => setExportAnchor(event.currentTarget)} aria-haspopup="menu">{exporting ? "Exporting…" : "Export"}</Button>}
        {props.renderBeforeColumns?.(() => setFullscreen(false))}
        <Button className={buttonClass} startIcon={<ViewColumnOutlinedIcon />} onClick={(event) => { setDraftHidden(hidden); setColumnSearch(""); setColumnAnchor(event.currentTarget); }} aria-haspopup="dialog">Columns</Button>
        {props.toolbarContent && <><Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />{props.toolbarContent}</>}
        {props.filtersChanged && ready && <FiltersChangedIndicator strControlId={props.controlPrefix && `${props.controlPrefix}.filters-changed`} />}
        <Box sx={{ ml: "auto", display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
          <TextField
            select
            size="small"
            className="app-mui-text-field"
            label="Per page"
            value={pageSize}
            onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}
            SelectProps={fullscreen ? { MenuProps: { sx: { zIndex: registerViewerZIndex + 1 } } } : undefined}
            sx={{ width: 95 }}
          >
            {props.pageSizes.map((size) => <MenuItem key={size} value={size}>{size}</MenuItem>)}
          </TextField>
          <Typography variant="body2" color="text.secondary" aria-live="polite">{ready ? `${start + 1}–${Math.min(start + pageSize, sortedRows.length)} of ${sortedRows.length}` : "0 records"}</Typography>
          <Pagination size="small" page={safePage} count={pageCount} onChange={(_, value) => setPage(value)} disabled={!ready} siblingCount={0} boundaryCount={0} />
          <Tooltip title={fullscreen ? "Exit full screen (Esc)" : "Full screen"}>
            <IconButton ref={fullscreenButton} aria-label={fullscreen ? "Exit full screen" : "Full screen"} onClick={() => changeFullscreen(!fullscreen)} color="primary">
              {fullscreen ? <FullscreenExitRoundedIcon /> : <FullscreenRoundedIcon />}
            </IconButton>
          </Tooltip>
        </Box>
      </Box>
      {props.notice}
      {exportError && <Typography role="alert" color="error" sx={{ px: 2 }}>{exportError}</Typography>}
      <Box ref={tableViewport}
        sx={{ flex: 1, minHeight: 0, overflowX: showHorizontalScrollbar ? "hidden" : "auto", overflowY: "auto" }}
        tabIndex={0} role="region" aria-label={`${props.title} data`} aria-busy={props.loading}
        onScroll={(event) => {
          if (horizontalScrollbar.current) horizontalScrollbar.current.scrollLeft = event.currentTarget.scrollLeft;
        }}
      >
        <Table
          ref={tableRef}
          data-controlid={props.controlPrefix && `${props.controlPrefix}.table`}
          className={`${tableStyles.reportTable} ${tableStyles.columnDividers}`}
          size="small"
          sx={{
            width: "100%",
            ...(props.filtersChanged && ready ? { opacity: 0.55, transition: "opacity 120ms ease" } : {}),
          }}
        >
          <TableHead>
            <TableRow>
              {groups.filter((group) => columns.some((column) => column.strGroup === group)).map((group) => {
                const members = columns.filter((column) => column.strGroup === group);
                const frozenCount = members.findIndex((column) => !frozenKeys.includes(column.strKey));
                const frozenSpan = group === "Employee Information" ? (frozenCount === -1 ? members.length : frozenCount) : 0;
                const scrollingSpan = members.length - frozenSpan;
                return (
                  <Fragment key={group}>
                    {frozenSpan > 0 && <TableCell scope="colgroup" colSpan={frozenSpan} align="center" className={`${tableStyles.groupHeading} ${tableStyles.frozenGroupHeading}`}>{group}</TableCell>}
                    {scrollingSpan > 0 && <TableCell scope="colgroup" colSpan={scrollingSpan} align="center" className={tableStyles.groupHeading}>{frozenSpan === 0 ? group : null}</TableCell>}
                  </Fragment>
                );
              })}
            </TableRow>
            <TableRow>{columns.map((column) => <TableCell key={column.strKey} align={column.strAlign ?? "left"} className={`${tableStyles.columnHeading} ${cellClass(column)}`} sx={frozenStyle(column)}>{!column.fnSort ? column.headerContent ?? column.strLabel : <TableSortLabel active={sort?.key === column.strKey} direction={sort?.key === column.strKey ? sort.direction : "asc"} onClick={() => { setSort({ key: column.strKey, direction: sort?.key === column.strKey && sort.direction === "asc" ? "desc" : "asc" }); setPage(1); }}>{column.strLabel}</TableSortLabel>}</TableCell>)}</TableRow>
          </TableHead>
          <TableBody>
            {ready && sortedRows.slice(start, start + pageSize).map((row, index) => (
              <TableRow
                key={props.rowKey(row)}
                hover
                className={props.highlightRow?.(row) ? tableStyles.highlightedRow : undefined}
                onClick={props.onRowClick && (() => props.onRowClick?.(row))}
                sx={props.onRowClick ? { cursor: "pointer" } : undefined}
              >
                {columns.map((column) => {
                  const value = column.fnCell(row, start + index);
                  return (
                    <TableCell key={column.strKey} align={column.strAlign ?? "left"} className={`${cellClass(column)} ${value === "Not yet computed" ? tableStyles.pendingCell : ""}`} sx={frozenStyle(column)}>
                      <div className={tableStyles.cellContent}>{value}</div>
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
          {ready && props.showTotals !== false && <TableFooter><TableRow>{columns.map((column, index) => <TableCell key={column.strKey} align={column.strAlign ?? "left"} className={cellClass(column)} sx={frozenStyle(column)}>{index === 0 ? props.totalLabel ?? "Grand Total" : column.objTotal}</TableCell>)}</TableRow></TableFooter>}
        </Table>
        {!ready && <Box role="status" sx={{ position: "sticky", left: 0, py: 8, px: 3, textAlign: "center" }}>
          {props.loading ? (props.loadingIndicator ?? <DottedLoader intSize={32} sx={{ mx: "auto" }} />) : props.error ? <ErrorOutlineRoundedIcon sx={{ fontSize: 40, color: "text.secondary" }} /> : <DescriptionOutlinedIcon sx={{ fontSize: 40, color: "text.secondary" }} />}
          <Typography fontWeight={700} sx={{ mt: 2 }}>{props.loading ? "Generating report…" : props.error ? "Unable to generate report" : props.hasSearched ? "No records found" : "Ready to generate report"}</Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>{props.loading ? "Retrieving records for the selected criteria." : props.error ? "Your selected filters have been retained. Please try again." : props.hasSearched ? props.emptyMessage ?? "Adjust the filters and click Generate again." : props.searchPrompt}</Typography>
          {props.error && <Button onClick={props.onRetry} sx={{ mt: 2 }}>Try again</Button>}
        </Box>}
      </Box>
      {showHorizontalScrollbar && (
        <Box ref={horizontalScrollbar} tabIndex={0} role="region" aria-label={`${props.title} horizontal scroll`}
          sx={{ ml: `${scrollbarOffset}px`, width: `${viewportWidth - scrollbarOffset}px`, overflowX: "auto", flexShrink: 0 }}
          onScroll={(event) => {
            if (tableViewport.current) tableViewport.current.scrollLeft = event.currentTarget.scrollLeft;
          }}
        >
          <Box sx={{ width: tableWidth - scrollbarOffset, height: "1px" }} />
        </Box>
      )}
      <Menu
        anchorEl={exportAnchor}
        open={Boolean(exportAnchor)}
        onClose={() => setExportAnchor(null)}
        sx={{ zIndex: registerViewerZIndex + 1 }}
        PaperProps={{ className: tableStyles.exportOptions, sx: { mt: 0.5, minWidth: exportAnchor?.offsetWidth } }}
        MenuListProps={{ sx: { py: 0.5 } }}
      >
        {props.exports.map(({ label, run, controlId }) => (
          <MenuItem key={label} data-controlid={controlId} onClick={async () => {
            setExportAnchor(null);
            setExporting(true);
            setExportError("");
            try {
              await run({ lstColumnKeys: columns.map((column) => column.strKey), lstRows: sortedRows });
            } catch {
              setExportError("Unable to export the report. Please try again.");
            } finally {
              setExporting(false);
            }
          }}>{label}</MenuItem>
        ))}
      </Menu>
      <Popover open={Boolean(columnAnchor)} anchorEl={columnAnchor} onClose={() => setColumnAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "left" }} sx={{ zIndex: registerViewerZIndex + 1 }} PaperProps={{ sx: { ...optionPanelSx, mt: 0.5, width: 400, maxWidth: "calc(100vw - 24px)", maxHeight: "80dvh", display: "flex", flexDirection: "column" } }}>
        <Box sx={{ p: 2 }}><Typography fontWeight={700}>Columns <Typography component="span" variant="body2" color="text.secondary">{props.columns.filter((column) => !draftHidden.includes(column.strKey)).length} of {props.columns.length} visible</Typography></Typography><TextField className="app-mui-text-field app-mui-text-field--rounded" size="small" fullWidth placeholder="Search columns" inputProps={{ "aria-label": "Search columns" }} value={columnSearch} onChange={(event) => setColumnSearch(event.target.value)} sx={{ mt: 1.5 }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon /></InputAdornment> }} /></Box>
        <Box sx={{ overflowY: "auto", minHeight: 0 }}>{groups.map((group) => {
          const members = props.columns.filter((column) => column.strGroup === group);
          const filtered = members.filter((column) => column.strLabel.toLowerCase().includes(columnSearch.toLowerCase()));
          if (!filtered.length) return null;
          const editable = members.filter((column) => !isLocked(column.strKey));
          const selected = members.filter((column) => !draftHidden.includes(column.strKey)).length;
          const selectedEditable = editable.filter((column) => !draftHidden.includes(column.strKey)).length;
          return <Accordion key={group} defaultExpanded disableGutters elevation={0} sx={{ borderTop: "1px solid var(--app-grid-border-color)", borderRadius: "0 !important", "&:before": { display: "none" } }}>
            <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />} sx={{ px: 1.5, minHeight: 48, "& .MuiAccordionSummary-content": { my: 0.5, minWidth: 0 } }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, width: "100%", minWidth: 0 }}>
                <Checkbox {...columnCheckboxProps} disabled={!editable.length} checked={selectedEditable === editable.length} indeterminate={selectedEditable > 0 && selectedEditable < editable.length} onClick={(event) => event.stopPropagation()} onFocus={(event) => event.stopPropagation()} onChange={(event) => toggleColumns(editable.map((column) => column.strKey), !event.target.checked)} inputProps={{ "aria-label": `Select ${group} columns` }} />
                <Typography fontWeight={600} sx={{ flex: 1 }}>{group}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mr: 1 }}>{selected}/{members.length}</Typography>
              </Box>
            </AccordionSummary>
            <AccordionDetails sx={{ pt: 0, pb: 1, pl: 4.5, pr: 2 }}>
              {filtered.map((column) => <Box key={column.strKey} sx={{ display: "flex", alignItems: "center", minHeight: 38, gap: 1 }}>
                <FormControlLabel sx={{ flex: 1, minWidth: 0, m: 0, gap: 1, "& .MuiFormControlLabel-label": { fontSize: 14 } }} control={<Checkbox {...columnCheckboxProps} checked={!draftHidden.includes(column.strKey)} disabled={isLocked(column.strKey)} onChange={(event) => toggleColumns([column.strKey], !event.target.checked)} />} label={column.strLabel} />
                {isLocked(column.strKey) && <LockOutlinedIcon sx={{ fontSize: 16, flexShrink: 0 }} color="action" />}
              </Box>)}
            </AccordionDetails>
          </Accordion>;
        })}</Box>
        <Divider /><Box sx={{ p: 1.5, display: "flex", gap: 1 }}><Button sx={{ color: "var(--app-primary-color)", "&:hover": { bgcolor: "var(--app-primary-soft)" } }} onClick={() => setDraftHidden([])}>Show all</Button><Button className={buttonClass} onClick={() => setDraftHidden([])}>Reset</Button><Button className={buttonClass} sx={{ ml: "auto" }} onClick={() => setColumnAnchor(null)}>Cancel</Button><Button className="app-btn app-btn-primary" variant="contained" onClick={() => { setHidden(draftHidden); saveReportHiddenColumns(strColumnPrefKey, draftHidden); setColumnAnchor(null); }}>Apply</Button></Box>
      </Popover>
    </Box>
  );
  // Viewer state stays in this component when its content moves into the fullscreen portal.
  return <Portal disablePortal={!fullscreen}>{content}</Portal>;
}
