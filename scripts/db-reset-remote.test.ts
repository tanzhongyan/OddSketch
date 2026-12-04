import { describe, expect, it } from "vitest";

import { assertResetTarget, knownRefs, refOfUrl } from "./db-reset-remote";

const PROD = "abcdefghijklmnopqrst";
const PREVIEW = "tsrqponmlkjihgfedcba";
const key = (ref: string) => `DATABASE_DIRECT_URL_${ref.toUpperCase()}`;
const env = {
  [key(PROD)]: `postgresql://postgres:pw@db.${PROD}.supabase.co:5432/postgres`,
  [key(PREVIEW)]: `postgresql://postgres.${PREVIEW}:pw@aws-0-ap.pooler.supabase.com:5432/postgres`,
};

describe("db reset guards", () => {
  it("returns the URL for a known ref with the typed confirmation", () => {
    expect(assertResetTarget({ ref: PROD, confirmation: `RESET ${PROD}`, env })).toBe(
      env[key(PROD)],
    );
    expect(assertResetTarget({ ref: PREVIEW, confirmation: `RESET ${PREVIEW}`, env })).toContain(
      PREVIEW,
    );
  });

  it("refuses a ref that has no URL in the environment", () => {
    expect(() =>
      assertResetTarget({ ref: "unknownref", confirmation: "RESET unknownref", env }),
    ).toThrow(/not one of/);
    expect(() => assertResetTarget({ ref: undefined, confirmation: "RESET ", env })).toThrow(
      /--ref/,
    );
  });

  it("refuses a missing or wrong confirmation", () => {
    for (const confirmation of [undefined, "", PROD, `reset ${PROD}`, `RESET ${PREVIEW}`]) {
      expect(() => assertResetTarget({ ref: PROD, confirmation, env })).toThrow(/type exactly/);
    }
  });

  it("refuses a URL whose host names another project or none", () => {
    const swapped = {
      [key(PROD)]: `postgresql://postgres:pw@db.${PREVIEW}.supabase.co:5432/postgres`,
    };
    expect(() =>
      assertResetTarget({ ref: PROD, confirmation: `RESET ${PROD}`, env: swapped }),
    ).toThrow(/points at project/);
    const local = { [key(PROD)]: "postgresql://postgres:pw@127.0.0.1:5432/x" };
    expect(() =>
      assertResetTarget({ ref: PROD, confirmation: `RESET ${PROD}`, env: local }),
    ).toThrow(/names no Supabase project/);
    const redirected = {
      [key(PROD)]: `postgresql://postgres:pw@db.${PROD}.supabase.co:5432/postgres?host=127.0.0.1`,
    };
    expect(() =>
      assertResetTarget({ ref: PROD, confirmation: `RESET ${PROD}`, env: redirected }),
    ).toThrow(/names no Supabase project/);
  });

  it("reads refs from the environment and ignores empty values", () => {
    expect(knownRefs({ ...env, DATABASE_DIRECT_URL_EMPTY: "", OTHER: "x" })).toEqual(
      [PROD, PREVIEW].sort(),
    );
    expect(refOfUrl("not a url")).toBeNull();
  });
});
