"use client";

import { ApiRequestMethod, ApiRoutePrefix } from "@/Common/enums/AppEnums";
import { requestEncryptedApi } from "@/Common/utils/apiErrorHandler";
import type { AccrualPreview, AccrualRun, AccrualRunOptions, AccrualRunRequest } from "@/features/leave-accrual/types";

const strLeaveViewAction = "LEAVE_VIEW";
const strLeaveManageAction = "LEAVE_MANAGE";
const strBasePath = `${ApiRoutePrefix.ApiV1}/leave/accrual-runs`;

async function requestApi<TData>(objOptions: {
  strPath: string;
  strMethod: ApiRequestMethod;
  strMenuAction: string;
  objBody?: unknown;
  objQueryParams?: Record<string, string | number | boolean | null | undefined>;
}) {
  return requestEncryptedApi<TData>({
    strPath: `${strBasePath}${objOptions.strPath}`,
    strMethod: objOptions.strMethod,
    strMenuAction: objOptions.strMenuAction,
    objBody: objOptions.objBody,
    objQueryParams: objOptions.objQueryParams,
    blnUseAuthHeader: true,
  });
}

// ACCRUAL01: Preview saves nothing; Submit works everything out again on the server and posts it.
export const leaveAccrualService = {
  async getOptions(): Promise<AccrualRunOptions> {
    const objResult = await requestApi<AccrualRunOptions>({ strPath: "/options", strMethod: ApiRequestMethod.Get, strMenuAction: strLeaveViewAction });
    return objResult.Data;
  },
  async preview(objPayload: AccrualRunRequest): Promise<AccrualPreview> {
    const objResult = await requestApi<AccrualPreview>({ strPath: "/preview", strMethod: ApiRequestMethod.Post, strMenuAction: strLeaveViewAction, objBody: objPayload });
    return objResult.Data;
  },
  async submit(objPayload: AccrualRunRequest): Promise<AccrualRun> {
    const objResult = await requestApi<AccrualRun>({ strPath: "", strMethod: ApiRequestMethod.Post, strMenuAction: strLeaveManageAction, objBody: objPayload });
    return objResult.Data;
  },
  async listRuns(): Promise<AccrualRun[]> {
    const objResult = await requestApi<AccrualRun[]>({ strPath: "", strMethod: ApiRequestMethod.Get, strMenuAction: strLeaveViewAction, objQueryParams: { limit: 200 } });
    return objResult.Data ?? [];
  },
  async getRun(intRunID: number): Promise<AccrualRun> {
    const objResult = await requestApi<AccrualRun>({ strPath: `/${intRunID}`, strMethod: ApiRequestMethod.Get, strMenuAction: strLeaveViewAction });
    return objResult.Data;
  },
};
