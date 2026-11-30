import type { Meta, StoryObj } from "@storybook/react";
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
const holderBoard = (rejectedCount = 0) => (
  <HolderBoard
    store={store}
    turn={makeTurn()}
    tombstones={["cat", "dog"]}
    rejectedCount={rejectedCount}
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
export const SubmitRejected: Story = { args: args({ holderBoard: holderBoard(1) }) };
export const Pop: Story = {
  args: args({
    state: watcher({
      turn: { ...makeTurn(), startedAt: 0, endedAt: FUSE },
      result: burnt,
    }),
    now: FUSE,
    banner: burnt,
  }),
};
export const PassHop: Story = {
  args: args({
    state: watcher({ turn: { ...makeTurn(), startedAt: 0, endedAt: 6000 }, result: passed }),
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
