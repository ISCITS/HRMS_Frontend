import { masterApiService } from "@/services/master/MasterApiService";
import type { PayrollRunLog, PayrollRunLogFilters, PayrollRunLogRow } from "@/features/payroll-process-logs/types";

export const payrollProcessLogService = {
  /** One row per payroll run. */
  async getRuns(dicFilters: PayrollRunLogFilters): Promise<PayrollRunLogRow[]> {
    return (await masterApiService.getPayrollRunLogs(dicFilters)).Data;
  },

  /** Everything done on one run, newest first. */
  async getRunLog(strPayrollRunRecordUUID: string): Promise<PayrollRunLog> {
    return (await masterApiService.getPayrollRunLog(strPayrollRunRecordUUID)).Data;
  },
};
