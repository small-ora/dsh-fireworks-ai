import test from 'node:test'
import assert from 'node:assert/strict'
import {
  FireworksApiError,
  FireworksClient,
  normalizeApiKey,
  sanitizeText,
} from '../src/api.js'

const KEY = 'fw_test_abcdefghijklmnopqrstuvwxyz123456'

function jsonResponse(body, init = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  return new Response(text, {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
  })
}

function fakeFetch(handler) {
  const calls = []
  const impl = async (url, init) => {
    calls.push({ url: String(url), init })
    return handler(String(url), init)
  }
  impl.calls = calls
  return impl
}

test('normalizeApiKey trims and rejects malformed keys', () => {
  assert.equal(normalizeApiKey(`  ${KEY}  `), KEY)
  assert.throws(() => normalizeApiKey('short'), /between 8 and 512/)
  assert.throws(() => normalizeApiKey(`${KEY} with space`), /spaces or control/)
  assert.throws(() => normalizeApiKey(42), /Enter a Fireworks API key/)
})

test('sanitizeText removes a credential and bounds the message', () => {
  const cleaned = sanitizeText(`bad key ${KEY} in body`, KEY)
  assert.equal(cleaned.includes(KEY), false)
  assert.match(cleaned, /\[redacted\]/)
  assert.ok(sanitizeText('x'.repeat(1000), KEY).length <= 240)
})

test('listAccounts normalizes accounts and paginates', async () => {
  const fetchImpl = fakeFetch((url) => {
    if (url.includes('pageToken=p2')) {
      return jsonResponse({ accounts: [{ name: 'accounts/two', displayName: 'Two', state: 'READY', suspendState: 'UNSUSPENDED', ratelimitTier: 2 }] })
    }
    return jsonResponse({
      accounts: [{ name: 'accounts/one', displayName: 'One', state: 'READY', suspendState: 'UNSUSPENDED', ratelimitTier: 1, productivityOnly: true }],
      nextPageToken: 'p2',
    })
  })
  const client = new FireworksClient({ apiKey: KEY, fetchImpl })
  const accounts = await client.listAccounts()
  assert.deepEqual(accounts.map((row) => row.id), ['one', 'two'])
  assert.equal(accounts[0].productivityOnly, true)
  assert.equal(fetchImpl.calls.length, 2)
  assert.equal(fetchImpl.calls[0].init.headers.Authorization, `Bearer ${KEY}`)
  assert.equal(fetchImpl.calls[0].init.redirect, 'error')
})

test('listModels normalizes chat metadata', async () => {
  const fetchImpl = fakeFetch(() => jsonResponse({
    data: [{ id: 'accounts/fireworks/models/demo', kind: 'HF_BASE_MODEL', created: 10, supports_chat: true, supports_image_input: true, supports_tools: true, context_length: 131072 }],
  }))
  const client = new FireworksClient({ apiKey: KEY, fetchImpl })
  const models = await client.listModels()
  assert.deepEqual(models, [{
    id: 'accounts/fireworks/models/demo', kind: 'HF_BASE_MODEL', created: 10, supportsChat: true,
    supportsImageInput: true, supportsTools: true, contextLength: 131072,
  }])
})

test('listQuotas paginates and rejects non-numeric quota data', async () => {
  let page = 0
  const fetchImpl = fakeFetch(() => {
    page += 1
    if (page === 1) {
      return jsonResponse({ quotas: [{ name: 'accounts/a/quotas/monthly-spend-usd', value: '100', maxValue: '100', usage: 12.5 }], nextPageToken: 'next' })
    }
    return jsonResponse({ quotas: [{ name: 'accounts/a/quotas/serverless-inference-rpm', value: '1200', maxValue: '1200', usage: 0 }] })
  })
  const client = new FireworksClient({ apiKey: KEY, fetchImpl })
  const quotas = await client.listQuotas('a')
  assert.equal(quotas.length, 2)
  assert.equal(quotas[0].shortName, 'monthly-spend-usd')
  assert.equal(quotas[0].usage, 12.5)

  const bad = new FireworksClient({ apiKey: KEY, fetchImpl: fakeFetch(() => jsonResponse({ quotas: [{ name: 'accounts/a/quotas/x', value: 'nope', maxValue: '1', usage: 0 }] })) })
  await assert.rejects(() => bad.listQuotas('a'), (error) => error instanceof FireworksApiError && error.code === 'invalid-response')
})

