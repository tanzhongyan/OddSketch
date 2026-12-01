import type { RoomCode } from "@repo/shared/contract";
import { createRateGate, GATES } from "../lib/throttle";
import { parseRoomCard, type RoomCard } from "../schemas/messages";
import type { ChannelLike } from "./channel";
import type { Clock } from "./clock";

export function createLobbyPublisher(
  channel: ChannelLike,
  code: RoomCode,
  clock: Clock,
): {
  publish(card: RoomCard): void;
  clear(): void;
} {
  const gate = createRateGate(GATES.roomCard, clock.now);
  let pendingCard: RoomCard | null = null;
  let timerCancel: (() => void) | null = null;

  function flush(): void {
    timerCancel = null;
    if (pendingCard === null) return;
    if (gate.tryPass()) {
      const cardToSend = pendingCard;
      pendingCard = null;
      channel.track(cardToSend);
    } else {
      timerCancel = clock.setTimeout(flush, gate.msUntilReady());
    }
  }

  return {
    publish(card: RoomCard): void {
      const cardWithCode: RoomCard = { ...card, code };
      if (pendingCard === null && gate.tryPass()) {
        channel.track(cardWithCode);
      } else {
        pendingCard = cardWithCode;
        if (!timerCancel) {
          timerCancel = clock.setTimeout(flush, gate.msUntilReady());
        }
      }
    },
    clear(): void {
      pendingCard = null;
      if (timerCancel) {
        timerCancel();
        timerCancel = null;
      }
      channel.unsubscribe();
    },
  };
}

export function createLobbyReader(
  channel: ChannelLike,
  onCards: (cards: RoomCard[]) => void,
): void {
  channel.onPresence((rawState: Record<string, unknown[]>) => {
    const cards: RoomCard[] = [];
    if (rawState && typeof rawState === "object") {
      for (const metas of Object.values(rawState)) {
        if (Array.isArray(metas)) {
          let lastValid: RoomCard | null = null;
          for (const meta of metas) {
            const parsed = parseRoomCard(meta);
            if (parsed !== null) {
              lastValid = parsed;
            }
          }
          if (lastValid !== null) {
            cards.push(lastValid);
          }
        }
      }
    }
    cards.sort((a, b) => a.code.localeCompare(b.code));
    try {
      onCards(cards);
    } catch {
      // no callback throws into the channel
    }
  });
}
