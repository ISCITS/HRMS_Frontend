import { expect, it, vi } from "vitest";
import type { EmployeeFormOptions, EmployeeListRecord } from "@/features/employee/types";
import { employeeService } from "@/features/employee/services/employeeService";
import { loadEmployeeGridRows } from "./employeeReportGrid";

vi.mock("@/features/employee/services/employeeService", () => ({
  employeeService: {
    getEmployeeReportDetails: vi.fn(async (ids: number[], includeBank: boolean) => new Map(ids.map((id) => [id, {
      detail: { strFirstName: "Employee", strGender: "Female" },
      family: id === 1 ? [{ strName: "First", blnIsDependent: true }, { strName: "Second", blnIsDependent: false }] : [],
      experience: [{ strCompanyName: "One" }, { strCompanyName: "Two" }],
      bank: includeBank ? {
        intID: 1, intBankID: 9, strAccountNumber: "****9999", strSecondaryAccountNumber: "****4321",
      } : undefined,
    }]))),
  },
}));

const employees = [{ intID: 1 }, { intID: 2 }] as EmployeeListRecord[];
const options = { lstBanks: [{ intID: 9, strLabel: "Example Bank" }] } as EmployeeFormOptions;

it("shows multiple family records and keeps employees without a family record", async () => {
  const rows = await loadEmployeeGridRows(employees, options, ["family"], new AbortController().signal);
  expect(rows.map(({ key, values }) => [key, values["family.strName"], values["family.blnIsDependent"]])).toEqual([
    ["1-0", "First", "Yes"], ["1-1", "Second", "No"], ["2-0", undefined, undefined],
  ]);
  expect(employeeService.getEmployeeReportDetails).toHaveBeenLastCalledWith([1, 2], false, false);
});

it("resolves bank names and displays server-masked account numbers", async () => {
  const [row] = await loadEmployeeGridRows(employees.slice(0, 1), options, ["bank"], new AbortController().signal);
  expect(row.values).toMatchObject({
    "bank.intBankID": "Example Bank",
    "bank.strAccountNumber": "****9999",
    "bank.strSecondaryAccountNumber": "****4321",
  });
});

it("combines section columns and avoids multiplying repeatable records", async () => {
  const rows = await loadEmployeeGridRows(employees.slice(0, 1), options,
    ["employment", "personal", "experience", "family"], new AbortController().signal);
  expect(rows).toHaveLength(2);
  expect(rows[0].values).toMatchObject({
    "employment.strFirstName": "Employee",
    "personal.strGender": "Female",
    "experience.strCompanyName": "One",
    "family.strName": "First",
  });
  expect(rows[1].values).toMatchObject({ "experience.strCompanyName": "Two", "family.strName": "Second" });
  expect(employeeService.getEmployeeReportDetails).toHaveBeenLastCalledWith([1], false, false);
});

it("loads all selected employees across the API batch limit", async () => {
  vi.mocked(employeeService.getEmployeeReportDetails).mockClear();
  const selected = Array.from({ length: 201 }, (_, index) => ({ intID: index + 10 })) as EmployeeListRecord[];
  const rows = await loadEmployeeGridRows(selected, options, ["family"], new AbortController().signal);
  expect(rows.map(({ employee }) => employee.intID)).toEqual(selected.map(({ intID }) => intID));
  expect(vi.mocked(employeeService.getEmployeeReportDetails).mock.calls.map(([ids]) => ids.length)).toEqual([100, 100, 1]);
});
