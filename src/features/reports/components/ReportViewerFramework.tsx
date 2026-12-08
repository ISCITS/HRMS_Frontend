"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ReportBreadcrumbs } from "./ReportsHubBreadcrumb";
import { Alert, Button, Dialog, IconButton, Menu, MenuItem, Popover, TextField, Typography } from "@mui/material";
import {
  Add, ChevronLeft, ChevronRight, Close, DownloadOutlined, ExpandMore, FindInPageOutlined,
  Fullscreen, PictureAsPdfOutlined, PrintOutlined, Remove, TableChartOutlined, WarningAmber,
} from "@mui/icons-material";
import { DottedLoader } from "@/components/shared/BlockingLoader";
import FiltersChangedIndicator from "./FiltersChangedIndicator";
import screen from "@/components/master/MasterScreen.module.css";
import styles from "./ReportViewerFramework.module.css";

/** heading replaces the standard status heading (e.g. "Generating payslip…" instead of "Generating report…"). */
type ReportStatus = { state: "ready" | "loading" | "empty" | "error"; heading?: string; detail?: string; retry?: () => void };

type SharedProps = {
  title: string;
  reportHref?: string;
  parameters?: ReactNode;
  headerActions?: ReactNode;
  showRequiredFields?: boolean;
  notices?: ReactNode;
  toolbar?: ReactNode;
  status?: ReportStatus;
  /** The filters on screen differ from the ones the shown document was generated with. */
  filtersChanged?: boolean;
};

type FormattedProps = {
  mode: "formatted";
  document?: { id: string; pages: ReactNode[]; width: number; height: number; context: string };
  warnings?: string[];
  exports?: { label: string; description: string; format: "pdf" | "xlsx" | "xls" | "html"; testId?: string; run: () => void }[];
  canPrint?: boolean;
  onPrint?: () => void;
  busy?: boolean;
  outputError?: string;
  unframedPreview?: boolean;
};

type Props = SharedProps & (FormattedProps | { mode: "tabular"; children: ReactNode });
type Fit = "width" | "page" | "actual" | "custom";

const statusTitles = {
  ready: "Ready to generate report",
  loading: "Generating report…",
  empty: "No records found",
  error: "Unable to generate report",
};

// The app shell puts its navigation and drawer overlays at z-index 1700–1702.
const fullScreenLayer = 1800;

function ReadyReportIcon() {
  return <svg width="51" height="62" viewBox="0 0 51 62" aria-hidden="true" focusable="false">
    <path d="M7 6h21l10 11v32a5 5 0 0 1-5 5H7a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4Z"
      fill="#eaf3fc" stroke="#526c90" strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M28 6v8a3 3 0 0 0 3 3h7" fill="#c6def7" stroke="#526c90" strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M10 19h11m-11 7h21m-21 7h14m-14 7h11" stroke="#526c90" strokeWidth="1.3" strokeLinecap="round" />
    <path d="m41 47 7 8" stroke="#345787" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="35" cy="40" r="9" fill="#cce5ff" stroke="#345787" strokeWidth="1.5" />
  </svg>;
}

function StatusPanel({ title, status }: { title: string; status: ReportStatus }) {
  const details = {
    ready: `Select the required filters above and click Search to view the ${title}.`,
    loading: "Preparing the document for the selected criteria.",
    empty: "Try modifying the selected filters and search again.",
    error: "Your selected filters have been retained. Please try again.",
  };

  return <div className={styles.statusArea}>
    <div className={styles.statusCard}>
      <div role={status.state === "error" ? "alert" : "status"}>
        {status.state === "ready" && <ReadyReportIcon />}
        {status.state === "loading" && <DottedLoader sx={{ mx: "auto" }} />}
        {(status.state === "empty" || status.state === "error") && <FindInPageOutlined color="primary" sx={{ fontSize: 44 }} />}
        <Typography variant="h6" component="h2" sx={{ mt: 1, fontWeight: 700 }}>{status.heading ?? statusTitles[status.state]}</Typography>
        <Typography color="text.secondary" sx={{ mt: 1 }}>
          {status.detail ?? details[status.state]}
        </Typography>
      </div>
      {status.retry && <Button onClick={status.retry} sx={{ mt: 1 }}>Retry</Button>}
    </div>
  </div>;
}

