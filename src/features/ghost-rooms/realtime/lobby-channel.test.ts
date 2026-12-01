import { defaultSettings, type RoomCode } from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import { buildRoomCard } from "../lib/card";
import type { RoomCard, RoomPresence } from "../schemas/messages";
import { createFakeRoom, type FakeRoom } from "../testing/fake-channel";
import { createFakeClock } from "../testing/fake-clock";
import type { ChannelLike } from "./channel";
import { createLobbyPublisher, createLobbyReader } from "./lobby-channel";
import { LOBBY_TOPIC } from "./topics";

function getChannel(room: FakeRoom, index: number): ChannelLike {
  const ch = room[index];
  if (!ch) throw new Error(`Missing channel at index ${index}`);
  return ch;
}

function makeCard(code: RoomCode, players = 2): RoomCard {
  return {
    code,
    hostHandle: "HostUser",
    players,
    maxPlayers: 8,
    category: "Rotating",
    status: "lobby",
  };
}

describe("Lobby channel", () => {
  it("uses the lobby topic constant", () => {
    expect(LOBBY_TOPIC).toBe("lobby");
  });

  it("publish tracks the card as presence meta", () => {
    const room = createFakeRoom(["ABCD", "EFGH"]);
    const hostChannel = getChannel(room, 0);
    const readerChannel = getChannel(room, 1);
    const clock = createFakeClock(0);

    let received: RoomCard[] = [];
    createLobbyReader(readerChannel, (cards) => {
      received = cards;
    });

    const publisher = createLobbyPublisher(hostChannel, "ABCD", clock);
    const hostPresence: RoomPresence = {
      handle: "HostPlayer",
      character: "ghost",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: {
        settings: defaultSettings(),
        phase: "lobby",
        matchId: null,
      },
    };
    const card = buildRoomCard({
      code: "ABCD",
      hostPresence,
      playerCount: 1,
      settings: defaultSettings(),
      themes: [],
    });

    publisher.publish(card);

    expect(received).toEqual([card]);
  });

  it("two updates inside 2 s send only the latest, once the gap ends", () => {
    const room = createFakeRoom(["ABCD", "EFGH"]);
    const hostChannel = getChannel(room, 0);
    const readerChannel = getChannel(room, 1);
    const clock = createFakeClock(0);

    let received: RoomCard[] = [];
    createLobbyReader(readerChannel, (cards) => {
      received = cards;
    });

    const publisher = createLobbyPublisher(hostChannel, "ABCD", clock);
    const card1 = makeCard("ABCD", 1);
    const card2 = makeCard("ABCD", 2);
    const card3 = makeCard("ABCD", 3);

    // Initial publish at t=0
    publisher.publish(card1);
    expect(received).toEqual([card1]);

    // Second publish inside 2 s gap at t=500
    clock.advance(500);
    publisher.publish(card2);
    expect(received).toEqual([card1]);

    // Third publish inside 2 s gap at t=1000 (coalesces to card3)
    clock.advance(500);
    publisher.publish(card3);
    expect(received).toEqual([card1]);

    // Advance to 1999 ms -> still card1
    clock.advance(999);
    expect(received).toEqual([card1]);

    // At 2000 ms -> gap ends, only card3 is sent (card2 was skipped)
    clock.advance(1);
    expect(received).toEqual([card3]);
  });

  it("the first publish goes out at once", () => {
    const room = createFakeRoom(["ABCD", "EFGH"]);
    const hostChannel = getChannel(room, 0);
    const readerChannel = getChannel(room, 1);
    const clock = createFakeClock(0);

    let received: RoomCard[] = [];
    createLobbyReader(readerChannel, (cards) => {
      received = cards;
    });

    const publisher = createLobbyPublisher(hostChannel, "ABCD", clock);
    const card = makeCard("ABCD", 4);

    publisher.publish(card);
    // Sent immediately without clock advance
    expect(received).toEqual([card]);
  });

  it("clear untracks", () => {
    const room = createFakeRoom(["ABCD", "EFGH"]);
    const hostChannel = getChannel(room, 0);
    const readerChannel = getChannel(room, 1);
    const clock = createFakeClock(0);

    let received: RoomCard[] = [];
    createLobbyReader(readerChannel, (cards) => {
      received = cards;
    });

    const publisher = createLobbyPublisher(hostChannel, "ABCD", clock);
    const card = makeCard("ABCD", 2);
    publisher.publish(card);
    expect(received).toEqual([card]);

    publisher.clear();
    expect(received).toEqual([]);
  });

  it("the reader skips a card that fails the schema", () => {
    const room = createFakeRoom(["ABCD", "EFGH"]);
    const hostChannel = getChannel(room, 0);
    const readerChannel = getChannel(room, 1);

    let received: RoomCard[] = [];
    createLobbyReader(readerChannel, (cards) => {
      received = cards;
    });

    // Track invalid object that fails roomCardSchema
    hostChannel.track({ code: "ABCD", invalidProperty: true });

    expect(received).toEqual([]);
  });

  it("a departed host's card disappears when its presence leaves", () => {
    const room = createFakeRoom(["ABCD", "EFGH"]);
    const hostChannel = getChannel(room, 0);
    const readerChannel = getChannel(room, 1);
    const clock = createFakeClock(0);

    let received: RoomCard[] = [];
    createLobbyReader(readerChannel, (cards) => {
      received = cards;
    });

    const publisher = createLobbyPublisher(hostChannel, "ABCD", clock);
    const card = makeCard("ABCD", 2);
    publisher.publish(card);
    expect(received).toEqual([card]);

    // Host drops/leaves
    room.drop(0);
    expect(received).toEqual([]);
  });

  it("an empty lobby yields an empty array", () => {
    let presenceListener: ((state: Record<string, unknown[]>) => void) | null = null;
    const mockChannel: ChannelLike = {
      send: () => {},
      onBroadcast: () => {},
      onPresence: (cb) => {
        presenceListener = cb;
      },
      track: () => {},
      subscribe: () => {},
      unsubscribe: () => {},
    };

    let received: RoomCard[] | null = null;
    createLobbyReader(mockChannel, (cards) => {
      received = cards;
    });

    if (presenceListener) {
      (presenceListener as (state: Record<string, unknown[]>) => void)({});
    }

    expect(received).toEqual([]);
  });

  it("the reader never publishes", () => {
    const room = createFakeRoom(["ABCD", "EFGH"]);
    const readerChannel = getChannel(room, 1);

    const trackSpy = vi.spyOn(readerChannel, "track");
    const sendSpy = vi.spyOn(readerChannel, "send");

    createLobbyReader(readerChannel, () => {});

    expect(trackSpy).not.toHaveBeenCalled();
    expect(sendSpy).not.toHaveBeenCalled();
  });
});
