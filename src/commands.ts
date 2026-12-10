import { wordCommands } from "@disorganizeddotnet/joysticktv-bot-sdk/commands";

/** The chat word: every command is `!example <verb>`, and the bare `!example` is the status. */
export const WORD = "example";

/**
 * The bot's chat commands, as plain data shared by the bot and its web pages. They are the bot's own: the SDK adds
 * none. `help`, `overlay` and `control` here use the SDK's helpers (ctx.help(), ctx.sendOverlayLink(),
 * ctx.sendControlLink()). A viewer command's `cooldown` is only its default: the streamer can change it on the control
 * page. Anything typed after `!example` that isn't a command gets the help (`onUnmatched`).
 */
export const commands = wordCommands(
  WORD,
  {
    "": { what: "How many times you've said hi, and who has said it most", reply: "whisper", cooldown: 30 },
    help: { what: "Lists the commands", reply: "whisper", cooldown: 30, whilePaused: true },
    hi: { what: "Says hi back and counts your hellos", reply: "chat", cooldown: 30 },
    board: { what: "The top greeters", reply: "chat", cooldown: 30 },
    reset: { what: "Clears everyone's hello counts", who: "mods", reply: "chat" },
    overlay: { what: "Whispers you the overlay link", who: "mods", reply: "whisper", whilePaused: true },
    control: { what: "Whispers you your control page link", who: "mods", reply: "whisper", whilePaused: true },
  },
  { bareId: "status", onUnmatched: "help" },
);

/**
 * Where the control page is served: the page the control link opens. It is the name of its file in web/src/pages
 * (control.astro), so renaming one means renaming the other.
 */
export const CONTROL_PAGE = "/control";

/** What the streamer types to get their control link (the install and control pages say so). */
export const CONTROL_COMMAND = commands.commands.control.trigger;
