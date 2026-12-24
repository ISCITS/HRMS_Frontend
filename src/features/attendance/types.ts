export type AttendanceRecord = {
  date: string;
  status: string;
  checkIn: string;
  checkOut: string;
};

export type AttendancePolicy = {
  intID: number;
  intCompanyID: number | null;
  strPolicyCode: string;
  strPolicyName: string | null;
  strDescription: string | null;
  intLocationID: number | null;
  intGradeID: number | null;
  intEmploymentTypeID: number | null;
  intLateGraceMinutes: number;
  intEarlyDepartureGraceMinutes: number;
  strInTime: string | null;
  strOutTime: string | null;
  decFullDayThresholdHours: number;
  decHalfDayThresholdHours: number;
  decAbsentThresholdHours: number;
  blnInPunchRequired: boolean;
  blnOutPunchRequired: boolean;
  strMissingPunchTreatmentCode: "EXCEPTION" | "ABSENT" | "HALF_DAY" | "IGNORE";
  intWorkHoursRoundingMinutes: number;
  blnOtEnabled: boolean;
  decOtMinHours: number;
  blnOtCompOffConversionEnabled: boolean;
  intCompOffLeaveTypeID: number | null;
  blnLateDeductionEnabled: boolean;
  intLateArrivalDays: number | null;
  strLateArrivalDeductionType: "HALF_DAY" | "FULL_DAY" | null;
  strWeeklyOffPattern: string;
  blnIsDefault: boolean;
  dtEffectiveFrom: string;
  dtEffectiveTo: string | null;
  blnIsActive: boolean;
  strRemarks: string | null;
  lstTexts?: AttendancePolicyText[];
  blnHasAssignmentsOrUsage?: boolean;
};

export type AttendancePolicyFormValues = Omit<AttendancePolicy, "intID" | "blnHasAssignmentsOrUsage">;
export type AttendancePolicyList = { lstItems: AttendancePolicy[]; intTotal: number; intPage: number; intPageSize: number };

export type AttendancePolicyText = {
  intLanguageID: number;
  strPolicyName: string;
  strDescription: string | null;
};

export type AttendancePolicyAssignmentEmployee = {
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  intDepartmentID: number | null;
  strDepartmentName: string | null;
  intDesignationID: number | null;
  strDesignationName: string | null;
  intEntityID: number | null;
  strEntityName: string | null;
  strEmployeeStatus: string;
  intCurrentPolicyID: number | null;
  strCurrentPolicyCode: string | null;
  strCurrentPolicyName: string | null;
  dtCurrentEffectiveFrom: string | null;
  dtCurrentEffectiveTo: string | null;
};

export type AttendancePolicyAssignmentHistory = {
  intID: number;
  intEmployeeID: number;
  strEmployeeCode: string | null;
  strEmployeeName: string | null;
  intAttendancePolicyID: number;
  strPolicyCode: string | null;
  strPolicyName: string | null;
  dtEffectiveFrom: string;
  dtEffectiveTo: string | null;
  strAssignmentStatus: string;
  strSourceType: string;
  strAssignmentReason: string | null;
  blnIsCurrent: boolean;
  dtAddedOn?: string | null;
  intAddedBy?: number | null;
  dtLastModifiedOn?: string | null;
};

export type PolicyRosterPeriodType = "WEEKLY" | "MONTHLY";

export type PolicyRosterConfig = {
  strPeriodType: PolicyRosterPeriodType;
  /** 0 = Monday ... 6 = Sunday. */
  intWeekStartDay: number;
};

export type PolicyRosterEmployee = {
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string;
  intDepartmentID: number | null;
  strDepartmentName: string | null;
  strEmployeeStatus: string;
  /** ISO date -> assigned policy id; dates with no assignment are absent. */
  dicDayPolicyIDs: Record<string, number>;
};

export type PolicyRosterGrid = {
  dtFrom: string;
  dtTo: string;
  lstEmployees: PolicyRosterEmployee[];
};

export type PolicyRosterCell = {
  intEmployeeID: number;
  dtDate: string;
  intAttendancePolicyID: number | null;
};

export type PolicyRosterSaveResult = {
  intEmployeesAffected: number;
  intRunsSaved: number;
  intRunsCleared: number;
  intFinalizedDaysInWindow: number;
};

export type AttendancePolicyAssignmentRequest = {
  lstEmployeeIDs: number[];
  intAttendancePolicyID: number;
  dtEffectiveFrom: string;
  dtEffectiveTo: string | null;
  strAssignmentReason: string | null;
  blnReplaceExisting: boolean;
};

