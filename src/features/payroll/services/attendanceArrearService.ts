"use client";

import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { requestEncryptedApi } from "@/Common/utils/apiErrorHandler";

// Same right as Import Arrears (payroll_arrear_import).
const ARREAR_IMPORT = "PAYROLL_RUN_ARREAR_IMPORT";

export type AttendanceArrearEmployee = {
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string | null;
};

export type AttendanceArrearEntry = {
  intBatchID: number;
  intPayrollRunID: number;
  strRunCode: string | null;
  intEmployeeID: number | null;
  strEmployeeCode: string | null;
  strEmployeeName: string | null;
  strForMonth: string | null;
  decDays: number | null;
  decPaidDaysBefore: number | null;
  decPaidDaysAfter: number | null;
  strRemarks: string | null;
  decAmount: number;
  dtAddedOn: string | null;
};

export type AttendanceArrearStatus = {
  blnEnabled: boolean;
  strDisabledReason: string | null;
  blnAllowRecovery: boolean;
  lstEmployees: AttendanceArrearEmployee[];
  lstEntries: AttendanceArrearEntry[];
};

export type AttendanceArrearMonth = {
  strForMonth: string;
  strRunCode: string;
  decCalendarDays: number;
  decPaidDays: number;
  decUnpaidDays: number;
  decArrearDaysAlready: number;
};

export type AttendanceArrearComponent = {
  intSalaryComponentID: number;
  strComponentCode: string;
  strComponentName: string;
  decMonthlyRate: number;
  decPaidAmount: number;
  decCorrectAmount: number;
  decArrearAmount: number;
};

export type AttendanceArrearPreview = {
  intEmployeeID: number;
  strEmployeeCode: string;
  strEmployeeName: string | null;
  strForMonth: string;
  strSourceRunCode: string;
  decCalendarDays: number;
  decDays: number;
  decPaidDaysBefore: number;
  decPaidDaysAfter: number;
  lstComponents: AttendanceArrearComponent[];
  decTotalAmount: number;
  lstWarnings: string[];
  strStatutoryNote: string;
};

export type AttendanceArrearRequest = {
  intEmployeeID: number;
  strForMonth: string;
  decDays: number;
  strRemarks?: string | null;
};

function basePath(intRunID: number) {
  return `${ApiRoutePrefix.ApiV1}/payroll/runs/${intRunID}/attendance-arrears`;
}

export const attendanceArrearService = {
  async getStatus(intRunID: number): Promise<AttendanceArrearStatus> {
    const objResult = await requestEncryptedApi<AttendanceArrearStatus>({
      strPath: basePath(intRunID),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: "PAYROLL_RUN_VIEW",
      blnUseAuthHeader: true,
    });
    return objResult.Data as AttendanceArrearStatus;
  },

  async listMonths(intRunID: number, intEmployeeID: number): Promise<AttendanceArrearMonth[]> {
    const objResult = await requestEncryptedApi<AttendanceArrearMonth[]>({
      strPath: `${basePath(intRunID)}/employees/${intEmployeeID}/months`,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: ARREAR_IMPORT,
      blnUseAuthHeader: true,
    });
    return (objResult.Data as AttendanceArrearMonth[]) ?? [];
  },

  async preview(intRunID: number, objRequest: AttendanceArrearRequest): Promise<AttendanceArrearPreview> {
    const objResult = await requestEncryptedApi<AttendanceArrearPreview>({
      strPath: `${basePath(intRunID)}/preview`,
      strMethod: ApiRequestMethod.Post,
      objBody: objRequest,
      strMenuAction: ARREAR_IMPORT,
      blnUseAuthHeader: true,
    });
    return objResult.Data as AttendanceArrearPreview;
  },

  async add(intRunID: number, objRequest: AttendanceArrearRequest): Promise<{ intBatchID: number; decTotalAmount: number; strMessage: string }> {
    const objResult = await requestEncryptedApi<{ intBatchID: number; decTotalAmount: number; strMessage: string }>({
      strPath: basePath(intRunID),
      strMethod: ApiRequestMethod.Post,
      objBody: objRequest,
      strMenuAction: ARREAR_IMPORT,
      blnUseAuthHeader: true,
    });
    return objResult.Data as { intBatchID: number; decTotalAmount: number; strMessage: string };
  },

  async remove(intRunID: number, intBatchID: number): Promise<void> {
    await requestEncryptedApi<unknown>({
      strPath: `${basePath(intRunID)}/${intBatchID}`,
      strMethod: ApiRequestMethod.Delete,
      strMenuAction: ARREAR_IMPORT,
      blnUseAuthHeader: true,
    });
  },
};
