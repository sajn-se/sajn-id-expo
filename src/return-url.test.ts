import { describe, expect, it } from "vitest";

import { isSajnLoginReturn } from "./return-url.js";

describe("isSajnLoginReturn", () => {
  it.each([
    ["exampleapp://auth", true],
    ["exampleapp:///auth", true],
    ["exampleapp://auth?sessionId=x", true],
    ["exampleapp://auth/done", true],
    ["EXAMPLEAPP://auth", true],
    ["exampleapp://author", false],
    ["exampleapp://settings", false],
    ["otherapp://auth", false],
  ])("with a custom scheme, %s is %s", (path, expected) => {
    expect(isSajnLoginReturn(path, "exampleapp://auth")).toBe(expected);
  });

  it.each([
    ["https://example.com/app/bankid", true],
    ["/app/bankid?x=1", true],
    ["/app/other", false],
  ])("with an https return URL, %s is %s", (path, expected) => {
    expect(isSajnLoginReturn(path, "https://example.com/app/bankid")).toBe(
      expected,
    );
  });
});
