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
export { FeedbackScreen } from "./screens/feedback/feedback-screen";
export {
  buildFeedbackListInput,
  canOpenFeedbackSender,
  type FeedbackCounts,
  type FeedbackHandledFilter,
  type FeedbackKind,
  FeedbackView,
  type FeedbackViewProps,
} from "./screens/feedback/feedback-view";
export { OverviewScreen } from "./screens/overview/overview-screen";
export {
  OVERVIEW_METRICS,
  OverviewView,
  type OverviewViewProps,
  summarizeOverview,
} from "./screens/overview/overview-view";
export { AdminAdCard, type AdminAdCardProps } from "./screens/requests/admin-ad-card";
export { AdminAdQueue, type AdminAdQueueProps } from "./screens/requests/admin-ad-queue";
export { AdminAdQueueView } from "./screens/requests/admin-ad-queue-view";
export {
  RequestDetailView,
  type RequestDetailViewProps,
} from "./screens/requests/request-detail-view";
export { RequestForm, type RequestFormProps } from "./screens/requests/request-form";
export {
  RequestsListView,
  type RequestsListViewProps,
} from "./screens/requests/requests-list-view";
export {
  RequestDetailScreen,
  RequestNewScreen,
  RequestsListScreen,
} from "./screens/requests/requests-screens";
export { RevenueScreen } from "./screens/revenue/revenue-screen";
export {
  type RevenueCurrencyTotal,
  type RevenueRow,
  RevenueView,
  type RevenueViewProps,
  summarizeRevenueByCurrency,
} from "./screens/revenue/revenue-view";
export { RoomsScreen } from "./screens/rooms/rooms-screen";
export {
  normalizeRoomCode,
  RoomsView,
  type RoomsViewProps,
  roomCardState,
} from "./screens/rooms/rooms-view";
export { ItemForm, type ItemFormProps } from "./screens/shop/item-form";
export { PowerUpsView, type PowerUpsViewProps } from "./screens/shop/powerups-view";
export { ShopListView, type ShopListViewProps } from "./screens/shop/shop-list-view";
export {
  PowerUpsScreen,
  ShopEditScreen,
  ShopListScreen,
  ShopNewScreen,
} from "./screens/shop/shop-screens";
export { UserDetailView, type UserDetailViewProps } from "./screens/users/user-detail-view";
export { UsersListView, type UsersListViewProps } from "./screens/users/users-list-view";
export { UserDetailScreen, UsersListScreen } from "./screens/users/users-screens";
