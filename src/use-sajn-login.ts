import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState, Linking } from "react-native";

import type { SajnLoginLanguage } from "./messages.js";
import {
  createSajnLoginController,
  type SajnLoginOptions,
  type SajnLoginPlatform,
  type SajnLoginState,
} from "./controller.js";

const platform: SajnLoginPlatform = {
  openUrl: url => Linking.openURL(url),
  onForeground: listener => {
    const subscription = AppState.addEventListener("change", next => {
      if (next === "active") listener();
    });
    return () => subscription.remove();
  },
};

export type SajnLogin<TResult> = {
  state: SajnLoginState<TResult>;
  /** The language of the messages, from the options. */
  language: SajnLoginLanguage;
  /** Starts a login. Call it from the button's press handler. */
  start: () => void;
  /** Starts a new attempt after a failure. */
  retry: () => void;
  /** Stops the login and ends the BankID order. */
  cancel: () => void;
  /** Opens the BankID app again while the login waits. */
  reopen: () => void;
};

/**
 * Logs a person in with BankID on the same device. `start`, `poll`, and `cancel` call your own backend, which holds
 * the sajn API key. Unmounting the screen ends a running login.
 */
export const useSajnLogin = <TResult>(
  options: SajnLoginOptions<TResult>,
): SajnLogin<TResult> => {
  const latest = useRef(options);
  latest.current = options;

  const [controller] = useState(() =>
    createSajnLoginController<TResult>(() => latest.current, platform),
  );
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );

  useEffect(() => controller.mount(), [controller]);

  return {
    state,
    language: options.language ?? "sv",
    start: () => void controller.start(),
    retry: () => void controller.retry(),
    cancel: controller.cancel,
    reopen: () => void controller.reopen(),
  };
};
