# gunshi-pino Design Document

> Gunshi plugin exposing pino logger with hierarchical naming and debug-style filtering

## Overview

This plugin provides a pino-based logger to gunshi CLI commands via the plugin extension system. It supports `DEBUG=` env var filtering by default (e.g., `foo:bar`, `baz:*`), outputs ndjson by default, supports redaction contributions from other plugins and the app, uses a shared root logger, and optionally integrates with `gunshi-c12` for configuration.

## Architecture

```mermaid
flowchart LR
    subgraph plugin[gunshi-pino plugin]
        createPlugin[createPinoPlugin factory]
        ext[extension factory]
        filter[filter.ts]
    end
    
    subgraph deps[Dependencies]
        pino[pino]
        pretty[pino-pretty optional]
    end
    
    subgraph consumer[Consumer Command]
        cmd[command.run]
        log[ctx.extensions.gunshi-pino.getLogger]
    end
    
    createPlugin --> ext
    ext --> pino
    ext --> filter
    pretty -.-> ext
    ext --> log
    log --> cmd
```

## Core API Design

### Extension Interface

```typescript
export interface PinoExtension {
  /** Get a child logger with hierarchical name (e.g., "app:db:query") */
  getLogger(name: string): pino.Logger
  
  /** Get the root logger instance */
  logger: pino.Logger
  
  /** Add redaction paths dynamically */
  addRedactions(paths: string[]): void
}
```

### Plugin Options

```typescript
interface PinoPluginOptions {
  /** Redactions to apply */
  redactions?: string[]
  
  /** Custom level values if app defines custom levels */
  customLevels?: Record<string, number>
  
  /** Base pino options passed through */
  pinoOptions?: pino.LoggerOptions
  
  /** Enable pretty printing (dev mode) */
  pretty?: boolean
  
  /** Override the DEBUG env var value */
  debug?: string
}
```

### Plugin Usage

```typescript
import { cli } from 'gunshi'
import pino from 'gunshi-pino'

const command = {
  name: 'app',
  run: ctx => {
    const log = ctx.extensions['gunshi-pino'].getLogger('app:db')
    log.info('connected to database')
  }
}

await cli(process.argv.slice(2), command, {
  plugins: [pino()]
})
```

## Implementation Details

### DEBUG Filtering Algorithm

The filter module (`src/filter.ts`) parses `DEBUG=` env var and applies matching:

1. **Pattern parsing**: Split on comma/space, support negation with `-` prefix
2. **Specificity scoring**: More specific patterns (more `:` segments, no wildcards) score higher
3. **Matching**: Convert patterns to regex, `*` becomes `.*`
4. **Resolution**: Most specific matching pattern wins

Examples:
- `*` - matches everything (specificity: 0)
- `app` - matches exactly "app" (specificity: 15)
- `app:*` - matches "app:anything" (specificity: 20)
- `app:db:query` - matches exactly (specificity: 35)

### Child Logger Management

- Child loggers are created via `logger.child({ name }, { level })`
- Level is determined by DEBUG filter matching at creation time
- Child loggers are cached by name for reuse
- Matched loggers get level "trace", unmatched get "silent"

### Redaction

- Initial redactions passed via plugin options
- Additional redactions can be added via `addRedactions()`
- All redactions are applied to the root logger
- Note: Dynamic redactions added after logger creation require logger recreation

## File Structure

```
gunshi-pino/
├── src/
│   ├── index.ts           # Main exports
│   ├── plugin.ts          # Plugin factory with extension
│   ├── filter.ts          # DEBUG env var parsing and matching
│   └── types.ts           # TypeScript interfaces
├── tests/
│   ├── plugin.test.ts     # Plugin integration tests
│   └── filter.test.ts     # Filter parsing unit tests
├── doc/
│   └── plan.md            # This design document
├── package.json
├── tsconfig.json
└── README.md
```

## Implementation Status

### ✅ Phase 1: Core Plugin (Complete)
- [x] Basic plugin structure with gunshi plugin API
- [x] Create shared root pino logger in extension
- [x] `getLogger(name)` returning child loggers with hierarchical names
- [x] Default ndjson output format
- [x] Export types for consumers

### ✅ Phase 2: Filtering (Complete)
- [x] Parse `DEBUG=` env var for debug-style filtering
- [x] Implement filter matching (`*`, `foo:*`, `foo:bar`)
- [x] Apply level filtering per child logger
- [x] More specific matches win
- [x] Support negation patterns (`-foo:internal`)

### ✅ Phase 3: Redaction (Complete)
- [x] Plugin options interface for redactions array
- [x] `addRedactions()` method for dynamic addition
- [x] Apply redactions to shared root logger

### ✅ Phase 4: Configuration (Complete)
- [x] Plugin options schema
- [x] Pretty printing option for dev
- [x] Custom levels support
- [x] Pass-through pinoOptions

### ✅ Phase 5: Polish (Complete)
- [x] README documentation with standard-readme format
- [x] Test coverage in `tests/`
- [x] Type exports for plugin consumers

## Dependencies

```json
{
  "dependencies": {
    "pino": "^9.0.0"
  },
  "peerDependencies": {
    "gunshi": ">=0.27.0"
  },
  "optionalDependencies": {
    "pino-pretty": "^11.0.0"
  }
}
```

## Future Considerations

1. **gunshi-c12 Integration**: Check `ctx.extensions['gunshi-c12']` in extension factory and merge config from user's config file
2. **Transports**: Expose pino transport configuration beyond pretty printing
3. **Per-command Configuration**: Allow commands to specify their own logger names or prefixes
4. **Log Rotation**: Consider integration with pino-roll or similar for file output
