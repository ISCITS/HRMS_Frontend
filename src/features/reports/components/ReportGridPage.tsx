"use client";

import { ReportBreadcrumbs } from "./ReportsHubBreadcrumb";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Autocomplete, Box, Button, MenuItem, TextField } from "@mui/material";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import type { CommonTableColumn } from "@/Common/components/CommonTable";
import PageNotices, { type PageNoticeInput } from "@/Common/components/PageNotices";
import { ReportMoreFilters } from "@/features/reports/components/ReportFilterUi";
import masterStyles from "@/components/master/MasterScreen.module.css";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import payrollStyles from "@/features/payroll/components/PayrollScreen.module.css";
import CheckboxMultiSelectFilter from "./CheckboxMultiSelectFilter";
import RegisterViewer, { type RegisterExportView, type RegisterViewerColumn } from "./RegisterViewer";
import { useReportFiltersChanged } from "@/features/reports/hooks/useReportFiltersChanged";

export type ReportDisplayRow = Record<string, ReactNode>;
export type ReportGridColumn<Row extends ReportDisplayRow> = CommonTableColumn<Row> & {
  field: Extract<keyof Row, string>;
  headerName: string;
  group: string;
};

export function toRegisterViewerColumns<Row extends ReportDisplayRow>(columns: ReportGridColumn<Row>[]): RegisterViewerColumn<Row>[] {
  return columns.map((column) => ({
    strKey: column.field,
    strLabel: column.headerName,
    strGroup: column.group,
    intScreenWidth: column.width ?? 140,
    strAlign: column.align,
    fnCell: (row) => row[column.field],
    fnSort: column.sortable === false ? undefined : column.sortAccessor ?? ((row) => row[column.field]),
  }));
}

export type ReportSelectOption = { strValue: string; strLabel: string };
export type ReportFilterOption = ReportSelectOption;

export type ReportFilterField = {
  strKey: string;
  strLabel: string;
  strType: "text" | "select" | "month" | "date" | "multiselect";
  lstOptions?: ReportSelectOption[];
  intWidth?: number;
  // Async lookup source for a multiselect filter (loaded once on mount).
  fnLoadOptions?: () => Promise<ReportSelectOption[]>;
};

export type ReportGridPageProps = {
  strTitle: string;
  strInfo?: string;
  lstColumns: ReportGridColumn<ReportDisplayRow>[];
  lstFilters: ReportFilterField[];
  dicDefaultFilters?: Record<string, string>;
  /** Load straight away with dicDefaultFilters (e.g. opened from a deep link). Default: wait for Search. */
  blnAutoLoad?: boolean;
  fnLoad: (dicFilters: Record<string, string>) => Promise<ReportDisplayRow[]>;
  strRowIdField: string;
  strCsvFileName: string;
  lstRightsHints: string[];
  strEmptyMessage?: string;
  blnAlignSearchActionsBottomRight?: boolean;
  blnEqualSearchFilterWidths?: boolean;
  blnUseMasterStyle?: boolean;
  /** Opt-in TDS-style layout: show only the first N filters inline and put the rest behind a "More filters" popover. */
  intInlineFilterCount?: number;
  /** Column keys hidden on open; all columns stay available in the Columns picker. */
  lstDefaultHiddenColumns?: string[];
  /** Excel only: title lines written above the column headers (company, report name, period, ...). Each entry is one row; extra cells go in later columns. */
  fnExcelPreamble?: () => { strText: string; strExtra?: string; blnTitle?: boolean }[];
  /** Excel only: add a leading "SL" serial-number column and filter buttons on the header row. */
  blnExcelSerialColumn?: boolean;
};

type ExcelLayout = Pick<ReportGridPageProps, "fnExcelPreamble" | "blnExcelSerialColumn">;

const lstRowsPerPageOptions = [10, 20, 50];

function csvTimestamp() {
  const objNow = new Date();
  const fnPad = (intValue: number) => String(intValue).padStart(2, "0");
  return `${objNow.getFullYear()}${fnPad(objNow.getMonth() + 1)}${fnPad(objNow.getDate())}_${fnPad(objNow.getHours())}${fnPad(objNow.getMinutes())}${fnPad(objNow.getSeconds())}`;
}