export type AttendancePolicyAssignmentResult = {
  intAssignedCount: number;
  intClosedCount: number;
  lstAssignments: AttendancePolicyAssignmentHistory[];
};

export type DailyAttendanceRow = {
  intID: number | null;
  intEmployeeID: number;
  dtWorkDate: string;
  strEmployeeCode: string;
  strEmployeeName: string;
  intDepartmentID: number | null;
  strDepartmentName: string | null;
  intLocationID: number;
  strLocationName: string | null;
  intEntityID?: number | null;
  strEntityName?: string | null;
  strShiftName?: string | null;
  strShiftStart?: string | null;
  strShiftEnd?: string | null;
  strStatus: string | null;
  strFirstIn: string | null;
  strLastOut: string | null;
  decWorkedHours: number;
  intLateMinutes: number;
  intEarlyMinutes: number;
  decOtHours: number;
  blnIsPaid: boolean;
  strRemark: string | null;
  strArrivalStatus?: "ON_TIME" | "LATE" | "NONE" | null;
  intLateOccurrenceNumber?: number | null;
  strLopReasonLabel?: string | null;
};

export type DailyAttendanceSaveRow = {
  intEmployeeID: number;
  strStatus: string;
  tmFirstIn: string | null;
  tmLastOut: string | null;
  decWorkedHours: number;
  intLateMinutes: number;
  intEarlyMinutes: number;
  decOtHours: number;
  blnIsPaid: boolean;
  strRemark: string | null;
};

// Single-row HR Edit/Override payload (Attendance Finalization POC stabilization,
// Developer Guide Section E). Reason is mandatory whenever the row already exists.
export type DailyAttendanceOverrideRequest = DailyAttendanceSaveRow & { dtWorkDate: string };

export type DailyAttendanceValidationResult = { intRowIndex: number; intEmployeeID: number; blnValid: boolean; strErrorCode: string | null; strMessage: string | null };
export type DailyAttendanceBulkResult = { blnSaved: boolean; intSavedCount: number; lstResults: DailyAttendanceValidationResult[] };

export type DailyAttendanceBulkFillRangeRequest = {
  intEmployeeID: number;
  dtFromDate: string;
  dtToDate: string;
  strDefaultStatus: string;
  blnSkipResolvedDays: boolean;
  blnOverwriteExisting: boolean;
};

export type DailyAttendanceBulkFillSkippedDay = { dtDate: string; strReason: string; strMessage?: string | null };
export type DailyAttendanceBulkFillRangeResult = {
  intEmployeeID: number;
  intCreatedCount: number;
  intSkippedCount: number;
  lstCreatedDates: string[];
  lstSkipped: DailyAttendanceBulkFillSkippedDay[];
};

export type ImportIssue = {
  intID: number;
  strEmployeeCode: string | null;
  strEmployeeName: string | null;
  intEmployeeID?: number | null;
  strFileName?: string | null;
  dtWorkDate: string;
  strStatus: string | null;
  strMessage: string;
  strExceptionStatus: string;
  dtDetectedOn: string | null;
};

export type ImportIssueList = { lstItems: ImportIssue[]; intTotal: number; intPage: number; intPageSize: number };

export type DailyAttendanceFinalizeRequest = {
  dtWorkDate: string;
  intDepartmentID?: number;
  intLocationID?: number;
  intEntityID?: number;
  intEmployeeID?: number;
};

export type DailyAttendanceFinalizeSkippedEmployee = {
  intEmployeeID: number;
  strEmployeeCode?: string | null;
  strReason: string;
  strMissingDirection?: string | null;
};

export type DailyAttendanceFinalizeConfigError = { intEmployeeID: number; strEmployeeCode?: string | null; strReason: string };

export type AttendanceImportRow = {
  intExcelRowNumber: number;
  strEmployeeCode: string;
  strEmployeeName: string | null;
  intEmployeeID: number | null;
  strRawDate: string;
  dtWorkDate: string | null;
  strStatus: string;
  strFirstIn: string | null;
  strLastOut: string | null;
  strRawShift: string | null;
  intShiftID: number | null;
  intLateMinutes: number;
  intEarlyMinutes: number;
  decWorkedHours?: number;
  decOtHours?: number;
  blnClientLate: boolean | null;
  blnClientEarly: boolean | null;
  strWarning: string | null;
  blnValid: boolean;
  strErrorMessage: string | null;
  blnWillOverwrite: boolean;
};

