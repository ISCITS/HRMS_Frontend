"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import { useReportFilterOptions } from "../hooks/useReportFilterOptions";

import { leaveAttendanceReportService, type MonthlyAttendanceRow } from "../services/leaveAttendanceReportService";
import { salaryRegisterReportService } from "../services/salaryRegisterReportService";
import ReportGridPage, { type ReportDisplayRow, type ReportGridColumn, type ReportFilterField } from "./ReportGridPage";

// Opens on the standard attendance layout; every other column is one click away in "Columns".
const lstDefaultHiddenColumns = [
  "strSource", "intDayLateMinutes", "intDayEarlyMinutes",
  "intDaysRecorded", "intPresent", "intHalfDay", "intPaidLeave", "intLwp", "intAbsent",
  "intHoliday", "intWeeklyOff", "intOnDuty", "intPaidDays", "intLateMinutes", "decOtHours",
];

function currentMonth(): string {
  const objNow = new Date();
  return `${objNow.getFullYear()}-${String(objNow.getMonth() + 1).padStart(2, "0")}`;
}

// First and last calendar day of a "YYYY-MM" month, as YYYY-MM-DD.
function monthBounds(strMonth: string): { strFrom: string; strTo: string } {
  const [intYear, intMonth] = strMonth.split("-").map(Number);
  const intLastDay = new Date(intYear, intMonth, 0).getDate();
  return { strFrom: `${strMonth}-01`, strTo: `${strMonth}-${String(intLastDay).padStart(2, "0")}` };
}

// dd/mm/yyyy, as in the client's sample report.
function formatDmy(strIso: string): string {
  const [strYear, strMonth, strDay] = strIso.split("-");
  return strYear && strMonth && strDay ? `${strDay}/${strMonth}/${strYear}` : strIso;
}