test('401 is a safe auth failure and never echoes the key', async () => {
  const fetchImpl = fakeFetch(() => jsonResponse({ error: { message: `invalid token ${KEY}` } }, { status: 401 }))
  const client = new FireworksClient({ apiKey: KEY, fetchImpl })
  await assert.rejects(() => client.listAccounts(), (error) => {
    assert.equal(error.code, 'auth-failed')
    assert.equal(error.status, 401)
    assert.equal(error.retryable, false)
    assert.equal(error.message.includes(KEY), false)
    return true
  })
})

test('403, 404, 429, 5xx map to stable categories', async () => {
  const cases = [
    [403, 'forbidden', false],
    [404, 'not-found', false],
    [429, 'rate-limited', true],
    [503, 'server-error', true],
    [400, 'api-error', false],
  ]
  for (const [status, code, retryable] of cases) {
    const client = new FireworksClient({ apiKey: KEY, fetchImpl: fakeFetch(() => jsonResponse('error body', { status })) })
    await assert.rejects(() => client.listAccounts(), (error) => error.code === code && error.retryable === retryable)
  }
})

test('network failures and timeouts are retryable', async () => {
  const network = new FireworksClient({ apiKey: KEY, fetchImpl: async () => { throw new TypeError('fetch failed') } })
  await assert.rejects(() => network.listAccounts(), (error) => error.code === 'network' && error.retryable === true)

  const timeout = new FireworksClient({
    apiKey: KEY,
    timeoutMs: 5,
    fetchImpl: async (_url, init) => {
      await new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true })
      })
    },
  })
  await assert.rejects(() => timeout.listAccounts(), (error) => error.code === 'timeout' && error.retryable === true)
})

test('invalid JSON and oversized responses are rejected', async () => {
  const invalid = new FireworksClient({ apiKey: KEY, fetchImpl: fakeFetch(() => jsonResponse('<html>not json</html>')) })
  await assert.rejects(() => invalid.listAccounts(), (error) => error.code === 'invalid-response')

  const large = new FireworksClient({ apiKey: KEY, fetchImpl: fakeFetch(() => jsonResponse('{}', { headers: { 'content-length': '999999999' } })) })
  await assert.rejects(() => large.listAccounts(), (error) => error.code === 'response-too-large')
})

test('billing summary and usage request the expected query parameters', async () => {
  const fetchImpl = fakeFetch((url) => {
    if (url.includes('/billing/summary')) return jsonResponse({ lineItems: [], usageBuckets: [] })
    return jsonResponse({ serverlessCosts: [], dedicatedCosts: [], trainingCosts: [] })
  })
  const client = new FireworksClient({ apiKey: KEY, fetchImpl })
  const range = { startTime: '2026-12-01T00:00:00Z', endTime: '2026-12-28T00:00:00Z' }
  await client.getBillingSummary('acct', range)
  await client.getBillingUsage('acct', range)
  const summary = new URL(fetchImpl.calls[0].url)
  assert.equal(summary.pathname, '/v1/accounts/acct/billing/summary')
  assert.equal(summary.searchParams.get('granularity'), 'DAILY')
  assert.equal(summary.searchParams.get('startTime'), range.startTime)
  const usage = new URL(fetchImpl.calls[1].url)
  assert.equal(usage.searchParams.get('usageType'), 'SERVERLESS')
  assert.equal(usage.searchParams.get('groupBy'), 'model_name')
})

test('missing fields in response shape are rejected', async () => {
  const client = new FireworksClient({ apiKey: KEY, fetchImpl: fakeFetch(() => jsonResponse({ accounts: 'nope' })) })
  await assert.rejects(() => client.listAccounts(), (error) => error.code === 'invalid-response')
})
