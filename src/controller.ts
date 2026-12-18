import {
  BANKID_MESSAGES,
  bankIdMessageId,
  type SajnLoginLanguage,
  type SajnLoginMessageId,
  type SajnLoginMessages,
} from "./messages.js";
import type { SajnLoginPoll, SajnLoginStart } from "./types.js";

export type SajnLoginState<TResult> =
  | { phase: "idle" }
  | { phase: "starting" }
  | {
      phase: "waiting";
      hintCode: string | null;
      messageId: SajnLoginMessageId;
      message: string;
    }
  | {
      phase: "failed";
      hintCode: string | null;
      messageId: SajnLoginMessageId;
      message: string;
      /** What `start` or `poll` threw, when a request failed rather than BankID. */
      error?: unknown;
    }
  | { phase: "completed"; result: TResult };

export type SajnLoginOptions<TResult> = {
  /** Calls your backend's start endpoint. `loginId` is set on a retry that can continue the same login. */
  start: (loginId?: string) => Promise<SajnLoginStart>;
  /** Calls your backend's poll endpoint. */
  poll: (loginId: string) => Promise<SajnLoginPoll<TResult>>;
  /** Calls your backend's cancel endpoint. Errors are ignored. */
  cancel: (loginId: string) => Promise<unknown>;
  /** Default `sv`. */
  language?: SajnLoginLanguage;
  /** Replaces the texts of the messages you name. */
  messages?: Partial<SajnLoginMessages>;
  /** Milliseconds between polls. Default 1500. */
  pollInterval?: number;
  /** Failed poll requests in a row before the login fails. Default 5. */
  maxPollErrors?: number;
};

export type SajnLoginPlatform = {
  openUrl: (url: string) => Promise<unknown>;
  /** Calls `listener` each time the app returns to the foreground. Returns the unsubscribe function. */
  onForeground: (listener: () => void) => () => void;
};

type Login = {
  loginId: string | null;
  autoStartUrl: string | null;
  launchFailed: boolean;
  inFlight: boolean;
  errors: number;
  timer?: ReturnType<typeof setTimeout>;
};

export const createSajnLoginController = <TResult>(
  getOptions: () => SajnLoginOptions<TResult>,
  platform: SajnLoginPlatform,
) => {
  let state: SajnLoginState<TResult> = { phase: "idle" };
  // The running login. Every async step checks it is still current, so a late response after a cancel is dropped.
  let current: Login | null = null;
  // The last login that failed, and whether it has attempts left, for `retry`.
  let retryLoginId: string | undefined;
  const listeners = new Set<() => void>();

  const set = (next: SajnLoginState<TResult>) => {
    state = next;
    listeners.forEach(listener => listener());
  };

  const text = (id: SajnLoginMessageId) => {
    const { language = "sv", messages } = getOptions();
    return messages?.[id] ?? BANKID_MESSAGES[language][id];
  };

  const waiting = (hintCode: string | null, messageId: SajnLoginMessageId) =>
    set({ phase: "waiting", hintCode, messageId, message: text(messageId) });

  const fail = (
    hintCode: string | null,
    messageId: SajnLoginMessageId,
    error?: unknown,
  ) => {
    stop();
    set({
      phase: "failed",
      hintCode,
      messageId,
      message: text(messageId),
      ...(error === undefined ? {} : { error }),
    });
  };

  const stop = () => {
    clearTimeout(current?.timer);
    current = null;
  };

  const schedule = (login: Login) => {
    clearTimeout(login.timer);
    login.timer = setTimeout(
      () => void poll(),
      getOptions().pollInterval ?? 1500,
    );
  };

  const poll = async () => {
    const login = current;
    if (!login?.loginId || login.inFlight) return;

    clearTimeout(login.timer);
    login.inFlight = true;
    try {
      const response = await getOptions().poll(login.loginId);
      if (current !== login) return;
      login.errors = 0;

      if (response.status === "COMPLETED") {
        stop();
        set({ phase: "completed", result: response.result });
      } else if (response.status === "PENDING") {
        // The BankID app didn't open, so BankID is still waiting for it to start.
        const notOpened =
          login.launchFailed &&
          (response.hintCode === "outstandingTransaction" ||
            response.hintCode === "noClient");
        waiting(
          response.hintCode,
          notOpened ? "RFA2" : bankIdMessageId("PENDING", response.hintCode),
        );
        schedule(login);
      } else {
        retryLoginId =
          response.attemptsRemaining > 0 ? login.loginId : undefined;
        fail(
          response.hintCode,
          bankIdMessageId(response.status, response.hintCode),
        );
      }
    } catch (error) {
      if (current !== login) return;
      // The app can lose the network for a moment when it returns to the foreground.
      if (++login.errors < (getOptions().maxPollErrors ?? 5)) schedule(login);
      else fail(null, "RFA5", error);
    } finally {
      login.inFlight = false;
    }
  };

  const open = async (login: Login) => {
    if (!login.autoStartUrl) return;
    try {
      await platform.openUrl(login.autoStartUrl);
      login.launchFailed = false;
    } catch {
      login.launchFailed = true;
      if (current === login) waiting(null, "RFA2");
    }
  };

  const begin = async (loginId?: string) => {
    if (state.phase === "starting" || state.phase === "waiting") return;

    const login: Login = {
      loginId: null,
      autoStartUrl: null,
      launchFailed: false,
      inFlight: false,
      errors: 0,
    };
    current = login;
    retryLoginId = undefined;
    set({ phase: "starting" });

    let started: SajnLoginStart;
    try {
      started = await getOptions().start(loginId);
    } catch (error) {
      if (current === login) fail(null, "RFA5", error);
      return;
    }

    if (current !== login) {
      // Cancelled while the start was in flight: end the BankID order it began.
      void getOptions()
        .cancel(started.loginId)
        .catch(() => undefined);
      return;
    }

    login.loginId = started.loginId;
    login.autoStartUrl = started.autoStartUrl;
    waiting(null, started.autoStartUrl ? "RFA13" : "RFA1");
    schedule(login);
    await open(login);
  };

  const end = () => {
    const loginId = current?.loginId;
    stop();
    retryLoginId = undefined;
    if (loginId)
      void getOptions()
        .cancel(loginId)
        .catch(() => undefined);
  };

  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Starts a login. Does nothing while one runs. */
    start: () => begin(),
    /** Starts a new attempt after a failure, in the same login while it has attempts left. */
    retry: () =>
      state.phase === "failed" ? begin(retryLoginId) : Promise.resolve(),
    /** Stops the login, ends the BankID order, and returns to `idle`. */
    cancel: () => {
      end();
      set({ phase: "idle" });
    },
    /** Opens the BankID app again for the running attempt. Call it from a tap. */
    reopen: () =>
      current && state.phase === "waiting" ? open(current) : Promise.resolve(),
    /** Listens for the app's return to the foreground. Returns the cleanup, which also ends a running login. */
    mount: () => {
      const unsubscribe = platform.onForeground(() => void poll());
      return () => {
        unsubscribe();
        end();
        state = { phase: "idle" };
      };
    },
  };
};

export type SajnLoginController<TResult> = ReturnType<
  typeof createSajnLoginController<TResult>
>;
