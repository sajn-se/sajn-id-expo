import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextStyle,
} from "react-native";

import bankIdLogo from "../assets/bankid-logo.png";
import checkMark from "../assets/check.png";
import type { SajnLoginLanguage } from "./messages.js";
import type { SajnLogin as SajnLoginHook } from "./use-sajn-login.js";

// The login screen of sajn ID Inloggning's hosted page on a phone, for an app that wants it ready-made. Every state comes
// from the hook: this file only draws it.

export type SajnLoginTheme = {
  /** The button. Text on it is white or ink, whichever reads. Default ink. */
  accent: string;
  background: string;
  /** Headings. */
  text: string;
  /** Lines under the headings, and the links. */
  mutedText: string;
  /** Corner radius of the buttons. */
  radius: number;
  /** Font families by weight, as you loaded them with `expo-font`. Default the system font. */
  fonts: { regular: string; medium: string; semibold: string } | null;
};

export type SajnLoginLabels = {
  title: string;
  intro: string;
  open: string;
  continueTitle: string;
  openAgain: string;
  cancel: string;
  failedTitle: string;
  retry: string;
  completedTitle: string;
};

export type SajnLoginProps<TResult> = {
  /** What `useSajnLogin` returns. */
  login: SajnLoginHook<TResult>;
  /** Your app's name, above the login. */
  appName?: string;
  theme?: Partial<SajnLoginTheme>;
  /** Replaces the texts you name. The defaults follow the hook's `language`. */
  labels?: Partial<SajnLoginLabels>;
};

const INK = "#151c28";
const WHITE = "#ffffff";

const DEFAULT_THEME: SajnLoginTheme = {
  accent: INK,
  background: WHITE,
  text: INK,
  mutedText: "#6b7688",
  radius: 6,
  fonts: null,
};

const LABELS: Record<SajnLoginLanguage, SajnLoginLabels> = {
  sv: {
    title: "Logga in",
    intro: "Du loggar in med BankID på den här enheten.",
    open: "Öppna BankID",
    continueTitle: "Fortsätt i BankID-appen",
    openAgain: "Öppna BankID igen",
    cancel: "Avbryt",
    failedTitle: "Det gick inte att logga in",
    retry: "Försök igen",
    completedTitle: "Du är inloggad",
  },
  en: {
    title: "Log in",
    intro: "You log in with BankID on this device.",
    open: "Open BankID",
    continueTitle: "Continue in the BankID app",
    openAgain: "Open BankID again",
    cancel: "Cancel",
    failedTitle: "The login didn't work",
    retry: "Try again",
    completedTitle: "You are logged in",
  },
};

// Hint codes before the BankID app opens the order. After them, BankID's message is the heading.
const UNOPENED = [null, "outstandingTransaction", "noClient"];

const WEIGHTS = { regular: "400", medium: "500", semibold: "600" } as const;

