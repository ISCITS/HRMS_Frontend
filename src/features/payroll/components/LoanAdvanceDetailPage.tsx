"use client";

import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DoneAllRoundedIcon from "@mui/icons-material/DoneAllRounded";
import PaymentsRoundedIcon from "@mui/icons-material/PaymentsRounded";
import PrintRoundedIcon from "@mui/icons-material/PrintRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import UndoRoundedIcon from "@mui/icons-material/UndoRounded";
import { Alert, Autocomplete, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, Step, StepLabel, Stepper, Tab, Tabs, TextField, Typography } from "@mui/material";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import PageNotices, { type PageNoticeInput } from "@/Common/components/PageNotices";
import { DetailPageHeader } from "@/components/master/MasterListUi";
import type { MenuItem as AuthMenuItem } from "@/models/AuthModels";

import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import BlockingLoader from "@/components/shared/BlockingLoader";
import FileUploadPanel from "@/components/shared/files/FileUploadPanel";
import LoanAdvanceStatusBadge from "@/features/payroll/components/LoanAdvanceStatusBadge";
import LoanPrepaymentTab from "@/features/payroll/components/LoanPrepaymentTab";
import styles from "@/features/payroll/components/PayrollScreen.module.css";
import { employeeService } from "@/features/employee/services/employeeService";
import type { EmployeeListRecord } from "@/features/employee/types";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import { createInitialLoanAdvanceForm, loanAdvanceService, toLoanAdvanceForm } from "@/features/payroll/services/loanAdvanceService";
import type { LoanAdvanceCategoryRecord, LoanAdvanceFormValues, LoanAdvanceRecord, LoanAdvanceScheduleRecord } from "@/features/payroll/types";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { authApiService } from "@/services/auth/AuthApiService";
import { formatPayrollMonth } from "@/lib/payrollMonth";

const lstModuleCodes = ["PAYROLL_LOANS_ADVANCES", "LOANS_ADVANCES", "LOANS_AND_ADVANCES"];
const lstEssModuleCodes = ["ESS_LOANS_ADVANCES", "ESS_LOANS_AND_ADVANCES", "LOANS_ADVANCES", "LOANS_AND_ADVANCES"];
const lstWorkflow = ["draft", "pending_approval", "approved", "disbursed", "active", "closed"];
const lstReadonlyStatuses = ["approved", "disbursed", "active", "closed", "rejected", "cancelled", "pending_approval"];
const lstDirectActionScheduleStatuses = ["pending", "partial"];

const dicPayrollActionAliases: Record<string, string[]> = {
  view: ["loan_adv_view"],
  create: ["loan_adv_create"],
  edit: ["loan_adv_edit"],
  submit: ["loan_adv_submit"],
  approve: ["loan_adv_approve"],
  reject: ["loan_adv_reject"],
  disburse: ["loan_adv_disburse"],
  scheduleView: ["loan_adv_schedule_view"],
  manualRecovery: ["loan_adv_manual_recovery"],
  skipInstallment: ["loan_adv_skip_installment"],
  adjustSchedule: ["loan_adv_adjust_schedule"],
  prepay: ["loan_adv_prepay"],
  prepayAdd: ["loan_adv_prepay_add"],
  close: ["loan_adv_close"],
  cancel: ["loan_adv_cancel"],
  export: ["loan_adv_export"],
};

const dicEssActionAliases: Record<string, string[]> = {
  view: ["view", "list", "ess_loan_adv_view"],
  create: ["create", "add", "ess_loan_adv_create"],
  edit: ["edit", "ess_loan_adv_edit"],
  submit: ["submit", "ess_loan_adv_submit"],
  cancel: ["cancel", "delete", "ess_loan_adv_cancel"],
};

type ActionDialogState = {
  strAction: string;
  strTitle: string;
  blnNeedsAmount?: boolean;
  blnNeedsDisbursement?: boolean;
  blnNeedsManualRecovery?: boolean;
  blnNeedsScheduleAdjustment?: boolean;
  blnNeedsScheduleRow?: boolean;
  blnNeedsReason?: boolean;
} | null;

type ActionValues = {
  decApprovedAmount: string;
  dtDisbursementDate: string;
  strPaymentMode: string;
  strTransactionReferenceNo: string;
  strRemarks: string;
  strReason: string;
  intScheduleID: string;
  dtRecoveryDate: string;
  decPrincipalAmount: string;
  decInterestAmount: string;
  dtPayrollMonth: string;
  decPrincipalDueAmount: string;
  decActualInterestAmount: string;
  decTaxablePerquisiteAmount: string;
};

type LoanAdvanceFieldErrorKey =
  | "intEmployeeID"
  | "intCategoryID"
  | "dtRequestDate"
  | "decRequestedAmount"
  | "dtRecoveryStartMonth"
  | "intNumberOfInstallments"
  | "strReason";

function formatCurrency(decValue?: number | null) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(decValue || 0));
}

function formatDate(strValue?: string | null) {
  return strValue ? strValue.slice(0, 10) : "-";
}

function addMonths(strDate: string, intMonths: number) {
  const objDate = strDate ? new Date(strDate) : new Date();
  objDate.setDate(1);
  objDate.setMonth(objDate.getMonth() + intMonths);
  return objDate.toISOString().slice(0, 10);
}

function buildSchedulePreview(dicValues: LoanAdvanceFormValues, objPolicy: LoanAdvanceCategoryRecord | null): LoanAdvanceScheduleRecord[] {
  const decAmount = Number(dicValues.decApprovedAmount || dicValues.decRequestedAmount || 0);
  const intInstallments = Math.max(1, Number(dicValues.intNumberOfInstallments || 1));
  const decRate = objPolicy?.blnInterestApplicable ? Number(objPolicy.decCompanyInterestRatePercent || 0) / 1200 : 0;
  const decBenchmarkRate = objPolicy?.blnPerquisiteTaxApplicable ? Number(objPolicy.decBenchmarkInterestRatePercent || 0) / 1200 : 0;
  const decEnteredInstallment = Number(dicValues.decInstallmentAmount || 0);
  const decBaseInstallment = decEnteredInstallment > 0 ? decEnteredInstallment : Math.ceil(decAmount / intInstallments);
  let decOpening = decAmount;
  return Array.from({ length: intInstallments }).map((_, intIndex) => {
    const decInterest = Math.round(decOpening * decRate);
    const decBenchmarkInterest = Math.round(decOpening * decBenchmarkRate);
    const decPrincipal = intIndex === intInstallments - 1 ? decOpening : Math.min(decOpening, decBaseInstallment);
    const decTaxable = Math.max(0, decBenchmarkInterest - decInterest);
    const decClosing = Math.max(0, decOpening - decPrincipal);
    const objRow = {
      intID: intIndex + 1,
      intInstallmentNo: intIndex + 1,
      dtPayrollMonth: addMonths(dicValues.dtRecoveryStartMonth, intIndex),
      decOpeningPrincipalBalance: decOpening,
      decPrincipalDueAmount: decPrincipal,
      decActualInterestAmount: decInterest,
      decBenchmarkInterestAmount: decBenchmarkInterest,
      decTaxablePerquisiteAmount: decTaxable,
      decTotalDueAmount: decPrincipal + decInterest,
      decRecoveredTotalAmount: 0,
      decClosingPrincipalBalance: decClosing,
      strScheduleStatus: "preview",
    };
    decOpening = decClosing;
    return objRow;
  });
}

function getEmployeeLabel(objEmployee: EmployeeListRecord) {
  return objEmployee.strEmployeeCode ? `${objEmployee.strFullName} (${objEmployee.strEmployeeCode})` : objEmployee.strFullName;
}

