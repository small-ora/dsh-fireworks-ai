#!/usr/bin/env node
/**
 * Static package checks that do not need a DSH installation.
 * Run with `npm run check` (part of `npm run verify`).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fireworksDescriptors } from '../src/descriptors.js'
import { buildModelCatalog, buildProviderRoute, mergeProviderRoute } from '../src/models.js'
import { buildUsageView, utcMonthRange } from '../src/usage.js'
import { readConfig } from '../src/config.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const failures = []
const passes = []

function check(name, condition, detail = '') {
  if (condition) passes.push(name)
  else failures.push(detail.length > 0 ? `${name}: ${detail}` : name)
}

function read(relative) {
  return readFileSync(join(root, relative), 'utf8')
}

function json(relative) {
  return JSON.parse(read(relative))
}

const pkg = json('package.json')

check('package name', pkg.name === 'dsh-fireworks-ai', String(pkg.name))
check('package version', typeof pkg.version === 'string' && /^\d+\.\d+\.\d+/.test(pkg.version), String(pkg.version))
check('package license', pkg.license === 'MIT', String(pkg.license))
check('package type', pkg.type === 'module', String(pkg.type))
check('DSH engine', typeof pkg.engines?.dsh === 'string' && pkg.engines.dsh.includes('0.3.0-rc.5'), String(pkg.engines?.dsh))
check('Node engine', typeof pkg.engines?.node === 'string' && pkg.engines.node.includes('24.22.3'), String(pkg.engines?.node))
check('bundle patch declared', pkg.dsh?.bundle?.patch === './cordis.patch.yml')
check('client platform', pkg.dsh?.client?.platform === 'web')
check('client inject list', Array.isArray(pkg.dsh?.client?.inject) && pkg.dsh.client.inject.length >= 3)

for (const key of ['.', './client', './locale/*.json', './icon', './package.json']) {
  check(`export ${key}`, pkg.exports?.[key] !== undefined, 'missing export')
}
check('export . points at index.js', pkg.exports?.['.'] === './index.js')
check('export ./client points at client.js', pkg.exports?.['./client'] === './client.js')
check('export ./icon points at icon.svg', pkg.exports?.['./icon'] === './icon.svg')
for (const relative of ['index.js', 'client.js', 'cordis.patch.yml', 'locale/en.json', 'locale/zh.json', 'icon.svg', 'README.md', 'README.zh.md', 'LICENSE']) {
  check(`file ${relative}`, existsSync(join(root, relative)))
}

for (const locale of ['en', 'zh']) {
  const data = json(`locale/${locale}.json`)
  check(`locale ${locale} title`, typeof data.meta?.title === 'string' && data.meta.title.length > 0)
  check(`locale ${locale} description`, typeof data.meta?.description === 'string' && data.meta.description.length > 0)
  check(`locale ${locale} no raw HTML`, !/[<>]/.test(`${data.meta?.title ?? ''}${data.meta?.description ?? ''}`))
}

const icon = read('icon.svg')
const iconSize = statSync(join(root, 'icon.svg')).size
check('icon size', iconSize > 0 && iconSize <= 256 * 1024, `${iconSize} bytes`)
check('icon SVG root', /^<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(icon.trim()))
check('icon no script/foreignObject', !/<script\b|<foreignObject\b|onload=|onclick=/i.test(icon))
check('icon viewBox', /viewBox="0 0 36 36"/.test(icon))

const patch = read('cordis.patch.yml')
check('patch inserts plugin', /id:\s*dsh-fireworks-ai\b/.test(patch))
check('patch inserts provider row', /id:\s*fireworks-llm\b/.test(patch) && patch.includes("@deepseek-ai/dsh-llm-pi-ai/provider"))
check('patch uses provider key', /provider:\s*fireworks\b/.test(patch))
check('patch has initial model', /accounts\/fireworks\/models\/deepseek-v4p1-flash-1214/.test(patch))
check('patch has no key literal', !/fw_[A-Za-z0-9_-]{20,}/.test(patch))

const jsFiles = ['index.js', 'client.js', 'src/api.js', 'src/config.js', 'src/controller.js', 'src/descriptors.js', 'src/models.js', 'src/remotes.js', 'src/service.js', 'src/usage.js']
for (const relative of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', join(root, relative)], { stdio: 'pipe' })
    passes.push(`syntax ${relative}`)
  } catch (error) {
    failures.push(`syntax ${relative}: ${String(error.stderr ?? error.message).trim()}`)
  }
}

const client = read('client.js')
const enBlock = client.slice(client.indexOf('    const en = {'), client.indexOf('    const zh = {'))
const zhBlock = client.slice(client.indexOf('    const zh = {'), client.indexOf('    const CSS = `'))
const keys = (block) => new Set([...block.matchAll(/^\s{6}([A-Za-z0-9_]+):/gm)].map((match) => match[1]))
const enKeys = keys(enBlock)
const zhKeys = keys(zhBlock)
check('client locale dictionaries non-empty', enKeys.size > 50 && zhKeys.size > 50, `${enKeys.size}/${zhKeys.size}`)
check('client locale key parity', enKeys.size === zhKeys.size && [...enKeys].every((key) => zhKeys.has(key)), `missing: ${[...enKeys].filter((key) => !zhKeys.has(key)).join(',')}`)
check('client no innerHTML', !/dangerouslySetInnerHTML|\.innerHTML\s*=/.test(client))
check('client no eval', !/\beval\s*\(|new Function\s*\(/.test(client))
check('client uses settings section', client.includes("ctx.slots.inject('settings.section'"))
check('client uses usage pill slot', client.includes("conversation.input.right"))
check('client uses clickable limits popover', client.includes("aria-haspopup") && client.includes("role: 'dialog'"))

const descriptors = fireworksDescriptors
check('descriptor count', descriptors.length === 6, String(descriptors.length))
check('descriptor ids unique', new Set(descriptors.map((row) => row.id)).size === descriptors.length)
check('descriptor namespace', descriptors.every((row) => row.namespace === 'fireworks' && row.service === 'fireworks'))

const config = readConfig({})
check('config default provider row', config.llmEntryId === 'fireworks-llm', config.llmEntryId)
check('config default credential ref', config.apiKeyRef === 'FIREWORKS_API_KEY', config.apiKeyRef)

const models = buildModelCatalog([
  { id: 'accounts/fireworks/models/deepseek-v4p1-flash-1214', kind: 'HF_BASE_MODEL', supportsChat: true, supportsImageInput: true, supportsTools: true, contextLength: 1048576 },
  { id: 'accounts/fireworks/models/qwen3-embedding-8b', kind: 'EMBEDDING_MODEL', supportsChat: true },
])
check('catalog filters embedding', models.length === 1 && models[0].id.endsWith('deepseek-v4p1-flash-1214'))
const { route } = buildProviderRoute(models, { apiKeyRef: 'FIREWORKS_API_KEY' })
const row = mergeProviderRoute({ provider: 'fireworks', models: [{ id: 'old' }], retryPolicy: { mode: 'normal' } }, 'fireworks', route)
check('route row provider key', row.provider === 'fireworks')
check('route row preserves retryPolicy', row.retryPolicy?.mode === 'normal')
check('route row has models', Array.isArray(row.models) && row.models.length === 1)

const usage = buildUsageView({
  account: { id: 'acct', state: 'READY', suspendState: 'UNSUSPENDED' },
  quotas: [{ name: 'accounts/acct/quotas/monthly-spend-usd', shortName: 'monthly-spend-usd', value: 100, maxValue: 100, usage: 1 }],
  period: utcMonthRange(new Date('2026-12-27T00:00:00Z')),
  summary: { lineItems: [] },
  billingUsage: { serverlessCosts: [] },
})
check('usage view has spend', usage.spend?.limit === 100 && usage.spend?.used === 1)

const secretPattern = /\bfw_[A-Za-z0-9_-]{20,}\b/g
const scanFiles = ['README.md', 'README.zh.md', 'cordis.patch.yml', 'index.js', 'client.js', 'icon.svg', 'locale/en.json', 'locale/zh.json', ...jsFiles.filter((file) => file.startsWith('src/'))]
for (const relative of scanFiles) {
  const matches = read(relative).match(secretPattern)
  check(`no secret-shaped token in ${relative}`, matches === null, matches === null ? '' : 'found a long fw_ token')
}

check('README documents credentials', /credential/i.test(read('README.md')))
check('README documents single-account scope', /single account/i.test(read('README.md')))
check('LICENSE MIT', /MIT License/.test(read('LICENSE')))

for (const pass of passes) console.log(`ok   ${pass}`)
for (const failure of failures) console.error(`FAIL ${failure}`)
console.log(`\n${passes.length} checks passed, ${failures.length} failed`)
if (failures.length > 0) process.exit(1)
