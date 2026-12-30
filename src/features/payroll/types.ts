export type PayrollKpiTone = "positive" | "neutral" | "negative";

export type StatutoryRuleScope = "tenant" | "company";

export type StatutoryRuleApiRecord = {
  intID: number;
  strRuleCode: string;
  strRuleLabel: string;
  strScopeType: StatutoryRuleScope;
  strScopeLabel: string;
  intCompanyID: number | null;
  blnCurrentCompanyScope: boolean;
  decRuleValue: number | null;
  objRuleConfig: Record<string, unknown> | unknown[] | null;
  dtEffectiveFrom: string;
  blnIsActive: boolean;
};

export type StatutoryRuleListRecord = StatutoryRuleApiRecord;

export type StatutoryRuleDetailRecord = StatutoryRuleApiRecord;

export type StatutoryRuleFormValues = {
  strRuleCode: string;
  strScopeType: StatutoryRuleScope;
  dtEffectiveFrom: string;
  strRuleValue: string;
  strRuleConfig: string;
  blnIsActive: boolean;
};

export type EmployeePayrollInputStatus = "Draft" | "Submitted" | "Approved" | "Locked";
export type EmployeePayrollInputLineType =
  | "addition"
  | "deduction"
  | "recovery"
  | "arrear"
  | "reimbursement";

export type PayrollSelectOption = {
  intID: number;
  strLabel: string;
  strCode: string;
};

export type PayrollRunOption = PayrollSelectOption & {
  strScopeType?: PayrollRunScopeType;
  intScopedEmployeeID?: number | null;
  intScopedAllocationEntityID?: number | null;
  dtPayrollMonth: string;
  decCalendarDays?: number | null;
  strStatus: string;
  blnIsLocked: boolean;
};

export type PayrollRunScopeType = "All" | "SelectedEmployee" | "EmployeeGroup" | "AllocationEntity";

/** Allocation Entity offered by "Process For: Entity", with its active employee count. */
export type PayrollRunEntityOption = PayrollSelectOption & {
  /** Allocation Entity Type, e.g. "Unit"; the dropdown shows "Unit - RPL". */
  strEntityTypeName?: string | null;
  intActiveEmployeeCount: number;
};

/** Employees an entity run would cover for the chosen schedule, month and run type. */
export type PayrollRunEntityPreview = {
  intAllocationEntityID: number;
  strEntityCode: string | null;
  strEntityName: string | null;
  intEmployeeCount: number;
};

export type PayrollRunStatus =
  | "DRAFT"
  | "VALIDATED"
  | "PROCESSED"
  | "FINALIZED"
  | "CANCELLED";

export type PayrollRunSummary = {
  intInputCount: number;
  intDraftCount: number;
  intSubmittedCount: number;
  intLockedCount: number;
  decTotalLwpDays: number;
  decTotalLopDays: number;
  intProcessedCount: number;
  intValidationErrorCount: number;
  intValidationWarningCount: number;
};

export type PayrollValidationResultRecord = {
  intID?: number;
  intEmployeeID: number | null;
  strEmployeeCode?: string | null;
  strEmployeeName?: string | null;
  /** Employee's public id, for the View Employee / Employee Salary links. */
  strEmployeeRecordUUID?: string | null;
  strValidationCode: string;
  strValidationLevel: string;
  strValidationMessage: string;
  blnIsBlocking: boolean;
  blnIsResolved?: boolean;
  strEntityName?: string | null;
  intEntityID?: number | null;
  strCategory?: string;
  strSeverity?: "BLOCKING" | "WARNING" | "INFO";
  objNavigationTarget?: { strEntityName: string; intEntityID: number | null } | null;
};

export type PayrollValidationCategorySummary = {
  strCategory: string;
  intBlockingCount: number;
  intWarningCount: number;
  intInfoCount: number;
};

export type PayrollValidationSummary = {
  strStatus: string;
  intEmployeesChecked: number;
  intBlockingErrorCount: number;
  intWarningCount: number;
  intMissingSalaryCount: number;
  intStatutoryGapCount: number;
  intMissingTaxProfileCount: number;
  intMissingBankAccountCount: number;
  strFinancialYearCode: string | null;
  intRuleSetID: number | null;
  strRuleSetCode: string | null;
  decNonWageCapPercent: number | null;
  lstIssues: PayrollValidationResultRecord[];
  lstCategorySummary?: PayrollValidationCategorySummary[];
  dicAttendanceSync?: AttendanceValidateRunResult | null;
};

export type PayrollProcessSummary = {
  strStatus: string;
  dicValidationSummary?: PayrollValidationSummary;
  intEmployeesInScope?: number;
  intProcessedEmployeeCount: number;
  intFailedEmployeeCount: number;
  decGrossTotal?: number;
  decDeductionTotal?: number;
  decTaxTotal?: number;
  decNetPayTotal?: number;
  decEmployerContributionTotal?: number;
  intReprocessAuditID?: number;
  dicAttendanceSync?: AttendanceValidateRunResult | null;
  lstExceptions: {
    intEmployeeID: number;
    strEmployeeCode: string;
    strMessage: string;
  }[];
};

/** Live state of a run's background process/reprocess job (GET /payroll/runs/{id}/job-status). */
export type PayrollJobStatus = {
  strJobID?: string;
  strKind?: "process" | "reprocess" | "validate" | "payslips";
  /** idle = no job on this run; completed/failed are kept for a few minutes after the job ends. */
  strStatus: "idle" | "running" | "completed" | "failed";
  blnActive: boolean;
  strPhase?: "queued" | "syncing" | "validating" | "processing" | "generating" | "finalizing";
  strPhaseLabel?: string;
  intDone?: number;
  intTotal?: number;
  intPercent: number;
  /** Process/reprocess give a process summary; validate gives a validation summary. */
  dicSummary?: PayrollProcessSummary | PayrollValidationSummary | PayslipGenerateAllSummary | null;
  strError?: string | null;
};

export type PayrollRunRecord = {
  intID: number;
  /** Public identifier the UI routes on; the internal id stays out of the address bar. */
  strRecordUUID: string;
  intPayrollCycleID: number;
  strPayrollScheduleName: string | null;
  strPayrollGroupName: string | null;
  strRunCode: string;
  strRunName: string;
  strScopeType: PayrollRunScopeType;
  intScopedEmployeeID: number | null;
  strScopedEmployeeName?: string | null;
  strScopedEmployeeCode?: string | null;
  lstScopedEmployeeGroup?: PayrollSelectOption[];
  intScopedEmployeeCount?: number | null;
  intScopedAllocationEntityID?: number | null;
  strScopedAllocationEntityName?: string | null;
  dtPayrollMonth: string;
  strRunStatus: PayrollRunStatus;
  intRunTypeID: number | null;
  strRunTypeCode: string;
  dtPaymentDate: string | null;
  intVariablePayTypeID: number | null;
  intReferencePayrollRunID: number | null;
  blnIsLocked: boolean;
  intEmployeeCount: number;
  intProcessedEmployeeCount: number;
  intFailedEmployeeCount: number;
  blnHasPayrollResults: boolean;
  decGrossPayTotal: number;
  decDeductionTotal: number;
  decTaxTotal: number;
  decNetPayTotal: number;
  decEmployerContributionTotal: number;
  decNonWageCapPercent: number | null;
  strFinancialYearCode: string | null;
  strValidationStatus: string | null;
  intReprocessCount: number;
  strRemarks: string | null;
  dtLastExecutedOn: string | null;
  dicSummary: PayrollRunSummary;
};

export type PayrollRunListRecord = PayrollRunRecord;

/** What the signed-in user may do on a payroll run, worked out by the server from the user rights. */
export type PayrollRunPermissions = Record<
  | "edit" | "validate" | "process" | "reprocess" | "lock" | "unlock" | "finalize" | "reopen" | "cancel"
  | "import_payable_days" | "import_tds" | "import_loans" | "import_arrears"
  | "view_variable_pay" | "edit_variable_pay" | "import_variable_pay" | "approve_variable_pay" | "fetch_variable_pay",
  boolean
>;

export type PayrollRunDetailRecord = PayrollRunRecord & {
  /** GET /payroll/runs/{id} only; the action responses do not carry it. */
  dicPermissions?: PayrollRunPermissions;
  dtAddedOn: string | null;
  dtLastModifiedOn: string | null;
  dtClosedOn: string | null;
  /** Data Collection & Readiness: when / by whom the run's inputs were confirmed (null = Pending). */
  dtDataReadinessConfirmedOn?: string | null;
  strDataReadinessConfirmedBy?: string | null;
  /** Finalize response only: the background job saving the finalized payslips (null when none started). */
  dicPayslipJob?: PayrollJobStatus | null;
  /** Reopen response only: arrears for this month already paid in later runs (arrear automation). */
  lstArrearWarnings?: string[];
  lstValidationResults: PayrollValidationResultRecord[];
  lstProcessedResults?: Array<PayrollResultRecord & { lstLines?: PayrollResultLineRecord[] }>;
};

/** Edit Payroll Run: what the form may change (Name / Remarks on any Draft; the rest only when
 * nothing is linked to the run yet). */
export type PayrollRunEditState = {
  blnEditable: boolean;
  blnStructuralEditable: boolean;
  lstStructuralBlockers: string[];
  strStructuralBlockedMessage: string | null;
};

export type PayrollRunFormValues = {
  intPayrollCycleID: number | "";
  strRunName: string;
  strScopeType: PayrollRunScopeType;
  strProcessFor: "AllEmployees" | "SelectedEmployees" | "PayrollGroup" | "Entity";
  intScopedEmployeeID: number | "";
  intScopedAllocationEntityID: number | "";
  lstScopedEmployeeIDs: number[];
  dtPayrollMonth: string;
  strRunStatus: PayrollRunStatus;
  blnIsLocked: boolean;
  strRemarks: string;
  intRunTypeID: number | "";
  dtPaymentDate: string;
  intVariablePayTypeID: number | "";
  intReferencePayrollRunID: number | "";
};

