import test from 'node:test'
import assert from 'node:assert/strict'
import { readConfig } from '../src/config.js'
import { FireworksController, FireworksPluginError } from '../src/controller.js'
import { FireworksApiError } from '../src/api.js'

const KEY = 'fw_test_abcdefghijklmnopqrstuvwxyz123456'
const NOW = new Date('2026-12-27T09:00:00.000Z')

const RAW_MODELS = [
  { id: 'accounts/fireworks/routers/demo-spot', kind: 'HF_BASE_MODEL', created: 500, supports_chat: true, supports_image_input: false, supports_tools: true, context_length: 1048576 },
  { id: 'accounts/fireworks/models/demo', kind: 'HF_BASE_MODEL', created: 100, supports_chat: true, supports_image_input: true, supports_tools: true, context_length: 1048576 },
  { id: 'accounts/fireworks/models/deepseek-v4p1-flash-1214', kind: 'HF_BASE_MODEL', created: 200, supports_chat: true, supports_image_input: true, supports_tools: true, context_length: 1048576 },
  { id: 'accounts/fireworks/models/qwen3-embedding-8b', kind: 'EMBEDDING_MODEL', supports_chat: true, context_length: 40960 },
]

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function makeFetch(options = {}) {
  const calls = []
  const impl = async (url) => {
    const parsed = new URL(String(url))
    calls.push(parsed)
    if (parsed.pathname === '/verifyApiKey') {
      if (options.identityStatus) return jsonResponse({ error: 'nope' }, options.identityStatus)
      return new Response('', {
        status: 200,
        headers: {
          'x-fireworks-account-id': 'acct',
          'x-fireworks-developer-email': 'test@example.com',
          'x-fireworks-api-key-id': 'key_test',
        },
      })
    }
    if (parsed.pathname.endsWith('/nexusPlans')) {
      if (options.planStatus) return jsonResponse({ error: 'nope' }, options.planStatus)
      return jsonResponse({
        nexusPlans: options.plans ?? [{
          name: 'accounts/acct/nexusPlans/p1',
          tier: 'PRO',
          level: 'STANDARD',
          state: 'ACTIVE',
          currentPeriodStartTime: '2026-12-27T00:00:00Z',
          currentPeriodEndTime: '2027-01-27T00:00:00Z',
          overageEnabled: true,
          allowModelChoice: true,
        }],
      })
    }
    if (parsed.pathname.endsWith('/users')) {
      if (options.usersStatus) return jsonResponse({ error: 'nope' }, options.usersStatus)
      const accountId = parsed.pathname.split('/')[3]
      return jsonResponse({ users: [{ name: `accounts/${accountId}/users/${accountId}`, email: 'test@example.com' }] })
    }
    if (parsed.pathname.endsWith('/nexusPlanUsage')) {
      if (options.planUsageStatus) return jsonResponse({ error: 'nope' }, options.planUsageStatus)
      return jsonResponse(options.planUsage ?? {
        monthly: { usedPercent: 2.9, startTime: '2026-12-27T00:00:00Z', endTime: '2027-01-27T00:00:00Z' },
        rollingWindow: { usedPercent: 14.5, startTime: '2026-12-27T08:32:16Z', endTime: '2026-12-27T13:32:16Z' },
        overageStatus: 'OVERAGE_STATUS_ACTIVE',
      })
    }
    if (parsed.pathname === '/v1/accounts') {
      if (options.accountsStatus) return jsonResponse({ error: 'nope' }, options.accountsStatus)
      return jsonResponse({ accounts: options.accounts ?? [{ name: 'accounts/acct', displayName: 'Test', state: 'READY', suspendState: 'UNSUSPENDED', ratelimitTier: 1 }] })
    }
    if (parsed.pathname === '/inference/v1/models') {
      if (options.modelsStatus) return jsonResponse({ error: 'nope' }, options.modelsStatus)
      return jsonResponse({ data: options.models ?? RAW_MODELS })
    }
    if (parsed.pathname.endsWith('/quotas')) {
      if (options.quotasStatus) return jsonResponse({ error: 'nope' }, options.quotasStatus)
      return jsonResponse({
        quotas: options.quotas ?? [
          { name: 'accounts/acct/quotas/monthly-spend-usd', value: '100', maxValue: '100', usage: 12.5 },
          { name: 'accounts/acct/quotas/serverless-inference-rpm', value: '1200', maxValue: '1200', usage: 30 },
        ],
      })
    }
    if (parsed.pathname.endsWith('/billing/summary')) {
      if (options.summaryStatus) return jsonResponse({ error: 'nope' }, options.summaryStatus)
      return jsonResponse({ lineItems: options.lineItems ?? [{ series: 'SERVERLESS', totalCost: { currencyCode: 'USD', units: '12', nanos: 400_000_000 } }], usageBuckets: [] })
    }
    if (parsed.pathname.endsWith('/billingUsage')) {
      if (options.usageStatus) return jsonResponse({ error: 'nope' }, options.usageStatus)
      return jsonResponse({ serverlessCosts: options.serverlessCosts ?? [{ promptTokens: '1000', completionTokens: '250', group: { model_name: 'models/demo' } }] })
    }
    return jsonResponse({ error: 'unexpected' }, 500)
  }
  impl.calls = calls
  return impl
}

