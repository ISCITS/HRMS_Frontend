"use client";

import type { PayrollRunLog, PayrollRunLogFilters, PayrollRunLogRow } from "@/features/payroll-process-logs/types";
import {
  ApiFieldKey,
  ApiRequestMethod,
  ApiRoutePrefix,
  MasterApiResource,
  MasterApiRouteSegment,
  MasterMenuAction,
} from "@/Common/enums/AppEnums";
import { requestEncryptedApi, type ApiEnvelope } from "@/Common/utils/apiErrorHandler";
import { authHelpers } from "@/lib/auth";
import { encryptPassBase64 } from "@/lib/passwordEncryption";
import { notifyMasterChanged } from "@/Common/utils/masterChangeBus";

export type DepartmentApiRecord = {
  intID: number;
  strDepartmentCode: string;
  strDepartmentName: string;
  strDepartmentDescription?: string | null;
  strManagerName?: string | null;
  intEmployeeCount?: number;
  blnIsActive: boolean;
  intCompanyID: number;
  intTenantID: number;
  lstTexts?: Array<{
    intLanguageID: number;
    strLanguageName: string;
    strDepartmentName: string;
    strDepartmentDescription: string | null;
  }>;
};

export type DepartmentFormOptionsApiRecord = {
  lstLanguages: EmployeeLookupOptionApiRecord[];
};

export type DesignationApiRecord = {
  intID: number;
  strDesignationCode: string;
  strDesignationName: string;
  blnIsActive: boolean;
  intTenantID: number;
  lstTexts?: Array<{
    intLanguageID: number;
    strLanguageName: string;
    strDesignationName: string;
  }>;
};

export type EmployeeCategoryApiRecord = {
  intID: number;
  strEmployeeCategoryCode: string;
  strEmployeeCategoryName: string;
  blnIsActive: boolean;
  intTenantID: number;
  lstTexts?: Array<{
    intLanguageID: number;
    strLanguageName: string;
    strEmployeeCategoryName: string;
  }>;
};

export type EmployeeFunctionApiRecord = {
  intID: number;
  strEmployeeFunctionCode: string;
  strEmployeeFunctionName: string;
  blnIsActive: boolean;
  intTenantID: number;
  lstTexts?: Array<{ intLanguageID: number; strLanguageName: string; strEmployeeFunctionName: string }>;
};

// LEAVEAPPLY02: who applies leave for the type (OWN = employee in ESS, ON_BEHALF = HR only).
export type EmploymentTypeLeaveApplyMode = "OWN" | "ON_BEHALF";

export type EmploymentTypeApiRecord = {
  intID: number;
  strEmploymentTypeCode: string;
  strEmploymentTypeName: string;
  blnIsActive: boolean;
  blnCanAvailLeave?: boolean;
  strLeaveApplyMode?: EmploymentTypeLeaveApplyMode;
  blnLeaveAutoApprove?: boolean;
  intTenantID: number;
};

export type SimpleMasterFormOptionsApiRecord = {
  lstLanguages: EmployeeLookupOptionApiRecord[];
};

export type HolidayApiRecord = {
  intID: number;
  intHolidayYear: number;
  dtHolidayDate: string;
  strHolidayCode: string;
  strHolidayName: string;
  strHolidayDescription?: string | null;
  strHolidayTypeCode: string;
  blnIsPaid: boolean;
  blnIsOptional: boolean;
  blnIsWorkOnHoliday: boolean;
  blnIsCompensatoryOffApplicable: boolean;
  blnIsActive: boolean;
  lstTexts?: Array<{ intLanguageID: number; strLanguageName: string; strHolidayName: string; strHolidayDescription?: string | null }>;
};

export type HolidayFormOptionsApiRecord = {
  lstLanguages: EmployeeLookupOptionApiRecord[];
  lstHolidayTypes: Array<{
    intID: number;
    strCode: string;
    strLabel: string;
    strDescription?: string | null;
    intDisplayOrder: number;
  }>;
};

export type UserApiRecord = {
  intID: number;
  intTenantID: number;
  intCompanyID: number | null;
  intEmployeeID?: number | null;
  strLoginName: string | null;
  strLoginID?: string | null;
  strLoginId?: string | null;
  [ApiFieldKey.LoginId]?: string | null;
  strEmailAddress: string | null;
  strMobileNumber: string | null;
  strPassword?: string | null;
  password?: string | null;
  strAuthSource: "local" | "sso";
  blnIsSsoEnabled: boolean;
  blnMfaEnabled?: boolean;
  strSsoLoginMapping: string | null;
  intPreferredLanguageID: number | null;
  intUserGroupID: number | null;
  strUserGroupCode: string | null;
  strUserGroupName: string | null;
  blnIsEssAccessEnabled?: boolean;
  blnIsHrmsAccessEnabled?: boolean;
  intEssUserGroupID?: number | null;
  intHrmsUserGroupID?: number | null;
  strEmployeeName?: string | null;
  blnIsActive: boolean;
  blnIsLocked: boolean;
};

export type UserFormOptionApiRecord = {
  intID: number;
  strLabel: string;
  strCode?: string;
  // tbluser_group.group_type: HR | ESS | BOTH. Drives which portal dropdown may offer the group.
  strGroupType?: string | null;
  // Employee options only: set when the employee is already linked to a user.
  intLinkedUserID?: number | null;
};

export type UserFormOptionsApiRecord = {
  lstLanguages: UserFormOptionApiRecord[];
  lstUserGroups: UserFormOptionApiRecord[];
  lstStatuses?: Array<"Active" | "Inactive">;
  lstEmployees?: UserFormOptionApiRecord[];
  objMfaPolicy?: {
    strTenantMfaFlag?: string | null;
    strTenantMfaType?: string | null;
    blnUserMfaToggleVisible?: boolean;
    blnUserMfaToggleDisabled?: boolean;
    blnUserMfaDefaultEnabled?: boolean;
  };
  objSsoPolicy?: {
    strTenantAuthMode?: string | null;
    blnUserSsoToggleVisible?: boolean;
    blnUserSsoToggleDisabled?: boolean;
    blnUserSsoDefaultEnabled?: boolean;
  };
};

export type CountryApiRecord = {
  intID: number;
  strCountryCode: string;
  strCountryName: string;
  strCurrencyCode: string;
  strPhoneCode: string | null;
  blnIsActive: boolean;
  lstTexts?: Array<{
    intLanguageID: number;
    strLanguageName: string;
    strCountryName: string;
  }>;
};

export type StateApiRecord = {
  intID: number;
  intCountryID: number;
  strStateCode: string;
  strStateName: string;
  blnIsActive: boolean;
  lstTexts?: Array<{
    intLanguageID: number;
    strLanguageName: string;
    strStateName: string;
  }>;
};

export type StateFormOptionsApiRecord = {
  lstLanguages: EmployeeLookupOptionApiRecord[];
  lstCountries: EmployeeLookupOptionApiRecord[];
};

export type BankApiRecord = {
  intID: number;
  intTenantID: number;
  strBankCode: string;
  strBankName: string;
  blnIsActive: boolean;
  lstTexts?: Array<{
    intLanguageID: number;
    strLanguageName: string;
    strBankName: string;
  }>;
};

export type EssDeclarationCategoryTextApiRecord = {
  intLanguageID: number;
  strLanguageName?: string | null;
  strCategoryName: string;
  strCategoryDescription: string | null;
};

export type EssDeclarationCategoryApiRecord = {
  intID: number;
  intTenantID: number;
  intCompanyID: number | null;
  strCategoryName: string;
  strCategoryDescription?: string | null;
  strDeclarationKind: string;
  strSection?: string | null;
  strApplicableRegime?: "old" | "new" | "both" | string | null;
  intLinkedSalaryComponentID: number | null;
  strLinkedSalaryComponentName?: string | null;
  decMaxLimitAmount: number | null;
  strMaxLimitAppliedAt?: "ENTRY_LEVEL" | "APPROVAL_LEVEL" | "Entry Level" | "Approval Level" | string | null;
  blnProofRequired: boolean;
  blnIsActive: boolean;
  lstTexts?: EssDeclarationCategoryTextApiRecord[];
};

export type CostCenterApiRecord = {
  intID: number;
  intTenantID: number;
  intCompanyID: number;
  strCostCenterCode: string;
  strCostCenterName: string;
  blnIsActive: boolean;
  lstTexts?: Array<{
    intLanguageID: number;
    strLanguageName: string;
    strCostCenterName: string;
  }>;
};

export type GradeApiRecord = {
  intID: number;
  intTenantID: number;
  strGradeCode: string;
  strGradeName: string;
  blnIsActive: boolean;
  lstTexts?: Array<{
    intLanguageID: number;
    strLanguageName: string;
    strGradeName: string;
  }>;
};

export type LocationApiRecord = {
  intID: number;
  intTenantID: number;
  intCompanyID: number;
  strLocationCode: string;
  strLocationName: string;
  intStateID: number | null;
  strStateName: string | null;
  strCityName: string | null;
  blnIsActive: boolean;
  lstTexts?: Array<{
    intLanguageID: number;
    strLanguageName: string;
    strLocationName: string;
  }>;
};

export type LocationFormOptionsApiRecord = {
  lstLanguages: EmployeeLookupOptionApiRecord[];
  lstStates: EmployeeLookupOptionApiRecord[];
};

export type PayrollCycleApiRecord = {
  intID: number;
  intCompanyID: number;
  intPayrollGroupID: number;
  strPayrollGroupCode: string | null;
  strPayrollGroupName: string | null;
  strCycleCode: string;
  strCycleName: string;
  strPeriodType: string;
  intCutoffDay: number | null;
  blnIsActive: boolean;
};

export type PayrollCycleFormOptionsApiRecord = {
  lstPayrollGroups: EmployeeLookupOptionApiRecord[];
  lstPeriodTypes: string[];
};

export type PayrollGroupApiRecord = {
  intID: number;
  strRecordUUID: string;
  intTenantID: number;
  intCompanyID: number;
  strPayrollGroupCode: string;
  strPayrollGroupName: string;
  strDescription?: string | null;
  intDisplayOrder?: number;
  blnIsActive: boolean;
  lstTexts?: Array<{
    intLanguageID: number;
    strLanguageName: string;
    strPayrollGroupName: string;
  }>;
  dicUsage?: {
    intPayrollCycleCount: number;
    intEmployeeCount: number;
    blnInUse: boolean;
  };
};

export type PayrollGroupFormOptionsApiRecord = {
  lstLanguages: EmployeeLookupOptionApiRecord[];
};

export type TaxRegimeApiRecord = {
  intID: number;
  /** Public identifier used in URLs and API paths; the internal id stays server-side. */
  strRecordUUID: string;
  strRegimeCode: string;
  strRegimeName: string;
  strCountryCode: string;
  blnIsDefaultRegime: boolean;
  blnAllowEmployeeOptOut: boolean;
  strEffectiveFromYear: string;
  blnIsActive: boolean;
  intSlabCount: number;
  intSlabProfileCount?: number;
  intCountryID?: number | null;
  strCurrencyCode?: string | null;
  strTaxYearCode?: string | null;
  dtEffectiveFrom?: string | null;
  dtEffectiveTo?: string | null;
  intRegimeTypeID?: number | null;
  strRegimeTypeCode?: string | null;
  strRegimeTypeDisplay?: string | null;
  strTaxpayerTypeCode?: string | null;
  strRoundingRuleCode?: string | null;
  blnStandardDeductionEnabled?: boolean;
  decStandardDeductionAmount?: number | null;
  blnRebateEnabled?: boolean;
  blnMarginalRebateEnabled?: boolean;
  blnSurchargeEnabled?: boolean;
  blnMarginalSurchargeReliefEnabled?: boolean;
  blnCessEnabled?: boolean;
  decCessRatePercent?: number | null;
  intCalculationPriority?: number | null;
  strLegalReference?: string | null;
  strConfigurationNotes?: string | null;
  strDescription?: string | null;
  lstTexts?: Array<{
    intLanguageID: number;
    strLanguageName: string;
    strRegimeName: string;
    strDescription?: string | null;
  }>;
};

export type TaxSlabApiRecord = {
  intID: number;
  strFinancialYearCode: string;
  fltSlabFromAmount: number;
  fltSlabToAmount: number | null;
  fltTaxRatePercent: number;
  blnRebateEligible: boolean;
  blnIsActive: boolean;
  strTaxYearCode?: string | null;
  strSlabProfileCode?: string | null;
  strTaxpayerTypeCode?: string | null;
  strResidentialStatusCode?: string | null;
  intAgeFromYears?: number | null;
  intAgeToYears?: number | null;
  intDisplayOrder?: number;
  decFixedTaxAmount?: number | null;
  dtEffectiveFrom?: string | null;
  dtEffectiveTo?: string | null;
  strLegalReference?: string | null;
};

export type TaxRegimeFormOptionsApiRecord = {
  lstCountries: EmployeeLookupOptionApiRecord[];
  lstFinancialYears: string[];
  strDefaultEffectiveFromYear: string;
  lstRegimeTypeLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
  }>;
  lstLanguages?: EmployeeLookupOptionApiRecord[];
};

export type TaxSlabSetApiRecord = {
  objRegime: TaxRegimeApiRecord;
  lstSlabs: TaxSlabApiRecord[];
  lstFinancialYears: string[];
};

export type TaxStandardDeductionRuleApiRecord = {
  intID: number;
  strRecordUUID: string;
  intCompanyID?: number | null;
  strTaxYearCode: string;
  strIncomeSourceCode: string;
  strTaxpayerTypeCode: string;
  strResidentialStatusCode: string;
  strDeductionModeCode: string;
  decDeductionAmount: number;
  decDeductionPercent?: number | null;
  decMaximumDeductionAmount?: number | null;
  dtEffectiveFrom: string;
  dtEffectiveTo?: string | null;
  blnIsActive: boolean;
  strLegalReference?: string | null;
  strRemarks?: string | null;
};

export type TaxRebateRuleApiRecord = {
  intID: number;
  strRecordUUID: string;
  intCompanyID?: number | null;
  strTaxYearCode: string;
  strRebateCode: string;
  strTaxpayerTypeCode: string;
  strResidentialStatusCode: string;
  decMinimumTotalIncome: number;
  decMaximumTotalIncome: number;
  strRebateModeCode: string;
  decMaximumRebateAmount: number;
  decRebatePercent?: number | null;
  blnMarginalReliefEnabled: boolean;
  blnExcludesSpecialRateIncome: boolean;
  dtEffectiveFrom: string;
  dtEffectiveTo?: string | null;
  blnIsActive: boolean;
  strLegalReference?: string | null;
  strRemarks?: string | null;
};

export type TaxSurchargeSlabApiRecord = {
  intID: number;
  strRecordUUID: string;
  intCompanyID?: number | null;
  strTaxYearCode: string;
  strSurchargeProfileCode: string;
  decIncomeFromAmount: number;
  decIncomeToAmount?: number | null;
  decSurchargeRatePercent: number;
  blnMarginalReliefEnabled: boolean;
  decMaximumRateCapPercent?: number | null;
  intDisplayOrder: number;
  dtEffectiveFrom: string;
  dtEffectiveTo?: string | null;
  blnIsActive: boolean;
  strLegalReference?: string | null;
  strRemarks?: string | null;
};

