import { describe, expect, it } from "vitest";

import { serializeRights } from "@/features/security/components/UserGroupRightsEditor";
import type { SecurityMenuNode } from "@/models/SecurityModels";
import { groupReportsHubRights } from "./reportsHubRights";

const node = (intMenuID: number, strMenuCode: string, strMenuName: string, strRoutePath: string | null, lstChildren: SecurityMenuNode[] = [], blnAllowed = false): SecurityMenuNode => ({
  intMenuID, strMenuCode, strMenuName, strRoutePath, strIconName: null, strModuleType: "HR", intMenuLevel: 2, blnIsAllowed: blnAllowed,
  lstActions: [{ intActionID: intMenuID * 10, strActionCode: "view", strActionName: "View", strActionCategory: "permission", blnIsAllowed: blnAllowed, strAccessScope: blnAllowed ? "all" : "none", objPolicyJson: null }],
  lstChildren,
});

const lstTree: SecurityMenuNode[] = [
  node(34, "payroll_root", "Payroll", "/payroll", [node(36, "payroll_runs", "Payroll Runs", "/payroll/runs")]),
  node(141, "reports", "Reports Hub", "/reports", [
    node(103, "payslips", "Payslips", "/reports/payslips", [], true),
    node(718, "PF_ECR_REPORT", "PF ECR Report", "/reports/pf-ecr"),
    node(457, "SALARY_REGISTER", "Salary Register", "/reports/salary-register"),
    node(397, "reports_leave", "Leave Reports", null, [node(405, "reports_leave_balance", "Leave Balance", "/reports/leave/balance")], true),
    node(748, "REPORTS_COMPENSATION", "Compensation", null, [node(749, "REPORT_CTC_FORMAT", "CTC Statement", "/reports/ctc-format")]),
    node(999, "custom_report", "Custom Report", "/reports/custom"),
  ]),
];

describe("Reports Hub rights tree", () => {
  const lstGrouped = groupReportsHubRights(lstTree);
  const objHub = lstGrouped[1];

  it("groups reports into the hub categories, in hub order, with catalog order inside", () => {
    expect(objHub.lstChildren.map((objNode) => objNode.strMenuName)).toEqual(["Payroll", "Statutory", "Compensation", "Leave", "Custom Report"]);
    expect(objHub.lstChildren[0].lstChildren.map((objNode) => objNode.strMenuName)).toEqual(["Salary Register", "Payslips"]);
    expect(objHub.lstChildren[1].lstChildren.map((objNode) => objNode.strMenuName)).toEqual(["PF ECR Report"]);
  });

  it("reuses existing category rows and marks a category allowed when a report inside is", () => {
    const objLeave = objHub.lstChildren.find((objNode) => objNode.strMenuName === "Leave")!;
    expect(objLeave.intMenuID).toBe(397);
    expect(objLeave.lstActions).toHaveLength(1);
    expect(objHub.lstChildren[0].intMenuID).toBeLessThan(0);
    expect(objHub.lstChildren[0].blnIsAllowed).toBe(true);
  });

  it("keeps configured reports under their menu parent, including uncataloged reports", () => {
    const leaveParent = node(397, "reports_leave", "Leave Reports", null, [
      node(457, "SALARY_REGISTER", "Salary Register", "/reports/salary-register"),
      node(999, "CUSTOM_REPORT", "Custom Report", "/reports/custom"),
    ]);
    const [hub] = groupReportsHubRights([node(141, "reports", "Reports Hub", "/reports", [leaveParent])]);

    expect(hub.lstChildren).toHaveLength(1);
    expect(hub.lstChildren[0].strMenuName).toBe("Leave");
    expect(hub.lstChildren[0].lstChildren).toEqual(leaveParent.lstChildren);
  });

  it("moves the Employee Information menu above Payroll and keeps its rights", () => {
    const employeeReport = node(501, "EMPLOYEE_REPORT", "Employee Report", "/reports/employee-report");
    const employeeInformation = node(500, "employee_information", "Employee Information", null, [employeeReport], true);
    const payrollReport = node(457, "SALARY_REGISTER", "Salary Register", "/reports/salary-register");
    const [hub] = groupReportsHubRights([node(141, "reports", "Reporting Hub", "/reports", [payrollReport, employeeInformation])]);

    expect(hub.lstChildren.map((child) => child.strMenuName)).toEqual(["Employee Information", "Payroll"]);
    expect(hub.lstChildren[0]).toEqual(employeeInformation);
  });

  it("puts Employee Salary Report in Employee Information right after Employee Report (tenant 11 layout: both directly under Reports)", () => {
    const salaryRegister = node(543, "SALARY_REGISTER", "Salary Register", "/reports/salary-register");
    const employeeReport = node(767, "EMPLOYEE_REPORT", "Employee Report", "/reports/employee-report");
    const employeeSalary = node(768, "EMPLOYEE_SALARY_REPORT", "Employee Salary Report", "/reports/employee-salary", [], true);
    const [hub] = groupReportsHubRights([node(483, "reports", "Reports", "/reports", [salaryRegister, employeeSalary, employeeReport])]);

    expect(hub.lstChildren.map((child) => child.strMenuName)).toEqual(["Employee Information", "Payroll"]);
    expect(hub.lstChildren[0].lstChildren.map((child) => child.strMenuCode)).toEqual(["EMPLOYEE_REPORT", "EMPLOYEE_SALARY_REPORT"]);
  });

  it("leaves other modules alone and saves exactly the same rights", () => {
    expect(lstGrouped[0]).toEqual(lstTree[0]);
    const fnKeys = (lstNodes: SecurityMenuNode[]) => serializeRights(lstNodes).map((objRight) => `${objRight.intMenuID}-${objRight.intActionID}`).sort();
    expect(fnKeys(lstGrouped)).toEqual(fnKeys(lstTree));
  });
});
