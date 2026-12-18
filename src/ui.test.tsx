import { createElement, type ReactNode } from "react";
import { act, create, type ReactTestInstance } from "react-test-renderer";
import { describe, expect, it, vi } from "vitest";

import type { SajnLoginState } from "./controller.js";
import type { SajnLogin as SajnLoginHook } from "./use-sajn-login.js";
import { SajnLogin } from "./ui.js";

// react-native doesn't load in Node. Host components are enough to find the buttons and press them.
vi.mock("react-native", () => {
  const host =
    (name: string) =>
    ({ children, ...props }: { children?: ReactNode }) =>
      createElement(name, props, children);
  return {
    ActivityIndicator: host("ActivityIndicator"),
    Image: host("Image"),
    Pressable: host("Pressable"),
    Text: host("Text"),
    View: host("View"),
    StyleSheet: { create: <T,>(styles: T) => styles },
  };
});

const render = (
  state: SajnLoginState<unknown>,
  language: "sv" | "en" = "sv",
) => {
  const login: SajnLoginHook<unknown> = {
    state,
    language,
    start: vi.fn(),
    retry: vi.fn(),
    cancel: vi.fn(),
    reopen: vi.fn(),
  };
  let renderer!: ReturnType<typeof create>;
  act(() => {
    renderer = create(<SajnLogin login={login} appName="Exempelappen" />);
  });

  const textOf = (node: ReactTestInstance | string): string =>
    typeof node === "string" ? node : node.children.map(textOf).join("");
  // A hidden or busy button is disabled.
  const buttons = renderer.root.findAll(
    node => String(node.type) === "Pressable" && !node.props.disabled,
  );
  const press = (label: string) => {
    const button = buttons.find(node => textOf(node) === label);
    if (!button)
      throw new Error(
        `No button "${label}" in ${buttons.map(textOf).join(", ")}`,
      );
    act(() => button.props.onPress());
  };

  return { login, labels: buttons.map(textOf), press };
};

const waiting = (hintCode: string | null): SajnLoginState<unknown> => ({
  phase: "waiting",
  hintCode,
  messageId: "RFA13",
  message: "Försöker starta BankID-appen.",
});

describe("SajnLogin", () => {
  it("starts the login from the BankID button", () => {
    const { login, labels, press } = render({ phase: "idle" });

    expect(labels).toEqual(["Öppna BankID"]);
    press("Öppna BankID");
    expect(login.start).toHaveBeenCalledOnce();
  });

  it("reopens BankID or cancels while BankID hasn't opened the order", () => {
    const { login, labels, press } = render(waiting("outstandingTransaction"));

    expect(labels).toEqual(["Avbryt", "Öppna BankID igen"]);
    press("Öppna BankID igen");
    press("Avbryt");
    expect(login.reopen).toHaveBeenCalledOnce();
    expect(login.cancel).toHaveBeenCalledOnce();
  });

  it("offers only cancel once the person is in the BankID app", () => {
    const { labels } = render(waiting("userSign"));

    expect(labels).toEqual(["Avbryt"]);
  });

  it("retries or cancels after a failure", () => {
    const { login, labels, press } = render({
      phase: "failed",
      hintCode: "userCancel",
      messageId: "RFA6",
      message: "Åtgärden avbröts.",
    });

    expect(labels).toEqual(["Försök igen", "Avbryt"]);
    press("Försök igen");
    press("Avbryt");
    expect(login.retry).toHaveBeenCalledOnce();
    expect(login.cancel).toHaveBeenCalledOnce();
  });

  it("follows the hook's language", () => {
    const { labels } = render({ phase: "idle" }, "en");

    expect(labels).toEqual(["Open BankID"]);
  });
});
