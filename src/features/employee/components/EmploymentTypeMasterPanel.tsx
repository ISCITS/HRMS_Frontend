"use client";

import EmployeeAttributeMasterPanel, { type EmployeeAttributeMasterConfig } from "./EmployeeAttributeMasterPanel";
import { masterApiService } from "@/services/master/MasterApiService";

type EmploymentTypeForm = { code: string; name: string; status: string; flags: Record<string, boolean> };

// LEAVEAPPLY01/02: Can Avail Leave? -> On Behalf Approval on Submit?
// Employees always apply in ESS themselves; HR can also apply on their behalf (Apply Leave).
// "Leave Applied By" was removed (2026-12-21): strLeaveApplyMode is always sent as OWN.
function buildBody(form: EmploymentTypeForm) {
  const blnCanAvailLeave = form.flags.blnCanAvailLeave !== false;
  return {
    strEmploymentTypeCode: form.code,
    strEmploymentTypeName: form.name,
    blnIsActive: form.status === "Active",
    blnCanAvailLeave,
    strLeaveApplyMode: "OWN",
    blnLeaveAutoApprove: blnCanAvailLeave && form.flags.blnLeaveAutoApprove === true,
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
    { key: "blnCanAvailLeave", label: "Can Avail Leave?", defaultValue: true },
    {
      key: "blnLeaveAutoApprove",
      label: "On Behalf Approval on Submit?",
      defaultValue: false,
      visibleWhen: (objFlags) => objFlags.blnCanAvailLeave !== false,
    },
  ],
};

export default function EmploymentTypeMasterPanel() { return <EmployeeAttributeMasterPanel config={config} />; }