export type PayrollRunTypeLookupOption = {
  intID: number;
  strValueCode: string;
  strDisplayName: string;
};

export type VariablePayTypeOption = {
  intID: number;
  strValueCode: string;
  strDisplayName: string;
  intSalaryComponentID: number | null;
};

export type PayrollRunFormOptions = {
  lstPayrollCycles: Array<{
    intID: number;
    strLabel: string;
    strCode: string;
    strPeriodType: string;
    intPayrollGroupID: number | null;
    strPayrollGroupName: string | null;
  }>;
  lstEmployees: PayrollSelectOption[];
  lstPayrollRunTypeLookups?: PayrollRunTypeLookupOption[];
  lstVariablePayTypes?: VariablePayTypeOption[];
  lstAllocationEntities?: PayrollRunEntityOption[];
};

export type FNFSettlementStatus =
  | "draft"
  | "calculated"
  | "under_review"
  | "released"
  | "approved"
  | "locked"
  | "paid"
  | "recovered"
  | "cancelled";

export type FNFLineType = "EARNING" | "DEDUCTION" | "RECOVERY" | "STATUTORY" | "TAX";
export type FNFRecoveryType = "NOTICE" | "LOAN" | "ADVANCE" | "ASSET" | "EXCESS_SALARY" | "OTHER";

export type FNFEmployeeOption = {
  intID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  strLabel: string;
  /** For a new settlement: the Employee Separation's last working date; otherwise the master's date of exit. */
  dtDateOfExit?: string | null;
  /** Notice period from the employee master (bulk creation default). */
  intNoticePeriodDays?: number | null;
  /** Activated Employee Separation this employee's new settlement will settle. */
  intSeparationActionID?: number | null;
  strSeparationRecordUUID?: string | null;
};

/** One employee in a bulk F&F creation. */
export type FNFBulkCreateItem = {
  intEmployeeID: number;
  /** Blank: taken from existing records (earlier settlement, retirement/contract end), else resignation. */
  strExitType?: string;
  dtResignationDate?: string;
  decNoticePeriodDays?: number;
};
export type FNFBulkCreateResult = {
  intEmployeeID: number;
  strEmployeeCode: string | null;
  strEmployeeName: string | null;
  strStatus: "created" | "calculated" | "failed";
  strMessage: string | null;
  strSettlementRecordUUID: string | null;
  decNetPayable: number | null;
  decNetRecoverable: number | null;
  intBlockingIssues: number;
};
export type FNFBulkCreateResponse = { lstResults: FNFBulkCreateResult[]; intCreated: number; intCalculated: number; intFailed: number };

/** One row of the full F&F report (all data for a settlement). */
export type FNFReportRow = {
  strRecordUUID: string;
  strSettlementNumber: string;
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  strDepartmentName: string | null;
  strDesignationName: string | null;
  dtDateOfJoining: string | null;
  strEmploymentStatus: string | null;
  strExitType: string;
  strExitReason: string | null;
  dtResignationDate: string | null;
  dtLastWorkingDate: string;
  dtSettlementDate: string | null;
  strServicePeriod: string | null;
  intGratuityYears: number | null;
  decNoticePeriodDays: number;
  decNoticeServedDays: number;
  decNoticeShortfallDays: number;
  decLeaveEncashedDays: number;
  decSalaryEarned: number;
  decArrears: number;
  decLeaveEncashment: number;
  decNoticePay: number;
  decGratuity: number;
  decBonus: number;
  decReimbursement: number;
  decOtherEarnings: number;
  decNoticeRecovery: number;
  decLoanRecovery: number;
  decExcessSalaryRecovery: number;
  decExcessLeaveRecovery: number;
  decOtherRecoveries: number;
  decOtherDeductions: number;
  decPf: number;
  decEsi: number;
  decPt: number;
  decLwf: number;
  decOtherStatutory: number;
  decTds: number;
  /** F&F adjustments: additions, and deductions + recoveries. */
  decAdjustmentEarnings: number;
  decAdjustmentDeductions: number;
  decTotalEarnings: number;
  decTotalRecoveries: number;
  decTotalDeductions: number;
  decTotalStatutory: number;
  decTaxableIncome: number;
  decNetPayable: number;
  decNetRecoverable: number;
  strSettlementStatus: FNFSettlementStatus;
  intBlockingIssues: number;
  dtSubmittedOn: string | null;
  dtApprovedOn: string | null;
  dtLockedOn: string | null;
  dtPaidOn: string | null;
  strPaymentReferenceNo: string | null;
  strPayslipNumber: string | null;
  strPayslipStatus: string | null;
  dtAddedOn: string | null;
};
export type FNFReportResponse = { lstRows: FNFReportRow[]; dicTotals: Record<string, number> };

export type FNFDefaultPayrollRunOption = {
  intID: number;
  strRunCode: string;
  strRunName: string;
  strScopeType: PayrollRunScopeType;
  intScopedEmployeeID?: number | null;
  dtPayrollMonth: string;
  strRunStatus: string;
  blnIsLocked: boolean;
  blnIsFinalSettlementRun: boolean;
};

export type FNFSettlementLineRecord = {
  intID: number;
  strLineType: FNFLineType;
  strRecoveryType?: FNFRecoveryType | null;
  strLineCode: string;
  strLineName: string;
  intSalaryComponentID?: number | null;
  decAmount: number;
  decActualAmount?: number | null;
  decTaxableAmount?: number;
  decExemptAmount?: number;
  decStatutoryAmount?: number;
  strCalculationBasis?: string | null;
  decCalculationDays?: number | null;
  decRateAmount?: number | null;
  strSourceType?: string | null;
  intSourceReferenceID?: number | null;
  blnIsSystemCalculated?: boolean;
  blnIsManualOverride?: boolean;
  strOverrideReason?: string | null;
  intDisplayOrder?: number;
  strRemarks?: string | null;
};

export type FNFSettlementRecord = {
  intID: number;
  /** Public identifier used in URLs and API paths; the internal id stays server-side. */
  strRecordUUID: string;
  intEmployeeID: number;
  strEmployeeCode?: string | null;
  strEmployeeName?: string | null;
  strDepartmentName?: string | null;
  intCompanyID?: number;
  strSettlementNumber?: string | null;
  intPayrollRunID?: number | null;
  strExitType: string;
  strExitReason?: string | null;
  dtResignationDate?: string | null;
  dtLastWorkingDate: string;
  dtSettlementDate?: string | null;
  dtSettlementMonth?: string | null;
  decNoticePeriodDays?: number;
  decNoticeServedDays?: number;
  decNoticeShortfallDays?: number;
  strSettlementStatus: FNFSettlementStatus;
  strCurrencyCode?: string;
  decTotalEarnings?: number;
  decTotalDeductions?: number;
  decTotalRecoveries?: number;
  decTotalTaxDeducted?: number;
  decTotalStatutoryDeduction?: number;
  decNetPayableAmount?: number;
  decNetRecoverableAmount?: number;
  decFinalTaxLiability?: number;
  decFinalTdsAmount?: number;
  objCalculationSnapshot?: Record<string, unknown> | null;
  strRemarks?: string | null;
  dtAddedOn?: string | null;
  dtLastModifiedOn?: string | null;
  lstLines?: FNFSettlementLineRecord[];
  lstAudit?: FNFAuditRecord[];
};

export type FNFSettlementFormValues = {
  intEmployeeID?: number | "";
  strEmployeeCode: string;
  strSettlementNumber: string;
  strExitType: string;
  strExitReason: string;
  dtResignationDate: string;
  dtLastWorkingDate: string;
  dtSettlementDate: string;
  dtSettlementMonth: string;
  decNoticePeriodDays: string;
  decNoticeServedDays: string;
  decNoticeShortfallDays: string;
  strCurrencyCode: string;
  strRemarks: string;
  lstLeaveEncashments?: FNFLeaveEncashmentFormValue[];
};

/** Leave balance on the last working date, read from leave records for a new settlement. */
export type FNFLeaveBalancePreview = {
  strLeaveTypeCode: string;
  strLeaveTypeName: string;
  decBalanceDays: number;
  decEncashableDays: number;
  blnEncashable: boolean;
};

/** Values the system already holds for an employee, used to prefill a new settlement. */
export type FNFEmployeePrefill = {
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  /** Set when the exit comes from an Employee Separation (its last working date cannot be changed here). */
  intSeparationActionID?: number | null;
  strSeparationRecordUUID?: string | null;
  strExitType: string | null;
  strExitReason: string | null;
  dtResignationDate: string | null;
  dtLastWorkingDate: string | null;
  dtSettlementDate: string | null;
  decNoticePeriodDays: number | null;
  decNoticeServedDays: number | null;
  decNoticeShortfallDays: number | null;
  lstLeaveBalances: FNFLeaveBalancePreview[];
  strLeaveMessage: string | null;
  /** Field name -> where the prefilled value came from. */
  dicSources: Record<string, string>;
};

export type FNFLeaveEncashmentFormValue = {
  strLeaveTypeCode: string;
  strLeaveTypeName: string;
  decBalanceDays: string;
  decEncashableDays: string;
};

/** F&F adjustment category, as in Payroll Input: addition pays the employee, deduction / recovery takes from the settlement. */
export type FNFAdjustmentCategory = "addition" | "deduction" | "recovery";

