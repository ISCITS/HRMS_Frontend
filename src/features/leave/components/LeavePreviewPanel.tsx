"use client";

import { Box, Chip, Divider, Grid, LinearProgress, Paper, Stack, Typography } from "@mui/material";

import { formatLeaveDate, type LeavePreviewDto } from "@/features/leave/types";

type LabelFunction = (strKey: string, strFallback?: string) => string;

const fnDefaultLabel: LabelFunction = (_strKey, strFallback) => strFallback ?? "";

type Props = {
  objPreview: LeavePreviewDto | null;
  blnLoading: boolean;
  blnHourUnit: boolean;
  fnLabel?: LabelFunction;
};

/** Live Preview of a leave request (requested / chargeable / balance before-after + date-wise
 * explanation). Shared by the employee's ESS Apply Leave and HR's Apply Leave on behalf popup. */
export default function LeavePreviewPanel({ objPreview, blnLoading, blnHourUnit, fnLabel = fnDefaultLabel }: Props) {
  // An hour type's entitlement counts short leaves, not hours, so the charge is labelled as leaves.
  // The duration of this one is shown as Total Hours on the form beside the times.
  const blnHours = blnHourUnit || objPreview?.blnHourBased === true;
  const strChargeableLabel = blnHours ? fnLabel("chargeable_leaves", "Chargeable (Leaves)") : fnLabel("chargeable_quantity", "Chargeable");
  const strRequestedLabel = blnHours ? fnLabel("requested_dates", "Requested (Dates)") : fnLabel("requested_quantity", "Requested");
  const lstTiles: [string, string | number][] = objPreview
    ? [
        [strRequestedLabel, objPreview.lstDateBreakdown.length],
        [strChargeableLabel, objPreview.decCalculatedDays],
        [fnLabel("balance_before", "Balance Before"), objPreview.decAvailableBefore ?? "-"],
        [fnLabel("balance_after", "Balance After"), objPreview.decAvailableAfter ?? "-"],
      ]
    : [];
  return (
    <Paper data-control-id="leave.apply.live-preview.panel" sx={{ p: 2, borderRadius: "16px", border: "1px solid #cbd5e1", position: { md: "sticky" }, top: { md: 16 } }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography component="h3" sx={{ fontWeight: 800 }}>{fnLabel("live_preview", "Live Preview")}</Typography>
        {blnLoading ? <Chip size="small" label={fnLabel("calculating", "Calculating...")} color="info" /> : null}
      </Stack>
      {blnLoading ? <LinearProgress sx={{ mt: 1 }} /> : null}
      {!objPreview ? (
        <Typography sx={{ color: "#64748b", fontSize: ".82rem", mt: 2 }}>{fnLabel("preview_hint", "Select a Leave Type and dates to calculate the request.")}</Typography>
      ) : (
        <>
          <Grid container spacing={1} sx={{ mt: 1 }}>
            {lstTiles.map(([strLabel, objValue]) => (
              <Grid item xs={6} key={strLabel}>
                <Box sx={{ p: 1.25, borderRadius: "12px", bgcolor: "#f8fafc" }}>
                  <Typography sx={{ fontSize: ".68rem", color: "#64748b", fontWeight: 700 }}>{strLabel}</Typography>
                  <Typography sx={{ fontSize: "1.25rem", fontWeight: 800 }}>{objValue}</Typography>
                </Box>
              </Grid>
            ))}
          </Grid>
          <Divider sx={{ my: 1.5 }} />
          <Typography sx={{ fontWeight: 800, fontSize: ".82rem", mb: 0.75 }}>{fnLabel("date_explanation", "Date-wise Explanation")}</Typography>
          <Stack spacing={0.5} sx={{ maxHeight: 300, overflowY: "auto" }}>
            {objPreview.lstDateBreakdown.map((objDay) => (
              <Stack key={objDay.dtDate} direction="row" justifyContent="space-between" spacing={1} sx={{ p: 0.75, borderRadius: "8px", bgcolor: objDay.blnCounted ? "#f0fdf4" : "#f8fafc" }}>
                <Box>
                  <Typography sx={{ fontSize: ".76rem", fontWeight: 700 }}>{formatLeaveDate(objDay.dtDate)}</Typography>
                  <Typography sx={{ fontSize: ".68rem", color: "#64748b", textTransform: "capitalize" }}>{objDay.strHolidayName || objDay.strCalculationReason.replaceAll("_", " ")}</Typography>
                </Box>
                <Chip size="small" label={objDay.decDays} color={objDay.blnCounted ? "success" : "default"} />
              </Stack>
            ))}
          </Stack>
        </>
      )}
    </Paper>
  );
}