function makeWorld(overrides = {}) {
  const refs = new Map()
  if (overrides.key !== null) refs.set('FIREWORKS_API_KEY', overrides.key ?? KEY)
  const credentials = {
    setCalls: [],
    async describe(ref) { return { configured: refs.has(ref), source: refs.has(ref) ? 'store' : 'none', writable: true } },
    async resolve(ref) { return refs.has(ref) ? { value: refs.get(ref), source: 'store' } : undefined },
    async set(ref, value) { this.setCalls.push([ref, value]); refs.set(ref, value) },
  }
  const entry = {
    options: {
      id: 'fireworks-llm',
      name: '@deepseek-ai/dsh-llm-pi-ai/provider',
      config: {
        provider: 'fireworks',
        displayName: 'Fireworks',
        apiKeyEnv: 'FIREWORKS_API_KEY',
        api: 'openai-completions',
        baseURL: 'https://api.fireworks.ai/inference/v1',
        models: [{ id: 'old' }],
        retryPolicy: { mode: 'normal' },
      },
    },
  }
  const entries = overrides.entries ?? [entry]
  const editor = {
    edits: 0,
    entries() { return entries },
    async edit(target, change) {
      this.edits += 1
      target.options.config = change(structuredClone(target.options.config ?? {}))
    },
  }
  const defaultModel = {
    selection: 'defaultModel' in overrides ? overrides.defaultModel : { provider: 'fireworks-my', model: 'old-model', reasoningEffort: 'high' },
    saves: [],
    currentSelection() { return this.selection },
    async saveSelection(next) { this.saves.push(next); this.selection = next },
  }
  const ctx = {
    get(name) {
      if (name === 'credentials') return overrides.credentials ?? credentials
      if (name === 'configEditor') return overrides.editor ?? editor
      if (name === 'agentDefaultModel') return overrides.defaultModelService ?? defaultModel
      return undefined
    },
  }
  const config = readConfig(overrides.config ?? { apiKeyRef: 'FIREWORKS_API_KEY' })
  const fetchImpl = overrides.fetchImpl ?? makeFetch(overrides.fetch ?? {})
  const controller = new FireworksController({ ctx, config, fetchImpl, origin: 'https://api.fireworks.ai', now: () => NOW, ...(overrides.controller ?? {}) })
  return { controller, credentials, editor, entry, defaultModel, ctx, fetchImpl, refs }
}