/** Export follows the screen: only visible columns, in screen order, rows in the screen's sort order. */
async function downloadExcel(strFileName: string, lstColumns: CommonTableColumn<ReportDisplayRow>[], objView: RegisterExportView<ReportDisplayRow>, objLayout: ExcelLayout = {}) {
  const dicByField = new Map(lstColumns.map((objColumn) => [String(objColumn.field), objColumn]));
  const lstExportColumns = objView.lstColumnKeys
    .map((strKey) => dicByField.get(strKey))
    .filter((objColumn): objColumn is CommonTableColumn<ReportDisplayRow> => Boolean(objColumn && objColumn.field && objColumn.exportable !== false));
  const lstRows = objView.lstRows;
  const { Workbook } = await import("exceljs");
  const objWorkbook = new Workbook();
  const objSheet = objWorkbook.addWorksheet("Report");
  const blnSerial = Boolean(objLayout.blnExcelSerialColumn);
  const lstWidths = lstExportColumns.map((objColumn) => Math.max(12, Math.round((objColumn.width ?? 120) / 7)));
  objSheet.columns = (blnSerial ? [6, ...lstWidths] : lstWidths).map((intWidth) => ({ width: intWidth }));
  const lstPreamble = objLayout.fnExcelPreamble?.() ?? [];
  lstPreamble.forEach((objLine) => {
    const objLineRow = objSheet.addRow([]);
    objLineRow.getCell(1).value = objLine.strText;
    if (objLine.strExtra) objLineRow.getCell(5).value = objLine.strExtra;
    objLineRow.font = { bold: true, size: objLine.blnTitle ? 16 : 11 };
  });
  const lstHeaderCells = lstExportColumns.map((objColumn) => String(objColumn.headerName ?? ""));
  const objHeaderRow = objSheet.addRow(blnSerial ? ["SL", ...lstHeaderCells] : lstHeaderCells);
  objHeaderRow.font = { bold: true };
  objHeaderRow.alignment = { vertical: "middle", wrapText: true };
  objHeaderRow.eachCell((objCell) => { objCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: lstPreamble.length ? "FF9DC3E6" : "FFE8F0FB" } }; });
  lstRows.forEach((dicRow, intIndex) => {
    const lstCells = lstExportColumns.map((objColumn) => {
      const strText = csvCellText(dicRow[objColumn.field as string]);
      // Right-aligned columns are numeric: write real numbers (drop the en-IN thousands separators).
      if (objColumn.align === "right") {
        const strNumber = strText.replace(/,/g, "");
        if (/^-?\d+(\.\d+)?$/.test(strNumber)) return Number(strNumber);
      }
      return strText;
    });
    objSheet.addRow(blnSerial ? [intIndex + 1, ...lstCells] : lstCells);
  });
  const intHeaderRowNumber = lstPreamble.length + 1;
  if (blnSerial) objSheet.autoFilter = { from: { row: intHeaderRowNumber, column: 1 }, to: { row: intHeaderRowNumber, column: lstExportColumns.length + 1 } };
  objSheet.views = [{ state: "frozen", ySplit: intHeaderRowNumber }];
  const objBuffer = await objWorkbook.xlsx.writeBuffer();
  const objBlob = new Blob([objBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const strUrl = URL.createObjectURL(objBlob);
  const objLink = document.createElement("a");
  objLink.href = strUrl;
  objLink.download = strFileName;
  objLink.click();
  URL.revokeObjectURL(strUrl);
}

// Report cells may hold a React element (e.g. a coloured span for negative balances); unwrap the
// primitive text so the CSV holds the value, not "[object Object]".
function csvCellText(objValue: ReactNode): string {
  if (objValue === null || objValue === undefined || typeof objValue === "boolean") return "";
  if (typeof objValue === "object" && "props" in objValue) {
    return csvCellText((objValue as { props?: { children?: ReactNode } }).props?.children);
  }
  return String(objValue);
}

function ReportMultiSelect(objProps: {
  strLabel: string;
  strValue: string;
  lstStaticOptions?: ReportSelectOption[];
  fnLoadOptions?: () => Promise<ReportSelectOption[]>;
  fnOnChange: (strCsv: string) => void;
  strControlId: string;
}) {
  const [lstOptions, setLstOptions] = useState<ReportSelectOption[]>(objProps.lstStaticOptions ?? []);
  const [blnLoading, setBlnLoading] = useState(false);
  const [strError, setStrError] = useState("");

  useEffect(() => {
    if (!objProps.fnLoadOptions) return;
    let blnActive = true;
    setBlnLoading(true);
    setStrError("");
    objProps.fnLoadOptions()
      .then((lstResult) => { if (blnActive) setLstOptions(lstResult); })
      .catch(() => { if (blnActive) setStrError("Unable to load options."); })
      .finally(() => { if (blnActive) setBlnLoading(false); });
    return () => { blnActive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <CheckboxMultiSelectFilter
      strLabel={objProps.strLabel}
      strValue={objProps.strValue}
      lstOptions={objProps.fnLoadOptions ? lstOptions : objProps.lstStaticOptions ?? []}
      fnOnChange={objProps.fnOnChange}
      blnDisabled={blnLoading}
      blnError={Boolean(strError)}
      strHelperText={blnLoading ? "Loading options..." : strError || undefined}
      strControlId={objProps.strControlId}
    />
  );
}

function withoutBlankValues(dicValues: Record<string, string>) {
  return Object.fromEntries(Object.entries(dicValues).filter(([, strValue]) => String(strValue ?? "").trim() !== ""));
}

export default function ReportGridPage(objProps: ReportGridPageProps) {
  const { fnLoad } = objProps;
  const { blnLoading: blnRightsLoading, canDoAny, canViewAny } = useModuleActionAccess(objProps.lstRightsHints);
  const blnCanView = canViewAny() || canDoAny("view") || canDoAny("list");
  const styles = objProps.blnUseMasterStyle ? masterStyles : payrollStyles;

  const [dicFilters, setDicFilters] = useState<Record<string, string>>(objProps.dicDefaultFilters ?? {});
  const [lstRows, setLstRows] = useState<ReportDisplayRow[]>([]);
  const [blnLoading, setBlnLoading] = useState(false);
  const [blnHasLoaded, setBlnHasLoaded] = useState(false);
  const [strError, setStrError] = useState("");
  const [dicMoreDraft, setDicMoreDraft] = useState<Record<string, string>>({});
  const intRequestSeqRef = useRef(0);
  const appliedFilters = useRef<Record<string, string>>({});
  const [dicLastSearch, setDicLastSearch] = useState<Record<string, string>>({});

  const loadRows = useCallback(async (dicAppliedFilters: Record<string, string>) => {
    const intSeq = ++intRequestSeqRef.current;
    appliedFilters.current = dicAppliedFilters;
    setDicLastSearch(dicAppliedFilters);
    setBlnLoading(true);
    setStrError("");
    try {
      const lstResult = await fnLoad(dicAppliedFilters);
      if (intSeq !== intRequestSeqRef.current) return; // a newer request superseded this one
      setLstRows(lstResult);
      setBlnHasLoaded(true);
    } catch (objError) {
      if (intSeq !== intRequestSeqRef.current) return;
      setStrError(objError instanceof Error ? objError.message : "Unable to load this report.");
      setLstRows([]);
    } finally {
      if (intSeq === intRequestSeqRef.current) setBlnLoading(false);
    }
  }, [fnLoad]);

  // Search-first: nothing loads on open; the user picks at least one filter and clicks Search.
  const [blnShowCriteriaHint, setBlnShowCriteriaHint] = useState(false);

  function hasCriteria(dicValues: Record<string, string>) {
    return objProps.lstFilters.some((objFilter) => String(dicValues[objFilter.strKey] ?? "").trim() !== "");
  }

  function searchRows(dicValues: Record<string, string>) {
    if (!hasCriteria(dicValues)) {
      setBlnShowCriteriaHint(true);
      return;
    }
    setBlnShowCriteriaHint(false);
    loadRows(dicValues).catch(() => undefined);
  }

  useEffect(() => {
    if (!blnCanView || !objProps.blnAutoLoad) return;
    loadRows(objProps.dicDefaultFilters ?? {}).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blnCanView]);

  function setFilterValue(strKey: string, strValue: string) {
    setDicFilters((dicPrevious) => ({ ...dicPrevious, [strKey]: strValue }));
  }

  function clearFilters() {
    intRequestSeqRef.current += 1; // drop any request still in flight
    setDicFilters(objProps.dicDefaultFilters ?? {});
    setDicMoreDraft({});
    setLstRows([]);
    setBlnHasLoaded(false);
    setBlnLoading(false);
    setBlnShowCriteriaHint(false);
    setStrError("");
  }

  const lstColumns = toRegisterViewerColumns(objProps.lstColumns);
  const lstColumnGroups = [...new Set(lstColumns.map((column) => column.strGroup))];
  const strControlPrefix = `reports.${objProps.strCsvFileName}`;

  const blnPageLoading = blnRightsLoading || blnLoading;
  // Filters edited after the report was generated (blank values ignored): grid marked out of date.
  const blnFiltersChanged = useReportFiltersChanged(withoutBlankValues(dicFilters), withoutBlankValues(dicLastSearch), blnHasLoaded && !blnLoading);

  const intInlineCount = objProps.intInlineFilterCount ?? objProps.lstFilters.length;
  const lstInlineFilters = objProps.lstFilters.slice(0, intInlineCount);
  const lstMoreFilters = objProps.lstFilters.slice(intInlineCount);
  const blnCompactLayout = objProps.intInlineFilterCount !== undefined;

  function applyMoreFilters() {
    const dicNext = { ...dicFilters, ...dicMoreDraft };
    setDicFilters(dicNext);
    searchRows(dicNext);
  }

  function renderFilterControl(objFilter: ReportFilterField, dicValues: Record<string, string>, fnSetValue: (strKey: string, strValue: string) => void) {
    return objFilter.strType === "multiselect" ? (
        <ReportMultiSelect
          strLabel={objFilter.strLabel}
          strValue={dicValues[objFilter.strKey] ?? ""}
          lstStaticOptions={objFilter.lstOptions}
          fnLoadOptions={objFilter.fnLoadOptions}
          fnOnChange={(strCsv) => fnSetValue(objFilter.strKey, strCsv)}
          strControlId={`reports.${objProps.strCsvFileName}.${objFilter.strKey}.multiselect`}
        />
      ) : objFilter.strType === "select" ? (
        <Autocomplete
          size="small"
          options={objFilter.lstOptions ?? []}
          value={(objFilter.lstOptions ?? []).find((objOption) => objOption.strValue === (dicValues[objFilter.strKey] ?? "")) ?? null}
          getOptionLabel={(objOption) => objOption.strLabel}
          isOptionEqualToValue={(objA, objB) => objA.strValue === objB.strValue}
          onChange={(_objEvent, objSelected) => fnSetValue(objFilter.strKey, objSelected?.strValue ?? "")}
          fullWidth
          renderInput={(objParams) => (
            <TextField
              {...objParams}
              className="app-mui-text-field"
              label={objFilter.strLabel}
              placeholder={`Search ${objFilter.strLabel}...`}
              InputLabelProps={{ shrink: true }}
              inputProps={{ ...objParams.inputProps, "data-controlid": `reports.${objProps.strCsvFileName}.${objFilter.strKey}.select` }}
              InputProps={{
                ...objParams.InputProps,
                startAdornment: (
                  <>
                    <SearchRoundedIcon fontSize="small" sx={{ color: "action.active", ml: 0.5, mr: -0.5 }} />
                    {objParams.InputProps.startAdornment}
                  </>
                ),
              }}
            />
          )}
        />
      ) : (
        <TextField
          className="app-mui-text-field"
          size="small"
          type={objFilter.strType === "month" ? "month" : objFilter.strType === "date" ? "date" : "text"}
          label={objFilter.strLabel}
          value={dicValues[objFilter.strKey] ?? ""}
          onChange={(objEvent) => fnSetValue(objFilter.strKey, objEvent.target.value)}
          placeholder={objFilter.strLabel}
          fullWidth
          InputLabelProps={objFilter.strType === "text" ? undefined : { shrink: true }}
          data-controlid={`reports.${objProps.strCsvFileName}.${objFilter.strKey}.input`}
          sx={{
            "& .MuiOutlinedInput-root": { boxSizing: "border-box", height: "36px !important", minHeight: "36px !important" },
            "& .MuiOutlinedInput-input": { boxSizing: "border-box", height: "19px", paddingBottom: "7.5px !important", paddingTop: "7.5px !important" },
          }}
        />
    );
  }

  const lstPageNotices: PageNoticeInput[] = [
    !blnRightsLoading && !blnCanView && !strError ? { strKey: "rights", strSeverity: "warning", objMessage: "This report is not available for your user group." } : null,
    blnShowCriteriaHint ? { strKey: "criteria", strSeverity: "warning", objMessage: "Select at least one filter, then click Generate.", fnDismiss: () => setBlnShowCriteriaHint(false) } : null,
    { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
  ];

  return (
    <Box className={styles.page}>
      <ReportBreadcrumbs className="app-breadcrumbs" sx={{ ml: "3px" }}>
        <PageNotices strControlId={`reports.${objProps.strCsvFileName}.notices`} lstNotices={lstPageNotices} />
      </ReportBreadcrumbs>

      <Box className={styles.controlsCard} sx={objProps.blnUseMasterStyle || blnCompactLayout ? { p: "12px !important", borderRadius: "10px !important", boxShadow: "none" } : undefined}>
        <Box
          className={objProps.blnUseMasterStyle ? styles.searchRow : styles.reportSearchPanelRow}
          sx={objProps.blnUseMasterStyle ? {
            alignItems: "center",
            gridTemplateColumns: {
              xs: "1fr",
              md: objProps.blnEqualSearchFilterWidths
                ? `repeat(${objProps.lstFilters.length}, minmax(0, 1fr)) auto auto !important`
                : "minmax(150px, 0.7fr) minmax(220px, 1fr) minmax(180px, 0.85fr) minmax(180px, 0.85fr) auto auto",
            },
            "& .MuiButton-root": { alignSelf: "center" },
          } : blnCompactLayout ? { py: "0 !important" } : undefined}
        >
          {lstInlineFilters.map((objFilter) => (
            <Box
              className={objProps.blnUseMasterStyle ? undefined : styles.reportSearchField}
              key={objFilter.strKey}
              sx={objFilter.intWidth ? { flexBasis: objFilter.intWidth, minWidth: objFilter.intWidth } : undefined}
            >
              {renderFilterControl(objFilter, dicFilters, setFilterValue)}
            </Box>
          ))}
          <Box className={`${styles.searchActions} ${objProps.blnAlignSearchActionsBottomRight ? styles.reportBottomRightActions : ""}`}>
            {lstMoreFilters.length > 0 ? (
              <ReportMoreFilters
                strControlPrefix={`reports.${objProps.strCsvFileName}`}
                intActiveCount={lstMoreFilters.filter((objFilter) => Boolean(dicFilters[objFilter.strKey])).length}
                blnDisabled={blnPageLoading}
                onOpen={() => setDicMoreDraft(Object.fromEntries(lstMoreFilters.map((objFilter) => [objFilter.strKey, dicFilters[objFilter.strKey] ?? ""])))}
                onApply={applyMoreFilters}
                onClearAll={() => setDicMoreDraft(Object.fromEntries(lstMoreFilters.map((objFilter) => [objFilter.strKey, ""])))}
              >
                {lstMoreFilters.map((objFilter) => (
                  <Box key={objFilter.strKey}>{renderFilterControl(objFilter, dicMoreDraft, (strKey, strValue) => setDicMoreDraft((dicPrevious) => ({ ...dicPrevious, [strKey]: strValue })))}</Box>
                ))}
              </ReportMoreFilters>
            ) : null}
            <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={() => searchRows(dicFilters)} disabled={blnPageLoading} data-controlid={`reports.${objProps.strCsvFileName}.search.button`}>Generate</Button>
            <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={clearFilters} disabled={blnPageLoading} data-controlid={`reports.${objProps.strCsvFileName}.clear.button`}>Clear</Button>
          </Box>
        </Box>
      </Box>

      <Box sx={{ display: "flex", flexDirection: "column", flex: "1 0 260px" }}>
        <RegisterViewer
          title={objProps.strTitle}
          columns={lstColumns}
          rows={lstRows}
          groups={lstColumnGroups}
          rowKey={(row) => String(row[objProps.strRowIdField])}
          loading={blnPageLoading}
          hasSearched={blnHasLoaded}
          error={strError}
          exports={canDoAny("export") ? [{
            label: "Excel (.xlsx)",
            controlId: `${strControlPrefix}.export.button`,
            run: (objView: RegisterExportView<ReportDisplayRow>) => downloadExcel(`${objProps.strCsvFileName}_${csvTimestamp()}.xlsx`, objProps.lstColumns, objView, objProps),
          }] : []}
          pageSizes={lstRowsPerPageOptions}
          pageResetKey={lstRows}
          searchPrompt="Select filters and click Generate to view records."
          emptyMessage={objProps.strEmptyMessage ?? "No records found for the current filters."}
          onRetry={() => void loadRows(appliedFilters.current)}
          controlPrefix={strControlPrefix}
          defaultHiddenKeys={objProps.lstDefaultHiddenColumns}
          showTotals={false}
          filtersChanged={blnFiltersChanged}
        />
      </Box>
    </Box>
  );
}
