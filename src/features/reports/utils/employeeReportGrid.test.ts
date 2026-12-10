import { expect, it, vi } from "vitest";
import type { EmployeeFormOptions, EmployeeListRecord } from "@/features/employee/types";
import { employeeService } from "@/features/employee/services/employeeService";
import { loadEmployeeGridRows } from "./employeeReportGrid";

vi.mock("@/features/employee/services/employeeService", () => ({
  employeeService: {
    getEmployeeById: vi.fn().mockResolvedValue({ strFirstName: "Employee", strGender: "Female" }),
    getEmployeeFamilyDetails: vi.fn(async (id: number) =>
      id === 1 ? [{ strName: "First", blnIsDependent: true }, { strName: "Second", blnIsDependent: false }] : []),
    getEmployeeExperiences: vi.fn().mockResolvedValue([{ strCompanyName: "One" }, { strCompanyName: "Two" }]),
    getEmployeeBankAccount: vi.fn().mockResolvedValue({
      intID: 1, intBankID: 9, strAccountNumber: "000088889999", strSecondaryAccountNumberMasked: "****4321",
    }),
  },
}));

const employees = [{ intID: 1 }, { intID: 2 }] as EmployeeListRecord[];
const options = { lstBanks: [{ intID: 9, strLabel: "Example Bank" }] } as EmployeeFormOptions;

it("shows multiple family records and keeps employees without a family record", async () => {
  const rows = await loadEmployeeGridRows(employees, options, ["family"], new AbortController().signal);
  expect(rows.map(({ key, values }) => [key, values["family.strName"], values["family.blnIsDependent"]])).toEqual([
    ["1-0", "First", "Yes"], ["1-1", "Second", "No"], ["2-0", undefined, undefined],
  ]);
  expect(employeeService.getEmployeeBankAccount).not.toHaveBeenCalled();
});

it("resolves bank names and masks account numbers for the grid", async () => {
  const [row] = await loadEmployeeGridRows(employees.slice(0, 1), options, ["bank"], new AbortController().signal);
  expect(row.values).toMatchObject({
    "bank.intBankID": "Example Bank",
    "bank.strAccountNumber": "•••• 9999",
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
  expect(employeeService.getEmployeeById).toHaveBeenCalledTimes(1);
});
