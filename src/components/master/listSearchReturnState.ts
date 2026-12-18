import { authHelpers } from "@/lib/auth";

// Preserve a list snapshot for one same-tab return from an editor.
export function createListSearchReturnState<T>() {
  let objSavedSearch: { strSessionToken: string; intCompanyID: ReturnType<typeof authHelpers.getCompanyID>; value: T } | null = null;

  return {
    save(value: T) {
      objSavedSearch = {
        strSessionToken: authHelpers.getAccessToken(),
        intCompanyID: authHelpers.getCompanyID(),
        value,
      };
    },
    take() {
      const objSnapshot = objSavedSearch;
      objSavedSearch = null;
      if (objSnapshot?.strSessionToken === authHelpers.getAccessToken() &&
          objSnapshot.intCompanyID === authHelpers.getCompanyID()) {
        return objSnapshot.value;
      }
      return null;
    },
  };
}
