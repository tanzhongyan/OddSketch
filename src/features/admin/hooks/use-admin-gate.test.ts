import type { Session } from "@supabase/supabase-js";
import { afterEach, describe, expect, it } from "vitest";
import {
  canAttemptAdminReload,
  clearAdminReloadAttempt,
  isAdminPath,
  isLinkedSession,
  isSuperAdminPath,
  markAdminReloadAttempt,
  normalizeTotpCode,
  STEP_UP_ERROR_MESSAGE,
  toQrDataUri,
} from "./use-admin-gate";

describe("admin gate helpers", () => {
  it("matches only /admin and nested /admin/* paths", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/staff")).toBe(true);
    expect(isAdminPath("/admin/users/123")).toBe(true);
    expect(isAdminPath("/")).toBe(false);
    expect(isAdminPath("/administrator")).toBe(false);
    expect(isAdminPath("/board")).toBe(false);
    expect(isAdminPath(null)).toBe(false);
  });

  it("recognises only linked non-anonymous Supabase sessions", () => {
    const linked = {
      access_token: "token",
      user: { id: "u1", is_anonymous: false },
    } as unknown as Session;
    const anon = {
      access_token: "token",
      user: { id: "u2", is_anonymous: true },
    } as unknown as Session;
    const empty = {
      access_token: "",
      user: { id: "u3", is_anonymous: false },
    } as unknown as Session;

    expect(isLinkedSession(linked)).toBe(true);
    expect(isLinkedSession(anon)).toBe(false);
    expect(isLinkedSession(empty)).toBe(false);
    expect(isLinkedSession(null)).toBe(false);
  });

  it("normalizes TOTP input to at most 6 numeric digits", () => {
    expect(normalizeTotpCode("12a3-45 678")).toBe("123456");
    expect(normalizeTotpCode("009")).toBe("009");
  });

  it("normalizes QR SVG markup and preserves data URIs", () => {
    const uri = "data:image/svg+xml;utf-8,<svg></svg>";
    expect(toQrDataUri(uri)).toBe(uri);
    expect(toQrDataUri("<svg><rect/></svg>")).toBe(
      `data:image/svg+xml;utf8,${encodeURIComponent("<svg><rect/></svg>")}`,
    );
    expect(STEP_UP_ERROR_MESSAGE).toBe("That code did not work. Try the newest one.");
  });

  it("matches only Super_Admin paths and their nested descendants", () => {
    expect(isSuperAdminPath("/admin/staff")).toBe(true);
    expect(isSuperAdminPath("/admin/audit/123")).toBe(true);
    expect(isSuperAdminPath("/admin/payments")).toBe(true);
    expect(isSuperAdminPath("/admin/flags")).toBe(true);
    expect(isSuperAdminPath("/admin")).toBe(false);
    expect(isSuperAdminPath("/admin/rooms")).toBe(false);
    expect(isSuperAdminPath("/admin/staffroom")).toBe(false);
    expect(isSuperAdminPath(null)).toBe(false);
  });

  describe("reload guard helpers", () => {
    const originalWindow = globalThis.window;

    afterEach(() => {
      if (originalWindow === undefined) {
        Reflect.deleteProperty(globalThis, "window");
      } else {
        globalThis.window = originalWindow;
      }
    });

    it("suppresses repeated reload attempts on the same unknown admin path within TTL", () => {
      const store = new Map<string, string>();
      globalThis.window = {
        sessionStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => {
            store.set(k, v);
          },
          removeItem: (k: string) => {
            store.delete(k);
          },
        },
      } as unknown as Window & typeof globalThis;

      expect(canAttemptAdminReload("/admin/foo", 1_000)).toBe(true);
      markAdminReloadAttempt("/admin/foo", 1_000);
      expect(canAttemptAdminReload("/admin/foo", 5_000)).toBe(false);
      expect(canAttemptAdminReload("/admin/bar", 5_000)).toBe(true);
      expect(canAttemptAdminReload("/admin/foo", 20_000)).toBe(true);

      markAdminReloadAttempt("/admin/foo", 20_000);
      clearAdminReloadAttempt();
      expect(canAttemptAdminReload("/admin/foo", 21_000)).toBe(true);
    });
  });
});
