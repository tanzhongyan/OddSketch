import type { PowerUpOffer } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { type PeekFile, PeekPanel, PowerUpButton } from "~/features/power-ups";
import { RedeemDialog } from "~/shared/components/crayon/redeem-dialog";
import { createRoomSound } from "../lib/room-sound";
import type { ResultView } from "../realtime/room-state";
import { selectRole } from "../realtime/room-state";
import {
  eightPlayers,
  LONG_HANDLE,
  makePlayer,
  makePlayingState,
  makeTurn,
} from "../testing/room-fixtures";
import { HolderBoard } from "./holder-board";
import { MatchScreen } from "./match-screen";

const store = { pushOp: () => {}, setGuess: () => {}, submit: () => {} };
const ROOM_OFFERS: PowerUpOffer[] = [
  {
    id: "peek",
    name: "Peek",
    effect: "See how real people drew the deepest answer.",
    modes: ["ranked", "practice", "room"],
    pricePoints: 150,
    held: 0,
    freeToday: 0,
  },
  {
    id: "hint",
    name: "Depth hint",
    effect: "See how deep every answer in this theme digs.",
    modes: ["ranked", "practice", "room"],
    pricePoints: 100,
    held: 0,
    freeToday: 0,
  },
];
const SAMPLE_PEEK: PeekFile = {
  class: "owl",
  doodles: Array.from({ length: 6 }, (_, i) => ({
    key: `room-peek-${i + 1}`,
    strokes: [
      [
        [60, 128, 196, 128, 60],
        [60, 40, 60, 210, 60],
      ],
    ],
  })),
};

const holderBoard = (over: Partial<React.ComponentProps<typeof HolderBoard>> = {}) => (
  <HolderBoard
    store={store}
    turn={makeTurn()}
    tombstones={["cat", "dog"]}
    rejectedCount={0}
    {...over}
  />
);

const base = makePlayingState();
const FUSE = 15000;

function args(over: Partial<React.ComponentProps<typeof MatchScreen>> = {}) {
  const state = over.state ?? base;
  return {
    state,
    role: selectRole(state),
    code: "GRVE",
    now: 0.1 * FUSE,
    reducedMotion: false,
    holderBoard: null,
    banner: null,
    hostNotice: null,
    onChat: () => true,
    roomSound: createRoomSound(() => null),
    ...over,
  } satisfies React.ComponentProps<typeof MatchScreen>;
}