export function FormattedViewer({ title, document: report, warnings, exports, canPrint, onPrint, busy, outputError, toolbar, status, unframedPreview, filtersChanged }: Pick<SharedProps, "title" | "toolbar" | "status" | "filtersChanged"> & Omit<FormattedProps, "mode">) {
  const [position, setPosition] = useState<{ documentId: string; index: number }>();
  const [fit, setFit] = useState<Fit>("width");
  const [customScale, setCustomScale] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);
  const [warningAnchor, setWarningAnchor] = useState<HTMLElement | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [paperHeight, setPaperHeight] = useState(0);
  const canvas = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const id = useId();
  const count = report?.pages.length ?? 0;
  const current = position && position.documentId === report?.id ? Math.min(position.index, Math.max(0, count - 1)) : 0;
  const widthScale = report && viewport.width > 0 ? Math.min(1.25, Math.max(0.01, (viewport.width - 40) / report.width)) : 1;
  const pageScale = report && viewport.height > 0 ? Math.min(widthScale, Math.max(0.01, (viewport.height - 40) / Math.max(report.height, paperHeight))) : widthScale;
  const scale = { width: widthScale, page: pageScale, actual: 1, custom: customScale }[fit];
  const minScale = Math.min(0.25, pageScale);
  const disabled = count === 0;

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setViewport({ width: element.clientWidth, height: element.clientHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded]);

  useEffect(() => {
    const element = paper.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setPaperHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, [current, expanded, report?.id]);

  useEffect(() => {
    canvas.current?.scrollTo(0, 0);
  }, [report?.id]);

  function changePage(index: number) {
    if (report) setPosition({ documentId: report.id, index });
    canvas.current?.scrollTo(0, 0);
  }

  function changeZoom(delta: number) {
    setCustomScale(Math.min(3, Math.max(minScale, Math.round((scale + delta) * 100) / 100)));
    setFit("custom");
  }

  const viewer = <section className={unframedPreview ? `${styles.viewer} ${styles.unframedPreview}` : styles.viewer} aria-label={`${title} viewer`}>
    <div className={`${screen.controlsCard} ${styles.toolbar}`} role="group" aria-label="Document controls">
      {/* Full screen only: the heading sits on the same line as the controls. */}
      {expanded && <div className={styles.group} style={{ minWidth: 0, maxWidth: 360, flexDirection: "column", alignItems: "flex-start", gap: 0 }}>
        <Typography id={`${id}-title`} fontWeight={700} noWrap sx={{ maxWidth: "100%" }}>{title}</Typography>
        {report?.context && <Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: "100%" }}>{report.context}</Typography>}
      </div>}
      <div className={styles.group}>
        {!!exports?.length && <>
          <Button size="small" variant="outlined" startIcon={<DownloadOutlined />} endIcon={<ExpandMore />}
            aria-haspopup="menu" aria-expanded={Boolean(exportAnchor)} aria-controls={exportAnchor ? `${id}-exports` : undefined}
            disabled={disabled || busy} onClick={event => setExportAnchor(event.currentTarget)}>Export</Button>
          <Menu id={`${id}-exports`} anchorEl={exportAnchor} open={Boolean(exportAnchor)} onClose={() => setExportAnchor(null)}
            sx={expanded ? { zIndex: fullScreenLayer + 1 } : undefined}
            PaperProps={{ className: styles.exportMenu }}>
            {exports.map((option, index) => <MenuItem key={option.label} data-testid={option.testId}
              divider={index < exports.length - 1} className={styles.exportOption}
              onClick={() => { setExportAnchor(null); option.run(); }}>
              {option.format === "pdf" ? <PictureAsPdfOutlined color="error" fontSize="small" aria-hidden /> : <TableChartOutlined color="success" fontSize="small" aria-hidden />}
              <div><Typography fontWeight={600}>{option.label}</Typography><Typography variant="caption" color="text.secondary">{option.description}</Typography></div>
            </MenuItem>)}
          </Menu>
        </>}
        {canPrint && <Button size="small" variant="outlined" startIcon={<PrintOutlined />} disabled={disabled || busy} onClick={onPrint ?? (() => window.print())}>Print</Button>}
      </div>
      <div className={styles.group}>
        {toolbar}
        {filtersChanged && count > 0 && <FiltersChangedIndicator />}
        {!!warnings?.length && <>
          <Button size="small" variant="outlined" color="warning" startIcon={<WarningAmber />} endIcon={<ExpandMore />}
            aria-haspopup="dialog" aria-expanded={Boolean(warningAnchor)} aria-controls={warningAnchor ? `${id}-warnings` : undefined}
            onClick={event => setWarningAnchor(event.currentTarget)}>{warnings.length} {warnings.length === 1 ? "warning" : "warnings"}</Button>
          <Popover anchorEl={warningAnchor} open={Boolean(warningAnchor)} onClose={() => setWarningAnchor(null)}
            sx={expanded ? { zIndex: fullScreenLayer + 1 } : undefined}
            anchorOrigin={{ vertical: "bottom", horizontal: "left" }} PaperProps={{ id: `${id}-warnings`, role: "dialog", "aria-labelledby": `${id}-warning-title`, className: styles.warningPanel }}>
            <div className={styles.warningHeading}>
              <Typography id={`${id}-warning-title`} fontWeight={700}>Validations &amp; warnings ({warnings.length})</Typography>
              <IconButton size="small" aria-label="Close warnings" onClick={() => setWarningAnchor(null)}><Close fontSize="small" /></IconButton>
            </div>
            <ul className={styles.warningList}>{warnings.map((warning, index) => <li key={index}><WarningAmber color="warning" fontSize="small" /><span>{warning}</span></li>)}</ul>
          </Popover>
        </>}
      </div>
      <div className={`${styles.group} ${styles.navigation}`}>
        <div className={styles.group}>
          <IconButton size="small" aria-label="Previous page" disabled={disabled || current === 0} onClick={() => changePage(current - 1)}><ChevronLeft /></IconButton>
          <Typography variant="body2" aria-live="polite" aria-label={count ? `Page ${current + 1} of ${count}` : "No pages"}>{count ? `${current + 1} / ${count}` : "– / –"}</Typography>
          <IconButton size="small" aria-label="Next page" disabled={disabled || current === count - 1} onClick={() => changePage(current + 1)}><ChevronRight /></IconButton>
        </div>
        <div className={styles.group}>
          <IconButton size="small" aria-label="Zoom out" disabled={disabled || scale <= minScale} onClick={() => changeZoom(-0.1)}><Remove fontSize="small" /></IconButton>
          <Button size="small" variant="outlined" aria-label={`Zoom ${Math.round(scale * 100)} percent. Reset to actual size`} disabled={disabled} onClick={() => setFit("actual")}>{Math.round(scale * 100)}%</Button>
          <IconButton size="small" aria-label="Zoom in" disabled={disabled || scale >= 3} onClick={() => changeZoom(0.1)}><Add fontSize="small" /></IconButton>
        </div>
        <TextField select size="small" value={fit} disabled={disabled} SelectProps={{ native: true, inputProps: { "aria-label": "Document fit" } }} onChange={event => setFit(event.target.value as Fit)}>
          <option value="width">Fit width</option>
          <option value="page">Fit page</option>
          <option value="actual">Actual size</option>
          {fit === "custom" && <option value="custom">Custom zoom</option>}
        </TextField>
        {!expanded && <IconButton size="small" aria-label="Full screen" disabled={disabled} onClick={() => setExpanded(true)}><Fullscreen /></IconButton>}
        {expanded && <Button size="small" variant="outlined" startIcon={<Close />} onClick={() => setExpanded(false)}>Exit full screen</Button>}
      </div>
    </div>
    {outputError && <Alert severity="error">{outputError}</Alert>}
    <div ref={canvas} className={styles.canvas} aria-label="Document canvas" tabIndex={0}>
      {report && count > 0 ? <div className={styles.pageArea}>
        <div ref={paper} className={styles.paper} style={{ width: report.width, minHeight: report.height, zoom: scale, opacity: filtersChanged ? 0.55 : undefined }}>
          {report.pages[current]}
        </div>
      </div> : <StatusPanel title={title} status={status ?? { state: "ready" }} />}
    </div>
  </section>;

  return <>
    {expanded ? <Dialog fullScreen open onClose={() => setExpanded(false)} aria-labelledby={`${id}-title`}
      sx={{ zIndex: fullScreenLayer }} PaperProps={{ className: styles.fullScreen }}>
      {viewer}
    </Dialog> : viewer}
    {canPrint && !onPrint && report && count > 0 && createPortal(
      <div className={styles.printRoot}>
        <style>{`@page { size: ${report.width / 96}in ${report.height / 96}in; margin: 0; }`}</style>
        {report.pages.map((page, index) => <div className={styles.printPage} key={index} style={{ width: report.width }}>{page}</div>)}
      </div>, document.body)}
  </>;
}

export default function ReportViewerFramework(props: Props) {
  return <div className={`${screen.page} ${styles.workspace}`}>
    <header className={styles.header}>
      <ReportBreadcrumbs
        className="app-breadcrumbs"
        reportHref={props.reportHref}
        beforeBack={props.showRequiredFields !== false && (
          <Typography variant="caption" color="text.secondary">
            Required fields are marked <Typography component="span" color="error" fontWeight={700}>*</Typography>
          </Typography>
        )}
      >
        {props.notices}
        {props.headerActions && <div className={styles.headerActions}>{props.headerActions}</div>}
      </ReportBreadcrumbs>
    </header>
    {props.parameters}
    {props.mode === "formatted" ? <FormattedViewer {...props} /> : <>
      {props.toolbar}
      {props.status ? <StatusPanel title={props.title} status={props.status} /> : props.children}
    </>}
  </div>;
}
