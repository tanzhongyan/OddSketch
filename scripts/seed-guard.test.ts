import { describe, expect, it } from "vitest";
import { assertSeedTarget, positionalArgs } from "./seed-guard";

const url = (host: string) => `postgresql://postgres:password@${host}:5432/OddSketch`;

describe("assertSeedTarget", () => {
  it.each(["localhost", "127.0.0.1", "[::1]", "postgres", "host.docker.internal"])(
    "allows the local host %s",
    (host) => {
      expect(() => assertSeedTarget({ DATABASE_URL: url(host) }, [])).not.toThrow();
    },
  );

  it("refuses a remote host without --allow-remote", () => {
    expect(() => assertSeedTarget({ DATABASE_URL: url("db.abc.supabase.co") }, [])).toThrow(
      /--allow-remote/,
    );
  });

  it("allows a remote host with --allow-remote outside production", () => {
    expect(() =>
      assertSeedTarget({ DATABASE_URL: url("db.abc.supabase.co"), VERCEL_ENV: "preview" }, [
        "--allow-remote",
      ]),
    ).not.toThrow();
  });

  it("refuses a remote host in production even with --allow-remote", () => {
    expect(() =>
      assertSeedTarget({ DATABASE_URL: url("db.abc.supabase.co"), VERCEL_ENV: "production" }, [
        "--allow-remote",
      ]),
    ).toThrow(/production/);
  });

  it("refuses a host that only starts with a local name", () => {
    expect(() => assertSeedTarget({ DATABASE_URL: url("localhost.evil.com") }, [])).toThrow();
  });

  it.each([
    [
      "a ?host= query parameter that overrides a local host",
      "postgresql://u:p@localhost/d?host=prod.example.com",
    ],
    ["a ?hostaddr= query parameter", "postgresql://u:p@localhost/d?hostaddr=10.0.0.5"],
    ["an empty host with a remote ?host=", "postgresql:///d?host=prod.example.com"],
    ["an empty host with a socket path", "postgresql:///d?host=/var/run/postgresql"],
    ["an empty host and no parameter", "postgresql:///d"],
    ["the userinfo trick", "postgresql://localhost@evil.com:5432/d"],
    ["the userinfo trick with a password", "postgresql://localhost:5432@evil.com/d"],
    ["a comma list of hosts", "postgresql://localhost,evil.com/d"],
  ])("refuses %s", (_label, databaseUrl) => {
    expect(() => assertSeedTarget({ DATABASE_URL: databaseUrl }, [])).toThrow(/--allow-remote/);
  });

  it("still refuses a ?host= override in production even with --allow-remote", () => {
    expect(() =>
      assertSeedTarget(
        {
          DATABASE_URL: "postgresql://u:p@localhost/d?host=prod.example.com",
          VERCEL_ENV: "production",
        },
        ["--allow-remote"],
      ),
    ).toThrow(/production/);
  });

  it("allows a ?host= that names a local host", () => {
    expect(() =>
      assertSeedTarget({ DATABASE_URL: "postgresql://u:p@localhost/d?host=127.0.0.1" }, []),
    ).not.toThrow();
  });

  it("accepts an uppercase local host", () => {
    expect(() => assertSeedTarget({ DATABASE_URL: url("LOCALHOST") }, [])).not.toThrow();
  });

  it("refuses a missing or unparsable DATABASE_URL", () => {
    expect(() => assertSeedTarget({}, [])).toThrow(/DATABASE_URL/);
    expect(() => assertSeedTarget({ DATABASE_URL: "not a url" }, ["--allow-remote"])).toThrow(
      /DATABASE_URL/,
    );
  });
});

describe("positionalArgs", () => {
  it("drops flags", () => {
    expect(positionalArgs(["2026-01-01", "--allow-remote", "a"])).toEqual(["2026-01-01", "a"]);
  });
});
