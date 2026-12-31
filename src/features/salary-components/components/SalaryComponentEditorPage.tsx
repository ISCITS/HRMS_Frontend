"use client";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import {
  Alert,
  Box,
  Breadcrumbs,
  Button,
  Checkbox,
  Chip,
  FormControlLabel,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Link,
  Typography
} from "@mui/material";
import { useEffect, useMemo, useState, type Dispatch, type InputHTMLAttributes, type SetStateAction } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";

import CommonSearchableMultiSelect from "@/Common/components/CommonSearchableMultiSelect";
import CommonSearchableSelect from "@/Common/components/CommonSearchableSelect";
import { toNameCase } from "@/Common/utils/textCase";
import ActiveStatusSwitch from "@/components/master/ActiveStatusSwitch";
import styles from "@/components/master/MasterScreen.module.css";
import { DottedLoader } from "@/components/shared/BlockingLoader";
import { useModuleActionAccess } from "@/features/security/hooks/useModuleActionAccess";
import { useSalaryComponentLabels } from "@/features/salary-components/hooks/useSalaryComponentLabels";
import TdsModeSection from "@/features/salary-components/components/TdsModeSection";
import { allocationMasterService } from "@/features/allocation-masters/services/allocationMasterService";
import {
  createEmptySalaryComponentFlexiEligibilityRuleRow,
  createEmptySalaryComponentTextRow,
  createInitialSalaryComponentForm,
  salaryComponentService,
  toSalaryComponentFormValues
} from "@/features/salary-components/services/salaryComponentService";
import { authHelpers } from "@/lib/auth";
import type {
  SalaryComponentDetailRecord,
  SalaryComponentFlexiEligibilityQuestion,
  SalaryComponentFormOptions,
  SalaryComponentFormValues,
  SalaryComponentLookupOption,
  SalaryComponentTextFormValue
} from "@/features/salary-components/types";
import { AppToast } from "@/components/shared/AppToast";
import { AutoSelectSingleOption, selectClearAdornment } from "@/Common/components/SelectSingleOptionHelpers";

type SalaryComponentEditorPageProps = {
  strMode: "add" | "edit" | "view";
  /** record_uuid from the URL. The internal id is never routed on; it arrives with the loaded record. */
  strSalaryComponentID?: string;
  strBackRoute?: string;
};

const lstSalaryComponentModuleCodes = ["SALARY_COMPONENT", "SALARY_COMPONENTS", "MASTER_SALARY_COMPONENT"];

