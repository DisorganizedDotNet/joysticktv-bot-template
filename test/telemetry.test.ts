import { afterAll, expect, test } from "bun:test";
import { info } from "../src/info";

// A stand-in OpenTelemetry endpoint: records what arrives at /v1/traces and /v1/metrics.
const received: { path: string; body: string }[] = [];
const receiver = Bun.serve({
  port: 0,
  async fetch(req) {
    received.push({ path: new URL(req.url).pathname, body: Buffer.from(await req.arrayBuffer()).toString("latin1") });
    return new Response(null, { status: 200 });
  },
});
afterAll(() => receiver.stop(true));

// A bot in its own process (telemetry is set up once per process): it says hi once, then flushes, as on shutdown.
const script = `
  import { flushTelemetry, telemetryOn } from "./src/telemetry";
  import { testBot } from "@disorganizeddotnet/joysticktv-bot-sdk/testing";
  import { makeBot } from "./src/bot";
  const t = testBot(makeBot);
  t.install();
  t.chat("Kat", "!example hi");
  await flushTelemetry();
  console.log("on=" + telemetryOn);
`;

async function run(env: Record<string, string>) {
  const proc = Bun.spawn(["bun", "-e", script], { cwd: `${import.meta.dir}/..`, env: { ...Bun.env, ...env }, stdout: "pipe", stderr: "pipe" });
  const out = await new Response(proc.stdout).text();
  await proc.exited;
  return out;
}

test("with an endpoint set, traces and metrics reach it, named after the bot", async () => {
  const out = await run({ OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${receiver.port}`, OTEL_SERVICE_NAME: "" });
  expect(out).toContain("on=true");
  expect(out).toContain('"event":"telemetry.started"');
  const paths = received.map((r) => r.path);
  expect(paths).toContain("/v1/metrics");
  expect(paths).toContain("/v1/traces");
  const all = received.map((r) => r.body).join("");
  expect(all).toContain("joystick.installs"); // a metric the SDK records
  expect(all).toContain("bot.handler"); // the span around the command
  expect(all).toContain(`"${info.slug}"`); // service.name defaults to the bot's slug
}, 30_000);

test("without an endpoint, nothing is set up and nothing is sent", async () => {
  received.length = 0;
  const out = await run({ OTEL_EXPORTER_OTLP_ENDPOINT: "", OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: "", OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: "" });
  expect(out).toContain("on=false");
  expect(out).not.toContain("telemetry.on");
  expect(received).toEqual([]);
}, 30_000);
