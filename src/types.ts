// What passes between your backend and the app. `@sajn/id-expo/server` returns these, and the hook takes them unchanged.

export type SajnLoginStatus = "PENDING" | "COMPLETED" | "FAILED" | "EXPIRED";

/** What your backend's start endpoint returns to the app. */
export type SajnLoginStart = {
  /** Your backend's handle for the login. Never the sajn session ID. */
  loginId: string;
  /** BankID's link that opens the BankID app. Null when the call resumed an attempt that was already running. */
  autoStartUrl: string | null;
};

/** What your backend's poll endpoint returns to the app. `TResult` is your own session, such as a token. */
export type SajnLoginPoll<TResult> =
  | { status: "PENDING"; hintCode: string | null }
  | {
      status: "FAILED" | "EXPIRED";
      hintCode: string | null;
      attemptsRemaining: number;
    }
  | { status: "COMPLETED"; result: TResult };
