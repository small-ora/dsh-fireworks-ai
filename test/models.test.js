import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_CONTEXT_WINDOW,
  buildModelCatalog,
  buildProviderRoute,
  chooseDefaultModel,
  enabledModelIdsFromRow,
  hasProviderRoute,
  isChatModel,
  mergeProviderRoute,
  modelShortName,
  normalizeEnabledModelList,
  normalizeModelId,
  routeSummary,
  supportsReasoning,
} from '../src/models.js'

function raw(overrides) {
  return {
    id: 'accounts/fireworks/models/demo',
    kind: 'HF_BASE_MODEL',
    created: 100,
    supportsChat: true,
    supportsImageInput: false,
    supportsTools: true,
    contextLength: 131072,
    ...overrides,
  }
}

test('modelShortName and isChatModel filter non-chat rows', () => {
  assert.equal(modelShortName('accounts/fireworks/models/deepseek-v4p1-flash'), 'deepseek-v4p1-flash')
  assert.equal(isChatModel(raw({})), true)
  assert.equal(isChatModel(raw({ supportsChat: false })), false)
  assert.equal(isChatModel(raw({ kind: 'EMBEDDING_MODEL' })), false)
  assert.equal(isChatModel(raw({ id: 'accounts/fireworks/models/qwen3-embedding-8b' })), false)
  assert.equal(isChatModel(raw({ id: 'accounts/fireworks/models/qwen3-reranker-8b' })), false)
  assert.equal(isChatModel(null), false)
})

test('buildModelCatalog shapes rows and orders base models before routers', () => {
  const rows = buildModelCatalog([
    raw({ id: 'accounts/fireworks/routers/demo-spot', kind: 'HF_BASE_MODEL', created: 500 }),
    raw({ id: 'accounts/fireworks/models/demo', created: 100, supportsImageInput: true, contextLength: 1048576 }),
    raw({ id: 'auto', kind: 'ROUTER', created: 900 }),
    raw({ id: 'accounts/fireworks/models/qwen3-embedding-8b', kind: 'EMBEDDING_MODEL', supportsChat: false }),
    raw({ id: 'accounts/fireworks/models/other', created: 200, contextLength: null }),
  ])
  assert.deepEqual(rows.map((row) => row.id), [
    'accounts/fireworks/models/other',
    'accounts/fireworks/models/demo',
    'accounts/fireworks/routers/demo-spot',
    'auto',
  ])
  const demo = rows.find((row) => row.id === 'accounts/fireworks/models/demo')
  assert.deepEqual(demo.inputModalities, ['text', 'image'])
  assert.equal(demo.contextWindow, 1048576)
  assert.equal(rows.find((row) => row.id === 'accounts/fireworks/models/other').contextWindow, DEFAULT_CONTEXT_WINDOW)
  assert.equal(rows.find((row) => row.id === 'auto').router, true)
})

test('duplicate short names disambiguate routers', () => {
  const rows = buildModelCatalog([
    raw({ id: 'accounts/fireworks/models/demo' }),
    raw({ id: 'accounts/fireworks/routers/demo', kind: 'HF_BASE_MODEL' }),
  ])
  assert.deepEqual(rows.map((row) => row.name).sort(), ['demo', 'demo (router)'])
})

test('supportsReasoning recognizes known families and not unknown ones', () => {
  assert.equal(supportsReasoning('accounts/fireworks/models/deepseek-v4p1-flash-1214'), true)
  assert.equal(supportsReasoning('accounts/fireworks/models/glm-5p3'), true)
  assert.equal(supportsReasoning('accounts/fireworks/models/kimi-k3'), true)
  assert.equal(supportsReasoning('accounts/fireworks/models/minimax-m4'), true)
  assert.equal(supportsReasoning('auto'), true)
  assert.equal(supportsReasoning('accounts/fireworks/models/unknown-model'), false)
})