function toLabelKey(strValue?: string | null) {
  return (strValue || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function getScheduleOutstanding(objSchedule?: LoanAdvanceScheduleRecord | null) {
  const decPrincipalDue = Number(objSchedule?.decPrincipalDueAmount || 0);
  const decInterestDue = Math.max(0, Number(objSchedule?.decTotalDueAmount || 0) - decPrincipalDue);
  return {
    decPrincipalOutstanding: Math.max(0, decPrincipalDue - Number(objSchedule?.decRecoveredPrincipalAmount || 0)),
    decInterestOutstanding: Math.max(0, decInterestDue - Number(objSchedule?.decRecoveredInterestAmount || 0)),
  };
}

function hasMenuRoute(lstItems: AuthMenuItem[], strRoute: string): boolean {
  return lstItems.some((objItem) => objItem.strRoute === strRoute || hasMenuRoute(objItem.lstChildren, strRoute));
}

export default function LoanAdvanceDetailPage({ strLoanAdvanceID, strMode = "payroll" }: { /** record_uuid from the URL; the internal id is never routed on. */ strLoanAdvanceID?: string; strMode?: "payroll" | "ess" }) {
  const objRouter = useRouter();
  const { t, blnLoadingLabels, strLabelError } = useModuleLabels("loans-advances");
  const { blnLoading: blnRightsLoading, strError: strRightsError, canDoAny, canViewAny } = useModuleActionAccess(strMode === "ess" ? lstEssModuleCodes : lstModuleCodes);
  const [objRecord, setObjRecord] = useState<LoanAdvanceRecord | null>(null);
  const [dicValues, setDicValues] = useState<LoanAdvanceFormValues>(() => createInitialLoanAdvanceForm());
  const [lstEmployees, setLstEmployees] = useState<EmployeeListRecord[]>([]);
  const [lstCategories, setLstCategories] = useState<LoanAdvanceCategoryRecord[]>([]);
  const [lstExistingLoans, setLstExistingLoans] = useState<LoanAdvanceRecord[]>([]);
  const [objPolicy, setObjPolicy] = useState<LoanAdvanceCategoryRecord | null>(null);
  const [intTab, setIntTab] = useState(0);
  const [blnLoading, setBlnLoading] = useState(Boolean(strLoanAdvanceID));
  const [blnHasMenuFallbackAccess, setBlnHasMenuFallbackAccess] = useState(false);
  const [blnSaving, setBlnSaving] = useState(false);
  const [strError, setStrError] = useState("");
  const [strSuccess, setStrSuccess] = useState("");
  const [blnShowFieldErrors, setBlnShowFieldErrors] = useState(false);
  const [objActionDialog, setObjActionDialog] = useState<ActionDialogState>(null);
  const [dicActionValues, setDicActionValues] = useState<ActionValues>({
    decApprovedAmount: "",
    dtDisbursementDate: "",
    strPaymentMode: "",
    strTransactionReferenceNo: "",
    strRemarks: "",
    strReason: "",
    intScheduleID: "",
    dtRecoveryDate: "",
    decPrincipalAmount: "",
    decInterestAmount: "",
    dtPayrollMonth: "",
    decPrincipalDueAmount: "",
    decActualInterestAmount: "",
    decTaxablePerquisiteAmount: "",
  });

  const blnIsEssMode = strMode === "ess";
  const canLoanAction = (strAction: keyof typeof dicPayrollActionAliases) =>
    (blnIsEssMode ? dicEssActionAliases[strAction] : dicPayrollActionAliases[strAction])?.some((strAlias) => canDoAny(strAlias)) ?? false;
  const blnCanView = blnHasMenuFallbackAccess || canViewAny() || canLoanAction("view");
  const blnCanEdit = canLoanAction("edit");
  const blnCanAdd = canLoanAction("create");
  const blnCanSubmit = canLoanAction("submit");
  const blnCanApprove = canLoanAction("approve");
  const blnCanReject = canLoanAction("reject");
  const blnCanDisburse = canLoanAction("disburse");
  const blnCanScheduleView = canLoanAction("scheduleView");
  const blnCanManualRecovery = canLoanAction("manualRecovery");
  const blnCanSkipInstallment = canLoanAction("skipInstallment");
  const blnCanAdjustSchedule = canLoanAction("adjustSchedule");
  const blnCanPrepay = canLoanAction("prepay");
  const blnCanAddPrepayment = canLoanAction("prepayAdd");
  const blnCanClose = canLoanAction("close");
  const blnCanCancel = canLoanAction("cancel");
  const strStatus = objRecord?.strWorkflowStatus || "draft";
  // Rights decide the mode, not the URL: someone holding the edit right opens an editable form,
  // someone holding only view opens the same screen read-only. A workflow status that locks the
  // record still wins over both - that is record state, not a permission.
  const blnReadonly =
    Boolean(objRecord && lstReadonlyStatuses.includes(strStatus)) ||
    (strLoanAdvanceID ? !blnCanEdit : !blnCanAdd);
  const objSelectedEmployee = useMemo(() => lstEmployees.find((objEmployee) => objEmployee.intID === Number(dicValues.intEmployeeID)) || null, [lstEmployees, dicValues.intEmployeeID]);
  const lstFilteredCategories = useMemo(() => lstCategories.filter((objCategory) => objCategory.strRequestType === dicValues.strRequestType), [lstCategories, dicValues.strRequestType]);
  const lstSchedulePreview = useMemo(() => buildSchedulePreview(dicValues, objPolicy), [dicValues, objPolicy]);
  const lstSchedule = objRecord?.lstSchedule?.length ? objRecord.lstSchedule : lstSchedulePreview;
  const lstDirectActionSchedules = useMemo(() => lstSchedule.filter((objSchedule) => lstDirectActionScheduleStatuses.includes(objSchedule.strScheduleStatus)), [lstSchedule]);
  const objSelectedActionSchedule = useMemo(() => lstDirectActionSchedules.find((objSchedule) => objSchedule.intID === Number(dicActionValues.intScheduleID)) || null, [lstDirectActionSchedules, dicActionValues.intScheduleID]);
  const objSelectedScheduleOutstanding = useMemo(() => getScheduleOutstanding(objSelectedActionSchedule), [objSelectedActionSchedule]);
  useEffect(() => {
    let blnMounted = true;

    async function loadMenuFallback() {
      try {
        const objMenu = await authApiService.getMenu();
        if (!blnMounted) {
          return;
        }
        setBlnHasMenuFallbackAccess(
          hasMenuRoute(
            objMenu.Data.lstMenuItems ?? [],
            blnIsEssMode ? "/ess/loans-advances" : "/payroll/loans-advances",
          ),
        );
      } catch {
        if (blnMounted) {
          setBlnHasMenuFallbackAccess(false);
        }
      }
    }

    void loadMenuFallback();
    return () => {
      blnMounted = false;
    };
  }, [blnIsEssMode]);

  const blnHasActiveWarning = useMemo(() => {
    if (!dicValues.intEmployeeID) return false;
    return lstExistingLoans.some((objLoan) =>
      objLoan.intID !== objRecord?.intID &&
      objLoan.intEmployeeID === Number(dicValues.intEmployeeID) &&
      ["pending_approval", "approved", "disbursed", "active"].includes(objLoan.strWorkflowStatus)
    );
  }, [dicValues.intEmployeeID, lstExistingLoans, objRecord?.intID]);
  const intWorkflowStep = Math.max(0, lstWorkflow.indexOf(strStatus === "sent_back" ? "draft" : strStatus));

  async function loadRecord() {
    if (!strLoanAdvanceID) return;
    setBlnLoading(true);
    setStrError("");
    try {
      const objNextRecord = await (blnIsEssMode ? loanAdvanceService.getEssLoan(strLoanAdvanceID) : loanAdvanceService.getLoan(strLoanAdvanceID));
      setObjRecord(objNextRecord);
      setDicValues(toLoanAdvanceForm(objNextRecord));
      setObjPolicy(objNextRecord.objCategory || null);
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : t("error_load_detail", "Unable to load loan or advance."));
    } finally {
      setBlnLoading(false);
    }
  }

  useEffect(() => {
    if (blnRightsLoading || !blnCanView) return;
    void loadRecord();
    Promise.all([
      blnIsEssMode ? Promise.resolve([]) : employeeService.getEmployees().catch(() => []),
      (blnIsEssMode ? loanAdvanceService.listEssCategories() : loanAdvanceService.listCategories()).catch(() => []),
      (blnIsEssMode ? loanAdvanceService.listEssLoans() : loanAdvanceService.listLoans()).catch(() => []),
    ]).then(([lstEmployeeRows, lstCategoryRows, lstLoanRows]) => {
      setLstEmployees(lstEmployeeRows);
      setLstCategories(lstCategoryRows);
      setLstExistingLoans(lstLoanRows);
    });
  }, [blnRightsLoading, blnCanView, strLoanAdvanceID, blnIsEssMode]);

  useEffect(() => {
    if (!dicValues.intCategoryID) {
      setObjPolicy(null);
      return;
    }
    (blnIsEssMode ? loanAdvanceService.getEssCategoryPolicy(Number(dicValues.intCategoryID)) : loanAdvanceService.getCategoryPolicy(Number(dicValues.intCategoryID))).then(setObjPolicy).catch(() => {
      setObjPolicy(lstCategories.find((objCategory) => objCategory.intID === Number(dicValues.intCategoryID)) || null);
    });
  }, [dicValues.intCategoryID, lstCategories, blnIsEssMode]);

  function updateValue<TKey extends keyof LoanAdvanceFormValues>(strKey: TKey, objValue: LoanAdvanceFormValues[TKey]) {
    setDicValues((dicPrevious) => ({ ...dicPrevious, [strKey]: objValue }));
  }

  const dicFieldErrors = useMemo<Record<LoanAdvanceFieldErrorKey, string>>(() => {
    const dicErrors = {
      intEmployeeID: "",
      intCategoryID: "",
      dtRequestDate: "",
      decRequestedAmount: "",
      dtRecoveryStartMonth: "",
      intNumberOfInstallments: "",
      strReason: "",
    };

    if (!blnIsEssMode && !dicValues.intEmployeeID && !dicValues.strEmployeeCode.trim()) {
      dicErrors.intEmployeeID = t("validation_employee_required", "Employee is required.");
    }
    if (!dicValues.intCategoryID) {
      dicErrors.intCategoryID = t("validation_category_required", "Category is required.");
    }
    if (!dicValues.dtRequestDate) {
      dicErrors.dtRequestDate = t("validation_request_date_required", "Request date is required.");
    }
    if (Number(dicValues.decRequestedAmount || 0) <= 0) {
      dicErrors.decRequestedAmount = t("validation_amount_required", "Requested amount must be greater than zero.");
    } else if (objPolicy?.decMaxRequestAmount && Number(dicValues.decRequestedAmount) > objPolicy.decMaxRequestAmount) {
      dicErrors.decRequestedAmount = t("validation_amount_policy", "Requested amount exceeds category policy.");
    }
    if (!dicValues.dtRecoveryStartMonth) {
      dicErrors.dtRecoveryStartMonth = t("validation_recovery_start_month_required", "Recovery start month is required.");
    }
    if (Number(dicValues.intNumberOfInstallments || 0) <= 0) {
      dicErrors.intNumberOfInstallments = t("validation_installments_required", "Installments must be greater than zero.");
    } else if (objPolicy?.intMaxInstallments && Number(dicValues.intNumberOfInstallments) > objPolicy.intMaxInstallments) {
      dicErrors.intNumberOfInstallments = t("validation_installment_policy", "Installments exceed category policy.");
    }
    if (!dicValues.strReason.trim()) {
      dicErrors.strReason = t("validation_reason_required", "Reason is required.");
    }

    return dicErrors;
  }, [blnIsEssMode, dicValues, objPolicy, t]);

  function getFieldError(strField: LoanAdvanceFieldErrorKey) {
    if (!blnShowFieldErrors) {
      return "";
    }
    return dicFieldErrors[strField];
  }

  function validateForm() {
    const strFirstFieldError = Object.values(dicFieldErrors).find(Boolean);
    if (strFirstFieldError) return strFirstFieldError;
    return "";
  }

  async function saveRecord(blnSubmit = false) {
    setBlnShowFieldErrors(true);
    const strValidation = validateForm();
    if (strValidation) {
      setStrError(strValidation);
      return null;
    }
    setBlnSaving(true);
    setStrError("");
    setStrSuccess("");
    try {
      const objSnapshot = { lstPreviewSchedule: lstSchedulePreview, objPolicy };
      const objSaved = strLoanAdvanceID
        ? await (blnIsEssMode ? loanAdvanceService.updateEssLoan(strLoanAdvanceID, dicValues, objSnapshot) : loanAdvanceService.updateLoan(strLoanAdvanceID, dicValues, objSnapshot))
        : await (blnIsEssMode ? loanAdvanceService.createEssLoan(dicValues, objSnapshot) : loanAdvanceService.createLoan(dicValues, objSnapshot));
      const objFinal = blnSubmit ? await (blnIsEssMode ? loanAdvanceService.essAction(objSaved.strRecordUUID, "submit") : loanAdvanceService.action(objSaved.strRecordUUID, "submit")) : objSaved;
      setObjRecord(objFinal);
      setDicValues(toLoanAdvanceForm(objFinal));
      setBlnShowFieldErrors(false);
      setStrSuccess(blnSubmit ? t("message_submitted", "Request submitted for approval.") : t("message_saved", "Request saved."));
      if (!strLoanAdvanceID) objRouter.replace(blnIsEssMode ? `/ess/loans-advances/${objFinal.strRecordUUID}` : `/payroll/loans-advances/${objFinal.strRecordUUID}`);
      return objFinal;
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : t("error_save", "Unable to save loan or advance."));
      return null;
    } finally {
      setBlnSaving(false);
    }
  }

  async function runAction() {
    if (!objRecord || !objActionDialog) return;
    if (objActionDialog.blnNeedsScheduleRow && !dicActionValues.intScheduleID) {
      setStrError(t("validation_installment_required", "Installment is required."));
      return;
    }
    if (objActionDialog.blnNeedsReason && !dicActionValues.strReason.trim()) {
      setStrError(t("validation_reason_required", "Reason is required."));
      return;
    }
    if (objActionDialog.blnNeedsManualRecovery && !dicActionValues.dtRecoveryDate) {
      setStrError(t("validation_recovery_date_required", "Recovery date is required."));
      return;
    }
    if (objActionDialog.blnNeedsManualRecovery && Number(dicActionValues.decPrincipalAmount || 0) <= 0 && Number(dicActionValues.decInterestAmount || 0) <= 0) {
      setStrError(t("validation_recovery_amount_required", "Principal or interest recovery amount is required."));
      return;
    }
    if (objActionDialog.blnNeedsManualRecovery && Number(dicActionValues.decPrincipalAmount || 0) > objSelectedScheduleOutstanding.decPrincipalOutstanding) {
      setStrError(t("validation_principal_recovery_limit", "Principal recovery cannot exceed the selected installment principal outstanding."));
      return;
    }
    if (objActionDialog.blnNeedsManualRecovery && Number(dicActionValues.decInterestAmount || 0) > objSelectedScheduleOutstanding.decInterestOutstanding) {
      setStrError(t("validation_interest_recovery_limit", "Interest recovery cannot exceed the selected installment interest outstanding."));
      return;
    }
    if (objActionDialog.blnNeedsScheduleAdjustment && !dicActionValues.dtPayrollMonth && dicActionValues.decPrincipalDueAmount === "" && dicActionValues.decActualInterestAmount === "" && dicActionValues.decTaxablePerquisiteAmount === "") {
      setStrError(t("validation_adjustment_required", "At least one schedule adjustment value is required."));
      return;
    }
    setBlnSaving(true);
    setStrError("");
    setStrSuccess("");
    try {
      const objPayload = objActionDialog.blnNeedsManualRecovery ? {
        intScheduleID: Number(dicActionValues.intScheduleID),
        dtRecoveryDate: dicActionValues.dtRecoveryDate,
        decPrincipalAmount: dicActionValues.decPrincipalAmount ? Number(dicActionValues.decPrincipalAmount) : 0,
        decInterestAmount: dicActionValues.decInterestAmount ? Number(dicActionValues.decInterestAmount) : 0,
        strPaymentMode: dicActionValues.strPaymentMode || undefined,
        strTransactionReferenceNo: dicActionValues.strTransactionReferenceNo || undefined,
        strRemarks: dicActionValues.strRemarks || undefined,
      } : objActionDialog.blnNeedsScheduleRow ? {
        intScheduleID: Number(dicActionValues.intScheduleID),
        dtPayrollMonth: objActionDialog.blnNeedsScheduleAdjustment && dicActionValues.dtPayrollMonth ? `${dicActionValues.dtPayrollMonth}-01` : undefined,
        decPrincipalDueAmount: objActionDialog.blnNeedsScheduleAdjustment && dicActionValues.decPrincipalDueAmount !== "" ? Number(dicActionValues.decPrincipalDueAmount) : undefined,
        decActualInterestAmount: objActionDialog.blnNeedsScheduleAdjustment && dicActionValues.decActualInterestAmount !== "" ? Number(dicActionValues.decActualInterestAmount) : undefined,
        decTaxablePerquisiteAmount: objActionDialog.blnNeedsScheduleAdjustment && dicActionValues.decTaxablePerquisiteAmount !== "" ? Number(dicActionValues.decTaxablePerquisiteAmount) : undefined,
        strRemarks: dicActionValues.strRemarks || undefined,
        strReason: dicActionValues.strReason || undefined,
      } : {
        decApprovedAmount: dicActionValues.decApprovedAmount ? Number(dicActionValues.decApprovedAmount) : undefined,
        dtDisbursementDate: dicActionValues.dtDisbursementDate || undefined,
        strPaymentMode: dicActionValues.strPaymentMode || undefined,
        strTransactionReferenceNo: dicActionValues.strTransactionReferenceNo || undefined,
        strRemarks: dicActionValues.strRemarks || undefined,
        strReason: dicActionValues.strReason || undefined,
      };
      const objNextRecord = blnIsEssMode && ["submit", "cancel"].includes(objActionDialog.strAction)
        ? await loanAdvanceService.essAction(objRecord.strRecordUUID, objActionDialog.strAction as "submit" | "cancel", objPayload)
        : await loanAdvanceService.action(objRecord.strRecordUUID, objActionDialog.strAction, objPayload);
      setObjRecord(objNextRecord);
      setDicValues(toLoanAdvanceForm(objNextRecord));
      setObjActionDialog(null);
      setStrSuccess(t("message_action_done", "Workflow action completed."));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : t("error_action", "Unable to complete workflow action."));
    } finally {
      setBlnSaving(false);
    }
  }

  function openAction(objNextDialog: ActionDialogState) {
    const objDefaultSchedule = lstDirectActionSchedules[0] || null;
    setDicActionValues({
      decApprovedAmount: objNextDialog?.blnNeedsAmount ? String(objRecord?.decApprovedAmount || objRecord?.decRequestedAmount || dicValues.decRequestedAmount || "") : "",
      dtDisbursementDate: objNextDialog?.blnNeedsDisbursement ? new Date().toISOString().slice(0, 10) : "",
      strPaymentMode: "",
      strTransactionReferenceNo: "",
      strRemarks: "",
      strReason: "",
      intScheduleID: objNextDialog?.blnNeedsScheduleRow && objDefaultSchedule ? String(objDefaultSchedule.intID) : "",
      dtRecoveryDate: objNextDialog?.blnNeedsManualRecovery ? new Date().toISOString().slice(0, 10) : "",
      decPrincipalAmount: "",
      decInterestAmount: "",
      dtPayrollMonth: objNextDialog?.blnNeedsScheduleAdjustment && objDefaultSchedule ? formatDate(objDefaultSchedule.dtPayrollMonth).slice(0, 7) : "",
      decPrincipalDueAmount: objNextDialog?.blnNeedsScheduleAdjustment && objDefaultSchedule ? String(objDefaultSchedule.decPrincipalDueAmount || 0) : "",
      decActualInterestAmount: objNextDialog?.blnNeedsScheduleAdjustment && objDefaultSchedule ? String(objDefaultSchedule.decActualInterestAmount || 0) : "",
      decTaxablePerquisiteAmount: objNextDialog?.blnNeedsScheduleAdjustment && objDefaultSchedule ? String(objDefaultSchedule.decTaxablePerquisiteAmount || 0) : "",
    });
    setObjActionDialog(objNextDialog);
  }

  function updateActionSchedule(strScheduleID: string) {
    const objSchedule = lstDirectActionSchedules.find((objRow) => objRow.intID === Number(strScheduleID)) || null;
    setDicActionValues((dicPrevious) => ({
      ...dicPrevious,
      intScheduleID: strScheduleID,
      dtPayrollMonth: objActionDialog?.blnNeedsScheduleAdjustment && objSchedule ? formatDate(objSchedule.dtPayrollMonth).slice(0, 7) : dicPrevious.dtPayrollMonth,
      decPrincipalDueAmount: objActionDialog?.blnNeedsScheduleAdjustment && objSchedule ? String(objSchedule.decPrincipalDueAmount || 0) : dicPrevious.decPrincipalDueAmount,
      decActualInterestAmount: objActionDialog?.blnNeedsScheduleAdjustment && objSchedule ? String(objSchedule.decActualInterestAmount || 0) : dicPrevious.decActualInterestAmount,
      decTaxablePerquisiteAmount: objActionDialog?.blnNeedsScheduleAdjustment && objSchedule ? String(objSchedule.decTaxablePerquisiteAmount || 0) : dicPrevious.decTaxablePerquisiteAmount,
    }));
  }

  function renderWorkflowActions() {
    if (blnIsEssMode) {
      if (!objRecord) {
        return (
          <>
            {blnCanAdd ? <Button className={styles.primaryButton} startIcon={<SaveRoundedIcon />} onClick={() => void saveRecord(false)}>{t("button_save_draft", "Save Draft")}</Button> : null}
            {blnCanAdd && blnCanSubmit ? <Button className={styles.primaryButton} startIcon={<SendRoundedIcon />} onClick={() => void saveRecord(true)}>{t("button_submit", "Submit for Approval")}</Button> : null}
            <Button className={styles.secondaryButton} startIcon={<CloseRoundedIcon />} onClick={() => objRouter.push("/ess/loans-advances")}>{t("cancel", "Cancel")}</Button>
          </>
        );
      }
      if (["draft", "sent_back"].includes(strStatus)) {
        return (
          <>
            {blnCanEdit ? <Button className={styles.primaryButton} startIcon={<SaveRoundedIcon />} onClick={() => void saveRecord(false)}>{t("button_save_draft", "Save Draft")}</Button> : null}
            {blnCanSubmit ? <Button className={styles.primaryButton} startIcon={<SendRoundedIcon />} onClick={() => openAction({ strAction: "submit", strTitle: t("button_submit", "Submit for Approval") })}>{t("button_submit", "Submit for Approval")}</Button> : null}
            {blnCanCancel ? <Button className={styles.secondaryButton} startIcon={<CloseRoundedIcon />} onClick={() => openAction({ strAction: "cancel", strTitle: t("button_cancel_request", "Cancel Request"), blnNeedsReason: true })}>{t("cancel", "Cancel")}</Button> : null}
          </>
        );
      }
      return <Button className={styles.secondaryButton} startIcon={<PrintRoundedIcon />} onClick={() => window.print()}>{t("button_print", "Print")}</Button>;
    }
    if (!objRecord) {
      return (
        <>
          {blnCanAdd ? <Button className={styles.primaryButton} startIcon={<SaveRoundedIcon />} onClick={() => void saveRecord(false)}>{t("button_save_draft", "Save Draft")}</Button> : null}
          {blnCanAdd && blnCanSubmit ? <Button className={styles.primaryButton} startIcon={<SendRoundedIcon />} onClick={() => void saveRecord(true)}>{t("button_submit", "Submit for Approval")}</Button> : null}
          <Button className={styles.secondaryButton} startIcon={<CloseRoundedIcon />} onClick={() => objRouter.push("/payroll/loans-advances")}>{t("cancel", "Cancel")}</Button>
        </>
      );
    }
    if (["draft", "sent_back"].includes(strStatus)) {
      return (
        <>
          {blnCanEdit ? <Button className={styles.primaryButton} startIcon={<SaveRoundedIcon />} onClick={() => void saveRecord(false)}>{t("button_save_draft", "Save Draft")}</Button> : null}
          {blnCanSubmit ? <Button className={styles.primaryButton} startIcon={<SendRoundedIcon />} onClick={() => openAction({ strAction: "submit", strTitle: t("button_submit", "Submit for Approval") })}>{t("button_submit", "Submit for Approval")}</Button> : null}
          {blnCanCancel ? <Button className={styles.secondaryButton} startIcon={<CloseRoundedIcon />} onClick={() => openAction({ strAction: "cancel", strTitle: t("button_cancel_request", "Cancel Request"), blnNeedsReason: true })}>{t("cancel", "Cancel")}</Button> : null}
        </>
      );
    }
    if (strStatus === "pending_approval") {
      return (
        <>
          {blnCanApprove ? <Button className={styles.primaryButton} startIcon={<CheckCircleRoundedIcon />} onClick={() => openAction({ strAction: "approve", strTitle: t("button_approve", "Approve"), blnNeedsAmount: true })}>{t("button_approve", "Approve")}</Button> : null}
          {blnCanReject ? <Button className={styles.secondaryButton} startIcon={<CloseRoundedIcon />} onClick={() => openAction({ strAction: "reject", strTitle: t("button_reject", "Reject"), blnNeedsReason: true })}>{t("button_reject", "Reject")}</Button> : null}
          {blnCanApprove ? <Button className={styles.secondaryButton} startIcon={<UndoRoundedIcon />} onClick={() => openAction({ strAction: "send-back", strTitle: t("button_send_back", "Send Back"), blnNeedsReason: true })}>{t("button_send_back", "Send Back")}</Button> : null}
        </>
      );
    }
    if (strStatus === "approved") {
      return (
        <>
          {blnCanDisburse ? <Button className={styles.primaryButton} startIcon={<PaymentsRoundedIcon />} onClick={() => openAction({ strAction: "disburse", strTitle: t("button_disburse", "Mark as Disbursed"), blnNeedsDisbursement: true })}>{t("button_disburse", "Mark as Disbursed")}</Button> : null}
          {blnCanCancel ? <Button className={styles.secondaryButton} startIcon={<CloseRoundedIcon />} onClick={() => openAction({ strAction: "cancel", strTitle: t("button_cancel_request", "Cancel Request"), blnNeedsReason: true })}>{t("cancel", "Cancel")}</Button> : null}
        </>
      );
    }
    if (["disbursed", "active"].includes(strStatus)) {
      return (
        <>
          {blnCanScheduleView ? <Button className={styles.secondaryButton} onClick={() => setIntTab(3)}>{t("button_view_schedule", "View Schedule")}</Button> : null}
          {blnCanManualRecovery ? <Button className={styles.secondaryButton} disabled={!lstDirectActionSchedules.length} onClick={() => openAction({ strAction: "manual-recovery", strTitle: t("button_manual_recovery", "Manual Recovery"), blnNeedsManualRecovery: true, blnNeedsScheduleRow: true })}>{t("button_manual_recovery", "Manual Recovery")}</Button> : null}
          {blnCanSkipInstallment ? <Button className={styles.secondaryButton} disabled={!lstDirectActionSchedules.length} onClick={() => openAction({ strAction: "skip-installment", strTitle: t("button_skip_installment", "Skip Installment"), blnNeedsScheduleRow: true, blnNeedsReason: true })}>{t("button_skip_installment", "Skip Installment")}</Button> : null}
          {blnCanAdjustSchedule ? <Button className={styles.secondaryButton} disabled={!lstDirectActionSchedules.length} onClick={() => openAction({ strAction: "adjust-schedule", strTitle: t("button_adjust_installment", "Adjust Installment"), blnNeedsScheduleRow: true, blnNeedsScheduleAdjustment: true, blnNeedsReason: true })}>{t("button_adjust_installment", "Adjust Installment")}</Button> : null}
          {strStatus === "disbursed" && blnCanDisburse ? <Button className={styles.primaryButton} startIcon={<DoneAllRoundedIcon />} onClick={() => openAction({ strAction: "activate", strTitle: t("button_activate", "Activate Recovery") })}>{t("button_activate", "Activate Recovery")}</Button> : null}
          {strStatus === "active" && blnCanClose ? <Button className={styles.primaryButton} startIcon={<DoneAllRoundedIcon />} onClick={() => openAction({ strAction: "close", strTitle: t("button_close", "Close"), blnNeedsReason: true })}>{t("button_close", "Close")}</Button> : null}
        </>
      );
    }
    return <Button className={styles.secondaryButton} startIcon={<PrintRoundedIcon />} onClick={() => window.print()}>{t("button_print", "Print")}</Button>;
  }

  function getPolicyNotices(): PageNoticeInput[] {
    if (!objPolicy) return [];
    return [
      {
        strKey: "policy",
        strSeverity: objPolicy.blnPreventDuplicateActive && blnHasActiveWarning ? "warning" : "info",
        strTitle: t(toLabelKey(objPolicy.strCategoryName), objPolicy.strCategoryName),
        objMessage: (
          <>
            <Typography sx={{ fontSize: "0.82rem" }}>
              {objPolicy.strCategoryDescription || t("policy_default", "Category policy is applied to amount, installment, interest, payroll recovery, and tax checks.")}
            </Typography>
            <Typography sx={{ fontSize: "0.82rem", mt: 0.5 }}>
              {t("policy_limits", "Limits")}: {objPolicy.decMaxRequestAmount ? formatCurrency(objPolicy.decMaxRequestAmount) : t("not_configured", "Not configured")} | {t("policy_installments", "Installments")}: {objPolicy.intMaxInstallments || t("not_configured", "Not configured")} | {t("policy_tax", "Perquisite Tax")}: {objPolicy.blnPerquisiteTaxApplicable ? t("yes", "Yes") : t("no", "No")}
            </Typography>
          </>
        ),
        blnToast: false,
      },
      objPolicy.blnPerquisiteTaxApplicable
        ? { strKey: "notional-tax", strSeverity: "warning", objMessage: t("notional_tax_note", "Notional tax applies because the benchmark interest rate is higher than the company recovery rate. Taxable perquisite preview is shown in the schedule."), blnToast: false }
        : null,
    ];
  }

  function renderScheduleTable(lstRows: LoanAdvanceScheduleRecord[]) {
    return (
      <Box className={styles.tableWrap}>
        <table className={`${styles.table} ${styles.fnfDenseTable}`}>
          <thead><tr><th>{t("schedule_no", "No.")}</th><th>{t("schedule_month", "Payroll Month")}</th><th>{t("schedule_opening", "Opening")}</th><th>{t("schedule_principal", "Principal")}</th><th>{t("schedule_interest", "Interest")}</th><th>{t("schedule_taxable", "Taxable Perquisite")}</th><th>{t("schedule_total", "Total Due")}</th><th>{t("schedule_recovered", "Recovered")}</th><th>{t("schedule_closing", "Closing")}</th><th>{t("schedule_status", "Status")}</th><th>{t("schedule_prepayment", "Prepayment")}</th></tr></thead>
          <tbody>
            {lstRows.map((objRow) => {
              // A full/partial prepayment settles every remaining row in one lump sum (see
              // applyFullPrepayment/applyPartialPrepayment), but only the row carrying
              // decPrepaymentAmount actually received that payment -- the other rows it swept
              // along were never individually recovered, so their Recovered/Status columns
              // would otherwise misleadingly repeat the original per-installment EMI/status.
              const blnPrepaidFiller = objRow.strScheduleStatus === "prepaid" && !objRow.decPrepaymentAmount;
              return (
                <tr key={`${objRow.intID}-${objRow.intInstallmentNo}`}>
                  <td>{objRow.intInstallmentNo}</td>
                  <td>{formatPayrollMonth(objRow.dtPayrollMonth)}</td>
                  <td>{formatCurrency(objRow.decOpeningPrincipalBalance)}</td>
                  <td>{formatCurrency(objRow.decPrincipalDueAmount)}</td>
                  <td>{formatCurrency(objRow.decActualInterestAmount)}</td>
                  <td>{formatCurrency(objRow.decTaxablePerquisiteAmount)}</td>
                  <td>{formatCurrency(objRow.decTotalDueAmount)}</td>
                  <td>{blnPrepaidFiller ? "-" : formatCurrency(objRow.decRecoveredTotalAmount)}</td>
                  <td>{formatCurrency(objRow.decClosingPrincipalBalance)}</td>
                  <td>{blnPrepaidFiller ? "-" : t(`status_${objRow.strScheduleStatus}`, objRow.strScheduleStatus.replaceAll("_", " "))}</td>
                  <td>{objRow.decPrepaymentAmount ? formatCurrency(objRow.decPrepaymentAmount) : "-"}</td>
                </tr>
              );
            })}
            {!lstRows.length ? <tr><td colSpan={11} className={styles.emptyState}>{t("schedule_empty", "No installment schedule available yet.")}</td></tr> : null}
          </tbody>
        </table>
      </Box>
    );
  }

  return (
    <Box className={`${styles.page} ${styles.detailPage}`}>
      <DetailPageHeader
        strSection={blnIsEssMode ? t("breadcrumb_ess", "ESS") : t("breadcrumb_loan_management", "Loan Management")}
        strListTitle={blnIsEssMode ? t("ess_page_title", "My Loans & Advances") : t("page_title", "Loans & Advances")}
        strListHref={blnIsEssMode ? "/ess/loans-advances" : "/payroll/loans-advances"}
        strCurrent={!objRecord ? t("breadcrumb_add", "Add") : ["draft", "sent_back"].includes(strStatus) ? t("breadcrumb_edit", "Edit") : t("breadcrumb_view", "View")}
        lstNotices={[
          { strKey: "rights", strSeverity: "warning", objMessage: strRightsError || strLabelError },
          { strKey: "error", strSeverity: "error", objMessage: strError, fnDismiss: () => setStrError("") },
          { strKey: "success", strSeverity: "success", objMessage: strSuccess, fnDismiss: () => setStrSuccess("") },
          blnHasActiveWarning
            ? { strKey: "active-loans", strSeverity: "warning", objMessage: t("warning_active_loans", "This employee already has active or pending loans/advances. Review outstanding recoveries before submitting.") }
            : null,
        ]}
      >
        <Button className={styles.secondaryButton} startIcon={<ArrowBackRoundedIcon />} onClick={() => objRouter.push(blnIsEssMode ? "/ess/loans-advances" : "/payroll/loans-advances")}>{t("back_button", "Back")}</Button>
        {objRecord ? <LoanAdvanceStatusBadge strStatus={objRecord.strWorkflowStatus} t={t} /> : null}
        {renderWorkflowActions()}
      </DetailPageHeader>
      {!blnCanView && !blnRightsLoading ? <Alert severity="warning">{blnIsEssMode ? t("ess_no_access", "ESS loans and advances access is not available for your user group.") : t("no_access", "Loans and advances access is not available for your user group.")}</Alert> : null}
      {blnCanView ? (
        <Box className={`${styles.tableCard} ${styles.detailScrollCard}`}>
          <Stepper activeStep={intWorkflowStep} alternativeLabel className={styles.fnfStepperShell}>
            {lstWorkflow.map((strStep) => <Step key={strStep}><StepLabel>{t(`workflow_${strStep}`, strStep.replaceAll("_", " "))}</StepLabel></Step>)}
          </Stepper>
          <Tabs className="app-employee-tabs" value={intTab} onChange={(_, intNextTab) => setIntTab(intNextTab)} variant="scrollable" scrollButtons="auto" sx={{ mt: 1 }}>
            <Tab label={<Box component="span" className="app-employee-tab-label">{t("tab_form", "Request")}</Box>} />
            <Tab label={<Box component="span" className="app-employee-tab-label">{t("tab_approval", "Approval")}</Box>} />
            <Tab label={<Box component="span" className="app-employee-tab-label">{t("tab_disbursement", "Disbursement")}</Box>} />
            <Tab label={<Box component="span" className="app-employee-tab-label">{t("tab_schedule", "Installment Schedule")}</Box>} />
            {!blnIsEssMode ? <Tab label={<Box component="span" className="app-employee-tab-label">{t("tab_prepayment", "Prepayment")}</Box>} /> : null}
            <Tab label={<Box component="span" className="app-employee-tab-label">{t("tab_ledger", "Ledger / History")}</Box>} />
          </Tabs>
          {intTab === 0 ? (
            <Box sx={{ display: "grid", gap: 2, mt: 2 }}>
              <Stepper activeStep={3} className={styles.fnfStepperShell}>
                {[
                  ["employee", t("step_employee", "Employee Details")],
                  ["details", t("step_details", "Loan / Advance Details")],
                  ["recovery", t("step_recovery", "Recovery & Notional Tax")],
                  ["review", t("step_review", "Review & Submit")],
                ].map(([strStepKey, strStepLabel]) => <Step key={strStepKey}><StepLabel>{strStepLabel}</StepLabel></Step>)}
              </Stepper>
              <Box className={styles.fnfEditDetailsGrid}>
                {!blnIsEssMode ? (
                  <Autocomplete
                    size="small"
                    options={lstEmployees.filter((objEmployee) => !objEmployee.blnIsPartialSave && (!objEmployee.blnIsSettledLeaver || objEmployee.intID === dicValues.intEmployeeID))}
                    value={lstEmployees.find((objEmployee) => objEmployee.intID === dicValues.intEmployeeID) ?? null}
                    getOptionLabel={(objEmployee) => getEmployeeLabel(objEmployee)}
                    isOptionEqualToValue={(objA, objB) => objA.intID === objB.intID}
                    disabled={blnReadonly}
                    onChange={(_e, objEmployee) => {
                      updateValue("intEmployeeID", objEmployee ? objEmployee.intID : "");
                      updateValue("strEmployeeCode", objEmployee?.strEmployeeCode || "");
                    }}
                    renderInput={(params) => (
                      <TextField {...params} required label={t("field_employee", "Employee")} placeholder={t("search_employee", "Search employee...")} error={Boolean(getFieldError("intEmployeeID"))} helperText={getFieldError("intEmployeeID") || " "}
                        InputProps={{ ...params.InputProps, startAdornment: (<><SearchRoundedIcon fontSize="small" sx={{ color: "action.active", ml: 0.5, mr: -0.5 }} />{params.InputProps.startAdornment}</>) }} />
                    )}
                  />
                ) : null}
                <TextField size="small" label={blnIsEssMode ? t("field_employee", "Employee") : t("field_department", "Department")} value={blnIsEssMode ? (objRecord?.objEmployee?.strEmployeeName || t("current_employee", "Current employee")) : (objSelectedEmployee?.strDepartmentName || objRecord?.objEmployee?.strDepartmentName || "")} disabled />
                <TextField required select size="small" label={t("field_request_type", "Request Type")} value={dicValues.strRequestType} disabled={blnReadonly} onChange={(e) => { updateValue("strRequestType", e.target.value as LoanAdvanceFormValues["strRequestType"]); updateValue("intCategoryID", ""); }}>
                  <MenuItem value="loan">{t("type_loan", "Loan")}</MenuItem>
                  <MenuItem value="advance">{t("type_advance", "Advance")}</MenuItem>
                </TextField>
                <CommonSearchableSelect
                  required
                  label={t("field_category", "Category")}
                  value={dicValues.intCategoryID}
                  options={lstFilteredCategories.map((objCategory) => ({ intID: objCategory.intID, strLabel: t(toLabelKey(objCategory.strCategoryName), objCategory.strCategoryName) }))}
                  error={Boolean(getFieldError("intCategoryID"))}
                  helperText={getFieldError("intCategoryID") || " "}
                  disabled={blnReadonly}
                  onChange={(intValue) => updateValue("intCategoryID", intValue)}
                />
                <TextField required size="small" type="date" label={t("field_request_date", "Request Date")} InputLabelProps={{ shrink: true }} value={dicValues.dtRequestDate} error={Boolean(getFieldError("dtRequestDate"))} helperText={getFieldError("dtRequestDate") || " "} disabled={blnReadonly} onChange={(e) => updateValue("dtRequestDate", e.target.value)} />
                <TextField required size="small" label={t("field_requested_amount", "Requested Amount")} value={dicValues.decRequestedAmount} error={Boolean(getFieldError("decRequestedAmount"))} helperText={getFieldError("decRequestedAmount") || " "} disabled={blnReadonly} onChange={(e) => updateValue("decRequestedAmount", e.target.value)} />
                <TextField required size="small" type="month" label={t("field_recovery_start_month", "Recovery Start Month")} InputLabelProps={{ shrink: true }} value={(dicValues.dtRecoveryStartMonth || "").slice(0, 7)} error={Boolean(getFieldError("dtRecoveryStartMonth"))} helperText={getFieldError("dtRecoveryStartMonth") || " "} disabled={blnReadonly} onChange={(e) => updateValue("dtRecoveryStartMonth", `${e.target.value}-01`)} />
                <TextField required size="small" label={t("field_installments", "Installments")} value={dicValues.intNumberOfInstallments} error={Boolean(getFieldError("intNumberOfInstallments"))} helperText={getFieldError("intNumberOfInstallments") || " "} disabled={blnReadonly} onChange={(e) => updateValue("intNumberOfInstallments", e.target.value)} />
                <TextField size="small" label={t("field_installment_amount", "Installment Amount")} value={dicValues.decInstallmentAmount} disabled={blnReadonly} onChange={(e) => updateValue("decInstallmentAmount", e.target.value)} />
                <TextField select size="small" label={t("field_recovery_mode", "Recovery Mode")} value={dicValues.strRecoveryMode} disabled={blnReadonly} onChange={(e) => updateValue("strRecoveryMode", e.target.value)}>
                  {["payroll", "manual", "both"].map((strMode) => <MenuItem key={strMode} value={strMode}>{t(`recovery_${strMode}`, strMode)}</MenuItem>)}
                </TextField>
                <TextField required className={styles.fnfEditDetailsFull} size="small" multiline minRows={2} label={t("field_reason", "Reason")} value={dicValues.strReason} error={Boolean(getFieldError("strReason"))} helperText={getFieldError("strReason") || " "} disabled={blnReadonly} onChange={(e) => updateValue("strReason", e.target.value)} />
                <FormControlLabel control={<Checkbox checked={dicValues.blnLastInstallmentAdjustment} disabled={blnReadonly} onChange={(e) => updateValue("blnLastInstallmentAdjustment", e.target.checked)} />} label={t("field_last_adjustment", "Adjust final installment")} />
                <FormControlLabel control={<Checkbox checked={dicValues.blnAutoDeductInPayroll} disabled={blnReadonly} onChange={(e) => updateValue("blnAutoDeductInPayroll", e.target.checked)} />} label={t("field_auto_deduct", "Auto deduct in payroll")} />
              </Box>
              <Stack direction="row" alignItems="center" spacing={1}>
                <Typography sx={{ color: "#0f172a", fontWeight: 900 }}>{t("preview_title", "Reducing-balance Schedule Preview")}</Typography>
                <PageNotices blnSmall strControlId="loan-advance.detail.policy.notices" lstNotices={getPolicyNotices()} />
              </Stack>
              {renderScheduleTable(lstSchedulePreview)}
              {blnIsEssMode ? (
                <FileUploadPanel
                  module="LOAN"
                  relatedEntityId={objRecord?.intID ?? null}
                  relatedEntityType="LOAN_ADVANCE"
                  readOnly={blnReadonly}
                  controlIdPrefix="ess.loans-advances.documents"
                  title={t("documents_title", "Supporting Documents")}
                  description={t("documents_description", "Attach any supporting document for this loan or advance request (e.g. quotation, estimate).")}
                  disabledMessage={t("documents_disabled_message", "Save this request as a draft before attaching documents.")}
                  emptyMessage={t("documents_empty", "No documents uploaded yet.")}
                  uploadLabel={t("documents_upload", "Upload Document")}
                />
              ) : null}
            </Box>
          ) : null}
          {intTab === 1 ? (
            <Box className={styles.fnfWorkflowGrid} sx={{ mt: 2 }}>
              {[["requested", formatCurrency(objRecord?.decRequestedAmount || Number(dicValues.decRequestedAmount))], ["approved", formatCurrency(objRecord?.decApprovedAmount)], ["remarks", objRecord?.strApproverRemarks || "-"]].map(([strKey, strValue]) => (
                <Box key={strKey} className={styles.fnfWorkflowPanel}><Typography className={styles.fnfWorkflowTitle}>{t(`approval_${strKey}`, strKey)}</Typography><Typography className={styles.fnfWorkflowValue}>{strValue}</Typography></Box>
              ))}
            </Box>
          ) : null}
          {intTab === 2 ? (
            ["approved", "disbursed", "active", "closed"].includes(strStatus) ? (
              <Box className={styles.fnfWorkflowGrid} sx={{ mt: 2 }}>
                {[["date", formatDate(objRecord?.dtDisbursementDate)], ["amount", formatCurrency(objRecord?.decDisbursedAmount)], ["reference", objRecord?.strTransactionReferenceNo || "-"]].map(([strKey, strValue]) => (
                  <Box key={strKey} className={styles.fnfWorkflowPanel}><Typography className={styles.fnfWorkflowTitle}>{t(`disbursement_${strKey}`, strKey)}</Typography><Typography className={styles.fnfWorkflowValue}>{strValue}</Typography></Box>
                ))}
              </Box>
            ) : (
              <Alert severity="info" sx={{ mt: 2, borderRadius: "8px" }}>
                {t("disbursement_not_yet", "Disbursement details will appear here once this request is approved and disbursed.")}
              </Alert>
            )
          ) : null}
          {intTab === 3 ? <Box sx={{ mt: 2 }}>{renderScheduleTable(lstSchedule)}</Box> : null}
          {!blnIsEssMode && intTab === 4 ? (
            objRecord ? (
              <LoanPrepaymentTab
                objRecord={objRecord}
                blnCanAddPrepayment={blnCanAddPrepayment}
                onSuccess={(objNextRecord) => {
                  setObjRecord(objNextRecord);
                  setDicValues(toLoanAdvanceForm(objNextRecord));
                  setStrSuccess(t("message_prepayment_recorded", "Prepayment recorded successfully."));
                  setIntTab(3);
                }}
              />
            ) : (
              <Alert severity="info" sx={{ mt: 2, borderRadius: "8px" }}>
                {t("prepayment_save_first", "Save this request before recording a prepayment.")}
              </Alert>
            )
          ) : null}
          {intTab === (blnIsEssMode ? 4 : 5) ? (
            <Box className={styles.tableWrap} sx={{ mt: 2 }}>
              <table className={`${styles.table} ${styles.fnfDenseTable}`}>
                <thead><tr><th>{t("ledger_event", "Event")}</th><th>{t("ledger_from", "From")}</th><th>{t("ledger_to", "To")}</th><th>{t("ledger_amount", "Amount")}</th><th>{t("ledger_balance", "Balance")}</th><th>{t("ledger_remarks", "Remarks")}</th><th>{t("ledger_on", "On")}</th></tr></thead>
                <tbody>
                  {(objRecord?.lstLedger || []).map((objLedger) => <tr key={objLedger.intID}><td>{t(toLabelKey(objLedger.strLedgerEvent), objLedger.strLedgerEvent.replaceAll("_", " "))}</td><td>{objLedger.strFromStatus ? t(`status_${objLedger.strFromStatus}`, objLedger.strFromStatus.replaceAll("_", " ")) : "-"}</td><td>{objLedger.strToStatus ? t(`status_${objLedger.strToStatus}`, objLedger.strToStatus.replaceAll("_", " ")) : "-"}</td><td>{formatCurrency(objLedger.decEventAmount)}</td><td>{formatCurrency(objLedger.decBalanceAfterEvent)}</td><td>{objLedger.strRemarks || "-"}</td><td>{formatDate(objLedger.dtEventOn)}</td></tr>)}
                  {!(objRecord?.lstLedger || []).length ? <tr><td colSpan={7} className={styles.emptyState}>{t("ledger_empty", "No ledger history found.")}</td></tr> : null}
                </tbody>
              </table>
            </Box>
          ) : null}
        </Box>
      ) : null}
      <Dialog open={Boolean(objActionDialog)} onClose={() => setObjActionDialog(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{objActionDialog?.strTitle}</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 1.4, pt: "12px !important" }}>
          {objActionDialog?.blnNeedsScheduleRow ? (
            <CommonSearchableSelect
              label={t("field_installment", "Installment")}
              value={dicActionValues.intScheduleID}
              options={lstDirectActionSchedules.map((objSchedule) => ({
                intID: String(objSchedule.intID),
                strLabel: `${t("schedule_no", "No.")} ${objSchedule.intInstallmentNo} - ${formatPayrollMonth(objSchedule.dtPayrollMonth)} -${formatCurrency(objSchedule.decTotalDueAmount)}`,
              }))}
              onChange={(strValue) => updateActionSchedule(String(strValue))}
            />
          ) : null}
          {objActionDialog?.blnNeedsManualRecovery ? (
            <>
              <Alert severity="info" sx={{ borderRadius: "8px" }}>
                {t("manual_recovery_outstanding", "Outstanding")}: {t("schedule_principal", "Principal")} {formatCurrency(objSelectedScheduleOutstanding.decPrincipalOutstanding)} | {t("schedule_interest", "Interest")} {formatCurrency(objSelectedScheduleOutstanding.decInterestOutstanding)}
              </Alert>
              <TextField size="small" type="date" label={t("field_recovery_date", "Recovery Date")} InputLabelProps={{ shrink: true }} value={dicActionValues.dtRecoveryDate} onChange={(e) => setDicActionValues((d) => ({ ...d, dtRecoveryDate: e.target.value }))} />
              <TextField size="small" label={t("field_principal_amount", "Principal Amount")} value={dicActionValues.decPrincipalAmount} onChange={(e) => setDicActionValues((d) => ({ ...d, decPrincipalAmount: e.target.value }))} />
              <TextField size="small" label={t("field_interest_amount", "Interest Amount")} value={dicActionValues.decInterestAmount} onChange={(e) => setDicActionValues((d) => ({ ...d, decInterestAmount: e.target.value }))} />
              <TextField size="small" label={t("field_payment_mode", "Payment Mode")} value={dicActionValues.strPaymentMode} onChange={(e) => setDicActionValues((d) => ({ ...d, strPaymentMode: e.target.value }))} />
              <TextField size="small" label={t("field_transaction_reference", "Transaction Reference")} value={dicActionValues.strTransactionReferenceNo} onChange={(e) => setDicActionValues((d) => ({ ...d, strTransactionReferenceNo: e.target.value }))} />
            </>
          ) : null}
          {objActionDialog?.blnNeedsScheduleAdjustment ? (
            <>
              <TextField size="small" type="month" label={t("schedule_month", "Payroll Month")} InputLabelProps={{ shrink: true }} value={dicActionValues.dtPayrollMonth} onChange={(e) => setDicActionValues((d) => ({ ...d, dtPayrollMonth: e.target.value }))} />
              <TextField size="small" label={t("schedule_principal", "Principal")} value={dicActionValues.decPrincipalDueAmount} onChange={(e) => setDicActionValues((d) => ({ ...d, decPrincipalDueAmount: e.target.value }))} />
              <TextField size="small" label={t("schedule_interest", "Interest")} value={dicActionValues.decActualInterestAmount} onChange={(e) => setDicActionValues((d) => ({ ...d, decActualInterestAmount: e.target.value }))} />
              <TextField size="small" label={t("schedule_taxable", "Taxable Perquisite")} value={dicActionValues.decTaxablePerquisiteAmount} onChange={(e) => setDicActionValues((d) => ({ ...d, decTaxablePerquisiteAmount: e.target.value }))} />
            </>
          ) : null}
          {objActionDialog?.blnNeedsAmount ? <TextField size="small" label={t("field_approved_amount", "Approved Amount")} value={dicActionValues.decApprovedAmount} onChange={(e) => setDicActionValues((d) => ({ ...d, decApprovedAmount: e.target.value }))} /> : null}
          {objActionDialog?.blnNeedsDisbursement ? (
            <>
              <TextField size="small" type="date" required error={!dicActionValues.dtDisbursementDate} helperText={!dicActionValues.dtDisbursementDate ? t("disbursement_date_required", "Disbursement Date is required.") : undefined} label={t("field_disbursement_date", "Disbursement Date")} InputLabelProps={{ shrink: true }} value={dicActionValues.dtDisbursementDate} onChange={(e) => setDicActionValues((d) => ({ ...d, dtDisbursementDate: e.target.value }))} />
              <TextField size="small" label={t("field_payment_mode", "Payment Mode")} value={dicActionValues.strPaymentMode} onChange={(e) => setDicActionValues((d) => ({ ...d, strPaymentMode: e.target.value }))} />
              <TextField size="small" label={t("field_transaction_reference", "Transaction Reference")} value={dicActionValues.strTransactionReferenceNo} onChange={(e) => setDicActionValues((d) => ({ ...d, strTransactionReferenceNo: e.target.value }))} />
            </>
          ) : null}
          <TextField size="small" multiline minRows={2} label={objActionDialog?.blnNeedsReason ? t("field_reason", "Reason") : t("field_remarks", "Remarks")} value={objActionDialog?.blnNeedsReason ? dicActionValues.strReason : dicActionValues.strRemarks} onChange={(e) => setDicActionValues((d) => objActionDialog?.blnNeedsReason ? ({ ...d, strReason: e.target.value }) : ({ ...d, strRemarks: e.target.value }))} />
        </DialogContent>
        <DialogActions>
          <Button className={styles.secondaryButton} onClick={() => setObjActionDialog(null)}>{t("cancel", "Cancel")}</Button>
          <Button className={styles.primaryButton} disabled={Boolean(objActionDialog?.blnNeedsDisbursement && !dicActionValues.dtDisbursementDate)} onClick={() => void runAction()}>{t("confirm", "Confirm")}</Button>
        </DialogActions>
      </Dialog>
      <BlockingLoader blnOpen={blnLoading || blnSaving || blnRightsLoading || blnLoadingLabels} strLabel={t("loading", "Loading loans and advances...")} />
    </Box>
  );
}
