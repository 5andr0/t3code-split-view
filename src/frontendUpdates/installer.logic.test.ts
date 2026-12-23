import { describe, expect, it } from "vite-plus/test";
import { assetPath, parseUpdate } from "./installer";

describe("Split View updates", () => {
  it("only accepts the requested desktop tag and complete archive digests", () => {
    const version = "0.1.18-nightly.20261220.6504";
    const update = { version, build: version + "-42", app: "a".repeat(64), media: "b".repeat(64) };
    expect(parseUpdate(version, update)).toEqual(update);
    expect(() => parseUpdate("0.1.17", update)).toThrow();
    expect(() => parseUpdate(version, { ...update, build: "0.1.17-42" })).toThrow();
    expect(() => parseUpdate(version, { ...update, app: "" })).toThrow();
    expect(() => parseUpdate(version, { ...update, build: version + "-../other" })).toThrow();
  });
  it("keeps extracted files inside the selected build on Windows and POSIX", () => {
    expect(assetPath("assets/pdfjs-6.4.299/module.wasm")).toEqual([
      "assets",
      "pdfjs-6.4.299",
      "module.wasm",
    ]);
    for (const path of [
      "../index.html",
      "assets/../index.html",
      "assets/..\\other",
      "/index.html",
      "assets/con.js",
      "assets/abc:xyz",
      "assets/trailing.",
      "other/file",
      "assets//file",
    ]) {
      expect(() => assetPath(path)).toThrow();
    }
  });
});