/** A saved F&F adjustment (an HR-entered amount against a salary component). */
export type FNFAdjustmentRecord = {
  intID: number;
  intSalaryComponentID: number;
  strComponentCode: string;
  strComponentName: string;
  strCategory: FNFAdjustmentCategory;
  strLineType: FNFLineType;
  decAmount: number;
  blnTaxable: boolean;
  strRemarks?: string | null;
};

export type FNFAdjustmentComponentOption = {
  intID: number;
  strCode: string;
  strLabel: string;
  strPayslipName?: string | null;
  strComponentCategory?: string | null;
  /** The component's "include in taxable income" setting: the default for an addition. */
  blnTaxable: boolean;
};

export type FNFAdjustmentsResponse = {
  lstAdjustments: FNFAdjustmentRecord[];
  lstComponents: FNFAdjustmentComponentOption[];
  lstCategories: { strCode: FNFAdjustmentCategory; strLabel: string }[];
  blnEditable: boolean;
  strSettlementStatus: string;
};

/** One editable row of the Adjustments section. */
export type FNFAdjustmentFormRow = {
  strRowKey: string;
  intSalaryComponentID: number | "";
  strCategory: FNFAdjustmentCategory;
  strAmount: string;
  blnTaxable: boolean;
  strRemarks: string;
};

export type FNFLineFormValues = {
  intID?: number;
  strLineType: FNFLineType;
  strRecoveryType: FNFRecoveryType | "";
  strLineCode: string;
  strLineName: string;
  decActualAmount: string;
  decAmount: string;
  /** Part of an EARNING line that counts as taxable income for final TDS. */
  decTaxableAmount: string;
  blnIsManualOverride: boolean;
  strOverrideReason: string;
  strRemarks: string;
};

/** Company F&F calculation rules (stored as JSON; any missing value uses the built-in default). */
export type FNFPolicySection = Record<string, string | number | boolean | string[]>;
export type FNFPolicy = {
  salary: FNFPolicySection;
  leave_encashment: FNFPolicySection;
  notice: FNFPolicySection;
  gratuity: FNFPolicySection;
  bonus: FNFPolicySection;
  rounding: FNFPolicySection;
  death_exit_types: string[];
  approval: FNFPolicySection;
  closure: FNFPolicySection;
};

/** Bonus FNF working stored in the calculation snapshot (bonus_detail). */
export type FNFBonusMonth = {
  month: string;
  monthly_bonus: number;
  paid_days: number;
  calendar_days: number;
  days_source: string;
  bonus: number;
};
export type FNFBonusDetail = {
  eligible?: boolean;
  reason?: string;
  basis?: string;
  bonus_year_start?: string;
  period_from?: string;
  period_to?: string;
  rate_percent?: number;
  wage_ceiling?: number;
  bonus_components?: string[];
  total_paid_days?: number;
  gross_bonus?: number;
  already_paid?: number;
  amount?: number;
  months?: FNFBonusMonth[];
  override?: { amount: number; reason?: string | null; calculated_amount?: number };
};
export type FNFBonusOverrideValues = { decAmount: number; strReason: string; blnTaxable: boolean };
export type FNFBonusOverrideResponse = {
  objOverride: FNFBonusOverrideValues | null;
  strSettlementStatus: string;
};

/** Payable days HR entered for one salary month of an F&F (used instead of attendance). */
export type FNFPayableDaysRow = {
  /** First day of the month, YYYY-MM-DD. */
  dtMonth: string;
  decPayableDays: number;
  strSource?: string;
  strRemarks?: string | null;
};

export type FNFPayableDaysResponse = {
  lstPayableDays: FNFPayableDaysRow[];
  /** Salary months of the last calculation with the days used and where they came from. */
  lstSalaryMonths: { dtMonth: string; decPayableDays: number | null; decLopDays: number | null; strSource: string | null }[];
  dtLastWorkingDate: string | null;
  blnEditable: boolean;
  strSettlementStatus: string;
};

export type FNFLeaveOverrideMode = "DAYS" | "AMOUNT";

/** HR's leave encashment override for one leave type. */
export type FNFLeaveOverride = {
  strMode: FNFLeaveOverrideMode;
  decDays: number | null;
  decAmount: number | null;
  strReason: string | null;
  dtLastModifiedOn: string | null;
};

export type FNFLeaveEncashmentRow = {
  strLeaveTypeCode: string;
  strLeaveTypeName: string;
  /** Balance on the last working date from the last calculation; null = no leave balance. */
  decBalanceOnLwd: number | null;
  blnEncashable: boolean | null;
  decSystemDays: number | null;
  decSystemAmount: number | null;
  objOverride: FNFLeaveOverride | null;
  /** What the settlement pays now (its stored line). */
  objPaid: { decDays: number | null; decAmount: number } | null;
};

export type FNFLeaveEncashmentResponse = {
  lstRows: FNFLeaveEncashmentRow[];
  objSummary: {
    enabled?: boolean;
    basis?: number;
    basis_type?: string;
    basis_components?: string[];
    divisor?: number;
    per_day?: number;
    plan_assigned?: boolean;
  } | null;
  lstLeaveTypes: { strCode: string; strLabel: string; blnEncashable: boolean }[];
  blnEditable: boolean;
  strSettlementStatus: string;
};

export type FNFLeaveOverrideValues = {
  strLeaveTypeCode: string;
  strLeaveTypeName?: string | null;
  strMode: FNFLeaveOverrideMode;
  decDays: number | null;
  decAmount: number | null;
  strReason: string;
};

/** One row of the F&F register (kept separate from the payroll salary register). */
export type FNFRegisterRow = {
  strRecordUUID: string | null;
  strSettlementNumber: string;
  strEmployeeCode: string;
  strEmployeeName: string;
  strExitType: string;
  dtLastWorkingDate: string;
  strSettlementStatus: FNFSettlementStatus;
  dtPaidOn: string | null;
  strPaymentReferenceNo: string | null;
  decTotalEarnings: number;
  decTotalDeductions: number;
  decTotalRecoveries: number;
  decPfEmployee: number;
  decPfEmployer: number;
  decEsiEmployee: number;
  decEsiEmployer: number;
  decPt: number;
  decLwf: number;
  decTds: number;
  decNetPayable: number;
  decNetRecoverable: number;
  strDepartmentName?: string | null;
  strDesignationName?: string | null;
  dtDateOfJoining?: string | null;
  strServicePeriod?: string | null;
  decNoticePeriodDays?: number;
  decNoticeServedDays?: number;
  decNoticeShortfallDays?: number;
  decLeaveEncashedDays?: number;
  /** Amount per component column key (FNFRegisterComponentColumn.strKey). */
  dicComponents?: Record<string, number>;
};
/** A component column of the F&F register (Basic, HRA, Leave Encashment, ...). */
export type FNFRegisterComponentColumn = { strKey: string; strLabel: string; strSection: "earning" | "recovery" | "deduction" };
export type FNFRegisterResponse = {
  lstRows: FNFRegisterRow[];
  dicTotals: Record<string, number>;
  lstComponentColumns?: FNFRegisterComponentColumn[];
  dicComponentTotals?: Record<string, number>;
};

/** Leaver whose F&F is finalized and given (settlement paid or recovered). */
export type FNFLeaverRow = {
  intSettlementID: number;
  strRecordUUID: string | null;
  strSettlementNumber: string;
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  strDepartment: string | null;
  strDesignation: string | null;
  strLocation: string | null;
  dtDateOfJoining: string | null;
  dtDateOfExit: string | null;
  dtLastWorkingDate: string | null;
  strExitType: string | null;
  strExitReason: string | null;
  strSettlementStatus: string;
  decNetPayable: number;
  decNetRecoverable: number;
  dtPaidOn: string | null;
  strPaymentReferenceNo: string | null;
  strEmploymentStatus: string | null;
  blnIsInactive: boolean;
};
export type FNFLeaversResponse = { lstRows: FNFLeaverRow[]; intTotal: number; intActive: number; intInactive: number };
export type FNFLeaverInactiveResult = {
  intUpdated: number;
  intSkipped: number;
  lstUpdated: { intSettlementID: number; strEmployeeCode: string; strEmployeeName: string }[];
  lstSkipped: { intSettlementID: number; strEmployeeCode?: string; strEmployeeName?: string; strReason: string }[];
};

/** Generated F&F payslip (one row per version). */
export type FNFPayslipStatus = "Generated" | "Outdated" | "Superseded";
export type FNFPayslipRecord = {
  strRecordUUID: string;
  strPayslipNumber: string;
  intVersion: number;
  strPayslipStatus: FNFPayslipStatus;
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  strDepartmentName: string | null;
  strSettlementRecordUUID: string;
  strSettlementNumber: string;
  strSettlementStatus: FNFSettlementStatus;
  dtLastWorkingDate: string;
  decNetPayAmount: number;
  decNetRecoverableAmount: number;
  dtGeneratedOn: string;
};

/** Employee with an F&F settlement, for the F&F Reports filters. */
export type FNFPayslipEmployeeOption = {
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  strLabel: string;
  strSettlementRecordUUID: string;
  strSettlementStatus: FNFSettlementStatus;
  dtResignationDate: string | null;
  dtLastWorkingDate: string;
};

/** A regular (payroll run) payslip of the exiting employee. */
export type FNFRegularPayslipRecord = {
  intPayslipID: number;
  strRecordUUID: string;
  strPayslipNumber: string;
  strPayslipStatus: string;
  dtPayrollMonth: string;
  strRunCode: string;
  strRunName?: string;
  decGrossAmount: number;
  decNetPayAmount: number;
  dtGeneratedOn: string | null;
};

/** A payslip document ready to view/print/download. */
export type FNFPayslipDocument = { strHtml: string; strFileName: string; strRecordUUID?: string; strPayslipNumber?: string };

