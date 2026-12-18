import { describe, expect, it } from "vitest";

import { bankIdMessageId } from "./messages.js";

describe("bankIdMessageId", () => {
  it.each([
    ["PENDING", "outstandingTransaction", "RFA13"],
    ["PENDING", "noClient", "RFA1"],
    ["PENDING", "started", "RFA15"],
    ["PENDING", "userSign", "RFA9"],
    ["PENDING", "userMrtd", "RFA23"],
    ["PENDING", "aNewHintCode", "RFA21"],
    ["FAILED", "userCancel", "RFA6"],
    ["FAILED", "cancelled", "RFA3"],
    ["FAILED", "startFailed", "RFA17"],
    ["FAILED", "certificateErr", "RFA16"],
    ["FAILED", "expiredTransaction", "RFA8"],
    ["FAILED", "notSupportedByUserApp", "UPDATE_APP"],
    ["FAILED", "aNewHintCode", "RFA22"],
    ["FAILED", null, "RFA22"],
    ["EXPIRED", null, "RFA8"],
  ] as const)("maps %s %s to %s", (status, hintCode, id) => {
    expect(bankIdMessageId(status, hintCode)).toBe(id);
  });

  it("never reads a hint code from the object prototype", () => {
    expect(bankIdMessageId("PENDING", "toString")).toBe("RFA21");
  });
});
