import AttendanceLeaveInputsRedirect from "@/features/attendance-leave-inputs/components/AttendanceLeaveInputsRedirect";

// "Attendance & Leave Inputs" now lives on Payroll Input (Fetch / Finalize / Reopen, Attendance Issue
// column). Old links and bookmarks land there, on the same run.
export default function AttendanceLeaveInputsRoutePage() {
  return <AttendanceLeaveInputsRedirect />;
}
