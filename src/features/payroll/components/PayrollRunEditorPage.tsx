"use client";

import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import {
  objCardTitleSx,
  objWorkspaceButtonSx,
  objWorkspaceCardSx,
  RunHintStrip,
  RunWorkspaceHeader,
} from "@/features/payroll/components/PayrollRunWorkspaceCards";
import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import { toNameCase } from "@/Common/utils/textCase";
import payrollStyles from "@/features/payroll/components/PayrollScreen.module.css";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import {
  createInitialPayrollRunForm,
  payrollRunService,
} from "@/features/payroll/services/payrollRunService";
import type {
  PayrollRunDetailRecord,
  PayrollRunEditState,
  PayrollRunEntityPreview,
  PayrollRunFormOptions,
  PayrollRunFormValues,
} from "@/features/payroll/types";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { getNextRunName } from "@/features/payroll/utils/payrollRunName";
import { formatPayrollMonth, payrollRunMonthRange } from "@/lib/payrollMonth";

const lstPayrollRunModuleCodes = ["PAYROLL_RUN", "PAYROLL_RUNS", "PAYROLL_PROCESS", "PAYROLL_PROCESSES"];

function formatPayrollMonthLabel(strDate: string) {
  return formatPayrollMonth(strDate, "");
}

/** Edit Payroll Run: the form values of an existing run (its own schedule, month, type and scope). */
function buildFormFromRun(objRun: PayrollRunDetailRecord): PayrollRunFormValues {
  const blnEmployees = objRun.strScopeType === "SelectedEmployee" || objRun.strScopeType === "EmployeeGroup";
  const lstEmployeeIDs = objRun.strScopeType === "EmployeeGroup"
    ? (objRun.lstScopedEmployeeGroup ?? []).map((objEmployee) => objEmployee.intID)
    : objRun.intScopedEmployeeID ? [objRun.intScopedEmployeeID] : [];
  return {
    ...createInitialPayrollRunForm(),
    intPayrollCycleID: objRun.intPayrollCycleID ?? "",
    strRunName: objRun.strRunName ?? "",
    strScopeType: blnEmployees ? "SelectedEmployee" : objRun.strScopeType === "AllocationEntity" ? "AllocationEntity" : "All",
    strProcessFor: blnEmployees ? "SelectedEmployees" : objRun.strScopeType === "AllocationEntity" ? "Entity" : "PayrollGroup",
    intScopedEmployeeID: objRun.intScopedEmployeeID ?? "",
    intScopedAllocationEntityID: objRun.intScopedAllocationEntityID ?? "",
    lstScopedEmployeeIDs: lstEmployeeIDs,
    dtPayrollMonth: String(objRun.dtPayrollMonth || "").slice(0, 10),
    strRunStatus: objRun.strRunStatus,
    blnIsLocked: objRun.blnIsLocked,
    strRemarks: objRun.strRemarks ?? "",
    intRunTypeID: objRun.intRunTypeID ?? "",
    dtPaymentDate: objRun.dtPaymentDate ? String(objRun.dtPaymentDate).slice(0, 10) : "",
    intVariablePayTypeID: objRun.intVariablePayTypeID ?? "",
    intReferencePayrollRunID: objRun.intReferencePayrollRunID ?? "",
  };
}

type PayrollRunEditorPageProps = {
  /** Set = Edit Payroll Run (record uuid of a Draft run); not set = Add Payroll Run. */
  strRunID?: string;
};

