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


test('popoverPlacement opens above, flips below, and clamps to narrow viewports', () => {
  const place = context.popoverPlacement
  assert.equal(typeof place, 'function')
  const above = place({ left: 500, top: 1000, bottom: 1030, width: 120, height: 30 }, { width: 1440, height: 1100 })
  assert.equal(above.left, 390)
  assert.equal(above.bottom, 108)
  assert.equal(above.width, 340)
  assert.equal(above.maxHeight, 520)
  const below = place({ left: 100, top: 200, bottom: 230, width: 80, height: 30 }, { width: 600, height: 600 })
  assert.equal(below.left, 12)
  assert.equal(below.top, 238)
  assert.equal(below.width, 340)
  assert.equal(below.maxHeight, 358)
  const narrow = place({ left: 100, top: 100, bottom: 130, width: 80, height: 30 }, { width: 300, height: 400 })
  assert.equal(narrow.left, 12)
  assert.equal(narrow.width, 276)
  assert.equal(narrow.top, 138)
  assert.equal(narrow.maxHeight, 258)
  const short = place({ left: 100, top: 100, bottom: 130, width: 80, height: 30 }, { width: 300, height: 200 })
  assert.equal(short.bottom, 108)
  assert.equal(short.maxHeight, 88)
})

test('popover wiring keeps trigger semantics and dismiss paths', () => {
  assert.match(source, /'aria-haspopup': 'dialog'/)
  assert.match(source, /'aria-expanded': open/)
  assert.match(source, /'aria-label': pillAriaLabel/)
  assert.match(source, /addEventListener\('pointerdown'/)
  assert.match(source, /event\.key !== 'Escape'/)
  assert.match(source, /onKeyDown: onPanelKeyDown/)
  assert.match(source, /role: 'dialog'/)
  assert.doesNotMatch(source, /fw-strip|UsageStrip|conversation\.composer\.dock/)
})
