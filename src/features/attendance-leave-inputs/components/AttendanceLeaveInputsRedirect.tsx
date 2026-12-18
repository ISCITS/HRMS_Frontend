"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { MasterGridSkeleton } from "@/components/master/MasterListUi";
import { payrollRunService } from "@/features/payroll/services/payrollRunService";

/** The old screen's ?runId= is the run's record_uuid (or a legacy numeric id); Payroll Input takes the numeric id. */
function RedirectToPayrollInput() {
  const objRouter = useRouter();
  const strRunKey = useSearchParams().get("runId") ?? "";

  useEffect(() => {
    let blnCurrent = true;
    async function resolveTarget() {
      if (!strRunKey) return "/payroll/inputs";
      if (/^\d+$/.test(strRunKey)) return `/payroll/inputs?runId=${strRunKey}`;
      try {
        const objRun = await payrollRunService.getPayrollRunById(strRunKey);
        return `/payroll/inputs?runId=${objRun.intID}`;
      } catch {
        return "/payroll/inputs";
      }
    }
    resolveTarget()
      .then((strTarget) => {
        if (blnCurrent) objRouter.replace(strTarget);
      })
      .catch(() => undefined);
    return () => {
      blnCurrent = false;
    };
  }, [objRouter, strRunKey]);

  return <MasterGridSkeleton strControlId="attendance-leave-inputs.redirect.skeleton" intColumns={9} />;
}

export default function AttendanceLeaveInputsRedirect() {
  return (
    <Suspense fallback={<MasterGridSkeleton strControlId="attendance-leave-inputs.redirect.skeleton" intColumns={9} />}>
      <RedirectToPayrollInput />
    </Suspense>
  );
}
