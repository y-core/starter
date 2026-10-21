import { describe, expect, it } from "bun:test";

import { v } from "@y-core/forge/validation";

import { UploadSchema } from "../../../src/uploads/model/schema";

const ONE_MIB = 1024 * 1024;

const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf", "text/plain"];

function fileOf(size: number, type: string, name = "upload.bin"): File {
  return new File([new Uint8Array(size)], name, { type });
}

/** The one message a refused input carries, or `null` when the schema accepted it. */
function refusalOf(input: unknown): string | null {
  const parsed = v.safeParse(UploadSchema, input);
  return parsed.success ? null : (parsed.issues[0]?.message ?? "");
}

/** The key of the field a refused input is refused on. */
function refusedKey(input: unknown): unknown {
  const parsed = v.safeParse(UploadSchema, input);
  return parsed.success ? null : parsed.issues[0]?.path?.[0]?.key;
}

describe("UploadSchema — the allowlist", () => {
  for (const type of ALLOWED_TYPES) {
    it(`accepts a ${type} file`, () => {
      expect(refusalOf({ file: fileOf(4, type) })).toBeNull();
    });
  }

  it("accepts an allowed type that carries a parameter, since a type is compared on its essence (RFC 9110 §8.3.1)", () => {
    expect(refusalOf({ file: fileOf(4, "text/plain; charset=utf-8") })).toBeNull();
  });

  it("accepts an allowed type written in capitals, since a type and subtype are case-insensitive", () => {
    expect(refusalOf({ file: fileOf(4, "IMAGE/PNG") })).toBeNull();
  });

  it("refuses a disallowed type whose parameter names an allowed one", () => {
    expect(refusalOf({ file: fileOf(4, "text/html; x=text/plain") })).toBe("Choose a PNG, JPEG, WebP, PDF or plain-text file.");
  });

  it("refuses a subtype that only begins with an allowed one", () => {
    expect(refusalOf({ file: fileOf(4, "text/plainx") })).toBe("Choose a PNG, JPEG, WebP, PDF or plain-text file.");
  });

  it("refuses an SVG, an image type that carries script", () => {
    expect(refusalOf({ file: fileOf(4, "image/svg+xml") })).toBe("Choose a PNG, JPEG, WebP, PDF or plain-text file.");
  });

  it("refuses an HTML file", () => {
    expect(refusalOf({ file: fileOf(4, "text/html") })).toBe("Choose a PNG, JPEG, WebP, PDF or plain-text file.");
  });

  it("refuses a file declaring no type at all", () => {
    expect(refusalOf({ file: fileOf(4, "") })).toBe("Choose a PNG, JPEG, WebP, PDF or plain-text file.");
  });
});

describe("UploadSchema — the size bounds", () => {
  it("accepts a one-byte file", () => {
    expect(refusalOf({ file: fileOf(1, "image/png") })).toBeNull();
  });

  it("refuses an empty file", () => {
    expect(refusalOf({ file: fileOf(0, "image/png") })).toBe("The file is empty.");
  });

  it("accepts a file of exactly 1 MiB", () => {
    expect(refusalOf({ file: fileOf(ONE_MIB, "image/png") })).toBeNull();
  });

  it("refuses a file one byte over 1 MiB", () => {
    expect(refusalOf({ file: fileOf(ONE_MIB + 1, "image/png") })).toBe("The file must be 1 MB or smaller.");
  });
});

describe("UploadSchema — the shape", () => {
  it("refuses a submission with no file, on the file field", () => {
    expect(refusedKey({})).toBe("file");
  });

  it("refuses a string where the file belongs", () => {
    expect(refusalOf({ file: "upload.png" })).toBe("Choose a file to upload.");
  });

  it("refuses a field the schema does not declare", () => {
    expect(refusedKey({ file: fileOf(4, "image/png"), name: "renamed.png" })).toBe("name");
  });
});
