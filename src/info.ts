import type { Site, Theme } from "@disorganizeddotnet/joysticktv-bot-sdk/site/theme";
import type { BotInfo } from "@disorganizeddotnet/joysticktv-bot-sdk/types";

// Who the bot is. scripts/new-bot.sh fills in the name, slug and emoji (and the chat word in commands.ts); the operator and contact are you (they
// appear on the terms and privacy pages). The rest of this file is yours to write.
export const info: BotInfo = {
  name: "Example",
  slug: "example",
  emoji: "👋",
  operatorName: "Your name",
  contactEmail: "you@example.com",
};

// Your own additions around the bot's pages, all optional: links to your other sites in the header (`nav`), the footer
// (`foot`) and next to the install button (`hero`), and a tip jar on the front page (`tipJar: { handle }`).
export const site: Site = {};

// The bot's look on its site: the SDK's site pages take these as its colours, fonts and icon.
export const theme: Theme = {
  bg: "#0b0f14",
  panel: "#141b24",
  fg: "#eef3f8",
  muted: "#93a1b3",
  accent: "#4cc2ff",
  accentInk: "#06121c",
  danger: "#e5484d",
  display: '"Bricolage Grotesque", system-ui, sans-serif',
  body: '"Inter", system-ui, sans-serif',
  fontHref: "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@700;800&family=Inter:wght@400;600&display=swap",
  icon: "target",
};

// The terms and privacy pages. Say exactly what the bot stores about viewers and what it shows in public.
export const legal = {
  summary: "Viewers say hi with !example hi; the bot greets them and counts their hellos. Tips get a thank-you.",
  gameThings: "Hello counts",
  viewerData: [
    "Hellos: your Joystick username and how many times you've said hi in the channel, so the bot can count them and show the top greeters.",
  ],
  publicInfo:
    "Greetings and the top greeters' usernames are shown in the channel's chat and on the channel's overlay (a name that isn't username-shaped is shown as 'A viewer', and viewers the streamer blocked from the bot are never named).",
  retention:
    "Hello counts are kept while the bot runs in that channel. When the streamer removes the bot, the overlay stops showing anything right away; the counts are kept in case they reinstall, and are deleted on request.",
};