test('chooseDefaultModel preserves an existing Fireworks selection', () => {
  const models = buildModelCatalog([
    raw({ id: 'accounts/fireworks/models/a' }),
    raw({ id: 'accounts/fireworks/models/deepseek-v4p1-flash-1214' }),
  ])
  assert.equal(chooseDefaultModel(models, { currentSelection: { provider: 'fireworks', model: 'accounts/fireworks/models/a' } }), 'accounts/fireworks/models/a')
  assert.equal(chooseDefaultModel(models, { currentSelection: { provider: 'other', model: 'x' } }), 'accounts/fireworks/models/deepseek-v4p1-flash-1214')
  assert.equal(chooseDefaultModel(models, { preferredModel: 'accounts/fireworks/models/a' }), 'accounts/fireworks/models/a')
  assert.equal(chooseDefaultModel(models, { preferredModel: 'missing' }), 'accounts/fireworks/models/deepseek-v4p1-flash-1214')
  assert.equal(chooseDefaultModel([]), null)
})

test('buildProviderRoute emits a valid pi-ai route and reasoning map', () => {
  const models = buildModelCatalog([
    raw({ id: 'accounts/fireworks/models/deepseek-v4p1-flash-1214', supportsImageInput: true }),
    raw({ id: 'accounts/fireworks/models/plain-model' }),
  ])
  const { providerId, route } = buildProviderRoute(models, { apiKeyRef: 'FIREWORKS_API_KEY' })
  assert.equal(providerId, 'fireworks')
  assert.equal(route.api, 'openai-completions')
  assert.equal(route.baseURL, 'https://api.fireworks.ai/inference/v1')
  assert.equal(route.apiKeyEnv, 'FIREWORKS_API_KEY')
  assert.equal(route.reasoning, 'high')
  const deepseek = route.models.find((model) => model.id.endsWith('deepseek-v4p1-flash-1214'))
  assert.deepEqual(deepseek.reasoningEfforts, { off: null, low: 'low', medium: 'medium', high: 'high' })
  assert.deepEqual(deepseek.input, ['text', 'image'])
  const plain = route.models.find((model) => model.id.endsWith('plain-model'))
  assert.equal(plain.reasoningEfforts, undefined)

  const off = buildProviderRoute(models, { apiKeyRef: 'FIREWORKS_API_KEY', enableReasoning: false }).route
  assert.equal(off.reasoning, undefined)
  assert.equal(off.models.every((model) => model.reasoningEfforts === undefined), true)
})

test('buildProviderRoute rejects empty models and missing key reference', () => {
  assert.throws(() => buildProviderRoute([], { apiKeyRef: 'X' }), /At least one/)
  assert.throws(() => buildProviderRoute([{ id: 'x', name: 'x' }], { apiKeyRef: '' }), /credential reference/)
})

test('mergeProviderRoute preserves unrelated row fields and sets the route key', () => {
  const existing = {
    provider: 'fireworks',
    displayName: 'Old label',
    apiKeyEnv: 'OLD_KEY',
    models: [{ id: 'old' }],
    retryPolicy: { mode: 'normal' },
    customField: 'kept',
  }
  const merged = mergeProviderRoute(existing, 'fireworks', { displayName: 'Fireworks', apiKeyEnv: 'NEW_KEY', models: [{ id: 'new' }] })
  assert.equal(merged.provider, 'fireworks')
  assert.equal(merged.displayName, 'Fireworks')
  assert.equal(merged.apiKeyEnv, 'NEW_KEY')
  assert.deepEqual(merged.models, [{ id: 'new' }])
  assert.deepEqual(merged.retryPolicy, { mode: 'normal' })
  assert.equal(merged.customField, 'kept')
  assert.equal(existing.displayName, 'Old label')
  assert.equal(hasProviderRoute(merged, 'fireworks'), true)
  assert.equal(hasProviderRoute(merged, 'missing'), false)
})

