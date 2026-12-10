// Telemetry first: a meter made before its provider is set stays silent.
import "./telemetry";
import { makeBot } from "./bot";

makeBot().start();
