/** One payroll run on the Payroll Process Logs list. */
export type PayrollRunLogRow = {
  intID: number;
  strRecordUUID: string;
  strRunName: string;
  dtPayrollMonth: string;
  strRunStatus: string;
  blnIsLocked: boolean;
  intEmployeeCount: number;
  intProcessedCount: number;
  intFailedCount: number;
  intReprocessCount: number;
  dtLastProcessedOn: string | null;
  strLastProcessedBy?: string | null;
};

/** One action done on a run (created, attendance fetched, validated, processed, locked...). */
export type PayrollRunLogActivity = {
  strActivityID: string;
  strActionCode: string;
  strAction: string;
  strStatus: "Success" | "Partial" | "Failed" | "Not completed";
  strDetails: string;
  intFailedCount: number;
  /** Employees the action failed for (at most 200). */
  lstFailures: Array<{ strEmployee: string; strMessage: string }>;
  strUserName: string | null;
  dtStartedOn: string;
  dtEndedOn: string;
};

export type PayrollRunLog = {
  dicRun: PayrollRunLogRow;
  lstActivities: PayrollRunLogActivity[];
};

export type PayrollRunLogFilters = {
  /** "YYYY-MM", "" = any month. */
  strPayrollMonth: string;
  /** Run status, "" = all. */
  strRunStatus: string;
  strSearchText: string;
};
