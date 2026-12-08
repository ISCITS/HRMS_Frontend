"use client";

import { useEffect, useMemo, useState } from "react";

import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import { useReportFilterOptions } from "../hooks/useReportFilterOptions";

import { leaveAttendanceReportService, type MonthlyAttendanceRow } from "../services/leaveAttendanceReportService";
import { salaryRegisterReportService } from "../services/salaryRegisterReportService";
import ReportGridPage, { type ReportDisplayRow, type ReportGridColumn, type ReportFilterField } from "./ReportGridPage";

function currentMonth(): string {
  const objNow = new Date();
  return `${objNow.getFullYear()}-${String(objNow.getMonth() + 1).padStart(2, "0")}`;
}

export default function MonthlyAttendanceReportPage() {
  const { t } = useModuleLabels("reports");
  const { lstEmployees, lstDepartments, lstLocations } = useReportFilterOptions();
  // Opens on the last processed payroll month (where attendance is filled); current month if none.
  const [strDefaultMonth, setStrDefaultMonth] = useState(currentMonth);
  useEffect(() => {
    let blnActive = true;
    salaryRegisterReportService.getLatestProcessedPeriod()
      .then((strPeriod) => { if (blnActive && strPeriod && /^\d{4}-\d{2}/.test(strPeriod)) setStrDefaultMonth(strPeriod.slice(0, 7)); })
      .catch(() => undefined);
    return () => { blnActive = false; };
  }, []);

  const lstColumns = useMemo<ReportGridColumn<ReportDisplayRow>[]>(() => [
    { group: "Employee Information", field: "strEmployeeName", headerName: t("employee_name", "Employee"), width: 200 },
    { group: "Employee Information", field: "strEmployeeCode", headerName: t("employee_code", "Employee Code"), width: 160 },
    { group: "Employee Information", field: "strDepartment", headerName: t("department", "Department"), width: 160 },
    { group: "Employee Information", field: "strSource", headerName: t("attendance_source", "Source"), width: 150 },
    { group: "Attendance", field: "intDaysRecorded", headerName: t("days_recorded", "Days"), width: 90, align: "right" },
    { group: "Attendance", field: "intPresent", headerName: t("present", "Present"), width: 105, align: "right" },
    { group: "Attendance", field: "intHalfDay", headerName: t("half_day", "Half Day"), width: 110, align: "right" },
    { group: "Attendance", field: "intPaidLeave", headerName: t("paid_leave", "Paid Leave"), width: 120, align: "right" },
    { group: "Attendance", field: "intLwp", headerName: t("lwp", "LWP"), width: 80, align: "right" },
    { group: "Attendance", field: "intAbsent", headerName: t("absent", "Absent"), width: 90, align: "right" },
    { group: "Attendance", field: "intHoliday", headerName: t("holiday", "Holiday"), width: 90, align: "right" },
    { group: "Attendance", field: "intWeeklyOff", headerName: t("weekly_off", "Weekly Off"), width: 130, align: "right" },
    { group: "Attendance", field: "intOnDuty", headerName: t("on_duty", "On Duty"), width: 100, align: "right" },
    { group: "Attendance", field: "intPaidDays", headerName: t("paid_days", "Paid Days"), width: 120, align: "right" },
    { group: "Time", field: "intLateMinutes", headerName: t("late_minutes", "Late (min)"), width: 120, align: "right" },
    { group: "Time", field: "decOtHours", headerName: t("ot_hours", "OT (hrs)"), width: 100, align: "right" },
  ], [t]);

  const lstFilters: ReportFilterField[] = [
    { strKey: "month", strLabel: t("month", "Month"), strType: "month" },
    { strKey: "employee_id", strLabel: t("employee", "Employee"), strType: "select", lstOptions: lstEmployees },
    { strKey: "department_id", strLabel: t("department", "Department"), strType: "select", lstOptions: lstDepartments },
    { strKey: "location_id", strLabel: t("location", "Location"), strType: "select", lstOptions: lstLocations },
  ];

  function mapRow(dicRow: MonthlyAttendanceRow): ReportDisplayRow {
    return {
      intEmployeeID: dicRow.intEmployeeID,
      strEmployeeCode: dicRow.strEmployeeCode,
      strEmployeeName: dicRow.strEmployeeName,
      strDepartment: dicRow.strDepartment ?? "-",
      strSource: dicRow.strSource ?? "Daily attendance",
      // Payroll-input rows hold only days, LWP and paid days; the other counts show "-".
      intDaysRecorded: dicRow.intDaysRecorded ?? "-",
      intPresent: dicRow.intPresent ?? "-",
      intHalfDay: dicRow.intHalfDay ?? "-",
      intPaidLeave: dicRow.intPaidLeave ?? "-",
      intLwp: dicRow.intLwp ?? "-",
      intAbsent: dicRow.intAbsent ?? "-",
      intHoliday: dicRow.intHoliday ?? "-",
      intWeeklyOff: dicRow.intWeeklyOff ?? "-",
      intOnDuty: dicRow.intOnDuty ?? "-",
      intPaidDays: dicRow.intPaidDays ?? "-",
      intLateMinutes: dicRow.intLateMinutes ?? "-",
      decOtHours: dicRow.decOtHours ?? "-",
    };
  }

  return (
    <ReportGridPage
      strTitle={t("monthly_attendance", "Monthly Attendance Summary")}
      lstColumns={lstColumns}
      lstFilters={lstFilters}
      key={strDefaultMonth}
      dicDefaultFilters={{ month: strDefaultMonth }}
      strRowIdField="intEmployeeID"
      strCsvFileName="monthly-attendance"
      blnEqualSearchFilterWidths
      blnUseMasterStyle
      lstRightsHints={["REPORTS_ATTENDANCE_SUMMARY", "REPORTS"]}
      strEmptyMessage={t("monthly_attendance_empty", "No attendance recorded for the selected month/filters.")}
      fnLoad={async (dicFilters) => {
        // A cleared Month must not silently show the current month's figures.
        const strMonth = dicFilters.month?.trim();
        if (!strMonth) {
          throw new Error(t("monthly_attendance_month_required", "Select a month, then search."));
        }
        const [strYear, strMonthNo] = strMonth.split("-");
        const objEnvelope = await leaveAttendanceReportService.getMonthlyAttendance({
          year: strYear,
          month: strMonthNo,
          employee_id: dicFilters.employee_id,
          department_id: dicFilters.department_id,
          location_id: dicFilters.location_id,
        });
        return objEnvelope.lstItems.map(mapRow);
      }}
    />
  );
}
