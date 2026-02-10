import type pino from "pino"
import type { Timestamper } from "./timestamp/types.ts"

export interface PinoPluginOptions {
	/** Redactions to apply, can be contributed by other plugins and the app */
	redactions?: string[]

	/** Custom level values if app defines custom levels */
	customLevels?: Record<string, number>

	/** Base pino options passed through */
	pinoOptions?: pino.LoggerOptions

	/** Enable pretty printing (dev mode) */
	pretty?: boolean

	/** Override the DEBUG env var value */
	debug?: string

	/** Enable OpenTelemetry instrumentation (optional) */
	opentelemetry?: {
		/** The OpenTelemetry SDK instance to register instrumentation with */
		sdk: any
	}

	/** Function to generate OpenTelemetry-compatible timestamp (nanoseconds since epoch) */
	timestamper?: Timestamper | boolean
}

export interface PinoExtension {
	/** Get a child logger with hierarchical name (e.g., "app:db:query") */
	getLogger(name: string): pino.Logger

	/** Get the root logger instance */
	logger: pino.Logger

	/** Add redaction paths dynamically */
	addRedactions(paths: string[]): void
}

export const pluginId = "gunshi-pino" as const
export type PluginId = typeof pluginId
