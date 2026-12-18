# @sajn/id-expo agent guide

`@sajn/id-expo` is a JavaScript-only npm package that logs a person in with Swedish BankID through sajn ID Inloggning's headless login, from an Expo or React Native app. sajn maintains and publishes it. The user guide is `README.md`; the public docs are https://www.sajn.se/docs/login/native-apps.

## What it is

| Entry point            | File            | Runs in                | Holds                                                                    |
| ---------------------- | --------------- | ---------------------- | ------------------------------------------------------------------------ |
| `@sajn/id-expo`        | `src/index.ts`  | The app                | `useSajnLogin`, `isSajnLoginReturn`, BankID's messages, the shared types |
| `@sajn/id-expo/server` | `src/server.ts` | The customer's backend | `createSajnLogin`: typed calls to the Session API and headless login     |
| `@sajn/id-expo/ui`     | `src/ui.tsx`    | The app, optional      | `SajnLogin`: the hosted page's phone login screen over the hook          |

- `src/controller.ts` holds all of the login logic: start, open BankID, poll, foreground re-poll, retry, cancel, and the races between them. It takes timers from the globals and gets `Linking` and `AppState` injected, so it runs without React Native.
- `src/use-sajn-login.ts` is a thin hook over the controller. Keep logic out of it.
- `src/messages.ts` maps BankID hint codes to BankID's recommended user messages (RFA) in Swedish and English. Its header comment names the source pages.
- `src/types.ts` holds the types that pass from the backend to the app unchanged. `src/server.ts` and the hook both use them.
- `src/ui.tsx` only draws the hook's state. Its sizes and colors come from the hosted page's phone layout, `apps/web/components/(login)/login-page.css` in sajn-app. Its images are PNGs in `assets/`, so it needs no `react-native-svg`. The core entry point never imports it.
- `example/` is an Expo Router app with a fake in-process backend. It is not published.

## Invariants

- The sajn API key never reaches the app. The app entry point never calls sajn. It calls only the functions the customer passes in.
- `src/server.ts` and `src/types.ts` never import `react` or `react-native`, so `@sajn/id-expo/server` loads in plain Node.js.
- sajn's v1 contract is the source of truth for the request and response shapes, not any client app. Read it in sajn-app with `git show origin/dev:apps/web/lib/api/v1/contract/login.ts`. `SAJN_API_VERSION` stays pinned. Bump it only together with the shapes.
- `pollLogin` accepts a completed login only after an authenticated `GET` of the session, and only from the client's environment.
- No runtime dependencies. `react` and `react-native` are peer dependencies.
- Out of scope: OIDC, QR codes, UI components other than `SajnLogin`, native modules, other eIDs, and a React context or provider.

## Commands

Use pnpm. Never npm or yarn.

- `pnpm typecheck`: type-check `src`.
- `pnpm test`: run the vitest suite. The controller tests use fake timers and go through the controller's public methods.
- `pnpm build`: compile `src` to ESM and declarations in `dist`.
- `pnpm pack --dry-run`: list the published files. Only `dist`, `assets`, `README.md`, `LICENSE`, and `package.json` ship.
- `pnpm format`: run Prettier.

To run the example, see "Try the example" in `README.md`. Build the package first, because the example imports `dist` through `link:..`.

## Publishing

Creating a GitHub release runs `.github/workflows/release.yml`. It checks that the tag matches `package.json`, type-checks, tests, builds, and publishes with npm trusted publishing (OIDC, no stored token). `.github/workflows/ci.yml` type-checks, tests, and builds every pull request.

## Conventions

TypeScript only, strict, no `any`. Arrow functions, `type` over `interface`, kebab-case file names. Code samples in the README are TypeScript, and UI strings in them are Swedish.
