import type {
  EmployeeAddressRecord, EmployeeBankRecord, EmployeeDetailRecord, EmployeeExperienceRecord,
  EmployeeFamilyDetailRecord, EmployeeFormOptions, EmployeeQualificationRecord,
  EmployeeStatutoryRecord,
} from "@/features/employee/types";

export type Fields<Row> = [keyof Row, string][];

export const employmentFields: Fields<EmployeeDetailRecord> = [
  ["strTitle", "Title"],
  ["strFirstName", "First Name"],
  ["strMiddleName", "Middle Name"],
  ["strLastName", "Last Name"],
  ["blnIsWorker", "Worker"],
  ["dtDateOfJoining", "Date Of Joining"],
  ["intEmploymentTypeID", "Employment Type"],
  ["strEmploymentStatus", "Employment Status"],
  ["strEmployeeCategory", "Employee Category"],
  ["intDepartmentID", "Department"],
  ["intDesignationID", "Designation"],
  ["intGradeID", "Grade"],
  ["intLocationID", "Location"],
  ["intCostCenterID", "Cost Center"],
  ["intPayrollGroupID", "Payroll Group"],
  ["intManagerEmployeeID", "Reporting Manager"],
  ["intLineManagerEmployeeID", "Line Manager"],
  ["intAllocationEntityID", "Allocation Entity"],
  ["blnIsEssEnabled", "ESS Enabled"],
  ["strEmployeeFunction", "Employee Function"],
  ["strFunctionalArea", "Functional Area"],
  ["strPaymentType", "Payment Type"],
];

export const personalFields: Fields<EmployeeDetailRecord> = [
  ["dtDateOfBirth", "Date Of Birth"],
  ["strGender", "Gender"],
  ["intNationalityCountryID", "Nationality"],
  ["intMotherTongueLanguageID", "Mother Tongue"],
  ["intPreferredLanguageID", "Preferred Language"],
  ["strMaritalStatus", "Marital Status"],
  ["strBloodGroup", "Blood Group"],
  ["strReligion", "Religion"],
  ["strFatherOrHusbandName", "Father / Husband Name"],
  ["strMotherName", "Mother Name"],
  ["strSpouseName", "Spouse Name"],
  ["strSpouseOccupation", "Spouse Occupation"],
  ["strPlaceOfBirth", "Place Of Birth"],
  ["strIdentificationMarks", "Identification Marks"],
  ["strPassportNumber", "Passport Number"],
  ["strPassportPlaceOfIssue", "Passport Place Of Issue"],
  ["dtPassportIssueDate", "Passport Issue Date"],
  ["dtPassportExpiryDate", "Passport Expiry Date"],
  ["strDrivingLicenceNumber", "Driving Licence Number"],
  ["dtDrivingLicenceValidUpto", "Driving Licence Valid Up To"],
  ["blnHasDisability", "Has Disability"],
  ["blnSuperannuationFlag", "Superannuation"],
  ["blnIsRelatedEmployee", "Is Related Employee"],
  ["intRelatedEmployeeID", "Related Employee Name"],
];

export const serviceFields: Fields<EmployeeDetailRecord> = [
  ["strAppointmentOrderNumber", "Appointment Order Number"],
  ["dtAppointmentDate", "Appointment Date"],
  ["strEntryMode", "Entry Mode"],
  ["strReferenceNumber", "Reference Number"],
  ["strReferredBy", "Referred By"],
  ["strAgency", "Agency"],
  ["strJobType", "Job Type"],
  ["dtLocationJoiningDate", "Location Joining Date"],
  ["intInitialPostingLocationID", "Initial Posting Location"],
  ["strInitialPostingLocation", "Initial Posting Location"],
  ["dtProbationStartDate", "Probation Start Date"],
  ["dtProbationEndDate", "Probation End Date"],
  ["strConfirmationType", "Confirmation Type"],
  ["strConfirmationComments", "Confirmation Comments"],
  ["dtTentativeConfirmationDate", "Tentative Confirmation Date"],
  ["dtConfirmationDate", "Confirmation Date"],
  ["dtStatusEffectiveDate", "Status Effective Date"],
  ["dtContractStartDate", "Contract Start Date"],
  ["dtContractEndDate", "Contract End Date"],
  ["dtFromDate", "Service From Date"],
  ["dtToDate", "Service To Date"],
  ["dtLastIncrementDate", "Last Increment Date"],
  ["dtRetirementDate", "Retirement Date"],
  ["dtDateOfExit", "Date Of Exit"],
  ["intNoticePeriodDays", "Notice Period (Days)"],
  ["strRestDay", "Rest Day"],
];

export const additionalFields: Fields<EmployeeDetailRecord> = [
  ["strEmployeeWorkgroup", "Employee Workgroup"],
  ["strEmployeeReservation", "Employee Reservation"],
  ["blnFlatGiven", "Flat Given"],
  ["blnUgcAppraisalFlag", "UGC Appraisal"],
  ["strAccommodationType", "Accommodation Type"],
  ["decHousingAllowance", "Housing Allowance"],
  ["strEmployeeRemark", "Employee Remark"],
  ["strSwon", "SWON"],
  ["strPrefixLogic", "Prefix Logic"],
];

