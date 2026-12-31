"use client";

import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button, MenuItem, TextField } from "@mui/material";
import { useState } from "react";

import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import styles from "@/components/master/MasterScreen.module.css";
import { MasterMoreFilters, onSearchEnter } from "@/components/master/MasterListUi";
import type { AttendancePolicy, AttendancePolicyAssignmentEmployee } from "@/features/attendance/types";
import { formatShiftLabel } from "@/features/attendance/utils/shiftLabel";

export type ShiftAssignmentFilters = {
  intEmployeeID: number | "";
  intEntityID: number | "";
  intDepartmentID: number | "";
  intDesignationID: number | "";
  intCurrentPolicyID: number | "";
  strEmployeeStatus: string;
};

export const objDefaultShiftAssignmentFilters: ShiftAssignmentFilters = {
  intEmployeeID: "",
  intEntityID: "",
  intDepartmentID: "",
  intDesignationID: "",
  intCurrentPolicyID: "",
  strEmployeeStatus: "Active",
};

/** "2026-12-01" -> "01-12-2026", matching the date inputs. String split, so the day never shifts with timezone. */
export function formatShiftAssignmentDate(strIso: string | null | undefined) {
  if (!strIso) return "";
  const [strYear, strMonth, strDay] = strIso.slice(0, 10).split("-");
  return `${strDay}-${strMonth}-${strYear}`;
}

// Distinct {id, name} pairs from the employee list, so Entity / Designation only offer values in use.
function distinctOptions(lstPairs: Array<[number | null, string | null]>) {
  const dicByID = new Map<number, string>();
  for (const [intID, strName] of lstPairs) if (intID && strName) dicByID.set(intID, strName);
  return Array.from(dicByID, ([intID, strLabel]) => ({ intID, strLabel })).sort((objA, objB) => objA.strLabel.localeCompare(objB.strLabel));
}

type ShiftAssignmentSearchProps = {
  objFilters: ShiftAssignmentFilters;
  onChange: (objFilters: ShiftAssignmentFilters) => void;
  onSearch: (objFilters: ShiftAssignmentFilters) => void;
  lstEmployees: AttendancePolicyAssignmentEmployee[];
  lstDepartments: [number, string][];
  lstPolicies: AttendancePolicy[];
  t: (strKey: string, strDefault: string) => string;
};