/** Bank payment advice row for a locked, net-payable settlement. */
export type FNFPaymentAdviceRow = {
  strSettlementNumber: string;
  strEmployeeCode: string;
  strEmployeeName: string;
  strAccountHolderName: string | null;
  strAccountNumber: string | null;
  strIfscCode: string | null;
  strBranchName: string | null;
  decAmount: number;
  strNarration: string;
  strIssue: string | null;
};
export type FNFPaymentAdviceResponse = { lstRows: FNFPaymentAdviceRow[]; decTotal: number; intIssueCount: number };
/** One settlement on the F&F Bank Transfer File. The full account number is only sent when asked for. */
export type FNFBankFileRow = {
  intID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  strSettlementMonth: string;
  strSettlementStatus: string;
  decNetPayAmount: number;
  strBankName: string | null;
  strBankAccountMasked: string | null;
  strBankAccountNumber: string | null;
  strIfscCode: string | null;
};
export type FNFBankFileFilterOptions = {
  lstEmployees: { strEmployeeCode: string; strEmployeeName: string }[];
  /** "YYYY-MM", oldest first. */
  lstMonths: string[];
  lstDepartments: string[];
  lstLocations: string[];
  lstAllocationEntities: string[];
};
export type FNFPolicyResponse = { objPolicy: FNFPolicy; objDefaults: FNFPolicy; blnIsDefault: boolean };

/** A problem found while calculating; "blocking" ones need an override reason before review. */
export type FNFCalculationValidation = {
  code: string;
  severity: "blocking" | "warning" | "info";
  message: string;
};

export type FNFAuditRecord = {
  intID: number;
  strActionCode: string;
  strFromStatus?: string | null;
  strToStatus?: string | null;
  strRemarks?: string | null;
  intActionBy?: number | null;
  dtActionOn?: string | null;
};

export type FNFStatementRecord = {
  intID: number;
  strStatementNumber: string;
  strStatementHTML?: string | null;
  objStatementJson?: Record<string, unknown> | null;
  dtGeneratedOn?: string | null;
  blnIsLatest?: boolean;
};

export type LoanAdvanceStatus = "draft" | "sent_back" | "pending_approval" | "approved" | "disbursed" | "active" | "closed" | "rejected" | "cancelled";
export type LoanAdvanceRequestType = "loan" | "advance";

export type LoanAdvanceCategoryRecord = {
  intID: number;
  strCategoryCode: string;
  strCategoryName: string;
  strRequestType: LoanAdvanceRequestType;
  strCategoryDescription?: string | null;
  decMaxRequestAmount?: number | null;
  intMaxInstallments?: number | null;
  decMinInstallmentAmount?: number | null;
  decDeductionCapPercent?: number | null;
  blnPreventDuplicateActive?: boolean;
  blnDocumentRequired?: boolean;
  blnInterestApplicable?: boolean;
  decCompanyInterestRatePercent?: number;
  blnPerquisiteTaxApplicable?: boolean;
  decBenchmarkInterestRatePercent?: number;
  strCalculationBasis?: string;
  strInterestRecoveryMode?: string;
  blnAutoDeductInPayroll?: boolean;
  blnFNFRecoveryEnabled?: boolean;
};

export type LoanAdvanceEmployeeRecord = {
  intID: number;
  strEmployeeCode?: string | null;
  strEmployeeName?: string | null;
  strDepartmentName?: string | null;
};

export type LoanAdvanceScheduleRecord = {
  intID: number;
  intInstallmentNo: number;
  dtPayrollMonth: string;
  decOpeningPrincipalBalance: number;
  decPrincipalDueAmount: number;
  decActualInterestAmount?: number;
  decBenchmarkInterestAmount?: number;
  decTaxablePerquisiteAmount?: number;
  decTotalDueAmount: number;
  decRecoveredPrincipalAmount?: number;
  decRecoveredInterestAmount?: number;
  decRecoveredTotalAmount?: number;
  decClosingPrincipalBalance: number;
  strScheduleStatus: string;
  // Stamped on exactly one row (the earliest touched installment) per prepayment event -- see
  // the Prepayment tab on the loan detail page.
  decPrepaymentAmount?: number | null;
  dtPrepaymentAppliedOn?: string | null;
  // HR verification step on the Loan Finalization screen -- one installment at a time.
  blnIsFinalized?: boolean;
  dtFinalizedOn?: string | null;
  intFinalizedBy?: number | null;
  dtFinalizationReopenedOn?: string | null;
  intFinalizationReopenedBy?: number | null;
  strFinalizationReopenReason?: string | null;
};

export type LoanAdvanceEmployeeBankAccountRecord = {
  intID: number;
  strBankName?: string | null;
  strAccountNumberMasked?: string | null;
  blnIsPrimary: boolean;
};

export type LoanAdvanceLedgerRecord = {
  intID: number;
  strLedgerEvent: string;
  strFromStatus?: string | null;
  strToStatus?: string | null;
  decEventAmount: number;
  decBalanceAfterEvent?: number;
  strRemarks?: string | null;
  dtEventOn: string;
  objNewValues?: { strAdjustmentMode?: string; intPaymentModeID?: number; intEmployeeBankAccountID?: number; strTransactionReferenceNo?: string } | null;
};

export type LoanAdvanceRecord = {
  intID: number;
  /** Public identifier used in URLs and API paths; the internal id stays server-side. */
  strRecordUUID: string;
  intEmployeeID: number;
  strLoanAdvanceNumber?: string | null;
  strRequestType: LoanAdvanceRequestType;
  intCategoryID: number;
  dtRequestDate: string;
  decRequestedAmount: number;
  decApprovedAmount: number;
  decDisbursedAmount?: number;
  decPrincipalOutstandingAmount?: number;
  decInterestOutstandingAmount?: number;
  decTotalOutstandingAmount?: number;
  strReason?: string | null;
  strEmployeeRemarks?: string | null;
  strApproverRemarks?: string | null;
  strPayrollRemarks?: string | null;
  strRecoveryMode: string;
  dtRecoveryStartMonth?: string | null;
  intNumberOfInstallments: number;
  decInstallmentAmount: number;
  blnLastInstallmentAdjustment?: boolean;
  blnAutoDeductInPayroll?: boolean;
  blnPerquisiteTaxApplicable?: boolean;
  decBenchmarkInterestRatePercent?: number;
  decTaxablePerquisiteYTD?: number;
  strWorkflowStatus: LoanAdvanceStatus;
  dtDisbursementDate?: string | null;
  strPaymentMode?: string | null;
  strTransactionReferenceNo?: string | null;
  // HR verification step on the Loan Finalization screen -- independent of strWorkflowStatus.
  blnIsFinalized?: boolean;
  dtFinalizedOn?: string | null;
  intFinalizedBy?: number | null;
  dtFinalizationReopenedOn?: string | null;
  intFinalizationReopenedBy?: number | null;
  strFinalizationReopenReason?: string | null;
  objEmployee?: LoanAdvanceEmployeeRecord | null;
  objCategory?: LoanAdvanceCategoryRecord | null;
  objPolicySnapshot?: LoanAdvanceCategoryRecord | Record<string, unknown> | null;
  objCalculationSnapshot?: Record<string, unknown> | unknown[] | null;
  lstSchedule?: LoanAdvanceScheduleRecord[];
  lstLedger?: LoanAdvanceLedgerRecord[];
};

export type LoanAdvanceFormValues = {
  intEmployeeID: number | "";
  strEmployeeCode: string;
  strRequestType: LoanAdvanceRequestType;
  intCategoryID: number | "";
  dtRequestDate: string;
  decRequestedAmount: string;
  decApprovedAmount: string;
  strReason: string;
  strEmployeeRemarks: string;
  strApproverRemarks: string;
  strPayrollRemarks: string;
  strRecoveryMode: string;
  dtRecoveryStartMonth: string;
  intNumberOfInstallments: string;
  decInstallmentAmount: string;
  blnLastInstallmentAdjustment: boolean;
  blnAutoDeductInPayroll: boolean;
};

export type LoanBudgetEmployeeScope = "all" | "specific";
// Company-level choice, one level up from LoanBudgetEmployeeScope: "all" means one shared limit
// applies to every designation; "specific" means each designation carries its own limit amount.
export type LoanBudgetDesignationScope = "all" | "specific";

export type LoanBudgetSummaryRecord = {
  intID: number;
  strFinancialYear: string;
  decTotalBudgetAmount: number;
  decApprovedTotal: number;
  decOutstandingTotal: number;
  decRemaining: number;
  strDesignationScope: LoanBudgetDesignationScope;
  blnIsActive: boolean;
  strRemarks?: string | null;
};

export type LoanBudgetEmployeeLimitRecord = {
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  decLimitAmount: number;
};

export type LoanBudgetDesignationLimitRecord = {
  intID: number;
  intDesignationID: number;
  strDesignationName?: string | null;
  strEmployeeScope: LoanBudgetEmployeeScope;
  decLimitAmount: number;
  lstEmployees: LoanBudgetEmployeeLimitRecord[];
};

export type LoanBudgetConfigurationRecord = {
  objBudget: LoanBudgetSummaryRecord;
  lstDesignationLimits: LoanBudgetDesignationLimitRecord[];
};

export type LoanBudgetFormValues = {
  strFinancialYear: string;
  decTotalBudgetAmount: string;
  strDesignationScope: LoanBudgetDesignationScope;
  strRemarks: string;
  lstDesignationLimits: {
    intDesignationID: number | "";
    decLimitAmount: string;
    strEmployeeScope: LoanBudgetEmployeeScope;
    lstEmployees: { intEmployeeID: number; strEmployeeCode: string; strEmployeeName: string; decLimitAmount: string }[];
  }[];
};

