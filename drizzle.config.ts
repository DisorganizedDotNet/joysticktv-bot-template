// Only the bot's own tables: the SDK creates and migrates its own (docs/migrations.md in the SDK).
import { defineConfig } from "drizzle-kit";
export default defineConfig({ dialect: "sqlite", schema: "./src/schema.ts", out: "./drizzle" });
