// Pure helpers & types

// UI exports
export {
  ADMIN_NAV_GROUPS,
  type AdminNavGroup,
  type AdminNavItem,
  AdminNavMenu,
  AdminNavRail,
  isNavItemActive,
  visibleNavGroups,
} from "./components/admin-nav";
export {
  AdminShell,
  type AdminShellProps,
  type AdminViewerContextValue,
  useAdminViewer,
} from "./components/admin-shell";
export {
  AdminStepUp,
  AdminStepUpView,
  type AdminStepUpViewProps,
} from "./components/admin-step-up";
export {
  AuditToastCard,
  type AuditToastOptions,
  auditLinkHref,
  showAuditToast,
} from "./components/audit-toast";
export { ConfirmDialog, type ConfirmDialogProps } from "./components/confirm-dialog";
export { DataTable, type DataTableColumn, type DataTableProps } from "./components/data-table";
export { DateRangeField, type DateRangeFieldProps } from "./components/date-range-field";
export {
  isValidReason,
  REASON_MAX_CHARS,
  REASON_MIN_CHARS,
  ReasonField,
  type ReasonFieldProps,
} from "./components/reason-field";
export type { AdminGateState } from "./hooks/use-admin-gate";
export {
  isAdminPath,
  isLinkedSession,
  normalizeTotpCode,
  STEP_UP_ERROR_MESSAGE,
  toQrDataUri,
} from "./hooks/use-admin-gate";
export {
  defaultDateRange,
  type ErrorInfo,
  extractErrorInfo,
  formatCountOrNoData,
  formatMoney,
  formatPercent,
  formatPoints,
  formatUtcTimestamp,
  shiftUtcDate,
  utcToday,
  validateDateRange,
} from "./lib/format";
export {
  DailyScheduleView,
  type DailyScheduleViewProps,
} from "./screens/daily/daily-schedule-view";
export { DailyScheduleScreen, ThemesScreen } from "./screens/daily/daily-screens";
export { ThemesView, type ThemesViewProps } from "./screens/daily/themes-view";
export { OverviewScreen } from "./screens/overview/overview-screen";
export {
  OVERVIEW_METRICS,
  OverviewView,
  type OverviewViewProps,
  summarizeOverview,
} from "./screens/overview/overview-view";
export { RevenueScreen } from "./screens/revenue/revenue-screen";
export {
  type RevenueCurrencyTotal,
  type RevenueRow,
  RevenueView,
  type RevenueViewProps,
  summarizeRevenueByCurrency,
} from "./screens/revenue/revenue-view";
