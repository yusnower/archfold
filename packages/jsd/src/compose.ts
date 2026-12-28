import type {
  ComposeJsdOptions,
  FormatMarkdownOptions,
  JsdSourceFile,
  StripJsdOptions,
} from './types.js'

interface SpanRemoval {
  start: number
  end: number
}

interface ParsedModuleInfo {
  removals: SpanRemoval[]
  relativeImports: string[]
}

function isIdentChar(ch: string | undefined): boolean {
  return ch !== undefined && /[A-Za-z0-9_$]/.test(ch)
}

function skipHorizontalSpace(src: string, i: number): number {
  while (i < src.length && (src[i] === ' ' || src[i] === '\t')) {
    i += 1
  }
  return i
}

function skipStringLiteral(src: string, start: number): { end: number; value: string } {
  const quote = src[start]
  let i = start + 1
  let value = ''
  while (i < src.length) {
    const ch = src[i]
    if (ch === '\\') {
      if (i + 1 < src.length) {
        value += src[i + 1]
        i += 2
        continue
      }
      i += 1
      break
    }
    if (ch === quote) {
      return { end: i + 1, value }
    }
    value += ch
    i += 1
  }
  return { end: i, value }
}

function skipTemplateLiteral(src: string, start: number): number {
  let i = start + 1
  while (i < src.length) {
    const ch = src[i]
    if (ch === '\\') {
      i += 2
      continue
    }
    if (ch === '`') return i + 1
    if (ch === '$' && src[i + 1] === '{') {
      i += 2
      let depth = 1
      while (i < src.length && depth > 0) {
        const inner = src[i]
        if (inner === '\'' || inner === '"') {
          i = skipStringLiteral(src, i).end
          continue
        }
        if (inner === '`') {
          i = skipTemplateLiteral(src, i)
          continue
        }
        if (inner === '/' && src[i + 1] === '/') {
          i = skipLineComment(src, i)
          continue
        }
        if (inner === '/' && src[i + 1] === '*') {
          i = skipBlockComment(src, i)
          continue
        }
        if (inner === '{') depth += 1
        else if (inner === '}') depth -= 1
        i += 1
      }
      continue
    }
    i += 1
  }
  return i
}

function skipLineComment(src: string, start: number): number {
  const nl = src.indexOf('\n', start)
  return nl === -1 ? src.length : nl
}

function skipBlockComment(src: string, start: number): number {
  const close = src.indexOf('*/', start + 2)
  return close === -1 ? src.length : close + 2
}

function skipWhitespaceAndComments(src: string, i: number): number {
  while (i < src.length) {
    if (src[i] === ' ' || src[i] === '\t' || src[i] === '\n') {
      i += 1
      continue
    }
    if (src[i] === '/' && src[i + 1] === '/') {
      i = skipLineComment(src, i)
      continue
    }
    if (src[i] === '/' && src[i + 1] === '*') {
      i = skipBlockComment(src, i)
      continue
    }
    break
  }
  return i
}

function matchKeyword(src: string, i: number, keyword: string): boolean {
  if (!src.startsWith(keyword, i)) return false
  const prev = i > 0 ? src[i - 1] : undefined
  const next = src[i + keyword.length]
  return !isIdentChar(prev) && !isIdentChar(next)
}

function consumeOptionalSemicolonAndLineBreak(src: string, i: number): number {
  i = skipHorizontalSpace(src, i)
  if (src[i] === ';') {
    i = skipHorizontalSpace(src, i + 1)
  }
  if (src[i] === '\n') return i + 1
  return i
}

function skipBalancedGroup(src: string, start: number, open: string, close: string): number {
  let i = start + 1
  let depth = 1
  while (i < src.length && depth > 0) {
    const ch = src[i]
    if (ch === '\'' || ch === '"') {
      i = skipStringLiteral(src, i).end
      continue
    }
    if (ch === '`') {
      i = skipTemplateLiteral(src, i)
      continue
    }
    if (ch === '/' && src[i + 1] === '/') {
      i = skipLineComment(src, i)
      continue
    }
    if (ch === '/' && src[i + 1] === '*') {
      i = skipBlockComment(src, i)
      continue
    }
    if (ch === open) depth += 1
    else if (ch === close) depth -= 1
    i += 1
  }
  return i
}

