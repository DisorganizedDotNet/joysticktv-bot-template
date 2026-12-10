import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * The bot's own tables (the SDK keeps its own: installs, settings, blocks...). Change this, then `bun run db:generate`
 * writes the migration into drizzle/; the bot applies it at start-up. Never edit a migration that has shipped.
 */
export const hellos = sqliteTable(
  "hellos",
  {
    channelId: text("channel_id").notNull(),
    /** Lower case, so "Kat" and "kat" are one viewer. */
    username: text("username").notNull(),
    /** The name as they last typed it, for showing. */
    name: text("name").notNull(),
    count: integer("count").notNull().default(0),
    lastAt: integer("last_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.channelId, t.username] })],
);

export const schema = { hellos };
