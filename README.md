# gunshi-pino

> Gunshi plugin exposing pino logger with debug-style filtering

## Features

- Hierarchical logger names ala `debug` module (`foo:bar:baz`)
- `DEBUG=` env var support for debug-style filtering by default
- Default ndjson output
- Redaction support with contributions from other plugins and the app
- Shared root logger across commands
- Optional configuration
  - Optional [`gunshi-c12`](https://github.com/rektide/gunshi-c12) plugin integration