test('mergeProviderRoute rejects malformed existing config or another route', () => {
  assert.throws(() => mergeProviderRoute([], 'fireworks', {}), /not a mapping/)
  assert.throws(() => mergeProviderRoute({ provider: 'other', models: [] }, 'fireworks', {}), /configured for route "other"/)
})

test('normalizeModelId and routeSummary are defensive', () => {
  assert.equal(normalizeModelId('  accounts/fireworks/models/a  '), 'accounts/fireworks/models/a')
  assert.equal(normalizeModelId(''), null)
  assert.equal(normalizeModelId('a\nb'), null)
  assert.equal(normalizeModelId(42), null)
  assert.equal(routeSummary({ provider: 'fireworks', displayName: 'Fireworks', apiKeyEnv: 'KEY', models: [{ id: 'a' }, { id: 'b' }], baseURL: 'x' }).modelCount, 2)
  assert.equal(routeSummary({}, 'fireworks'), null)
  assert.equal(routeSummary({ provider: 'other', models: [] }, 'fireworks'), null)
})

test('normalizeEnabledModelList validates and deduplicates the allowlist', () => {
  assert.deepEqual(normalizeEnabledModelList(['a', 'b', 'a']), ['a', 'b'])
  assert.equal(normalizeEnabledModelList([]), null)
  assert.equal(normalizeEnabledModelList(['']), null)
  assert.equal(normalizeEnabledModelList(['a', 1]), null)
  assert.equal(normalizeEnabledModelList('a'), null)
  assert.equal(normalizeEnabledModelList(Array.from({ length: 501 }, (_, index) => `m${index}`)), null)
})

test('enabledModelIdsFromRow prefers the explicit allowlist, then route models, then the catalog', () => {
  const catalog = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  assert.deepEqual(enabledModelIdsFromRow({ enabledModels: ['c', 'a'], models: [{ id: 'b' }] }, catalog), ['a', 'c'])
  assert.deepEqual(enabledModelIdsFromRow({ models: [{ id: 'b' }, { id: 'missing' }] }, catalog), ['b'])
  assert.deepEqual(enabledModelIdsFromRow({ enabledModels: ['missing'] }, catalog), ['a', 'b', 'c'])
  assert.deepEqual(enabledModelIdsFromRow(undefined, catalog), ['a', 'b', 'c'])
  assert.deepEqual(enabledModelIdsFromRow({ enabledModels: [] }, catalog), ['a', 'b', 'c'])
})

test('buildProviderRoute filters to enabled models and records the allowlist', () => {
  const models = buildModelCatalog([
    raw({ id: 'accounts/fireworks/models/a' }),
    raw({ id: 'accounts/fireworks/models/b' }),
  ])
  const { route } = buildProviderRoute(models, { apiKeyRef: 'KEY', enabledModelIds: ['accounts/fireworks/models/b'] })
  assert.deepEqual(route.models.map((model) => model.id), ['accounts/fireworks/models/b'])
  assert.deepEqual(route.enabledModels, ['accounts/fireworks/models/b'])
  assert.throws(() => buildProviderRoute(models, { apiKeyRef: 'KEY', enabledModelIds: ['missing'] }), /must remain enabled/)
  const all = buildProviderRoute(models, { apiKeyRef: 'KEY' }).route
  assert.equal(all.enabledModels, undefined)
})

test('mergeProviderRoute replaces or removes the allowlist with the route', () => {
  const existing = { provider: 'fireworks', enabledModels: ['old'], models: [{ id: 'old' }] }
  const replaced = mergeProviderRoute(existing, 'fireworks', { models: [{ id: 'new' }], enabledModels: ['new'] })
  assert.deepEqual(replaced.enabledModels, ['new'])
  const removed = mergeProviderRoute(existing, 'fireworks', { models: [{ id: 'new' }] })
  assert.equal('enabledModels' in removed, false)
  assert.deepEqual(existing.enabledModels, ['old'])
})
