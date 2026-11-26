import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  acquireSession,
  type ChannelLike,
  type ChannelStatus,
  type ChatLine,
  type ChatMsg,
  type Clock,
  clampHandle,
  createLobbyReader,
  createRoomSession,
  defaultSettings,
  eligibleThemes,
  fuseMs,
  GATES,
  GRACE_MS,
  type Guess,
  type Label,
  LOBBY_TOPIC,
  type MatchEndMsg,
  type MatchState,
  makeMatchState,
  makeRoomView,
  type PlayerState,
  parsePresence,
  type RoomCard,
  type RoomCode,
  type RoomPresence,
  type RoomSession,
  type RoomSettings,
  type RoomStatus,
  type RoomView,
  rankInRoom,
  realClock,
  roomChannelOptions,
  roomCodeSchema,
  roomSettingsSchema,
  roomTopic,
  SETTING_LIMITS,
  type Standing,
  type StartBlocker,
  type StrokeReceiver,
  startBlocker,
  type ThemeRef,
  type TurnResultMsg,
  toThemeRef,
  type UserId,
} from "./index";

const FEATURE_DIR = import.meta.dirname;

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.endsWith(".ts")) {
      results.push(full);
    }
  }
  return results;
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

describe("ghost-rooms purity", () => {
  it("pure folders import no react, react-dom, window, document or @supabase", () => {
    const pureDirs = ["schemas", "lib", "realtime", "testing"];
    const files = [
      ...pureDirs.flatMap((d) => collectTsFiles(path.join(FEATURE_DIR, d))),
      path.join(FEATURE_DIR, "server/credit.ts"),
    ];
    expect(files.length).toBeGreaterThan(0);

    const badImport = /from\s+["'](react|react-dom|@supabase\/[^"']+)["']/;
    const badGlobal = /\b(window|document|localStorage)\b/;

    for (const file of files) {
      const code = stripComments(readFileSync(file, "utf8"));
      expect(code, `${file} must not import react/supabase`).not.toMatch(badImport);
      expect(code, `${file} must not reference browser globals`).not.toMatch(badGlobal);
    }
  });

  it("index.ts has the // UI exports line and no line above it re-exports from components/ or hooks/", () => {
    const content = readFileSync(path.join(FEATURE_DIR, "index.ts"), "utf8");
    const lines = content.split(/\r?\n/);
    const uiIndex = lines.findIndex((line) => line.trim() === "// UI exports");
    expect(uiIndex).toBeGreaterThan(-1);

    const above = lines.slice(0, uiIndex).join("\n");
    expect(above).not.toMatch(/from\s+["'][^"']*(components|hooks)\//);
  });

  it("no file under the feature calls Math.random in lib/", () => {
    const libFiles = collectTsFiles(path.join(FEATURE_DIR, "lib"));
    expect(libFiles.length).toBeGreaterThan(0);

    for (const file of libFiles) {
      const code = stripComments(readFileSync(file, "utf8"));
      expect(code, `${file} must not call Math.random()`).not.toMatch(/Math\.random\s*\(/);
    }
  });

  it("exports the public pure surface", () => {
    const values = [
      defaultSettings,
      SETTING_LIMITS,
      roomSettingsSchema,
      roomCodeSchema,
      parsePresence,
      clampHandle,
      roomTopic,
      LOBBY_TOPIC,
      roomChannelOptions,
      realClock,
      createRoomSession,
      acquireSession,
      createLobbyReader,
      startBlocker,
      rankInRoom,
      fuseMs,
      eligibleThemes,
      toThemeRef,
      GRACE_MS,
      GATES,
      makeRoomView,
      makeMatchState,
    ];
    for (const value of values) {
      expect(value).toBeDefined();
    }

    // Type-level check that all public types are re-exported and usable.
    type _PublicTypes = [
      RoomSettings,
      RoomCode,
      UserId,
      Label,
      ThemeRef,
      MatchState,
      PlayerState,
      Guess,
      Standing,
      RoomPresence,
      RoomCard,
      TurnResultMsg,
      MatchEndMsg,
      ChatMsg,
      ChannelLike,
      ChannelStatus,
      Clock,
      RoomSession,
      RoomView,
      RoomStatus,
      ChatLine,
      StrokeReceiver,
      StartBlocker,
    ];
    const typeCheck: _PublicTypes | null = null;
    expect(typeCheck).toBeNull();
  });
});
