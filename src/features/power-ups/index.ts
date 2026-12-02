// Pure exports: safe for server code (routers, scripts) and client code alike.
export {
  costOf,
  DAILY_ROUND_MS,
  type HintRow,
  hintRows,
  type PowerUpCost,
  peekClassOf,
  roundMsAfter,
} from "./effects";
export {
  fetchPeek,
  type PeekDoodle,
  type PeekFile,
  type PeekStroke,
  peekFileSchema,
  peekSlug,
  peekUrl,
} from "./peek-file";

// UI exports
import { DepthHintList, type DepthHintListProps } from "./components/depth-hint-list";
import { PeekPanel, type PeekPanelProps } from "./components/peek-panel";
import { PowerUpButton, type PowerUpButtonProps } from "./components/power-up-button";
import {
  createRedeemCallbacks,
  type PowerUpAppliedEvent,
  powerUpErrorMessage,
  type UsePowerUpOptions,
  usePowerUp,
} from "./components/use-power-up";

/** @public */
export {
  createRedeemCallbacks,
  DepthHintList,
  type DepthHintListProps,
  PeekPanel,
  type PeekPanelProps,
  type PowerUpAppliedEvent,
  PowerUpButton,
  type PowerUpButtonProps,
  powerUpErrorMessage,
  type UsePowerUpOptions,
  usePowerUp,
};
