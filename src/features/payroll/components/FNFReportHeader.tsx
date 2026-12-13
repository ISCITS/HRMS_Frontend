"use client";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Autocomplete, Box, Button, TextField } from "@mui/material";
import type { ReactNode } from "react";

import type { FNFPayslipEmployeeOption } from "@/features/payroll/types";
import PageNotices, { type PageNoticeInput } from "@/Common/components/PageNotices";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { ReportMoreFilters } from "@/features/reports/components/ReportFilterUi";
import { ReportBreadcrumbs } from "@/features/reports/components/ReportsHubBreadcrumb";

/** Employee picker of the F&F reports: the report Employee filter look (search icon, "All employees"). */
export function FNFEmployeeFilter({ lstEmployees, objValue, fnOnChange, strControlId }: {
  lstEmployees: FNFPayslipEmployeeOption[];
  objValue: FNFPayslipEmployeeOption | null;
  fnOnChange: (intEmployeeID: number) => void;
  strControlId: string;
}) {
  return (
    <Autocomplete
      size="small"
      options={lstEmployees}
      value={objValue}
      getOptionLabel={(objOption) => objOption?.strLabel || ""}
      isOptionEqualToValue={(objOption, objSelected) => objOption.intEmployeeID === objSelected.intEmployeeID}
      onChange={(_, objSelected) => fnOnChange(objSelected?.intEmployeeID || 0)}
      renderInput={(objParams) => (
        <TextField
          {...objParams}
          className="app-mui-text-field"
          label="Employee"
          placeholder="Search by employee code or name"
          InputLabelProps={{ shrink: true }}
          inputProps={{ ...objParams.inputProps, "data-controlid": strControlId }}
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
  );
}

type MoreFilters = {
  intActiveCount: number;
  onOpen: () => void;
  onApply: () => void;
  onClearAll: () => void;
  children: ReactNode;
};

/**
 * Header of the F&F reports (Reports Hub > FNF), laid out like the other report screens (TDS Register):
 * breadcrumb with Back, then one filter card with the main filters inline and
 * More filters / Search / Clear / notices on the right. children render inside the card (totals, bulk bar).
 */
export default function FNFReportHeader({
  strControlPrefix,
  lstFilters,
  objMoreFilters,
  fnSearch,
  fnClear,
  blnDisabled = false,
  objExtraActions,
  lstNotices,
  children,
}: {
  strControlPrefix: string;
  lstFilters: ReactNode[];
  objMoreFilters?: MoreFilters;
  fnSearch: () => void;
  fnClear: () => void;
  blnDisabled?: boolean;
  objExtraActions?: ReactNode;
  lstNotices: PageNoticeInput[];
  children?: ReactNode;
}) {
  return (
    <>
      <ReportBreadcrumbs sx={{ flexShrink: 0 }} />
      <Box className={styles.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none", flexShrink: 0 }}>
        <Box
          className={styles.reportSearchPanelRow}
          sx={{
            "&&": { display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", lg: `repeat(${lstFilters.length}, minmax(0, 1fr)) auto` }, gap: 1 },
            "&& > div": { minWidth: 0 },
          }}
        >
          {lstFilters.map((objFilter, intIndex) => <Box key={intIndex} className={styles.reportSearchField}>{objFilter}</Box>)}
          <Box className={styles.searchActions} sx={{ gridColumn: { xs: "1 / -1", lg: "auto" }, ml: "auto", flexWrap: "wrap" }}>
            {objMoreFilters ? (
              <ReportMoreFilters
                strControlPrefix={strControlPrefix}
                intActiveCount={objMoreFilters.intActiveCount}
                blnDisabled={blnDisabled}
                onOpen={objMoreFilters.onOpen}
                onApply={objMoreFilters.onApply}
                onClearAll={objMoreFilters.onClearAll}
              >
                {objMoreFilters.children}
              </ReportMoreFilters>
            ) : null}
            <Button className={styles.primaryButton} startIcon={<SearchRoundedIcon />} onClick={fnSearch} disabled={blnDisabled} controlId={`${strControlPrefix}.search.button`}>Generate</Button>
            <Button className={styles.secondaryButton} startIcon={<ClearRoundedIcon />} onClick={fnClear} disabled={blnDisabled} controlId={`${strControlPrefix}.clear.button`}>Clear</Button>
            {objExtraActions}
            <PageNotices strControlId={`${strControlPrefix}.notices`} lstNotices={lstNotices} />
          </Box>
        </Box>
        {children}
      </Box>
    </>
  );
}
