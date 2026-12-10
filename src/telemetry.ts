// Sends the bot's traces and metrics to an OpenTelemetry endpoint, when one is configured; otherwise does nothing.
// It works with any backend that takes OTLP over HTTP: an OpenTelemetry Collector, Grafana Cloud, Honeycomb, Datadog,
// New Relic, and so on. Everything comes from the standard OpenTelemetry environment variables:
//
//   OTEL_EXPORTER_OTLP_ENDPOINT   where to send, e.g. http://localhost:4318 (or the _TRACES_ / _METRICS_ variants)
//   OTEL_EXPORTER_OTLP_HEADERS    for a hosted backend, e.g. Authorization=Basic%20<credentials>
//   OTEL_SERVICE_NAME             defaults to the bot's slug
//   OTEL_RESOURCE_ATTRIBUTES      extra labels, e.g. deployment.environment=production
//   OTEL_METRIC_EXPORT_INTERVAL   milliseconds between metric exports (default 60000)
//   OTEL_SDK_DISABLED=true        turns it off
//
// The SDK's spans and metrics are listed in its docs/telemetry.md. Logs are separate: JSON lines on stdout, for
// whatever collects the process's output. This file must be imported before the bot is created (src/index.ts does).
import { context, metrics, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { defaultResource, detectResources, envDetector } from "@opentelemetry/resources";
import { MeterProvider, PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { BatchSpanProcessor, TracerProvider } from "@opentelemetry/sdk-trace";
import { info } from "./info";

const env = Bun.env;
const endpoint = env.OTEL_EXPORTER_OTLP_ENDPOINT || env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT || env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT;

/** Whether traces and metrics are being sent anywhere. */
export const telemetryOn = Boolean(endpoint) && env.OTEL_SDK_DISABLED !== "true";

let flush: () => Promise<void> = async () => {};

if (telemetryOn) {
  env.OTEL_SERVICE_NAME ||= info.slug;
  const resource = defaultResource().merge(detectResources({ detectors: [envDetector] }));
  const interval = Number(env.OTEL_METRIC_EXPORT_INTERVAL) || 60_000;
  const tracerProvider = new TracerProvider({ resource, spanProcessors: [new BatchSpanProcessor({ exporter: new OTLPTraceExporter() })] });
  const meterProvider = new MeterProvider({
    resource,
    readers: [new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter(), exportIntervalMillis: interval })],
  });
  // Bun has no automatic context tracking for OpenTelemetry: this lets a span follow the work across `await`.
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  trace.setGlobalTracerProvider(tracerProvider);
  metrics.setGlobalMeterProvider(meterProvider);
  flush = async () => {
    await Promise.allSettled([tracerProvider.shutdown(), meterProvider.shutdown()]);
  };
  // Where it goes, without the path or any header (those can hold credentials).
  const where = URL.canParse(endpoint!) ? new URL(endpoint!).host : "the configured endpoint";
  console.log(JSON.stringify({ level: "info", event: "telemetry.on", service: env.OTEL_SERVICE_NAME, msg: `traces and metrics go to ${where}` }));
}

/** Sends whatever traces and metrics are still buffered. The bot calls it when it shuts down. */
export const flushTelemetry = () => flush();
