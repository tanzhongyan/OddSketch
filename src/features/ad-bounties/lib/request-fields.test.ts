import {
  REFERENCE_IMAGE_MAX_BYTES,
  REQUEST_DESCRIPTION_MAX_CHARS,
  requestDescriptionSchema,
} from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { sniffImage } from "~/server/images/sniff";
import { jpegHeader, pngHeader, webpHeader } from "../testing/image-headers";
import { parseDescription } from "./request-fields";

const ascii = (text: string) => new TextEncoder().encode(text);

describe("parseDescription", () => {
  it("trims and keeps one plain line", () => {
    expect(parseDescription("  Draw a ghost  ")).toEqual({ ok: true, value: "Draw a ghost" });
  });

  it("rejects empty text, line breaks, tabs and C1 controls", () => {
    for (const bad of ["", "   ", "a\nb", "a\tb", "a\u0085b", "a\u2028b", "x".repeat(141)]) {
      expect(parseDescription(bad).ok).toBe(false);
    }
  });

  it("accepts a description of exactly the maximum length and refuses one more character", () => {
    const max = "x".repeat(REQUEST_DESCRIPTION_MAX_CHARS);
    expect(parseDescription(max)).toEqual({ ok: true, value: max });
    const over = parseDescription(`${max}x`);
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.error.length).toBeGreaterThan(0);
  });

  it("reports the schema's own message for an empty description", () => {
    const result = parseDescription("");
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.error).toBe(requestDescriptionSchema.safeParse("").error?.issues[0]?.message);
  });

  it("falls back to a generic message when the schema fails without an issue", () => {
    const spy = vi
      .spyOn(requestDescriptionSchema, "safeParse")
      .mockReturnValueOnce({ success: false, error: { issues: [] } } as never);
    try {
      expect(parseDescription("anything")).toEqual({ ok: false, error: "Invalid description" });
    } finally {
      spy.mockRestore();
    }
  });

  it("P15: returns an error or a trimmed line of 1 to 140 code points without controls", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary", maxLength: 200 }), (text) => {
        const result = parseDescription(text);
        if (!result.ok) return true;
        const length = [...result.value].length;
        return (
          result.value === result.value.trim() &&
          length >= 1 &&
          length <= REQUEST_DESCRIPTION_MAX_CHARS &&
          !/[\p{Cc}\u2028\u2029]/u.test(result.value)
        );
      }),
    );
  });
});

describe("sniffImage", () => {
  it("reads PNG, JPEG and WebP sizes from their own bytes", () => {
    expect(sniffImage(pngHeader(640, 480))).toEqual({
      contentType: "image/png",
      width: 640,
      height: 480,
    });
    expect(sniffImage(jpegHeader(1024, 768))).toEqual({
      contentType: "image/jpeg",
      width: 1024,
      height: 768,
    });
    expect(sniffImage(webpHeader("VP8X", 800, 600))).toEqual({
      contentType: "image/webp",
      width: 800,
      height: 600,
    });
    expect(sniffImage(webpHeader("VP8L", 300, 200))?.width).toBe(300);
    expect(sniffImage(webpHeader("VP8 ", 320, 240))?.height).toBe(240);
  });

  it("refuses SVG, HTML named .png, GIF and an empty file", () => {
    expect(sniffImage(ascii('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(sniffImage(ascii("<html><script>alert(1)</script></html>"))).toBeNull();
    expect(sniffImage(ascii("GIF89a\u0001\u0000\u0001\u0000"))).toBeNull();
    expect(sniffImage(new Uint8Array())).toBeNull();
  });

  it("refuses 262 145 bytes, 1025 px a side and a zero size", () => {
    const big = new Uint8Array(REFERENCE_IMAGE_MAX_BYTES + 1);
    big.set(pngHeader(10, 10));
    expect(sniffImage(big)).toBeNull();
    const atLimit = new Uint8Array(REFERENCE_IMAGE_MAX_BYTES);
    atLimit.set(pngHeader(1024, 1024));
    expect(sniffImage(atLimit)?.width).toBe(1024);
    expect(sniffImage(pngHeader(1025, 10))).toBeNull();
    expect(sniffImage(jpegHeader(10, 1025))).toBeNull();
    expect(sniffImage(webpHeader("VP8X", 1025, 10))).toBeNull();
    expect(sniffImage(pngHeader(0, 10))).toBeNull();
  });

  it("refuses a truncated header", () => {
    expect(sniffImage(pngHeader(10, 10).subarray(0, 20))).toBeNull();
    expect(sniffImage(jpegHeader(10, 10).subarray(0, 6))).toBeNull();
    expect(sniffImage(webpHeader("VP8X", 10, 10).subarray(0, 26))).toBeNull();
  });

  it("P16: names a type only on its magic bytes, within the byte and pixel limits", () => {
    const magic = fc.constantFrom(
      new Uint8Array(),
      pngHeader(1, 1).subarray(0, 8),
      new Uint8Array([0xff, 0xd8, 0xff]),
      ascii("RIFF\u0000\u0000\u0000\u0000WEBP"),
    );
    fc.assert(
      fc.property(magic, fc.uint8Array({ maxLength: 64 }), (head, tail) => {
        const bytes = new Uint8Array([...head, ...tail]);
        const result = sniffImage(bytes);
        if (result === null) return true;
        const starts = (prefix: number[]) => prefix.every((b, i) => bytes[i] === b);
        const magicOk =
          (result.contentType === "image/png" &&
            starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ||
          (result.contentType === "image/jpeg" && starts([0xff, 0xd8, 0xff])) ||
          (result.contentType === "image/webp" &&
            starts([...ascii("RIFF")]) &&
            starts([...bytes.subarray(0, 8), ...ascii("WEBP")]));
        return (
          magicOk &&
          bytes.length <= REFERENCE_IMAGE_MAX_BYTES &&
          result.width >= 1 &&
          result.width <= 1024 &&
          result.height >= 1 &&
          result.height <= 1024
        );
      }),
    );
  });
});