test('readConfig defaults and validation', () => {
  assert.deepEqual(readConfig({}), {
    apiKeyRef: 'FIREWORKS_API_KEY', llmEntryId: 'fireworks-llm', providerId: 'fireworks',
    displayName: 'Fireworks', enableReasoning: true, usageDisplay: 'auto', timeoutMs: 15000,
  })
  assert.equal(readConfig({ apiKeyRef: 'FIREWORKS_MY_API_KEY', usageDisplay: 'off', enableReasoning: false }).apiKeyRef, 'FIREWORKS_MY_API_KEY')
  assert.throws(() => readConfig({ apiKeyRef: 'not a ref' }), /apiKeyRef/)
  assert.throws(() => readConfig({ usageDisplay: 'sometimes' }), /usageDisplay/)
  assert.throws(() => readConfig({ timeoutMs: 100 }), /timeoutMs/)
  assert.throws(() => readConfig({ enableReasoning: 'yes' }), /enableReasoning/)
})

test('status reports an unconnected profile without exposing a key', async () => {
  const { controller } = makeWorld({ key: null })
  const status = await controller.status()
  assert.equal(status.connected, false)
  assert.equal(status.apiKeyConfigured, false)
  assert.equal(status.apiKeyRef, 'FIREWORKS_API_KEY')
  assert.equal(status.routeConfigured, true)
  assert.equal(status.route.modelCount, 1)
  assert.equal(status.routeError, null)
  assert.equal(JSON.stringify(status).includes(KEY), false)
})

test('connect rejects an invalid key without saving it', async () => {
  const { controller, credentials } = makeWorld({ key: null, fetch: { accountsStatus: 401 } })
  await assert.rejects(() => controller.connect({ apiKey: KEY }), (error) => {
    assert.ok(error instanceof FireworksApiError)
    assert.equal(error.code, 'auth-failed')
    assert.equal(error.message.includes(KEY), false)
    return true
  })
  assert.equal(credentials.setCalls.length, 0)
  assert.equal((await controller.status()).connected, false)
})

test('connect saves the key, merges the route, preserves other routes, and recommends a model', async () => {
  const { controller, credentials, entry, defaultModel } = makeWorld()
  const result = await controller.connect({ apiKey: KEY })
  assert.equal(result.modelCount, 3)
  assert.equal(result.recommendedModel, 'accounts/fireworks/models/deepseek-v4p1-flash-1214')
  assert.equal(result.defaultSaved, false)
  assert.equal(defaultModel.saves.length, 0)
  assert.deepEqual(credentials.setCalls, [['FIREWORKS_API_KEY', KEY]])

  const row = entry.options.config
  assert.equal(row.provider, 'fireworks')
  assert.equal(row.apiKeyEnv, 'FIREWORKS_API_KEY')
  assert.equal(row.api, 'openai-completions')
  assert.equal(row.baseURL, 'https://api.fireworks.ai/inference/v1')
  assert.equal(row.reasoning, 'high')
  assert.equal(row.models.length, 3)
  assert.deepEqual(row.enabledModels, row.models.map((model) => model.id))
  assert.equal(row.models.some((model) => model.id.includes('embedding')), false)
  const deepseek = row.models.find((model) => model.id.endsWith('deepseek-v4p1-flash-1214'))
  assert.deepEqual(deepseek.reasoningEfforts, { off: null, low: 'low', medium: 'medium', high: 'high' })
  assert.deepEqual(deepseek.input, ['text', 'image'])
  assert.equal(row.retryPolicy.mode, 'normal')
  assert.equal(result.status.connected, true)
  assert.equal(result.status.routeConfigured, true)
  assert.equal(result.status.route.modelCount, 3)
  assert.equal(result.status.routeError, null)
})

