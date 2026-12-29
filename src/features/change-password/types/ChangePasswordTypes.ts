export type ChangePasswordFormValues = {
  strCurrentPassword: string;
  strNewPassword: string;
  strConfirmPassword: string;
};

// One per active user (admin reset picker). Users with no linked employee carry their login
// name / login ID in strEmployeeName / strEmployeeCode and intEmployeeID null.
export type PasswordResetEmployeeOption = {
  intUserID: number;
  intEmployeeID: number | null;
  strEmployeeCode: string;
  strEmployeeName: string;
  strEmailAddress?: string | null;
  blnIsCurrentUser?: boolean;
};
