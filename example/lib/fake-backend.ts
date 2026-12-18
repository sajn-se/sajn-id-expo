// Stands in for your backend, in the app's own process: no network and no calls to sajn. A real backend relays each
// call to sajn with `@sajn/id-expo/server`.
import type { SajnLoginPoll, SajnLoginStart } from "@sajn/id-expo";
import * as Linking from "expo-linking";

export type Scenario = "completes" | "cancelled";

type Login = { polls: number; scenario: Scenario };

// BankID can't run on the simulator, so `autoStartUrl` opens this app's own return link. The link lands in
// `+native-intent.tsx`, which keeps the person on the current screen.
export const RETURN_URL = Linking.createURL("auth");

const PENDING = [
  "outstandingTransaction",
  "outstandingTransaction",
  "started",
  "userSign",
  "userSign",
  "userSign",
  "userSign",
];

const logins = new Map<string, Login>();
let scenario: Scenario = "completes";

export const setScenario = (next: Scenario) => {
  scenario = next;
};

const delay = () => new Promise(resolve => setTimeout(resolve, 300));

export const fakeBackend = {
  start: async (loginId?: string): Promise<SajnLoginStart> => {
    await delay();
    const id = loginId ?? `login-${Date.now()}`;
    logins.set(id, { polls: 0, scenario });
    return { loginId: id, autoStartUrl: RETURN_URL };
  },

  poll: async (loginId: string): Promise<SajnLoginPoll<{ name: string }>> => {
    await delay();
    const login = logins.get(loginId);
    if (!login)
      return { status: "EXPIRED", hintCode: null, attemptsRemaining: 0 };

    const hintCode = PENDING[login.polls++];
    if (hintCode) return { status: "PENDING", hintCode };

    logins.delete(loginId);
    if (login.scenario === "cancelled")
      return { status: "FAILED", hintCode: "userCancel", attemptsRemaining: 4 };

    return { status: "COMPLETED", result: { name: "Tolvan Tolvansson" } };
  },

  cancel: async (loginId: string) => {
    logins.delete(loginId);
  },
};