export default function MonthlyAttendanceReportPage() {
  const { t } = useModuleLabels("reports");
  const { lstEmployees, lstDepartments, lstLocations } = useReportFilterOptions();
  // Filters and company details of the last generated report, for the Excel title block.
  const objAppliedRef = useRef<Record<string, string>>({});
  const objHeaderRef = useRef({ strCompanyName: "", strCompanyAddress: "" });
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
    { group: "Employee Information", field: "strEmployeeCode", headerName: t("employee", "Employee"), width: 140 },
    { group: "Employee Information", field: "strEmployeeName", headerName: t("employee_name", "Employee Name"), width: 200 },
    { group: "Employee Information", field: "strGrade", headerName: t("grade", "Grade"), width: 130 },
    { group: "Employee Information", field: "strDesignation", headerName: t("designation", "Designation"), width: 170 },
    { group: "Employee Information", field: "strCategory", headerName: t("category", "Category"), width: 130 },
    { group: "Employee Information", field: "strLocation", headerName: t("location", "Location"), width: 160 },
    { group: "Employee Information", field: "strDepartment", headerName: t("department", "Department"), width: 160 },
    { group: "Employee Information", field: "strSource", headerName: t("attendance_source", "Source"), width: 150 },
    { group: "Daily Attendance", field: "strShift", headerName: t("shift", "Shift"), width: 150 },
    { group: "Daily Attendance", field: "dtAttendanceInDate", headerName: t("attendance_in_date", "Attendance In Date"), width: 170 },
    { group: "Daily Attendance", field: "dtAttendanceOutDate", headerName: t("attendance_out_date", "Attendance Out Date"), width: 180 },
    { group: "Daily Attendance", field: "strInTime", headerName: t("in_time", "In Time"), width: 110 },
    { group: "Daily Attendance", field: "strOutTime", headerName: t("out_time", "Out Time"), width: 110 },
    { group: "Daily Attendance", field: "strAttendanceStatus", headerName: t("attendance_status", "Attendance Status"), width: 170 },
    { group: "Daily Attendance", field: "decTotalHours", headerName: t("total_hrs", "Total Hrs"), width: 110, align: "right" },
    { group: "Daily Attendance", field: "strEarlyGoingFlag", headerName: t("early_going_flag", "EarlyGoing Flag"), width: 150 },
    { group: "Daily Attendance", field: "strLateComingFlag", headerName: t("late_coming_flag", "LateComing Flag"), width: 150 },
    { group: "Daily Attendance", field: "intDayLateMinutes", headerName: t("day_late_minutes", "Late Minutes (day)"), width: 160, align: "right" },
    { group: "Daily Attendance", field: "intDayEarlyMinutes", headerName: t("day_early_minutes", "Early Minutes (day)"), width: 170, align: "right" },
    { group: "Month Totals", field: "intDaysRecorded", headerName: t("days_recorded", "Days"), width: 90, align: "right" },
    { group: "Month Totals", field: "intPresent", headerName: t("present", "Present"), width: 105, align: "right" },
    { group: "Month Totals", field: "intHalfDay", headerName: t("half_day", "Half Day"), width: 110, align: "right" },
    { group: "Month Totals", field: "intPaidLeave", headerName: t("paid_leave", "Paid Leave"), width: 120, align: "right" },
    { group: "Month Totals", field: "intLwp", headerName: t("lwp", "LWP"), width: 80, align: "right" },
    { group: "Month Totals", field: "intAbsent", headerName: t("absent", "Absent"), width: 90, align: "right" },
    { group: "Month Totals", field: "intHoliday", headerName: t("holiday", "Holiday"), width: 90, align: "right" },
    { group: "Month Totals", field: "intWeeklyOff", headerName: t("weekly_off", "Weekly Off"), width: 130, align: "right" },
    { group: "Month Totals", field: "intOnDuty", headerName: t("on_duty", "On Duty"), width: 100, align: "right" },
    { group: "Month Totals", field: "intPaidDays", headerName: t("paid_days", "Paid Days"), width: 120, align: "right" },
    { group: "Month Totals", field: "intLateMinutes", headerName: t("late_minutes", "Late (min)"), width: 120, align: "right" },
    { group: "Month Totals", field: "decOtHours", headerName: t("ot_hours", "OT (hrs)"), width: 100, align: "right" },
  ], [t]);

  const lstFilters: ReportFilterField[] = [
    { strKey: "from_date", strLabel: t("from_date", "From Date"), strType: "date" },
    { strKey: "to_date", strLabel: t("to_date", "To Date"), strType: "date" },
    { strKey: "employee_id", strLabel: t("employee", "Employee"), strType: "select", lstOptions: lstEmployees },
    { strKey: "department_id", strLabel: t("department", "Department"), strType: "select", lstOptions: lstDepartments },
    { strKey: "location_id", strLabel: t("location", "Location"), strType: "select", lstOptions: lstLocations },
  ];

  function mapRow(dicRow: MonthlyAttendanceRow): ReportDisplayRow {
    return {
      intEmployeeID: dicRow.intEmployeeID,
      strRowKey: `${dicRow.intEmployeeID}|${dicRow.dtAttendanceInDate ?? ""}`,
      strEmployeeCode: dicRow.strEmployeeCode,
      strEmployeeName: dicRow.strEmployeeName,
      strGrade: dicRow.strGrade ?? "-",
      strDesignation: dicRow.strDesignation ?? "-",
      strCategory: dicRow.strCategory ?? "-",
      strLocation: dicRow.strLocation ?? "-",
      strDepartment: dicRow.strDepartment ?? "-",
      strSource: dicRow.strSource ?? "Daily attendance",
      // Day-level fields; payroll-input rows have no daily detail.
      strShift: dicRow.strShift ?? "-",
      dtAttendanceInDate: dicRow.dtAttendanceInDate ?? "-",
      dtAttendanceOutDate: dicRow.dtAttendanceOutDate ?? "-",
      strInTime: dicRow.strInTime ?? "-",
      strOutTime: dicRow.strOutTime ?? "-",
      strAttendanceStatus: dicRow.strAttendanceStatus ?? "-",
      decTotalHours: dicRow.decTotalHours ?? "-",
      strEarlyGoingFlag: dicRow.strEarlyGoingFlag ?? "-",
      strLateComingFlag: dicRow.strLateComingFlag ?? "-",
      intDayLateMinutes: dicRow.intDayLateMinutes ?? "-",
      intDayEarlyMinutes: dicRow.intDayEarlyMinutes ?? "-",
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
      dicDefaultFilters={{ from_date: monthBounds(strDefaultMonth).strFrom, to_date: monthBounds(strDefaultMonth).strTo }}
      blnExcelSerialColumn
      fnExcelPreamble={() => {
        const dicApplied = objAppliedRef.current;
        const strOption = (lstOptions: { strValue: string; strLabel: string }[], strValue?: string) =>
          (strValue ? lstOptions.find((objOption) => objOption.strValue === strValue)?.strLabel : "") || "ALL";
        return [
          { strText: objHeaderRef.current.strCompanyName, blnTitle: true },
          ...(objHeaderRef.current.strCompanyAddress ? [{ strText: objHeaderRef.current.strCompanyAddress, blnTitle: true }] : []),
          { strText: t("employee_attendance_report", "Employee Attendance Report"), blnTitle: true },
          { strText: `${t("report_date", "Report Date")}: ${formatDmy(new Date().toISOString().slice(0, 10))}` },
          { strText: `${t("from_date", "From Date")}: ${formatDmy(dicApplied.from_date ?? "")}`, strExtra: `${t("to_date", "To Date")}: ${formatDmy(dicApplied.to_date ?? "")}` },
          { strText: `${t("site", "Site")}: ${strOption(lstLocations, dicApplied.location_id)}`, strExtra: `${t("workgroup", "Workgroup")}: ${strOption(lstDepartments, dicApplied.department_id)}` },
        ];
      }}
      strRowIdField="strRowKey"
      lstDefaultHiddenColumns={lstDefaultHiddenColumns}
      strCsvFileName="monthly-attendance"
      blnEqualSearchFilterWidths
      blnUseMasterStyle
      lstRightsHints={["REPORTS_ATTENDANCE_SUMMARY", "REPORTS"]}
      strEmptyMessage={t("monthly_attendance_empty", "No attendance recorded for the selected dates/filters.")}
      fnLoad={async (dicFilters) => {
        // Cleared dates must not silently show another period's figures.
        const strFrom = dicFilters.from_date?.trim();
        const strTo = dicFilters.to_date?.trim();
        if (!strFrom || !strTo) {
          throw new Error(t("monthly_attendance_generate_dates_required", "Select From Date and To Date, then click Generate."));
        }
        if (strFrom > strTo) {
          throw new Error(t("monthly_attendance_dates_order", "From Date cannot be after To Date."));
        }
        objAppliedRef.current = { ...dicFilters };
        const objEnvelope = await leaveAttendanceReportService.getMonthlyAttendance({
          from_date: strFrom,
          to_date: strTo,
          employee_id: dicFilters.employee_id,
          department_id: dicFilters.department_id,
          location_id: dicFilters.location_id,
        });
        objHeaderRef.current = { strCompanyName: objEnvelope.strCompanyName ?? "", strCompanyAddress: objEnvelope.strCompanyAddress ?? "" };
        return objEnvelope.lstItems.map(mapRow);
      }}
    />
  );
}
