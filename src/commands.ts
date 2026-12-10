import { defineCommands } from "@disorganizeddotnet/joysticktv-bot-sdk/commands";

/**
 * The bot's chat commands, `!<command> <verb>`, as plain data shared by the bot and its web pages. One grammar for every
 * bot: the bare `!<command>` is `status` (whispered: only the asker needs it), verbs that change what everyone sees reply
 * in chat, and leaderboards (`board`) go to chat; give `reply` for a verb that isn't a standard one. The SDK adds `help`,
 * `control` and (with `overlay: true`) `overlay`. A viewer verb's `cooldown` is only its default: the streamer can change
 * it on the control page.
 */
export const commands = defineCommands(
  {
    status: { what: "How many times you've said hi, and who has said it most", cooldown: 30 },
    hi: { what: "Says hi back and counts your hellos", reply: "chat", cooldown: 30 },
    board: { what: "The top greeters", cooldown: 30 },
    reset: { what: "Clears everyone's hello counts", who: "mods" },
  },
  { overlay: true },
);
