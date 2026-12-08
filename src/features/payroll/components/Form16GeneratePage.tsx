"use client";

import AutorenewRoundedIcon from "@mui/icons-material/AutorenewRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";

import { MasterBreadcrumbs } from "@/components/master/MasterListUi";
import { employeeService } from "@/features/employee/services/employeeService";
import type { EmployeeListRecord } from "@/features/employee/types";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { form16Service, type Form16NumberFormat, type Form16NumberFormatConfig } from "@/features/payroll/services/form16Service";
import type { Form16GenerateCompanySummary, Form16GenerateResultRow } from "@/features/payroll/types";
import { buildFinancialYearOptions } from "@/features/payroll/utils/form16Document";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";

const lstModuleHints = ["FORM16_GENERATE", "PAYROLL_FORM16_GENERATE", "GENERATE_FORM16"];
const lstSeparatorLabels: Record<string, string> = { "-": "Hyphen ( - )", "/": "Slash ( / )", "_": "Underscore ( _ )", "": "None" };
const lstFyStyleLabels: Record<string, string> = { full: "202627", short: "2627", code: "2026-27" };

/** Mirrors app/services/Form16NumberFormat.py so the sample updates while typing. */
export function previewForm16Number(objFormat: Form16NumberFormat, strFinancialYearCode: string, strEmployeeCode = "EMP0001") {
  const strDigits = strFinancialYearCode.replace(/[^0-9]/g, "");
  const strFy = objFormat.strFinancialYearStyle === "code"
    ? strFinancialYearCode
    : objFormat.strFinancialYearStyle === "short" && strDigits.length >= 6
      ? strDigits.slice(2, 4) + strDigits.slice(-2)
      : strDigits || strFinancialYearCode;
  const lstParts = [
    objFormat.strPrefix.trim().toUpperCase(),
    objFormat.blnIncludeFinancialYear ? strFy : "",
    objFormat.blnIncludeEmployeeCode ? strEmployeeCode.toUpperCase() : "",
  ].filter(Boolean);
  const strStem = lstParts.length ? lstParts.join(objFormat.strSeparator) + objFormat.strSeparator : "";
  const intDigits = Math.min(10, Math.max(1, Number(objFormat.intSequenceDigits) || 1));
  return `${strStem}${String(Math.max(1, Number(objFormat.intStartNumber) || 1)).padStart(intDigits, "0")}`;
}

