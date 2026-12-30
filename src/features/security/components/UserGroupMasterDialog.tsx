"use client";

import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import {
  Alert,
  Box,
  IconButton,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography
} from "@mui/material";
import { type HTMLAttributes, useEffect, useMemo, useState } from "react";
import { DottedLoader } from "@/components/shared/BlockingLoader";

import CommonMasterDialog from "@/Common/components/CommonMasterDialog";
import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import { toNameCase } from "@/Common/utils/textCase";
import ActiveStatusSwitch from "@/components/master/ActiveStatusSwitch";
import styles from "@/components/master/MasterScreen.module.css";
import { useModuleLabels } from "@/features/labels/hooks/useModuleLabels";
import UserGroupRightsEditor, { clearMenuTreeRights, serializeRights } from "@/features/security/components/UserGroupRightsEditor";
import { authHelpers } from "@/lib/auth";
import type { SecurityMenuNode, UserGroupAuthorizationMetadata, UserGroupFormPayload, UserGroupRecord, UserGroupRightSaveItem } from "@/models/SecurityModels";
import { securityApiService } from "@/features/security/services/securityApiService";

type FormMode = "add" | "edit" | "view";

type UserGroupMasterDialogProps = {
  blnOpen: boolean;
  strMode: FormMode;
  intUserGroupID: number | null;
  objForm: UserGroupFormPayload;
  blnSaving: boolean;
  strSaveError: string;
  dicFieldErrors: Partial<Record<"strGroupCode" | "strGroupName", string>>;
  onClose: () => void;
  onChange: (objNextForm: UserGroupFormPayload) => void;
  onSave: (lstRights: UserGroupRightSaveItem[]) => void;
};

const dicUserGroupDialogTabsSx = {
  minHeight: 40,
  mb: 0.5,
  borderBottom: "1px solid #e2e8f0",
  "& .MuiTabs-scroller": {
    overflowY: "visible",
  },
  "& .MuiTabs-flexContainer": {
    gap: 0.25,
  },
  "& .MuiTabs-indicator": {
    height: 3,
    borderRadius: "999px 999px 0 0",
    bgcolor: "transparent",
    transition: "left 260ms cubic-bezier(0.4, 0, 0.2, 1), width 260ms cubic-bezier(0.4, 0, 0.2, 1)",
  },
  "& .MuiTab-root": {
    position: "relative",
    minHeight: 40,
    px: 1.75,
    py: 0,
    mx: 0.25,
    borderRadius: "8px 8px 0 0",
    overflow: "hidden",
    color: "#475569",
    fontSize: 13,
    fontWeight: 600,
    letterSpacing: 0,
    textTransform: "none",
    transition: "color 180ms ease, background-color 180ms ease, box-shadow 180ms ease",
    "& .app-user-group-tab-label": {
      position: "relative",
      display: "flex",
      alignItems: "center",
      height: "100%",
    },
    "& .app-user-group-tab-label::after": {
      content: '""',
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      height: 3,
      borderRadius: "999px 999px 0 0",
      bgcolor: "#5b8fba",
      opacity: 0,
      transition: "left 260ms cubic-bezier(0.4, 0, 0.2, 1), right 260ms cubic-bezier(0.4, 0, 0.2, 1), opacity 190ms ease, background-color 180ms ease",
    },
    "&:hover": {
      color: "#215f91",
      bgcolor: "#f3f4f6",
      boxShadow: "inset 0 -1px 0 #d1d5db",
    },
    "&.Mui-selected": {
      color: "#123f63",
      bgcolor: "transparent",
      fontWeight: 800,
      "& .app-user-group-tab-label::after": {
        opacity: 1,
      },
    },
    "&.Mui-selected:hover": {
      color: "#0f3554",
      bgcolor: "#f3f4f6",
      boxShadow: "inset 0 -1px 0 #d1d5db",
      "& .app-user-group-tab-label::after": {
        opacity: 1,
        left: -14,
        right: -14,
      },
    },
    "&.Mui-focusVisible": {
      bgcolor: "#f3f4f6",
      outline: "2px solid #d1d5db",
      outlineOffset: -2,
    },
    "&.Mui-selected.Mui-focusVisible": {
      bgcolor: "transparent",
      outlineColor: "#8fb9d8",
    },
  },
} as const;

const dicUserGroupSummarySx = {
  display: "grid",
  gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" },
  alignItems: "center",
  bgcolor: "#eef7ff",
  borderRadius: "8px",
  border: "1px solid #d8eafa",
  overflow: "hidden",
  minHeight: 100,
  flexShrink: 0,
} as const;

