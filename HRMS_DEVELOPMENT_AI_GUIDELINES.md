You are working on an existing enterprise HRMS + Payroll SaaS application.

Objective:
Implement ONLY the refinements described below.

This is an existing production-quality application.
The objective is to improve UI consistency, business rules and payroll behaviour WITHOUT redesigning the application.

==========================================================
IMPORTANT IMPLEMENTATION RULES
===

1. Do NOT redesign the application.
2. Do NOT rewrite modules from scratch.
3. Do NOT change database schema unless explicitly requested.
4. Do NOT modify existing APIs unless required for these refinements.
5. Reuse existing services, models, repositories and calculation methods wherever possible.
6. If multiple screens display the same salary information, they MUST consume the same calculation service.
Never duplicate calculation logic.
7. Fix root causes instead of screen-specific workarounds.
8. Preserve all existing functionality unless explicitly mentioned.
9. Do NOT remove any existing validations.
10. Keep all UI styling consistent with the existing application.
11. Preserve responsive behaviour.
12. Preserve multilingual support.
13. Preserve role-based permissions.
14. Preserve audit logging.
15. Preserve revision history.
16. Preserve payroll processing compatibility.
17. Preserve payroll results compatibility.
18. Preserve payslip generation compatibility.
19. Preserve ESS and HR synchronization.
20. Never hardcode business values that already exist in configuration.
21. If new calculations are introduced, implement them inside existing calculation services instead of UI components.
22. Do NOT create duplicate business rules.
23. Use existing enums/constants wherever available.
24. Follow existing coding standards used in the project.
25. Keep changes minimal, modular and production-ready.
26. Add clear comments only where business logic changes.
27. Remove temporary/demo code after implementation unless explicitly required.
28. Every interactive UI element must include a unique `data-control-id` attribute for automation.
29. This is mandatory for all user-interactive controls, including buttons, icons, action buttons, input fields, dropdowns, checkboxes, radio buttons, toggle switches, alerts and alert actions, dialogs/modals, links, events, and any other clickable or focusable control.
30. If a shared wrapper/component accepts a prop such as `controlId`, it must still render a unique `data-control-id` attribute in the final DOM/native test surface.
31. Do not reuse the same `data-control-id` across different interactive elements on the same screen.
32. For all new screens or features, every interactive UI element must include a unique data-control-id attribute as part of the implementation. When modifying or enhancing an existing screen, developers must review all interactive elements and add data-control-id attributes to any elements where they are missing, ensuring the entire screen complies with this standard.

==========================================================
BEFORE WRITING CODE
===

First analyse:

• existing architecture
• current calculation flow
• dependencies
• shared services
• affected modules

Then implement the requested refinements using the existing architecture.

Avoid introducing duplicate calculations.

==========================================================
AFTER IMPLEMENTATION
===

Provide:

1. Summary of changes
2. Files modified
3. Business rules updated
4. Any assumptions made
5. Any risks identified
6. Regression impact
7. Manual testing checklist
8. Confirm whether existing Payroll Processing, Payroll Results, Employee Salary, Salary Structure, ESS, Payslip and Dashboard continue to work without regression.

Do NOT modify anything outside the requested scope.

==========================================================
IMPORTANT:
===

Assume other developers are modifying parallel modules.
Limit your changes strictly to the files required for this task.
Avoid unnecessary formatting changes, renaming, code cleanup or refactoring outside the requested scope to minimize merge conflicts.

==========================================================
Payroll Calculation Rule:
===

Salary Structure is the master configuration.
Employee Salary is the employee-specific snapshot.
ESS stores employee declarations.
Payroll Processing is the final calculation engine.
Payroll Results are the single source of truth after payroll is processed.

Do not move business logic between these layers unless explicitly requested.

==========================================================
ARCHITECTURE OWNERSHIP
===

Salary Structure

* Defines master salary configuration.

Employee Salary

* Stores employee-specific assigned salary.
* May override Salary Structure where allowed.

ESS

* Stores employee declarations only.
* Must not become a payroll calculation engine.

Payroll Processing

* Performs final payroll calculations.

Payroll Results

* Are the final source of truth after processing.

Do not move responsibilities between these modules.

==========================================================
CALCULATION PRIORITY
===

Always follow this order:

Configuration
↓

Salary Structure

↓

Employee Salary

↓

ESS Declaration

↓

Payroll Processing

↓

Payroll Results

↓

Payslip

All salary values displayed across screens must originate from the same calculation service.

==========================================================
UI CONSISTENCY
===

If a field exists on multiple screens:

• Use identical terminology.
• Use identical labels.
• Use identical calculations.
• Use identical ordering.
• Use identical formatting.

Never display conflicting salary values.

----------------------------------------------------------
LIST / REPORT SEARCH AND FILTERS (mandatory, every screen)
----------------------------------------------------------