export default function Form16GeneratePage() {
  const { t } = useModuleLabels("form16");
  const { blnLoading: blnRightsLoading, canDoAny, canViewAny } = useModuleActionAccess(lstModuleHints);
  const blnCanGenerate = canViewAny() || canDoAny("view") || canDoAny("add") || canDoAny("generate");
  const blnCanEditFormat = canDoAny("edit") || canDoAny("add");

  const lstFinancialYearOptions = useMemo(() => buildFinancialYearOptions(), []);
  const [strFinancialYear, setStrFinancialYear] = useState(lstFinancialYearOptions[0] ?? "");
  const [strScope, setStrScope] = useState<"single" | "company">("single");
  const [lstEmployees, setLstEmployees] = useState<EmployeeListRecord[]>([]);
  const [intEmployeeID, setIntEmployeeID] = useState<number | "">("");
  const [blnReissue, setBlnReissue] = useState(false);
  const [strReissueReason, setStrReissueReason] = useState("");
  const [blnGenerating, setBlnGenerating] = useState(false);
  const [objSummary, setObjSummary] = useState<Form16GenerateCompanySummary | null>(null);

  const [objConfig, setObjConfig] = useState<Form16NumberFormatConfig | null>(null);
  const [objFormat, setObjFormat] = useState<Form16NumberFormat | null>(null);
  const [blnSavingFormat, setBlnSavingFormat] = useState(false);

  const [strError, setStrError] = useState("");
  const [strSuccess, setStrSuccess] = useState("");

  useEffect(() => {
    if (blnRightsLoading || !blnCanGenerate) return;
    employeeService
      .getEmployees()
      .then((lstResult) => setLstEmployees(lstResult.filter((objEmployee) => !objEmployee.blnIsPartialSave)))
      .catch(() => setLstEmployees([]));
    form16Service
      .getNumberFormat()
      .then((objResult) => {
        setObjConfig(objResult);
        setObjFormat(objResult.objFormat);
      })
      .catch((objError) => setStrError(objError instanceof Error ? objError.message : "Unable to load the certificate number format."));
  }, [blnRightsLoading, blnCanGenerate]);

  const blnFormatChanged = Boolean(objConfig && objFormat && JSON.stringify(objConfig.objFormat) !== JSON.stringify(objFormat));
  const objSelectedEmployee = lstEmployees.find((objEmployee) => objEmployee.intID === intEmployeeID) ?? null;
  const strPreview = objFormat ? previewForm16Number(objFormat, strFinancialYear, objSelectedEmployee?.strEmployeeCode || "EMP0001") : "";

  function updateFormat(objPatch: Partial<Form16NumberFormat>) {
    setObjFormat((objCurrent) => (objCurrent ? { ...objCurrent, ...objPatch } : objCurrent));
  }

  async function handleSaveFormat() {
    if (!objFormat) return;
    setBlnSavingFormat(true);
    setStrError("");
    setStrSuccess("");
    try {
      const objResult = await form16Service.saveNumberFormat(objFormat);
      setObjConfig(objResult);
      setObjFormat(objResult.objFormat);
      setStrSuccess(t("number_format_saved", "Certificate number format saved. New certificates use it."));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to save the certificate number format.");
    } finally {
      setBlnSavingFormat(false);
    }
  }

  async function handleGenerate() {
    setBlnGenerating(true);
    setStrError("");
    setStrSuccess("");
    setObjSummary(null);
    try {
      const objResult = await form16Service.generate({
        strFinancialYearCode: strFinancialYear,
        blnCompanyWide: strScope === "company",
        intEmployeeID: strScope === "single" && intEmployeeID ? Number(intEmployeeID) : undefined,
        blnReissue,
        strReissueReason: blnReissue ? strReissueReason : undefined,
      });
      if ("lstResults" in objResult) {
        setObjSummary(objResult);
      } else {
        setObjSummary({
          intGeneratedCount: 1,
          intFailedCount: 0,
          lstResults: [{
            intEmployeeID: intEmployeeID ? Number(intEmployeeID) : 0,
            blnSuccess: true,
            intForm16ID: objResult.intForm16ID,
            strForm16Number: objResult.strForm16Number,
            strEmployeeName: objResult.dicEmployee?.strEmployeeName ?? null,
            strMessage: null,
          }],
        });
      }
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : t("error_generate", "Unable to generate Form 16."));
    } finally {
      setBlnGenerating(false);
    }
  }

  const lstNotices = [
    { strKey: "error", strSeverity: "error" as const, objMessage: strError, fnDismiss: () => setStrError("") },
    { strKey: "success", strSeverity: "success" as const, objMessage: strSuccess, fnDismiss: () => setStrSuccess("") },
  ];
  const dicCardSx = { p: "16px !important", borderRadius: "10px !important", boxShadow: "none" };

  return (
    <Box className={styles.page} data-controlid="form16.generate.page">
      <MasterBreadcrumbs
        strSection={t("breadcrumb_payroll", "Payroll")}
        strTitle={t("generate_dialog_title", "Generate Form 16")}
        lstNotices={lstNotices}
      />
      {!blnRightsLoading && !blnCanGenerate ? (
        <Alert severity="warning">{t("no_generate_access", "Form 16 generation is not available for your user group.")}</Alert>
      ) : (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1fr) minmax(0, 1fr)" }, gap: 2, alignItems: "start" }}>
          <Box className={styles.controlsCard} sx={dicCardSx}>
            <Typography sx={{ fontWeight: 800, fontSize: "0.95rem", mb: 1.5 }}>{t("generate_section", "Generate")}</Typography>
            <Stack spacing={2}>
              <TextField select size="small" label={t("financial_year", "Financial Year")} value={strFinancialYear}
                onChange={(e) => setStrFinancialYear(e.target.value)} inputProps={{ "data-controlid": "form16.generate.financial-year.select" }}>
                {lstFinancialYearOptions.map((strFY) => <MenuItem key={strFY} value={strFY}>{strFY}</MenuItem>)}
              </TextField>
              <TextField select size="small" label={t("scope", "Scope")} value={strScope}
                onChange={(e) => setStrScope(e.target.value as "single" | "company")} inputProps={{ "data-controlid": "form16.generate.scope.select" }}>
                <MenuItem value="company">{t("scope_company", "Entire company")}</MenuItem>
                <MenuItem value="single">{t("scope_single", "Single employee")}</MenuItem>
              </TextField>
              {strScope === "single" ? (
                <Autocomplete
                  size="small"
                  options={lstEmployees}
                  value={objSelectedEmployee}
                  getOptionLabel={(objEmployee) => `${objEmployee.strEmployeeCode} - ${objEmployee.strFullName}`}
                  isOptionEqualToValue={(objA, objB) => objA.intID === objB.intID}
                  onChange={(_e, objEmployee) => setIntEmployeeID(objEmployee ? objEmployee.intID : "")}
                  renderInput={(params) => (
                    <TextField {...params} label={t("employee", "Employee")} placeholder={t("search_employee", "Search employee...")}
                      inputProps={{ ...params.inputProps, "data-controlid": "form16.generate.employee.input" }}
                      InputProps={{ ...params.InputProps, startAdornment: (<><SearchRoundedIcon fontSize="small" sx={{ color: "action.active", ml: 0.5, mr: -0.5 }} />{params.InputProps.startAdornment}</>) }} />
                  )}
                />
              ) : null}
              <FormControlLabel
                control={<Checkbox checked={blnReissue} onChange={(e) => setBlnReissue(e.target.checked)} />}
                label={t("reissue_checkbox", "Reissue (after a payroll correction)")}
              />
              {blnReissue ? (
                <TextField size="small" multiline minRows={2} label={t("reissue_reason", "Reissue reason")} value={strReissueReason}
                  onChange={(e) => setStrReissueReason(e.target.value)} />
              ) : null}
              <Box>
                <Button className={styles.primaryButton} startIcon={<AutorenewRoundedIcon />}
                  disabled={blnGenerating || blnRightsLoading || !strFinancialYear || (strScope === "single" && !intEmployeeID) || (blnReissue && !strReissueReason.trim())}
                  onClick={() => void handleGenerate()} data-controlid="form16.generate.submit.button">
                  {blnGenerating ? t("generating", "Generating...") : t("generate_button", "Generate Form 16")}
                </Button>
              </Box>
              {objSummary ? (
                <Box sx={{ border: "1px solid #d8e3f1", borderRadius: 1, p: 1.5 }} data-controlid="form16.generate.result">
                  <Typography sx={{ fontWeight: 800, fontSize: "0.85rem", mb: 1 }}>
                    {t("generate_result", "Result")}: {objSummary.intGeneratedCount} {t("succeeded", "succeeded")}, {objSummary.intFailedCount} {t("failed", "failed")}
                  </Typography>
                  <Stack spacing={0.5} sx={{ maxHeight: 260, overflowY: "auto" }}>
                    {objSummary.lstResults.map((objRow: Form16GenerateResultRow) => (
                      <Typography key={objRow.intEmployeeID} sx={{ fontSize: "0.78rem", color: objRow.blnSuccess ? "#166534" : "#b91c1c" }}>
                        {objRow.blnSuccess
                          ? `✓ ${objRow.strEmployeeName || objRow.intEmployeeID} - ${objRow.strForm16Number}`
                          : `✗ ${objRow.intEmployeeID} - ${objRow.strMessage}`}
                      </Typography>
                    ))}
                  </Stack>
                  <Typography sx={{ fontSize: "0.76rem", color: "#64748b", mt: 1 }}>
                    {t("generate_result_hint", "Open Reports > Form 16 to view the certificates.")}
                  </Typography>
                </Box>
              ) : null}
            </Stack>
          </Box>

          <Box className={styles.controlsCard} sx={dicCardSx} data-controlid="form16.number-format.card">
            <Typography sx={{ fontWeight: 800, fontSize: "0.95rem", mb: 1.5 }}>{t("number_format_section", "Certificate No. format")}</Typography>
            {!objFormat ? (
              <Typography sx={{ fontSize: "0.85rem", color: "#64748b" }}>{t("loading", "Loading...")}</Typography>
            ) : (
              <Stack spacing={2}>
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}>
                  <TextField size="small" label={t("number_prefix", "Prefix")} value={objFormat.strPrefix} disabled={!blnCanEditFormat}
                    onChange={(e) => updateFormat({ strPrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9/_-]/g, "").slice(0, objConfig?.intMaxPrefixLength ?? 20) })}
                    inputProps={{ "data-controlid": "form16.number-format.prefix.input" }} />
                  <TextField select size="small" label={t("number_separator", "Separator")} value={objFormat.strSeparator} disabled={!blnCanEditFormat}
                    onChange={(e) => updateFormat({ strSeparator: e.target.value })} inputProps={{ "data-controlid": "form16.number-format.separator.select" }}>
                    {(objConfig?.lstSeparators ?? ["-", "/", "_", ""]).map((strSep) => <MenuItem key={strSep || "none"} value={strSep}>{lstSeparatorLabels[strSep] ?? strSep}</MenuItem>)}
                  </TextField>
                  <TextField select size="small" label={t("number_fy_style", "Financial year as")} value={objFormat.strFinancialYearStyle}
                    disabled={!blnCanEditFormat || !objFormat.blnIncludeFinancialYear}
                    onChange={(e) => updateFormat({ strFinancialYearStyle: e.target.value as Form16NumberFormat["strFinancialYearStyle"] })}
                    inputProps={{ "data-controlid": "form16.number-format.fy-style.select" }}>
                    {(objConfig?.lstFinancialYearStyles ?? ["full", "short", "code"]).map((strStyle) => <MenuItem key={strStyle} value={strStyle}>{lstFyStyleLabels[strStyle] ?? strStyle}</MenuItem>)}
                  </TextField>
                  <TextField size="small" type="number" label={t("number_digits", "Running number digits")} value={objFormat.intSequenceDigits} disabled={!blnCanEditFormat}
                    onChange={(e) => updateFormat({ intSequenceDigits: Math.min(objConfig?.intMaxDigits ?? 10, Math.max(1, Number(e.target.value) || 1)) })}
                    inputProps={{ min: 1, max: objConfig?.intMaxDigits ?? 10, "data-controlid": "form16.number-format.digits.input" }} />
                  <TextField size="small" type="number" label={t("number_start", "Start number")} value={objFormat.intStartNumber} disabled={!blnCanEditFormat}
                    onChange={(e) => updateFormat({ intStartNumber: Math.max(1, Math.floor(Number(e.target.value) || 1)) })}
                    inputProps={{ min: 1, "data-controlid": "form16.number-format.start.input" }} />
                </Box>
                <Stack direction="row" spacing={2} flexWrap="wrap">
                  <FormControlLabel disabled={!blnCanEditFormat}
                    control={<Checkbox checked={objFormat.blnIncludeFinancialYear} onChange={(e) => updateFormat({ blnIncludeFinancialYear: e.target.checked })} />}
                    label={t("number_include_fy", "Include financial year")} />
                  <FormControlLabel disabled={!blnCanEditFormat}
                    control={<Checkbox checked={objFormat.blnIncludeEmployeeCode} onChange={(e) => updateFormat({ blnIncludeEmployeeCode: e.target.checked })} />}
                    label={t("number_include_employee", "Include employee code")} />
                </Stack>
                <Box sx={{ border: "1px dashed #b6c8e0", borderRadius: 1, px: 1.5, py: 1, background: "#f8fbff" }}>
                  <Typography sx={{ fontSize: "0.76rem", color: "#64748b" }}>{t("number_preview", "Sample certificate number")}</Typography>
                  <Typography sx={{ fontWeight: 800, fontSize: "1rem", fontFamily: "monospace" }} data-controlid="form16.number-format.preview">{strPreview}</Typography>
                </Box>
                {blnCanEditFormat ? (
                  <Box>
                    <Button className={styles.primaryButton} startIcon={<SaveRoundedIcon />} disabled={!blnFormatChanged || blnSavingFormat}
                      onClick={() => void handleSaveFormat()} data-controlid="form16.number-format.save.button">
                      {blnSavingFormat ? t("saving", "Saving...") : t("save", "Save")}
                    </Button>
                  </Box>
                ) : null}
              </Stack>
            )}
          </Box>
        </Box>
      )}
    </Box>
  );
}