function skipStatementToEnd(src: string, start: number): number {
  let i = start
  let parenDepth = 0
  let braceDepth = 0
  let bracketDepth = 0
  let sawToken = false

  while (i < src.length) {
    const ch = src[i]
    if (ch === '\'' || ch === '"') {
      i = skipStringLiteral(src, i).end
      sawToken = true
      continue
    }
    if (ch === '`') {
      i = skipTemplateLiteral(src, i)
      sawToken = true
      continue
    }
    if (ch === '/' && src[i + 1] === '/') {
      i = skipLineComment(src, i)
      continue
    }
    if (ch === '/' && src[i + 1] === '*') {
      i = skipBlockComment(src, i)
      continue
    }
    if (ch === '(') {
      parenDepth += 1
      sawToken = true
      i += 1
      continue
    }
    if (ch === ')') {
      if (parenDepth > 0) parenDepth -= 1
      i += 1
      continue
    }
    if (ch === '{') {
      braceDepth += 1
      sawToken = true
      i += 1
      continue
    }
    if (ch === '}') {
      if (braceDepth > 0) braceDepth -= 1
      i += 1
      if (braceDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
        const after = skipHorizontalSpace(src, i)
        if (src[after] === ';' || src[after] === '\n' || after >= src.length) {
          return consumeOptionalSemicolonAndLineBreak(src, i)
        }
      }
      continue
    }
    if (ch === '[') {
      bracketDepth += 1
      sawToken = true
      i += 1
      continue
    }
    if (ch === ']') {
      if (bracketDepth > 0) bracketDepth -= 1
      i += 1
      continue
    }
    if (parenDepth === 0 && braceDepth === 0 && bracketDepth === 0) {
      if (ch === ';') {
        return consumeOptionalSemicolonAndLineBreak(src, i)
      }
      if (ch === '\n' && sawToken) {
        return i + 1
      }
    }
    if (ch !== ' ' && ch !== '\t' && ch !== '\n') {
      sawToken = true
    }
    i += 1
  }
  return i
}

function consumeImportAttributeClause(src: string, i: number): number {
  const next = skipWhitespaceAndComments(src, i)
  if (matchKeyword(src, next, 'with') || matchKeyword(src, next, 'assert')) {
    const keywordLen = matchKeyword(src, next, 'with') ? 4 : 6
    const braceStart = skipWhitespaceAndComments(src, next + keywordLen)
    if (src[braceStart] === '{') {
      return skipBalancedGroup(src, braceStart, '{', '}')
    }
  }
  return i
}

function skipTypeAnnotationToEquals(src: string, colonIdx: number): number | null {
  let i = colonIdx + 1
  let angleDepth = 0
  let parenDepth = 0
  let braceDepth = 0
  let bracketDepth = 0

  while (i < src.length) {
    const ch = src[i]
    if (ch === '\'' || ch === '"') {
      i = skipStringLiteral(src, i).end
      continue
    }
    if (ch === '`') {
      i = skipTemplateLiteral(src, i)
      continue
    }
    if (ch === '/' && src[i + 1] === '/') {
      i = skipLineComment(src, i)
      continue
    }
    if (ch === '/' && src[i + 1] === '*') {
      i = skipBlockComment(src, i)
      continue
    }
    if (ch === '=' && src[i + 1] === '>') {
      i += 2
      continue
    }
    if (ch === '<') angleDepth += 1
    else if (ch === '>' && angleDepth > 0) angleDepth -= 1
    else if (ch === '(') parenDepth += 1
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1
    else if (ch === '{') braceDepth += 1
    else if (ch === '}' && braceDepth > 0) braceDepth -= 1
    else if (ch === '[') bracketDepth += 1
    else if (ch === ']' && bracketDepth > 0) bracketDepth -= 1
    else if (
      ch === '=' &&
      angleDepth === 0 &&
      parenDepth === 0 &&
      braceDepth === 0 &&
      bracketDepth === 0
    ) {
      return i
    }
    i += 1
  }
  return null
}

