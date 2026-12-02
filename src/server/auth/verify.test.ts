import { beforeEach, describe, expect, it, vi } from "vitest";

const supabase = vi.hoisted(() => ({
  createClient: vi.fn(),
  getClaims: vi.fn(),
}));
const envMock = vi.hoisted(() => ({
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co" as string | undefined,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key" as string | undefined,
}));

vi.mock("@supabase/supabase-js", () => ({ createClient: supabase.createClient }));
vi.mock("~/shared/config/env", () => ({ env: envMock }));

import { verifyAccessToken } from "./verify";

describe("verifyAccessToken", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    envMock.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.co";
    envMock.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    supabase.createClient.mockReturnValue({ auth: { getClaims: supabase.getClaims } });
  });

  it("returns null when either Supabase env var is unset", async () => {
    envMock.NEXT_PUBLIC_SUPABASE_URL = undefined;
    await expect(verifyAccessToken("t")).resolves.toBeNull();
    envMock.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.co";
    envMock.NEXT_PUBLIC_SUPABASE_ANON_KEY = undefined;
    await expect(verifyAccessToken("t")).resolves.toBeNull();
    expect(supabase.createClient).not.toHaveBeenCalled();
  });

  it("calls auth.getClaims(token) on a client without session persistence", async () => {
    supabase.getClaims.mockResolvedValue({
      data: { claims: { sub: "u1", is_anonymous: false } },
      error: null,
    });
    await expect(verifyAccessToken("t")).resolves.toEqual({ sub: "u1", is_anonymous: false });
    expect(supabase.createClient).toHaveBeenCalledWith("https://project.supabase.co", "anon-key", {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    expect(supabase.getClaims).toHaveBeenCalledWith("t");
  });

  it("creates the client once per url and key, not once per call", async () => {
    supabase.getClaims.mockResolvedValue({ data: { claims: { sub: "u1" } }, error: null });
    envMock.NEXT_PUBLIC_SUPABASE_URL = "https://reuse.supabase.co";
    await verifyAccessToken("a");
    await verifyAccessToken("b");
    expect(supabase.createClient).toHaveBeenCalledTimes(1);
  });

  it("returns null when getClaims returns an error", async () => {
    supabase.getClaims.mockResolvedValue({ data: null, error: new Error("bad signature") });
    await expect(verifyAccessToken("t")).resolves.toBeNull();
  });
});
