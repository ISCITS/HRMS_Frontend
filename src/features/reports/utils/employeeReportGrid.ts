import { employeeService, type EmployeeReportDetails as ReportDetails } from "@/features/employee/services/employeeService";
import type { EmployeeFormOptions, EmployeeListRecord } from "@/features/employee/types";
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
  selectRecords: (details: ReportDetails) => Row[],
) {
  return {
    label,
    fields: fields.map(([field, heading]) => [String(field), heading] as const),
    load(details: ReportDetails, lookups: Lookups) {
      return selectRecords(details).map((record) => gridValues(record, fields, lookups));
    },
  };
}

const detail = (details: ReportDetails) => [details.detail];

const serviceSection = section("Service & Contract",
  serviceFields.filter(([field]) => field !== "strInitialPostingLocation"), detail);

const summaryFields = new Set([
  "blnIsWorker", "dtDateOfJoining", "intEmploymentTypeID", "strEmploymentStatus", "intDepartmentID",
  "intDesignationID", "intLocationID", "intManagerEmployeeID",
]);

const contactSection = {
  label: "Contact Details",
  fields: [...contactFields, ...addressFields].map(([key, label]) => [String(key), label] as const),
  load({ detail, address }: ReportDetails, lookups: Lookups) {
    return [{
      ...gridValues(detail, contactFields, lookups),
      ...(address ? gridValues(address, addressFields, lookups) : {}),
    }];
  },
};

export const employeeGridSections = {
  employment: section("Employment Info", employmentFields.filter(([field]) => !summaryFields.has(field)), detail),
  personal: section("Personal & Identification", personalFields, detail),
  service: {
    ...serviceSection,
    load({ detail }: ReportDetails, lookups: Lookups) {
      const values = gridValues(detail, serviceFields, lookups);
      if (typeof values.intInitialPostingLocationID !== "string" || !values.intInitialPostingLocationID) {
        values.intInitialPostingLocationID = values.strInitialPostingLocation || values.intInitialPostingLocationID;
      }
      return [values];
    },
  },
  additional: section("Additional Employment Details", additionalFields, detail),
  contact: contactSection,
  bank: section("Bank Details", bankFields, ({ bank }) => bank ? [bank] : []),
  statutory: section("Statutory", statutoryFields, ({ statutory }) => statutory ? [statutory] : []),
  experience: section("Experience", experienceFields, ({ experience }) => experience),
  qualification: section("Qualification", qualificationFields, ({ qualification }) => qualification),
  family: section("Family Details", familyFields, ({ family }) => family),
};

export type EmployeeGridSection = keyof typeof employeeGridSections;

export async function loadEmployeeGridRows(
  employees: EmployeeListRecord[], options: EmployeeFormOptions, sectionKeys: EmployeeGridSection[], signal: AbortSignal,
) {
  const lookups = buildEmployeeLookupLabels(options);
  const rows: EmployeeGridRow[] = [];
  const batchSize = 100;
  const includeBank = sectionKeys.includes("bank");
  const includeStatutory = sectionKeys.includes("statutory");
  for (let start = 0; start < employees.length && !signal.aborted; start += batchSize) {
    const batch = employees.slice(start, start + batchSize);
    const detailsByEmployee = await employeeService.getEmployeeReportDetails(
      batch.map(({ intID }) => intID), includeBank, includeStatutory,
    );
    if (signal.aborted) break;
    for (const employee of batch) {
      const details = detailsByEmployee.get(employee.intID);
      if (!details) continue;
      const sections = sectionKeys.map((key) => ({
        key, records: employeeGridSections[key].load(details, lookups),
      }));
      // Place repeatable sections on consecutive lines without multiplying their records.
      const count = Math.max(1, ...sections.map(({ records }) => records.length));
      for (let index = 0; index < count; index += 1) {
        rows.push({
          key: `${employee.intID}-${index}`,
          employee,
          values: Object.fromEntries(sections.flatMap(({ key, records }) =>
            Object.entries(records[index] ?? {}).map(([field, value]) => [`${key}.${field}`, value]))),
        });
      }
    }
  }
  return rows;
}