export type AttendanceImportSourceColumn = { intIndex: number; strName: string };
export type AttendanceImportField = { strKey: string; strLabel: string; blnRequired: boolean };
export type AttendanceImportMapping = Record<string, number | null>;
export type AttendanceImportMappingIssue = { strFieldKey: string; strMessage: string };

export type AttendanceImportPreviewResult = {
  lstSourceColumns: AttendanceImportSourceColumn[];
  lstFields: AttendanceImportField[];
  dicMapping: AttendanceImportMapping;
  intHeaderRowNumber: number;
  lstMappingIssues: AttendanceImportMappingIssue[];
  blnNeedsMapping: boolean;
  lstRows: AttendanceImportRow[];
  intTotal: number;
  intValid: number;
  intErrors: number;
  intWillOverwrite: number;
};

export type AttendanceImportCommitRow = {
  intExcelRowNumber: number;
  intEmployeeID: number;
  dtWorkDate: string;
  strStatus: string;
  tmFirstIn: string | null;
  tmLastOut: string | null;
  intShiftID: number | null;
};

export type ImportFileLogItem = {
  intID: number;
  strModuleCode: string;
  strFileName: string;
  intFileSizeBytes: number | null;
  strSourceCode: string;
  strStatusCode: string;
  intTotalRows: number | null;
  intValidRows: number | null;
  intInvalidRows: number | null;
  intCreatedCount: number | null;
  intUpdatedCount: number | null;
  intSkippedCount: number | null;
  strMessage: string | null;
  strUploadedByName: string | null;
  dtUploadedOn: string;
  dtCompletedOn: string | null;
};

export type ImportFileLogList = {
  lstItems: ImportFileLogItem[];
  intTotal: number;
  intPage: number;
  intPageSize: number;
};

export type AttendanceImportInvalidRow = {
  intExcelRowNumber: number;
  strEmployeeCode: string | null;
  strRawDate: string | null;
  dtWorkDate: string | null;
  intEmployeeID: number | null;
  strStatus: string | null;
  strMessage: string;
  // Kept so a row held for an unknown employee can be re-applied later.
  strFirstIn?: string | null;
  strLastOut?: string | null;
  intShiftID?: number | null;
};

export type UnmatchedImportEmployee = {
  intID: number;
  strEmployeeCode: string;
  strStatus: "PENDING" | "LINKED" | "IGNORED";
  intLinkedEmployeeID: number | null;
  intOpenRowCount: number;
  dtFirstWorkDate: string | null;
  dtLastWorkDate: string | null;
  dtFirstSeenOn: string | null;
  dtLastSeenOn: string | null;
  strLastFileName: string | null;
  strResolutionRemarks: string | null;
  dtResolvedOn: string | null;
};

export type UnmatchedImportEmployeeList = {
  lstItems: UnmatchedImportEmployee[];
  intTotal: number;
  intPage: number;
  intPageSize: number;
};

export type UnmatchedImportLinkResult = {
  intID: number;
  strStatus: string;
  intLinkedEmployeeID: number;
  intRowsFound: number;
  intRowsApplied: number;
  intRowsNotApplied: number;
  lstNotApplied: { intExcelRowNumber: number; strMessage: string }[];
};

export type AttendanceImportCommitFailure = {
  intExcelRowNumber: number;
  intEmployeeID: number | null;
  strMessage: string;
};

export type AttendanceImportCommitResult = {
  intCreated: number;
  intUpdated: number;
  intSkipped: number;
  intExceptionsRecorded: number;
  lstFailures: AttendanceImportCommitFailure[];
};

export type ScheduledImportFileResult = {
  strFile: string;
  strOutcome: "processed" | "failed" | "deferred";
  strMessage?: string;
  intTotal?: number;
  intCreated?: number;
  intUpdated?: number;
  intSkipped?: number;
};

export type ScheduledImportRunResult = {
  intFilesFound: number;
  intFilesProcessed: number;
  intFilesFailed: number;
  intFilesDeferred: number;
  intCreated: number;
  intUpdated: number;
  intSkipped: number;
  strNote?: string;
  lstFiles: ScheduledImportFileResult[];
};

export type DailyAttendanceFinalizeResult = {
  dtWorkDate: string;
  intProcessed: number;
  intFinalized: number;
  intExceptionsCreated: number;
  lstSkipped: DailyAttendanceFinalizeSkippedEmployee[];
  lstConfigurationErrors: DailyAttendanceFinalizeConfigError[];
};
