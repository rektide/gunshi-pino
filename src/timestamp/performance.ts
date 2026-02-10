/**
 * Timestamp using performance.now()
 *
 * Returns nanoseconds since Unix epoch.
 * Uses the Performance API for high-resolution timing.
 *
 * OpenTelemetry logs timestamp specification:
 * https://github.com/open-telemetry/opentelemetry-specification/tree/main/specification/logs/data-model.md
 */

const startPerfTime = performance.now()
const startTime = Date.now()

export function performanceTimestamp(): number {
	const elapsed = performance.now() - startPerfTime
	const elapsedNanos = elapsed * 1_000_000
	return (startTime * 1_000_000) + elapsedNanos
}
