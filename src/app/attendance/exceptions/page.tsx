import { redirect } from "next/navigation";

// Attendance Exceptions now lives as a tab inside Daily Attendance; old menu links and bookmarks land there.
export default function AttendanceExceptionsRoute() {
  redirect("/attendance/daily?tab=exceptions");
}