export type TaxCessRuleApiRecord = {
  intID: number;
  strRecordUUID: string;
  intCompanyID?: number | null;
  strTaxYearCode: string;
  strCessCode: string;
  strCessName: string;
  decCessRatePercent: number;
  strCalculationBaseCode: string;
  intDisplayOrder: number;
  dtEffectiveFrom: string;
  dtEffectiveTo?: string | null;
  blnIsActive: boolean;
  strLegalReference?: string | null;
  strRemarks?: string | null;
};

export type TaxRuleSetApiRecord<TRecord> = {
  objRegime: TaxRegimeApiRecord;
  lstRules?: TRecord[];
  lstSlabs?: TRecord[];
};

export type VersionLogApiRecord = {
  intID: number;
  strVersionCode: string;
  strVersionName: string;
  dtReleaseDate: string | null;
  strReleaseNotes: string | null;
  blnIsActive: boolean;
  dtAddedOn: string;
  dtUpdatedOn: string;
};

export type EmployeeApiRecord = {
  intID: number;
  /** Public identifier used in URLs; the internal id stays server-side. */
  strRecordUUID: string;
  strEmployeeCode: string;
  strFullName: string;
  blnIsWorker: boolean;
  strWorkEmail: string | null;
  strMobileNumber: string | null;
  strDepartmentName: string | null;
  strDesignationName: string | null;
  strEmploymentTypeName: string | null;
  dtDateOfJoining: string;
  strEmploymentStatus: "Active" | "Inactive";
  blnIsEssEnabled: boolean;
  blnIsPartialSave: boolean;
  strLocationName: string | null;
  strManagerName: string | null;
  /** Employee's allocation entity (Entity column / filter). */
  intAllocationEntityID?: number | null;
  strAllocationEntityName?: string | null;
  strAllocationEntityLabel?: string | null;
  /** Left, separated and F&F made: kept out of screens that assign something to current staff. */
  blnIsSettledLeaver?: boolean;
  /** Latest add / edit of the employee, any tab. */
  dtLastModifiedOn?: string;
};

export type EmployeeDetailApiRecord = {
  intID: number;
  /** Public identifier used in URLs; the internal id stays server-side. */
  strRecordUUID: string;
  strEmployeeCode: string;
  strTitle: string | null;
  strFirstName: string;
  strMiddleName: string | null;
  blnIsWorker: boolean;
  strLastName: string | null;
  strFullName: string;
  dtDateOfBirth: string | null;
  dtDateOfJoining: string;
  intEmploymentTypeID: number;
  intDepartmentID: number | null;
  intDesignationID: number | null;
  intGradeID: number | null;
  intCostCenterID: number | null;
  intLocationID: number;
  intPayrollGroupID: number | null;
  intManagerEmployeeID: number | null;
  intLineManagerEmployeeID?: number | null;
  intAllocationEntityID?: number | null;
  intAllocationEntityId?: number | null;
  allocation_entity_id?: number | null;
  strAllocationEntityCode?: string | null;
  strAllocationEntityName?: string | null;
  strAllocationEntityLabel?: string | null;
  strWorkEmail: string | null;
  strPersonalEmail: string | null;
  strMobileNumber: string | null;
  strGender: string | null;
  intPreferredLanguageID: number | null;
  strEmploymentStatus: "Active" | "Inactive";
  dtDateOfExit: string | null;
  blnIsEssEnabled: boolean;
  blnIsPartialSave: boolean;
  strProfilePhotoUrl?: string | null;
  strFatherOrHusbandName: string | null;
  strMotherName: string | null;
  strSpouseName: string | null;
  strSpouseOccupation: string | null;
  strBloodGroup: string | null;
  intNationalityCountryID: number | null;
  intMotherTongueLanguageID: number | null;
  strReligion: string | null;
  strMaritalStatus: string | null;
  dtLocationJoiningDate: string | null;
  strPassportNumber: string | null;
  strPassportPlaceOfIssue: string | null;
  dtPassportIssueDate: string | null;
  dtPassportExpiryDate: string | null;
  dtRetirementDate: string | null;
  strAppointmentOrderNumber: string | null;
  dtAppointmentDate: string | null;
  strEntryMode: string | null;
  strJobType: string | null;
  strConfirmationType: string | null;
  strConfirmationComments: string | null;
  dtTentativeConfirmationDate: string | null;
  dtConfirmationDate: string | null;
  strRestDay: string | null;
  strEmployeeFunction: string | null;
  strFunctionalArea: string | null;
  strEmployeeCategory: string | null;
  blnHasDisability: boolean | null;
  strPlaceOfBirth: string | null;
  blnSuperannuationFlag: boolean | null;
  strIdentificationMarks: string | null;
  strDrivingLicenceNumber: string | null;
  dtDrivingLicenceValidUpto: string | null;
  blnIsRelatedEmployee: boolean | null;
  intRelatedEmployeeID: number | null;
  strPaymentType: string | null;
  blnFlatGiven: boolean | null;
  dtStatusEffectiveDate: string | null;
  dtContractStartDate: string | null;
  dtContractEndDate: string | null;
  dtLastIncrementDate: string | null;
  blnUgcAppraisalFlag: boolean | null;
  strAgency: string | null;
  strReferenceNumber: string | null;
  strMobileCountryCode: string | null;
  strWhatsappCountryCode: string | null;
  strWhatsappNumber: string | null;
  strReferredBy: string | null;
  strAccommodationType: string | null;
  decHousingAllowance: number | null;
  intNoticePeriodDays: number | null;
  strEmergencyContactPerson: string | null;
  strEmergencyCountryCode: string | null;
  strEmergencyMobileNumber: string | null;
  strEmergencyEmail: string | null;
  strEmployeeRemark: string | null;
  strInitialPostingLocation: string | null;
  intInitialPostingLocationID?: number | null;
  dtProbationStartDate: string | null;
  dtProbationEndDate: string | null;
  strEmployeeWorkgroup: string | null;
  strEmployeeReservation: string | null;
  strSwon: string | null;
  dtFromDate: string | null;
  dtToDate: string | null;
  strPrefixLogic: string | null;
};

export type EmployeeReportDetailsApiRecord = {
  detail: EmployeeDetailApiRecord;
  address?: EmployeeAddressApiRecord;
  bank?: EmployeeBankApiRecord;
  statutory?: EmployeeStatutoryApiRecord;
  experience: EmployeeExperienceApiRecord[];
  qualification: EmployeeQualificationApiRecord[];
  family: EmployeeFamilyDetailApiRecord[];
};

export type EmployeeLookupOptionApiRecord = {
  intID: number;
  strLabel: string;
  strCode?: string;
};

export type PayrollLookupOptionApiRecord = {
  intID: number;
  strValueCode: string;
  strDisplayName: string;
  strDescription?: string | null;
  intDisplayOrder?: number | null;
  blnIsActive?: boolean;
};

export type EmployeeFormOptionsApiRecord = {
  lstEmploymentTypes: EmployeeLookupOptionApiRecord[];
  lstDepartments: EmployeeLookupOptionApiRecord[];
  lstDesignations: EmployeeLookupOptionApiRecord[];
  lstGrades: EmployeeLookupOptionApiRecord[];
  lstCostCenters: EmployeeLookupOptionApiRecord[];
  lstLocations: EmployeeLookupOptionApiRecord[];
  lstPayrollGroups: EmployeeLookupOptionApiRecord[];
  lstLanguages: EmployeeLookupOptionApiRecord[];
  lstCountries: EmployeeLookupOptionApiRecord[];
  lstStates: EmployeeLookupOptionApiRecord[];
  lstBanks: EmployeeLookupOptionApiRecord[];
  lstManagers: EmployeeLookupOptionApiRecord[];
  lstAllocationEntities: EmployeeLookupOptionApiRecord[];
  lstTitles: string[];
  lstGenders: Array<"Male" | "Female" | "Other">;
  lstEmploymentStatuses: Array<"Active" | "Inactive">;
  lstAddressTypes: string[];
  lstTaxRegimeCodes: string[];
  lstMotherTongues: EmployeeLookupOptionApiRecord[];
  lstNationalities: EmployeeLookupOptionApiRecord[];
  lstBloodGroups: EmployeeLookupOptionApiRecord[];
  lstReligions: EmployeeLookupOptionApiRecord[];
  lstMaritalStatuses: EmployeeLookupOptionApiRecord[];
  lstEntryModes: EmployeeLookupOptionApiRecord[];
  lstJobTypes: EmployeeLookupOptionApiRecord[];
  lstConfirmationTypes: EmployeeLookupOptionApiRecord[];
  lstRestDays: EmployeeLookupOptionApiRecord[];
  lstEmployeeFunctions: EmployeeLookupOptionApiRecord[];
  lstEmployeeCategories: EmployeeLookupOptionApiRecord[];
  lstPaymentTypes: EmployeeLookupOptionApiRecord[];
  lstBankAccountTypes: EmployeeLookupOptionApiRecord[];
};

export type EmployeeAddressApiRecord = {
  intID: number | null;
  strAddressType: string;
  strAddressLine1: string;
  strAddressLine2: string | null;
  strCityName: string | null;
  intStateID: number | null;
  strPostalCode: string | null;
  intCountryID: number | null;
  // EMPSET01 (3.6): every saved address (Current and Permanent).
  lstAddresses?: EmployeeAddressApiRecord[];
};

export type EmployeeBankApiRecord = {
  intID: number | null;
  intBankID: number | null;
  strAccountHolderName: string;
  strAccountNumber: string | null;
  strAccountNumberMasked?: string | null;
  strIfscCode: string | null;
  strSwiftCode: string | null;
  strBranchName: string | null;
  strAccountType: string | null;
  strAccountHolderEmail: string | null;
  intSecondaryBankID: number | null;
  strSecondaryAccountHolderName: string | null;
  strSecondaryAccountNumber: string | null;
  strSecondaryAccountNumberMasked?: string | null;
  strSecondaryIfscCode: string | null;
  blnSecondaryIsActive: boolean;
  blnIsPrimary: boolean;
  blnIsActive: boolean;
};

export type EmployeeStatutoryApiRecord = {
  intID: number | null;
  strPanNumber: string | null;
  strUanNumber: string | null;
  strAadhaarNumber?: string | null;
  strEsiNumber: string | null;
  strPfNumber: string | null;
  strTaxRegimeCode: string | null;
  strGratuityNumber: string | null;
  strEsiCode: string | null;
  strSsnNumber: string | null;
  strPranNumber: string | null;
  strPtRegistrationNumber: string | null;
  blnPfApplicable: boolean;
  blnEsiApplicable: boolean;
  blnPtApplicable: boolean;
  blnEpsEligible?: boolean | null;
};

export type EmployeeExperienceApiRecord = {
  intID: number;
  strCompanyName: string;
  strJobTitle: string;
  dtFromDate: string;
  dtToDate: string | null;
  decTotalYears: number | null;
  strResponsibilities: string | null;
  decLastDrawnSalary: number | null;
  strReasonForLeaving: string | null;
  blnIsActive: boolean;
};

export type EmployeeQualificationApiRecord = {
  intID: number;
  strDegreeName: string;
  strSpecialization: string | null;
  strInstitutionName: string;
  strUniversityName: string | null;
  intYearOfPassing: number;
  strGradeOrPercentage: string | null;
  strCertificationNumber: string | null;
  blnIsHighestQualification: boolean;
  blnIsActive: boolean;
};

export type EmployeeFamilyDetailApiRecord = {
  intID: number;
  intEmployeeID: number;
  strName: string;
  strRelationship: string | null;
  dtDateOfBirth: string | null;
  strGender: string | null;
  strContactNumber: string | null;
  strOccupation: string | null;
  blnIsDependent: boolean;
  blnIsNominee: boolean;
  decNomineePercentage: number | null;
  strAddress: string | null;
};

export type DeclarationKindTypeApiRecord = {
  strKindCode: string;
  strKindName: string;
};

export type InvestmentOptionApiRecord = {
  intID: number;
  intEssDeclarationCategoryID: number;
  strSectionCode: string;
  strOptionCode: string;
  strOptionName: string;
  intDisplayOrder: number;
  blnIsActive: boolean;
};

export type SalaryComponentApiRecord = {
  intID: number;
  /** Public identifier used in URLs and API paths; the internal id stays server-side. */
  strRecordUUID: string;
  strComponentCode: string;
  strComponentName: string;
  strComponentDescription?: string | null;
  blnIsWages: boolean;
  intComponentCategoryID?: number | null;
  strComponentCategory: string;
  intComponentGroupID?: number | null;
  strComponentGroup: string | null;
  intPayrollProcessingModeID?: number | null;
  strPayrollProcessingMode?: string | null;
  intCalcMethodID?: number | null;
  strCalcMethod: string;
  strFormulaExpression: string | null;
  decDefaultPercentageValue?: number | null;
  intDefaultBasisComponentID?: number | null;
  intRoundingRuleID?: number | null;
  strRoundingRule: string | null;
  intDefaultPeriodicityID?: number | null;
  strDefaultPeriodicity: string;
  intTaxTreatmentID?: number | null;
  strTaxTreatment: string | null;
  strWageType?: string | null;
  intCtcTreatmentID?: number | null;
  blnIncludeInPF: boolean;
  blnIncludeInESIC: boolean;
  blnIncludeInGratuity: boolean;
  blnIncludeInRemuneration: boolean;
  blnIncludeInTaxableIncome: boolean;
  blnIncludedInCtc?: boolean;
  blnIncludeInPayslip: boolean;
  intPayslipSectionID?: number | null;
  strPayslipSection: string | null;
  strPayslipDisplayName?: string | null;
  intDisplayOrder: number;
  intLwpTreatmentID?: number | null;
  strLwpTreatmentCode?: string | null;
  strLwpTreatment?: string | null;
  intLwpReducedAmountHandlingID?: number | null;
  strLwpReducedAmountHandlingCode?: string | null;
  strLwpReducedAmountHandling?: string | null;
  strLwpProrationFormula?: string | null;
  blnIsReimbursement?: boolean;
  blnIsFlexiBenefit?: boolean;
  blnIsFlexiBasket?: boolean;
  intFlexiComponentTypeID?: number | null;
  strFlexiComponentType?: string | null;
  intReimbursementTypeID?: number | null;
  strReimbursementType?: string | null;
  intSettlementMethodID?: number | null;
  strSettlementMethod?: string | null;
  blnRequiresBills?: boolean;
  blnExpenseDateRequired?: boolean;
  blnAllowPartialApproval?: boolean;
  intApplicableForWhichTaxRegime?: number | null;
  intApplicableTaxRegimeID?: number | null;
  decAnnualLimitAmount?: number | null;
  decMonthlyLimitAmount?: number | null;
  intClaimLimitTypeID?: number | null;
  strClaimLimitType?: string | null;
  intFlexiBalanceHandlingID?: number | null;
  blnAllowExcessClaim?: boolean;
  blnExcessClaimTaxable?: boolean;
  intResidualComponentID?: number | null;
  blnAutoPushToPayroll?: boolean;
  blnFinanceSettlementRequired?: boolean;
  decReimbursementMaxClaimMonthlyLimit?: number | null;
  decReimbursementMaxClaimYearlyLimit?: number | null;
  blnIsEmployerContribution: boolean;
  blnIsEmployeeDeduction: boolean;
  blnDeclarationRequired: boolean;
  blnProofRequired: boolean;
  blnAllowManualOverride: boolean;
  blnIsActive: boolean;
  intUsedInSalaryStructures?: number;
  intAssignedEmployees?: number;
  intFormulaReferences?: number;
  blnVariablePayCalculationEnabled?: boolean;
  strVariablePayCalculationMethodCode?: string;
  intAllocationEntityTypeID?: number | null;
  strVariablePayBaseSourceCode?: string;
  blnMonthlyAdjustmentApplicable?: boolean;
  decMonthlyAdjustmentMinPercent?: number | null;
  decMonthlyAdjustmentMaxPercent?: number | null;
  blnAttendanceEligibilityApplicable?: boolean;
  decAttendanceEligibilityPercent?: number | null;
  blnAttendanceProrationApplicable?: boolean;
  blnEligibilityOverrideAllowed?: boolean;
  strTdsRecoveryModeCode?: string;
  strTaxProjectionBehavior?: string | null;
  lstDependencyComponentIDs: number[];
  lstFlexiEligibilityIDs?: number[];
  lstFlexiEligibilityRules?: Array<{
    intID?: number;
    intEligibilityQuestionID: number;
    strOperator: string;
    strExpectedValue?: string | null;
    fltMinValue?: number | null;
    fltMaxValue?: number | null;
    strMultiplierMode: string;
    fltMultiplierCap?: number | null;
    strIneligibleBehavior: string;
    strFailureMessage?: string | null;
    blnIsRequired: boolean;
    blnIsActive: boolean;
    intDisplayOrder: number;
    objQuestion?: {
      intID: number;
      strQuestionCode: string;
      strAnswerType: string;
      strDefaultLabel: string;
      strDefaultHelpText?: string | null;
      strValueUnit?: string | null;
      objOptionJSON?: unknown;
      lstTexts?: Array<{
        intLanguageID: number;
        strQuestionLabel: string;
        strHelpText?: string | null;
      }>;
    } | null;
    lstTexts?: Array<{
      intLanguageID: number;
      strFailureMessage: string;
    }>;
  }>;
  lstTexts?: Array<{
    intLanguageID: number;
    strLanguageName: string;
    strComponentName: string;
    strComponentDescription: string | null;
  }>;
  lstDependencyComponents?: Array<{
    intSalaryComponentID: number;
    strComponentCode: string | null;
    strComponentName: string;
  }>;
};

