import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../hooks/use-ghost-room", () => ({
  useGhostRoom: () => ({
    state: {
      phase: "lobby",
      status: "open",
      error: null,
      turn: null,
      result: null,
      hostToast: null,
      powerUpNotice: null,
      tombstones: [],
      rejectedCount: 0,
    },
    store: null,
    available: false,
    missing: false,
    role: { me: null, isHolder: false },
  }),
}));
vi.mock("../hooks/use-room-power-up", () => ({
  useRoomPowerUp: () => ({ activePanel: null }),
}));
vi.mock("~/features/auth", () => ({ linkProvider: () => undefined }));
vi.mock("~/features/shop", () => ({
  PortsProvider: ({ children }: { children: React.ReactNode }) => children,
  useMe: () => ({ isPending: false, data: undefined }),
  useRename: () => ({ mutateAsync: async () => ({ handle: "" }) }),
  renameErrorMessage: () => "",
  nameCheckMessage: () => "",
}));
vi.mock("~/features/power-ups", () => ({
  DepthHintList: () => null,
  PeekPanel: () => null,
  PowerUpButton: () => null,
}));
vi.mock("../hooks/use-now", () => ({ useNow: () => 0 }));
vi.mock("../hooks/use-expiring", () => ({ useExpiring: () => null }));
vi.mock("~/shared/hooks/use-reduced-motion", () => ({
  usePrefersReducedMotion: () => false,
}));
vi.mock("~/shared/hooks/use-floating-dock", () => ({ useDockHidden: () => undefined }));

const { RoomScreen } = await import("./room-screen");

describe("RoomScreen top bar", () => {
  it("renders the sound toggle with a 44px touch target", () => {
    const html = renderToStaticMarkup(<RoomScreen code="ABCD" />);
    const button = html.match(/<button[^>]*aria-label="Sound"[^>]*>/);
    expect(button).not.toBeNull();
    expect(button?.[0]).toContain("size-11");
  });
});
