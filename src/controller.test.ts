import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createSajnLoginController,
  type SajnLoginOptions,
} from "./controller.js";
import type { SajnLoginPoll, SajnLoginStart } from "./types.js";

type Result = { token: string };

const pending = (hintCode: string | null): SajnLoginPoll<Result> => ({
  status: "PENDING",
  hintCode,
});

const setup = (overrides: Partial<SajnLoginOptions<Result>> = {}) => {
  const polls: SajnLoginPoll<Result>[] = [];
  let foreground = () => {};
  const options: SajnLoginOptions<Result> = {
    start: vi.fn(async (loginId?: string) => ({
      loginId: loginId ?? "login-1",
      autoStartUrl: "https://app.bankid.com/?autostarttoken=t",
    })),
    poll: vi.fn(async () => polls.shift() ?? pending("userSign")),
    cancel: vi.fn(async () => undefined),
    ...overrides,
  };
  const platform = {
    openUrl: vi.fn(async (_url: string) => undefined),
    onForeground: (listener: () => void) => {
      foreground = listener;
      return () => {
        foreground = () => {};
      };
    },
  };
  const controller = createSajnLoginController(() => options, platform);
  const unmount = controller.mount();

  return {
    controller,
    options,
    platform,
    polls,
    unmount,
    foreground: () => foreground(),
  };
};

const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("a login", () => {
  it("opens BankID, polls every 1.5 s with BankID's messages, and completes with the backend's result", async () => {
    const { controller, options, platform, polls } = setup();
    polls.push(pending("outstandingTransaction"), pending("userSign"), {
      status: "COMPLETED",
      result: { token: "t-1" },
    });

    await controller.start();
    expect(platform.openUrl).toHaveBeenCalledWith(
      "https://app.bankid.com/?autostarttoken=t",
    );
    expect(controller.getState()).toMatchObject({
      phase: "waiting",
      messageId: "RFA13",
      message: "Försöker starta BankID-appen.",
    });

    await vi.advanceTimersByTimeAsync(1499);
    expect(options.poll).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(options.poll).toHaveBeenCalledWith("login-1");

    await vi.advanceTimersByTimeAsync(1500);
    expect(controller.getState()).toMatchObject({
      phase: "waiting",
      hintCode: "userSign",
      messageId: "RFA9",
    });

    await vi.advanceTimersByTimeAsync(1500);
    expect(controller.getState()).toEqual({
      phase: "completed",
      result: { token: "t-1" },
    });

    await vi.advanceTimersByTimeAsync(10_000);
    expect(options.poll).toHaveBeenCalledTimes(3);
  });

  it("polls at once when the app returns to the foreground", async () => {
    const { controller, options, foreground } = setup();

    await controller.start();
    foreground();
    await flush();

    expect(options.poll).toHaveBeenCalledTimes(1);
  });

  it("ignores a second start while one runs", async () => {
    const { controller, options } = setup();

    void controller.start();
    void controller.start();
    await flush();

    expect(options.start).toHaveBeenCalledTimes(1);
  });

  it("keeps polling through a few network errors, then fails", async () => {
    const error = new Error("offline");
    const { controller } = setup({
      poll: vi.fn(async () => Promise.reject(error)),
      maxPollErrors: 3,
    });

    await controller.start();
    await vi.advanceTimersByTimeAsync(1500 * 2);
    expect(controller.getState().phase).toBe("waiting");

    await vi.advanceTimersByTimeAsync(1500);
    expect(controller.getState()).toMatchObject({
      phase: "failed",
      messageId: "RFA5",
      error,
    });
  });

  it("tells the person to install BankID when the app can't open", async () => {
    const { controller, platform, polls } = setup();
    platform.openUrl.mockRejectedValueOnce(new Error("no handler"));
    polls.push(pending("outstandingTransaction"));

    await controller.start();
    await vi.advanceTimersByTimeAsync(1500);

    expect(controller.getState()).toMatchObject({
      phase: "waiting",
      messageId: "RFA2",
    });
  });
});

describe("a failed login", () => {
  it("shows BankID's message and retries in the same login while attempts remain", async () => {
    const { controller, options, polls } = setup();
    polls.push({
      status: "FAILED",
      hintCode: "userCancel",
      attemptsRemaining: 4,
    });

    await controller.start();
    await vi.advanceTimersByTimeAsync(1500);
    expect(controller.getState()).toMatchObject({
      phase: "failed",
      hintCode: "userCancel",
      message: "Åtgärden avbröts.",
    });

    await controller.retry();
    expect(options.start).toHaveBeenLastCalledWith("login-1");
    expect(controller.getState().phase).toBe("waiting");
  });

  it("retries with a new login when no attempts remain", async () => {
    const { controller, options, polls } = setup();
    polls.push({ status: "EXPIRED", hintCode: null, attemptsRemaining: 0 });

    await controller.start();
    await vi.advanceTimersByTimeAsync(1500);
    expect(controller.getState()).toMatchObject({
      phase: "failed",
      messageId: "RFA8",
    });

    await controller.retry();
    expect(options.start).toHaveBeenLastCalledWith(undefined);
  });
});

describe("cancel", () => {
  it("ends the BankID order and drops a poll response that arrives after it", async () => {
    let answer: (poll: SajnLoginPoll<Result>) => void = () => {};
    const { controller, options } = setup({
      poll: vi.fn(
        () => new Promise<SajnLoginPoll<Result>>(resolve => (answer = resolve)),
      ),
    });

    await controller.start();
    await vi.advanceTimersByTimeAsync(1500);
    controller.cancel();
    answer({ status: "COMPLETED", result: { token: "late" } });
    await flush();

    expect(options.cancel).toHaveBeenCalledWith("login-1");
    expect(controller.getState()).toEqual({ phase: "idle" });
  });

  it("ends a login whose start was still in flight", async () => {
    let started: (value: SajnLoginStart) => void = () => {};
    const { controller, options, platform } = setup({
      start: vi.fn(
        () => new Promise<SajnLoginStart>(resolve => (started = resolve)),
      ),
    });

    void controller.start();
    controller.cancel();
    started({ loginId: "login-2", autoStartUrl: "https://app.bankid.com/" });
    await flush();

    expect(options.cancel).toHaveBeenCalledWith("login-2");
    expect(platform.openUrl).not.toHaveBeenCalled();
    expect(controller.getState()).toEqual({ phase: "idle" });
  });

  it("happens on unmount, which also stops polling", async () => {
    const { controller, options, unmount } = setup();

    await controller.start();
    unmount();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(options.cancel).toHaveBeenCalledWith("login-1");
    expect(options.poll).not.toHaveBeenCalled();
  });
});

describe("messages", () => {
  it("use the language and the overrides the app passes", async () => {
    const { controller, polls } = setup({
      language: "en",
      messages: { RFA9: "Open BankID and approve." },
    });
    polls.push(pending("started"), pending("userSign"));

    await controller.start();
    await vi.advanceTimersByTimeAsync(1500);
    expect(controller.getState()).toMatchObject({
      message:
        "Searching for BankID. Make sure you have a valid BankID on this device.",
    });

    await vi.advanceTimersByTimeAsync(1500);
    expect(controller.getState()).toMatchObject({
      message: "Open BankID and approve.",
    });
  });
});
