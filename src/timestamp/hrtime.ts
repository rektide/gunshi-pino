/**
 * Timestamp using process.hrtime.bigint
 *
 * Returns nanoseconds since Unix epoch.
 * Uses Node.js high-resolution timer.
 *
 * OpenTelemetry logs timestamp specification:
 * https://github.com/open-telemetry/opentelemetry-specification/tree/main/specification/logs/data-model.md
 */

const startHrTime = process.hrtime.bigint()
const startTime = Date.now()

export function hrtimeTimestamp(): number {
	const hrTime = process.hrtime.bigint()
	const elapsed = hrTime - startHrTime
	const elapsedNanos = Number(elapsed)
	return (startTime * 1_000_000) + elapsedNanos
}
