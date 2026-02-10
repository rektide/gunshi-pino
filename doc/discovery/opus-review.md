# gunshi-pino Implementation Review

> Review of v0.1.0 implementation with enhancement opportunities and critiques

## Executive Summary

The implementation is clean and focused, but has several semantic/correctness issues that should be addressed before v1.0:

1. **DEBUG filtering can silence errors** - Non-matched namespaces get `"silent"` level, hiding important logs
2. **`pinoOptions.level` is ignored** - Root logger is forced to `"trace"`
3. **`addRedactions()` is misleading** - Pino redaction is configured at creation; dynamic additions don't take effect
4. **Filter tie-breaking is undefined** - Equal-specificity patterns have undefined behavior

## Current State Assessment

### What's Working Well

- **Clean separation**: `filter.ts` is independently testable with good unit coverage
- **Small surface area**: Easy to understand and maintain
- **Child logger caching**: Good performance for stable namespace patterns
- **Modern pino approach**: Uses pino transports for pretty printing
- **Type exports**: Clean TypeScript interfaces for consumers

### Architecture Diagram

```mermaid
flowchart TD
    subgraph current[Current Implementation]
        opts[Plugin Options] --> factory[Extension Factory]
        factory --> rootLogger[Root Logger level=trace]
        factory --> filter[Filter Matchers]
        
        rootLogger --> getLogger[getLogger]
        filter --> getLogger
        getLogger --> child[Child Logger]
        child --> |matched| trace[level: trace]
        child --> |unmatched| silent[level: silent ⚠️]
    end
    
    subgraph problem[Problem]
        silent --> |hides| errors[Errors & Warnings]
    end
```

## Critical Issues

### 1. Filtering Semantics Are Inverted

**Current behavior:**
```typescript
// getLevelForName returns "silent" for non-matching namespaces
if (matchesFilter(name, matchers)) {
  return "trace"
}
return "silent"  // ⚠️ This silences errors!
```

**Problem:** `DEBUG=app:db` will:
- ✅ Enable verbose logging for `app:db`
- ❌ Silence ALL logs (including errors) for `app:http`, `app:cache`, etc.

**Expected behavior:** DEBUG should *increase* verbosity for selected namespaces, not create an allowlist that can hide errors.

**Recommended fix:**
```typescript
function getLevelForName(name: string, matchers: FilterMatcher[], baseLevel = "info"): string {
  if (matchers.length === 0) {
    return baseLevel  // No DEBUG set = use base level
  }
  if (matchesFilter(name, matchers)) {
    return "trace"    // Matched = verbose
  }
  return baseLevel    // Not matched = normal (not silent!)
}
```

### 2. `pinoOptions.level` Is Overwritten

**Current behavior:**
```typescript
const loggerOptions: pino.LoggerOptions = {
  ...pinoOptions,
  level: "trace",  // ⚠️ Always overwrites user's level
}
```

**Problem:** User cannot set a base log level. Passing `pinoOptions: { level: "warn" }` has no effect.

**Recommended fix:** Don't override the level, or only override for the internal root logger while respecting the configured level as the default for namespaces.

### 3. `addRedactions()` Doesn't Work

**Current behavior:**
```typescript
addRedactions(paths: string[]): void {
  collectedRedactions.push(...paths)  // Mutates array, but logger already created
}
```

**Problem:** Pino's redaction is configured at logger creation time. Adding paths after the logger exists has no effect.

**Options:**
1. **Remove it** - Simplest, honest
2. **Throw if called after creation** - Explicit contract
3. **Recreate logger on call** - Works but invalidates cached children
4. **Document as "before first log only"** - Acceptable for plugin composition

### 4. Filter Tie-Breaking Is Undefined

**Current behavior:**
```typescript
if (matches && matcher.specificity > matchedSpecificity) {  // > not >=
  matched = !isNegation
  matchedSpecificity = matcher.specificity
}
```

**Problem:** `DEBUG=foo*,-foo*` - both have specificity 10, first wins (enables). But `-foo*,foo*` also enables because sorting happened. This is confusing.

**Example edge cases:**
| DEBUG value | Expected (debug-style) | Current behavior |
|-------------|------------------------|------------------|
| `foo*,-foo*` | disabled (last wins) | enabled (first wins) |
| `*,-app:internal` | app:internal disabled | works ✅ |
| `-app:*,app:db` | app:db enabled | works ✅ |

## Enhancement Opportunities

### High Priority (Correctness)

