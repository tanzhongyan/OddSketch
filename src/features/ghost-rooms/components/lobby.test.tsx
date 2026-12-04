import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { roomCategories } from "../lib/categories";
import { type RoomState, selectRole } from "../realtime/room-state";
import { ids, makeRoomState, makeSettings } from "../testing/room-fixtures";
import { Lobby, WENT_PRIVATE_NOTICE } from "./lobby";

const categories = roomCategories();

const html = (over: Partial<RoomState>) => {
  const state = makeRoomState({ settings: makeSettings({ visibility: "private" }), ...over });
  return renderToStaticMarkup(
    <Lobby
      state={state}
      role={selectRole(state)}
      code="ABCD"
      inviteUrl="https://oddsketch.example/rooms/ABCD"
      categories={categories}
      hostNotice={null}
      onReady={() => {}}
      onStart={() => {}}
      onSettings={() => {}}
      onChat={() => true}
    />,
  );
};

describe("Lobby went-private notice", () => {
  it("tells the host why an emptied room is now private", () => {
    expect(html({ wentPrivateWhenEmpty: true })).toContain(WENT_PRIVATE_NOTICE);
  });

  it("drops the line once the host makes the room public", () => {
    const settings = makeSettings({ visibility: "public" });
    expect(html({ wentPrivateWhenEmpty: true, settings })).not.toContain(WENT_PRIVATE_NOTICE);
  });

  it("shows nothing to a player who is not the host", () => {
    expect(html({ wentPrivateWhenEmpty: true, selfId: ids.u2 })).not.toContain(WENT_PRIVATE_NOTICE);
  });

  it("shows nothing in a room that never went private on its own", () => {
    expect(html({})).not.toContain(WENT_PRIVATE_NOTICE);
  });
});
