# sajn ID Inloggning example

An Expo Router app that shows `SajnLogin` over `useSajnLogin`, against `lib/fake-backend.ts`, a fake backend in the app's own process. It makes no network calls and never calls sajn. It loads Inter, the hosted page's font, with `expo-font`.

1. In the repository root, run `pnpm install` and `pnpm build`.
2. In `example/`, run `pnpm install` and `pnpm start`, then open the app in Expo Go or a development build.

Choose **Lyckas** for a login that completes after a few polls, or **Avbryts i BankID** for a login that fails with `userCancel`.
