import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { roomCategories } from "../lib/categories";
import { selectRole } from "../realtime/room-state";
import { ids, makeRoomState, makeSettings } from "../testing/room-fixtures";
import {
  ChangeName,
  ChangeNamePanel,
  type ChangeNamePanelProps,
  NAME_TAKEN_TEXT,
  nextName,
} from "./change-name";
import { Lobby } from "./lobby";

const panel = (over: Partial<ChangeNamePanelProps> = {}) =>
  renderToStaticMarkup(
    <ChangeNamePanel
      id="me"
      value="Moody Teapot 4821"
      error={null}
      pending={false}
      onChange={() => {}}
      onSave={() => {}}
      onCancel={() => {}}
      {...over}
    />,
  );

describe("ChangeNamePanel", () => {
  it("labels the field and ties the rules to it", () => {
    const out = panel();
    expect(out).toContain('aria-label="Change your name"');
    expect(out).toContain('for="me-input"');
    expect(out).toContain(">New name<");
    expect(out).toContain('aria-describedby="me-hint"');
    expect(out).toContain("3 to 20 letters, numbers, spaces, _ or -");
    expect(out).toContain('maxLength="20"');
    expect(out).not.toContain('aria-invalid="');
  });

  it("marks the field invalid and announces a refused name inline", () => {
    const out = panel({ error: "Pick a friendlier name." });
    expect(out).toContain('aria-invalid="true"');
    expect(out).toContain('aria-describedby="me-hint me-error"');
    expect(out).toMatch(/role="alert"[^>]*>Pick a friendlier name\.</);
  });

  it("shows Saving and disables both buttons while the save is in flight", () => {
    const out = panel({ pending: true });
    expect(out).toContain("Saving...");
    expect(out.match(/<button[^>]* disabled=""/g)?.length).toBe(2);
  });

  it("saves on submit and cancels on Escape, but neither while pending", () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    const form = (pending: boolean) =>
      ChangeNamePanel({
        id: "me",
        value: "Ada",
        error: null,
        pending,
        onChange: () => {},
        onSave,
        onCancel,
      }).props as {
        onSubmit: (event: { preventDefault: () => void }) => void;
        onKeyDown: (event: { key: string; preventDefault: () => void }) => void;
      };
    const event = { preventDefault: () => {} };
    form(true).onSubmit(event);
    form(true).onKeyDown({ key: "Escape", ...event });
    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    form(false).onSubmit(event);
    form(false).onKeyDown({ key: "Escape", ...event });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe("nextName", () => {
  it("refuses a name another seat shows, in any case, before anything is saved", () => {
    expect(nextName("  big   SPOON ", "Ada", ["Big Spoon"])).toEqual({
      kind: "refused",
      text: NAME_TAKEN_TEXT,
    });
  });

  it("refuses a name the profile rules refuse, closes on the same name, else saves it clean", () => {
    expect(nextName("ab", "Ada", [])).toEqual({
      kind: "refused",
      text: "Use 3 to 20 characters.",
    });
    expect(nextName(" Ada Lovelace ", "Ada Lovelace", [])).toEqual({ kind: "same" });
    expect(nextName("Big   Spoon", "Ada", ["Bo"])).toEqual({ kind: "save", name: "Big Spoon" });
  });
});

describe("ChangeName", () => {
  const render = (refusal: { id: number; text: string } | null) =>
    renderToStaticMarkup(
      <ChangeName current="Ada" taken={[]} refusal={refusal} onSave={async () => null} />,
    );

  it("starts as one Change name button with a quiet status region", () => {
    const out = render(null);
    expect(out).toMatch(/<button[^>]*>.*Change name<\/button>/);
    expect(out).toContain('role="status"');
    expect(out).not.toContain("<form");
    expect(out).not.toContain('role="alert"');
  });

  it("says under the button when the room kept the old name", () => {
    expect(render({ id: 7, text: "Names cannot change during a match." })).toMatch(
      /role="alert"[^>]*>Names cannot change during a match\.</,
    );
  });
});

describe("Lobby Change name", () => {
  const lobby = (selfId: string, onRename?: (name: string) => Promise<string | null>) => {
    const state = makeRoomState({
      settings: makeSettings({ visibility: "private" }),
      selfId,
    });
    return renderToStaticMarkup(
      <Lobby
        state={state}
        role={selectRole(state)}
        code="ABCD"
        inviteUrl="https://oddsketch.example/rooms/ABCD"
        categories={roomCategories()}
        hostNotice={null}
        onReady={() => {}}
        onStart={() => {}}
        onSettings={() => {}}
        onChat={() => true}
        onRename={onRename}
      />,
    );
  };

  it("shows the control once, on the player's own seat", () => {
    const out = lobby(ids.u2, async () => null);
    expect(out.match(/Change name/g)).toHaveLength(1);
    const ownSeat = out.split("<li").find((seat) => seat.includes("Change name")) ?? "";
    expect(ownSeat).toContain(">You<");
  });

  it("hides it when the room cannot save a name", () => {
    expect(lobby(ids.u2)).not.toContain("Change name");
  });
});
