import { describe, expect, it } from "vitest";

import type { PayrollJobStatus, PayrollProcessSummary } from "@/features/payroll/types";
import { buildPayrollJobError, buildPayrollJobResult } from "@/features/payroll/utils/payrollJobResult";

function job(dicSummary: Partial<PayrollProcessSummary> | null, strStatus: PayrollJobStatus["strStatus"] = "completed", strError?: string): PayrollJobStatus {
  return {
    strStatus,
    blnActive: false,
    intPercent: 100,
    strError,
    dicSummary: dicSummary
      ? ({ strStatus: "Completed", intProcessedEmployeeCount: 0, intFailedEmployeeCount: 0, lstExceptions: [], ...dicSummary } as PayrollProcessSummary)
      : null,
  };
}

describe("buildPayrollJobResult", () => {
  it("reports success with the next step", () => {
    const objResult = buildPayrollJobResult("process", job({ intProcessedEmployeeCount: 12 }));
    expect(objResult.strSeverity).toBe("success");
    expect(objResult.strTitle).toBe("Processing successful");
    expect(objResult.strMessage).toBe("The payroll process is successful for 12 employees.\nReview Results and after verification Lock and finalize payroll");
  });

  it("names reprocess in the reprocess result", () => {
    const objResult = buildPayrollJobResult("reprocess", job({ intProcessedEmployeeCount: 499 }));
    expect(objResult.strTitle).toBe("Reprocessing successful");
    expect(objResult.strMessage).toBe("The payroll reprocess is successful for 499 employees.\nReview Results and after verification Lock and finalize payroll");
  });

  it("lists employee errors on a partial failure", () => {
    const objResult = buildPayrollJobResult(
      "process",
      job({
        intProcessedEmployeeCount: 5,
        intFailedEmployeeCount: 1,
        lstExceptions: [{ intEmployeeID: 1, strEmployeeCode: "E001", strMessage: "No salary structure." }],
      }),
    );
    expect(objResult.strSeverity).toBe("warning");
    expect(objResult.lstDetails).toEqual(["E001: No salary structure."]);
  });

  it("is an error when every employee failed", () => {
    const objResult = buildPayrollJobResult("process", job({ intProcessedEmployeeCount: 0, intFailedEmployeeCount: 2 }));
    expect(objResult.strSeverity).toBe("error");
  });

  it("caps the error list", () => {
    const lstExceptions = Array.from({ length: 25 }, (_, intIndex) => ({ intEmployeeID: intIndex, strEmployeeCode: `E${intIndex}`, strMessage: "x" }));
    const objResult = buildPayrollJobResult("process", job({ strStatus: "Failed", intFailedEmployeeCount: 25, lstExceptions }));
    expect(objResult.lstDetails).toHaveLength(20);
    expect(objResult.intMoreCount).toBe(5);
  });

  it("reports blocking validation", () => {
    const objResult = buildPayrollJobResult(
      "process",
      job({ strStatus: "ValidationFailed", dicValidationSummary: { intBlockingErrorCount: 4 } as PayrollProcessSummary["dicValidationSummary"] }),
    );
    expect(objResult.strSeverity).toBe("error");
    expect(objResult.strMessage).toContain("4 validation error(s)");
    expect(objResult.blnFocusValidationSummary).toBe(true);
  });

  it("shows the server error of a failed job", () => {
    const objResult = buildPayrollJobResult("reprocess", job(null, "failed", "Payroll run is locked and cannot be reprocessed."));
    expect(objResult.strSeverity).toBe("error");
    expect(objResult.strMessage).toBe("Payroll run is locked and cannot be reprocessed.");
  });
});

describe("buildPayrollJobError", () => {
  it("falls back to a generic message", () => {
    expect(buildPayrollJobError("process").strMessage).toBe("Unable to process the payroll run.");
  });
});
