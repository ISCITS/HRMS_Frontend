"use client";

import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import PrintRoundedIcon from "@mui/icons-material/PrintRounded";
import { Alert, Box, Button } from "@mui/material";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import ReportHtmlPage from "@/features/reports/components/ReportHtmlPage";
import ReportViewerFramework from "@/features/reports/components/ReportViewerFramework";
import BlockingLoader from "@/components/shared/BlockingLoader";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import Form16HtmlPreview from "@/features/payroll/components/Form16HtmlPreview";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { form16Service } from "@/features/payroll/services/form16Service";
import { buildForm16FileName, downloadForm16Html, printForm16Html } from "@/features/payroll/utils/form16Document";

/**
 * Reports > Form 16 document shown like the CTC Statement: breadcrumbs, Back, and the framed viewer
 * (Export, Print, pages, zoom, fit, full screen). Without strHtml it loads the document itself.
 */
export function Form16ReportViewer({ strForm16ID, strHtml: strGivenHtml, blnLoading: blnGivenLoading, strError: strGivenError, strContext, onBack, strBackLabel }: {
  strForm16ID: string;
  strHtml?: string;
  blnLoading?: boolean;
  strError?: string;
  strContext?: string;
  onBack: () => void;
  strBackLabel?: string;
}) {
  const { t } = useModuleLabels("form16");
  const blnSelfLoading = strGivenHtml === undefined && blnGivenLoading === undefined;
  const [objLoaded, setObjLoaded] = useState<{ strID: string; strHtml: string; strError: string } | null>(null);

  useEffect(() => {
    if (!blnSelfLoading) return;
    let blnCancelled = false;
    form16Service.getDownloadHtml(strForm16ID)
      .then((strDocumentHtml) => { if (!blnCancelled) setObjLoaded({ strID: strForm16ID, strHtml: strDocumentHtml, strError: "" }); })
      .catch((objError) => {
        if (!blnCancelled) setObjLoaded({ strID: strForm16ID, strHtml: "", strError: objError instanceof Error ? objError.message : t("unable_to_load_form16", "Unable to load Form 16 document.") });
      });
    return () => { blnCancelled = true; };
  }, [blnSelfLoading, strForm16ID, t]);

  const blnCurrent = objLoaded?.strID === strForm16ID;
  const strHtml = blnSelfLoading ? (blnCurrent ? objLoaded.strHtml : "") : strGivenHtml ?? "";
  const strError = blnSelfLoading ? (blnCurrent ? objLoaded.strError : "") : strGivenError ?? "";
  const blnLoading = blnSelfLoading ? !blnCurrent : Boolean(blnGivenLoading);
  const title = "Form 16";

  return <ReportViewerFramework
    mode="formatted"
    title={title}
    reportHref="/reports/form16"
    showRequiredFields={false}
    headerActions={
      <Button variant="outlined" className={styles.secondaryButton} startIcon={<ArrowBackRoundedIcon />} onClick={onBack}
        data-controlid="reports.form16.viewer.back.button">
        {strBackLabel ?? t("back_button", "Back")}
      </Button>
    }
    status={blnLoading ? { state: "loading" } : strError ? { state: "error", detail: strError } : { state: "empty" }}
    document={!blnLoading && !strError && strHtml ? {
      id: strForm16ID, width: 1123, height: 794, context: strContext ?? title,
      pages: [<ReportHtmlPage key={strForm16ID} html={strHtml} title={title} />],
    } : undefined}
    canPrint
    onPrint={() => printForm16Html(strHtml)}
    exports={[{ label: t("download_button", "Download"), description: "Form 16 document", format: "html",
      run: () => downloadForm16Html(strHtml, buildForm16FileName("form16", strForm16ID)) }]}
  />;
}

type Form16DocumentPageProps = {
  /** record_uuid from the URL; the internal id is never routed on. */
  strForm16ID: string;
  strBackRoute?: string;
};

export default function Form16DocumentPage({ strForm16ID, strBackRoute }: Form16DocumentPageProps) {
  const objRouter = useRouter();
  const { t } = useModuleLabels("form16");
  const [strHtml, setStrHtml] = useState("");
  const [strError, setStrError] = useState("");
  const [blnLoading, setBlnLoading] = useState(true);

  useEffect(() => {
    let blnCancelled = false;

    async function loadForm16Document() {
      setBlnLoading(true);
      setStrError("");
      try {
        const strDocumentHtml = await form16Service.getDownloadHtml(strForm16ID);
        if (!blnCancelled) {
          setStrHtml(strDocumentHtml);
        }
      } catch (objError) {
        if (!blnCancelled) {
          setStrError(
            objError instanceof Error ? objError.message : t("unable_to_load_form16", "Unable to load Form 16 document.")
          );
        }
      } finally {
        if (!blnCancelled) {
          setBlnLoading(false);
        }
      }
    }

    loadForm16Document().catch(() => undefined);

    return () => {
      blnCancelled = true;
    };
  }, [strForm16ID, t]);

  if (strBackRoute === "/reports/form16") {
    return <Form16ReportViewer strForm16ID={strForm16ID} strHtml={strHtml} blnLoading={blnLoading} strError={strError}
      onBack={() => objRouter.push(strBackRoute)} />;
  }

  if (blnLoading) {
    return <BlockingLoader blnOpen strLabel={t("loading_form16", "Loading Form 16...")} />;
  }

  return (
    <Box className={styles.page}>
      <Box className={styles.topBar} style={{ justifyContent: "space-between" }}>
        <Button
          className={styles.secondaryButton}
          startIcon={<ArrowBackRoundedIcon />}
          onClick={() => objRouter.push(strBackRoute || "/ess/my-form16")}
        >
          {t("back_button", "Back")}
        </Button>
        {strHtml ? (
          <Box sx={{ display: "flex", gap: 1 }}>
            <Button
              className={styles.secondaryButton}
              startIcon={<PrintRoundedIcon />}
              onClick={() => printForm16Html(strHtml)}
            >
              {t("print_button", "Print")}
            </Button>
            <Button
              className={styles.primaryButton}
              startIcon={<DownloadRoundedIcon />}
              onClick={() => downloadForm16Html(strHtml, buildForm16FileName("form16", strForm16ID))}
            >
              {t("download_button", "Download")}
            </Button>
          </Box>
        ) : null}
      </Box>
      {strError ? <Alert severity="error">{strError}</Alert> : <Form16HtmlPreview strHtml={strHtml} />}
    </Box>
  );
}