export type EmployeePayrollInputLineRecord = {
  intID: number;
  intSalaryComponentID: number;
  strComponentCode: string;
  strComponentName: string;
  strLineType: EmployeePayrollInputLineType;
  decAmount: number;
  strRemarks: string | null;
  strSourceType?: string | null;
  /** System or imported line (e.g. TDS import, arrear import): read-only, kept as is on save. */
  blnIsProtected?: boolean;
};

export type EmployeePayrollInputRecord = {
  intID: number;
  /** Public identifier used in URLs and API paths; the internal id stays server-side. */
  strRecordUUID: string;
  intPayrollRunID: number;
  strRunCode: string;
  strRunName: string;
  dtPayrollMonth: string | null;
  strRunStatus: string;
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  decCalendarDays: number | null;
  decWorkingDays: number | null;
  decPaidDays: number | null;
  decPayableDays: number | null;
  decLwpDays: number | null;
  decLopDays: number | null;
  strManualLwpSource: string | null;
  dtManualLwpCapturedOn: string | null;
  intManualLwpCapturedBy: number | null;
  strManualLwpReason: string | null;
  strRemarks: string | null;
  strStatus: EmployeePayrollInputStatus;
  blnIsLocked: boolean;
  intAdjustmentLineCount?: number;
  lstValidationMessages?: Array<{
    strLevel: string;
    strCode: string;
    strMessage: string;
    blnBlocking: boolean;
  }>;
};

export type EmployeePayrollInputListRecord = EmployeePayrollInputRecord;

export type EmployeePayrollInputDetailRecord = EmployeePayrollInputRecord & {
  lstLines: EmployeePayrollInputLineRecord[];
};

// ---------------------------------------------------------------------------
// Attendance-to-payroll integration (Stage 2/3)
// ---------------------------------------------------------------------------

export type AttendanceIntegrationStatusRecord = {
  strIntegrationStatus: "NOT_STARTED" | "IMPORTED" | "FINALIZED" | "REOPENED";
  intVersionNumber: number | null;
  intEmployeeCount: number;
  intReadyCount: number;
  intBlockedCount: number;
  intWarningCount: number;
  dtImportedOn: string | null;
  dtFinalizedOn: string | null;
  dtReopenedOn: string | null;
  strReopenReason: string | null;
};

export type AttendanceValidateRunResult = {
  intTotalEmployees: number;
  intReadyCount: number;
  intBlockedCount: number;
  intWarningCount: number;
  intAppliedCount: number;
  intFinalizedLockedCount: number;
  intPreservedManualCount: number;
  intSkippedCount: number;
  intInputLockedCount: number;
  dicIntegrationStatus?: AttendanceIntegrationStatusRecord;
  /** Who is behind each number (fetch result dialog). */
  dicFetchDetails?: AttendanceFetchDetails;
};

export type PayrollCheckEmployeeRef = {
  intEmployeeID: number | null;
  strEmployeeCode: string | null;
  strEmployeeName: string | null;
};

export type AttendanceFetchDetails = {
  intChangedCount: number;
  lstChanged: (PayrollCheckEmployeeRef & { decOldPaidDays: string | null; decPaidDays: string | null })[];
  intFirstFillCount: number;
  lstFirstFill: (PayrollCheckEmployeeRef & { decPaidDays: string | null })[];
  intKeptCount: number;
  lstKept: PayrollCheckEmployeeRef[];
  intBlockedCount: number;
  lstBlocked: (PayrollCheckEmployeeRef & { strDetail: string | null; intIssueCount: number })[];
  intLockedCount: number;
  lstLocked: (PayrollCheckEmployeeRef & { strDetail: string | null })[];
};

/** GET /payroll/runs/{id}/checks/pre-validate */
export type PayrollRunPreValidateChecks = {
  blnApplicable: boolean;
  blnAttendanceFinalized: boolean;
  intPendingLeaveCount: number;
  lstPendingLeave: (PayrollCheckEmployeeRef & { dtFromDate: string; dtToDate: string; strLeaveType: string | null; strStatus: string })[];
  intPendingRegularizationCount: number;
  lstPendingRegularizations: (PayrollCheckEmployeeRef & { dtDate: string })[];
  intBlockingExceptionCount: number;
  lstBlockingExceptions: (PayrollCheckEmployeeRef & { dtDate: string })[];
  /** Employees whose days would come from attendance but cannot be worked out (missing marks...). */
  intAttendanceIncompleteCount?: number;
  intAttendanceCheckedCount?: number;
  /** Employees whose payable days came from the payable-days import. */
  intImportedEmployeeCount?: number;
  lstAttendanceIncomplete?: (PayrollCheckEmployeeRef & { intMissingDays: number; strDetail: string })[];
  /** Employees whose days came from Fetch from Attendance (0 = nothing fetched yet). */
  intFetchedEmployeeCount?: number;
  intChangedSinceFetchCount: number;
  lstChangedSinceFetch: (PayrollCheckEmployeeRef & { blnNowBlocked: boolean; strDetail: string | null })[];
  intJoinerCount: number;
  intLeaverCount: number;
  lstJoinersLeavers: (PayrollCheckEmployeeRef & {
    blnJoiner: boolean;
    blnLeaver: boolean;
    dtDateOfJoining: string | null;
    dtExitDate: string | null;
    decServiceDays: string | null;
    decPaidDays: string | null;
    strSource: string | null;
    blnPaidMoreThanService: boolean;
  })[];
  intOverpaidJoinerLeaverCount: number;
};

/** GET /payroll/runs/{id}/checks/pre-lock */
export type PayrollRunPreLockReview = {
  intEmployeeCount: number;
  decNetPayTotal: string | null;
  objPreviousRun: {
    intPayrollRunID: number;
    strRunCode: string;
    strRunName: string;
    dtPayrollMonth: string | null;
    intEmployeeCount: number;
    decNetPayTotal: string | null;
  } | null;
  decChangePercentThreshold: string | null;
  intNetPayChangeCount: number;
  lstNetPayChanges: (PayrollCheckEmployeeRef & {
    decPreviousNetPay: string | null;
    decNetPay: string | null;
    decDifference: string | null;
    decChangePercent: string | null;
    decPreviousPaidDays: string | null;
    decPaidDays: string | null;
  })[];
  intNewEmployeeCount: number;
  lstNewEmployees: (PayrollCheckEmployeeRef & { decNetPay: string | null })[];
  intMissingEmployeeCount: number;
  lstMissingEmployees: (PayrollCheckEmployeeRef & { decPreviousNetPay: string | null; dtExitDate: string | null })[];
  intPaymentBlockerCount: number;
  lstPaymentBlockers: (PayrollCheckEmployeeRef & { decNetPay: string | null; lstReasons: string[]; strReason: string })[];
};

export type AttendanceReasonEntry = {
  strCode: string | null;
  strMessage: string | null;
  dtDate: string | null;
};

export type AttendanceDayBreakdownEntry = {
  strStatus: string | null;
  decPaidFraction: number | string | null;
  strSource: string | null;
};

export type EmployeeAttendancePreview = {
  decCalendarDays: number;
  decWorkingDays: number;
  decAttendanceDays: number;
  decPaidDays: number;
  decLwpLopDays: number;
  decPayableDays: number;
  decDenominator?: number;
  strDenominatorSource?: string | null;
  strReconciliationStatus?: string | null;
  dtEffectiveStart: string;
  dtEffectiveEnd: string;
  blnHasZeroServiceDays: boolean;
  blnBlocked: boolean;
  lstBlockingReasons: AttendanceReasonEntry[];
  lstWarnings: AttendanceReasonEntry[];
  dicDayBreakdown: Record<string, AttendanceDayBreakdownEntry>;
};

export type AttendanceTraceJson = {
  dtEffectiveStart: string | null;
  dtEffectiveEnd: string | null;
  blnBlocked: boolean;
  lstBlockingReasons: AttendanceReasonEntry[];
  lstWarnings: AttendanceReasonEntry[];
  decDenominator?: string | null;
  strDenominatorSource?: string | null;
  strReconciliationStatus?: string | null;
  dicDayBreakdown: Record<string, AttendanceDayBreakdownEntry>;
} | null;

export type AttendanceTraceRecord = {
  intID: number;
  intPayrollRunID: number;
  intEmployeeID: number;
  objAttendanceTraceJson: AttendanceTraceJson;
};

// Fields mirror clsPayrollRepository.listArrearInputLinesForEmployee's actual return
// shape - there is no strAdjustmentType/strEarningRecovery/decDifferenceAmount/
// strStatus/intSourceRunID field on the backend response despite caption keys
// (ARREARS_FIELD_ADJUSTMENT_TYPE, ARREARS_FIELD_EARNING_RECOVERY,
// ARREARS_FIELD_DIFFERENCE_AMOUNT, ARREARS_FIELD_SOURCE_RUN, ARREARS_FIELD_STATUS, etc.)
// existing for a richer UI - only render what is actually present here.
export type ArrearAdjustmentLine = {
  intID: number;
  intSalaryComponentID: number | null;
  strComponentCode: string | null;
  strComponentName: string | null;
  strLineType: string;
  decAmount: number;
  strRemarks: string | null;
  strSourceType: string;
  intSourceEntityID: number | null;
  intSourceEntityLineID: number | null;
  strSourceVersionRef: string | null;
  dtAddedOn: string | null;
};

/** Arrear automation: one original month x component (or PF/ESI on it) in the run that pays it. */
export type ArrearLineRecord = {
  intID: number;
  dtOriginalPayrollMonth: string;
  strTriggerType: string;
  strLineKind: string;
  strLineKindLabel: string;
  intSalaryComponentID: number | null;
  strComponentCode: string | null;
  strComponentName: string | null;
  decCalendarDays: number;
  decPaidDays: number;
  decPaidRate: number | null;
  decCorrectRate: number | null;
  decPaidAmount: number;
  decCorrectAmount: number;
  decAlreadyArrearedAmount: number;
  decArrearAmount: number;
  strStatus: "PREVIEW" | "HELD" | "PAYABLE" | "PAID" | string;
  intOriginalPayrollRunID: number | null;
  intImportBatchID: number | null;
};

