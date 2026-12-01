import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");

function parseTomlSections(content: string): Record<string, Record<string, string>> {
  const sections: Record<string, Record<string, string>> = {};
  let current = "";
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+#.*$/, "").trim();
    if (!line || line.startsWith("#")) continue;
    const header = line.match(/^\[([^\]]+)\]$/);
    if (header?.[1]) {
      current = header[1].trim();
      sections[current] ??= {};
      continue;
    }
    const kv = line.match(/^([A-Za-z0-9_]+)\s*=\s*(.+)$/);
    if (kv?.[1] && kv[2] !== undefined) {
      const table = sections[current] ?? {};
      table[kv[1]] = kv[2].trim();
      sections[current] = table;
    }
  }
  return sections;
}

describe("supabase/config.toml local auth and realtime settings", () => {
  const toml = parseTomlSections(readFileSync(path.join(ROOT, "supabase/config.toml"), "utf8"));
  const envExample = readFileSync(path.join(ROOT, ".env.example"), "utf8");

  it("disables Supabase Realtime", () => {
    expect(toml.realtime?.enabled).toBe("false");
  });

  it("enables anonymous sign-ins and manual linking", () => {
    expect(toml.auth?.enable_anonymous_sign_ins).toBe("true");
    expect(toml.auth?.enable_manual_linking).toBe("true");
  });

  it("enables TOTP enrolment and verification", () => {
    expect(toml["auth.mfa.totp"]?.enroll_enabled).toBe("true");
    expect(toml["auth.mfa.totp"]?.verify_enabled).toBe("true");
  });

  it("enables Google and Discord OAuth providers reading secrets through env()", () => {
    expect(toml["auth.external.google"]?.enabled).toBe("true");
    expect(toml["auth.external.google"]?.client_id).toBe(
      '"env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID)"',
    );
    expect(toml["auth.external.google"]?.secret).toBe(
      '"env(SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET)"',
    );
    expect(toml["auth.external.google"]?.redirect_uri).toBe(
      '"http://127.0.0.1:54321/auth/v1/callback"',
    );

    expect(toml["auth.external.discord"]?.enabled).toBe("true");
    expect(toml["auth.external.discord"]?.client_id).toBe(
      '"env(SUPABASE_AUTH_EXTERNAL_DISCORD_CLIENT_ID)"',
    );
    expect(toml["auth.external.discord"]?.secret).toBe(
      '"env(SUPABASE_AUTH_EXTERNAL_DISCORD_SECRET)"',
    );
    expect(toml["auth.external.discord"]?.redirect_uri).toBe(
      '"http://127.0.0.1:54321/auth/v1/callback"',
    );
  });

  it("lists the local OAuth provider env variables in .env.example", () => {
    expect(envExample).toContain("SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID");
    expect(envExample).toContain("SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET");
    expect(envExample).toContain("SUPABASE_AUTH_EXTERNAL_DISCORD_CLIENT_ID");
    expect(envExample).toContain("SUPABASE_AUTH_EXTERNAL_DISCORD_SECRET");
  });

  it.each(["preview", "production"] as const)(
    "defines [remotes.%s] with project ref, site/redirect URLs, auth providers, TOTP, and realtime off",
    (remote) => {
      const prefix = `remotes.${remote}`;
      expect(toml[prefix]?.project_id).toMatch(/^"[^"]+"$/);
      expect(toml[`${prefix}.realtime`]?.enabled).toBe("false");

      const auth = toml[`${prefix}.auth`];
      expect(auth?.site_url).toMatch(/^"https:\/\//);
      expect(auth?.additional_redirect_urls).toMatch(/^\["https:\/\//);
      expect(auth?.enable_anonymous_sign_ins).toBe("true");
      expect(auth?.enable_manual_linking).toBe("true");

      expect(toml[`${prefix}.auth.mfa.totp`]?.enroll_enabled).toBe("true");
      expect(toml[`${prefix}.auth.mfa.totp`]?.verify_enabled).toBe("true");

      expect(toml[`${prefix}.auth.external.google`]?.enabled).toBe("true");
      expect(toml[`${prefix}.auth.external.google`]?.client_id).toBe(
        '"env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID)"',
      );
      expect(toml[`${prefix}.auth.external.google`]?.secret).toBe(
        '"env(SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET)"',
      );

      expect(toml[`${prefix}.auth.external.discord`]?.enabled).toBe("true");
      expect(toml[`${prefix}.auth.external.discord`]?.client_id).toBe(
        '"env(SUPABASE_AUTH_EXTERNAL_DISCORD_CLIENT_ID)"',
      );
      expect(toml[`${prefix}.auth.external.discord`]?.secret).toBe(
        '"env(SUPABASE_AUTH_EXTERNAL_DISCORD_SECRET)"',
      );
    },
  );
});