test('connect saves the default when the current default is absent or already Fireworks', async () => {
  const empty = makeWorld({ defaultModel: null })
  const first = await empty.controller.connect({ apiKey: KEY })
  assert.equal(first.defaultSaved, true)
  assert.deepEqual(empty.defaultModel.saves, [{ provider: 'fireworks', model: 'accounts/fireworks/models/deepseek-v4p1-flash-1214', reasoningEffort: 'high' }])

  const ours = makeWorld({ defaultModel: { provider: 'fireworks', model: 'accounts/fireworks/models/demo' } })
  const second = await ours.controller.connect({ apiKey: KEY })
  assert.equal(second.defaultSaved, true)
  assert.equal(ours.defaultModel.selection.model, 'accounts/fireworks/models/demo')
})

test('connect with no key reports not-connected', async () => {
  const { controller } = makeWorld({ key: null })
  await assert.rejects(() => controller.connect({}), (error) => error instanceof FireworksPluginError && error.code === 'fireworks/not-connected')
})

test('connect selects an account and usage reads that same account', async () => {
  const accounts = [
    { name: 'accounts/one', displayName: 'One', state: 'READY', suspendState: 'UNSUSPENDED', ratelimitTier: 1 },
    { name: 'accounts/two', displayName: 'Two', state: 'READY', suspendState: 'UNSUSPENDED', ratelimitTier: 1 },
  ]
  const { controller, fetchImpl } = makeWorld({ fetch: { accounts } })
  const result = await controller.connect({ apiKey: KEY, accountId: 'two' })
  assert.equal(result.account.id, 'two')
  const view = await controller.usage()
  assert.equal(view.account.id, 'two')
  const quotaCall = fetchImpl.calls.find((url) => url.pathname.endsWith('/quotas'))
  assert.match(quotaCall.pathname, /\/accounts\/two\/quotas$/)
})

test('connect reports a default-save failure as a warning while keeping the key and route', async () => {
  const { controller, credentials, entry } = makeWorld({
    defaultModel: null,
    defaultModelService: {
      currentSelection: () => null,
      async saveSelection() { throw new Error('disk full') },
    },
  })
  const result = await controller.connect({ apiKey: KEY })
  assert.equal(result.status.connected, true)
  assert.equal(result.defaultSaved, false)
  assert.match(result.warning, /disk full/)
  assert.equal(credentials.setCalls.length, 1)
  assert.equal(entry.options.config.models.length, 3)
})

test('connect and selectModel leave the existing llm-pi-ai dictionary untouched', async () => {
  const providerEntry = {
    options: {
      id: 'fireworks-llm',
      name: '@deepseek-ai/dsh-llm-pi-ai/provider',
      config: { provider: 'fireworks', displayName: 'Fireworks', apiKeyEnv: 'FIREWORKS_API_KEY', api: 'openai-completions', baseURL: 'https://api.fireworks.ai/inference/v1', models: [{ id: 'old' }] },
    },
  }
  const dictionaryEntry = {
    options: {
      id: 'llm-pi-ai',
      name: '@deepseek-ai/dsh-llm-pi-ai',
      config: { providers: { 'fireworks-my': { apiKeyEnv: 'FIREWORKS_MY_API_KEY', models: [{ id: 'legacy' }] } }, retryPolicy: { mode: 'normal' } },
    },
  }
  const snapshot = structuredClone(dictionaryEntry.options.config)
  const { controller, editor } = makeWorld({ entries: [dictionaryEntry, providerEntry] })
  await controller.connect({ apiKey: KEY })
  await controller.selectModel({ modelId: 'accounts/fireworks/models/demo' })
  assert.deepEqual(dictionaryEntry.options.config, snapshot)
  assert.equal(providerEntry.options.config.models.length, 3)
  assert.equal(editor.edits, 2)
})

test('connect can verify an already stored key without resending it', async () => {
  const { controller, credentials } = makeWorld()
  const result = await controller.connect({})
  assert.equal(result.status.connected, true)
  assert.equal(credentials.setCalls.length, 1)
  assert.equal(credentials.setCalls[0][1], KEY)
})

