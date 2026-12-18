"use client";

import { Portal, Snackbar } from "@mui/material";
import type { SnackbarProps } from "@mui/material";

/**
 * MUI Snackbar rendered at document.body.
 *
 * A plain Snackbar is position: fixed, but it still lives inside whatever stacking context its
 * parent creates. A toast rendered inside a sticky page header (z-index 10) or a card with a
 * transform therefore slid underneath the app header bar. Portalling it to the body lets the
 * theme's z-index (zIndex.snackbar, above menus and the header) always win, so every
 * notification shows on top in the header line, next to the avatar.
 *
 * Use this (or AppToast) instead of importing Snackbar from @mui/material.
 */
export default function AppSnackbar(objProps: SnackbarProps) {
  return (
    <Portal>
      <Snackbar {...objProps} />
    </Portal>
  );
}
