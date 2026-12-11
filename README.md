# Example

A template for [Joystick.tv](https://joystick.tv) bots built on
[`@disorganizeddotnet/joysticktv-bot-sdk`](https://github.com/DisorganizedDotNet/joysticktv-bot-sdk). It is a small,
working bot ("Example": viewers say hi, it counts the hellos and shows the top greeters) with what a real bot needs
around it: its own site and streamer control page, an OBS overlay, a database with migrations, tests, a container
image, and CI.

The SDK handles Joystick itself: installs and tokens, the live connection, chat and tips, matching commands, spam
limits, per-channel settings and the control API. What a bot adds is its own behaviour: its commands, what they do,
and how its streamer reaches it.

## Start a bot

1. Make a repository from this template (on GitHub, "Use this template"), clone it, then name the bot:

   ```bash
   scripts/new-bot.sh <slug> "<Name>" <command> <emoji>
   ```

   For example `scripts/new-bot.sh banana-bot "Banana Bot" banana 🍌`: the package becomes `joysticktv-bot-banana-bot`
   and viewers type `!banana`.

2. Put your name and a contact address in `src/info.ts` (`operatorName`, `contactEmail`). They appear on the bot's
   terms and privacy pages.

3. Register an app on joystick.tv (a Confidential client) with the redirect URL `<your bot's address>/callback`, and
   copy `.env.example` to `.env` with its client id and secret. For development, a separate app pointing at
   `http://localhost:3000/callback` is easiest.

4. Replace the example with your bot, keeping the shape:
   - `src/commands.ts`: the chat commands, as data (here `!<command> <verb>`; any triggers work)
   - `src/settings.ts`: what the streamer can change on the control page
   - `src/schema.ts`: the bot's tables; then `bun run db:generate` writes the migration into `drizzle/`
   - `src/bot.ts`: the command and tip handlers, and any API the site or overlay needs
   - `src/info.ts`, `src/docs.ts`, `web/src/pages/`: the bot's words, look, site and overlay
   - `test/`: tests against the SDK's in-memory harness

5. `scripts/checks.sh all`, then push. CI runs the same checks on every pull request and on `main`.

## Running it

The SDK is published to GitHub Packages, which needs a token that can read packages even to install public ones
(`bunfig.toml` takes it from `GITHUB_PACKAGES_TOKEN`). With the GitHub CLI:

```bash
gh auth refresh -h github.com -s read:packages
```

```bash
GITHUB_PACKAGES_TOKEN=$(gh auth token) bun install
```

```bash
bun run build && bun run dev
```

`bun run dev` turns on the SDK's test routes (`POST /api/test/chat`, `/api/test/tip`), which fake chat and tips; the SDK
refuses them unless `PUBLIC_URL` is a local address.

To run it for real, build the image (`docker build --secret id=packages_token,env=GITHUB_PACKAGES_TOKEN -t <name> .`)
and run it with the variables from `.env.example`, a volume at `/data` for the SQLite file, and the site reachable at
`PUBLIC_URL`. The image runs as an unprivileged user and only writes to `/data`, so it runs fine with a read-only root
filesystem and no capabilities.

## What is where

| Path | What |
|---|---|
| `src/bot.ts` | The bot: command handlers, the tip handler, its APIs |
| `src/commands.ts`, `src/settings.ts` | Chat commands and per-channel settings, as plain data |
| `src/info.ts`, `src/docs.ts` | Name, chat word, theme, legal text; front-page text |
| `src/schema.ts`, `drizzle/` | The bot's own tables and their migrations (the SDK keeps and migrates its own) |
| `src/overlay.ts` | The overlay's size and help text |
| `web/src/pages/` | The site (Astro, built to static files the bot serves): front page, terms, privacy, installed, control, overlay. The pages are thin: layout, control page, legal text and styles come from the SDK's site pages (its `docs/site.md`); `theme` and `site` in `src/info.ts` set the bot's colours, fonts, icon and your own links |
| `test/` | Tests |
| `scripts/checks.sh` | Every check CI runs |
| `scripts/new-bot.sh` | Names a fresh copy of the template |

## CI

Every pull request and every push to `main` runs `scripts/checks.sh all`: tests, types, migrations matching the
schema, the site (built, served by the bot, every page fetched), the container image (built and started the way
production would run it, then scanned for fixable vulnerabilities), the workflows, the shell scripts, secrets in the
history, vulnerable dependencies and a code scan. Actions are pinned to commits and the scanners to image digests, so
nothing changes under you until you change it. Dependabot proposes updates weekly.

CI installs the SDK with the workflow's own token (`packages: read`). If that install is refused, the token can't see
the package: use a token with `read:packages` as a repository secret instead.

## Observability

Everything is off until you point it somewhere, and nothing here is tied to one vendor:

- **Logs**: JSON lines on stdout, one per event, with `level` and `event`. Any log collector that reads a container's
  output takes them. Every minute the bot logs a `bot.heartbeat` line with its counters. No line carries a username,
  chat text, token or control secret.
- **Metrics and traces**: set `OTEL_EXPORTER_OTLP_ENDPOINT` (and `OTEL_EXPORTER_OTLP_HEADERS` for a hosted backend)
  and `src/telemetry.ts` sends them over OTLP: to an OpenTelemetry Collector, Grafana Cloud, Honeycomb, Datadog, New
  Relic, or anything else that takes OTLP. What the SDK records is in its `docs/telemetry.md`.
- **Alerts**: `observability/alerts.yml` holds Prometheus-format rules on those metrics: a bot that stops reporting,
  channels not connected to Joystick, failing handlers, abandoned tips, dropped chat, token refresh failures,
  Joystick API errors, slow handlers. Load it into Prometheus, Grafana or anything that reads that format;
  `scripts/checks.sh alerts` validates it.
- **Health**: `GET /health` answers `{"ok":true,...}`. Point an uptime monitor at it from outside, which catches what
  the bot can't report itself (a host that's down, DNS, TLS). The image's `HEALTHCHECK` uses it too.
- **Errors**: `onError` in `src/bot.ts` receives every error the SDK catches, already logged; send them to an error
  tracker there.

## Things worth knowing

- **Commands.** The example uses one word with verbs after it (`wordCommands`); the SDK takes any triggers. Each
  command says whether it answers in chat or by whisper. `help`, `overlay` and `control` are ordinary commands using
  the SDK's helpers: rename or drop them. A viewer command's `cooldown` is only a default the streamer can change.
- **Control.** `control` in `src/bot.ts`: the control page uses the web API, and the streamer can also type
  `!example pause`, `!example resume`, `!example block <user>` or `!example set <setting> <value>`. Add the bot's own
  actions there; a Discord bot can use the same API (see the SDK's `docs/control.md`).
- **Tips.** A tip handler that doesn't return a promise runs in one transaction with the SDK's own bookkeeping: if any
  part fails, nothing is kept or said and the tip is run again, and a tip Joystick delivers twice is handled once.
  Keep tip handlers synchronous unless they must wait on something.
- **What the SDK already keeps.** Ask it rather than keeping your own copy or reading its tables (the only part of
  `rt.store` a bot reads is `rt.store.blocks`):
  - streams: `onStreamStart` and `onStreamEnd`, and `rt.streams`. A stream back within 15 minutes resumes with the
    same number, so compare numbers to tell a resumed stream from a new one.
  - who is watching: `rt.presence.here` and `rt.presence.of`.
  - the channel's owner: `rt.streamerName` and `rt.isStreamer`.
  - installs and permissions: `rt.isInstalled`, `rt.installedChannels()`, `rt.grantedScopes(channel)` and
    `rt.canWhisper`.
  - tips not handled yet: `rt.tipsWaiting(channel)`.
- **Names.** Only show viewers' names through `asUsername` (the example's `shownName`), and leave out viewers the
  streamer blocked (`rt.store.blocks`).
- **Behind a proxy.** Give the bot a `clientIp` function so its rate limits count visitors, not the proxy: without
  one, every visitor shares the proxy's one budget and a handful of open overlays use it up. Behind CloudFront, the
  SDK has one ready (`visitorIp` from its `/cloudfront`, see its `docs/site.md`).