/** One row of the Arrear Register (GET /payroll/arrear-register?format=json). */
export type ArrearRegisterRow = Omit<ArrearLineRecord, "strStatus"> & {
  strRunCode: string;
  strRunName?: string;
  /** "Oct 2026": the payroll month the arrear is paid in. */
  strPaidMonth: string;
  strEmployeeCode: string;
  strEmployeeName: string;
  strOriginalMonth: string;
  strOriginalFy: string;
  strItem: string;
  /** Display status: "Preview (not paid)", "Held", "To pay", "Paid". */
  strStatus: string;
};

export type RunArrearEmployeeRecord = {
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  strPeriodLabel: string;
  decArrearAmount: number;
  decRecoveryAmount: number;
  decPfEmployee: number;
  decEsiEmployee: number;
  strStatus: string;
  blnHeld: boolean;
};

export type RunArrearsRecord = {
  blnAvailable: boolean;
  strMode?: "off" | "shadow" | "on";
  blnRequiresReviewAck?: boolean;
  blnReviewAcknowledged?: boolean;
  dicSummary: {
    strMode: string;
    intEmployeeCount: number;
    decArrearTotal: number;
    decRecoveryTotal: number;
    intHeldCount: number;
    lstAboveAlert: string[];
    lstFailures: { intEmployeeID: number; strEmployeeCode: string; strMessage: string }[];
  } | null;
  lstEmployees: RunArrearEmployeeRecord[];
};

export type EmployeePayrollInputFormLine = {
  intTempID: number;
  /** Saved line id; absent for lines added in this session. */
  intID?: number;
  intSalaryComponentID: number | "";
  strLineType: EmployeePayrollInputLineType;
  strAmount: string;
  strRemarks: string;
  strSourceType?: string | null;
  blnIsProtected?: boolean;
};

export type EmployeePayrollInputFormValues = {
  intPayrollRunID: number | "";
  intEmployeeID: number | "";
  strCalendarDays: string;
  strWorkingDays: string;
  strPaidDays: string;
  strPayableDays: string;
  strLwpDays: string;
  strLopDays: string;
  strManualLwpReason: string;
  strManualLwpSource: string;
  dtManualLwpCapturedOn: string | null;
  intManualLwpCapturedBy: number | null;
  strRemarks: string;
  strStatus: EmployeePayrollInputStatus;
  blnIsLocked: boolean;
  lstLines: EmployeePayrollInputFormLine[];
};

export type EmployeePayrollInputFormOptions = {
  lstEmployees: (PayrollSelectOption & { dtDateOfJoining?: string | null })[];
  lstSalaryComponents: PayrollSelectOption[];
  lstPayrollRuns: PayrollRunOption[];
  lstLineTypes: { strCode: EmployeePayrollInputLineType; strLabel: string }[];
  lstStatuses: { strCode: EmployeePayrollInputStatus; strLabel: string }[];
};

export type PayrollResultLineRecord = {
  intID: number;
  intSalaryComponentID: number;
  strComponentCode: string;
  strComponentName: string;
  intDisplayOrder?: number | null;
  strComponentCategory: string;
  strLineType: string;
  decAmount: number;
  decCalculatedAmount?: number | null;
  decOriginalAmount?: number | null;
  decProratedAmount?: number | null;
  decQuantity?: number | null;
  decRate?: number | null;
  strSourceType?: string | null;
  intSourceEntityID?: number | null;
  intSourceEntityLineID?: number | null;
  strSourceLabel?: string | null;
  intFlexiAllocationID?: number | null;
  blnIsFlexiComponent?: boolean;
  blnIsFlexiResidual?: boolean;
  blnIsEmployerContribution?: boolean;
  blnIsEmployeeDeduction?: boolean;
  blnIsTaxLine?: boolean;
  blnIsDeclaredFlexi?: boolean;
  blnIsResidualTaxable?: boolean;
  blnIncludeInGross?: boolean;
  blnIncludeInNetPay?: boolean;
  blnIncludeInPayslip?: boolean;
  strCalculationSource?: string | null;
  objCalculationTrace?: Record<string, unknown> | null;
  dicLwpTrace?: Record<string, unknown> | null;
  blnIsWages?: boolean | null;
  blnIncludeInRemuneration?: boolean | null;
  strPayslipSection?: string | null;
  strBasisSnapshot?: string | null;
  strFormulaSnapshot?: string | null;
  strRemarks: string | null;
};

export type PayrollStatutoryResultRecord = {
  intID: number;
  intPayrollRunID: number;
  intEmployeePayrollResultID: number;
  intEmployeeID: number;
  strStatutoryCode: string;
  strStatutoryName: string | null;
  decBasisAmount: number;
  decEmployeeRatePercent: number | null;
  decEmployerRatePercent: number | null;
  decEmployeeAmount: number;
  decEmployerAmount: number;
  decTotalAmount: number;
  decCeilingAmount: number | null;
  strCalculationMode: string | null;
  intRuleID: number | null;
  strRemarks: string | null;
};

export type WageRulePreviewRecord = {
  wage_total?: number | null;
  non_wage_total?: number | null;
  wage_percent_of_ctc?: number | null;
  minimum_required_wage?: number | null;
  deemed_wage_shortfall?: number | null;
  deemed_wage_base?: number | null;
  calculation_basis?: string | null;
  threshold_percent?: number | null;
  total_remuneration_base?: number | null;
  total_remuneration_base_annual?: number | null;
  ctc_annual?: number | null;
  gross_annual?: number | null;
};

export type PayrollResultRecord = {
  intID: number;
  /** Public identifier used in URLs and API paths; the internal id stays server-side. */
  strRecordUUID: string;
  intPayrollRunID: number;
  /** The run's public identifier, so run-scoped calls from result screens need no internal id. */
  strPayrollRunRecordUUID: string | null;
  intEmployeePayrollInputID: number | null;
  strRunCode: string;
  strRunName: string;
  strRunStatus?: string;
  dtPayrollMonth: string | null;
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  strDepartmentName?: string | null;
  strLocationName?: string | null;
  strAllocationEntityName?: string | null;
  strBankName?: string | null;
  strBankCode?: string | null;
  strBankAccountMasked?: string | null;
  /** Full account number - only sent for the Bank Transfer File to users with the "view_full_account" right. */
  strBankAccountNumber?: string | null;
  strIfscCode?: string | null;
  strAccountHolderName?: string | null;
  strStatus: string;
  decGrossAmount: number;
  decDeductionAmount: number;
  decTaxAmount: number;
  decNetPayAmount: number;
  decOriginalSalaryAmount?: number;
  decLwpReductionAmount?: number;
  decGrossEarningsAmount: number;
  decEarningsSectionTotal?: number;
  decReimbursementSectionTotal?: number;
  decEmployeeDeductionTotal: number;
  decTaxTotal: number;
  decTotalEmployerCost: number;
  decFlexiBucketAmount: number;
  decDeclaredFlexiAmount: number;
  decResidualFlexiAmount: number;
  strRegimeUsed: string | null;
  decTaxableIncome: number;
  decAnnualTaxAmount: number;
  decMonthlyTds: number;
  dicTaxSummary?: {
    strRegimeUsed: string | null;
    decTaxableIncome: number;
    decProjectedTaxableIncome: number;
    decExemptionAmount: number;
    decDeclaredDeductionAmount: number;
    decStandardDeductionAmount: number;
    decTotalDeductionAmount: number;
    decAnnualTaxAmount: number;
    decTaxBeforeRebate: number;
    decRebateAmount: number;
    decMarginalRebateReliefAmount: number;
    decTaxAfterRebate: number;
    decSurchargeAmount: number;
    decMarginalSurchargeReliefAmount: number;
    decTaxAfterSurcharge: number;
    decCessAmount: number;
    decTotalTaxLiability: number;
    decMonthlyTds: number;
    intRemainingMonths: number | null;
    strRegimeTypeCode?: string | null;
    strSlabProfileCode?: string | null;
    strTaxRuleVersion?: string | null;
  };
  decRemunerationAmount: number;
  decActualWagesAmount: number;
  decActualNonWagesAmount: number;
  decAllowedNonWagesAmount: number;
  decExcessNonWagesAmount: number;
  decDeemedWagesAmount: number;
  decComplianceWageBaseAmount: number;
  decEmployerContributionTotal: number;
  decTaxableIncomeMonthly: number;
  dtPeriodStartDate?: string | null;
  dtPeriodEndDate?: string | null;
  decCalendarDays?: number | null;
  decPaidDays: number | null;
  decPayableDays?: number | null;
  decLwpDays?: number | null;
  decLopDays: number | null;
  intPayslipID: number | null;
  /** Public identifier the payslip-document URL routes on; null when no payslip exists yet. */
  strPayslipRecordUUID?: string | null;
  strPayslipNumber: string | null;
  strPayslipStatus: string | null;
  blnPayslipGenerated: boolean;
  dtPayslipGeneratedOn: string | null;
  strRemarks: string | null;
  objCalculationSnapshot?: Record<string, unknown> | unknown[] | null;
  objCalculationTrace?: Record<string, unknown> | null;
  dicWageRulePreview?: WageRulePreviewRecord | null;
} & PaymentHoldFields;

