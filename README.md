# @sajn/id-expo

Log a person in with Swedish BankID from an Expo or React Native app, through [sajn ID Inloggning](https://www.sajn.se/docs/login/native-apps). The app shows its own **Logga in med BankID** button, and the BankID app opens at once, with no browser sheet.

The package has two parts:

- `@sajn/id-expo`: the `useSajnLogin` hook for the app. It opens BankID, polls your backend, and shows BankID's recommended messages.
- `@sajn/id-expo/ui`: `SajnLogin`, a ready-made login screen for the hook. It is optional.
- `@sajn/id-expo/server`: typed calls to sajn's Session API and headless login for your backend. It has no React Native imports.

The app never calls sajn. Your backend holds the sajn API key, talks to sajn, and gives the app its own session when the login completes. For the full pattern, see [Log in from a native app](https://www.sajn.se/docs/login/native-apps).

## Before you begin

- A sajn ID Inloggning client. Use a [test client](https://www.sajn.se/docs/login/testing) and a test BankID while you build.
- A sajn API key with access to the client's workspace, on your backend.
- The app's return URL, such as `exampleapp://auth`, registered on the client under **Adresser vi skickar användaren tillbaka till**. The BankID app sends the person back to it.

## Install

```bash
pnpm add @sajn/id-expo
```

The hook needs `react` 18 or later and `react-native` 0.72 or later. The server helper runs on Node.js 18 or later, or any runtime with `fetch`.

## Add the login endpoints to your backend

Your backend needs three endpoints for the app: start, poll, and cancel. They keep the sajn session ID on the server and give the app a random `loginId` instead. This example uses Hono:

```ts
// auth.ts, on your backend
import { randomBytes } from "node:crypto";

import { createSajnLogin } from "@sajn/id-expo/server";
import { Hono } from "hono";

const sajn = createSajnLogin({
	apiKey: process.env.SAJN_API_KEY ?? "",
	clientId: process.env.SAJN_LOGIN_CLIENT_ID ?? "",
	returnUrl: "exampleapp://auth",
});

// The sajn session ID by loginId. Keep it in your database or cache.
const logins = new Map<string, string>();

export const auth = new Hono();

auth.post("/auth/bankid/start", async (c) => {
	const { loginId: previous } = await c.req.json<{ loginId?: string }>();
	const device = {
		endUserIp: c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "",
		userAgent: c.req.header("user-agent"),
	};

	// On a retry, `previous` is the loginId of the login that failed.
	const previousSession = previous ? logins.get(previous) : undefined;
	if (previous) logins.delete(previous);

	const { sessionId, autoStartUrl } = await sajn.startLogin(device, previousSession);
	const loginId = randomBytes(32).toString("base64url");
	logins.set(loginId, sessionId);

	return c.json({ loginId, autoStartUrl });
});

auth.post("/auth/bankid/poll", async (c) => {
	const { loginId } = await c.req.json<{ loginId: string }>();
	const sessionId = logins.get(loginId);
	if (!sessionId) return c.json({ status: "EXPIRED", hintCode: null, attemptsRemaining: 0 });

	return c.json(
		await sajn.pollLogin(sessionId, (session) => {
			// A completed login signs a person in once.
			logins.delete(loginId);
			return createAppSession(session.sub, session.claims);
		}),
	);
});

auth.post("/auth/bankid/cancel", async (c) => {
	const { loginId } = await c.req.json<{ loginId: string }>();
	const sessionId = logins.get(loginId);
	if (sessionId) await sajn.cancelLogin(sessionId);

	return c.json({ ok: true });
});
```

`createAppSession` is your own code. It finds or creates the user by `sub` and returns your app's session, such as a token. Whatever it returns reaches the app as the hook's `result`. For the claims, see [Scopes and claims](https://www.sajn.se/docs/login/claims).

`endUserIp` is the IP address of the app's request, as your backend sees it. Behind a load balancer, read it from the header that your proxy sets. BankID uses it for its risk check.

The server helper does this for you:

- It pins `Sajn-Version: 2026-10`, so a change to your account's default API version never changes the calls.
- `startLogin` starts a new attempt in the same session on a retry. When that session has run out, it starts a new session.
- `pollLogin` reads the session from sajn when the login completes. It accepts the login only from the client's environment: a client ID that starts with `test_` accepts only `TEST`. A session that has run out reads as `EXPIRED`.

For calls that the helper doesn't wrap, use `createSession`, `startAttempt`, `pollAttempt`, `cancelAttempt`, and `getSession`. A failed call throws `SajnApiError`, with the HTTP `status`, sajn's `code`, and the `requestId`.

## Show the login in a screen

Pass the hook three functions that call your backend's endpoints. The hook calls `start` from the button, opens `autoStartUrl`, and polls every 1.5 seconds. It also polls as soon as the app returns to the foreground, because iOS pauses timers while the BankID app is open.

```tsx
// app/sign-in.tsx
import { useSajnLogin } from "@sajn/id-expo";
import { ActivityIndicator, Button, Text, View } from "react-native";

import { api } from "../lib/api"; // Calls your backend's three endpoints.

export default function SignIn() {
	const { state, start, retry, cancel, reopen } = useSajnLogin({
		start: (loginId) => api.post("/auth/bankid/start", { loginId }),
		poll: (loginId) => api.post("/auth/bankid/poll", { loginId }),
		cancel: (loginId) => api.post("/auth/bankid/cancel", { loginId }),
	});

	if (state.phase === "completed") return <SignedIn session={state.result} />;

	return (
		<View>
			{state.phase === "idle" || state.phase === "starting" ? (
				<Button title="Logga in med BankID" disabled={state.phase === "starting"} onPress={start} />
			) : null}

			{state.phase === "waiting" ? (
				<>
					<ActivityIndicator />
					<Text>{state.message}</Text>
					<Button title="Öppna BankID" onPress={reopen} />
					<Button title="Avbryt" onPress={cancel} />
				</>
			) : null}

			{state.phase === "failed" ? (
				<>
					<Text>{state.message}</Text>
					<Button title="Försök igen" onPress={retry} />
					<Button title="Avbryt" onPress={cancel} />
				</>
			) : null}
		</View>
	);
}
```

The type of `state.result` is what your `poll` function returns as `result`. To share the type with your backend, type `poll` as `Promise<SajnLoginPoll<YourSession>>`.

`state.phase` is one of these:

| `phase` | Meaning |
| --- | --- |
| `idle` | No login runs. |
| `starting` | `start` is waiting for your backend. |
| `waiting` | BankID waits for the person. `message` tells them what to do, from the latest `hintCode`. |
| `failed` | The attempt failed, expired, or your backend didn't answer. `message` says why. `error` is set when a request threw. |
| `completed` | The login is done. `result` is your backend's session. |

The hook handles the edge cases:

- A second tap while a login runs does nothing.
- A request that fails during a poll is retried. After 5 failures in a row, the login fails. To change the limit, set `maxPollErrors`.
- A poll response that arrives after `cancel` is dropped. A `start` that returns after `cancel` ends its BankID order.
- `retry` continues the same sajn session while attempts remain, and starts a new login otherwise.
- When the screen unmounts, the hook stops polling and ends the BankID order.

## Use the ready-made login screen

`SajnLogin` draws the hook's states the way sajn ID Inloggning's hosted page does on a phone: a **Öppna BankID** button, BankID's messages while the person is in the BankID app, **Försök igen** after a failure, and a check when the login completes. It uses only React Native's own components, so it needs no extra dependencies.

```tsx
// app/sign-in.tsx
import { useSajnLogin } from "@sajn/id-expo";
import { SajnLogin } from "@sajn/id-expo/ui";
import { SafeAreaView } from "react-native-safe-area-context";

export default function SignIn() {
	const login = useSajnLogin({ start, poll, cancel });

	return (
		<SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
			<SajnLogin login={login} appName="Exempelappen" />
		</SafeAreaView>
	);
}
```

The component fills its parent. Put it in a safe area, and read `login.state` to move on when the phase is `completed`.

| Prop | Meaning |
| --- | --- |
| `login` | What `useSajnLogin` returns. |
| `appName` | Your app's name, shown above the login. Leave it out to show nothing. |
| `theme` | Replaces the tokens you name: `accent` (the button), `background`, `text`, `mutedText`, `radius`, and `fonts`. |
| `labels` | Replaces the texts you name. The defaults are Swedish or English, from the hook's `language`. |

The text on the button is white or ink, whichever has more contrast on `accent`. The component uses the system font by default. To use your own font, load each weight with `expo-font` and pass the family names:

```tsx
<SajnLogin
	login={login}
	theme={{ accent: "#0b5cad", fonts: { regular: "Inter_400Regular", medium: "Inter_500Medium", semibold: "Inter_600SemiBold" } }}
/>
```

## Stay on the screen when BankID returns

The BankID app opens your return URL to bring the person back. The login doesn't depend on that link, because the hook's poll learns the result. If your router treats the link as a route, the person lands on a screen that doesn't exist.

In Expo Router, catch the link in `app/+native-intent.tsx`. Return `null` to stay on the current screen. When the link starts the app, return a route:

```ts
// app/+native-intent.tsx
import { isSajnLoginReturn } from "@sajn/id-expo";

export const redirectSystemPath = ({ path, initial }: { path: string; initial: boolean }) => {
	if (isSajnLoginReturn(path, "exampleapp://auth")) return initial ? "/" : null;

	return path;
};
```

`isSajnLoginReturn` matches the return URL and any path, query, or fragment below it. Without Expo Router, call it in your own deep-link handler and ignore the links it matches.

## Change the messages

By default, the hook shows BankID's [recommended user messages](https://developers.bankid.com/ui-resources/user-messages) in Swedish. To show them in English, set `language`:

```ts
useSajnLogin({ start, poll, cancel, language: "en" });
```

To replace a text, pass `messages` with the message IDs to change. The IDs are BankID's RFA names, and `UPDATE_APP` for an outdated BankID app:

```ts
useSajnLogin({
	start,
	poll,
	cancel,
	messages: {
		RFA9: "Godkänn inloggningen i BankID-appen.",
		RFA22: "Inloggningen misslyckades. Försök igen.",
	},
});
```

`state.messageId` names the message that the hook picked, so you can also look up your own text for it. `BANKID_MESSAGES` holds every default text, and `bankIdMessageId(status, hintCode)` maps a poll to its message ID.

## Keep the login secure

- Keep the sajn API key on your backend. Never ship it in the app, and never call sajn from the app.
- Keep the sajn session ID on your backend. The app holds only your `loginId`.
- Learn who logged in only from sajn, through `pollLogin` or `getSession` on your backend. Never trust a name, a `sub`, or a status that the app sends.
- Sign a person in once per login: forget the `loginId` before you create the session.
- Accept a login only from the environment that you expect. `pollLogin` does this for you.
- The BankID return URL carries no data, so a custom scheme is fine for it.

## Try the example

`example/` is an Expo Router app that runs the hook and `SajnLogin` against a fake backend in the app's own process. It makes no network calls and never calls sajn. The fake backend walks through BankID's hint codes and completes after a few polls, or fails with `userCancel`.

```bash
cd example
pnpm install
pnpm start
```

BankID can't run on a simulator, so the fake backend's `autoStartUrl` opens the app's own return link. The link goes through `app/+native-intent.tsx`, which keeps the person on the screen.
