"use client";

import EmployeeAttributeMasterPanel, { type EmployeeAttributeMasterConfig } from "./EmployeeAttributeMasterPanel";
import { masterApiService } from "@/services/master/MasterApiService";

type EmploymentTypeForm = { code: string; name: string; status: string; flags: Record<string, boolean> };

// LEAVEAPPLY01/02: Can Avail Leave? -> Leave Applied By (Own / On Behalf) -> Approve on Submit?
// Each later flag is shown, and sent as set, only while the one before allows it.
function buildBody(form: EmploymentTypeForm) {
  const blnCanAvailLeave = form.flags.blnCanAvailLeave !== false;
  const blnOnBehalf = blnCanAvailLeave && form.flags.blnLeaveOnBehalf === true;
  return {
    strEmploymentTypeCode: form.code,
    strEmploymentTypeName: form.name,
    blnIsActive: form.status === "Active",
    blnCanAvailLeave,
    strLeaveApplyMode: blnOnBehalf ? "ON_BEHALF" : "OWN",
    blnLeaveAutoApprove: blnOnBehalf && form.flags.blnLeaveAutoApprove === true,
  } as const;
}

const config: EmployeeAttributeMasterConfig = {
  singular: "Employment Type", plural: "Employment Types", moduleName: "employee_type",
  moduleCodes: ["EMPLOYMENT_TYPE"], testId: "employment-type-master", exportFileName: "employment-types",
  codeKey: "strEmploymentTypeCode", nameKey: "strEmploymentTypeName",
  list: () => masterApiService.getEmploymentTypes(),
  get: (id) => masterApiService.getEmploymentType(id),
  create: (form) => masterApiService.createEmploymentType(buildBody(form)),
  update: (id, form) => masterApiService.updateEmploymentType(id, buildBody(form)),
  setStatus: (ids, active) => masterApiService.bulkEmploymentTypeStatus(ids, active),
  remove: (ids) => masterApiService.bulkEmploymentTypeDelete(ids),
  hideGridLoadingOverlay: true,
  flags: [
    { key: "blnCanAvailLeave", label: "Can Avail Leave?", defaultValue: true, helperText: "No: employees of this type cannot apply for leave." },
    {
      key: "blnLeaveOnBehalf",
      label: "Leave Applied By",
      defaultValue: false,
      yesLabel: "On Behalf",
      noLabel: "Own",
      helperText: "Own: employee applies in ESS. On Behalf: only HR applies (Apply Leave).",
      read: (objSource) => (objSource.strLeaveApplyMode === undefined ? undefined : objSource.strLeaveApplyMode === "ON_BEHALF"),
      visibleWhen: (objFlags) => objFlags.blnCanAvailLeave !== false,
    },
    {
      key: "blnLeaveAutoApprove",
      label: "Approve on Submit?",
      defaultValue: false,
      helperText: "Yes: HR users who can approve leave are asked \"Do you also want to approve this leave?\" on submit. No: it always goes to the normal approvers.",
      visibleWhen: (objFlags) => objFlags.blnCanAvailLeave !== false && objFlags.blnLeaveOnBehalf === true,
    },
  ],
};

export default function EmploymentTypeMasterPanel() { return <EmployeeAttributeMasterPanel config={config} />; }
