export type AuditOutcome = "SUCCESS" | "FAILURE" | "PENDING";
export type AuditChangeState = "VALUE" | "REDACTED" | "UNAVAILABLE" | "DELETED";

export type AuditOption = { intID: number; strLabel: string };

export type AuditTrailFormOptions = {
  lstUsers: (AuditOption & { strEmployeeCode?: string | null; blnIsActive: boolean })[];
  lstMenus: (AuditOption & { strMenuCode?: string | null })[];
  lstActionCodes: string[];
  lstOutcomes: AuditOutcome[];
  lstCriticalEntities: string[];
  /** Audited tables installed in this tenant's database (Data Changes module / table filters). */
  lstHistoryTables: AuditHistoryTable[];
  intMaxRangeDays: number;
};

export type AuditHistoryTable = { strTable: string; strLabel: string; strModule: string };

export type AuditFieldChange = {
  strField: string;
  strState: AuditChangeState;
  strOldValue: string | null;
  strNewValue: string | null;
};

export type AuditHistoryRecord = {
  intHistoryID: number;
  /** Set when several updates from the same save were merged into this record. */
  lstHistoryIDs?: number[];
  strAction: "UPDATE" | "DELETE";
  dtChangedOn: string;
  intChangedByUserID: number | null;
  strChangedBy: string | null;
  blnUnattributed: boolean;
  strApiUUID: string | null;
  /** Audited table the change was made in, e.g. tblemployeebankaccount, and its display label. */
  strSourceTable: string;
  strSourceLabel: string;
  strModule: string | null;
  intSourceID: number | null;
  blnRecordDeleted: boolean;
  /** Employee the changed row belongs to (null for masters such as Department). */
  intEmployeeID: number | null;
  strEmployeePublicID: string | null;
  strEmployeeCode: string | null;
  strEmployeeName: string | null;
  blnEmployeeDeleted: boolean;
  lstChanges: AuditFieldChange[];
};

export type AuditTimelineEvent = {
  strSource: "API" | "API_LEGACY" | "LOGIN" | "SESSION" | "MFA" | "CRITICAL" | "DATA_CHANGE";
  strEventKey: string;
  dtEventOn: string;
  intUserID?: number | null;
  strUser?: string | null;
  intSessionID?: number | null;
  intMenuID?: number | null;
  strMenuName?: string | null;
  strActionCode?: string | null;
  strOutcome: AuditOutcome;
  intStatus?: number | null;
  strDescription?: string | null;
  strEndpoint?: string | null;
  strMethod?: string | null;
  strApiUUID?: string | null;
  strCorrelationID?: string | null;
  strSourceCode?: string | null;
  strEntityName?: string | null;
  strEmployeeCode?: string | null;
  strEmployeeName?: string | null;
  strEmployeePublicID?: string | null;
  intDataChangeCount?: number;
  blnIdentityUnresolved?: boolean;
  blnLockTriggered?: boolean;
  strIPAddress?: string | null;
  intHistoryID?: number;
};

export type AuditSessionContext = {
  intSessionID: number;
  dtStartedOn: string;
  dtLastSeenOn: string | null;
  dtEndedOn: string | null;
  dtExpiresOn: string | null;
  blnStartedBeforeRange: boolean;
  strLoginMethod: string | null;
};

export type AuditPage<TRecord> = {
  intPage: number;
  intPageSize: number;
  blnHasMore: boolean;
} & TRecord;

export type AuditTimelinePage = AuditPage<{
  lstEvents: AuditTimelineEvent[];
  lstCoverageNotes: string[];
  lstSessions?: AuditSessionContext[];
  intStalePendingCount?: number | null;
}>;

export type AuditHistoryPage = AuditPage<{ lstRecords: AuditHistoryRecord[] }>;

export type AuditEmployeeHistoryPage = AuditHistoryPage & {
  dicEmployee: { strEmployeeCode: string | null; strEmployeeName: string | null; blnIsCurrent: boolean };
};

export type AuditCriticalEvent = {
  intID: number;
  dtEventOn: string;
  intUserID: number | null;
  strUser: string | null;
  strEntityName: string | null;
  intEntityID: number | null;
  strActionCode: string | null;
  lstChangedFields: string[];
};

export type AuditCriticalPage = AuditPage<{ lstRecords: AuditCriticalEvent[] }>;

export type AuditApiEventDetail = {
  dicEvent: {
    strApiUUID: string;
    dtEventOn: string;
    dtCompletedOn: string | null;
    intUserID: number | null;
    strUser: string | null;
    intSessionID: number | null;
    strActionCode: string | null;
    strEndpoint: string | null;
    strMethod: string | null;
    intStatus: number | null;
    strOutcome: AuditOutcome;
    strMessage: string | null;
    decExecutionTimeMs: number | null;
    strSourceCode: string | null;
    strCorrelationID: string | null;
    strIPAddress: string | null;
  };
  lstDataChanges: AuditHistoryRecord[];
  lstGroupedCalls: {
    strApiUUID: string;
    strActionCode: string | null;
    strEndpoint: string | null;
    strMethod: string | null;
    intStatus: number | null;
    strOutcome: AuditOutcome;
    dtEventOn: string;
  }[];
};

export type AuditRangeFilters = {
  strFrom: string; // datetime-local value (tenant-local wall time)
  strTo: string;
  intUserID: number | "";
};
