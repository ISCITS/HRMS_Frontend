"use client";

import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  MenuItem,
  TextField,
  ToggleButton,
  ToggleButtonGroup
} from "@mui/material";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import PageNotices from "@/Common/components/PageNotices";
import { ctcFormatLabel, ctcReportService, type CtcDocument, type CtcEmployeeOption, type CtcLayout, type CtcPeriod } from "@/features/reports/services/ctcReportService";
import { useActionRights } from "@/features/security/hooks/useActionRights";
import { hasCtcAction } from "@/features/reports/utils/ctcAccess";
import screen from "@/components/master/MasterScreen.module.css";
import { ApiRequestError } from "@/Common/utils/apiErrorHandler";
import ReportViewerFramework from "./ReportViewerFramework";
import { useCtcDocumentPages } from "./CtcDocumentPages";
import styles from "./CtcFormatReportPage.module.css";

type Statement = { request: number; document: CtcDocument; employee: CtcEmployeeOption; month: string; zeroStatutory: boolean };

/** Every word typed must appear somewhere in "code name" (any case), so "ram 102" finds "EMP102 - Ram Kumar". */
function filterEmployees(options: CtcEmployeeOption[], { inputValue }: { inputValue: string }) {
  const words = inputValue.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return options;
  return options.filter(row => {
    const text = `${row.strEmployeeCode ?? ""} ${row.strFullName ?? ""}`.toLowerCase();
    return words.every(word => text.includes(word));
  });
}

function currentMonth() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
}

export default function CtcFormatReportPage() {
  const access = useActionRights();
  const canView = hasCtcAction(access.objRights, "view");
  if (!access.blnLoading && !canView) return <Alert severity="warning">CTC Statement View access is required to view this report.</Alert>;
  const ready = canView && !access.blnLoading;
  const canExport = ready && hasCtcAction(access.objRights, "export");
  return <CtcReport
    key={String(ready)}
    canView={ready}
    viewScope={access.getAccessScope("REPORT_CTC_FORMAT", "view")}
    canPrint={ready && hasCtcAction(access.objRights, "print")}
    canPdf={canExport && hasCtcAction(access.objRights, "pdf")}
    canExcel={canExport && hasCtcAction(access.objRights, "excel")}
  />;
}

