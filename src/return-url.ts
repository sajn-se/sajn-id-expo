const parse = (url: string) => {
  const match = /^([a-z][a-z0-9+.-]*):\/*(.*)$/i.exec(url);
  if (!match) return { scheme: null, rest: url.replace(/^\/+/, "") };

  const [, scheme = "", rest = ""] = match;
  return { scheme: scheme.toLowerCase(), rest };
};

// `auth` matches `auth`, `auth/x`, `auth?x=1`, and `auth#x`, but not `author`.
const startsWithPath = (value: string, prefix: string) =>
  prefix !== "" &&
  (value === prefix ||
    (value.startsWith(prefix) && /[/?#]/.test(value.charAt(prefix.length))));

/**
 * True when `path` is BankID's redirect back to the app, so the router can ignore it while the login polls.
 * `path` is what Expo Router passes to `redirectSystemPath`: a full URL, or only the path of an `https` link.
 */
export const isSajnLoginReturn = (path: string, returnUrl: string): boolean => {
  const link = parse(path);
  const target = parse(returnUrl);
  const prefix = target.rest.replace(/\/+$/, "");

  if (link.scheme)
    return link.scheme === target.scheme && startsWithPath(link.rest, prefix);

  // Only a path: compare it with the return URL's path, without the host of an https URL.
  const isWeb = target.scheme === "http" || target.scheme === "https";
  const targetPath = isWeb
    ? prefix.slice(prefix.indexOf("/") + 1 || prefix.length)
    : prefix;
  return startsWithPath(link.rest, targetPath);
};