function normalizeSelectToken(strValue: string) {
  return strValue.trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function resolveSelectValue(lstOptions: string[], strValue: string | null | undefined) {
  if (!strValue) {
    return "";
  }
  const strNormalizedValue = normalizeSelectToken(strValue);
  const strMatchedValue = lstOptions.find(
    (strOption) => normalizeSelectToken(strOption) === strNormalizedValue
  );
  return strMatchedValue ?? strValue;
}

function normalizeLookupToken(strValue: string | null | undefined) {
  return normalizeSelectToken(strValue ?? "");
}

function findLookupOption(
  lstOptions: SalaryComponentLookupOption[] | undefined,
  intID: number | "",
) {
  if (intID !== "") {
    return lstOptions?.find((dicOption) => dicOption.intID === intID);
  }
  return undefined;
}

function findLookupOptionByValue(
  lstOptions: SalaryComponentLookupOption[] | undefined,
  strValue?: string | null,
) {
  const strNormalizedValue = normalizeLookupToken(strValue);
  if (!strNormalizedValue) {
    return undefined;
  }

  return lstOptions?.find((dicOption) => (
    normalizeLookupToken(dicOption.strValueCode) === strNormalizedValue
    || normalizeLookupToken(dicOption.strDisplayName) === strNormalizedValue
    || normalizeLookupToken(dicOption.strLegacyValue) === strNormalizedValue
  ));
}

function resolveLookupCode(
  lstOptions: SalaryComponentLookupOption[] | undefined,
  intID: number | "",
) {
  return findLookupOption(lstOptions, intID)?.strValueCode ?? "";
}

function resolveLookupID(
  lstOptions: SalaryComponentLookupOption[] | undefined,
  strValue?: string | null,
) {
  return findLookupOptionByValue(lstOptions, strValue)?.intID ?? "";
}

function syncLookupBackedFields(
  dicValues: SalaryComponentFormValues,
  objOptions: SalaryComponentFormOptions,
  blnUseTextFallback = true,
): SalaryComponentFormValues {
  type LookupIDField =
    | "intComponentCategoryID"
    | "intComponentGroupID"
    | "intPayrollProcessingModeID"
    | "intCalcMethodID"
    | "intRoundingRuleID"
    | "intDefaultPeriodicityID"
    | "intTaxTreatmentID"
    | "intReimbursementTypeID"
    | "intSettlementMethodID"
    | "intClaimLimitTypeID"
    | "intPayslipSectionID"
    | "intLwpTreatmentID"
    | "intLwpReducedAmountHandlingID";
  type LookupTextField =
    | "strComponentCategory"
    | "strComponentGroup"
    | "strPayrollProcessingMode"
    | "strCalcMethod"
    | "strRoundingRule"
    | "strDefaultPeriodicity"
    | "strTaxTreatment"
    | "strReimbursementType"
    | "strSettlementMethod"
    | "strClaimLimitType"
    | "strPayslipSection"
    | "strLwpTreatmentCode"
    | "strLwpReducedAmountHandlingCode";

  const lstFieldMappings: Array<{
    strIDField: LookupIDField;
    strLegacyField: LookupTextField;
    lstOptions: SalaryComponentLookupOption[] | undefined;
  }> = [
    {
      strIDField: "intComponentCategoryID",
      strLegacyField: "strComponentCategory",
      lstOptions: objOptions.lstComponentCategoryLookups,
    },
    {
      strIDField: "intComponentGroupID",
      strLegacyField: "strComponentGroup",
      lstOptions: objOptions.lstComponentGroupLookups,
    },
    {
      strIDField: "intPayrollProcessingModeID",
      strLegacyField: "strPayrollProcessingMode",
      lstOptions: objOptions.lstPayrollProcessingModeLookups,
    },
    {
      strIDField: "intCalcMethodID",
      strLegacyField: "strCalcMethod",
      lstOptions: objOptions.lstCalcMethodLookups,
    },
    {
      strIDField: "intRoundingRuleID",
      strLegacyField: "strRoundingRule",
      lstOptions: objOptions.lstRoundingRuleLookups,
    },
    {
      strIDField: "intDefaultPeriodicityID",
      strLegacyField: "strDefaultPeriodicity",
      lstOptions: objOptions.lstDefaultPeriodicityLookups,
    },
    {
      strIDField: "intTaxTreatmentID",
      strLegacyField: "strTaxTreatment",
      lstOptions: objOptions.lstTaxTreatmentLookups,
    },
    {
      strIDField: "intReimbursementTypeID",
      strLegacyField: "strReimbursementType",
      lstOptions: objOptions.lstReimbursementTypeLookups,
    },
    {
      strIDField: "intSettlementMethodID",
      strLegacyField: "strSettlementMethod",
      lstOptions: objOptions.lstSettlementMethodLookups,
    },
    {
      strIDField: "intClaimLimitTypeID",
      strLegacyField: "strClaimLimitType",
      lstOptions: objOptions.lstClaimLimitTypeLookups,
    },
    {
      strIDField: "intPayslipSectionID",
      strLegacyField: "strPayslipSection",
      lstOptions: objOptions.lstPayslipSectionLookups,
    },
    {
      strIDField: "intLwpTreatmentID",
      strLegacyField: "strLwpTreatmentCode",
      lstOptions: objOptions.lstLwpTreatmentLookups,
    },
    {
      strIDField: "intLwpReducedAmountHandlingID",
      strLegacyField: "strLwpReducedAmountHandlingCode",
      lstOptions: objOptions.lstLwpReducedAmountHandlingLookups,
    },
  ];

  const dicNextValues = { ...dicValues };
  function applyLookupField<TIDField extends LookupIDField, TTextField extends LookupTextField>(
    strIDField: TIDField,
    strLegacyField: TTextField,
    lstOptions: SalaryComponentLookupOption[] | undefined,
  ) {
    const dicOptionFromID = findLookupOption(lstOptions, dicNextValues[strIDField]);
    const dicOptionFromValue = blnUseTextFallback
      ? findLookupOptionByValue(
          lstOptions,
          dicNextValues[strLegacyField],
        )
      : undefined;
    const dicOption = dicOptionFromID ?? dicOptionFromValue;
    if (!dicOption) {
      return;
    }
    dicNextValues[strIDField] = dicOption.intID as SalaryComponentFormValues[TIDField];
    dicNextValues[strLegacyField] = dicOption.strValueCode as SalaryComponentFormValues[TTextField];
  }

  lstFieldMappings.forEach(({ strIDField, strLegacyField, lstOptions }) => {
    applyLookupField(strIDField, strLegacyField, lstOptions);
  });

  return dicNextValues;
}

function haveLookupBackedFieldsChanged(
  dicPrevious: SalaryComponentFormValues,
  dicNext: SalaryComponentFormValues,
) {
  return (
    dicPrevious.intComponentCategoryID !== dicNext.intComponentCategoryID
    || dicPrevious.strComponentCategory !== dicNext.strComponentCategory
    || dicPrevious.intComponentGroupID !== dicNext.intComponentGroupID
    || dicPrevious.strComponentGroup !== dicNext.strComponentGroup
    || dicPrevious.intPayrollProcessingModeID !== dicNext.intPayrollProcessingModeID
    || dicPrevious.strPayrollProcessingMode !== dicNext.strPayrollProcessingMode
    || dicPrevious.intCalcMethodID !== dicNext.intCalcMethodID
    || dicPrevious.strCalcMethod !== dicNext.strCalcMethod
    || dicPrevious.intRoundingRuleID !== dicNext.intRoundingRuleID
    || dicPrevious.strRoundingRule !== dicNext.strRoundingRule
    || dicPrevious.intDefaultPeriodicityID !== dicNext.intDefaultPeriodicityID
    || dicPrevious.strDefaultPeriodicity !== dicNext.strDefaultPeriodicity
    || dicPrevious.intTaxTreatmentID !== dicNext.intTaxTreatmentID
    || dicPrevious.strTaxTreatment !== dicNext.strTaxTreatment
    || dicPrevious.intReimbursementTypeID !== dicNext.intReimbursementTypeID
    || dicPrevious.strReimbursementType !== dicNext.strReimbursementType
    || dicPrevious.intSettlementMethodID !== dicNext.intSettlementMethodID
    || dicPrevious.strSettlementMethod !== dicNext.strSettlementMethod
    || dicPrevious.intClaimLimitTypeID !== dicNext.intClaimLimitTypeID
    || dicPrevious.strClaimLimitType !== dicNext.strClaimLimitType
    || dicPrevious.intPayslipSectionID !== dicNext.intPayslipSectionID
    || dicPrevious.strPayslipSection !== dicNext.strPayslipSection
    || dicPrevious.intLwpTreatmentID !== dicNext.intLwpTreatmentID
    || dicPrevious.strLwpTreatmentCode !== dicNext.strLwpTreatmentCode
    || dicPrevious.intLwpReducedAmountHandlingID !== dicNext.intLwpReducedAmountHandlingID
    || dicPrevious.strLwpReducedAmountHandlingCode !== dicNext.strLwpReducedAmountHandlingCode
  );
}

function handleLookupSelection(
  setDicForm: Dispatch<SetStateAction<SalaryComponentFormValues>>,
  strIDField: keyof SalaryComponentFormValues,
  strLegacyField: keyof SalaryComponentFormValues,
  lstOptions: SalaryComponentLookupOption[] | undefined,
  intSelectedID: number | "",
) {
  const dicOption = findLookupOption(lstOptions, intSelectedID);
  setDicForm((dicPrevious) => ({
    ...dicPrevious,
    [strIDField]: intSelectedID,
    [strLegacyField]: dicOption?.strValueCode ?? "",
  }));
}

function buildInputTestIdProps(strTestId: string) {
  return {
    "data-controlid": strTestId,
  } as InputHTMLAttributes<HTMLInputElement>;
}

function buildSelectTestIdProps(strTestId: string) {
  return {
    "data-controlid": strTestId,
    inputProps: buildInputTestIdProps(strTestId),
  };
}

function getCategoryLabel(strValue: string) {
  switch (normalizeSelectToken(strValue)) {
    case "earning":
      return "Earning";
    case "deduction":
      return "Deduction";
    case "employer":
    case "employercontribution":
    case "contribution":
      return "Employer Contribution";
    case "flexibucket":
    case "flexibasket":
      return "Flexi Bucket";
    case "reimbursement":
      return "Reimbursement";
    case "information":
      return "Information";
    default:
      return strValue;
  }
}

// Variable Pay Calculation: each row is [toggle | label + field | label + field] on a shared grid so
// dependent fields always land in the same columns no matter which toggles are on. Everything sits on a
// 40px band (theme TextFields are size "small") so toggles, labels and inputs share one baseline.
const dicVariablePayRowSx = {
  display: "grid",
  alignItems: "start",
  columnGap: 4,
  rowGap: 1.5,
  py: 2.25,
  gridTemplateColumns: { xs: "1fr", lg: "minmax(340px, 0.75fr) repeat(2, minmax(0, 1fr))" },
} as const;
const dicVariablePayToggleSx = { m: 0, minHeight: 40, gap: 2, width: "100%", maxWidth: 360, justifyContent: "space-between" } as const;
// Paired toggles sharing one cell: each gets half the cell and its label wraps inside that half,
// so the pair never breaks onto a second line as the column narrows.
const dicVariablePayInlineToggleSx = { m: 0, minHeight: 40, minWidth: 0, gap: 1.5, "& .MuiFormControlLabel-label": { minWidth: 0, lineHeight: 1.3 } } as const;
const dicVariablePayFieldCellSx = {
  display: "grid",
  alignItems: "center",
  columnGap: 2,
  rowGap: 0.5,
  gridTemplateColumns: { xs: "1fr", sm: "190px minmax(0, 1fr)" },
} as const;
const dicVariablePayHelpSx = { color: "#64748b", fontSize: "0.8rem", lineHeight: 1.5 } as const;

function VariablePayFieldLabel({ strLabel, blnRequired = false }: { strLabel: string; blnRequired?: boolean }) {
  return (
    <Typography sx={{ color: "#0f172a", minHeight: 40, display: "flex", alignItems: "center" }}>
      {strLabel}
      {blnRequired ? <Box component="span" sx={{ color: "#ef4444", ml: 0.4, alignSelf: "flex-start", mt: 0.75 }}>*</Box> : null}
    </Typography>
  );
}

function isCategory(strValue: string, strExpected: string) {
  return normalizeSelectToken(strValue) === normalizeSelectToken(strExpected);
}

function isCalculationMethod(strValue: string, ...lstExpected: string[]) {
  const strNormalized = normalizeSelectToken(strValue);
  return lstExpected.some((strExpected) => strNormalized === normalizeSelectToken(strExpected));
}

function sanitizeFormulaCode(strValue: string) {
  return strValue.trim().replace(/[^A-Za-z0-9_]/g, "_").toUpperCase();
}

function extractFormulaTokens(strExpression: string) {
  const objMatches = strExpression.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
  return Array.from(new Set(objMatches.map((strToken) => strToken.toUpperCase())));
}

function getDefaultOperatorForAnswerType(strAnswerType: string | null | undefined) {
  return strAnswerType === "number" ? "greater_than_or_equal" : "equals";
}

function getRuleConditionOptions(strAnswerType: string | null | undefined) {
  if (strAnswerType === "number") {
    return [
      { value: "greater_than_or_equal", label: "At least" },
      { value: "greater_than", label: "More than" },
      { value: "less_than_or_equal", label: "At most" },
      { value: "less_than", label: "Less than" },
      { value: "between", label: "Between" },
    ];
  }
  return [
    { value: "equals", label: "Is" },
    { value: "not_equals", label: "Is not" },
  ];
}

function getWageTypeLabel(strValue: "wages" | "nonWages") {
  return strValue === "wages" ? "Wage Component" : "Non-Wage Component";
}

function getTaxTreatmentLabel(strValue: string) {
  switch (normalizeSelectToken(strValue)) {
    case "taxable":
      return "Taxable";
    case "exempt":
      return "Exempt";
    case "partialexempt":
      return "Partially Exempt";
    case "pretax":
      return "Pre-Tax Deduction";
    case "nontaxable":
    case "nontax":
      return "Non-Taxable";
    case "deferred":
      return "Deferred";
    default:
      return strValue;
  }
}

function resolveEligibilityQuestionLabel(dicQuestion: SalaryComponentFlexiEligibilityQuestion | undefined, intLanguageID: number) {
  if (!dicQuestion) {
    return "";
  }
  return dicQuestion.lstTexts.find((dicText) => dicText.intLanguageID === intLanguageID)?.strQuestionLabel
    ?? dicQuestion.strDefaultLabel;
}

function resolveEligibilityQuestionHelpText(dicQuestion: SalaryComponentFlexiEligibilityQuestion | undefined, intLanguageID: number) {
  if (!dicQuestion) {
    return "";
  }
  return dicQuestion.lstTexts.find((dicText) => dicText.intLanguageID === intLanguageID)?.strHelpText
    ?? dicQuestion.strDefaultHelpText
    ?? "";
}

function deriveCtcTreatment(dicValues: SalaryComponentFormValues) {
  if (isCategory(dicValues.strComponentCategory, "deduction") || isCategory(dicValues.strComponentCategory, "information")) {
    return false;
  }
  if (
    isCategory(dicValues.strComponentCategory, "earning")
    || isCategory(dicValues.strComponentCategory, "employer contribution")
    || isCategory(dicValues.strComponentCategory, "contribution")
    || isCategory(dicValues.strComponentCategory, "flexi bucket")
    || isCategory(dicValues.strComponentCategory, "flexi basket")
  ) {
    return true;
  }
  if (isCategory(dicValues.strComponentCategory, "reimbursement")) {
    return dicValues.blnIsFlexiBenefit || dicValues.strReimbursementType === "ctc_based";
  }
  return Boolean(dicValues.blnIncludedInCtc);
}

// Same codes the payroll engine treats as the TDS component (TdsModeService.TDS_COMPONENT_CODES).
function isTdsComponentCode(strCode: string | null | undefined) {
  const strNormalized = String(strCode ?? "").trim().toUpperCase().replace(/[-\s]/g, "_");
  return strNormalized === "TDS" || strNormalized === "INCOME_TAX" || strNormalized === "INCOMETAX";
}

export default function SalaryComponentEditorPage({
  strMode,
  strSalaryComponentID,
  strBackRoute
}: SalaryComponentEditorPageProps) {
  const objRouter = useRouter();
  const { t } = useSalaryComponentLabels();
  const { blnLoading: blnRightsLoading, strError: strRightsError, canDoAny, canViewAny } = useModuleActionAccess(lstSalaryComponentModuleCodes);
  const [intCurrentLanguageID, setIntCurrentLanguageID] = useState<number | null>(() => authHelpers.getLanguageID());
  const [objFormOptions, setObjFormOptions] = useState<SalaryComponentFormOptions | null>(null);
  const [dicForm, setDicForm] = useState<SalaryComponentFormValues>(createInitialSalaryComponentForm());
  const [objDetail, setObjDetail] = useState<SalaryComponentDetailRecord | null>(null);
  const [blnLoading, setBlnLoading] = useState(true);
  const [blnSaving, setBlnSaving] = useState(false);
  const [strError, setStrError] = useState("");
  const [strSuccess, setStrSuccess] = useState("");
  const [blnPayslipSectionTouched, setBlnPayslipSectionTouched] = useState(false);
  const [dicTextTranslationLoading, setDicTextTranslationLoading] = useState<Record<string, boolean>>({});
  const [dicLastTranslatedSourceByRow, setDicLastTranslatedSourceByRow] = useState<Record<string, string>>({});
  const [lstAllocationEntityTypeOptions, setLstAllocationEntityTypeOptions] = useState<Array<{ intID: number; strDisplayName: string }>>([]);

  const blnCanView = canViewAny();
  const blnCanAdd = canDoAny("add");
  const blnCanEdit = canDoAny("edit");
  const blnExplicitViewMode = strMode === "view";
  const blnReadOnly = blnExplicitViewMode || (strMode === "edit" && blnCanView && !blnCanEdit);
  const blnCanLoadWorkspace = strMode === "add" ? blnCanAdd : blnCanView;
  const blnCanSave = strMode === "add" ? blnCanAdd : strMode === "edit" && blnCanEdit;
  const blnFieldDisabled = blnSaving || blnReadOnly || !blnCanSave;
  const strResolvedBackRoute = strBackRoute?.startsWith("/") ? strBackRoute : "/salary-components";
  useEffect(() => {
    function syncLanguage() {
      setIntCurrentLanguageID(authHelpers.getLanguageID());
    }

    window.addEventListener("storage", syncLanguage);
    window.addEventListener("hrms:language-changed", syncLanguage as EventListener);
    return () => {
      window.removeEventListener("storage", syncLanguage);
      window.removeEventListener("hrms:language-changed", syncLanguage as EventListener);
    };
  }, []);

  useEffect(() => {
    let blnMounted = true;
    allocationMasterService.listEntityTypes(true)
      .then((lstTypes) => {
        if (!blnMounted) return;
        setLstAllocationEntityTypeOptions(lstTypes.map((dicType) => ({ intID: dicType.intID, strDisplayName: dicType.strTypeName })));
      })
      .catch(() => undefined);
    return () => {
      blnMounted = false;
    };
  }, []);

  useEffect(() => {
    let blnMounted = true;
    async function loadData() {
      if (blnRightsLoading) {
        return;
      }
      if (!blnCanLoadWorkspace) {
        if (blnMounted) {
          setBlnLoading(false);
        }
        return;
      }
      setBlnLoading(true);
      setStrError("");
      try {
        const objOptions = await salaryComponentService.getFormOptions(intCurrentLanguageID);
        if (!blnMounted) {
          return;
        }
        setObjFormOptions(objOptions);
        if ((strMode === "edit" || strMode === "view") && strSalaryComponentID) {
          const dicDetail = await salaryComponentService.getSalaryComponentById(strSalaryComponentID);
          if (!blnMounted) {
            return;
          }
          setObjDetail(dicDetail);
          setBlnPayslipSectionTouched(true);
          setDicForm(
            syncLookupBackedFields(
              ensureTenantLanguageRows(toSalaryComponentFormValues(dicDetail)),
              objOptions,
              false
            )
          );
        } else {
          const intEnglishID = objOptions.lstLanguages.find((dicLanguage) => dicLanguage.strCode?.toLowerCase() === "en")?.intID ?? objOptions.lstLanguages[0]?.intID ?? "";
          setDicForm((dicPrevious) => syncLookupBackedFields({
            ...dicPrevious,
            lstTexts: dicPrevious.lstTexts.map((dicText, intIndex) => intIndex === 0
              ? {
                  ...dicText,
                  intLanguageID: intEnglishID,
                  strLanguageName: objOptions.lstLanguages.find((dicLanguage) => dicLanguage.intID === intEnglishID)?.strLabel ?? ""
                }
              : dicText)
          }, objOptions));
        }
      } catch (objError) {
        if (blnMounted) {
          setStrError(objError instanceof Error ? objError.message : "Unable to load salary component workspace.");
        }
      } finally {
        if (blnMounted) {
          setBlnLoading(false);
        }
      }
    }
    loadData().catch(() => undefined);
    return () => {
      blnMounted = false;
    };
  }, [blnCanLoadWorkspace, blnRightsLoading, intCurrentLanguageID, strSalaryComponentID, strMode]);

  const lstFlexiEligibilityQuestions = objFormOptions?.lstFlexiEligibilityQuestions ?? [];
  const dicFlexiEligibilityQuestionByID = useMemo(() => {
    return new Map(lstFlexiEligibilityQuestions.map((dicQuestion) => [dicQuestion.intID, dicQuestion]));
  }, [lstFlexiEligibilityQuestions]);
  const lstCategoryOptions = objFormOptions?.lstComponentCategoryLookups ?? [];
  const lstGroupOptions = objFormOptions?.lstComponentGroupLookups ?? [];
  const lstPayrollProcessingModeOptions = objFormOptions?.lstPayrollProcessingModeLookups ?? [];
  const lstCalcMethodOptions = objFormOptions?.lstCalcMethodLookups ?? [];
  const lstRoundingRuleOptions = objFormOptions?.lstRoundingRuleLookups ?? [];
  const lstDefaultPeriodicityOptions = objFormOptions?.lstDefaultPeriodicityLookups ?? [];
  const lstTaxTreatmentOptions = objFormOptions?.lstTaxTreatmentLookups ?? [];
  const lstReimbursementTypeOptions = objFormOptions?.lstReimbursementTypeLookups ?? [];
  const lstSettlementMethodOptions = objFormOptions?.lstSettlementMethodLookups ?? [];
  const lstClaimLimitTypeOptions = objFormOptions?.lstClaimLimitTypeLookups ?? [];
  const lstPayslipSections = objFormOptions?.lstPayslipSectionLookups ?? [];
  const lstLwpTreatmentOptions = objFormOptions?.lstLwpTreatmentLookups ?? [];
  const lstLwpReducedAmountHandlingOptions = objFormOptions?.lstLwpReducedAmountHandlingLookups ?? [];
  const strCategoryCode = resolveLookupCode(lstCategoryOptions, dicForm.intComponentCategoryID);
  const strCalcMethodCode = resolveLookupCode(lstCalcMethodOptions, dicForm.intCalcMethodID);
  const strClaimLimitTypeCode = resolveLookupCode(objFormOptions?.lstClaimLimitTypeLookups, dicForm.intClaimLimitTypeID) || dicForm.strClaimLimitType;
  const strLwpTreatmentCode = (resolveLookupCode(lstLwpTreatmentOptions, dicForm.intLwpTreatmentID) || dicForm.strLwpTreatmentCode || "NONE").toUpperCase();
  const strLwpReducedAmountHandlingCode = (resolveLookupCode(lstLwpReducedAmountHandlingOptions, dicForm.intLwpReducedAmountHandlingID) || dicForm.strLwpReducedAmountHandlingCode || "NOT_APPLICABLE").toUpperCase();
  const blnIsEarningCategory = isCategory(strCategoryCode, "earning");
  const blnIsDeductionCategory = isCategory(strCategoryCode, "deduction");
  const blnIsEmployerContributionCategory = isCategory(strCategoryCode, "employer contribution") || isCategory(strCategoryCode, "contribution");
  const blnIsReimbursementCategory = isCategory(strCategoryCode, "reimbursement");
  const blnIsFlexiBucketCategory = isCategory(strCategoryCode, "flexi bucket") || isCategory(strCategoryCode, "flexi basket");
  const blnIsInformationCategory = isCategory(strCategoryCode, "information");
  const blnShowFlexiSection = blnIsReimbursementCategory || blnIsFlexiBucketCategory;
  const blnShowFlexiBucketConfiguration = blnIsFlexiBucketCategory;
  const blnShowFlexiReimbursementConfiguration = blnIsReimbursementCategory;
  const blnIsFlexiReimbursement = blnIsReimbursementCategory && dicForm.blnIsFlexiBenefit;
  const blnDerivedIncludedInCtc = deriveCtcTreatment(dicForm);
  const blnWageTypeDisabled = blnFieldDisabled || !blnIsEarningCategory;
  const blnHideWageType = blnIsDeductionCategory || blnIsEmployerContributionCategory;
  const blnShowExpenseDateRequired = blnIsReimbursementCategory;
  const lstTaxRegimeApplicabilityOptions = [
    { value: 2, label: "Both" },
    { value: 1, label: "New Regime" },
    { value: 0, label: "Old Regime" },
  ] as const;
  const blnShowCalculationDependencies = isCalculationMethod(strCalcMethodCode, "formula");
  const blnShowFormulaExpression = isCalculationMethod(strCalcMethodCode, "formula");
  const blnShowPercentageCalculationFields = isCalculationMethod(strCalcMethodCode, "percentage");
  const blnShowManualCalculationHelp = isCalculationMethod(strCalcMethodCode, "manual");
  const lstActiveFormulaCodes = useMemo(() => {
    const setCodes = new Set<string>();
    (objFormOptions?.lstDependencyComponents ?? [])
      .filter((dicOption) => dicOption.intID !== objDetail?.intID)
      .forEach((dicOption) => {
        const strCode = sanitizeFormulaCode(String(dicOption.strCode ?? dicOption.strLabel ?? ""));
        if (strCode) {
          setCodes.add(strCode);
        }
      });
    return Array.from(setCodes).sort((strLeft, strRight) => strLeft.localeCompare(strRight));
  }, [objDetail?.intID, objFormOptions]);
  const lstAllowedFormulaTokens = useMemo(
    () => ["DEEMED_WAGE_BASE", ...lstActiveFormulaCodes],
    [lstActiveFormulaCodes]
  );
  const setAllowedFormulaTokens = useMemo(
    () => new Set(lstAllowedFormulaTokens),
    [lstAllowedFormulaTokens]
  );
  const blnShowRemunerationFlag = blnIsEarningCategory;
  const blnShowStatutoryFlags = blnIsEarningCategory;
  const blnShowOnlyActiveAndOverride = blnIsDeductionCategory;
  const blnShowEmployerContributionFlags = blnIsEmployerContributionCategory;
  const blnShowInformationFlags = blnIsInformationCategory;
  const blnShowPayrollProcessingGroup = blnShowRemunerationFlag || blnShowOnlyActiveAndOverride;
  const blnShowContributionTypeGroup = blnIsEarningCategory || blnIsEmployerContributionCategory;
  const blnShowFlagsSection = blnShowStatutoryFlags || blnShowPayrollProcessingGroup || blnShowContributionTypeGroup;
  const blnShowLwpTreatmentSection = !blnIsFlexiBucketCategory && (blnIsEarningCategory || blnIsReimbursementCategory);
  const blnShowLwpReducedAmountHandling = blnShowLwpTreatmentSection && !isCategory(strLwpTreatmentCode, "none");
  const blnShowLwpCustomFormula = strLwpTreatmentCode === "CUSTOM_FORMULA";
  const blnShowLwpCustomProrationFormula = blnShowLwpCustomFormula;
  const blnLwpReturnToResidualSelected = blnShowLwpReducedAmountHandling && (
    isCategory(strLwpReducedAmountHandlingCode, "return to residual") || isCategory(strLwpReducedAmountHandlingCode, "return_to_residual")
  );
  const intAdditionalSectionCount = Number(blnShowFlexiSection) + Number(blnShowLwpTreatmentSection);
  const strNormalizedClaimLimitTypeCode = normalizeLookupToken(strClaimLimitTypeCode);
  const blnApplyMonthlyLimit = strNormalizedClaimLimitTypeCode === "monthly" || strNormalizedClaimLimitTypeCode === "both";
  const blnApplyYearlyLimit = strNormalizedClaimLimitTypeCode === "yearly" || strNormalizedClaimLimitTypeCode === "both";
  const intEnglishLanguageID =
    objFormOptions?.lstLanguages.find((dicLanguage) => dicLanguage.strCode?.toLowerCase() === "en")?.intID
    ?? null;
  const intDefaultLanguageID =
    intEnglishLanguageID
    ?? authHelpers.getLanguageID()
    ?? objFormOptions?.lstLanguages[0]?.intID
    ?? 1;
  const intSecondaryLanguageID = authHelpers.getSecondaryLanguageID();

  function buildFixedLanguageRow(
    intLanguageID: number,
    strComponentName: string,
    strComponentDescription: string,
    lstExistingTexts: SalaryComponentTextFormValue[],
  ) {
    const dicExistingText = lstExistingTexts.find(
      (dicText) => Number(dicText.intLanguageID) === intLanguageID
    ) ?? createEmptySalaryComponentTextRow();
    const dicLanguage = (objFormOptions?.lstLanguages ?? []).find((dicOption) => dicOption.intID === intLanguageID);
    return {
      ...dicExistingText,
      intLanguageID,
      strLanguageName: dicLanguage?.strLabel ?? dicExistingText.strLanguageName ?? "",
      strComponentName,
      strComponentDescription,
    };
  }

  function ensureUniqueTextRowIDs(lstTexts: SalaryComponentTextFormValue[]) {
    const setUsedRowIDs = new Set<string>();
    return lstTexts.map((dicText) => {
      const strCandidateRowID = dicText.strRowID?.trim() || createEmptySalaryComponentTextRow().strRowID;
      if (!setUsedRowIDs.has(strCandidateRowID)) {
        setUsedRowIDs.add(strCandidateRowID);
        return dicText;
      }
      const strNewRowID = createEmptySalaryComponentTextRow().strRowID;
      setUsedRowIDs.add(strNewRowID);
      return {
        ...dicText,
        strRowID: strNewRowID,
      };
    });
  }

  function ensureTenantLanguageRows(dicValues: SalaryComponentFormValues) {
    const dicDefaultRow = buildFixedLanguageRow(
      intDefaultLanguageID,
      dicValues.strComponentName,
      dicValues.strComponentDescription,
      dicValues.lstTexts,
    );
    if (!intSecondaryLanguageID || intSecondaryLanguageID === intDefaultLanguageID) {
      return {
        ...dicValues,
        lstTexts: ensureUniqueTextRowIDs([dicDefaultRow]),
      };
    }
    const dicSecondaryExistingText = dicValues.lstTexts.find(
      (dicText) => Number(dicText.intLanguageID) === intSecondaryLanguageID
    );
    const dicSecondaryRow = buildFixedLanguageRow(
      intSecondaryLanguageID,
      dicSecondaryExistingText?.strComponentName ?? "",
      dicSecondaryExistingText?.strComponentDescription ?? "",
      dicValues.lstTexts,
    );
    return {
      ...dicValues,
      lstTexts: ensureUniqueTextRowIDs([dicDefaultRow, dicSecondaryRow]),
    };
  }

  function syncEnglishComponentText(strComponentName: string, strComponentDescription: string) {
    setDicForm((dicPrevious) => {
      const dicNext = ensureTenantLanguageRows({
        ...dicPrevious,
        strComponentName,
        strComponentDescription,
      });
      return {
        ...dicNext,
        lstTexts: dicNext.lstTexts.map((dicText, intIndex) => intIndex === 0
          ? {
              ...dicText,
              strComponentName,
              strComponentDescription,
            }
          : dicText),
      };
    });
  }

  function updateRootField<TKey extends keyof SalaryComponentFormValues>(strField: TKey, objValue: SalaryComponentFormValues[TKey]) {
    setDicForm((dicPrevious) => ({ ...dicPrevious, [strField]: objValue }));
  }

  function handleCalculationMethodSelection(intSelectedID: number | "") {
    const dicOption = findLookupOption(lstCalcMethodOptions, intSelectedID);
    const strSelectedMethod = dicOption?.strValueCode ?? "";
    setDicForm((dicPrevious) => {
      const dicNext: SalaryComponentFormValues = {
        ...dicPrevious,
        intCalcMethodID: intSelectedID,
        strCalcMethod: strSelectedMethod,
      };
      if (!isCalculationMethod(strSelectedMethod, "formula")) {
        dicNext.strFormulaExpression = "";
      }
      if (!isCalculationMethod(strSelectedMethod, "percentage")) {
        dicNext.intDefaultBasisComponentID = "";
        dicNext.strDefaultPercentageValue = "";
      }
      return dicNext;
    });
  }

  function handleVariablePayCalculationMethodSelection(
    strSelectedMethod: SalaryComponentFormValues["strVariablePayCalculationMethodCode"],
  ) {
    setDicForm((dicPrevious) => {
      const dicNext: SalaryComponentFormValues = {
        ...dicPrevious,
        strVariablePayCalculationMethodCode: strSelectedMethod,
      };
      // These fields only mean anything for Allocation Based - switching to Direct Amount or
      // Formula Based must clear them (not just hide them), otherwise stale Allocation Based
      // config from an earlier selection would still be saved and would silently reappear if
      // the user switches back to Allocation Based later.
      if (strSelectedMethod !== "ALLOCATION_BASED") {
        dicNext.intAllocationEntityTypeID = "";
        dicNext.blnMonthlyAdjustmentApplicable = false;
        dicNext.strMonthlyAdjustmentMinPercent = "";
        dicNext.strMonthlyAdjustmentMaxPercent = "";
        dicNext.blnAttendanceEligibilityApplicable = false;
        dicNext.strAttendanceEligibilityPercent = "";
        dicNext.blnAttendanceProrationApplicable = false;
        dicNext.blnEligibilityOverrideAllowed = false;
      }
      return dicNext;
    });
  }

  function applyLookupSelection(
    dicValues: SalaryComponentFormValues,
    strIDField: keyof SalaryComponentFormValues,
    strTextField: keyof SalaryComponentFormValues,
    lstOptions: SalaryComponentLookupOption[] | undefined,
    strValue: string,
  ) {
    return {
      ...dicValues,
      [strIDField]: resolveLookupID(lstOptions, strValue) as SalaryComponentFormValues[keyof SalaryComponentFormValues],
      [strTextField]: findLookupOptionByValue(lstOptions, strValue)?.strValueCode ?? strValue,
    };
  }

  function handlePayslipSectionSelection(intSelectedID: number | "") {
    setBlnPayslipSectionTouched(true);
    handleLookupSelection(setDicForm, "intPayslipSectionID", "strPayslipSection", lstPayslipSections, intSelectedID);
  }

  function handleLwpTreatmentSelection(intSelectedID: number | "") {
    const dicOption = findLookupOption(lstLwpTreatmentOptions, intSelectedID);
    const strSelectedCode = (dicOption?.strValueCode ?? "").toUpperCase();
    setDicForm((dicPrevious) => {
      let dicNext: SalaryComponentFormValues = {
        ...dicPrevious,
        intLwpTreatmentID: intSelectedID,
        strLwpTreatmentCode: strSelectedCode,
      };
      if (strSelectedCode === "NONE" || !blnIsFlexiReimbursement) {
        dicNext = applyLookupSelection(
          {
            ...dicNext,
            strLwpProrationFormula: strSelectedCode === "NONE" ? "" : dicNext.strLwpProrationFormula,
          },
          "intLwpReducedAmountHandlingID",
          "strLwpReducedAmountHandlingCode",
          lstLwpReducedAmountHandlingOptions,
          "NOT_APPLICABLE",
        );
      }
      if (strSelectedCode !== "CUSTOM_FORMULA") {
        dicNext = {
          ...dicNext,
          strLwpProrationFormula: "",
        };
      }
      return dicNext;
    });
  }

  function updateFlexiEligibilityRule(
    strRowID: string,
    strField: keyof SalaryComponentFormValues["lstFlexiEligibilityRules"][number],
    objValue: string | number | boolean,
  ) {
    setDicForm((dicPrevious) => ({
      ...dicPrevious,
      lstFlexiEligibilityRules: dicPrevious.lstFlexiEligibilityRules.map((dicRule) => {
        if (dicRule.strRowID !== strRowID) {
          return dicRule;
        }
        if (strField === "intEligibilityQuestionID") {
          const objQuestion = dicFlexiEligibilityQuestionByID.get(Number(objValue));
          const strOperator = getDefaultOperatorForAnswerType(objQuestion?.strAnswerType);
          return {
            ...dicRule,
            intEligibilityQuestionID: objValue as number | "",
            strOperator,
            strExpectedValue: "",
            strMinValue: "",
            strMaxValue: "",
            strMultiplierMode: "none",
            strMultiplierCap: "",
          };
        }
        if (strField === "strOperator") {
          return {
            ...dicRule,
            strOperator: String(objValue),
            strExpectedValue: dicRule.strExpectedValue,
            strMinValue: "",
            strMaxValue: "",
          };
        }
        if (strField === "strMultiplierMode" && objValue === "none") {
          return {
            ...dicRule,
            strMultiplierMode: "none",
            strMultiplierCap: "",
          };
        }
        return { ...dicRule, [strField]: objValue };
      }),
    }));
  }

  function handleAddFlexiEligibilityRule() {
    setDicForm((dicPrevious) => ({
      ...dicPrevious,
      lstFlexiEligibilityRules: [
        ...dicPrevious.lstFlexiEligibilityRules,
        {
          ...createEmptySalaryComponentFlexiEligibilityRuleRow(),
          intDisplayOrder: (dicPrevious.lstFlexiEligibilityRules.length + 1) * 10,
        },
      ],
    }));
  }

  function handleRemoveFlexiEligibilityRule(strRowID: string) {
    setDicForm((dicPrevious) => ({
      ...dicPrevious,
      lstFlexiEligibilityRules: dicPrevious.lstFlexiEligibilityRules.filter((dicRule) => dicRule.strRowID !== strRowID),
    }));
  }

  function updateClaimLimitToggle(strLimitType: "monthly" | "yearly", blnChecked: boolean) {
    setDicForm((dicPrevious) => {
      const blnMonthly = strLimitType === "monthly"
        ? blnChecked
        : normalizeLookupToken(resolveLookupCode(lstClaimLimitTypeOptions, dicPrevious.intClaimLimitTypeID) || dicPrevious.strClaimLimitType) === "monthly"
          || normalizeLookupToken(resolveLookupCode(lstClaimLimitTypeOptions, dicPrevious.intClaimLimitTypeID) || dicPrevious.strClaimLimitType) === "both";
      const blnYearly = strLimitType === "yearly"
        ? blnChecked
        : normalizeLookupToken(resolveLookupCode(lstClaimLimitTypeOptions, dicPrevious.intClaimLimitTypeID) || dicPrevious.strClaimLimitType) === "yearly"
          || normalizeLookupToken(resolveLookupCode(lstClaimLimitTypeOptions, dicPrevious.intClaimLimitTypeID) || dicPrevious.strClaimLimitType) === "both";
      let strClaimLimitType: SalaryComponentFormValues["strClaimLimitType"] = "none";
      if (blnMonthly && blnYearly) {
        strClaimLimitType = "both" as SalaryComponentFormValues["strClaimLimitType"];
      } else if (blnMonthly) {
        strClaimLimitType = "monthly";
      } else if (blnYearly) {
        strClaimLimitType = "yearly";
      }
      const dicClaimLimitTypeOption = findLookupOptionByValue(lstClaimLimitTypeOptions, strClaimLimitType);
      return {
        ...dicPrevious,
        intClaimLimitTypeID: dicClaimLimitTypeOption?.intID ?? "",
        strClaimLimitType,
        strMonthlyLimitAmount: blnMonthly ? dicPrevious.strMonthlyLimitAmount : "",
        strAnnualLimitAmount: blnYearly ? dicPrevious.strAnnualLimitAmount : "",
      };
    });
  }

  function updateTextRow(strRowID: string, strField: keyof SalaryComponentTextFormValue, objValue: string | number) {
    setDicForm((dicPrevious) => ({
      ...dicPrevious,
      lstTexts: dicPrevious.lstTexts.map((dicText) => {
        if (dicText.strRowID !== strRowID) {
          return dicText;
        }
        if (strField === "intLanguageID") {
          const dicLanguage = (objFormOptions?.lstLanguages ?? []).find((dicOption) => dicOption.intID === Number(objValue));
          return {
            ...dicText,
            intLanguageID: Number(objValue),
            strLanguageName: dicLanguage?.strLabel ?? ""
          };
        }
        return { ...dicText, [strField]: objValue };
      })
    }));
  }

  function handleAddLanguageRow() {
    setDicForm((dicPrevious) => ensureTenantLanguageRows(dicPrevious));
  }

  function handleRemoveLanguageRow(strRowID: string) {
    setDicForm((dicPrevious) => ({
      ...dicPrevious,
      lstTexts: dicPrevious.lstTexts.filter((dicText) => dicText.strRowID !== strRowID)
    }));
  }

  async function translateTextRow(strRowID: string, intLanguageID: number) {
    const dicSelectedLanguage = (objFormOptions?.lstLanguages ?? []).find((dicLanguage) => dicLanguage.intID === intLanguageID);
    const strSourceComponentName = dicForm.strComponentName.trim();
    const strSourceComponentDescription = dicForm.strComponentDescription.trim();
    const strSourceSignature = `${strSourceComponentName}||${strSourceComponentDescription}`;

    if (!dicSelectedLanguage || intLanguageID === intDefaultLanguageID || !strSourceComponentName) {
      return;
    }

    const dicCurrentRow = dicForm.lstTexts.find((dicText) => dicText.strRowID === strRowID);
    const strLastTranslatedSource = (dicLastTranslatedSourceByRow[strRowID] ?? "").trim();
    const blnShouldTranslate =
      !dicCurrentRow?.strComponentName.trim()
      || strLastTranslatedSource !== strSourceSignature;

    if (!blnShouldTranslate) {
      return;
    }

    setDicTextTranslationLoading((dicPrevious) => ({ ...dicPrevious, [strRowID]: true }));
    try {
      const [strTranslatedName, strTranslatedDescription] = await Promise.all([
        salaryComponentService.translateSalaryComponentText(
          strSourceComponentName,
          intDefaultLanguageID,
          intLanguageID,
        ),
        strSourceComponentDescription
          ? salaryComponentService.translateSalaryComponentText(
              strSourceComponentDescription,
              intDefaultLanguageID,
              intLanguageID,
            )
          : Promise.resolve(""),
      ]);
      setDicForm((dicPrevious) => ({
        ...dicPrevious,
        lstTexts: dicPrevious.lstTexts.map((dicText) => dicText.strRowID === strRowID
          ? {
              ...dicText,
              intLanguageID,
              strLanguageName: dicSelectedLanguage.strLabel,
              strComponentName: strTranslatedName,
              strComponentDescription: strTranslatedDescription,
            }
          : dicText),
      }));
      setDicLastTranslatedSourceByRow((dicPrevious) => ({
        ...dicPrevious,
        [strRowID]: strSourceSignature,
      }));
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : t("request_failed", "Translation request failed."));
    } finally {
      setDicTextTranslationLoading((dicPrevious) => ({ ...dicPrevious, [strRowID]: false }));
    }
  }

  async function handleTranslateClick() {
    const dicSecondaryRow = dicForm.lstTexts[1];
    if (!dicSecondaryRow) {
      return;
    }
    await translateTextRow(dicSecondaryRow.strRowID, Number(dicSecondaryRow.intLanguageID));
  }

  useEffect(() => {
    if ((objFormOptions?.lstLanguages ?? []).length === 0) {
      return;
    }
    setDicForm((dicPrevious) => ensureTenantLanguageRows(dicPrevious));
  }, [intDefaultLanguageID, intSecondaryLanguageID, objFormOptions?.lstLanguages.length]);

  useEffect(() => {
    if (!objFormOptions) {
      return;
    }
    setDicForm((dicPrevious) => {
      const dicNext = syncLookupBackedFields(dicPrevious, objFormOptions);
      return haveLookupBackedFieldsChanged(dicPrevious, dicNext) ? dicNext : dicPrevious;
    });
  }, [objFormOptions, dicForm.intComponentCategoryID, dicForm.intComponentGroupID, dicForm.intCalcMethodID, dicForm.intRoundingRuleID, dicForm.intDefaultPeriodicityID, dicForm.intTaxTreatmentID, dicForm.intReimbursementTypeID, dicForm.intSettlementMethodID, dicForm.intClaimLimitTypeID, dicForm.intPayslipSectionID, dicForm.intLwpTreatmentID, dicForm.intLwpReducedAmountHandlingID]);

  useEffect(() => {
    setDicForm((dicPrevious) => {
      const strCategoryValue = resolveLookupCode(lstCategoryOptions, dicPrevious.intComponentCategoryID) || dicPrevious.strComponentCategory;
      const strReimbursementTypeValue = resolveLookupCode(lstReimbursementTypeOptions, dicPrevious.intReimbursementTypeID) || dicPrevious.strReimbursementType;
      const strSettlementMethodValue = resolveLookupCode(lstSettlementMethodOptions, dicPrevious.intSettlementMethodID) || dicPrevious.strSettlementMethod;
      const strPayslipSectionValue = resolveLookupCode(lstPayslipSections, dicPrevious.intPayslipSectionID) || dicPrevious.strPayslipSection;
      const blnReimbursementCategory = isCategory(strCategoryValue, "reimbursement");
      const blnFlexiBucketCategory = isCategory(strCategoryValue, "flexi bucket") || isCategory(strCategoryValue, "flexi basket");
      const blnDeductionCategory = isCategory(strCategoryValue, "deduction");
      const blnEmployerContributionCategory = isCategory(strCategoryValue, "employer contribution") || isCategory(strCategoryValue, "contribution");
      const blnEarningCategory = isCategory(strCategoryValue, "earning");
      const blnInformationCategory = isCategory(strCategoryValue, "information");
      const blnCtcProvisionCategory = isCategory(strCategoryValue, "ctc provision");
      const blnAllowCategoryPayslipSectionDefault = strMode === "add" && !strPayslipSectionValue;
      const dicNext = {
        ...dicPrevious,
        strComponentCategory: strCategoryValue,
        blnIsReimbursement: blnReimbursementCategory,
        blnIsEmployeeDeduction: blnDeductionCategory,
        blnIsEmployerContribution: blnEmployerContributionCategory,
      };
      const applyLookupValue = (
        strIDField: keyof SalaryComponentFormValues,
        strTextField: keyof SalaryComponentFormValues,
        lstOptions: SalaryComponentLookupOption[] | undefined,
        strValue: string,
      ) => {
        const dicOption = findLookupOptionByValue(lstOptions, strValue);
        (dicNext as Record<string, unknown>)[String(strIDField)] = dicOption?.intID ?? "";
        (dicNext as Record<string, unknown>)[String(strTextField)] = dicOption?.strValueCode ?? strValue;
      };
      const applyPayslipSectionDefault = (strValue: string) => {
        if (strMode !== "add" || blnPayslipSectionTouched || strPayslipSectionValue) {
          return;
        }
        applyLookupValue("intPayslipSectionID", "strPayslipSection", lstPayslipSections, strValue);
      };
      if (blnFlexiBucketCategory) {
        dicNext.strComponentGroup = "Benefits";
        dicNext.blnIsFlexiBenefit = true;
        dicNext.blnIncludedInCtc = true;
        dicNext.blnIsWages = false;
        dicNext.blnIncludeInPF = false;
        dicNext.blnIncludeInESIC = false;
        dicNext.blnIncludeInGratuity = false;
        dicNext.blnIncludeInRemuneration = false;
        dicNext.blnIncludeInPayslip = false;
        applyLookupValue("intPayslipSectionID", "strPayslipSection", lstPayslipSections, "");
        applyLookupValue("intLwpTreatmentID", "strLwpTreatmentCode", lstLwpTreatmentOptions, "none");
        dicNext.intLwpReducedAmountHandlingID = "";
        dicNext.strLwpReducedAmountHandlingCode = "NOT_APPLICABLE";
        dicNext.strLwpProrationFormula = "";
        applyLookupValue("intReimbursementTypeID", "strReimbursementType", lstReimbursementTypeOptions, "none");
        applyLookupValue("intSettlementMethodID", "strSettlementMethod", lstSettlementMethodOptions, "none");
        dicNext.blnRequiresBills = false;
        dicNext.blnExpenseDateRequired = true;
        dicNext.blnAllowPartialApproval = true;
        applyLookupValue("intClaimLimitTypeID", "strClaimLimitType", lstClaimLimitTypeOptions, "none");
        dicNext.strMonthlyLimitAmount = "";
        dicNext.strAnnualLimitAmount = "";
      } else if (blnReimbursementCategory && dicNext.blnIsFlexiBenefit) {
        applyLookupValue("intReimbursementTypeID", "strReimbursementType", lstReimbursementTypeOptions, "ctc_based");
        dicNext.blnIncludedInCtc = true;
        applyLookupValue("intSettlementMethodID", "strSettlementMethod", lstSettlementMethodOptions, "payroll");
        dicNext.blnIncludeInPayslip = true;
        applyPayslipSectionDefault("reimbursements");
      } else if (isCategory(strReimbursementTypeValue, "ctc_based")) {
        dicNext.blnIncludedInCtc = true;
        applyLookupValue("intSettlementMethodID", "strSettlementMethod", lstSettlementMethodOptions, "payroll");
        if (blnReimbursementCategory) {
          dicNext.blnIncludeInPayslip = true;
          applyPayslipSectionDefault("reimbursements");
        }
      } else if (isCategory(strReimbursementTypeValue, "non_ctc_based")) {
        dicNext.blnIncludedInCtc = false;
        applyLookupValue("intSettlementMethodID", "strSettlementMethod", lstSettlementMethodOptions, "finance");
        dicNext.blnIncludeInPayslip = false;
        applyLookupValue("intPayslipSectionID", "strPayslipSection", lstPayslipSections, "");
      }
      if (isCategory(strSettlementMethodValue, "finance")) {
        dicNext.blnAutoPushToPayroll = false;
        dicNext.blnFinanceSettlementRequired = true;
      } else if (isCategory(strSettlementMethodValue, "payroll")) {
        dicNext.blnFinanceSettlementRequired = false;
      }
      if (blnReimbursementCategory) {
        dicNext.blnIsWages = false;
        dicNext.blnIncludeInPF = false;
        dicNext.blnIncludeInESIC = false;
        dicNext.blnIncludeInGratuity = false;
        dicNext.blnIncludeInRemuneration = false;
      }
      if (blnDeductionCategory || blnEmployerContributionCategory) {
        dicNext.blnIsWages = false;
        dicNext.blnIncludeInPF = false;
        dicNext.blnIncludeInESIC = false;
        dicNext.blnIncludeInGratuity = false;
      }
      if (blnDeductionCategory) {
        dicNext.blnIncludedInCtc = false;
        dicNext.blnIncludeInRemuneration = false;
        // Default Show on Payslip to On only at the moment of switching into this category
        // (add mode), so a later manual toggle by the user isn't fought on the next effect run.
        if (strMode === "add" && !isCategory(dicPrevious.strComponentCategory, "deduction")) {
          dicNext.blnIncludeInPayslip = true;
        }
        applyPayslipSectionDefault("deductions");
      }
      if (blnEarningCategory) {
        dicNext.blnIncludedInCtc = true;
        // Default Show on Payslip to On only at the moment of switching into this category
        // (add mode), so a later manual toggle by the user isn't fought on the next effect run.
        if (strMode === "add" && !isCategory(dicPrevious.strComponentCategory, "earning")) {
          dicNext.blnIncludeInPayslip = true;
        }
        applyPayslipSectionDefault("earnings");
      }
      if (blnEmployerContributionCategory) {
        dicNext.blnIncludedInCtc = true;
        applyPayslipSectionDefault("employer contributions");
      }
      if (blnInformationCategory) {
        dicNext.blnIncludedInCtc = false;
        dicNext.blnIncludeInPF = false;
        dicNext.blnIncludeInESIC = false;
        dicNext.blnIncludeInGratuity = false;
        dicNext.blnIncludeInRemuneration = false;
        if (dicNext.blnIncludeInPayslip) {
          applyPayslipSectionDefault("information");
        }
      }
      if (blnCtcProvisionCategory) {
        dicNext.blnIncludedInCtc = true;
        dicNext.blnIsWages = false;
        dicNext.blnIncludeInPF = false;
        dicNext.blnIncludeInESIC = false;
        dicNext.blnIncludeInGratuity = false;
        dicNext.blnIncludeInRemuneration = false;
        // Default Show on Payslip to Off only at the moment of switching into this category
        // (add mode), so a later manual toggle by the user isn't fought on the next effect run.
        if (strMode === "add" && !isCategory(dicPrevious.strComponentCategory, "ctc provision")) {
          dicNext.blnIncludeInPayslip = false;
          applyLookupValue("intPayslipSectionID", "strPayslipSection", lstPayslipSections, "");
        }
      }
      if (!dicNext.blnIncludeInPayslip) {
        applyLookupValue("intPayslipSectionID", "strPayslipSection", lstPayslipSections, "");
      }
      if (!blnReimbursementCategory) {
        dicNext.blnIsFlexiBenefit = blnFlexiBucketCategory;
        dicNext.lstFlexiEligibilityRules = [];
        applyLookupValue("intReimbursementTypeID", "strReimbursementType", lstReimbursementTypeOptions, "none");
        applyLookupValue("intSettlementMethodID", "strSettlementMethod", lstSettlementMethodOptions, "none");
        dicNext.blnRequiresBills = false;
        dicNext.blnAutoPushToPayroll = false;
        dicNext.blnFinanceSettlementRequired = false;
        applyLookupValue("intClaimLimitTypeID", "strClaimLimitType", lstClaimLimitTypeOptions, "none");
        dicNext.strMonthlyLimitAmount = "";
        dicNext.strAnnualLimitAmount = "";
      }
      if (!blnFlexiBucketCategory) {
        dicNext.intResidualComponentID = blnReimbursementCategory ? "" : dicNext.intResidualComponentID;
      }
      if (dicNext.blnRequiresBills) {
        dicNext.blnProofRequired = true;
      }
      if (
        dicNext.strReimbursementType === dicPrevious.strReimbursementType
        && dicNext.blnIsFlexiBenefit === dicPrevious.blnIsFlexiBenefit
        && dicNext.blnIsReimbursement === dicPrevious.blnIsReimbursement
        && dicNext.blnIncludedInCtc === dicPrevious.blnIncludedInCtc
        && dicNext.strSettlementMethod === dicPrevious.strSettlementMethod
        && dicNext.blnAutoPushToPayroll === dicPrevious.blnAutoPushToPayroll
        && dicNext.blnFinanceSettlementRequired === dicPrevious.blnFinanceSettlementRequired
        && dicNext.blnProofRequired === dicPrevious.blnProofRequired
        && dicNext.blnIsEmployeeDeduction === dicPrevious.blnIsEmployeeDeduction
        && dicNext.blnIsEmployerContribution === dicPrevious.blnIsEmployerContribution
        && dicNext.blnIsWages === dicPrevious.blnIsWages
        && dicNext.strComponentGroup === dicPrevious.strComponentGroup
        && dicNext.blnIncludeInPayslip === dicPrevious.blnIncludeInPayslip
        && dicNext.strPayslipSection === dicPrevious.strPayslipSection
      ) {
        return dicPrevious;
      }
      return dicNext;
    });
  }, [blnPayslipSectionTouched, dicForm.intComponentCategoryID, dicForm.intReimbursementTypeID, dicForm.intSettlementMethodID, dicForm.intPayslipSectionID, dicForm.blnRequiresBills, dicForm.blnIncludeInPayslip, dicForm.blnIsFlexiBenefit, lstCategoryOptions, lstClaimLimitTypeOptions, lstPayslipSections, lstReimbursementTypeOptions, lstSettlementMethodOptions, lstLwpTreatmentOptions, strMode]);

  async function handleSave() {
    if (!blnCanSave) {
      return;
    }
    if (!dicForm.strComponentCode.trim() || !dicForm.strComponentName.trim() || !dicForm.strComponentCategory.trim() || !dicForm.strCalcMethod.trim()) {
      setStrError(t("salary_component_required_fields", "Component code, name, category, and calculation method are required."));
      return;
    }
    if (blnIsFlexiBucketCategory && !dicForm.intResidualComponentID) {
      setStrError(t("residual_component_required", "Residual Component is required for Flexi Bucket."));
      return;
    }
    if (dicForm.strReimbursementType === "non_ctc_based" && dicForm.blnIncludedInCtc) {
      setStrError(t("non_ctc_not_in_ctc", "Non-CTC reimbursement cannot be included in CTC."));
      return;
    }
    if (dicForm.strSettlementMethod === "finance" && dicForm.blnAutoPushToPayroll) {
      setStrError(t("finance_cannot_auto_push", "Finance settlement cannot auto-push to payroll."));
      return;
    }
    if (dicForm.blnIncludeInPayslip && !dicForm.strPayslipSection.trim()) {
      setStrError(t("payslip_section_required", "Payslip Section is required when Show on Payslip is enabled."));
      return;
    }
    if (dicForm.blnIncludeInPayslip && (!dicForm.strDisplayOrder.trim() || Number(dicForm.strDisplayOrder) <= 0)) {
      setStrError(t("display_order_required", "Display Order is required when Show on Payslip is enabled."));
      return;
    }
    if (blnShowLwpCustomFormula && !dicForm.strLwpProrationFormula.trim()) {
      setStrError(t("lwp_custom_formula_required", "Custom Proration Formula is required for custom LWP treatment."));
      return;
    }
    if (blnLwpReturnToResidualSelected && (objFormOptions?.lstResidualComponents ?? []).length === 0) {
      setStrError(t("lwp_return_to_residual_unavailable", "RETURN_TO_RESIDUAL requires an available residual component configuration."));
      return;
    }
    if (blnLwpReturnToResidualSelected && !dicForm.intResidualComponentID) {
      setStrError(t("lwp_residual_required", "A residual component must be selected to return reduced LWP amounts to it."));
      return;
    }
    if (blnShowPercentageCalculationFields) {
      if (!dicForm.intDefaultBasisComponentID) {
        setStrError(t("base_component_required", "Base Component is required for percentage calculation method."));
        return;
      }
      if (!dicForm.strDefaultPercentageValue.trim() || Number(dicForm.strDefaultPercentageValue) < 0) {
        setStrError(t("percentage_value_required", "Percentage value is required for percentage calculation method."));
        return;
      }
    }
    if (blnShowFormulaExpression && dicForm.strFormulaExpression.trim()) {
      const lstInvalidTokens = extractFormulaTokens(dicForm.strFormulaExpression)
        .filter((strToken) => !setAllowedFormulaTokens.has(strToken));
      if (lstInvalidTokens.length > 0) {
        setStrError(
          t(
            "formula_expression_invalid_code",
            `Formula Expression contains invalid code(s): ${lstInvalidTokens.join(", ")}. Use the info icon to view active salary component codes.`
          )
        );
        return;
      }
    }
    if (blnApplyMonthlyLimit && (!dicForm.strMonthlyLimitAmount.trim() || Number(dicForm.strMonthlyLimitAmount) <= 0)) {
      setStrError(t("monthly_limit_required", "Policy Monthly Limit Amount is required and must be greater than 0."));
      return;
    }
    if (blnApplyYearlyLimit && (!dicForm.strAnnualLimitAmount.trim() || Number(dicForm.strAnnualLimitAmount) <= 0)) {
      setStrError(t("yearly_limit_required", "Policy Yearly Limit Amount is required and must be greater than 0."));
      return;
    }
    if (blnIsFlexiReimbursement) {
      const setActiveQuestionIDs = new Set<number>();
      for (const dicRule of dicForm.lstFlexiEligibilityRules) {
        const objQuestion = dicFlexiEligibilityQuestionByID.get(Number(dicRule.intEligibilityQuestionID));
        if (!objQuestion) {
          setStrError(t("eligibility_question_required", "Eligibility Question is required for each rule row."));
          return;
        }
        if (!dicRule.strOperator.trim()) {
          setStrError(t("eligibility_operator_required", "Rule condition is required for each rule row."));
          return;
        }
        if (dicRule.blnIsActive) {
          if (setActiveQuestionIDs.has(objQuestion.intID)) {
            setStrError(t("eligibility_duplicate_question", "Cannot add duplicate active rule for the same eligibility question."));
            return;
          }
          setActiveQuestionIDs.add(objQuestion.intID);
        }
        if (objQuestion.strAnswerType === "boolean" && !dicRule.strExpectedValue.trim()) {
          setStrError(t("eligibility_boolean_expected_required", "Boolean questions require a required answer."));
          return;
        }
        if (objQuestion.strAnswerType === "number") {
          if (dicRule.strOperator === "between") {
            if (!dicRule.strMinValue.trim() || !dicRule.strMaxValue.trim()) {
              setStrError(t("eligibility_between_required", "Between rule condition requires both minimum and maximum values."));
              return;
            }
          } else if (["greater_than", "greater_than_or_equal", "less_than", "less_than_or_equal"].includes(dicRule.strOperator) && !dicRule.strMinValue.trim()) {
            setStrError(t("eligibility_number_threshold_required", "Number rules require a required value."));
            return;
          }
        }
        if (dicRule.strMultiplierMode !== "none" && (!dicRule.strMultiplierCap.trim() || Number(dicRule.strMultiplierCap) <= 0)) {
          setStrError(t("eligibility_multiplier_cap_required", "Multiplier Cap is required and must be greater than 0 when multiplier mode is enabled."));
          return;
        }
      }
    }
    setBlnSaving(true);
    setStrError("");
    try {
      const dicSavedRecord = strMode === "edit" && strSalaryComponentID
        ? await salaryComponentService.updateSalaryComponent(strSalaryComponentID, dicForm, objDetail?.intID)
        : await salaryComponentService.createSalaryComponent(dicForm);
      setObjDetail(dicSavedRecord);
      setDicForm((dicPrevious) => {
        const dicNextForm = toSalaryComponentFormValues(dicSavedRecord);
        return objFormOptions
          ? syncLookupBackedFields(dicNextForm, objFormOptions)
          : {
              ...dicPrevious,
              ...dicNextForm,
            };
      });
      setStrSuccess(
        strMode === "edit"
          ? t("salary_component_updated", "Salary component updated successfully.")
          : t("salary_component_created", "Salary component created successfully.")
      );
      if (strMode === "add") {
        objRouter.push(`/salary-components/edit/${dicSavedRecord.strRecordUUID}?backRoute=${encodeURIComponent(strResolvedBackRoute)}`);
      }
    } catch (objError) {
      setStrError(objError instanceof Error ? objError.message : "Unable to save salary component.");
    } finally {
      setBlnSaving(false);
    }
  }

  if (blnLoading || blnRightsLoading) {
    return (
      <Box data-controlid="salary-components.editor.loading.state" sx={{ minHeight: 360, display: "grid", placeItems: "center" }}>
        <Stack spacing={1.5} alignItems="center">
          <DottedLoader />
          <Typography sx={{ color: "#64748b" }}>{t("loading_salary_component_workspace", "Loading salary component workspace...")}</Typography>
        </Stack>
      </Box>
    );
  }

  if (!blnCanLoadWorkspace) {
    return (
      <Box className={styles.emptyState} data-controlid="salary-components.editor.access-denied.state">
        <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>
          {strMode === "add"
            ? t("access_denied_add", "Salary component create access is not available for your user group.")
            : t("access_denied", "Salary component access is not available for your user group.")}
        </Typography>
        <Typography sx={{ mt: 1, color: "#64748b" }}>
          {t("access_denied_help", "Contact your administrator if you need salary component access.")}
        </Typography>
        {strRightsError ? <Typography data-controlid="salary-components.editor.rights-error.message" sx={{ mt: 1, color: "#b45309", fontSize: "0.85rem" }}>{strRightsError}</Typography> : null}
      </Box>
    );
  }

  return (
    <Stack data-controlid="salary-components.editor.page" spacing={2.5} sx={{ height: "100%", overflow: "auto", pr: 0.5 }}>
      <Paper
        sx={{
          position: "sticky",
          top: 0,
          zIndex: 10,
          borderRadius: 0,
          px: 0,
          py: 0.5,
          border: 0,
          boxShadow: "none",
          bgcolor: "var(--app-bg-color)"
        }}
      >
        <Stack spacing={2}>
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1.5} alignItems={{ sm: "center" }}>
            <Box>
              <Breadcrumbs aria-label={t("salary_component_breadcrumb", "Salary component breadcrumb")} separator={<NavigateNextRoundedIcon sx={{ fontSize: 16 }} />} sx={{ fontSize: 13, py: 0.5, ml: "3px" }}>
                <Typography sx={{ fontSize: "inherit", color: "text.secondary" }}>{t("breadcrumb_salary", "Salary")}</Typography>
                <Link component={NextLink} href="/salary-components" data-controlid="salary-components.editor.breadcrumb.list.link" underline="hover" sx={{ color: "text.secondary", fontSize: "inherit" }}>{t("breadcrumb_salary_components", "Salary Components")}</Link>
                <Typography component="h1" aria-current="page" sx={{ fontSize: "inherit", fontWeight: 700, color: "#172554" }}>{strMode === "edit" ? t("breadcrumb_edit", "Edit") : strMode === "add" ? t("breadcrumb_add", "Add") : t("breadcrumb_view", "View")}</Typography>
              </Breadcrumbs>
            </Box>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25} sx={{ width: { xs: "100%", sm: "auto" } }}>
              <Button
                data-controlid="salary-components.editor.back.button"
                className={styles.secondaryButton}
                startIcon={<ArrowBackRoundedIcon />}
                onClick={() => objRouter.push(strResolvedBackRoute)}
                 sx={{
                  borderRadius: "14px",
                  height: 38,
                  minHeight: 38,
                  py: 0,
                  px: 2.25,
                  minWidth: 100,
                  fontSize: "0.9rem",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                  "& .MuiButton-startIcon": {
                    mr: 0.75,
                    "& svg": {
                      fontSize: "1rem"
                    }
                  }
                }}

              >
                {t("back_button", "Back")}
              </Button>
              {!blnExplicitViewMode ? (
                <Button
                  data-controlid="salary-components.editor.save.button"
                  className={styles.primaryButton}
                  startIcon={<SaveRoundedIcon />}
                  onClick={handleSave}
                  disabled={!blnCanSave || blnSaving}
                   sx={{
                    borderRadius: "14px",
                    height: 38,
                    minHeight: 38,
                    py: 0,
                    px: 2.25,
                    minWidth: 100,
                    fontSize: "0.9rem",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                    "& .MuiButton-startIcon": {
                      mr: 0.75,
                      "& svg": {
                        fontSize: "1rem"
                      }
                    }
                  }}

                >
                  {blnSaving ? t("saving", "Saving...") : t("save_button", "Save")}
                </Button>
              ) : null}
            </Stack>
          </Stack>

          {strError ? <Alert data-controlid="salary-components.editor.error.alert" severity="error" onClose={() => setStrError("")}>{strError}</Alert> : null}
          <AppToast strMessage={strSuccess} onClose={() => setStrSuccess("")} strControlId="salary-components.editor.success.alert" />
          {blnReadOnly ? <Alert data-controlid="salary-components.editor.read-only.alert" severity="info">{t("read_only_mode", blnExplicitViewMode ? "This salary component is open in view mode." : "You have view-only access for Salary Component.")}</Alert> : null}
        </Stack>
      </Paper>

      <Paper sx={{ borderRadius: "24px", p: 2.5, border: "1px solid rgba(148,163,184,0.18)" }}>
        <Stack
          direction={{ xs: "column", md: "row" }}
          justifyContent="space-between"
          alignItems={{ xs: "flex-start", md: "center" }}
          spacing={1}
          sx={{ mb: 1.5 }}
        >
          <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>{t("basic_information", "Basic Information")}</Typography>
          <FormControlLabel
            sx={{ m: 0 }}
            control={<ActiveStatusSwitch testId="salary-components.editor.active-component.switch" blnIsActive={dicForm.blnIsActive} onChange={(blnChecked) => updateRootField("blnIsActive", blnChecked)} disabled={blnFieldDisabled} />}
            label={t("active_component", "Active Component")}
          />
        </Stack>
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" } }}>
          <TextField
            required
            label={t("component_name", "Component Name")}
            value={dicForm.strComponentName}
            onChange={(objEvent) => syncEnglishComponentText(toNameCase(objEvent.target.value), dicForm.strComponentDescription)}
            disabled={blnFieldDisabled}
            fullWidth
            data-controlid="salary-components.editor.component-name.input"
            inputProps={buildInputTestIdProps("salary-components.editor.component-name.input")}
          />

          <CommonSearchableSelect
            required
            label={t("component_category", "Component Category")}
            value={dicForm.intComponentCategoryID}
            options={lstCategoryOptions.map((dicOption) => ({ ...dicOption, strLabel: getCategoryLabel(dicOption.strDisplayName) }))}
            onChange={(intValue) => handleLookupSelection(setDicForm, "intComponentCategoryID", "strComponentCategory", lstCategoryOptions, intValue)}
            disabled={blnFieldDisabled}
            fullWidth
            controlId="salary-components.editor.component-category.select"
          />
          <Box sx={{ display: "flex", flexDirection: "column", justifyContent: "flex-start", minWidth: 0, pt: 0 }}>
            <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1, minWidth: 0 }}>
              <Typography sx={{ fontSize: "0.75rem", lineHeight: "18px", color: "rgba(15, 23, 42, 0.6)", whiteSpace: "nowrap" }}>
                {t("ctc_treatment", "CTC Treatment")}:
              </Typography>
              <Chip
                size="small"
                color={blnDerivedIncludedInCtc ? "success" : "default"}
                label={blnDerivedIncludedInCtc ? t("included_in_ctc", "Included in CTC") : t("not_included_in_ctc", "Not Included in CTC")}
                sx={{ flexShrink: 0, height: 22, fontWeight: 700, "& .MuiChip-label": { px: 1, fontSize: "0.72rem" } }}
                data-controlid="salary-components.editor.ctc-treatment.chip"
              />
            </Box>
            <Typography sx={{ color: "#64748b", fontSize: "0.68rem", lineHeight: 1.3, mt: 0.5, whiteSpace: "nowrap" }}>
              {t("ctc_treatment_help_single_line", "Derived from component category and reimbursement configuration.")}
            </Typography>
          </Box>
          {!blnHideWageType ? (
            <Box sx={{ display: "flex", flexDirection: "column", justifyContent: "flex-start", minWidth: 0, pt: 0 }}>
              <Box sx={{ display: "flex", alignItems: "flex-start", flexWrap: "nowrap", gap: 1.5, minWidth: 0 }}>
                <Typography sx={{ fontSize: "0.75rem", lineHeight: "18px", color: "rgba(15, 23, 42, 0.6)", whiteSpace: "nowrap" }}>
                  {t("wage_type", "Wage Type")}
                </Typography>
                <RadioGroup
                  row
                  value={dicForm.blnIsWages ? "wages" : "nonWages"}
                  onChange={(objEvent) => updateRootField("blnIsWages", objEvent.target.value === "wages")}
                  sx={{ flexWrap: "nowrap", alignItems: "flex-start", mt: -0.5, "& .MuiFormControlLabel-root": { mr: 1.25, ml: 0 }, "& .MuiFormControlLabel-label": { fontSize: "0.875rem" }, "& .MuiRadio-root": { p: 0.5 } }}
                >
                  <FormControlLabel
                    value="wages"
                    control={<Radio disabled={blnWageTypeDisabled} inputProps={buildInputTestIdProps("salary-components.editor.wage-type.wages.radio")} />}
                    label={t("wages", getWageTypeLabel("wages"))}
                    disabled={blnWageTypeDisabled}
                  />
                  <FormControlLabel
                    value="nonWages"
                    control={<Radio disabled={blnWageTypeDisabled} inputProps={buildInputTestIdProps("salary-components.editor.wage-type.non-wages.radio")} />}
                    label={t("non_wages", getWageTypeLabel("nonWages"))}
                    disabled={blnWageTypeDisabled}
                  />
                </RadioGroup>
              </Box>
              <Typography sx={{ color: "#64748b", fontSize: "0.68rem", lineHeight: 1.3, mt: 0.5, whiteSpace: "nowrap" }}>
                {t("wage_type_help_single_line", "Is component considered part of wages for statutory calculations.")}
              </Typography>
            </Box>
          ) : null}
          <CommonSearchableSelect
            label={t("component_group", "Component Group")}
            value={dicForm.intComponentGroupID}
            options={lstGroupOptions.map((dicOption) => ({ ...dicOption, strLabel: dicOption.strDisplayName }))}
            onChange={(intValue) => handleLookupSelection(setDicForm, "intComponentGroupID", "strComponentGroup", lstGroupOptions, intValue)}
            placeholder={t("none", "None")}
            disabled={blnFieldDisabled || blnIsFlexiBucketCategory}
            fullWidth
            controlId="salary-components.editor.component-group.select"
          />
          <CommonSearchableSelect
            required
            label={t("payroll_processing_mode", "Payroll Processing Mode")}
            value={dicForm.intPayrollProcessingModeID}
            options={lstPayrollProcessingModeOptions.map((dicOption) => ({ ...dicOption, strLabel: dicOption.strDisplayName }))}
            onChange={(intValue) => handleLookupSelection(setDicForm, "intPayrollProcessingModeID", "strPayrollProcessingMode", lstPayrollProcessingModeOptions, intValue)}
            disabled={blnFieldDisabled}
            fullWidth
            controlId="salary-components.editor.payroll-processing-mode.select"
          />
          <TextField
            required
            label={t("component_code", "Component Code")}
            value={dicForm.strComponentCode}
            onChange={(objEvent) => updateRootField("strComponentCode", objEvent.target.value.toUpperCase())}
            disabled={blnFieldDisabled || strMode === "edit"}
            helperText={strMode === "edit"
              ? t("component_code_read_only_help_single_line", "Code can be entered during creation and is read-only after save.")
              : t("component_code_create_help", "Set the internal component code used for system references.")}
            fullWidth
            FormHelperTextProps={{
              sx: { fontSize: "0.68rem", whiteSpace: "nowrap" },
            }}
            data-controlid="salary-components.editor.component-code.input"
            inputProps={buildInputTestIdProps("salary-components.editor.component-code.input")}
          />
          <TextField
            label={t("description", "Description")}
            value={dicForm.strComponentDescription}
            onChange={(objEvent) => syncEnglishComponentText(dicForm.strComponentName, objEvent.target.value)}
            disabled={blnFieldDisabled}
            fullWidth
            data-controlid="salary-components.editor.description.input"
            inputProps={buildInputTestIdProps("salary-components.editor.description.input")}
          />
        </Box>
      </Paper>

      <Paper sx={{ borderRadius: "24px", p: 2.5, border: "1px solid rgba(148,163,184,0.18)" }}>
        <Typography sx={{ fontWeight: 800, color: "#0f172a", mb: 1.5 }}>{t("calculation_setup", "Calculation Setup")}</Typography>
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" } }}>
          <CommonSearchableSelect
            required
            label={t("calculation_method", "Calculation Method")}
            value={dicForm.intCalcMethodID}
            options={lstCalcMethodOptions.map((dicOption) => ({ ...dicOption, strLabel: dicOption.strDisplayName }))}
            onChange={(intValue) => handleCalculationMethodSelection(intValue)}
            disabled={blnFieldDisabled}
            helperText={t("calculation_method_help", "Defines how the component amount is calculated.")}
            fullWidth
            controlId="salary-components.editor.calculation-method.select"
          />
          <CommonSearchableSelect
            label={t("rounding_rule", "Rounding Rule")}
            value={dicForm.intRoundingRuleID}
            options={lstRoundingRuleOptions.map((dicOption) => ({ ...dicOption, strLabel: dicOption.strDisplayName }))}
            onChange={(intValue) => handleLookupSelection(setDicForm, "intRoundingRuleID", "strRoundingRule", lstRoundingRuleOptions, intValue)}
            disabled={blnFieldDisabled}
            fullWidth
            controlId="salary-components.editor.rounding-rule.select"
          />
          <CommonSearchableSelect
            label={t("default_periodicity", "Default Periodicity")}
            value={dicForm.intDefaultPeriodicityID}
            options={lstDefaultPeriodicityOptions.map((dicOption) => ({ ...dicOption, strLabel: dicOption.strDisplayName }))}
            onChange={(intValue) => handleLookupSelection(setDicForm, "intDefaultPeriodicityID", "strDefaultPeriodicity", lstDefaultPeriodicityOptions, intValue)}
            disabled={blnFieldDisabled}
            fullWidth
            controlId="salary-components.editor.default-periodicity.select"
          />
          <CommonSearchableSelect
            label={t("tax_treatment", "Tax Treatment")}
            value={dicForm.intTaxTreatmentID}
            options={lstTaxTreatmentOptions.map((dicOption) => ({ ...dicOption, strLabel: getTaxTreatmentLabel(dicOption.strDisplayName) }))}
            onChange={(intValue) => handleLookupSelection(setDicForm, "intTaxTreatmentID", "strTaxTreatment", lstTaxTreatmentOptions, intValue)}
            placeholder={t("none", "None")}
            disabled={blnFieldDisabled}
            fullWidth
            controlId="salary-components.editor.tax-treatment.select"
          />
          {blnShowPercentageCalculationFields ? (
            <CommonSearchableSelect
              required
              label={t("base_component", "Base Component")}
              value={dicForm.intDefaultBasisComponentID}
              options={(objFormOptions?.lstDependencyComponents ?? []).filter((dicOption) => dicOption.intID !== objDetail?.intID)}
              onChange={(intValue) => updateRootField("intDefaultBasisComponentID", intValue)}
              placeholder={t("select", "Select")}
              disabled={blnFieldDisabled}
              fullWidth
              controlId="salary-components.editor.default-basis-component.select"
            />
          ) : null}
          {blnShowPercentageCalculationFields ? (
            <TextField
              required
              type="number"
              label={t("percentage_value", "%")}
              value={dicForm.strDefaultPercentageValue}
              onChange={(objEvent) => updateRootField("strDefaultPercentageValue", objEvent.target.value)}
              disabled={blnFieldDisabled}
              fullWidth
              data-controlid="salary-components.editor.default-percentage-value.input"
              inputProps={{ ...buildInputTestIdProps("salary-components.editor.default-percentage-value.input"), min: 0, step: "0.01" }}
            />
          ) : null}
          {blnShowFormulaExpression ? (
            <Box sx={{ gridColumn: { xs: "1 / -1", md: "span 1" } }}>
              {(() => {
                const objFormulaHelpTooltip = (
                  <Stack spacing={0.5}>
                    <Typography sx={{ fontSize: "0.72rem", fontWeight: 800 }}>
                      {t("formula_variables_title", "Available formula codes")}
                    </Typography>
                    {lstAllowedFormulaTokens.length > 0 ? (
                      <Stack spacing={0.25}>
                        {Array.from({ length: Math.ceil(lstAllowedFormulaTokens.length / 5) }, (_, intIndex) =>
                          lstAllowedFormulaTokens.slice(intIndex * 5, intIndex * 5 + 5)
                        ).map((lstCodeRow, intIndex) => (
                          <Typography key={`formula-code-row-${intIndex}`} sx={{ fontSize: "0.7rem", lineHeight: 1.35 }}>
                            {lstCodeRow.join(", ")}
                          </Typography>
                        ))}
                      </Stack>
                    ) : (
                      <Typography sx={{ fontSize: "0.7rem", lineHeight: 1.45 }}>
                        {t("no_active_formula_codes", "No active salary component codes available.")}
                      </Typography>
                    )}
                    <Typography sx={{ fontSize: "0.7rem", fontWeight: 700 }}>
                      {t("formula_example_label", "Example")}: DEEMED_WAGE_BASE * 0.08
                    </Typography>
                  </Stack>
                );
                return (
                  <TextField
                    label={t("formula_expression", "Formula Expression")}
                    value={dicForm.strFormulaExpression}
                    onChange={(objEvent) => updateRootField("strFormulaExpression", objEvent.target.value)}
                    disabled={blnFieldDisabled}
                    fullWidth
                    data-controlid="salary-components.editor.formula-expression.input"
                    InputProps={{
                      endAdornment: (
                        <InputAdornment position="end">
                          <Tooltip
                            title={objFormulaHelpTooltip}
                            arrow
                            enterTouchDelay={0}
                            slotProps={{
                              tooltip: {
                                sx: {
                                  borderRadius: 0
                                }
                              },
                              arrow: {
                                sx: {
                                  "&::before": {
                                    borderRadius: 0
                                  }
                                }
                              }
                            }}
                          >
                            <IconButton
                              size="small"
                              edge="end"
                              disabled={blnFieldDisabled}
                              data-controlid="salary-components.editor.formula-expression.info-button"
                              aria-label={t("show_formula_codes", "Show formula codes")}
                              sx={{ color: "#64748b", mr: -0.5 }}
                            >
                              <InfoOutlinedIcon sx={{ fontSize: "0.95rem" }} />
                            </IconButton>
                          </Tooltip>
                        </InputAdornment>
                      ),
                    }}
                    inputProps={buildInputTestIdProps("salary-components.editor.formula-expression.input")}
                  />
                );
              })()}
              <Typography sx={{ color: "#64748b", fontSize: "0.82rem", mt: 0.75, lineHeight: 1.5 }}>
                {t("formula_expression_help", "Applicable only for formula-based calculation methods. Use active salary component codes and DEEMED_WAGE_BASE. Example: DEEMED_WAGE_BASE * 0.08")}
              </Typography>
            </Box>
          ) : null}
        </Box>
        {blnShowManualCalculationHelp ? (
          <Typography sx={{ color: "#64748b", fontSize: "0.9rem", mt: 1.5 }}>
            {t("manual_calculation_help", "Amount will be configured in Salary Structure / Employee Salary.")}
          </Typography>
        ) : null}
      </Paper>

      {blnShowFlexiBucketConfiguration ? (
        <Paper sx={{ borderRadius: "24px", p: 2.5, border: "1px solid rgba(148,163,184,0.18)" }}>
          <Typography sx={{ fontWeight: 800, color: "#0f172a", mb: 1.5 }}>{t("flexi_bucket_settings", "Flexi Bucket Settings")}</Typography>
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "minmax(320px, 420px)" }, alignItems: "start" }}>
            <CommonSearchableSelect
              required
              label={t("residual_component", "Residual Component")}
              value={dicForm.intResidualComponentID}
              options={(objFormOptions?.lstResidualComponents ?? []).filter((dicOption) => dicOption.intID !== objDetail?.intID)}
              onChange={(intValue) => updateRootField("intResidualComponentID", intValue)}
              placeholder={t("none", "None")}
              disabled={blnFieldDisabled}
              fullWidth
              controlId="salary-components.editor.residual-component.select"
            />
          </Box>
        </Paper>
      ) : null}

      {blnShowFlexiReimbursementConfiguration ? (
        <Paper sx={{ borderRadius: "24px", p: 2.5, border: "1px solid rgba(148,163,184,0.18)" }}>
          <Typography sx={{ fontWeight: 800, color: "#0f172a", mb: 1.5 }}>{t("reimbursement_configuration", "Reimbursement Configuration")}</Typography>
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "minmax(220px, 0.9fr) repeat(5, minmax(0, 1fr))" }, alignItems: "start" }}>
            <FormControlLabel sx={{ m: 0, minHeight: 56, alignItems: "center" }} control={<Switch checked={dicForm.blnIsFlexiBenefit} onChange={(objEvent) => setDicForm((dicPrevious) => ({
              ...dicPrevious,
              blnIsFlexiBenefit: objEvent.target.checked,
              intReimbursementTypeID: objEvent.target.checked ? (findLookupOptionByValue(lstReimbursementTypeOptions, "ctc_based")?.intID ?? "") : "",
              strReimbursementType: objEvent.target.checked ? "ctc_based" : "none",
              intSettlementMethodID: objEvent.target.checked ? (findLookupOptionByValue(lstSettlementMethodOptions, "payroll")?.intID ?? "") : "",
              strSettlementMethod: objEvent.target.checked ? "payroll" : "none",
            }))} disabled={blnFieldDisabled} inputProps={buildInputTestIdProps("salary-components.editor.is-flexi-benefit.switch")} />} label={t("is_flexi_reimbursement", blnIsReimbursementCategory ? "Is Flexi Reimbursement" : "Is Flexi Benefit")} />
            <CommonSearchableSelect
              label={t("reimbursement_type", "Reimbursement Type")}
              value={dicForm.intReimbursementTypeID}
              options={lstReimbursementTypeOptions.map((dicOption) => ({ ...dicOption, strLabel: t(`reimbursement_type_${dicOption.strValueCode}`, dicOption.strDisplayName) }))}
              onChange={(intValue) => handleLookupSelection(setDicForm, "intReimbursementTypeID", "strReimbursementType", lstReimbursementTypeOptions, intValue)}
              placeholder={t("select", "Select")}
              disabled={blnFieldDisabled || !dicForm.blnIsReimbursement || blnIsFlexiReimbursement}
              fullWidth
              controlId="salary-components.editor.reimbursement-type.select"
            />
            <CommonSearchableSelect
              label={t("settlement_method", "Settlement Method")}
              value={dicForm.intSettlementMethodID}
              options={lstSettlementMethodOptions.map((dicOption) => ({ ...dicOption, strLabel: t(`settlement_method_${dicOption.strValueCode}`, dicOption.strDisplayName) }))}
              onChange={(intValue) => handleLookupSelection(setDicForm, "intSettlementMethodID", "strSettlementMethod", lstSettlementMethodOptions, intValue)}
              placeholder={t("select", "Select")}
              disabled={blnFieldDisabled || blnIsFlexiReimbursement || dicForm.intReimbursementTypeID !== ""}
              fullWidth
              controlId="salary-components.editor.settlement-method.select"
            />
            <TextField
              select
              label={t("applicable_for_which_tax_regime", "Applicable For Which Tax Regime")}
              value={dicForm.intApplicableForWhichTaxRegime}
              onChange={(objEvent) => updateRootField("intApplicableForWhichTaxRegime", Number(objEvent.target.value) as SalaryComponentFormValues["intApplicableForWhichTaxRegime"])}
              disabled={blnFieldDisabled}
              fullWidth
              {...buildSelectTestIdProps("salary-components.editor.applicable-tax-regime.select")}
            >
              {lstTaxRegimeApplicabilityOptions.map((dicOption) => (
                <MenuItem key={dicOption.value} value={dicOption.value} data-controlid={`salary-components.editor.applicable-tax-regime.${dicOption.value}.option`}>
                  {t(`applicable_tax_regime_${dicOption.value}`, dicOption.label)}
                </MenuItem>
              ))}
            </TextField>
            <Box sx={{ display: "grid", gap: 1.25 }}>
              <FormControlLabel control={<Switch checked={blnApplyMonthlyLimit} onChange={(objEvent) => updateClaimLimitToggle("monthly", objEvent.target.checked)} disabled={blnFieldDisabled} inputProps={buildInputTestIdProps("salary-components.editor.apply-monthly-limit.switch")} />} label={t("apply_policy_monthly_limit", "Apply Policy Monthly Limit")} />
              {blnApplyMonthlyLimit ? (
                <TextField
                  type="number"
                  label={t("policy_monthly_limit_amount", "Policy Monthly Limit Amount")}
                  value={dicForm.strMonthlyLimitAmount}
                  onChange={(objEvent) => updateRootField("strMonthlyLimitAmount", objEvent.target.value)}
                  disabled={blnFieldDisabled}
                  fullWidth
                  data-controlid="salary-components.editor.monthly-limit-amount.input"
                  inputProps={{ ...buildInputTestIdProps("salary-components.editor.monthly-limit-amount.input"), min: 0, step: "0.01" }}
                />
              ) : null}
            </Box>
            <Box sx={{ display: "grid", gap: 1.25 }}>
              <FormControlLabel control={<Switch checked={blnApplyYearlyLimit} onChange={(objEvent) => updateClaimLimitToggle("yearly", objEvent.target.checked)} disabled={blnFieldDisabled} inputProps={buildInputTestIdProps("salary-components.editor.apply-yearly-limit.switch")} />} label={t("apply_policy_yearly_limit", "Apply Policy Yearly Limit")} />
              {blnApplyYearlyLimit ? (
                <TextField
                  type="number"
                  label={t("policy_yearly_limit_amount", "Policy Yearly Limit Amount")}
                  value={dicForm.strAnnualLimitAmount}
                  onChange={(objEvent) => updateRootField("strAnnualLimitAmount", objEvent.target.value)}
                  disabled={blnFieldDisabled}
                  fullWidth
                  data-controlid="salary-components.editor.annual-limit-amount.input"
                  inputProps={{ ...buildInputTestIdProps("salary-components.editor.annual-limit-amount.input"), min: 0, step: "0.01" }}
                />
              ) : null}
            </Box>
          </Box>
          <Typography sx={{ color: "#64748b", fontSize: "0.86rem", mt: 1.25 }}>
            {t("policy_limit_help", "These are organisation-level maximum limits. Salary Structure or Employee Salary can define lower employee-specific entitlement.")}
          </Typography>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" },
              gap: { xs: 1.25, md: 1.5 },
              mt: 1.5,
              width: "100%",
            }}
          >
            <FormControlLabel sx={{ m: 0 }} control={<Switch size="small" checked={dicForm.blnRequiresBills} onChange={(objEvent) => updateRootField("blnRequiresBills", objEvent.target.checked)} disabled={blnFieldDisabled} inputProps={buildInputTestIdProps("salary-components.editor.requires-bills.switch")} />} label={t("bill_document_required", "Bill / Document Required")} />
            {blnShowExpenseDateRequired ? <FormControlLabel sx={{ m: 0 }} control={<Switch size="small" checked={dicForm.blnExpenseDateRequired} onChange={(objEvent) => updateRootField("blnExpenseDateRequired", objEvent.target.checked)} disabled={blnFieldDisabled} inputProps={buildInputTestIdProps("salary-components.editor.expense-date-required.switch")} />} label={t("expense_date_required", "Expense Date Required")} /> : null}
            <FormControlLabel sx={{ m: 0 }} control={<Switch size="small" checked={dicForm.blnAllowPartialApproval} onChange={(objEvent) => updateRootField("blnAllowPartialApproval", objEvent.target.checked)} disabled={blnFieldDisabled} inputProps={buildInputTestIdProps("salary-components.editor.allow-partial-approval.switch")} />} label={t("allow_partial_approval", "Allow Partial Approval")} />
          </Box>
        </Paper>
      ) : null}

      {blnIsFlexiReimbursement ? (
        <Paper sx={{ borderRadius: "24px", p: 2.5, border: "1px solid rgba(148,163,184,0.18)" }}>
          <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" spacing={1.5} sx={{ mb: 1.5 }}>
            <Box>
              <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>{t("flexi_eligibility_rules", "Flexi Eligibility Rules")}</Typography>
              <Typography sx={{ color: "#64748b", fontSize: "0.9rem", mt: 0.4 }}>
                {t("flexi_eligibility_rules_help", "Define employee eligibility conditions for this Flexi reimbursement. Components without eligibility rules are available by default if allowed in salary structure.")}
              </Typography>
              <Typography sx={{ color: "#64748b", fontSize: "0.86rem", mt: 0.75 }}>
                {t("flexi_eligibility_rules_note", "Eligibility is evaluated during ESS Flexi Declaration. Ineligible components will be hidden or disabled based on this rule.")}
              </Typography>
            </Box>
            <Button
              className={styles.secondaryButton}
              startIcon={<AddRoundedIcon />}
              onClick={handleAddFlexiEligibilityRule}
              disabled={blnFieldDisabled}
              data-controlid="salary-components.editor.flexi-eligibility.add-rule.button"
              sx={{
                alignSelf: { xs: "stretch", md: "flex-start" },
                borderRadius: "14px",
                height: 38,
                minHeight: 38,
                px: 2.25,
                py: 0,
                whiteSpace: "nowrap",
              }}
            >
              {t("add_rule", "Add Rule")}
            </Button>
          </Stack>
          {dicForm.lstFlexiEligibilityRules.length === 0 ? (
            <Alert severity="info">{t("flexi_eligibility_rules_empty", "No eligibility rules configured. This component will be available by default when allowed in salary structure.")}</Alert>
          ) : (
            <Stack spacing={1.5}>
              {dicForm.lstFlexiEligibilityRules.map((dicRule) => {
                const objQuestion = dicFlexiEligibilityQuestionByID.get(Number(dicRule.intEligibilityQuestionID));
                const lstSelectOptions = Array.isArray(objQuestion?.objOptionJSON) ? objQuestion.objOptionJSON : [];
                const blnBooleanQuestion = objQuestion?.strAnswerType === "boolean";
                const blnNumberQuestion = objQuestion?.strAnswerType === "number";
                const blnSelectQuestion = objQuestion?.strAnswerType === "select";
                const lstRuleConditionOptions = getRuleConditionOptions(objQuestion?.strAnswerType);
                return (
                  <Box key={dicRule.strRowID} data-controlid="salary-components.editor.flexi-eligibility.rule.row" data-row-key={dicRule.strRowID} sx={{ border: "1px solid rgba(203,213,225,0.8)", borderRadius: "18px", p: 1.5, background: "#f8fafc" }}>
                    <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" spacing={1}>
                      <Typography sx={{ fontWeight: 700, color: "#0f172a" }}>{t("rule_title", "Rule")}</Typography>
                      <Button color="error" startIcon={<DeleteOutlineRoundedIcon />} onClick={() => handleRemoveFlexiEligibilityRule(dicRule.strRowID)} disabled={blnFieldDisabled} data-controlid="salary-components.editor.flexi-eligibility.remove-rule.button" data-row-key={dicRule.strRowID}>
                        {t("remove_rule", "Remove Rule")}
                      </Button>
                    </Stack>
                    <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" }, mt: 1.25 }}>
                      <CommonSearchableSelect
                        label={t("eligibility_question", "Eligibility Question")}
                        value={dicRule.intEligibilityQuestionID}
                        options={lstFlexiEligibilityQuestions.map((dicQuestion) => ({ ...dicQuestion, strLabel: resolveEligibilityQuestionLabel(dicQuestion, intDefaultLanguageID) }))}
                        onChange={(intValue) => updateFlexiEligibilityRule(dicRule.strRowID, "intEligibilityQuestionID", intValue)}
                        placeholder={t("select", "Select")}
                        disabled={blnFieldDisabled}
                        fullWidth
                        controlId="salary-components.editor.flexi-eligibility.question.select"
                      />
                      <TextField select label={t("rule_condition", "Rule Condition")} value={dicRule.strOperator} onChange={(objEvent) => updateFlexiEligibilityRule(dicRule.strRowID, "strOperator", objEvent.target.value)} disabled={blnFieldDisabled || !objQuestion} fullWidth data-controlid="salary-components.editor.flexi-eligibility.condition.select" inputProps={{ ...buildInputTestIdProps("salary-components.editor.flexi-eligibility.condition.select"), "data-row-key": dicRule.strRowID }}>
                        {lstRuleConditionOptions.map((dicOption) => (
                          <MenuItem key={dicOption.value} value={dicOption.value} data-controlid={`salary-components.editor.flexi-eligibility.condition.${normalizeSelectToken(dicOption.value)}.option`}>{t(`eligibility_rule_condition_${dicOption.value}`, dicOption.label)}</MenuItem>
                        ))}
                      </TextField>
                      {blnBooleanQuestion ? (
                        <TextField select label={t("required_answer", "Required Answer")} value={dicRule.strExpectedValue} onChange={(objEvent) => updateFlexiEligibilityRule(dicRule.strRowID, "strExpectedValue", objEvent.target.value)} disabled={blnFieldDisabled} fullWidth data-controlid="salary-components.editor.flexi-eligibility.boolean-answer.select" inputProps={{ ...buildInputTestIdProps("salary-components.editor.flexi-eligibility.boolean-answer.select"), "data-row-key": dicRule.strRowID }}>
                          <MenuItem value="" data-controlid="salary-components.editor.flexi-eligibility.boolean-answer.select.option">{t("select", "Select")}</MenuItem>
                          <MenuItem value="true" data-controlid="salary-components.editor.flexi-eligibility.boolean-answer.true.option">{t("yes", "Yes")}</MenuItem>
                          <MenuItem value="false" data-controlid="salary-components.editor.flexi-eligibility.boolean-answer.false.option">{t("no", "No")}</MenuItem>
                        </TextField>
                      ) : null}
                      {blnSelectQuestion ? (
                        <AutoSelectSingleOption
                          lstValues={lstSelectOptions.map((objOption) => (typeof objOption === "string" ? objOption : String((objOption as { value?: string; label?: string }).value ?? (objOption as { label?: string }).label ?? ""))).filter((strValue) => strValue !== "")}
                          value={dicRule.strExpectedValue}
                          onSelect={(strValue) => updateFlexiEligibilityRule(dicRule.strRowID, "strExpectedValue", strValue)}
                          blnDisabled={blnFieldDisabled}
                        />
                      ) : null}
                      {blnSelectQuestion ? (
                        <TextField select={lstSelectOptions.length > 0} label={t("required_answer", "Required Answer")} value={dicRule.strExpectedValue} onChange={(objEvent) => updateFlexiEligibilityRule(dicRule.strRowID, "strExpectedValue", objEvent.target.value)} disabled={blnFieldDisabled} fullWidth InputProps={{ endAdornment: lstSelectOptions.length > 0 ? selectClearAdornment(dicRule.strExpectedValue, () => updateFlexiEligibilityRule(dicRule.strRowID, "strExpectedValue", ""), blnFieldDisabled, t("required_answer", "Required Answer")) : undefined }} data-controlid="salary-components.editor.flexi-eligibility.select-answer.input" inputProps={{ ...buildInputTestIdProps("salary-components.editor.flexi-eligibility.select-answer.input"), "data-row-key": dicRule.strRowID }}>
                          {lstSelectOptions.length > 0 ? <MenuItem value="" data-controlid="salary-components.editor.flexi-eligibility.select-answer.select.option">{t("select", "Select")}</MenuItem> : null}
                          {lstSelectOptions.map((objOption) => {
                            const strOptionLabel = typeof objOption === "string" ? objOption : String((objOption as { label?: string; value?: string }).label ?? (objOption as { value?: string }).value ?? "");
                            const strOptionValue = typeof objOption === "string" ? objOption : String((objOption as { value?: string; label?: string }).value ?? (objOption as { label?: string }).label ?? "");
                            return <MenuItem key={strOptionValue} value={strOptionValue} data-controlid={`salary-components.editor.flexi-eligibility.select-answer.${normalizeSelectToken(strOptionValue)}.option`}>{strOptionLabel}</MenuItem>;
                          })}
                        </TextField>
                      ) : null}
                      {blnNumberQuestion ? (
                        <>
                          <TextField label={dicRule.strOperator === "between" ? t("minimum_value", "Minimum Value") : t("required_value", "Required Value")} value={dicRule.strMinValue} onChange={(objEvent) => updateFlexiEligibilityRule(dicRule.strRowID, "strMinValue", objEvent.target.value)} disabled={blnFieldDisabled} fullWidth data-controlid="salary-components.editor.flexi-eligibility.min-value.input" inputProps={{ ...buildInputTestIdProps("salary-components.editor.flexi-eligibility.min-value.input"), "data-row-key": dicRule.strRowID }} />
                          {dicRule.strOperator === "between" ? <TextField label={t("maximum_value", "Maximum Value")} value={dicRule.strMaxValue} onChange={(objEvent) => updateFlexiEligibilityRule(dicRule.strRowID, "strMaxValue", objEvent.target.value)} disabled={blnFieldDisabled} fullWidth data-controlid="salary-components.editor.flexi-eligibility.max-value.input" inputProps={{ ...buildInputTestIdProps("salary-components.editor.flexi-eligibility.max-value.input"), "data-row-key": dicRule.strRowID }} /> : null}
                        </>
                      ) : null}
                      <TextField select label={t("multiplier", "Multiplier")} value={dicRule.strMultiplierMode} onChange={(objEvent) => updateFlexiEligibilityRule(dicRule.strRowID, "strMultiplierMode", objEvent.target.value)} disabled={blnFieldDisabled} fullWidth data-controlid="salary-components.editor.flexi-eligibility.multiplier.select" inputProps={{ ...buildInputTestIdProps("salary-components.editor.flexi-eligibility.multiplier.select"), "data-row-key": dicRule.strRowID }}>
                        {["none", "by_answer_value", "by_dependent_child_count"].map((strMode) => (
                          <MenuItem key={strMode} value={strMode} data-controlid={`salary-components.editor.flexi-eligibility.multiplier.${normalizeSelectToken(strMode)}.option`}>{strMode}</MenuItem>
                        ))}
                      </TextField>
                      {dicRule.strMultiplierMode !== "none" ? <TextField label={t("multiplier_cap", "Multiplier Cap")} value={dicRule.strMultiplierCap} onChange={(objEvent) => updateFlexiEligibilityRule(dicRule.strRowID, "strMultiplierCap", objEvent.target.value)} disabled={blnFieldDisabled} fullWidth data-controlid="salary-components.editor.flexi-eligibility.multiplier-cap.input" inputProps={{ ...buildInputTestIdProps("salary-components.editor.flexi-eligibility.multiplier-cap.input"), "data-row-key": dicRule.strRowID }} /> : null}
                      <TextField select label={t("when_not_eligible", "When not eligible")} value={dicRule.strIneligibleBehavior} onChange={(objEvent) => updateFlexiEligibilityRule(dicRule.strRowID, "strIneligibleBehavior", objEvent.target.value)} disabled={blnFieldDisabled} fullWidth data-controlid="salary-components.editor.flexi-eligibility.ineligible-behavior.select" inputProps={{ ...buildInputTestIdProps("salary-components.editor.flexi-eligibility.ineligible-behavior.select"), "data-row-key": dicRule.strRowID }}>
                        <MenuItem value="show_disabled" data-controlid="salary-components.editor.flexi-eligibility.ineligible-behavior.show-disabled.option">{t("show_disabled", "Show disabled")}</MenuItem>
                        <MenuItem value="hide" data-controlid="salary-components.editor.flexi-eligibility.ineligible-behavior.hide.option">{t("hide", "Hide")}</MenuItem>
                      </TextField>
                      <TextField label={t("failure_message", "Failure Message")} value={dicRule.strFailureMessage} onChange={(objEvent) => updateFlexiEligibilityRule(dicRule.strRowID, "strFailureMessage", objEvent.target.value)} disabled={blnFieldDisabled} fullWidth data-controlid="salary-components.editor.flexi-eligibility.failure-message.input" inputProps={{ ...buildInputTestIdProps("salary-components.editor.flexi-eligibility.failure-message.input"), "data-row-key": dicRule.strRowID } as InputHTMLAttributes<HTMLInputElement>} />
                    </Box>
                    <Box sx={{ display: "flex", gap: 2, mt: 1.25, flexWrap: "wrap" }}>
                      <FormControlLabel control={<Switch size="small" checked={dicRule.blnIsRequired} onChange={(objEvent) => updateFlexiEligibilityRule(dicRule.strRowID, "blnIsRequired", objEvent.target.checked)} disabled={blnFieldDisabled} inputProps={{ ...buildInputTestIdProps("salary-components.editor.flexi-eligibility.required.switch"), "data-row-key": dicRule.strRowID } as InputHTMLAttributes<HTMLInputElement>} />} label={t("required", "Required")} />
                      <FormControlLabel control={<Switch size="small" checked={dicRule.blnIsActive} onChange={(objEvent) => updateFlexiEligibilityRule(dicRule.strRowID, "blnIsActive", objEvent.target.checked)} disabled={blnFieldDisabled} inputProps={{ ...buildInputTestIdProps("salary-components.editor.flexi-eligibility.active.switch"), "data-row-key": dicRule.strRowID } as InputHTMLAttributes<HTMLInputElement>} />} label={t("active", "Active")} />
                    </Box>
                    {objQuestion ? <Typography sx={{ color: "#64748b", fontSize: "0.84rem", mt: 1 }}>{resolveEligibilityQuestionHelpText(objQuestion, intDefaultLanguageID)}</Typography> : null}
                  </Box>
                );
              })}
            </Stack>
          )}
        </Paper>
      ) : null}

      {blnShowFlagsSection ? (
      <Paper sx={{ borderRadius: "24px", p: 2.5, border: "1px solid rgba(148,163,184,0.18)" }}>
        <Typography sx={{ fontWeight: 800, color: "#0f172a", mb: 1.5 }}>{t("statutory_and_payroll_flags", "Statutory & Payroll Flags")}</Typography>
        <Box sx={{ border: "1px solid rgba(203,213,225,0.8)", borderRadius: "18px", overflow: "hidden", background: "#fff" }}>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: `repeat(${(blnShowPayrollProcessingGroup ? 1 : 0) + (blnShowContributionTypeGroup ? 1 : 0) + (blnShowStatutoryFlags ? 1 : 0)}, minmax(0, 1fr))` }, borderBottom: "1px solid rgba(203,213,225,0.8)" }}>
            {blnShowStatutoryFlags ? (
              <Box sx={{ px: 3, py: 2 }}>
                <Typography sx={{ fontWeight: 800, color: "#334155" }}>{t("statutory", "Statutory")}</Typography>
              </Box>
            ) : null}
            {blnShowPayrollProcessingGroup ? (
              <Box sx={{ px: 3, py: 2 }}>
                <Typography sx={{ fontWeight: 800, color: "#334155" }}>{t("payroll_processing", "Payroll Processing")}</Typography>
              </Box>
            ) : null}
            {blnShowContributionTypeGroup ? (
              <Box sx={{ px: 3, py: 2 }}>
                <Typography sx={{ fontWeight: 800, color: "#334155" }}>{t("contribution_type", "Contribution Type")}</Typography>
              </Box>
            ) : null}
          </Box>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: `repeat(${(blnShowPayrollProcessingGroup ? 1 : 0) + (blnShowContributionTypeGroup ? 1 : 0) + (blnShowStatutoryFlags ? 1 : 0)}, minmax(0, 1fr))` }, alignItems: "start" }}>
            {blnShowStatutoryFlags ? (
              <Box sx={{ px: 3, py: 2.25 }}>
                <Box sx={{ display: "flex", flexWrap: "nowrap", gap: 3, alignItems: "center", minWidth: 0 }}>
                  <FormControlLabel sx={{ m: 0 }} control={<Switch checked={dicForm.blnIncludeInPF} onChange={(objEvent) => updateRootField("blnIncludeInPF", objEvent.target.checked)} disabled={blnFieldDisabled} inputProps={buildInputTestIdProps("salary-components.editor.include-in-pf.switch")} />} label={t("include_in_pf", "Include In PF")} />
                  <FormControlLabel sx={{ m: 0 }} control={<Switch checked={dicForm.blnIncludeInESIC} onChange={(objEvent) => updateRootField("blnIncludeInESIC", objEvent.target.checked)} disabled={blnFieldDisabled} inputProps={buildInputTestIdProps("salary-components.editor.include-in-esic.switch")} />} label={t("include_in_esic", "Include In ESIC")} />
                  <FormControlLabel sx={{ m: 0 }} control={<Switch checked={dicForm.blnIncludeInGratuity} onChange={(objEvent) => updateRootField("blnIncludeInGratuity", objEvent.target.checked)} disabled={blnFieldDisabled} inputProps={buildInputTestIdProps("salary-components.editor.include-in-gratuity.switch")} />} label={t("include_in_gratuity", "Include In Gratuity")} />
                </Box>
              </Box>
            ) : null}
            {blnShowPayrollProcessingGroup ? (
              <Box sx={{ px: 3, py: 2.25 }}>
                <Box sx={{ display: "flex", flexWrap: "nowrap", gap: 3, alignItems: "center", minWidth: 0 }}>
                  {blnShowRemunerationFlag ? <FormControlLabel sx={{ m: 0 }} control={<Switch checked={dicForm.blnIncludeInRemuneration} onChange={(objEvent) => updateRootField("blnIncludeInRemuneration", objEvent.target.checked)} disabled={blnFieldDisabled} inputProps={buildInputTestIdProps("salary-components.editor.include-in-remuneration.switch")} />} label={t("include_in_remuneration", "Include In Remuneration")} /> : null}
                  <FormControlLabel sx={{ m: 0 }} control={<Switch checked={dicForm.blnAllowManualOverride} onChange={(objEvent) => updateRootField("blnAllowManualOverride", objEvent.target.checked)} disabled={blnFieldDisabled} inputProps={buildInputTestIdProps("salary-components.editor.allow-manual-override.switch")} />} label={t("allow_manual_override", "Allow Manual Override")} />
                </Box>
              </Box>
            ) : null}
            {blnShowContributionTypeGroup ? (
              <Box sx={{ px: 3, py: 2.25 }}>
                <Box sx={{ display: "flex", flexWrap: "nowrap", gap: 3, alignItems: "center", minWidth: 0 }}>
                  <FormControlLabel sx={{ m: 0 }} control={<Switch checked={dicForm.blnIsEmployeeDeduction} disabled inputProps={buildInputTestIdProps("salary-components.editor.employee-deduction.switch")} />} label={t("employee_deduction", "Employee Deduction")} />
                  <FormControlLabel sx={{ m: 0 }} control={<Switch checked={dicForm.blnIsEmployerContribution} disabled inputProps={buildInputTestIdProps("salary-components.editor.employer-contribution.switch")} />} label={t("employer_contribution", "Employer Contribution")} />
                </Box>
              </Box>
            ) : null}
          </Box>
        </Box>
      </Paper>
      ) : null}

      {blnShowLwpTreatmentSection ? (
      <Paper sx={{ borderRadius: "24px", p: 2.5, border: "1px solid rgba(148,163,184,0.18)" }}>
        <Typography sx={{ fontWeight: 800, color: "#0f172a", mb: 1.5 }}>{t("lwp_lop_treatment", "LWP / LOP Treatment")}</Typography>
        <Box
          sx={{
            display: "grid",
            gap: 2,
            alignItems: "start",
            gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" },
          }}
        >
          <CommonSearchableSelect
            label={t("lwp_treatment", "LWP Treatment")}
            value={dicForm.intLwpTreatmentID}
            options={lstLwpTreatmentOptions.map((dicOption) => ({ ...dicOption, strLabel: dicOption.strDisplayName }))}
            onChange={(intValue) => handleLwpTreatmentSelection(intValue)}
            disabled={blnFieldDisabled}
            fullWidth
            controlId="salary-components.editor.lwp-treatment.select"
          />
          {blnShowLwpReducedAmountHandling ? (
            <CommonSearchableSelect
              label={t("lwp_reduced_amount_handling", "Reduced Amount Handling")}
              value={dicForm.intLwpReducedAmountHandlingID}
              options={lstLwpReducedAmountHandlingOptions.map((dicOption) => ({ ...dicOption, strLabel: dicOption.strDisplayName }))}
              onChange={(intValue) => handleLookupSelection(setDicForm, "intLwpReducedAmountHandlingID", "strLwpReducedAmountHandlingCode", lstLwpReducedAmountHandlingOptions, intValue)}
              disabled={blnFieldDisabled}
              fullWidth
              controlId="salary-components.editor.lwp-reduced-amount-handling.select"
            />
          ) : null}
          {blnShowLwpCustomFormula ? (
            <TextField
              required
              label={t("custom_proration_formula", "Custom Proration Formula")}
              value={dicForm.strLwpProrationFormula}
              onChange={(objEvent) => updateRootField("strLwpProrationFormula", objEvent.target.value)}
              disabled={blnFieldDisabled}
              fullWidth
              data-controlid="salary-components.editor.lwp-proration-formula.input"
              inputProps={buildInputTestIdProps("salary-components.editor.lwp-proration-formula.input")}
            />
          ) : null}
        </Box>
        {blnLwpReturnToResidualSelected && (objFormOptions?.lstResidualComponents ?? []).length === 0 ? (
          <Alert severity="warning" sx={{ mt: 1.5 }}>
            {t("lwp_return_to_residual_unavailable", "RETURN_TO_RESIDUAL requires an available residual component configuration.")}
          </Alert>
        ) : null}
        {blnIsFlexiReimbursement ? (
          <Typography sx={{ color: "#64748b", fontSize: "0.86rem", mt: 1.25 }}>
            {t("lwp_flexi_option_note", "Individual flexi options can define their own LWP treatment. Flexi Basket itself is not directly prorated.")}
          </Typography>
        ) : null}
      </Paper>
      ) : null}

      <Paper sx={{ borderRadius: "24px", p: 2.5, border: "1px solid rgba(148,163,184,0.18)" }}>
        <Typography sx={{ fontWeight: 800, color: "#0f172a", mb: 1.5 }}>{t("payslip_configuration", "Payslip Configuration")}</Typography>
        {blnIsFlexiBucketCategory ? (
          <Alert severity="info" sx={{ mb: 2 }}>
            {t(
              "flexi_bucket_payslip_help",
              "Flexi Pay itself stays hidden on the payslip. If nothing is allocated, the selected residual component appears on the payslip. If allocations are made, the allocated flexi components appear instead."
            )}
          </Alert>
        ) : null}
        <Box
          sx={{
            display: "grid",
            gap: 2,
            alignItems: "start",
            gridTemplateColumns: { xs: "1fr", md: "minmax(220px, 280px) repeat(3, minmax(0, 1fr))" },
            mb: 1.5,
          }}
        >
          <FormControlLabel
            sx={{ m: 0, minHeight: 40, alignSelf: "center", alignItems: "center" }}
            control={<Switch checked={dicForm.blnIncludeInPayslip} onChange={(objEvent) => updateRootField("blnIncludeInPayslip", objEvent.target.checked)} disabled={blnFieldDisabled || blnIsFlexiBucketCategory} inputProps={buildInputTestIdProps("salary-components.editor.include-in-payslip.switch")} />}
            label={t("show_on_payslip", "Show on Payslip")}
          />
          <CommonSearchableSelect
            required={dicForm.blnIncludeInPayslip && !blnIsFlexiBucketCategory}
            label={t("payslip_section", "Payslip Section")}
            value={dicForm.intPayslipSectionID}
            options={lstPayslipSections.map((dicOption) => ({ ...dicOption, strLabel: dicOption.strDisplayName }))}
            onChange={(intValue) => handlePayslipSectionSelection(intValue)}
            placeholder={t("none", "None")}
            disabled={blnFieldDisabled || blnIsFlexiBucketCategory || !dicForm.blnIncludeInPayslip}
            fullWidth
            controlId="salary-components.editor.payslip-section.select"
          />
          <TextField required={dicForm.blnIncludeInPayslip && !blnIsFlexiBucketCategory} label={t("display_order", "Display Order")} value={dicForm.strDisplayOrder} onChange={(objEvent) => updateRootField("strDisplayOrder", objEvent.target.value.replace(/\D/g, ""))} disabled={blnFieldDisabled || blnIsFlexiBucketCategory || !dicForm.blnIncludeInPayslip} fullWidth data-controlid="salary-components.editor.display-order.input" inputProps={buildInputTestIdProps("salary-components.editor.display-order.input")} />
          <TextField
            label={t("name_on_payslip", "Name on Payslip")}
            value={dicForm.strPayslipDisplayName}
            onChange={(objEvent) => updateRootField("strPayslipDisplayName", toNameCase(objEvent.target.value.slice(0, 100)))}
            placeholder={dicForm.strComponentName || t("component_name", "Component Name")}
            helperText={t("name_on_payslip_help", "Leave blank to show the component name.")}
            disabled={blnFieldDisabled || blnIsFlexiBucketCategory || !dicForm.blnIncludeInPayslip}
            fullWidth
            data-controlid="salary-components.editor.payslip-display-name.input"
            inputProps={{ maxLength: 100, ...buildInputTestIdProps("salary-components.editor.payslip-display-name.input") }}
          />
        </Box>
      </Paper>

      <Paper sx={{ borderRadius: "24px", p: 2.5, border: "1px solid rgba(148,163,184,0.18)" }}>
        <Typography sx={{ fontWeight: 800, color: "#0f172a", mb: 1.5 }}>{t("tax_declaration_configuration", "Tax / Declaration Configuration")}</Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
          <FormControlLabel control={<Switch checked={dicForm.blnDeclarationRequired} onChange={(objEvent) => updateRootField("blnDeclarationRequired", objEvent.target.checked)} disabled={blnFieldDisabled} inputProps={buildInputTestIdProps("salary-components.editor.declaration-required.switch")} />} label={t("declaration_required", "Declaration required")} />
          {!blnIsReimbursementCategory ? <FormControlLabel control={<Switch checked={dicForm.blnProofRequired} onChange={(objEvent) => updateRootField("blnProofRequired", objEvent.target.checked)} disabled={blnFieldDisabled} inputProps={buildInputTestIdProps("salary-components.editor.proof-required.switch")} />} label={t("proof_required_tax_exemption", "Proof Required for Tax Exemption")} /> : null}
        </Stack>
      </Paper>

      {strMode !== "add" && isTdsComponentCode(objDetail?.strComponentCode ?? dicForm.strComponentCode) ? (
        <TdsModeSection t={t} />
      ) : null}

      <Paper sx={{ borderRadius: "24px", p: 2.5, border: "1px solid rgba(148,163,184,0.18)" }}>
        <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>{t("variable_pay_calculation", "Variable Pay Calculation")}</Typography>
        <Typography sx={{ color: "#64748b", fontSize: "0.86rem", mt: 0.4, mb: 0.5 }}>
          {t(
            "variable_pay_calculation_help",
            "Independent of Payroll Processing Mode above: that answers WHERE/HOW this component is processed (Regular, Separate, Both). This answers HOW the amount is derived (a direct manual/import amount, or split across configured Allocation Entities)."
          )}
        </Typography>
        <Box sx={{ "& > *:not(:last-child)": { borderBottom: "1px solid rgba(226,232,240,0.9)" } }}>
          <Box sx={dicVariablePayRowSx}>
            <FormControlLabel
              sx={dicVariablePayToggleSx}
              control={
                <Switch
                  checked={dicForm.blnVariablePayCalculationEnabled}
                  onChange={(objEvent) => updateRootField("blnVariablePayCalculationEnabled", objEvent.target.checked)}
                  disabled={blnFieldDisabled}
                  inputProps={buildInputTestIdProps("salary-components.editor.variable-pay-calculation-enabled.switch")}
                />
              }
              label={t("variable_pay_calculation_enabled", "Variable Pay Calculation Enabled")}
            />
            {dicForm.blnVariablePayCalculationEnabled ? (
              <Box sx={dicVariablePayFieldCellSx}>
                <VariablePayFieldLabel strLabel={t("variable_pay_calculation_method", "Calculation Method")} blnRequired />
                <CommonSearchableSelect
                  required
                  label=""
                  value={
                    dicForm.strVariablePayCalculationMethodCode === "ALLOCATION_BASED"
                      ? 2
                      : dicForm.strVariablePayCalculationMethodCode === "FORMULA_BASED"
                        ? 3
                        : 1
                  }
                  options={[
                    { intID: 1, strLabel: t("direct_amount", "Direct Amount") },
                    { intID: 2, strLabel: t("allocation_based", "Allocation Based") },
                    { intID: 3, strLabel: t("formula_based", "Formula Based") },
                  ]}
                  onChange={(intValue) =>
                    handleVariablePayCalculationMethodSelection(
                      intValue === 2 ? "ALLOCATION_BASED" : intValue === 3 ? "FORMULA_BASED" : "DIRECT_AMOUNT"
                    )
                  }
                  disabled={blnFieldDisabled}
                  fullWidth
                  controlId="salary-components.editor.variable-pay-calculation-method.select"
                />
              </Box>
            ) : null}
            {dicForm.blnVariablePayCalculationEnabled && dicForm.strVariablePayCalculationMethodCode === "ALLOCATION_BASED" ? (
              <Box sx={dicVariablePayFieldCellSx}>
                <VariablePayFieldLabel strLabel={t("allocation_entity_type", "Allocation Entity Type")} blnRequired />
                <CommonSearchableSelect
                  required
                  label=""
                  value={dicForm.intAllocationEntityTypeID}
                  options={lstAllocationEntityTypeOptions.map((dicOption) => ({ ...dicOption, strLabel: dicOption.strDisplayName }))}
                  onChange={(intValue) => updateRootField("intAllocationEntityTypeID", intValue)}
                  disabled={blnFieldDisabled}
                  fullWidth
                  controlId="salary-components.editor.allocation-entity-type.select"
                />
                <Typography sx={{ ...dicVariablePayHelpSx, gridColumn: { sm: 2 } }}>
                  {t("allocation_entity_type_help", "Configure entity types/entities in Allocation Entity Master first.")}
                </Typography>
              </Box>
            ) : null}
          </Box>

          {dicForm.blnVariablePayCalculationEnabled && dicForm.strVariablePayCalculationMethodCode === "ALLOCATION_BASED" ? (
            <>
              <Box sx={dicVariablePayRowSx}>
                <FormControlLabel
                  sx={dicVariablePayToggleSx}
                  control={
                    <Switch
                      checked={dicForm.blnMonthlyAdjustmentApplicable}
                      onChange={(objEvent) => updateRootField("blnMonthlyAdjustmentApplicable", objEvent.target.checked)}
                      disabled={blnFieldDisabled}
                      inputProps={buildInputTestIdProps("salary-components.editor.monthly-adjustment-applicable.switch")}
                    />
                  }
                  label={t("monthly_adjustment_applicable", "Monthly Adjustment Applicable")}
                />
                {dicForm.blnMonthlyAdjustmentApplicable ? (
                  <Box sx={dicVariablePayFieldCellSx}>
                    <VariablePayFieldLabel strLabel={t("monthly_adjustment_min_percent", "Adjustment Min %")} />
                    <TextField
                      value={dicForm.strMonthlyAdjustmentMinPercent}
                      onChange={(objEvent) => updateRootField("strMonthlyAdjustmentMinPercent", objEvent.target.value.replace(/[^0-9.-]/g, ""))}
                      disabled={blnFieldDisabled}
                      fullWidth
                      data-controlid="salary-components.editor.monthly-adjustment-min-percent.input"
                      inputProps={{
                        ...buildInputTestIdProps("salary-components.editor.monthly-adjustment-min-percent.input"),
                        "aria-label": t("monthly_adjustment_min_percent", "Adjustment Min %"),
                      }}
                    />
                  </Box>
                ) : null}
                {dicForm.blnMonthlyAdjustmentApplicable ? (
                  <Box sx={dicVariablePayFieldCellSx}>
                    <VariablePayFieldLabel strLabel={t("monthly_adjustment_max_percent", "Adjustment Max %")} />
                    <TextField
                      value={dicForm.strMonthlyAdjustmentMaxPercent}
                      onChange={(objEvent) => updateRootField("strMonthlyAdjustmentMaxPercent", objEvent.target.value.replace(/[^0-9.-]/g, ""))}
                      disabled={blnFieldDisabled}
                      fullWidth
                      data-controlid="salary-components.editor.monthly-adjustment-max-percent.input"
                      inputProps={{
                        ...buildInputTestIdProps("salary-components.editor.monthly-adjustment-max-percent.input"),
                        "aria-label": t("monthly_adjustment_max_percent", "Adjustment Max %"),
                      }}
                    />
                  </Box>
                ) : null}
              </Box>

              <Box sx={dicVariablePayRowSx}>
                <FormControlLabel
                  sx={dicVariablePayToggleSx}
                  control={
                    <Switch
                      checked={dicForm.blnAttendanceEligibilityApplicable}
                      onChange={(objEvent) => updateRootField("blnAttendanceEligibilityApplicable", objEvent.target.checked)}
                      disabled={blnFieldDisabled}
                      inputProps={buildInputTestIdProps("salary-components.editor.attendance-eligibility-applicable.switch")}
                    />
                  }
                  label={t("attendance_eligibility_applicable", "Attendance Eligibility Applicable")}
                />
                {dicForm.blnAttendanceEligibilityApplicable ? (
                  <Box sx={dicVariablePayFieldCellSx}>
                    <VariablePayFieldLabel strLabel={t("eligibility_percent", "Eligibility % Threshold")} blnRequired />
                    <TextField
                      required
                      placeholder={t("eligibility_percent", "Eligibility % Threshold")}
                      value={dicForm.strAttendanceEligibilityPercent}
                      onChange={(objEvent) => updateRootField("strAttendanceEligibilityPercent", objEvent.target.value.replace(/[^0-9.]/g, ""))}
                      disabled={blnFieldDisabled}
                      fullWidth
                      data-controlid="salary-components.editor.attendance-eligibility-percent.input"
                      inputProps={{
                        ...buildInputTestIdProps("salary-components.editor.attendance-eligibility-percent.input"),
                        "aria-label": t("eligibility_percent", "Eligibility % Threshold"),
                      }}
                    />
                  </Box>
                ) : null}
                {dicForm.blnAttendanceEligibilityApplicable ? (
                  <Box sx={{ display: "grid", columnGap: 3, rowGap: 1, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" } }}>
                    <FormControlLabel
                      sx={dicVariablePayInlineToggleSx}
                      control={
                        <Switch
                          checked={dicForm.blnAttendanceProrationApplicable}
                          onChange={(objEvent) => updateRootField("blnAttendanceProrationApplicable", objEvent.target.checked)}
                          disabled={blnFieldDisabled}
                          inputProps={buildInputTestIdProps("salary-components.editor.attendance-proration-applicable.switch")}
                        />
                      }
                      label={t("attendance_proration_applicable", "Attendance Proration Applicable")}
                    />
                    <FormControlLabel
                      sx={dicVariablePayInlineToggleSx}
                      control={
                        <Switch
                          checked={dicForm.blnEligibilityOverrideAllowed}
                          onChange={(objEvent) => updateRootField("blnEligibilityOverrideAllowed", objEvent.target.checked)}
                          disabled={blnFieldDisabled}
                          inputProps={buildInputTestIdProps("salary-components.editor.eligibility-override-allowed.switch")}
                        />
                      }
                      label={t("eligibility_override_allowed", "Eligibility Override Allowed")}
                    />
                  </Box>
                ) : null}
              </Box>
            </>
          ) : null}

          {dicForm.blnVariablePayCalculationEnabled && dicForm.blnIncludeInTaxableIncome ? (
            <Box sx={{ display: "grid", alignItems: "start", columnGap: 6, rowGap: 2, py: 2.25, gridTemplateColumns: { xs: "1fr", lg: "repeat(2, minmax(0, 1fr))" } }}>
              <Box sx={{ ...dicVariablePayFieldCellSx, gridTemplateColumns: { xs: "1fr", sm: "210px minmax(0, 1fr)" } }}>
                <VariablePayFieldLabel strLabel={t("tax_projection_mode", "Tax Projection Mode")} />
                <CommonSearchableSelect
                  label=""
                  value={dicForm.strTaxProjectionBehavior === "PROJECT" ? 1 : dicForm.strTaxProjectionBehavior === "ACTUAL_ONLY" ? 2 : ""}
                  options={[
                    { intID: 1, strLabel: t("project_ctc_base_amount", "Project CTC/Base Amount") },
                    { intID: 2, strLabel: t("actual_payment_only", "Actual Payment Only") },
                  ]}
                  onChange={(intValue) => updateRootField("strTaxProjectionBehavior", intValue === 1 ? "PROJECT" : intValue === 2 ? "ACTUAL_ONLY" : "")}
                  placeholder={t("none", "None")}
                  disabled={blnFieldDisabled}
                  fullWidth
                  controlId="salary-components.editor.tax-projection-behavior.select"
                />
                <Typography sx={{ ...dicVariablePayHelpSx, gridColumn: "1 / -1" }}>
                  {t(
                    "tax_projection_mode_help",
                    "For a taxable Separate Payroll component: Project includes its CTC/base entitlement in Regular Payroll's annual tax projection ahead of the actual payment."
                  )}
                </Typography>
              </Box>
              <Box sx={{ ...dicVariablePayFieldCellSx, gridTemplateColumns: { xs: "1fr", sm: "210px minmax(0, 1fr)" } }}>
                <VariablePayFieldLabel strLabel={t("tds_recovery_mode", "TDS Recovery Mode")} />
                <CommonSearchableSelect
                  label=""
                  value={dicForm.strTdsRecoveryModeCode === "REGULAR_PAYROLL" ? 2 : 1}
                  options={[
                    { intID: 1, strLabel: t("same_payroll_run", "Same Payroll Run") },
                    { intID: 2, strLabel: t("regular_payroll", "Regular Payroll") },
                  ]}
                  onChange={(intValue) => updateRootField("strTdsRecoveryModeCode", intValue === 2 ? "REGULAR_PAYROLL" : "SAME_RUN")}
                  disabled={blnFieldDisabled}
                  fullWidth
                  controlId="salary-components.editor.tds-recovery-mode.select"
                />
                <Typography sx={{ ...dicVariablePayHelpSx, gridColumn: "1 / -1" }}>
                  {t(
                    "tds_recovery_mode_help",
                    "Controls which payroll run actually deducts TDS for this component when it is taxable and Separate Payroll processed."
                  )}
                </Typography>
              </Box>
            </Box>
          ) : null}
        </Box>
      </Paper>

      {intSecondaryLanguageID ? (
      <Paper sx={{ borderRadius: "24px", p: 2.5, border: "1px solid rgba(148,163,184,0.18)" }}>
        <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" spacing={1.5} sx={{ mb: 1.5 }}>
          <Box>
            <Typography sx={{ fontWeight: 800, color: "#0f172a" }}>{t("translations", "Translations")}</Typography>
            <Typography sx={{ color: "#64748b", fontSize: "0.9rem", mt: 0.4 }}>
              {t("multilingual_text_help", "Add translated component names and descriptions for supported languages.")}
            </Typography>
          </Box>
          <Box sx={{ display: "flex", gap: 1.1, alignItems: "center", ml: "auto" }}>
            <Button className={styles.secondaryButton} startIcon={<AddRoundedIcon />} onClick={handleAddLanguageRow} disabled data-controlid="salary-components.editor.multilingual.add-language.button">
              {t("add_language", "Add Language")}
            </Button>
            <Button
              className={styles.primaryButton}
              onClick={() => void handleTranslateClick()}
              disabled={blnFieldDisabled || dicTextTranslationLoading[dicForm.lstTexts[1]?.strRowID ?? ""]}
              data-controlid="salary-components.editor.multilingual.translate.button"
            >
              {dicTextTranslationLoading[dicForm.lstTexts[1]?.strRowID ?? ""]
                ? <DottedLoader intSize={18} />
                : t("translate", "AI Translate")}
            </Button>
          </Box>
        </Stack>
        <Stack spacing={1.5}>
          {dicForm.lstTexts.map((dicText, intIndex) => (
            <Box key={dicText.strRowID} sx={{ display: "grid", gap: 1.25, gridTemplateColumns: { xs: "1fr", lg: "280px 1fr 1.1fr auto" }, alignItems: "center", border: "1px solid rgba(203,213,225,0.8)", borderRadius: "18px", p: 1.25, background: "#f8fafc" }}>
              <TextField select size="small" label={t("language", "Language")} value={dicText.intLanguageID} onChange={(objEvent) => updateTextRow(dicText.strRowID, "intLanguageID", Number(objEvent.target.value))} disabled fullWidth data-controlid="salary-components.editor.multilingual.language.select" inputProps={{ ...buildInputTestIdProps("salary-components.editor.multilingual.language.select"), "data-row-key": dicText.strRowID }}>
                {(objFormOptions?.lstLanguages ?? []).map((dicLanguage) => (
                  <MenuItem key={dicLanguage.intID} value={dicLanguage.intID} data-controlid={`salary-components.editor.multilingual.language.${dicLanguage.intID}.option`}>{dicLanguage.strLabel}</MenuItem>
                ))}
              </TextField>
              <TextField
                required
                size="small"
                label={t("component_name", "Component Name")}
                value={dicText.strComponentName}
                onChange={(objEvent) => updateTextRow(dicText.strRowID, "strComponentName", toNameCase(objEvent.target.value))}
                disabled={blnFieldDisabled || intIndex === 0}
                data-controlid="salary-components.editor.multilingual.component-name.input"
                inputProps={{ ...buildInputTestIdProps("salary-components.editor.multilingual.component-name.input"), "data-row-key": dicText.strRowID }}
                InputProps={{
                  endAdornment: dicTextTranslationLoading[dicText.strRowID]
                    ? <InputAdornment position="end"><DottedLoader intSize={18} /></InputAdornment>
                    : undefined
                }}
                fullWidth
              />
              <TextField
                size="small"
                label={t("description", "Description")}
                value={dicText.strComponentDescription}
                onChange={(objEvent) => updateTextRow(dicText.strRowID, "strComponentDescription", objEvent.target.value)}
                disabled={blnFieldDisabled || intIndex === 0}
                data-controlid="salary-components.editor.multilingual.description.input"
                inputProps={{ ...buildInputTestIdProps("salary-components.editor.multilingual.description.input"), "data-row-key": dicText.strRowID }}
                InputProps={{
                  endAdornment: dicTextTranslationLoading[dicText.strRowID]
                    ? <InputAdornment position="end"><DottedLoader intSize={18} /></InputAdornment>
                    : undefined
                }}
                fullWidth
              />
              <Button color="error" startIcon={<DeleteOutlineRoundedIcon />} onClick={() => handleRemoveLanguageRow(dicText.strRowID)} disabled data-controlid="salary-components.editor.multilingual.remove.button" data-row-key={dicText.strRowID} sx={{ minHeight: 40, alignSelf: "center" }}>
                {t("remove_button", "Remove")}
              </Button>
            </Box>
          ))}
        </Stack>
      </Paper>
      ) : null}

      {blnShowCalculationDependencies ? (
      <Paper sx={{ borderRadius: "24px", p: 2.5, border: "1px solid rgba(148,163,184,0.18)" }}>
        <Typography sx={{ fontWeight: 800, color: "#0f172a", mb: 1.5 }}>{t("calculation_dependencies", "Calculation Dependencies")}</Typography>
        <Typography sx={{ color: "#64748b", fontSize: "0.9rem", mb: 1.25 }}>
          {t("dependency_mapping_help", "Select salary components required for formula calculations.")}
        </Typography>
        <Box sx={{ maxWidth: 540 }}>
          <CommonSearchableMultiSelect
            controlId="salary-components.editor.dependency-components.select"
            label={t("dependency_components", "Dependency Components")}
            value={dicForm.lstDependencyComponentIDs}
            options={(objFormOptions?.lstDependencyComponents ?? []).filter((dicOption) => dicOption.intID !== objDetail?.intID)}
            onChange={(lstValues) => updateRootField("lstDependencyComponentIDs", lstValues as number[])}
            disabled={blnFieldDisabled}
            fullWidth
          />
        </Box>
      </Paper>
      ) : null}

      <Paper sx={{ borderRadius: "24px", p: 2.5, border: "1px solid rgba(148,163,184,0.18)" }}>
        <Typography sx={{ fontWeight: 800, color: "#0f172a", mb: 1.5 }}>{t("usage_information", "Usage Information")}</Typography>
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" } }}>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: "18px" }}>
            <Typography sx={{ color: "#64748b", fontSize: "0.85rem" }}>{t("used_in_salary_structures", "Used In Salary Structures")}</Typography>
            <Typography sx={{ fontWeight: 800, color: "#0f172a", fontSize: "1.4rem" }}>{objDetail?.intUsedInSalaryStructures ?? 0}</Typography>
          </Paper>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: "18px" }}>
            <Typography sx={{ color: "#64748b", fontSize: "0.85rem" }}>{t("assigned_employees", "Assigned Employees")}</Typography>
            <Typography sx={{ fontWeight: 800, color: "#0f172a", fontSize: "1.4rem" }}>{objDetail?.intAssignedEmployees ?? 0}</Typography>
          </Paper>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: "18px" }}>
            <Typography sx={{ color: "#64748b", fontSize: "0.85rem" }}>{t("formula_references", "Formula References")}</Typography>
            <Typography sx={{ fontWeight: 800, color: "#0f172a", fontSize: "1.4rem" }}>{objDetail?.intFormulaReferences ?? 0}</Typography>
          </Paper>
        </Box>
      </Paper>
    </Stack>
  );
}