/** Salary payment hold of a processed result (no payslip / register / bank file while held). */
export type PaymentHoldFields = {
  blnPaymentHeld?: boolean;
  /** HELD, RELEASED, or null when the pay was never held. */
  strPaymentHoldStatus?: "HELD" | "RELEASED" | null;
  strPaymentHoldReason?: string | null;
  dtPaymentHeldOn?: string | null;
  strPaymentHeldByName?: string | null;
  dtPaymentReleasedOn?: string | null;
  strPaymentReleasedByName?: string | null;
  strPaymentReleaseRemarks?: string | null;
};

export type PaymentHoldFilter = "all" | "held" | "not_held";

export type PayrollRunPaymentHoldSummary = {
  intPayrollRunID: number;
  /** False until docs/apply_payroll_payment_hold.sql has created the table. */
  blnHoldAvailable: boolean;
  blnHoldAllowedForRun: boolean;
  blnCanHold: boolean;
  blnCanRelease: boolean;
  intHeldCount: number;
  decHeldNetPay: number;
  lstHolds: Array<PaymentHoldFields & { intEmployeeID: number }>;
};

export type PaymentHoldActionResult = {
  intHeldCount?: number;
  intReleasedCount?: number;
  intSkippedCount: number;
  intPayslipsSaved?: number;
};

export type PayrollResultListRecord = PayrollResultRecord;

export type PayrollResultDetailRecord = PayrollResultRecord & {
  lstLines: PayrollResultLineRecord[];
  lstStatutoryResults?: PayrollStatutoryResultRecord[];
};

export type TaxDeclarationItemRecord = {
  strCategoryCode: string | null;
  strSectionCode: string | null;
  strCategoryType: string | null;
  decDeclaredAmount: number;
  decApprovedAmount: number;
};

export type TaxSlabTraceRecord = {
  mode?: string;
  intSlabID?: number | null;
  from_amount: number;
  to_amount: number | null;
  taxable_amount: number;
  rate_percent: number;
  fixed_tax_amount?: number;
  tax_amount: number;
  slab_profile_code?: string | null;
};

export type TaxCessRuleRecord = {
  strCalculationBaseCode: string | null;
  fltCessRatePercent: number | null;
  decBaseAmount: number;
  decCessAmount: number;
};

export type VariablePayProjectedIncomeBreakdownRow = {
  strComponentCode: string | null;
  strComponentName: string | null;
  decMonthlyBaseAmount: number;
  intRemainingMonths: number;
  decProjectedAmount: number;
};

export type TaxCalculationDetailRecord = {
  intResultID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  strFinancialYearCode: string | null;
  strRegimeUsed: string | null;
  strRegimeTypeCode: string | null;
  decGrossTaxableIncomeYtd: number;
  decProjectedTaxableIncome: number;
  /** How much of decProjectedTaxableIncome comes from Separate-Payroll components (e.g. an
   * Allocation-Based Incentive) configured to project their remaining CTC/base entitlement into
   * annual tax ahead of actually being paid. 0 when no such component applies. */
  decVariablePayProjectedIncome: number;
  lstVariablePayProjectedIncomeBreakdown: VariablePayProjectedIncomeBreakdownRow[];
  dicExemptions: {
    decTotalAmount: number;
    lstItems: TaxDeclarationItemRecord[];
  };
  dicDeductions: {
    decDeclaredTotalAmount: number;
    lstItems: TaxDeclarationItemRecord[];
    decStandardDeductionAmount: number;
    dicStandardDeductionRule: Record<string, unknown> | null;
  };
  decNetTaxableIncome: number;
  lstSlabTrace: TaxSlabTraceRecord[];
  decTaxBeforeRebate: number;
  dicRebate: {
    decAmount: number;
    decMarginalReliefAmount: number;
    dicRule: Record<string, unknown> | null;
  };
  decTaxAfterRebate: number;
  dicSurcharge: {
    decAmount: number;
    decMarginalReliefAmount: number;
    dicRule: Record<string, unknown> | null;
  };
  decTaxAfterSurcharge: number;
  dicCess: {
    decTotalAmount: number;
    lstRules: TaxCessRuleRecord[];
  };
  decTotalTaxLiability: number;
  decTaxDeductedYtd: number;
  decMonthlyTds: number;
  intRemainingMonths: number | null;
  strSlabProfileCode: string | null;
  strTaxRuleVersion: string | null;
};

export type StatutoryReportCode = "ALL" | "PF" | "ESI" | "PT" | "LWF";

export type StatutoryReportRow = {
  intID: number;
  intPayrollRunID: number;
  intEmployeePayrollResultID: number;
  intEmployeeID: number;
  strRunCode: string;
  strRunName: string;
  dtPayrollMonth: string | null;
  strEmployeeCode: string;
  strEmployeeName: string;
  strDepartmentName?: string | null;
  strLocationName?: string | null;
  strAllocationEntityName?: string | null;
  strStatus: string;
  strStatutoryCode: string;
  strStatutoryName: string;
  decBasisAmount: number;
  decEmployeeRatePercent: number | null;
  decEmployerRatePercent: number | null;
  decEmployeeAmount: number;
  decEmployerAmount: number;
  decTotalAmount: number;
  decCeilingAmount: number | null;
  strCalculationMode: string | null;
  intRuleID: number | null;
  strRemarks: string | null;
};

export type TdsReportRow = {
  intID: number;
  intEmployeePayrollResultID: number;
  intEmployeeID: number;
  strRunCode: string;
  strRunName: string;
  dtPayrollMonth: string | null;
  strEmployeeCode: string;
  strEmployeeName: string;
  strDepartmentName?: string | null;
  strLocationName?: string | null;
  strAllocationEntityName?: string | null;
  strStatus: string;
  strFinancialYearCode: string | null;
  strRegimeUsed: string | null;
  decGrossTaxableIncomeYtd: number;
  decNetTaxableIncome: number;
  decTotalTaxLiability: number;
  decTaxDeductedYtd: number;
  decMonthlyTds: number;
  strSlabProfileCode: string | null;
  // decMonthlyTds is the TDS actually deducted; these show the system figure and its source.
  decSystemTds?: number;
  decTdsDifference?: number;
  strTdsSource?: string;
  strTdsSourceLabel?: string;
  strTdsMode?: string;
  strTdsModeLabel?: string;
};

export type VariablePayRegisterRow = {
  intID: number;
  intPayrollRunID: number;
  strRunCode: string;
  strRunName: string;
  dtPayrollMonth: string | null;
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  strAllocationEntityName?: string | null;
  strVariablePayTypeName: string;
  strComponentName: string;
  decInputAmount: number;
  decApprovedAmount: number;
  decFinalAmount: number;
  strTransactionStatus: string;
  strSourceType: string;
  strExternalReference: string | null;
  strRemarks: string | null;
  strRegimeUsed: string | null;
  decGrossEarningsAmount: number;
  decTaxTotal: number;
  decNetPayAmount: number;
  strPayrollRunStatus: string;
  lstEntityBreakup?: VariablePayEntityBreakup[];
};

export type VariablePayEntityBreakup = {
  intAllocationEntityID: number | null;
  strEntityCode: string;
  strEntityName: string;
  intDisplayOrder: number;
  decAllocationPercent: number | null;
  decAmount: number;
};

export type PayslipLineRecord = {
  strGroupCode: string;
  strSectionLabel: string;
  strLineType: string | null;
  strLineCode: string | null;
  strLineLabel: string;
  intDisplayOrder: number;
  decAmount: number;
  decBasisAmount: number | null;
  decEmployerAmount: number | null;
  strSourceType: string | null;
  blnIsEmployerContribution: boolean;
  objLineMeta?: Record<string, unknown> | null;
  strRemarks: string | null;
};

export type PayslipPreviewRecord = {
  intPayslipID: number | null;
  /** Public identifier the payslip-document URL routes on; null when no payslip exists yet. */
  strPayslipRecordUUID?: string | null;
  strPayslipNumber: string | null;
  strPayslipStatus: string;
  blnGenerated: boolean;
  dtGeneratedOn: string | null;
  dicCompany: {
    strCompanyName: string;
    strCompanyCode: string | null;
    strCompanyAddress: string | null;
    strCompanyPan: string | null;
    strCompanyTan: string | null;
    strLogoUrl: string | null;
  };
  dicRun: {
    strRunCode: string;
    strRunName: string;
    strRunStatus: string;
    dtPayrollMonth: string;
    strPayrollMonthLabel: string;
    dtPeriodStartDate: string | null;
    dtPeriodEndDate: string | null;
  };
  dicEmployee: {
    strEmployeeCode: string;
    strEmployeeName: string;
    strDepartmentName: string | null;
    strDesignationName: string | null;
    strLocationName: string | null;
    dtDateOfJoining: string | null;
    strPanNumber: string | null;
    strUanNumber: string | null;
    strEsiNumber: string | null;
    strPfNumber: string | null;
    strBankName: string | null;
    strBankAccountMasked: string | null;
  };
  dicAttendance: {
    decPayableDays: number;
    decPaidDays: number;
    decLopDays: number;
    decLwpDays: number;
    decCalendarDays: number;
  };
  lstEarnings: PayslipLineRecord[];
  lstDeductions: PayslipLineRecord[];
  lstReimbursements?: PayslipLineRecord[];
  lstStatutoryInformation?: PayslipLineRecord[];
  lstInformation: PayslipLineRecord[];
  lstEmployerContributions: PayslipLineRecord[];
  dicTax?: {
    strRegimeUsed: string | null;
    decTaxableIncome: number;
    decProjectedTaxableIncome?: number;
    decExemptionAmount?: number;
    decDeclaredDeductionAmount?: number;
    decStandardDeductionAmount?: number;
    decTotalDeductionAmount?: number;
    decTaxBeforeRebate?: number;
    decRebateAmount?: number;
    decMarginalRebateReliefAmount?: number;
    decTaxAfterRebate?: number;
    decSurchargeAmount?: number;
    decMarginalSurchargeReliefAmount?: number;
    decTaxAfterSurcharge?: number;
    decCessAmount?: number;
    decAnnualTaxAmount: number;
    decCurrentMonthTds: number;
    decTotalTaxLiability: number;
    intRemainingMonths: number | null;
    strRegimeTypeCode?: string | null;
    strSlabProfileCode?: string | null;
    strTaxRuleVersion?: string | null;
  };
  dicTotals: {
    decGrossEarnings: number;
    decEmployeeDeductions: number;
    decTaxTotal: number;
    decTotalDeductions: number;
    decNetPay: number;
    decEmployerContributionTotal: number;
    decTotalEmployerCost: number;
    strNetPayInWords: string;
  };
  dicSummary?: {
    decFlexiBucketAmount: number;
    decDeclaredFlexiAmount: number;
    decResidualFlexiAmount: number;
    decGrossEarningsAmount: number;
    decEmployeeDeductionTotal: number;
    decTaxTotal: number;
    decEmployerContributionTotal: number;
    decTotalEmployerCost: number;
  };
  dicFooter?: {
    strPayrollRunCode: string;
    strPayrollRunName: string;
    intPayrollResultID: number;
    intPayrollResultVersion: number;
    strPayslipNumber: string | null;
    strPayslipStatus: string;
    dtGeneratedOn: string | null;
    strSystemNote: string;
  };
  objTemplateSettings: Record<string, unknown>;
  strRemarks: string | null;
};

