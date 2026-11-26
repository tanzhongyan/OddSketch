export type ChannelStatus = "SUBSCRIBED" | "CHANNEL_ERROR" | "TIMED_OUT" | "CLOSED";

export interface ChannelLike {
  send(event: string, payload: unknown): void;
  onBroadcast(event: string, cb: (payload: unknown) => void): void;
  onPresence(cb: (state: Record<string, unknown[]>) => void): void;
  track(meta: unknown): void;
  subscribe(cb: (status: ChannelStatus) => void): void;
  unsubscribe(): void;
}
