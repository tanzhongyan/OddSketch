// Pure exports: safe for server code (routers, scripts) and client code alike.

export {
  defaultSettings,
  type Label,
  type RoomCode,
  type RoomSettings,
  roomCodeSchema,
  roomSettingsSchema,
  SETTING_LIMITS,
  type UserId,
} from "@repo/shared/contract";
// UI exports
export { JoinByCode } from "./components/join-by-code";
export { RoomNotice } from "./components/room-notice";
export { RoomScreen } from "./components/room-screen";
export { RoomsHome } from "./components/rooms-home";
export { fuseMs } from "./lib/fuse";
export { GRACE_MS } from "./lib/grace";
export { clampHandle } from "./lib/handle";
export { rankInRoom } from "./lib/slots";
export { type StartBlocker, startBlocker } from "./lib/start-rules";
export { eligibleThemes, toThemeRef } from "./lib/themes";
export { GATES } from "./lib/throttle";
export type { ChannelLike, ChannelStatus } from "./realtime/channel";
export { type Clock, realClock } from "./realtime/clock";
export { createLobbyReader } from "./realtime/lobby-channel";
export type { StrokeReceiver } from "./realtime/player-controller";
export {
  acquireSession,
  type ChatLine,
  createRoomSession,
  type RoomSession,
  type RoomStatus,
  type RoomView,
} from "./realtime/room-session";
export { LOBBY_TOPIC, roomChannelOptions, roomTopic } from "./realtime/topics";
export {
  type ChatMsg,
  type Guess,
  type MatchEndMsg,
  type MatchState,
  type PlayerState,
  parsePresence,
  type RoomCard,
  type RoomPresence,
  type Standing,
  type ThemeRef,
  type TurnResultMsg,
} from "./schemas/messages";
export { makeMatchState, makeRoomView } from "./testing/fixtures";
