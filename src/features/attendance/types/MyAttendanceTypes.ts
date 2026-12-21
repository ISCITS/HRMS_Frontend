import type { AttendanceDayDto } from "@/features/attendance/dto";

export type MyAttendancePunch = {
  intID: number;
  dtPunchAt: string;
  strDirection: "in" | "out";
  strSource: string;
  decGeoLat?: number | null;
  decGeoLng?: number | null;
};

export type MyAttendancePolicy = {
  strPolicyName: string;
  strPolicySource?: "EMPLOYEE_ASSIGNMENT" | "COMPANY_DEFAULT" | null;
  decFullDayThresholdHours: number;
  decHalfDayThresholdHours: number;
  blnInPunchRequired: boolean;
  blnOutPunchRequired: boolean;
  strMissingPunchTreatmentCode: string;
  intLateGraceMinutes: number;
  intEarlyDepartureGraceMinutes: number;
  strInTime?: string | null;
  strOutTime?: string | null;
  intWorkHoursRoundingMinutes: number;
  strWeeklyOffPattern?: string | null;
  blnOtEnabled: boolean;
  dtEffectiveFrom: string;
  dtEffectiveTo?: string | null;
};

export type MyAttendanceOverview = {
  dtDate: string;
  dtServerTime: string;
  strCurrentState: "not_punched" | "punched_in" | "punched_out";
  strNextPunchDirection: "in" | "out";
  blnCanPunch: boolean;
  // Settings > Attendance switch; false = self-service punching is turned off for the company.
  blnPunchEnabled?: boolean;
  strUnavailableReasonCode?: string | null;
  objDay?: AttendanceDayDto | null;
  lstPunches: MyAttendancePunch[];
  objPolicy?: MyAttendancePolicy | null;
};

export type MyAttendanceLateArrivalLop = {
  intOccurrences: number;
  intThreshold: number;
  strDeductionType: "HALF_DAY" | "FULL_DAY";
  decUnitDeductionDays: number;
  intUnitsIncurredMtd: number;
  decLopDaysMtd: number;
  intOccurrencesUntilNextDeduction: number;
};

export type MyAttendanceHistory = {
  dtFromDate: string;
  dtToDate: string;
  objSummary: {
    dicStatusCounts: Record<string, number>;
    decWorkedHours: number;
    intLateOccurrences: number;
    intEarlyOccurrences: number;
    objLateArrivalLop?: MyAttendanceLateArrivalLop | null;
  };
  lstDays: AttendanceDayDto[];
};
