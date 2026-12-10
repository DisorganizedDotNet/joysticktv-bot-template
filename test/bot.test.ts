import { beforeEach, expect, test } from "bun:test";
import { testBot } from "@disorganizeddotnet/joysticktv-bot-sdk/testing";
import { makeBot } from "../src/bot";

// The SDK's test harness: an in-memory bot with a fake clock, fake Joystick and captured chat. `chat` and `tip` send
// events as Joystick would; `take()` returns what the bot said since the last call.
let t: ReturnType<typeof testBot<ReturnType<typeof makeBot>>>;
beforeEach(() => {
  t = testBot(makeBot);
  t.install();
});
const mod = { badges: ["mod"] };
const set = (values: Record<string, unknown>) => t.control().run("settings.set", { values });

test("status is whispered to the asker (falls back to chat without the whisper permission)", () => {
  t.chat("Kat", "!example");
  expect(t.take()).toEqual(["👋 You've said hi 0 times. Say it with !example hi"]);
  t.advance(30);
  t.chat("Kat", "!example hi");
  t.take();
  t.advance(30);
  t.chat("Kat", "!example");
  expect(t.take()).toEqual(["👋 You've said hi 1 time. Top greeter: Kat (1)."]);
});

test("hi greets the viewer and counts their hellos", () => {
  t.chat("Kat", "!example hi");
  expect(t.take()).toEqual(["👋 Hi Kat! That's hello number 1."]);
  t.advance(30);
  t.chat("kat", "!example hi");
  expect(t.take()).toEqual(["👋 Hi kat! That's hello number 2."]);
});

test("the greeting is the streamer's, and must name the viewer", async () => {
  expect((await set({ greeting: "Yo {user} ({count})" })).ok).toBe(true);
  t.chat("Kat", "!example hi");
  expect(t.take()).toEqual(["Yo Kat (1)"]);
  expect(await set({ greeting: "hello" })).toMatchObject({ ok: false, code: "bad_arguments" });
});

test("board lists the most hellos first; mods can reset", () => {
  t.chat("Kat", "!example hi");
  t.chat("Bob", "!example hi");
  t.advance(30);
  t.chat("Bob", "!example hi");
  t.take();
  t.chat("Sue", "!example board");
  expect(t.take()).toEqual(["👋 Top greeters: 1. Bob (2) · 2. Kat (1)"]);

  t.chat("Kat", "!example reset");
  expect(t.take()).toEqual([]); // viewers can't
  t.chat("ModSam", "!example reset", mod);
  expect(t.take()).toEqual(["👋 Hello counts cleared."]);
  t.advance(30);
  t.chat("Sue", "!example board");
  expect(t.take()).toEqual(["👋 Nobody has said hi yet. Be the first: !example hi"]);
});

test("tips are thanked unless the streamer turns it off", async () => {
  t.tip("Bob", 50);
  expect(t.take()).toEqual(["👋 Thank you Bob! (50 tokens)"]);
  await set({ thankTips: false });
  t.tip("Bob", 50);
  expect(t.take()).toEqual([]);
});

test("the overlay API: top greeters and the streamer's colour; nothing for an unknown channel", async () => {
  t.chat("Kat", "!example hi");
  t.take();
  await set({ overlayColor: "#FF0000", overlayRows: 1 });
  const get = async (channel: string) => (await t.bot.app.handle(new Request(`http://localhost/api/board?channel=${channel}`))).json();
  expect(await get(t.CHANNEL)).toEqual({ channel: t.CHANNEL, top: [{ username: "Kat", count: 1 }], color: "#ff0000" });
  expect(await get("nobody")).toEqual({ channel: null, top: [], color: null });
});

test("a blocked viewer is never named", () => {
  t.chat("Kat", "!example hi");
  t.take();
  t.bot.rt.store.blocks.add(t.CHANNEL, "Kat");
  expect(t.bot.board(t.CHANNEL).top).toEqual([]);
});

test("help, and anything after !example that isn't a command, lists the commands", () => {
  t.chat("Kat", "!example help");
  expect(t.take()[0]).toStartWith("👋 Say hi with !example hi");
  t.advance(30);
  t.chat("Kat", "!example dance");
  expect(t.take()[0]).toContain("!example board");
});

test("the streamer can pause and resume the bot from chat", () => {
  t.chat("Host", "!example pause", { badges: ["streamer"] });
  t.chat("Kat", "!example hi");
  t.chat("Host", "!example resume", { badges: ["streamer"] });
  t.chat("ModSam", "!example pause", mod); // mods can't
  return Bun.sleep(5).then(() => expect(t.take()).toEqual(["👋 Paused.", "👋 Resumed."]));
});