// WCAG relative luminance, for white or ink text on the button.
const luminance = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(start => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const isHex = (color: string) => /^#[0-9a-f]{6}$/i.test(color);

const textOn = (accent: string) =>
  isHex(accent) && 1.05 / (luminance(accent) + 0.05) < 4.5 ? INK : WHITE;

// The pressed button: 14% toward black under white text, 20% toward white under ink, like the hosted page.
const pressedColor = (accent: string, onAccent: string) => {
  if (!isHex(accent)) return accent;
  const [target, share] = onAccent === WHITE ? [0, 0.86] : [255, 0.8];
  const channels = [1, 3, 5].map(start => {
    const value = Number.parseInt(accent.slice(start, start + 2), 16);
    return Math.round(value * share + target * (1 - share))
      .toString(16)
      .padStart(2, "0");
  });
  return `#${channels.join("")}`;
};

// Keeps "BankID-appen" on one line.
const keepBankIdWhole = (text: string) =>
  text.replaceAll("BankID-", "BankID\u2011");

export const SajnLogin = <TResult,>({
  login,
  appName,
  theme,
  labels,
}: SajnLoginProps<TResult>) => {
  const { state } = login;
  const ui = { ...DEFAULT_THEME, ...theme };
  const label = { ...LABELS[login.language], ...labels };
  const onAccent = textOn(ui.accent);

  const font = (weight: keyof typeof WEIGHTS): TextStyle =>
    ui.fonts
      ? { fontFamily: ui.fonts[weight] }
      : { fontWeight: WEIGHTS[weight] };
  const heading = [styles.title, font("semibold"), { color: ui.text }];
  const body = [styles.body, font("regular"), { color: ui.mutedText }];

  const primary = (
    title: string,
    onPress: () => void,
    { logo = false, busy = false } = {},
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: pressed
            ? pressedColor(ui.accent, onAccent)
            : ui.accent,
          borderRadius: ui.radius,
        },
      ]}
    >
      <View style={[styles.buttonContent, busy && styles.hidden]}>
        {logo ? (
          <Image
            source={bankIdLogo}
            style={[styles.logo, { tintColor: onAccent }]}
          />
        ) : null}
        <Text style={[styles.buttonText, font("medium"), { color: onAccent }]}>
          {title}
        </Text>
      </View>
      {busy ? (
        <ActivityIndicator color={onAccent} style={styles.buttonSpinner} />
      ) : null}
    </Pressable>
  );

  const outline = (title: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles.outline,
        { borderRadius: ui.radius },
        pressed && styles.pressedFill,
      ]}
    >
      <Text style={[styles.buttonText, font("medium"), { color: ui.text }]}>
        {title}
      </Text>
    </Pressable>
  );

  const link = (title: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.link, pressed && styles.pressedText]}
    >
      <Text style={[styles.linkText, font("regular"), { color: ui.mutedText }]}>
        {title}
      </Text>
    </Pressable>
  );

  // One screen: the text from the top, the actions at the thumb.
  const screen = (top: ReactNode, actions?: ReactNode) => (
    <View style={styles.screen}>
      <View style={styles.top}>{top}</View>
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );

  const content = (() => {
    switch (state.phase) {
      case "idle":
      case "starting":
        return screen(
          <>
            <Text accessibilityRole="header" style={heading}>
              {label.title}
            </Text>
            <Text style={[body, styles.lede]}>{label.intro}</Text>
          </>,
          primary(label.open, login.start, {
            logo: true,
            busy: state.phase === "starting",
          }),
        );

      case "waiting": {
        const message = keepBankIdWhole(state.message);
        return UNOPENED.includes(state.hintCode)
          ? screen(
              <>
                <Text accessibilityRole="header" style={heading}>
                  {keepBankIdWhole(label.continueTitle)}
                </Text>
                <ActivityIndicator color="#97a1b0" style={styles.spinner} />
                {/* RFA13 only repeats the heading. */}
                {state.messageId === "RFA13" ? null : (
                  <Text
                    accessibilityLiveRegion="polite"
                    style={[body, styles.lede]}
                  >
                    {message}
                  </Text>
                )}
              </>,
              outline(label.openAgain, login.reopen),
            )
          : screen(
              <>
                <Text
                  accessibilityRole="header"
                  accessibilityLiveRegion="polite"
                  style={[heading, styles.status]}
                >
                  {message}
                </Text>
                <ActivityIndicator color="#97a1b0" style={styles.spinner} />
              </>,
            );
      }

      case "failed":
        return screen(
          <>
            <Text accessibilityRole="header" style={heading}>
              {label.failedTitle}
            </Text>
            <Text
              accessibilityLiveRegion="polite"
              style={[body, styles.message]}
            >
              {keepBankIdWhole(state.message)}
            </Text>
          </>,
          <>
            {primary(label.retry, login.retry)}
            {link(label.cancel, login.cancel)}
          </>,
        );

      case "completed":
        return screen(
          <>
            <Image
              source={checkMark}
              accessibilityElementsHidden
              style={styles.check}
            />
            <Text accessibilityRole="header" style={heading}>
              {label.completedTitle}
            </Text>
          </>,
        );
    }
  })();

  const isLive = state.phase === "starting" || state.phase === "waiting";

  return (
    <View style={[styles.page, { backgroundColor: ui.background }]}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityElementsHidden={!isLive}
          disabled={!isLive}
          onPress={login.cancel}
          style={({ pressed }) => [
            styles.ghost,
            { borderRadius: ui.radius },
            pressed && styles.pressedFill,
            !isLive && styles.hidden,
          ]}
        >
          <Text
            style={[styles.ghostText, font("regular"), { color: ui.mutedText }]}
          >
            {label.cancel}
          </Text>
        </Pressable>
      </View>

      <View style={styles.main}>
        {appName ? (
          <Text
            style={[styles.brand, font("semibold"), { color: ui.text }]}
            numberOfLines={2}
          >
            {appName}
          </Text>
        ) : null}
        <View style={styles.host}>{content}</View>
      </View>
    </View>
  );
};

// Sizes from the hosted page's phone layout, `login-page.css` in sajn-app.
const styles = StyleSheet.create({
  page: { flex: 1 },
  // The hosted page's 56px bar less its 8px top padding, which the app's safe area replaces.
  bar: {
    minHeight: 48,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
  },
  ghost: { minHeight: 44, paddingHorizontal: 12, justifyContent: "center" },
  ghostText: { fontSize: 14 },
  main: {
    flex: 1,
    alignItems: "center",
    paddingTop: 24,
    paddingHorizontal: 24,
    paddingBottom: 16,
  },
  brand: {
    maxWidth: 352,
    marginBottom: 40,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.18,
    textAlign: "center",
  },
  host: { flex: 1, width: "100%", maxWidth: 400 },
  screen: { flex: 1 },
  top: { alignItems: "center" },
  title: {
    fontSize: 24,
    lineHeight: 29,
    letterSpacing: -0.36,
    textAlign: "center",
  },
  status: { fontSize: 20, lineHeight: 27, letterSpacing: -0.2 },
  body: { maxWidth: 352, fontSize: 15, lineHeight: 22, textAlign: "center" },
  lede: { marginTop: 12 },
  message: { marginTop: 8 },
  spinner: { marginTop: 20 },
  check: { width: 56, height: 56, marginBottom: 20, tintColor: "#34c759" },
  actions: { marginTop: "auto", paddingTop: 32, alignItems: "center" },
  button: {
    alignSelf: "stretch",
    minHeight: 48,
    paddingHorizontal: 20,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonContent: { flexDirection: "row", alignItems: "center", gap: 10 },
  buttonText: { fontSize: 15 },
  buttonSpinner: { position: "absolute" },
  logo: { width: 21, height: 20 },
  outline: {
    borderWidth: 1,
    borderColor: "#d6dde6",
    backgroundColor: WHITE,
  },
  link: {
    minHeight: 44,
    marginTop: 8,
    paddingHorizontal: 6,
    justifyContent: "center",
  },
  linkText: {
    fontSize: 14,
    textDecorationLine: "underline",
    textDecorationColor: "#d6dde6",
  },
  pressedFill: { backgroundColor: "#f4f6f8" },
  pressedText: { opacity: 0.6 },
  hidden: { opacity: 0 },
});
