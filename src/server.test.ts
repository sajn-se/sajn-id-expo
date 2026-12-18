import { describe, expect, it, vi } from "vitest";

import { createSajnLogin, SajnApiError } from "./server.js";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

const session = (overrides: object = {}) => ({
  id: "s1",
  status: "COMPLETED",
  environment: "TEST",
  method: "SE_BANKID",
  completedAt: "2026-12-18T10:00:00.000Z",
  state: null,
  sub: "sub-1",
  claims: null,
  loginUrl: null,
  expiresAt: null,
  ...overrides,
});

const setup = (...responses: Response[]) => {
  const fetch = vi.fn(
    async (_url: string | URL | Request, _init?: RequestInit) =>
      responses.shift() ?? json(500, {}),
  );
  const sajn = createSajnLogin({
    apiKey: "key",
    clientId: "test_abc",
    returnUrl: "exampleapp://auth",
    fetch,
  });
  return { sajn, fetch };
};

describe("createSajnLogin", () => {
  it("creates a session and starts an attempt with the API version pinned", async () => {
    const { sajn, fetch } = setup(
      json(200, session({ status: "PENDING" })),
      json(200, { autoStartUrl: "https://app.bankid.com/" }),
    );

    const started = await sajn.startLogin({
      endUserIp: "203.0.113.24",
      userAgent: "ExampleApp/1",
    });

    expect(started).toEqual({
      sessionId: "s1",
      autoStartUrl: "https://app.bankid.com/",
    });
    const [url, init] = fetch.mock.calls[1] ?? [];
    expect(url).toBe("https://app.sajn.se/api/v1/login/sessions/s1/start");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer key",
      "Sajn-Version": "2026-10",
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      method: "SE_BANKID",
      endUserIp: "203.0.113.24",
      userAgent: "ExampleApp/1",
      returnUrl: "exampleapp://auth",
    });
  });

  it("starts a new session when a retry's session has run out", async () => {
    const { sajn } = setup(
      json(404, { code: "NOT_FOUND" }),
      json(200, session({ id: "s2", status: "PENDING" })),
      json(200, { autoStartUrl: "https://app.bankid.com/" }),
    );

    expect(
      await sajn.startLogin({ endUserIp: "203.0.113.24" }, "s1"),
    ).toMatchObject({ sessionId: "s2" });
  });

  it("returns what onCompleted returns once the session is completed", async () => {
    const { sajn } = setup(
      json(200, { status: "COMPLETED", hintCode: null, attemptsRemaining: 4 }),
      json(200, session()),
    );

    const poll = await sajn.pollLogin(
      "s1",
      completed => `token-for-${completed.sub}`,
    );

    expect(poll).toEqual({ status: "COMPLETED", result: "token-for-sub-1" });
  });

  it("refuses a login from another environment than the client's", async () => {
    const { sajn } = setup(
      json(200, { status: "COMPLETED", hintCode: null, attemptsRemaining: 4 }),
      json(200, session({ environment: "PRODUCTION" })),
    );
    const onCompleted = vi.fn();

    await expect(sajn.pollLogin("s1", onCompleted)).rejects.toThrow("Refused");
    expect(onCompleted).not.toHaveBeenCalled();
  });

  it("reads a session that has run out as EXPIRED and throws other errors", async () => {
    const { sajn } = setup(
      json(404, { code: "NOT_FOUND" }),
      json(429, { code: "RATE_LIMITED", requestId: "r1" }),
    );

    expect(await sajn.pollLogin("s1", () => "x")).toEqual({
      status: "EXPIRED",
      hintCode: null,
      attemptsRemaining: 0,
    });
    await expect(sajn.pollLogin("s1", () => "x")).rejects.toMatchObject(
      new SajnApiError(429, "RATE_LIMITED", "sajn returned 429", "r1"),
    );
  });
});