export type PayslipRunListRecord = {
  intPayslipID: number | null;
  /** Public identifier the payslip-document URL routes on; null when no payslip exists yet. */
  strPayslipRecordUUID?: string | null;
  intPayrollRunID: number;
  intEmployeeID: number;
  strPayslipNumber: string | null;
  strPayslipStatus: string;
  blnGenerated: boolean;
  dtGeneratedOn: string | null;
  strRunCode: string;
  strRunName: string;
  dtPayrollMonth: string;
  strEmployeeCode: string;
  strEmployeeName: string;
  decGrossEarnings: number;
  decTotalDeductions: number;
  decNetPay: number;
};

export type PayslipGenerateAllSummary = {
  intGeneratedCount: number;
  lstPayslips: {
    intPayslipID: number | null;
  /** Public identifier the payslip-document URL routes on; null when no payslip exists yet. */
  strPayslipRecordUUID?: string | null;
    strPayslipNumber: string | null;
    strEmployeeCode: string | null;
    strEmployeeName: string | null;
    strPayslipStatus: string | null;
  }[];
};

export type Form16ListRecord = {
  intForm16ID: number;
  /** Public identifier the Form 16 document URL routes on. */
  strRecordUUID: string;
  strForm16Number: string;
  strFinancialYearCode: string;
  strGenerationStatus: string;
  intSupersededForm16ID: number | null;
  dtGeneratedOn: string | null;
  dtPeriodStart: string | null;
  dtPeriodEnd: string | null;
  decGrossSalary: number;
  decTotalTaxDeducted: number;
  strEmployeeCode: string | null;
  strEmployeeName: string | null;
};

export type Form16QuarterlyBreakdown = {
  strQuarterCode: string;
  dtQuarterStart: string;
  dtQuarterEnd: string;
  decTaxableAmount: number;
  decTaxDeducted: number;
  decTaxDeposited: number;
};

export type Form16DeclarationBreakupRow = {
  strSectionCode: string;
  strCategoryName: string;
  decDeclaredAmount: number;
  decEligibleAmount: number;
};

export type Form16PreviewRecord = {
  intForm16ID: number;
  strForm16Number: string;
  strFinancialYearCode: string;
  strAssessmentYear: string;
  strGenerationStatus: string;
  dtPeriodStart: string | null;
  dtPeriodEnd: string | null;
  dtGeneratedOn: string | null;
  dicCompany: {
    strCompanyName: string;
    strCompanyAddress: string | null;
    strCompanyTan: string | null;
    strCompanyPan: string | null;
  };
  dicEmployee: {
    strEmployeeCode: string;
    strEmployeeName: string;
    strPanNumber: string | null;
    strWorkEmail: string | null;
  };
  strTaxRegimeLabel: string | null;
  dicAnnualSummary: Record<string, number>;
  lstQuarterlyBreakdown: Form16QuarterlyBreakdown[];
  lstDeclarationBreakup: Form16DeclarationBreakupRow[];
  decYtdReconciliationVariance: number;
  strSignatoryName: string | null;
  strSignatoryDesignation: string | null;
};

export type Form16GenerateResultRow = {
  intEmployeeID: number;
  blnSuccess: boolean;
  intForm16ID: number | null;
  strForm16Number: string | null;
  strEmployeeName: string | null;
  strMessage: string | null;
};

export type Form16GenerateCompanySummary = {
  intGeneratedCount: number;
  intFailedCount: number;
  lstResults: Form16GenerateResultRow[];
};

// Payroll-integration lifecycle for one loan/advance installment -- separate from its business
// strScheduleStatus (pending/recovered/partial/...), which never changes because of posting.
export const dicLoanRecoveryPostingStatus = {
  NOT_POSTED: 0,
  POSTED_TO_PAYROLL_INPUT: 10,
  PAYROLL_PROCESSED: 20,
  REVERSED_OR_UNPOSTED: 30,
  POSTING_ERROR: 90,
} as const;
export type LoanRecoveryPostingStatus = (typeof dicLoanRecoveryPostingStatus)[keyof typeof dicLoanRecoveryPostingStatus];

export type LoanRecoveryRunOption = {
  intID: number;
  strRecordUUID: string;
  strRunCode: string;
  strRunName: string;
  dtPayrollMonth: string;
  strRunStatus: string;
};

export type LoanRecoveryRow = {
  intScheduleID: number;
  intLoanAdvanceID: number;
  strLoanRecordUUID: string;
  strLoanAdvanceNumber?: string | null;
  strEmployeeCode: string;
  strEmployeeName: string;
  strCategoryName: string;
  intInstallmentNo: number;
  decOpeningPrincipalBalance: number;
  decPrincipalDueAmount: number;
  decInterestDueAmount: number;
  decTotalDueAmount: number;
  decClosingPrincipalBalance: number;
  strScheduleStatus: string;
  intPayrollPostingStatus: LoanRecoveryPostingStatus;
  blnRecoveryComponentConfigured: boolean;
  strPostingErrorMessage?: string | null;
  blnCanSkip: boolean;
  blnCanAdjust: boolean;
  blnCanPost: boolean;
  blnCanUnpost: boolean;
};

export type LoanRecoveryEligibleResult = {
  objRun: LoanRecoveryRunOption;
  lstRows: LoanRecoveryRow[];
};

export type LoanRecoveryPostResult = LoanRecoveryEligibleResult & {
  intPostedCount: number;
  intFailedCount: number;
};

// ------------------------------------------------------------------ Email Payslip (Reports > Payslips)
export type PayslipEmailStatus = "QUEUED" | "SENT" | "FAILED" | "SKIPPED";

export type PayslipEmailPermissions = {
  blnCanEmail: boolean;
  blnCanUpdateMaster: boolean;
  blnEmailConfigured: boolean;
  blnAvailable: boolean;
  blnTestMode: boolean;
  strTestRecipient: string | null;
};

/** One selected payslip in the Send Email dialog, as the server prepared it. */
export type PayslipEmailPrepareRow = {
  strRunID: string;
  intPayrollRunID: number;
  strRunName: string;
  dtPayrollMonth: string | null;
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  strMasterEmail: string;
  strMasterEmailSource: "work" | "personal" | "";
  strEmailIssue: string | null;
  strBlockingIssue: string | null;
  strIssueMessage: string | null;
  blnSendable: boolean;
  blnAlreadySent: boolean;
  dtLastSentOn: string | null;
  strLastSentTo: string | null;
};

export type PayslipEmailPrepareResult = {
  lstRows: PayslipEmailPrepareRow[];
  strPayslipFormat: string;
  strTestRecipient: string | null;
  blnEmailConfigured: boolean;
  blnCanUpdateMaster: boolean;
};

export type PayslipEmailSendItem = {
  strRunID: string;
  intEmployeeID: number;
  strEmail: string;
  blnUpdateMaster: boolean;
};

export type PayslipEmailQueueSummary = {
  strBatchID: string;
  intQueued: number;
  intSkipped: number;
  intAlreadySent: number;
  intInProgress: number;
  intMasterUpdated: number;
  lstMasterUpdateErrors: Array<{ intEmployeeID: number; strEmployeeCode: string; strReason: string }>;
  lstSkipped: Array<{ intPayrollRunID: number; intEmployeeID: number; strReason: string }>;
  blnTestMode: boolean;
};

export type PayslipEmailLogRecord = {
  intID: number;
  strBatchID: string;
  strRunID: string;
  intPayrollRunID: number;
  strRunName: string;
  dtPayrollMonth: string | null;
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  strEmailTo: string | null;
  strEmailSource: string;
  strDeliveredTo: string | null;
  strStatus: PayslipEmailStatus;
  strErrorMessage: string | null;
  blnIsResend: boolean;
  blnIsRetry: boolean;
  blnMasterUpdated: boolean;
  blnTestMode: boolean;
  strSentByName: string | null;
  dtSentOn: string | null;
  dtQueuedOn: string | null;
};

export type PayslipEmailBatchStatus = {
  strBatchID: string;
  blnActive: boolean;
  intTotal: number;
  intDone: number;
  intPercent: number;
  intQueued: number;
  intSent: number;
  intFailed: number;
  intSkipped: number;
  lstRows: PayslipEmailLogRecord[];
};