1. **Fix default level behavior** - Use base level, not silent, for non-matching
2. **Respect `pinoOptions.level`** - Don't override user configuration  
3. **Fix or remove `addRedactions()`** - Make behavior match documentation
4. **Deterministic tie-breaking** - Use order or explicit rule for equal specificity

### Medium Priority (Usability)

5. **Support `LOG_LEVEL` / `PINO_LOG_LEVEL` env vars** - Common in CLI/service tools
6. **Default to stderr** - CLIs often use stderr for logs, stdout for data
7. **Cleaner CLI output option** - Disable pid/hostname for local development
8. **Typed accessor helper** - `getPino(ctx)` instead of stringly-typed extension access

### Lower Priority (Polish)

9. **Full redaction config** - Support `{ paths, censor, remove }` not just `string[]`
10. **Common redaction defaults** - Optional built-in list for `authorization`, `cookie`, `token`
11. **Transport configuration** - Beyond just pretty printing
12. **Memory guardrails** - Warn or limit `childLoggers` map size for dynamic names

## Test Coverage Gaps

### Filter Tests Needed

```typescript
// Tie-breaking cases
it("last pattern wins for equal specificity", () => {
  const matchers = parseDebugEnv("foo*,-foo*")
  expect(matchesFilter("foobar", matchers)).toBe(false)  // Currently fails
})

// Order sensitivity
it("respects pattern order", () => {
  const matchers = parseDebugEnv("*, -app:*, app:db")
  expect(matchesFilter("app:cache", matchers)).toBe(false)
  expect(matchesFilter("app:db", matchers)).toBe(true)
})
```

### Plugin Tests Needed

```typescript
it("respects pinoOptions.level", async () => {
  const plugin = createPinoPlugin({ pinoOptions: { level: "warn" } })
  const ext = await plugin.extension!.factory({} as never, {} as never)
  // Currently fails - level is always trace
  expect(ext.logger.level).toBe("warn")
})

it("does not silence errors for non-matching namespaces", async () => {
  const plugin = createPinoPlugin({ debug: "app:db" })
  const ext = await plugin.extension!.factory({} as never, {} as never)
  const other = ext.getLogger("app:http")
  // Currently fails - level is silent
  expect(other.level).not.toBe("silent")
})

it("addRedactions actually redacts", async () => {
  // Capture output and verify redaction occurs
})
```

## API Ergonomics Suggestions

### Current Access Pattern
```typescript
const log = ctx.extensions["gunshi-pino"].getLogger("app:db")
```

### Suggested Helper
```typescript
// Export from gunshi-pino
export function getPino(ctx: CommandContext): PinoExtension {
  const ext = ctx.extensions[pluginId]
  if (!ext) throw new Error("gunshi-pino plugin not registered")
  return ext
}

// Usage
import { getPino } from "gunshi-pino"
const log = getPino(ctx).getLogger("app:db")
```

## Comparison with Similar Tools

| Feature | gunshi-pino | debug | pino | bunyan |
|---------|-------------|-------|------|--------|
| Hierarchical names | ✅ | ✅ | ✅ (via child) | ✅ |
| ENV filtering | ✅ DEBUG | ✅ DEBUG | ❌ (use level) | ❌ |
| Redaction | ✅ | ❌ | ✅ | ❌ |
| Structured JSON | ✅ | ❌ | ✅ | ✅ |
| Pretty print | ✅ | ✅ (default) | ✅ (transport) | ✅ |
| Non-match = silent | ⚠️ yes | ✅ yes | N/A | N/A |

Note: For `debug`, silent non-matches are expected because debug is *only* for debug output. For pino (which handles all log levels), silencing non-matches is dangerous.

## Recommended Next Steps

1. **Immediate (before more users):**
   - Fix filtering to not silence errors
   - Respect `pinoOptions.level`
   - Document or remove `addRedactions()`

2. **Before v1.0:**
   - Add tie-breaking tests and fix behavior
   - Support `LOG_LEVEL` env var
   - Add stderr option

3. **Future consideration:**
   - gunshi-c12 integration
   - Full redaction config support
   - Transport configuration

## Risk Assessment

| Change | Breaking? | Risk | Mitigation |
|--------|-----------|------|------------|
| Fix silent→baseLevel | Yes (behavior) | Low - safer default | Document in CHANGELOG |
| Respect pinoOptions.level | Yes (behavior) | Low - more correct | Document in CHANGELOG |
| Remove addRedactions | Yes (API) | Medium | Deprecate first, or fix instead |
| Fix tie-breaking | Yes (behavior) | Low - edge case | Add tests first |

All changes are appropriate for a v0.x release where breaking changes are expected.