export default function PayrollRunEditorPage({ strRunID }: PayrollRunEditorPageProps = {}) {
  const blnEditMode = Boolean(strRunID);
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
  // The name and month last suggested, so a later month / entity change can update the run name.
  const objNameSuggestionRef = useRef({ strName: "", strMonth: "" });
  const [strSuccess, setStrSuccess] = useState("");
  const [objEntityPreview, setObjEntityPreview] = useState<PayrollRunEntityPreview | null>(null);
  const [blnLoadingEntityPreview, setBlnLoadingEntityPreview] = useState(false);
  const [strEntityPreviewError, setStrEntityPreviewError] = useState("");
  const { strMin: strMinMonth, strMax: strMaxMonth } = payrollRunMonthRange();
  const [objEditRun, setObjEditRun] = useState<PayrollRunDetailRecord | null>(null);
  const [objEditState, setObjEditState] = useState<PayrollRunEditState | null>(null);
  // Add needs the add right; Edit the edit right on a Draft run.
  const blnCanLoad = blnEditMode ? canDoAny("edit") : canDoAny("add");
  const blnCanAdd = blnEditMode ? blnCanLoad && Boolean(objEditState?.blnEditable) : blnCanLoad;
  const blnFieldDisabled = blnSaving || blnLoadingOptions || blnRightsLoading || !blnCanAdd;
  // Edit: month / schedule / type / scope only while nothing is linked to the run yet.
  const blnStructuralDisabled = blnFieldDisabled || (blnEditMode && !objEditState?.blnStructuralEditable);

  function updateField<TKey extends keyof PayrollRunFormValues>(
    strField: TKey,
    objValue: PayrollRunFormValues[TKey]
  ) {
    setDicForm((dicPrevious) => ({ ...dicPrevious, [strField]: objValue }));
  }

  function buildSuggestedRunName(
    strPayrollMonth: string,
    intPayrollCycleID: number | "",
    strProcessFor: PayrollRunFormValues["strProcessFor"],
    intEntityID: number | ""
  ) {
    const strMonthLabel = formatPayrollMonthLabel(strPayrollMonth);
    if (!strMonthLabel) {
      return "";
    }
    const dicCycle = objOptions?.lstPayrollCycles.find(
      (dicItem) => dicItem.intID === intPayrollCycleID
    );
    // Entity run: "Nov-2026 Sec 58 Payroll".
    const strEntityName = strProcessFor === "Entity"
      ? objOptions?.lstAllocationEntities?.find((dicEntity) => dicEntity.intID === intEntityID)?.strLabel?.trim()
      : "";
    if (strEntityName) return `${strMonthLabel} ${strEntityName} Payroll`;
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
    if (blnRightsLoading || !blnCanLoad) {
      setBlnLoadingOptions(false);
      return;
    }

    let blnMounted = true;
    setBlnLoadingOptions(true);
    Promise.all([
      payrollRunService.getFormOptions(),
      strRunID ? payrollRunService.getPayrollRunById(strRunID) : Promise.resolve(null),
      strRunID ? payrollRunService.getPayrollRunEditState(strRunID) : Promise.resolve(null),
    ])
      .then(([dicOptions, objRun, objState]) => {
        if (!blnMounted) {
          return;
        }
        setObjOptions(dicOptions);
        if (objRun) {
          setObjEditRun(objRun);
          setObjEditState(objState);
          setDicForm(buildFormFromRun(objRun));
          return;
        }
        const intMonthlyCycleID =
          dicOptions.lstPayrollCycles.find(
            (dicCycle) => dicCycle.strCode === "MONTHLY_APR_01"
          )?.intID ?? dicOptions.lstPayrollCycles[0]?.intID ?? "";
        setDicForm((dicPrevious) => ({
          ...dicPrevious,
          intPayrollCycleID: intMonthlyCycleID,
          // Regular Payroll is the usual run; Separate Payroll is picked when needed.
          intRunTypeID: dicOptions.lstPayrollRunTypeLookups?.find((dicType) => dicType.strValueCode === "REGULAR")?.intID ?? "",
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
  }, [blnRightsLoading, blnCanLoad, strRunID]);

  // The run name follows the month and entity / schedule while it is the suggested one. A name the
  // user typed is kept; only the month inside it moves to the new month.
  useEffect(() => {
    if (!objOptions) return;
    const strSuggested = buildSuggestedRunName(
      dicForm.dtPayrollMonth,
      dicForm.intPayrollCycleID,
      dicForm.strProcessFor,
      dicForm.intScopedAllocationEntityID
    );
    if (!strSuggested) return;
    const { strName: strLastName, strMonth: strLastMonth } = objNameSuggestionRef.current;
    const strMonth = formatPayrollMonthLabel(dicForm.dtPayrollMonth);
    objNameSuggestionRef.current = { strName: strSuggested, strMonth };
    // Edit: the saved name is only changed by a later change on this form.
    if (blnEditMode && !strLastName) return;
    const strNextName = getNextRunName(dicForm.strRunName, strSuggested, strLastName, strMonth, strLastMonth);
    if (strNextName !== dicForm.strRunName) updateField("strRunName", strNextName);
    // Only a change of the month, schedule, scope or entity updates the name, not typing in it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dicForm.dtPayrollMonth, dicForm.intPayrollCycleID, dicForm.strProcessFor, dicForm.intScopedAllocationEntityID, objOptions]);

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
    if (blnEditMode && strRunID) {
      try {
        const { objRun, strMessage } = await payrollRunService.updatePayrollRun(strRunID, dicForm, objEditRun?.dtLastModifiedOn);
        setStrSuccess(
          strMessage ||
            (objRun.blnStructuralChange
              ? t("edit_success_structural", "Payroll run updated. Confirm data readiness and validate again before processing.")
              : t("edit_success", "Payroll run updated successfully."))
        );
        window.setTimeout(() => {
          objRouter.push(`/payroll/runs/${objRun.strRecordUUID || strRunID}`);
        }, 800);
      } catch (objError) {
        setStrError(objError instanceof Error ? objError.message : "Unable to update payroll run.");
      } finally {
        setBlnSaving(false);
      }
      return;
    }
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
      <RunWorkspaceHeader
        strTitle={blnEditMode ? t("edit_run_title", "Edit Payroll Run") : t("add_run_title", "Add Payroll Run")}
        objStatus={null}
        strSubtitle={
          blnEditMode
            ? [objEditRun ? t(`status_${objEditRun.strRunStatus.toLowerCase()}`, objEditRun.strRunStatus.charAt(0) + objEditRun.strRunStatus.slice(1).toLowerCase()) : "", objEditRun?.strRunCode ?? ""].filter(Boolean).join(" · ")
            : undefined
        }
        t={t}
        lstNotices={[
          { strKey: "rights", strSeverity: "warning", objMessage: strRightsError },
          !blnEditMode && !blnCanAdd ? { strKey: "add-access-denied", strSeverity: "warning", objMessage: t("add_access_denied", "Payroll run add access is not available for your user group.") } : null,
          blnEditMode && !blnRightsLoading && !blnCanLoad ? { strKey: "edit-access-denied", strSeverity: "warning", objMessage: t("edit_access_denied", "Payroll run edit access is not available for your user group.") } : null,
          blnEditMode && objEditState && !objEditState.blnEditable ? { strKey: "not-draft", strSeverity: "warning", objMessage: t("edit_not_draft", "Only a Draft payroll run can be edited.") } : null,
          blnEditMode && objEditState?.blnEditable && !objEditState.blnStructuralEditable
            ? {
                strKey: "structural-locked",
                strSeverity: "info",
                objMessage: `${objEditState.strStructuralBlockedMessage ?? t("edit_structural_locked", "Payroll inputs or processing history exist. These run details cannot be changed.")}${objEditState.lstStructuralBlockers.length ? ` (${objEditState.lstStructuralBlockers.join(", ")})` : ""}`,
              }
            : null,
          { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
          { strKey: "success", strSeverity: "success", objMessage: strSuccess, fnDismiss: () => setStrSuccess("") },
        ]}
      >
        <Button
          sx={objWorkspaceButtonSx.outline}
          onClick={() => objRouter.push(blnEditMode ? `/payroll/runs/${strRunID}` : "/payroll/runs")}
          disabled={blnSaving}
          controlId="payroll.run-editor.back.button"
          startIcon={blnEditMode ? undefined : <ArrowBackRoundedIcon />}
        >
          {blnEditMode ? tCommon("cancel", "Cancel") : t("back", "Back")}
        </Button>
        {blnCanAdd ? <Button
          sx={objWorkspaceButtonSx.primary}
          onClick={saveRun}
          disabled={blnFieldDisabled}
          controlId="payroll.run-editor.save.button"
        >
          {blnSaving ? tCommon("processing", "Processing...") : blnEditMode ? t("save_changes", "Save Changes") : tCommon("save", "Save")}
        </Button> : null}
      </RunWorkspaceHeader>

      <Box sx={objWorkspaceCardSx} data-testid="payroll.run-editor.run-details.card">
        <Typography sx={{ ...objCardTitleSx, mb: 2 }}>{t("run_details_title", "Run Details")}</Typography>
        <Stack spacing={1.5}>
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
              disabled={blnStructuralDisabled}
              fullWidth
              helperText={t(
                "payroll_cycle_help",
                "Select the payroll schedule that defines the employee group, payroll frequency and payroll cut-off day for this payroll run."
              )}
            />
            <TextField
              type="month"
              label={t("payroll_month", "Payroll Month")}
              value={dicForm.dtPayrollMonth.slice(0, 7)}
              onChange={(objEvent) => updateField("dtPayrollMonth", objEvent.target.value ? `${objEvent.target.value}-01` : "")}
              InputLabelProps={{ shrink: true }}
              inputProps={{ min: strMinMonth, max: strMaxMonth }}
              disabled={blnStructuralDisabled}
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
              disabled={blnStructuralDisabled}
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
                disabled={blnStructuralDisabled}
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
                disabled={blnStructuralDisabled}
                controlId="payroll.run-editor.payment-date.input"
                fullWidth
              />
            ) : null}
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
              disabled={blnStructuralDisabled}
              fullWidth
            >
              <MenuItem value="Entity">{t("scope_entity", "Entity")}</MenuItem>
              <MenuItem value="PayrollGroup">{t("scope_payroll_group", "Payroll Group")}</MenuItem>
              <MenuItem value="AllEmployees">{t("scope_all", "All Employees")}</MenuItem>
              <MenuItem value="SelectedEmployees">{t("scope_selected_employee", "Selected Employees")}</MenuItem>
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
                disabled={blnStructuralDisabled}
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
                disabled={blnStructuralDisabled || dicForm.strScopeType !== "SelectedEmployee"}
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
              label={t("run_name_column", "Run Name")}
              value={dicForm.strRunName}
              onChange={(objEvent) => updateField("strRunName", toNameCase(objEvent.target.value))}
              disabled={blnFieldDisabled}
              controlId="payroll.run-editor.run-name.input"
              helperText={t("run_name_help", "Filled from the payroll month and entity or schedule. You can change it.")}
              fullWidth
            />
            <TextField
              label={t("remarks_optional", "Remarks (optional)")}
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
      </Box>
      {blnEditMode ? (
        <RunHintStrip strText={t("edit_structural_note", "Changing the period, scope, schedule or run type requires data readiness confirmation and validation again.")} />
      ) : null}
    </Stack>
  );
}
