import type { User } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { accountFromUser } from "./use-account";

const user = (over: Partial<User>): User =>
  ({
    id: "u1",
    aud: "authenticated",
    created_at: "2026-12-01T00:00:00Z",
    app_metadata: {},
    user_metadata: {},
    ...over,
  }) as User;

describe("accountFromUser", () => {
  it("shows a guest with no session or an anonymous session", () => {
    expect(accountFromUser(null)).toEqual({ status: "guest", balance: null });
    expect(accountFromUser(user({ is_anonymous: true }))).toEqual({
      status: "guest",
      balance: null,
    });
  });

  it("shows a linked player from the session, with no balance", () => {
    const view = accountFromUser(
      user({
        is_anonymous: false,
        app_metadata: { providers: ["anonymous", "google"] },
        user_metadata: { full_name: "Real Name" },
      }),
    );
    expect(view).toEqual({
      status: "linked",
      handle: "Real Name",
      provider: "google",
      character: null,
      balance: null,
    });
  });

  it("shows a guest when the only provider is not Google", () => {
    const view = accountFromUser(
      user({ is_anonymous: false, app_metadata: { providers: ["anonymous", "discord"] } }),
    );
    expect(view).toEqual({ status: "guest", balance: null });
  });

  it("shows a linked email player from the session", () => {
    const view = accountFromUser(
      user({ is_anonymous: false, app_metadata: { providers: ["email"] } }),
    );
    expect(view).toMatchObject({ status: "linked", provider: "email" });
  });

  it("never shows a fixture handle", () => {
    const view = accountFromUser(
      user({ is_anonymous: false, app_metadata: { providers: ["google"] } }),
    );
    expect(view).toMatchObject({ status: "linked", handle: "Player" });
  });
});