export type SalaryComponentFormOptionsApiRecord = {
  lstLanguages: EmployeeLookupOptionApiRecord[];
  lstDependencyComponents: EmployeeLookupOptionApiRecord[];
  lstFlexiComponentEligibilityOptions?: EmployeeLookupOptionApiRecord[];
  lstFlexiEligibilityQuestions?: Array<{
    intID: number;
    strQuestionCode: string;
    strAnswerType: string;
    strSourceType: string;
    blnIsEmployeeEditable: boolean;
    strDefaultLabel: string;
    strDefaultHelpText?: string | null;
    strValueUnit?: string | null;
    decMinValue?: number | null;
    decMaxValue?: number | null;
    objOptionJSON?: unknown;
    intDisplayOrder: number;
    blnIsActive: boolean;
    lstTexts?: Array<{
      intLanguageID: number;
      strQuestionLabel: string;
      strHelpText?: string | null;
    }>;
  }>;
  lstResidualComponents?: EmployeeLookupOptionApiRecord[];
  lstComponentCategoryLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstComponentCategories: string[];
  lstComponentGroupLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstComponentGroups: string[];
  lstCalcMethodLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstCalcMethods: string[];
  lstRoundingRuleLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstRoundingRules: string[];
  lstDefaultPeriodicityLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstDefaultPeriodicities: string[];
  lstTaxTreatmentLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstTaxTreatments: string[];
  lstCtcTreatmentLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstReimbursementTypeLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstReimbursementTypes?: string[];
  lstSettlementMethodLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstSettlementMethods?: string[];
  lstClaimLimitTypeLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstClaimLimitTypes?: string[];
  lstFlexiComponentTypeLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstFlexiBalanceHandlingLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstPayslipSectionLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstLwpTreatmentLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstLwpReducedAmountHandlingLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstApplicableTaxRegimeLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
};

export type SalaryStructureComponentApiRecord = {
  intID: number;
  intSalaryComponentID: number;
  strComponentCode?: string | null;
  strComponentName: string;
  strCalcMethod?: string | null;
  strTaxTreatment?: string | null;
  strWageType?: string | null;
  strRoundingRule?: string | null;
  strPayslipSection?: string | null;
  strPayslipDisplayName?: string | null;
  intLwpTreatmentID?: number | null;
  strLwpTreatmentCode?: string | null;
  strLwpTreatment?: string | null;
  intLwpReducedAmountHandlingID?: number | null;
  strLwpReducedAmountHandlingCode?: string | null;
  strLwpReducedAmountHandling?: string | null;
  strLwpProrationFormula?: string | null;
  intComponentCategorySnapshotID?: number | null;
  intCtcTreatmentSnapshotID?: number | null;
  intTaxTreatmentSnapshotID?: number | null;
  intWageTypeSnapshotID?: number | null;
  intPayslipSectionSnapshotID?: number | null;
  strPayslipSectionSnapshotCode?: string | null;
  intLwpTreatmentSnapshotID?: number | null;
  strLwpTreatmentSnapshotCode?: string | null;
  intLwpReducedAmountHandlingSnapshotID?: number | null;
  strLwpReducedAmountHandlingSnapshotCode?: string | null;
  strLwpProrationFormulaSnapshot?: string | null;
  intReimbursementTypeSnapshotID?: number | null;
  intSettlementModeSnapshotID?: number | null;
  blnIsFlexiBasketLine?: boolean;
  strFlexiComponentRole?: string | null;
  blnIncludedInCtc?: boolean;
  strComponentCategory?: string | null;
  intValueSourceID?: number | null;
  intLineOrder: number;
  strValueSource: string;
  fltFixedAmount: number | null;
  fltFormulaAmount?: number | null;
  fltPercentageAmount?: number | null;
  fltPercentageValue: number | null;
  intBasisComponentID: number | null;
  strBasisComponentName?: string | null;
  strFormulaExpression: string | null;
  fltMinAmount: number | null;
  fltMaxAmount: number | null;
  blnIsMandatory: boolean;
  blnIsActive: boolean;
  blnRequiresBills?: boolean;
  lstFlexiMappings?: Array<{
    intFlexiComponentEligibilityID?: number | null;
    intFlexiComponentID: number;
    strFlexiComponentCode?: string | null;
    strFlexiComponentName?: string | null;
    fltDefaultAmount?: number | null;
    fltMaxAmount?: number | null;
    blnRequiresBills?: boolean;
    blnIsActive?: boolean;
  }>;
};

export type SalaryStructureTextApiRecord = {
  intLanguageID: number;
  strLanguageName?: string;
  strStructureName: string;
  strStructureDescription: string | null;
};

export type FlexiComponentEligibilityApiRecord = {
  intID?: number;
  intFlexiComponentEligibilityID?: number;
  intFlexiComponentID?: number;
  intSalaryComponentID?: number;
  strFlexiComponentCode?: string | null;
  strFlexiComponentName?: string | null;
  strComponentCode?: string | null;
  strComponentName?: string | null;
  blnIsEligible?: boolean;
  blnIsActive?: boolean;
};

export type SalaryStructureApiRecord = {
  intID: number;
  /** Public identifier used in URLs and API paths; the internal id stays server-side. */
  strRecordUUID: string;
  strStructureCode: string;
  strStructureName: string;
  strCurrencyCode: string;
  strOverrideMode?: "annual" | "monthly" | "both";
  dtEffectiveFrom: string;
  dtEffectiveTo: string | null;
  blnIsDefault: boolean;
  blnIsActive: boolean;
  strScopeLabel?: string;
  intComponentCount?: number;
  dicStructureSummary?: {
    fltTotalCtc?: number;
    fltGrossAnnual?: number;
    fltGrossMonthly?: number;
    fltFixedPay?: number;
    fltVariablePay?: number;
    fltFlexiBasket?: number;
    fltEmployerContribution?: number;
  };
  dicWageAdjustmentPreview?: Record<string, unknown>;
  lstComponents: SalaryStructureComponentApiRecord[];
  lstTexts: SalaryStructureTextApiRecord[];
};

export type SalaryStructureFormOptionsApiRecord = {
  lstSalaryComponents: Array<EmployeeLookupOptionApiRecord & {
    blnIsFlexiBasket?: boolean;
    blnIsFlexiBenefit?: boolean;
    blnIsActive?: boolean;
    blnIncludedInCtc?: boolean;
    blnIncludeInPayslip?: boolean;
    blnIsWages?: boolean;
    blnIsReimbursement?: boolean;
    blnIsResidualComponent?: boolean;
    blnIsTaxable?: boolean;
    blnIsExempt?: boolean;
    blnIsPartiallyExempt?: boolean;
    strReimbursementType?: string | null;
    strReimbursementSettlementMode?: string | null;
    strSettlementMethod?: string | null;
    strFlexiComponentType?: string;
    strComponentGroup?: string | null;
    strComponentCategory?: string | null;
    strWageType?: string | null;
    strTaxTreatment?: string | null;
    strPayslipSection?: string | null;
    strDefaultPeriodicity?: string | null;
    strRoundingRule?: string | null;
    strContributionType?: string | null;
    strEligibilitySummary?: string | null;
    strValueSource?: string | null;
    intValueSourceID?: number | null;
    strFormulaExpression?: string | null;
    intComponentCategoryID?: number | null;
    intCtcTreatmentID?: number | null;
    intTaxTreatmentID?: number | null;
    intWageTypeID?: number | null;
    intPayslipSectionID?: number | null;
    intLwpTreatmentID?: number | null;
    strLwpTreatmentCode?: string | null;
    strLwpTreatment?: string | null;
    intLwpReducedAmountHandlingID?: number | null;
    strLwpReducedAmountHandlingCode?: string | null;
    strLwpReducedAmountHandling?: string | null;
    strLwpProrationFormula?: string | null;
    intReimbursementTypeID?: number | null;
    intSettlementModeID?: number | null;
    intBasisComponentID?: number | null;
    fltPercentageValue?: number | null;
    fltMinAmount?: number | null;
    fltMaxAmount?: number | null;
    intDefaultLineOrder?: number | null;
    intDisplayOrder?: number | null;
    blnIsMandatory?: boolean;
    blnIsEmployerContribution?: boolean;
    blnIsEmployeeDeduction?: boolean;
    intResidualComponentID?: number | null;
    decAnnualLimit?: number | null;
    decMonthlyLimit?: number | null;
    decAnnualLimitAmount?: number | null;
    decMonthlyLimitAmount?: number | null;
    decFlexiMaxYearlyAmount?: number | null;
    decFlexiMaxMonthlyAmount?: number | null;
    decReimbursementMaxClaimMonthlyLimit?: number | null;
    decReimbursementMaxClaimYearlyLimit?: number | null;
  }>;
  lstLanguages: EmployeeLookupOptionApiRecord[];
  lstValueSourceLookups?: Array<{
    intID: number;
    strValueCode: string;
    strDisplayName: string;
    strDescription?: string | null;
    intDisplayOrder?: number | null;
    blnIsActive?: boolean;
    strLegacyValue?: string | null;
  }>;
  lstValueSources: string[];
  lstCurrencies: string[];
};

export type EmployeeSalaryListApiRecord = {
  intEmployeeID: number;
  strEmployeeRecordUUID: string;
  strEmployeeCode: string;
  strEmployeeName: string;
  strWorkEmail: string | null;
  strEmploymentStatus: "Active" | "Inactive";
  strSalaryStatus: "Assigned" | "Unassigned";
  strStructureName: string | null;
  strStructureCode: string | null;
  dtEffectiveFrom: string | null;
  decGrossMonthly: number | null;
  decCtcAnnual: number | null;
  strRevisionReason: string | null;
  /** Employee's allocation entity (Entity column / filter). */
  intAllocationEntityID?: number | null;
  strAllocationEntityName?: string | null;
  strAllocationEntityLabel?: string | null;
};

/** Entity filter option for the Employee / Employee Salary lists. */
export type AllocationEntityFilterOptionApiRecord = {
  intID: number;
  strLabel: string;
  strTypeName: string | null;
  blnIsActive: boolean;
};

/** Employee Salary list filter options: Entity dropdown + Employee Name type-ahead. */
export type EmployeeSalaryListFilterOptionsApiRecord = {
  lstEntities: AllocationEntityFilterOptionApiRecord[];
  lstEmployees: Array<{ strEmployeeCode: string; strEmployeeName: string; strEmploymentStatus: string }>;
};

export type EmployeeSalaryFormOptionApiRecord = {
  strOverrideMode?: "annual" | "monthly" | "both";
  intID: number;
  strLabel: string;
  strCode?: string;
  strCurrencyCode?: string;
  dtEffectiveFrom?: string;
  lstComponents?: EmployeeSalaryStructureComponentOptionApiRecord[];
};

export type EmployeeSalaryStructureComponentOptionApiRecord = {
  intSalaryComponentID: number;
  strComponentCode: string | null;
  strComponentName: string | null;
  strComponentCategory: string | null;
  intComponentCategorySnapshotID?: number | null;
  intCtcTreatmentSnapshotID?: number | null;
  intTaxTreatmentSnapshotID?: number | null;
  intWageTypeSnapshotID?: number | null;
  intPayslipSectionSnapshotID?: number | null;
  strPayslipSectionSnapshotCode?: string | null;
  intLwpTreatmentSnapshotID?: number | null;
  strLwpTreatmentSnapshotCode?: string | null;
  intLwpTreatmentID?: number | null;
  strLwpTreatmentCode?: string | null;
  intLwpReducedAmountHandlingSnapshotID?: number | null;
  strLwpReducedAmountHandlingSnapshotCode?: string | null;
  intLwpReducedAmountHandlingID?: number | null;
  strLwpReducedAmountHandlingCode?: string | null;
  strLwpProrationFormulaSnapshot?: string | null;
  strLwpProrationFormula?: string | null;
  intReimbursementTypeSnapshotID?: number | null;
  intSettlementModeSnapshotID?: number | null;
  intValueSourceID?: number | null;
  strValueSourceCode?: string | null;
  strCtcTreatment?: string | null;
  strValueSource: string;
  decFormulaAmount?: number | null;
  decPercentageValue?: number | null;
  decPercentageAmount?: number | null;
  fltMinAmount?: number | null;
  fltMaxAmount?: number | null;
  blnAllowManualOverride: boolean;
  intLineOrder: number;
};

export type EmployeeSalaryFormOptionsApiRecord = {
  lstDesignations?: EmployeeSalaryFormOptionApiRecord[];
  lstDepartments?: EmployeeSalaryFormOptionApiRecord[];
  lstGrades?: EmployeeSalaryFormOptionApiRecord[];
  lstEmployees: EmployeeSalaryFormOptionApiRecord[];
  lstSalaryStructures: EmployeeSalaryFormOptionApiRecord[];
};

