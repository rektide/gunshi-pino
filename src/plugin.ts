import pino from "pino"
import { PinoInstrumentation } from "@opentelemetry/instrumentation-pino"
import { plugin } from "gunshi/plugin"
import { parseDebugEnv, getLevelForName, type FilterMatcher } from "./filter.ts"
import { type PinoPluginOptions, type PinoExtension, pluginId } from "./types.ts"

export function createPinoPlugin(options: PinoPluginOptions = {}): ReturnType<typeof plugin> {
	const { redactions = [], customLevels, pinoOptions = {}, pretty, debug, opentelemetry } = options

	const collectedRedactions = [...redactions]
	let matchers: FilterMatcher[] = []

	return plugin({
		id: pluginId,

		extension: () => {
			const debugEnv = debug ?? process.env.DEBUG
			matchers = parseDebugEnv(debugEnv)

			const loggerOptions: pino.LoggerOptions = {
				...pinoOptions,
				level: "trace",
			}

			if (customLevels) {
				loggerOptions.customLevels = customLevels
			}

			if (collectedRedactions.length > 0) {
				loggerOptions.redact = collectedRedactions
			}

			let logger: pino.Logger

			if (pretty) {
				const transport = pino.transport({
					target: "pino-pretty",
					options: {
						colorize: true,
					},
				})
				logger = pino(loggerOptions, transport)
			} else {
				logger = pino(loggerOptions)
			}

			if (opentelemetry) {
				const instrumentation = new PinoInstrumentation()
				opentelemetry.sdk.register(instrumentation)
			}

			const childLoggers = new Map<string, pino.Logger>()

			const extension: PinoExtension = {
				logger,

				getLogger(name: string): pino.Logger {
					let child = childLoggers.get(name)
					if (child) {
						return child
					}

					const level = getLevelForName(name, matchers)
					child = logger.child({ name }, { level })
					childLoggers.set(name, child)
					return child
				},

				addRedactions(paths: string[]): void {
					collectedRedactions.push(...paths)
				},
			}

			return extension
		},
	})
}

export default createPinoPlugin