test('usage returns spend, RPM, tokens, quotas, and caches the result', async () => {
  const { controller } = makeWorld()
  const view = await controller.usage()
  assert.equal(view.account.id, 'acct')
  assert.equal(view.mode, 'subscription')
  assert.equal(view.subscription.tier, 'PRO')
  assert.equal(view.subscription.tierLabel, 'Pro')
  assert.equal(view.subscription.monthly.usedPercent, 2.9)
  assert.equal(view.subscription.session.usedPercent, 14.5)
  assert.equal(view.subscription.overageStatus, 'OVERAGE_STATUS_ACTIVE')
  assert.equal(view.spend.used, 12.5)
  assert.equal(view.spend.limit, 100)
  assert.equal(view.spend.billed, 12.4)
  assert.equal(view.rpm.used, 30)
  assert.equal(view.tokens.totalTokens, 1250)
  assert.equal(view.period.startTime, '2026-12-01T00:00:00.000Z')
  assert.equal(view.period.endTime, '2026-12-28T00:00:00.000Z')
  assert.equal(view.fetchedAt, NOW.toISOString())
  assert.equal(view.cached, false)
  assert.equal(view.partial, false)

  const cached = await controller.usage()
  assert.equal(cached.cached, true)
  assert.equal(cached.fetchedAt, NOW.toISOString())
})

test('usage keeps quota data when billing reports fail', async () => {
  const { controller } = makeWorld({ fetch: { summaryStatus: 503, usageStatus: 429 } })
  const view = await controller.usage()
  assert.equal(view.spend.used, 12.5)
  assert.equal(view.spend.billed, null)
  assert.equal(view.tokens, null)
  assert.equal(view.partial, true)
  assert.equal(view.warnings.length, 2)
  assert.match(view.warnings[0], /Billing summary unavailable/)
  assert.match(view.warnings[1], /Token usage unavailable/)
})

test('usage falls back to pay-as-you-go when the account has no Nexus plan', async () => {
  const { controller } = makeWorld({ fetch: { plans: [] } })
  const view = await controller.usage()
  assert.equal(view.mode, 'payg')
  assert.equal(view.subscription, null)
  assert.equal(view.spend.used, 12.5)
  assert.equal(view.warnings.length, 0)
})

test('usage treats an ended Nexus plan as no active subscription', async () => {
  const { controller } = makeWorld({ fetch: { plans: [{ name: 'accounts/acct/nexusPlans/p0', tier: 'PRO', state: 'ENDED' }] } })
  const view = await controller.usage()
  assert.equal(view.mode, 'payg')
  assert.equal(view.subscription, null)
  assert.equal(view.spend.used, 12.5)
})

test('usage treats a 404/403 Nexus plan endpoint as no plan without a warning', async () => {
  const { controller } = makeWorld({ fetch: { planStatus: 404 } })
  const view = await controller.usage()
  assert.equal(view.mode, 'payg')
  assert.equal(view.subscription, null)
  assert.equal(view.warnings.length, 0)
})

test('usage reports a plan endpoint 5xx as a warning and keeps pay-as-you-go data', async () => {
  const { controller } = makeWorld({ fetch: { planStatus: 503 } })
  const view = await controller.usage()
  assert.equal(view.mode, 'payg')
  assert.equal(view.subscription, null)
  assert.equal(view.spend.used, 12.5)
  assert.match(view.warnings[0], /Nexus plan unavailable: Fireworks is temporarily unavailable/)
})

test('usage reports an identity failure on an active plan without hiding the plan', async () => {
  const { controller } = makeWorld({ fetch: { identityStatus: 503 } })
  const view = await controller.usage()
  assert.equal(view.mode, 'subscription')
  assert.equal(view.subscription.tierLabel, 'Pro')
  assert.equal(view.subscription.usageAvailable, false)
  assert.match(view.warnings[0], /Nexus plan usage unavailable: Fireworks is temporarily unavailable/)
})