function scanTopLevelModuleSyntax(src: string, options: StripJsdOptions = {}): ParsedModuleInfo {
  const stripTsCheck = options.stripTsCheck ?? true
  const removals: SpanRemoval[] = []
  const relativeImports: string[] = []

  let i = 0
  let parenDepth = 0
  let braceDepth = 0
  let bracketDepth = 0
  let atLineStart = true
  let lineStartIdx = 0

  while (i < src.length) {
    const ch = src[i]

    if (ch === '\n') {
      i += 1
      atLineStart = true
      lineStartIdx = i
      continue
    }

    if (atLineStart && (ch === ' ' || ch === '\t')) {
      i += 1
      continue
    }

    // Comments
    if (ch === '/' && src[i + 1] === '/') {
      const endOfLine = skipLineComment(src, i)
      const commentText = src.slice(i, endOfLine)
      if (atLineStart && parenDepth === 0 && braceDepth === 0 && bracketDepth === 0) {
        const isTripleSlash = /^\/\/\/\s*<reference\b[^>]*\/>\s*$/.test(commentText)
        const isTsCheck = stripTsCheck && /^\/\/\s*@ts-(?:no)?check\b.*$/.test(commentText)
        if (isTripleSlash || isTsCheck) {
          const removeEnd = src[endOfLine] === '\n' ? endOfLine + 1 : endOfLine
          removals.push({ start: lineStartIdx, end: removeEnd })
          i = removeEnd
          atLineStart = true
          lineStartIdx = i
          continue
        }
      }
      i = endOfLine
      atLineStart = false
      continue
    }

    if (ch === '/' && src[i + 1] === '*') {
      i = skipBlockComment(src, i)
      atLineStart = false
      continue
    }

    // String & template literals
    if (ch === '\'' || ch === '"') {
      i = skipStringLiteral(src, i).end
      atLineStart = false
      continue
    }
    if (ch === '`') {
      i = skipTemplateLiteral(src, i)
      atLineStart = false
      continue
    }

    // Top-level import / export statements
    if (atLineStart && parenDepth === 0 && braceDepth === 0 && bracketDepth === 0) {
      if (matchKeyword(src, i, 'import')) {
        let j = skipWhitespaceAndComments(src, i + 6)
        // Skip dynamic import(...) expressions; only strip ES module import declarations.
        if (src[j] !== '(' && src[j] !== '.') {
          let specifier: string | null = null
          if (src[j] === '\'' || src[j] === '"') {
            // Side-effect import: import './foo.js'
            const str = skipStringLiteral(src, j)
            specifier = str.value
            j = consumeImportAttributeClause(src, str.end)
          } else {
            // Clause import: import ... from '...'
            let innerBrace = 0
            while (j < src.length) {
              const c = src[j]
              if (c === '\'' || c === '"') {
                j = skipStringLiteral(src, j).end
                continue
              }
              if (c === '/' && src[j + 1] === '/') {
                j = skipLineComment(src, j)
                continue
              }
              if (c === '/' && src[j + 1] === '*') {
                j = skipBlockComment(src, j)
                continue
              }
              if (c === '{') {
                innerBrace += 1
                j += 1
                continue
              }
              if (c === '}') {
                if (innerBrace > 0) innerBrace -= 1
                j += 1
                continue
              }
              if (innerBrace === 0 && matchKeyword(src, j, 'from')) {
                const strStart = skipWhitespaceAndComments(src, j + 4)
                if (src[strStart] === '\'' || src[strStart] === '"') {
                  const str = skipStringLiteral(src, strStart)
                  specifier = str.value
                  j = consumeImportAttributeClause(src, str.end)
                }
                break
              }
              j += 1
            }
          }

          if (specifier && specifier.startsWith('.')) {
            relativeImports.push(specifier)
          }
          const removeEnd = consumeOptionalSemicolonAndLineBreak(src, j)
          removals.push({ start: lineStartIdx, end: removeEnd })
          i = removeEnd
          atLineStart = src[i - 1] === '\n'
          lineStartIdx = i
          continue
        }
      }

      if (matchKeyword(src, i, 'export')) {
        const afterExport = skipWhitespaceAndComments(src, i + 6)

        // export const / let / var (or export declare const / let / var) -> strip only the prefix
        if (
          matchKeyword(src, afterExport, 'const') ||
          matchKeyword(src, afterExport, 'let') ||
          matchKeyword(src, afterExport, 'var')
        ) {
          removals.push({ start: i, end: afterExport })
          i = afterExport
          atLineStart = true
          lineStartIdx = afterExport
          continue
        }

        if (matchKeyword(src, afterExport, 'declare')) {
          const afterDeclare = skipWhitespaceAndComments(src, afterExport + 7)
          if (
            matchKeyword(src, afterDeclare, 'const') ||
            matchKeyword(src, afterDeclare, 'let') ||
            matchKeyword(src, afterDeclare, 'var')
          ) {
            removals.push({ start: i, end: afterDeclare })
            i = afterDeclare
            atLineStart = true
            lineStartIdx = afterDeclare
            continue
          }
        }

        // export { ... } [from '...'] / export type { ... } / export * from '...' / export default ...
        if (
          src[afterExport] === '{' ||
          src[afterExport] === '*' ||
          matchKeyword(src, afterExport, 'default') ||
          matchKeyword(src, afterExport, 'type') ||
          matchKeyword(src, afterExport, 'interface')
        ) {
          let endIdx: number
          if (src[afterExport] === '{') {
            let j = skipBalancedGroup(src, afterExport, '{', '}')
            const maybeFrom = skipWhitespaceAndComments(src, j)
            if (matchKeyword(src, maybeFrom, 'from')) {
              const strStart = skipWhitespaceAndComments(src, maybeFrom + 4)
              if (src[strStart] === '\'' || src[strStart] === '"') {
                const str = skipStringLiteral(src, strStart)
                if (str.value.startsWith('.')) relativeImports.push(str.value)
                j = consumeImportAttributeClause(src, str.end)
              }
            }
            endIdx = consumeOptionalSemicolonAndLineBreak(src, j)
          } else if (src[afterExport] === '*') {
            let j = afterExport + 1
            while (j < src.length && !matchKeyword(src, j, 'from')) {
              j += 1
            }
            if (matchKeyword(src, j, 'from')) {
              const strStart = skipWhitespaceAndComments(src, j + 4)
              if (src[strStart] === '\'' || src[strStart] === '"') {
                const str = skipStringLiteral(src, strStart)
                if (str.value.startsWith('.')) relativeImports.push(str.value)
                j = consumeImportAttributeClause(src, str.end)
              }
            }
            endIdx = consumeOptionalSemicolonAndLineBreak(src, j)
          } else {
            endIdx = skipStatementToEnd(src, afterExport)
          }

          removals.push({ start: lineStartIdx, end: endIdx })
          i = endIdx
          atLineStart = src[i - 1] === '\n'
          lineStartIdx = i
          continue
        }
      }

      // Top-level TS variable type annotation: `const foo: AnyCardHandle = card(...)` -> `const foo = card(...)`
      if (
        matchKeyword(src, i, 'const') ||
        matchKeyword(src, i, 'let') ||
        matchKeyword(src, i, 'var')
      ) {
        const kwLen = src.startsWith('const', i) ? 5 : 3
        const identStart = skipWhitespaceAndComments(src, i + kwLen)
        if (identStart < src.length && /[A-Za-z_$]/.test(src[identStart])) {
          let identEnd = identStart + 1
          while (identEnd < src.length && isIdentChar(src[identEnd])) identEnd += 1
          const afterIdent = skipWhitespaceAndComments(src, identEnd)
          if (src[afterIdent] === ':') {
            const eqIdx = skipTypeAnnotationToEquals(src, afterIdent)
            if (eqIdx !== null) {
              // Remove from identEnd through just before `=`, preserving a single space before `=`
              // Wait: `const foo: Type =` has `identEnd` right after `foo`, and `eqIdx` at `=`.
              // Removing `[afterIdent, eqIdx - 1]` when `src[eqIdx - 1] === ' '` preserves `const foo =`.
              const removeEnd =
                eqIdx > afterIdent && (src[eqIdx - 1] === ' ' || src[eqIdx - 1] === '\t')
                  ? eqIdx - 1
                  : eqIdx
              removals.push({ start: identEnd, end: removeEnd })
              i = eqIdx + 1
              atLineStart = false
              continue
            }
          }
        }
      }
    }

    atLineStart = false
    if (ch === '(') parenDepth += 1
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1
    else if (ch === '{') braceDepth += 1
    else if (ch === '}' && braceDepth > 0) braceDepth -= 1
    else if (ch === '[') bracketDepth += 1
    else if (ch === ']' && bracketDepth > 0) bracketDepth -= 1
    i += 1
  }

  return { removals, relativeImports }
}

