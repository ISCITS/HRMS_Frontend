export type Report = { href: string; title: string; description: string; category: string };
/** Reports Hub categories in hub order (the hub page and the User Rights tree both follow it). */
export const reportCategoryOrder = ["Employee", "Payroll", "Statutory", "Compensation", "FNF", "Leave", "Attendance"];
export const catalog: Report[] = [
  { href: "/reports/employee-report", title: "Employee Report", description: "Employee master details by department, location and joining date.", category: "Employee" },
  { href: "/reports/employee-salary", title: "Employee Salary Report", description: "Employee-wise salary components (Basic, HRA and more), gross and CTC in force for a selected month.", category: "Employee" },
  { href: "/reports/salary-register", title: "Salary Register", description: "Employee-wise earnings, deductions and net pay for a selected period.", category: "Payroll" },
  { href: "/reports/payslips", title: "Payslips", description: "Individual employee salary statements for a selected month.", category: "Payroll" },
  { href: "/reports/payroll-register", title: "Payroll Register", description: "Payroll processing details, including employee earnings, deductions and net pay.", category: "Payroll" },
  { href: "/reports/salary-statement", title: "Salary Statement", description: "Employee yearly salary components with April–March month totals.", category: "Payroll" },
  { href: "/reports/variable-pay-register", title: "Variable Pay Register", description: "Employee-wise variable pay, tax and net pay for a selected period.", category: "Payroll" },
  { href: "/reports/bank-file", title: "Bank Transfer File", description: "Salary payment file for upload to the bank.", category: "Payroll" },
  { href: "/reports/statutory", title: "Statutory Reports", description: "Employee-wise statutory summary, PF and ESI contributions for a payroll month.", category: "Statutory" },
  { href: "/reports/pf-ecr", title: "PF ECR Report", description: "Employee-wise EPFO ECR values, validation and Excel / TXT export.", category: "Statutory" },
  { href: "/reports/esi-contribution", title: "ESI Contribution Report", description: "Employee-wise ESIC contribution values, validation and ECR / MC template export.", category: "Statutory" },
  { href: "/reports/form14", title: "Form 14 – Leave with Wages Register", description: "Statutory leave with wages register per worker under the Factories Act.", category: "Statutory" },
  { href: "/reports/form12", title: "Form 12 – Register of Adult Workers", description: "Daily attendance and payable days per worker under the Factories Act.", category: "Statutory" },
  { href: "/reports/tds-register", title: "TDS Register", description: "Monthly TDS deductions, year-to-date TDS and total tax liability.", category: "Statutory" },
  { href: "/reports/form16", title: "Form 16", description: "Employee-wise Form 16 for a selected financial year.", category: "Statutory" },
  { href: "/reports/ctc-format", title: "CTC Statement", description: "Employee compensation and salary structure details.", category: "Compensation" },
  { href: "/payroll/fnf-settlements/register", title: "F&F Register", description: "Settlement-wise F&F amounts and payment advice for leavers by last working day.", category: "FNF" },
  { href: "/payroll/fnf-settlements/payslips", title: "F&F Reports", description: "F&F settlement statements and final-month payslips of leavers.", category: "FNF" },
  { href: "/payroll/fnf-settlements/report", title: "F&F Register Report", description: "Employee-wise F&F earnings, deductions and net payable with Excel export.", category: "FNF" },
  { href: "/payroll/fnf-settlements/bank-file", title: "F&F Bank Transfer File", description: "Bank details and net payable of F&F settlements, for leavers only.", category: "FNF" },
  { href: "/reports/leave/balance", title: "Leave Balance", description: "Current leave balances of employees.", category: "Leave" },
  { href: "/reports/leave/applications", title: "Leave Application Register", description: "Employee leave applications, dates and approval status.", category: "Leave" },
  { href: "/reports/attendance/monthly-summary", title: "Monthly Attendance Summary", description: "Employee-wise attendance, absences and payable days for a month.", category: "Attendance" },
  { href: "/reports/attendance/exceptions", title: "Attendance Exceptions", description: "Review missing punches and attendance exceptions.", category: "Attendance" },
];
