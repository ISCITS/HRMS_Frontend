"use client";

import LockRoundedIcon from "@mui/icons-material/LockRounded";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import { Box, Breadcrumbs, Paper, Stack, Typography } from "@mui/material";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import BlockingLoader from "@/components/shared/BlockingLoader";
import ChangePasswordForm from "@/features/change-password/components/ChangePasswordForm";
import { useActionRights } from "@/features/security/hooks/useActionRights";
import { authHelpers } from "@/lib/auth";
import { authApiService } from "@/services/auth/AuthApiService";

export default function ChangePasswordPage() {
  const { blnLoading: blnRightsLoading, hasRight } = useActionRights();
  const objSearchParams = useSearchParams();
  const blnFirstLogin = objSearchParams.get("firstLogin") === "1";
  // Avatar menu / profile page open this with ?self=1: own password only.
  const blnSelfOnly = blnFirstLogin || objSearchParams.get("self") === "1";
  // Active portal (HRMS / ESS). In ESS the user always changes only their own password, whatever
  // rights their group has; the admin reset applies only to the HR side menu.
  const [strActivePortal, setStrActivePortal] = useState<string | null>(blnSelfOnly ? "" : null);
  useEffect(() => {
    if (blnSelfOnly) return;
    let blnMounted = true;
    authApiService.getCurrentUser(authHelpers.getLanguageID())
      .then((objResult) => { if (blnMounted) setStrActivePortal(String(objResult.Data?.strActiveContext ?? "").trim().toUpperCase()); })
      .catch(() => { if (blnMounted) setStrActivePortal("ESS"); });
    return () => { blnMounted = false; };
  }, [blnSelfOnly]);
  const [blnEmployeeOptionsReady, setBlnEmployeeOptionsReady] = useState(false);
  const handleEmployeeOptionsLoaded = useCallback(() => {
    setBlnEmployeeOptionsReady(true);
  }, []);

  if (blnRightsLoading || strActivePortal === null) {
    return <BlockingLoader blnOpen strLabel="Loading..." />;
  }

  // Admin reset (pick an employee) only from the HR side menu with the right. First login, the
  // avatar menu, the profile page and every ESS entry change the user's own password only.
  const blnAdminResetMode = !blnSelfOnly && strActivePortal !== "ESS" && hasRight("ADMIN_CHANGE_PASSWORD", "RESET_EMPLOYEE_PASSWORD");
  const blnLoadingEmployeeOptions = blnAdminResetMode && !blnEmployeeOptionsReady;

  return (
    <Box sx={{ width: "100%", minHeight: "100%" }}>
      <BlockingLoader blnOpen={blnLoadingEmployeeOptions} strLabel="Loading users..." />
      <Stack
        sx={{
          width: "100%",
          minHeight: "100%",
          py: 0,
          boxSizing: "border-box",
          justifyContent: "flex-start",
          visibility: blnLoadingEmployeeOptions ? "hidden" : "visible"
        }}
      >
      <Breadcrumbs aria-label="breadcrumb" className="app-breadcrumbs app-breadcrumbs-master" separator={<NavigateNextRoundedIcon className="app-breadcrumb-separator-icon" />}>
        <Typography className="app-breadcrumb-label">
          Administration
        </Typography>
        <Typography component="h1" aria-current="page" className="app-breadcrumb-heading">
          Change Password
        </Typography>
      </Breadcrumbs>
      <Paper
        elevation={0}
        sx={{
          width: "min(750px, 100%)",
          mx: "auto",
          mt: 1.5,
          p: { xs: 2, sm: 2.5 },
          border: "1px solid #e5e7eb",
          borderRadius: "8px",
          backgroundColor: "#ffffff",
          boxShadow: "0 24px 60px rgba(15, 23, 42, 0.10)"
        }}
      >
        <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 3.5 }}>
          <Stack
            alignItems="center"
            justifyContent="center"
            sx={{
              width: 52,
              height: 52,
              flexShrink: 0,
              borderRadius: "50%",
              color: "var(--app-primary-color)",
              backgroundColor: "var(--app-primary-soft)"
            }}
          >
            <LockRoundedIcon sx={{ fontSize: 28 }} />
          </Stack>
          <Stack spacing={0.5}>
            <Typography sx={{ color: "#0f172a", fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.2 }}>
              Change Password
            </Typography>
            <Typography sx={{ color: "#64748b", fontSize: "0.95rem", fontWeight: 500 }}>
              {blnFirstLogin
                ? "This is your first login. Please set a new password to continue."
                : "Update your account password to keep your account secure."}
            </Typography>
          </Stack>
        </Stack>
        <ChangePasswordForm
          blnAdminResetMode={blnAdminResetMode}
          blnFirstLogin={blnFirstLogin}
          fnOnEmployeeOptionsLoaded={handleEmployeeOptionsLoaded}
        />
      </Paper>
      </Stack>
    </Box>
  );
}