function normalizePath(raw: string): string {
  const parts = raw.replace(/\\/g, '/').replace(/^\.\//, '').split('/')
  const stack: string[] = []
  for (const part of parts) {
    if (!part || part === '.') continue
    if (part === '..') {
      stack.pop()
    } else {
      stack.push(part)
    }
  }
  return stack.join('/')
}

function resolveRelativeImport(fromPath: string, specifier: string): string {
  const dirParts = normalizePath(fromPath).split('/').slice(0, -1)
  return normalizePath([...dirParts, specifier].join('/'))
}

function matchFileKey(candidate: string, fileMap: Map<string, string>): string | null {
  if (fileMap.has(candidate)) return candidate
  const withoutExt = candidate.replace(/\.(?:[cm]?[jt]s|jsd)$/, '')
  const variants = [
    withoutExt,
    `${withoutExt}.js`,
    `${withoutExt}.ts`,
    `${withoutExt}.mjs`,
    `${withoutExt}.mts`,
    `${withoutExt}.jsd`,
    `${withoutExt}/index.js`,
    `${withoutExt}/index.ts`,
  ]
  for (const variant of variants) {
    if (fileMap.has(variant)) return variant
  }
  return null
}

/** Extract relative module import specifiers from a JS/TS architecture file. */
export function extractRelativeImports(source: string): string[] {
  const normalized = source.replace(/\r\n?/g, '\n')
  return scanTopLevelModuleSyntax(normalized).relativeImports
}

/**
 * Strip JS/TS module boilerplate (`import`, `export`, `/// <reference />`, `// @ts-check`)
 * so a typed `.js`/`.ts` architecture file becomes pure Archfold `jsd` source.
 */
export function stripJsdModuleSyntax(source: string, options: StripJsdOptions = {}): string {
  const normalized = source.replace(/\r\n?/g, '\n')
  const { removals } = scanTopLevelModuleSyntax(normalized, options)
  if (removals.length === 0) {
    return normalized.replace(/\n{3,}/g, '\n\n').trim()
  }

  let result = ''
  let cursor = 0
  for (const span of removals) {
    if (span.start > cursor) {
      result += normalized.slice(cursor, span.start)
    }
    cursor = Math.max(cursor, span.end)
  }
  if (cursor < normalized.length) {
    result += normalized.slice(cursor)
  }

  return result.replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * Topologically compose multiple typed `.js` / `.ts` architecture files
 * into a single standalone Archfold `jsd` source string.
 *
 * Dependencies imported via relative paths (`import { user } from './user.js'`)
 * are ordered before their dependents so Archfold compiles the combined output cleanly.
 */
export function composeJsdSources(
  input: Record<string, string> | readonly JsdSourceFile[],
  options: ComposeJsdOptions = {},
): string {
  const includeHeaders = options.includeFileHeaders ?? true
  const entries: JsdSourceFile[] = Array.isArray(input)
    ? input.map((f) => ({ path: normalizePath(f.path), content: f.content }))
    : Object.entries(input).map(([path, content]) => ({
        path: normalizePath(path),
        content,
      }))

  const fileMap = new Map<string, string>()
  const orderIndex = new Map<string, number>()
  entries.forEach((entry, idx) => {
    fileMap.set(entry.path, entry.content)
    orderIndex.set(entry.path, idx)
  })

  // Build dependency graph (file -> dependencies that must appear first).
  const deps = new Map<string, string[]>()
  for (const entry of entries) {
    const list: string[] = []
    for (const spec of extractRelativeImports(entry.content)) {
      const target = resolveRelativeImport(entry.path, spec)
      const matched = matchFileKey(target, fileMap)
      if (matched && matched !== entry.path && !list.includes(matched)) {
        list.push(matched)
      }
    }
    deps.set(entry.path, list)
  }

  // Deterministic depth-first topological sort preserving input order on ties.
  const visited = new Set<string>()
  const visiting = new Set<string>()
  const sorted: string[] = []

  const visit = (path: string) => {
    if (visited.has(path) || visiting.has(path)) return
    visiting.add(path)
    const fileDeps = [...(deps.get(path) ?? [])].sort(
      (a, b) => (orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0),
    )
    for (const dep of fileDeps) {
      visit(dep)
    }
    visiting.delete(path)
    visited.add(path)
    sorted.push(path)
  }

  for (const entry of entries) {
    visit(entry.path)
  }

  const chunks: string[] = []
  for (const path of sorted) {
    const cleaned = stripJsdModuleSyntax(fileMap.get(path) ?? '', options)
    if (!cleaned) continue
    chunks.push(includeHeaders ? `// --- ${path} ---\n${cleaned}` : cleaned)
  }

  return chunks.join('\n\n')
}

/**
 * Wrap a pure Archfold `jsd` source string inside a Markdown ` ```jsd ` code fence,
 * optionally prefixed with a heading and summary paragraph.
 */
export function formatJsdMarkdown(
  jsdSource: string,
  options: FormatMarkdownOptions = {},
): string {
  const parts: string[] = []
  const title = options.title?.trim()
  const description = options.description?.trim()
  if (title) parts.push(`# ${title}`)
  if (description) parts.push(description)
  const cleanJsd = jsdSource.trim()
  parts.push(`\`\`\`jsd\n${cleanJsd}\n\`\`\``)
  return `${parts.join('\n\n')}\n`
}
