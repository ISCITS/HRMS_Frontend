"use client";

import { useMemo } from "react";
import { FormControlLabel, Switch } from "@mui/material";

import type { SalaryRegisterRow } from "@/features/reports/services/salaryRegisterReportService";
import { SALARY_REGISTER_FROZEN_KEYS, type SalaryRegisterColumn, sortSalaryRegisterRows } from "@/features/reports/utils/salaryRegisterExcel";
import { reportColumnGroup, reportColumnTotal, reportCellValue } from "@/features/reports/utils/salaryRegisterViewer";
import RegisterViewer, { type RegisterExportView, type RegisterViewerColumn } from "./RegisterViewer";

const groups = ["Employee Information", "Attendance", "Earnings", "Deductions", "Summary"];

type Props = {
  columns: SalaryRegisterColumn[];
  rows: SalaryRegisterRow[];
  loading: boolean;
  hasSearched: boolean;
  error: string;
  canExport: boolean;
  periodLabel: string;
  showArrears: boolean;
  onArrearsChange: (value: boolean) => void;
  /** Gets the screen's current view so the Excel matches it (columns shown, their order, row order). */
  onExport: (objView: RegisterExportView<SalaryRegisterRow>) => Promise<void>;
  /** The same rows in the client's fixed sheet layout (independent of the visible columns). */
  onExportClientFormat: () => Promise<void>;
  /** The same rows as the client's per-company register (heading block, employee details, grand total). */
  onExportCompanyFormat: () => Promise<void>;
  onRetry: () => void;
  /** Filters edited after the register was generated: marked out of date until Search. */
  filtersChanged?: boolean;
};

export default function SalaryRegisterViewer(props: Props) {
  const rows = useMemo(() => sortSalaryRegisterRows(props.rows), [props.rows]);
  const columns = useMemo(() => props.columns.map((column): RegisterViewerColumn<SalaryRegisterRow> => ({
    strKey: column.strKey,
    strLabel: column.strLabel,
    strGroup: reportColumnGroup(column),
    intScreenWidth: column.intScreenWidth,
    strAlign: column.strKind === "amount" ? "right" : "left",
    fnCell: (row, index) => reportCellValue(column, row, index),
    fnSort: column.strKind === "serial" ? undefined : column.strKind === "date" ? (row) => row.dtDateOfJoining : (row) => column.fnExcel(row, 0),
    objTotal: reportColumnTotal(column, props.rows),
  })), [props.columns, props.rows]);

  return (
    <RegisterViewer
      title="Salary Register"
      columns={columns}
      rows={rows}
      rowKey={(row) => row.intEmployeeID}
      groups={groups}
      loading={props.loading}
      hasSearched={props.hasSearched}
      error={props.error}
      periodLabel={props.periodLabel}
      exports={props.canExport ? [
        { label: "Excel (.xlsx)", run: props.onExport },
        { label: "Preformatted 1 (.xlsx)", run: props.onExportClientFormat, controlId: "reports.salary-register.export.client-format" },
        { label: "Preformatted 2 (.xlsx)", run: props.onExportCompanyFormat, controlId: "reports.salary-register.export.company-format" },
      ] : []}
      pageSizes={[20, 50, 100]}
      pageResetKey={props.rows}
      searchPrompt="Select the required filters above and click Generate to view the Salary Register."
      onRetry={props.onRetry}
      filtersChanged={props.filtersChanged}
      frozenKeys={SALARY_REGISTER_FROZEN_KEYS}
      toolbarContent={
        <FormControlLabel
          control={<Switch size="small" checked={props.showArrears} onChange={(event) => props.onArrearsChange(event.target.checked)} />}
          label="Show arrear columns separately"
          sx={{ m: 0, "& .MuiFormControlLabel-label": { fontSize: 14 } }}
        />
      }
    />
  );
}
