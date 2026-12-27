import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const context = { window: { __ModuleLoader__: { load(entry) { context.loaded = entry } } } }
vm.runInNewContext(source, context, { filename: 'client.js' })

test('client registers one Module Loader factory for the package', () => {
  assert.equal(context.loaded?.id, 'dsh-fireworks-ai')
  assert.equal(typeof context.loaded?.factory, 'function')
})

test('the exact pill visibility function used by the browser implements auto, always, and off', () => {
  assert.equal(typeof context.usagePillVisible, 'function')
  const visible = context.usagePillVisible
  assert.equal(visible({ connected: true, providerId: 'fireworks', currentProvider: 'fireworks' }), true)
  assert.equal(visible({ connected: true, providerId: 'fireworks', currentProvider: 'fireworks-my' }), true)
  assert.equal(visible({ connected: true, providerId: 'fireworks', currentProvider: 'other' }), false)
  assert.equal(visible({ mode: 'always', connected: true, providerId: 'fireworks', currentProvider: 'other' }), true)
  assert.equal(visible({ mode: 'off', connected: true, providerId: 'fireworks', currentProvider: 'fireworks' }), false)
  assert.equal(visible({ mode: 'always', connected: false, providerId: 'fireworks', currentProvider: 'fireworks' }), false)
})