export type EmployeeSalaryComponentLineApiRecord = {
  intEmployeeSalaryComponentID: number;
  intSalaryComponentID: number;
  strComponentCode: string | null;
  strComponentName: string | null;
  strComponentCategory: string | null;
  intComponentCategorySnapshotID?: number | null;
  intCtcTreatmentSnapshotID?: number | null;
  intTaxTreatmentSnapshotID?: number | null;
  intWageTypeSnapshotID?: number | null;
  intPayslipSectionSnapshotID?: number | null;
  strPayslipSectionSnapshotCode?: string | null;
  intLwpTreatmentSnapshotID?: number | null;
  strLwpTreatmentSnapshotCode?: string | null;
  intLwpTreatmentID?: number | null;
  strLwpTreatmentCode?: string | null;
  intLwpReducedAmountHandlingSnapshotID?: number | null;
  strLwpReducedAmountHandlingSnapshotCode?: string | null;
  intLwpReducedAmountHandlingID?: number | null;
  strLwpReducedAmountHandlingCode?: string | null;
  strLwpProrationFormulaSnapshot?: string | null;
  strLwpProrationFormula?: string | null;
  intReimbursementTypeSnapshotID?: number | null;
  intSettlementModeSnapshotID?: number | null;
  strCtcTreatment?: string | null;
  blnAllowManualOverride: boolean;
  strComponentValueType: string;
  strValueSource?: string | null;
  decAmountMonthly: number | null;
  decAmountAnnual: number | null;
  decPercentageValue: number | null;
  decDefaultAmountMonthly?: number | null;
  decDefaultAmountAnnual?: number | null;
  decDefaultPercentageValue?: number | null;
  fltMinAmount?: number | null;
  fltMaxAmount?: number | null;
  intBasisComponentID: number | null;
  strFormulaExpression: string | null;
  blnIsOverride: boolean;
  strRemarks: string | null;
};

export type EmployeeSalaryHistoryApiRecord = {
  intEmployeeSalaryStructureID: number;
  strStructureName: string | null;
  strStructureCode: string | null;
  dtEffectiveFrom: string;
  dtEffectiveTo: string | null;
  decCtcAnnual: number | null;
  decGrossMonthly: number | null;
  strRevisionReason: string | null;
  blnIsCurrent: boolean;
};

export type EmployeeSalaryDetailApiRecord = {
  objEmployeeSummary: {
    intEmployeeID: number;
    strEmployeeRecordUUID: string;
    strEmployeeCode: string;
    strEmployeeName: string;
    strWorkEmail: string | null;
    strEmploymentStatus: "Active" | "Inactive";
  };
  objCurrentSalarySnapshot: {
    decCtcAnnual: number | null;
    decGrossMonthly: number | null;
    strRevisionReason: string | null;
    dtEffectiveFrom: string;
  } | null;
  objAssignedStructure: {
    intSalaryStructureID: number;
    strStructureName: string | null;
    strStructureCode: string | null;
    strCurrencyCode: string;
    dtEffectiveFrom: string;
  } | null;
  lstComponentLines: EmployeeSalaryComponentLineApiRecord[];
  lstRevisionHistory: EmployeeSalaryHistoryApiRecord[];
};

export type EmployeeSalarySummaryApiRecord = {
  objEmployeeSummary: EmployeeSalaryDetailApiRecord["objEmployeeSummary"];
  objCurrentSalarySnapshot: EmployeeSalaryDetailApiRecord["objCurrentSalarySnapshot"];
  objAssignedStructure: EmployeeSalaryDetailApiRecord["objAssignedStructure"];
  intRevisionCount: number;
};

export type EmployeeSalaryRevisionPreviewApiRecord = {
  intEmployeeID: number;
  intSalaryStructureID: number;
  strStructureCode: string | null;
  strStructureName: string | null;
  fltNonWageCapPercent?: number | null;
  lstComponentLines: Array<{
    intSalaryComponentID: number;
    strComponentCode: string | null;
    strComponentName: string | null;
    strComponentCategory: string | null;
    decAmountMonthly: number | null;
    decAmountAnnual: number | null;
    decPercentageValue: number | null;
    strFormulaExpression: string | null;
    blnIsOverride: boolean;
    strRemarks: string | null;
  }>;
  objFlexiAllocation: {
    blnHasFlexiBasket: boolean;
    intFlexiBasketComponentID?: number | null;
    intResidualComponentID?: number | null;
    strResidualComponentCode?: string | null;
    strResidualComponentName?: string | null;
    decFlexiBasketAvailableAnnual?: number | null;
    decFlexiBasketAvailableMonthly?: number | null;
    decAllocatedFlexiAnnual?: number | null;
    decAllocatedFlexiMonthly?: number | null;
    decBalanceFlexiAnnual?: number | null;
    decBalanceFlexiMonthly?: number | null;
    decResidualTaxableAllowanceAnnual?: number | null;
    decResidualTaxableAllowanceMonthly?: number | null;
    lstAllocationLines: Array<{
      intSalaryComponentID: number;
      strComponentCode: string | null;
      strComponentName: string | null;
      decAnnualLimit: number | null;
      decMonthlyLimit: number | null;
      decAllocationAnnual: number;
      decAllocationMonthly: number;
      blnProofRequired: boolean;
      strTaxTreatment: string | null;
      decBalanceAnnual: number | null;
      strSource?: string | null;
    }>;
  };
};

const objRecordUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Body for a POST-shaped record lookup.
 *
 * Detail endpoints take the identifier in the body rather than the path. While resources migrate
 * from the internal id to record_uuid a caller may hold either, and the server accepts both. A
 * numeric value produces exactly the payload these endpoints have always received, so unconverted
 * resources are unaffected.
 */
function buildRecordLookupBody(objID: string | number) {
  const strValue = String(objID ?? "").trim();
  return objRecordUuidPattern.test(strValue) ? { strRecordUUID: strValue } : { intID: Number(strValue) };
}

function buildApiPath(objResource: MasterApiResource, ...lstSegments: Array<string | number>) {
  return [objResource, ...lstSegments.map(String)].join("/");
}

function buildApiQueryPath(strPath: string, objParams: URLSearchParams) {
  const strQuery = objParams.toString();
  return strQuery ? `${strPath}?${strQuery}` : strPath;
}

async function requestApi<TData>(objOptions: {
  strPath: string;
  strMethod: ApiRequestMethod;
  objBody?: unknown;
  objQueryParams?: Record<string, string | number | boolean | null | undefined>;
  strMenuAction: MasterMenuAction | string;
}): Promise<ApiEnvelope<TData>> {
  // Master screens share one encrypted request path with common auth and error translation.
  const objResult = await requestEncryptedApi<TData>({
    strPath: `${ApiRoutePrefix.ApiV1}${objOptions.strPath}`,
    strMethod: objOptions.strMethod,
    objBody: objOptions.objBody,
    objQueryParams: objOptions.objQueryParams,
    strMenuAction: objOptions.strMenuAction,
    blnUseAuthHeader: true
  });
  if (objOptions.strMethod !== ApiRequestMethod.Get) {
    // 2.1: open dropdowns (this tab and other tabs) reload their master options.
    notifyMasterChanged(objOptions.strPath);
  }
  return objResult;
}

const buildTaxRegimeLookupBody = (strRecordUUID: string, dicExtra: Record<string, unknown> = {}) => {
  const intLegacyID = Number(strRecordUUID);
  return Number.isInteger(intLegacyID) && intLegacyID > 0
    ? { intID: intLegacyID, ...dicExtra }
    : { strRecordUUID, ...dicExtra };
};

export type EmployeeLeaveApproverOptionApiRecord = {
  intEmployeeID: number;
  strFullName: string | null;
  strEmployeeCode: string | null;
  intUserID?: number | null;
  blnIsActive?: boolean;
  blnHasActiveUser?: boolean;
};

export type EmployeeLeaveApproverApiRecord = {
  intEmployeeID: number;
  blnConfigured: boolean;
  intApprovalLevels: number;
  objLevel1Approver: EmployeeLeaveApproverOptionApiRecord | null;
  objLevel2Approver: EmployeeLeaveApproverOptionApiRecord | null;
  strLeaveApprovalSource: "LEAVE_TYPE" | "EMPLOYEE";
};

