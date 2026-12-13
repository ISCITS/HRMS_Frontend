"use client";

import { Fragment } from "react";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";

import styles from "@/features/payroll/components/PayrollScreen.module.css";
import type { PayrollJobResult } from "@/features/payroll/utils/payrollJobResult";

const dicTone = {
  success: { strColor: "#15803d", objIcon: <CheckCircleOutlineRoundedIcon sx={{ color: "#15803d" }} /> },
  warning: { strColor: "#b45309", objIcon: <WarningAmberRoundedIcon sx={{ color: "#b45309" }} /> },
  error: { strColor: "#dc2626", objIcon: <ErrorOutlineRoundedIcon sx={{ color: "#dc2626" }} /> },
} as const;

type Props = {
  objResult: PayrollJobResult | null;
  onClose: () => void;
  onConfirm?: () => void;
};

export default function PayrollJobResultDialog({ objResult, onClose, onConfirm = onClose }: Props) {
  const objTone = dicTone[objResult?.strSeverity ?? "success"];
  const objSuccess = objResult?.objSuccess;
  const strDismiss = objResult?.objActionLabels ? objResult.objActionLabels.strDismiss : "Cancel";
  return (
    <Dialog open={Boolean(objResult)} onClose={onClose} maxWidth="sm" fullWidth controlId="payroll.run-detail.job-result.dialog">
      <DialogTitle sx={{ alignItems: "center", color: objTone.strColor, display: "flex", gap: 1 }}>
        {objTone.objIcon}
        {objResult?.strTitle}
      </DialogTitle>
      <DialogContent>
        {objResult && objSuccess ? (
          <>
            <Typography sx={{ color: "#334155" }}>
              {objResult.strMessage.split("{employeeCount}").map((strPart, intIndex) => (
                <Fragment key={intIndex}>
                  {intIndex > 0 && <strong>{objSuccess.strEmployeeCount}</strong>}
                  {strPart}
                </Fragment>
              ))}
            </Typography>
            <Typography sx={{ color: "#334155", mt: 2 }}>{objSuccess.strReviewMessage}</Typography>
          </>
        ) : (
          <Typography sx={{ color: "#334155", whiteSpace: "pre-line" }}>{objResult?.strMessage}</Typography>
        )}
        {objResult && objResult.lstDetails.length > 0 ? (
          <Box
            component="ul"
            sx={{ border: "1px solid #fecaca", borderRadius: "8px", background: "#fef2f2", color: "#7f1d1d", fontSize: "0.85rem", maxHeight: 260, mb: 0, mt: 1.5, overflowY: "auto", pl: 3, pr: 1.5, py: 1 }}
            data-controlid="payroll.run-detail.job-result.errors"
          >
            {objResult.lstDetails.map((strDetail, intIndex) => (
              <li key={intIndex}>{strDetail}</li>
            ))}
            {objResult.intMoreCount > 0 ? <li>{`... and ${objResult.intMoreCount} more.`}</li> : null}
          </Box>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        {!objSuccess && strDismiss && (
          <Button className={styles.secondaryButton} onClick={onClose} controlId="payroll.run-detail.job-result.cancel.button">
            {strDismiss}
          </Button>
        )}
        <Button className={styles.primaryButton} onClick={onConfirm} controlId="payroll.run-detail.job-result.ok.button">
          {objSuccess?.strReviewButton ?? objResult?.objActionLabels?.strConfirm ?? "OK"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
