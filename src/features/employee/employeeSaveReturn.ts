import { authHelpers } from "@/lib/auth";

let objSavedEmployee: {
  intEmployeeID: number;
  strMessage: string;
  strSessionToken: string;
  intCompanyID: ReturnType<typeof authHelpers.getCompanyID>;
} | null = null;

export function rememberSavedEmployee(intEmployeeID: number, strMessage: string) {
  objSavedEmployee = {
    intEmployeeID,
    strMessage,
    strSessionToken: authHelpers.getAccessToken(),
    intCompanyID: authHelpers.getCompanyID(),
  };
}

export function takeSavedEmployee() {
  const objSaved = objSavedEmployee;
  objSavedEmployee = null;
  if (objSaved?.strSessionToken === authHelpers.getAccessToken() &&
      objSaved.intCompanyID === authHelpers.getCompanyID()) {
    return objSaved;
  }
  return null;
}
