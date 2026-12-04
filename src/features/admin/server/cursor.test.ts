import { TRPCError } from "@trpc/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { decodeCursor, encodeCursor } from "./cursor";

const numSchema = z.strictObject({ id: z.number().int() });
const dateSchema = z.strictObject({ date: z.iso.date() });

describe("admin cursor codec", () => {
  it("round-trips a payload that matches the schema", () => {
    const cursor = encodeCursor({ id: 42 });
    expect(decodeCursor(cursor, numSchema)).toEqual({ id: 42 });
  });

  it("encodes as URL-safe base64 JSON", () => {
    const cursor = encodeCursor({ date: "2026-12-04" });
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(cursor, "base64url").toString("utf8")).toBe('{"date":"2026-12-04"}');
  });

  it("refuses a payload whose field has the wrong type", () => {
    const cursor = encodeCursor({ id: "42" });
    expect(() => decodeCursor(cursor, numSchema)).toThrow(TRPCError);
    expect(() => decodeCursor(cursor, numSchema)).toThrow(/Invalid cursor/);
  });

  it("refuses a payload with an extra key, because the schema is strict", () => {
    const cursor = encodeCursor({ id: 1, extra: true });
    expect(() => decodeCursor(cursor, numSchema)).toThrow(TRPCError);
  });

  it("refuses a payload from a different schema", () => {
    const cursor = encodeCursor({ date: "2026-12-04" });
    expect(() => decodeCursor(cursor, numSchema)).toThrow(/Invalid cursor/);
  });

  it("refuses a value that fails the schema's own check", () => {
    const cursor = encodeCursor({ date: "2026-13-45" });
    expect(() => decodeCursor(cursor, dateSchema)).toThrow(/Invalid cursor/);
  });

  it("refuses text that is not base64url JSON", () => {
    expect(() => decodeCursor("!!!not-a-cursor!!!", numSchema)).toThrow(/Invalid cursor/);
    expect(() => decodeCursor(Buffer.from("not json").toString("base64url"), numSchema)).toThrow(
      /Invalid cursor/,
    );
  });

  it("refuses an empty cursor", () => {
    expect(() => decodeCursor("", numSchema)).toThrow(/Invalid cursor/);
  });
});
