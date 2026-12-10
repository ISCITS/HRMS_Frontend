import { employeeService } from "@/features/employee/services/employeeService";
import type { EmployeeBankRecord, EmployeeDetailRecord, EmployeeFormOptions, EmployeeListRecord } from "@/features/employee/types";
import {
  additionalFields, addressFields, bankFields, buildEmployeeLookupLabels, contactFields, employmentFields,
  experienceFields, familyFields, personalFields, qualificationFields, serviceFields, statutoryFields, type Fields,
} from "./employeeReportFields";

export type EmployeeGridRow = {
  key: string;
  employee: EmployeeListRecord;
  values: Record<string, string | number>;
};

type Lookups = ReturnType<typeof buildEmployeeLookupLabels>;
type LoadDetail = () => Promise<EmployeeDetailRecord>;

function gridValues<Row>(record: Row, fields: Fields<Row>, lookups: Lookups) {
  return Object.fromEntries(fields.map(([field]) => {
    const key = String(field);
    const value = record[field];
    if (typeof value === "boolean") return [key, value ? "Yes" : "No"];
    if (typeof value === "number") return [key, lookups.get(key)?.get(value) ?? value];
    return [key, typeof value === "string" ? value : ""];
  }));
}

function section<Row>(
  label: string,
  fields: Fields<Row>,
  load: (employee: EmployeeListRecord, loadDetail: LoadDetail) => Promise<Row[]>,
) {
  return {
    label,
    fields: fields.map(([field, heading]) => [String(field), heading] as const),
    async load(employee: EmployeeListRecord, lookups: Lookups, loadDetail: LoadDetail) {
      const records = await load(employee, loadDetail);
      return records.map((record) => gridValues(record, fields, lookups));
    },
  };
}

const detail = async (_employee: EmployeeListRecord, loadDetail: LoadDetail) => [await loadDetail()];

const serviceSection = section("Service & Contract",
  serviceFields.filter(([field]) => field !== "strInitialPostingLocation"), detail);

function maskAccount(number: string | null | undefined, savedMask: string | null | undefined) {
  return number ? `•••• ${number.slice(-4)}` : savedMask ?? null;
}

function maskBank(bank: EmployeeBankRecord): EmployeeBankRecord {
  return {
    ...bank,
    strAccountNumber: maskAccount(bank.strAccountNumber, bank.strAccountNumberMasked),
    strSecondaryAccountNumber: maskAccount(bank.strSecondaryAccountNumber, bank.strSecondaryAccountNumberMasked),
  };
}

const summaryFields = new Set([
  "blnIsWorker", "dtDateOfJoining", "intEmploymentTypeID", "strEmploymentStatus", "intDepartmentID",
  "intDesignationID", "intLocationID", "intManagerEmployeeID",
]);

const contactSection = {
  label: "Contact Details",
  fields: [...contactFields, ...addressFields].map(([key, label]) => [String(key), label] as const),
  async load(employee: EmployeeListRecord, lookups: Lookups, loadDetail: LoadDetail) {
    const [record, address] = await Promise.all([
      loadDetail(),
      employeeService.getEmployeeAddress(employee.intID),
    ]);
    return [{
      ...gridValues(record, contactFields, lookups),
      ...(address?.intID ? gridValues(address, addressFields, lookups) : {}),
    }];
  },
};

export const employeeGridSections = {
  employment: section("Employment Info", employmentFields.filter(([field]) => !summaryFields.has(field)), detail),
  personal: section("Personal & Identification", personalFields, detail),
  service: {
    ...serviceSection,
    async load(_employee: EmployeeListRecord, lookups: Lookups, loadDetail: LoadDetail) {
      const record = await loadDetail();
      const values = gridValues(record, serviceFields, lookups);
      if (typeof values.intInitialPostingLocationID !== "string" || !values.intInitialPostingLocationID) {
        values.intInitialPostingLocationID = values.strInitialPostingLocation || values.intInitialPostingLocationID;
      }
      return [values];
    },
  },
  additional: section("Additional Employment Details", additionalFields, detail),
  contact: contactSection,
  bank: section("Bank Details", bankFields, async ({ intID }) => {
    const bank = await employeeService.getEmployeeBankAccount(intID);
    return bank?.intID ? [maskBank(bank)] : [];
  }),
  statutory: section("Statutory", statutoryFields, async ({ intID }) => {
    const record = await employeeService.getEmployeeStatutory(intID);
    return record?.intID ? [record] : [];
  }),
  experience: section("Experience", experienceFields, ({ intID }) => employeeService.getEmployeeExperiences(intID)),
  qualification: section("Qualification", qualificationFields, ({ intID }) => employeeService.getEmployeeQualifications(intID)),
  family: section("Family Details", familyFields, ({ intID }) => employeeService.getEmployeeFamilyDetails(intID)),
};

export type EmployeeGridSection = keyof typeof employeeGridSections;

export async function loadEmployeeGridRows(
  employees: EmployeeListRecord[], options: EmployeeFormOptions, sectionKeys: EmployeeGridSection[], signal: AbortSignal,
) {
  const lookups = buildEmployeeLookupLabels(options);
  const rows: EmployeeGridRow[] = [];
  const batchSize = 4;
  for (let start = 0; start < employees.length && !signal.aborted; start += batchSize) {
    const batch = await Promise.all(employees.slice(start, start + batchSize)
      .map(async (employee) => {
        let detailRequest: Promise<EmployeeDetailRecord> | undefined;
        const loadDetail = () => detailRequest ??= employeeService.getEmployeeById(employee.strRecordUUID || employee.intID);
        const sections = await Promise.all(sectionKeys.map(async (key) => ({
          key, records: await employeeGridSections[key].load(employee, lookups, loadDetail),
        })));
        // Place each repeatable section's records on consecutive lines without multiplying records across sections.
        const count = Math.max(1, ...sections.map(({ records }) => records.length));
        return Array.from({ length: count }, (_, index) => ({
          key: `${employee.intID}-${index}`,
          employee,
          values: Object.fromEntries(sections.flatMap(({ key, records }) => {
            const record = records[index];
            return Object.entries(record ?? {}).map(([field, value]) => [`${key}.${field}`, value]);
          })),
        }));
      }));
    batch.forEach((employeeRows) => rows.push(...employeeRows));
  }
  return rows;
}
