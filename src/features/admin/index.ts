// Pure helpers & types

// UI exports
export {
  AdminStepUp,
  AdminStepUpView,
  type AdminStepUpViewProps,
} from "./components/admin-step-up";
export type { AdminGateState } from "./hooks/use-admin-gate";
export {
  isAdminPath,
  isLinkedSession,
  normalizeTotpCode,
  STEP_UP_ERROR_MESSAGE,
  toQrDataUri,
} from "./hooks/use-admin-gate";
