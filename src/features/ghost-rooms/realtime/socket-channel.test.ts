import { type ServerMessage, serverMessageSchema } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { createFakeClock } from "../testing/fake-clock";
import { createSocketChannel, type SocketLike } from "./socket-channel";

class FakeSocket implements SocketLike {
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event?: { code?: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  sent: string[] = [];
  closed = false;
  constructor(readonly url: string) {}
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
  }
}

const P1 = "00000001-0000-4000-8000-000000000001";

const hello = (version: number) =>
  JSON.stringify({ type: "hello", protocolVersion: version, playerId: P1, hostId: P1 });

function setup(
  extra: {
    refresh?: () => Promise<boolean>;
    token?: string | null;
    handle?: () => string | null;
  } = {},
) {
  const clock = createFakeClock();
  const sockets: FakeSocket[] = [];
  const channel = createSocketChannel<{ type: "start" }, ServerMessage>({
    url: "ws://x/rooms/ABCD",
    schema: serverMessageSchema,
    clock,
    createSocket: (url) => {
      const s = new FakeSocket(url);
      sockets.push(s);
      return s;
    },
    getToken: async () => extra.token ?? null,
    refreshToken: extra.refresh,
    getHandle: extra.handle,
  });
  const statuses: string[] = [];
  channel.onStatus((s) => statuses.push(s));
  const received: ServerMessage[] = [];
  channel.onMessage((m) => received.push(m));
  return { clock, sockets, channel, statuses, received };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("createSocketChannel", () => {
  it("opens, parses messages and drops invalid frames", async () => {
    const t = setup({ token: "a b" });
    await tick();
    expect(t.sockets[0]?.url).toBe("ws://x/rooms/ABCD?token=a%20b");
    t.sockets[0]?.onopen?.();
    t.sockets[0]?.onmessage?.({ data: hello(1) });
    t.sockets[0]?.onmessage?.({ data: "{nope" });
    t.sockets[0]?.onmessage?.({ data: JSON.stringify({ type: "unknown" }) });
    expect(t.received).toHaveLength(1);
    t.channel.send({ type: "start" });
    expect(t.sockets[0]?.sent).toEqual(['{"type":"start"}']);
  });

  it("sends the player's current handle with the token on every connect", async () => {
    let handle: string | null = "Moody Teapot 4821";
    const t = setup({ token: "tok", handle: () => handle });
    await tick();
    expect(t.sockets[0]?.url).toBe("ws://x/rooms/ABCD?token=tok&handle=Moody%20Teapot%204821");
    t.sockets[0]?.onopen?.();
    handle = "Zoë & Co";
    t.sockets[0]?.onclose?.();
    t.clock.advance(60_000);
    await tick();
    expect(t.sockets[1]?.url).toBe("ws://x/rooms/ABCD?token=tok&handle=Zo%C3%AB%20%26%20Co");
  });

  it("leaves the handle out when there is none", async () => {
    const t = setup({ handle: () => null });
    await tick();
    expect(t.sockets[0]?.url).toBe("ws://x/rooms/ABCD");
  });

  it("goes outdated on a different protocol version and does not reconnect", async () => {
    const t = setup();
    await tick();
    t.sockets[0]?.onopen?.();
    t.sockets[0]?.onmessage?.({ data: hello(2) });
    expect(t.statuses.at(-1)).toBe("outdated");
    expect(t.sockets[0]?.closed).toBe(true);
    t.sockets[0]?.onclose?.();
    t.clock.advance(10_000);
    await tick();
    expect(t.sockets).toHaveLength(1);
  });

  it("reconnects with backoff after an open socket closes", async () => {
    const t = setup();
    await tick();
    t.sockets[0]?.onopen?.();
    t.sockets[0]?.onclose?.();
    expect(t.statuses.at(-1)).toBe("reconnecting");
    await tick();
    t.clock.advance(250);
    await tick();
    expect(t.sockets).toHaveLength(2);
  });

  it("refreshes the session once after a refused upgrade", async () => {
    let refreshes = 0;
    const t = setup({
      refresh: async () => {
        refreshes++;
        return true;
      },
    });
    await tick();
    t.sockets[0]?.onclose?.();
    await tick();
    await tick();
    expect(refreshes).toBe(1);
    expect(t.sockets).toHaveLength(2);
    t.sockets[1]?.onclose?.();
    await tick();
    expect(refreshes).toBe(1);
    expect(t.sockets).toHaveLength(2);
  });

  it.each([4003, 4010])("stops for good after the server closes with %i", async (code) => {
    const t = setup();
    await tick();
    t.sockets[0]?.onopen?.();
    t.sockets[0]?.onclose?.({ code });
    t.clock.advance(60_000);
    await tick();
    expect(t.sockets).toHaveLength(1);
    expect(t.statuses.at(-1)).toBe("closed");
  });

  it.each([1006, 1001, 4401])("reconnects after the socket closes with %i", async (code) => {
    const t = setup();
    await tick();
    t.sockets[0]?.onopen?.();
    t.sockets[0]?.onclose?.({ code });
    expect(t.statuses.at(-1)).toBe("reconnecting");
    t.clock.advance(60_000);
    await tick();
    expect(t.sockets).toHaveLength(2);
  });

  it("close stops reconnecting", async () => {
    const t = setup();
    await tick();
    t.sockets[0]?.onopen?.();
    t.channel.close();
    t.clock.advance(10_000);
    await tick();
    expect(t.statuses.at(-1)).toBe("closed");
    expect(t.sockets).toHaveLength(1);
  });
});