test('usage reports a user lookup failure on an active plan without guessing a user', async () => {
  const { controller } = makeWorld({ fetch: { usersStatus: 503 } })
  const view = await controller.usage()
  assert.equal(view.mode, 'subscription')
  assert.equal(view.subscription.tierLabel, 'Pro')
  assert.equal(view.subscription.usageAvailable, false)
  assert.match(view.warnings[0], /Nexus plan usage unavailable: Fireworks is temporarily unavailable/)
})

test('usage keeps the plan and reports a plan-usage failure as a warning', async () => {
  const { controller } = makeWorld({ fetch: { planUsageStatus: 503 } })
  const view = await controller.usage()
  assert.equal(view.mode, 'subscription')
  assert.equal(view.subscription.tierLabel, 'Pro')
  assert.equal(view.subscription.usageAvailable, false)
  assert.equal(view.subscription.monthly, null)
  assert.match(view.warnings[0], /Nexus plan usage unavailable: Fireworks is temporarily unavailable/)
})

test('usage keeps the subscription when the pay-as-you-go quota list fails', async () => {
  const { controller } = makeWorld({ fetch: { quotasStatus: 503 } })
  const view = await controller.usage()
  assert.equal(view.mode, 'subscription')
  assert.equal(view.subscription.monthly.usedPercent, 2.9)
  assert.equal(view.spend.used, 12.4)
  assert.match(view.warnings[0], /Quota list unavailable/)
})

test('usage surfaces an authentication failure and does not leak the key', async () => {
  const { controller } = makeWorld({ fetch: { quotasStatus: 401 } })
  await assert.rejects(() => controller.usage(), (error) => {
    assert.equal(error.code, 'auth-failed')
    assert.equal(error.message.includes(KEY), false)
    return true
  })
})

test('usage requires a stored key', async () => {
  const { controller } = makeWorld({ key: null })
  await assert.rejects(() => controller.usage(), (error) => error.code === 'fireworks/not-connected')
})

test('models filters chat models, caches, and refreshes', async () => {
  const { controller, fetchImpl } = makeWorld()
  const first = await controller.models()
  assert.equal(first.count, 3)
  assert.equal(first.enabledCount, 3)
  assert.deepEqual(first.enabledModelIds, [
    'accounts/fireworks/models/deepseek-v4p1-flash-1214',
    'accounts/fireworks/models/demo',
    'accounts/fireworks/routers/demo-spot',
  ])
  assert.equal(first.cached, false)
  assert.equal(first.models.some((model) => model.id.includes('embedding')), false)
  const before = fetchImpl.calls.length
  const cached = await controller.models()
  assert.equal(cached.cached, true)
  assert.equal(fetchImpl.calls.length, before)
  const refreshed = await controller.models({ refresh: true })
  assert.equal(refreshed.cached, false)
  assert.equal(refreshed.enabledCount, 3)
  assert.ok(fetchImpl.calls.length > before)
})

test('models uses the route models as the enabled set for a legacy row without an allowlist', async () => {
  const entry = {
    options: {
      id: 'fireworks-llm',
      name: '@deepseek-ai/dsh-llm-pi-ai/provider',
      config: { provider: 'fireworks', apiKeyEnv: 'FIREWORKS_API_KEY', api: 'openai-completions', baseURL: 'https://api.fireworks.ai/inference/v1', models: [{ id: 'accounts/fireworks/models/demo' }] },
    },
  }
  const { controller } = makeWorld({ entries: [entry] })
  const catalog = await controller.models()
  assert.equal(catalog.enabledCount, 1)
  assert.deepEqual(catalog.enabledModelIds, ['accounts/fireworks/models/demo'])
})

test('models rejects malformed refresh input and missing keys', async () => {
  const { controller } = makeWorld()
  await assert.rejects(() => controller.models({ refresh: 'yes' }), (error) => error.code === 'fireworks/invalid-input')
  const noKey = makeWorld({ key: null })
  await assert.rejects(() => noKey.controller.models(), (error) => error.code === 'fireworks/not-connected')
})

