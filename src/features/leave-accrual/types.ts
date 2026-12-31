// ACCRUAL01 - Leave Management > Accrual Run (leave earned per days worked).

export type AccrualLeaveTypeOption = {
  intLeaveTypeID: number;
  strLeaveTypeCode: string;
  strLeaveTypeName: string;
  decDaysPerCredit: number | null;
  decYearlyMaximum: number | null;
  decMaxBalance: number | null;
  strCreditYearCode: "CURRENT" | "NEXT" | string;
  dtAccrualStartDate: string | null;
  blnFromConfirmation: boolean;
};

export type AccrualEmployeeOption = {
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
};

export type AccrualRunOptions = {
  dtLeaveYearStart: string;
  dtLeaveYearEnd: string;
  lstLeaveTypes: AccrualLeaveTypeOption[];
  lstEmployees: AccrualEmployeeOption[];
};

export type AccrualRunRequest = {
  dtAccrueUpTo: string;
  intEmployeeID: number | null;
  intLeaveTypeID: number | null;
  strRemarks?: string | null;
};

export type AccrualLine = {
  intID?: number;
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  intLeaveTypeID: number;
  strLeaveTypeCode?: string;
  strLeaveTypeName?: string;
  strLeaveTypeLabel?: string | null;
  intEarningYear: number;
  intCreditLeaveYear: number;
  dtPeriodFrom: string | null;
  dtPeriodTo: string | null;
  decDaysWorked: number | null;
  decDaysPerCredit: number | null;
  decEarnedToDate: number | null;
  decPreviouslyAccounted: number | null;
  decCreditDays: number | null;
  decReversalDays: number | null;
  decForfeitedDays: number | null;
  decBalanceBefore?: number | null;
  decBalanceAfter: number | null;
  strNote: string | null;
  blnMoves?: boolean;
};

export type AccrualPreview = {
  dtAccrueUpTo: string;
  dtLeaveYearStart: string;
  dtLeaveYearEnd: string;
  intEmployeeCount: number;
  intMovingEmployeeCount: number;
  intMovingLineCount: number;
  decCreditDays: number;
  decReversalDays: number;
  decForfeitedDays: number;
  lstLines: AccrualLine[];
};

export type AccrualRun = {
  intID: number;
  strRecordUUID: string;
  dtAccrueUpTo: string;
  strScopeCode: "ALL" | "EMPLOYEE" | string;
  intEmployeeID: number | null;
  strEmployeeCode: string | null;
  strEmployeeName: string | null;
  intLeaveTypeID: number | null;
  strLeaveTypeLabel: string | null;
  strStatus: string;
  intEmployeeCount: number;
  intLineCount: number;
  decCreditDays: number | null;
  decReversalDays: number | null;
  decForfeitedDays: number | null;
  strRemarks: string | null;
  dtAddedOn: string | null;
  intAddedBy: number | null;
  strAddedByName: string | null;
  lstLines?: AccrualLine[];
};
