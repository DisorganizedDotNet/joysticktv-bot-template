import { asUsername, createBot, type BotOptions, type Runtime } from "@disorganizeddotnet/joysticktv-bot-sdk";
import { and, desc, eq, notInArray, sql } from "drizzle-orm";
import type { BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";
import { Elysia, t } from "elysia";
import { commands, CONTROL_PAGE, WORD } from "./commands";
import { info } from "./info";
import { OVERLAY_LINK_HELP, OVERLAY_SIZE } from "./overlay";
import { hellos, schema } from "./schema";
import { settings } from "./settings";
import { flushTelemetry } from "./telemetry";

// Paths next to this file, whatever the folder is called (a URL's pathname would turn a space into "%20").
const MIGRATIONS = `${import.meta.dir}/../drizzle`;
const WEB_DIST = `${import.meta.dir}/../web/dist`;

const fmt = (n: number) => n.toLocaleString("en-US");
/** The name the bot shows for a viewer: only username-shaped names are ever repeated. The raw name is still stored. */
export const shownName = (username: string) => asUsername(username) ?? "A viewer";

/** What the overlay draws. `channel` is null when there's no such install (the overlay then shows nothing). */
export type BoardState = { channel: string | null; top: { username: string; count: number }[]; color: string | null };

/** The overlay's API, typed for its Eden client. Public: it must never return anything the stream doesn't show. */
export const boardRoutes = (get: (channel: string | undefined) => BoardState) =>
  new Elysia().get(
    "/api/board",
    ({ query, set }) => {
      set.headers["cache-control"] = "no-store";
      return get(query.channel);
    },
    { query: t.Object({ channel: t.Optional(t.String({ maxLength: 128 })) }) },
  );
export type BoardApi = ReturnType<typeof boardRoutes>;

export function makeBot(opts: BotOptions = {}) {
  let rt!: Runtime<typeof settings>;
  let db!: BunSQLiteDatabase<Record<string, unknown>>;

  /** Adds one hello and returns the viewer's new count. */
  function addHello(channel: string, username: string): number {
    const key = username.toLowerCase();
    return db
      .insert(hellos)
      .values({ channelId: channel, username: key, name: username, count: 1, lastAt: rt.clock.now() })
      .onConflictDoUpdate({ target: [hellos.channelId, hellos.username], set: { count: sql`${hellos.count} + 1`, name: username, lastAt: rt.clock.now() } })
      .returning({ count: hellos.count })
      .get()!.count;
  }

  /**
   * The top greeters the bot may name (blocked viewers are left out), most hellos first. One query, whatever the
   * channel's size: the overlay asks for this every two seconds.
   */
  function top(channel: string, limit: number) {
    const blocked = rt.store.blocks.list(channel).map((b) => b.username.toLowerCase());
    return db
      .select({ name: hellos.name, count: hellos.count })
      .from(hellos)
      .where(and(eq(hellos.channelId, channel), blocked.length ? notInArray(hellos.username, blocked) : undefined))
      .orderBy(desc(hellos.count), hellos.username)
      .limit(limit)
      .all()
      .map((h) => ({ username: shownName(h.name), count: h.count }));
  }

  function board(channel: string | null): BoardState {
    // No channel, or the streamer removed the bot: the overlay shows nothing (the data stays, for a reinstall).
    if (!channel || !rt.store.installs.byChannel(channel)) return { channel: null, top: [], color: null };
    const s = rt.settingsFor(channel);
    return { channel, top: top(channel, s.overlayRows), color: s.overlayColor };
  }

  const overlayUrl = (channel: string) => `${rt.config.publicUrl}/overlay?channel=${encodeURIComponent(channel)}`;

  const bot = createBot(
    {
      info,
      scopes: ["chat:read", "chat:write", "stream:read", "chat:whisper:write"],
      schema,
      migrationsFolder: MIGRATIONS,
      webDist: WEB_DIST,
      settings,
      commands,
      handlers: {
        hi: (ctx) => {
          const count = addHello(ctx.channelId, ctx.user.username);
          // The greeting is the streamer's own text; only the viewer's name is untrusted, and shownName vets it.
          ctx.reply(ctx.settings.greeting.replaceAll("{user}", shownName(ctx.user.username)).replaceAll("{count}", fmt(count)));
        },
        status: (ctx) => {
          const mine = db
            .select({ count: hellos.count })
            .from(hellos)
            .where(and(eq(hellos.channelId, ctx.channelId), eq(hellos.username, ctx.user.username.toLowerCase())))
            .get();
          const lead = top(ctx.channelId, 1)[0];
          ctx.reply(
            `👋 You've said hi ${fmt(mine?.count ?? 0)} ${mine?.count === 1 ? "time" : "times"}.` +
              (lead ? ` Top greeter: ${lead.username} (${fmt(lead.count)}).` : " Say it with !example hi"),
          );
        },
        board: (ctx) => {
          const list = top(ctx.channelId, 3);
          if (!list.length) return ctx.reply("👋 Nobody has said hi yet. Be the first: !example hi");
          ctx.reply(`👋 Top greeters: ${list.map((h, i) => `${i + 1}. ${h.username} (${fmt(h.count)})`).join(" · ")}`);
        },
        reset: (ctx) => {
          db.delete(hellos).where(eq(hellos.channelId, ctx.channelId)).run();
          ctx.reply("👋 Hello counts cleared.");
        },
        help: (ctx) => ctx.help(),
        overlay: (ctx) => ctx.sendOverlayLink(),
        control: (ctx) => ctx.sendControlLink(),
      },
      // How the streamer reaches the bot: the control page (web/src/pages/control.astro, over the web API) and chat
      // (`!example pause`, `!example set thankTips off`). Add the bot's own actions under `actions` (see the SDK's
      // docs/control.md); a Discord bot can use the same web API or, in this process, bot.rt.control.run.
      control: { web: { page: CONTROL_PAGE }, chat: { trigger: `!${WORD}` } },
      // Every error the SDK catches, already logged (and recorded on its trace when telemetry is on). Send it to an
      // error tracker here if you use one.
      onError: () => {},
      // Sends buffered traces and metrics before the process exits.
      onShutdown: flushTelemetry,
      about: () => "Say hi with !example hi and see who has said it most with !example board.",
      overlayUrl,
      overlaySize: OVERLAY_SIZE,
      // Behind a reverse proxy or CDN, give `clientIp` so the rate limit counts visitors, not the proxy: without it
      // every visitor shares the proxy's one budget, and a handful of open overlays use it up. Behind CloudFront:
      // `clientIp: visitorIp` from the SDK's /cloudfront, and `keepCloudFrontRangesFresh(bot.rt.log)` after start.
      // A bot that reads what viewers type after `!tip <amount>` sets `typedTipMessages: true` (Joystick's tip event
      // doesn't carry that text; the SDK pairs it from the viewer's chat line).
      onTip: (ctx, tip) => {
        if (!ctx.settings.thankTips) return;
        ctx.say(`👋 Thank you ${tip.blocked ? "for the tip" : shownName(tip.username)}! (${fmt(tip.amount)} tokens)`);
      },
      routes: (): BoardApi => boardRoutes((channel) => board(channel || null)),
      links: (channel) => [{ label: "Top greeters overlay", url: overlayUrl(channel), help: OVERLAY_LINK_HELP }],
    },
    opts,
  );
  rt = bot.rt;
  db = bot.db;

  return Object.assign(bot, { board });
}

export type Bot = ReturnType<typeof makeBot>;
