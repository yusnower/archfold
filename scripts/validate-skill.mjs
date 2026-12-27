#!/usr/bin/env node
// Archfold Skill 结构与内容校验（零依赖，Node.js 22+）。
// 运行：node scripts/validate-skill.mjs
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const skillDir = path.join(root, 'skills', 'archfold-doc')
const errors = []
const fail = (message) => errors.push(message)

function rel(file) {
  return path.relative(root, file).split(path.sep).join('/')
}

function parseFrontmatter(source, file) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(source)
  if (!match) {
    fail(`${rel(file)} 缺少 YAML frontmatter`)
    return null
  }
  const fields = {}
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue
    const pair = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line)
    if (!pair) continue // 忽略 metadata 下的缩进子项
    fields[pair[1]] = pair[2].replace(/^["']|["']$/g, '').trim()
  }
  return { fields, body: match[2] }
}

function checkRelativeLinks(source, file, baseDir) {
  for (const match of source.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const target = match[1]
    if (!target || /^(https?:|mailto:|#)/.test(target)) continue
    const clean = target.split('#')[0]
    if (!clean) continue
    if (!existsSync(path.resolve(baseDir, clean))) {
      fail(`${rel(file)} 引用不存在的文件: ${target}`)
    }
  }
}

function checkFences(source, file) {
  const lines = source.split(/\r?\n/)
  let open = null
  let jsdBlocks = 0
  for (let i = 0; i < lines.length; i += 1) {
    const match = /^\s*(```+|~~~+)\s*([^\s`]*)\s*$/.exec(lines[i])
    if (!match) continue
    if (!open) {
      open = { marker: match[1], lang: match[2], line: i + 1 }
      if (open.lang === 'jsd') jsdBlocks += 1
    } else if (match[1][0] === open.marker[0] && match[1].length >= open.marker.length && !match[2]) {
      open = null
    }
  }
  if (open) fail(`${rel(file)} 第 ${open.line} 行代码围栏未闭合`)
  return jsdBlocks
}

// 1. 必需文件
for (const file of [
  'SKILL.md',
  'references/jsd-spec.md',
  'references/patterns.md',
]) {
  if (!existsSync(path.join(skillDir, file))) fail(`缺少 skills/archfold-doc/${file}`)
}

// 2. frontmatter 与目录名
const skillFile = path.join(skillDir, 'SKILL.md')
if (existsSync(skillFile)) {
  const source = readFileSync(skillFile, 'utf8')
  const parsed = parseFrontmatter(source, skillFile)
  if (parsed) {
    const { fields, body } = parsed
    if (fields.name !== path.basename(skillDir)) {
      fail(`SKILL.md name 必须与目录名一致: 期望 ${path.basename(skillDir)}，得到 ${fields.name ?? '(空)'}`)
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fields.name ?? '') || fields.name.length > 64) {
      fail('SKILL.md name 须为小写字母/数字/连字符，且不超过 64 字符')
    }
    const description = fields.description ?? ''
    if (description.length < 30 || description.length > 1024) {
      fail(`SKILL.md description 长度需在 30–1024 字符之间（当前 ${description.length}）`)
    }
    if (fields.license && fields.license !== 'MIT') fail('SKILL.md license 与仓库 MIT 不一致')
    checkRelativeLinks(body, skillFile, skillDir)
    checkFences(body, skillFile)
  }
}

// 3. 参考文件链接、围栏与相对引用
for (const file of ['references/jsd-spec.md', 'references/patterns.md']) {
  const full = path.join(skillDir, file)
  if (!existsSync(full)) continue
  const source = readFileSync(full, 'utf8')
  checkRelativeLinks(source, full, path.dirname(full))
  checkFences(source, full)
}

// 4. 指定 Markdown 中的 ```jsd 块必须非空且包含至少一张 card(...)
for (const file of ['skills/archfold-doc/references/patterns.md', 'skills/archfold-doc/SKILL.md', 'README.md']) {
  const full = path.join(root, file)
  if (!existsSync(full)) continue
  const source = readFileSync(full, 'utf8')
  for (const match of source.matchAll(/^```jsd\r?\n([\s\S]*?)^```\s*$/gm)) {
    const code = match[1]
    if (!code.trim()) fail(`${file} 含空的 jsd 代码块`)
    if (!/\bcard(?:\.preset)?\s*\(/.test(code)) fail(`${file} 的 jsd 代码块至少需要声明一张卡片`)
  }
}

// 5. 根示例与仓库必需文件
for (const file of ['README.md', 'LICENSE', 'types/archfold-jsd.d.ts']) {
  const full = path.join(root, file)
  if (!existsSync(full) || !statSync(full).isFile()) fail(`缺少 ${file}`)
}
const examplesDir = path.join(root, 'examples')
const exampleFiles = existsSync(examplesDir)
  ? readdirSync(examplesDir).filter((name) => name.endsWith('.md'))
  : []
if (exampleFiles.length < 3) fail('examples/ 至少需要 3 篇 Markdown 示例')
for (const name of exampleFiles) {
  const source = readFileSync(path.join(examplesDir, name), 'utf8')
  if (!/^```jsd\r?\n[\s\S]*?^```\s*$/m.test(source)) fail(`examples/${name} 缺少 jsd 代码块`)
}

if (errors.length > 0) {
  console.error(`Skill 校验失败（${errors.length} 项）：`)
  for (const message of errors) console.error(`- ${message}`)
  process.exit(1)
}
console.log('Skill 校验通过：SKILL.md、references、examples 结构与链接有效。')
