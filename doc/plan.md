# gunshi-pino Implementation Plan

> Gunshi plugin exposing pino logger with hierarchical naming and debug-style filtering

## Overview

This plugin provides a pino-based logger to gunshi CLI commands via the plugin extension system. It supports `DEBUG=` env var filtering by default (e.g., `foo:bar`, `baz:*`), outputs ndjson by default, supports redaction contributions from other plugins and the app, uses a shared root logger, and optionally integrates with `gunshi-c12` for configuration.

## Architecture

```mermaid
flowchart LR
    subgraph plugin[gunshi-pino plugin]
        setup[setup phase]
        ext[extension factory]
    end
    
    subgraph deps[Dependencies]
        pino[pino]
        filter[DEBUG env var parsing]
        c12[gunshi-c12 optional]
    end
    
    subgraph consumer[Consumer Command]
        cmd[command.run]
        log[ctx.extensions.pino.getLogger]
        redact[app adds redactions]
    end
    
    subgraph otherPlugins[Other Plugins]
        contrib[add redactions]
    end
    
    setup --> ext
    ext --> pino
    pino --> filter
    c12 -.-> ext
    ext --> log
    log --> cmd
    redact --> ext
    contrib --> ext
```

## Core API Design

### Extension Interface

```typescript
export interface PinoExtension {
  /** Get a child logger with hierarchical name (e.g., "app:db:query") */
  getLogger(name: string): pino.Logger
  
  /** Get the root logger instance */
  logger: pino.Logger
}
```

### Plugin Usage

```typescript
import { cli } from 'gunshi'
import pino from 'gunshi-pino'

const command = {
  name: 'app',
  run: ctx => {
    const log = ctx.extensions.pino.getLogger('app:db')
    log.info('connected to database')
  }
}

await cli(process.argv.slice(2), command, {
  plugins: [pino()]
})
```

## Key Questions

### 1. How does DEBUG env var filtering work?

**Decision:** Parse `DEBUG=` env var directly for debug-style filtering (e.g., `foo:bar,baz:*`). Implement matching logic in-process using pino's per-child logger level configuration. More specific matches win.

### 2. Configuration schema

What config options should be exposed?

```typescript
interface PinoPluginOptions {
  /** Redactions to apply, can be contributed by other plugins and the app */
  redactions?: string[]
  
  /** Custom level values if app defines custom levels */
  customLevels?: Record<string, number>
  
  /** Base pino options passed through */
  pinoOptions?: pino.LoggerOptions
  
  /** Enable pretty printing (dev mode) */
  pretty?: boolean
}
```

### 3. How does gunshi-c12 integration work?

**Decision:** Optional plugin dependency. Check `ctx.extensions['gunshi-c12']` in extension factory and merge config.

### 4. Child logger naming convention

**Decision:** `logger.child({ name: "foo:bar" })` – single name field matching debug module semantics.

### 5. How do redactions work?

**Decision:** Plugin options accept redactions array. Other plugins and the app can contribute redactions. All redactions are merged and applied to the shared root logger instance.

## Proposed File Structure

```
gunshi-pino/
├── src/
│   ├── index.ts           # Main plugin export
│   ├── plugin.ts          # Plugin definition with setup/extension
│   ├── filter.ts          # DEBUG env var parsing logic
│   ├── types.ts           # TypeScript interfaces
│   └── config.ts          # Config schema and defaults
├── tests/
│   ├── plugin.test.ts     # Plugin integration tests
│   ├── filter.test.ts     # Filter parsing unit tests
│   └── fixtures/          # Test configs
├── doc/
│   └── plan.md            # This file
├── package.json
├── tsconfig.json
├── README.md
└── AGENTS.md
```

## Implementation Phases

### Phase 1: Core Plugin
- [ ] Basic plugin structure with `@gunshi/plugin`
- [ ] Create shared root pino logger in extension
- [ ] `getLogger(name)` returning child loggers with hierarchical names
- [ ] Default ndjson output format
- [ ] Export types for consumers

### Phase 2: Filtering
- [ ] Parse `DEBUG=` env var for debug-style filtering
- [ ] Implement filter matching (`*`, `foo:*`, `foo:bar`)
- [ ] Apply level filtering per child logger
- [ ] More specific matches win

### Phase 3: Redaction
- [ ] Plugin options interface for redactions array
- [ ] Merge redactions from other plugins
- [ ] Allow app to contribute redactions
- [ ] Apply redactions to shared root logger

### Phase 4: Configuration
- [ ] Optional gunshi-c12 integration
- [ ] Plugin options schema
- [ ] Pretty printing option for dev

### Phase 5: Polish
- [ ] README documentation
- [ ] Test coverage in `tests/`
- [ ] Type exports for plugin consumers

## Dependencies

```json
{
  "dependencies": {
    "pino": "^9.0.0"
  },
  "peerDependencies": {
    "gunshi": "^0.27.0"
  },
  "optionalDependencies": {
    "pino-pretty": "^11.0.0"
  },
  "devDependencies": {
    "@gunshi/plugin": "^0.28.0",
    "vitest": "^2.0.0",
    "typescript": "^5.0.0"
  }
}
```

## Open Questions for Discussion

1. **Transports?** Should we expose pino transport configuration beyond pretty printing? (Currently: ndjson default, optional pretty for dev)

