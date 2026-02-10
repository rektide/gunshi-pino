/**
 * Timestamp utilities for OpenTelemetry-compatible log timestamps.
 *
 * OpenTelemetry logs timestamp specification:
 * https://github.com/open-telemetry/opentelemetry-specification/tree/main/specification/logs/data-model.md
 *
 * Format: uint64 nanoseconds since Unix epoch
 */

export type Timestamper = () => number
export type TimestampStrategy = "hrtime" | "performance" | "custom"
