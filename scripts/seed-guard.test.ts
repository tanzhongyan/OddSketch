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
