import type { IconName } from "./icons";

/**
 * A bot's own look. Its site, control and legal pages use the shared theme (theme.css) and take only
 * `accent`, `accentInk` and `icon` from here, for the bot's icon tile. The rest is for its overlay and
 * any bespoke page.
 */
export type Theme = {
  bg: string;
  panel: string;
  fg: string;
  muted: string;
  accent: string;
  accentInk: string;
  danger: string;
  /** CSS font-family for headings. */
  display: string;
  /** CSS font-family for body text. */
  body: string;
  /** Google Fonts stylesheet URL, if the fonts need one. */
  fontHref?: string;
  /** The bot's icon on its site and its control page. */
  icon: IconName;
};

export type { IconName };

/**
 * The control page's secret. It lives in the address fragment (/control#k=<secret>), which browsers never send to
 * the server, so it can't end up in access logs. An old /control/<secret> link is moved into the fragment.
 */
export const controlSecret = () => {
  const fromHash = new URLSearchParams(location.hash.slice(1)).get("k");
  if (fromHash) return fromHash;
  const legacy = decodeURIComponent(location.pathname.split("/").filter(Boolean)[1] ?? "");
  if (legacy) history.replaceState(null, "", `/control#k=${encodeURIComponent(legacy)}`);
  return legacy;
};

/** Control API calls put CONTROL_PATH in the URL and send the secret in this header (Eden treaty options). */
export const CONTROL_PATH = "~";
export const controlHeaders = () => ({ headers: { "x-control-secret": controlSecret() } });
/**
 * True only when the bot itself said this control link is dead (its JSON 404 with `unknownLink`). Any other failure
 * (a proxy 404 while the bot restarts, a 502, a network blip) is temporary: say "couldn't load", keep polling, and
 * clear the message once a load works.
 */
export const isDeadLink = (res: { status: number; error?: unknown }) =>
  res.status === 404 && (res.error as { value?: { unknownLink?: boolean } } | null)?.value?.unknownLink === true;

/** Opens the control page for a (new) secret. */
export const openControl = (secret: string) => {
  history.replaceState(null, "", `/control#k=${encodeURIComponent(secret)}`);
  location.reload();
};
