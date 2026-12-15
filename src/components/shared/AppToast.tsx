"use client";

import { Alert } from "@mui/material";
import Snackbar from "@/components/shared/AppSnackbar";
import type { AlertColor } from "@mui/material";

/**
 * Standard app notification (save / update / delete / info).
 *
 * Shows in the top header line, right side next to the avatar: the position and
 * compact size come from the MuiSnackbar defaults in src/lib/theme.ts, so every
 * toast in the app lines up in the same place. Use this instead of an inline
 * success <Alert> on the page. Keep inline Alerts only for form validation
 * errors, load errors and messages that live inside a dialog.
 */
type AppToastProps = {
  strMessage: string | null | undefined;
  onClose: () => void;
  strSeverity?: AlertColor;
  intAutoHideMs?: number | null;
  blnOpen?: boolean;
  strControlId?: string;
};

export function AppToast({
  strMessage,
  onClose,
  strSeverity = "success",
  intAutoHideMs = 3500,
  blnOpen,
  strControlId
}: AppToastProps) {
  const blnIsOpen = blnOpen ?? Boolean(strMessage);

  return (
    <Snackbar
      open={blnIsOpen}
      autoHideDuration={intAutoHideMs}
      onClose={(_objEvent, strReason) => {
        if (strReason === "clickaway") {
          return;
        }
        onClose();
      }}
      data-control-id={strControlId}
    >
      <Alert variant="filled" severity={strSeverity} onClose={onClose} className="app-master-toast-alert">
        {strMessage}
      </Alert>
    </Snackbar>
  );
}

export default AppToast;
