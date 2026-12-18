import { NextRequest, NextResponse } from "next/server";

import { ApiRequestError } from "@/Common/utils/apiErrorHandler";
import { ApiResultCode } from "@/Common/enums/AppEnums";
import { apiConstants } from "@/config/constants";
import { callBackendApi } from "@/lib/BackendApi";
import { generateCSRFToken } from "@/lib/csrfToken";
import { getServerAppOrigin, getServerCsrfSecretKey } from "@/lib/serverSecurity";
import type { ApiEnvelope, DashboardResponse } from "@/models/AuthModels";

import { getAccessTokenFromCookie, getAccessTokenFromRequest } from "@/app/api/auth/AuthProxy";

function buildFallbackDashboard(): ApiEnvelope<DashboardResponse> {
  return {
    ResultCode: ApiResultCode.Success,
    Msg: "Dashboard service is not available in the configured backend image.",
    Data: {
      strDashboardType: "MANAGEMENT",
      lstWidgets: [],
      lstQuickActions: [
        {
          strActionCode: "OPEN_EMPLOYEES",
          strActionName: "Employees",
          strRoutePath: "/employees",
          strIconName: "PeopleAlt",
        },
        {
          strActionCode: "OPEN_PAYROLL",
          strActionName: "Payroll",
          strRoutePath: "/payroll",
          strIconName: "Payments",
        },
      ],
      dtGeneratedOn: new Date().toISOString(),
    },
  };
}

function buildProtectedProxyHeaders(strAccessToken: string, objRequestHeaders?: Headers) {
  const strFrontendOrigin = getServerAppOrigin();
  const strTenantID = objRequestHeaders?.get("X-Tenant-Id")?.trim() || "";
  const strCompanyID = objRequestHeaders?.get("X-Company-Id")?.trim() || "";
  // Pass the browser's per-action correlation id on, so the dashboard load joins its login / click
  // in the audit trail.
  const strCorrelationID = objRequestHeaders?.get("X-Correlation-Id")?.trim() || "";
  return {
    Authorization: `Bearer ${strAccessToken}`,
    Origin: strFrontendOrigin,
    [apiConstants.csrfHeaderName]: generateCSRFToken(getServerCsrfSecretKey(), "DASHBOARD_VIEW"),
    ...(strTenantID ? { "X-Tenant-Id": strTenantID } : {}),
    ...(strCompanyID ? { "X-Company-Id": strCompanyID } : {}),
    ...(/^[0-9a-f-]{36}$/i.test(strCorrelationID) ? { "X-Correlation-Id": strCorrelationID } : {})
  };
}

export async function GET(request: NextRequest) {
  const strAccessToken = getAccessTokenFromRequest(request) || await getAccessTokenFromCookie();
  if (!strAccessToken) {
    return NextResponse.json(
      { ResultCode: 0, Msg: "Authentication token is missing.", Data: {} },
      { status: 401 }
    );
  }

  try {
    const strPayrollMonth = request.nextUrl.searchParams.get("payroll_month")?.trim() || "";
    const strLanguageID = request.nextUrl.searchParams.get("language_id")?.trim() || "";
    const objBackendParams = new URLSearchParams();
    if (strPayrollMonth) {
      objBackendParams.set("payroll_month", strPayrollMonth);
    }
    if (strLanguageID) {
      objBackendParams.set("language_id", strLanguageID);
    }
    const strQueryString = objBackendParams.toString();
    const strBackendPath = strQueryString ? `/api/v1/dashboard?${strQueryString}` : "/api/v1/dashboard";
    const objResult = await callBackendApi<ApiEnvelope<DashboardResponse>>(strBackendPath, {
      method: "GET",
      cache: "no-store",
      headers: buildProtectedProxyHeaders(strAccessToken, request.headers)
    });
    return NextResponse.json(objResult, { status: 200 });
  } catch (objError) {
    const intStatusCode = objError instanceof ApiRequestError ? objError.intStatusCode ?? 400 : 400;
    if (intStatusCode === 404) {
      return NextResponse.json(buildFallbackDashboard(), { status: 200 });
    }
    return NextResponse.json(
      {
        ResultCode: 0,
        Msg: objError instanceof Error ? objError.message : "Unable to load dashboard.",
        Data: {},
        RequestId: objError instanceof ApiRequestError ? objError.strRequestId : undefined,
      },
      { status: intStatusCode }
    );
  }
}