export const contactFields: Fields<EmployeeDetailRecord> = [
  ["strWorkEmail", "Work Email"],
  ["strPersonalEmail", "Personal Email"],
  ["strMobileCountryCode", "Mobile Country Code"],
  ["strMobileNumber", "Mobile Number"],
  ["strWhatsappCountryCode", "WhatsApp Country Code"],
  ["strWhatsappNumber", "WhatsApp Number"],
  ["strEmergencyContactPerson", "Emergency Contact Person"],
  ["strEmergencyCountryCode", "Emergency Country Code"],
  ["strEmergencyMobileNumber", "Emergency Mobile Number"],
  ["strEmergencyEmail", "Emergency Email"],
];

export const addressFields: Fields<EmployeeAddressRecord> = [
  ["strAddressType", "Address Type"],
  ["strAddressLine1", "Address Line 1"],
  ["strAddressLine2", "Address Line 2"],
  ["strCityName", "City Name"],
  ["intStateID", "State"],
  ["strPostalCode", "Postal Code"],
  ["intCountryID", "Country"],
];

export const bankFields: Fields<EmployeeBankRecord> = [
  ["intBankID", "Bank"],
  ["strAccountHolderName", "Account Holder Name"],
  ["strAccountNumber", "Account Number"],
  ["strIfscCode", "IFSC Code"],
  ["strSwiftCode", "Swift Code"],
  ["strBranchName", "Branch Name"],
  ["strAccountType", "Account Type"],
  ["strAccountHolderEmail", "Account Holder Email"],
  ["blnIsPrimary", "Is Primary"],
  ["blnIsActive", "Is Active"],
  ["blnSecondaryIsActive", "Secondary Is Active"],
  ["intSecondaryBankID", "Secondary Bank"],
  ["strSecondaryAccountHolderName", "Secondary Account Holder Name"],
  ["strSecondaryAccountNumber", "Secondary Account Number"],
  ["strSecondaryIfscCode", "Secondary IFSC Code"],
];

export const statutoryFields: Fields<EmployeeStatutoryRecord> = [
  ["strPanNumber", "PAN Number"],
  ["strTaxRegimeCode", "Tax Regime Code"],
  ["strUanNumber", "UAN Number"],
  ["strPranNumber", "PRAN Number"],
  ["strGratuityNumber", "Gratuity Number"],
  ["strSsnNumber", "SSN Number"],
  ["blnPfApplicable", "PF Applicable"],
  ["strPfNumber", "PF Account Number"],
  ["blnEpsEligible", "EPS Eligible"],
  ["blnEsiApplicable", "ESI Applicable"],
  ["strEsiNumber", "ESI Number"],
  ["strEsiCode", "ESI Code"],
  ["blnPtApplicable", "Professional Tax Applicable"],
  ["strPtRegistrationNumber", "Professional Tax Registration"],
];

export const experienceFields: Fields<EmployeeExperienceRecord> = [
  ["strCompanyName", "Company Name"],
  ["strJobTitle", "Job Title"],
  ["dtFromDate", "From Date"],
  ["dtToDate", "To Date"],
  ["decTotalYears", "Total Years"],
  ["strResponsibilities", "Responsibilities"],
  ["decLastDrawnSalary", "Last Drawn Salary"],
  ["strReasonForLeaving", "Reason For Leaving"],
  ["blnIsActive", "Is Active"],
];

export const qualificationFields: Fields<EmployeeQualificationRecord> = [
  ["strDegreeName", "Degree Name"],
  ["strSpecialization", "Specialization"],
  ["strInstitutionName", "Institution Name"],
  ["strUniversityName", "University Name"],
  ["intYearOfPassing", "Year Of Passing"],
  ["strGradeOrPercentage", "Grade Or Percentage"],
  ["strCertificationNumber", "Certification Number"],
  ["blnIsHighestQualification", "Is Highest Qualification"],
  ["blnIsActive", "Is Active"],
];

export const familyFields: Fields<EmployeeFamilyDetailRecord> = [
  ["strName", "Name"],
  ["strRelationship", "Relationship"],
  ["dtDateOfBirth", "Date Of Birth"],
  ["strGender", "Gender"],
  ["strContactNumber", "Contact Number"],
  ["strOccupation", "Occupation"],
  ["blnIsDependent", "Is Dependent"],
  ["blnIsNominee", "Is Nominee"],
  ["decNomineePercentage", "Nominee Percentage"],
  ["strAddress", "Address"],
];

const lookupFields = {
  intEmploymentTypeID: "lstEmploymentTypes",
  intDepartmentID: "lstDepartments",
  intDesignationID: "lstDesignations",
  intGradeID: "lstGrades",
  intCostCenterID: "lstCostCenters",
  intLocationID: "lstLocations",
  intInitialPostingLocationID: "lstLocations",
  intPayrollGroupID: "lstPayrollGroups",
  intManagerEmployeeID: "lstManagers",
  intLineManagerEmployeeID: "lstManagers",
  intRelatedEmployeeID: "lstManagers",
  intAllocationEntityID: "lstAllocationEntities",
  intPreferredLanguageID: "lstLanguages",
  intNationalityCountryID: "lstNationalities",
  intMotherTongueLanguageID: "lstMotherTongues",
  intStateID: "lstStates",
  intCountryID: "lstCountries",
  intBankID: "lstBanks",
  intSecondaryBankID: "lstBanks",
} as const;

export function buildEmployeeLookupLabels(options: EmployeeFormOptions) {
  return new Map(Object.entries(lookupFields).map(([field, list]) => [
    field, new Map(options[list]?.map(({ intID, strLabel }) => [intID, strLabel])),
  ]));
}
