import { payrollResultService } from "@/features/payroll/services/payrollResultService";
import type { PayrollResultListRecord, StatutoryReportCode, StatutoryReportRow, TdsReportRow, VariablePayRegisterRow } from "@/features/payroll/types";

export type PayrollReportFilters = {
  strSearchEmployee?: string;
  strSearchRun?: string;
  strStatus?: string;
  strDepartment?: string;
  strLocation?: string;
  strAllocationEntity?: string;
  strPayrollMonth?: string;
};

export type StatutoryReportFilters = PayrollReportFilters & {
  strStatutoryCode?: StatutoryReportCode;
};

const setBankFileEligibleStatuses = new Set(["Approved", "Published", "Paid", "Generated", "Calculated"]);

export const payrollReportService = {
  async getPayrollRegisterRows(
    objFilters?: PayrollReportFilters,
  ): Promise<PayrollResultListRecord[]> {
    // The calculation snapshot/trace (~7 KB per row) is never shown on the register. Employees whose
    // salary payment is on hold are not in the register until released.
    return payrollResultService.getPayrollResults({ ...objFilters, blnExcludeCalculationDetails: true, strPaymentHold: "not_held" });
  },

  async getBankFileRows(
    objFilters?: PayrollReportFilters,
    blnFullBankAccount = false,
  ): Promise<PayrollResultListRecord[]> {
    const strPickedStatus = objFilters?.strStatus && objFilters.strStatus !== "All" ? objFilters.strStatus : "";
    const objApiFilters = objFilters?.strStatus === "Approved"
      ? { ...objFilters, strStatus: "All" }
      : objFilters;
    // Held salary payments are never paid through the bank file (until released).
    const lstRows = await payrollResultService.getPayrollResults({ ...objApiFilters, blnExcludeCalculationDetails: true, strPaymentHold: "not_held", blnFullBankAccount });
    // A picked status keeps only that status (the API call above widens "Approved" to fetch everything).
    return lstRows.filter((dicRow) => setBankFileEligibleStatuses.has(dicRow.strStatus)
      && (!strPickedStatus || dicRow.strStatus === strPickedStatus));
  },

  async getStatutoryReportRows(
    objFilters?: StatutoryReportFilters,
  ): Promise<StatutoryReportRow[]> {
    return payrollResultService.getStatutoryReportRows(objFilters);
  },

  async getTdsReportRows(
    objFilters?: PayrollReportFilters,
  ): Promise<TdsReportRow[]> {
    return payrollResultService.getTdsReportRows(objFilters);
  },

  async getVariablePayRegisterRows(
    objFilters?: PayrollReportFilters & { strVariablePayType?: string },
  ): Promise<VariablePayRegisterRow[]> {
    return payrollResultService.getVariablePayRegisterRows(objFilters);
  },
};