export default function UserGroupMasterDialog({
  blnOpen,
  strMode,
  intUserGroupID,
  objForm,
  blnSaving,
  strSaveError,
  dicFieldErrors,
  onClose,
  onChange,
  onSave,
}: UserGroupMasterDialogProps) {
  const { t } = useModuleLabels("user_group");
  const blnReadOnly = strMode === "view";
  const intCurrentCompanyID = authHelpers.getCompanyID();
  const [intActiveTab, setIntActiveTab] = useState(0);
  const [intSaveAttempt, setIntSaveAttempt] = useState(0);

  useEffect(() => {
    if (!intSaveAttempt || (!dicFieldErrors.strGroupCode && !dicFieldErrors.strGroupName)) return;
    setIntActiveTab(0);
  }, [dicFieldErrors, intSaveAttempt]);
  const [objMetadata, setObjMetadata] = useState<UserGroupAuthorizationMetadata | null>(null);
  const [blnMetadataLoading, setBlnMetadataLoading] = useState(false);
  const [lstRightsNodes, setLstRightsNodes] = useState<SecurityMenuNode[]>([]);
  const [blnRightsLoading, setBlnRightsLoading] = useState(false);
  const [intTemplateGroupID, setIntTemplateGroupID] = useState<number | null>(null);
  // Copy Rights From: other groups whose rights can be loaded into this editor (saved only on Save).
  const [lstCopySourceGroups, setLstCopySourceGroups] = useState<UserGroupRecord[]>([]);
  const [intCopySourceGroupID, setIntCopySourceGroupID] = useState<number | "">("");
  const [strCopyMessage, setStrCopyMessage] = useState("");

  useEffect(() => {
    setIntCopySourceGroupID("");
    setStrCopyMessage("");
    if (!blnOpen || blnReadOnly) {
      setLstCopySourceGroups([]);
      return;
    }
    let blnMounted = true;
    securityApiService.listUserGroups()
      .then((objResult) => { if (blnMounted) setLstCopySourceGroups(objResult.Data ?? []); })
      .catch(() => { if (blnMounted) setLstCopySourceGroups([]); });
    return () => { blnMounted = false; };
  }, [blnOpen, blnReadOnly, intUserGroupID]);

  const lstCopySourceOptions = useMemo(() => {
    const strTargetType = objForm.strGroupType === "ESS" ? "ESS" : "HR";
    return lstCopySourceGroups
      .filter((objGroup) => objGroup.intID !== intUserGroupID)
      .filter((objGroup) => (objGroup.strGroupType === "ESS" ? "ESS" : "HR") === strTargetType)
      .map((objGroup) => ({ intID: objGroup.intID, strLabel: objGroup.strGroupName, strCode: objGroup.strGroupCode }));
  }, [intUserGroupID, lstCopySourceGroups, objForm.strGroupType]);

  async function copyRightsFrom(intSourceGroupID: number) {
    setBlnRightsLoading(true);
    setStrCopyMessage("");
    try {
      const objRightsResult = await securityApiService.getUserGroupRights(intSourceGroupID, objForm.strGroupType);
      setLstRightsNodes(objRightsResult.Data);
      const strSourceName = lstCopySourceOptions.find((objOption) => objOption.intID === intSourceGroupID)?.strLabel ?? "";
      setStrCopyMessage(t("copy_rights_done", "Rights copied from {name}. Click Save to apply them to this group.").replace("{name}", strSourceName));
    } catch {
      setStrCopyMessage(t("copy_rights_failed", "Unable to copy rights from the selected user group."));
    } finally {
      setBlnRightsLoading(false);
    }
  }

  useEffect(() => {
    if (!blnOpen) {
      setIntActiveTab(0);
    }
  }, [blnOpen]);

  // Resolves the metadata summary tiles, and (for "add" mode, which has no
  // real group id yet) a template group id used purely to source the active
  // menu/action catalog for the rights tree fetch below.
  useEffect(() => {
    let blnMounted = true;

    async function loadMetadata() {
      if (!blnOpen) {
        setObjMetadata(null);
        setIntTemplateGroupID(null);
        return;
      }

      setBlnMetadataLoading(true);
      try {
        let intTargetGroupID = intUserGroupID;
        if (!intTargetGroupID) {
          const objUserGroups = await securityApiService.listUserGroups();
          intTargetGroupID = objUserGroups.Data[0]?.intID ?? null;
          if (blnMounted) {
            setIntTemplateGroupID(intTargetGroupID);
          }
        }

        if (!intTargetGroupID) {
          if (blnMounted) {
            setObjMetadata(null);
          }
          return;
        }

        try {
          const objMetadataResult = await securityApiService.getUserGroupAuthorizationMetadata(intTargetGroupID);
          if (blnMounted) {
            setObjMetadata(objMetadataResult.Data);
          }
        } catch {
          if (blnMounted) {
            setObjMetadata(null);
          }
        }
      } catch {
        if (blnMounted) {
          setObjMetadata(null);
          setIntTemplateGroupID(null);
        }
      } finally {
        if (blnMounted) {
          setBlnMetadataLoading(false);
        }
      }
    }

    loadMetadata().catch(() => undefined);

    return () => {
      blnMounted = false;
    };
  }, [blnOpen, intUserGroupID]);

  // Reloads the Menu & Action Rights tree whenever the selected Group Type
  // changes, so the menu set shown always matches what's about to be saved
  // rather than whatever type the group was last saved with.
  useEffect(() => {
    let blnMounted = true;

    async function loadRights() {
      if (!blnOpen) {
        setLstRightsNodes([]);
        return;
      }

      const intTargetGroupID = intUserGroupID ?? intTemplateGroupID;
      if (!intTargetGroupID) {
        setLstRightsNodes([]);
        return;
      }

      setBlnRightsLoading(true);
      try {
        const objRightsResult = await securityApiService.getUserGroupRights(intTargetGroupID, objForm.strGroupType);
        if (blnMounted) {
          setLstRightsNodes(intUserGroupID ? objRightsResult.Data : clearMenuTreeRights(objRightsResult.Data));
        }
      } catch {
        if (blnMounted) {
          setLstRightsNodes([]);
        }
      } finally {
        if (blnMounted) {
          setBlnRightsLoading(false);
        }
      }
    }

    loadRights().catch(() => undefined);

    return () => {
      blnMounted = false;
    };
  }, [blnOpen, intUserGroupID, intTemplateGroupID, objForm.strGroupType]);

  useEffect(() => {
    setIntCopySourceGroupID("");
    setStrCopyMessage("");
  }, [objForm.strGroupType]);

  function updateField<TKey extends keyof UserGroupFormPayload>(strKey: TKey, value: UserGroupFormPayload[TKey]) {
    onChange({
      ...objForm,
      [strKey]: value,
    });
  }

  const dicLabels = {
    dialogAddTitle: t("dialog_add_title", "Add User Group"),
    dialogEditTitle: t("dialog_edit_title", "Edit User Group"),
    dialogViewTitle: t("dialog_view_title", "View User Group"),
    tabBasicDetails: t("tab_basic_details", "Basic Details"),
    tabRights: t("tab_rights", "Menu & Action Rights"),
    basicDetailsHelp: t("basic_details_help", "Maintain group identity, scope, and portal type."),
    fieldGroupCode: t("field_group_code", "Group Code"),
    fieldGroupName: t("field_group_name", "Group Name"),
    fieldGroupDescription: t("field_group_description", "Group Description"),
    fieldGroupType: t("field_group_type", "Group Type"),
    groupTypeHR: t("group_type_hr", "HR"),
    groupTypeESS: t("group_type_ess", "ESS (Employee Self Service)"),
    fieldGroupScope: t("field_group_scope", "Group Scope"),
    scopeTenantOption: t("scope_tenant_option", "Tenant-wide"),
    scopeCompanyOption: t("scope_company_option", "Current company only"),
    fieldIsActive: t("field_is_active", "Is Active"),
    ownGroupInactiveWarning: t(
      "own_group_inactive_warning",
      "You cannot update your own last active user group because it would remove your User Group access.",
    ),
    summaryVisibleMenus: t("summary_visible_menus", "Visible Menus"),
    summaryAllowedActions: t("summary_allowed_actions", "Allowed Actions"),
    summaryAssignedUsers: t("summary_assigned_users", "Assigned Users"),
    rightsMetadataEmpty: t("rights_metadata_empty", "Dynamic menu metadata is not available yet. Create at least one user group seed record or refresh the backend data."),
    rightsLoading: t("rights_loading", "Loading menus for the selected group type..."),
    copyRightsFrom: t("copy_rights_from", "Copy Rights From"),
    closeButton: t("close_button", "Close"),
    cancelButton: t("cancel_button", "Cancel"),
    saveButton: t("save_button", "Save User Group"),
    saveChangesButton: t("save_changes_button", "Save Changes"),
  };
  const strOwnGroupInactiveWarning = useMemo(
    () =>
      objMetadata?.strCurrentUserSelfLockoutMessage?.trim() ||
      dicLabels.ownGroupInactiveWarning,
    [dicLabels.ownGroupInactiveWarning, objMetadata?.strCurrentUserSelfLockoutMessage],
  );
  const objSummary = useMemo(() => {
    if (!objMetadata) return null;
    if (strMode !== "add") return objMetadata.objSummary;
    const lstAllowed = serializeRights(lstRightsNodes);
    return {
      ...objMetadata.objSummary,
      intVisibleMenuCount: new Set(lstAllowed.map((objRight) => objRight.intMenuID)).size,
      intAllowedActionCount: lstAllowed.length,
      intAssignedUserCount: 0,
    };
  }, [lstRightsNodes, objMetadata, strMode]);
  const blnProtectCurrentUserGroup =
    strMode === "edit" &&
    objForm.blnIsActive &&
    Boolean(objMetadata?.blnCurrentUserSelfLockoutRisk);

  return (
    <CommonMasterDialog
      blnOpen={blnOpen}
      onClose={onClose}
      onDialogClose={(_, strReason) => { if (strReason !== "backdropClick") onClose(); }}
      strTitle={strMode === "add" ? dicLabels.dialogAddTitle : strMode === "edit" ? dicLabels.dialogEditTitle : dicLabels.dialogViewTitle}
      strSecondaryLabel={blnReadOnly ? dicLabels.closeButton : dicLabels.cancelButton}
      strPrimaryLabel={strMode === "add" ? dicLabels.saveButton : dicLabels.saveChangesButton}
      onPrimaryAction={() => {
        setIntSaveAttempt((intPrevious) => intPrevious + 1);
        onSave(serializeRights(lstRightsNodes));
      }}
      blnPrimaryDisabled={blnSaving || blnMetadataLoading || blnRightsLoading}
      blnHidePrimary={blnReadOnly}
      strSecondaryButtonClassName="app-btn app-btn-outline"
      strPrimaryButtonClassName="app-btn app-btn-primary"
      nodeTitleAction={
        <Box className={`${styles.switchRow} app-master-dialog-status-row`}>
          <Tooltip
            title={blnProtectCurrentUserGroup && !blnReadOnly ? strOwnGroupInactiveWarning : ""}
            arrow
          >
            <span>
              <ActiveStatusSwitch
                className="app-master-dialog-status-switch"
                blnIsActive={objForm.blnIsActive}
                onChange={(blnChecked) => updateField("blnIsActive", blnChecked)}
                disabled={blnReadOnly || blnProtectCurrentUserGroup}
                controlId="security.user-group.dialog.is-active.switch"
                testId="security.user-group.dialog.is-active.switch"
              />
            </span>
          </Tooltip>
          <Typography className={`${styles.switchLabel} app-master-dialog-status-text`}>
            {dicLabels.fieldIsActive}
          </Typography>
          <IconButton aria-label={dicLabels.closeButton} onClick={onClose} size="small" className="app-master-dialog-close-button app-master-dialog-close-button-spaced">
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </Box>
      }
      nodeFooterStart={<Typography className="app-master-dialog-required-fields">Required fields are marked <Box component="span" className="app-master-dialog-required-asterisk">*</Box></Typography>}
      paperClassName={`${styles.dialogPaperDapartment} app-master-dialog-compact-buttons`}
      paperSx={{ "&&": { maxWidth: 700, width: "min(90vw, 700px)", height: "85dvh" } }}
      maxWidth={false}
      fullWidth={false}
      titleSx={{ px: 2.25, py: 1.25, fontSize: "1rem", maxHeight: 50 }}
      contentClassName="app-master-dialog-content-compact"
      contentSx={{ display: "flex", flexDirection: "column", minHeight: 0, "&&": { paddingTop: 0, overflow: "hidden" } }}
      nodeContent={(
        <>
          <Tabs
            value={intActiveTab}
            onChange={(_, intNextValue) => setIntActiveTab(intNextValue)}
            data-control-id="security.user-group.dialog.tabs"
            sx={dicUserGroupDialogTabsSx}
          >
            <Tab label={<Box component="span" className="app-user-group-tab-label">{dicLabels.tabBasicDetails}</Box>} data-control-id="security.user-group.dialog.basic-details.tab" />
            <Tab label={<Box component="span" className="app-user-group-tab-label">{dicLabels.tabRights}</Box>} data-control-id="security.user-group.dialog.rights.tab" />
          </Tabs>

          {intActiveTab === 0 ? (
            <Stack spacing={2.25} sx={{ pt: 1, minHeight: 0, overflowY: "auto" }}>
            {strSaveError ? (
              <Alert severity="error" variant="outlined" sx={{ borderRadius: 2 }}>
                {strSaveError}
              </Alert>
            ) : null}
            <Box>
              <Typography className="app-master-dialog-section-heading">
                {dicLabels.tabBasicDetails}
              </Typography>
              <Typography className="app-master-dialog-section-subheading app-master-dialog-section-subheading-spaced">
                {dicLabels.basicDetailsHelp}
              </Typography>
            </Box>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                gap: 2,
              }}
            >
              <TextField
                className="app-mui-text-field"
                label={dicLabels.fieldGroupName}
                value={objForm.strGroupName}
                onChange={(objEvent) => updateField("strGroupName", toNameCase(objEvent.target.value))}
                disabled={blnReadOnly}
                required
                error={Boolean(dicFieldErrors.strGroupName)}
                helperText={dicFieldErrors.strGroupName ?? ""}
                inputProps={{ controlId: "security.user-group.dialog.group-name.input" }}
              />
              <TextField
                className="app-mui-text-field"
                label={dicLabels.fieldGroupCode}
                value={objForm.strGroupCode}
                onChange={(objEvent) => updateField("strGroupCode", objEvent.target.value)}
                disabled={blnReadOnly}
                required
                error={Boolean(dicFieldErrors.strGroupCode)}
                helperText={dicFieldErrors.strGroupCode ?? ""}
                inputProps={{ controlId: "security.user-group.dialog.group-code.input" }}
              />
            </Box>

            <TextField
              className="app-mui-text-field"
              label={dicLabels.fieldGroupDescription}
              value={objForm.strGroupDescription ?? ""}
              onChange={(objEvent) => updateField("strGroupDescription", objEvent.target.value)}
              disabled={blnReadOnly}
              multiline
              minRows={2}
              sx={{
                "& .MuiInputBase-root": {
                  alignItems: "flex-start",
                  minHeight: 40,
                  pl: 0.25,
                  pr: 0.75,
                  py: "8.5px",
                },
                "& .MuiInputBase-inputMultiline": {
                  py: 0,
                  lineHeight: 1.45,
                },
              }}
              inputProps={{ controlId: "security.user-group.dialog.group-description.input" }}
            />

            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                gap: 2,
                alignItems: "stretch",
              }}
            >
              <TextField
                className="app-mui-text-field"
                select
                label={dicLabels.fieldGroupScope}
                value={objForm.intCompanyID == null ? "tenant" : "company"}
                onChange={(objEvent) => updateField("intCompanyID", objEvent.target.value === "tenant" ? null : intCurrentCompanyID)}
                disabled={blnReadOnly || intCurrentCompanyID == null}
                SelectProps={{
                  SelectDisplayProps: { "data-control-id": "security.user-group.dialog.group-scope.select" } as HTMLAttributes<HTMLDivElement>,
                }}
              >
                <MenuItem value="tenant" data-control-id="security.user-group.dialog.group-scope.tenant.option">{dicLabels.scopeTenantOption}</MenuItem>
                <MenuItem value="company" data-control-id="security.user-group.dialog.group-scope.company.option">{dicLabels.scopeCompanyOption}</MenuItem>
              </TextField>
              <TextField
                className="app-mui-text-field"
                select
                label={dicLabels.fieldGroupType}
                value={objForm.strGroupType === "BOTH" ? "HR" : objForm.strGroupType}
                onChange={(objEvent) => updateField("strGroupType", objEvent.target.value as UserGroupFormPayload["strGroupType"])}
                disabled={blnReadOnly}
                required
                SelectProps={{
                  SelectDisplayProps: { "data-control-id": "security.user-group.dialog.group-type.select" } as HTMLAttributes<HTMLDivElement>,
                }}
              >
                <MenuItem value="HR" data-control-id="security.user-group.dialog.group-type.hr.option">{dicLabels.groupTypeHR}</MenuItem>
                <MenuItem value="ESS" data-control-id="security.user-group.dialog.group-type.ess.option">{dicLabels.groupTypeESS}</MenuItem>
              </TextField>
            </Box>

            {blnProtectCurrentUserGroup ? (
              <Alert severity="warning" variant="outlined" sx={{ borderRadius: 2 }}>
                {strOwnGroupInactiveWarning}
              </Alert>
            ) : null}

            {objSummary ? (
              <Box
                sx={dicUserGroupSummarySx}
              >
                <Box sx={{ px: 2, py: 1.25, textAlign: "center", borderRight: { xs: 0, sm: "1px solid #bdd5ea" }, borderBottom: { xs: "1px solid #bdd5ea", sm: 0 } }}>
                  <Typography sx={{ color: "#17496f", fontSize: "0.95rem", fontWeight: 700 }}>{dicLabels.summaryVisibleMenus}</Typography>
                  <Typography sx={{ mt: 0.35, color: "#0f2f4d", fontWeight: 900, fontSize: "1rem", lineHeight: 1.1 }}>{objSummary.intVisibleMenuCount}</Typography>
                </Box>
                <Box sx={{ px: 2, py: 1.25, textAlign: "center", borderRight: { xs: 0, sm: "1px solid #bdd5ea" }, borderBottom: { xs: "1px solid #bdd5ea", sm: 0 } }}>
                  <Typography sx={{ color: "#17496f", fontSize: "0.95rem", fontWeight: 700 }}>{dicLabels.summaryAllowedActions}</Typography>
                  <Typography sx={{ mt: 0.35, color: "#0f2f4d", fontWeight: 900, fontSize: "1rem", lineHeight: 1.1 }}>{objSummary.intAllowedActionCount}</Typography>
                </Box>
                <Box sx={{ px: 2, py: 1.25, textAlign: "center" }}>
                  <Typography sx={{ color: "#17496f", fontSize: "0.95rem", fontWeight: 700 }}>{dicLabels.summaryAssignedUsers}</Typography>
                  <Typography sx={{ mt: 0.35, color: "#0f2f4d", fontWeight: 900, fontSize: "1rem", lineHeight: 1.1 }}>{objSummary.intAssignedUserCount}</Typography>
                </Box>
              </Box>
            ) : null}
          </Stack>
        ) : (
          <Box sx={{ flex: 1, minHeight: 0, pt: 1, display: "flex", flexDirection: "column", gap: 1 }}>
            {!blnReadOnly ? (
              <Box sx={{ flexShrink: 0, display: "grid", gridTemplateColumns: { xs: "1fr", sm: "minmax(0, 320px) minmax(0, 1fr)" }, gap: 1, alignItems: "center" }}>
                <CommonSearchableSelect
                  className="app-mui-text-field"
                  controlId="security.user-group.dialog.rights.copy-from.select"
                  label={dicLabels.copyRightsFrom}
                  value={intCopySourceGroupID}
                  options={lstCopySourceOptions}
                  onChange={(objValue) => {
                    const intSourceGroupID = objValue === "" ? "" : Number(objValue);
                    setIntCopySourceGroupID(intSourceGroupID);
                    if (intSourceGroupID !== "") void copyRightsFrom(intSourceGroupID);
                    else setStrCopyMessage("");
                  }}
                  size="small"
                  disabled={blnRightsLoading || blnSaving}
                  fullWidth
                />
                {strCopyMessage ? (
                  <Typography data-control-id="security.user-group.dialog.rights.copy-from.message" sx={{ color: "#475569", fontSize: 12, fontWeight: 600 }}>{strCopyMessage}</Typography>
                ) : null}
              </Box>
            ) : null}
            <Box sx={{ flex: 1, minHeight: 0 }}>
            {blnRightsLoading ? (
              <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1.5, height: "100%", minHeight: 0 }}>
                <DottedLoader />
                <Typography sx={{ color: "#64748b", fontSize: "0.85rem" }}>{dicLabels.rightsLoading}</Typography>
              </Box>
            ) : lstRightsNodes.length > 0 ? (
              <UserGroupRightsEditor
                lstNodes={lstRightsNodes}
                blnReadOnly={blnReadOnly}
                blnEmbedded
                onChange={setLstRightsNodes}
              />
            ) : (
              <Alert severity="info" variant="outlined" sx={{ borderRadius: 2 }}>
                {dicLabels.rightsMetadataEmpty}
              </Alert>
            )}
            </Box>
          </Box>
          )}
        </>
      )}
    />
  );
}
