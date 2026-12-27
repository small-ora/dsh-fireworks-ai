import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

test('package check passes (manifest, locale, icon, syntax, secret-shape scan)', () => {
  const output = execFileSync(process.execPath, ['scripts/check-package.mjs'], { cwd: root, encoding: 'utf8' })
  assert.match(output, /0 failed/)
  assert.match(output, /checks passed/)
})

test('packed files include runtime, locale, icon, docs, and legal files', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  for (const entry of ['index.js', 'src', 'client.js', 'cordis.patch.yml', 'locale/*.json', 'icon.svg', 'docs', 'README.md', 'README.zh.md', 'LICENSE']) {
    assert.ok(pkg.files.includes(entry), `files is missing ${entry}`)
  }
  assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh?.client?.platform, 'web')
  assert.match(pkg.engines?.dsh ?? '', /0\.3\.0-rc\.5/)
})