const meta: Meta<typeof MatchScreen> = {
  title: "Ghost rooms/MatchScreen",
  component: MatchScreen,
  args: args(),
  decorators: [
    (Story) => (
      <div className="max-w-[1400px]">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof MatchScreen>;

const watcher = (over: Partial<typeof base> = {}) => makePlayingState({ selfId: "u2", ...over });
const burnt: ResultView = {
  turnId: "t1",
  outcome: "timed_out",
  holderId: "u1",
  holderHandle: "Ada",
  label: null,
  gained: 0,
  heartsAfter: 1,
  out: [],
  at: 0,
};
const passed: ResultView = {
  ...burnt,
  outcome: "confirmed",
  label: "owl",
  gained: 140,
  heartsAfter: 2,
};

export const Holder: Story = { args: args({ holderBoard: holderBoard() }) };
export const Watcher: Story = {
  args: args({
    state: watcher({ guess: { label: "cat", confidence: 0.42 } }),
  }),
};
export const Spectator: Story = {
  args: args({
    state: watcher({
      selfId: "u9",
      guess: { label: "owl", confidence: 0.3 },
    }),
  }),
};
export const Phone: Story = {
  args: args({ holderBoard: holderBoard() }),
  parameters: { viewport: { defaultViewport: "mobile1" } },
};
export const BalloonCalm: Story = { args: args({ state: watcher() }) };
export const BalloonWobble: Story = { args: args({ state: watcher(), now: 0.5 * FUSE }) };
export const BalloonSweating: Story = { args: args({ state: watcher(), now: 0.8 * FUSE }) };
export const SubmitRejected: Story = {
  args: args({ holderBoard: holderBoard({ rejectedCount: 1 }) }),
};
export const Pop: Story = {
  args: args({
    state: watcher({
      turn: { ...makeTurn(), startedAt: 0, endedAt: FUSE, activePowerUp: null },
      result: burnt,
    }),
    now: FUSE,
    banner: burnt,
  }),
};
export const PassHop: Story = {
  args: args({
    state: watcher({
      turn: { ...makeTurn(), startedAt: 0, endedAt: 6000, activePowerUp: null },
      result: passed,
    }),
    now: 6000,
    banner: passed,
  }),
};
export const ReducedMotion: Story = {
  args: args({ state: watcher(), reducedMotion: true, now: 0.5 * FUSE }),
};
export const HostChanged: Story = { args: args({ state: watcher(), hostNotice: "Bix" }) };
export const NewCategory: Story = {
  args: args({ state: watcher({ categoryPrompt: "Stormy night out there" }) }),
};
export const ChatOff: Story = {
  args: args({
    state: watcher({
      settings: { ...(base.settings as NonNullable<typeof base.settings>), chatEnabled: false },
    }),
  }),
};
export const LongHandle: Story = {
  args: args({
    state: watcher({
      players: [
        makePlayer({ id: "u1", handle: LONG_HANDLE }),
        makePlayer({ id: "u2", handle: "🎃🎃🎃🎃🎃🎃" }),
        ...eightPlayers.slice(2, 5),
      ],
    }),
  }),
};

export const HolderWithPowerUp: Story = {
  args: args({
    holderBoard: holderBoard({
      powerUpSlot: (
        <PowerUpButton
          offers={ROOM_OFFERS}
          used={false}
          usedLabel="Used this turn"
          isLinked
          usesLeftToday={3}
          onPick={() => {}}
        />
      ),
    }),
  }),
};

export const DialogOpen: Story = {
  args: args({
    now: 0.45 * FUSE,
    holderBoard: holderBoard({
      powerUpSlot: (
        <PowerUpButton
          offers={ROOM_OFFERS}
          used={false}
          usedLabel="Used this turn"
          isLinked
          usesLeftToday={3}
          onPick={() => {}}
        />
      ),
    }),
  }),
  render: (storyArgs) => (
    <>
      <MatchScreen {...storyArgs} />
      <RedeemDialog
        open
        placement="sheet"
        reward="Peek"
        detail="See how real people drew the deepest answer."
        cost={{ kind: "points", price: 150 }}
        balance={400}
        status="idle"
        onRedeem={() => {}}
        onCancel={() => {}}
      />
    </>
  ),
};

export const NotEnoughPoints: Story = {
  args: args({
    now: 0.45 * FUSE,
    holderBoard: holderBoard({
      powerUpSlot: (
        <PowerUpButton
          offers={ROOM_OFFERS}
          used={false}
          usedLabel="Used this turn"
          isLinked
          usesLeftToday={3}
          onPick={() => {}}
        />
      ),
    }),
  }),
  render: (storyArgs) => (
    <>
      <MatchScreen {...storyArgs} />
      <RedeemDialog
        open
        placement="sheet"
        reward="Peek"
        detail="See how real people drew the deepest answer."
        cost={{ kind: "points", price: 150 }}
        balance={80}
        status="idle"
        onRedeem={() => {}}
        onCancel={() => {}}
      />
    </>
  ),
};

export const Guest: Story = {
  args: args({
    holderBoard: holderBoard({
      powerUpSlot: (
        <PowerUpButton
          offers={ROOM_OFFERS}
          used={false}
          usedLabel="Used this turn"
          isLinked={false}
          usesLeftToday={3}
          onPick={() => {}}
        />
      ),
    }),
  }),
};

export const NoneLeftToday: Story = {
  args: args({
    holderBoard: holderBoard({
      powerUpSlot: (
        <PowerUpButton
          offers={ROOM_OFFERS}
          used={false}
          usedLabel="Used this turn"
          isLinked
          usesLeftToday={0}
          onPick={() => {}}
        />
      ),
    }),
  }),
};

export const UsedThisTurn: Story = {
  args: args({
    holderBoard: holderBoard({
      powerUpSlot: (
        <PowerUpButton
          offers={ROOM_OFFERS}
          used
          usedLabel="Used this turn"
          isLinked
          usesLeftToday={2}
          onPick={() => {}}
        />
      ),
    }),
  }),
};

export const PowerUpApplied: Story = {
  args: args({
    now: 0,
    powerUpNotice: "Ada used Peek",
    holderBoard: holderBoard({
      powerUpSlot: (
        <PowerUpButton
          offers={ROOM_OFFERS}
          used
          usedLabel="Used this turn"
          isLinked
          usesLeftToday={2}
          onPick={() => {}}
        />
      ),
      powerUpPanel: (
        <PeekPanel className="owl" status="ready" file={SAMPLE_PEEK} onClose={() => {}} />
      ),
    }),
  }),
};

export const Rejected: Story = {
  args: args({
    holderBoard: holderBoard({
      powerUpSlot: (
        <PowerUpButton
          offers={ROOM_OFFERS}
          used={false}
          usedLabel="Used this turn"
          isLinked
          usesLeftToday={3}
          onPick={() => {}}
        />
      ),
      powerUpAlert: "That power-up was not used. You get it back.",
    }),
  }),
};

export const BurntWhileOpen: Story = {
  args: args({
    state: makePlayingState({
      turn: { ...makeTurn(), startedAt: 0, endedAt: FUSE, activePowerUp: null },
      result: burnt,
    }),
    now: FUSE,
    banner: burnt,
    burntNotice: "The fuse burnt out first.",
  }),
};