test('selectModel updates the route and saves the default', async () => {
  const { controller, entry, defaultModel } = makeWorld()
  await controller.connect({ apiKey: KEY })
  const result = await controller.selectModel({ modelId: 'accounts/fireworks/models/deepseek-v4p1-flash-1214' })
  assert.equal(result.provider, 'fireworks')
  assert.equal(result.model, 'accounts/fireworks/models/deepseek-v4p1-flash-1214')
  assert.equal(result.reasoningEffort, 'high')
  assert.equal(result.defaultSaved, true)
  assert.equal(result.warning, null)
  assert.equal(defaultModel.selection.model, 'accounts/fireworks/models/deepseek-v4p1-flash-1214')
  assert.equal(defaultModel.selection.provider, 'fireworks')
  assert.equal(entry.options.config.models.length, 3)
})

test('selectModel rejects an unknown or malformed model', async () => {
  const { controller } = makeWorld()
  await controller.connect({ apiKey: KEY })
  await assert.rejects(() => controller.selectModel({ modelId: 'accounts/fireworks/models/missing' }), (error) => error.code === 'fireworks/model-unavailable')
  await assert.rejects(() => controller.selectModel({ modelId: '' }), (error) => error.code === 'fireworks/invalid-input')
})

test('selectModel rejects a model that is disabled in the allowlist', async () => {
  const { controller } = makeWorld()
  await controller.connect({ apiKey: KEY })
  await controller.setModelVisibility({ enabledModelIds: ['accounts/fireworks/models/demo'] })
  await assert.rejects(
    () => controller.selectModel({ modelId: 'accounts/fireworks/models/deepseek-v4p1-flash-1214' }),
    (error) => error.code === 'fireworks/model-disabled',
  )
})

test('setModelVisibility updates the route allowlist and keeps the default when still enabled', async () => {
  const { controller, entry, defaultModel } = makeWorld()
  await controller.connect({ apiKey: KEY })
  const before = defaultModel.selection
  const result = await controller.setModelVisibility({ enabledModelIds: ['accounts/fireworks/models/demo'] })
  assert.deepEqual(result.enabledModelIds, ['accounts/fireworks/models/demo'])
  assert.equal(result.enabledCount, 1)
  assert.equal(result.routeUpdated, true)
  assert.equal(result.defaultChanged, false)
  assert.deepEqual(defaultModel.selection, before)
  assert.deepEqual(entry.options.config.models.map((model) => model.id), ['accounts/fireworks/models/demo'])
  assert.deepEqual(entry.options.config.enabledModels, ['accounts/fireworks/models/demo'])
})

test('setModelVisibility moves the default when the current default is disabled', async () => {
  const { controller, defaultModel } = makeWorld({
    defaultModel: { provider: 'fireworks', model: 'accounts/fireworks/models/deepseek-v4p1-flash-1214', reasoningEffort: 'high' },
  })
  await controller.connect({ apiKey: KEY })
  const result = await controller.setModelVisibility({ enabledModelIds: ['accounts/fireworks/models/demo'] })
  assert.equal(result.defaultChanged, true)
  assert.equal(result.defaultModel.model, 'accounts/fireworks/models/demo')
  assert.equal(defaultModel.selection.model, 'accounts/fireworks/models/demo')
  assert.equal(defaultModel.selection.provider, 'fireworks')
})

test('setModelVisibility preserves the default when it belongs to another provider', async () => {
  const { controller, defaultModel } = makeWorld({ defaultModel: { provider: 'fireworks-my', model: 'legacy' } })
  await controller.connect({ apiKey: KEY })
  const result = await controller.setModelVisibility({ enabledModelIds: ['accounts/fireworks/models/demo'] })
  assert.equal(result.defaultChanged, false)
  assert.equal(defaultModel.selection.provider, 'fireworks-my')
  assert.equal(defaultModel.selection.model, 'legacy')
})

