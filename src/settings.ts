// Per-channel settings the streamer changes on the control page, as plain data.
// Types: number, boolean, text, select (optionally with live previews) and color. The SDK adds spam limits, command
// cooldowns and the control-link setting itself.
export const settings = {
  greeting: {
    type: "text",
    label: "Greeting",
    help: "What the bot says to !example hi. {user} is the viewer's name, {count} their hellos.",
    default: "👋 Hi {user}! That's hello number {count}.",
    maxLength: 120,
    pattern: ".*\\{user\\}.*",
    patternHelp: "include {user}",
  },
  thankTips: { type: "boolean", label: "Thank every tip in chat", default: true },
  overlayRows: { type: "number", label: "Overlay: how many top greeters", default: 5, min: 1, max: 10 },
  overlayColor: { type: "color", label: "Overlay: colour", default: "#4cc2ff" },
} as const;
