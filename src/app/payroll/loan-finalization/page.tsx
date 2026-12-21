"use client";

import { useSearchParams } from "next/navigation";

import LoanFinalizationPage from "@/features/payroll/components/LoanFinalizationPage";

export default function PayrollLoanFinalizationRoute() {
  // Read ?runId= through Next's router: on an in-app link from the Payroll Run page the browser URL
  // is updated only after the new page first renders, so window.location still shows the old page.
  const strRunUUID = (useSearchParams().get("runId") ?? "").trim();
  return <LoanFinalizationPage key={strRunUUID || "menu"} strInitialRunUUID={strRunUUID} />;
}
