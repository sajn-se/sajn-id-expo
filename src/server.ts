// Calls sajn ID Inloggning's Session API and headless login. Server only: it holds your sajn API key.
// The shapes follow sajn's v1 contract at API version 2026-10.

import type { SajnLoginPoll, SajnLoginStatus } from "./types.js";

export type {
  SajnLoginPoll,
  SajnLoginStart,
  SajnLoginStatus,
} from "./types.js";

/** Pinned, so a change of the account's default API version never changes these calls. */
export const SAJN_API_VERSION = "2026-10";

export type SajnLoginEnvironment = "TEST" | "PRODUCTION";

export type SajnLoginClaims = {
  sub: string;
  amr: string[];
  auth_time: number;
  name: string | null;
  given_name: string | null;
  family_name: string | null;
  birthdate: string | null;
  nin: string | null;
  nin_type: string | null;
};

/** `GET /api/v1/login/sessions/{id}`. */
export type SajnLoginSession = {
  id: string;
  status: SajnLoginStatus;
  environment: SajnLoginEnvironment;
  method: string | null;
  completedAt: string | null;
  state: string | null;
  sub: string | null;
  /** The claims the client is approved for. A claim it isn't approved for is null. */
  claims: SajnLoginClaims | null;
  loginUrl: string | null;
  expiresAt: string | null;
};

/** `POST /api/v1/login/sessions/{id}/start`. */
export type SajnLoginAttemptStarted = {
  id: string;
  method: string;
  qrCode: string | null;
  autoStartToken: string | null;
  autoStartUrl: string | null;
  expiresAt: string;
};

/** `POST /api/v1/login/sessions/{id}/poll` and `/cancel`. */
export type SajnLoginAttemptStatus = {
  id: string;
  status: SajnLoginStatus;
  hintCode: string | null;
  qrCode: string | null;
  attemptsRemaining: number;
};

/** The person's device, as your server sees the app's request. */
export type SajnLoginDevice = {
  /** The IP address of the app's request. Never your server's own address. */
  endUserIp: string;
  /** The `User-Agent` header of the app's request. */
  userAgent?: string;
};

export class SajnApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
    readonly requestId: string | undefined,
  ) {
    super(message);
    this.name = "SajnApiError";
  }
}

export type SajnLoginConfig = {
  /** A sajn API key with access to the client's workspace. */
  apiKey: string;
  /** The client's `client_id`. A test client's starts with `test_`. */
  clientId: string;
  /** Registered on the client. Where the BankID app sends the person back, such as `exampleapp://auth`. */
  returnUrl: string;
  /** Default `https://app.sajn.se`. */
  baseUrl?: string;
  fetch?: typeof fetch;
};

export const createSajnLogin = (config: SajnLoginConfig) => {
  const baseUrl = (config.baseUrl ?? "https://app.sajn.se").replace(/\/+$/, "");
  const doFetch = config.fetch ?? fetch;
  // A test client runs in BankID's test environment. Accept a login only from the environment of the client.
  const environment: SajnLoginEnvironment = config.clientId.startsWith("test_")
    ? "TEST"
    : "PRODUCTION";

  const call = async <T>(
    method: "GET" | "POST",
    path: string,
    body?: object,
  ): Promise<T> => {
    const response = await doFetch(`${baseUrl}/api/v1/login/sessions${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Sajn-Version": SAJN_API_VERSION,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      const error = (await response.json().catch(() => ({}))) as {
        code?: string;
        message?: string;
        requestId?: string;
      };
      throw new SajnApiError(
        response.status,
        error.code,
        `sajn returned ${response.status}${error.message ? `: ${error.message}` : ""}`,
        error.requestId,
      );
    }

    return (await response.json()) as T;
  };

  const session = (id: string) => `/${encodeURIComponent(id)}`;

  const createSession = (options: { state?: string } = {}) =>
    call<SajnLoginSession>("POST", "", {
      clientId: config.clientId,
      redirectUri: config.returnUrl,
      ...options,
    });

  const startAttempt = (sessionId: string, device: SajnLoginDevice) =>
    call<SajnLoginAttemptStarted>("POST", `${session(sessionId)}/start`, {
      method: "SE_BANKID",
      endUserIp: device.endUserIp,
      userAgent: device.userAgent,
      returnUrl: config.returnUrl,
    });

  const pollAttempt = (sessionId: string) =>
    call<SajnLoginAttemptStatus>("POST", `${session(sessionId)}/poll`);

  const cancelAttempt = (sessionId: string) =>
    call<SajnLoginAttemptStatus>("POST", `${session(sessionId)}/cancel`);

  const getSession = (sessionId: string) =>
    call<SajnLoginSession>("GET", session(sessionId));

  const isGone = (error: unknown) =>
    error instanceof SajnApiError &&
    (error.status === 404 || error.status === 409);

  return {
    createSession,
    startAttempt,
    pollAttempt,
    cancelAttempt,
    getSession,

    /**
     * Starts a BankID attempt. With the `sessionId` of a login that failed, starts a new attempt in it, or a new
     * session when that one has run out. Return `autoStartUrl` to the app, and keep `sessionId` on your server.
     */
    startLogin: async (device: SajnLoginDevice, sessionId?: string) => {
      if (sessionId) {
        const attempt = await startAttempt(sessionId, device).catch(
          (error: unknown) => {
            if (isGone(error)) return null;
            throw error;
          },
        );
        if (attempt) return { sessionId, autoStartUrl: attempt.autoStartUrl };
      }

      const created = await createSession();
      const attempt = await startAttempt(created.id, device);
      return { sessionId: created.id, autoStartUrl: attempt.autoStartUrl };
    },

    /**
     * Polls the attempt. When the login completes, reads the session, checks it, and returns what `onCompleted`
     * returns as `result`. A session that has run out reads as `EXPIRED`.
     */
    pollLogin: async <TResult>(
      sessionId: string,
      onCompleted: (
        session: SajnLoginSession & { sub: string },
      ) => Promise<TResult> | TResult,
    ): Promise<SajnLoginPoll<TResult>> => {
      const attempt = await pollAttempt(sessionId).catch((error: unknown) => {
        if (error instanceof SajnApiError && error.status === 404) return null;
        throw error;
      });
      if (!attempt)
        return { status: "EXPIRED", hintCode: null, attemptsRemaining: 0 };

      const { status, hintCode, attemptsRemaining } = attempt;
      if (status === "PENDING") return { status, hintCode };
      if (status !== "COMPLETED")
        return { status, hintCode, attemptsRemaining };

      const result = await getSession(sessionId);
      if (
        result.status !== "COMPLETED" ||
        result.environment !== environment ||
        !result.sub
      ) {
        throw new Error(
          `Refused a sajn login: status ${result.status}, environment ${result.environment}`,
        );
      }

      return {
        status,
        result: await onCompleted({ ...result, sub: result.sub }),
      };
    },

    /** Ends the BankID order. Never throws: the attempt may already be over. */
    cancelLogin: async (sessionId: string) => {
      await cancelAttempt(sessionId).catch(() => undefined);
    },
  };
};