test('setModelVisibility rejects an empty, unknown, or malformed allowlist', async () => {
  const { controller } = makeWorld()
  await controller.connect({ apiKey: KEY })
  await assert.rejects(() => controller.setModelVisibility({ enabledModelIds: [] }), (error) => error.code === 'fireworks/invalid-input')
  await assert.rejects(() => controller.setModelVisibility({ enabledModelIds: ['missing'] }), (error) => error.code === 'fireworks/model-unavailable')
  await assert.rejects(() => controller.setModelVisibility({ enabledModelIds: 'all' }), (error) => error.code === 'fireworks/invalid-input')
})

test('setModelVisibility keeps the new route when saving the replacement default fails', async () => {
  const { controller, defaultModel } = makeWorld({
    defaultModel: { provider: 'fireworks', model: 'accounts/fireworks/models/deepseek-v4p1-flash-1214', reasoningEffort: 'high' },
  })
  await controller.connect({ apiKey: KEY })
  defaultModel.saveSelection = async () => { throw new Error('disk full') }
  const result = await controller.setModelVisibility({ enabledModelIds: ['accounts/fireworks/models/demo'] })
  assert.equal(result.routeUpdated, true)
  assert.equal(result.defaultChanged, false)
  assert.match(result.warning, /disk full/)
})

test('connect preserves an existing enabled-model allowlist', async () => {
  const { controller, entry } = makeWorld()
  entry.options.config.enabledModels = ['accounts/fireworks/models/demo']
  entry.options.config.models = [{ id: 'accounts/fireworks/models/demo' }]
  const result = await controller.connect({ apiKey: KEY })
  assert.equal(result.enabledModelCount, 1)
  assert.deepEqual(entry.options.config.enabledModels, ['accounts/fireworks/models/demo'])
  assert.equal(entry.options.config.models.length, 1)
})

test('selectModel reports a default-save failure as a warning', async () => {
  const { controller } = makeWorld({
    defaultModelService: {
      currentSelection: () => ({ provider: 'fireworks-my', model: 'old' }),
      async saveSelection() { throw new Error('disk full') },
    },
  })
  await controller.connect({ apiKey: KEY })
  const result = await controller.selectModel({ modelId: 'accounts/fireworks/models/deepseek-v4p1-flash-1214' })
  assert.equal(result.routeUpdated, true)
  assert.equal(result.defaultSaved, false)
  assert.match(result.warning, /default-model service is unavailable|disk full/)
})

test('missing editable llm-pi-ai entry is reported without corrupting the key', async () => {
  const { controller, credentials } = makeWorld({ entries: [] })
  await assert.rejects(() => controller.connect({ apiKey: KEY }), (error) => {
    assert.equal(error.code, 'fireworks/route-update-failed')
    assert.match(error.message, /API key was saved/)
    assert.match(error.message, /llm-pi-ai/)
    return true
  })
  assert.equal(credentials.setCalls.length, 1)
  const status = await controller.status()
  assert.equal(status.connected, true)
  assert.match(status.routeError, /No editable/)
})

test('editor rejection is surfaced and existing config is unchanged', async () => {
  const { controller, entry } = makeWorld()
  const editor = {
    entries: () => [entry],
    async edit() { throw new Error('overridden by a home patch') },
  }
  const ctx = {
    get(name) {
      if (name === 'credentials') return { describe: async () => ({ configured: true, source: 'store', writable: true }), resolve: async () => ({ value: KEY }), set: async () => {} }
      if (name === 'configEditor') return editor
      if (name === 'agentDefaultModel') return { currentSelection: () => null, saveSelection: async () => {} }
      return undefined
    },
  }
  const { FireworksController } = await import('../src/controller.js')
  const c = new FireworksController({ ctx, config: readConfig({}), fetchImpl: makeFetch({}), origin: 'https://api.fireworks.ai', now: () => NOW })
  await assert.rejects(() => c.connect({ apiKey: KEY }), (error) => error.code === 'fireworks/route-update-failed' && /overridden by a home patch/.test(error.message))
  assert.equal(entry.options.config.models[0].id, 'old')
})
