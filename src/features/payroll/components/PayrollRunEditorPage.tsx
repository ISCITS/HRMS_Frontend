"use client";

import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { DetailPageHeader } from "@/components/master/MasterListUi";
import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import { capitalizeFirstLetter } from "@/Common/utils/textCase";
import masterStyles from "@/components/master/MasterScreen.module.css";
import payrollStyles from "@/features/payroll/components/PayrollScreen.module.css";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import {
  createInitialPayrollRunForm,
  payrollRunService,
} from "@/features/payroll/services/payrollRunService";
import type {
  PayrollRunEntityPreview,
  PayrollRunFormOptions,
  PayrollRunFormValues,
} from "@/features/payroll/types";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { formatPayrollMonth, payrollRunMonthRange } from "@/lib/payrollMonth";

const lstPayrollRunModuleCodes = ["PAYROLL_RUN", "PAYROLL_RUNS", "PAYROLL_PROCESS", "PAYROLL_PROCESSES"];

function formatPayrollMonthLabel(strDate: string) {
  return formatPayrollMonth(strDate, "");
}

export default function PayrollRunEditorPage() {
  const objRouter = useRouter();
  const { t } = useModuleLabels("payroll-runs");
  const { t: tCommon } = useModuleLabels("common");
  const { blnLoading: blnRightsLoading, strError: strRightsError, canDoAny } = useModuleActionAccess(lstPayrollRunModuleCodes);
  const [dicForm, setDicForm] = useState<PayrollRunFormValues>(
    createInitialPayrollRunForm()
  );
  const [objOptions, setObjOptions] = useState<PayrollRunFormOptions | null>(null);
  const [blnLoadingOptions, setBlnLoadingOptions] = useState(true);
  const [blnSaving, setBlnSaving] = useState(false);
  const [strError, setStrError] = useState("");
  const [strSuccess, setStrSuccess] = useState("");
  const [objEntityPreview, setObjEntityPreview] = useState<PayrollRunEntityPreview | null>(null);
  const [blnLoadingEntityPreview, setBlnLoadingEntityPreview] = useState(false);
  const [strEntityPreviewError, setStrEntityPreviewError] = useState("");
  const { strMin: strMinMonth, strMax: strMaxMonth } = payrollRunMonthRange();
  const blnCanAdd = canDoAny("add");
  const blnFieldDisabled = blnSaving || blnLoadingOptions || blnRightsLoading || !blnCanAdd;

  function updateField<TKey extends keyof PayrollRunFormValues>(
    strField: TKey,
    objValue: PayrollRunFormValues[TKey]
  ) {
    setDicForm((dicPrevious) => ({ ...dicPrevious, [strField]: objValue }));
  }

  function buildSuggestedRunName(
    strPayrollMonth: string,
    intPayrollCycleID: number | "",
    strProcessFor: PayrollRunFormValues["strProcessFor"]
  ) {
    const strMonthLabel = formatPayrollMonthLabel(strPayrollMonth);
    if (!strMonthLabel) {
      return "";
    }
    const dicCycle = objOptions?.lstPayrollCycles.find(
      (dicItem) => dicItem.intID === intPayrollCycleID
    );
    const strCycleLabel = dicCycle?.strLabel?.trim() ?? "";
    const blnUseCycleLabel =
      strProcessFor === "PayrollGroup" &&
      strCycleLabel &&
      !/monthly payroll schedule/i.test(strCycleLabel) &&
      !/^monthly$/i.test(strCycleLabel);
    return blnUseCycleLabel ? `${strMonthLabel} ${strCycleLabel}` : `${strMonthLabel} Payroll`;
  }

  const strSelectedRunTypeCode = (
    objOptions?.lstPayrollRunTypeLookups ?? []
  ).find((dicOption) => dicOption.intID === dicForm.intRunTypeID)?.strValueCode;
  const blnIsVariablePayRun = strSelectedRunTypeCode === "VARIABLE_PAY";

  function validateForm() {
    if (!dicForm.intPayrollCycleID) {
      return t("payroll_cycle_required", "Payroll cycle is required.");
    }
    if (!dicForm.strRunName.trim()) {
      return t("run_name_required", "Run name is required.");
    }
    if (!dicForm.dtPayrollMonth) {
      return t("payroll_month_required", "Payroll month is required.");
    }
    // The picker limits the months it offers, but a month can still be typed in.
    const strMonth = dicForm.dtPayrollMonth.slice(0, 7);
    if (strMonth < strMinMonth || strMonth > strMaxMonth) {
      return `${t("payroll_month_out_of_range", "Payroll month must be in the current financial year")} (${formatPayrollMonth(strMinMonth)} - ${formatPayrollMonth(strMaxMonth)}).`;
    }
    if (dicForm.strScopeType === "SelectedEmployee" && dicForm.lstScopedEmployeeIDs.length === 0) {
      return t("scoped_employee_required", "At least one employee is required for a selected employee payroll run.");
    }
    if (dicForm.strScopeType === "AllocationEntity" && !dicForm.intScopedAllocationEntityID) {
      return t("scoped_entity_required", "Entity is required when Process For is Entity.");
    }
    if (dicForm.strScopeType === "AllocationEntity" && objEntityPreview && objEntityPreview.intEmployeeCount === 0) {
      return t("scoped_entity_no_employees", "The selected entity has no employees for this payroll schedule and month.");
    }
    if (blnIsVariablePayRun && !dicForm.intVariablePayTypeID) {
      return t("variable_pay_type_required", "Variable Pay Type is required for a Variable Pay run.");
    }
    if (blnIsVariablePayRun && !dicForm.dtPaymentDate) {
      return t("payment_date_required", "Payment Date is required for a Variable Pay run.");
    }
    return "";
  }

  useEffect(() => {
    if (blnRightsLoading || !blnCanAdd) {
      setBlnLoadingOptions(false);
      return;
    }

    let blnMounted = true;
    setBlnLoadingOptions(true);
    payrollRunService
      .getFormOptions()
      .then((dicOptions) => {
        if (!blnMounted) {
          return;
        }
        setObjOptions(dicOptions);
        const intMonthlyCycleID =
          dicOptions.lstPayrollCycles.find(
            (dicCycle) => dicCycle.strCode === "MONTHLY_APR_01"
          )?.intID ?? dicOptions.lstPayrollCycles[0]?.intID ?? "";
        setDicForm((dicPrevious) => ({
          ...dicPrevious,
          intPayrollCycleID: intMonthlyCycleID,
        }));
      })
      .catch((objError) => {
        if (blnMounted) {
          setStrError(
            objError instanceof Error
              ? objError.message
              : "Unable to load payroll run options."
          );
        }
      })
      .finally(() => {
        if (blnMounted) {
          setBlnLoadingOptions(false);
        }
      });
    return () => {
      blnMounted = false;
    };
  }, [blnRightsLoading, blnCanAdd]);

  useEffect(() => {
    setDicForm((dicPrevious) => {
      const strSuggestedName = buildSuggestedRunName(
        dicPrevious.dtPayrollMonth,
        dicPrevious.intPayrollCycleID,
        dicPrevious.strProcessFor
      );
      if (!strSuggestedName) {
        return dicPrevious;
      }
      if (!dicPrevious.strRunName.trim() || dicPrevious.strRunName === strSuggestedName) {
        return { ...dicPrevious, strRunName: strSuggestedName };
      }
      return dicPrevious;
    });
  }, [dicForm.dtPayrollMonth, dicForm.intPayrollCycleID, dicForm.strProcessFor, objOptions]);

  // Process For = Entity: count of the entity's employees this run would pay, refreshed when the
  // schedule, month, run type or entity changes.
  useEffect(() => {
    if (
      dicForm.strProcessFor !== "Entity" ||
      !dicForm.intScopedAllocationEntityID ||
      !dicForm.intPayrollCycleID ||
      !dicForm.dtPayrollMonth
    ) {
      setObjEntityPreview(null);
      setStrEntityPreviewError("");
      return;
    }
    let blnMounted = true;
    setBlnLoadingEntityPreview(true);
    setStrEntityPreviewError("");
    payrollRunService
      .getEntityPreview({
        intPayrollCycleID: Number(dicForm.intPayrollCycleID),
        dtPayrollMonth: dicForm.dtPayrollMonth,
        intAllocationEntityID: Number(dicForm.intScopedAllocationEntityID),
        intRunTypeID: dicForm.intRunTypeID,
      })
      .then((objPreview) => {
        if (blnMounted) {
          setObjEntityPreview(objPreview);
        }
      })
      .catch((objError) => {
        if (blnMounted) {
          setObjEntityPreview(null);
          setStrEntityPreviewError(
            objError instanceof Error ? objError.message : "Unable to count the entity's employees."
          );
        }
      })
      .finally(() => {
        if (blnMounted) {
          setBlnLoadingEntityPreview(false);
        }
      });
    return () => {
      blnMounted = false;
    };
  }, [
    dicForm.strProcessFor,
    dicForm.intScopedAllocationEntityID,
    dicForm.intPayrollCycleID,
    dicForm.dtPayrollMonth,
    dicForm.intRunTypeID,
  ]);

  const strEntityCountText = !dicForm.intScopedAllocationEntityID
    ? t("scope_entity_help", "Select the entity; only its employees are paid and can be imported into this run.")
    : blnLoadingEntityPreview
      ? t("scope_entity_counting", "Counting employees...")
      : strEntityPreviewError
        ? strEntityPreviewError
        : objEntityPreview
          ? `${t("scope_entity_employee_count", "Employees in this run")}: ${objEntityPreview.intEmployeeCount}`
          : "";

  const strResolvedPayrollGroupLabel =
    objOptions?.lstPayrollCycles.find((dicItem) => dicItem.intID === dicForm.intPayrollCycleID)
      ?.strPayrollGroupName ?? t("not_selected", "Select a payroll schedule first");

  async function saveRun() {
    if (!blnCanAdd) {
      return;
    }

    const strValidationError = validateForm();
    if (strValidationError) {
      setStrError(strValidationError);
      return;
    }

    setBlnSaving(true);
    setStrError("");
    setStrSuccess("");
    try {
      const dicRun = await payrollRunService.createPayrollRun(dicForm);
      setStrSuccess(t("save_success", "Payroll run saved successfully."));
      window.setTimeout(() => {
        objRouter.push(`/payroll/runs/${dicRun.strRecordUUID}`);
      }, 500);
    } catch (objError) {
      setStrError(
        objError instanceof Error ? objError.message : "Unable to save payroll run."
      );
    } finally {
      setBlnSaving(false);
    }
  }

  return (
    <Stack
      spacing={1.5}
      className={payrollStyles.page}
      sx={{
        minHeight: "100%",
        height: "auto",
        overflowX: "hidden",
        overflowY: "visible",
        pb: 2,
      }}
    >
      <DetailPageHeader
        strSection={t("breadcrumb_section", "Payroll")}
        strListTitle={t("breadcrumb_title", "Payroll Runs")}
        strListHref="/payroll/runs"
        strCurrent={t("breadcrumb_add", "Add")}
        lstNotices={[
          { strKey: "rights", strSeverity: "warning", objMessage: strRightsError },
          !blnCanAdd ? { strKey: "add-access-denied", strSeverity: "warning", objMessage: t("add_access_denied", "Payroll run add access is not available for your user group.") } : null,
          { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
          { strKey: "success", strSeverity: "success", objMessage: strSuccess, fnDismiss: () => setStrSuccess("") },
        ]}
      >
        <Button
          className={masterStyles.secondaryButton}
          startIcon={<ArrowBackRoundedIcon />}
          onClick={() => objRouter.push("/payroll/runs")}
          disabled={blnSaving}
          controlId="payroll.run-editor.back.button"
        >
          {t("back_to_list", "Back to List")}
        </Button>
        {blnCanAdd ? <Button
          className={masterStyles.primaryButton}
          startIcon={<SaveRoundedIcon />}
          onClick={saveRun}
          disabled={blnFieldDisabled}
          controlId="payroll.run-editor.save.button"
        >
          {blnSaving ? tCommon("processing", "Processing...") : tCommon("save", "Save")}
        </Button> : null}
      </DetailPageHeader>

      <Paper
        sx={{
          borderRadius: "var(--app-card-radius)",
          p: "10px",
          border: "1px solid rgba(187, 213, 232, 0.7)",
          boxShadow: "var(--app-shadow-soft)",
        }}
      >
        <Stack spacing={1.5}>
          <Box>
            <Typography sx={{ color: "#0f172a", fontWeight: 800, fontSize: "1.05rem" }}>
              {t("basic_information", "Basic Information")}
            </Typography>
            <Typography sx={{ color: "#64748b", mt: 0.5 }}>
              {t("basic_information_help", "Set the payroll schedule, payroll month, and employee scope for this payroll run.")}
            </Typography>
          </Box>

          <Box
            sx={{
              display: "grid",
              gap: 1.25,
              gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
            }}
          >
            <CommonSearchableSelect
              controlId="payroll.run-editor.payroll-cycle.select"
              label={t("payroll_cycle", "Payroll Schedule")}
              value={dicForm.intPayrollCycleID}
              options={objOptions?.lstPayrollCycles ?? []}
              onChange={(intValue) => updateField("intPayrollCycleID", intValue)}
              disabled={blnFieldDisabled}
              fullWidth
              helperText={t(
                "payroll_cycle_help",
                "Select the payroll schedule that defines the employee group, payroll frequency and payroll cut-off day for this payroll run."
              )}
            />
            <TextField
              label={t("run_name", "Payroll Run")}
              value={dicForm.strRunName}
              onChange={(objEvent) => updateField("strRunName", capitalizeFirstLetter(objEvent.target.value))}
              disabled={blnFieldDisabled}
              controlId="payroll.run-editor.run-name.input"
              helperText={t("run_name_help", "Leave blank to auto-generate from the payroll month and schedule.")}
              fullWidth
            />
            <TextField
              select
              label={t("run_scope", "Process For")}
              value={dicForm.strProcessFor}
              controlId="payroll.run-editor.process-for.select"
              onChange={(objEvent) =>
                setDicForm((dicPrevious) => ({
                  ...dicPrevious,
                  strProcessFor: objEvent.target.value as PayrollRunFormValues["strProcessFor"],
                  strScopeType:
                    objEvent.target.value === "SelectedEmployees"
                      ? "SelectedEmployee"
                      : objEvent.target.value === "Entity"
                        ? "AllocationEntity"
                        : "All",
                  intScopedEmployeeID: "",
                  intScopedAllocationEntityID:
                    objEvent.target.value === "Entity" ? dicPrevious.intScopedAllocationEntityID : "",
                  lstScopedEmployeeIDs:
                    objEvent.target.value === "SelectedEmployees" ? dicPrevious.lstScopedEmployeeIDs : [],
                }))
              }
              disabled={blnFieldDisabled}
              fullWidth
            >
              <MenuItem value="PayrollGroup">{t("scope_payroll_group", "Payroll Group")}</MenuItem>
              <MenuItem value="AllEmployees">{t("scope_all", "All Employees")}</MenuItem>
              <MenuItem value="SelectedEmployees">{t("scope_selected_employee", "Selected Employees")}</MenuItem>
              <MenuItem value="Entity">{t("scope_entity", "Entity")}</MenuItem>
            </TextField>
            {dicForm.strProcessFor === "Entity" ? (
              <CommonSearchableSelect
                controlId="payroll.run-editor.entity.select"
                required
                label={t("scope_entity_select", "Entity")}
                value={dicForm.intScopedAllocationEntityID}
                options={(objOptions?.lstAllocationEntities ?? []).map((dicEntity) => ({
                  intID: dicEntity.intID,
                  strLabel: dicEntity.strEntityTypeName ? `${dicEntity.strEntityTypeName} - ${dicEntity.strLabel}` : dicEntity.strLabel,
                }))}
                onChange={(intValue) => updateField("intScopedAllocationEntityID", intValue)}
                disabled={blnFieldDisabled}
                fullWidth
                helperText={strEntityCountText}
              />
            ) : null}
            {dicForm.strProcessFor === "PayrollGroup" ? (
              <TextField
                label={t("resolved_payroll_group", "Payroll Group")}
                value={strResolvedPayrollGroupLabel}
                disabled
                fullWidth
                helperText={t("resolved_payroll_group_help", "Derived from the selected payroll schedule.")}
              />
            ) : null}
            {dicForm.strProcessFor === "SelectedEmployees" ? (
              <Autocomplete
                multiple
                options={objOptions?.lstEmployees ?? []}
                value={(objOptions?.lstEmployees ?? []).filter((dicEmployee) =>
                  dicForm.lstScopedEmployeeIDs.includes(dicEmployee.intID)
                )}
                getOptionLabel={(dicEmployee) => `${dicEmployee.strCode} - ${dicEmployee.strLabel}`}
                isOptionEqualToValue={(dicA, dicB) => dicA.intID === dicB.intID}
                onChange={(_objEvent, lstSelected) =>
                  updateField("lstScopedEmployeeIDs", lstSelected.map((dicEmployee) => dicEmployee.intID))
                }
                disabled={blnFieldDisabled || dicForm.strScopeType !== "SelectedEmployee"}
                fullWidth
                renderInput={(objParams) => (
                  <TextField
                    {...objParams}
                    label={t("scope_employee", "Employee(s)")}
                    placeholder={t("search_employee", "Search employee...")}
                    controlId="payroll.run-editor.employee.select"
                    helperText={t(
                      "scope_employee_help",
                      "Pick one employee for a single ad-hoc run, or several for a group run."
                    )}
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
            ) : null}
            <TextField
              type="month"
              label={t("payroll_month", "Payroll Month")}
              value={dicForm.dtPayrollMonth.slice(0, 7)}
              onChange={(objEvent) => updateField("dtPayrollMonth", objEvent.target.value ? `${objEvent.target.value}-01` : "")}
              InputLabelProps={{ shrink: true }}
              inputProps={{ min: strMinMonth, max: strMaxMonth }}
              disabled={blnFieldDisabled}
              controlId="payroll.run-editor.payroll-month.input"
              fullWidth
            />
            <CommonSearchableSelect
              controlId="payroll.run-editor.run-type.select"
              label={t("run_type", "Run Type")}
              value={dicForm.intRunTypeID}
              options={(objOptions?.lstPayrollRunTypeLookups ?? []).map((dicOption) => ({
                intID: dicOption.intID,
                strLabel: dicOption.strValueCode === "VARIABLE_PAY" ? "Seprate Payroll" : dicOption.strDisplayName,
              }))}
              onChange={(intValue) =>
                setDicForm((dicPrevious) => ({
                  ...dicPrevious,
                  intRunTypeID: intValue,
                }))
              }
              disabled={blnFieldDisabled}
              fullWidth
              helperText={t("run_type_help", "Regular Payroll runs normal salary; Seprate Payroll processes Monthly Variable Pay amounts only.")}
            />
            {blnIsVariablePayRun ? (
              <CommonSearchableSelect
                controlId="payroll.run-editor.variable-pay-type.select"
                required
                label={t("variable_pay_type", "Variable Pay Type")}
                value={dicForm.intVariablePayTypeID}
                options={(objOptions?.lstVariablePayTypes ?? []).map((dicOption) => ({ intID: dicOption.intID, strLabel: dicOption.strDisplayName }))}
                onChange={(intValue) => updateField("intVariablePayTypeID", intValue)}
                disabled={blnFieldDisabled}
                fullWidth
              />
            ) : null}
            {blnIsVariablePayRun ? (
              <TextField
                type="date"
                required
                label={t("payment_date", "Payment Date")}
                value={dicForm.dtPaymentDate}
                onChange={(objEvent) => updateField("dtPaymentDate", objEvent.target.value)}
                InputLabelProps={{ shrink: true }}
                disabled={blnFieldDisabled}
                controlId="payroll.run-editor.payment-date.input"
                fullWidth
              />
            ) : null}
            <TextField
              label={t("remarks", "Remarks")}
              value={dicForm.strRemarks}
              onChange={(objEvent) => updateField("strRemarks", objEvent.target.value)}
              disabled={blnFieldDisabled}
              controlId="payroll.run-editor.remarks.input"
              multiline
              minRows={2}
              fullWidth
              sx={{ gridColumn: { xs: "auto", md: "1 / -1" } }}
            />
          </Box>
        </Stack>
      </Paper>
    </Stack>
  );
}