// Search card shared by the Assign and Roster tabs; it sits above the tabs and its values apply to both.
export default function ShiftAssignmentSearch({ objFilters, onChange, onSearch, lstEmployees, lstDepartments, lstPolicies, t }: ShiftAssignmentSearchProps) {
  const [objMoreFilters, setObjMoreFilters] = useState<Pick<ShiftAssignmentFilters, "intCurrentPolicyID" | "strEmployeeStatus">>({
    intCurrentPolicyID: objFilters.intCurrentPolicyID,
    strEmployeeStatus: objFilters.strEmployeeStatus,
  });
  const set = (objPatch: Partial<ShiftAssignmentFilters>) => onChange({ ...objFilters, ...objPatch });
  const search = () => onSearch(objFilters);
  const strAll = t("all", "All");

  return (
    <Box className={styles.controlsCard}>
      <Box
        onKeyDown={onSearchEnter(search)}
        sx={{
          display: "grid",
          gridTemplateColumns: "minmax(180px, 1.4fr) repeat(3, minmax(120px, 1fr)) auto auto",
          alignItems: "center",
          gap: 1,
          overflowX: "auto",
          // Floating labels extend 9px above the fields and need room inside the scroll area.
          pt: 1.25,
          pb: 0.5,
        }}
      >
        <CommonSearchableSelect className="app-mui-text-field" controlId="attendance.assignment.employee.select" label={t("employee", "Employee")} value={objFilters.intEmployeeID} onChange={(intValue) => set({ intEmployeeID: intValue })} placeholder={t("search_employee", "Search Employee")} options={lstEmployees.map((objEmployee) => ({ intID: objEmployee.intEmployeeID, strLabel: `${objEmployee.strEmployeeCode} - ${objEmployee.strEmployeeName}` }))} />
        <CommonSearchableSelect className="app-mui-text-field" controlId="attendance.assignment.entity.select" label={t("entity", "Entity")} value={objFilters.intEntityID} onChange={(intValue) => set({ intEntityID: intValue })} placeholder={strAll} options={distinctOptions(lstEmployees.map((objEmployee) => [objEmployee.intEntityID, objEmployee.strEntityName]))} />
        <CommonSearchableSelect className="app-mui-text-field" controlId="attendance.assignment.department.select" label={t("department", "Department")} value={objFilters.intDepartmentID} onChange={(intValue) => set({ intDepartmentID: intValue })} placeholder={strAll} options={lstDepartments.map(([intID, strName]) => ({ intID, strLabel: strName }))} />
        <CommonSearchableSelect className="app-mui-text-field" controlId="attendance.assignment.designation.select" label={t("designation", "Designation")} value={objFilters.intDesignationID} onChange={(intValue) => set({ intDesignationID: intValue })} placeholder={strAll} options={distinctOptions(lstEmployees.map((objEmployee) => [objEmployee.intDesignationID, objEmployee.strDesignationName]))} />
        <MasterMoreFilters
          strControlPrefix="attendance.assignment"
          strButtonLabel={t("more_filters", "More filters")}
          strTitle={t("more_filters", "More filters")}
          strClearAllLabel={t("clear_all", "Clear all")}
          strCancelLabel={t("cancel", "Cancel")}
          strApplyLabel={t("apply", "Apply")}
          blnHasActiveFilters={objFilters.intCurrentPolicyID !== "" || objFilters.strEmployeeStatus !== objDefaultShiftAssignmentFilters.strEmployeeStatus}
          onOpen={() => setObjMoreFilters({
            intCurrentPolicyID: objFilters.intCurrentPolicyID,
            strEmployeeStatus: objFilters.strEmployeeStatus,
          })}
          onClearAll={() => setObjMoreFilters({ intCurrentPolicyID: "", strEmployeeStatus: "All" })}
          onApply={() => {
            const objNextFilters = { ...objFilters, ...objMoreFilters };
            onChange(objNextFilters);
            onSearch(objNextFilters);
          }}
        >
          <CommonSearchableSelect
            className="app-mui-text-field"
            controlId="attendance.assignment.current-policy.select"
            label={t("current_shift", "Current Shift")}
            value={objMoreFilters.intCurrentPolicyID}
            onChange={(intValue) => setObjMoreFilters((objPrevious) => ({ ...objPrevious, intCurrentPolicyID: intValue }))}
            placeholder={strAll}
            options={lstPolicies.map((objPolicy) => ({ intID: objPolicy.intID, strLabel: formatShiftLabel(objPolicy) }))}
          />
          <TextField
            className="app-mui-text-field"
            data-control-id="attendance.assignment.status.select"
            select
            size="small"
            label={t("employee_status", "Employee Status")}
            value={objMoreFilters.strEmployeeStatus}
            onChange={(objEvent) => {
              const strEmployeeStatus = objEvent.target.value;
              setObjMoreFilters((objPrevious) => ({ ...objPrevious, strEmployeeStatus }));
            }}
          >
            {["Active", "Inactive", "All"].map((strStatus) => <MenuItem key={strStatus} value={strStatus}>{t(`employee_status_${strStatus.toLowerCase()}`, strStatus)}</MenuItem>)}
          </TextField>
        </MasterMoreFilters>
        <Button data-control-id="attendance.assignment.search.button" className={styles.primaryButton} size="small" startIcon={<SearchRoundedIcon />} onClick={search} sx={{ whiteSpace: "nowrap" }}>{t("search", "Search")}</Button>
      </Box>
    </Box>
  );
}
