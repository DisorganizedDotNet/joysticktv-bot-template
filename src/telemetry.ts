// Traces and metrics, sent by the SDK's startTelemetry when the standard OTEL_EXPORTER_OTLP_* variables point
// somewhere (off otherwise). Imported first, before the bot is created (src/index.ts does): a meter made before its
// provider is set stays silent.
import { startTelemetry } from "@disorganizeddotnet/joysticktv-bot-sdk/otel";
import { info } from "./info";

const telemetry = startTelemetry({ serviceName: info.slug });

/** Whether traces and metrics are being sent anywhere. */
export const telemetryOn = telemetry.on;
/** Sends whatever traces and metrics are still buffered. The bot calls it when it shuts down. */
export const flushTelemetry = () => telemetry.flush();