function CtcReport({ canView, viewScope, canPrint, canPdf, canExcel }: {
  canView: boolean;
  viewScope: string | null;
  canPrint: boolean;
  canPdf: boolean;
  canExcel: boolean;
}) {
  const [employees, setEmployees] = useState<CtcEmployeeOption[]>([]);
  const [type, setType] = useState("All");
  const [selected, setSelected] = useState<CtcEmployeeOption | null>(null);
  const [month, setMonth] = useState(currentMonth);
  const [zeroStatutory, setZeroStatutory] = useState(false);
  const [statement, setStatement] = useState<Statement | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState<"xlsx" | "pdf" | null>(null);
  const [error, setError] = useState<{ source: "options" | "generate" | "empty" | "export"; message: string } | null>(null);
  const [reload, setReload] = useState(0);
  const [showRequired, setShowRequired] = useState(false);
  // Format / period picked on this screen; until then the statement opens as Settings > Payroll > CTC Format says.
  const [view, setView] = useState<{ layout?: CtcLayout; period?: CtcPeriod }>({});
  const generation = useRef(0);
  const { pages, width, height, measurement } = useCtcDocumentPages(statement?.document);

  useEffect(() => {
    if (!canView) return;
    let active = true;
    ctcReportService.options()
      .then(({ employees: people }) => { if (active) setEmployees(people.filter(row => !row.blnIsPartialSave)); })
      .catch(reason => { if (active) { setEmployees([]); setStatement(null); setError({ source: "options", message: reason instanceof Error ? reason.message : "Unable to load employees." }); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; generation.current += 1; };
  }, [canView, reload]);

  const eligible = employees.filter(row => type === "All" || (row.blnIsWorker ? "Worker" : "Non-Worker") === type);
  const binding = !canView || loading;
  const noEmployeesMessage = viewScope === "self"
    ? "CTC View is set to Self. No eligible employee record is linked to your login in the selected company. For company-wide CTC access, an administrator can set CTC Statement View to All."
    : viewScope === "team"
      ? "CTC View is set to Team. No eligible employees were found in your reporting team for the selected company."
      : "No eligible employees were found in the selected company.";
  const busy = generating || !!downloading;
  // The statement opens in the format set in Settings > Payroll > CTC Format (our format or Format 1,
  // monthly or annual); downloads use the format the preview was generated in.
  async function generate(next: { layout?: CtcLayout; period?: CtcPeriod } = view) {
    if (!canView || busy) return;
    // Search stays clickable; a missing employee / month is flagged on the field instead of a dead button.
    if (!selected || !month) { setShowRequired(true); return; }
    const request = ++generation.current;
    setGenerating(true); setError(null); setStatement(null); setView(next);
    try {
      const document = await ctcReportService.document(selected.strRecordUUID, month, zeroStatutory, next.layout, next.period);
      if (request === generation.current) setStatement({ request, employee: selected, document, month, zeroStatutory });
    } catch (reason) {
      if (request === generation.current) setError({
        source: reason instanceof ApiRequestError && reason.intStatusCode === 404 && reason.message.startsWith("No salary assignment") ? "empty" : "generate",
        message: reason instanceof Error ? reason.message : "Unable to generate CTC statement.",
      });
    }
    finally { if (request === generation.current) setGenerating(false); }
  }

  const allowedOutputs = statement?.document.allowedOutputs ?? [];
  const allowPdf = canPdf && (!statement || allowedOutputs.includes("pdf"));
  const allowExcel = canExcel && (!statement || allowedOutputs.includes("excel"));

  async function download(format: "xlsx" | "pdf") {
    if (!statement || busy || (format === "pdf" ? !allowPdf : !allowExcel)) return;
    setDownloading(format); setError(null);
    try {
      const file = await ctcReportService.download(statement.employee.strRecordUUID, format, statement.document.version, statement.month, statement.zeroStatutory, statement.document.layout, statement.document.period);
      const bytes = Uint8Array.from(atob(file.strBase64Content), value => value.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: file.strContentType }));
      const link = document.createElement("a");
      link.href = url; link.download = file.strFileName; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setStatement(null);
      setError({ source: "export", message: reason instanceof Error ? reason.message : "Unable to download CTC statement." });
    } finally { setDownloading(null); }
  }

  const status = binding || generating ? { state: "loading" as const, detail: binding ? "Loading report filters." : undefined }
    : error?.source === "empty" ? { state: "empty" as const, detail: error.message }
    : error && error.source !== "export" ? {
        state: "error" as const,
        detail: error.message,
        retry: error.source === "options" ? () => { setLoading(true); setError(null); setReload(value => value + 1); } : () => void generate(),
      }
    : undefined;

  return <>
    {canView && measurement}
    <ReportViewerFramework
      mode="formatted"
      title="CTC Statement"
      busy={busy || binding}
      canPrint={canPrint && (!statement || allowedOutputs.includes("print"))}
      status={status}
      outputError={error?.source === "export" ? error.message : undefined}
      warnings={canView ? statement?.document.warnings : undefined}
      document={canView && statement && pages.length ? {
        id: String(statement.request), pages, width, height,
        context: `${statement.employee.strEmployeeCode} \u00b7 ${statement.month} \u00b7 ${ctcFormatLabel(statement.document.layout, statement.document.period)}`,
      } : undefined}
      exports={[
        { label: "PDF (.pdf)", description: "Formatted document", format: "pdf" as const, testId: "ctc.export.pdf", run: () => void download("pdf") },
        { label: "Excel (.xlsx)", description: "Spreadsheet output", format: "xlsx" as const, testId: "ctc.export.xlsx", run: () => void download("xlsx") },
      ].filter(option => option.format === "pdf" ? allowPdf : allowExcel)}
      notices={<PageNotices
        strControlId="reports.ctc-statement.notices"
        lstNotices={[
          !error && !binding && employees.length === 0
            ? { strKey: "no-employees", strSeverity: "info", objMessage: noEmployeesMessage }
            : null,
          !error && !binding && employees.length > 0 && eligible.length === 0
            ? { strKey: "no-type-employees", strSeverity: "info", objMessage: `No ${type} employees found. Try a different Worker / Non-Worker filter.` }
            : null,
        ]}
      />}
      parameters={
        <Box component="form" className={screen.controlsCard} sx={{ p: "12px !important", borderRadius: "10px !important", boxShadow: "none" }} onSubmit={event => { event.preventDefault(); void generate(); }}>
          <Box className={`${screen.searchRow} ${screen.searchRowCentered} ${styles.filterRow}`}>
            <TextField className="app-mui-text-field" fullWidth type="month" size="small" label="Month" required value={month} disabled={busy || binding} onChange={event => { setMonth(event.target.value); setStatement(null); setError(null); }} InputLabelProps={{ shrink: true }} data-testid="ctc.filter.month" />
            <TextField className="app-mui-text-field" fullWidth select size="small" label="Worker / Non-Worker" value={type} disabled={busy || binding} onChange={event => { setType(event.target.value); setSelected(null); setStatement(null); setError(null); }} data-testid="ctc.filter.type">
                {["All", "Worker", "Non-Worker"].map(option => <MenuItem key={option} value={option}>{option}</MenuItem>)}
            </TextField>
            <Box className={styles.employeeField}>
              <Autocomplete options={eligible} value={selected} disabled={busy || !canView}
                size="small" fullWidth openOnFocus autoHighlight
                loading={loading} loadingText="Loading employees..."
                filterOptions={filterEmployees}
                isOptionEqualToValue={(a, b) => a.strRecordUUID === b.strRecordUUID}
                getOptionLabel={row => `${row.strEmployeeCode} - ${row.strFullName}`}
                onChange={(_, value) => { setSelected(value); setStatement(null); setError(null); if (value) setShowRequired(false); }}
                noOptionsText={employees.length === 0 ? "No employees available for your access scope." : "No matching employees."}
                renderInput={params => <TextField {...params} className="app-mui-text-field" size="small" InputLabelProps={{ shrink: true }} label="Employee Name" required error={showRequired && !selected} helperText={showRequired && !selected ? "Select an employee" : undefined} placeholder={binding ? "Loading employees..." : "Search employee..."} data-testid="ctc.filter.employee"
                  InputProps={{ ...params.InputProps, startAdornment: (<><SearchRoundedIcon fontSize="small" sx={{ color: "action.active", ml: 0.5, mr: -0.5 }} />{params.InputProps.startAdornment}</>) }} />} />
            </Box>
            <TextField className="app-mui-text-field" fullWidth select size="small" label="PF / ESIC with 0 value" value={zeroStatutory ? "Show" : "Hide"} disabled={busy || binding} onChange={event => { setZeroStatutory(event.target.value === "Show"); setStatement(null); setError(null); }} data-testid="ctc.filter.zeroStatutory">
                {["Hide", "Show"].map(option => <MenuItem key={option} value={option}>{option}</MenuItem>)}
            </TextField>
            <Box className={screen.searchActions}>
              <Button type="submit" size="small" className={`${screen.primaryButton} ${styles.filterButton}`} startIcon={<SearchRoundedIcon />} disabled={binding || busy} data-testid="ctc.generate">Search</Button>
              <Button size="small" className={`${screen.secondaryButton} ${styles.filterButton}`} startIcon={<ClearRoundedIcon />} disabled={busy || binding} onClick={() => { setShowRequired(false); setMonth(currentMonth()); setType("All"); setSelected(null); setZeroStatutory(false); setStatement(null); setView({}); setError(null); }}>Clear</Button>
            </Box>
          </Box>
        </Box>
      }
      toolbar={<>
          {statement && statement.document.layouts?.length > 1 && <ToggleButtonGroup exclusive size="small" color="primary" value={statement.document.layout} disabled={busy}
            onChange={(_, layout: CtcLayout | null) => { if (layout && layout !== statement.document.layout) void generate({ layout, period: statement.document.period }); }} aria-label="CTC layout" data-testid="ctc.switch.layout">
            <ToggleButton value="ours" sx={{ fontWeight: 700, textTransform: "none", px: 1.5, py: 0.25 }}>Our format</ToggleButton>
            <ToggleButton value="format1" sx={{ fontWeight: 700, textTransform: "none", px: 1.5, py: 0.25 }}>Format 1</ToggleButton>
          </ToggleButtonGroup>}
          <ToggleButtonGroup exclusive size="small" color="primary" value={statement?.document.period ?? view.period ?? null} disabled={!statement || busy}
            onChange={(_, period: CtcPeriod | null) => { if (statement && period && period !== statement.document.period) void generate({ layout: statement.document.layout, period }); }} aria-label="CTC period" data-testid="ctc.switch.period">
            <ToggleButton value="monthly" sx={{ fontWeight: 700, textTransform: "none", px: 1.5, py: 0.25 }}>Monthly</ToggleButton>
            <ToggleButton value="annual" sx={{ fontWeight: 700, textTransform: "none", px: 1.5, py: 0.25 }}>Annual</ToggleButton>
          </ToggleButtonGroup>
      </>}
    />
  </>;
}