export const masterApiService = {
  getHolidays(intYear: number, objFilters?: { strSearchName?: string; strSearchCode?: string; strHolidayTypeCode?: string; strStatus?: string; dtFromDate?: string; dtToDate?: string }) {
    return requestApi<HolidayApiRecord[]>({
      strPath: MasterApiResource.Holidays,
      strMethod: ApiRequestMethod.Get,
      objQueryParams: { intYear, ...objFilters, language_id: authHelpers.getLanguageID() },
      strMenuAction: MasterMenuAction.HolidayList,
    });
  },

  getHoliday(intID: number) {
    return requestApi<HolidayApiRecord>({
      strPath: buildApiPath(MasterApiResource.Holidays, intID),
      strMethod: ApiRequestMethod.Get,
      objQueryParams: { language_id: authHelpers.getLanguageID() },
      strMenuAction: MasterMenuAction.HolidayList,
    });
  },

  getHolidayFormOptions() {
    return requestApi<HolidayFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.Holidays, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.HolidayFormOptions,
    });
  },

  createHoliday(objBody: Record<string, unknown>) {
    return requestApi<HolidayApiRecord>({
      strPath: MasterApiResource.Holidays,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.HolidayCreate,
    });
  },

  updateHoliday(intID: number, objBody: Record<string, unknown>) {
    return requestApi<HolidayApiRecord>({
      strPath: buildApiPath(MasterApiResource.Holidays, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.HolidayUpdate,
    });
  },

  bulkHolidayStatus(lstIDs: number[], blnIsActive: boolean) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Holidays, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.HolidayBulkStatus,
    });
  },

  translateHolidayText(objBody: { strText: string; intSourceLanguageID: number; intTargetLanguageID: number }) {
    return requestApi<{ strTranslatedText: string }>({
      strPath: buildApiPath(MasterApiResource.Holidays, MasterApiRouteSegment.Translate),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.HolidayTranslate,
    });
  },

  // Department CRUD and bulk actions.
  getDepartments() {
    return requestApi<DepartmentApiRecord[]>({
      strPath: MasterApiResource.Departments,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.DepartmentList
    });
  },

  getDepartment(intID: number, intLanguageID?: number | null) {
    return requestApi<DepartmentApiRecord>({
      strPath: buildApiPath(MasterApiResource.Departments, MasterApiRouteSegment.Detail),
      strMethod: ApiRequestMethod.Post,
      objBody: {
        intID,
        ...(intLanguageID ? { intLanguageID } : {})
      },
      strMenuAction: MasterMenuAction.DepartmentList
    });
  },

  getDepartmentFormOptions() {
    return requestApi<DepartmentFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.Departments, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.DepartmentList
    });
  },

  translateDepartmentText(objBody: {
    strText: string;
    intSourceLanguageID?: number | null;
    intTargetLanguageID: number;
  }) {
    return requestApi<{
      strTranslatedText: string;
      intSourceLanguageID: number;
      intTargetLanguageID: number;
    }>({
      strPath: buildApiPath(MasterApiResource.Departments, MasterApiRouteSegment.Translate),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.DepartmentList
    });
  },

  translateMasterText(objBody: {
    strText: string;
    intSourceLanguageID?: number | null;
    intTargetLanguageID: number;
  }) {
    return requestApi<{
      strTranslatedText: string;
      intSourceLanguageID: number;
      intTargetLanguageID: number;
    }>({
      strPath: MasterApiResource.Translate,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.DepartmentList
    });
  },

  getPayrollLookupOptions(
    strDomainCode: string,
    intLanguageID?: number | null,
    strLanguageCode?: string | null,
  ) {
    return requestApi<PayrollLookupOptionApiRecord[]>({
      strPath: MasterApiResource.PayrollLookups,
      strMethod: ApiRequestMethod.Get,
      objQueryParams: {
        domain_code: strDomainCode,
        ...(intLanguageID ? { language_id: intLanguageID } : {}),
        ...(strLanguageCode ? { language_code: strLanguageCode } : {}),
      },
      strMenuAction: MasterMenuAction.PayrollLookupList,
    });
  },

  createDepartment(objBody: {
    strDepartmentCode: string;
    strDepartmentName: string;
    strManagerName: string;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{
      intLanguageID: number;
      strDepartmentName: string;
      strDepartmentDescription: string | null;
    }>;
  }) {
    // Creates a new department record inside the current tenant/company scope on the backend.
    return requestApi<DepartmentApiRecord>({
      strPath: MasterApiResource.Departments,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.DepartmentCreate
    });
  },

  updateDepartment(intID: number, objBody: {
    strDepartmentCode: string;
    strDepartmentName: string;
    strManagerName: string;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{
      intLanguageID: number;
      strDepartmentName: string;
      strDepartmentDescription: string | null;
    }>;
  }) {
    // Updates an existing department by primary key.
    return requestApi<DepartmentApiRecord>({
      strPath: buildApiPath(MasterApiResource.Departments, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.DepartmentUpdate
    });
  },

  bulkDepartmentStatus(lstIDs: number[], blnIsActive: boolean) {
    // Applies the same active/inactive flag to multiple selected departments.
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Departments, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.DepartmentBulkStatus
    });
  },

  bulkDepartmentDelete(lstIDs: number[]) {
    // Deletes multiple department records in one backend call.
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Departments, MasterApiRouteSegment.BulkDelete),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs },
      strMenuAction: MasterMenuAction.DepartmentBulkDelete
    });
  },

  // Designation CRUD and bulk actions.
  getDesignations() {
    // Fetches the designation list scoped by the logged-in tenant.
    return requestApi<DesignationApiRecord[]>({
      strPath: MasterApiResource.Designations,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.DesignationList
    });
  },

  getDesignation(intID: number, intLanguageID?: number | null) {
    return requestApi<DesignationApiRecord>({
      strPath: buildApiPath(MasterApiResource.Designations, intID),
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intLanguageID ? { language_id: intLanguageID } : undefined,
      strMenuAction: MasterMenuAction.DesignationList
    });
  },

  getDesignationFormOptions() {
    return requestApi<SimpleMasterFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.Designations, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.DesignationList
    });
  },

  translateDesignationText(objBody: {
    strText: string;
    intSourceLanguageID?: number | null;
    intTargetLanguageID: number;
  }) {
    return requestApi<{
      strTranslatedText: string;
      intSourceLanguageID: number;
      intTargetLanguageID: number;
    }>({
      strPath: buildApiPath(MasterApiResource.Designations, MasterApiRouteSegment.Translate),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.DesignationList
    });
  },

  createDesignation(objBody: {
    strDesignationCode: string;
    strDesignationName: string;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strDesignationName: string }>;
  }) {
    // Creates a new designation record.
    return requestApi<DesignationApiRecord>({
      strPath: MasterApiResource.Designations,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.DesignationCreate
    });
  },

  updateDesignation(intID: number, objBody: {
    strDesignationCode: string;
    strDesignationName: string;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strDesignationName: string }>;
  }) {
    // Updates an existing designation by primary key.
    return requestApi<DesignationApiRecord>({
      strPath: buildApiPath(MasterApiResource.Designations, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.DesignationUpdate
    });
  },

  bulkDesignationStatus(lstIDs: number[], blnIsActive: boolean) {
    // Applies one status change to all selected designations.
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Designations, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.DesignationBulkStatus
    });
  },

  bulkDesignationDelete(lstIDs: number[]) {
    // Deletes multiple designation records in one backend request.
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Designations, MasterApiRouteSegment.BulkDelete),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs },
      strMenuAction: MasterMenuAction.DesignationBulkDelete
    });
  },

  getEmployeeCategories() {
    // Fetches the employeeCategory list scoped by the logged-in tenant.
    return requestApi<EmployeeCategoryApiRecord[]>({
      strPath: MasterApiResource.EmployeeCategories,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.EmployeeCategoryList
    });
  },

  getEmployeeCategory(intID: number, intLanguageID?: number | null) {
    return requestApi<EmployeeCategoryApiRecord>({
      strPath: buildApiPath(MasterApiResource.EmployeeCategories, intID),
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intLanguageID ? { language_id: intLanguageID } : undefined,
      strMenuAction: MasterMenuAction.EmployeeCategoryList
    });
  },

  getEmployeeCategoryFormOptions() {
    return requestApi<SimpleMasterFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.EmployeeCategories, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.EmployeeCategoryList
    });
  },

  translateEmployeeCategoryText(objBody: {
    strText: string;
    intSourceLanguageID?: number | null;
    intTargetLanguageID: number;
  }) {
    return requestApi<{
      strTranslatedText: string;
      intSourceLanguageID: number;
      intTargetLanguageID: number;
    }>({
      strPath: buildApiPath(MasterApiResource.EmployeeCategories, MasterApiRouteSegment.Translate),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.EmployeeCategoryList
    });
  },

  createEmployeeCategory(objBody: {
    strEmployeeCategoryCode: string;
    strEmployeeCategoryName: string;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strEmployeeCategoryName: string }>;
  }) {
    // Creates a new employeeCategory record.
    return requestApi<EmployeeCategoryApiRecord>({
      strPath: MasterApiResource.EmployeeCategories,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.EmployeeCategoryCreate
    });
  },

  updateEmployeeCategory(intID: number, objBody: {
    strEmployeeCategoryCode: string;
    strEmployeeCategoryName: string;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strEmployeeCategoryName: string }>;
  }) {
    // Updates an existing employeeCategory by primary key.
    return requestApi<EmployeeCategoryApiRecord>({
      strPath: buildApiPath(MasterApiResource.EmployeeCategories, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.EmployeeCategoryUpdate
    });
  },

  bulkEmployeeCategoryStatus(lstIDs: number[], blnIsActive: boolean) {
    // Applies one status change to all selected employeeCategories.
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.EmployeeCategories, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.EmployeeCategoryBulkStatus
    });
  },

  bulkEmployeeCategoryDelete(lstIDs: number[]) {
    // Deletes multiple employeeCategory records in one backend request.
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.EmployeeCategories, MasterApiRouteSegment.BulkDelete),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs },
      strMenuAction: MasterMenuAction.EmployeeCategoryBulkDelete
    });
  },

  getEmployeeFunctions() {
    return requestApi<EmployeeFunctionApiRecord[]>({ strPath: MasterApiResource.EmployeeFunctions, strMethod: ApiRequestMethod.Get, strMenuAction: MasterMenuAction.EmployeeFunctionList });
  },
  getEmployeeFunction(intID: number) {
    return requestApi<EmployeeFunctionApiRecord>({ strPath: buildApiPath(MasterApiResource.EmployeeFunctions, intID), strMethod: ApiRequestMethod.Get, strMenuAction: MasterMenuAction.EmployeeFunctionList });
  },
  createEmployeeFunction(objBody: { strEmployeeFunctionCode: string; strEmployeeFunctionName: string; blnIsActive: boolean; intLanguageID: number; lstTexts: Array<{ intLanguageID: number; strEmployeeFunctionName: string }> }) {
    return requestApi<EmployeeFunctionApiRecord>({ strPath: MasterApiResource.EmployeeFunctions, strMethod: ApiRequestMethod.Post, objBody, strMenuAction: MasterMenuAction.EmployeeFunctionCreate });
  },
  updateEmployeeFunction(intID: number, objBody: { strEmployeeFunctionCode: string; strEmployeeFunctionName: string; blnIsActive: boolean; intLanguageID: number; lstTexts: Array<{ intLanguageID: number; strEmployeeFunctionName: string }> }) {
    return requestApi<EmployeeFunctionApiRecord>({ strPath: buildApiPath(MasterApiResource.EmployeeFunctions, intID), strMethod: ApiRequestMethod.Put, objBody, strMenuAction: MasterMenuAction.EmployeeFunctionUpdate });
  },
  bulkEmployeeFunctionStatus(lstIDs: number[], blnIsActive: boolean) {
    return requestApi<{ blnSuccess: boolean }>({ strPath: buildApiPath(MasterApiResource.EmployeeFunctions, MasterApiRouteSegment.BulkStatus), strMethod: ApiRequestMethod.Post, objBody: { lstIDs, blnIsActive }, strMenuAction: MasterMenuAction.EmployeeFunctionBulkStatus });
  },
  bulkEmployeeFunctionDelete(lstIDs: number[]) {
    return requestApi<{ blnSuccess: boolean }>({ strPath: buildApiPath(MasterApiResource.EmployeeFunctions, MasterApiRouteSegment.BulkDelete), strMethod: ApiRequestMethod.Post, objBody: { lstIDs }, strMenuAction: MasterMenuAction.EmployeeFunctionBulkDelete });
  },

  getEmploymentTypes() {
    return requestApi<EmploymentTypeApiRecord[]>({ strPath: MasterApiResource.EmploymentTypes, strMethod: ApiRequestMethod.Get, strMenuAction: MasterMenuAction.EmploymentTypeList });
  },
  getEmploymentType(intID: number) {
    return requestApi<EmploymentTypeApiRecord>({ strPath: buildApiPath(MasterApiResource.EmploymentTypes, intID), strMethod: ApiRequestMethod.Get, strMenuAction: MasterMenuAction.EmploymentTypeList });
  },
  createEmploymentType(objBody: { strEmploymentTypeCode: string; strEmploymentTypeName: string; blnIsActive: boolean; blnCanAvailLeave?: boolean; strLeaveApplyMode?: EmploymentTypeLeaveApplyMode; blnLeaveAutoApprove?: boolean }) {
    return requestApi<EmploymentTypeApiRecord>({ strPath: MasterApiResource.EmploymentTypes, strMethod: ApiRequestMethod.Post, objBody, strMenuAction: MasterMenuAction.EmploymentTypeCreate });
  },
  updateEmploymentType(intID: number, objBody: { strEmploymentTypeCode: string; strEmploymentTypeName: string; blnIsActive: boolean; blnCanAvailLeave?: boolean; strLeaveApplyMode?: EmploymentTypeLeaveApplyMode; blnLeaveAutoApprove?: boolean }) {
    return requestApi<EmploymentTypeApiRecord>({ strPath: buildApiPath(MasterApiResource.EmploymentTypes, intID), strMethod: ApiRequestMethod.Put, objBody, strMenuAction: MasterMenuAction.EmploymentTypeUpdate });
  },
  bulkEmploymentTypeStatus(lstIDs: number[], blnIsActive: boolean) {
    return requestApi<{ blnSuccess: boolean }>({ strPath: buildApiPath(MasterApiResource.EmploymentTypes, MasterApiRouteSegment.BulkStatus), strMethod: ApiRequestMethod.Post, objBody: { lstIDs, blnIsActive }, strMenuAction: MasterMenuAction.EmploymentTypeBulkStatus });
  },
  bulkEmploymentTypeDelete(lstIDs: number[]) {
    return requestApi<{ blnSuccess: boolean }>({ strPath: buildApiPath(MasterApiResource.EmploymentTypes, MasterApiRouteSegment.BulkDelete), strMethod: ApiRequestMethod.Post, objBody: { lstIDs }, strMenuAction: MasterMenuAction.EmploymentTypeBulkDelete });
  },

  // Bank CRUD and bulk actions.
  getBanks() {
    // Fetches the bank list scoped by the logged-in tenant.
    return requestApi<BankApiRecord[]>({
      strPath: MasterApiResource.Banks,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.BankList
    });
  },

  getBank(intID: number, intLanguageID?: number | null) {
    return requestApi<BankApiRecord>({
      strPath: buildApiPath(MasterApiResource.Banks, intID),
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intLanguageID ? { language_id: intLanguageID } : undefined,
      strMenuAction: MasterMenuAction.BankList
    });
  },

  getBankFormOptions() {
    return requestApi<SimpleMasterFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.Banks, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.BankList
    });
  },

  translateBankText(objBody: {
    strText: string;
    intSourceLanguageID?: number | null;
    intTargetLanguageID: number;
  }) {
    return requestApi<{
      strTranslatedText: string;
      intSourceLanguageID: number;
      intTargetLanguageID: number;
    }>({
      strPath: buildApiPath(MasterApiResource.Banks, MasterApiRouteSegment.Translate),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.BankList
    });
  },

  createBank(objBody: {
    strBankCode: string;
    strBankName: string;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strBankName: string }>;
  }) {
    // Creates a new bank record.
    return requestApi<BankApiRecord>({
      strPath: MasterApiResource.Banks,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.BankCreate
    });
  },

  updateBank(intID: number, objBody: {
    strBankCode: string;
    strBankName: string;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strBankName: string }>;
  }) {
    // Updates an existing bank by primary key.
    return requestApi<BankApiRecord>({
      strPath: buildApiPath(MasterApiResource.Banks, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.BankUpdate
    });
  },

  bulkBankStatus(lstIDs: number[], blnIsActive: boolean) {
    // Applies one status change to all selected banks.
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Banks, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.BankBulkStatus
    });
  },

  bulkBankDelete(lstIDs: number[]) {
    // Deletes multiple bank records in one backend request.
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Banks, MasterApiRouteSegment.BulkDelete),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs },
      strMenuAction: MasterMenuAction.BankBulkDelete
    });
  },

  getEssDeclarationCategories() {
    return requestApi<EssDeclarationCategoryApiRecord[]>({
      strPath: MasterApiResource.EssDeclarationCategories,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.EssDeclarationCategoryList
    });
  },

  getEssDeclarationCategoriesWithAction(strMenuAction: string) {
    return requestApi<EssDeclarationCategoryApiRecord[] | { lstRecords?: EssDeclarationCategoryApiRecord[]; lstCategories?: EssDeclarationCategoryApiRecord[]; items?: EssDeclarationCategoryApiRecord[] }>({
      strPath: MasterApiResource.EssDeclarationCategories,
      strMethod: ApiRequestMethod.Get,
      strMenuAction
    });
  },

  getDeclarationKindTypes() {
    return requestApi<DeclarationKindTypeApiRecord[]>({
      strPath: MasterApiResource.DeclarationKindTypes,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.EssDeclarationCategoryList
    });
  },

  getTaxDeclarationComponents(strMenuAction: string = MasterMenuAction.EssDeclarationCategoryList) {
    return requestApi<EssDeclarationCategoryApiRecord[] | { lstRecords?: EssDeclarationCategoryApiRecord[]; lstCategories?: EssDeclarationCategoryApiRecord[]; items?: EssDeclarationCategoryApiRecord[] }>({
      strPath: "/masters/tax-declaration-components",
      strMethod: ApiRequestMethod.Get,
      strMenuAction
    });
  },

  createEssDeclarationCategory(objBody: {
    strCategoryName: string;
    strCategoryDescription: string | null;
    strSectionCode: string;
    strDeclarationKind: string;
    strApplicableRegime: "old" | "new" | "both" | string;
    intLinkedSalaryComponentID: number | null;
    decMaxLimitAmount: number | null;
    strMaxLimitAppliedAt?: string;
    blnProofRequired: boolean;
    blnIsActive: boolean;
  }) {
    return requestApi<EssDeclarationCategoryApiRecord>({
      strPath: MasterApiResource.EssDeclarationCategories,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.EssDeclarationCategoryCreate
    });
  },

  updateEssDeclarationCategory(intID: number, objBody: {
    strCategoryName: string;
    strCategoryDescription: string | null;
    strSectionCode: string;
    strDeclarationKind: string;
    strApplicableRegime: "old" | "new" | "both" | string;
    intLinkedSalaryComponentID: number | null;
    decMaxLimitAmount: number | null;
    strMaxLimitAppliedAt?: string;
    blnProofRequired: boolean;
    blnIsActive: boolean;
  }) {
    return requestApi<EssDeclarationCategoryApiRecord>({
      strPath: buildApiPath(MasterApiResource.EssDeclarationCategories, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.EssDeclarationCategoryUpdate
    });
  },

  bulkEssDeclarationCategoryStatus(lstIDs: number[], blnIsActive: boolean) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.EssDeclarationCategories, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.EssDeclarationCategoryBulkStatus
    });
  },

  bulkEssDeclarationCategoryDelete(lstIDs: number[]) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.EssDeclarationCategories, MasterApiRouteSegment.BulkDelete),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs },
      strMenuAction: MasterMenuAction.EssDeclarationCategoryBulkDelete
    });
  },

  getInvestmentOptions(intEssDeclarationCategoryID: number) {
    return requestApi<InvestmentOptionApiRecord[]>({
      strPath: MasterApiResource.InvestmentOptions,
      strMethod: ApiRequestMethod.Get,
      objQueryParams: { intEssDeclarationCategoryID },
      strMenuAction: MasterMenuAction.InvestmentOptionList
    });
  },

  createInvestmentOption(objBody: {
    intEssDeclarationCategoryID: number;
    strOptionCode: string;
    strOptionName: string;
    intDisplayOrder: number;
    blnIsActive: boolean;
  }) {
    return requestApi<InvestmentOptionApiRecord>({
      strPath: MasterApiResource.InvestmentOptions,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.InvestmentOptionCreate
    });
  },

  updateInvestmentOption(intID: number, objBody: {
    intEssDeclarationCategoryID: number;
    strOptionCode: string;
    strOptionName: string;
    intDisplayOrder: number;
    blnIsActive: boolean;
  }) {
    return requestApi<InvestmentOptionApiRecord>({
      strPath: buildApiPath(MasterApiResource.InvestmentOptions, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.InvestmentOptionUpdate
    });
  },

  bulkInvestmentOptionStatus(lstIDs: number[], blnIsActive: boolean) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.InvestmentOptions, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.InvestmentOptionBulkStatus
    });
  },

  bulkInvestmentOptionDelete(lstIDs: number[]) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.InvestmentOptions, MasterApiRouteSegment.BulkDelete),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs },
      strMenuAction: MasterMenuAction.InvestmentOptionBulkDelete
    });
  },

  // Cost Center CRUD and bulk actions.
  getCostCenters() {
    return requestApi<CostCenterApiRecord[]>({
      strPath: MasterApiResource.CostCenters,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.CostCenterList
    });
  },

  getCostCenter(intID: number, intLanguageID?: number | null) {
    return requestApi<CostCenterApiRecord>({
      strPath: buildApiPath(MasterApiResource.CostCenters, intID),
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intLanguageID ? { language_id: intLanguageID } : undefined,
      strMenuAction: MasterMenuAction.CostCenterList
    });
  },

  getCostCenterFormOptions() {
    return requestApi<SimpleMasterFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.CostCenters, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.CostCenterList
    });
  },

  translateCostCenterText(objBody: {
    strText: string;
    intSourceLanguageID?: number | null;
    intTargetLanguageID: number;
  }) {
    return requestApi<{
      strTranslatedText: string;
      intSourceLanguageID: number;
      intTargetLanguageID: number;
    }>({
      strPath: buildApiPath(MasterApiResource.CostCenters, MasterApiRouteSegment.Translate),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.CostCenterList
    });
  },

  createCostCenter(objBody: {
    strCostCenterCode: string;
    strCostCenterName: string;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strCostCenterName: string }>;
  }) {
    return requestApi<CostCenterApiRecord>({
      strPath: MasterApiResource.CostCenters,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.CostCenterCreate
    });
  },

  updateCostCenter(intID: number, objBody: {
    strCostCenterCode: string;
    strCostCenterName: string;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strCostCenterName: string }>;
  }) {
    return requestApi<CostCenterApiRecord>({
      strPath: buildApiPath(MasterApiResource.CostCenters, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.CostCenterUpdate
    });
  },

  bulkCostCenterStatus(lstIDs: number[], blnIsActive: boolean) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.CostCenters, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.CostCenterBulkStatus
    });
  },

  bulkCostCenterDelete(lstIDs: number[]) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.CostCenters, MasterApiRouteSegment.BulkDelete),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs },
      strMenuAction: MasterMenuAction.CostCenterBulkDelete
    });
  },

  // Grade CRUD and bulk actions.
  getGrades() {
    return requestApi<GradeApiRecord[]>({
      strPath: MasterApiResource.Grades,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.GradeList
    });
  },

  getGrade(intID: number, intLanguageID?: number | null) {
    return requestApi<GradeApiRecord>({
      strPath: buildApiPath(MasterApiResource.Grades, intID),
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intLanguageID ? { language_id: intLanguageID } : undefined,
      strMenuAction: MasterMenuAction.GradeList
    });
  },

  getGradeFormOptions() {
    return requestApi<SimpleMasterFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.Grades, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.GradeList
    });
  },

  translateGradeText(objBody: {
    strText: string;
    intSourceLanguageID?: number | null;
    intTargetLanguageID: number;
  }) {
    return requestApi<{
      strTranslatedText: string;
      intSourceLanguageID: number;
      intTargetLanguageID: number;
    }>({
      strPath: buildApiPath(MasterApiResource.Grades, MasterApiRouteSegment.Translate),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.GradeList
    });
  },

  createGrade(objBody: {
    strGradeCode: string;
    strGradeName: string;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strGradeName: string }>;
  }) {
    return requestApi<GradeApiRecord>({
      strPath: MasterApiResource.Grades,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.GradeCreate
    });
  },

  updateGrade(intID: number, objBody: {
    strGradeCode: string;
    strGradeName: string;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strGradeName: string }>;
  }) {
    return requestApi<GradeApiRecord>({
      strPath: buildApiPath(MasterApiResource.Grades, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.GradeUpdate
    });
  },

  bulkGradeStatus(lstIDs: number[], blnIsActive: boolean) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Grades, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.GradeBulkStatus
    });
  },

  bulkGradeDelete(lstIDs: number[]) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Grades, MasterApiRouteSegment.BulkDelete),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs },
      strMenuAction: MasterMenuAction.GradeBulkDelete
    });
  },

  // Location CRUD, lookup, and bulk actions.
  getLocations() {
    return requestApi<LocationApiRecord[]>({
      strPath: MasterApiResource.Locations,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.LocationList
    });
  },

  getLocation(intID: number, intLanguageID?: number | null) {
    return requestApi<LocationApiRecord>({
      strPath: buildApiPath(MasterApiResource.Locations, intID),
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intLanguageID ? { language_id: intLanguageID } : undefined,
      strMenuAction: MasterMenuAction.LocationList
    });
  },

  getLocationFormOptions() {
    return requestApi<LocationFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.Locations, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.LocationFormOptions
    });
  },

  translateLocationText(objBody: {
    strText: string;
    intSourceLanguageID?: number | null;
    intTargetLanguageID: number;
  }) {
    return requestApi<{
      strTranslatedText: string;
      intSourceLanguageID: number;
      intTargetLanguageID: number;
    }>({
      strPath: buildApiPath(MasterApiResource.Locations, MasterApiRouteSegment.Translate),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.LocationList
    });
  },

  createLocation(objBody: {
    strLocationCode: string;
    strLocationName: string;
    intStateID: number | null;
    strCityName: string | null;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strLocationName: string }>;
  }) {
    return requestApi<LocationApiRecord>({
      strPath: MasterApiResource.Locations,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.LocationCreate
    });
  },

  updateLocation(intID: number, objBody: {
    strLocationCode: string;
    strLocationName: string;
    intStateID: number | null;
    strCityName: string | null;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strLocationName: string }>;
  }) {
    return requestApi<LocationApiRecord>({
      strPath: buildApiPath(MasterApiResource.Locations, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.LocationUpdate
    });
  },

  bulkLocationStatus(lstIDs: number[], blnIsActive: boolean) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Locations, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.LocationBulkStatus
    });
  },

  bulkLocationDelete(lstIDs: number[]) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Locations, MasterApiRouteSegment.BulkDelete),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs },
      strMenuAction: MasterMenuAction.LocationBulkDelete
    });
  },

  // User CRUD and bulk actions.
  getUsers() {
    return requestApi<UserApiRecord[]>({
      strPath: MasterApiResource.Users,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.UserList
    });
  },

  getUserFormOptions(intUserID?: number) {
    return requestApi<UserFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.Users, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intUserID ? { user_id: intUserID } : undefined,
      strMenuAction: MasterMenuAction.UserFormOptions
    });
  },

  createUser(objBody: {
    strLoginName: string;
    strLoginID: string;
    strEmailAddress: string;
    strMobileNumber: string | null;
    strPassword: string | null;
    strAuthSource: "local" | "sso";
    blnIsSsoEnabled: boolean;
    blnMfaEnabled?: boolean;
    strSsoLoginMapping: string | null;
    intPreferredLanguageID: number | null;
    intEmployeeID?: number | null;
    intUserGroupID?: number | null;
    blnIsEssAccessEnabled?: boolean;
    blnIsHrmsAccessEnabled?: boolean;
    intEssUserGroupID?: number | null;
    intHrmsUserGroupID?: number | null;
    blnIsActive: boolean;
  }) {
    const objEncryptedBody = {
      ...objBody,
      login_id: objBody.strLoginID,
      strPassword: objBody.strPassword ? encryptPassBase64(objBody.strPassword) : null,
    };
    return requestApi<UserApiRecord>({
      strPath: MasterApiResource.Users,
      strMethod: ApiRequestMethod.Post,
      objBody: objEncryptedBody,
      strMenuAction: MasterMenuAction.UserCreate
    });
  },

  updateUser(intID: number, objBody: {
    strLoginName: string;
    strLoginID: string;
    strEmailAddress: string;
    strMobileNumber: string | null;
    strPassword: string | null;
    strAuthSource: "local" | "sso";
    blnIsSsoEnabled: boolean;
    blnMfaEnabled?: boolean;
    strSsoLoginMapping: string | null;
    intPreferredLanguageID: number | null;
    intEmployeeID?: number | null;
    intUserGroupID?: number | null;
    blnIsEssAccessEnabled?: boolean;
    blnIsHrmsAccessEnabled?: boolean;
    intEssUserGroupID?: number | null;
    intHrmsUserGroupID?: number | null;
    blnIsActive: boolean;
  }) {
    const objEncryptedBody = {
      ...objBody,
      login_id: objBody.strLoginID,
      strPassword: objBody.strPassword ? encryptPassBase64(objBody.strPassword) : null,
    };
    return requestApi<UserApiRecord>({
      strPath: buildApiPath(MasterApiResource.Users, intID),
      strMethod: ApiRequestMethod.Put,
      objBody: objEncryptedBody,
      strMenuAction: MasterMenuAction.UserUpdate
    });
  },

  bulkUserStatus(lstIDs: number[], blnIsActive: boolean) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Users, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.UserBulkStatus
    });
  },

  bulkUserDelete(lstIDs: number[]) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Users, MasterApiRouteSegment.BulkDelete),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs },
      strMenuAction: MasterMenuAction.UserBulkDelete
    });
  },

  getCountries() {
    return requestApi<CountryApiRecord[]>({
      strPath: MasterApiResource.Countries,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.CountryList
    });
  },

  getCountry(intID: number, intLanguageID?: number | null) {
    return requestApi<CountryApiRecord>({
      strPath: buildApiPath(MasterApiResource.Countries, intID),
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intLanguageID ? { language_id: intLanguageID } : undefined,
      strMenuAction: MasterMenuAction.CountryList
    });
  },

  getCountryFormOptions() {
    return requestApi<SimpleMasterFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.Countries, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.CountryList
    });
  },

  translateCountryText(objBody: {
    strText: string;
    intSourceLanguageID?: number | null;
    intTargetLanguageID: number;
  }) {
    return requestApi<{
      strTranslatedText: string;
      intSourceLanguageID: number;
      intTargetLanguageID: number;
    }>({
      strPath: buildApiPath(MasterApiResource.Countries, MasterApiRouteSegment.Translate),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.CountryList
    });
  },

  createCountry(objBody: {
    strCountryCode: string;
    strCountryName: string;
    strCurrencyCode: string;
    strPhoneCode: string | null;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strCountryName: string }>;
  }) {
    return requestApi<CountryApiRecord>({
      strPath: MasterApiResource.Countries,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.CountryCreate
    });
  },

  updateCountry(intID: number, objBody: {
    strCountryCode: string;
    strCountryName: string;
    strCurrencyCode: string;
    strPhoneCode: string | null;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strCountryName: string }>;
  }) {
    return requestApi<CountryApiRecord>({
      strPath: buildApiPath(MasterApiResource.Countries, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.CountryUpdate
    });
  },

  bulkCountryStatus(lstIDs: number[], blnIsActive: boolean) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Countries, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.CountryBulkStatus
    });
  },

  bulkCountryDelete(lstIDs: number[]) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Countries, MasterApiRouteSegment.BulkDelete),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs },
      strMenuAction: MasterMenuAction.CountryBulkDelete
    });
  },

  getStates() {
    return requestApi<StateApiRecord[]>({
      strPath: MasterApiResource.States,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.StateList
    });
  },

  getState(intID: number, intLanguageID?: number | null) {
    return requestApi<StateApiRecord>({
      strPath: buildApiPath(MasterApiResource.States, intID),
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intLanguageID ? { language_id: intLanguageID } : undefined,
      strMenuAction: MasterMenuAction.StateList
    });
  },

  getStateFormOptions(intLanguageID?: number | null) {
    return requestApi<StateFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.States, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intLanguageID ? { language_id: intLanguageID } : undefined,
      strMenuAction: MasterMenuAction.StateList
    });
  },

  translateStateText(objBody: {
    strText: string;
    intSourceLanguageID?: number | null;
    intTargetLanguageID: number;
  }) {
    return requestApi<{
      strTranslatedText: string;
      intSourceLanguageID: number;
      intTargetLanguageID: number;
    }>({
      strPath: buildApiPath(MasterApiResource.States, MasterApiRouteSegment.Translate),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.StateList
    });
  },

  createState(objBody: {
    intCountryID: number;
    strStateCode: string;
    strStateName: string;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strStateName: string }>;
  }) {
    return requestApi<StateApiRecord>({
      strPath: MasterApiResource.States,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.StateCreate
    });
  },

  updateState(intID: number, objBody: {
    intCountryID: number;
    strStateCode: string;
    strStateName: string;
    blnIsActive: boolean;
    intLanguageID: number;
    lstTexts: Array<{ intLanguageID: number; strStateName: string }>;
  }) {
    return requestApi<StateApiRecord>({
      strPath: buildApiPath(MasterApiResource.States, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.StateUpdate
    });
  },

  bulkStateStatus(lstIDs: number[], blnIsActive: boolean) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.States, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.StateBulkStatus
    });
  },

  bulkStateDelete(lstIDs: number[]) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.States, MasterApiRouteSegment.BulkDelete),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs },
      strMenuAction: MasterMenuAction.StateBulkDelete
    });
  },

  // Creates and links an ESS user for an employee that has none (Employee Master -> Create User
  // Account). Identity is derived server-side from the employee record.
  createEmployeeUserAccount(intEmployeeID: string | number, objBody: { intEssUserGroupID?: number | null }) {
    return requestApi<UserApiRecord>({
      strPath: buildApiPath(MasterApiResource.Employee, intEmployeeID, "user-account"),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.UserCreate
    });
  },

  getEmployees() {
    return requestApi<EmployeeApiRecord[]>({
      strPath: MasterApiResource.Employee,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.EmployeeList
    });
  },

  getEmployeeAllocationEntityOptions() {
    return requestApi<AllocationEntityFilterOptionApiRecord[]>({
      strPath: buildApiPath(MasterApiResource.Employee, "allocation-entity-options"),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.EmployeeList
    });
  },

  getEmployeeFormOptions(intLanguageID?: number | null, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeFormOptions) {
    const intResolvedLanguageID = intLanguageID ?? authHelpers.getLanguageID();
    return requestApi<EmployeeFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.Employee, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intResolvedLanguageID ? { language_id: intResolvedLanguageID } : undefined,
      strMenuAction
    });
  },

  // Accepts the public record_uuid or the legacy internal id; the endpoint resolves either while
  // callers migrate, and use of the internal id is counted server-side.
  getEmployeeById(objID: string | number, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeView) {
    return requestApi<EmployeeDetailApiRecord>({
      strPath: buildApiPath(MasterApiResource.Employee, MasterApiRouteSegment.Detail),
      strMethod: ApiRequestMethod.Post,
      objBody: buildRecordLookupBody(objID),
      strMenuAction
    });
  },

  getEmployeeReportDetails(lstEmployeeIDs: number[], blnIncludeBank: boolean, blnIncludeStatutory: boolean) {
    return requestApi<Record<number, EmployeeReportDetailsApiRecord>>({
      strPath: `${MasterApiResource.Employee}/report-details`,
      strMethod: ApiRequestMethod.Post,
      objBody: { lstEmployeeIDs, blnIncludeBank, blnIncludeStatutory },
      strMenuAction: MasterMenuAction.EmployeeView,
    });
  },

  createEmployee(objBody: EmployeeDetailApiRecord | Record<string, unknown>) {
    return requestApi<EmployeeDetailApiRecord>({
      strPath: MasterApiResource.Employee,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.EmployeeCreate
    });
  },

  updateEmployee(intID: number, objBody: EmployeeDetailApiRecord | Record<string, unknown>, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeUpdate) {
    return requestApi<EmployeeDetailApiRecord>({
      strPath: buildApiPath(MasterApiResource.Employee, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction
    });
  },

  bulkEmployeeStatus(lstIDs: number[], blnIsActive: boolean) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Employee, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.EmployeeBulkStatus
    });
  },

  bulkEmployeeDelete(lstIDs: number[]) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.Employee, MasterApiRouteSegment.BulkDelete),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs },
      strMenuAction: MasterMenuAction.EmployeeBulkDelete
    });
  },

  getEmployeeAddress(intID: number, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeAddressView) {
    return requestApi<EmployeeAddressApiRecord>({
      strPath: buildApiPath(
        MasterApiResource.Employee,
        MasterApiRouteSegment.Address,
        MasterApiRouteSegment.Detail
      ),
      strMethod: ApiRequestMethod.Post,
      objBody: { intID },
      strMenuAction
    });
  },

  saveEmployeeAddress(intID: number, objBody: Record<string, unknown>, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeAddressSave) {
    return requestApi<EmployeeAddressApiRecord>({
      strPath: buildApiPath(MasterApiResource.Employee, intID, MasterApiRouteSegment.Address),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction
    });
  },

  getEmployeeBankAccount(intID: number, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeBankView) {
    return requestApi<EmployeeBankApiRecord>({
      strPath: buildApiPath(
        MasterApiResource.Employee,
        MasterApiRouteSegment.Bank,
        MasterApiRouteSegment.Detail
      ),
      strMethod: ApiRequestMethod.Post,
      objBody: { intID },
      strMenuAction
    });
  },

  // LEAVEAPPR01: Employee Master > Leave Approval tab.
  getEmployeeLeaveApprover(intID: number) {
    return requestApi<EmployeeLeaveApproverApiRecord>({
      strPath: `/masters/employee/${intID}/leave-approver`,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: "MASTER_EMPLOYEE_LEAVE_APPROVER_VIEW"
    });
  },

  saveEmployeeLeaveApprover(intID: number, objBody: { intApprovalLevels: number; intLevel1ApproverEmployeeID: number | null; intLevel2ApproverEmployeeID: number | null }) {
    return requestApi<EmployeeLeaveApproverApiRecord>({
      strPath: `/masters/employee/${intID}/leave-approver`,
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: "MASTER_EMPLOYEE_LEAVE_APPROVER_SAVE"
    });
  },

  searchEmployeeLeaveApproverOptions(strSearch: string) {
    return requestApi<EmployeeLeaveApproverOptionApiRecord[]>({
      strPath: "/masters/employee/leave-approver/approver-options",
      strMethod: ApiRequestMethod.Get,
      objQueryParams: strSearch ? { q: strSearch } : undefined,
      strMenuAction: "MASTER_EMPLOYEE_LEAVE_APPROVER_VIEW"
    });
  },

  saveEmployeeBankAccount(intID: number, objBody: Record<string, unknown>, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeBankSave) {
    return requestApi<EmployeeBankApiRecord>({
      strPath: buildApiPath(MasterApiResource.Employee, intID, MasterApiRouteSegment.Bank),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction
    });
  },

  getEmployeeStatutory(intID: number, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeStatutoryView) {
    return requestApi<EmployeeStatutoryApiRecord>({
      strPath: buildApiPath(
        MasterApiResource.Employee,
        MasterApiRouteSegment.Statutory,
        MasterApiRouteSegment.Detail
      ),
      strMethod: ApiRequestMethod.Post,
      objBody: { intID },
      strMenuAction
    });
  },

  saveEmployeeStatutory(intID: number, objBody: Record<string, unknown>, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeStatutorySave) {
    return requestApi<EmployeeStatutoryApiRecord>({
      strPath: buildApiPath(MasterApiResource.Employee, intID, MasterApiRouteSegment.Statutory),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction
    });
  },

  getEmployeeExperiences(intID: number, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeExperienceList) {
    return requestApi<EmployeeExperienceApiRecord[]>({
      strPath: buildApiPath(MasterApiResource.Employee, intID, MasterApiRouteSegment.Experiences),
      strMethod: ApiRequestMethod.Get,
      strMenuAction
    });
  },

  createEmployeeExperience(intID: number, objBody: Record<string, unknown>, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeExperienceSave) {
    return requestApi<EmployeeExperienceApiRecord>({
      strPath: buildApiPath(MasterApiResource.Employee, intID, MasterApiRouteSegment.Experiences),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction
    });
  },

  updateEmployeeExperience(intEmployeeID: string | number, intExperienceID: number, objBody: Record<string, unknown>, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeExperienceSave) {
    return requestApi<EmployeeExperienceApiRecord>({
      strPath: buildApiPath(
        MasterApiResource.Employee,
        intEmployeeID,
        MasterApiRouteSegment.Experiences,
        intExperienceID
      ),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction
    });
  },

  deleteEmployeeExperience(intEmployeeID: string | number, intExperienceID: number) {
    return requestApi<EmployeeExperienceApiRecord>({
      strPath: buildApiPath(
        MasterApiResource.Employee,
        intEmployeeID,
        MasterApiRouteSegment.Experiences,
        intExperienceID
      ),
      strMethod: ApiRequestMethod.Delete,
      strMenuAction: MasterMenuAction.EmployeeExperienceDelete
    });
  },

  getEmployeeQualifications(intID: number, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeQualificationList) {
    return requestApi<EmployeeQualificationApiRecord[]>({
      strPath: buildApiPath(MasterApiResource.Employee, intID, MasterApiRouteSegment.Qualifications),
      strMethod: ApiRequestMethod.Get,
      strMenuAction
    });
  },

  createEmployeeQualification(intID: number, objBody: Record<string, unknown>, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeQualificationSave) {
    return requestApi<EmployeeQualificationApiRecord>({
      strPath: buildApiPath(MasterApiResource.Employee, intID, MasterApiRouteSegment.Qualifications),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction
    });
  },

  updateEmployeeQualification(intEmployeeID: string | number, intQualificationID: number, objBody: Record<string, unknown>, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeQualificationSave) {
    return requestApi<EmployeeQualificationApiRecord>({
      strPath: buildApiPath(
        MasterApiResource.Employee,
        intEmployeeID,
        MasterApiRouteSegment.Qualifications,
        intQualificationID
      ),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction
    });
  },

  deleteEmployeeQualification(intEmployeeID: string | number, intQualificationID: number) {
    return requestApi<EmployeeQualificationApiRecord>({
      strPath: buildApiPath(
        MasterApiResource.Employee,
        intEmployeeID,
        MasterApiRouteSegment.Qualifications,
        intQualificationID
      ),
      strMethod: ApiRequestMethod.Delete,
      strMenuAction: MasterMenuAction.EmployeeQualificationDelete
    });
  },

  getEmployeeFamilyDetails(intID: number, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeFamilyList) {
    return requestApi<EmployeeFamilyDetailApiRecord[]>({
      strPath: buildApiPath(MasterApiResource.Employee, intID, MasterApiRouteSegment.Family),
      strMethod: ApiRequestMethod.Get,
      strMenuAction
    });
  },

  createEmployeeFamilyDetail(intID: number, objBody: Record<string, unknown>, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeFamilySave) {
    return requestApi<EmployeeFamilyDetailApiRecord>({
      strPath: buildApiPath(MasterApiResource.Employee, intID, MasterApiRouteSegment.Family),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction
    });
  },

  updateEmployeeFamilyDetail(intFamilyID: number, objBody: Record<string, unknown>, strMenuAction: MasterMenuAction | string = MasterMenuAction.EmployeeFamilySave) {
    return requestApi<EmployeeFamilyDetailApiRecord>({
      strPath: buildApiPath(MasterApiResource.Family, intFamilyID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction
    });
  },

  deleteEmployeeFamilyDetail(intFamilyID: number) {
    return requestApi<null>({
      strPath: buildApiPath(MasterApiResource.Family, intFamilyID),
      strMethod: ApiRequestMethod.Delete,
      strMenuAction: MasterMenuAction.EmployeeFamilyDelete
    });
  },
  getSalaryComponents() {
    return requestApi<SalaryComponentApiRecord[]>({
      strPath: MasterApiResource.SalaryComponents,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.SalaryComponentList
    });
  },

  // Addressed by record_uuid. The server's lookup schema still accepts a legacy numeric id, so a
  // numeric string is forwarded as intID for any caller that has not migrated.
  getSalaryComponent(strRecordUUID: string) {
    const intLegacyID = Number(strRecordUUID);
    const objBody = Number.isInteger(intLegacyID) && intLegacyID > 0 ? { intID: intLegacyID } : { strRecordUUID };
    return requestApi<SalaryComponentApiRecord>({
      strPath: buildApiPath(MasterApiResource.SalaryComponents, MasterApiRouteSegment.Detail),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.SalaryComponentGet
    });
  },

  getSalaryComponentFormOptions(intLanguageID?: number | null) {
    const intResolvedLanguageID = intLanguageID ?? authHelpers.getLanguageID();
    return requestApi<SalaryComponentFormOptionsApiRecord>({
      strPath: MasterApiResource.SalaryComponentFormOptions,
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intResolvedLanguageID ? { language_id: intResolvedLanguageID } : undefined,
      strMenuAction: MasterMenuAction.SalaryComponentFormOptions
    });
  },

  createSalaryComponent(objBody: Record<string, unknown>) {
    return requestApi<SalaryComponentApiRecord>({
      strPath: MasterApiResource.SalaryComponents,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.SalaryComponentCreate
    });
  },

  updateSalaryComponent(strRecordUUID: string, objBody: Record<string, unknown>) {
    return requestApi<SalaryComponentApiRecord>({
      strPath: buildApiPath(MasterApiResource.SalaryComponents, strRecordUUID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.SalaryComponentUpdate
    });
  },

  setSalaryComponentStatus(strRecordUUID: string, blnIsActive: boolean) {
    return requestApi<SalaryComponentApiRecord>({
      strPath: buildApiPath(MasterApiResource.SalaryComponents, strRecordUUID, MasterApiRouteSegment.Status),
      strMethod: ApiRequestMethod.Post,
      objBody: { blnIsActive },
      strMenuAction: MasterMenuAction.SalaryComponentStatus
    });
  },

  bulkSalaryComponentStatus(lstIDs: number[], blnIsActive: boolean) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.SalaryComponents, MasterApiRouteSegment.BulkStatus),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs, blnIsActive },
      strMenuAction: MasterMenuAction.SalaryComponentStatus
    });
  },

  deleteSalaryComponent(strRecordUUID: string) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.SalaryComponents, strRecordUUID),
      strMethod: ApiRequestMethod.Delete,
      strMenuAction: MasterMenuAction.SalaryComponentDelete
    });
  },

  bulkSalaryComponentDelete(lstIDs: number[]) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.SalaryComponents, MasterApiRouteSegment.BulkDelete),
      strMethod: ApiRequestMethod.Post,
      objBody: { lstIDs },
      strMenuAction: MasterMenuAction.SalaryComponentDelete
    });
  },

  getPayrollCycles() {
    return requestApi<PayrollCycleApiRecord[]>({
      strPath: MasterApiResource.PayrollCycles,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.PayrollCycleList
    });
  },

  getPayrollCycle(intID: number) {
    return requestApi<PayrollCycleApiRecord>({
      strPath: buildApiPath(MasterApiResource.PayrollCycles, MasterApiRouteSegment.Detail),
      strMethod: ApiRequestMethod.Post,
      objBody: { intID },
      strMenuAction: MasterMenuAction.PayrollCycleGet
    });
  },

  getPayrollCycleFormOptions() {
    return requestApi<PayrollCycleFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.PayrollCycles, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.PayrollCycleFormOptions
    });
  },

  createPayrollCycle(objBody: Record<string, unknown>) {
    return requestApi<PayrollCycleApiRecord>({
      strPath: MasterApiResource.PayrollCycles,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.PayrollCycleCreate
    });
  },

  updatePayrollCycle(intID: number, objBody: Record<string, unknown>) {
    return requestApi<PayrollCycleApiRecord>({
      strPath: buildApiPath(MasterApiResource.PayrollCycles, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.PayrollCycleUpdate
    });
  },

  setPayrollCycleStatus(intID: number, blnIsActive: boolean) {
    return requestApi<PayrollCycleApiRecord>({
      strPath: buildApiPath(MasterApiResource.PayrollCycles, intID, MasterApiRouteSegment.Status),
      strMethod: ApiRequestMethod.Post,
      objBody: { blnIsActive },
      strMenuAction: MasterMenuAction.PayrollCycleStatus
    });
  },

  getPayrollGroups(objFilters?: { strSearchName?: string; strSearchCode?: string; strStatus?: string }) {
    return requestApi<PayrollGroupApiRecord[]>({
      strPath: MasterApiResource.PayrollGroups,
      strMethod: ApiRequestMethod.Get,
      objQueryParams: objFilters,
      strMenuAction: MasterMenuAction.PayrollGroupList
    });
  },

  translatePayrollGroupText(objBody: {
    strText: string;
    intSourceLanguageID?: number | null;
    intTargetLanguageID: number;
  }) {
    return requestApi<{
      strTranslatedText: string;
      intSourceLanguageID: number;
      intTargetLanguageID: number;
    }>({
      strPath: buildApiPath(MasterApiResource.PayrollGroups, MasterApiRouteSegment.Translate),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.PayrollGroupList
    });
  },

  // Accepts the public record_uuid or the legacy internal id; the endpoint resolves either.
  getPayrollGroup(objID: string | number) {
    return requestApi<PayrollGroupApiRecord>({
      strPath: buildApiPath(MasterApiResource.PayrollGroups, MasterApiRouteSegment.Detail),
      strMethod: ApiRequestMethod.Post,
      objBody: buildRecordLookupBody(objID),
      strMenuAction: MasterMenuAction.PayrollGroupGet
    });
  },

  getPayrollGroupFormOptions() {
    return requestApi<PayrollGroupFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.PayrollGroups, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.PayrollGroupFormOptions
    });
  },

  createPayrollGroup(objBody: Record<string, unknown>) {
    return requestApi<PayrollGroupApiRecord>({
      strPath: MasterApiResource.PayrollGroups,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.PayrollGroupCreate
    });
  },

  updatePayrollGroup(
    intID: string | number, objBody: Record<string, unknown>) {
    return requestApi<PayrollGroupApiRecord>({
      strPath: buildApiPath(MasterApiResource.PayrollGroups, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.PayrollGroupUpdate
    });
  },

  setPayrollGroupStatus(intID: number, blnIsActive: boolean) {
    return requestApi<PayrollGroupApiRecord>({
      strPath: buildApiPath(MasterApiResource.PayrollGroups, intID, MasterApiRouteSegment.Status),
      strMethod: ApiRequestMethod.Post,
      objBody: { blnIsActive },
      strMenuAction: MasterMenuAction.PayrollGroupStatus
    });
  },

  getPayrollRunLogs(objFilters: PayrollRunLogFilters) {
    const objParams = new URLSearchParams();
    if (objFilters.strPayrollMonth) objParams.set("strPayrollMonth", objFilters.strPayrollMonth);
    if (objFilters.strRunStatus) objParams.set("strRunStatus", objFilters.strRunStatus);
    if (objFilters.strSearchText.trim()) objParams.set("strSearchText", objFilters.strSearchText.trim());
    return requestApi<PayrollRunLogRow[]>({
      strPath: buildApiQueryPath(buildApiPath(MasterApiResource.PayrollProcessLogs, "runs"), objParams),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.PayrollProcessLogList
    });
  },

  getPayrollRunLog(strPayrollRunRecordUUID: string) {
    return requestApi<PayrollRunLog>({
      strPath: buildApiPath(MasterApiResource.PayrollProcessLogs, "runs", strPayrollRunRecordUUID),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.PayrollProcessLogList
    });
  },

  getVersionLogs(objFilters?: {
    strSearchName?: string | null;
    strSearchCode?: string | null;
    strStatus?: string | null;
  }) {
    const objParams = new URLSearchParams();
    if (objFilters?.strSearchName) {
      objParams.set("strSearchName", objFilters.strSearchName);
    }
    if (objFilters?.strSearchCode) {
      objParams.set("strSearchCode", objFilters.strSearchCode);
    }
    if (objFilters?.strStatus) {
      objParams.set("strStatus", objFilters.strStatus);
    }
    return requestApi<VersionLogApiRecord[]>({
      strPath: buildApiQueryPath(MasterApiResource.VersionLogs, objParams),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.VersionLogList
    });
  },

  getVersionLog(intID: number) {
    return requestApi<VersionLogApiRecord>({
      strPath: buildApiPath(MasterApiResource.VersionLogs, MasterApiRouteSegment.Detail),
      strMethod: ApiRequestMethod.Post,
      objBody: { intID },
      strMenuAction: MasterMenuAction.VersionLogGet
    });
  },

  createVersionLog(objBody: {
    strVersionCode: string;
    strVersionName: string;
    dtReleaseDate: string | null;
    strReleaseNotes: string | null;
    blnIsActive: boolean;
  }) {
    return requestApi<VersionLogApiRecord>({
      strPath: MasterApiResource.VersionLogs,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.VersionLogCreate
    });
  },

  updateVersionLog(intID: number, objBody: {
    strVersionCode: string;
    strVersionName: string;
    dtReleaseDate: string | null;
    strReleaseNotes: string | null;
    blnIsActive: boolean;
  }) {
    return requestApi<VersionLogApiRecord>({
      strPath: buildApiPath(MasterApiResource.VersionLogs, intID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.VersionLogUpdate
    });
  },

  setVersionLogStatus(intID: number, blnIsActive: boolean) {
    return requestApi<VersionLogApiRecord>({
      strPath: buildApiPath(MasterApiResource.VersionLogs, intID, MasterApiRouteSegment.Status),
      strMethod: ApiRequestMethod.Post,
      objBody: { blnIsActive },
      strMenuAction: MasterMenuAction.VersionLogStatus
    });
  },

  getTaxRegimes(intLanguageID?: number | null) {
    return requestApi<TaxRegimeApiRecord[]>({
      strPath: MasterApiResource.TaxRegimes,
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intLanguageID ? { language_id: intLanguageID } : undefined,
      strMenuAction: MasterMenuAction.TaxRegimeList
    });
  },

  getTaxRegime(strRecordUUID: string, intLanguageID?: number | null) {
    return requestApi<TaxRegimeApiRecord>({
      strPath: buildApiPath(MasterApiResource.TaxRegimes, MasterApiRouteSegment.Detail),
      strMethod: ApiRequestMethod.Post,
      objBody: buildTaxRegimeLookupBody(strRecordUUID, { intLanguageID: intLanguageID ?? undefined }),
      strMenuAction: MasterMenuAction.TaxRegimeGet
    });
  },

  getTaxRegimeFormOptions(intLanguageID?: number | null) {
    return requestApi<TaxRegimeFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.TaxRegimes, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intLanguageID ? { language_id: intLanguageID } : undefined,
      strMenuAction: MasterMenuAction.TaxRegimeFormOptions
    });
  },

  createTaxRegime(objBody: Record<string, unknown>) {
    return requestApi<TaxRegimeApiRecord>({
      strPath: MasterApiResource.TaxRegimes,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.TaxRegimeCreate
    });
  },

  updateTaxRegime(strRecordUUID: string, objBody: Record<string, unknown>) {
    return requestApi<TaxRegimeApiRecord>({
      strPath: buildApiPath(MasterApiResource.TaxRegimes, strRecordUUID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.TaxRegimeUpdate
    });
  },

  setTaxRegimeStatus(strRecordUUID: string, blnIsActive: boolean) {
    return requestApi<TaxRegimeApiRecord>({
      strPath: buildApiPath(MasterApiResource.TaxRegimes, strRecordUUID, MasterApiRouteSegment.Status),
      strMethod: ApiRequestMethod.Post,
      objBody: { blnIsActive },
      strMenuAction: MasterMenuAction.TaxRegimeStatus
    });
  },

  getTaxSlabs(strRecordUUID: string) {
    return requestApi<TaxSlabSetApiRecord>({
      strPath: buildApiPath(
        MasterApiResource.TaxRegimes,
        MasterApiRouteSegment.Slabs,
        MasterApiRouteSegment.Detail
      ),
      strMethod: ApiRequestMethod.Post,
      objBody: buildTaxRegimeLookupBody(strRecordUUID),
      strMenuAction: MasterMenuAction.TaxSlabList
    });
  },

  saveTaxSlabs(strRecordUUID: string, objBody: Record<string, unknown>) {
    return requestApi<TaxSlabSetApiRecord>({
      strPath: buildApiPath(MasterApiResource.TaxRegimes, strRecordUUID, MasterApiRouteSegment.Slabs),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.TaxSlabSave
    });
  },

  getTaxStandardDeductionRules(strRecordUUID: string) {
    return requestApi<TaxRuleSetApiRecord<TaxStandardDeductionRuleApiRecord>>({
      strPath: buildApiPath(MasterApiResource.TaxRegimes, "standard-deductions", MasterApiRouteSegment.Detail),
      strMethod: ApiRequestMethod.Post,
      objBody: buildTaxRegimeLookupBody(strRecordUUID),
      strMenuAction: MasterMenuAction.TaxRegimeGet
    });
  },

  saveTaxStandardDeductionRules(strRecordUUID: string, objBody: Record<string, unknown>) {
    return requestApi<TaxRuleSetApiRecord<TaxStandardDeductionRuleApiRecord>>({
      strPath: buildApiPath(MasterApiResource.TaxRegimes, strRecordUUID, "standard-deductions"),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.TaxRegimeUpdate
    });
  },

  getTaxRebateRules(strRecordUUID: string) {
    return requestApi<TaxRuleSetApiRecord<TaxRebateRuleApiRecord>>({
      strPath: buildApiPath(MasterApiResource.TaxRegimes, "rebates", MasterApiRouteSegment.Detail),
      strMethod: ApiRequestMethod.Post,
      objBody: buildTaxRegimeLookupBody(strRecordUUID),
      strMenuAction: MasterMenuAction.TaxRegimeGet
    });
  },

  saveTaxRebateRules(strRecordUUID: string, objBody: Record<string, unknown>) {
    return requestApi<TaxRuleSetApiRecord<TaxRebateRuleApiRecord>>({
      strPath: buildApiPath(MasterApiResource.TaxRegimes, strRecordUUID, "rebates"),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.TaxRegimeUpdate
    });
  },

  getTaxSurchargeSlabs(strRecordUUID: string) {
    return requestApi<TaxRuleSetApiRecord<TaxSurchargeSlabApiRecord>>({
      strPath: buildApiPath(MasterApiResource.TaxRegimes, "surcharges", MasterApiRouteSegment.Detail),
      strMethod: ApiRequestMethod.Post,
      objBody: buildTaxRegimeLookupBody(strRecordUUID),
      strMenuAction: MasterMenuAction.TaxRegimeGet
    });
  },

  saveTaxSurchargeSlabs(strRecordUUID: string, objBody: Record<string, unknown>) {
    return requestApi<TaxRuleSetApiRecord<TaxSurchargeSlabApiRecord>>({
      strPath: buildApiPath(MasterApiResource.TaxRegimes, strRecordUUID, "surcharges"),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.TaxRegimeUpdate
    });
  },

  getTaxCessRules(strRecordUUID: string) {
    return requestApi<TaxRuleSetApiRecord<TaxCessRuleApiRecord>>({
      strPath: buildApiPath(MasterApiResource.TaxRegimes, "cess", MasterApiRouteSegment.Detail),
      strMethod: ApiRequestMethod.Post,
      objBody: buildTaxRegimeLookupBody(strRecordUUID),
      strMenuAction: MasterMenuAction.TaxRegimeGet
    });
  },

  saveTaxCessRules(strRecordUUID: string, objBody: Record<string, unknown>) {
    return requestApi<TaxRuleSetApiRecord<TaxCessRuleApiRecord>>({
      strPath: buildApiPath(MasterApiResource.TaxRegimes, strRecordUUID, "cess"),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.TaxRegimeUpdate
    });
  },

  getSalaryStructures() {
    return requestApi<SalaryStructureApiRecord[]>({
      strPath: MasterApiResource.SalaryStructures,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.SalaryStructureList
    });
  },

  // Addressed by record_uuid. The server's lookup schema still accepts a legacy numeric id, so a
  // numeric string is forwarded as intID for any caller that has not migrated.
  getSalaryStructure(strRecordUUID: string) {
    const intLegacyID = Number(strRecordUUID);
    const objBody = Number.isInteger(intLegacyID) && intLegacyID > 0 ? { intID: intLegacyID } : { strRecordUUID };
    return requestApi<SalaryStructureApiRecord>({
      strPath: buildApiPath(MasterApiResource.SalaryStructures, MasterApiRouteSegment.Detail),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.SalaryStructureGet
    });
  },

  getSalaryStructureFormOptions(intLanguageID?: number | null) {
    return requestApi<SalaryStructureFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.SalaryStructures, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      objQueryParams: intLanguageID ? { language_id: intLanguageID } : undefined,
      strMenuAction: MasterMenuAction.SalaryStructureFormOptions
    });
  },

  getFlexiComponentEligibility() {
    return requestApi<FlexiComponentEligibilityApiRecord[]>({
      strPath: MasterApiResource.FlexiComponentEligibility,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.FlexiComponentEligibilityList
    });
  },

  saveFlexiComponentEligibility(objBody: Record<string, unknown>) {
    return requestApi<FlexiComponentEligibilityApiRecord[]>({
      strPath: MasterApiResource.FlexiComponentEligibility,
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.FlexiComponentEligibilitySave
    });
  },

  createSalaryStructure(objBody: Record<string, unknown>) {
    return requestApi<SalaryStructureApiRecord>({
      strPath: MasterApiResource.SalaryStructures,
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.SalaryStructureCreate
    });
  },

  updateSalaryStructure(strRecordUUID: string, objBody: Record<string, unknown>) {
    return requestApi<SalaryStructureApiRecord>({
      strPath: buildApiPath(MasterApiResource.SalaryStructures, strRecordUUID),
      strMethod: ApiRequestMethod.Put,
      objBody,
      strMenuAction: MasterMenuAction.SalaryStructureUpdate
    });
  },

  cloneSalaryStructure(strRecordUUID: string, objBody: Record<string, unknown>) {
    return requestApi<SalaryStructureApiRecord>({
      strPath: buildApiPath(MasterApiResource.SalaryStructures, strRecordUUID, MasterApiRouteSegment.Clone),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.SalaryStructureClone
    });
  },

  setSalaryStructureStatus(strRecordUUID: string, blnIsActive: boolean) {
    return requestApi<SalaryStructureApiRecord>({
      strPath: buildApiPath(MasterApiResource.SalaryStructures, strRecordUUID, MasterApiRouteSegment.Status),
      strMethod: ApiRequestMethod.Post,
      objBody: { blnIsActive },
      strMenuAction: MasterMenuAction.SalaryStructureStatus
    });
  },

  deleteSalaryStructure(strRecordUUID: string) {
    return requestApi<{ blnSuccess: boolean }>({
      strPath: buildApiPath(MasterApiResource.SalaryStructures, strRecordUUID),
      strMethod: ApiRequestMethod.Delete,
      strMenuAction: MasterMenuAction.SalaryStructureDelete
    });
  },

  getEmployeeSalaries() {
    return requestApi<EmployeeSalaryListApiRecord[]>({
      strPath: MasterApiResource.EmployeeSalary,
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.EmployeeSalaryList
    });
  },

  getEmployeeSalaryListFilterOptions() {
    return requestApi<EmployeeSalaryListFilterOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.EmployeeSalary, "filter-options"),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.EmployeeSalaryList
    });
  },

  getEmployeeSalaryFormOptions() {
    return requestApi<EmployeeSalaryFormOptionsApiRecord>({
      strPath: buildApiPath(MasterApiResource.EmployeeSalary, MasterApiRouteSegment.FormOptions),
      strMethod: ApiRequestMethod.Get,
      strMenuAction: MasterMenuAction.EmployeeSalaryFormOptions
    });
  },

  getEmployeeSalaryDetail(intEmployeeID: string | number) {
    return requestApi<EmployeeSalaryDetailApiRecord>({
      strPath: buildApiPath(MasterApiResource.EmployeeSalary, MasterApiRouteSegment.Detail),
      strMethod: ApiRequestMethod.Post,
      objBody: buildRecordLookupBody(intEmployeeID),
      strMenuAction: MasterMenuAction.EmployeeSalaryView
    });
  },

  getEmployeeSalarySummary(intEmployeeID: string | number) {
    return requestApi<EmployeeSalarySummaryApiRecord>({
      strPath: buildApiPath(
        MasterApiResource.EmployeeSalary,
        MasterApiRouteSegment.Summary,
        MasterApiRouteSegment.Detail
      ),
      strMethod: ApiRequestMethod.Post,
      objBody: buildRecordLookupBody(intEmployeeID),
      strMenuAction: MasterMenuAction.EmployeeSalarySummary
    });
  },

  previewEmployeeSalaryRevision(intEmployeeID: string | number, objBody: Record<string, unknown>) {
    return requestApi<EmployeeSalaryRevisionPreviewApiRecord>({
      strPath: buildApiPath(MasterApiResource.EmployeeSalary, intEmployeeID, MasterApiRouteSegment.Revisions, "preview"),
      strMethod: ApiRequestMethod.Post,
      objBody,
      strMenuAction: MasterMenuAction.EmployeeSalaryView
    });
  },

    createEmployeeSalaryRevision(intEmployeeID: string | number, objBody: Record<string, unknown>) {
      return requestApi<EmployeeSalaryDetailApiRecord>({
        strPath: buildApiPath(MasterApiResource.EmployeeSalary, intEmployeeID, MasterApiRouteSegment.Revisions),
        strMethod: ApiRequestMethod.Post,
        objBody,
        strMenuAction: MasterMenuAction.EmployeeSalarySave
      });
    },

    unassignEmployeeSalary(intEmployeeID: string | number) {
      return requestApi<EmployeeSalaryDetailApiRecord>({
        strPath: buildApiPath(MasterApiResource.EmployeeSalary, intEmployeeID, MasterApiRouteSegment.Unassign),
        strMethod: ApiRequestMethod.Post,
        strMenuAction: MasterMenuAction.EmployeeSalarySave
      });
    }
  };