Every list, workbench, approval queue and report searches the SAME way:

• Filter controls (dropdowns, dates, text boxes, checkboxes, switches that narrow what is shown)
  only edit a DRAFT copy of the filters. Changing them must NOT reload or re-filter the data.
• Data is loaded / filtered from an APPLIED copy, which is set ONLY when the user clicks
  "Search" (or the screen's existing equivalent: "Generate", "Show").
• Pressing Enter in a filter text box = Search (use onSearchEnter from MasterListUi).
• A "Clear" button resets both the draft and the applied filters (and the list).
• Clicking Search again with unchanged filters still reloads.
• Navigation is NOT a filter and stays instant: pagination / page size, column-sort clicks,
  tabs, calendar previous / next / Today / Month-Week toggles.
• A deep link that names a record (e.g. ?runId=...) opens it directly without Search.
• Never wire a filter's onChange straight into a fetch effect, a load call or a live useMemo filter.

Reference implementations:
  src/features/leave-plan/components/LeavePlanListPanel.tsx      (dicSearchDraft / dicSearchApplied / applySearch)
  src/features/leave/components/EssLeaveLedgerPanel.tsx          (draft + applied + reload token)
  src/features/attendance-leave-inputs/components/AttendanceLeaveInputsPage.tsx (run picker as draft, deep link)

----------------------------------------------------------
OTHER SCREEN STANDARDS
----------------------------------------------------------

• Names (NAMECASE03): every master name and every person / place name is saved as "Each Word Capital"
  ("PRODUCTION" -> "Production", "Mr. JAI RAM" -> "Mr. Jai Ram", "STATE BANK OF INDIA" -> "State Bank of India").
  Abbreviations in the keep-list stay in capitals (HR, IT, PF, HRA, TDS, RPL...), joining words (of/and/the/for...)
  stay lower case mid-name, words starting with a digit keep capitals ("80C") except ordinals ("3rd").
  Frontend: toNameCase (src/Common/utils/textCase.ts) in the input onChange; backend: clsCapitalizedNameMixin +
  tplCapitalizedNameFields on the request schema (app/utilities/TextCaseHelper.py), which also covers imports.
  A new abbreviation goes in BOTH word lists (and in the NAMECASE03 script for data fixes).
• Codes: first letter capital, rest kept as typed (capitalizeFirstLetter, frontend and backend). Never title-case a code.
  Duplicate checks on codes stay case-insensitive. Payroll-key codes (salary component, structure,
  leave type, tax regime) and standard codes (country, state, currency, IFSC, employee code) stay upper-case.
• Editor pages: Save / Back live in the top page header only. No duplicate Save / Cancel bar at the bottom.
• Loading states: use the centred loader (DottedLoader inside a min-height grid with placeItems center,
  or BlockingLoader for processing). Never a bare / text-aligned DottedLoader that renders top-left,
  and no LinearProgress bars as the processing indicator.
• Employee selection: always a searchable employee dropdown ("Code - Name"), never a typed Employee ID box.
• UI text uses a single hyphen ("- Select -"), never "--" or an em dash.
• Notifications (save / update / delete / error toasts): always top-right in the header line, next to the
  avatar. Use <AppToast> (src/components/shared/AppToast.tsx) or Snackbar imported from
  @/components/shared/AppSnackbar (portals to <body>, never import Snackbar from @mui/material) with a filled <Alert>
  and NO anchorOrigin prop: position and compact size come from MuiSnackbar defaults in src/lib/theme.ts.
  Never anchor a toast at the bottom, and never show a success message as an inline <Alert> on the page.
  Inline Alerts are only for form validation, load errors, persistent state banners and messages inside a dialog.
• List state survives edit round-trips: a list that opens a separate edit / view / detail page must reopen
  with the same filters (draft and applied), quick search, page, rows per page, sort and tab when the user
  comes back. Use usePersistedListState (src/Common/utils/listState.ts) instead of useState for that state.
  Picking a side-menu option resets it (DynamicMenu calls clearListStatesOnMenuChange()) unless the user chose
  "Entire session" in Settings > General (personal, per browser + user, localStorage); logout always resets. Deep-link
  URL parameters still win over the saved state.



==================================================

MULTI-DEVELOPER SAFETY

==================================================



Before making changes:



• Identify files owned by this task.

• Avoid modifying unrelated files.

• Avoid formatting-only changes.

• Avoid renaming shared methods.

• Avoid changing shared interfaces unless necessary.

• If a shared service must change,

&#x20; preserve backward compatibility.



Keep commits small and isolated.

==========================================================
DEMO READINESS
===

The application must appear clean and production ready.

Avoid:
• duplicate panels
• duplicate summaries
• conflicting totals
• placeholder labels
• Component #1 style names
• inconsistent terminology
• unnecessary warnings

Prefer clarity over showing excessive information.

