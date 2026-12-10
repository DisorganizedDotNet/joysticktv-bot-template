import { commandDocs } from "@disorganizeddotnet/joysticktv-bot-sdk/commands";
import type { BotDocs } from "@disorganizeddotnet/joysticktv-bot-sdk/types";
import { commands } from "./commands";
import { info } from "./info";

/** The bot's front page: what it does, how it works, its commands and overlay. */
export const docs: BotDocs = {
  tagline: "Says hi to your viewers and keeps score.",
  description: "Viewers say hi with a chat command; the bot greets them, counts every hello and shows the top greeters on stream.",
  steps: [
    { title: "Say hi", text: "A viewer types !example hi in chat." },
    { title: "Greeted", text: "The bot answers with your greeting and their hello count." },
    { title: "On stream", text: "The overlay shows who has said hi the most." },
  ],
  commands: commandDocs(info.command, commands),
  overlay: {
    name: "Top greeters overlay",
    size: "about 400 × 300",
    help: "The viewers who have said hi the most. Set how many and its colour on your control page.",
  },
  notes: ["Only username-shaped names are repeated in chat and on the overlay; anything else is shown as 'A viewer'."],
};
