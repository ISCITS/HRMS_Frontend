"use client";

import { useCallback, useEffect, useState } from "react";
import { attendanceService } from "@/features/attendance/services/attendanceService";
import type {
  AttendancePolicy,
  AttendancePolicyAssignmentEmployee,
  AttendancePolicyAssignmentHistory,
  AttendancePolicyAssignmentRequest,
  AttendancePolicyAssignmentResult,
  AttendancePolicyFormValues,
  AttendancePolicyList,
  DailyAttendanceBulkFillRangeRequest,
  DailyAttendanceBulkFillRangeResult,
  DailyAttendanceBulkResult,
  DailyAttendanceFinalizeRequest,
  DailyAttendanceFinalizeResult,
  DailyAttendanceOverrideRequest,
  DailyAttendanceRow,
  DailyAttendanceSaveRow,
  PolicyRosterCell,
  PolicyRosterConfig,
  PolicyRosterGrid,
  PolicyRosterSaveResult,
} from "@/features/attendance/types";

export function useAttendancePoc(blnLoadPolicies = true) {
  const [objPolicyList, setObjPolicyList] = useState<AttendancePolicyList>({ lstItems: [], intTotal: 0, intPage: 1, intPageSize: 10 });
  const [lstDailyRows, setLstDailyRows] = useState<DailyAttendanceRow[]>([]);
  // Both views fetch on mount, so start in the loading state to avoid an empty-table flash before the skeleton.
  const [blnLoading, setBlnLoading] = useState(true);
  const [blnSaving, setBlnSaving] = useState(false);
  const [strError, setStrError] = useState("");

  const loadPolicies = useCallback(async (objFilters: { strSearch?: string; blnIsActive?: boolean; intPage: number; intPageSize: number }) => {
    setBlnLoading(true); setStrError("");
    try { setObjPolicyList(await attendanceService.listPolicies(objFilters)); }
    catch (objError) { setStrError(objError instanceof Error ? objError.message : "Unable to load attendance policies."); }
    finally { setBlnLoading(false); }
  }, []);

  useEffect(() => {
    if (blnLoadPolicies) void loadPolicies({ intPage: 1, intPageSize: 200 });
  }, [blnLoadPolicies, loadPolicies]);

  async function getPolicy(intPolicyID: number) { return attendanceService.getPolicy(intPolicyID); }
  async function savePolicy(intPolicyID: number | null, objValues: AttendancePolicyFormValues): Promise<AttendancePolicy> {
    setBlnSaving(true); try { return await attendanceService.savePolicy(intPolicyID, objValues); } finally { setBlnSaving(false); }
  }
  async function setPolicyStatus(intPolicyID: number, blnIsActive: boolean) {
    setBlnSaving(true); try { return await attendanceService.setPolicyStatus(intPolicyID, blnIsActive); } finally { setBlnSaving(false); }
  }
  async function deletePolicy(intPolicyID: number) {
    setBlnSaving(true); try { return await attendanceService.deletePolicy(intPolicyID); } finally { setBlnSaving(false); }
  }
  const loadDaily = useCallback(async (objFilters: { strDate: string; intDepartmentID?: number; intLocationID?: number; intEntityID?: number; strSearch?: string }) => {
    setBlnLoading(true); setStrError("");
    try { const lstRows = await attendanceService.loadDaily(objFilters); setLstDailyRows(lstRows); return lstRows; }
    catch (objError) { setStrError(objError instanceof Error ? objError.message : "Unable to load daily attendance."); throw objError; }
    finally { setBlnLoading(false); }
  }, []);
  async function saveDaily(strDate: string, lstRows: DailyAttendanceSaveRow[]): Promise<DailyAttendanceBulkResult> {
    setBlnSaving(true); try { return await attendanceService.bulkSaveDaily(strDate, lstRows); } finally { setBlnSaving(false); }
  }
  async function bulkFillRange(objPayload: DailyAttendanceBulkFillRangeRequest): Promise<DailyAttendanceBulkFillRangeResult> {
    setBlnSaving(true); try { return await attendanceService.bulkFillRange(objPayload); } finally { setBlnSaving(false); }
  }
  async function saveOverride(objPayload: DailyAttendanceOverrideRequest): Promise<DailyAttendanceRow> {
    setBlnSaving(true); try { return await attendanceService.saveDailyOverride(objPayload); } finally { setBlnSaving(false); }
  }
  async function finalizeAttendance(objPayload: DailyAttendanceFinalizeRequest): Promise<DailyAttendanceFinalizeResult> {
    setBlnSaving(true); try { return await attendanceService.finalizeAttendance(objPayload); } finally { setBlnSaving(false); }
  }
  async function listPolicyAssignmentEmployees(objFilters: {
    strSearch?: string;
    intDepartmentID?: number;
    intCurrentPolicyID?: number;
    strEmployeeStatus?: string;
    strEffectiveOn?: string;
    intEntityID?: number;
    intDesignationID?: number;
  }): Promise<AttendancePolicyAssignmentEmployee[]> {
    setBlnLoading(true); try { return await attendanceService.listPolicyAssignmentEmployees(objFilters); } finally { setBlnLoading(false); }
  }
  async function listPolicyAssignmentHistory(objFilters: { intEmployeeID?: number; intPolicyID?: number }): Promise<AttendancePolicyAssignmentHistory[]> {
    return attendanceService.listPolicyAssignmentHistory(objFilters);
  }
  async function assignAttendancePolicy(objPayload: AttendancePolicyAssignmentRequest): Promise<AttendancePolicyAssignmentResult> {
    setBlnSaving(true); try { return await attendanceService.assignAttendancePolicy(objPayload); } finally { setBlnSaving(false); }
  }
  async function getPolicyRosterConfig(): Promise<PolicyRosterConfig> { return attendanceService.getPolicyRosterConfig(); }
  async function savePolicyRosterConfig(objPayload: PolicyRosterConfig): Promise<PolicyRosterConfig> {
    setBlnSaving(true); try { return await attendanceService.savePolicyRosterConfig(objPayload); } finally { setBlnSaving(false); }
  }
  async function getPolicyRoster(objFilters: { strFrom: string; strTo: string; strSearch?: string; intDepartmentID?: number; strEmployeeStatus?: string; intEntityID?: number; intDesignationID?: number; intCurrentPolicyID?: number }): Promise<PolicyRosterGrid> {
    return attendanceService.getPolicyRoster(objFilters);
  }
  async function savePolicyRoster(objPayload: { lstCells: PolicyRosterCell[]; strAssignmentReason?: string | null }): Promise<PolicyRosterSaveResult> {
    setBlnSaving(true); try { return await attendanceService.savePolicyRoster(objPayload); } finally { setBlnSaving(false); }
  }
  return { objPolicyList, lstDailyRows, blnLoading, blnSaving, strError, loadPolicies, getPolicy, savePolicy, setPolicyStatus, deletePolicy, loadDaily, saveDaily, bulkFillRange, saveOverride, finalizeAttendance, listPolicyAssignmentEmployees, listPolicyAssignmentHistory, assignAttendancePolicy, getPolicyRosterConfig, savePolicyRosterConfig, getPolicyRoster, savePolicyRoster };
}
