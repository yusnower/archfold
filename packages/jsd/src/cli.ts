#!/usr/bin/env node
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { composeJsdSources, formatJsdMarkdown, stripJsdModuleSyntax } from './compose.js'
import type { JsdSourceFile } from './types.js'

const SUPPORTED_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.ts', '.mts', '.cts', '.jsd'])

const HELP_TEXT = `archfold-jsd — Export typed JS/TS architecture files to pure Archfold jsd or Markdown

Usage:
  archfold-jsd emit <file> [options]
  archfold-jsd compose <file-or-dir...> [options]

Commands:
  emit       Strip JS/TS module syntax from a single architecture file into pure jsd
  compose    Topologically merge multiple JS/TS architecture files or directories into one jsd

Options:
  -o, --out <file>       Write output to a file instead of stdout
  -m, --markdown         Wrap emitted jsd in a Markdown \`\`\`jsd\`\`\` code block
  -t, --title <text>     Markdown # title (implies --markdown)
  --no-headers           Omit \`// --- <path> ---\` comments when composing multiple files
  --keep-ts-check        Preserve \`// @ts-check\` directives in output
  -h, --help             Show this help message
`

interface ParsedArgs {
  command: string | null
  inputs: string[]
  outFile: string | null
  markdown: boolean
  title: string | undefined
  includeFileHeaders: boolean
  stripTsCheck: boolean
  help: boolean
}

function parseArgs(argv: string[]): ParsedArgs {
  const parsed: ParsedArgs = {
    command: null,
    inputs: [],
    outFile: null,
    markdown: false,
    title: undefined,
    includeFileHeaders: true,
    stripTsCheck: true,
    help: false,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') {
      parsed.help = true
      continue
    }
    if (arg === '-m' || arg === '--markdown') {
      parsed.markdown = true
      continue
    }
    if (arg === '--no-headers') {
      parsed.includeFileHeaders = false
      continue
    }
    if (arg === '--keep-ts-check') {
      parsed.stripTsCheck = false
      continue
    }
    if (arg === '-o' || arg === '--out') {
      const value = argv[i + 1]
      if (!value) throw new Error(`Missing value for ${arg}`)
      parsed.outFile = value
      i += 1
      continue
    }
    if (arg === '-t' || arg === '--title') {
      const value = argv[i + 1]
      if (!value) throw new Error(`Missing value for ${arg}`)
      parsed.title = value
      parsed.markdown = true
      i += 1
      continue
    }
    if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`)
    }
    if (!parsed.command) {
      parsed.command = arg
    } else {
      parsed.inputs.push(arg)
    }
  }

  return parsed
}

function collectFiles(target: string, baseDir: string, out: JsdSourceFile[]): void {
  const fullPath = path.resolve(target)
  const stats = statSync(fullPath)
  if (stats.isDirectory()) {
    const entries = readdirSync(fullPath).sort()
    for (const entry of entries) {
      if (entry === 'node_modules' || entry === 'dist' || entry.startsWith('.')) continue
      collectFiles(path.join(fullPath, entry), baseDir, out)
    }
    return
  }
  const ext = path.extname(fullPath)
  if (!SUPPORTED_EXTENSIONS.has(ext) || fullPath.endsWith('.d.ts')) return
  const relPath = path.relative(baseDir, fullPath).split(path.sep).join('/')
  out.push({
    path: relPath,
    content: readFileSync(fullPath, 'utf8'),
  })
}

function main(): void {
  let args: ParsedArgs
  try {
    args = parseArgs(process.argv.slice(2))
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error(`Error: ${msg}\n`)
    console.error(HELP_TEXT)
    process.exit(1)
  }

  if (args.help || !args.command) {
    process.stdout.write(HELP_TEXT)
    return
  }

  let jsdOutput = ''

  if (args.command === 'emit') {
    if (args.inputs.length !== 1) {
      console.error('Error: `emit` requires exactly one input file path.')
      process.exit(1)
    }
    const raw = readFileSync(path.resolve(args.inputs[0]), 'utf8')
    jsdOutput = stripJsdModuleSyntax(raw, { stripTsCheck: args.stripTsCheck })
  } else if (args.command === 'compose') {
    if (args.inputs.length === 0) {
      console.error('Error: `compose` requires at least one file or directory path.')
      process.exit(1)
    }
    const baseDir =
      args.inputs.length === 1 && statSync(path.resolve(args.inputs[0])).isDirectory()
        ? path.resolve(args.inputs[0])
        : process.cwd()
    const files: JsdSourceFile[] = []
    for (const input of args.inputs) {
      collectFiles(input, baseDir, files)
    }
    if (files.length === 0) {
      console.error('Error: no JS/TS/JSD architecture files found.')
      process.exit(1)
    }
    jsdOutput = composeJsdSources(files, {
      includeFileHeaders: args.includeFileHeaders,
      stripTsCheck: args.stripTsCheck,
    })
  } else {
    console.error(`Error: unknown command "${args.command}". Use "emit" or "compose".`)
    process.exit(1)
  }

  const finalText = args.markdown
    ? formatJsdMarkdown(jsdOutput, { title: args.title })
    : `${jsdOutput}\n`

  if (args.outFile) {
    const outPath = path.resolve(args.outFile)
    mkdirSync(path.dirname(outPath), { recursive: true })
    writeFileSync(outPath, finalText, 'utf8')
  } else {
    process.stdout.write(finalText)
  }
}

main()
